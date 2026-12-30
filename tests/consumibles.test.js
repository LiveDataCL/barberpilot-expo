// Run: node --test tests/consumibles.test.js. Consumables and "Mis productos": the words on screen, the dates typed by hand, what is missing in each form
// and what is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../src/services/consumibles.js';

const CERA = { id: 1, nombre: 'Cera', unidades: null, cuenta_en: 'corte' }, CUELLEROS = { id: 3, nombre: 'Cuelleros', unidades: 100, cuenta_en: 'corte_o_barba' };
const fila = (x = {}) => ({ en_uso: { inicio: '2026-12-10 10:00', servicios: 34, dias: 12, cantidad: 1 }, terminados: 1, promedio: 62.4, equipo: 88, piezas_por_servicio: null, nivel: 'menos', ...x });

test('a jar: how long it lasts him, how long it lasts the others, and how he goes with the one in use', () => {
  assert.deepEqual(c.textosDe(fila(), CERA), { ahora: 'Lleva 34 cortes en 12 días', antes: 'Le rinde 62 cortes por envase', nota: 'Le dura menos que al resto (88)', tono: 'oro' });
  assert.equal(c.textosDe(fila({ nivel: 'mas', terminados: 3 }), CERA).antes, 'Le rinde 62 cortes por envase en promedio');
  assert.deepEqual(['mas', 'normal'].map((nivel) => c.textosDe(fila({ nivel }), CERA).tono), ['ok', 'ok']);
  assert.equal(c.textosDe(fila({ equipo: null, nivel: null }), CERA).nota, 'Falta otro barbero para comparar');
  assert.deepEqual(c.textosDe(fila({ terminados: 0, promedio: null, nivel: null, en_uso: { inicio: '2026-12-10 10:00', servicios: 1, dias: 1, cantidad: 2 } }), CERA),
    { ahora: 'Lleva 1 corte en 1 día con 2 envases', antes: null, nota: 'Se mide cuando le entregues el siguiente', tono: 'text2' });
  assert.match(c.textosDe(fila({ en_uso: { inicio: '2026-12-10 10:00', servicios: 0, dias: 0, cantidad: 1 } }), CERA).ahora, /^Lleva 0 cortes desde hoy$/);
});
test('a counted pack: how many pieces go in one service', () => {
  const t = (piezas, nivel) => { const r = c.textosDe(fila({ piezas_por_servicio: piezas, nivel }), CUELLEROS); return [r.nota, r.tono]; };
  assert.deepEqual(t(1.67, 'menos'), ['Gasta 1,7 por servicio, más de lo normal', 'oro']);
  assert.deepEqual(t(1.03, 'normal'), ['Gasta cerca de 1 por servicio', 'ok']);
  assert.deepEqual(t(0.8, 'mas'), ['Gasta 0,8 por servicio', 'ok']);
  assert.equal(c.textosDe(fila({ promedio: 0, piezas_por_servicio: null }), CUELLEROS).nota, 'Revisa la fecha de la entrega');
});
test('a date typed as day/month is the last one that already happened', () => {
  const hoy = '2027-01-05', f = (t) => c.fechaEscrita(t, hoy);
  assert.deepEqual(['5/1', '6/1', '24/12', '1-1', '29/2', '32/1', '5/13', '5', '', null].map(f), ['2027-01-05', '2026-01-06', '2026-12-24', '2027-01-01', null, null, null, null, null, null]);
  assert.equal(c.ayerDe('2027-01-01'), '2026-12-31');
  assert.deepEqual([c.mesVecino('2027-01', -1), c.mesVecino('2026-12', 1)], ['2026-12', '2027-01']);
  assert.equal(c.diaCorto('2026-12-05'), '5 dic');
});
test('the forms say what is missing and send only what was chosen', () => {
  assert.equal(c.faltaEntrega({ bid: '', cantidades: { 1: 1 }, fecha: 'x' }), 'Elige a quién se lo entregas');
  assert.equal(c.faltaEntrega({ bid: 'b1', cantidades: { 1: 0 }, fecha: 'x' }), 'Elige qué le entregas');
  assert.equal(c.faltaEntrega({ bid: 'b1', cantidades: { 1: 1 }, fecha: null }), 'Escribe la fecha');
  assert.equal(c.faltaEntrega({ bid: 'b1', cantidades: { 1: 1 }, fecha: 'x' }), null);
  assert.deepEqual(c.itemsDe({ 1: 2, 2: 0, 3: 1 }, { 3: true, 2: true }), [{ consumible_id: 1, cantidad: 2, quedaba_anterior: false }, { consumible_id: 3, cantidad: 1, quedaba_anterior: true }]);
  assert.deepEqual([{ nombre: ' ', costo: '1', fecha: 'x' }, { nombre: 'a', costo: '', fecha: 'x' }, { nombre: 'a', costo: '0', fecha: null }, { nombre: 'a', costo: '0', fecha: 'x' }].map(c.faltaCompra),
    ['Escribe el producto', 'Escribe cuánto pagaste', 'Escribe la fecha', null]);
  assert.deepEqual(c.sugerencias([]), ['After shave', 'Cool care', 'Hojillas', 'Colonia', 'Talco']);
  assert.deepEqual(c.sugerencias([{ nombre: 'hojillas' }, { nombre: 'Talco' }]), ['hojillas', 'Talco', 'After shave', 'Cool care', 'Colonia']);
  const muchas = c.sugerencias(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((nombre) => ({ nombre }))); assert.equal(muchas.length, 10); assert.ok(muchas.includes('Colonia') && muchas.includes('Talco'));
  assert.match(c.claveNueva(), /^[A-Za-z0-9_-]{8,60}$/); assert.notEqual(c.claveNueva(), c.claveNueva());
});
test('a call: the server\'s own words when it refuses, and never a code or a silent failure', async () => {
  const con = (status, body) => async () => ({ ok: status < 400, status, json: async () => { if (body === undefined) throw new Error('no json'); return body; } });
  assert.equal((await c.pedir(con(200, { ok: true, total: 5 }), '/x')).total, 5);
  const mensaje = (f, m) => c.pedir(f, '/x', m).then(() => null, (e) => e.message);
  assert.equal(await mensaje(con(422, { ok: false, error: 'costo_invalido', detalle: 'Escribe cuánto pagaste.' }), 'POST'), 'Escribe cuánto pagaste.');
  assert.match(await mensaje(con(401, { ok: false })), /sesión/); assert.match(await mensaje(con(404)), /todavía no tiene/);
  assert.equal(await mensaje(con(500, { ok: false, error: 'error_interno' })), 'No se pudo completar. Intenta de nuevo.');
  assert.match(await mensaje(async () => { throw new TypeError('Network request failed'); }, 'POST'), /No se guardó nada/);
  let visto; await c.pedir(async (r, o) => { visto = o; return { ok: true, status: 200, json: async () => ({ ok: true }) }; }, '/x', 'POST', { a: 1 });
  assert.deepEqual([visto.method, visto.body], ['POST', '{"a":1}']);
});
