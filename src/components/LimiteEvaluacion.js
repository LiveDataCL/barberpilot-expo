// The React Native boundary used by ConfigScreen around MiEvaluacion. The logic is in limiteErrorCore.js.
import React from 'react';
import { View } from 'react-native';
import { Text, hoja } from '../tema';
import { COLORS } from '../constants';
import { crearLimiteError } from './limiteErrorCore';

const estilos = hoja(() => ({
  caja: { margin: 16, padding: 18, backgroundColor: COLORS.s1, borderColor: COLORS.border, borderWidth: 1, borderRadius: 10 },
  texto: { color: COLORS.text, fontSize: 17 },
}));

export default crearLimiteError({ React, View, Text, estilos });
