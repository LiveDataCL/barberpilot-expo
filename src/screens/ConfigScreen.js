// "Perfil": only what is his (his products, PIN, leaving). The figures that used to be here are in Ganancias, and Mi evaluación has its own tab.
import React from 'react';
import { ScrollView } from 'react-native';
import { hoja } from '../tema';
import { BAJO_BARRA } from '../components/BarraAbajo';
import { COLORS } from '../constants';
import Opcion from '../components/Opcion';
import { preguntarSalir } from '../components/BotonSalir';

export default function ConfigScreen({ onLogout, onPin, onProductos }) {
  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content}>
      <Opcion icono="shopping-bag" titulo="Mis productos" detalle="Lo que compras para trabajar y cuánto te costó" onPress={onProductos} />
      <Opcion icono="lock" titulo="Cambiar mi PIN" detalle="El número con que entras" onPress={onPin} />
      <Opcion icono="log-out" titulo="Cerrar sesión" peligro onPress={() => preguntarSalir(onLogout)} />
    </ScrollView>
  );
}

const s = hoja(() => ({
  scroll:  { flex: 1 },
  content: { padding: 18, paddingBottom: 32 + BAJO_BARRA },
}));
