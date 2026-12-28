// Leaving the session is always asked first.
import React from 'react';
import { TouchableOpacity, Alert } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS, hoja } from '../tema';

export const preguntarSalir = (onSalir) => Alert.alert('Cerrar sesión', '¿Seguro que quieres salir?', [
  { text: 'Cancelar', style: 'cancel' },
  { text: 'Salir', style: 'destructive', onPress: onSalir },
]);

// The icon in the header, only for the partner view: the barber and the admin leave from Perfil and Más.
export default function BotonSalir({ onSalir }) {
  return (
    <TouchableOpacity style={s.boton} accessibilityRole="button" accessibilityLabel="Cerrar sesión" onPress={() => preguntarSalir(onSalir)}>
      <Feather name="log-out" size={22} color={COLORS.text2} />
    </TouchableOpacity>
  );
}

const s = hoja(() => ({ boton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginRight: -8 } }));
