import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Alert, Dimensions, Modal,
} from 'react-native';
import { Text, TextInput, hoja, tono, legible } from '../tema';
import { Feather, Ionicons } from '@expo/vector-icons';
import { COLORS, fmt, hoy, diaTexto, SERVICIOS_FALLBACK } from '../constants';
import HorarioAdmin from '../components/HorarioAdmin';
import SelectorTema from '../components/SelectorTema';
import TarjetaWidget from '../components/TarjetaWidget';
import Huellas from '../components/Huellas';
import Opcion from '../components/Opcion';
import Volver from '../components/Volver';
import BarraAbajo from '../components/BarraAbajo';
import { preguntarSalir } from '../components/BotonSalir';
import { mapa, pestanaDe } from '../navegacion';
import { hayWidget } from '../widget';
import { useBarberos } from '../hooks/useBarberos';
import { api, fetchAutenticado, buscarClientePorTelefono, MSG_SESION } from '../services/api';
import { kpisPorBarbero } from '../services/kpisBarberos';
import { precioDelServicio, propinaCalculada, estadoCobro, enviarCobro, cerrarSinCobro, validarMotivo, MOTIVOS_RAPIDOS } from '../services/cobro';
import { botonesPago, comisionPreview } from '../services/pagos';
const { width } = Dimensions.get('window');

function minsHasta(hora) {
  if (!hora) return null;
  const [h, m] = hora.split(':').map(Number);
  const now = new Date();
  return (h * 60 + m) - (now.getHours() * 60 + now.getMinutes());
}

// Same phrasing/thresholds as saulfino-web/checkin.html's inline last-visit
// formatter (lookupPhone()) — kept identical on purpose so staff see the
// same wording here as clients see on the public check-in page.
function formatUltimaVisitaRelativa(fechaStr) {
  if (!fechaStr) return null;
  const d = new Date(fechaStr), now = new Date();
  const days = Math.floor((now - d) / 86400000);
  return days === 0 ? 'hoy'
    : days === 1 ? 'ayer'
    : days < 7 ? 'hace ' + days + ' días'
    : days < 30 ? 'hace ' + Math.floor(days / 7) + 'sem.'
    : 'hace ' + Math.floor(days / 30) + 'mes';
}

