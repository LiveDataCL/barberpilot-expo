// Glass for what floats over the App (the bar, the sheets, the main card of the day), made of transparency, a slanted shine and a lit edge.
// It is not a real blur: that needs a new installer and is slow on simple phones. What is read as a list, an amount in a row or a payment
// stays on solid cards. Never more than two of these on top of each other.
import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { hoja, tono } from '../tema';

const LLENO = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 };
// `cuerpo`: how much of what is behind it hides (0 to 1). `hojaAbajo`: a sheet that comes up from the bottom, round only on top.
export default function Vidrio({ children, style, radio = 20, cuerpo = 0.5, hojaAbajo }) {
  const r = hojaAbajo ? { borderTopLeftRadius: radio, borderTopRightRadius: radio } : { borderRadius: radio };
  return (
    <View style={[r, style]}>
      <View style={[LLENO, r, s.recorte]} pointerEvents="none">
        <View style={[LLENO, { backgroundColor: tono('s1', cuerpo) }]} />
        <LinearGradient colors={[tono('text', 0.13), tono('text', 0.035), tono('text', 0.06)]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={LLENO} />
        <View style={[LLENO, r, s.borde, hojaAbajo && s.sinPie]} />
        <LinearGradient colors={[tono('text', 0), tono('text', 0.55), tono('text', 0)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.filo} />
      </View>
      {children}
    </View>
  );
}

const s = hoja(() => ({
  borde:   { borderWidth: 1, borderColor: tono('text', 0.14) },   // drawn over the glass, so it takes no room from what is inside
  sinPie:  { borderBottomWidth: 0 },
  recorte: { overflow: 'hidden' },
  filo:    { position: 'absolute', top: 0, left: 18, right: 18, height: 1.5 },
}));
