import React, { useState, useEffect, useCallback } from 'react';
import { View, ScrollView, TouchableOpacity, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import { Text, TextInput, hoja, tono } from '../tema';
import { COLORS } from '../constants';
import { fetchAutenticado } from '../services/api';
import { RE_HHMM, cuerpoMarcar, jornadaTexto, notaDe, salidaMuyPronto, estadoDelDia } from '../services/horario';

// Horario (admin). Mirrors the panel's Horarios tab (barberpilot-control, index.html: registrarHora, renderHorarios,
// _horCampoHtml, cargarHorariosDesdeRailway). Same routes, same payloads, same rules: the server decides every rule and
// this screen only shows the state and sends the request.
//   read:  GET  /api/v2/asistencia/hoy
//   write: POST /api/v2/asistencia/marcar  (body built by cuerpoMarcar, the same as the panel)
// Two views of the same data: 'marcar' (everyone in view, one button each: the current time) and 'corregir' (type an hour, with its reason).

export default function HorarioAdmin({ registrosHoy, modo = 'marcar', onCorregir }) {
  const [data, setData] = useState(null);           // last GET /api/v2/asistencia/hoy
  const [err, setErr] = useState('');
  const [guardando, setGuardando] = useState(false); // the panel disables every field while a mark is being saved
  const [aviso, setAviso] = useState('');            // the result line (the panel's toast)
  const [avisoError, setAvisoError] = useState(false);
  const [horas, setHoras] = useState({});            // { [bid]: { entrada?, salida? } } typed times; undefined = show the server value
  const [motivos, setMotivos] = useState({});        // { [bid]: { entrada?, salida? } }
  const [motivoErr, setMotivoErr] = useState(null);  // { bid, tipo } when the server asks for a reason
  const [refrescando, setRefrescando] = useState(false);

  const cargado = !!data && !err;

  const cargar = useCallback(async () => {
    try {
      const r = await fetchAutenticado('/api/v2/asistencia/hoy');
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.detalle || j.error || 'HTTP ' + r.status);
      setData(j); setErr('');
    } catch (e) {
      setErr('No se pudieron leer los horarios del servidor (' + (e.message || 'sin conexión') + ').');
    }
  }, []);

  // Loaded when the tab opens (the panel loads on tab open too); no timer, as in the panel.
  useEffect(() => { cargar(); }, [cargar]);

  const valorCampo = (bid, tipo, servidor) => (horas[bid] && horas[bid][tipo] !== undefined ? horas[bid][tipo] : servidor);

  // registrarHora() of the panel: body {bid, tipo}; hora only when given; motivo only together with an hora.
  const registrar = async (bid, tipo, hora) => {
    if (guardando || !cargado) return;
    const body = cuerpoMarcar(bid, tipo, hora, motivos[bid] && motivos[bid][tipo]);
    setGuardando(true); setAviso(''); setMotivoErr(null);
    try {
      const r = await fetchAutenticado('/api/v2/asistencia/marcar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => ({}));
      setGuardando(false);
      if (!j.ok) {
        setAvisoError(true);
        setAviso('⚠ ' + (j.detalle || j.error || 'No se guardó la hora.') + ' No se cambió nada.');
        if (j.error === 'motivo_requerido') setMotivoErr({ bid, tipo });
        return;
      }
      setAvisoError(false);
      setAviso(j.sin_cambio ? 'Sin cambios: ya estaba ' + j.valor : '✅ ' + (tipo === 'entrada' ? 'Entrada' : 'Salida') + ' guardada: ' + j.valor);
      setHoras(prev => ({ ...prev, [bid]: { ...(prev[bid] || {}), [tipo]: undefined } }));
      setMotivos(prev => ({ ...prev, [bid]: { ...(prev[bid] || {}), [tipo]: undefined } }));
      cargar();   // the panel re-reads the day after a saved mark
    } catch {
      setGuardando(false); setAvisoError(true);
      setAviso('⚠ Sin conexión: la hora NO se guardó. Inténtalo de nuevo.');
    }
  };

  const marcarAhora = (bid, tipo) => registrar(bid, tipo, '');

  // The one button of each row. Right after an entry it already says "Marcar salida": a quick second tap is asked first.
  const tocarFila = (b) => {
    if (!b.entrada) { marcarAhora(b.bid, 'entrada'); return; }
    const ahora = new Date();
    const m = salidaMuyPronto(b.entrada, String(ahora.getHours()).padStart(2, '0') + ':' + String(ahora.getMinutes()).padStart(2, '0'));
    if (m === null) { marcarAhora(b.bid, 'salida'); return; }
    Alert.alert('¿Marcar la salida de ' + b.nombre + '?', m === 0 ? 'Acaba de entrar.' : 'Entró hace ' + m + (m === 1 ? ' minuto.' : ' minutos.'), [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Marcar salida', onPress: () => marcarAhora(b.bid, 'salida') },
    ]);
  };

  // guardarHoraDeCampo() of the panel: the typed time must be HH:MM.
  const guardarCampo = (bid, tipo, servidor) => {
    const v = valorCampo(bid, tipo, servidor || '');
    if (!RE_HHMM.test(v)) { setAvisoError(true); setAviso('Escribe la hora (HH:MM) antes de guardar.'); return; }
    registrar(bid, tipo, v);
  };

  const barberos = data ? data.barberos : [];
  const umbral = data ? data.motivo_obligatorio_min : null;

  const campo = (b, tipo, servidor, meta) => {
    const etiqueta = tipo === 'entrada' ? 'Entrada' : 'Salida';
    const tiene = !!servidor;
    const valor = valorCampo(b.bid, tipo, servidor || '');
    const nota = notaDe(meta);
    const conMotivoErr = motivoErr && motivoErr.bid === b.bid && motivoErr.tipo === tipo;
    return (
      <View style={{ flex: 1 }}>
        <Text style={s.etiqueta}>{etiqueta}</Text>
        <TextInput
          value={valor}
          onChangeText={(t) => setHoras(prev => ({ ...prev, [b.bid]: { ...(prev[b.bid] || {}), [tipo]: t } }))}
          editable={cargado && !guardando}
          placeholder="HH:MM"
          placeholderTextColor={COLORS.text3}
          keyboardType="numbers-and-punctuation"
          maxLength={5}
          style={[s.input, tiene && { borderColor: tipo === 'entrada' ? COLORS.ok : COLORS.blue }]}
        />
        <View style={s.botones}>
          {!tiene && (
            <TouchableOpacity style={[s.btnPequeno, (!cargado || guardando) && s.deshabilitado]} disabled={!cargado || guardando} onPress={() => marcarAhora(b.bid, tipo)}>
              <Text style={s.btnPequenoTxt}>Marcar ahora</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[s.btnPequeno, { backgroundColor: tiene ? (tipo === 'entrada' ? COLORS.ok : COLORS.blue) : COLORS.text2 }, (!cargado || guardando) && s.deshabilitado]}
            disabled={!cargado || guardando} onPress={() => guardarCampo(b.bid, tipo, servidor)}>
            <Text style={s.btnPequenoTxt}>{tiene ? 'Corregir' : 'Guardar hora'}</Text>
          </TouchableOpacity>
        </View>
        <TextInput
          value={(motivos[b.bid] && motivos[b.bid][tipo]) || ''}
          onChangeText={(t) => setMotivos(prev => ({ ...prev, [b.bid]: { ...(prev[b.bid] || {}), [tipo]: t } }))}
          editable={cargado && !guardando}
          maxLength={200}
          placeholder="Motivo"
          placeholderTextColor={COLORS.text3}
          style={[s.inputMotivo, conMotivoErr && { borderColor: COLORS.red }]}
        />
        {!!nota && <Text style={s.nota}>{nota}</Text>}
      </View>
    );
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.bg }} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refrescando} tintColor={COLORS.gold} colors={[COLORS.gold]}
        onRefresh={async () => { setRefrescando(true); await cargar(); setRefrescando(false); }} />}>
      {modo === 'corregir' && (
        <Text style={s.explica}>
          Escribe la hora y pulsa «Guardar hora». Queda anotado quién la corrigió. Si se aleja de ahora más de {umbral != null ? umbral + ' minutos' : 'lo permitido'}, escribe también el motivo.
        </Text>
      )}

      {!!err && (
        <TouchableOpacity onPress={cargar} style={s.aviso}>
          <Text style={s.avisoTxt}>{err} Toca para reintentar.</Text>
        </TouchableOpacity>
      )}
      {!!aviso && <Text style={[s.resultado, { color: avisoError ? COLORS.red : COLORS.ok }]}>{aviso}</Text>}
      {!data && !err && <ActivityIndicator color={COLORS.gold} style={{ marginTop: 20 }} />}

      {modo === 'marcar' ? barberos.map((b) => {
        const servicios = (registrosHoy || []).filter(r => r.bid === b.bid).length;
        const quieto = !cargado || guardando;
        return (
          <View key={b.bid} style={[s.persona, !b.entrada && s.personaFalta]}>
            <View style={{ flex: 1 }}>
              <Text style={s.cabeceraNom} numberOfLines={1}>{b.nombre}</Text>
              <Text style={s.estado}>{estadoDelDia(b)}</Text>
              <Text style={s.cabeceraSvc}>{servicios === 1 ? '1 servicio hoy' : servicios + ' servicios hoy'}</Text>
            </View>
            {!(b.entrada && b.salida) && !(b.salida && !b.entrada) && (
              <TouchableOpacity disabled={quieto} onPress={() => tocarFila(b)} accessibilityRole="button"
                accessibilityLabel={(b.entrada ? 'Marcar salida de ' : 'Marcar entrada de ') + b.nombre}
                style={[s.marcar, b.entrada && s.marcarSalida, quieto && s.deshabilitado]}>
                <Text style={[s.marcarTxt, b.entrada && { color: COLORS.gold }]}>{b.entrada ? 'Marcar salida' : 'Marcar entrada'}</Text>
              </TouchableOpacity>
            )}
          </View>
        );
      }) : barberos.map((b) => (
        <View key={b.bid} style={s.tarjeta}>
          <View style={s.cabecera}>
            <Text style={s.cabeceraNom}>{b.nombre}</Text>
            <Text style={s.cabeceraSvc}>Jornada: {jornadaTexto(b.entrada, b.salida)}</Text>
          </View>
          <View style={s.cuerpo}>
            {campo(b, 'entrada', b.entrada, b.entrada_meta)}
            {campo(b, 'salida', b.salida, b.salida_meta)}
          </View>
        </View>
      ))}

      {modo === 'marcar' && data && (
        <TouchableOpacity style={s.corregir} onPress={onCorregir} accessibilityRole="button">
          <Text style={s.corregirTxt}>Corregir una hora</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const s = hoja(() => ({
  content: { padding: 18, paddingBottom: 32 },
  explica: { fontSize: 15, color: COLORS.text2, lineHeight: 20, marginBottom: 14 },
  aviso: { backgroundColor: COLORS.s2, borderRadius: 12, padding: 12, marginBottom: 10 },
  avisoTxt: { fontSize: 15, color: COLORS.red },
  resultado: { fontSize: 15, fontWeight: '600', marginBottom: 10 },
  tarjeta: { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12, overflow: 'hidden' },
  cabecera: { backgroundColor: COLORS.s3, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cabeceraNom: { fontSize: 17, color: COLORS.text, fontWeight: '700' },
  cabeceraSvc: { fontSize: 13, color: COLORS.text2, marginTop: 2 },
  cuerpo: { flexDirection: 'row', gap: 12, padding: 14 },
  etiqueta: { fontSize: 13, color: COLORS.text3, marginBottom: 6 },
  input: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.s2, color: COLORS.text, paddingHorizontal: 10, fontSize: 17 },
  inputMotivo: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.s2, color: COLORS.text, paddingHorizontal: 10, fontSize: 13, marginTop: 6 },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  btnPequeno: { minHeight: 48, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 10, backgroundColor: COLORS.text2 },
  btnPequenoTxt: { fontSize: 13, color: COLORS.sobre, fontWeight: '700' },
  deshabilitado: { opacity: 0.4 },
  nota: { fontSize: 13, color: COLORS.text3, marginTop: 4 },
  // 'marcar': one row per person
  persona: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 14, marginBottom: 10 },
  personaFalta: { borderColor: COLORS.oroBorde, backgroundColor: COLORS.oroFondo },
  estado: { fontSize: 15, color: COLORS.text, marginTop: 2 },
  marcar: { minHeight: 48, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.gold, backgroundColor: COLORS.gold, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  marcarSalida: { backgroundColor: COLORS.s1 },
  marcarTxt: { fontSize: 15, color: COLORS.sobre, fontWeight: '700' },
  corregir: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: COLORS.border2, marginTop: 4, backgroundColor: tono('gold', 0.06) },
  corregirTxt: { fontSize: 15, color: COLORS.gold, fontWeight: '700' },
}));
