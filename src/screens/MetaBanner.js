import React, { useEffect, useRef } from 'react';
import { View, Animated } from 'react-native';
import { Text, hoja, tono } from '../tema';
import { COLORS, fmt } from '../constants';
import Pieza from '../components/Pieza';
import { getMetaBarbero, serviciosNecesarios } from '../services/metas';

const ETIQUETA = { hoy: 'del día', semana: 'de la semana', mes: 'del mes' };

// Goals exist for these three periods only. The check is outside the banner: inside, it would change the number of hooks when the period changes.
export default function MetaBanner(props) {
  if (!['hoy', 'semana', 'mes'].includes(props.periodo)) return null;
  if (getMetaBarbero(props.periodo, props.configNegocio) === null) return <SinMeta periodo={props.periodo} />;
  return <Meta {...props} />;
}

function SinMeta({ periodo }) {
  return (
    <View style={s.card}>
      <Text style={s.titulo}>Meta {ETIQUETA[periodo]}</Text>
      <Text style={[s.filaLbl, { marginTop: 6 }]}>No disponible por ahora</Text>
    </View>
  );
}

function Meta({ periodo, svc, bb, ingresoPorServicio, configNegocio }) {

  const metaFact = getMetaBarbero(periodo, configNegocio);
  // services still needed = what is left of the EARNINGS goal / what one service earns this barber (not the service price)
  const faltaSvc2 = serviciosNecesarios(metaFact, bb, ingresoPorServicio);   // null = unknown
  const metaSvc   = faltaSvc2 === null ? null : svc + faltaSvc2;

  const pctSvc  = metaSvc ? Math.min(svc / metaSvc * 100, 100) : 0;
  const pctFact = Math.min(bb / metaFact * 100, 100);
  const pctAvg  = metaSvc === null ? Math.round(pctFact) : Math.round((pctSvc + pctFact) / 2);

  const animSvc  = useRef(new Animated.Value(0)).current;
  const animFact = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(animSvc,  { toValue: pctSvc,  duration: 700, useNativeDriver: false }),
      Animated.timing(animFact, { toValue: pctFact, duration: 700, useNativeDriver: false }),
    ]).start();
  }, [svc, bb, periodo]);

  const barColor = (pct) =>
    pct >= 100 ? COLORS.ok : pct >= 60 ? COLORS.gold : tono('gold', 0.4);

  const faltaFact2 = Math.max(metaFact - bb, 0);
  const fmtVal     = (v) => '$' + fmt(v);

  return (
    <View style={s.card}>
      <View style={s.head}>
        {pctAvg >= 100 && <Pieza nombre="trofeo" lado={64} style={{ marginVertical: -8, marginLeft: -6, marginRight: 6 }} />}
        <Text style={[s.titulo, { flex: 1 }]}>Meta {ETIQUETA[periodo]}{pctAvg >= 100 ? ' cumplida' : ''}</Text>
        <Text style={[s.pct, pctAvg >= 100 && { color: COLORS.ok }]}>
          {pctAvg}%
        </Text>
      </View>

      <View style={s.fila}>
        <View style={s.filaHead}>
          <Text style={s.filaLbl}>Servicios</Text>
          <Text style={s.filaNum}>{metaSvc === null ? String(svc) : svc + ' / ' + metaSvc}</Text>
        </View>
        {metaSvc !== null && (
          <View style={s.barBg}>
            <Animated.View style={[s.barFill, {
              width: animSvc.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
              backgroundColor: barColor(pctSvc),
            }]} />
          </View>
        )}
        {faltaSvc2 > 0 && <Text style={s.falta}>{faltaSvc2 === 1 ? 'Falta 1 servicio' : 'Faltan ' + faltaSvc2 + ' servicios'}</Text>}
        {metaSvc === null && <Text style={s.falta}>Meta de servicios no disponible por ahora</Text>}
      </View>

      <View style={[s.fila, { marginBottom: 0 }]}>
        <View style={s.filaHead}>
          <Text style={s.filaLbl}>Mis ganancias</Text>
          <Text style={s.filaNum}>{fmtVal(bb)} / {fmtVal(metaFact)}</Text>
        </View>
        <View style={s.barBg}>
          <Animated.View style={[s.barFill, {
            width: animFact.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
            backgroundColor: barColor(pctFact),
          }]} />
        </View>
        {faltaFact2 > 0 && <Text style={s.falta}>Faltan {fmtVal(faltaFact2)}</Text>}
      </View>
    </View>
  );
}

const s = hoja(() => ({
  card:     { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1,
    borderColor: COLORS.border, borderBottomWidth: 4, borderBottomColor: COLORS.filo, padding: 16, marginBottom: 14 },
  head:     { flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 14 },
  titulo:   { fontSize: 15, color: COLORS.text, fontWeight: '700' },
  pct:      { fontSize: 26, color: COLORS.gold, fontWeight: '700' },

  fila:     { marginBottom: 12 },
  filaHead: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 6 },
  filaLbl:  { fontSize: 15, color: COLORS.text2 },
  filaNum:  { fontSize: 15, color: COLORS.text, fontWeight: '600' },
  barBg:    { height: 8, backgroundColor: COLORS.border, borderRadius: 4, overflow: 'hidden' },
  barFill:  { height: 8, borderRadius: 4 },
  falta:    { fontSize: 13, color: COLORS.text3, marginTop: 4, textAlign: 'right' },
}));
