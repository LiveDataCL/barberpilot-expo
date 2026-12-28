// Run: node --test tests/piezas.test.js. The 3D pieces: every one exists and is light, each thing gets the right one, and the list of services finds and shows everything.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { piezaServicio, piezaPago, piezaSilla, filtrarServicios } from '../src/piezas.js';

const leer = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const pieza = leer('src/components/Pieza.js'), admin = leer('src/screens/AdminScreen.js'), lista = leer('src/components/ListaServicios.js');
const existe = (n) => pieza.includes(`3d/${n}.png`) && fs.existsSync(new URL(`../assets/3d/${n}.png`, import.meta.url));

test('every picture is a PNG in the project, all are used by name, and together they stay under 250 KB', () => {
  const archivos = fs.readdirSync(new URL('../assets/3d/', import.meta.url));
  let total = 0;
  for (const a of archivos) { assert.match(a, /\.png$/); assert.ok(pieza.includes(`3d/${a}`), a); total += fs.statSync(new URL('../assets/3d/' + a, import.meta.url)).size; }
  assert.equal((pieza.match(/require\(/g) || []).length, archivos.length);
  assert.ok(total < 250 * 1024, total + ' bytes');
});

test('services by the words of their name; an unknown one still gets a piece', () => {
  for (const [n, p] of [['Corte clásico', 'tijeras'], ['Barba', 'brocha'], ['Corte + Barba', 'combo'], ['Corte + Perfilado de barba', 'combo'], ['Perfilado de corte', 'maquina'],
    ['Perfilado de cejas', 'pinza'], ['Corte + Cejas', 'tijeras'], ['Barba + Cejas', 'brocha'], ['Perfilado de barba', 'navaja'], ['Matizado canas de cabello', 'tinte'], ['Especial…', 'poste'], ['', 'poste'], [null, 'poste']]) {
    assert.equal(piezaServicio(n), p, String(n)); assert.ok(existe(p), p);
  }
});

test('payment methods and chair states, also the ones not known yet', () => {
  assert.deepEqual(['efectivo', 'debito', 'transferencia', 'otro'].map(piezaPago), ['billetes', 'tarjeta', 'celular', 'tarjeta']);
  assert.deepEqual(['cortando', 'espera', 'siguiente', 'disponible', 'ausente', undefined].map(piezaSilla), ['silla-oro', 'silla-azul', 'silla-verde', 'silla-verde', 'silla-gris', 'silla-gris']);
  for (const p of ['billetes', 'tarjeta', 'celular', 'silla-oro', 'silla-azul', 'silla-verde', 'silla-gris', 'visto', 'reloj', 'trofeo', 'calendario']) assert.ok(existe(p), p);
});

test('the search minds no accents, capitals or order, and never changes the services', () => {
  const S = [{ id: '1', nom: 'Corte clásico' }, { id: '2', nom: 'Corte + Barba' }, { id: 'custom', nom: 'Especial…' }];
  assert.equal(filtrarServicios(S, '  '), S);
  assert.deepEqual(filtrarServicios(S, 'CLASICO').map((x) => x.id), ['1']);
  assert.deepEqual(filtrarServicios(S, 'barba cor')[0], S[1]);
  assert.deepEqual(filtrarServicios(S, 'personalizado').map((x) => x.id), ['custom']);
  assert.deepEqual(filtrarServicios(S, 'zzz'), []);
});

test('the admin chooses a service from the list everywhere, no dragged cards; the name sent is the catalogue one', () => {
  assert.equal((admin.match(/<ListaServicios /g) || []).length, 2);
  assert.equal(/<ScrollView horizontal/.test(admin), false);
  assert.match(admin, /onElegir=\{\(sv\) => setRecSvcNom\(sv\.nom\)\}/);
  assert.match(admin, /onElegir=\{\(sv\) => setRegSid\(sv\.id\)\} personalizado/);
  assert.match(lista, /fmt\(x\.precio\)/); assert.match(lista, /accessibilityState=\{\{ selected: on \}\}/);
});

test('a charge that went well is said in the same sheet, and that sheet cannot charge again', () => {
  assert.match(admin, /if \(!cobro \|\| cobroBusy \|\| cobro\.hecho\) return;/);
  assert.match(admin, /setCobro\(\{ barbero, entry, hecho: est\.resumen \}\)/);
});
