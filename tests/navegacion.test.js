// Run: node --test tests/navegacion.test.js. Nothing of the App may get lost or hidden behind a tab: what each role has, how it goes back, and that every
// screen named in src/navegacion.js is really drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NAV, pantallaDe, pestanaDe, atras } from '../src/navegacion.js';

const leer = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = leer('App.js'), admin = leer('src/screens/AdminScreen.js'), barra = leer('src/components/BarraAbajo.js');

test('five tabs for each role, with full names', () => {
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
  for (const id of ['ganancias', 'tendencias', 'registrar', 'evaluacion', 'perfil', 'pin']) assert.match(app, new RegExp("case '" + id + "':"), id);
  assert.match(app, /default:\s+return <ColaScreen/, 'ahora');
  for (const id of Object.keys(NAV.barbero.dentro)) assert.ok(app.includes(`setDestino('${id}')`), id);
  for (const id of ['local', 'resumen', 'agenda', 'recibir', 'horario', 'corregir', 'registrar', 'huellas', 'widget']) assert.ok(admin.includes(`pantalla === '${id}'`), id);
  assert.match(admin, /renderMas\(\)\s*\)\}/, 'mas');
  for (const id of Object.keys(NAV.admin.dentro)) assert.ok(admin.includes(`onIr('${id}')`), id);
});

test('what the old tabs held is still in the App', () => {
  const ganancias = leer('src/screens/GananciasScreen.js'), ahora = leer('src/screens/ColaScreen.js'), perfil = leer('src/screens/ConfigScreen.js');
  for (const x of ['MetaBanner', 'CalendarioModal', 'DesgloseServicio', 'Por forma de pago', 'Servicios más pedidos', 'ticket prom.', 'propinas', 'horaPunta', 'Upselling', 'onVerTendencias', "'todo'"]) assert.ok(ganancias.includes(x), x);
  for (const x of ['PaymentSheet', 'Pasar a cola', 'Iniciar servicio', 'disponible', 'onVerGanancias']) assert.ok(ahora.includes(x), x);
  for (const x of ['SelectorTema', 'preguntarSalir', 'onAvatar', 'onPin']) assert.ok(perfil.includes(x), x);
  for (const x of ['SelectorTema', 'TarjetaWidget', 'Huellas', 'HorarioAdmin', 'renderCobroSheet', 'renderSinCobroSheet', 'Hoy por barbero', 'preguntarSalir']) assert.ok(admin.includes(x), x);
});

test('an unknown or old destination opens the first tab', () => {
  assert.equal(pantallaDe('barbero', null), 'ahora');
  assert.equal(pantallaDe('barbero', 'agenda'), 'ahora', 'the new appointment notice: a barber has no Agenda tab');
  assert.equal(pantallaDe('admin', 'agenda'), 'agenda');
  assert.equal(pantallaDe('admin', 'ganancias'), 'local', 'a barber screen is never opened in the admin view');
  assert.equal(pantallaDe('barbero', 'huellas'), 'ahora', 'an admin screen is never opened in the barber view');
  assert.equal(pantallaDe('barbero', 'constructor'), 'ahora');
});

test('Android back: inner screen → its tab → first tab → out of the App; never a loop', () => {
  assert.equal(atras('barbero', 'pin'), 'perfil');
  assert.equal(atras('barbero', 'perfil'), 'ahora');
  assert.equal(atras('barbero', 'ahora'), null);
  assert.equal(atras('admin', 'corregir'), 'horario');
  for (const rol of ['barbero', 'admin']) for (const id of [...NAV[rol].tabs.map((t) => t.id), ...Object.keys(NAV[rol].dentro)]) {
    let x = id, pasos = 0;
    while (x) { x = atras(rol, x); pasos++; }
    assert.ok(pasos <= 3, id);
    assert.ok(NAV[rol].tabs.some((t) => t.id === pestanaDe(rol, id)), id + ' lights up a tab');
  }
});

test('the bar leaves room for the phone\'s own bar or line, and its buttons are at least 48 high', () => {
  assert.match(barra, /<SafeAreaView edges=\{\['bottom'\]\}/);
  assert.match(barra, /minHeight: 58/);
  assert.match(barra, /minWidth: 48/);
});
