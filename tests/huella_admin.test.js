// Run: node --test tests/huella_admin.test.js. The admin's fingerprint: one finger per entry, and no way in without a finger or a PIN.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { sha256, hmacSha256, enmascarar, desenmascarar } from '../src/services/mascara.js';
import { crearHuellaAdmin } from '../src/services/deviceAdminCore.js';

const hex = (b) => Buffer.from(b).toString('hex');
const token = () => crypto.randomBytes(32).toString('base64url');

// A phone like Android's: a protected item asks for the finger when it is read and when it is written.
function telefono({ dedo = () => true } = {}) {
  const d = new Map();
  const t = { d, dedos: 0, fallaEscribir: null, WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'solo' };
  const pedir = () => { t.dedos++; if (!dedo(t.dedos)) throw new Error('cancelado'); };
  t.getItemAsync = async (k) => { const x = d.get(k); if (!x) return null; if (x.protegido) pedir(); return x.v; };
  t.setItemAsync = async (k, v, o = {}) => { if (t.fallaEscribir === k) throw new Error('lleno'); if (o.requireAuthentication) pedir(); d.set(k, { v, protegido: !!o.requireAuthentication }); };
  t.deleteItemAsync = async (k) => { d.delete(k); };
  return t;
}
// The server's rules (barberpilot-api index.js, /auth/device/*): only the current token opens, and it is replaced each time.
function servidor() {
  const s = { eq: new Map(), abiertas: 0, pedidos: [], caido: false, estado: null };
  s.fetch = async (url, o) => {
    if (s.caido) throw new Error('red');
    if (s.estado) return { ok: false, status: s.estado, json: async () => ({ ok: false }) };
    const b = JSON.parse(o.body); s.pedidos.push(b);
    const si = (status, j) => ({ ok: status < 300, status, json: async () => j });
    if (url.endsWith('/register')) { const id = crypto.randomBytes(16).toString('hex'), tk = token(); s.eq.set(id, tk); return si(201, { ok: true, device_id: id, device_token: tk }); }
    if (!b.device_token || s.eq.get(b.device_id) !== b.device_token) return si(401, { ok: false });
    const nuevo = token(); s.eq.set(b.device_id, nuevo); s.abiertas++;
    return si(200, { ok: true, token: 'sesion' + s.abiertas, device_token: nuevo });
  };
  return s;
}
const armar = (o) => { const t = telefono(o), s = servidor(); return { t, s, h: crearHuellaAdmin({ store: t, fetch: s.fetch, apiUrl: 'x', equipo: 'Android' }) }; };
const sesion = (t) => t.d.get('bp_auth_token')?.v;

test('SHA-256 and HMAC give the same as node, for every length around a block', () => {
  for (let n = 0; n < 200; n++) { const b = crypto.randomBytes(n); assert.equal(hex(sha256(b)), crypto.createHash('sha256').update(b).digest('hex'), 'largo ' + n); }
  for (let i = 0; i < 200; i++) { const k = token().repeat(1 + (i % 3)), m = token().slice(0, i % 43); assert.equal(hex(hmacSha256(k, m)), crypto.createHmac('sha256', k).update(m).digest('hex')); }
});

test('the mask: read back with its key and label only', () => {
  for (let i = 0; i < 50; i++) {
    const a = token(), k = token(), m = enmascarar(a, k, 'e|1');
    assert.equal(desenmascarar(m, k, 'e|1'), a);
    assert.equal(m.includes(Buffer.from(a).toString('hex').slice(0, 12)), false);
    assert.notEqual(desenmascarar(m, k, 'e|2'), a);
    assert.notEqual(desenmascarar(m, token(), 'e|1'), a);
    assert.notEqual(enmascarar(a, k, 'e|2'), m);
  }
  for (const x of [null, '', 'zz', 'abc', 5]) assert.equal(desenmascarar(x, 'k', 'e'), null);
});

test('one finger per entry, every time', async () => {
  const { t, s, h } = armar();
  assert.equal(await h.registrar('pin'), true);
  assert.equal(t.dedos, 1, 'turning it on, after the PIN, asks once');
  assert.equal(await h.hayRegistroLocal(), true);
  for (let i = 1; i <= 30; i++) {
    t.dedos = 0;
    assert.deepEqual(await h.desbloquear(), { estado: 'ok', token: 'sesion' + i });
    assert.equal(t.dedos, 1, 'entry ' + i);
    assert.equal(sesion(t), 'sesion' + i);
  }
  assert.equal(s.abiertas, 30);
});

