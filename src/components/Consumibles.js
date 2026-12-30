// Admin → Más → Consumibles: what each barber received, how long it lasts him, and the button to hand over more. The counting is the server's.
import React, { useState, useEffect, useCallback } from 'react';
import { View, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Alert } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS, Text, hoja, tono, legible } from '../tema';
import { BAJO_BARRA } from './BarraAbajo';
import Boton from './Boton';
import Hoja, { Etiqueta, Campo, Elegir } from './Hoja';
import CampoFecha from './CampoFecha';
import { fetchAutenticado } from '../services/api';
import { pedir, claveNueva, diaCorto, textosDe, faltaEntrega, itemsDe, SE_USA_EN } from '../services/consumibles';

const RUTA = '/api/v2/consumibles';

export default function Consumibles({ barberos }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [leyendo, setLeyendo] = useState(false);
  const [entrega, setEntrega] = useState(null);     // the bid already chosen ('' = none): the sheet is open
  const [producto, setProducto] = useState(null);   // the product being edited; {} = a new one
  const [todas, setTodas] = useState(false);

  const cargar = useCallback(async () => {
    try { setDatos(await pedir(fetchAutenticado, RUTA)); setError(null); }
    catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const nombreDe = (bid) => { const b = datos.barberos.find((x) => x.bid === bid); return b ? b.nombre.split(' ')[0] : 'Barbero'; };
  const productoDe = (id) => datos.consumibles.find((c) => c.id === id) || { nombre: 'Producto' };
  const anular = (e) => Alert.alert('¿Quitar esta entrega?', productoDe(e.consumible_id).nombre + ' a ' + nombreDe(e.bid) + ', ' + diaCorto(e.fecha) + '. Deja de contar en el rendimiento.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Quitar', style: 'destructive', onPress: async () => {
      try { await pedir(fetchAutenticado, `${RUTA}/entregas/${e.id}/anular`, 'POST'); } catch (x) { Alert.alert('No se quitó', x.message); }
      cargar();
    } },
  ]);

  if (!datos) return (
    <View style={s.centro}>
      {error ? <TouchableOpacity onPress={cargar} style={s.reintentar} accessibilityRole="button"><Text style={s.error}>{error}</Text><Text style={s.enlace}>Reintentar</Text></TouchableOpacity>
        : <ActivityIndicator color={COLORS.gold} size="large" />}
    </View>
  );
  const activos = datos.barberos.filter((b) => b.activo);
  const entregas = todas ? datos.entregas : datos.entregas.slice(0, 5);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={leyendo} tintColor={COLORS.gold} colors={[COLORS.gold]} onRefresh={async () => { setLeyendo(true); await cargar(); setLeyendo(false); }} />}>
      {error && <Text style={[s.error, { marginBottom: 10 }]}>{error}</Text>}
      <Boton texto="Entregar productos" onPress={() => setEntrega('')} />

      <Text style={s.seccion}>Rendimiento por barbero</Text>
      {activos.map((b) => {
        const filas = datos.filas.filter((f) => f.bid === b.bid && productoDe(f.consumible_id).activo);
        const local = (barberos || []).find((x) => x.bid === b.bid) || {};
        return (
          <View key={b.bid} style={s.tarjeta}>
            <View style={s.cabeza}>
              <View style={[s.letra, { backgroundColor: tono(legible(local.color), 0.14) }]}><Text style={[s.letraTxt, { color: legible(local.color) }]}>{b.nombre[0]}</Text></View>
              <Text style={s.nombre} numberOfLines={1}>{b.nombre}</Text>
              <TouchableOpacity style={s.entregar} onPress={() => setEntrega(b.bid)} accessibilityRole="button" accessibilityLabel={'Entregar productos a ' + b.nombre}>
                <Text style={s.enlace}>Entregar</Text>
              </TouchableOpacity>
            </View>
            {filas.length === 0 && <Text style={s.nada}>Todavía no le has entregado nada.</Text>}
            {filas.map((f) => {
              const c = productoDe(f.consumible_id), t = textosDe(f, c);
              return (
                <View key={c.id} style={s.fila}>
                  <View style={s.filaTitulo}>
                    <Text style={s.producto}>{c.nombre}</Text>
                    <Text style={s.fecha}>Desde el {diaCorto(f.en_uso.inicio)}</Text>
                  </View>
                  {t.antes && <Text style={s.rinde}>{t.antes}</Text>}
                  <Text style={[s.nota, { color: COLORS[t.tono] }]}>{t.nota}</Text>
                  <Text style={s.lleva}>{t.ahora}</Text>
                </View>
              );
            })}
          </View>
        );
      })}
      <Text style={s.explica}>Se cuentan los servicios entre una entrega y la siguiente. Entrega el nuevo cuando se acabe el anterior.</Text>

      <Text style={s.seccion}>Últimas entregas</Text>
      {datos.entregas.length === 0 && <Text style={s.nada}>Aquí quedará cada entrega que guardes.</Text>}
      {entregas.map((e) => (
        <View key={e.id} style={s.entrega}>
          <View style={{ flex: 1 }}>
            <Text style={s.producto}>{(e.cantidad > 1 ? e.cantidad + ' × ' : '') + productoDe(e.consumible_id).nombre} a {nombreDe(e.bid)}</Text>
            <Text style={s.lleva}>{diaCorto(e.fecha)}, anotado por {e.creado_por}{e.quedaba_anterior ? '. Le quedaba del anterior' : ''}</Text>
          </View>
          <TouchableOpacity style={s.quitar} onPress={() => anular(e)} accessibilityRole="button" accessibilityLabel={'Quitar la entrega de ' + productoDe(e.consumible_id).nombre + ' a ' + nombreDe(e.bid)}>
            <Text style={s.quitarTxt}>Quitar</Text>
          </TouchableOpacity>
        </View>
      ))}
      {!todas && datos.entregas.length > 5 && <TouchableOpacity style={s.mas} onPress={() => setTodas(true)} accessibilityRole="button"><Text style={s.enlace}>Ver más entregas</Text></TouchableOpacity>}

      <Text style={s.seccion}>Productos que entregas</Text>
      {datos.consumibles.map((c) => (
        <TouchableOpacity key={c.id} style={s.entrega} onPress={() => setProducto(c)} accessibilityRole="button" accessibilityLabel={'Cambiar ' + c.nombre}>
          <View style={{ flex: 1 }}>
            <Text style={[s.producto, !c.activo && { color: COLORS.text3 }]}>{c.nombre}{c.activo ? '' : ' (oculto)'}</Text>
            <Text style={s.lleva}>{(c.unidades ? 'Paquete de ' + c.unidades + '. ' : '') + 'Se usa en: ' + SE_USA_EN.find((x) => x.id === c.cuenta_en).texto.toLowerCase()}</Text>
          </View>
          <Feather name="chevron-right" size={22} color={COLORS.text3} />
        </TouchableOpacity>
      ))}
      <Boton claro alto={48} texto="Agregar un producto" onPress={() => setProducto({})} style={{ marginTop: 8 }} />

      {entrega !== null && <HojaEntrega datos={datos} barberos={activos} bidInicial={entrega} onCerrar={() => setEntrega(null)} onListo={() => { setEntrega(null); cargar(); }} />}
      {producto && <HojaProducto producto={producto} onCerrar={() => setProducto(null)} onListo={() => { setProducto(null); cargar(); }} />}
    </ScrollView>
  );
}

