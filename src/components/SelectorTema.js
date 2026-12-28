// "Colores de la app": light or dark, for this phone.
import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { COLORS, Text, hoja, temaActual, cambiarTema } from '../tema';

export default function SelectorTema() {
  const actual = temaActual();
  return (
    <View style={s.caja}>
      <Text style={s.titulo}>Colores de la app</Text>
      <View style={s.fila} accessibilityRole="radiogroup">
        {[['clara', 'Claros'], ['oscura', 'Oscuros']].map(([id, etiqueta]) => (
          <TouchableOpacity key={id} style={[s.opcion, actual === id && s.opcionOn]} onPress={() => cambiarTema(id)}
            accessibilityRole="radio" accessibilityState={{ checked: actual === id }}>
            <Text style={[s.txt, actual === id && s.txtOn]}>{etiqueta}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const s = hoja(() => ({
  caja: { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginTop: 20 },
  titulo: { fontSize: 17, color: COLORS.text, fontWeight: '700', marginBottom: 12 },
  fila: { flexDirection: 'row', gap: 8 },
  opcion: { flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border2, alignItems: 'center', justifyContent: 'center' },
  opcionOn: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  txt: { fontSize: 15, color: COLORS.text, fontWeight: '700' },
  txtOn: { color: COLORS.sobre },
}));
