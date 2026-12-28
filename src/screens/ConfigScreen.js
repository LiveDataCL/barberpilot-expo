// "Perfil": only what is his (avatar, PIN, colors, leaving). The figures that used to be here are in Ganancias, and Mi evaluación has its own tab.
import React from 'react';
import { ScrollView, View } from 'react-native';
import { hoja } from '../tema';
import { COLORS } from '../constants';
import SelectorTema from '../components/SelectorTema';
import Opcion from '../components/Opcion';
import { preguntarSalir } from '../components/BotonSalir';

export default function ConfigScreen({ onLogout, onAvatar, onPin }) {
  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content}>
      <Opcion icono="smile" titulo="Mi avatar" detalle="El dibujo o la foto que ves arriba" onPress={onAvatar} />
      <Opcion icono="lock" titulo="Cambiar mi PIN" detalle="El número con que entras" onPress={onPin} />
      <View style={{ marginBottom: 24 }}><SelectorTema /></View>
      <Opcion icono="log-out" titulo="Cerrar sesión" peligro onPress={() => preguntarSalir(onLogout)} />
    </ScrollView>
  );
}

const s = hoja(() => ({
  scroll:  { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 18, paddingBottom: 32 },
}));
