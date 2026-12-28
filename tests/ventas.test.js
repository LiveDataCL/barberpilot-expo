// Run: node --test tests/ventas.test.js. Reading a period: few requests, the same week everywhere, and never a silent hole.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { diasEntre, inicioSemana, ventasBarbero, ventasLocal } from '../src/services/ventas.js';

const venta = (fecha, bid = 'b1') => ({ id: fecha + bid, bid, bb: 100, propina: 10, precio: 200, pago: 'efectivo', hora: '11:00:00', fecha: fecha + 'T00:00:00.000Z' });
function servidor({ falla = () => false } = {}) {
  const pedidos = [];
  return {
    pedidos,
    get: async (ruta) => {
      pedidos.push(ruta);
      if (falla(ruta)) throw new Error('HTTP 429');
      const dia = ruta.match(/dia\?fecha=(.*)/);
      if (dia) return { ok: true, registros: [venta(dia[1]), venta(dia[1], 'b2')] };
      const r = ruta.match(/rango\?desde=(.*)&hasta=(.*)/);
      return { ok: true, registros: diasEntre(r[1], r[2]).map((f) => ({ ...venta(f), fecha: f })) };
    },
    mes: async (bid, m) => {
      pedidos.push('mes ' + m);
      if (falla(m)) throw new Error('HTTP 429');
      const fin = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
      return { ok: true, registros: diasEntre(m + '-01', m + '-' + fin).map((f) => venta(f, bid)) };
    },
  };
}

test('the whole year is 12 requests, not one per day, and every day is there once', async () => {
  const api = servidor();
  const r = await ventasBarbero(api, 'b1', '2026-01-01', '2026-12-28');
  assert.equal(api.pedidos.length, 12);
  assert.equal(r.registros.length, 362);
  assert.deepEqual(r.faltan, []);
  assert.equal(new Set(r.registros.map((x) => x.fecha)).size, 362);
});

test('a range that starts and ends mid-month keeps only its days', async () => {
  const r = await ventasBarbero(servidor(), 'b1', '2026-10-15', '2026-11-05');
  assert.equal(r.registros[0].fecha, '2026-10-15');
  assert.equal(r.registros.at(-1).fecha, '2026-11-05');
  assert.equal(r.registros.length, 22);
});

test('up to a week is read by day, only this barber, with the display date', async () => {
  const api = servidor();
  const r = await ventasBarbero(api, 'b1', '2026-12-21', '2026-12-27');
  assert.equal(api.pedidos.length, 7);
  assert.equal(r.registros.length, 7);
  assert.ok(r.registros.every((x) => x.bid === 'b1'));
  assert.equal(r.registros[0].fecha_display, '21/12/2026');
});

test('what could not be read is reported, never counted as zero in silence', async () => {
  const mes = await ventasBarbero(servidor({ falla: (x) => x === '2026-03' }), 'b1', '2026-01-01', '2026-12-28');
  assert.deepEqual(mes.faltan, ['2026-03']);
  const dia = await ventasBarbero(servidor({ falla: (x) => /12-22|12-23/.test(x) }), 'b1', '2026-12-21', '2026-12-27');
  assert.deepEqual(dia.faltan, ['2026-12-22', '2026-12-23']);
  await assert.rejects(ventasLocal(servidor({ falla: () => true }), '2026-12-01', '2026-12-28'));
});

test('the shop period is one request', async () => {
  const api = servidor();
  const r = await ventasLocal(api, '2026-12-01', '2026-12-28');
  assert.equal(api.pedidos.length, 1);
  assert.equal(r.length, 28);
  assert.equal(r[0].fecha, '2026-12-01');
});

test('"Esta semana" starts on Monday, with the local date, also late at night and on Sunday', () => {
  assert.equal(inicioSemana(new Date(2026, 11, 28, 23, 30)), '2026-12-28');
  assert.equal(inicioSemana(new Date(2027, 0, 3, 22, 0)), '2026-12-28');
  assert.equal(inicioSemana(new Date(2026, 11, 30, 0, 5)), '2026-12-28');
});

test('no screen asks one request per day for a period any more', () => {
  for (const f of ['screens/GananciasScreen', 'screens/TendenciasScreen', 'screens/SocioScreen', 'components/AnalisisMes']) {
    const s = fs.readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8');
    assert.equal(/registros\/dia/.test(s), false, f);
  }
});

test('nothing is chosen beforehand where a sale is recorded, and leaving the session is asked first', () => {
  const leer = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  for (const f of ['src/screens/RegistrarScreen.js', 'src/screens/AdminScreen.js', 'src/components/PaymentSheet.js']) {
    assert.equal(/useState\('(b1|s01|efectivo)'\)/.test(leer(f)), false, f);
  }
  assert.equal(/onPress=\{(logout|onLogout)\}/.test(leer('App.js') + leer('src/screens/ConfigScreen.js') + leer('src/screens/AdminScreen.js')), false);
  for (const f of ['src/screens/ConfigScreen.js', 'src/screens/AdminScreen.js']) assert.match(leer(f), /preguntarSalir\(onLogout\)/, f);
  assert.match(leer('src/components/BotonSalir.js'), /Alert\.alert\('Cerrar sesión', '¿Seguro que quieres salir\?'/);
});

test('"Disponible" shows the server\'s word and is not a button', () => {
  const s = fs.readFileSync(new URL('../src/screens/ColaScreen.js', import.meta.url), 'utf8');
  assert.equal(/setIsAvailable|handleToggle/.test(s), false);
  assert.match(s, /yo\.disponible/);
});
