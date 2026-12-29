// Run: node --test tests/widget_avisos.test.js   (Node >= 22.7, ESM syntax auto-detected)
// The widget refreshes by itself: when this phone changes something, when the App is left, and when the server says something changed
// (also with the App closed). The real src/widget/index.js and src/services/api.js run here with fake phone parts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crearRitmo, esCambioDelLocal, esAvisoSilencioso, ESPERA_CAMBIO_MS } from '../src/widget/ritmo.js';
import { crearServicioWidget } from '../src/widget/servicio.js';
import { armarVista } from '../src/widget/vista.js';

const leerArchivo = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const paso = () => new Promise((r) => setImmediate(r));

// Runs one source file with its imports taken from `mods`, and returns what it exports.
function cargar(archivo, mods, extra = {}) {
  const de = (m) => { assert.ok(m in mods, archivo + ' imports ' + m); return `mods[${JSON.stringify(m)}]`; };
  const nombres = [];
  const js = leerArchivo(archivo)
    .replace(/^import \* as (\w+) from '([^']+)';/gm, (_, n, m) => `const ${n} = ${de(m)};`)
    .replace(/^import \{([^}]+)\} from '([^']+)';/gm, (_, n, m) => `const {${n}} = ${de(m)};`)
    .replace(/^import (\w+) from '([^']+)';/gm, (_, n, m) => `const ${n} = ${de(m)}.default;`)
    .replace(/^export (?=(?:async )?(?:const|function) )/gm, '');
  leerArchivo(archivo).replace(/^export (?:async )?(?:const|function) (\w+)/gm, (_, n) => nombres.push(n));
  return new Function('mods', ...Object.keys(extra), `${js}\nreturn { ${nombres.join(', ')} };`)(mods, ...Object.values(extra));
}

const DATOS = (cortes) => ({ ok: true, local: 'Local de prueba', fecha: '2026-12-29', hora: '14:32', cortes, productos: 0, facturado: cortes * 10000, facturado_txt: '$' + cortes * 10 + '.000', barberos: [] });

// A phone. widget: the APK has the widget. avisos: the APK can also run in the background. os: 'android' | 'ios'.
function telefono({ os = 'android', widget = true, avisos = true, puesto = true, guardado = { bp_widget_token: 'wgt_a', bp_auth_token: 'sesion' } } = {}) {
  const t = { store: { ...guardado }, dibujos: [], pedidos: [], tareas: {}, registradas: [], cargadas: [], cortes: 1, red: true, reloj: [], servidor: null };
  const fetchFalso = async (url, o = {}) => {
    t.pedidos.push({ ruta: url.replace('https://api.prueba', ''), metodo: o.method || 'GET', auth: (o.headers || {}).Authorization, body: o.body, ...((o.headers || {})['User-Agent'] ? { ua: o.headers['User-Agent'] } : {}) });
    if (!t.red) throw new Error('sin red');
    if (t.servidor) return t.servidor(url, o);
    return { ok: true, status: 200, json: async () => (url.endsWith('/widget/hoy') ? DATOS(t.cortes) : { ok: true }) };
  };
  const lib = {
    registerWidgetTaskHandler: (h) => { t.manejador = h; },
    getWidgetInfo: async () => (puesto ? [{ widgetId: 7 }] : []),
    requestWidgetUpdate: async ({ renderWidget }) => { t.dibujos.push(renderWidget({ widgetId: 7 })); },
  };
  const tm = { defineTask: (n, f) => { t.tareas[n] = f; } };
  const SecureStore = { getItemAsync: async (k) => t.store[k] ?? null, setItemAsync: async (k, v) => { t.store[k] = v; }, deleteItemAsync: async (k) => { delete t.store[k]; } };
  const constantes = { API_URL: 'https://api.prueba', hoy: () => '2026-12-29' };
  const programar = (fn, ms) => { t.reloj.push({ fn, ms }); return t.reloj.length; };
  const api = cargar('src/services/api.js', { 'expo-secure-store': SecureStore, '../constants': constantes, '../widget/ritmo': { esCambioDelLocal } }, { fetch: fetchFalso });
  t.api = api;
  t.w = cargar('src/widget/index.js', {
    'react-native': { Platform: { OS: os }, TurboModuleRegistry: { get: (n) => (widget && n === 'AndroidWidget' ? {} : null) } },
    expo: { requireOptionalNativeModule: (n) => (avisos && n === 'ExpoTaskManager' ? {} : null) },
    'expo-constants': { default: { expoConfig: { extra: { eas: { projectId: 'proyecto' } } } } },
    'expo-notifications': { registerTaskAsync: async (n) => { t.registradas.push(n); }, getExpoPushTokenAsync: async ({ projectId }) => { t.proyecto = projectId; return { data: 'ExponentPushToken[abcdefghij]' }; } },
    'expo-secure-store': SecureStore, '../constants': constantes, '../services/api': api,
    './servicio': { crearServicioWidget }, './vista': { armarVista },
    './dibujo': { dibujarWidget: (_, vista) => vista, ACCION_ACTUALIZAR: 'ACTUALIZAR' },
    './ritmo': { crearRitmo: (o) => crearRitmo({ ...o, programar }) },
  }, {
    fetch: (...a) => fetchFalso(...a).then((r) => (t.fondo ? new Promise(() => {}) : r)),   // React Native's: in the background the request goes out and its answer never comes
    require: (m) => { if (m === 'expo/fetch') { if (t.sinExpoFetch) throw new Error('sin expo/fetch'); return { fetch: (...a) => { const r = fetchFalso(...a); return t.colgar ? new Promise(() => {}) : r; } }; } t.cargadas.push(m); if (m === 'react-native-android-widget' && widget) return lib; if (m === 'expo-task-manager' && avisos) return tm; throw new Error('sin parte nativa: ' + m); },
  });
  t.lecturas = () => t.pedidos.filter((p) => p.ruta === '/api/v2/widget/hoy').length;
  t.vence = async () => { for (const x of t.reloj.splice(0)) x.fn(); for (let i = 0; i < 20; i++) await paso(); };
  return t;
}

