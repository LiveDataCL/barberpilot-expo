// Display-only per-service breakdown (see src/services/desgloseServicio.js).
// Renders rows: cobrado / Tu ganancia / [Propina] / Total por el servicio.
import React from 'react';
import { View } from 'react-native';
import { Text, hoja } from '../tema';
import { COLORS } from '../constants';
import { desgloseServicio } from '../services/desgloseServicio';

// Palette keys, read while rendering: the colors follow the theme.
const COLOR_POR_TIPO = { cobrado: 'text2', ganancia: 'ok', propina: 'gold', total: 'ok' };

export default function DesgloseServicio({ registro }) {
  const d = desgloseServicio(registro);
  return (
    <View style={s.wrap}>
      {d.filas.map((f) => (
        <View key={f.tipo} style={s.fila}>
          <Text style={[s.lbl, f.tipo === 'total' && s.bold]} numberOfLines={2}>{f.etiqueta}</Text>
          <Text style={[s.val, { color: COLORS[COLOR_POR_TIPO[f.tipo]] }, f.tipo === 'total' && s.bold]}>{f.valor}</Text>
        </View>
      ))}
      {d.resumen ? <Text style={s.resumen}>{d.resumen}</Text> : null}
    </View>
  );
}

const s = hoja(() => ({
  wrap:    { flex: 1, gap: 2 },
  fila:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lbl:     { fontSize: 15, color: COLORS.text, flexShrink: 1, paddingRight: 8 },
  val:     { fontSize: 15, fontWeight: '600', textAlign: 'right' },
  bold:    { fontWeight: '700' },
  resumen: { fontSize: 13, color: COLORS.text3, marginTop: 2 },
}));
