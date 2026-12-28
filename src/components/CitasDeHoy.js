// The barber's appointments of today, to read only (they were at the end of the old Hoy tab). Nothing is drawn when there are none.
import React, { useEffect, useState } from 'react';
import { View, AppState } from 'react-native';
import { Text, hoja, tono } from '../tema';
import { COLORS, hoy } from '../constants';
import { api } from '../services/api';

const ESTADO = { completado: ['Atendida', 'ok'], confirmado: ['Confirmada', 'blue'], pendiente: ['Por confirmar', 'oro'] };

export default function CitasDeHoy({ bid }) {
  const [citas, setCitas] = useState([]);
  useEffect(() => {
    let vivo = true;
    const leer = () => api.agenda(bid, hoy())
      .then((r) => { if (vivo && r.ok) setCitas((r.appointments || []).filter((c) => c.estado !== 'cancelado')); })
      .catch(() => {});   // the last list stays
    leer();
    const id = setInterval(() => { if (AppState.currentState === 'active') leer(); }, 60000);
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') leer(); });
    return () => { vivo = false; clearInterval(id); sub.remove(); };
  }, [bid]);
  if (citas.length === 0) return null;
  return (
    <View style={s.card}>
      <Text style={s.titulo}>{citas.length === 1 ? 'Tienes 1 cita hoy' : 'Tienes ' + citas.length + ' citas hoy'}</Text>
      {[...citas].sort((a, b) => (a.hora_inicio || '').localeCompare(b.hora_inicio || '')).map((c) => {
        const [texto, color] = ESTADO[c.estado] || [c.estado, 'text2'];
        return (
          <View key={c.id} style={s.fila}>
            <Text style={s.hora}>{c.hora_inicio?.slice(0, 5)}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.cliente}>{c.client_name}</Text>
              <Text style={s.servicio}>{c.svc_nom}</Text>
            </View>
            <Text style={[s.estado, { color: COLORS[color], backgroundColor: tono(color, 0.12) }]}>{texto}</Text>
          </View>
        );
      })}
    </View>
  );
}

const s = hoja(() => ({
  card:     { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, borderBottomWidth: 4, borderBottomColor: COLORS.filo, padding: 16, marginBottom: 14 },
  titulo:   { fontSize: 17, color: COLORS.text, fontWeight: '700', marginBottom: 4 },
  fila:     { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8 },
  hora:     { fontSize: 17, color: COLORS.text, fontWeight: '700', minWidth: 52 },
  cliente:  { fontSize: 15, color: COLORS.text, fontWeight: '700' },
  servicio: { fontSize: 13, color: COLORS.text2, marginTop: 1 },
  estado:   { fontSize: 13, fontWeight: '700', borderRadius: 10, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4 },
}));
