// Theme of the App: light by default, dark by choice. The choice is kept on this phone (SecureStore) and applied without restarting.
import { StyleSheet } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { ponerPaleta, temaActual } from './paleta';

export { COLORS, tono, legible, temaActual } from './paleta';
export { Text, TextInput } from './Texto';

const CLAVE = 'bp_tema';

// Read before the first screen is drawn, so the App never opens in the wrong colors.
try { ponerPaleta(SecureStore.getItem(CLAVE)); } catch { /* nothing saved or not readable: light */ }

const oyentes = new Set();
export function alCambiarTema(cb) { oyentes.add(cb); return () => oyentes.delete(cb); }
export function cambiarTema(nombre) {
  if (nombre === temaActual() || !ponerPaleta(nombre)) return;
  SecureStore.setItemAsync(CLAVE, nombre).catch(() => {});
  oyentes.forEach((cb) => cb(nombre));
}

// StyleSheet.create that follows the theme: hoja(() => ({ ... })). The sheet of each theme is built once, on first use.
export function hoja(crear) {
  const porTema = {};
  return new Proxy({}, {
    get(_, clave) {
      const t = temaActual();
      if (!porTema[t]) porTema[t] = StyleSheet.create(crear());
      return porTema[t][clave];
    },
  });
}
