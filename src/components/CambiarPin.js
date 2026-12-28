// The barber changes his own PIN. The server checks the current one and keeps the new one (POST /api/v2/auth/set-pin): nothing is stored on the phone.
import React, { useState } from 'react';
import { ScrollView, TouchableOpacity, ActivityIndicator, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from '../constants';
import { COLORS, Text, TextInput, hoja } from '../tema';
import { faltaDelPin, mensajePin } from '../services/pin';

export default function CambiarPin() {
  const [pin, setPin] = useState({ actual: '', nuevo: '', repetido: '' });
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState(null);   // { ok, txt }
  const falta = faltaDelPin(pin);

  const guardar = async () => {
    if (falta || enviando) return;
    setEnviando(true); setMsg(null);
    try {
      const token = await SecureStore.getItemAsync('bp_auth_token');
      // Not fetchAutenticado: here a 401 means "wrong current PIN", and that helper would close the session.
      const r = await fetch(`${API_URL}/api/v2/auth/set-pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ current_pin: pin.actual, new_pin: pin.nuevo, confirm_pin: pin.repetido }),
      });
      const j = await r.json().catch(() => ({}));
      setMsg({ ok: !!(r.ok && j.ok), txt: mensajePin(r.status, j) });
      if (r.ok && j.ok) setPin({ actual: '', nuevo: '', repetido: '' });
    } catch {
      setMsg({ ok: false, txt: 'Sin conexión. Tu PIN no cambió.' });
    }
    setEnviando(false);
  };

  const campo = (clave, etiqueta) => (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.etiqueta}>{etiqueta}</Text>
      <TextInput style={s.input} value={pin[clave]} secureTextEntry keyboardType="number-pad" maxLength={clave === 'actual' ? 8 : 4}
        onChangeText={(t) => { setPin((p) => ({ ...p, [clave]: t.replace(/\D/g, '') })); setMsg(null); }}
        placeholder="••••" placeholderTextColor={COLORS.text3} accessibilityLabel={etiqueta} editable={!enviando} />
    </View>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.bg }} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {campo('actual', 'Tu PIN de ahora')}
      {campo('nuevo', 'PIN nuevo, de 4 números')}
      {campo('repetido', 'Repite el PIN nuevo')}
      {msg && <Text style={[s.msg, { color: msg.ok ? COLORS.ok : COLORS.red }]}>{msg.txt}</Text>}
      <TouchableOpacity style={[s.boton, falta && s.apagado]} onPress={guardar} disabled={!!falta || enviando} accessibilityRole="button">
        {enviando ? <ActivityIndicator color={COLORS.sobre} /> : <Text style={[s.botonTxt, falta && { color: COLORS.text2 }]}>{falta || 'Guardar PIN nuevo'}</Text>}
      </TouchableOpacity>
      <Text style={s.nota}>Si no recuerdas tu PIN, avísale al administrador.</Text>
    </ScrollView>
  );
}

const s = hoja(() => ({
  content:  { padding: 18, paddingBottom: 32 },
  etiqueta: { fontSize: 15, color: COLORS.text, fontWeight: '700', marginBottom: 6 },
  input:    { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border2, backgroundColor: COLORS.s1, color: COLORS.text, fontSize: 20, paddingHorizontal: 14 },
  msg:      { fontSize: 15, fontWeight: '700', marginBottom: 12 },
  boton:    { minHeight: 52, borderRadius: 14, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
  apagado:  { backgroundColor: COLORS.s3, borderWidth: 1, borderColor: COLORS.border2 },
  botonTxt: { fontSize: 17, color: COLORS.sobre, fontWeight: '700' },
  nota:     { fontSize: 13, color: COLORS.text2, marginTop: 14 },
}));
