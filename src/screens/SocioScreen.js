import React, { useState, useEffect, useCallback } from 'react';
import {
  View, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, AppState,
} from 'react-native';
import { Text, hoja, tono } from '../tema';
import { api, fetchAutenticado } from '../services/api';
import { ventasLocal } from '../services/ventas';
import SelectorTema from '../components/SelectorTema';
import AnalisisMes from '../components/AnalisisMes';
import { COLORS, fmt, mesPeriodo, mesTexto } from '../constants';
import CalendarioModal from './CalendarioModal';
import { etiquetaPago, colorPago } from '../services/pagos';
import { avanceMeta, textosProyeccion, etiquetaServiciosPeriodo } from '../services/avanceMeta';

const PERIODOS = [
  { id: 'hoy',    label: 'Hoy'         },
  { id: 'semana', label: 'Esta semana' },
  { id: 'mes',    label: 'Este mes'    },
  { id: 'custom', label: 'Fechas...'   },
];

const DIAS_SEM = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export default function SocioScreen() {
  const [periodo,    setPeriodo]    = useState('mes');
  const [datos,      setDatos]      = useState(null);
  const [mesDatos,   setMesDatos]   = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fallo,      setFallo]      = useState(false);   // the sales of the period could not be read
  const [showCal,    setShowCal]    = useState(false);
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');

  const hoyStr = () => {
    const d = new Date();
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  };

  const calcDesde = (per, fDesde) => {
    const d = new Date();
    if (per === 'hoy')    return hoyStr();
    if (per === 'custom') return fDesde || hoyStr();
    if (per === 'semana') {
      const dia = d.getDay();
      d.setDate(d.getDate() - (dia === 0 ? 6 : dia - 1));
      return d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
    }
    if (per === 'mes') {
      return mesPeriodo() + '-01';
    }
    return hoyStr();
  };

  const cargar = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      // Proyección del mes
      const mesR = await fetchAutenticado(`/stats/mes/${mesPeriodo()}`)
        .then(r => r.json()).catch(() => ({ ok: false }));

      // Rango de fechas según período
      const desde = calcDesde(periodo, fechaDesde);
      const hasta = (periodo === 'custom' && fechaHasta) ? fechaHasta : hoyStr();

      const regs = await ventasLocal(api, desde, hasta);   // one request for the whole period; throws when it could not be read
      setFallo(false);

      const n    = regs.length;
      const fact = regs.reduce((a, r) => a + (r.precio || 0), 0);   // TOTAL billed: services + products
      const factProd = regs.filter(r => String(r.sid || '').startsWith('p')).reduce((a, r) => a + (r.precio || 0), 0);
      const factSvc  = fact - factProd;   // services: the basis of the goal and of the projection
      const bb   = regs.reduce((a, r) => a + (r.bb || 0), 0);
      const neg  = fact - bb;
      const tk   = n > 0 ? Math.round(fact / n) : 0;

      // Por barbero
      const porBarbero = {};
      regs.forEach(r => {
        if (!porBarbero[r.bnom]) porBarbero[r.bnom] = { svc: 0, fact: 0 };
        porBarbero[r.bnom].svc++;
        porBarbero[r.bnom].fact += r.precio || 0;
      });

      // Por pago
      const porPago = {};
      regs.forEach(r => {
        if (!porPago[r.pago]) porPago[r.pago] = { svc: 0, fact: 0 };
        porPago[r.pago].svc++;
        porPago[r.pago].fact += r.precio || 0;
      });

      // Tendencias
      const porHora = {};
      const porDia  = {};
      for (let h = 10; h <= 19; h++) porHora[h] = { svc: 0, fact: 0 };
      for (let d2 = 0; d2 <= 6; d2++) porDia[d2] = { svc: 0, fact: 0 };

      regs.forEach(r => {
        const h = parseInt((r.hora || '00:00').slice(0, 2));
        if (porHora[h]) {
          porHora[h].svc++;
          porHora[h].fact += r.precio || 0;
        }
        if (r.fecha) {
          const dow = new Date(r.fecha + 'T12:00:00').getDay();
          const di  = dow === 0 ? 6 : dow - 1;
          porDia[di].svc++;
          porDia[di].fact += r.precio || 0;
        }
      });

      setDatos({ n, fact, factSvc, factProd, bb, neg, tk, porBarbero, porPago, porHora, porDia });

      // Proyección
      if (mesR.ok && mesR.datos) {
        // like for like: on the old rule the projection is on SERVICES, so the figure beside it is services too; products are shown apart.
        // When the API marks the projection with regla_avance = 'barbero_asociado' (services + products of barbers), avanceMeta() gives the billing figure of the SAME basis.
        const mesFact = mesR.datos.reduce((a, r) => a + (r.facturado_servicios || 0), 0);
        const mesProd = mesR.datos.reduce((a, r) => a + (r.facturado_productos || 0), 0);
        // The projection comes from the API (weighted open days: Saturdays count less, Sundays and holidays not at all).
        // This screen keeps no formula of its own; null = the server could not compute it.
        const pb = mesR.proyeccion;
        const proy = pb && pb.proyeccion !== null && pb.proyeccion !== undefined ? pb.proyeccion : null;
        setMesDatos({ fact: mesFact, prod: mesProd, proy, preliminar: !!(pb && pb.preliminar), avance: avanceMeta(pb) });
      }
    } catch (e) {
      setFallo(true);
    }
    setLoading(false);
    setRefreshing(false);
  }, [periodo, fechaDesde, fechaHasta]);

  useEffect(() => { cargar(); }, [periodo, fechaDesde, fechaHasta]);

  // Auto-refresh every 60s for live periods (hoy / semana)
  useEffect(() => {
    if (periodo === 'custom' || periodo === 'mes') return;
    const id = setInterval(() => cargar(true), 60_000);
    return () => clearInterval(id);
  }, [periodo, cargar]);

  // Refresh when app returns to foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') cargar(true);
    });
    return () => sub.remove();
  }, [cargar]);

  const [tab, setTab] = useState('resumen');
  const tabBar = (
    <View style={s.tabsWrap}>
      {[['resumen', 'Resumen'], ['analisis', 'Análisis']].map(([id, label]) => (
        <TouchableOpacity key={id} onPress={() => setTab(id)} style={[s.tabBtn, tab === id && s.tabBtnOn]}>
          <Text style={[s.tabLbl, tab === id && s.tabLblOn]}>{label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <View style={s.scroll}>
      {tabBar}
      {tab === 'analisis' ? <AnalisisMes /> : (
    <ScrollView
      style={s.scroll} contentContainerStyle={s.content}
      refreshControl={
        <RefreshControl refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); cargar(true); }}
          tintColor={COLORS.gold} colors={[COLORS.gold]} />
      }
    >
      {/* Proyección mensual */}
      {mesDatos && (
        <View style={s.proyCard}>
          <Text style={s.proyLbl}>{textosProyeccion({ avance: mesDatos.avance, mes: mesTexto(mesPeriodo()).toLowerCase(), old: { fact: mesDatos.fact, prod: mesDatos.prod }, fmt }).titulo}</Text>
          <Text style={s.proyVal}>{mesDatos.proy === null ? '—' : '$' + fmt(mesDatos.proy)}</Text>
          {mesDatos.proy !== null && mesDatos.preliminar && (
            <Text style={s.proyActual}>Preliminar: aún pocos días del mes</Text>
          )}
          <Text style={s.proyActual}>{textosProyeccion({ avance: mesDatos.avance, mes: mesTexto(mesPeriodo()).toLowerCase(), old: { fact: mesDatos.fact, prod: mesDatos.prod }, fmt }).detalle}</Text>
        </View>
      )}

      {/* Total facturado del período (día, semana, mes, rango): lo que entró al negocio, con el desglose debajo */}
      {datos && (
        <View style={[s.proyCard, { backgroundColor: tono('ok', 0.08),
          borderColor: tono('ok', 0.25), marginBottom: 12 }]}>
          <Text style={[s.proyLbl, { color: COLORS.ok }]}>Total facturado: {((PERIODOS.find(p => p.id === periodo) || {}).label || '').toLowerCase()}</Text>
          <Text style={[s.proyVal, { color: COLORS.ok, fontSize: 44 }]}>
            ${fmt(datos.fact)}
          </Text>
          <Text style={s.proyActual}>{etiquetaServiciosPeriodo(mesDatos && mesDatos.avance)}: ${fmt(datos.factSvc)}</Text>
          <Text style={s.proyActual}>Productos: ${fmt(datos.factProd)}</Text>
        </View>
      )}

      {/* Selector período */}
      <View style={s.periodosRow}>
        {PERIODOS.map(p => (
          <TouchableOpacity key={p.id}
            style={[s.periodoBtn, periodo === p.id && s.periodoBtnOn]}
            onPress={() => {
              if (p.id === 'custom') setShowCal(true);
              else setPeriodo(p.id);
            }}>
            <Text style={[s.periodoBtnTxt, periodo === p.id && s.periodoBtnTxtOn]}>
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

      {/* Contenido */}
      {fallo && (
        <TouchableOpacity style={s.fallo} onPress={() => cargar()} accessibilityRole="button">
          <Text style={s.falloTxt}>No se pudieron leer las ventas. Las cifras de abajo pueden ser de antes. Toca para reintentar.</Text>
        </TouchableOpacity>
      )}
      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color={COLORS.gold} /></View>
      ) : datos ? (
        <>
          {/* KPIs */}
          <View style={s.grid2}>
            <View style={s.statCard}>
              <Text style={s.statVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{datos.n}</Text>
              <Text style={s.statLbl}>Servicios</Text>
            </View>
            <View style={[s.statCard, s.statGold]}>
              <Text style={[s.statVal, { color: COLORS.gold }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>${fmt(datos.fact)}</Text>
              <Text style={s.statLbl}>Total facturado</Text>
            </View>
            <View style={[s.statCard, s.statGreen]}>
              <Text style={[s.statVal, { color: COLORS.ok }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>${fmt(datos.neg)}</Text>
              <Text style={s.statLbl}>Para el negocio</Text>
            </View>
            <View style={s.statCard}>
              <Text style={s.statVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>${fmt(datos.tk)}</Text>
              <Text style={s.statLbl}>Ticket prom.</Text>
            </View>
          </View>

          {/* Horas punta */}
          <View style={s.card}>
            <Text style={s.cardTitle}>Horas punta</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 80 }}>
              {Array.from({ length: 10 }, (_, i) => i + 10).map(h => {
                const v    = datos.porHora[h] ? datos.porHora[h].svc : 0;
                const vals = Object.values(datos.porHora).map(x => x.svc);
                const max  = Math.max(...vals, 1);
                const pct  = v / max;
                const barH = Math.max(2, Math.round(pct * 68));
                const col  = pct >= 0.75 ? COLORS.gold
                  : pct >= 0.4 ? tono('gold', 0.5) : COLORS.border;
                return (
                  <View key={h} style={{ flex: 1, alignItems: 'center',
                    justifyContent: 'flex-end' }}>
                    {pct >= 0.75 && (
                      <Text style={{ fontSize: 13 }}>🔥</Text>
                    )}
                    <View style={{ height: barH, backgroundColor: col,
                      width: '85%', borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
                    <Text style={{ fontSize: 13, color: COLORS.text3, marginTop: 2 }}>
                      {h}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Días de la semana */}
          <View style={s.card}>
            <Text style={s.cardTitle}>Días de la semana</Text>
            {DIAS_SEM.map((dia, d) => {
              const v   = datos.porDia[d] ? datos.porDia[d].svc  : 0;
              const f   = datos.porDia[d] ? datos.porDia[d].fact : 0;
              const vals = Object.values(datos.porDia).map(x => x.svc);
              const mx  = Math.max(...vals, 1);
              const pct = mx > 0 ? Math.round(v / mx * 100) : 0;
              const col = pct >= 75 ? COLORS.gold
                : pct >= 40 ? tono('gold', 0.45) : COLORS.border;
              return (
                <View key={d} style={{ flexDirection: 'row', alignItems: 'center',
                  marginBottom: 8, gap: 8 }}>
                  <Text style={{ width: 32, fontSize: 13,
                    color: pct >= 75 ? COLORS.gold : COLORS.text2,
                    fontWeight: pct >= 75 ? '700' : '400' }}>
                    {dia}
                  </Text>
                  <View style={{ flex: 1, height: 8, backgroundColor: COLORS.border,
                    borderRadius: 4, overflow: 'hidden' }}>
                    <View style={{ height: 8, width: pct + '%',
                      backgroundColor: col, borderRadius: 4 }} />
                  </View>
                  <Text style={{ fontSize: 13, color: COLORS.text3,
                    width: 28, textAlign: 'right' }}>{v}</Text>
                  <Text style={{ fontSize: 13, color: COLORS.ok, width: 72,
                    textAlign: 'right', fontWeight: '600' }}>${fmt(f)}</Text>
                </View>
              );
            })}
          </View>

          {/* Por barbero */}
          {Object.keys(datos.porBarbero).length > 0 && (
            <View style={s.card}>
              <Text style={s.cardTitle}>Por barbero</Text>
              {Object.entries(datos.porBarbero)
                .sort((a, b) => b[1].fact - a[1].fact)
                .map(([nom, v]) => {
                  const pct = datos.fact > 0
                    ? Math.round(v.fact / datos.fact * 100) : 0;
                  return (
                    <View key={nom} style={{ marginBottom: 12 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between',
                        marginBottom: 4 }}>
                        <Text style={{ fontSize: 15, color: COLORS.text, fontWeight: '500' }}>
                          {nom}
                        </Text>
                        <Text style={{ fontSize: 15, color: COLORS.text3 }}>
                          {v.svc} svc · ${fmt(v.fact)}
                        </Text>
                      </View>
                      <View style={{ height: 6, backgroundColor: COLORS.border,
                        borderRadius: 3, overflow: 'hidden' }}>
                        <View style={{ height: 6, width: pct + '%',
                          backgroundColor: COLORS.gold, borderRadius: 3 }} />
                      </View>
                    </View>
                  );
                })}
            </View>
          )}

          {/* Por pago */}
          {Object.keys(datos.porPago).length > 0 && (
            <View style={s.card}>
              <Text style={s.cardTitle}>Por forma de pago</Text>
              {Object.entries(datos.porPago).map(([pago, v]) => {
                const pct = datos.n > 0 ? Math.round(v.svc / datos.n * 100) : 0;
                const color = colorPago(pago);
                return (
                  <View key={pago} style={{ flexDirection: 'row', alignItems: 'center',
                    paddingVertical: 10, borderBottomWidth: 1,
                    borderBottomColor: COLORS.border }}>
                    <Text style={{ flex: 1, fontSize: 15, color: COLORS.text }}>
                      {pago === 'efectivo' ? '💵' : pago === 'debito' ? '💳' : '📲'}
                      {' '}{etiquetaPago(null, pago)}
                    </Text>
                    <Text style={{ fontSize: 15, fontWeight: '600',
                      color, marginRight: 12 }}>
                      {v.svc} · ${fmt(v.fact)}
                    </Text>
                    <Text style={{ fontSize: 15, color: COLORS.text3, width: 36,
                      textAlign: 'right' }}>{pct}%</Text>
                  </View>
                );
              })}
            </View>
          )}
        </>
      ) : null}
      <SelectorTema />
    </ScrollView>
      )}
    </View>
  );
}

const s = hoja(() => ({
  tabsWrap: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6, backgroundColor: COLORS.bg },
  tabBtn:   { flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border2, alignItems: 'center', justifyContent: 'center' },
  tabBtnOn: { backgroundColor: tono('gold', 0.12), borderColor: COLORS.gold },
  tabLbl:   { fontSize: 15, color: COLORS.text3 },
  tabLblOn: { color: COLORS.gold, fontWeight: '700' },
  scroll:   { flex: 1, backgroundColor: COLORS.bg },
  content:  { padding: 18, paddingBottom: 40 },
  center:   { padding: 40, alignItems: 'center' },

  proyCard:  { backgroundColor: tono('gold', 0.08), borderRadius: 16,
    borderWidth: 1, borderColor: tono('gold', 0.25),
    padding: 24, alignItems: 'center', marginBottom: 16 },
  proyLbl:   { fontSize: 13, textAlign: 'center', color: COLORS.gold, marginBottom: 8, fontFamily: 'Montserrat_400Regular' },
  proyVal:   { fontSize: 44, color: COLORS.gold, fontFamily: 'Montserrat_700Bold', lineHeight: 50 },
  proyActual:{ fontSize: 13, color: COLORS.text3, textAlign: 'center', marginTop: 6, fontFamily: 'Montserrat_400Regular' },

  periodosRow: { flexDirection: 'row', gap: 8, marginBottom: 16, flexWrap: 'wrap' },
  fallo:    { backgroundColor: COLORS.oroFondo, borderColor: COLORS.oroBorde, borderWidth: 1, borderRadius: 12, padding: 14, minHeight: 48, marginBottom: 14 },
  falloTxt: { fontSize: 15, color: COLORS.oro, fontWeight: '700' },
  periodoBtn:  { flex: 1, minHeight: 48, justifyContent: 'center', backgroundColor: COLORS.s2,
    borderRadius: 10, borderWidth: 1, borderColor: COLORS.border,
    alignItems: 'center', minWidth: 70 },
  periodoBtnOn:    { backgroundColor: tono('gold', 0.1), borderColor: tono('gold', 0.6) },
  periodoBtnTxt:   { textAlign: 'center', fontSize: 13, color: COLORS.text2, fontFamily: 'Montserrat_400Regular' },
  periodoBtnTxtOn: { color: COLORS.gold, fontFamily: 'Montserrat_700Bold' },

  grid2:    { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  statCard: { flex: 1, minWidth: '45%', backgroundColor: COLORS.s2,
    borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 16 },
  statGreen:{ backgroundColor: tono('ok', 0.07), borderColor: tono('ok', 0.2) },
  statGold: { backgroundColor: tono('gold', 0.07), borderColor: tono('gold', 0.2) },
  statVal:  { fontSize: 20, color: COLORS.text, fontFamily: 'Montserrat_700Bold' },
  statLbl:  { fontSize: 13, color: COLORS.text3, marginTop: 4, fontFamily: 'Montserrat_400Regular' },

  card:     { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, padding: 18, marginBottom: 14 },
  cardTitle:{ fontSize: 17, color: COLORS.text, marginBottom: 14, fontWeight: '700' },

  modalOverlay: { flex: 1, backgroundColor: COLORS.velo,
    justifyContent: 'flex-end' },
  modalBox:  { backgroundColor: COLORS.s1, borderTopLeftRadius: 20,
    borderTopRightRadius: 20, padding: 24, paddingBottom: 40 },
  modalTitle:{ fontSize: 20, color: COLORS.text, fontWeight: '600', marginBottom: 16 },
  atajo:    { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: COLORS.s2,
    borderRadius: 20, borderWidth: 1, borderColor: COLORS.border },
  input:    { backgroundColor: COLORS.s2, borderRadius: 10, borderWidth: 1,
    borderColor: COLORS.border2, color: COLORS.text, fontSize: 17, padding: 13 },
  modalBtn: { padding: 14, borderRadius: 12, alignItems: 'center' },
}));
