// Run: node --test src/services/colaQr.test.js   (no dependencies; no package.json change)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Q from './colaQr.js';
import { estadoCobro, esSinServicio } from './cobro.js';

const rechazo = (codigo) => Object.assign(new Error(codigo), { status: 422, codigo, detalle: 'texto del servidor' });

test('badges: scan origin and preference, nothing for an ordinary row', () => {
  assert.deepEqual(Q.insigniasCola({ origin: 'qr_scan', preferred_barber: 'Didian' }), ['QR', 'Prefiere: Didian']);
  assert.deepEqual(Q.insigniasCola({ origin: null }), []);
  assert.equal(Q.esDeEscaneo(null), false);
});

test('direct sale: "another customer" asks, and only a yes resends it marked', async () => {
  for (const respuesta of [true, false]) {
    const enviados = [];
    const registrar = async (reg) => { enviados.push(reg); if (!reg.otro_cliente) throw rechazo('confirmar_otro_cliente'); return { ok: true }; };
    const preguntas = [];
    const r = await Q.registrarConCola(registrar, { id: 'TK1' }, async (d) => { preguntas.push(d); return respuesta; });
    assert.deepEqual(preguntas, ['texto del servidor']);
    assert.deepEqual(r, respuesta ? { ok: true } : { ok: false, error: 'cancelado' });
    assert.deepEqual(enviados, respuesta ? [{ id: 'TK1' }, { id: 'TK1', otro_cliente: true }] : [{ id: 'TK1' }]);
  }
});

test('direct sale: a final refusal is never turned into a question or resent', async () => {
  for (const codigo of ['cliente_en_cola', 'cobrar_desde_sillas', 'servicio_por_definir']) {
    let envios = 0;
    await assert.rejects(Q.registrarConCola(async () => { envios += 1; throw rechazo(codigo); }, {}, async () => { assert.fail('no question'); }), { codigo });
    assert.equal(envios, 1);
  }
});

test('Cobrar: a row without a service cannot be confirmed; with a chosen one it takes that price', () => {
  const catalogo = { metodosPago: [{ clave: 'efectivo', etiqueta: 'Efectivo', pct_barbero: 50 }], servicios: [{ id: 's01', nom: 'Corte', precio: 13000 }, { id: 'custom', nom: 'Especial…', precio: 0 }] };
  assert.equal(esSinServicio(' por definir '), true);
  const sin = estadoCobro({ catalogo, servicio: 'Por definir', pago: 'efectivo', propina: 0, busy: false });
  assert.deepEqual([sin.puedeConfirmar, sin.motivo, sin.precio], [false, 'Elige el servicio realizado.', null]);
  assert.deepEqual(Q.serviciosElegibles(catalogo).map((s) => s.nom), ['Corte']);
  const con = estadoCobro({ catalogo, servicio: 'Corte', pago: 'efectivo', propina: 0, busy: false });
  assert.deepEqual([con.puedeConfirmar, con.precio], [true, 13000]);
});

test('phone of a direct sale: only a complete one travels', () => {
  assert.equal(Q.telefonoParaVenta('+56 9 1234 5678'), '+56 9 1234 5678');
  assert.equal(Q.telefonoParaVenta('912345678'), '912345678');
  assert.equal(Q.telefonoParaVenta('9123'), null);
  assert.equal(Q.telefonoParaVenta(''), null);
});
