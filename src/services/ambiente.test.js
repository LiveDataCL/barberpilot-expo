// Run: node --test src/services/ambiente.test.js   (no dependencies; no package.json change)
import test from 'node:test';
import assert from 'node:assert/strict';
import { infoAmbiente, HOST_PRODUCCION, HOST_STAGING } from './ambiente.js';

const PROD = 'https://' + HOST_PRODUCCION;
const STG = 'https://' + HOST_STAGING;

// The three cases the owner set, plus the fail-closed rest.

test('case 1: production host and no explicit non-production env -> NO banner (team phones after an OTA)', () => {
  for (const env of [undefined, '', '   ', 'sin-definir', 'production']) {
    const i = infoAmbiente(env, PROD);
    assert.equal(i.visible, false, 'env=' + JSON.stringify(env));
    assert.equal(i.alerta, false);
  }
});

test('case 2: staging host -> purple STAGING banner with the host, no alert', () => {
  for (const env of ['staging', 'sin-definir', undefined]) {
    const i = infoAmbiente(env, STG);
    assert.equal(i.visible, true);
    assert.equal(i.alerta, false);
    assert.match(i.texto, /AMBIENTE STAGING · API barberpilot-api-staging-staging\.up\.railway\.app/);
  }
});

test('case 3: explicit non-production env pointing at the production host -> RED alert with the host', () => {
  for (const env of ['staging', 'development', 'preview', 'test']) {
    const i = infoAmbiente(env, PROD);
    assert.equal(i.visible, true, env);
    assert.equal(i.alerta, true, env);
    assert.match(i.texto, /API DE PRODUCCIÓN/);
    assert.match(i.texto, new RegExp(HOST_PRODUCCION.replace(/\./g, '\\.')));
  }
});

test('an unknown host is never silent: purple banner naming the host', () => {
  const i = infoAmbiente('production', 'https://otro.example.com');
  assert.equal(i.visible, true);
  assert.equal(i.alerta, false);
  assert.match(i.texto, /API NO RECONOCIDA · otro\.example\.com/);
});

test('a malformed or missing API URL is never silent either', () => {
  assert.equal(infoAmbiente('production', 'no es una url').visible, true);
  assert.equal(infoAmbiente('production', 'no es una url').host, '(URL inválida)');
  assert.equal(infoAmbiente('production', undefined).visible, true);
});
