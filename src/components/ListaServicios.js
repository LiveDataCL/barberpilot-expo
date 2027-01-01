// Choosing a service: a field that opens the shop's whole list, one per row with its price. It replaces the row of cards that had to be dragged.
// It gives back the service as the catalogue has it: the name is sent to the server verbatim, so it is never shortened or retyped here.
import React, { useState } from 'react';
import { View, Modal, ScrollView, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS, Text, TextInput, hoja, tono } from '../tema';
import { fmt } from '../constants';
import { piezaServicio, filtrarServicios } from '../piezas';
import { haySoloEspecial } from '../services/catalogo';
import Pieza from './Pieza';
import Vidrio from './Vidrio';
import { Resplandor } from './Ambiente';
import { LUZ } from '../tema/luz';

const CON_BUSCADOR = 12;   // from this many on, typing a few letters is faster than scrolling

// `elegido`: the chosen service, or null. `personalizado`: also offer the "Especial" service (only where its name and price can be typed).
// `sinLista`: what to say when the shop's list has not arrived.
export default function ListaServicios({ servicios, elegido, onElegir, personalizado, sinLista }) {
  const [abierta, setAbierta] = useState(false);
  const [busca, setBusca] = useState('');
  const todos = servicios.filter((x) => personalizado || x.id !== 'custom');
  const lista = filtrarServicios(todos, busca);
  const abrir = () => { setBusca(''); setAbierta(true); };
  const cerrar = () => setAbierta(false);
  const precio = (x) => (x.id === 'custom' ? 'Precio libre' : '$' + fmt(x.precio));
  const nombre = (x) => (x.id === 'custom' ? 'Servicio personalizado' : x.nom);
  return (
    <>
      <TouchableOpacity style={[s.campo, elegido && s.campoListo]} onPress={abrir} accessibilityRole="button"
        accessibilityLabel={elegido ? 'Servicio elegido: ' + nombre(elegido) + ', ' + precio(elegido) + '. Toca para cambiarlo' : 'Elige un servicio'}>
        {elegido ? (
          <>
            <Pieza nombre={piezaServicio(elegido.nom)} lado={48} />
            <View style={{ flex: 1 }}>
              <Text style={s.nombre}>{nombre(elegido)}</Text>
              <Text style={s.precioCampo}>{precio(elegido)}</Text>
            </View>
          </>
        ) : <Text style={s.vacio}>{haySoloEspecial(servicios) && sinLista ? sinLista : 'Elige un servicio'}</Text>}
        <Feather name="chevron-down" size={24} color={COLORS.gold} />
      </TouchableOpacity>

      {abierta && (
        <Modal visible transparent animationType="slide" onRequestClose={cerrar}>
          <View style={s.velo}>
            <TouchableOpacity style={{ flex: 1, minHeight: 48 }} onPress={cerrar} accessibilityRole="button" accessibilityLabel="Cerrar la lista" />
            <Vidrio hojaAbajo radio={26} cuerpo={0.955} style={s.hoja}>
              <View style={s.luz} pointerEvents="none"><Resplandor color="gold" lado={420} fuerza={LUZ.ambar} style={{ top: -250, left: -110 }} /></View>
              <View style={s.asa} />
              <View style={s.cabeza}>
                <Text style={s.titulo}>Elige un servicio</Text>
                <TouchableOpacity style={s.cerrar} onPress={cerrar} accessibilityRole="button" accessibilityLabel="Cerrar">
                  <Feather name="x" size={24} color={COLORS.text2} />
                </TouchableOpacity>
              </View>
              {todos.length >= CON_BUSCADOR && (
                <TextInput style={s.busca} value={busca} onChangeText={setBusca} placeholder="Buscar" placeholderTextColor={COLORS.text3} accessibilityLabel="Buscar un servicio" />
              )}
              <ScrollView style={s.panel} keyboardShouldPersistTaps="handled">
                {lista.map((x) => {
                  const on = !!elegido && elegido.id === x.id;
                  return (
                    <TouchableOpacity key={x.id} style={[s.fila, on && s.filaOn]} onPress={() => { onElegir(x); cerrar(); }}
                      accessibilityRole="button" accessibilityLabel={nombre(x) + ', ' + precio(x)} accessibilityState={{ selected: on }}>
                      <Pieza nombre={piezaServicio(x.nom)} lado={40} />
                      <Text style={[s.nombre, { flex: 1 }, on && { color: COLORS.gold }]}>{nombre(x)}</Text>
                      <Text style={[s.precio, on && { color: COLORS.gold }]}>{precio(x)}</Text>
                      <View style={s.marca}>{on && <Feather name="check" size={22} color={COLORS.gold} />}</View>
                    </TouchableOpacity>
                  );
                })}
                {lista.length === 0 && <Text style={s.nada}>{busca ? 'Ningún servicio se llama así.' : sinLista}</Text>}
              </ScrollView>
            </Vidrio>
          </View>
        </Modal>
      )}
    </>
  );
}

const s = hoja(() => ({
  campo:      { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, backgroundColor: COLORS.s2, borderRadius: 14, borderWidth: 1, borderBottomWidth: 4, borderColor: COLORS.border2, paddingHorizontal: 14, paddingVertical: 6, marginBottom: 16 },
  campoListo: { borderColor: COLORS.gold, backgroundColor: tono('gold', 0.08), paddingLeft: 8 },
  vacio:      { flex: 1, fontSize: 17, color: COLORS.text2 },
  precioCampo:{ fontSize: 15, color: COLORS.text2, marginTop: 1 },

  velo:       { flex: 1, backgroundColor: tono('filo', 0.66) },
  hoja:       { maxHeight: '86%' },
  luz:        { position: 'absolute', top: 0, left: 0, right: 0, height: 180, overflow: 'hidden', borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  asa:        { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: 8, backgroundColor: tono('text', 0.35) },
  panel:      { flexShrink: 1, marginHorizontal: 10, marginBottom: 32, borderRadius: 16, backgroundColor: COLORS.s1, borderWidth: 1, borderColor: COLORS.border },   // the list itself: solid
  cabeza:     { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 8, paddingTop: 8, paddingBottom: 4 },
  titulo:     { flex: 1, fontSize: 20, color: COLORS.text, fontWeight: '700' },
  cerrar:     { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  busca:      { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border2, backgroundColor: COLORS.s2, color: COLORS.text, fontSize: 17, paddingHorizontal: 14, marginHorizontal: 20, marginBottom: 8 },
  fila:       { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingLeft: 14, paddingRight: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: COLORS.border },
  filaOn:     { backgroundColor: tono('gold', 0.1) },
  nombre:     { fontSize: 15, color: COLORS.text, fontWeight: '700' },
  precio:     { fontSize: 15, color: COLORS.text, fontWeight: '700' },
  marca:      { width: 24, alignItems: 'center' },
  nada:       { fontSize: 15, color: COLORS.text2, padding: 20 },
}));
