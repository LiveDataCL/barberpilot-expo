// Theme of the App: dark, for everyone. The phone's own light or dark mode does not change it, and nothing is read from the phone.
import { StyleSheet } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export { COLORS, tono, legible, mezcla } from './paleta';
export { Text, TextInput } from './Texto';

// Versions of Dec 28 2026 let each phone choose light or dark and kept the choice here: it no longer counts, so it is removed.
SecureStore.deleteItemAsync('bp_tema').catch(() => {});

export const hoja = (crear) => StyleSheet.create(crear());