function HojaEntrega({ datos, barberos, bidInicial, onCerrar, onListo }) {
  const [clave] = useState(claveNueva);
  const [bid, setBid] = useState(bidInicial);
  const [cantidades, setCantidades] = useState({});
  const [quedaba, setQuedaba] = useState({});
  const [fecha, setFecha] = useState(datos.hoy);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const falta = faltaEntrega({ bid, cantidades, fecha });
  const sumar = (id, n) => setCantidades((c) => ({ ...c, [id]: Math.min(50, Math.max(0, (c[id] || 0) + n)) }));
  const guardar = async () => {
    if (falta || enviando) return;
    setEnviando(true); setError(null);
    try { await pedir(fetchAutenticado, RUTA + '/entregas', 'POST', { bid, fecha, clave, items: itemsDe(cantidades, quedaba) }); onListo(); }
    catch (e) { setError(e.message); setEnviando(false); }
  };
  return (
    <Hoja titulo="Entregar productos" onCerrar={onCerrar} ocupada={enviando}>
      <Etiqueta>¿A quién?</Etiqueta>
      <Elegir opciones={barberos.map((b) => ({ id: b.bid, texto: b.nombre }))} valor={bid} onElegir={(b) => { setBid(b); setQuedaba({}); }} disabled={enviando} />
      <Etiqueta>¿Qué le entregas?</Etiqueta>
      {datos.consumibles.filter((c) => c.activo).map((c) => {
        const n = cantidades[c.id] || 0, tenia = bid && datos.filas.some((f) => f.bid === bid && f.consumible_id === c.id);
        return (
          <View key={c.id} style={[s.item, n > 0 && s.itemOn]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={s.producto}>{c.nombre}</Text>
                {c.unidades ? <Text style={s.lleva}>Paquete de {c.unidades}</Text> : null}
              </View>
              <TouchableOpacity style={[s.paso, n === 0 && { opacity: 0.4 }]} disabled={n === 0 || enviando} onPress={() => sumar(c.id, -1)} accessibilityRole="button" accessibilityLabel={'Uno menos de ' + c.nombre}>
                <Feather name="minus" size={22} color={COLORS.gold} />
              </TouchableOpacity>
              <Text style={s.cantidad} accessibilityLabel={n + ' de ' + c.nombre}>{n}</Text>
              <TouchableOpacity style={s.paso} disabled={enviando} onPress={() => sumar(c.id, 1)} accessibilityRole="button" accessibilityLabel={'Uno más de ' + c.nombre}>
                <Feather name="plus" size={22} color={COLORS.gold} />
              </TouchableOpacity>
            </View>
            {n > 0 && tenia && (
              <TouchableOpacity style={s.quedaba} disabled={enviando} onPress={() => setQuedaba((q) => ({ ...q, [c.id]: !q[c.id] }))} accessibilityRole="checkbox" accessibilityState={{ checked: !!quedaba[c.id] }}>
                <Feather name={quedaba[c.id] ? 'check-square' : 'square'} size={22} color={quedaba[c.id] ? COLORS.gold : COLORS.text2} />
                <Text style={s.quedabaTxt}>Todavía le quedaba del anterior</Text>
              </TouchableOpacity>
            )}
          </View>
        );
      })}
      <Etiqueta>¿Cuándo?</Etiqueta>
      <CampoFecha valor={fecha} onCambiar={setFecha} hoy={datos.hoy} disabled={enviando} />
      {error && <Text style={[s.error, { marginTop: 14 }]}>{error}</Text>}
      <Boton texto={falta || 'Guardar entrega'} falta={!!falta} disabled={!!falta || enviando} ocupado={enviando} onPress={guardar} style={{ marginTop: 20 }} />
    </Hoja>
  );
}

function HojaProducto({ producto, onCerrar, onListo }) {
  const nuevo = !producto.id;
  const [nombre, setNombre] = useState(producto.nombre || '');
  const [unidades, setUnidades] = useState(producto.unidades ? String(producto.unidades) : '');
  const [cuentaEn, setCuentaEn] = useState(producto.cuenta_en || 'corte');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const falta = nombre.trim() ? null : 'Escribe el nombre';
  const enviar = async (cuerpo) => {
    if (enviando) return;
    setEnviando(true); setError(null);
    try { await pedir(fetchAutenticado, nuevo ? RUTA : RUTA + '/' + producto.id, nuevo ? 'POST' : 'PATCH', cuerpo); onListo(); }
    catch (e) { setError(e.message); setEnviando(false); }
  };
  return (
    <Hoja titulo={nuevo ? 'Agregar un producto' : 'Cambiar el producto'} onCerrar={onCerrar} ocupada={enviando}>
      <Etiqueta>Nombre</Etiqueta>
      <Campo value={nombre} onChangeText={setNombre} maxLength={60} placeholder="Por ejemplo, Talco" editable={!enviando} accessibilityLabel="Nombre del producto" />
      <Etiqueta>Se usa en</Etiqueta>
      <Elegir opciones={SE_USA_EN} valor={cuentaEn} onElegir={setCuentaEn} disabled={enviando} />
      <Etiqueta>Unidades por paquete (opcional)</Etiqueta>
      <Campo value={unidades} onChangeText={(t) => setUnidades(t.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" placeholder="Vacío si es un envase" editable={!enviando} accessibilityLabel="Unidades por paquete" />
      {error && <Text style={[s.error, { marginTop: 14 }]}>{error}</Text>}
      <Boton texto={falta || 'Guardar'} falta={!!falta} disabled={!!falta || enviando} ocupado={enviando} style={{ marginTop: 20 }}
        onPress={() => enviar({ nombre, cuenta_en: cuentaEn, unidades: unidades ? parseInt(unidades, 10) : null })} />
      {!nuevo && (
        <TouchableOpacity style={s.mas} disabled={enviando} onPress={() => enviar({ activo: !producto.activo })} accessibilityRole="button">
          <Text style={s.enlace}>{producto.activo ? 'Ocultar este producto' : 'Volver a mostrarlo'}</Text>
        </TouchableOpacity>
      )}
    </Hoja>
  );
}

const s = hoja(() => ({
  content:    { padding: 18, paddingBottom: 32 + BAJO_BARRA },
  centro:     { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, paddingBottom: BAJO_BARRA },
  reintentar: { minHeight: 48, alignItems: 'center', gap: 10 },
  error:      { fontSize: 15, color: COLORS.red, textAlign: 'center' },
  enlace:     { fontSize: 15, color: COLORS.gold, fontWeight: '700' },
  seccion:    { fontSize: 17, color: COLORS.text, fontWeight: '700', marginTop: 24, marginBottom: 10 },
  tarjeta:    { backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, borderBottomWidth: 4, borderBottomColor: COLORS.filo, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 6, marginBottom: 10 },
  cabeza:     { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  letra:      { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  letraTxt:   { fontSize: 17, fontWeight: '700' },
  nombre:     { flex: 1, fontSize: 20, color: COLORS.text, fontWeight: '700' },
  entregar:   { minHeight: 48, justifyContent: 'center', paddingLeft: 12 },
  nada:       { fontSize: 15, color: COLORS.text2, paddingBottom: 10 },
  fila:       { borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 10 },
  filaTitulo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  producto:   { flex: 1, fontSize: 15, color: COLORS.text, fontWeight: '700' },
  fecha:      { fontSize: 13, color: COLORS.text2 },
  rinde:      { fontSize: 15, color: COLORS.text, marginTop: 4 },
  nota:       { fontSize: 15, fontWeight: '700', marginTop: 2 },
  lleva:      { fontSize: 13, color: COLORS.text2, marginTop: 3 },
  explica:    { fontSize: 13, color: COLORS.text2, marginTop: 2 },
  entrega:    { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, backgroundColor: COLORS.s1, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, paddingLeft: 14, paddingRight: 10, paddingVertical: 8, marginBottom: 8 },
  quitar:     { minHeight: 48, justifyContent: 'center', paddingHorizontal: 6 },
  quitarTxt:  { fontSize: 15, color: COLORS.red, fontWeight: '700' },
  mas:        { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  item:       { backgroundColor: COLORS.s2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, paddingLeft: 14, paddingRight: 8, paddingVertical: 8, marginBottom: 8 },
  itemOn:     { borderColor: COLORS.gold, backgroundColor: tono('gold', 0.08) },
  paso:       { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  cantidad:   { minWidth: 28, textAlign: 'center', fontSize: 20, color: COLORS.text, fontWeight: '700' },
  quedaba:    { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  quedabaTxt: { flex: 1, fontSize: 15, color: COLORS.text },
}));
