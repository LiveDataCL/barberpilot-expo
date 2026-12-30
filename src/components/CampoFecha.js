// The day of something that already happened: today, yesterday, or typed as day/month. valor: 'YYYY-MM-DD', or null while what is typed is not a date.
import React, { useState } from 'react';
import { View } from 'react-native';
import { COLORS, Text } from '../tema';
import { Campo, Elegir } from './Hoja';
import { ayerDe, diaCorto, fechaEscrita } from '../services/consumibles';

export default function CampoFecha({ valor, onCambiar, hoy, disabled }) {
  const ayer = ayerDe(hoy);
  const [modo, setModo] = useState(valor === hoy ? 'hoy' : valor === ayer ? 'ayer' : 'otro');
  const [texto, setTexto] = useState(valor && valor !== hoy && valor !== ayer ? parseInt(valor.slice(8), 10) + '/' + parseInt(valor.slice(5, 7), 10) : '');
  const elegir = (m) => { setModo(m); onCambiar(m === 'hoy' ? hoy : m === 'ayer' ? ayer : fechaEscrita(texto, hoy)); };
  return (
    <View>
      <Elegir opciones={[{ id: 'hoy', texto: 'Hoy' }, { id: 'ayer', texto: 'Ayer' }, { id: 'otro', texto: 'Otro día' }]} valor={modo} onElegir={elegir} disabled={disabled} />
      {modo === 'otro' && (
        <View style={{ marginTop: 8 }}>
          <Campo value={texto} onChangeText={(t) => { setTexto(t); onCambiar(fechaEscrita(t, hoy)); }} placeholder="Día/mes, por ejemplo 5/12" keyboardType="numbers-and-punctuation"
            maxLength={5} editable={!disabled} accessibilityLabel="Día y mes" />
          {!!valor && <Text style={{ fontSize: 13, color: COLORS.text2, marginTop: 6 }}>{diaCorto(valor)} de {valor.slice(0, 4)}</Text>}
        </View>
      )}
    </View>
  );
}