// `pantalla` and `onIr` come from App.js (src/navegacion.js): the open tab survives a change of colors and answers Android's back button.
export default function AdminScreen({ pantalla, onIr, onLogout, catalogo }) {
  // Live catalog when available; SERVICIOS_FALLBACK only as last resort.
  const SERVICIOS = (catalogo?.servicios && catalogo.servicios.length > 0) ? catalogo.servicios : SERVICIOS_FALLBACK;
  const preciosCargando = !catalogo || catalogo.cargando === true;
  const nav = mapa('admin');
  // Sillas: the board state of each barber (GET /api/v2/sillas/estado), refreshed with the screen's 30 s cargar()
  const [sillas, setSillas] = useState(null);
  const [sillasErr, setSillasErr] = useState(null);
  const [sillasBusy, setSillasBusy] = useState(null);
  const [resumen, setResumen]     = useState(null);
  const [regsHoy, setRegsHoy]     = useState([]);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Registro de servicio por admin
  const [regBid,     setRegBid]     = useState(null);   // nothing chosen: a tap without looking must not record a sale for someone else
  const [regSid,     setRegSid]     = useState(null);
  const [regPago,    setRegPago]    = useState(null);
  const [regPropina, setRegPropina] = useState('');
  const [regCustomNom, setRegCustomNom] = useState('');
  const [regCustomPrecio, setRegCustomPrecio] = useState('');
  const [regEnviando, setRegEnviando] = useState(false);
  const [regExito,    setRegExito]    = useState(false);

  // ── Agenda ───────────────────────────────────────────────────
  const [agendaHoy,   setAgendaHoy]   = useState({});
  const [agendaPend,  setAgendaPend]  = useState(new Set());
  const [badgeAgenda, setBadgeAgenda] = useState(0);

  // ── Recepción (walk-in check-in) ──────────────────────────────
  const [recTel,          setRecTel]          = useState('');
  const [recNombre,       setRecNombre]       = useState('');
  const [recBuscando,     setRecBuscando]     = useState(false);
  const [recUltimaVisita, setRecUltimaVisita] = useState(null);
  const [recBid,          setRecBid]          = useState(null);
  const [recSvcNom,       setRecSvcNom]       = useState(null);
  const [recBebida,       setRecBebida]       = useState('');
  const [recEnviando,     setRecEnviando]     = useState(false);
  const [recResultado,    setRecResultado]    = useState(null);
  const recLookupTimer = useRef(null);
  // the result of a reception stays until the next step is chosen; leaving Recibir clears it
  useEffect(() => { if (pantalla !== 'recibir') setRecResultado(null); }, [pantalla]);

  const { barberos } = useBarberos();
  const kpisHoy = useMemo(() => kpisPorBarbero(regsHoy, barberos), [regsHoy, barberos]);

  const cargarAgendaHoy = useCallback(async () => {
    if (!barberos.length) return;
    const fecha = hoy();
    const results = await Promise.all(
      barberos.map(b =>
        api.agenda(b.bid, fecha)
          .then(d => ({ bid: b.bid, appts: (d.appointments || []).filter(a => a.estado !== 'cancelado') }))
          .catch(() => ({ bid: b.bid, appts: [] }))
      )
    );
    const map = {};
    let proximas = 0;
    results.forEach(({ bid, appts }) => {
      map[bid] = appts;
      appts.forEach(a => {
        const m = minsHasta(a.hora_inicio);
        if (m !== null && m >= 0 && m <= 30) proximas++;
      });
    });
    setAgendaHoy(map);
    setBadgeAgenda(proximas);
  }, [barberos]);

  useEffect(() => {
    cargarAgendaHoy();
    const t = setInterval(cargarAgendaHoy, 30000);
    return () => clearInterval(t);
  }, [cargarAgendaHoy]);

  const cargar = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [resRes, diaRes] = await Promise.all([
        fetchAutenticado(`/admin/resumen`).then(r => r.json()),
        fetchAutenticado(`/registros/dia?fecha=${hoy()}`).then(r => r.json()),
      ]);
      if (resRes.ok)  setResumen(resRes);
      if (diaRes.ok && Array.isArray(diaRes.registros)) setRegsHoy(diaRes.registros);
      try { setSillas(await api.get('/api/v2/sillas/estado')); setSillasErr(null); }
      catch (e) { setSillasErr(e.message || 'Sin conexión'); }
      try {
        const ctl = await fetchAutenticado('/queue/control').then((r) => r.json());
        if (ctl && ctl.ok && ctl.barberos) {
          setEnServicio(Object.fromEntries(Object.entries(ctl.barberos).map(([bid, v]) => [bid, v.enServicio || null])));
          setEsperan(Object.fromEntries(Object.entries(ctl.barberos).map(([bid, v]) => [bid, v.enEspera || []])));
          setSinBarbero(Array.isArray(ctl.pool) ? ctl.pool : []);
        }
      } catch { /* keep the last known entries */ }
    } catch {}
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    cargar();
    const interval = setInterval(() => cargar(true), 30000);
    return () => clearInterval(interval);
  }, []);

  const handlePasarAColaAdmin = async (cita, barb) => {
    const key = 'apt_' + cita.id;
    setAgendaPend(p => new Set([...p, key]));
    try {
      await api.post('/queue/checkin', {
        client_name: cita.client_name,
        phone:       cita.client_phone || null,
        barber_id:   barb.nombre.toLowerCase(),
        service:     cita.svc_nom,
        drink:       null,
      });
      await cargarAgendaHoy();
    } catch (e) {
      Alert.alert('Error', e.message || 'No se pudo agregar a la cola.');
    } finally {
      setAgendaPend(p => { const n = new Set(p); n.delete(key); return n; });
    }
  };


  // ── RENDER TABS ─────────────────────────────────────────────

  const registrarServicioAdmin = async () => {
    const svc = SERVICIOS.find(s => s.id === regSid);
    const falta = !regBid ? 'Elige el barbero' : !svc ? 'Elige el servicio' : !regPago ? 'Elige la forma de pago' : null;
    if (falta) { Alert.alert(falta); return; }
    const precio = svc.id === 'custom' ? (parseInt(regCustomPrecio)||0) : svc.precio;
    if (precio <= 0) { Alert.alert('Falta el precio'); return; }
    const b = barberos.find(x => x.bid === regBid);
    const prevReg = comisionPreview(catalogo, regPago, precio);   // informative; the server recomputes
    const ts  = Date.now();
    const now = new Date();
    const hora = String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0');
    const reg = {
      id: 'TK'+ts, bid: regBid, bnom: b?.nombre||regBid,
      sid: svc.id,
      snom: svc.id==='custom' ? regCustomNom.trim()||'Servicio especial' : svc.nom,
      precio, pago: regPago, ...(prevReg ? { com: prevReg.com, bb: prevReg.bb, neg: prevReg.neg } : {}),
      propina: parseInt(regPropina)||0,
      fecha: hoy(), hora, ts,
    };
    setRegEnviando(true);
    try {
      // Admin registra directo como confirmado (authenticated call: the session token is sent by api.registrar)
      const res = await api.registrar(reg);
      if (!res.ok) {
        Alert.alert('No se registró', res.error === 'duplicate' ? 'Ese servicio ya estaba registrado.' : 'Intenta de nuevo.');
      } else {
        setRegExito(true);
        setRegPropina(''); setRegCustomNom(''); setRegCustomPrecio('');
        await sendPushToBarber(regBid, '✂️ Nuevo servicio', svc.id==='custom' ? regCustomNom : svc.nom);
        setTimeout(() => { setRegExito(false); setRegBid(null); setRegSid(null); setRegPago(null); }, 2500);
        cargar(true);
      }
    } catch (e) { Alert.alert('Error al registrar', e.message || 'Intenta de nuevo.'); }
    setRegEnviando(false);
  };

  // ── Recepción: buscar cliente por teléfono (debounced, con la sesión del admin) ──
  const buscarTelRecepcion = (tel) => {
    setRecTel(tel);
    setRecUltimaVisita(null);
    if (recLookupTimer.current) clearTimeout(recLookupTimer.current);
    if (!tel || tel.length < 8) { setRecBuscando(false); return; }
    recLookupTimer.current = setTimeout(async () => {
      setRecBuscando(true);
      try {
        const r = await buscarClientePorTelefono(tel);
        if (r && r.ok && r.found && r.cliente) {
          setRecNombre(r.cliente.nombre || '');
          // ultima_visita here comes from cliente.ultima_visita (a raw
          // Postgres date, parseable directly by new Date() — same field
          // saulfino-web/checkin.html itself uses for this exact relative-
          // time phrase), not from ultimos_servicios[0].fecha_display, which
          // is pre-formatted DD/MM/YYYY text and not safe to re-parse with
          // new Date().
          setRecUltimaVisita({
            relativo: formatUltimaVisitaRelativa(r.cliente.ultima_visita),
            barbero:  r.ultimo_barbero || null,
            bebida:   r.ultima_bebida || null,
            visitas:  r.cliente.visitas || 0,
          });
        }
      } catch {}
      setRecBuscando(false);
    }, 300);
  };

  // ── Recepción: registrar + iniciar (POST /queue/control/checkin) ─────────
  const registrarRecepcion = async () => {
    if (!recNombre.trim()) { Alert.alert('Falta el nombre'); return; }
    if (!recBid) { Alert.alert('Elige un barbero'); return; }
    if (!recSvcNom) { Alert.alert('Elige un servicio'); return; }
    setRecEnviando(true);
    try {
      const body = {
        client_name: recNombre.trim(),
        phone: recTel.trim() || null,
        bid: recBid,
        // Sent verbatim — matched against the servicios catalog server-side
        // by exact string. Never transform/abbreviate/retype this value,
        // it would silently break that downstream match and any duration
        // analytics keyed off the exact service name.
        service: recSvcNom,
        bebida: recBebida.trim() || null,
        bebida_es_otro: !!recBebida.trim(),
      };
      // Sent WITH the session token (security step 0b): once the API's checkin switch is on, a call without an
      // admin/encargado session gets 401 and nobody is added to the queue.
      const resp = await fetchAutenticado('/queue/control/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const res = await resp.json().catch(() => ({}));
      if (resp.status === 401) {
        Alert.alert('Sesión', MSG_SESION);
        setRecEnviando(false);
        return;
      }
      if (!resp.ok || !res.ok) {
        Alert.alert('Error', res.error || 'No se pudo registrar');
        setRecEnviando(false);
        return;
      }
      setRecResultado({
        nombre: recNombre.trim(),
        status: res.status,
        resolvedBarberId: res.resolved_barber_id,
        resolvedBarberName: res.resolved_barber_name,
        queuePosition: res.queue_position,
        esperaMin: res.estimated_wait_min,
      });
      setRecTel(''); setRecNombre(''); setRecBid(null); setRecSvcNom(null); setRecBebida('');
      setRecUltimaVisita(null);
      cargar(true);   // Local shows the new client right away
    } catch (e) {
      Alert.alert('Error de conexión', e.message || '');
    }
    setRecEnviando(false);
  };

  const sendPushToBarber = async (bid, title, body) => {
    try {
      await fetchAutenticado('/push/test', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ bid, title, body }),
      });
    } catch {}
  };

  const renderRegistrar = () => {
    const svc    = SERVICIOS.find(s => s.id === regSid) || null;
    const falta  = !regBid ? 'Elige el barbero' : !svc ? 'Elige el servicio' : !regPago ? 'Elige la forma de pago' : null;
    const precio = !svc ? 0 : svc.id === 'custom' ? (parseInt(regCustomPrecio) || 0) : svc.precio;
    // Preview from the server's rates; "Recibe" = commission + tip, shown as such.
    const prevV  = comisionPreview(catalogo, regPago, precio);
    const com    = prevV ? prevV.com : null;
    const bb     = prevV ? prevV.bb + (parseInt(regPropina) || 0) : null;
    const PAGOS  = botonesPago(catalogo);
    if (regExito) {
      return (
        <View style={s.center}>
          <Ionicons name="checkmark-circle" size={64} color={COLORS.ok} style={{ marginBottom: 12 }} />
          <Text style={{ fontSize: 20, color: COLORS.ok, fontWeight: '600' }}>Registrado</Text>
          <Text style={{ fontSize: 15, color: COLORS.text3, marginTop: 6 }}>
            Asignado a {barberos.find(b => b.bid === regBid) ? barberos.find(b => b.bid === regBid).nombre : regBid}
          </Text>
        </View>
      );
    }
    return (
      <ScrollView style={{ flex: 1, backgroundColor: COLORS.bg }}
        contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">

        <Text style={s.secLbl}>¿Quién atendió?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 18 }}>
          {barberos.map(function(b) {
            return (
              <TouchableOpacity key={b.bid}
                style={[s.accionCard, regBid === b.bid && { borderColor: legible(b.color), backgroundColor: tono('gold', 0.08) }]}
                onPress={function() { setRegBid(b.bid); }}>
                <View style={[s.accionAvatar, { backgroundColor: tono(legible(b.color), 0.14) }]}>
                  <Text style={[s.accionLetra, { color: legible(b.color) }]}>{b.letra}</Text>
                </View>
                <Text style={[s.accionNom, regBid === b.bid && { color: legible(b.color) }]}>{b.nombre}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={s.secLbl}>Servicio</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -18, paddingLeft: 18, marginBottom: 16 }}>
          {SERVICIOS.filter(function(sv) { return sv.id !== 'custom'; }).map(function(sv) {
            return (
              <TouchableOpacity key={sv.id}
                style={{ width: 124, minHeight: 72, justifyContent: 'center', backgroundColor: regSid === sv.id ? tono('gold', 0.12) : COLORS.s2,
                  borderRadius: 12, borderWidth: 1,
                  borderColor: regSid === sv.id ? COLORS.gold : COLORS.border,
                  padding: 12, marginRight: 8, alignItems: 'center' }}
                onPress={function() { setRegSid(sv.id); }}>
                <Text style={{ fontSize: 13, color: regSid === sv.id ? COLORS.gold : COLORS.text2,
                  textAlign: 'center', fontWeight: '500', marginBottom: 4 }}>{sv.nom}</Text>
                <Text style={{ fontSize: 15, color: regSid === sv.id ? COLORS.gold2 : COLORS.text3,
                  fontWeight: '600' }}>{'$' + fmt(sv.precio)}</Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={{ width: 124, minHeight: 72, justifyContent: 'center', backgroundColor: regSid === 'custom' ? tono('gold', 0.12) : COLORS.s2,
              borderRadius: 12, borderWidth: 1,
              borderColor: regSid === 'custom' ? COLORS.gold : COLORS.border,
              padding: 12, marginRight: 18, alignItems: 'center' }}
            onPress={function() { setRegSid('custom'); }}>
            <Text style={{ fontSize: 13, color: regSid === 'custom' ? COLORS.gold : COLORS.text2,
              textAlign: 'center', fontWeight: '500', marginBottom: 4 }}>Especial</Text>
            <Text style={{ fontSize: 15, color: COLORS.text3 }}>Libre</Text>
          </TouchableOpacity>
        </ScrollView>

        {regSid === 'custom' && (
          <View style={{ marginBottom: 14 }}>
            <TextInput style={s.input} value={regCustomNom} onChangeText={setRegCustomNom}
              placeholder="Nombre del servicio" placeholderTextColor={COLORS.text3} />
            <TextInput style={[s.input, { marginTop: 8 }]} value={regCustomPrecio}
              onChangeText={setRegCustomPrecio} placeholder="Precio"
              placeholderTextColor={COLORS.text3} keyboardType="numeric" />
          </View>
        )}

        <Text style={s.secLbl}>Forma de pago</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
          {PAGOS.map(function(p) {
            return (
              <TouchableOpacity key={p.id}
                style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 2, borderRadius: 12, borderWidth: 1.5,
                  alignItems: 'center',
                  borderColor: regPago === p.id ? p.color : COLORS.border2,
                  backgroundColor: regPago === p.id ? p.bg : COLORS.s2 }}
                onPress={function() { setRegPago(p.id); }}>
                <Text style={{ fontSize: 13, lineHeight: 20, textAlign: 'center', color: regPago === p.id ? p.color : COLORS.text2,
                  fontWeight: '600' }}>{p.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={s.secLbl}>Propina (opcional)</Text>
        <TextInput style={[s.input, { marginBottom: 16 }]} value={regPropina}
          onChangeText={setRegPropina} placeholder="$0"
          placeholderTextColor={COLORS.text3} keyboardType="numeric" />

        <View style={{ backgroundColor: tono('ok', 0.08), borderRadius: 14,
          borderWidth: 1, borderColor: tono('ok', 0.2),
          padding: 20, alignItems: 'center', marginBottom: 18 }}>
          <Text style={{ fontSize: 13, color: COLORS.text3, marginBottom: 6 }}>
            {falta ? 'Recibe el barbero' : 'Recibe ' + (barberos.find(function(b) { return b.bid === regBid; }) || {}).nombre}
          </Text>
          <Text style={{ fontSize: 44, color: COLORS.ok, fontWeight: '500' }}>{falta ? '—' : bb == null ? 'al guardar' : '$' + fmt(bb)}</Text>
          <Text style={{ fontSize: 15, color: COLORS.text3, marginTop: 4 }}>
            {com == null ? '' : Math.round(com * 100) + '% sobre $' + fmt(precio) + ((parseInt(regPropina) || 0) > 0 ? ' + propina' : '')}
          </Text>
        </View>

        <TouchableOpacity
          style={[{ backgroundColor: COLORS.gold, borderRadius: 14, padding: 18, alignItems: 'center' },
            falta && s.apagado, (regEnviando || preciosCargando) && { opacity: 0.55 }]}
          onPress={registrarServicioAdmin} disabled={regEnviando || preciosCargando}>
          {regEnviando || preciosCargando
            ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator color={COLORS.sobre} />
                {preciosCargando && !regEnviando && (
                  <Text style={{ fontSize: 17, color: COLORS.sobre, fontWeight: '700' }}>Actualizando precios…</Text>
                )}
              </View>
            )
            : <Text style={{ fontSize: 17, color: falta ? COLORS.text2 : COLORS.sobre, fontWeight: '700' }}>{falta || 'Registrar $' + fmt(precio + (parseInt(regPropina) || 0))}</Text>
          }
        </TouchableOpacity>
      </ScrollView>
    );
  };

  const renderRecepcion = () => {
    if (recResultado) {
      const r = recResultado;
      let titulo, detalle;
      if (r.status === 'IN_SERVICE') {
        // Unambiguous: this client is already in the chair, not waiting.
        titulo = 'Servicio iniciado con ' + (r.resolvedBarberName || '');
        detalle = r.nombre;
      } else if (r.resolvedBarberId === 'pool') {
        titulo = 'Sin barberos disponibles ahora';
        detalle = 'Cliente en cola, se asignará al primero libre';
      } else {
        titulo = 'En cola';
        detalle = 'Posición #' + r.queuePosition + ', esperando a ' + (r.resolvedBarberName || '') + ' · ~' + r.esperaMin + ' min';
      }
      return (
        <View style={s.center}>
          <Ionicons name="checkmark-circle" size={64} color={COLORS.ok} style={{ marginBottom: 12 }} />
          <Text style={{ fontSize: 20, color: COLORS.ok, fontWeight: '600' }}>
            {titulo}
          </Text>
          <Text style={{ fontSize: 15, color: COLORS.text3, marginTop: 6, textAlign: 'center', paddingHorizontal: 24 }}>
            {detalle}
          </Text>
          <TouchableOpacity style={s.recSeguir} onPress={() => onIr('local')} accessibilityRole="button">
            <Text style={{ fontSize: 17, color: COLORS.sobre, fontWeight: '700' }}>Ver las sillas</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.recOtro} onPress={() => setRecResultado(null)} accessibilityRole="button">
            <Text style={{ fontSize: 15, color: COLORS.gold, fontWeight: '700' }}>Recibir a otro cliente</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <ScrollView style={{ flex: 1, backgroundColor: COLORS.bg }}
        contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">

        <Text style={s.secLbl}>Teléfono (opcional)</Text>
        <View style={{ position: 'relative', marginBottom: 14 }}>
          <TextInput style={s.input} value={recTel}
            onChangeText={buscarTelRecepcion}
            placeholder="+56 9 1234 5678" placeholderTextColor={COLORS.text3}
            keyboardType="phone-pad" />
          {recBuscando && (
            <ActivityIndicator size="small" color={COLORS.gold}
              style={{ position: 'absolute', right: 14, top: 14 }} />
          )}
        </View>

        {recUltimaVisita && (
          <View style={{ backgroundColor: tono('ok', 0.08), borderRadius: 10,
            borderWidth: 1, borderColor: tono('ok', 0.2), padding: 12, marginBottom: 14 }}>
            <Text style={{ fontSize: 13, color: COLORS.ok, fontWeight: '600', marginBottom: 2 }}>
              Cliente conocido · {recUltimaVisita.visitas} visita{recUltimaVisita.visitas === 1 ? '' : 's'}
            </Text>
            <Text style={{ fontSize: 13, color: COLORS.text2 }}>
              {'Última visita: ' + (recUltimaVisita.relativo || '—')
                + (recUltimaVisita.barbero ? ' · ' + recUltimaVisita.barbero : '')
                + (recUltimaVisita.bebida ? ' · ' + recUltimaVisita.bebida : '')}
            </Text>
          </View>
        )}

        <Text style={s.secLbl}>Nombre *</Text>
        <TextInput style={[s.input, { marginBottom: 16 }]} value={recNombre}
          onChangeText={setRecNombre} placeholder="Nombre del cliente"
          placeholderTextColor={COLORS.text3} />

        <Text style={s.secLbl}>Barbero</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 18 }}>
          <TouchableOpacity
            style={[s.accionCard, recBid === 'any' && { borderColor: COLORS.gold, backgroundColor: tono('gold', 0.08) }]}
            onPress={function() { setRecBid('any'); }}>
            <View style={[s.accionAvatar, { backgroundColor: tono('gold', 0.18) }]}>
              <Text style={[s.accionLetra, { color: COLORS.gold }]}>⚡</Text>
            </View>
            <Text style={[s.accionNom, recBid === 'any' && { color: COLORS.gold }]}>Primer disponible</Text>
          </TouchableOpacity>
          {barberos.map(function(b) {
            return (
              <TouchableOpacity key={b.bid}
                style={[s.accionCard, recBid === b.bid && { borderColor: legible(b.color), backgroundColor: tono('gold', 0.08) }]}
                onPress={function() { setRecBid(b.bid); }}>
                <View style={[s.accionAvatar, { backgroundColor: tono(legible(b.color), 0.14) }]}>
                  <Text style={[s.accionLetra, { color: legible(b.color) }]}>{b.letra}</Text>
                </View>
                <Text style={[s.accionNom, recBid === b.bid && { color: legible(b.color) }]}>{b.nombre}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={s.secLbl}>Servicio *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -18, paddingLeft: 18, marginBottom: 16 }}>
          {SERVICIOS.filter(function(sv) { return sv.id !== 'custom'; }).map(function(sv) {
            return (
              <TouchableOpacity key={sv.id}
                style={{ width: 124, minHeight: 72, backgroundColor: recSvcNom === sv.nom ? tono('gold', 0.12) : COLORS.s2,
                  borderRadius: 12, borderWidth: 1,
                  borderColor: recSvcNom === sv.nom ? COLORS.gold : COLORS.border,
                  padding: 12, marginRight: 8, alignItems: 'center', justifyContent: 'center' }}
                onPress={function() {
                  // service is sent to POST /queue/control/checkin verbatim
                  // and matched against the servicios catalog server-side by
                  // exact string — never transform/abbreviate/retype sv.nom,
                  // it would silently break that match.
                  setRecSvcNom(sv.nom);
                }}>
                <Text style={{ fontSize: 13, color: recSvcNom === sv.nom ? COLORS.gold : COLORS.text2,
                  textAlign: 'center', fontWeight: '500' }}>{sv.nom}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <Text style={s.secLbl}>Bebida (opcional)</Text>
        <TextInput style={[s.input, { marginBottom: 20 }]} value={recBebida}
          onChangeText={setRecBebida} placeholder="Ej: Café, agua…"
          placeholderTextColor={COLORS.text3} />

        <TouchableOpacity
          style={{ backgroundColor: COLORS.gold, borderRadius: 14, padding: 18, alignItems: 'center',
            opacity: recEnviando ? 0.55 : 1 }}
          onPress={registrarRecepcion} disabled={recEnviando}>
          {recEnviando
            ? <ActivityIndicator color={COLORS.sobre} />
            : <Text style={{ fontSize: 17, color: COLORS.sobre, fontWeight: '700' }}>Recibir al cliente</Text>
          }
        </TouchableOpacity>
      </ScrollView>
    );
  };

  // ── Sillas (same data and rules as the panel and the TV) ─────────────
  // The state comes from the server. Mapping from the server's state to the words on screen:
  const etiquetaSilla = (b) => {
    if (b.state === 'cortando') return (b.estimated_end && b.remaining_min > 0)
      ? 'Cortando hasta ' + b.estimated_end : 'Cortando, termina en breve';
    if (b.state === 'espera') return 'Con cliente en espera';
    if (b.state === 'siguiente') return 'Siguiente';
    if (b.state === 'disponible') return 'Disponible';
    if (b.state === 'ausente') return 'Ausente' + (b.return_at ? ', vuelve ' + b.return_at : '');
    return '—';
  };
  // The server sends first names, not queue ids: the queue id comes from the barber list (same first name).
  const colaDe = (primerNombre) => {
    const hit = barberos.find((x) => (x.nombre || '').split(' ')[0] === primerNombre);
    return hit ? hit.queue_id : null;
  };
  const cambiarSilla = async (b, disponible) => {
    const cola = colaDe(b.first_name);
    if (!cola) { Alert.alert('No se pudo', 'No encuentro a este barbero en la lista.'); return; }
    setSillasBusy(cola);
    try {
      await api.post('/api/v2/sillas/' + encodeURIComponent(cola) + '/disponibilidad', { available: disponible });
      await cargar(true);
    } catch (e) {
      Alert.alert('No se guardó', e.message || 'Intenta de nuevo.');
    } finally {
      setSillasBusy(null);
    }
  };

  // ── Who waits for each barber (server order), and "Iniciar": reception → chair → close, all from this phone.
  const [esperan, setEsperan] = useState({});         // bid → the waiting queue entries (from /queue/control)
  const [sinBarbero, setSinBarbero] = useState([]);   // waiting for the first barber who is free
  const [iniciando, setIniciando] = useState(null);
  const iniciarSiguiente = async (bid, entry) => {
    if (iniciando) return;
    setIniciando(entry.queue_id);
    try {
      // The server does not check that the chair is empty, and the panel may have moved since the last refresh: ask again right before.
      const ctl = await fetchAutenticado('/queue/control').then((r) => r.json());
      const b = ctl && ctl.ok && ctl.barberos ? ctl.barberos[bid] : null;
      if (!b) throw new Error('No se pudo leer la cola. Intenta de nuevo.');
      if (b.enServicio) throw new Error('Esa silla ya tiene a ' + b.enServicio.client_name + '.');
      if (!(b.enEspera || []).some((e) => e.queue_id === entry.queue_id)) throw new Error(entry.client_name + ' ya no está esperando.');
      await api.updateStatus(entry.queue_id, 'IN_SERVICE');
    } catch (e) {
      Alert.alert('No se inició', e.message || 'Intenta de nuevo.');
    }
    await cargar(true);
    setIniciando(null);
  };

  // ── Cobrar (Sillas, admin): the closing sheet. The server does the closing (POST /api/v2/sillas/cobrar). ──
  const [enServicio, setEnServicio] = useState({});   // bid → the in-service queue entry (from /queue/control)
  const [cobro, setCobro] = useState(null);           // the open sheet: { barbero, entry }
  const [cobroPago, setCobroPago] = useState(null);   // no method is preselected: the cashier chooses
  const [cobroPropinaModo, setCobroPropinaModo] = useState('ninguna');
  const [cobroOtro, setCobroOtro] = useState('');
  const [cobroBusy, setCobroBusy] = useState(false);
  const [cobroMsg, setCobroMsg] = useState(null);
  const abrirCobro = (barbero, entry) => {
    setCobroPago(null); setCobroPropinaModo('ninguna'); setCobroOtro(''); setCobroMsg(null);
    setCobro({ barbero, entry });
  };
  const cerrarCobro = () => { if (!cobroBusy) setCobro(null); };
  // ── Cerrar sin cobro (Sillas, admin): a reason is required; the server audits the actor and excludes the entry from counts.
  const [sinCobro, setSinCobro] = useState(null);     // { barbero, entry } for the sheet
  const [sinCobroMotivo, setSinCobroMotivo] = useState('');
  const [sinCobroBusy, setSinCobroBusy] = useState(false);
  const [sinCobroMsg, setSinCobroMsg] = useState(null);
  const abrirSinCobro = (barbero, entry) => {
    setSinCobroMotivo(''); setSinCobroMsg(null);
    setSinCobro({ barbero, entry });
  };
  const cerrarSinCobroSheet = () => { if (!sinCobroBusy) setSinCobro(null); };
  const confirmarSinCobro = async () => {
    if (!sinCobro || sinCobroBusy) return;             // a second tap while the first is in flight does nothing
    const val = validarMotivo(sinCobroMotivo);
    if (!val.ok) { setSinCobroMsg({ texto: val.mensaje }); return; }
    setSinCobroBusy(true); setSinCobroMsg(null);
    const res = await cerrarSinCobro(fetchAutenticado, { queue_id: sinCobro.entry.id, motivo: val.motivo });
    setSinCobroBusy(false);
    if (res.estado === 'ok') {
      setSinCobro(null);
      Alert.alert('Cerrado sin cobro', 'La silla queda libre. El servicio no cuenta en las ventas ni en los tiempos.');
    } else {
      setSinCobroMsg({ texto: res.mensaje });
    }
    cargar(true);
  };
  const renderSinCobroSheet = () => {
    if (!sinCobro) return null;
    const val = validarMotivo(sinCobroMotivo);
    const largo = sinCobroMotivo.trim().length;
    return (
      <Modal visible transparent animationType="slide" onRequestClose={cerrarSinCobroSheet}>
        <View style={{ flex: 1, backgroundColor: COLORS.velo, justifyContent: 'flex-end' }}>
          <ScrollView style={{ maxHeight: '90%' }} contentContainerStyle={{ backgroundColor: COLORS.s1, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 }}>
            <Text style={s.secLbl}>Cerrar sin cobro: {sinCobro.barbero ? sinCobro.barbero.nombre : ''}</Text>
            <Text style={{ fontSize: 20, color: COLORS.text, fontWeight: '600' }}>{sinCobro.entry.client_name || 'Cliente'}</Text>
            <Text style={{ fontSize: 15, color: COLORS.text2, marginTop: 2, marginBottom: 14 }}>{sinCobro.entry.service}</Text>
            <Text style={{ fontSize: 15, color: COLORS.text3, marginBottom: 10 }}>Este servicio no se cobra. Queda fuera de las ventas, de los tiempos y de los conteos, con el motivo y tu nombre.</Text>

            <Text style={s.cardTitle}>Motivo</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              {MOTIVOS_RAPIDOS.map((m) => (
                <TouchableOpacity key={m} disabled={sinCobroBusy} onPress={() => setSinCobroMotivo(m)}
                  style={{ minHeight: 48, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 12, borderWidth: 1,
                    borderColor: sinCobroMotivo === m ? COLORS.gold : COLORS.border, backgroundColor: sinCobroMotivo === m ? tono('gold', 0.12) : COLORS.s2 }}>
                  <Text style={{ color: sinCobroMotivo === m ? COLORS.gold : COLORS.text2, fontWeight: '600' }}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput value={sinCobroMotivo} onChangeText={setSinCobroMotivo} maxLength={120} editable={!sinCobroBusy}
              placeholder="Escribe el motivo" placeholderTextColor={COLORS.text3}
              style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.s2,
                color: COLORS.text, paddingHorizontal: 12, fontSize: 17 }} />
            <Text style={{ fontSize: 13, color: COLORS.text3, marginTop: 4 }}>{largo}/120</Text>

            {!val.ok && largo > 0 && <Text style={{ fontSize: 15, color: COLORS.text2, marginTop: 8 }}>{val.mensaje}</Text>}
            {sinCobroMsg && <Text style={{ fontSize: 15, color: COLORS.red, marginTop: 10 }}>{sinCobroMsg.texto}</Text>}

            <TouchableOpacity disabled={!val.ok || sinCobroBusy} onPress={confirmarSinCobro}
              style={[{ marginTop: 16, minHeight: 52, borderRadius: 14, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
                !val.ok && s.apagado, sinCobroBusy && { opacity: 0.55 }]}>
              {sinCobroBusy
                ? <ActivityIndicator color={COLORS.sobre} />
                : <Text style={{ fontSize: 17, color: val.ok ? COLORS.sobre : COLORS.text2, fontWeight: '700' }}>Cerrar sin cobro</Text>}
            </TouchableOpacity>
            <TouchableOpacity disabled={sinCobroBusy} onPress={cerrarSinCobroSheet} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
              <Text style={{ color: COLORS.text3 }}>Volver</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    );
  };
  const confirmarCobro = async () => {
    if (!cobro || cobroBusy) return;                 // a second tap while the first is in flight does nothing
    const { barbero, entry } = cobro;
    if (!barbero || !barbero.bid) { setCobroMsg({ texto: 'No encuentro al barbero de este servicio. Revisa la silla.' }); return; }
    if (!entry.id) { setCobroMsg({ texto: 'Falta el ID del servicio. Actualiza la pantalla antes de cobrar.' }); return; }
    const propina = propinaCalculada(cobroPropinaModo, precioDelServicio(catalogo, entry.service) || 0, cobroOtro);
    const est = estadoCobro({ catalogo, servicio: entry.service, pago: cobroPago, propina, busy: false });
    if (!est.puedeConfirmar) { setCobroMsg({ texto: est.motivo }); return; }
    setCobroBusy(true); setCobroMsg(null);
    const res = await enviarCobro(fetchAutenticado, { queue_id: entry.id, bid: barbero.bid, pago: cobroPago, propina });
    setCobroBusy(false);
    if (res.estado === 'ok') {
      setCobro(null);
      Alert.alert('Cobro registrado', est.resumen.textoMonto + ' · barbero ' + est.resumen.textoBarbero + '. La silla queda libre.');
    } else {
      setCobroMsg({ texto: res.mensaje });
    }
    cargar(true);   // the card updates right after, whatever the answer was
  };
  const renderCobroSheet = () => {
    if (!cobro) return null;
    const { entry } = cobro;
    const propina = propinaCalculada(cobroPropinaModo, precioDelServicio(catalogo, entry.service) || 0, cobroOtro);
    const est = estadoCobro({ catalogo, servicio: entry.service, pago: cobroPago, propina, busy: cobroBusy });
    const fila = (etq, val, color) => (
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
        <Text style={{ fontSize: 15, color: COLORS.text2 }}>{etq}</Text>
        <Text style={{ fontSize: 15, color: color || COLORS.text, fontWeight: '600' }}>{val}</Text>
      </View>
    );
    const chip = (on, onPress, texto) => (
      <TouchableOpacity disabled={cobroBusy} onPress={onPress}
        style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 12, borderWidth: 1,
          borderColor: on ? COLORS.gold : COLORS.border, backgroundColor: on ? tono('gold', 0.12) : COLORS.s2 }}>
        <Text style={{ color: on ? COLORS.gold : COLORS.text2, fontWeight: '600' }}>{texto}</Text>
      </TouchableOpacity>
    );
    return (
      <Modal visible transparent animationType="slide" onRequestClose={cerrarCobro}>
        <View style={{ flex: 1, backgroundColor: COLORS.velo, justifyContent: 'flex-end' }}>
          <ScrollView style={{ maxHeight: '90%' }} contentContainerStyle={{ backgroundColor: COLORS.s1, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 }}>
            <Text style={s.secLbl}>Cobrar servicio de {cobro.barbero ? cobro.barbero.nombre : ''}</Text>
            <Text style={{ fontSize: 20, color: COLORS.text, fontWeight: '600' }}>{entry.client_name || 'Cliente'}</Text>
            <Text style={{ fontSize: 15, color: COLORS.text2, marginTop: 2, marginBottom: 14 }}>{entry.service}</Text>

            <Text style={s.cardTitle}>Método de pago</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {est.metodos.length === 0
                ? <Text style={{ fontSize: 15, color: COLORS.text3 }}>{catalogo && catalogo.cargando ? 'Cargando métodos de pago…' : 'Sin métodos de pago configurados.'}</Text>
                : est.metodos.map((m) => chip(cobroPago === m.clave, () => setCobroPago(m.clave),
                    m.label))}
            </View>

            <Text style={s.cardTitle}>Propina</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              {[['ninguna', 'Sin propina'], ['diez', '10 %'], ['otro', 'Otro monto']].map(([k, etq]) =>
                chip(cobroPropinaModo === k, () => setCobroPropinaModo(k), etq))}
            </View>
            {cobroPropinaModo === 'otro' && (
              <TextInput value={cobroOtro} onChangeText={(t) => setCobroOtro(t.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad" placeholder="Monto de la propina" placeholderTextColor={COLORS.text3}
                editable={!cobroBusy}
                style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.s2,
                  color: COLORS.text, paddingHorizontal: 12, fontSize: 17, marginBottom: 8 }} />
            )}

            <View style={[s.card, { marginTop: 10 }]}>
              {est.resumen ? (
                <>
                  {fila('Monto del servicio', est.resumen.textoMonto)}
                  {fila('Barbero recibe', est.resumen.textoBarbero, COLORS.ok)}
                  {fila('Negocio retiene', est.resumen.textoNegocio, COLORS.gold)}
                  {est.resumen.propina > 0 && <Text style={{ fontSize: 13, color: COLORS.text3, marginTop: 4 }}>La propina va completa al barbero.</Text>}
                </>
              ) : (
                <Text style={{ fontSize: 15, color: COLORS.text2 }}>{est.motivo}</Text>
              )}
            </View>

            {est.motivo && est.resumen && <Text style={{ fontSize: 15, color: COLORS.text3, marginTop: 10 }}>{est.motivo}</Text>}
            {cobroMsg && <Text style={{ fontSize: 15, color: COLORS.red, marginTop: 12 }}>{cobroMsg.texto}</Text>}

            <TouchableOpacity disabled={!est.puedeConfirmar || cobroBusy} onPress={confirmarCobro}
              style={[{ marginTop: 16, minHeight: 52, borderRadius: 14, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
                !est.puedeConfirmar && s.apagado, cobroBusy && { opacity: 0.55 }]}>
              {cobroBusy
                ? <ActivityIndicator color={COLORS.sobre} />
                : <Text style={{ fontSize: 17, color: est.puedeConfirmar ? COLORS.sobre : COLORS.text2, fontWeight: '700' }}>Confirmar cobro</Text>}
            </TouchableOpacity>
            <TouchableOpacity disabled={cobroBusy} onPress={cerrarCobro} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
              <Text style={{ color: COLORS.text3 }}>Cancelar</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    );
  };

  const renderSillas = () => (
    <ScrollView
      refreshControl={<RefreshControl refreshing={refreshing}
        onRefresh={() => { setRefreshing(true); cargar(true); }}
        tintColor={COLORS.gold} colors={[COLORS.gold]} />}
      contentContainerStyle={s.content}>
      <TouchableOpacity style={s.dia} onPress={() => onIr('resumen')} accessibilityRole="button" accessibilityLabel="Ver el resumen del día por barbero">
        <View style={{ flex: 1 }}>
          <Text style={s.diaVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>${fmt(resumen?.hoy?.facturado || 0)}</Text>
          <Text style={s.diaLbl}>{(resumen?.hoy?.servicios || 0) === 1 ? '1 servicio hoy' : (resumen?.hoy?.servicios || 0) + ' servicios hoy'}, ${fmt(resumen?.hoy?.total_barberos || 0)} a barberos</Text>
        </View>
        <Feather name="chevron-right" size={24} color={COLORS.text3} />
      </TouchableOpacity>
      {sillasErr && (
        <Text style={{ fontSize: 13, color: COLORS.red, marginBottom: 12 }}>
          No se pudo actualizar las sillas. Se reintenta cada 30 s.
        </Text>
      )}
      {!sillas && !sillasErr && <ActivityIndicator color={COLORS.gold} style={{ marginTop: 24 }} />}
      {sillas && (sillas.barbers || []).map((b) => {
        const ausente = b.status === 'ausente';
        const puedeAccion = ausente || b.status === 'en_turno';
        const cola = colaDe(b.first_name);
        const ocupado = sillasBusy !== null && sillasBusy === cola;
        return (
          <View key={b.first_name + '-' + b.order} style={s.silla}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text numberOfLines={1} style={{ fontSize: 20, color: COLORS.text, fontWeight: '700' }}>
                  {b.first_name}
                </Text>
                <View style={[s.sillaEstado, b.state === 'cortando' && { backgroundColor: COLORS.oroFondo },
                  (b.state === 'siguiente' || b.state === 'disponible') && { backgroundColor: tono('ok', 0.12) }]}>
                  <Text style={{ fontSize: 15, fontWeight: '700',
                    color: b.state === 'cortando' ? COLORS.oro : (b.state === 'siguiente' || b.state === 'disponible') ? COLORS.ok : COLORS.text2 }}>
                    {etiquetaSilla(b)}
                  </Text>
                </View>
              </View>
              {puedeAccion && (
              <TouchableOpacity
                disabled={!cola || ocupado}
                onPress={() => cambiarSilla(b, ausente)}
                style={[s.sillaBtn, { opacity: (!cola || ocupado) ? 0.4 : 1 }]}>
                {ocupado
                  ? <ActivityIndicator color={COLORS.gold} />
                  : <Text style={{ fontSize: 15, color: COLORS.gold, fontWeight: '700' }}>{ausente ? 'Volvió' : 'Salió'}</Text>}
              </TouchableOpacity>
              )}
            </View>
            {(esperan[b.bid] || []).length > 0 && (() => {
              const cola = esperan[b.bid], sigue = cola[0];
              const puede = !enServicio[b.bid] && b.state !== 'cortando' && b.status === 'en_turno';
              return (
                <View style={{ marginTop: 10 }}>
                  <Text style={{ fontSize: 15, color: COLORS.text2 }}>
                    Sigue <Text style={{ color: COLORS.text, fontWeight: '700' }}>{sigue.client_name}</Text>{cola.length > 1 ? ' y ' + (cola.length - 1) + ' más' : ', ' + sigue.service}
                  </Text>
                  {puede && (
                    <TouchableOpacity disabled={iniciando !== null} onPress={() => iniciarSiguiente(b.bid, sigue)} accessibilityRole="button"
                      style={[s.sillaIniciar, iniciando !== null && { opacity: 0.5 }]}>
                      {iniciando === sigue.queue_id
                        ? <ActivityIndicator color={COLORS.sobre} />
                        : <Text style={{ fontSize: 17, color: COLORS.sobre, fontWeight: '700' }} numberOfLines={1}>Iniciar a {(sigue.client_name || 'cliente').split(' ')[0]}</Text>}
                    </TouchableOpacity>
                  )}
                </View>
              );
            })()}
            {b.state === 'cortando' && (() => {
              // The queue id comes from the Sillas state (server). Without it, Cobrar stays off, with the reason shown.
              const barb = barberos.find((x) => x.bid === b.bid);
              const enCurso = barb ? enServicio[barb.bid] : null;
              // The id is the server's: queue_id of the service in progress (control board). When the Sillas state also carries
              // an id, the two must agree; otherwise Cobrar stays off with the reason.
              const id = enCurso ? enCurso.queue_id : null;
              const listo = !!id && (b.queue_id == null || b.queue_id === id);
              const motivo = !enCurso ? 'Actualiza la pantalla' : (!id ? 'Sin ID del servicio: actualiza la pantalla' : (!listo ? 'Actualiza la pantalla' : null));
              return (
                <View style={{ marginTop: 12 }}>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity disabled={!listo} onPress={() => abrirCobro(barb, { ...enCurso, id })}
                      style={[s.sillaCobrar, { opacity: listo ? 1 : 0.4 }]}>
                      <Text style={{ fontSize: 17, color: COLORS.sobre, fontWeight: '700' }}>Cobrar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity disabled={!listo} onPress={() => abrirSinCobro(barb, { ...enCurso, id })}
                      style={{ minHeight: 48, paddingHorizontal: 8, justifyContent: 'center', opacity: listo ? 1 : 0.4 }}>
                      <Text style={{ fontSize: 15, color: COLORS.text2, textDecorationLine: 'underline' }}>Cerrar sin cobro</Text>
                    </TouchableOpacity>
                  </View>
                  {motivo && <Text style={{ fontSize: 13, color: COLORS.text3, marginTop: 6 }}>{motivo}</Text>}
                </View>
              );
            })()}
          </View>
        );
      })}
      {sinBarbero.length > 0 && (
        <Text style={{ fontSize: 15, color: COLORS.text2, marginTop: 4 }}>
          {sinBarbero.length === 1 ? 'Espera al primer barbero libre: ' : 'Esperan al primer barbero libre: '}{sinBarbero.map((e) => e.client_name).join(', ')}
        </Text>
      )}
    </ScrollView>
  );

  const renderResumen = () => (
    <ScrollView
      refreshControl={<RefreshControl refreshing={refreshing}
        onRefresh={() => { setRefreshing(true); cargar(true); }}
        tintColor={COLORS.gold} colors={[COLORS.gold]} />}
    >
      <View style={s.content}>
        {/* KPIs del día */}
        <Text style={s.secLbl}>{diaTexto(hoy())}</Text>
        <View style={s.grid2}>
          <View style={[s.statCard, s.statGold]}>
            <Text style={[s.statVal, { color: COLORS.gold }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {resumen?.hoy?.servicios || 0}
            </Text>
            <Text style={s.statLbl}>Servicios</Text>
          </View>
          <View style={[s.statCard, s.statGreen]}>
            <Text style={[s.statVal, { color: COLORS.ok }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              ${fmt(resumen?.hoy?.facturado || 0)}
            </Text>
            <Text style={s.statLbl}>Facturado</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>${fmt(resumen?.hoy?.total_barberos || 0)}</Text>
            <Text style={s.statLbl}>A barberos</Text>
          </View>
        </View>

        {/* Resumen por barbero hoy */}
        <Text style={[s.secLbl, { marginTop: 24 }]}>Hoy por barbero</Text>
        {barberos.map(b => {
          const svcB  = kpisHoy[b.bid]?.svc || 0;
          const bbB   = kpisHoy[b.bid]?.bb  || 0;
          return (
            <View key={b.bid} style={[s.barberoPerfil, { marginBottom: 8 }]}>
              <View style={[s.accionAvatar, { backgroundColor: tono(legible(b.color), 0.14), width: 44, height: 44, borderRadius: 22 }]}>
                <Text style={[s.accionLetra, { color: legible(b.color), fontSize: 20 }]}>{b.letra}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.barberoPNom}>{b.nombre}</Text>
                <Text style={s.barberoPSub}>{svcB} {svcB === 1 ? 'servicio' : 'servicios'} · ${fmt(bbB)} para {b.nombre.split(' ')[0]}</Text>
              </View>
            </View>
          );
        })}

      </View>
    </ScrollView>
  );

  const renderMas = () => (
    <ScrollView style={s.scroll} contentContainerStyle={s.content}>
      {nav.dentro.registrar && <Opcion icono="plus-circle" titulo="Registrar una venta" detalle="Un servicio que no pasó por una silla" onPress={() => onIr('registrar')} />}
      {hayWidget() && <Opcion icono="smartphone" titulo="Widget de este teléfono" detalle="El resumen del día en tu pantalla de inicio" onPress={() => onIr('widget')} />}
      <Opcion icono="shield" titulo="Equipos con huella" detalle="Quién entra como administrador sin PIN" onPress={() => onIr('huellas')} />
      <View style={{ marginBottom: 24 }}><SelectorTema /></View>
      <Opcion icono="log-out" titulo="Cerrar sesión" peligro onPress={() => preguntarSalir(onLogout)} />
    </ScrollView>
  );

  const renderAgenda = () => {
    const todasCitas = barberos.flatMap(b =>
      (agendaHoy[b.bid] || []).map(a => ({ ...a, _barb: b }))
    ).sort((a, b) => (a.hora_inicio || '').localeCompare(b.hora_inicio || ''));

    const proximasCount = todasCitas.filter(a => {
      const m = minsHasta(a.hora_inicio);
      return m !== null && m >= 0 && m <= 30;
    }).length;

    return (
      <ScrollView style={s.scroll}>
        <View style={s.content}>
          {proximasCount > 0 && (
            <View style={s.agAlerta}>
              <Text style={s.agAlertaTxt}>
                {proximasCount} cita{proximasCount > 1 ? 's' : ''} en los próximos 30 min
              </Text>
            </View>
          )}
          {todasCitas.length === 0 && (
            <View style={s.empty}>
              <Text style={s.emptyTxt}>Sin citas agendadas hoy</Text>
            </View>
          )}
          {todasCitas.map(cita => {
            const b     = cita._barb;
            const m     = minsHasta(cita.hora_inicio);
            const key   = 'apt_' + cita.id;
            const isPend  = agendaPend.has(key);
            const horaStr = cita.hora_inicio?.slice(0, 5) || '—';
            const esProx  = m !== null && m >= 0 && m <= 30;
            const minsLbl = m === null ? '' : m <= 0 ? ' · ahora' : m < 60 ? ` · en ${m} min` : '';
            return (
              <View key={key} style={[s.agCard, esProx && s.agCardProx]}>
                <View style={s.agCardHead}>
                  <View style={s.agHoraBox}>
                    <Text style={s.agHoraTxt}>{horaStr}</Text>
                  </View>
                  {esProx && (
                    <View style={s.agProxBadge}>
                      <Text style={s.agProxTxt}>{minsLbl.replace(' · ', '')}</Text>
                    </View>
                  )}
                  <View style={[s.agBarbChip, { backgroundColor: tono(legible(b.color), 0.14) }]}>
                    <Text style={[s.agBarbTxt, { color: legible(b.color) }]}>{b.nombre}</Text>
                  </View>
                </View>
                <Text style={s.agNom}>{cita.client_name}</Text>
                <Text style={s.agSvc}>{cita.svc_nom}</Text>
                {cita.client_phone ? <Text style={s.agPhone}>{cita.client_phone}</Text> : null}
                <TouchableOpacity
                  style={[s.agBtnCola, isPend && { opacity: 0.4 }]}
                  onPress={() => handlePasarAColaAdmin(cita, b)}
                  disabled={isPend}
                >
                  <Text style={s.agBtnColaTxt}>
                    {isPend ? 'Agregando…' : '↓  Cliente llegó · Pasar a cola'}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      </ScrollView>
    );
  };

  const dentro = nav.dentro[pantalla];
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      {dentro && <Volver titulo={dentro.titulo} onVolver={() => onIr(dentro.padre)} />}

      {/* Contenido */}
      <View style={{ flex: 1 }}>
        {loading ? (
          <View style={s.center}><ActivityIndicator size="large" color={COLORS.gold} /></View>
        ) : (
          pantalla === 'local'     ? renderSillas()    :
          pantalla === 'resumen'   ? renderResumen()   :
          pantalla === 'agenda'    ? renderAgenda()    :
          pantalla === 'recibir'   ? renderRecepcion() :
          pantalla === 'horario' || pantalla === 'corregir'
            ? <HorarioAdmin registrosHoy={regsHoy} modo={pantalla === 'corregir' ? 'corregir' : 'marcar'} onCorregir={() => onIr('corregir')} /> :
          pantalla === 'registrar' ? renderRegistrar() :
          pantalla === 'huellas'   ? <Huellas /> :
          pantalla === 'widget'    ? <ScrollView style={s.scroll} contentContainerStyle={s.contentWidget}><TarjetaWidget /></ScrollView> :
          renderMas()
        )}
      </View>

      <BarraAbajo tabs={nav.tabs} activa={pestanaDe(nav, pantalla)} onIr={onIr} avisos={{ agenda: badgeAgenda }} />

      {renderCobroSheet()}
      {renderSinCobroSheet()}
    </View>
  );
}

const s = hoja(() => ({
  content:  { padding: 18, paddingBottom: 32 },
  contentWidget: { paddingHorizontal: 18, paddingBottom: 32 },
  center:   { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty:    { alignItems: 'center', paddingVertical: 60 },
  emptyTxt: { fontSize: 17, color: COLORS.text3 },

  secLbl:   { fontSize: 15, color: COLORS.text, marginBottom: 12, fontWeight: '700' },

  grid2:    { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 4 },
  statCard: { flex: 1, minWidth: '45%', backgroundColor: COLORS.s2,
    borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 16 },
  statGreen:{ backgroundColor: tono('ok', 0.07), borderColor: tono('ok', 0.2) },
  statGold: { backgroundColor: tono('gold', 0.07), borderColor: tono('gold', 0.2) },
  statVal:  { fontSize: 20, color: COLORS.text, fontFamily: 'Montserrat_700Bold' },
  statLbl:  { fontSize: 13, color: COLORS.text3, marginTop: 4, fontFamily: 'Montserrat_400Regular' },

  // Two per row: the old flex:1 row squeezed 4-5 cards into ~60px each and broke names mid-word
  accionCard: { width: '48%', flexGrow: 0, marginBottom: 8, backgroundColor: COLORS.s2, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.border, padding: 14, alignItems: 'center' },
  accionAvatar: { width: 48, height: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  accionLetra: { fontSize: 20, fontWeight: '700' },
  accionNom:  { fontSize: 15, color: COLORS.text, fontWeight: '600', textAlign: 'center' },


  rowBetween: { flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 14 },



  barberoPerfil: { flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, padding: 16, marginBottom: 10 },
  barberoPNom: { fontSize: 20, color: COLORS.text, fontWeight: '600' },
  barberoPSub: { fontSize: 13, color: COLORS.text3, marginTop: 2 },
  btnBarberoAcc: { paddingHorizontal: 12, paddingVertical: 7,
    backgroundColor: COLORS.s2, borderRadius: 10, borderWidth: 1,
    borderColor: COLORS.border },
  btnBarberoAccTxt: { fontSize: 13, color: COLORS.text2, fontWeight: '600' },

  silla:       { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 14, marginBottom: 10 },
  sillaEstado: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginTop: 6, marginLeft: -2, backgroundColor: COLORS.s3 },
  sillaBtn:    { borderWidth: 1.5, borderColor: COLORS.gold, borderRadius: 12, minHeight: 48, minWidth: 84, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  recSeguir: { minHeight: 52, alignSelf: 'stretch', marginHorizontal: 28, marginTop: 24, borderRadius: 14, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
  recOtro: { minHeight: 48, alignSelf: 'stretch', marginHorizontal: 28, marginTop: 6, alignItems: 'center', justifyContent: 'center' },
  sillaIniciar: { minHeight: 48, borderRadius: 12, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center', marginTop: 10, paddingHorizontal: 12 },
  sillaCobrar: { flex: 1, minHeight: 48, borderRadius: 12, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },

  card:     { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, padding: 18 },
  cardTitle:{ fontSize: 17, color: COLORS.text, marginBottom: 14, fontWeight: '700' },

  // The day on top of Local
  dia:      { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 16, paddingVertical: 10, marginBottom: 12 },
  diaLbl:   { fontSize: 13, color: COLORS.text2 },
  diaVal:   { fontSize: 26, color: COLORS.ok, fontFamily: 'Montserrat_700Bold', marginVertical: 2 },

  // A button that still needs something: it stays readable, because it says what is missing
  apagado:  { backgroundColor: COLORS.s3, borderWidth: 1, borderColor: COLORS.border2 },

  input:     { backgroundColor: COLORS.s2, borderRadius: 10, borderWidth: 1,
    borderColor: COLORS.border2, color: COLORS.text, fontSize: 17, padding: 14 },
  scroll:    { flex: 1, backgroundColor: COLORS.bg },

  // ── Agenda tab ───────────────────────────────────────────────
  agAlerta:  { backgroundColor: COLORS.oroFondo, borderRadius: 12, padding: 14,
    marginBottom: 16, borderWidth: 1, borderColor: COLORS.gold3 },
  agAlertaTxt: { color: COLORS.oro, fontSize: 15, fontWeight: '600' },

  agCard:    { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, padding: 14, marginBottom: 10 },
  agCardProx:{ borderColor: COLORS.oroBorde, borderWidth: 2 },

  agCardHead:{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' },
  agHoraBox: { width: 52, height: 34, borderRadius: 10, backgroundColor: tono('blue', 0.12),
    alignItems: 'center', justifyContent: 'center' },
  agHoraTxt: { fontSize: 15, color: COLORS.blue, fontWeight: '700' },

  agProxBadge: { backgroundColor: COLORS.oroFondo, borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: COLORS.oroBorde },
  agProxTxt:   { fontSize: 13, color: COLORS.oro, fontWeight: '700' },

  agBarbChip:{ marginLeft: 'auto', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5 },
  agBarbTxt: { fontSize: 13, fontWeight: '700' },

  agNom:  { fontSize: 17, color: COLORS.text, fontWeight: '600', marginBottom: 3 },
  agSvc:  { fontSize: 15, color: COLORS.text2, marginBottom: 6 },
  agPhone:{ fontSize: 13, color: COLORS.text3, marginBottom: 10 },

  agBtnCola:    { backgroundColor: tono('blue', 0.1), borderRadius: 12,
    paddingVertical: 13, alignItems: 'center',
    borderWidth: 1, borderColor: tono('blue', 0.3), marginTop: 2 },
  agBtnColaTxt: { fontSize: 17, color: COLORS.blue, fontWeight: '600' },
}));