test('a phone that already had the fingerprint on (older version) goes on with one finger, without the PIN', async () => {
  const { t, s, h } = armar();
  const tk = token(); s.eq.set('viejo', tk);
  t.d.set('bp_device_admin_v1', { v: JSON.stringify({ device_id: 'viejo', device_token: tk }), protegido: true });
  t.d.set('bp_device_admin_registrado', { v: '1' });
  for (let i = 0; i < 3; i++) { t.dedos = 0; assert.equal((await h.desbloquear()).estado, 'ok'); assert.equal(t.dedos, 1); }
});

test('nothing outside the protected item lets anyone in: the current token is never there in clear', async () => {
  const { t, s, h } = armar();
  await h.registrar('pin'); await h.desbloquear(); await h.desbloquear();
  const [id, actual] = [...s.eq][0];
  const fuera = [...t.d].filter(([, x]) => !x.protegido).map(([k, x]) => k + x.v).join(' ');
  assert.equal(fuera.includes(actual), false);
  assert.equal(fuera.includes(Buffer.from(actual).toString('hex')), false);
  const dentro = JSON.parse(t.d.get('bp_device_admin_v1').v);
  assert.equal(dentro.device_id, id);
  assert.notEqual(dentro.device_token, actual, 'what the protected item holds is dead on the server');
  assert.equal((await s.fetch('/unlock', { body: JSON.stringify(dentro) })).status, 401);
});

test('cancelled or failed finger: no session, nothing asked to the server, and the next try works', async () => {
  let si = true;
  const { t, s, h } = armar({ dedo: () => si });
  await h.registrar('pin'); s.pedidos.length = 0; si = false; t.dedos = 0;
  assert.deepEqual(await h.desbloquear(), { estado: 'cancelado' });
  assert.equal(t.dedos, 1); assert.equal(sesion(t), undefined); assert.equal(s.pedidos.length, 0);
  si = true;
  assert.equal((await h.desbloquear()).estado, 'ok');
});

test('no registration, no network, too many tries, server error: no session', async () => {
  const { t, s, h } = armar();
  assert.deepEqual(await h.desbloquear(), { estado: 'sin_huella' });
  await h.registrar('pin');
  s.caido = true; assert.deepEqual(await h.desbloquear(), { estado: 'red' }); s.caido = false;
  s.estado = 429; assert.deepEqual(await h.desbloquear(), { estado: 'bloqueado' });
  s.estado = 500; assert.deepEqual(await h.desbloquear(), { estado: 'red' }); s.estado = null;
  assert.equal(sesion(t), undefined);
  assert.equal((await h.desbloquear()).estado, 'ok', 'and it still works afterwards');
});

test('revoked from another device, or a token that could not be kept: back to the PIN, and the PIN turns it on again', async () => {
  for (const romper of [(t, s) => s.eq.clear(), (t) => { t.d.get('bp_device_admin_turno').v = t.d.get('bp_device_admin_turno').v.replace(/"m":"../, '"m":"zz'); }]) {
    const { t, s, h } = armar();
    await h.registrar('pin'); await h.desbloquear(); t.d.delete('bp_auth_token');
    romper(t, s);
    assert.deepEqual(await h.desbloquear(), { estado: 'revocado' });
    assert.equal(sesion(t), undefined); assert.equal(await h.hayRegistroLocal(), false);
    assert.equal(await h.registrar('pin'), true); assert.equal((await h.desbloquear()).estado, 'ok');
  }
  const { t, h } = armar();
  await h.registrar('pin'); t.fallaEscribir = 'bp_device_admin_turno';
  assert.equal((await h.desbloquear()).estado, 'ok');
  t.fallaEscribir = null;
  assert.equal((await h.desbloquear()).estado, 'revocado');
});

test('the fingers of the phone changed (Android drops the item): the PIN is asked and turns it on again', async () => {
  const { t, h } = armar();
  await h.registrar('pin'); await h.desbloquear();
  t.d.delete('bp_device_admin_v1');
  assert.deepEqual(await h.desbloquear(), { estado: 'sin_huella' });
  assert.equal(await h.hayRegistroLocal(), false);
  await h.registrar('pin'); t.dedos = 0;
  assert.equal((await h.desbloquear()).estado, 'ok'); assert.equal(t.dedos, 1);
});

test('the login screen enters only with ok, and a second tap does not ask again', () => {
  const s = fs.readFileSync(new URL('../src/screens/LoginScreen.js', import.meta.url), 'utf8');
  const f = s.slice(s.indexOf('const autenticarBiometria'), s.indexOf('const esAdmin'));
  assert.ok(/if \(verificando\.current\) return;/.test(f));
  assert.equal((f.match(/onLogin\(/g) || []).length, 1);
  assert.ok(/if \(r\.estado === 'ok'\) \{[^}]*onLogin\(/.test(f));
});
