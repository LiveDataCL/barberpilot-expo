// The main button of a screen: a face over a darker edge that sinks when pressed. No gradient and no running animation, so it costs a simple phone nothing.
// `falta`: something is still missing; it stays readable and flat, because its text or the line above says what.
import React from 'react';
import { View, Pressable, ActivityIndicator } from 'react-native';
import { COLORS, Text, hoja } from '../tema';

export default function Boton({ texto, onPress, disabled, ocupado, falta, claro, alto = 52, style, accessibilityLabel }) {
  const letra = falta ? COLORS.text2 : claro ? COLORS.gold : COLORS.sobre;
  return (
    <Pressable disabled={!!disabled} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel || texto}
      accessibilityState={{ disabled: !!disabled, busy: !!ocupado }}
      style={[s.base, claro && s.baseClaro, falta && s.baseFalta, disabled && !falta && { opacity: 0.5 }, style]}>
      {({ pressed }) => (
        <View style={[s.cara, { minHeight: alto }, claro && s.caraClaro, falta && s.caraFalta, pressed && s.hundida]}>
          {!claro && !falta && <View style={s.brillo} />}
          {ocupado ? <ActivityIndicator color={letra} />
            : <Text style={[s.texto, claro && s.textoClaro, { color: letra }]} numberOfLines={1}>{texto}</Text>}
        </View>
      )}
    </Pressable>
  );
}

const s = hoja(() => ({
  base:      { borderRadius: 14, backgroundColor: COLORS.canto, paddingBottom: 4 },
  baseClaro: { backgroundColor: COLORS.gold3 },
  baseFalta: { backgroundColor: COLORS.border2 },
  cara:      { borderRadius: 14, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  caraClaro: { backgroundColor: COLORS.s1, borderWidth: 1.5, borderColor: COLORS.gold3 },
  caraFalta: { backgroundColor: COLORS.s3, borderWidth: 1, borderColor: COLORS.border2 },
  hundida:   { transform: [{ translateY: 3 }] },
  brillo:    { position: 'absolute', top: 4, left: 12, right: 12, height: 3, borderRadius: 2, backgroundColor: COLORS.brillo },
  texto:     { fontSize: 17, fontWeight: '700' },
  textoClaro:{ fontSize: 15 },
}));
