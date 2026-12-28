import React, { useEffect, useState, useCallback } from 'react';
import {
  View, ScrollView, RefreshControl, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { Text, hoja, tono } from '../tema';
import { COLORS, fmt, fmtM, hoy, mesPeriodo } from '../constants';
import CalendarioModal from './CalendarioModal';
import MetaBanner from './MetaBanner';
import DesgloseServicio from '../components/DesgloseServicio';
import { cargarIngresoPorServicio } from '../services/ingresoPorServicio';
import { updateDayNotification } from '../services/DayNotification';
import { api } from '../services/api';
import { ventasBarbero, inicioSemana } from '../services/ventas';
import AvisoIncompleto from '../components/AvisoIncompleto';
import { etiquetaPago, iconoPago, colorPago, fondoPago } from '../services/pagos';

const PERIODOS = [
  { id: 'hoy',    label: 'Hoy'         },
  { id: 'semana', label: 'Esta semana' },
  { id: 'mes',    label: 'Este mes'    },
  { id: 'custom', label: 'Otras fechas' },
];

// Read while rendering: the colors follow the theme.
const estiloPago = (pago) => ({ bg: fondoPago(pago), color: colorPago(pago) });

function getFechaDesde(periodo, customDesde) {
  if (periodo === 'custom') return customDesde || hoy();
  if (periodo === 'semana') return inicioSemana();
  if (periodo === 'mes')    return mesPeriodo() + '-01';
  return hoy();
}

export default function HoyScreen({ barbero, catalogo }) {
  const [periodo,       setPeriodo]      = useState('hoy');
  const [regs,          setRegs]         = useState([]);
  const [loading,       setLoading]      = useState(true);
  const [refreshing,    setRefreshing]   = useState(false);
  const [faltan,        setFaltan]       = useState([]);   // days or months the server did not answer
  const [showCal,       setShowCal]      = useState(false);
  const [fechaDesde,    setFechaDesde]   = useState('');
  const [fechaHasta,    setFechaHasta]   = useState('');
  const [agenda,        setAgenda]       = useState([]);
  const [agendaVisible, setAgendaVisible]= useState(false);
  const [ingresoPorServicio, setIngresoPorServicio] = useState(null);

  const cargar = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const desde = getFechaDesde(periodo, fechaDesde);
      const hasta = periodo === 'custom' && fechaHasta ? fechaHasta : hoy();
      const r = await ventasBarbero(api, barbero.bid, desde, hasta);
      const regsNew = r.registros;
      setFaltan(r.faltan);
      setRegs(regsNew);
      if (periodo === 'hoy') {
        const _n    = regsNew.length;
        const _fact = regsNew.reduce((a, r) => a + (r.precio || 0), 0);
        const _bb   = regsNew.reduce((a, r) => a + (r.bb || 0) + (r.propina || 0), 0);
        updateDayNotification(barbero, _n, _fact, _bb);
      }
    } catch (e) {
      console.error('[HOY] cargar threw:', e?.message, e);
    }
    setLoading(false);
    setRefreshing(false);
  }, [barbero, periodo, fechaDesde, fechaHasta]);

  useEffect(() => { cargar(); }, [periodo, fechaDesde, fechaHasta]);

  // Cargar agenda al montar y refrescar cada 30 s
  useEffect(() => {
    let alive = true;
    const load = () => {
      const fecha = hoy();
      api.agenda(barbero.bid, fecha)
        .then(data => {
          if (alive && data.ok) setAgenda(data.appointments || []);
        })
        .catch(e => console.error('[Agenda] fetch error:', e.message));
    };
    load();
    const t = setInterval(load, 30000);
    return () => { alive = false; clearInterval(t); };
  }, [barbero.bid]);

  // Auto-expandir agenda cuando hay citas
  useEffect(() => {
    if (agenda.length > 0) setAgendaVisible(true);
  }, [agenda.length]);


  // What one service earns THIS barber (server figure). It used to be the average ticket (the price, from 31 requests), which made the services
  // target far too small for an earnings goal.
  useEffect(() => {
    cargarIngresoPorServicio(api, barbero.bid).then(setIngresoPorServicio);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Stats calculados
  const n    = regs.length;
  const fact = regs.reduce((a,r) => a+(r.precio||0), 0);
  // Tips are part of the barber's personal take-home only. They are never part of any business goal, progress or billing figure.
  const bb   = regs.reduce((a,r) => a+(r.bb||0)+(r.propina||0), 0);
  const prop = regs.reduce((a,r) => a+(r.propina||0), 0);
  const tk   = n>0 ? Math.round(fact/n) : 0;

  // Desglose por pago
  const porPago = {};
  regs.forEach(r => {
    if (!porPago[r.pago]) porPago[r.pago] = { n:0, bb:0 };
    porPago[r.pago].n++;
    porPago[r.pago].bb += (r.bb||0)+(r.propina||0);
  });

  return (
    <ScrollView
      style={s.scroll} contentContainerStyle={s.content}
      refreshControl={
        <RefreshControl refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); cargar(true); }}
          tintColor={COLORS.gold} colors={[COLORS.gold]} />
      }
    >
      {/* Selector de período */}
      <View style={s.periodos}>
        {PERIODOS.map(p => (
          <TouchableOpacity key={p.id}
            style={[s.periodoBtn, periodo===p.id && s.periodoBtnOn]}
            onPress={() => {
              if (p.id === 'custom') { setShowCal(true); }
              else { setPeriodo(p.id); }
            }}>
            <Text style={[s.periodoBtnTxt, periodo===p.id && s.periodoBtnTxtOn]}>
              {p.id === 'custom' && fechaDesde ? fechaDesde.slice(5) : p.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <CalendarioModal
        visible={showCal}
        onClose={() => setShowCal(false)}
        onSelect={({ desde, hasta }) => {
          setFechaDesde(desde);
          setFechaHasta(hasta);
          setPeriodo('custom');
        }}
      />

      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color={COLORS.gold} /></View>
      ) : (
        <>
          <AvisoIncompleto faltan={faltan} onReintentar={() => cargar()} />
          {/* Banner de meta */}
          {['hoy', 'semana', 'mes'].includes(periodo) && (
            <MetaBanner periodo={periodo} svc={n} bb={bb} ingresoPorServicio={ingresoPorServicio} configNegocio={catalogo} />
          )}

          {/* Hero */}
          <View style={s.hero}>
            <Text style={s.heroNum}>{n}</Text>
            <Text style={s.heroLbl}>
              {periodo==='hoy' ? 'servicios hoy'
                : periodo==='semana' ? 'servicios esta semana'
                : periodo==='mes' ? 'servicios este mes'
                : 'servicios en esas fechas'}
            </Text>
          </View>

          {/* Stats */}
          <View style={s.grid2}>
            <View style={[s.statCard, s.statGreen]}>
              <Text style={[s.statVal,{color:COLORS.ok}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {bb>=100000?fmtM(bb):'$'+fmt(bb)}
              </Text>
              <Text style={s.statLbl}>Tus ingresos</Text>
            </View>
            <View style={s.statCard}>
              <Text style={s.statVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{n}</Text>
              <Text style={s.statLbl}>Servicios</Text>
            </View>
            <View style={[s.statCard, s.statGold]}>
              <Text style={[s.statVal,{color:COLORS.gold}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>${fmt(tk)}</Text>
              <Text style={s.statLbl}>Ticket prom.</Text>
            </View>
            <View style={s.statCard}>
              <Text style={s.statVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>${fmt(prop)}</Text>
              <Text style={s.statLbl}>Propinas</Text>
            </View>
          </View>

          {/* Desglose por pago */}
          {Object.keys(porPago).length > 0 && periodo !== 'hoy' && (
            <View style={s.card}>
              <Text style={s.cardTitle}>Por forma de pago</Text>
              {Object.entries(porPago).map(([pago, v]) => {
                const ps = estiloPago(pago);
                const pct = n>0 ? Math.round(v.n/n*100) : 0;
                return (
                  <View key={pago} style={{marginBottom:10}}>
                    <View style={s.rowBetween}>
                      <Text style={s.pagoNom}>
                        {iconoPago(pago)} {etiquetaPago(catalogo, pago)}
                      </Text>
                      <Text style={[s.pagoVal,{color:ps.color}]}>
                        {v.n} svc · ${fmt(v.bb)}
                      </Text>
                    </View>
                    <View style={s.barBg}>
                      <View style={[s.barFill,{width:`${pct}%`,backgroundColor:ps.color}]}/>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Lista servicios — solo para hoy y semana */}
          {(periodo==='hoy'||periodo==='semana') && regs.length>0 && (
            <View style={s.card}>
              <Text style={s.cardTitle}>
                {periodo==='hoy' ? 'Servicios del día' : 'Servicios de la semana'}
              </Text>
              {[...regs].sort((a,b)=>(b.ts||0)-(a.ts||0)).map(r => {
                const ps = estiloPago(r.pago);
                return (
                  <View key={r.id} style={s.svcCard}>
                    <View style={s.svcHead}>
                      <Text style={s.svcFecha}>
                        {periodo==='semana'
                          ? (r.fecha_display||r.fecha||'').slice(0,5)
                          : r.hora?.slice(0,5)||'--'}
                      </Text>
                      <View style={[s.pagoBadge,{backgroundColor:ps.bg}]}>
                        <Text style={[s.pagoTxt,{color:ps.color}]}>{etiquetaPago(catalogo, r.pago)}</Text>
                      </View>
                    </View>
                    <DesgloseServicio registro={r} />
                  </View>
                );
              })}
            </View>
          )}

          {/* Para mes e histórico — top servicios */}
          {(periodo==='mes'||periodo==='custom') && regs.length>0 && (
            <View style={s.card}>
              <Text style={s.cardTitle}>Servicios más pedidos</Text>
              {(() => {
                const svcMap = {};
                regs.forEach(r => { svcMap[r.snom]=(svcMap[r.snom]||0)+1; });
                return Object.entries(svcMap)
                  .sort((a,b)=>b[1]-a[1]).slice(0,8)
                  .map(([nom,cnt]) => {
                    const pct = n>0?Math.round(cnt/n*100):0;
                    return (
                      <View key={nom} style={{marginBottom:10}}>
                        <View style={s.rowBetween}>
                          <Text style={s.svcNom}>{nom}</Text>
                          <Text style={s.svcBB}>{cnt} ({pct}%)</Text>
                        </View>
                        <View style={s.barBg}>
                          <View style={[s.barFill,{width:`${pct}%`,backgroundColor:COLORS.gold3}]}/>
                        </View>
                      </View>
                    );
                  });
              })()}
            </View>
          )}

          {regs.length===0 && (
            <View style={s.empty}>
              <Text style={s.emptyIco}>✂️</Text>
              <Text style={s.emptyTxt}>Sin servicios en este período</Text>
            </View>
          )}
        </>
      )}


      {/* ── AGENDA DEL DÍA ── */}
      {periodo === 'hoy' && (
        <View style={s.card}>
          <TouchableOpacity
            style={s.agendaHeader}
            onPress={() => setAgendaVisible(v => !v)}
          >
            <Text style={s.cardTitle}>
              Agenda del día ({agenda.length})
            </Text>
            <Text style={s.agendaToggle}>{agendaVisible ? '▲' : '▼'}</Text>
          </TouchableOpacity>

          {agendaVisible && (
            agenda.length === 0 ? (
              <Text style={s.agendaVacia}>Sin agenda para hoy</Text>
            ) : (
              agenda.map(a => {
                const estadoColor =
                  a.estado === 'confirmado' ? COLORS.ok :
                  a.estado === 'cancelado'  ? COLORS.red :
                  a.estado === 'completado' ? COLORS.blue : COLORS.oro;
                return (
                  <View key={a.id} style={s.agendaItem}>
                    <Text style={s.agendaHora}>{a.hora_inicio?.slice(0, 5)}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={s.agendaCliente}>{a.client_name}</Text>
                      <Text style={s.agendaSvc}>{a.svc_nom}</Text>
                    </View>
                    <View style={[s.agendaBadge,
                      { backgroundColor: estadoColor + '22', borderColor: estadoColor + '55' }]}>
                      <Text style={[s.agendaBadgeTxt, { color: estadoColor }]}>
                        {a.estado}
                      </Text>
                    </View>
                  </View>
                );
              })
            )
          )}
        </View>
      )}
    </ScrollView>
  );
}

const s = hoja(() => ({
  scroll:    { flex:1, backgroundColor:COLORS.bg },
  content:   { padding:18, paddingBottom:32 },
  center:    { padding:40, alignItems:'center' },

  periodos:  { flexDirection:'row', gap:6, marginBottom:16, flexWrap:'wrap' },
  periodoBtn:{ paddingHorizontal:14, minHeight:48, justifyContent:'center', backgroundColor:COLORS.s2,
    borderRadius:20, borderWidth:1, borderColor:COLORS.border },
  periodoBtnOn:{ backgroundColor:tono('gold', 0.1), borderColor:tono('gold', 0.6) },
  periodoBtnTxt:{ fontSize:13, color:COLORS.text2, fontFamily:'Montserrat_500Medium' },
  periodoBtnTxtOn:{ color:COLORS.gold, fontFamily:'Montserrat_700Bold' },

  hero:      { alignItems:'center', paddingVertical:16 },
  heroNum:   { fontSize:44, color:COLORS.ok, fontFamily:'Montserrat_700Bold', lineHeight:52 },
  heroLbl:   { fontSize:13, color:COLORS.text3,
    fontFamily:'Montserrat_400Regular' },

  grid2:     { flexDirection:'row', flexWrap:'wrap', gap:10, marginBottom:14 },
  statCard:  { flex:1, minWidth:'45%', backgroundColor:COLORS.s2, borderRadius:14,
    borderWidth:1, borderColor:COLORS.border, padding:16 },
  statGreen: { backgroundColor:tono('ok', 0.07), borderColor:tono('ok', 0.2) },
  statGold:  { backgroundColor:tono('gold', 0.07), borderColor:tono('gold', 0.2) },
  // 24pt not 26 — sits under the 72pt hero number, slightly smaller preserves visual hierarchy (intentional, not drift)
  statVal:   { fontSize:20, color:COLORS.text, fontFamily:'Montserrat_700Bold' },
  statLbl:   { fontSize:13, color:COLORS.text3, marginTop:4, fontFamily:'Montserrat_400Regular' },

  card:      { backgroundColor:COLORS.s1, borderRadius:14, borderWidth:1,
    borderColor:COLORS.border, padding:18, marginBottom:14 },
  cardTitle: { fontSize:17, color:COLORS.text, marginBottom:14, fontWeight: '700' },

  rowBetween:{ flexDirection:'row', justifyContent:'space-between',
    alignItems:'center', marginBottom:4 },
  pagoNom:   { fontSize:15, color:COLORS.text },
  pagoVal:   { fontSize:15, fontWeight:'600' },
  barBg:     { height:6, backgroundColor:COLORS.border, borderRadius:3, overflow:'hidden' },
  barFill:   { height:6, borderRadius:3 },

  svcRow:    { flexDirection:'row', alignItems:'center', paddingVertical:11,
    borderBottomWidth:1, borderBottomColor:COLORS.border },
  svcCard:   { paddingVertical:11, borderBottomWidth:1, borderBottomColor:COLORS.border },
  svcHead:   { flexDirection:'row', alignItems:'center', marginBottom:6 },
  svcFecha:  { fontSize:13, color:COLORS.text3 },
  svcNom:    { flex:1, fontSize:17, color:COLORS.text, fontWeight:'500' },
  pagoBadge: { borderRadius:20, paddingHorizontal:8, paddingVertical:3, marginHorizontal:6 },
  pagoTxt:   { fontSize:13, fontWeight:'700' },
  svcBB:     { fontSize:15, color:COLORS.ok, fontWeight:'600', minWidth:64, textAlign:'right' },

  empty:     { alignItems:'center', paddingVertical:50 },
  emptyIco:  { fontSize:44, marginBottom:10 },
  emptyTxt:  { fontSize:17, color:COLORS.text3 },

  // KPI
  kpiDisqBanner: { backgroundColor:tono('red', 0.12), borderRadius:10, borderWidth:1,
    borderColor:tono('red', 0.3), padding:12, marginBottom:14 },
  kpiDisqTxt:    { fontSize:15, color:COLORS.red, fontWeight:'600' },
  kpiScoreRow:   { flexDirection:'row', alignItems:'center', gap:16, marginBottom:16 },
  kpiScoreBox:   { flex:1, alignItems:'center', backgroundColor:COLORS.s2, borderRadius:14,
    borderWidth:1, borderColor:COLORS.border, padding:16 },
  kpiScore:      { fontSize:44, fontWeight:'200', lineHeight:56 },
  kpiScoreSub:   { fontSize:13, color:COLORS.text3, marginTop:2 },
  kpiBonusBox:   { flex:1, alignItems:'center', backgroundColor:COLORS.s2, borderRadius:14,
    borderWidth:1, borderColor:COLORS.border, padding:16 },
  kpiBonusLbl:   { fontSize:13, color:COLORS.text3,
    marginBottom:6 },
  kpiBonusVal:   { fontSize:26, fontWeight:'600' },
  kpiMetricRow:  { flexDirection:'row', justifyContent:'space-between', alignItems:'center',
    paddingVertical:9, borderBottomWidth:1, borderBottomColor:COLORS.border },
  kpiMetricNom:  { fontSize:15, color:COLORS.text2, flex:1 },
  kpiMetricVal:  { fontSize:15, color:COLORS.text, fontWeight:'600', minWidth:36,
    textAlign:'right' },

  agendaHeader:   { minHeight:48, flexDirection:'row', justifyContent:'space-between', alignItems:'center' },
  agendaToggle:   { fontSize:15, color:COLORS.text3, marginBottom:14 },
  agendaVacia:    { fontSize:15, color:COLORS.text3, marginTop:4 },
  agendaItem:     { flexDirection:'row', alignItems:'center', paddingVertical:10,
    borderBottomWidth:1, borderBottomColor:COLORS.border, gap:8 },
  agendaHora:     { fontSize:13, color:COLORS.text3, width:46 },
  agendaCliente:  { fontSize:15, color:COLORS.text, fontWeight:'600' },
  agendaSvc:      { fontSize:13, color:COLORS.text2, marginTop:1 },
  agendaBadge:    { paddingHorizontal:8, paddingVertical:3, borderRadius:10, borderWidth:1 },
  agendaBadgeTxt: { fontSize:13, fontWeight:'700' },
}));
