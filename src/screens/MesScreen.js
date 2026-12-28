import React, { useEffect, useState } from 'react';
import {
  View, ScrollView, RefreshControl, ActivityIndicator,
} from 'react-native';
import { Text, hoja, tono } from '../tema';
import { COLORS, fmt, fmtM, mesPeriodo, mesTexto } from '../constants';
import { api } from '../services/api';
import { getMetaBarbero, serviciosNecesarios } from '../services/metas';
import { cargarIngresoPorServicio } from '../services/ingresoPorServicio';

export default function MesScreen({ barbero, catalogo }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ingresoPorServicio, setIngresoPorServicio] = useState(null);

  const cargar = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const json = await api.mes(barbero.bid, mesPeriodo());
      if (json.ok) setData(json);
    } catch {}
    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => { cargar(); }, []);
  useEffect(() => { cargarIngresoPorServicio(api, barbero.bid).then(setIngresoPorServicio); }, []);

  if (loading) return (
    <View style={s.center}><ActivityIndicator size="large" color={COLORS.gold} /></View>
  );

  const n    = data?.servicios   || 0;
  const fact = data?.facturado   || 0;
  const bb   = data?.a_cobrar    || 0;
  const tk   = data?.ticket_prom || 0;
  const ups  = data?.upselling   || 0;
  const regs = data?.registros   || [];

  const META     = getMetaBarbero('mes', catalogo);
  // services still needed = what is left of the EARNINGS goal / what one service earns this barber (not the average price)
  const faltaSvc = serviciosNecesarios(META, bb, ingresoPorServicio);   // null = unknown
  const metaSvc  = faltaSvc === null ? null : n + faltaSvc;
  const pct      = Math.min(100, Math.round(bb / META * 100));
  const falta    = Math.max(0, META - bb);

  // Servicios por tipo
  const svcMap = {};
  regs.forEach((r) => { svcMap[r.snom] = (svcMap[r.snom] || 0) + 1; });
  const topSvc = Object.entries(svcMap).sort((a, b) => b[1] - a[1]).slice(0, 6);

  return (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={s.content}
      refreshControl={
        <RefreshControl refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); cargar(true); }}
          tintColor={COLORS.gold} colors={[COLORS.gold]} />
      }
    >
      {/* Header mes */}
      <Text style={s.mesTitle}>{mesTexto(mesPeriodo())}</Text>

      {/* Stats */}
      <View style={s.grid2}>
        <View style={s.statCard}>
          <Text style={s.statVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{n}</Text>
          <Text style={s.statLbl}>Servicios</Text>
        </View>
        <View style={[s.statCard, s.statGold]}>
          <Text style={[s.statVal, { color: COLORS.gold }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>${fmt(tk)}</Text>
          <Text style={s.statLbl}>Ticket prom.</Text>
        </View>
        <View style={[s.statCard, s.statGreen]}>
          <Text style={[s.statVal, { color: COLORS.ok }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{fmtM(bb)}</Text>
          <Text style={s.statLbl}>Mis ingresos</Text>
        </View>
        <View style={s.statCard}>
          <Text style={s.statVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{ups}</Text>
          <Text style={s.statLbl}>Upselling</Text>
        </View>
      </View>

      {/* Progreso meta */}
      <View style={s.card}>
        <Text style={s.cardTitle}>Progreso hacia la meta</Text>
        <View style={s.metaRow}>
          <Text style={[s.metaVal, { color: COLORS.ok }]}>{fmtM(bb)}</Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={s.metaTotal}>Meta: {fmtM(META)}</Text>
            <Text style={[s.metaTotal, { marginTop: 2 }]}>{metaSvc === null ? n + ' servicios' : n + ' / ' + metaSvc + ' servicios'}</Text>
          </View>
        </View>
        <View style={s.barBg}>
          <View style={[s.barFill, {
            width: `${pct}%`,
            backgroundColor: pct >= 100 ? COLORS.ok : COLORS.gold,
          }]} />
        </View>
        <Text style={s.barPct}>{pct}% completado</Text>
        {bb < META ? (
          <Text style={s.barFalta}>Faltan <Text style={{ color: COLORS.red }}>${fmt(falta)}</Text></Text>
        ) : (
          <Text style={[s.barFalta, { color: COLORS.ok }]}>🎉 ¡Meta superada!</Text>
        )}
      </View>

      {/* Top servicios */}
      {topSvc.length > 0 && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Mis servicios del mes</Text>
          {topSvc.map(([nom, cnt]) => {
            const pctSvc = n > 0 ? Math.round(cnt / n * 100) : 0;
            return (
              <View key={nom} style={{ marginBottom: 12 }}>
                <View style={s.svcTopRow}>
                  <Text style={s.svcTopNom} numberOfLines={1}>{nom}</Text>
                  <Text style={s.svcTopCnt}>{cnt} ({pctSvc}%)</Text>
                </View>
                <View style={s.barBg}>
                  <View style={[s.barFill, {
                    width: `${pctSvc}%`, backgroundColor: COLORS.gold3, height: 4,
                  }]} />
                </View>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const s = hoja(() => ({
  scroll:   { flex: 1, backgroundColor: COLORS.bg },
  content:  { padding: 18, paddingBottom: 32 },
  center:   { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg },
  mesTitle: { fontSize: 15, color: COLORS.gold, marginBottom: 16, fontWeight: '700' },

  grid2:    { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  statCard: { flex: 1, minWidth: '45%', backgroundColor: COLORS.s2, borderRadius: 14,
    borderWidth: 1, borderColor: COLORS.border, padding: 18 },
  statGreen:{ backgroundColor: tono('ok', 0.07), borderColor: tono('ok', 0.2) },
  statGold: { backgroundColor: tono('gold', 0.07), borderColor: tono('gold', 0.2) },
  statVal:  { fontSize: 20, color: COLORS.text, fontFamily: 'Montserrat_700Bold' },
  statLbl:  { fontSize: 13, color: COLORS.text3, marginTop: 4, fontFamily: 'Montserrat_400Regular' },

  card:     { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, padding: 18, marginBottom: 14 },
  cardTitle:{ fontSize: 17, color: COLORS.text, marginBottom: 14, fontWeight: '700' },

  metaRow:  { flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'baseline', marginBottom: 10 },
  metaVal:  { fontSize: 26, fontWeight: '600' },
  metaTotal:{ fontSize: 15, color: COLORS.text3 },

  barBg:    { height: 8, backgroundColor: COLORS.border, borderRadius: 4, overflow: 'hidden' },
  barFill:  { height: 8, borderRadius: 4 },
  barPct:   { fontSize: 15, color: COLORS.text2, marginTop: 8 },
  barFalta: { fontSize: 15, color: COLORS.text3, marginTop: 4 },

  svcTopRow:{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  svcTopNom:{ fontSize: 15, color: COLORS.text, flex: 1 },
  svcTopCnt:{ fontSize: 15, color: COLORS.text3, fontVariant: ['tabular-nums'] },
}));
