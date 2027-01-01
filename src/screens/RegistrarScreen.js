import React, { useState } from 'react';
import {
  View, ScrollView, TouchableOpacity, Image, Alert, ActivityIndicator, Dimensions, Switch,
} from 'react-native';
import { Text, TextInput, hoja, tono } from '../tema';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { API_URL, COLORS, fmt, hoy } from '../constants';
import { botonesPago, comisionPreview } from '../services/pagos';
import { serviciosDe, haySoloEspecial, textoSinServicios } from '../services/catalogo';
import { api, fetchAutenticado } from '../services/api';
import { updateDayNotification } from '../services/DayNotification';

const { width } = Dimensions.get('window');


export default function RegistrarScreen({ barbero, catalogo }) {
  const [sid, setSid]               = useState(null);   // nothing chosen: service and payment are always tapped
  const [precioLibre, setPrecioLibre] = useState('');
  const [nombreCustom, setNombreCustom] = useState('');
  const [pago, setPago]             = useState(null);
  const [propina, setPropina]       = useState('');
  const [foto, setFoto]             = useState(null);
  const [enviando, setEnviando]     = useState(false);
  const [exito, setExito]           = useState(false);
  // CRM — datos del cliente
  const [clienteNombre, setClienteNombre]   = useState('');
  const [guardarCliente, setGuardarCliente] = useState(false);
  const [cliNombre, setCliNombre]   = useState('');
  const [cliTel, setCliTel]         = useState('');
  const [cliCorreo, setCliCorreo]   = useState('');
  const [cliNotas, setCliNotas]     = useState('');
  const [cliBuscando, setCliBuscando] = useState(false);
  const [cliEncontrado, setCliEncontrado] = useState(false);

  // The server's list (GET /config/negocio) or its last copy — see App.js's
  // catalogo state. With neither, only 'custom' is left. 'custom' (Especial…) has no server equivalent; it's a
  // local-only UI affordance, always appended by App.js's mapping.
  const SERVICIOS = serviciosDe(catalogo);
  const svc    = SERVICIOS.find((s) => s.id === sid) || null;
  const precio = !svc ? 0 : svc.id === 'custom' ? (parseInt(precioLibre) || 0) : svc.precio;
  const falta  = !svc ? 'Elige el servicio' : !pago ? 'Elige la forma de pago' : null;

  // Gate the submit button on at least one resolved fetch attempt (success OR
  // failure) since app launch — not per screen mount, since the barber could
  // navigate back to this screen repeatedly in one session. Once resolved
  // (even on failure, using cached/fallback data), submission is allowed —
  // never block a real transaction just because the price refresh failed.
  // The App.js-level staleness banner already tells the barber if the price
  // shown might not be current; this screen doesn't duplicate that indicator.
  const preciosCargando = !catalogo || catalogo.cargando === true;
  const PAGOS  = botonesPago(catalogo);
  // Preview from the server's rates (the server computes the real commission);
  // "Recibes tú" = commission + tip, shown as such.
  const prev   = comisionPreview(catalogo, pago, Number(precio) || 0);
  const com    = prev ? prev.com : null;
  const bb     = prev ? prev.bb + (parseInt(propina) || 0) : null;
  const neg    = prev ? prev.neg : null;

  // ── Foto ──────────────────────────────────────────────────
  const tomarFoto = async (fromGallery = false) => {
    const { status } = fromGallery
      ? await ImagePicker.requestMediaLibraryPermissionsAsync()
      : await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Sin permiso', 'Necesitamos acceso a la ' + (fromGallery ? 'galería' : 'cámara'));
      return;
    }
    const result = fromGallery
      ? await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.7, allowsEditing: true })
      : await ImagePicker.launchCameraAsync({ base64: true, quality: 0.7, allowsEditing: true });

    if (!result.canceled && result.assets?.[0]) {
      setFoto({ uri: result.assets[0].uri, base64: result.assets[0].base64, mimeType: result.assets[0].mimeType });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  };

  const elegirFoto = () => {
    Alert.alert('Comprobante de transferencia', 'Selecciona una opción', [
      { text: '📷 Tomar foto ahora',  onPress: () => tomarFoto(false) },
      { text: '🖼 Elegir de galería', onPress: () => tomarFoto(true)  },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  // ── Buscar cliente por teléfono ───────────────────────────
  const buscarClientePorTel = async (tel) => {
    setCliTel(tel);
    if (tel.length < 8) { setCliEncontrado(false); setCliBuscando(false); return; }
    setCliBuscando(true);
    try {
      const r = await fetch(`${API_URL}/clientes?tel=${encodeURIComponent(tel)}`).then(x => x.json());
      if (r.ok && r.cliente) {
        setCliNombre(r.cliente.nombre || '');
        setCliCorreo(r.cliente.correo || '');
        setCliNotas(r.cliente.notas || '');
        setCliEncontrado(true);
      } else {
        setCliEncontrado(false);
      }
    } catch { setCliEncontrado(false); }
    setCliBuscando(false);
  };

  // ── Enviar ────────────────────────────────────────────────
  const enviar = async () => {
    if (falta) { Alert.alert(falta); return; }
    if (precio <= 0) { Alert.alert('Falta el precio', 'Ingresa el precio del servicio'); return; }
    if (svc.id === 'custom' && !nombreCustom.trim()) {
      Alert.alert('Falta el nombre', 'Ingresa el nombre del servicio'); return;
    }
    if (pago === 'transferencia' && !foto) {
      Alert.alert('Falta el comprobante', '¿Deseas enviar sin foto?', [
        { text: 'Adjuntar foto', style: 'cancel' },
        { text: 'Enviar igual',  onPress: () => _enviar() },
      ]);
      return;
    }
    _enviar();
  };

  const _enviar = async () => {
    setEnviando(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const ts    = Date.now();
      const now   = new Date();
      const hora  = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
      const regId = `TK${ts}`;
      const precioNum  = Number(precio) || 0;
      const propinaNum = Number(propina) || 0;
      const prevGuardar = comisionPreview(catalogo, pago, precioNum);

      const reg = {
        id:     regId,
        bid:    barbero.bid,
        bnom:   barbero.nombre,
        sid:    svc.id || 'custom',
        snom:   svc.id === 'custom' ? (nombreCustom.trim() || 'Especial') : (svc.nom || svc.nombre),
        precio: precioNum,
        pago,
        ...(prevGuardar ? { com: prevGuardar.com, bb: prevGuardar.bb, neg: prevGuardar.neg } : {}),  // informative; the server recomputes
        propina: propinaNum,
        fecha:  hoy(),
        hora,
        ts,
        cliente_nombre: clienteNombre.trim() || null,
      };

      const res = await api.registrar(reg);
      if (!res.ok) throw new Error(res.error || 'Error al registrar');

      // Actualizar notificación persistente del día
      updateDayNotification(barbero, (res.n_hoy ?? 1), (res.fact_hoy ?? reg.precio), (res.bb_hoy ?? reg.bb));

      // Subir foto si existe
      if (foto?.base64) {
        await api.subirFoto(regId, foto.base64, foto.mimeType).catch(() => {});
      }

      // Guardar cliente si autorizó
      if (guardarCliente && cliNombre.trim()) {
        try {
          // Both calls sent WITH the session token (security step 0b: saving a client needs a logged-in user).
          const cliRes = await fetchAutenticado('/clientes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              nombre: cliNombre.trim(),
              telefono: cliTel.trim() || null,
              correo: cliCorreo.trim() || null,
              notas: cliNotas.trim() || null,
              bid_registro: barbero.bid,
              bnom_registro: barbero.nombre,
            }),
          }).then(r => r.json());
          if (cliRes.ok) {
            await fetchAutenticado(`/registros/${regId}/cliente`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ cliente_id: cliRes.id }),
            });
          }
        } catch {}
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setExito(true);
      setTimeout(() => {
        setSid(null); setPrecioLibre(''); setNombreCustom('');
        setClienteNombre('');
        setPago(null); setPropina(''); setFoto(null);
        setGuardarCliente(false); setCliNombre(''); setCliTel('');
        setCliCorreo(''); setCliNotas(''); setCliEncontrado(false); setExito(false);
      }, 2500);
    } catch (e) {
      Alert.alert('Error', e.message);
    }
    setEnviando(false);
  };

  // ── ÉXITO ─────────────────────────────────────────────────
  if (exito) return (
    <View style={[s.center, { backgroundColor: COLORS.bg }]}>
      <Text style={{ fontSize: 44 }}>✅</Text>
      <Text style={[s.exito1]}>¡Registrado!</Text>
      <Text style={s.exito2}>Esperando aprobación</Text>
    </View>
  );

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">

      {/* SELECTOR SERVICIO */}
      <Text style={s.sectionLbl}>Servicio</Text>
      {haySoloEspecial(SERVICIOS) && <Text style={{ color: COLORS.text2, fontSize: 15, marginBottom: 10 }}>{textoSinServicios(catalogo)}</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.svcScroll}>
        {SERVICIOS.filter((x) => x.id !== 'custom').map((sv) => (
          <TouchableOpacity
            key={sv.id}
            style={[s.svcChip, sid === sv.id && s.svcChipOn]}
            onPress={() => { setSid(sv.id); Haptics.selectionAsync(); }}
          >
            <Text style={[s.svcChipNom, sid === sv.id && { color: COLORS.gold }]} numberOfLines={3}>
              {sv.nom}
            </Text>
            <Text style={[s.svcChipPrecio, sid === sv.id && { color: COLORS.gold2 }]}>
              ${fmt(sv.precio)}
            </Text>
          </TouchableOpacity>
        ))}
        {/* Especial */}
        <TouchableOpacity
          style={[s.svcChip, sid === 'custom' && s.svcChipOn]}
          onPress={() => { setSid('custom'); Haptics.selectionAsync(); }}
        >
          <Text style={[s.svcChipNom, sid === 'custom' && { color: COLORS.gold }]}>Especial…</Text>
          <Text style={[s.svcChipPrecio, sid === 'custom' && { color: COLORS.gold2 }]}>Libre</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Campos custom */}
      {svc && svc.id === 'custom' && (
        <View style={s.card}>
          <Text style={s.inputLbl}>Nombre del servicio</Text>
          <TextInput
            style={s.input} value={nombreCustom} onChangeText={setNombreCustom}
            placeholder="Ej: Barba express" placeholderTextColor={COLORS.text3}
          />
          <Text style={[s.inputLbl, { marginTop: 14 }]}>Precio</Text>
          <TextInput
            style={s.input} value={precioLibre} onChangeText={setPrecioLibre}
            keyboardType="numeric" placeholder="0" placeholderTextColor={COLORS.text3}
          />
        </View>
      )}

      {/* NOMBRE DEL CLIENTE */}
      <Text style={[s.sectionLbl, { marginTop: 20 }]}>Nombre del cliente (opcional)</Text>
      <TextInput
        style={[s.input, s.inputFull]}
        value={clienteNombre}
        onChangeText={setClienteNombre}
        placeholder="Ej: Carlos R."
        placeholderTextColor={COLORS.text3}
        autoCapitalize="words"
      />

      {/* PROPINA */}
      <Text style={[s.sectionLbl, { marginTop: 20 }]}>Propina (opcional)</Text>
      <TextInput
        style={[s.input, s.inputFull]} value={propina} onChangeText={setPropina}
        keyboardType="numeric" placeholder="$0" placeholderTextColor={COLORS.text3}
      />

      {/* Forma de pago */}
      <Text style={[s.sectionLbl, { marginTop: 20 }]}>Forma de pago</Text>
      <View style={s.pagoGrid}>
        {PAGOS.map((p) => (
          <TouchableOpacity
            key={p.id}
            style={[s.pagoBtn, pago === p.id && { backgroundColor: p.bg, borderColor: p.color }]}
            onPress={() => { setPago(p.id); Haptics.selectionAsync(); }}
          >
            <Text style={[s.pagoBtnTxt, pago === p.id && { color: p.color }]}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* FOTO TRANSFERENCIA */}
      {pago === 'transferencia' && (
        <View style={s.card}>
          <Text style={s.inputLbl}>Comprobante de transferencia</Text>
          {foto ? (
            <View>
              <Image source={{ uri: foto.uri }} style={s.preview} resizeMode="cover" />
              <TouchableOpacity style={s.btnFotoSmall} onPress={() => setFoto(null)}>
                <Text style={s.btnFotoSmallTxt}>✕ Quitar foto</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={s.btnFoto} onPress={elegirFoto}>
              <Text style={s.btnFotoIco}>📷</Text>
              <Text style={s.btnFotoTxt}>Tomar o adjuntar foto</Text>
              <Text style={s.btnFotoSub}>Cámara o galería</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* CRM — DATOS DEL CLIENTE */}
      <View style={s.crmCard}>
        <View style={s.crmHeader}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={s.crmTitle}>Datos del cliente</Text>
            <Text style={s.crmSub}>¿El cliente autoriza guardar sus datos?</Text>
          </View>
          <Switch
            value={guardarCliente}
            onValueChange={setGuardarCliente}
            trackColor={{ false: COLORS.border2, true: COLORS.gold3 }}
            thumbColor={guardarCliente ? COLORS.gold : COLORS.text3}
          />
        </View>
        {guardarCliente && (
          <View style={s.crmFields}>
            <View style={{ position: 'relative' }}>
              <TextInput style={s.input} value={cliTel}
                onChangeText={buscarClientePorTel}
                placeholder="Teléfono (busca cliente existente)"
                placeholderTextColor={COLORS.text3} keyboardType="phone-pad" />
              {cliBuscando && (
                <ActivityIndicator size="small" color={COLORS.gold}
                  style={{ position: 'absolute', right: 14, top: 14 }} />
              )}
              {cliEncontrado && (
                <View style={{ backgroundColor: tono('ok', 0.12),
                  borderRadius: 8, padding: 8, marginTop: 6,
                  flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 15, color: COLORS.ok, fontWeight: '700' }}>✓</Text>
                  <Text style={{ fontSize: 15, color: COLORS.ok }}>
                    Cliente encontrado, datos cargados
                  </Text>
                </View>
              )}
            </View>
            <TextInput style={[s.input,{marginTop:8}]} value={cliNombre}
              onChangeText={setCliNombre}
              placeholder="Nombre *" placeholderTextColor={COLORS.text3} />
            <TextInput style={[s.input,{marginTop:8}]} value={cliCorreo}
              onChangeText={setCliCorreo}
              placeholder="Correo (opcional)" placeholderTextColor={COLORS.text3}
              keyboardType="email-address" autoCapitalize="none" />
            <TextInput style={[s.input,{marginTop:8,minHeight:70,textAlignVertical:'top'}]}
              value={cliNotas} onChangeText={setCliNotas}
              placeholder="Notas (ej: le gusta el fade bajo)"
              placeholderTextColor={COLORS.text3} multiline />
          </View>
        )}
      </View>

      {/* PREVIEW BB */}
      <View style={s.preview2}>
        <Text style={s.previewLbl}>Recibes tú</Text>
        <Text style={s.previewVal}>{falta ? '—' : bb == null ? 'se calcula al guardar' : `$${fmt(bb)}`}</Text>
        <Text style={s.previewSub}>{falta ? 'Elige servicio y forma de pago' : com == null ? '' : `${Math.round(com * 100)}% comisión · $${fmt(precio)} servicio${(parseInt(propina) || 0) > 0 ? ' + propina' : ''}`}</Text>
      </View>

      {/* BOTÓN ENVIAR */}
      <TouchableOpacity
        style={[s.btnEnviar, falta && s.btnEnviarFalta, preciosCargando && s.btnEnviarDisabled]}
        onPress={enviar}
        disabled={enviando || preciosCargando}
        activeOpacity={0.8}
      >
        {enviando || preciosCargando
          ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ActivityIndicator color={COLORS.sobre} />
              {preciosCargando && !enviando && (
                <Text style={s.btnEnviarTxt}>Actualizando precios…</Text>
              )}
            </View>
          )
          : <Text style={[s.btnEnviarTxt, falta && { color: COLORS.text2 }]}>{falta || `Enviar $${fmt(precio + (parseInt(propina) || 0))} para aprobación`}</Text>
        }
      </TouchableOpacity>

    </ScrollView>
  );
}

const s = hoja(() => ({
  scroll:    { flex: 1, backgroundColor: COLORS.bg },
  content:   { padding: 18, paddingBottom: 40 },
  center:    { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg, gap: 12 },
  exito1:    { fontSize: 32, color: COLORS.ok, fontWeight: '500' },
  exito2:    { fontSize: 17, color: COLORS.text3 },

  sectionLbl: { fontSize: 15, color: COLORS.text, marginBottom: 10, fontWeight: '700' },

  svcScroll: { marginHorizontal: -18, paddingLeft: 18, paddingBottom: 4 },
  svcChip:   { width: 124, backgroundColor: COLORS.s2, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.border, padding: 14, marginRight: 8,
    alignItems: 'center' },
  svcChipOn: { backgroundColor: tono('gold', 0.1), borderColor: COLORS.gold, borderWidth: 2 },
  svcChipNom:   { fontSize: 15, color: COLORS.text2, textAlign: 'center',
    fontWeight: '500', marginBottom: 4, lineHeight: 20 },
  svcChipPrecio:{ fontSize: 17, color: COLORS.text3, fontWeight: '600' },

  card:      { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, padding: 18, marginTop: 14 },
  inputLbl:  { fontSize: 13, color: COLORS.text3, marginBottom: 8 },
  input:     { backgroundColor: COLORS.s2, borderRadius: 10, borderWidth: 1,
    borderColor: COLORS.border2, color: COLORS.text, fontSize: 17,
    padding: 14 },
  inputFull: { marginBottom: 0 },

  pagoGrid:  { flexDirection: 'row', gap: 8 },
  pagoBtn:   { flex: 1, backgroundColor: COLORS.s2, borderRadius: 12,
    borderWidth: 1.5, borderColor: COLORS.border2, paddingVertical: 12, paddingHorizontal: 2, alignItems: 'center' },
  pagoBtnTxt:{ fontSize: 13, lineHeight: 20, color: COLORS.text2, fontWeight: '600', textAlign: 'center' },

  btnFoto:   { borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.border2,
    borderStyle: 'dashed', padding: 28, alignItems: 'center', gap: 8 },
  btnFotoIco:{ fontSize: 36 },
  btnFotoTxt:{ fontSize: 17, color: COLORS.gold, fontWeight: '600' },
  btnFotoSub:{ fontSize: 15, color: COLORS.text3 },
  preview:   { width: '100%', height: 200, borderRadius: 10, marginTop: 10 },
  btnFotoSmall: { marginTop: 10, padding: 10, alignItems: 'center' },
  btnFotoSmallTxt: { color: COLORS.red, fontSize: 15 },

  preview2:  { backgroundColor: tono('ok', 0.08), borderRadius: 14,
    borderWidth: 1, borderColor: tono('ok', 0.2),
    padding: 22, alignItems: 'center', marginTop: 22 },
  previewLbl:{ fontSize: 13, color: COLORS.text3, marginBottom: 6 },
  previewVal:{ fontSize: 44, color: COLORS.ok, fontWeight: '500',
    fontVariant: ['tabular-nums'] },
  previewSub:{ fontSize: 15, color: COLORS.text3, marginTop: 4 },

  btnEnviar: { backgroundColor: COLORS.gold, borderRadius: 14,
    padding: 18, alignItems: 'center', marginTop: 22 },
  btnEnviarDisabled: { opacity: 0.55 },
  btnEnviarFalta: { backgroundColor: COLORS.s3, borderWidth: 1, borderColor: COLORS.border2 },
  btnEnviarTxt: { fontSize: 20, color: COLORS.sobre, fontWeight: '700' },

  crmCard:   { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, padding: 16, marginTop: 20 },
  crmHeader: { flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center' },
  crmTitle:  { fontSize: 17, color: COLORS.text, fontWeight: '600' },
  crmSub:    { fontSize: 13, color: COLORS.text3, marginTop: 2 },
  crmFields: { marginTop: 14, gap: 0 },
}));