test('the server says something changed: with the App closed the widget reads and draws the new figures', async () => {
  const t = telefono();
  t.w.registrarWidget();                       // all that runs when Android wakes the App up in the background: no screen, no login
  assert.deepEqual(Object.keys(t.tareas), ['bp-widget-aviso']);
  t.cortes = 9;
  await t.tareas['bp-widget-aviso']({ data: { notification: null, data: { dataString: '{"tipo":"widget"}' } } });
  assert.equal(t.dibujos.length, 1); assert.equal(t.dibujos[0].cortes, '9'); assert.equal(t.dibujos[0].facturado, '$90.000');
  assert.equal(t.pedidos[0].auth, 'Bearer wgt_a', 'read with the widget token, not the session');
});

test('in the background React Native stops its timers and its fetch never answers: notices, leaving the App and a stuck read all still draw', async () => {
  // The real library, with a timer that never fires: this is what happened on the phone on Dec 29.
  const js = leerArchivo('node_modules/whatwg-fetch/fetch.js').replace(/^export (?=(?:async )?(?:const|function|var|let) )/gm, '');
  class XHR { open() {} setRequestHeader() {} getAllResponseHeaders() { return ''; } send() { this.status = 200; this.response = '{}'; XHR.enviadas = (XHR.enviadas || 0) + 1; queueMicrotask(() => this.onload()); } }
  const g = { XMLHttpRequest: XHR, Headers: undefined };
  const deReact = new Function('self', 'globalThis', 'XMLHttpRequest', 'setTimeout', js + '\nreturn fetch;')(g, g, XHR, () => 0);
  let llego = false; deReact('https://api.prueba/x').then(() => { llego = true; });
  for (let i = 0; i < 50; i++) await paso();
  assert.equal(XHR.enviadas, 1); assert.equal(llego, false, 'the server was asked and the answer never reached the App');

  const t = telefono(); t.w.registrarWidget(); t.fondo = true;
  const aviso = t.tareas['bp-widget-aviso'];
  for (const n of [5, 6, 7]) { t.cortes = n; await aviso({}); assert.equal(t.dibujos.at(-1).cortes, String(n)); }
  assert.equal(t.lecturas(), 3);
  assert.match(leerArchivo('src/widget/index.js'), /await lib\.requestWidgetUpdate\([^\n]+\n\s+await lib\.getWidgetInfo\(NOMBRE_WIDGET\);/);

  const u = telefono(); u.w.registrarWidget(); u.fondo = true; u.cortes = 4;
  await u.w.alSalirDeLaApp(); assert.equal(u.dibujos.at(-1).cortes, '4', 'leaving the App');

  let ahora = 0, n = 0; const abiertas = [];
  const r = crearRitmo({ ahora: () => ahora, programar: () => 1, leer: () => { n++; return new Promise((ok) => abiertas.push(ok)); } });
  r.ya(); ahora = 5000; r.ya(); assert.equal(n, 1, 'still waiting for the first');
  ahora = 16000; const segunda = r.ya(); assert.equal(n, 2, 'the first one is stuck: a new notice reads anyway');
  abiertas[0](); for (let i = 0; i < 5; i++) await paso();
  assert.equal(n, 2, 'the old one, answered late, starts nothing'); r.ya(); assert.equal(n, 2, 'and does not free the new one');
  abiertas[1](); for (let i = 0; i < 5; i++) await paso(); assert.equal(n, 3); abiertas[2](); await segunda;
});

test('the arrow: a tap reads and draws even with an old read stuck, in the background, and in a build without Expo\'s fetch', async () => {
  const tocar = async (t) => { const v = []; await t.manejador({ widgetInfo: { widgetId: 7 }, widgetAction: 'WIDGET_CLICK', clickAction: 'ACTUALIZAR', renderWidget: (x) => v.push(x) }); return v; };
  const t = telefono({ guardado: { bp_widget_token: 'wgt_a', bp_widget_ultimo: JSON.stringify(DATOS(1)) } }); t.w.registrarWidget(); t.fondo = true;
  t.colgar = true; t.w.alSalirDeLaApp(); for (let i = 0; i < 20; i++) await paso();   // leaving the App left a read open for ever
  assert.equal(t.lecturas(), 1); assert.equal(t.dibujos.length, 0);
  t.colgar = false; t.cortes = 8;
  const v = await tocar(t);
  assert.deepEqual(v.map((x) => [x.cortes, x.momento]), [['1', 'Actualizando…'], ['8', 'Hoy 14:32']]);
  assert.deepEqual(t.pedidos.map((p) => p.ua), ['okhttp widget/salir 0-0', 'okhttp widget/toque 1-0'], 'the log tells who asked, and that the first one was never drawn');
  assert.ok(!t.pedidos.some((p) => /sesion|wgt_/.test(p.ua)));
  t.cortes = 9; assert.equal((await tocar(t)).at(-1).cortes, '9', 'and again');
  const s = telefono(); s.sinExpoFetch = true; s.w.registrarWidget(); s.cortes = 3;
  assert.equal((await tocar(s)).at(-1).cortes, '3');
  const viejo = telefono({ avisos: false }); viejo.w.registrarWidget(); viejo.fondo = true; viejo.cortes = 6;   // the APK of Dec 28 with this same update
  assert.equal((await tocar(viejo)).at(-1).cortes, '6'); await viejo.w.alSalirDeLaApp(); assert.equal(viejo.dibujos.at(-1).cortes, '6');
});

test('several notices at once end in the newest figures, with no pile of requests', async () => {
  const t = telefono(); t.w.registrarWidget();
  const f = t.tareas['bp-widget-aviso'];
  await Promise.all([f({}), f({}), f({}), f({}), f({})]);
  assert.equal(t.lecturas(), 2); assert.equal(t.dibujos.length, 2);
});

test('no network when the notice comes: the last figures stay, marked, and nothing fails', async () => {
  const t = telefono(); t.w.registrarWidget();
  await t.tareas['bp-widget-aviso']({}); t.red = false;
  await t.tareas['bp-widget-aviso']({});
  assert.match(t.dibujos.at(-1).momento, /^Sin conexión/); assert.equal(t.dibujos.at(-1).cortes, '1');
});

test('a charge made on this phone refreshes its widget a moment later, once, and the charge never waits for it', async () => {
  const t = telefono(); t.w.registrarWidget();
  const r = await t.api.fetchAutenticado('/api/v2/sillas/cobrar', { method: 'POST', body: '{}' });
  assert.equal(r.ok, true); assert.equal(t.lecturas(), 0, 'the charge is answered before the widget does anything');
  await t.api.api.post('/api/v2/sillas/angel/disponibilidad', { available: false });
  await t.api.fetchAutenticado('/queue/control/checkin', { method: 'POST' });
  assert.deepEqual(t.reloj.map((x) => x.ms), [ESPERA_CAMBIO_MS]);
  t.cortes = 2; await t.vence();
  assert.equal(t.lecturas(), 1); assert.equal(t.dibujos.at(-1).cortes, '2');
});

test('the widget broken or offline never changes the answer of a charge', async () => {
  const t = telefono(); t.w.registrarWidget();
  t.api.onCambioLocal(() => { throw new Error('widget roto'); });
  assert.equal((await t.api.fetchAutenticado('/registros', { method: 'POST' })).ok, true);
  assert.deepEqual(await t.api.api.post('/registros', {}), { ok: true });
  t.red = false; await t.vence();
  await assert.rejects(t.api.fetchAutenticado('/registros', { method: 'POST' }), /sin red/);   // same error as always
});

test('a refused charge, and calls that change nothing on the widget, refresh nothing', async () => {
  const t = telefono(); t.w.registrarWidget();
  t.servidor = async () => ({ ok: false, status: 409, json: async () => ({ error: 'x' }) });
  assert.equal((await t.api.fetchAutenticado('/api/v2/sillas/cobrar', { method: 'POST' })).status, 409);
  await assert.rejects(t.api.api.post('/registros', {}));
  t.servidor = null;
  await t.api.fetchAutenticado('/queue/control'); await t.api.fetchAutenticado('/push/token', { method: 'POST' });
  assert.equal(t.reloj.length, 0);
  for (const [r, m, si] of [['/queue/9/status', 'PUT', true], ['/registros', 'POST', true], ['/registros/1', 'DELETE', true], ['/api/v2/asistencia/marcar', 'POST', true], ['/queue?barber=1', 'POST', true],
    ['/queue/control', undefined, false], ['/queuexyz', 'POST', false], ['/api/v2/widget/token', 'POST', false], ['/comprobantes', 'POST', false], ['/api/v2/auth/login', 'POST', false]]) assert.equal(esCambioDelLocal(r, m), si, r);
});

test('leaving the App leaves the widget as the screen was; coming and going does not repeat it', async () => {
  let ahora = 0, n = 0; const programados = [];
  const r = crearRitmo({ leer: async () => { n++; }, ahora: () => ahora, programar: (f) => programados.push(f) });
  await r.entrar(); assert.equal(n, 1);
  ahora = 2000; await r.salir(); assert.equal(n, 1, 'just read');
  ahora = 3000; r.cambio(); await r.salir(); assert.equal(n, 2, 'a change is waiting: read now, timers stop in the background');
  ahora = 30000; await r.entrar(); assert.equal(n, 2); await r.salir(); assert.equal(n, 3);
  ahora = 95000; await r.entrar(); assert.equal(n, 4);
});

test('where to wake the phone up: sent with the admin session and the widget token, only where the widget is active', async () => {
  const t = telefono();
  assert.equal(await t.w.registrarAvisos(), true);
  assert.deepEqual(t.registradas, ['bp-widget-aviso']); assert.equal(t.proyecto, 'proyecto');
  assert.deepEqual(t.pedidos, [{ ruta: '/api/v2/widget/aviso', metodo: 'POST', auth: 'Bearer sesion', body: JSON.stringify({ widget_token: 'wgt_a', push_token: 'ExponentPushToken[abcdefghij]' }) }]);
  const sin = telefono({ guardado: { bp_auth_token: 'sesion' } });
  assert.equal(await sin.w.registrarAvisos(), false); assert.equal(sin.pedidos.length, 0);
  const caido = telefono(); caido.red = false; assert.equal(await caido.w.registrarAvisos(), false);
});

test('a server without the notices yet: the App works the same, tries again on coming back, and stops once accepted', async () => {
  const t = telefono(); t.w.registrarWidget();
  const viejo = async (url) => (url.endsWith('/widget/aviso') ? { ok: false, status: 404, json: async () => { throw new Error('html'); } }
    : { ok: true, status: 200, json: async () => (url.endsWith('/widget/hoy') ? DATOS(t.cortes) : { ok: true }) });
  let expirada = 0; t.api.onSesionExpirada(() => expirada++);
  t.servidor = viejo;
  assert.equal(await t.w.registrarAvisos(), false); assert.equal(expirada, 0, 'the session is untouched');
  assert.equal((await t.api.fetchAutenticado('/registros', { method: 'POST' })).ok, true); t.cortes = 3; await t.vence();
  assert.equal(t.dibujos.at(-1).cortes, '3', 'its own changes refresh the widget with the old server too');
  t.servidor = null;
  const avisos = () => t.pedidos.filter((p) => p.ruta === '/api/v2/widget/aviso').length;
  assert.equal(await t.w.registrarAvisos(), true); assert.equal(await t.w.registrarAvisos(), true); assert.equal(avisos(), 2);
  t.store.bp_widget_token = 'wgt_b';           // taken off and turned on again: a new widget, told again
  assert.equal(await t.w.registrarAvisos(), true); assert.equal(avisos(), 3);
  assert.match(leerArchivo('App.js'), /if \(usuario\?\.rol !== 'admin'\) return;\s+registrarAvisos\(\);\s+[^\n]*e === 'active'\) registrarAvisos\(\)/);
});

