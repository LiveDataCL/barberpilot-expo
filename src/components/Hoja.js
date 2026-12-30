// A sheet that comes up from the bottom to fill something in, with its title and the way to leave it. Android's back button closes it too.
import React from 'react';
import { View, Modal, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS, Text, TextInput, hoja, tono } from '../tema';

export default function Hoja({ titulo, onCerrar, ocupada, children }) {
  const cerrar = () => { if (!ocupada) onCerrar(); };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={cerrar}>
      <KeyboardAvoidingView style={s.velo} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.hoja}>
          <View style={s.cabeza}>
            <Text style={s.titulo}>{titulo}</Text>
            <TouchableOpacity style={s.cerrar} onPress={cerrar} accessibilityRole="button" accessibilityLabel="Cerrar sin guardar">
              <Feather name="x" size={24} color={COLORS.text2} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={s.cuerpo} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const Etiqueta = ({ children }) => <Text style={s.etiqueta}>{children}</Text>;
export const Campo = (props) => <TextInput placeholderTextColor={COLORS.text3} {...props} style={[s.campo, props.style]} />;

// One choice among a few. opciones: [{ id, texto }].
export function Elegir({ opciones, valor, onElegir, disabled }) {
  return (
    <View style={s.opciones}>
      {opciones.map((o) => {
        const on = valor === o.id;
        return (
          <TouchableOpacity key={String(o.id)} disabled={disabled} onPress={() => onElegir(o.id)} style={[s.opcion, on && s.opcionOn]}
            accessibilityRole="button" accessibilityLabel={o.texto} accessibilityState={{ selected: on, disabled: !!disabled }}>
            <Text style={[s.opcionTxt, on && { color: COLORS.gold }]}>{o.texto}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const s = hoja(() => ({
  velo:      { flex: 1, backgroundColor: COLORS.velo, justifyContent: 'flex-end' },
  hoja:      { maxHeight: '92%', backgroundColor: COLORS.s1, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  cabeza:    { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 8, paddingTop: 10 },
  titulo:    { flex: 1, fontSize: 20, color: COLORS.text, fontWeight: '700' },
  cerrar:    { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  cuerpo:    { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 36 },
  etiqueta:  { fontSize: 15, color: COLORS.text, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  campo:     { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border2, backgroundColor: COLORS.s2, color: COLORS.text, fontSize: 17, paddingHorizontal: 14 },
  opciones:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcion:    { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border2, backgroundColor: COLORS.s2 },
  opcionOn:  { borderColor: COLORS.gold, backgroundColor: tono('gold', 0.12) },
  opcionTxt: { fontSize: 15, color: COLORS.text2, fontWeight: '700' },
}));
