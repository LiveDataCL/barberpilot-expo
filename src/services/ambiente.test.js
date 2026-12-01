// Run: node --test src/services/ambiente.test.js   (no dependencies; no package.json change)
import test from 'node:test';
import assert from 'node:assert/strict';
import { infoAmbiente, HOST_PRODUCCION } from './ambiente.js';

const PROD = 'https://' + HOST_PRODUCCION;
const STG = 'https://barberpilot-api-staging-staging.up.railway.app';

test('production build on the production API: no banner', () => {
  const i = infoAmbiente('production', PROD);
  assert.equal(i.visible, false);
  assert.equal(i.alerta, false);
});

test('staging build on the staging API: visible banner with the API host, no alert', () => {
  const i = infoAmbiente('staging', STG);
  assert.equal(i.visible, true);
  assert.equal(i.alerta, false);
  assert.equal(i.host, 'barberpilot-api-staging-staging.up.railway.app');
  assert.match(i.texto, /AMBIENTE STAGING · API barberpilot-api-staging-staging\.up\.railway\.app/);
});

test('a staging build pointing at PRODUCTION raises the alert (the misconfiguration this guards against)', () => {
  const i = infoAmbiente('staging', PROD);
  assert.equal(i.visible, true);
  assert.equal(i.alerta, true);
  assert.match(i.texto, /API DE PRODUCCIÓN/);
});

test('unset build variable fails closed: banner shown, and an unset build on production is an alert', () => {
  const sinEnv = infoAmbiente(undefined, STG);
  assert.equal(sinEnv.visible, true);
  assert.equal(sinEnv.env, 'sin-definir');
  const sinEnvProd = infoAmbiente('', PROD);
  assert.equal(sinEnvProd.visible, true, 'never silently hidden when the variable is missing');
  assert.equal(sinEnvProd.alerta, true);
});

test('malformed or empty API URL: banner shown with a clear host label, never a crash', () => {
  assert.equal(infoAmbiente('production', 'no es una url').host, '(URL inválida)');
  assert.equal(infoAmbiente('production', 'no es una url').visible, true);
  assert.equal(infoAmbiente('production', undefined).host, '(URL inválida)');
});

test('a production build on another host is shown (not hidden)', () => {
  const i = infoAmbiente('production', STG);
  assert.equal(i.visible, true);
  assert.equal(i.alerta, false);
});
