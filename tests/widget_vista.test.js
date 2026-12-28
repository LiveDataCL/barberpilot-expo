// Run: node --test tests/widget_vista.test.js   (Node >= 22.7, ESM syntax auto-detected)
// Home screen widget: what it says (src/widget/vista.js), its token and data (src/widget/servicio.js), and the guards that keep
// older Android builds and iPhones safe when this code reaches them by OTA.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { armarVista, textoBarbero, medidas, filasVisibles } from '../src/widget/vista.js';
import { crearServicioWidget } from '../src/widget/servicio.js';

const DATOS = { ok: true, local: 'Local de prueba', fecha: '2026-12-28', hora: '14:32', cortes: 12, productos: 1, facturado: 187000, facturado_txt: '$187.000',
  barberos: [{ nombre: 'Ana', estado: 'cortando', termina: '14:50', faltan_min: 18 }, { nombre: 'Bruno', estado: 'siguiente' }] };

test('the day: cuts, billing and each barber in words', () => {
  const v = armarVista({ estado: 'ok', datos: DATOS, hoy: '2026-12-28' });
  assert.equal(v.momento, 'Hoy 14:32'); assert.equal(v.alerta, false);
  assert.equal(v.cortes + ' ' + v.etiquetaCortes, '12 cortes'); assert.equal(v.facturado, '$187.000');
  assert.deepEqual(v.barberos.map((b) => b.nombre + ': ' + b.texto), ['Ana: Cortando, termina 14:50', 'Bruno: Libre, es el siguiente']);
  assert.equal(armarVista({ estado: 'ok', datos: { ...DATOS, cortes: 1 }, hoy: '2026-12-28' }).etiquetaCortes, 'corte');
});

test('every state has words, and an unknown one is never guessed', () => {
  const t = (b) => textoBarbero(b).texto;
  assert.equal(t({ estado: 'cortando', faltan_min: 0 }), 'Cortando, termina pronto');
  assert.equal(t({ estado: 'cortando', faltan_min: null }), 'Cortando');
  assert.deepEqual(['cortando', 'espera', 'fuera'].map((estado) => textoBarbero({ estado, termina: '14:50' }).corto), ['Hasta 14:50', 'Lo esperan', 'No está']);
  assert.deepEqual(['espera', 'disponible', 'ausente', 'fuera'].map((estado) => t({ estado })), ['Cliente esperando', 'Libre', 'Ausente', 'No está en el local']);
  for (const b of [null, {}, { estado: null }, { estado: 'nuevo' }]) assert.equal(t(b), 'Sin dato');
});

test('old data says so: another day shows its date, offline is marked', () => {
  const ayer = armarVista({ estado: 'sin_conexion', datos: { ...DATOS, fecha: '2026-12-27' }, hoy: '2026-12-28' });
  assert.equal(ayer.momento, 'Sin conexión, 27/12 14:32'); assert.equal(ayer.alerta, true);
  assert.equal(armarVista({ estado: 'sin_conexion', datos: DATOS, hoy: '2026-12-28' }).momento, 'Sin conexión, 14:32');
});

test('nothing to show is a message, never $0', () => {
  for (const estado of ['sin_activar', 'apagado', 'sin_conexion']) {
    const v = armarVista({ estado, datos: null, hoy: '2026-12-28' });
    assert.equal(v.tipo, 'mensaje'); assert.ok(!/\$|\d/.test(v.titulo + v.detalle));
  }
  assert.equal(armarVista({ estado: 'ok', datos: {}, hoy: '2026-12-28' }).tipo, 'mensaje');
  assert.equal(armarVista({ estado: 'ok', datos: { ...DATOS, barberos: null }, hoy: '2026-12-28' }).barberos, null);
});

