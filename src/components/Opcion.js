// One row of a menu (Perfil, Más, "Tus mejores horas y días"): what opens, a line about it and the arrow.
import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS, Text, hoja, tono } from '../tema';

export default function Opcion({ icono, titulo, detalle, onPress, peligro }) {
  const color = peligro ? COLORS.red : COLORS.gold;
  return (
    <TouchableOpacity style={s.fila} onPress={onPress} accessibilityRole="button" accessibilityLabel={titulo}>
      <View style={[s.ico, { backgroundColor: tono(peligro ? 'red' : 'gold', 0.12) }]}><Feather name={icono} size={22} color={color} /></View>
      <View style={{ flex: 1 }}>
        <Text style={[s.titulo, peligro && { color }]}>{titulo}</Text>
        {detalle ? <Text style={s.detalle}>{detalle}</Text> : null}
      </View>
      {!peligro && <Feather name="chevron-right" size={22} color={COLORS.text3} />}
    </TouchableOpacity>
  );
}

const s = hoja(() => ({
  fila:    { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, borderBottomWidth: 4, borderBottomColor: COLORS.filo, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 10 },
  ico:     { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  titulo:  { fontSize: 17, color: COLORS.text, fontWeight: '700' },
  detalle: { fontSize: 13, color: COLORS.text2, marginTop: 2 },
}));