test('OTA safety: phones without the new part keep working as today, and never load it', async () => {
  const viejo = telefono({ avisos: false });    // the APK of Dec 28
  viejo.w.registrarWidget();
  assert.deepEqual(viejo.tareas, {}); assert.equal(viejo.w.hayAvisos(), false); assert.equal(await viejo.w.registrarAvisos(), false);
  assert.ok(!viejo.cargadas.includes('expo-task-manager')); assert.equal(typeof viejo.manejador, 'function');
  await viejo.api.fetchAutenticado('/registros', { method: 'POST' }); await viejo.vence(); assert.equal(viejo.dibujos.length, 1, 'its own changes do refresh it');
  for (const x of [telefono({ os: 'ios' }), telefono({ widget: false })]) {
    x.w.registrarWidget(); await x.w.actualizarWidget(); await x.w.alSalirDeLaApp(); await x.w.registrarAvisos();
    await x.api.fetchAutenticado('/registros', { method: 'POST' }); await x.vence();
    assert.deepEqual([x.cargadas, x.dibujos, x.tareas, x.lecturas()], [[], [], {}, 0]);
  }
  const usos = ['App.js', 'src/widget/index.js', 'src/components/TarjetaWidget.js'].filter((f) => /from 'expo-task-manager'/.test(leerArchivo(f)));
  assert.deepEqual(usos, []);
});

test('no widget on the home screen: a notice reads nothing', async () => {
  const t = telefono({ puesto: false }); t.w.registrarWidget();
  await t.tareas['bp-widget-aviso']({}); assert.equal(t.pedidos.length, 0);
});

test('with the App open, the widget notice shows nothing; the real ones show as always', () => {
  assert.equal(esAvisoSilencioso({ title: null, body: null, data: { tipo: 'widget' } }), true);
  assert.equal(esAvisoSilencioso({ title: null, body: null, data: {} }), true);
  assert.equal(esAvisoSilencioso({ title: '✅ Servicio aprobado', body: 'Corte · $12.000', data: { tipo: 'aprobado' } }), false);
  assert.match(leerArchivo('App.js'), /const ver = !esAvisoSilencioso\(n\.request\.content\);[^\n]*\n\s+return \{ shouldShowAlert: ver, shouldPlaySound: ver, shouldSetBadge: false \};/);
});
