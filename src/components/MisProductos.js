// Perfil → Mis productos: what this barber buys for himself and what he paid. Only he sees it; the server gives it only to his own PIN.
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Alert } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS, Text, hoja } from '../tema';
import { fmt, mesTexto } from '../constants';
import { BAJO_BARRA } from './BarraAbajo';
import Boton from './Boton';
import Hoja, { Etiqueta, Campo, Elegir } from './Hoja';
import CampoFecha from './CampoFecha';
import { fetchAutenticado } from '../services/api';
import { pedir, claveNueva, diaCorto, mesVecino, faltaCompra, sugerencias } from '../services/consumibles';

const RUTA = '/api/v2/mis-productos';

export default function MisProductos() {
  const [mes, setMes] = useState(null);       // null = the current month, on the shop's clock
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [leyendo, setLeyendo] = useState(false);
  const [compra, setCompra] = useState(null); // the one being edited; {} = a new one
  const turno = useRef(0);                    // going fast through the months, only the last answer counts

  const cargar = useCallback(async () => {
    const mio = ++turno.current;
    try { const j = await pedir(fetchAutenticado, RUTA + (mes ? '?mes=' + mes : '')); if (mio === turno.current) { setDatos(j); setError(null); } }
    catch (e) { if (mio === turno.current) setError(e.message); }
  }, [mes]);
  useEffect(() => { cargar(); }, [cargar]);

  if (!datos) return (
    <View style={s.centro}>
      {error ? <TouchableOpacity onPress={cargar} style={s.reintentar} accessibilityRole="button"><Text style={s.error}>{error}</Text><Text style={s.enlace}>Reintentar</Text></TouchableOpacity>
        : <ActivityIndicator color={COLORS.gold} size="large" />}
    </View>
  );
  const esteMes = datos.hoy.slice(0, 7), viendo = mes || esteMes, listo = datos.mes === viendo;
  const flecha = (n, icono, texto, off) => (
    <TouchableOpacity style={[s.flecha, off && { opacity: 0.3 }]} disabled={off} onPress={() => setMes(mesVecino(viendo, n))} accessibilityRole="button" accessibilityLabel={texto}>
      <Feather name={icono} size={26} color={COLORS.gold} />
    </TouchableOpacity>
  );
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={leyendo} tintColor={COLORS.gold} colors={[COLORS.gold]} onRefresh={async () => { setLeyendo(true); await cargar(); setLeyendo(false); }} />}>
      {error && <Text style={[s.error, { marginBottom: 10 }]}>{error}</Text>}
      <View style={s.total}>
        <View style={s.meses}>
          {flecha(-1, 'chevron-left', 'Mes anterior', false)}
          <Text style={s.mes}>{mesTexto(viendo)}</Text>
          {flecha(1, 'chevron-right', 'Mes siguiente', viendo >= esteMes)}
        </View>
        <Text style={s.monto} numberOfLines={1} adjustsFontSizeToFit>{listo ? '$' + fmt(datos.total) : '…'}</Text>
        <Text style={s.nota}>{listo && datos.compras.length === 1 ? 'en 1 compra' : listo ? 'en ' + datos.compras.length + ' compras' : ' '}</Text>
      </View>
      <Boton texto="Agregar un producto" onPress={() => setCompra({})} />
      <View style={{ height: 16 }} />
      {listo && datos.compras.length === 0 && <Text style={s.vacio}>No hay compras en este mes.</Text>}
      {listo && datos.compras.map((c) => (
        <TouchableOpacity key={c.id} style={s.fila} onPress={() => setCompra(c)} accessibilityRole="button" accessibilityLabel={c.nombre + ', $' + fmt(c.costo) + '. Toca para cambiarlo'}>
          <View style={{ flex: 1 }}>
            <Text style={s.nombre}>{(c.cantidad > 1 ? c.cantidad + ' × ' : '') + c.nombre}</Text>
            <Text style={s.nota}>{diaCorto(c.fecha)}</Text>
          </View>
          <Text style={s.costo}>${fmt(c.costo)}</Text>
          <Feather name="chevron-right" size={22} color={COLORS.text3} />
        </TouchableOpacity>
      ))}
      <View style={s.privado}><Feather name="lock" size={16} color={COLORS.text2} /><Text style={[s.nota, { flex: 1 }]}>Solo tú ves esta lista.</Text></View>
      {compra && <HojaCompra compra={compra} hoy={datos.hoy} ultimas={datos.ultimas} onCerrar={() => setCompra(null)} onListo={() => { setCompra(null); cargar(); }} />}
    </ScrollView>
  );
}

