// Run: node --test tests/navegacion.test.js. Nothing of the App may get lost or hidden behind a tab: what each role has, how it goes back, and that every
// screen named in src/navegacion.js is really drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NAV, APAGADAS, mapa, pantallaDe, pestanaDe, atras } from '../src/navegacion.js';

const leer = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = leer('App.js'), admin = leer('src/screens/AdminScreen.js'), barra = leer('src/components/BarraAbajo.js');

test('what is on today: the barber has Ganancias, Evaluación and Perfil; the admin has five tabs and no loose sale', () => {
  const ids = (rol) => mapa(rol).tabs.map((t) => t.id);
  assert.deepEqual(ids('barbero'), ['ganancias', 'evaluacion', 'perfil']);
  assert.deepEqual(ids('admin'), ['local', 'agenda', 'recibir', 'horario', 'mas']);
  assert.equal('registrar' in mapa('admin').dentro, false);
  assert.match(admin, /nav\.dentro\.registrar && <Opcion/, 'its row in Más goes with it');
  for (const [rol, l] of Object.entries(APAGADAS)) for (const id of l) assert.ok(NAV[rol].tabs.some((t) => t.id === id) || NAV[rol].dentro[id], 'switched off, not deleted: ' + id);
});

test('a screen that is off cannot be opened by any way; switching it on brings it back in its place', () => {
  const b = mapa('barbero'), a = mapa('admin');
  assert.equal(pantallaDe(b, 'ahora'), 'ganancias'); assert.equal(pantallaDe(b, 'registrar'), 'ganancias'); assert.equal(pantallaDe(a, 'registrar'), 'local');
  assert.deepEqual(mapa('barbero', []).tabs, NAV.barbero.tabs); assert.deepEqual(mapa('admin', []).dentro, NAV.admin.dentro);
  assert.deepEqual(Object.keys(mapa('barbero', ['perfil']).dentro), ['tendencias'], 'an inner screen goes with its tab');
});

test('the barber keeps today\'s appointments, to read, in his first tab', () => {
  assert.match(leer('src/screens/GananciasScreen.js'), /periodo === 'hoy' && <CitasDeHoy/);
  assert.equal(/api\.post|updateStatus|TouchableOpacity/.test(leer('src/components/CitasDeHoy.js')), false);
});

test('five tabs for each role when everything is on, with full names', () => {
  for (const rol of ['barbero', 'admin']) {
    assert.equal(NAV[rol].tabs.length, 5, rol);
    for (const t of NAV[rol].tabs) { assert.equal(/\./.test(t.label), false, t.label); assert.ok(t.label.length <= 10 && t.icon, t.label); }
  }
  assert.equal(/ScrollView/.test(barra), false, 'the bar does not scroll: every tab is in view');
});

test('ids are not repeated, and every inner screen belongs to a tab of the same role', () => {
  for (const rol of ['barbero', 'admin']) {
    const tabs = NAV[rol].tabs.map((t) => t.id), dentro = Object.keys(NAV[rol].dentro);
    assert.equal(new Set([...tabs, ...dentro]).size, tabs.length + dentro.length);
    for (const d of dentro) { assert.ok(tabs.includes(NAV[rol].dentro[d].padre), d); assert.ok(NAV[rol].dentro[d].titulo, d); }
  }
});

test('every screen of the map is drawn, and every inner one has something that opens it', () => {
  for (const id of ['ahora', 'tendencias', 'registrar', 'evaluacion', 'perfil', 'productos', 'pin']) assert.match(app, new RegExp("case '" + id + "':"), id);
  assert.match(app, /default:\s+return <GananciasScreen/, 'ganancias');
  for (const id of Object.keys(NAV.barbero.dentro)) assert.ok(app.includes(`setDestino('${id}')`), id);
  for (const id of ['local', 'resumen', 'agenda', 'recibir', 'horario', 'corregir', 'registrar', 'huellas', 'consumibles', 'widget']) assert.ok(admin.includes(`pantalla === '${id}'`), id);
  assert.match(admin, /renderMas\(\)\s*\)\}/, 'mas');
  for (const id of Object.keys(NAV.admin.dentro)) assert.ok(admin.includes(`onIr('${id}')`), id);
});

