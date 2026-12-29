// "Ganancias": everything the barber earned, in one place and worked out one way (services/ganancias.js). It replaces the old Hoy, Mi Mes and Cobrar
// tabs and the figures that were in Perfil. Tendencias opens from here.
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, AppState } from 'react-native';
import { Text, hoja, tono } from '../tema';
import Vidrio from '../components/Vidrio';
import { BAJO_BARRA } from '../components/BarraAbajo';
import { COLORS, fmt, hoy, mesPeriodo, diaTexto, mesTexto } from '../constants';
import { api } from '../services/api';
import { ventasBarbero, inicioSemana } from '../services/ventas';
import { resumirVentas } from '../services/ganancias';
import { cargarIngresoPorServicio } from '../services/ingresoPorServicio';
import { etiquetaPago, colorPago, fondoPago } from '../services/pagos';
import { updateDayNotification } from '../services/DayNotification';
import CalendarioModal from './CalendarioModal';
import MetaBanner from './MetaBanner';
import AvisoIncompleto from '../components/AvisoIncompleto';
import DesgloseServicio from '../components/DesgloseServicio';
import Opcion from '../components/Opcion';
import CitasDeHoy from '../components/CitasDeHoy';
import Pieza from '../components/Pieza';
import { piezaPago } from '../piezas';

const PERIODOS = [
  { id: 'hoy',    label: 'Hoy',    accesible: 'Hoy' },
  { id: 'semana', label: 'Semana', accesible: 'Esta semana' },
  { id: 'mes',    label: 'Mes',    accesible: 'Este mes' },
  { id: 'todo',   label: 'Todo',   accesible: 'Todo mi historial' },
  { id: 'fechas', label: 'Fechas', accesible: 'Elegir fechas' },
];
const INICIO = '2026-01-01';   // the first month with data in the App
const diaCorto = (f) => f.split('-').reverse().slice(0, 2).join('/');