function HojaCompra({ compra, hoy, ultimas, onCerrar, onListo }) {
  const nueva = !compra.id;
  const [clave] = useState(claveNueva);
  const [nombre, setNombre] = useState(compra.nombre || '');
  const [costo, setCosto] = useState(compra.costo === undefined ? '' : String(compra.costo));
  const [cantidad, setCantidad] = useState(String(compra.cantidad || 1));
  const [fecha, setFecha] = useState(compra.fecha || hoy);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const falta = faltaCompra({ nombre, costo, fecha });
  const enviar = async (metodo, cuerpo) => {
    if (enviando) return;
    setEnviando(true); setError(null);
    try { await pedir(fetchAutenticado, nueva ? RUTA : RUTA + '/' + compra.id, metodo, cuerpo); onListo(); }
    catch (e) { setError(e.message); setEnviando(false); }
  };
  const borrar = () => Alert.alert('¿Borrar este producto?', compra.nombre + ', $' + fmt(compra.costo), [
    { text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => enviar('DELETE') },
  ]);
  const numeros = (poner, max) => (t) => poner(t.replace(/\D/g, '').slice(0, max));
  return (
    <Hoja titulo={nueva ? 'Agregar un producto' : 'Cambiar el producto'} onCerrar={onCerrar} ocupada={enviando}>
      <Etiqueta>Producto</Etiqueta>
      <Campo value={nombre} onChangeText={setNombre} maxLength={60} placeholder="Por ejemplo, After shave" editable={!enviando} accessibilityLabel="Producto" />
      {nueva && <View style={{ marginTop: 8 }}><Elegir opciones={sugerencias(ultimas).map((n) => ({ id: n, texto: n }))} valor={nombre} onElegir={setNombre} disabled={enviando} /></View>}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <View style={{ flex: 2 }}>
          <Etiqueta>Cuánto pagaste en total</Etiqueta>
          <Campo value={costo === '' ? '' : '$' + fmt(parseInt(costo, 10))} onChangeText={numeros(setCosto, 8)} keyboardType="number-pad" placeholder="$0" editable={!enviando} accessibilityLabel="Cuánto pagaste en total" />
        </View>
        <View style={{ flex: 1 }}>
          <Etiqueta>Cantidad</Etiqueta>
          <Campo value={cantidad} onChangeText={numeros(setCantidad, 3)} keyboardType="number-pad" editable={!enviando} accessibilityLabel="Cantidad" />
        </View>
      </View>
      <Etiqueta>¿Cuándo lo compraste?</Etiqueta>
      <CampoFecha valor={fecha} onCambiar={setFecha} hoy={hoy} disabled={enviando} />
      {error && <Text style={[s.error, { marginTop: 14 }]}>{error}</Text>}
      <Boton texto={falta || 'Guardar'} falta={!!falta} disabled={!!falta || enviando} ocupado={enviando} style={{ marginTop: 20 }}
        onPress={() => enviar(nueva ? 'POST' : 'PATCH', { nombre, costo: parseInt(costo, 10), cantidad: parseInt(cantidad, 10) || 1, fecha, ...(nueva ? { clave } : {}) })} />
      {!nueva && <TouchableOpacity style={s.borrar} disabled={enviando} onPress={borrar} accessibilityRole="button"><Text style={s.borrarTxt}>Borrar este producto</Text></TouchableOpacity>}
    </Hoja>
  );
}

const s = hoja(() => ({
  content:    { padding: 18, paddingTop: 4, paddingBottom: 32 + BAJO_BARRA },
  centro:     { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, paddingBottom: BAJO_BARRA },
  reintentar: { minHeight: 48, alignItems: 'center', gap: 10 },
  error:      { fontSize: 15, color: COLORS.red, textAlign: 'center' },
  enlace:     { fontSize: 15, color: COLORS.gold, fontWeight: '700' },
  total:      { alignItems: 'center', backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, borderBottomWidth: 4, borderBottomColor: COLORS.filo, paddingBottom: 14, marginBottom: 14 },
  meses:      { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  flecha:     { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  mes:        { flex: 1, textAlign: 'center', fontSize: 17, color: COLORS.text, fontWeight: '700' },
  monto:      { fontSize: 32, color: COLORS.gold, fontWeight: '700', paddingHorizontal: 14 },
  nota:       { fontSize: 13, color: COLORS.text2, marginTop: 2 },
  vacio:      { fontSize: 15, color: COLORS.text2, textAlign: 'center', paddingVertical: 12 },
  fila:       { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 60, backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, paddingLeft: 14, paddingRight: 8, paddingVertical: 8, marginBottom: 8 },
  nombre:     { fontSize: 17, color: COLORS.text, fontWeight: '700' },
  costo:      { fontSize: 17, color: COLORS.text, fontWeight: '700' },
  privado:    { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  borrar:     { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  borrarTxt:  { fontSize: 15, color: COLORS.red, fontWeight: '700' },
}));
