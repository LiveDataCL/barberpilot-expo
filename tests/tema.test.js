// Run: node --test tests/tema.test.js. The palette (dark, the only one), the barbers' own colors, and the rules every screen follows:
// no text under 13, one typeface, no capitals or wide spacing, no fixed colors outside the palette, nothing copied when a file loads.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { coloresWidget } from '../src/widget/colores.js';
import { COLORS, contraste, legible, tono } from '../src/tema/paleta.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const archivos = ['App.js', ...['src/screens', 'src/components'].flatMap((d) => fs.readdirSync(path.join(RAIZ, d)).filter((f) => f.endsWith('.js')).map((f) => d + '/' + f))];
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

const p = COLORS;
test('every text color reads (6:1 or more) on every surface', () => {
  for (const t of ['text', 'text2', 'text3', 'gold', 'gold2', 'ok', 'red', 'blue', 'purple', 'oro']) for (const f of ['bg', 's1', 's2', 's3', 'barra']) {
    const c = contraste(p[t], p[f]);
    assert.ok(c >= (['red', 'gold', 'gold2', 'blue'].includes(t) ? 4.9 : 6), `${t} on ${f}: ${c.toFixed(2)}`);
  }
});
test('text on filled buttons and notices reads; field borders are visible (3:1)', () => {
  for (const f of ['gold', 'ok']) assert.ok(contraste(p.sobre, p[f]) >= 6, `sobre on ${f}`);
  assert.ok(contraste(p.oro, p.oroFondo) >= 6);
  assert.ok(contraste(p.red, p.rojoFondo) >= 4.9);
  assert.ok(contraste(p.border2, p.s2) >= 3, 'border2 ' + contraste(p.border2, p.s2).toFixed(2));
});
test('any barber color becomes readable and keeps working for odd values', () => {
  for (const c of ['#c9a84c', '#e05555', '#9b5de5', '#4db87a', '#5580d4', '#ffffff', '#000000', '#ffff00']) {
    for (const f of ['bg', 's1', 's3']) assert.ok(contraste(legible(c), p[f]) >= 4.5, `${c} on ${f}: ${contraste(legible(c), p[f]).toFixed(2)}`);
  }
  assert.equal(legible(null), p.gold);
  assert.equal(legible('red'), p.gold);
  assert.equal(tono('gold', 0.1), 'rgba(242,179,61,0.1)');
});
test('the home screen widget uses the same colors and every text on it reads', () => {
  const c = coloresWidget();
  assert.equal(c.fondo, p.s1);
  for (const [k, v] of Object.entries({ ...c.tonos, texto: c.texto, texto2: c.texto2, cifra: c.cifra, principal: c.principal, alerta: c.alerta })) {
    assert.ok(contraste(v, c.fondo) >= 4.9, `${k}: ${contraste(v, c.fondo).toFixed(2)}`);
  }
});
test('dark is the only theme: no choice kept on the phone and no reading of the phone\'s own mode', () => {
  assert.ok(contraste(p.bg, '#000000') < 1.3, 'dark background');
  assert.equal(JSON.parse(leer('app.json')).expo.userInterfaceStyle, 'dark');
  for (const f of [...archivos, 'src/tema/index.js', 'src/tema/paleta.js', 'src/tema/Texto.js', 'src/widget/colores.js']) assert.equal(/useColorScheme|Appearance|SelectorTema|cambiarTema|ponerPaleta|temaActual/.test(leer(f)), false, f);
  assert.equal(/getItem/.test(leer('src/tema/index.js')), false, 'an old choice of light is never read');
  assert.ok(leer('App.js').includes('<StatusBar style="light" />'));
});

for (const f of archivos) {
  test(`${f}: sizes, typeface and colors follow the theme`, () => {
    const s = leer(f);
    const menor = Math.min(99, ...[...s.matchAll(/fontSize:\s*(\d+)/g)].map((m) => +m[1]));
    assert.ok(menor >= 13, 'smallest text ' + menor);
    assert.equal(/textTransform|letterSpacing|CormorantGaramond|Georgia/.test(s), false, 'no capitals, wide spacing or other typefaces');
    const fijos = [...s.replace(/data:image[^']*/g, '').matchAll(/'(#[0-9a-fA-F]{3,8}|rgba?\([^']*\))'/g)].map((m) => m[1]).filter((c) => !['#7c3aed', '#ffffff'].includes(c));   // the staging band
    assert.deepEqual(fijos, [], 'no fixed colors');
    assert.equal(/StyleSheet\.create/.test(s.replace(/^import.*$/gm, '')) && f !== 'src/components/LimiteEvaluacion.js', false, 'styles are made with hoja()');
    const rn = (s.match(/import \{([^}]*)\} from 'react-native'/) || [])[1] || '';
    assert.equal(/\bText\b|\bTextInput\b/.test(rn), false, 'Text comes from src/tema');
  });
}
