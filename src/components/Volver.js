// Top row of a screen that opens inside a tab: its name and the way back (Android's back button does the same).
import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS, Text, hoja } from '../tema';

export default function Volver({ titulo, onVolver }) {
  return (
    <TouchableOpacity style={s.fila} onPress={onVolver} accessibilityRole="button" accessibilityLabel={'Volver. Estás en ' + titulo}>
      <Feather name="chevron-left" size={26} color={COLORS.gold} />
      <Text style={s.titulo} numberOfLines={1}>{titulo}</Text>
    </TouchableOpacity>
  );
}

const s = hoja(() => ({
  fila:   { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingHorizontal: 10, backgroundColor: COLORS.s1, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  titulo: { flex: 1, fontSize: 17, color: COLORS.text, fontWeight: '700' },
}));
