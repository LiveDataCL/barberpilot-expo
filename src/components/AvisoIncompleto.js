// Shown when part of a period could not be read: the figures on screen are lower than the real ones.
import React from 'react';
import { TouchableOpacity } from 'react-native';
import { COLORS, Text, hoja } from '../tema';

export default function AvisoIncompleto({ faltan, onReintentar }) {
  if (!faltan || faltan.length === 0) return null;
  const n = faltan.length;
  const que = faltan[0].length === 7 ? (n === 1 ? '1 mes' : n + ' meses') : (n === 1 ? '1 día' : n + ' días');
  return (
    <TouchableOpacity style={s.caja} onPress={onReintentar} accessibilityRole="button">
      <Text style={s.txt}>Faltan los datos de {que}: el total real es mayor o igual. Toca para reintentar.</Text>
    </TouchableOpacity>
  );
}

const s = hoja(() => ({
  caja: { backgroundColor: COLORS.oroFondo, borderColor: COLORS.oroBorde, borderWidth: 1, borderRadius: 12, padding: 14, minHeight: 48, marginTop: 14, marginBottom: 14 },
  txt: { fontSize: 15, color: COLORS.oro, fontWeight: '700' },
}));
