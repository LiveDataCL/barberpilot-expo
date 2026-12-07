import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, ActivityIndicator, TextInput, Alert,
  Dimensions, Modal, Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { API_URL, COLORS, fmt, fmtM, hoy, SERVICIOS_FALLBACK } from '../constants';
import CampoTelefono from '../components/CampoTelefono';
import { telefonoCompleto } from '../services/telefonoInput';
import HorarioAdmin from '../components/HorarioAdmin';
import { useBarberos } from '../hooks/useBarberos';
import { api, fetchAutenticado } from '../services/api';
import { kpisPorBarbero } from '../services/kpisBarberos';
import { precioDelServicio, propinaCalculada, estadoCobro, enviarCobro, cerrarSinCobro, validarMotivo, MOTIVOS_RAPIDOS, esSinServicio } from '../services/cobro';
import { insigniasCola, serviciosElegibles, registrarConCola, mensajeDeError } from '../services/colaQr';
import preguntarOtroCliente from '../components/preguntarOtroCliente';
import { botonesPago, comisionPreview, etiquetaPago } from '../services/pagos';
import { presenciaPreseleccionada, cuerpoConLealtad, cuerpoReenvioConEleccion, opcionesDeConflicto, textoLealtadCobro, textoLlegadaRecepcion, textoCobroRegistrado, TITULO_CONFLICTO, TEXTO_ENTRADA_ABIERTA, textoAvisoEntradaAbierta, debeOfrecerRegistroManual, textoPreguntaRegistroManual, TEXTO_SIN_SELLO_MANUAL, textoYaSelloHoy } from '../services/presenciaLogica';
import LoyaltyQrScreen from './LoyaltyQrScreen';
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

const TABS_ADMIN = [
  { id: 'resumen',    label: 'Resumen',   icon: 'stats-chart-outline' },
  { id: 'recepcion',  label: 'Recepción', icon: 'notifications-outline' },
  { id: 'sillas',     label: 'Sillas',    icon: 'cut-outline' },
  { id: 'registrar',  label: 'Registrar', icon: 'add-circle-outline' },
  { id: 'qr',         label: 'QR',        icon: 'qr-code-outline' },
  { id: 'horario',    label: 'Horario',   icon: 'time-outline' },
  { id: 'agenda',     label: 'Agenda',    icon: 'calendar-outline' },
];

