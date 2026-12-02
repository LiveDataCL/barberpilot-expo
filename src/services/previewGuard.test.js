// Run: node --test src/services/previewGuard.test.js   (no dependencies; no package.json change)
// The guard core is driven with a fetch MOCK: a refused request must never reach the mock.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from './previewGuardCore.js';
import { HOST_STAGING, HOST_PRODUCCION } from './ambiente.js';

const STG = 'https://' + HOST_STAGING;
const PROD = 'https://' + HOST_PRODUCCION;

function mock() {
  const llamadas = [];
  const fn = async (url, init) => { llamadas.push({ url, method: (init && init.method) || 'GET' }); return { ok: true, status: 200, json: async () => ({}) }; };
  return { fn, llamadas };
}

// ── STAGING build: writes reach the network (the preview's real purpose) ──
test('staging build: a write to the staging host is permitted (check-in, cobro, login)', () => {
  assert.deepEqual(G.decidir('POST', STG + '/queue/control/checkin', HOST_STAGING), { permitido: true, modo: 'escritura' });
  assert.equal(G.decidir('POST', STG + '/api/v2/sillas/cobrar', HOST_STAGING).permitido, true);
  assert.equal(G.decidir('PATCH', STG + '/api/v2/checkin/config', HOST_STAGING).permitido, true);
});

test('staging build: a write to the PRODUCTION host is refused (cross-host)', () => {
  assert.equal(G.decidir('POST', PROD + '/queue/control/checkin', HOST_STAGING).permitido, false);
});

test('staging build: the self-test target is refused (it is not the configured host)', () => {
  assert.equal(G.decidir('POST', G.URL_AUTOPRUEBA, HOST_STAGING).permitido, false);
});

// ── PRODUCTION host: read-only, the same as the guard was ──
test('production host: every write is refused, except the login on the configured host', () => {
  assert.deepEqual(G.decidir('POST', PROD + '/api/v2/auth/login', HOST_PRODUCCION), { permitido: true, modo: 'solo_lectura' });
  const rutas = ['/queue/checkin', '/queue/control/checkin', '/registros', '/api/v2/sillas/cobrar', '/api/v2/auth/set-pin',
    '/api/v2/auth/device/unlock', '/push/token', '/api/v2/auth/login/extra', '/api/v2/auth/logout', '/clientes'];
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) for (const r of rutas) {
    if (m === 'POST' && r === '/api/v2/auth/login/extra') continue; // not the login path: refused below
    assert.equal(G.decidir(m, PROD + r, HOST_PRODUCCION).permitido, false, m + ' ' + r);
  }
  assert.equal(G.decidir('POST', PROD + '/api/v2/auth/login/extra', HOST_PRODUCCION).permitido, false);
});

test('production host: reads are allowed, except GET endpoints that change server state', () => {
  assert.equal(G.decidir('GET', PROD + '/queue/stats', HOST_PRODUCCION).permitido, true);
  assert.equal(G.decidir('HEAD', PROD + '/config/negocio', HOST_PRODUCCION).permitido, true);
  assert.equal(G.decidir('GET', PROD + '/mensajes/b1', HOST_PRODUCCION).motivo, 'get_con_escritura');
});

test('production host: a login aimed at another host is refused (the login is only for the configured host)', () => {
  assert.equal(G.decidir('POST', STG + '/api/v2/auth/login', HOST_PRODUCCION).permitido, false);
});

test('a URL that does not parse is refused (fail closed)', () => {
  assert.equal(G.decidir('POST', '::: no es url', HOST_STAGING).permitido, false);
  assert.equal(G.decidir('POST', '::: no es url', HOST_PRODUCCION).permitido, false);
});

test('method is compared case-insensitively', () => {
  assert.equal(G.decidir('post', PROD + '/api/v2/auth/login?x=1', HOST_PRODUCCION).permitido, true);
});

// ── the install ──
test('install on a PRODUCTION-host preview: a refused write rejects with the guard code; the mock is never called', async () => {
  const m = mock(); const target = { fetch: m.fn };
  const { activo, wrapper, modo } = G.instalarGuardia({ variante: 'preview', target, realFetch: m.fn, apiHost: HOST_PRODUCCION });
  assert.equal(activo, true);
  assert.equal(modo, 'solo_lectura');
  await assert.rejects(target.fetch(PROD + '/queue/checkin', { method: 'POST' }), (e) => e.code === G.CODIGO_BLOQUEO);
  await assert.rejects(target.fetch(PROD + '/registros', { method: 'POST', body: '{}' }), (e) => e.code === G.CODIGO_BLOQUEO);
  await assert.rejects(target.fetch(PROD + '/api/v2/auth/device/unlock', { method: 'POST' }), (e) => e.code === G.CODIGO_BLOQUEO);
  assert.equal(m.llamadas.length, 0, 'fetch was never called for a refused request');
  assert.equal(typeof wrapper, 'function');
});

test('install on a STAGING-host preview: a write reaches the mock (once), the refusal path is not taken', async () => {
  const m = mock(); const target = { fetch: m.fn };
  const { activo, modo } = G.instalarGuardia({ variante: 'preview', target, realFetch: m.fn, apiHost: HOST_STAGING });
  assert.equal(activo, true);
  assert.equal(modo, 'escritura');
  const r = await target.fetch(STG + '/queue/control/checkin', { method: 'POST', body: '{}' });
  assert.equal(r.ok, true);
  assert.equal(m.llamadas.length, 1);
});

test('install with the production variant is a no-op: fetch is not touched', () => {
  const m = mock(); const target = { fetch: m.fn };
  const r = G.instalarGuardia({ variante: 'produccion', target, realFetch: m.fn, apiHost: HOST_PRODUCCION });
  assert.equal(r.activo, false);
  assert.equal(target.fetch, m.fn);
});

// ── the self-test ──
test('self-test: the guard refuses its target, so the answer is "activo" (both builds)', async () => {
  for (const apiHost of [HOST_STAGING, HOST_PRODUCCION]) {
    const m = mock(); const target = { fetch: m.fn };
    G.instalarGuardia({ variante: 'preview', target, realFetch: m.fn, apiHost });
    assert.equal(await G.autoprueba(target.fetch), 'activo', apiHost);
    assert.equal(m.llamadas.length, 0, 'the self-test request never reaches the network');
  }
});

test('self-test: when the guard is not on the global fetch, the request reaches the network and the answer is "fallido"', async () => {
  const m = mock();
  assert.equal(await G.autoprueba(m.fn), 'fallido', 'an unguarded fetch must fail the self-test');
  assert.equal(m.llamadas.length, 1);
});
