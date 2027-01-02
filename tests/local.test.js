// Run: node --test tests/local.test.js. No shop is named in the App's code: its name and place come from the server or from the last copy, and every text
// reads well without them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { leerLocal, lineaLocal, mensajeGracias } from '../src/services/local.js';

const raiz = new URL('../', import.meta.url), leer = (f) => fs.readFileSync(new URL(f, raiz), 'utf8');

test('the texts of a shop', () => {
  const l = leerLocal({ nombre: ' Barbería Ñandú ', lugar: 'Pasaje 5', guardado: true });
  assert.deepEqual(l, { nombre: 'Barbería Ñandú', lugar: 'Pasaje 5' });
  assert.equal(lineaLocal(l, 'acceso total'), 'Barbería Ñandú, acceso total'); assert.equal(lineaLocal(l), 'Barbería Ñandú');
  assert.equal(mensajeGracias('Ana', l), 'Gracias Ana por visitarnos en Barbería Ñandú ✂️ Si tienes un momento, te agradecemos una reseña en Google. ¡Hasta pronto!');
});

test('without the data nothing is invented', () => {
  for (const x of [null, undefined, false, {}, { nombre: '' }, { nombre: 5 }]) assert.equal(leerLocal(x), null);
  assert.deepEqual(leerLocal({ nombre: 'X' }), { nombre: 'X', lugar: null });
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
