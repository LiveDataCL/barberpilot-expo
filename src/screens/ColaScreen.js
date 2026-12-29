import React, { useState, useEffect, useCallback } from 'react';
import {
  View, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Alert, Linking, AppState,
} from 'react-native';
import { Text, hoja, tono } from '../tema';
import { BAJO_BARRA } from '../components/BarraAbajo';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { COLORS, fmt, hoy } from '../constants';
import { api } from '../services/api';
import { resumirVentas } from '../services/ganancias';
import { updateDayNotification } from '../services/DayNotification';
import PaymentSheet from '../components/PaymentSheet';

// bid 'b1'...'b4' → lowercase nombre para la API de cola
const queueId = (barbero) => barbero.nombre.toLowerCase();

// ── Timer de tiempo transcurrido ──────────────────────────────
function ElapsedTimer({ serviceStart }) {
  const [mins, setMins] = useState(0);
  useEffect(() => {
    if (!serviceStart) return;
    const tick = () =>
      setMins(Math.floor((Date.now() - new Date(serviceStart).getTime()) / 60000));
    tick();
    const id = setInterval(tick, 10000);
    return () => clearInterval(id);
  }, [serviceStart]);
  return <Text style={s.elapsedNum}>{mins} min</Text>;
}

// ── Helper: cuántos minutos faltan para la cita ───────────────
function minsHasta(hora_inicio) {
  if (!hora_inicio) return null;
  const [h, m] = hora_inicio.split(':').map(Number);
  const now = new Date();
  const diff = (h * 60 + m) - (now.getHours() * 60 + now.getMinutes());
  return diff;
}

// ── Normaliza teléfono para comparación ─────────────────────
const normPhone = (p) => (p || '').replace(/[\s\-+()]/g, '');

// ── Abre WhatsApp con mensaje de seguimiento post-servicio ───
async function openPostServiceWhatsApp(phone, name) {
  if (!phone) return;
  let num = normPhone(phone);
  if (num.startsWith('0')) num = num.slice(1);
  if (!num.startsWith('56')) num = '56' + num;
  const msg = encodeURIComponent(
    `Gracias ${name} por visitarnos en Salón Men ✂️ ` +
    `Si tienes un momento, te agradecemos una reseña en Google. ¡Hasta pronto!`
  );
  try {
    await Linking.openURL(`https://wa.me/${num}?text=${msg}`);
  } catch (_) {}
}

