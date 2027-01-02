import { BAJO_BARRA } from '../components/BarraAbajo';
import React, { useState, useEffect } from 'react';
import {
  View, ScrollView, RefreshControl, ActivityIndicator, Dimensions,
} from 'react-native';
import { Text, hoja, tono } from '../tema';
import { api } from '../services/api';
import { ventasBarbero } from '../services/ventas';
import { useLocal } from '../hooks/useLocal';
import { horasDelGrafico } from '../services/local';
import AvisoIncompleto from '../components/AvisoIncompleto';
import { COLORS, fmt, fmtM, hoy, mesPeriodo, mesTexto } from '../constants';
const { width } = Dimensions.get('window');
const CHART_W = width - 36;

const DIAS  = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];

export default function TendenciasScreen({ barbero }) {
  const local = useLocal();   // the hours of the charts are the shop's
  const [datos,     setDatos]     = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [refreshing,setRefreshing]= useState(false);

  const cargar = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      // The barber's month in one request (GET /barbero/:bid/mes/:periodo).
      const desde = mesPeriodo() + '-01';
      const { registros, faltan } = await ventasBarbero(api, barbero.bid, desde, hoy());

      // Acumular por hora, por día de semana, y la cuenta real de cada hora en cada día (mapa de calor)
      const porHora  = {}; // { '10': { svc, fact } }
      const porDia   = {}; // { 0:lun, 1:mar... }
      const porDiaHora = {}; // { '0-10': servicios }
      [0,1,2,3,4,5,6].forEach(d => { porDia[d] = { svc: 0, fact: 0 }; });

      registros.forEach(reg => {
        const dowIdx = (new Date(reg.fecha + 'T12:00:00').getDay() + 6) % 7; // lunes=0
        const hora = parseInt((reg.hora||'00:00').slice(0,2), 10);
        const ingreso = (reg.bb || 0) + (reg.propina || 0);
        if (reg.hora && hora >= 0) {
          porHora[hora] = porHora[hora] || { svc: 0, fact: 0 };
          porHora[hora].svc++;
          porHora[hora].fact += ingreso;
          porDiaHora[dowIdx + '-' + hora] = (porDiaHora[dowIdx + '-' + hora] || 0) + 1;
        }
        porDia[dowIdx].svc++;
        porDia[dowIdx].fact += ingreso;
      });
      const totalRegs = registros.length;

      setDatos({ porHora, porDia, porDiaHora, totalRegs, faltan });
    } catch {}
    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => { cargar(); }, [barbero?.bid]);

  if (loading) return (
    <View style={s.center}><ActivityIndicator size="large" color={COLORS.gold}/></View>
  );

  if (!datos) return null;

  const { porHora, porDia, porDiaHora } = datos;
  const HORAS = horasDelGrafico(local && local.horas, Object.keys(porHora).map(Number));

  // Máximos para escalar
  const maxCelda    = Math.max(...Object.keys(porDiaHora).filter(k => HORAS.includes(Number(k.split('-')[1]))).map(k => porDiaHora[k]), 1);
  const maxDiaSvc   = Math.max(...[0,1,2,3,4,5,6].map(d => porDia[d]?.svc||0), 1);
  const maxHoraFact = Math.max(...HORAS.map(h => porHora[h]?.fact||0), 1);

  const BAR_H = 120;
  const horaBarW = (CHART_W - 86) / HORAS.length - 4;
  const diaBarW  = (CHART_W - 86) / 7 - 4;

  // Color por intensidad (heatmap)
  const heatColor = (val, max) => {
    const pct = val / max;
    if (pct === 0) return COLORS.border;
    if (pct < 0.25) return tono('gold', 0.2);
    if (pct < 0.5)  return tono('gold', 0.5);
    if (pct < 0.75) return tono('gold', 0.8);
    return COLORS.gold;
  };

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={refreshing}
        onRefresh={() => { setRefreshing(true); cargar(true); }}
        tintColor={COLORS.gold} colors={[COLORS.gold]}/>}>

      <Text style={s.titulo}>Tendencias de {mesTexto(mesPeriodo()).toLowerCase()}</Text>
      <Text style={s.sub}>{datos.totalRegs} servicios analizados</Text>
      <AvisoIncompleto faltan={datos.faltan} onReintentar={() => cargar()} />

      {/* ── GRÁFICO POR HORA ───────────────────────────────── */}
      <View style={s.card}>
        <Text style={s.cardTitle}>Ganancias por hora</Text>
        <Text style={s.cardSub}>Identifica tus horas punta y valle</Text>

        <View style={s.chartWrap}>
          {/* Eje Y */}
          <View style={s.yAxis}>
            <Text style={s.yLbl}>{fmtM(maxHoraFact)}</Text>
            <Text style={s.yLbl}>{fmtM(maxHoraFact/2)}</Text>
            <Text style={s.yLbl}>$0</Text>
          </View>
          {/* Barras */}
          <View style={[s.barsWrap, { height: BAR_H + 24 }]}>
            {HORAS.map(h => {
              const v    = porHora[h]?.fact || 0;
              const pct  = v / maxHoraFact;
              const barH = Math.max(2, Math.round(pct * BAR_H));
              const color = heatColor(v, maxHoraFact);
              const esPunta = pct >= 0.75;
              return (
                <View key={h} style={[s.barCol, { width: horaBarW }]}>
                  {esPunta && <Text style={s.puntaTag}>🔥</Text>}
                  <View style={[s.bar, { height: barH, backgroundColor: color, width: horaBarW }]}/>
                  <Text style={s.barLbl}>{h}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Leyenda horas */}
        {(() => {
          const sorted = [...HORAS].sort((a,b) => (porHora[b]?.fact||0)-(porHora[a]?.fact||0));
          const top3 = sorted.slice(0,3);
          const bot3 = sorted.slice(-3).reverse();
          return (
            <View style={{ marginTop: 14 }}>
              <View style={s.legendRow}>
                <Text style={s.legendIco}>🔥</Text>
                <Text style={s.legendTxt}>Horas punta: {top3.map(h=>h+':00').join(', ')}</Text>
              </View>
              <View style={s.legendRow}>
                <Text style={s.legendIco}>❄️</Text>
                <Text style={s.legendTxt}>Horas valle: {bot3.map(h=>h+':00').join(', ')}</Text>
              </View>
            </View>
          );
        })()}
      </View>

      {/* ── GRÁFICO POR DÍA ────────────────────────────────── */}
      <View style={s.card}>
        <Text style={s.cardTitle}>Servicios por día de la semana</Text>
        <Text style={s.cardSub}>¿Cuál es tu día más cargado?</Text>

        <View style={s.chartWrap}>
          <View style={s.yAxis}>
            <Text style={s.yLbl}>{maxDiaSvc}</Text>
            <Text style={s.yLbl}>{Math.round(maxDiaSvc/2)}</Text>
            <Text style={s.yLbl}>0</Text>
          </View>
          <View style={[s.barsWrap, { height: BAR_H + 24 }]}>
            {[0,1,2,3,4,5,6].map(d => {
              const v    = porDia[d]?.svc || 0;
              const pct  = v / maxDiaSvc;
              const barH = Math.max(2, Math.round(pct * BAR_H));
              const color = heatColor(v, maxDiaSvc);
              const esPunta = pct >= 0.75;
              return (
                <View key={d} style={[s.barCol, { width: diaBarW }]}>
                  {esPunta && <Text style={s.puntaTag}>🔥</Text>}
                  <View style={[s.bar, { height: barH, backgroundColor: color, width: diaBarW }]}/>
                  <Text style={s.barLbl}>{DIAS[d]}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Tabla resumen por día */}
        <View style={{ marginTop: 16 }}>
          {[0,1,2,3,4,5,6].map(d => {
            const v = porDia[d]?.svc || 0;
            const f = porDia[d]?.fact || 0;
            const pct = Math.round(v / maxDiaSvc * 100);
            return (
              <View key={d} style={s.diaRow}>
                <Text style={[s.diaNom, pct >= 75 && {color: COLORS.gold, fontWeight:'700'}]}>
                  {pct >= 75 ? '🔥' : pct <= 25 ? '❄️' : '  '} {DIAS[d]}
                </Text>
                <View style={s.diaBar}>
                  <View style={[s.diaBarFill, {
                    width: `${pct}%`,
                    backgroundColor: heatColor(v, maxDiaSvc)
                  }]}/>
                </View>
                <Text style={s.diaSvc}>{v}</Text>
                <Text style={s.diaFact}>${fmt(f)}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* ── MAPA DE CALOR HORA × DÍA ───────────────────────── */}
      <View style={s.card}>
        <Text style={s.cardTitle}>Mapa de calor</Text>
        <Text style={s.cardSub}>Hora vs día de la semana</Text>
        <Text style={{fontSize:13,color:COLORS.text3,marginBottom:10}}>
          Más intenso, más servicios
        </Text>

        {/* Header horas */}
        <View style={{flexDirection:'row',marginBottom:4}}>
          <View style={{width:32}}/>
          {HORAS.map(h => (
            <View key={h} style={{flex:1,alignItems:'center'}}>
              <Text style={{fontSize:13,color:COLORS.text3}}>{h}</Text>
            </View>
          ))}
        </View>

        {/* Filas por día */}
        {[0,1,2,3,4,5,6].map(d => (
          <View key={d} style={{flexDirection:'row',marginBottom:3,alignItems:'center'}}>
            <Text style={{width:32,fontSize:13,color:COLORS.text3}}>{DIAS[d]}</Text>
            {HORAS.map(h => {
              const bg = heatColor(porDiaHora[d + '-' + h] || 0, maxCelda);
              return (
                <View key={h} style={{flex:1,height:18,marginHorizontal:1,
                  borderRadius:3,backgroundColor:bg}}/>
              );
            })}
          </View>
        ))}
      </View>

    </ScrollView>
  );
}

const s = hoja(() => ({
  scroll:   { flex:1 },
  content:  { padding:18, paddingBottom:40 + BAJO_BARRA },
  center:   { flex:1, alignItems:'center', justifyContent:'center', backgroundColor:COLORS.bg },
  titulo:   { fontSize:15, color:COLORS.text, marginBottom:4, fontWeight: '700' },
  sub:      { fontSize:15, color:COLORS.text2, marginBottom:16 },

  card:     { backgroundColor:COLORS.s1, borderRadius:14, borderWidth:1,
    borderColor:COLORS.border, padding:18, marginBottom:14 },
  cardTitle:{ fontSize:17, color:COLORS.text, marginBottom:4, fontWeight: '700' },
  cardSub:  { fontSize:15, color:COLORS.text2, marginBottom:14 },

  chartWrap:{ flexDirection:'row', alignItems:'flex-end' },
  yAxis:    { width:46, height:144, justifyContent:'space-between', alignItems:'flex-end',
    paddingRight:4 },
  yLbl:     { fontSize:13, color:COLORS.text3 },
  barsWrap: { flex:1, flexDirection:'row', alignItems:'flex-end', gap:3 },
  barCol:   { alignItems:'center', justifyContent:'flex-end' },
  bar:      { borderTopLeftRadius:3, borderTopRightRadius:3 },
  barLbl:   { fontSize:13, color:COLORS.text3, marginTop:4, textAlign:'center' },
  puntaTag: { fontSize:13, marginBottom:2 },

  legendRow:{ flexDirection:'row', alignItems:'center', gap:8, marginBottom:4 },
  legendIco:{ fontSize:17 },
  legendTxt:{ fontSize:15, color:COLORS.text2 },

  diaRow:   { flexDirection:'row', alignItems:'center', marginBottom:8, gap:8 },
  diaNom:   { fontSize:15, color:COLORS.text, width:52 },
  diaBar:   { flex:1, height:8, backgroundColor:COLORS.border, borderRadius:4, overflow:'hidden' },
  diaBarFill:{ height:8, borderRadius:4 },
  diaSvc:   { fontSize:13, color:COLORS.text3, width:44, textAlign:'right' },
  diaFact:  { fontSize:13, color:COLORS.ok, width:70, textAlign:'right', fontWeight:'600' },
}));
