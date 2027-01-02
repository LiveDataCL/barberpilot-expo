// Run: node --test tests/local.test.js. No shop is named in the App's code: its name and place come from the server or from the last copy, and every text
// reads well without them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { leerLocal, siglas, lineaLocal, mensajeGracias, horasAbiertas, horasDelGrafico } from '../src/services/local.js';

const raiz = new URL('../', import.meta.url), leer = (f) => fs.readFileSync(new URL(f, raiz), 'utf8');

test('the texts of a shop', () => {
  const l = leerLocal({ nombre: ' Barbería Ñandú ', lugar: 'Pasaje 5', guardado: true });
  assert.deepEqual(l, { nombre: 'Barbería Ñandú', lugar: 'Pasaje 5', horas: null, logo: undefined });
  assert.equal(lineaLocal(l, 'acceso total'), 'Barbería Ñandú, acceso total'); assert.equal(lineaLocal(l), 'Barbería Ñandú');
  assert.equal(mensajeGracias('Ana', l), 'Gracias Ana por visitarnos en Barbería Ñandú ✂️ Si tienes un momento, te agradecemos una reseña en Google. ¡Hasta pronto!');
});

test('without the data nothing is invented', () => {
  for (const x of [null, undefined, false, {}, { nombre: '' }, { nombre: 5 }]) assert.equal(leerLocal(x), null);
  assert.deepEqual(leerLocal({ nombre: 'X' }), { nombre: 'X', lugar: null, horas: null, logo: undefined });
  assert.equal(lineaLocal(null, 'solo lectura'), 'Solo lectura'); assert.equal(lineaLocal(null), '');
  assert.match(mensajeGracias('Ana', null), /^Gracias Ana por visitarnos ✂️ /);
});

test('no shop is named in what the screens draw', () => {
  const archivos = ['App.js'];
  (function recorrer(d) { for (const f of fs.readdirSync(new URL(d, raiz), { withFileTypes: true })) f.isDirectory() ? recorrer(d + f.name + '/') : f.name.endsWith('.js') && archivos.push(d + f.name); })('src/');
  for (const f of archivos) {
    const sinComentarios = leer(f).replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').replace(/\s\/\/ .*$/gm, '');
    assert.doesNotMatch(sinComentarios, /Sal[oó]n Men|Sa[uú]l Fino|Santiago Centro|Local 222/i, f);
  }
  assert.equal(leer('App.js').split('lineaLocal(local').length - 1, 3); assert.match(leer('App.js'), /<ColaScreen[^>]+local=\{local\}/);
});

test('the hours of the charts are the ones the shop is open', () => {
  const sem = (o, c) => ({ 0: null, 1: { open: o, close: c }, 6: { open: '10:00', close: '15:00' } });
  assert.deepEqual(horasAbiertas(sem('10:00', '20:00')), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  assert.deepEqual(horasAbiertas(sem('08:30', '12:30')), [8, 9, 10, 11, 12, 13, 14]);
  assert.deepEqual(horasAbiertas(sem('12:00', '15:30')), [10, 11, 12, 13, 14, 15]);
  for (const h of [null, undefined, {}, { 0: null }]) assert.equal(horasAbiertas(h), null);
  assert.deepEqual(horasDelGrafico([10, 11], [9, 12]), [10, 11]); assert.deepEqual(horasDelGrafico(null, [9, 12]), [9, 10, 11, 12]); assert.deepEqual(horasDelGrafico(null, []), []);
  assert.deepEqual(leerLocal({ nombre: 'X', horas: [9] }).horas, [9]);
  assert.doesNotMatch(leer('src/screens/TendenciasScreen.js'), /length: 10 }|10:00/);
});

test('the logo is the shop\'s: its address, its initials when it has none, and no image of a shop in the code', () => {
  const ruta = '/marca/logo/' + 'a1'.repeat(12) + '.png', con = (logo) => leerLocal({ nombre: 'Beta & Hijos', logo });
  assert.equal(con(ruta).logo, ruta); assert.equal(con(null).logo, null);
  for (const x of [undefined, '', 'https://otro.test/x.png', '/marca/logo/../x.png', ruta + '?x', 5]) assert.equal(con(x).logo, undefined, String(x));
  assert.equal(leerLocal(JSON.parse(JSON.stringify(con(ruta)))).logo, ruta); assert.equal(leerLocal(JSON.parse(JSON.stringify(con(undefined)))).logo, undefined);
  assert.deepEqual([siglas(con(null)), siglas({ nombre: 'Ñandú' }), siglas(null)], ['BH', 'Ñ', '']);
  const login = leer('src/screens/LoginScreen.js'); assert.doesNotMatch(login, /data:image\/|LOGO_SM/); assert.match(login, /API_URL \+ local\.logo/); assert.match(leer('src/hooks/useLocal.js'), /j\.apariencia \? j\.apariencia\.logo : undefined/);
});