test('what the old tabs held is still in the App', () => {
  const ganancias = leer('src/screens/GananciasScreen.js'), ahora = leer('src/screens/ColaScreen.js'), perfil = leer('src/screens/ConfigScreen.js');
  for (const x of ['MetaBanner', 'CalendarioModal', 'DesgloseServicio', 'Por forma de pago', 'Servicios más pedidos', 'ticket prom.', 'propinas', 'horaPunta', 'Upselling', 'onVerTendencias', "'todo'"]) assert.ok(ganancias.includes(x), x);
  for (const x of ['PaymentSheet', 'Pasar a cola', 'Iniciar servicio', 'disponible', 'onVerGanancias']) assert.ok(ahora.includes(x), x);
  for (const x of ['preguntarSalir', 'onPin', 'onProductos']) assert.ok(perfil.includes(x), x);
  for (const x of ['TarjetaWidget', 'Huellas', 'HorarioAdmin', 'renderCobroSheet', 'renderSinCobroSheet', 'Hoy por barbero', 'preguntarSalir']) assert.ok(admin.includes(x), x);
});

test('a barber sees his picture and cannot choose it: only the administrator sets it, in the panel', () => {
  const app = leer('App.js');
  assert.equal(fs.existsSync(new URL('../src/screens/AvatarScreen.js', import.meta.url)), false);
  for (const f of ['App.js', 'src/screens/ConfigScreen.js', 'src/screens/LoginScreen.js']) assert.equal(/AvatarScreen|onAvatar|setShowAvatar|setItemAsync\([^)]*avatar/i.test(leer(f)), false, f);
  assert.ok(app.includes("'/avatar'") && app.includes('avatarImage') && app.includes('avatarEmoji || usuario.letra'), 'the one he has is still shown');
});

test('an unknown or old destination opens the first tab', () => {
  const b = mapa('barbero'), a = mapa('admin');
  assert.equal(pantallaDe(b, null), 'ganancias');
  assert.equal(pantallaDe(b, 'agenda'), 'ganancias', 'the notice of an arrival or an appointment: a barber has no Agenda tab');
  assert.equal(pantallaDe(a, 'agenda'), 'agenda');
  assert.equal(pantallaDe(a, 'ganancias'), 'local', 'a barber screen is never opened in the admin view');
  assert.equal(pantallaDe(b, 'huellas'), 'ganancias', 'an admin screen is never opened in the barber view');
  assert.equal(pantallaDe(b, 'constructor'), 'ganancias');
});

test('Android back: inner screen → its tab → first tab → out of the App; never a loop', () => {
  const m = mapa('barbero');
  assert.equal(atras(m, 'pin'), 'perfil'); assert.equal(atras(m, 'perfil'), 'ganancias'); assert.equal(atras(m, 'ganancias'), null);
  assert.equal(atras(mapa('admin'), 'corregir'), 'horario');
  for (const x of [m, mapa('admin'), mapa('barbero', []), mapa('admin', [])]) for (const id of [...x.tabs.map((t) => t.id), ...Object.keys(x.dentro)]) {
    let y = id, pasos = 0;
    while (y) { y = atras(x, y); pasos++; }
    assert.ok(pasos <= 3, id);
    assert.ok(x.tabs.some((t) => t.id === pestanaDe(x, id)), id + ' lights up a tab');
  }
});

test('the bar leaves room for the phone\'s own bar or line, and its buttons are at least 48 high', () => {
  assert.match(barra, /<SafeAreaView edges=\{\['bottom'\]\}/);
  assert.match(barra, /minHeight: 58/);
  assert.match(barra, /minWidth: 48/);
});

test('reception, chair and close are complete for the admin: receive, start who waits, charge', () => {
  assert.match(admin, /\/queue\/control\/checkin/); assert.match(admin, /texto="Ver las sillas" onPress=\{\(\) => onIr\('local'\)\}/);
  const iniciar = admin.slice(admin.indexOf('const iniciarSiguiente'), admin.indexOf("api.updateStatus(entry.queue_id, 'IN_SERVICE')"));
  assert.match(iniciar, /\/queue\/control[\s\S]*b\.enServicio[\s\S]*throw/, 'asks the server again before starting: never two clients in one chair');
  assert.match(admin, /const puede = !enServicio\[b\.bid\] && b\.state !== 'cortando' && b\.status === 'en_turno'/);
  assert.match(admin, /renderCobroSheet\(\)/);
});

test('the admin tab where clients are received is called Recepción', () => {
  assert.deepEqual(mapa('admin').tabs.map((x) => x.label), ['Local', 'Agenda', 'Recepción', 'Horario', 'Más']);
});
