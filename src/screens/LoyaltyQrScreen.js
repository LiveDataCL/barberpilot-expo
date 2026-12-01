// Staff QR of the loyalty card (admin and encargado). Shows the server's current code, full screen on demand, refreshed when
// the server's code ends. Nothing is cached: no offline QR is ever shown. On any failure the screen says so and offers a retry.
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Image, ActivityIndicator, Modal } from 'react-native';
import { fetchAutenticado } from '../services/api';
import { msHastaRefresco } from '../services/presenciaLogica';

export function mensajeQr(status, j) {
  const e = (j && j.error) || '';
  if (status === 401 || status === 403) return 'Tu sesión venció. Ingresa de nuevo para ver el QR.';
  if (status === 409 && e === 'loyalty_desactivado') return 'La tarjeta de sellos está desactivada.';
  if (status === 409 && e === 'club_url_no_configurada') return 'Falta la dirección del club en la configuración.';
  if (status === 503) return 'El QR no está configurado en el servidor.';
  return 'No se pudo generar el QR.';
}

export default function LoyaltyQrScreen() {
  const [qr, setQr] = useState(null);          // in memory only
  const [err, setErr] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  const timer = useRef(null);
  const viva = useRef(true);

  const cargar = useCallback(async () => {
    clearTimeout(timer.current);
    setCargando(true);
    try {
      const r = await fetchAutenticado('/api/v2/loyalty/qr');
      const j = await r.json().catch(() => ({}));
      if (!viva.current) return;
      if (r.ok && j.ok && j.png) {
        setQr(j); setErr(null);
        const ms = msHastaRefresco(j.ms_hasta_proxima);
        if (ms) timer.current = setTimeout(cargar, ms);
      } else {
        setQr(null); setErr(mensajeQr(r.status, j));
      }
    } catch (e) {
      if (!viva.current) return;
      setQr(null); setErr('Sin conexión. No se muestra un QR anterior. Reintenta.');
    } finally {
      if (viva.current) setCargando(false);
    }
  }, []);

  useEffect(() => {
    viva.current = true;
    cargar();
    return () => { viva.current = false; clearTimeout(timer.current); };
  }, [cargar]);

  const imagen = (tam) => qr && (
    <Image source={{ uri: qr.png }} style={{ width: tam, height: tam }} accessibilityLabel="Código QR de la tarjeta de sellos" />
  );

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <Text style={{ fontSize: 13, color: '#8a8a8a', marginBottom: 12, textAlign: 'center' }}>
        Muestra este código al cliente al llegar. Cambia solo, cada {qr ? qr.rotacion_seg : 30} s.
      </Text>
      {cargando && !qr && <ActivityIndicator />}
      {qr && imagen(240)}
      {err && <Text style={{ fontSize: 15, color: '#c0392b', textAlign: 'center', marginTop: 10 }}>{err}</Text>}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
        <TouchableOpacity onPress={cargar} style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#c9a84c' }}>
          <Text style={{ color: '#c9a84c', fontWeight: '600' }}>Actualizar</Text>
        </TouchableOpacity>
        {qr && (
          <TouchableOpacity onPress={() => setPantallaCompleta(true)} style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 12, backgroundColor: '#c9a84c' }}>
            <Text style={{ color: '#1a1916', fontWeight: '700' }}>Pantalla completa</Text>
          </TouchableOpacity>
        )}
      </View>
      <Modal visible={pantallaCompleta && !!qr} animationType="fade" onRequestClose={() => setPantallaCompleta(false)}>
        <View style={{ flex: 1, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          {qr && imagen(Math.min(320, 0.9 * 400))}
          <Text style={{ marginTop: 12, color: '#555' }}>Se renueva cada {qr ? qr.rotacion_seg : 30} s</Text>
          <TouchableOpacity onPress={() => setPantallaCompleta(false)} style={{ minHeight: 48, marginTop: 20, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#1a1916' }}>
            <Text style={{ color: '#1a1916', fontWeight: '600' }}>Cerrar</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
}