// ── Pantalla principal: the "Ahora" tab (what he earned today, who is in the chair and who comes next) ──
export default function ColaScreen({ barbero, catalogo, onVerGanancias }) {
  const barberId = queueId(barbero);

  const [queue,        setQueue]        = useState([]);
  const [agenda,       setAgenda]       = useState([]);
  const [hoyResumen,   setHoyResumen]   = useState(null);   // his own day (services and earnings)
  const [loading,      setLoading]      = useState(true);
  const [refreshing,   setRefreshing]   = useState(false);
  const [disponible,   setDisponible]   = useState(null);   // the server's word: true, false, or null while unknown
  const [pending,      setPending]      = useState(new Set());
  const [sheetVisible, setSheetVisible] = useState(false);

  // ── Carga unificada ────────────────────────────────────────
  const cargar = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [qData, aData, hData, bData] = await Promise.all([
        api.queue(barberId).catch(() => ({ ok: false })),
        api.agenda(barbero.bid, hoy()).catch(() => ({ ok: false })),
        api.hoy(barbero.bid).catch(() => ({ ok: false })),
        api.get('/barberos').catch(() => null),
      ]);
      if (qData?.ok)  setQueue(qData.queue || []);
      if (aData?.ok)  setAgenda(
        (aData.appointments || []).filter(a => a.estado !== 'cancelado')
      );
      if (hData?.ok) {
        const r = resumirVentas(hData.registros || []);
        setHoyResumen(r);
        updateDayNotification(barbero, r.n, null, r.ganado);
      }
      const yo = Array.isArray(bData) ? bData.find(b => b.bid === barbero.bid) : null;
      setDisponible(yo && typeof yo.disponible === 'boolean' ? yo.disponible : null);
    } catch {}
    setLoading(false);
    setRefreshing(false);
  }, [barberId, barbero.bid]);

  // This is the first screen of the App: it refreshes every 30 s while the App is in front, and at once when it comes back to the front.
  useEffect(() => {
    cargar();
    const id = setInterval(() => { if (AppState.currentState === 'active') cargar(true); }, 30000);
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') cargar(true); });
    return () => { clearInterval(id); sub.remove(); };
  }, [cargar]);

  // ── Datos derivados ────────────────────────────────────────
  const inService   = queue.find(e => e.status === 'IN_SERVICE');
  const walkIns     = queue
    .filter(e => e.status === 'WAITING' || e.status === 'IMMINENT')
    .sort((a, b) => (a.queue_position || 0) - (b.queue_position || 0));

  // Citas activas (pendiente o confirmado, no completado ni cancelado)
  const citasActivas = agenda.filter(a =>
    a.estado === 'pendiente' || a.estado === 'confirmado'
  ).sort((a, b) => (a.hora_inicio || '').localeCompare(b.hora_inicio || ''));

  // ── Acciones de cola (walk-ins) ────────────────────────────
  const addPending    = (id) => setPending(p => new Set([...p, id]));
  const removePending = (id) => setPending(p => { const n = new Set(p); n.delete(id); return n; });

  const handleIniciarCola = async (entry) => {
    addPending(entry.id);
    try {
      await api.updateStatus(entry.id, 'IN_SERVICE');
      await cargar(true);
    } catch {
      Alert.alert('Error', 'No se pudo iniciar el servicio.');
    } finally {
      removePending(entry.id);
    }
  };

  // ── Acción: pasar cita a la cola de walk-ins ───────────────
  const handlePasarACola = async (cita) => {
    addPending('apt_' + cita.id);
    try {
      await api.post('/queue/checkin', {
        client_name: cita.client_name,
        phone:       cita.client_phone || null,
        barber_id:   barberId,
        service:     cita.svc_nom,
        drink:       null,
      });
      await cargar(true);
      try { await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
    } catch (e) {
      Alert.alert('Error', e.message || 'No se pudo agregar a la cola.');
    } finally {
      removePending('apt_' + cita.id);
    }
  };

  // ── Loading inicial ────────────────────────────────────────
  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={COLORS.gold} />
      </View>
    );
  }

  const totalSala = walkIns.length + citasActivas.length;

  // ── Render ─────────────────────────────────────────────────
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); cargar(true); }}
            tintColor={COLORS.gold}
            colors={[COLORS.gold]}
          />
        }
      >
        {/* ── What he earned today: the figure he opens the App for. Opens Ganancias. ── */}
        {hoyResumen && (
          <TouchableOpacity style={s.hoyFila} onPress={onVerGanancias} accessibilityRole="button" accessibilityLabel="Ver mis ganancias">
            <View style={{ flex: 1 }}>
              <Text style={s.hoyLbl}>{hoyResumen.n === 0 ? 'Hoy aún no tienes servicios' : 'Hoy, ' + hoyResumen.n + (hoyResumen.n === 1 ? ' servicio' : ' servicios')}</Text>
              <Text style={s.hoyVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>${fmt(hoyResumen.ganado)} para ti</Text>
            </View>
            <Feather name="chevron-right" size={24} color={COLORS.text3} />
          </TouchableOpacity>
        )}

        {/* ── Disponibilidad: what the shop has marked (the front desk changes it; this phone only shows it) ── */}
        {disponible !== null && (
          <View style={[s.toggle, disponible ? s.toggleOn : s.toggleOff]} accessibilityRole="text">
            <View style={[s.toggleDot, { backgroundColor: disponible ? COLORS.ok : COLORS.oroBorde }]} />
            <View style={{ flex: 1 }}>
              <Text style={[s.toggleLabel, { color: disponible ? COLORS.ok : COLORS.oro }]}>
                {disponible ? 'Disponible' : 'No disponible'}
              </Text>
              <Text style={s.toggleSub}>
                {disponible ? 'El local te puede asignar clientes' : 'No te asignan clientes. Avisa en el mesón cuando vuelvas.'}
              </Text>
            </View>
          </View>
        )}

        {/* ── EN SERVICIO AHORA ── */}
        {inService && (
          <View style={s.inServiceCard}>
            <Text style={s.inServiceLabel}>En servicio ahora</Text>
            <View style={s.inServiceRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.inServiceName}>{inService.client_name}</Text>
                <Text style={s.inServiceSvc}>{inService.service}</Text>
                {inService.drink && (
                  <Text style={s.inServiceDrink}>☕ {inService.drink}</Text>
                )}
              </View>
              <View style={s.elapsedBlock}>
                <ElapsedTimer serviceStart={inService.service_start} />
                <Text style={s.elapsedLbl}>transcurrido</Text>
              </View>
            </View>
            <TouchableOpacity
              style={[s.btn, s.btnCompletar, sheetVisible && s.btnDisabled]}
              onPress={() => setSheetVisible(true)}
              disabled={sheetVisible}
            >
              <Text style={s.btnCompletarTxt}>Completar y cobrar</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Cabecera sala de espera ── */}
        <View style={s.salaHeader}>
          <Text style={s.sectionLabel}>
            Sala de espera: {totalSala}{' '}
            {totalSala === 1 ? 'persona' : 'personas'}
          </Text>
          {(walkIns.length > 0 || citasActivas.length > 0) && (
            <View style={s.salaLegend}>
              {walkIns.length > 0 && (
                <View style={s.legendChip}>
                  <View style={[s.legendDot, { backgroundColor: COLORS.gold }]} />
                  <Text style={s.legendTxt}>{walkIns.length} sin cita</Text>
                </View>
              )}
              {citasActivas.length > 0 && (
                <View style={s.legendChip}>
                  <View style={[s.legendDot, { backgroundColor: COLORS.blue }]} />
                  <Text style={s.legendTxt}>{citasActivas.length} con cita</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* ── Estado vacío ── */}
        {totalSala === 0 && (
          <View style={s.empty}>
            <Text style={s.emptyIco}>✂️</Text>
            <Text style={s.emptyTxt}>Sin clientes en espera</Text>
            <Text style={s.emptySub}>
              Los clientes sin cita aparecen al hacer check-in.{'\n'}
              Las citas agendadas aparecen aquí el día de la reserva.
            </Text>
          </View>
        )}

        {/* ── Walk-ins (desde check-in) ── */}
        {walkIns.map(entry => {
          const isImminent  = entry.status === 'IMMINENT';
          const isPending   = pending.has(entry.id);
          // Cita agendada vinculada a este walk-in por teléfono
          const citaLinked  = entry.phone
            ? citasActivas.find(c => normPhone(c.client_phone) === normPhone(entry.phone))
            : null;
          return (
            <View
              key={'q_' + entry.id}
              style={[s.card, isImminent ? s.cardImminent : s.cardWalkin]}
            >
              {/* Badge de origen */}
              <View style={s.originRow}>
                <View style={[s.originBadge, s.originWalkin]}>
                  <Text style={[s.originTxt, { color: COLORS.gold }]}>Sin cita</Text>
                </View>
                <View style={[s.statusBadge, isImminent ? s.badgeImminent : s.badgeWaiting]}>
                  <Text style={[s.statusTxt, isImminent ? s.statusImminent : s.statusWaiting]}>
                    {isImminent ? 'Próximo' : 'En espera'}
                  </Text>
                </View>
              </View>

              {/* Info cliente */}
              <View style={s.cardBody}>
                <View style={[s.posCircle, isImminent && s.posCircleImminent]}>
                  <Text style={[s.posNum, isImminent && { color: COLORS.gold }]}>
                    {entry.queue_position || '—'}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.clientName}>{entry.client_name}</Text>
                  <Text style={s.clientSvc}>{entry.service}</Text>
                </View>
              </View>

              {/* Chips */}
              <View style={s.chips}>
                {entry.drink ? (
                  <View style={s.chip}><Text style={s.chipTxt}>☕ {entry.drink}</Text></View>
                ) : null}
                <View style={s.chip}>
                  <Text style={s.chipTxt}>~{entry.estimated_wait_min || 0} min espera</Text>
                </View>
                {citaLinked && (
                  <View style={[s.chip, { backgroundColor: tono('blue', 0.1) }]}>
                    <Text style={[s.chipTxt, { color: COLORS.blue }]}>
                      Cita {citaLinked.hora_inicio?.slice(0, 5)}
                    </Text>
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={[s.btn, s.btnIniciar, isPending && s.btnDisabled]}
                onPress={() => handleIniciarCola(entry)}
                disabled={isPending}
              >
                <Text style={s.btnIniciarTxt}>
                  {isPending ? 'Procesando…' : 'Iniciar servicio'}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}

        {/* ── Citas agendadas (desde saulfino-web) ── */}
        {citasActivas.map(cita => {
          const mins       = minsHasta(cita.hora_inicio);
          const isPending  = pending.has('apt_' + cita.id);
          // Cruzar por teléfono primero; si no hay teléfono, fallback por nombre
          const yaEnCola   = cita.client_phone
            ? queue.some(e => e.status !== 'DONE' && normPhone(e.phone) === normPhone(cita.client_phone))
            : queue.some(e => e.status !== 'DONE' && e.client_name?.toLowerCase() === cita.client_name?.toLowerCase());
          const horaStr    = cita.hora_inicio?.slice(0, 5) || '—';
          const minsLabel  = mins === null ? '' :
            mins <= 0   ? '  ·  ahora' :
            mins < 60   ? `  ·  en ${mins} min` :
            `  ·  ${horaStr}`;

          return (
            <View key={'apt_' + cita.id} style={[s.card, s.cardAgendado]}>
              {/* Badge de origen */}
              <View style={s.originRow}>
                <View style={[s.originBadge, s.originAgendado]}>
                  <Text style={[s.originTxt, { color: COLORS.blue }]}>Con cita</Text>
                </View>
                {yaEnCola && (
                  <View style={[s.originBadge, { backgroundColor: tono('ok', 0.12), borderColor: COLORS.ok + '44' }]}>
                    <Text style={[s.originTxt, { color: COLORS.ok }]}>✓ En cola</Text>
                  </View>
                )}
              </View>

              {/* Info cliente */}
              <View style={s.cardBody}>
                <View style={s.horaCircle}>
                  <Text style={s.horaNum}>{horaStr}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.clientName}>{cita.client_name}</Text>
                  <Text style={s.clientSvc}>{cita.svc_nom}</Text>
                </View>
              </View>

              {/* Info adicional */}
              <View style={s.chips}>
                {cita.client_phone && (
                  <View style={s.chip}>
                    <Text style={s.chipTxt}>{cita.client_phone}</Text>
                  </View>
                )}
                <View style={[s.chip, { backgroundColor: tono('blue', 0.1) }]}>
                  <Text style={[s.chipTxt, { color: COLORS.blue }]}>
                    {horaStr}{minsLabel}
                  </Text>
                </View>
              </View>

              {/* Botón: pasar a cola si el cliente llega sin hacer check-in */}
              {!yaEnCola && (
                <TouchableOpacity
                  style={[s.btn, s.btnPasarCola, isPending && s.btnDisabled]}
                  onPress={() => handlePasarACola(cita)}
                  disabled={isPending}
                >
                  <Text style={s.btnPasarColaTxt}>
                    {isPending ? 'Agregando…' : '↓  Cliente llegó · Pasar a cola'}
                  </Text>
                </TouchableOpacity>
              )}

              {yaEnCola && (
                <View style={s.enColaInfo}>
                  <Text style={s.enColaTxt}>Este cliente ya está en la cola de espera</Text>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      <PaymentSheet
        visible={sheetVisible}
        entry={inService}
        barbero={barbero}
        catalogo={catalogo}
        onClose={() => setSheetVisible(false)}
        onCompleted={() => {
          setSheetVisible(false);
          const phone = inService?.phone;
          const name  = inService?.client_name;
          if (phone) {
            Alert.alert(
              'Servicio completado',
              `¿Enviar seguimiento por WhatsApp a ${name}?`,
              [
                { text: 'Omitir', style: 'cancel', onPress: () => cargar(true) },
                { text: 'Enviar', onPress: () => { openPostServiceWhatsApp(phone, name); cargar(true); } },
              ]
            );
          } else {
            cargar(true);
          }
        }}
      />
    </View>
  );
}

const s = hoja(() => ({
  scroll:  { flex: 1 },
  content: { padding: 16, paddingBottom: 48 + BAJO_BARRA },
  center:  { flex: 1, alignItems: 'center', justifyContent: 'center' },

  // Toggle
  toggle: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 14, borderWidth: 1,
  },
  toggleOn:    { backgroundColor: tono('ok', 0.08), borderColor: tono('ok', 0.4) },
  toggleOff:   { backgroundColor: COLORS.oroFondo, borderColor: COLORS.oroBorde },
  toggleDot:   { width: 14, height: 14, borderRadius: 7 },
  toggleLabel: { fontSize: 17, fontWeight: '700' },
  toggleSub:   { fontSize: 13, color: COLORS.text3, marginTop: 2 },

  // EN SERVICIO
  inServiceCard: {
    backgroundColor: COLORS.s2, borderRadius: 16,
    borderWidth: 1.5, borderColor: COLORS.ok,
    borderLeftWidth: 4, borderLeftColor: COLORS.ok,
    padding: 16, marginBottom: 16,
  },
  inServiceLabel:  { fontSize: 13, color: COLORS.ok, fontWeight: '700', marginBottom: 12 },
  inServiceRow:    { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  inServiceName:   { fontSize: 20, color: COLORS.text, fontWeight: '600' },
  inServiceSvc:    { fontSize: 15, color: COLORS.text2, marginTop: 3 },
  inServiceDrink:  { fontSize: 13, color: COLORS.text3, marginTop: 4 },
  elapsedBlock:    { alignItems: 'center', paddingLeft: 16, minWidth: 72 },
  elapsedNum:      { fontSize: 26, color: COLORS.ok, fontWeight: '700', lineHeight: 34 },
  elapsedLbl:      { fontSize: 13, color: COLORS.text3, marginTop: 2 },

  // Sala header
  salaHeader: { marginBottom: 12, gap: 6 },
  sectionLabel: { fontSize: 15, color: COLORS.text, fontWeight: '700' },
  salaLegend:  { flexDirection: 'row', gap: 8 },
  legendChip:  { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot:   { width: 7, height: 7, borderRadius: 4 },
  legendTxt:   { fontSize: 13, color: COLORS.text3 },

  // Cards generales
  card: {
    borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 10,
  },
  cardWalkin:  { backgroundColor: COLORS.s1, borderColor: COLORS.border },
  cardImminent:{ backgroundColor: COLORS.s1, borderColor: COLORS.oroBorde, borderWidth: 2 },
  cardAgendado:{ backgroundColor: COLORS.s1, borderColor: COLORS.border },

  // Origen badge
  originRow:     { flexDirection: 'row', gap: 8, marginBottom: 10, alignItems: 'center' },
  originBadge:   { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1 },
  originWalkin:  { backgroundColor: tono('gold', 0.08), borderColor: tono('gold', 0.2) },
  originAgendado:{ backgroundColor: tono('blue', 0.08), borderColor: tono('blue', 0.2) },
  originTxt:     { fontSize: 13, fontWeight: '700' },

  // Card body
  cardBody:  { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 10 },
  posCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.s3, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  posCircleImminent: { backgroundColor: tono('gold', 0.15) },
  posNum:    { fontSize: 15, color: COLORS.text2, fontWeight: '700' },
  horaCircle:{ width: 50, height: 34, borderRadius: 10, backgroundColor: tono('blue', 0.12), alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  horaNum:   { fontSize: 15, color: COLORS.blue, fontWeight: '700' },

  clientName: { fontSize: 17, color: COLORS.text, fontWeight: '600' },
  clientSvc:  { fontSize: 15, color: COLORS.text2, marginTop: 3 },

  // Status badges
  statusBadge:    { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start', marginLeft: 'auto' },
  badgeWaiting:   { backgroundColor: COLORS.s3 },
  badgeImminent:  { backgroundColor: COLORS.oroFondo, borderWidth: 1, borderColor: COLORS.oroBorde },
  statusTxt:      { fontSize: 13, fontWeight: '700' },
  statusWaiting:  { color: COLORS.text3 },
  statusImminent: { color: COLORS.oro },

  // Chips
  chips:   { flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  chip:    { backgroundColor: COLORS.s3, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 5 },
  chipTxt: { fontSize: 13, color: COLORS.text2 },

  // Botones
  btn:             { borderRadius: 12, paddingVertical: 13, alignItems: 'center', minHeight: 48 },
  btnIniciar:      { backgroundColor: COLORS.s1, borderWidth: 1.5, borderColor: COLORS.gold },
  btnCompletar:    { backgroundColor: COLORS.gold },
  btnPasarCola:    { backgroundColor: tono('blue', 0.1), borderWidth: 1, borderColor: tono('blue', 0.3) },
  btnDisabled:     { opacity: 0.4 },
  btnIniciarTxt:   { fontSize: 17, color: COLORS.gold,  fontWeight: '600' },
  btnCompletarTxt: { fontSize: 17, color: COLORS.sobre, fontWeight: '600' },
  btnPasarColaTxt: { fontSize: 17, color: COLORS.blue,  fontWeight: '600' },

  // "Ya en cola" info
  enColaInfo: { backgroundColor: tono('ok', 0.07), borderRadius: 10, padding: 10, alignItems: 'center' },
  enColaTxt:  { fontSize: 13, color: COLORS.ok },

  // Empty state
  empty:    { alignItems: 'center', paddingVertical: 40 },
  emptyIco: { fontSize: 44, marginBottom: 10 },
  emptyTxt: { fontSize: 17, color: COLORS.text3, marginBottom: 6 },
  emptySub: { fontSize: 13, color: COLORS.text3, textAlign: 'center', lineHeight: 20 },

  // His day, on top
  hoyFila: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 68, backgroundColor: tono('ok', 0.08), borderRadius: 14, borderWidth: 1, borderColor: tono('ok', 0.25), paddingHorizontal: 16, paddingVertical: 10, marginBottom: 12 },
  hoyLbl:  { fontSize: 13, color: COLORS.text2 },
  hoyVal:  { fontSize: 20, color: COLORS.ok, fontFamily: 'Montserrat_700Bold', marginTop: 2 },
}));
