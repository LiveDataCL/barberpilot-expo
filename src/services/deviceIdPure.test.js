// Run: node --test src/services/deviceIdPure.test.js   (no dependencies; no package.json change)
import test from 'node:test';
import assert from 'node:assert/strict';
import { generarIdDispositivo, cabeceraDispositivo, MAX_LARGO_DISPOSITIVO } from './deviceIdPure.js';

test('the generated id is an App id and differs on each generation', () => {
  const a = generarIdDispositivo(), b = generarIdDispositivo();
  assert.match(a, /^app-[0-9a-z]+-[0-9a-z]+$/);
  assert.notEqual(a, b);
});

test('the header carries the id as X-Device-Id', () => {
  assert.deepEqual(cabeceraDispositivo('app-abc-123'), { 'X-Device-Id': 'app-abc-123' });
});

test('no id, no header: the server falls back to the session\'s device, never to a guess', () => {
  assert.deepEqual(cabeceraDispositivo(null), {});
  assert.deepEqual(cabeceraDispositivo(undefined), {});
  assert.deepEqual(cabeceraDispositivo(''), {});
  assert.deepEqual(cabeceraDispositivo(42), {});
});

test('the header is cut at the server\'s limit (100 characters)', () => {
  const largo = 'x'.repeat(150);
  assert.equal(cabeceraDispositivo(largo)['X-Device-Id'].length, MAX_LARGO_DISPOSITIVO);
});
