// Phone field for staff (Cobrar manual entry and Recepción). Number pad; the number is shown large and formatted while typed
// ("+56 9 XXXX XXXX"); never more than 8 digits after the fixed prefix. The 8th digit calls onCompleto once (auto-preview).
// The field keeps the digits as its value, so a paste or a correction works the same way.
import React from 'react';
import { View, Text, TextInput } from 'react-native';
import { digitosDeEntrada, formatearTelefonoLive } from '../services/telefonoInput';

export default function CampoTelefono({ valor, onChangeDigitos, onCompleto, onFocus, onBlur, style, placeholder, accessibilityLabel, aviso }) {
  const actual = digitosDeEntrada(valor);
  const cambiar = (raw) => {
    const nuevo = digitosDeEntrada(raw);
    if (onChangeDigitos) onChangeDigitos(nuevo);
    if (nuevo.length === 8 && actual.length !== 8 && onCompleto) onCompleto(nuevo);
  };
  return (
    <View>
      {!!aviso && <Text accessibilityRole="text" style={{ fontSize: 15, color: '#c9a84c', fontWeight: '600', textAlign: 'center', marginBottom: 6 }}>{aviso}</Text>}
      <Text accessibilityLabel={'Número: ' + formatearTelefonoLive(actual)}
        style={{ fontSize: 28, fontWeight: '700', letterSpacing: 1, color: '#f0ebe0', textAlign: 'center', marginBottom: 8 }}>
        {formatearTelefonoLive(actual)}
      </Text>
      <TextInput
        value={actual}
        onChangeText={cambiar}
        keyboardType="number-pad"
        inputMode="numeric"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        textContentType="none"
        maxLength={24}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={placeholder || '12345678'}
        placeholderTextColor="#8a8a8a"
        accessibilityLabel={accessibilityLabel || 'Teléfono, 8 dígitos'}
        style={style}
      />
    </View>
  );
}
