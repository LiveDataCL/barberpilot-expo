// Run: node --test tests/ganancias.test.js. One calculation for the barber's figures, the PIN texts and the entry/exit button.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resumirVentas, gananciaDe } from '../src/services/ganancias.js';
import { faltaDelPin, mensajePin } from '../src/services/pin.js';
import { salidaMuyPronto, estadoDelDia } from '../src/services/horario.js';

const leer = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const V = [
  { snom: 'Corte', precio: 12000, bb: 6000, propina: 1000, pago: 'efectivo', hora: '10:30:00' },
  { snom: 'Barba', precio: 9000, bb: 3870, propina: 0, pago: 'debito', hora: '10:50' },
  { snom: 'Corte', precio: 6000, loyalty_discount_amount: 6000, bb: 3000, propina: null, pago: 'efectivo', hora: '12:00', svc_original: 'Barba' },
];

test('earnings are the stored commission plus the tip', () => {
  assert.equal(gananciaDe(V[0]), 7000);
  assert.equal(gananciaDe({}), 0);
  const r = resumirVentas(V);
  assert.equal(r.n, 3); assert.equal(r.ganado, 13870); assert.equal(r.propinas, 1000);
  assert.equal(r.ticket, 11000, 'a club reward counts at its full price, as on the server');
  assert.deepEqual(r.porPago, [['efectivo', { n: 2, gan: 10000 }], ['debito', { n: 1, gan: 3870 }]]);
  assert.equal(r.porPago.reduce((a, [, v]) => a + v.gan, 0), r.ganado, 'the methods add up to the total');
  assert.deepEqual(r.servicios, [['Corte', 2], ['Barba', 1]]);
  assert.deepEqual(r.horaPunta, ['10', 2]); assert.equal(r.mejorados, 1);
});

test('an empty period gives zeros, not errors', () => {
  const r = resumirVentas([]);
  assert.deepEqual([r.n, r.ganado, r.ticket, r.horaPunta, r.porPago.length], [0, 0, 0, null, 0]);
});

test('figures come from the shared calculation, and a late answer never replaces a newer choice', () => {
  const g = leer('src/screens/GananciasScreen.js');
  assert.match(g, /resumirVentas\(regs\)/); assert.match(leer('src/screens/ColaScreen.js'), /resumirVentas\(/);
  assert.match(g, /if \(mio !== turno\.current\) return;/);
});

test('PIN: says what is missing, and the server\'s answers in plain words', () => {
  assert.equal(faltaDelPin({ actual: '', nuevo: '', repetido: '' }), 'Escribe tu PIN de ahora');
  assert.equal(faltaDelPin({ actual: '1111', nuevo: '12', repetido: '' }), 'Escribe el PIN nuevo');
  assert.equal(faltaDelPin({ actual: '1111', nuevo: '1111', repetido: '1111' }), 'Elige un PIN distinto');
  assert.equal(faltaDelPin({ actual: '1111', nuevo: '2580', repetido: '2581' }), 'Los PIN nuevos no coinciden');
  assert.equal(faltaDelPin({ actual: '1111', nuevo: '2580', repetido: '2580' }), null);
  assert.match(mensajePin(200, { ok: true }), /Listo/);
  assert.match(mensajePin(401, { error: 'PIN actual incorrecto' }), /no es tu PIN/);
  assert.match(mensajePin(401, { error: 'jwt expired' }), /sesión se cerró/);
  assert.match(mensajePin(500, {}), /no cambió/);
});

test('PIN: it goes to the server with the session, is never stored on the phone or logged, and a wrong one does not close the session', () => {
  const c = leer('src/components/CambiarPin.js');
  assert.match(c, /\/api\/v2\/auth\/set-pin/); assert.match(c, /Bearer \$\{token\}/);
  assert.equal(/setItemAsync|console\.|fetchAutenticado\(/.test(c), false);
  assert.match(c, /secureTextEntry/);
});

test('Horario: a second tap right after the entry is asked first', () => {
  assert.equal(salidaMuyPronto('10:00', '10:00'), 0);
  assert.equal(salidaMuyPronto('10:00', '10:29'), 29);
  assert.equal(salidaMuyPronto('10:00', '10:30'), null);
  assert.equal(salidaMuyPronto('10:00', '09:59'), null);
  assert.equal(salidaMuyPronto(null, '10:00'), null);
  assert.equal(estadoDelDia({}), 'Sin entrada todavía');
  assert.equal(estadoDelDia({ entrada: '10:00' }), 'Entró a las 10:00');
  assert.equal(estadoDelDia({ entrada: '10:00', salida: '18:30' }), 'De 10:00 a 18:30, 8h 30m');
});
