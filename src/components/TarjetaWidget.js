import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, Alert } from 'react-native';
import * as Device from 'expo-device';
import { COLORS } from '../constants';
import { Text, hoja } from '../tema';
import { servicioWidget, hayWidget, hayAvisos, registrarAvisos, actualizarWidget, ponerEnInicio } from '../widget';

// Admin → Resumen: turns the home screen widget on for THIS phone, places it and takes it away. Hidden where the App has no widget.
export default function TarjetaWidget() {
  const [activo, setActivo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const disponible = hayWidget();
  useEffect(() => { if (disponible) servicioWidget.activo().then(setActivo); }, [disponible]);
  if (!disponible || activo === null) return null;

  const poner = async () => {
    if (!(await ponerEnInicio())) {
      Alert.alert('Agrégalo desde tu pantalla de inicio', 'Mantén presionado un espacio vacío, toca Widgets, busca BarberPilot y arrástralo a la pantalla.');
    }
  };
  const activar = async () => {
    setOcupado(true);
    const r = await servicioWidget.activar(Device.modelName || 'Android');
    setOcupado(false);
    if (!r.ok) { Alert.alert('No se activó el widget', r.mensaje); return; }
    setActivo(true);
    registrarAvisos();
    await actualizarWidget({ forzar: true });
    await poner();
  };
  const quitar = () => Alert.alert('¿Quitar el widget de este teléfono?', 'Deja de mostrar los datos del local. Puedes activarlo de nuevo cuando quieras.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Quitar', style: 'destructive', onPress: async () => {
      setOcupado(true);
      await servicioWidget.quitar();
      await actualizarWidget({ forzar: true });
      setActivo(false); setOcupado(false);
    } },
  ]);

  return (
    <View style={s.caja}>
      <Text style={s.titulo}>Widget en tu pantalla de inicio</Text>
      <Text style={s.texto}>
        {activo
          ? hayAvisos()
            ? 'Activo en este teléfono. Se actualiza solo cuando hay un cobro, un cliente nuevo o un cambio de silla. Con la pantalla apagada puede esperar a que la enciendas.'
            : 'Activo en este teléfono. Se actualiza cuando entras y sales de la app, y al momento cuando tocas la flecha.'
          : 'Muestra los cortes de hoy, lo facturado y el estado de cada barbero. Cualquiera que vea tu pantalla verá la facturación: actívalo solo en tu teléfono.'}
      </Text>
      <View style={s.fila}>
        <TouchableOpacity style={[s.boton, ocupado && { opacity: 0.5 }]} disabled={ocupado} onPress={activo ? poner : activar} accessibilityRole="button">
          <Text style={s.botonTxt}>{ocupado ? 'Un momento…' : activo ? 'Agregar a la pantalla' : 'Activar en este teléfono'}</Text>
        </TouchableOpacity>
        {activo && (
          <TouchableOpacity style={s.quitar} disabled={ocupado} onPress={quitar} accessibilityRole="button">
            <Text style={s.quitarTxt}>Quitar</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const s = hoja(() => ({
  caja:     { marginTop: 24, backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 16 },
  titulo:   { fontSize: 17, color: COLORS.text, fontFamily: 'Montserrat_700Bold' },
  texto:    { fontSize: 15, color: COLORS.text2, marginTop: 6, lineHeight: 21, fontFamily: 'Montserrat_400Regular' },
  fila:     { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  boton:    { flex: 1, backgroundColor: COLORS.gold, borderRadius: 12, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  botonTxt: { fontSize: 17, color: COLORS.sobre, fontFamily: 'Montserrat_700Bold' },
  quitar:   { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 },
  quitarTxt:{ fontSize: 15, color: COLORS.text2, fontFamily: 'Montserrat_500Medium' },
}));
