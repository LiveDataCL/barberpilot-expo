// Run: node --test src/services/telefonoInput.test.js   (no dependencies; no package.json change)
import test from 'node:test';
import assert from 'node:assert/strict';
import { digitosDeEntrada, formatearTelefonoLive, esCompleto, telefonoCompleto, LARGO_DIGITOS } from './telefonoInput.js';

test('the length rule: 8 digits after the fixed prefix, never more', () => {
  assert.equal(LARGO_DIGITOS, 8);
  assert.equal(digitosDeEntrada('123456789'), '12345678');
  assert.equal(digitosDeEntrada('1234567890123'), '12345678');
});

test('digits only: letters, spaces and symbols are dropped', () => {
  assert.equal(digitosDeEntrada('a1-2 3.4x'), '1234');
  assert.equal(digitosDeEntrada('abc'), '');
  assert.equal(digitosDeEntrada(null), '');
  assert.equal(digitosDeEntrada(undefined), '');
});

test('a pasted full number is reduced to its 8 digits (country and mobile prefix removed)', () => {
  assert.equal(digitosDeEntrada('+56 9 1234 5678'), '12345678');
  assert.equal(digitosDeEntrada('+56988881035'), '88881035');
  assert.equal(digitosDeEntrada('56988881035'), '88881035');
});

test('live formatting: "+56 9" with the digits grouped 4 + 4, as they are typed', () => {
  assert.equal(formatearTelefonoLive(''), '+56 9');
  assert.equal(formatearTelefonoLive('1'), '+56 9 1');
  assert.equal(formatearTelefonoLive('1234'), '+56 9 1234');
  assert.equal(formatearTelefonoLive('12345'), '+56 9 1234 5');
  assert.equal(formatearTelefonoLive('12345678'), '+56 9 1234 5678');
  assert.equal(formatearTelefonoLive('123456789'), '+56 9 1234 5678', 'the ninth digit is not shown');
});

test('complete only with all 8 digits: the auto-preview may run only then', () => {
  assert.equal(esCompleto('1234567'), false);
  assert.equal(esCompleto('12345678'), true);
  assert.equal(esCompleto('+56 9 1234 5678'), true);
  assert.equal(esCompleto(''), false);
});

test('the number sent is +569 followed by the 8 digits, and never a partial number', () => {
  assert.equal(telefonoCompleto('88881035'), '+5698888' + '1035');
  assert.equal(telefonoCompleto('1234567'), null);
  assert.equal(telefonoCompleto(''), null);
});

// Static guard (node cannot render React Native): the phone field is numeric only and never offers the autofill bar.
import { readFileSync } from 'node:fs';
test('the phone field: numeric keyboard only, no autofill, no symbols keyboard (static guard on the component)', () => {
  const src = readFileSync(new URL('../components/CampoTelefono.js', import.meta.url), 'utf8');
  assert.match(src, /keyboardType="number-pad"/);
  assert.match(src, /inputMode="numeric"/);
  assert.match(src, /autoComplete="off"/);
  assert.match(src, /importantForAutofill="no"/);
  assert.match(src, /textContentType="none"/);
  assert.doesNotMatch(src, /phone-pad/);
});
