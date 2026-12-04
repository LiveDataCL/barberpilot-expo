// Run: node --test src/services/cobroConflicto.test.js   (no dependencies; no package.json change)
// The real enviarCobro from cobro.js, with a fake authenticated fetch that answers like the server does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { enviarCobro } from './cobro.js';
import { presenciaPreseleccionada, cuerpoConLealtad, mensajeQr } from './presenciaLogica.js';

// A fetch stand-in: records the request body and answers with the given status and JSON.
function fakeFetch(status, json, registro) {
  return async (path, opts) => {
    if (registro) registro.push({ path, body: JSON.parse(opts.body) });
    return { ok: status >= 200 && status < 300, status, json: async () => json };
  };
}

test('a loyalty conflict (409 loyalty_mismatch) is reported as a conflict, not as "in progress"', async () => {
  const payload = { ok: false, error: 'loyalty_mismatch', detalle: 'no coinciden', cola: { nombre: 'Carla', ultimos4: '4444' }, presencia: { nombre: 'Bruno', ultimos4: '9999' } };
  const r = await enviarCobro(fakeFetch(409, payload), { queue_id: 7, bid: 'b1', pago: 'efectivo', propina: 0 });
  assert.equal(r.estado, 'conflicto_lealtad');
  assert.equal(r.payload.cola.nombre, 'Carla');
  assert.notEqual(r.estado, 'en_curso', 'the generic 409 mapping must not swallow the conflict');
});

test('other 409 answers keep their meaning (already closed, in progress)', async () => {
  const yaCobrado = await enviarCobro(fakeFetch(409, { ok: false, error: 'already_closed' }), { queue_id: 7 });
  assert.equal(yaCobrado.estado, 'ya_cobrado');
  const enCurso = await enviarCobro(fakeFetch(409, { ok: false, error: 'cierre_en_curso' }), { queue_id: 7 });
  assert.equal(enCurso.estado, 'en_curso');
});

test('a successful closing returns ok with the server data (loyalty included)', async () => {
  const r = await enviarCobro(fakeFetch(200, { ok: true, loyalty: { resultado: 'sello', sellos_ciclo: 2, sellos_requeridos: 4 } }), { queue_id: 7 });
  assert.equal(r.estado, 'ok');
  assert.equal(r.data.loyalty.resultado, 'sello');
});

test('the closing sends the chosen presence (identity pre-selection) and the mismatch choice when the staff makes it', async () => {
  const presentes = [
    { presencia_id: 21, cliente_id: 'C-J1', nombre: 'Juan' },
    { presencia_id: 22, cliente_id: 'C-J2', nombre: 'Juan' },
  ];
  const preseleccion = presenciaPreseleccionada(presentes, 'C-J2');
  assert.equal(preseleccion, 22, 'the queue customer C-J2 pre-selects its own presence, not the other Juan');
  const registro = [];
  const base = { queue_id: 7, bid: 'b1', pago: 'efectivo', propina: 0 };
  await enviarCobro(fakeFetch(200, { ok: true }, registro), cuerpoConLealtad(base, { tipo: 'presencia', presencia_id: preseleccion }));
  assert.equal(registro[0].body.loyalty_presence_id, 22);
  await enviarCobro(fakeFetch(200, { ok: true }, registro), { ...cuerpoConLealtad(base, { tipo: 'presencia', presencia_id: 22 }), loyalty_mismatch_choice: 'cola' });
  assert.equal(registro[1].body.loyalty_mismatch_choice, 'cola');
});

test('without a customer id nothing is pre-selected, whatever the names', () => {
  const presentes = [{ presencia_id: 21, cliente_id: 'C-J1', nombre: 'Juan' }];
  assert.equal(presenciaPreseleccionada(presentes, null), null);
  assert.equal(presenciaPreseleccionada(presentes, 'C-OTRO'), null);
});

test('"sin sello" is sent as loyalty_sin_sello and never as a presence', async () => {
  const registro = [];
  await enviarCobro(fakeFetch(200, { ok: true }, registro), cuerpoConLealtad({ queue_id: 7 }, { tipo: 'sin' }));
  assert.equal(registro[0].body.loyalty_sin_sello, true);
  assert.equal(registro[0].body.loyalty_presence_id, undefined);
});

test('QR message: an expired session, a disabled card and a missing configuration each say so; no older code is shown', () => {
  assert.match(mensajeQr(401, {}), /sesión venció/);
  assert.match(mensajeQr(409, { error: 'loyalty_desactivado' }), /desactivada/);
  assert.match(mensajeQr(503, {}), /no está configurado/);
  assert.match(mensajeQr(500, {}), /No se pudo generar/);
});

// The claim on the queue row (server): another closing of the same entry is in progress. The cashier must see a clear,
// retryable message, and no sale is recorded (the App does not mark the service as charged).
test('cierre_en_curso: a clear, retryable message; the service is not marked as charged', async () => {
  const r = await enviarCobro(fakeFetch(409, { ok: false, error: 'cierre_en_curso' }), { queue_id: 7, bid: 'b1', pago: 'efectivo', propina: 0 });
  assert.equal(r.estado, 'en_curso');
  assert.match(r.mensaje, /Espera un momento/, 'the text tells the cashier to wait and check the chair (retry)');
  assert.notEqual(r.estado, 'ok');
  assert.notEqual(r.estado, 'ya_cobrado', 'it is not reported as already charged');
});
