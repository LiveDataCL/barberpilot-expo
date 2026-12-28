// Text and TextInput of the App: one typeface (Montserrat). Android does not combine a custom font with fontWeight, so the weight asked for in the
// style picks the font file instead. A Text inside another Text inherits its parent's font unless it asks for a weight of its own.
import React, { createContext, useContext } from 'react';
import { StyleSheet, Text as RNText, TextInput as RNTextInput } from 'react-native';

const Dentro = createContext(false);
const FUENTE = (peso) => {
  const n = peso === 'bold' ? 700 : parseInt(peso, 10) || 400;
  return n >= 600 ? 'Montserrat_700Bold' : n >= 500 ? 'Montserrat_500Medium' : 'Montserrat_400Regular';
};
function conFuente(style, dentro) {
  const plano = StyleSheet.flatten(style) || {};
  const { fontWeight, ...resto } = plano;
  if (fontWeight !== undefined) return { ...resto, fontFamily: FUENTE(fontWeight) };
  if (resto.fontFamily || dentro) return resto;
  return { ...resto, fontFamily: FUENTE(500) };
}

export function Text({ style, ...props }) {
  const dentro = useContext(Dentro);
  return <Dentro.Provider value><RNText {...props} style={conFuente(style, dentro)} /></Dentro.Provider>;
}
export const TextInput = React.forwardRef(({ style, ...props }, ref) => (
  <RNTextInput ref={ref} {...props} style={conFuente(style, false)} />
));