test('rows fit the size, and the barbers left out are counted', () => {
  const muchos = Array.from({ length: 8 }, (_, i) => ({ nombre: 'B' + i, texto: 'Libre', tono: 'libre' }));
  assert.equal(filasVisibles(muchos, 8).length, 8);
  const f = filasVisibles(muchos, 4); assert.equal(f.length, 4); assert.equal(f[3].nombre, '+5');
  assert.deepEqual(filasVisibles(muchos, 0), []);
  assert.ok(medidas({ width: 330, height: 260 }).filas >= 4); assert.equal(medidas({ width: 330, height: 150 }).lado, true);
  assert.ok(medidas({ width: 330, height: 260, escala: 2 }).escala <= 1.3);
  assert.ok(medidas({ width: 330, height: 260, escala: 1.3, barberos: 4 }).filas >= 4, 'large text keeps the four barbers');
});

function montar(red) {
  const s = {}, pedidos = [];
  const f = async (u, o = {}) => { pedidos.push({ u, ...o }); return red(u, o); };
  const srv = crearServicioWidget({ store: { getItemAsync: async (k) => s[k] ?? null, setItemAsync: async (k, v) => { s[k] = v; }, deleteItemAsync: async (k) => { delete s[k]; } },
    fetch: f, fetchConSesion: f, apiUrl: 'https://api.prueba' });
  return { s, srv, pedidos };
}
const R = (status, j) => async () => ({ status, ok: status < 300, json: async () => j });

test('a removed or expired phone forgets the token and the data', async () => {
  let red = R(201, { ok: true, token: 'wgt_a' });
  const m = montar((...a) => red(...a));
  assert.deepEqual(await m.srv.activar('Pixel'), { ok: true });
  red = R(200, DATOS); assert.equal((await m.srv.obtener()).estado, 'ok');
  assert.equal(m.pedidos.at(-1).headers.Authorization, 'Bearer wgt_a');
  red = R(500, {}); assert.deepEqual(await m.srv.obtener(), { estado: 'sin_conexion', datos: DATOS });
  red = R(401, {}); assert.equal((await m.srv.obtener()).estado, 'sin_activar'); assert.deepEqual(m.s, {});
});

test('switched off in Administración: the data goes, the token waits', async () => {
  let red = R(200, DATOS);
  const m = montar((...a) => red(...a)); m.s.bp_widget_token = 'wgt_a';
  await m.srv.obtener(); red = R(403, { ok: false, error: 'widget_apagado' });
  assert.equal((await m.srv.obtener()).estado, 'apagado'); assert.deepEqual(Object.keys(m.s), ['bp_widget_token']);
});

test('"Quitar" works with no network', async () => {
  const m = montar(async () => { throw new Error('sin red'); }); m.s.bp_widget_token = 'wgt_a'; m.s.bp_widget_ultimo = '{}';
  await m.srv.quitar(); assert.deepEqual(m.s, {});
});

test('OTA safety: the native library is only loaded behind the check that this build has it', () => {
  const raiz = new URL('..', import.meta.url);
  const leer = (p) => fs.readFileSync(new URL(p, raiz), 'utf8');
  const usos = [];
  (function ver(dir) {
    for (const f of fs.readdirSync(new URL(dir, raiz), { withFileTypes: true })) {
      if (f.isDirectory()) ver(dir + f.name + '/');
      else if (/\.js$/.test(f.name) && /(from|require\()\s*['"]react-native-android-widget['"]/.test(leer(dir + f.name))) usos.push(dir + f.name);
    }
  })('src/');
  assert.deepEqual(usos, ['src/widget/index.js']);
  assert.ok(!/react-native-android-widget/.test(leer('App.js')));
  const s = leer('src/widget/index.js');
  assert.ok(!/from 'react-native-android-widget'/.test(s));
  assert.ok(s.indexOf("TurboModuleRegistry.get('AndroidWidget')") < s.indexOf("require('react-native-android-widget')"));
});

test('app.json and the code name the same widget; it stays off the lock screen', () => {
  const app = JSON.parse(fs.readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
  const [, cfg] = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'react-native-android-widget');
  assert.match(fs.readFileSync(new URL('../src/widget/index.js', import.meta.url), 'utf8'), new RegExp(`NOMBRE_WIDGET = '${cfg.widgets[0].name}'`));
  assert.match(cfg.widgets[0].widgetCategory, /home_screen\|not_keyguard/);
});
