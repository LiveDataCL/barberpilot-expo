// A tile to choose one thing: its 3D piece and its name. Chosen = green (or gold) edge and tint, and it is said to screen readers.
import React from 'react';
import { TouchableOpacity } from 'react-native';
import { COLORS, Text, hoja, tono } from '../tema';
import Pieza from './Pieza';

export default function Loseta({ pieza, lado = 52, texto, elegida, onPress, disabled, style }) {
  return (
    <TouchableOpacity style={[s.loseta, elegida && s.elegida, style]} onPress={onPress} disabled={disabled}
      accessibilityRole="button" accessibilityLabel={texto} accessibilityState={{ selected: !!elegida, disabled: !!disabled }}>
      <Pieza nombre={pieza} lado={lado} />
      <Text style={[s.texto, elegida && { color: COLORS.gold }]}>{texto}</Text>
    </TouchableOpacity>
  );
}

const s = hoja(() => ({
  loseta:  { backgroundColor: COLORS.s2, borderRadius: 14, borderWidth: 1, borderBottomWidth: 4, borderColor: COLORS.border, borderBottomColor: COLORS.filo, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  elegida: { backgroundColor: tono('gold', 0.12), borderColor: COLORS.gold, borderBottomColor: COLORS.gold },
  texto:   { fontSize: 13, color: COLORS.text2, textAlign: 'center', fontWeight: '700', marginTop: 4 },
}));
