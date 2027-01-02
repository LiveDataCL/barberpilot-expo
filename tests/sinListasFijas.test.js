// Run: node --test tests/sinListasFijas.test.js. The App has no service, price, barber or goal of any shop written in it: they come from the server or
// from the last answer it gave, with its date, and without either the screens say so.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { serviciosDesdeServidor, serviciosDe, haySoloEspecial, avisoCatalogo, textoSinServicios, cuando } from '../src/services/catalogo.js';
import { getMetaBarbero } from '../src/services/metas.js';

const leer = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = leer('App.js'), admin = leer('src/screens/AdminScreen.js');
const LISTA = serviciosDesdeServidor([{ servicio_id: 'x1', nombre_canonico: 'Rapado', precio_activo: 7100 }]);
const FECHA = new Date(2026, 0, 5, 9, 7).toISOString();

test('no list of services, barbers or goals in the code', () => {
  const archivos = ['App.js', ...['constants', 'services', 'screens', 'components', 'hooks'].flatMap((d) => fs.readdirSync(new URL('../src/' + d + '/', import.meta.url)).map((f) => 'src/' + d + '/' + f))];
  for (const f of archivos) {
    const t = leer(f);
    assert.equal(/SERVICIOS_FALLBACK|BARBEROS_FALLBACK|TODOS_PERFILES|METAS_NEGOCIO/.test(t), false, f);
    assert.equal(/nom(bre)?:\s*'[^']+',\s*precio:\s*[1-9]/.test(t), false, 'a price written in ' + f);
    assert.equal(/'20\d\d-\d\d':\s*\d{6,}/.test(t), false, 'a monthly goal written in ' + f);
  }
});

test('the list is the server\'s; without it only the service typed by hand is left', () => {
  assert.deepEqual(serviciosDe({ servicios: LISTA }), [{ id: 'x1', nom: 'Rapado', precio: 7100 }, { id: 'custom', nom: 'Especial…', precio: 0 }]);
  for (const c of [null, undefined, {}, { servicios: null }, { servicios: [] }]) assert.deepEqual(serviciosDe(c).map((s) => s.id), ['custom']);
  assert.equal(haySoloEspecial(serviciosDe(null)), true); assert.equal(haySoloEspecial(LISTA), false);
});

test('the banner says how old the list is, or that there is none', () => {
  assert.equal(avisoCatalogo({ servicios: LISTA, error: false }), null); assert.equal(avisoCatalogo(null), null);
  assert.match(avisoCatalogo({ servicios: LISTA, error: true, actualizadoEn: FECHA }), /guardados el 05\/01 a las 09:07\. Toca para reintentar$/);
  assert.match(avisoCatalogo({ servicios: LISTA, error: true, actualizadoEn: null }), /guardados en este teléfono/);
  assert.match(avisoCatalogo({ servicios: null, error: true }), /no se pudieron cargar los servicios y precios/);
  assert.equal(cuando('x'), null);
  assert.equal(textoSinServicios({ cargando: true }), 'Cargando servicios…'); assert.equal(textoSinServicios({ cargando: false }), 'Sin servicios: revisa la conexión');
});

test('the admin sees the banner too, and both can ask again', () => {
  assert.equal(app.split('{avisoLista}').length - 1, 2); assert.match(app, /\{avisoLista\}\s*<AdminScreen/);
  assert.match(app, /onPress=\{cargarCatalogo\}/); assert.match(app, /e === 'active'\) cargarCatalogo\(\)/);
  assert.equal(admin.split('sinLista={textoSinServicios(catalogo)}').length - 1, 2);
});

test('the goal is the server\'s or none', () => {
  const c = { meta: { facturacion_meta_calculada: 6000000, barberos_activos: 4 }, calendario: { dias_habiles_crudos: 25 } };
  assert.deepEqual(['hoy', 'semana', 'mes'].map((p) => getMetaBarbero(p, c)), [30000, 180000, 750000]);
  for (const x of [null, {}, { meta: null, calendario: null }, { ...c, meta: { ...c.meta, barberos_activos: 0 } }, { ...c, calendario: {} }, { ...c, meta: { barberos_activos: 4 } }]) assert.equal(getMetaBarbero('mes', x), null);
  assert.match(leer('src/screens/MetaBanner.js'), /=== null\) return <SinMeta/);
});

test('no shop and no person of a shop is written in the app, and no request names one: each server knows whose it is', () => {
  const dir = (d) => fs.readdirSync(new URL('../' + d + '/', import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dir(d + '/' + e.name) : /\.jsx?$/.test(e.name) ? [d + '/' + e.name] : []));
  const malas = ['App.js', ...dir('src')].flatMap((a) => leer(a).split('\n').flatMap((l, i) => (/saulfino|sa[uú]l fino|sal[oó]n\s?men|maip[uú]|didian|steven|angie|emerson|winder|tenant_id:|[?&]tenant=/i.test(l) ? [a + ':' + (i + 1)] : [])));
  assert.deepEqual(malas, []);
});
