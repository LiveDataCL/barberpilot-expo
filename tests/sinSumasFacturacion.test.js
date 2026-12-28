// Run: node --test tests/sinSumasFacturacion.test.js
// A barber session never sees a SUM of billed amounts (his own or the shop's). Individual sale prices and
// "Ticket prom." are allowed. Checked from the source (the screens are React components).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resumirVentas } from '../src/services/ganancias.js';

const leer = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('Progreso: the monthly card is the barber\'s earnings, titled "Tus ganancias por mes"', () => {
  const src = leer('src/screens/ProgresoScreen.js');
  assert.match(src, /Tus ganancias por mes/);
  assert.equal(/INGRESOS POR MES/.test(src), false, 'old title gone');
  assert.match(src, /bb:\s+r\.a_cobrar/, 'the bar value is the server\'s earnings (a_cobrar = Σ bb + propina)');
});

test('Progreso: the billed total (facturado) is not read or stored by the screen', () => {
  const src = leer('src/screens/ProgresoScreen.js');
  assert.equal(/facturado/.test(src), false);
  assert.equal(/fact\s*:/.test(src), false, 'no billed field in the state');
  assert.equal(/Ingresos/.test(src), false, 'no "Ingresos" label left on the barber card (variation, table)');
});

test('Ganancias: every figure is earnings (bb + propina); no billed sum is kept or shown', () => {
  const src = leer('src/screens/GananciasScreen.js');
  assert.match(src, /\$\{fmt\(v\.gan\)\}/, 'the amount per method is the earnings');
  assert.match(src, /% de tus ganancias/);
  assert.equal(/\bfact\b|facturado|r\.precio/.test(src), false, 'no billed figure on the screen');
  assert.match(leer('src/screens/MetaBanner.js'), /Mis ganancias/);
  const r = resumirVentas([{ snom: 'Corte', precio: 12000, bb: 6000, propina: 1000, pago: 'efectivo', hora: '10:30' }]);
  assert.deepEqual(Object.keys(r).filter((k) => /fact|cobrado|total/i.test(k)), [], 'the summary has no billed total');
});

test('Tendencias: the displayed sums are earnings (bb + propina), not billed', () => {
  const ten = leer('src/screens/TendenciasScreen.js');
  assert.match(ten, /const ingreso = \(reg\.bb \|\| 0\) \+ \(reg\.propina \|\| 0\);/);
  assert.match(ten, /Ganancias por hora/);
});

test('Ahora: the billed total is not read by the screen; the notification gets the earnings', () => {
  const src = leer('src/screens/ColaScreen.js');
  assert.equal(/facturado/.test(src), false);
  assert.match(src, /updateDayNotification\(barbero, r\.n, null, r\.ganado\);/);
});

test('the payment sheet (shown only to barber sessions, from Cola) has no "Negocio" shop-share row', () => {
  const src = leer('src/components/PaymentSheet.js');
  assert.equal(/Negocio/.test(src), false, 'the shop share is not displayed');
  assert.match(src, /Barbero \(comisión\)/, 'the barber\'s own commission row stays');
  const ref = leer('src/screens/ColaScreen.js');
  assert.match(ref, /<PaymentSheet/, 'the sheet is used from the barber Cola screen');
});

test('the day notification shows the earnings figure, not the billed day total', () => {
  const src = leer('src/services/DayNotification.js');
  assert.match(src, /Math\.round\(cobra\)/, 'the body uses the earnings argument');
  assert.equal(/factura/.test(src.replace(/export async function updateDayNotification\(barbero, n, factura, cobra\)/, '')), false, 'the billed argument is not shown');
});
