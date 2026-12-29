// Admin → Más → Equipos con huella: the devices that enter the admin view with a fingerprint, and the way to take that away from one.
import React, { useState, useEffect, useCallback } from 'react';
import { View, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { Text, hoja } from '../tema';
import { BAJO_BARRA } from './BarraAbajo';
import { COLORS } from '../constants';
import { fetchAutenticado } from '../services/api';

export default function Huellas() {
  const [dispositivos, setDispositivos] = useState(null);   // null until the server answers
  const [err, setErr] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const r = await fetchAutenticado('/api/v2/auth/devices');
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error();
      setDispositivos(j.devices || []); setErr(false);
    } catch { setErr(true); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const revocar = (d) => {
    Alert.alert('Revocar huella', '¿Quitar la huella de "' + (d.device_label || 'este equipo') + '"? Ese equipo tendrá que ingresar el PIN.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Revocar', style: 'destructive', onPress: async () => {
          try {
            const r = await fetchAutenticado('/api/v2/auth/devices/' + d.id, { method: 'DELETE' });
            if (!r.ok) Alert.alert('No se pudo revocar', 'Intenta de nuevo.');
          } catch { Alert.alert('Sin conexión', 'No se pudo revocar. Intenta de nuevo.'); }
          cargar();
        } },
    ]);
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.content}>
      <Text style={s.explica}>Estos equipos entran como administrador con la huella, sin escribir el PIN.</Text>
      {err && (
        <TouchableOpacity onPress={cargar} style={s.tarjeta} accessibilityRole="button">
          <Text style={{ fontSize: 15, color: COLORS.red }}>No se pudo leer la lista. Toca para reintentar.</Text>
        </TouchableOpacity>
      )}
      {!err && dispositivos && dispositivos.length === 0 && <Text style={s.explica}>Ningún equipo con huella.</Text>}
      {(dispositivos || []).map((d) => (
        <View key={d.id} style={s.tarjeta}>
          <Text style={s.nombre}>{d.device_label || 'Equipo'}</Text>
          <Text style={s.detalle}>
            {d.revoked_at ? 'Revocado' : 'Activo'}, último uso: {d.last_used_at ? new Date(d.last_used_at).toLocaleString('es-CL') : 'nunca'}
          </Text>
          {!d.revoked_at && (
            <TouchableOpacity onPress={() => revocar(d)} style={s.revocar} accessibilityRole="button">
              <Text style={s.revocarTxt}>Revocar huella</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const s = hoja(() => ({
  content:  { padding: 18, paddingBottom: 32 + BAJO_BARRA },
  explica:  { fontSize: 15, color: COLORS.text2, marginBottom: 14 },
  tarjeta:  { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 14, marginBottom: 12 },
  nombre:   { fontSize: 17, color: COLORS.text, fontWeight: '700' },
  detalle:  { fontSize: 13, color: COLORS.text2, marginTop: 4 },
  revocar:  { marginTop: 10, minHeight: 48, justifyContent: 'center' },
  revocarTxt: { fontSize: 15, color: COLORS.red, fontWeight: '700' },
}));