export default function AdminScreen({ onLogout, catalogo }) {
  // Live catalog when available; SERVICIOS_FALLBACK only as last resort.
  const SERVICIOS = (catalogo?.servicios && catalogo.servicios.length > 0) ? catalogo.servicios : SERVICIOS_FALLBACK;
  const preciosCargando = !catalogo || catalogo.cargando === true;
  // Sillas: the board state of each barber (GET /api/v2/sillas/estado), refreshed with the screen's 30 s cargar()
  const [sillas, setSillas] = useState(null);
  const [sillasErr, setSillasErr] = useState(null);
  const [sillasBusy, setSillasBusy] = useState(null);
  const [tab, setTab]             = useState('resumen');
  const [resumen, setResumen]     = useState(null);
  const [regsHoy, setRegsHoy]     = useState([]);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Registro de servicio por admin
  const [regBid,     setRegBid]     = useState('b1');
  const [regSid,     setRegSid]     = useState('s01');
  const [regPago,    setRegPago]    = useState('efectivo');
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
  // Keyboard: the phone field of the open screen (Recepción or the Cobrar picker) is scrolled above the keyboard.
  const recScrollRef = useRef(null);      // Recepción's ScrollView
  const yRecTelRef = useRef(null);        // y of the Recepción phone block inside that ScrollView
  const sheetRef = useRef(null);          // the Cobrar picker's ScrollView (inside its Modal)
  const yManualRef = useRef(null);        // y of the manual-phone block inside that ScrollView
  const campoActivo = useRef(null);       // 'rec' | 'cobro' | null: which phone field has the focus
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      if (campoActivo.current === 'rec' && recScrollRef.current && yRecTelRef.current != null) {
        recScrollRef.current.scrollTo({ y: Math.max(0, yRecTelRef.current - 24), animated: true });
      }
      if (campoActivo.current === 'cobro' && sheetRef.current && yManualRef.current != null) {
        sheetRef.current.scrollTo({ y: Math.max(0, yManualRef.current - 24), animated: true });
      }
    });
    return () => sub.remove();
  }, []);
  const [recNombre,       setRecNombre]       = useState('');
  const [recBuscando,     setRecBuscando]     = useState(false);
  const [recUltimaVisita, setRecUltimaVisita] = useState(null);
  const [recBid,          setRecBid]          = useState(null);
  const [recSvcNom,       setRecSvcNom]       = useState(null);
  const [recBebida,       setRecBebida]       = useState('');
  const [recEnviando,     setRecEnviando]     = useState(false);
  const [recResultado,    setRecResultado]    = useState(null);
  const recLookupTimer = useRef(null);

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
      Alert.alert('Error', e.detalle || e.message || 'No se pudo agregar a la cola.');
    } finally {
      setAgendaPend(p => { const n = new Set(p); n.delete(key); return n; });
    }
  };


  // ── RENDER TABS ─────────────────────────────────────────────

  const registrarServicioAdmin = async () => {
    const svc = SERVICIOS.find(s => s.id === regSid) || SERVICIOS[0];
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
      const res = await registrarConCola(api.registrar, reg, preguntarOtroCliente);
      if (res.error === 'cancelado') { setRegEnviando(false); return; }
      if (!res.ok) {
        Alert.alert('No se registró', res.error === 'duplicate' ? 'Ese servicio ya estaba registrado.' : 'Intenta de nuevo.');
      } else {
        setRegExito(true);
        setRegPropina(''); setRegCustomNom(''); setRegCustomPrecio('');
        await sendPushToBarber(regBid, '✂️ Nuevo servicio', svc.id==='custom' ? regCustomNom : svc.nom);
        setTimeout(() => setRegExito(false), 2500);
        cargar(true);
      }
    } catch (e) { Alert.alert('Error al registrar', mensajeDeError(e)); }
    setRegEnviando(false);
  };

  // ── Recepción: buscar cliente por teléfono (debounced, público) ──────────
  const buscarTelRecepcion = (tel) => {
    setRecTel(tel);
    setRecUltimaVisita(null);
    if (recLookupTimer.current) clearTimeout(recLookupTimer.current);
    const completo = telefonoCompleto(tel);   // only a complete number is looked up
    if (!completo) { setRecBuscando(false); return; }
    recLookupTimer.current = setTimeout(async () => {
      setRecBuscando(true);
      try {
        // With the staff session the server answers the customer's name and visits; without it, only that the phone is known.
        const r = await fetchAutenticado(`/clientes/lookup?phone=${encodeURIComponent(completo)}`).then(x => x.json());
        if (r.ok && r.found && r.cliente) {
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
  // forzar: true = the staff chose to go on (a scan row is reused by the server); 'otra' = another person with that phone.
  // A failed pre-check never blocks (the warning is informative).
  const registrarRecepcion = async (forzar) => {
    if (!recNombre.trim()) { Alert.alert('Falta el nombre'); return; }
    if (!recBid) { Alert.alert('Elige un barbero'); return; }
    if (!recSvcNom) { Alert.alert('Elige un servicio'); return; }
    const telRec = telefonoCompleto(recTel);   // a partial number is never sent
    if (forzar !== true && forzar !== 'otra' && telRec) {
      let aviso = null;
      try {
        const j = await fetchAutenticado('/queue/control/abierta-hoy?phone=' + encodeURIComponent(telRec)).then(r => r.json());
        if (j && j.ok && j.abierta) aviso = j;
      } catch (e) { aviso = null; }
      if (aviso && aviso.por_escaneo) {
        Alert.alert('Ya está en la lista', 'Ese teléfono se anotó escaneando: ' + (aviso.nombre || '—') + '.', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Es otra persona', onPress: () => registrarRecepcion('otra') },
          { text: 'Es la misma', onPress: () => registrarRecepcion(true) },
        ]);
        return;
      }
      if (aviso) {
        Alert.alert(TEXTO_ENTRADA_ABIERTA, textoAvisoEntradaAbierta(aviso.nombre, aviso.barbero), [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Continuar', onPress: () => registrarRecepcion(true) },
        ]);
        return;
      }
    }
    setRecEnviando(true);
    try {
      const body = {
        client_name: recNombre.trim(),
        phone: telRec,
        bid: recBid,
        // Sent verbatim — matched against the servicios catalog server-side
        // by exact string. Never transform/abbreviate/retype this value,
        // it would silently break that downstream match and any duration
        // analytics keyed off the exact service name.
        service: recSvcNom,
        bebida: recBebida.trim() || null,
        bebida_es_otro: !!recBebida.trim(),
        ...(forzar === 'otra' ? { otra_persona: true } : {}),
      };
      const res = await fetchAutenticado('/queue/control/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }).then(r => r.json());
      if (!res.ok) {
        Alert.alert('Error', res.detalle || res.error || 'No se pudo registrar');
        setRecEnviando(false);
        return;
      }
      setRecResultado({
        reutilizada: !!res.reutilizada,
        presenciaHoy: !!res.presencia_hoy,
        nombre: recNombre.trim(),
        status: res.status,
        resolvedBarberId: res.resolved_barber_id,
        resolvedBarberName: res.resolved_barber_name,
        queuePosition: res.queue_position,
        esperaMin: res.estimated_wait_min,
      });
      setRecTel(''); setRecNombre(''); setRecBid(null); setRecSvcNom(null); setRecBebida('');
      setRecUltimaVisita(null);
    } catch (e) {
      Alert.alert('Error de conexión', e.message || '');
    }
    setRecEnviando(false);
  };

  const sendPushToBarber = async (bid, title, body) => {
    try {
      await fetch(`${API_URL}/push/test`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ bid, title, body }),
      });
    } catch {}
  };

  const renderRegistrar = () => {
    const svc    = SERVICIOS.find(s => s.id === regSid) || SERVICIOS[0];
    const precio = svc.id === 'custom' ? (parseInt(regCustomPrecio) || 0) : svc.precio;
    // Preview from the server's rates; "Recibe" = commission + tip, shown as such.
    const prevV  = comisionPreview(catalogo, regPago, precio);
    const com    = prevV ? prevV.com : null;
    const bb     = prevV ? prevV.bb + (parseInt(regPropina) || 0) : null;
    const PAGOS  = botonesPago(catalogo);
    if (regExito) {
      return (
        <View style={s.center}>
          <Text style={{ fontSize: 48, marginBottom: 12 }}>OK</Text>
          <Text style={{ fontSize: 20, color: COLORS.ok, fontWeight: '600' }}>Registrado</Text>
          <Text style={{ fontSize: 14, color: COLORS.text3, marginTop: 6 }}>
            Asignado a {barberos.find(b => b.bid === regBid) ? barberos.find(b => b.bid === regBid).nombre : regBid}
          </Text>
        </View>
      );
    }
    return (
      <ScrollView style={{ flex: 1, backgroundColor: COLORS.bg }}
        contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">

        <Text style={s.secLbl}>ASIGNAR A BARBERO</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 18 }}>
          {barberos.map(function(b) {
            return (
              <TouchableOpacity key={b.bid}
                style={[s.accionCard, regBid === b.bid && { borderColor: b.color, backgroundColor: 'rgba(201,168,76,.08)' }]}
                onPress={function() { setRegBid(b.bid); }}>
                <View style={[s.accionAvatar, { backgroundColor: b.bg }]}>
                  <Text style={[s.accionLetra, { color: b.color }]}>{b.letra}</Text>
                </View>
                <Text style={[s.accionNom, regBid === b.bid && { color: b.color }]}>{b.nombre}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={s.secLbl}>SERVICIO</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -18, paddingLeft: 18, marginBottom: 16 }}>
          {SERVICIOS.filter(function(sv) { return sv.id !== 'custom'; }).map(function(sv) {
            return (
              <TouchableOpacity key={sv.id}
                style={{ width: 105, backgroundColor: regSid === sv.id ? 'rgba(201,168,76,.12)' : COLORS.s2,
                  borderRadius: 12, borderWidth: 1,
                  borderColor: regSid === sv.id ? COLORS.gold : COLORS.border,
                  padding: 12, marginRight: 8, alignItems: 'center' }}
                onPress={function() { setRegSid(sv.id); }}>
                <Text style={{ fontSize: 12, color: regSid === sv.id ? COLORS.gold : COLORS.text2,
                  textAlign: 'center', fontWeight: '500', marginBottom: 4 }}>{sv.nom}</Text>
                <Text style={{ fontSize: 14, color: regSid === sv.id ? COLORS.gold2 : COLORS.text3,
                  fontWeight: '600' }}>{'$' + sv.precio / 1000 + 'K'}</Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={{ width: 105, backgroundColor: regSid === 'custom' ? 'rgba(201,168,76,.12)' : COLORS.s2,
              borderRadius: 12, borderWidth: 1,
              borderColor: regSid === 'custom' ? COLORS.gold : COLORS.border,
              padding: 12, marginRight: 18, alignItems: 'center' }}
            onPress={function() { setRegSid('custom'); }}>
            <Text style={{ fontSize: 12, color: regSid === 'custom' ? COLORS.gold : COLORS.text2,
              textAlign: 'center', fontWeight: '500', marginBottom: 4 }}>Especial</Text>
            <Text style={{ fontSize: 14, color: COLORS.text3 }}>Libre</Text>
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

        <Text style={s.secLbl}>FORMA DE PAGO</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
          {PAGOS.map(function(p) {
            return (
              <TouchableOpacity key={p.id}
                style={{ flex: 1, padding: 12, borderRadius: 12, borderWidth: 1.5,
                  alignItems: 'center',
                  borderColor: regPago === p.id ? p.color : COLORS.border2,
                  backgroundColor: regPago === p.id ? 'rgba(77,184,122,.08)' : COLORS.s2 }}
                onPress={function() { setRegPago(p.id); }}>
                <Text style={{ fontSize: 12, color: regPago === p.id ? p.color : COLORS.text2,
                  fontWeight: '600' }}>{p.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={s.secLbl}>PROPINA (OPCIONAL)</Text>
        <TextInput style={[s.input, { marginBottom: 16 }]} value={regPropina}
          onChangeText={setRegPropina} placeholder="$0"
          placeholderTextColor={COLORS.text3} keyboardType="numeric" />

        <View style={{ backgroundColor: 'rgba(77,184,122,.08)', borderRadius: 14,
          borderWidth: 1, borderColor: 'rgba(77,184,122,.2)',
          padding: 20, alignItems: 'center', marginBottom: 18 }}>
          <Text style={{ fontSize: 11, color: COLORS.text3, letterSpacing: 2,
            textTransform: 'uppercase', marginBottom: 6 }}>
            {'RECIBE ' + (barberos.find(function(b) { return b.bid === regBid; }) || {}).nombre}
          </Text>
          <Text style={{ fontSize: 40, color: COLORS.ok, fontWeight: '500' }}>{bb == null ? 'al guardar' : '$' + fmt(bb)}</Text>
          <Text style={{ fontSize: 13, color: COLORS.text3, marginTop: 4 }}>
            {com == null ? '' : Math.round(com * 100) + '% sobre $' + fmt(precio) + ((parseInt(regPropina) || 0) > 0 ? ' + propina' : '')}
          </Text>
        </View>

        <TouchableOpacity
          style={{ backgroundColor: COLORS.gold, borderRadius: 14, padding: 18, alignItems: 'center',
            opacity: (regEnviando || preciosCargando) ? 0.55 : 1 }}
          onPress={registrarServicioAdmin} disabled={regEnviando || preciosCargando}>
          {regEnviando || preciosCargando
            ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator color={COLORS.bg} />
                {preciosCargando && !regEnviando && (
                  <Text style={{ fontSize: 15, color: COLORS.bg, fontWeight: '700' }}>Actualizando precios…</Text>
                )}
              </View>
            )
            : <Text style={{ fontSize: 17, color: COLORS.bg, fontWeight: '700' }}>Registrar servicio</Text>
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
      // The confirmation stays until the staff taps OK (no timer). The loyalty line is its own block, so it is read.
      const lineaLealtad = r.presenciaHoy ? textoLlegadaRecepcion(true) : '';
      return (
        <View style={s.center}>
          <Text style={{ fontSize: 48, marginBottom: 12 }}>OK</Text>
          <Text style={{ fontSize: 20, color: COLORS.ok, fontWeight: '600' }}>
            {titulo}
          </Text>
          <Text style={{ fontSize: 14, color: COLORS.text3, marginTop: 6, textAlign: 'center', paddingHorizontal: 24 }}>
            {detalle}
          </Text>
          {r.reutilizada && (
            <Text style={{ fontSize: 14, color: COLORS.text2, marginTop: 8, textAlign: 'center', paddingHorizontal: 24 }}>
              Ya estaba en la lista (escaneó el código): se actualizó su turno, sin duplicarlo.
            </Text>
          )}
          {!!lineaLealtad && (
            <View accessibilityRole="text" style={{ marginTop: 16, marginHorizontal: 24, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: COLORS.gold, backgroundColor: 'rgba(201,168,76,.12)' }}>
              <Text style={{ fontSize: 16, color: COLORS.gold, fontWeight: '600', textAlign: 'center' }}>{lineaLealtad}</Text>
            </View>
          )}
          <TouchableOpacity onPress={() => setRecResultado(null)} accessibilityRole="button"
            style={{ marginTop: 22, minHeight: 48, paddingHorizontal: 32, justifyContent: 'center', borderRadius: 12, backgroundColor: COLORS.gold }}>
            <Text style={{ color: COLORS.bg, fontWeight: '700', fontSize: 16 }}>OK</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <ScrollView ref={recScrollRef} style={{ flex: 1, backgroundColor: COLORS.bg }}
        contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">

        <Text style={s.secLbl}>TELÉFONO (OPCIONAL)</Text>
        <View style={{ position: 'relative', marginBottom: 14 }} onLayout={(e) => { yRecTelRef.current = e.nativeEvent.layout.y; }}>
          <CampoTelefono valor={recTel}
            onChangeDigitos={buscarTelRecepcion}
            onFocus={() => { campoActivo.current = 'rec'; }}
            onBlur={() => { campoActivo.current = null; }}
            style={s.input} />
          {recBuscando && (
            <ActivityIndicator size="small" color={COLORS.gold}
              style={{ position: 'absolute', right: 14, top: 14 }} />
          )}
        </View>

        {recUltimaVisita && (
          <View style={{ backgroundColor: 'rgba(77,184,122,.08)', borderRadius: 10,
            borderWidth: 1, borderColor: 'rgba(77,184,122,.2)', padding: 12, marginBottom: 14 }}>
            <Text style={{ fontSize: 12, color: COLORS.ok, fontWeight: '600', marginBottom: 2 }}>
              Cliente conocido · {recUltimaVisita.visitas} visita{recUltimaVisita.visitas === 1 ? '' : 's'}
            </Text>
            <Text style={{ fontSize: 12, color: COLORS.text2 }}>
              {'Última visita: ' + (recUltimaVisita.relativo || '—')
                + (recUltimaVisita.barbero ? ' · ' + recUltimaVisita.barbero : '')
                + (recUltimaVisita.bebida ? ' · ' + recUltimaVisita.bebida : '')}
            </Text>
          </View>
        )}

        <Text style={s.secLbl}>NOMBRE *</Text>
        <TextInput style={[s.input, { marginBottom: 16 }]} value={recNombre}
          onChangeText={setRecNombre} placeholder="Nombre del cliente"
          placeholderTextColor={COLORS.text3} />

        <Text style={s.secLbl}>BARBERO</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 18 }}>
          <TouchableOpacity
            style={[s.accionCard, recBid === 'any' && { borderColor: COLORS.gold, backgroundColor: 'rgba(201,168,76,.08)' }]}
            onPress={function() { setRecBid('any'); }}>
            <View style={[s.accionAvatar, { backgroundColor: 'rgba(201,168,76,.18)' }]}>
              <Text style={[s.accionLetra, { color: COLORS.gold }]}>⚡</Text>
            </View>
            <Text style={[s.accionNom, recBid === 'any' && { color: COLORS.gold }]}>Primer disponible</Text>
          </TouchableOpacity>
          {barberos.map(function(b) {
            return (
              <TouchableOpacity key={b.bid}
                style={[s.accionCard, recBid === b.bid && { borderColor: b.color, backgroundColor: 'rgba(201,168,76,.08)' }]}
                onPress={function() { setRecBid(b.bid); }}>
                <View style={[s.accionAvatar, { backgroundColor: b.bg }]}>
                  <Text style={[s.accionLetra, { color: b.color }]}>{b.letra}</Text>
                </View>
                <Text style={[s.accionNom, recBid === b.bid && { color: b.color }]}>{b.nombre}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={s.secLbl}>SERVICIO *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -18, paddingLeft: 18, marginBottom: 16 }}>
          {SERVICIOS.filter(function(sv) { return sv.id !== 'custom'; }).map(function(sv) {
            return (
              <TouchableOpacity key={sv.id}
                style={{ width: 105, backgroundColor: recSvcNom === sv.nom ? 'rgba(201,168,76,.12)' : COLORS.s2,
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
                <Text style={{ fontSize: 12, color: recSvcNom === sv.nom ? COLORS.gold : COLORS.text2,
                  textAlign: 'center', fontWeight: '500' }}>{sv.nom}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <Text style={s.secLbl}>BEBIDA (OPCIONAL)</Text>
        <TextInput style={[s.input, { marginBottom: 20 }]} value={recBebida}
          onChangeText={setRecBebida} placeholder="Ej: Café, agua…"
          placeholderTextColor={COLORS.text3} />

        <TouchableOpacity
          style={{ backgroundColor: COLORS.gold, borderRadius: 14, padding: 18, alignItems: 'center',
            opacity: recEnviando ? 0.55 : 1 }}
          onPress={() => registrarRecepcion(false)} disabled={recEnviando}>
          {recEnviando
            ? <ActivityIndicator color={COLORS.bg} />
            : <Text style={{ fontSize: 17, color: COLORS.bg, fontWeight: '700' }}>Registrar e iniciar</Text>
          }
        </TouchableOpacity>
      </ScrollView>
    );
  };

  // ── Sillas (same data and rules as the panel and the TV) ─────────────
  // The state comes from the server. Mapping from the server's state to the words on screen:
  const etiquetaSilla = (b) => {
    if (b.state === 'cortando') return (b.estimated_end && b.remaining_min > 0)
      ? 'Cortando · termina ~' + b.estimated_end : 'Cortando · termina en breve';
    if (b.state === 'espera') return 'Con cliente en espera';
    if (b.state === 'siguiente') return 'Siguiente';
    if (b.state === 'disponible') return 'Disponible';
    if (b.state === 'ausente') return 'Ausente' + (b.return_at ? ' · vuelve ~' + b.return_at : '');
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

  // ── Cobrar (Sillas, admin): the closing sheet. The server does the closing (POST /api/v2/sillas/cobrar). ──
  const [enServicio, setEnServicio] = useState({});   // bid → the in-service queue entry (from /queue/control)
  const [cobro, setCobro] = useState(null);           // the open sheet: { barbero, entry }
  const [cobroPago, setCobroPago] = useState(null);   // no method is preselected: the cashier chooses
  const [cobroServicio, setCobroServicio] = useState(null);   // only for a row without service (joined by scan)
  const [cobroPropinaModo, setCobroPropinaModo] = useState('ninguna');
  const [cobroOtro, setCobroOtro] = useState('');
  const [cobroBusy, setCobroBusy] = useState(false);
  const [cobroMsg, setCobroMsg] = useState(null);
  const [cobroPresentes, setCobroPresentes] = useState(null);   // null: loyalty off or not loaded
  const [cobroEleccion, setCobroEleccion] = useState(null);     // { tipo: 'presencia'|'manual'|'sin', presencia_id? } | null
  const [cobroManualTel, setCobroManualTel] = useState('');
  const [cobroManualPrev, setCobroManualPrev] = useState(null);
  const [cobroManualVista, setCobroManualVista] = useState(null);   // { telefono, nombre, ultimos4 } of the last preview
  // Presences of today for the sale. Pre-selected only when the queue customer is the presence's customer (identity).
  const cargarPresentesCobro = async (entry) => {
    setCobroPresentes(null); setCobroEleccion(null); setCobroManualPrev(null); setCobroManualVista(null); setCobroManualTel('');
    try {
      const j = await fetchAutenticado('/api/v2/loyalty/presentes-hoy').then((r) => r.json());
      if (!j || !j.ok || !j.activo) return;
      const lista = j.presentes || [];
      setCobroPresentes(lista);
      const pre = presenciaPreseleccionada(lista, entry && entry.cliente_id);
      if (pre) setCobroEleccion({ tipo: 'presencia', presencia_id: pre });
    } catch { /* without the list the sale goes without a presence choice: the server applies its own rule */ }
  };
  // One preview request: the customer's first name and last 4 (writes nothing). Returns the answer, or { ok:false, error }.
  const pedirVista = async (telefono) => {
    try {
      return await fetchAutenticado('/api/v2/loyalty/presencias/manual', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telefono }) }).then((r) => r.json());
    } catch { return { ok: false, error: 'red' }; }
  };
  // Auto-preview when the 8th digit arrives: LOOKS only (no presence is written). Shown above the big number.
  const vistaPreviaManual = async (digitos) => {
    setCobroManualPrev(null); setCobroManualVista(null);
    const telefono = telefonoCompleto(digitos);
    if (!telefono) return;
    const j = await pedirVista(telefono);
    if (j.error === 'red') { setCobroManualPrev('Sin conexión. Intenta de nuevo.'); return; }
    if (!j.ok) { setCobroManualPrev('No se pudo verificar: ' + (j.error === 'no_inscrito' ? 'ese teléfono no tiene tarjeta de sellos.' : 'revisa el número.')); return; }
    setCobroManualVista({ telefono, nombre: j.nombre, ultimos4: j.ultimos4, yaSello: !!j.ya_sello_hoy });
    setCobroManualPrev(j.ya_sello_hoy ? textoYaSelloHoy(j.nombre) : '¿Es ' + j.nombre + ' · ••••' + j.ultimos4 + '? Toca Verificar para registrar la llegada.');
  };
  // "Verificar" (explicit step): the preview, then the audited arrival (manual_staff).
  const verificarManualCobro = async (digitos = cobroManualTel) => {
    setCobroManualPrev(null);
    const telefono = telefonoCompleto(digitos);
    if (!telefono) { setCobroManualPrev('Faltan dígitos: el número tiene 8 después de +56 9.'); return; }
    const j = await pedirVista(telefono);
    if (!j.ok) { setCobroManualPrev('No se pudo verificar: ' + (j.error === 'no_inscrito' ? 'ese teléfono no tiene tarjeta de sellos.' : 'revisa el número.')); return; }
    const c = await registrarLlegadaManual(telefono);
    if (c && c.error === 'ya_sello_hoy') { setCobroManualVista({ telefono, nombre: c.nombre, ultimos4: c.ultimos4, yaSello: true }); setCobroManualPrev(textoYaSelloHoy(c.nombre)); setCobroEleccion({ tipo: 'telefono', telefono }); return; }
    if (!c || !c.ok) { setCobroManualPrev('No se registró la llegada.'); return; }
    setCobroEleccion({ tipo: 'manual', presencia_id: c.presencia_id });
    setCobroManualPrev('Llegada registrada (auditada): ' + c.nombre + ' · ••••' + c.ultimos4);
  };
  // The same audited manual fallback as Verificar: registers the arrival and returns the answer, or null.
  const registrarLlegadaManual = async (telefono) => {
    try {
      const c = await fetchAutenticado('/api/v2/loyalty/presencias/manual', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telefono, confirmar: true }) }).then((r) => r.json());
      return c && typeof c === 'object' ? c : null;
    } catch { return null; }
  };

  const abrirCobro = (barbero, entry) => {
    setCobroPago(null); setCobroServicio(null); setCobroPropinaModo('ninguna'); setCobroOtro(''); setCobroMsg(null);
    setCobro({ barbero, entry });
    cargarPresentesCobro(entry);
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
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.6)', justifyContent: 'flex-end' }}>
          <ScrollView style={{ maxHeight: '90%' }} contentContainerStyle={{ backgroundColor: COLORS.s1, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 }}>
            <Text style={s.secLbl}>CERRAR SIN COBRO · {sinCobro.barbero ? sinCobro.barbero.nombre : ''}</Text>
            <Text style={{ fontSize: 18, color: COLORS.text, fontWeight: '600' }}>{sinCobro.entry.client_name || 'Cliente'}</Text>
            <Text style={{ fontSize: 14, color: COLORS.text2, marginTop: 2, marginBottom: 14 }}>{sinCobro.entry.service}</Text>
            <Text style={{ fontSize: 13, color: COLORS.text3, marginBottom: 10 }}>Este servicio no se cobra. Queda fuera de las ventas, de los tiempos y de los conteos, con el motivo y tu nombre.</Text>

            <Text style={s.cardTitle}>Motivo</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              {MOTIVOS_RAPIDOS.map((m) => (
                <TouchableOpacity key={m} disabled={sinCobroBusy} onPress={() => setSinCobroMotivo(m)}
                  style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 12, borderWidth: 1,
                    borderColor: sinCobroMotivo === m ? COLORS.gold : COLORS.border, backgroundColor: sinCobroMotivo === m ? 'rgba(201,168,76,.12)' : COLORS.s2 }}>
                  <Text style={{ color: sinCobroMotivo === m ? COLORS.gold : COLORS.text2, fontWeight: '600' }}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput value={sinCobroMotivo} onChangeText={setSinCobroMotivo} maxLength={120} editable={!sinCobroBusy}
              placeholder="Escribe el motivo (5 a 120 caracteres)" placeholderTextColor={COLORS.text3}
              style={{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.s2,
                color: COLORS.text, paddingHorizontal: 12, fontSize: 16 }} />
            <Text style={{ fontSize: 12, color: COLORS.text3, marginTop: 4 }}>{largo}/120</Text>

            {!val.ok && largo > 0 && <Text style={{ fontSize: 13, color: COLORS.text2, marginTop: 8 }}>{val.mensaje}</Text>}
            {sinCobroMsg && <Text style={{ fontSize: 14, color: COLORS.red, marginTop: 10 }}>{sinCobroMsg.texto}</Text>}

            <TouchableOpacity disabled={!val.ok || sinCobroBusy} onPress={confirmarSinCobro}
              style={{ marginTop: 16, minHeight: 52, borderRadius: 14, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center',
                opacity: (!val.ok || sinCobroBusy) ? 0.5 : 1 }}>
              {sinCobroBusy
                ? <ActivityIndicator color={COLORS.bg} />
                : <Text style={{ fontSize: 17, color: COLORS.bg, fontWeight: '700' }}>Cerrar sin cobro</Text>}
            </TouchableOpacity>
            <TouchableOpacity disabled={sinCobroBusy} onPress={cerrarSinCobroSheet} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
              <Text style={{ color: COLORS.text3 }}>Volver</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    );
  };
  // Confirm: one place for the closing. A phone typed but not registered is never dropped silently: the staff is asked first
  // ("Sí" registers the arrival with the stamp, "Cobrar sin sello" closes without it). opciones: { decidido, eleccion, noRegistrada }.
  const confirmarCobro = async (opciones = {}) => {
    if (!cobro || cobroBusy) return;                 // a second tap while the first is in flight does nothing
    const { barbero, entry } = cobro;
    if (!barbero || !barbero.bid) { setCobroMsg({ texto: 'No encuentro al barbero de este servicio. Revisa la silla.' }); return; }
    if (!entry.id) { setCobroMsg({ texto: 'Falta el ID del servicio. Actualiza la pantalla antes de cobrar.' }); return; }
    const elegido = esSinServicio(entry.service) ? cobroServicio : null;
    const servicio = elegido || entry.service;
    const propina = propinaCalculada(cobroPropinaModo, precioDelServicio(catalogo, servicio) || 0, cobroOtro);
    const est = estadoCobro({ catalogo, servicio, pago: cobroPago, propina, busy: false });
    if (!est.puedeConfirmar) { setCobroMsg({ texto: est.motivo }); return; }
    const tecleado = telefonoCompleto(cobroManualTel);
    const tipoActual = cobroEleccion ? cobroEleccion.tipo : null;
    if (!opciones.decidido && debeOfrecerRegistroManual(tecleado, tipoActual)) {
      let vista = cobroManualVista && cobroManualVista.telefono === tecleado ? cobroManualVista : null;
      if (!vista) { const j = await pedirVista(tecleado); if (j.ok) vista = { telefono: tecleado, nombre: j.nombre, ultimos4: j.ultimos4, yaSello: !!j.ya_sello_hoy }; }
      if (vista && vista.yaSello) { confirmarCobro({ decidido: true, eleccion: { tipo: 'telefono', telefono: tecleado }, noRegistrada: false, yaSelloNombre: vista.nombre }); return; }
      if (vista) {
        Alert.alert('Llegada sin registrar', textoPreguntaRegistroManual(vista.nombre, vista.ultimos4), [
          { text: 'Sí', onPress: async () => {
              const c = await registrarLlegadaManual(tecleado);
              if (c && c.error === 'ya_sello_hoy') { confirmarCobro({ decidido: true, eleccion: { tipo: 'telefono', telefono: tecleado }, noRegistrada: false, yaSelloNombre: c.nombre }); return; }
              if (!c || !c.ok) { setCobroManualPrev('No se registró la llegada.'); return; }
              confirmarCobro({ decidido: true, eleccion: { tipo: 'manual', presencia_id: c.presencia_id }, noRegistrada: false });
            } },
          { text: 'Cobrar sin sello', onPress: () => confirmarCobro({ decidido: true, eleccion: { tipo: 'sin' }, noRegistrada: true }) },
        ]);
        return;
      }
    }
    const eleccionUsada = opciones.decidido ? opciones.eleccion : cobroEleccion;
    // a phone typed and not registered as an arrival: the result says so (unless the sale stamped anyway, by a presence)
    const noRegistrada = opciones.decidido ? !!opciones.noRegistrada : (!!tecleado && tipoActual !== 'manual');
    setCobroBusy(true); setCobroMsg(null);
    const base = { queue_id: entry.id, bid: barbero.bid, pago: cobroPago, propina, ...(elegido ? { service: elegido } : {}) };
    const res = await enviarCobro(fetchAutenticado, cuerpoConLealtad(base, eleccionUsada));
    setCobroBusy(false);
    if (res.estado === 'conflicto_lealtad') {
      Alert.alert(TITULO_CONFLICTO, res.payload.detalle || '', [
        ...opcionesDeConflicto(res.payload).map((o) => ({ text: o.texto, onPress: () => reenviarCobroConEleccion(base, o.tipo, est, eleccionUsada) })),
        { text: 'Cancelar', style: 'cancel' },
      ]);
      return;
    }
    if (res.estado === 'ok') {
      setCobro(null);
      const lealtad = res.data && res.data.loyalty;
      const txt = opciones.yaSelloNombre ? textoYaSelloHoy(opciones.yaSelloNombre) : (noRegistrada && !(lealtad && lealtad.resultado === 'sello') ? TEXTO_SIN_SELLO_MANUAL : textoLealtadCobro(lealtad));
      Alert.alert('Cobro registrado', textoCobroRegistrado(est.resumen, txt));
    } else {
      setCobroMsg({ texto: res.mensaje });
    }
    cargar(true);   // the card updates right after, whatever the answer was
  };
  // the staff's choice in the conflict dialog is sent with the same sale (audited on the server)
  // The choice is the one the closing was sent with (eleccion), never the sheet's state: the state is not set on the "Sí" path,
  // so reading it dropped the arrival's presence and the server fell back to the queue customer's day cap.
  const reenviarCobroConEleccion = async (base, tipo, est, eleccion) => {
    setCobroBusy(true);
    const res = await enviarCobro(fetchAutenticado, cuerpoReenvioConEleccion(base, eleccion, tipo));
    setCobroBusy(false);
    if (res.estado === 'ok') {
      setCobro(null);
      const txt = textoLealtadCobro(res.data && res.data.loyalty);
      Alert.alert('Cobro registrado', textoCobroRegistrado(est.resumen, txt));
    } else {
      setCobroMsg({ texto: res.mensaje });
    }
    cargar(true);
  };
  const renderPresenciaCobro = () => {
    if (!cobroPresentes) return null;
    const fila = (on) => ({ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 12, borderWidth: 1, marginBottom: 6,
      borderColor: on ? COLORS.gold : COLORS.border, backgroundColor: on ? 'rgba(201,168,76,.12)' : COLORS.s2 });
    const campo = { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.s2, color: COLORS.text, paddingHorizontal: 12, fontSize: 16 };
    return (
      <View style={{ marginTop: 10 }}>
        <Text style={s.cardTitle}>Sello de fidelidad</Text>
        {cobroPresentes.map((p) => (
          <TouchableOpacity key={String(p.presencia_id)} disabled={cobroBusy} onPress={() => setCobroEleccion({ tipo: 'presencia', presencia_id: p.presencia_id })}
            style={fila(!!cobroEleccion && cobroEleccion.presencia_id === p.presencia_id)}>
            <Text style={{ color: COLORS.text, fontWeight: '600' }}>{p.nombre} · ••••{p.ultimos4}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity disabled={cobroBusy} onPress={() => setCobroEleccion({ tipo: 'sin' })} style={fila(!!cobroEleccion && cobroEleccion.tipo === 'sin')}>
          <Text style={{ color: COLORS.text2 }}>Sin sello para esta venta</Text>
        </TouchableOpacity>
        <TouchableOpacity disabled={cobroBusy} onPress={() => setCobroEleccion({ tipo: 'manual_pendiente' })} style={fila(!!cobroEleccion && cobroEleccion.tipo.indexOf('manual') === 0)}>
          <Text style={{ color: COLORS.text2 }}>Cliente sin escanear: entrar su teléfono</Text>
        </TouchableOpacity>
        {!!cobroEleccion && cobroEleccion.tipo === 'manual_pendiente' && (
          <View style={{ marginTop: 4 }} onLayout={(e) => { yManualRef.current = e.nativeEvent.layout.y; }}>
            <CampoTelefono valor={cobroManualTel} aviso={cobroManualPrev}
              onChangeDigitos={setCobroManualTel}
              onCompleto={(d) => vistaPreviaManual(d)}   // auto-preview when the 8th digit arrives: looks only, writes nothing
              onFocus={() => { campoActivo.current = 'cobro'; }}
              onBlur={() => { campoActivo.current = null; }}
              style={campo} />
            <TouchableOpacity onPress={() => verificarManualCobro(cobroManualTel)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
              <Text style={{ color: COLORS.gold, fontWeight: '600' }}>Verificar</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };
  const renderCobroSheet = () => {
    if (!cobro) return null;
    const { entry } = cobro;
    const sinServicio = esSinServicio(entry.service);
    const servicio = (sinServicio && cobroServicio) || entry.service;
    const propina = propinaCalculada(cobroPropinaModo, precioDelServicio(catalogo, servicio) || 0, cobroOtro);
    const est = estadoCobro({ catalogo, servicio, pago: cobroPago, propina, busy: cobroBusy });
    const fila = (etq, val, color) => (
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
        <Text style={{ fontSize: 14, color: COLORS.text2 }}>{etq}</Text>
        <Text style={{ fontSize: 14, color: color || COLORS.text, fontWeight: '600' }}>{val}</Text>
      </View>
    );
    const chip = (on, onPress, texto) => (
      <TouchableOpacity disabled={cobroBusy} onPress={onPress}
        style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 12, borderWidth: 1,
          borderColor: on ? COLORS.gold : COLORS.border, backgroundColor: on ? 'rgba(201,168,76,.12)' : COLORS.s2 }}>
        <Text style={{ color: on ? COLORS.gold : COLORS.text2, fontWeight: '600' }}>{texto}</Text>
      </TouchableOpacity>
    );
    return (
      <Modal visible transparent animationType="slide" onRequestClose={cerrarCobro}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.6)', justifyContent: 'flex-end' }}>
          <ScrollView ref={sheetRef} keyboardShouldPersistTaps="handled" style={{ maxHeight: '90%' }} contentContainerStyle={{ backgroundColor: COLORS.s1, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 }}>
            <Text style={s.secLbl}>COBRAR SERVICIO · {cobro.barbero ? cobro.barbero.nombre : ''}</Text>
            <Text style={{ fontSize: 18, color: COLORS.text, fontWeight: '600' }}>{entry.client_name || 'Cliente'}</Text>
            <Text style={{ fontSize: 14, color: COLORS.text2, marginTop: 2, marginBottom: 14 }}>{[entry.service, ...insigniasCola(entry)].join(' · ')}</Text>

            {sinServicio && (
              <>
                <Text style={s.cardTitle}>Servicio realizado</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  {serviciosElegibles(catalogo).map((x) => (
                    <React.Fragment key={x.id}>{chip(cobroServicio === x.nom, () => setCobroServicio(x.nom), x.nom)}</React.Fragment>
                  ))}
                </View>
              </>
            )}

            <Text style={s.cardTitle}>Método de pago</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {est.metodos.length === 0
                ? <Text style={{ fontSize: 13, color: COLORS.text3 }}>{catalogo && catalogo.cargando ? 'Cargando métodos de pago…' : 'Sin métodos de pago configurados.'}</Text>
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
                style={{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.s2,
                  color: COLORS.text, paddingHorizontal: 12, fontSize: 16, marginBottom: 8 }} />
            )}

            <View style={[s.card, { marginTop: 10 }]}>
              {est.resumen ? (
                <>
                  {fila('Monto del servicio', est.resumen.textoMonto)}
                  {fila('Barbero recibe', est.resumen.textoBarbero, COLORS.ok)}
                  {fila('Negocio retiene', est.resumen.textoNegocio, COLORS.gold)}
                  {est.resumen.propina > 0 && <Text style={{ fontSize: 12, color: COLORS.text3, marginTop: 4 }}>La propina va completa al barbero.</Text>}
                </>
              ) : (
                <Text style={{ fontSize: 14, color: COLORS.text2 }}>{est.motivo}</Text>
              )}
            </View>

            {renderPresenciaCobro()}
            {est.motivo && est.resumen && <Text style={{ fontSize: 13, color: COLORS.text3, marginTop: 10 }}>{est.motivo}</Text>}
            {cobroMsg && <Text style={{ fontSize: 14, color: COLORS.red, marginTop: 12 }}>{cobroMsg.texto}</Text>}

            <TouchableOpacity disabled={!est.puedeConfirmar || cobroBusy} onPress={() => confirmarCobro()}
              style={{ marginTop: 16, minHeight: 52, borderRadius: 14, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center',
                opacity: (!est.puedeConfirmar || cobroBusy) ? 0.5 : 1 }}>
              {cobroBusy
                ? <ActivityIndicator color={COLORS.bg} />
                : <Text style={{ fontSize: 17, color: COLORS.bg, fontWeight: '700' }}>Confirmar cobro</Text>}
            </TouchableOpacity>
            <TouchableOpacity disabled={cobroBusy} onPress={cerrarCobro} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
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
      <Text style={s.secLbl}>SILLAS · AHORA</Text>
      {sillasErr && (
        <Text style={{ fontSize: 12, color: COLORS.red, marginBottom: 12 }}>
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
          <View key={b.first_name + '-' + b.order} style={{
            backgroundColor: COLORS.s2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border,
            padding: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text numberOfLines={1} style={{ fontSize: 16, color: COLORS.text, fontWeight: '600' }}>
                {b.first_name}
              </Text>
              <Text style={{ fontSize: 13, color: b.state === 'cortando' ? COLORS.gold : COLORS.text2, marginTop: 4 }}>
                {etiquetaSilla(b)}
              </Text>
            </View>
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
                <View style={{ marginRight: 8, alignItems: 'flex-end', maxWidth: 130 }}>
                  <TouchableOpacity disabled={!listo} onPress={() => abrirCobro(barb, { ...enCurso, id })}
                    style={{ backgroundColor: COLORS.gold, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, opacity: listo ? 1 : 0.4 }}>
                    <Text style={{ fontSize: 13, color: COLORS.bg, fontWeight: '700' }}>Cobrar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity disabled={!listo} onPress={() => abrirSinCobro(barb, { ...enCurso, id })}
                    style={{ minHeight: 44, justifyContent: 'center', marginTop: 2, opacity: listo ? 1 : 0.4 }}>
                    <Text style={{ fontSize: 12, color: COLORS.text2, textDecorationLine: 'underline' }}>Cerrar sin cobro</Text>
                  </TouchableOpacity>
                  {motivo && <Text style={{ fontSize: 10, color: COLORS.text3, marginTop: 4, textAlign: 'right' }}>{motivo}</Text>}
                </View>
              );
            })()}
            {puedeAccion && (
            <TouchableOpacity
              disabled={!cola || ocupado}
              onPress={() => cambiarSilla(b, ausente)}
              style={{ borderWidth: 1, borderColor: COLORS.gold, borderRadius: 10,
                paddingVertical: 8, paddingHorizontal: 12, opacity: (!cola || ocupado) ? 0.4 : 1 }}>
              {ocupado
                ? <ActivityIndicator color={COLORS.gold} />
                : <Text style={{ fontSize: 13, color: COLORS.gold, fontWeight: '600' }}>{ausente ? 'Volvió' : 'Salió'}</Text>}
            </TouchableOpacity>
            )}
          </View>
        );
      })}
    </ScrollView>
  );

  const renderResumen = () => (
    <ScrollView
      refreshControl={<RefreshControl refreshing={refreshing}
        onRefresh={() => { setRefreshing(true); cargar(true); }}
        tintColor={COLORS.gold} colors={[COLORS.gold]} />}
    >
      <View style={s.content}>
        {/* Header admin */}
        <View style={s.adminBadge}>
          <Text style={s.adminBadgeTxt}>⚡ PANEL ADMINISTRADOR</Text>
        </View>

        {/* KPIs del día */}
        <Text style={s.secLbl}>HOY · {hoy()}</Text>
        <View style={s.grid2}>
          <View style={[s.statCard, s.statGold]}>
            <Text style={[s.statVal, { color: COLORS.gold }]}>
              {resumen?.hoy?.servicios || 0}
            </Text>
            <Text style={s.statLbl}>Servicios</Text>
          </View>
          <View style={[s.statCard, s.statGreen]}>
            <Text style={[s.statVal, { color: COLORS.ok }]}>
              ${fmt(resumen?.hoy?.facturado || 0)}
            </Text>
            <Text style={s.statLbl}>Facturado</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statVal}>${fmt(resumen?.hoy?.total_barberos || 0)}</Text>
            <Text style={s.statLbl}>A barberos</Text>
          </View>
        </View>

        {/* Resumen por barbero hoy */}
        <Text style={[s.secLbl, { marginTop: 24 }]}>PRODUCCIÓN HOY POR BARBERO</Text>
        {barberos.map(b => {
          const svcB  = kpisHoy[b.bid]?.svc || 0;
          const bbB   = kpisHoy[b.bid]?.bb  || 0;
          return (
            <View key={b.bid} style={[s.barberoPerfil, { marginBottom: 8 }]}>
              <View style={[s.accionAvatar, { backgroundColor: b.bg, width: 44, height: 44, borderRadius: 22 }]}>
                <Text style={[s.accionLetra, { color: b.color, fontSize: 18 }]}>{b.letra}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.barberoPNom}>{b.nombre}</Text>
                <Text style={s.barberoPSub}>{svcB} servicios · ${fmt(bbB)} ingresos</Text>
              </View>
            </View>
          );
        })}

        {/* Accesos rápidos a tabs */}
        <Text style={[s.secLbl, { marginTop: 20 }]}>ACCESO RÁPIDO</Text>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          {[
            { id: 'registrar', label: 'Registrar', icon: '➕', color: COLORS.gold },
            { id: 'horario',   label: 'Horario',   icon: '🕘', color: COLORS.text2 },
          ].map(item => (
            <TouchableOpacity key={item.id}
              style={{ flex: 1, minWidth: '45%', backgroundColor: COLORS.s2,
                borderRadius: 14, borderWidth: 1, borderColor: COLORS.border,
                padding: 16, alignItems: 'center', gap: 6 }}
              onPress={() => setTab(item.id)}>
              <Text style={{ fontSize: 28 }}>{item.icon}</Text>
              <Text style={{ fontSize: 12, color: item.color, fontWeight: '600',
                textAlign: 'center', letterSpacing: 0.5 }}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

      </View>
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
                🔔 {proximasCount} cita{proximasCount > 1 ? 's' : ''} en los próximos 30 min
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
                      <Text style={s.agProxTxt}>🔔{minsLbl}</Text>
                    </View>
                  )}
                  <View style={[s.agBarbChip, { backgroundColor: b.bg }]}>
                    <Text style={[s.agBarbTxt, { color: b.color }]}>{b.nombre}</Text>
                  </View>
                </View>
                <Text style={s.agNom}>{cita.client_name}</Text>
                <Text style={s.agSvc}>{cita.svc_nom}</Text>
                {cita.client_phone ? <Text style={s.agPhone}>📱 {cita.client_phone}</Text> : null}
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

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      {/* Nav tabs admin */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.adminTabsOuter} contentContainerStyle={s.adminTabs}>
        {TABS_ADMIN.map(t => (
          <TouchableOpacity key={t.id} style={[s.adminTab, tab === t.id && s.adminTabOn]}
            onPress={() => setTab(t.id)}>
            <Ionicons name={t.icon} size={22} color={tab === t.id ? COLORS.gold : COLORS.text3} />
            {t.id === 'agenda' && badgeAgenda > 0 && (
              <View style={[s.badge, { backgroundColor: COLORS.gold }]}>
                <Text style={[s.badgeTxt, { color: COLORS.bg }]}>{badgeAgenda}</Text>
              </View>
            )}
            <Text numberOfLines={1} style={[s.adminTabLbl, tab === t.id && { color: COLORS.gold }]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Contenido */}
      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color={COLORS.gold} /></View>
      ) : (
        tab === 'resumen'    ? renderResumen()    :
        tab === 'agenda'     ? renderAgenda()     :
        tab === 'registrar'  ? renderRegistrar()  :
        tab === 'recepcion'  ? renderRecepcion()  :
        tab === 'sillas'     ? renderSillas()     :
        tab === 'qr'         ? <LoyaltyQrScreen /> :
        tab === 'horario'    ? <HorarioAdmin registrosHoy={regsHoy} /> :
        null
      )}

      {renderCobroSheet()}
      {renderSinCobroSheet()}
    </View>
  );
}

const s = StyleSheet.create({
  content:  { padding: 18, paddingBottom: 32 },
  center:   { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty:    { alignItems: 'center', paddingVertical: 60 },
  emptyTxt: { fontSize: 16, color: COLORS.text3 },

  adminBadge: { backgroundColor: 'rgba(201,168,76,.12)', borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(201,168,76,.3)',
    padding: 10, alignItems: 'center', marginBottom: 20 },
  adminBadgeTxt: { fontSize: 13, color: COLORS.gold, fontFamily: 'Montserrat_700Bold', letterSpacing: 2 },

  secLbl:   { fontSize: 11, color: COLORS.text3, letterSpacing: 2.5,
    textTransform: 'uppercase', marginBottom: 12, fontFamily: 'Montserrat_500Medium' },

  grid2:    { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 4 },
  statCard: { flex: 1, minWidth: '45%', backgroundColor: COLORS.s2,
    borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 16 },
  statGreen:{ backgroundColor: 'rgba(77,184,122,.07)', borderColor: 'rgba(77,184,122,.2)' },
  statGold: { backgroundColor: 'rgba(201,168,76,.07)', borderColor: 'rgba(201,168,76,.2)' },
  statVal:  { fontSize: 26, color: COLORS.text, fontFamily: 'Montserrat_700Bold' },
  statLbl:  { fontSize: 11, color: COLORS.text3, marginTop: 4,
    textTransform: 'uppercase', letterSpacing: 1, fontFamily: 'Montserrat_400Regular' },

  // Two per row: the old flex:1 row squeezed 4-5 cards into ~60px each and broke names mid-word
  accionCard: { width: '48%', flexGrow: 0, marginBottom: 8, backgroundColor: COLORS.s2, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.border, padding: 14, alignItems: 'center' },
  accionAvatar: { width: 48, height: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  accionLetra: { fontSize: 20, fontWeight: '700' },
  accionNom:  { fontSize: 14, color: COLORS.text, fontWeight: '600', textAlign: 'center' },


  rowBetween: { flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 14 },



  barberoPerfil: { flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, padding: 16, marginBottom: 10 },
  barberoPNom: { fontSize: 20, color: COLORS.text, fontWeight: '600' },
  barberoPSub: { fontSize: 12, color: COLORS.text3, marginTop: 2 },
  btnBarberoAcc: { paddingHorizontal: 12, paddingVertical: 7,
    backgroundColor: COLORS.s2, borderRadius: 10, borderWidth: 1,
    borderColor: COLORS.border },
  btnBarberoAccTxt: { fontSize: 12, color: COLORS.text2, fontWeight: '600' },

  card:     { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, padding: 18 },
  cardTitle:{ fontSize: 11, color: COLORS.text3, letterSpacing: 2,
    textTransform: 'uppercase', marginBottom: 14, fontFamily: 'Montserrat_500Medium' },

  // flexGrow 0: a horizontal ScrollView in a column stretches by default and leaves an empty block under the tabs
  adminTabsOuter: { flexGrow: 0, backgroundColor: COLORS.s1, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  adminTabs: { flexDirection: 'row', paddingHorizontal: 4 },
  // Sized to the label, never narrower than 88: one line, no mid-word breaks
  adminTab:  { minWidth: 88, paddingHorizontal: 10, alignItems: 'center', paddingVertical: 8,
    position: 'relative' },
  adminTabOn:{ borderBottomWidth: 2, borderBottomColor: COLORS.gold },
  adminTabLbl:  { fontSize: 12, color: COLORS.text3, marginTop: 3, letterSpacing: 0,
    fontFamily: 'Montserrat_500Medium' },
  badge:    { position: 'absolute', top: 6, right: '20%',
    backgroundColor: COLORS.red, borderRadius: 10,
    minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4 },
  badgeTxt: { fontSize: 10, color: '#fff', fontWeight: '700' },

  input:     { backgroundColor: COLORS.s2, borderRadius: 10, borderWidth: 1,
    borderColor: COLORS.border2, color: COLORS.text, fontSize: 16, padding: 14 },
  scroll:    { flex: 1, backgroundColor: COLORS.bg },

  // ── Agenda tab ───────────────────────────────────────────────
  agAlerta:  { backgroundColor: 'rgba(201,168,76,.12)', borderRadius: 12, padding: 14,
    marginBottom: 16, borderWidth: 1, borderColor: COLORS.gold3 },
  agAlertaTxt: { color: COLORS.gold, fontSize: 14, fontWeight: '600' },

  agCard:    { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, padding: 14, marginBottom: 10 },
  agCardProx:{ borderColor: COLORS.gold3, backgroundColor: 'rgba(201,168,76,.04)' },

  agCardHead:{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' },
  agHoraBox: { width: 52, height: 34, borderRadius: 10, backgroundColor: 'rgba(85,128,212,.12)',
    alignItems: 'center', justifyContent: 'center' },
  agHoraTxt: { fontSize: 13, color: COLORS.blue, fontWeight: '700', letterSpacing: 0.3 },

  agProxBadge: { backgroundColor: 'rgba(201,168,76,.14)', borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: COLORS.gold3 },
  agProxTxt:   { fontSize: 10, color: COLORS.gold, fontWeight: '700', letterSpacing: 0.5 },

  agBarbChip:{ marginLeft: 'auto', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5 },
  agBarbTxt: { fontSize: 11, fontWeight: '700' },

  agNom:  { fontSize: 17, color: COLORS.text, fontWeight: '600', marginBottom: 3 },
  agSvc:  { fontSize: 13, color: COLORS.text2, marginBottom: 6 },
  agPhone:{ fontSize: 12, color: COLORS.text3, marginBottom: 10 },

  agBtnCola:    { backgroundColor: 'rgba(85,128,212,.1)', borderRadius: 12,
    paddingVertical: 13, alignItems: 'center',
    borderWidth: 1, borderColor: 'rgba(85,128,212,.3)', marginTop: 2 },
  agBtnColaTxt: { fontSize: 15, color: COLORS.blue, fontWeight: '600', letterSpacing: 0.2 },
});
