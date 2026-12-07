// Run: node --test src/services/presenciaLogica.test.js   (no dependencies; no package.json change)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './presenciaLogica.js';

test('pre-selection: only the presence of the same customer (customer id)', () => {
  const presentes = [
    { presencia_id: 21, cliente_id: 'C-J1', nombre: 'Juan', ultimos4: '1111' },
    { presencia_id: 22, cliente_id: 'C-J2', nombre: 'Juan', ultimos4: '2222' },
  ];
  assert.equal(L.presenciaPreseleccionada(presentes, 'C-J2'), 22);
  assert.equal(L.presenciaPreseleccionada(presentes, 'C-J1'), 21);
});

test('pre-selection: two Juan on the same day are never confused by name', () => {
  const presentes = [
    { presencia_id: 21, cliente_id: 'C-J1', nombre: 'Juan' },
    { presencia_id: 22, cliente_id: 'C-J2', nombre: 'Juan' },
  ];
  assert.equal(L.presenciaPreseleccionada(presentes, 'C-OTRO'), null, 'a third customer named Juan matches nothing');
  assert.equal(L.presenciaPreseleccionada(presentes, null), null, 'no customer id: nothing');
  assert.equal(L.presenciaPreseleccionada(presentes, undefined), null);
});

test('pre-selection: nothing when the presence list has no customer ids', () => {
  assert.equal(L.presenciaPreseleccionada([{ presencia_id: 5, nombre: 'Ana' }], 'C-ANA'), null);
  assert.equal(L.presenciaPreseleccionada([], 'C-ANA'), null);
});

test('cobro body: a presence is sent as loyalty_presence_id, "sin sello" as loyalty_sin_sello, nothing otherwise', () => {
  const base = { queue_id: 7, bid: 'b1', pago: 'efectivo', propina: 0 };
  assert.deepEqual(L.cuerpoConLealtad(base, { tipo: 'presencia', presencia_id: 22 }), { ...base, loyalty_presence_id: 22 });
  assert.deepEqual(L.cuerpoConLealtad(base, { tipo: 'manual', presencia_id: 40 }), { ...base, loyalty_presence_id: 40 });
  assert.deepEqual(L.cuerpoConLealtad(base, { tipo: 'sin' }), { ...base, loyalty_sin_sello: true });
  assert.deepEqual(L.cuerpoConLealtad(base, null), base);
  assert.deepEqual(L.cuerpoConLealtad(base, { tipo: 'presencia', presencia_id: 'x' }), base, 'a bad id is not sent');
});

test('conflict: a 409 loyalty_mismatch is recognised with both customers; other answers are not', () => {
  const cuerpo = { ok: false, error: 'loyalty_mismatch', detalle: 'no coinciden', cola: { nombre: 'Carla', ultimos4: '4444' }, presencia: { nombre: 'Bruno', ultimos4: '9999' } };
  const c = L.esConflictoDeLealtad(409, cuerpo);
  assert.equal(c.cola.nombre, 'Carla');
  assert.equal(c.presencia.nombre, 'Bruno');
  assert.equal(L.esConflictoDeLealtad(500, cuerpo), null);
  assert.equal(L.esConflictoDeLealtad(409, { error: 'already_closed' }), null);
  assert.equal(L.esConflictoDeLealtad(409, null), null);
});

test('conflict options: the choices the server lists, in its order, with names and last 4 digits', () => {
  const o = L.opcionesDeConflicto({ opciones: ['cola', 'presencia', 'ninguno'], presencia: { nombre: 'Bruno', ultimos4: '9999' }, cola: { nombre: 'Carla', ultimos4: '4444' } });
  assert.deepEqual(o.map((x) => x.tipo), ['cola', 'presencia', 'ninguno']);
  assert.match(o[0].texto, /Carla · ••••4444/);
  assert.match(o[1].texto, /Bruno · ••••9999/);
});

test('outcome text: the same wording as the panel', () => {
  assert.equal(L.textoLealtadCobro({ resultado: 'sello', sellos_ciclo: 2, sellos_requeridos: 4, premio_emitido: null }), 'Fidelidad: sello 2/4');
  assert.equal(L.textoLealtadCobro({ resultado: 'sin_presencia' }), 'Fidelidad: sin sello, no hay llegada registrada de este cliente hoy');
  assert.equal(L.textoLealtadCobro({ resultado: 'desactivado' }), '');
  assert.equal(L.textoLealtadCobro(null), '');
});

test('check-in text: only when the server says the customer has a presence today', () => {
  assert.match(L.textoLlegadaRecepcion(true), /llegada registrada hoy/);
  assert.equal(L.textoLlegadaRecepcion(false), '');
});

test('QR refresh: follows the server\'s relative time, never less than 200 ms', () => {
  assert.equal(L.msHastaRefresco(8000), 8150);
  assert.equal(L.msHastaRefresco(0), 200);
  assert.equal(L.msHastaRefresco(-5000), 200);
  assert.equal(L.msHastaRefresco(undefined), null);
});

test('the server wording wins, so a pending stamp is never silent', () => {
  assert.equal(L.textoLealtadCobro({ resultado: 'en_cola', mensaje: 'Sello pendiente: se reintentará' }), 'Fidelidad: Sello pendiente: se reintentará');
  assert.equal(L.textoLealtadCobro({ resultado: 'antes_de_inscripcion', mensaje: 'sin sello, la venta es anterior a la inscripción' }), 'Fidelidad: sin sello, la venta es anterior a la inscripción');
});