export default function GananciasScreen({ barbero, catalogo, onVerTendencias }) {
  const [periodo,    setPeriodo]    = useState('hoy');
  const [fechas,     setFechas]     = useState(null);   // { desde, hasta } of "Fechas"
  const [regs,       setRegs]       = useState([]);
  const [faltan,     setFaltan]     = useState([]);     // days or months the server did not answer
  const [pago,       setPago]       = useState(null);   // one payment method, to see only those services
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCal,    setShowCal]    = useState(false);
  const [ingresoPorServicio, setIngresoPorServicio] = useState(null);

  const turno = useRef(0);   // a long period can answer after a newer choice: only the last request may write the figures
  const cargar = useCallback(async (silent = false) => {
    const mio = ++turno.current;
    if (!silent) setLoading(true);
    try {
      const hasta = periodo === 'fechas' ? fechas.hasta : hoy();
      const desde = periodo === 'fechas' ? fechas.desde
        : periodo === 'semana' ? inicioSemana()
        : periodo === 'mes' ? mesPeriodo() + '-01'
        : periodo === 'todo' ? INICIO : hoy();
      const r = await ventasBarbero(api, barbero.bid, desde, hasta);
      if (mio !== turno.current) return;
      setRegs(r.registros);
      setFaltan(r.faltan);
      if (periodo === 'hoy' && r.faltan.length === 0) {
        const d = resumirVentas(r.registros);
        updateDayNotification(barbero, d.n, null, d.ganado);
      }
    } catch (e) {
      console.error('[Ganancias]', e?.message);
    }
    if (mio !== turno.current) return;
    setLoading(false);
    setRefreshing(false);
  }, [barbero, periodo, fechas]);

  useEffect(() => { cargar(); }, [cargar]);
  // The first screen of the barber: today's figures refresh each minute while the App is in front, and any period when it comes back to the front.
  useEffect(() => {
    const id = periodo === 'hoy' ? setInterval(() => { if (AppState.currentState === 'active') cargar(true); }, 60000) : null;
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') cargar(true); });
    return () => { if (id) clearInterval(id); sub.remove(); };
  }, [cargar, periodo]);
  useEffect(() => { cargarIngresoPorServicio(api, barbero.bid).then(setIngresoPorServicio); }, [barbero.bid]);

  const elegir = (id) => {
    if (id === 'fechas') { setShowCal(true); return; }
    setPago(null); setPeriodo(id);
  };

  const d = resumirVentas(regs);
  const lista = [...regs].filter((r) => !pago || r.pago === pago).sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const conLista = periodo === 'hoy' || periodo === 'semana' || pago !== null;
  const VISIBLES = 60;   // a long period can hold hundreds of services: the newest ones are enough on a phone
  const cuando = periodo === 'hoy' ? diaTexto(hoy())
    : periodo === 'semana' ? 'Esta semana, desde el lunes'
    : periodo === 'mes' ? mesTexto(mesPeriodo())
    : periodo === 'todo' ? 'Desde enero de 2026'
    : fechas.desde === fechas.hasta ? 'El ' + diaCorto(fechas.desde) : 'Del ' + diaCorto(fechas.desde) + ' al ' + diaCorto(fechas.hasta);

  return (
    <ScrollView
      style={s.scroll} contentContainerStyle={s.content}
      refreshControl={
        <RefreshControl refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); cargar(true); }}
          tintColor={COLORS.gold} colors={[COLORS.gold]} />
      }
    >
      <View style={s.periodos} accessibilityRole="tablist">
        {PERIODOS.map((p) => (
          <TouchableOpacity key={p.id} style={[s.periodo, periodo === p.id && s.periodoOn]} onPress={() => elegir(p.id)}
            accessibilityRole="tab" accessibilityLabel={p.accesible} accessibilityState={{ selected: periodo === p.id }}>
            <Text style={[s.periodoTxt, periodo === p.id && s.periodoTxtOn]}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <CalendarioModal
        visible={showCal}
        onClose={() => setShowCal(false)}
        onSelect={({ desde, hasta }) => { setPago(null); setFechas({ desde, hasta: hasta || desde }); setPeriodo('fechas'); }}
      />

      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color={COLORS.gold} /></View>
      ) : (
        <>
          <AvisoIncompleto faltan={faltan} onReintentar={() => cargar()} />

          <Vidrio radio={22} style={s.total}>
            <Text style={s.cuando}>{cuando}</Text>
            <Text style={s.monto} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>${fmt(d.ganado)}</Text>
            <Text style={s.paraTi}>Para ti, con propinas</Text>
            <View style={s.datos}>
              {[[String(d.n), d.n === 1 ? 'servicio' : 'servicios'], ['$' + fmt(d.ticket), 'ticket prom.'], ['$' + fmt(d.propinas), 'propinas']].map(([v, l]) => (
                <View key={l} style={s.dato}>
                  <Text style={s.datoVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{v}</Text>
                  <Text style={s.datoLbl}>{l}</Text>
                </View>
              ))}
            </View>
          </Vidrio>

          {periodo === 'hoy' && <CitasDeHoy bid={barbero.bid} />}

          <MetaBanner periodo={periodo} svc={d.n} bb={d.ganado} ingresoPorServicio={ingresoPorServicio} configNegocio={catalogo} />

          {d.porPago.length > 0 && (
            <View style={s.card}>
              <Text style={s.cardTitle}>Por forma de pago</Text>
              <Text style={s.ayuda}>Toca una para ver solo esos servicios</Text>
              {d.porPago.map(([clave, v]) => {
                const on = pago === clave;
                const pct = d.ganado > 0 ? Math.round(v.gan / d.ganado * 100) : 0;   // share of his earnings
                return (
                  <TouchableOpacity key={clave} style={[s.pago, on && s.pagoOn]} onPress={() => setPago(on ? null : clave)}
                    accessibilityRole="button" accessibilityLabel={'Ver solo ' + etiquetaPago(catalogo, clave)} accessibilityState={{ selected: on }}>
                    <View style={s.rowBetween}>
                      <View style={s.pagoQue}><Pieza nombre={piezaPago(clave)} lado={36} /><Text style={s.pagoNom}>{etiquetaPago(catalogo, clave)}</Text></View>
                      <Text style={[s.pagoVal, { color: colorPago(clave) }]}>${fmt(v.gan)}</Text>
                    </View>
                    <View style={s.barBg}><View style={[s.barFill, { width: pct + '%', backgroundColor: colorPago(clave) }]} /></View>
                    <Text style={s.pagoSub}>{v.n} {v.n === 1 ? 'servicio' : 'servicios'}, {pct}% de tus ganancias</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {conLista && lista.length > 0 && (
            <View style={s.card}>
              <View style={s.rowBetween}>
                <Text style={[s.cardTitle, { flex: 1 }]}>{pago ? 'Servicios con ' + etiquetaPago(catalogo, pago).toLowerCase() : periodo === 'hoy' ? 'Servicios de hoy' : 'Servicios de la semana'}</Text>
                {pago && (
                  <TouchableOpacity style={s.quitar} onPress={() => setPago(null)} accessibilityRole="button">
                    <Text style={s.quitarTxt}>Ver todos</Text>
                  </TouchableOpacity>
                )}
              </View>
              {lista.slice(0, VISIBLES).map((r) => (
                <View key={r.id} style={s.svcCard}>
                  <View style={s.svcHead}>
                    <Text style={s.svcFecha}>{(periodo === 'hoy' ? '' : diaCorto(r.fecha) + ', ') + (r.hora?.slice(0, 5) || '--')}</Text>
                    <View style={[s.pagoBadge, { backgroundColor: fondoPago(r.pago) }]}>
                      <Text style={[s.pagoBadgeTxt, { color: colorPago(r.pago) }]}>{etiquetaPago(catalogo, r.pago)}</Text>
                    </View>
                  </View>
                  <DesgloseServicio registro={r} />
                </View>
              ))}
              {lista.length > VISIBLES && <Text style={s.ayuda}>Se muestran los {VISIBLES} más recientes de {lista.length}.</Text>}
            </View>
          )}

          {(periodo === 'mes' || periodo === 'todo' || periodo === 'fechas') && d.n > 0 && (
            <View style={s.card}>
              <Text style={s.cardTitle}>Servicios más pedidos</Text>
              {d.servicios.map(([nom, cnt]) => {
                const pct = Math.round(cnt / d.n * 100);
                return (
                  <View key={nom} style={{ marginBottom: 12 }}>
                    <View style={s.rowBetween}>
                      <Text style={s.svcNom} numberOfLines={1}>{nom}</Text>
                      <Text style={s.svcCnt}>{cnt} ({pct}%)</Text>
                    </View>
                    <View style={s.barBg}><View style={[s.barFill, { width: pct + '%', backgroundColor: COLORS.gold3 }]} /></View>
                  </View>
                );
              })}
              {d.horaPunta && <Text style={s.linea}>Tu hora con más clientes: <Text style={s.fuerte}>{d.horaPunta[0]}:00</Text>, con {d.horaPunta[1]} {d.horaPunta[1] === 1 ? 'servicio' : 'servicios'}</Text>}
              <Text style={s.linea}>Upselling: <Text style={s.fuerte}>{d.mejorados}</Text></Text>
            </View>
          )}

          {d.n === 0 && (
            <View style={s.empty}>
              <Pieza nombre="silla-verde" lado={112} style={{ marginBottom: 10 }} />
              <Text style={s.emptyTxt}>{periodo === 'hoy' ? 'Hoy aún no tienes servicios' : 'Sin servicios en este período'}</Text>
            </View>
          )}

          <Opcion icono="trending-up" titulo="Tus mejores horas y días" detalle="Cuándo ganas más, este mes" onPress={onVerTendencias} />
        </>
      )}
    </ScrollView>
  );
}

const s = hoja(() => ({
  scroll:    { flex: 1 },
  content:   { padding: 16, paddingBottom: 32 + BAJO_BARRA },
  center:    { padding: 40, alignItems: 'center' },

  periodos:  { flexDirection: 'row', gap: 6, marginBottom: 14, flexWrap: 'wrap' },
  periodo:   { flexGrow: 1, minWidth: 48, paddingHorizontal: 8, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.s1, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  periodoOn: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  periodoTxt:  { fontSize: 13, color: COLORS.text2, fontWeight: '700' },
  periodoTxtOn:{ color: COLORS.sobre },

  total:     { padding: 18, marginBottom: 14 },
  cuando:    { fontSize: 15, color: COLORS.text2 },
  monto:     { fontSize: 44, color: COLORS.ok, fontFamily: 'Montserrat_700Bold', marginTop: 2 },
  paraTi:    { fontSize: 13, color: COLORS.text2 },
  datos:     { flexDirection: 'row', gap: 10, marginTop: 14, marginHorizontal: -8, marginBottom: -8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: tono('text', 0.1), backgroundColor: tono('text', 0.05) },   // the second sheet of glass
  dato:      { flex: 1 },
  datoVal:   { fontSize: 17, color: COLORS.text, fontFamily: 'Montserrat_700Bold' },
  datoLbl:   { fontSize: 13, color: COLORS.text3, marginTop: 2 },

  card:      { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, borderBottomWidth: 4, borderBottomColor: COLORS.filo, padding: 16, marginBottom: 14 },
  cardTitle: { fontSize: 17, color: COLORS.text, marginBottom: 4, fontWeight: '700' },
  ayuda:     { fontSize: 13, color: COLORS.text3, marginBottom: 8 },
  rowBetween:{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 10 },

  pago:      { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: COLORS.s1, paddingVertical: 8, paddingHorizontal: 10, marginHorizontal: -10 },
  pagoOn:    { backgroundColor: tono('gold', 0.08), borderColor: tono('gold', 0.5) },
  pagoQue:   { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  pagoNom:   { fontSize: 15, color: COLORS.text, fontWeight: '700' },
  pagoVal:   { fontSize: 17, fontWeight: '700' },
  pagoSub:   { fontSize: 13, color: COLORS.text3, marginTop: 4 },
  barBg:     { height: 6, backgroundColor: COLORS.border, borderRadius: 3, overflow: 'hidden' },
  barFill:   { height: 6, borderRadius: 3 },
  quitar:    { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  quitarTxt: { fontSize: 15, color: COLORS.gold, fontWeight: '700' },

  svcCard:   { borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 12 },
  svcHead:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  svcFecha:  { fontSize: 15, color: COLORS.text2, fontWeight: '700' },
  pagoBadge: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
  pagoBadgeTxt: { fontSize: 13, fontWeight: '700' },
  svcNom:    { fontSize: 15, color: COLORS.text, flex: 1 },
  svcCnt:    { fontSize: 15, color: COLORS.text2 },
  linea:     { fontSize: 15, color: COLORS.text2, marginTop: 4 },
  fuerte:    { color: COLORS.text, fontWeight: '700' },

  empty:     { alignItems: 'center', paddingVertical: 30 },
  emptyTxt:  { fontSize: 17, color: COLORS.text2 },
}));
