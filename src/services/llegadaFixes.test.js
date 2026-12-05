// Run: node --test src/services/llegadaFixes.test.js   (no dependencies; no package.json change)
// Staff test report 7: wording ("llegada", not "presencia"), the day-cap reason, the mismatch options, one result message.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './presenciaLogica.js';

test('mismatch options: the queue customer\'s stamp is offered only when the server lists it, and first', () => {
  const payload = {
    opciones: ['cola', 'presencia', 'ninguno'],
    cola: { nombre: 'Ana', ultimos4: '1040', puede_sumar: true },
    presencia: { nombre: 'Beto', ultimos4: '1039' },
  };
  const o = L.opcionesDeConflicto(payload);
  assert.deepEqual(o.map((x) => x.tipo), ['cola', 'presencia', 'ninguno']);
  assert.equal(o[0].texto, 'Sumar a Ana · ••••1040');
  assert.equal(o[1].texto, 'Sumar a Beto · ••••1039');
  assert.equal(o[2].texto, 'No sumar');
});

test('mismatch options: when the queue customer cannot stamp, that option is absent (only the arrival\'s owner and "No sumar")', () => {
  const payload = {
    opciones: ['presencia', 'ninguno'],
    cola: { nombre: 'Ana', ultimos4: '1040', puede_sumar: false },
    presencia: { nombre: 'Beto', ultimos4: '1039' },
  };
  const o = L.opcionesDeConflicto(payload);
  assert.deepEqual(o.map((x) => x.tipo), ['presencia', 'ninguno']);
  assert.ok(!o.some((x) => /Ana/.test(x.texto)), 'the queue customer is not offered');
});

test('mismatch options: without a list from the server, only the safe choices are offered', () => {
  const o = L.opcionesDeConflicto({ cola: { nombre: 'Ana', ultimos4: '1040' }, presencia: { nombre: 'Beto', ultimos4: '1039' } });
  assert.deepEqual(o.map((x) => x.tipo), ['presencia', 'ninguno']);
});

test('mismatch options: an unknown option from the server is never shown, including inherited object keys', () => {
  const o = L.opcionesDeConflicto({ opciones: ['cola', 'algo_nuevo', 'ninguno', 'constructor', 'toString'], cola: { nombre: 'Ana' } });
  assert.deepEqual(o.map((x) => x.tipo), ['cola', 'ninguno']);
});

test('mismatch title and detail use the staff wording ("llegada")', () => {
  assert.equal(L.TITULO_CONFLICTO, 'La llegada no coincide con el cliente de la silla');
  const c = L.esConflictoDeLealtad(409, { error: 'loyalty_mismatch' });
  assert.equal(c.detalle, 'Elige a quién se suma el sello.');
});

test('no staff-facing text in these helpers says "presencia" (the word is an identifier only)', () => {
  const textos = [
    L.TITULO_CONFLICTO,
    L.TEXTO_ENTRADA_ABIERTA,
    ...L.opcionesDeConflicto({ opciones: ['cola', 'presencia', 'ninguno'], cola: { nombre: 'A' }, presencia: { nombre: 'B' } }).map((x) => x.texto),
    L.textoLealtadCobro({ resultado: 'dia_ya_sellado', nombre: 'Ana' }),
    L.esConflictoDeLealtad(409, { error: 'loyalty_mismatch' }).detalle,
  ];
  for (const t of textos) assert.doesNotMatch(t, /presencia/i, t);
});

test('day cap: the reason names the customer and says the limit', () => {
  assert.equal(L.textoLealtadCobro({ resultado: 'dia_ya_sellado', nombre: 'Ana' }), 'Fidelidad: Ana ya recibió su sello hoy (máximo uno por día)');
  assert.equal(L.textoLealtadCobro({ resultado: 'dia_ya_sellado' }), 'Fidelidad: este cliente ya recibió su sello hoy (máximo uno por día)');
});

test('a refused "cola" choice has its own reason text (never a blank result)', () => {
  assert.equal(L.textoLealtadCobro({ resultado: 'cola_no_puede_sellar' }), 'Fidelidad: sin sello, ese cliente no puede recibir sello hoy');
});

test('"no hay llegada registrada" is used only when there truly is no arrival', () => {
  assert.match(L.textoLealtadCobro({ resultado: 'sin_presencia' }), /no hay llegada registrada/);
  assert.doesNotMatch(L.textoLealtadCobro({ resultado: 'dia_ya_sellado', nombre: 'Ana' }), /no hay llegada/);
});

test('one result message for both paths: with the barber amount, and the loyalty line when there is one', () => {
  const resumen = { textoMonto: '$13.000', textoBarbero: '$6.500' };
  assert.equal(L.textoCobroRegistrado(resumen, ''), '$13.000 · barbero $6.500. La silla queda libre.');
  assert.equal(L.textoCobroRegistrado(resumen, 'Fidelidad: sello 2/4'), '$13.000 · barbero $6.500. La silla queda libre.\nFidelidad: sello 2/4');
});

test('Recepción warning text is exact', () => {
  assert.equal(L.TEXTO_ENTRADA_ABIERTA, 'Este cliente ya tiene una entrada abierta hoy');
});

import { readFileSync } from 'node:fs';

test('the duplicate warning names the customer and the barber, and asks the question', () => {
  assert.equal(L.textoAvisoEntradaAbierta('QA', 'Didian'), 'QA ya está en la fila con Didian. ¿Registrar otra entrada de todas formas?');
});

test('the duplicate warning stays generic when the server sends no name or barber', () => {
  assert.equal(L.textoAvisoEntradaAbierta(null, null), 'Este cliente ya está en la fila. ¿Registrar otra entrada de todas formas?');
});

// Static guard (node cannot render React Native): the Recepción confirmation has no timer that clears it, and it has an OK button.
test('the Recepción confirmation stays until OK: no timer clears it, and an OK button clears it', () => {
  const src = readFileSync(new URL('../screens/AdminScreen.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /setTimeout\(\(\) => setRecResultado\(null\)/, 'no auto-dismiss timer');
  assert.match(src, /onPress=\{\(\) => setRecResultado\(null\)\}/, 'the OK button clears the confirmation');
  assert.match(src, /lineaLealtad/, 'the loyalty line is its own block');
});

// Cobrar: a typed phone that is not registered as an arrival is asked about before the sale closes.
test('the unregistered-phone question is asked only when a complete phone was typed and the arrival is not registered', () => {
  assert.equal(L.debeOfrecerRegistroManual('+56988881030', null), true, 'typed, nothing chosen: ask');
  assert.equal(L.debeOfrecerRegistroManual('+56988881030', 'sin'), true, 'typed, "sin sello" chosen: still ask');
  assert.equal(L.debeOfrecerRegistroManual('+56988881030', 'presencia'), true, 'typed, another presence chosen: ask');
  assert.equal(L.debeOfrecerRegistroManual('+56988881030', 'manual'), false, 'the arrival is registered: nothing to ask');
  assert.equal(L.debeOfrecerRegistroManual(null, null), false, 'no phone typed: nothing to ask');
});
test('the question text and the "no arrival registered" result text are exact', () => {
  assert.equal(L.textoPreguntaRegistroManual('Ana', '1030'), '¿Registrar la llegada de Ana ••••1030 y sumar el sello?');
  assert.equal(L.TEXTO_SIN_SELLO_MANUAL, 'Fidelidad: sin sello: no se registró la llegada manual');
});
test('static guards: the confirm asks before closing, the preview sits above the big number, the Alert offers both answers', () => {
  const screen = readFileSync(new URL('../screens/AdminScreen.js', import.meta.url), 'utf8');
  const campo = readFileSync(new URL('../components/CampoTelefono.js', import.meta.url), 'utf8');
  assert.match(screen, /debeOfrecerRegistroManual\(tecleado, tipoActual\)/, 'confirm checks the typed phone');
  assert.match(screen, /text: 'Cobrar sin sello'/, 'the second answer closes without the stamp');
  assert.match(screen, /onPress=\{\(\) => confirmarCobro\(\)\}/, 'the confirm button passes no event as options');
  assert.match(screen, /aviso=\{cobroManualPrev\}/, 'the preview is passed to the phone field');
  assert.ok(campo.indexOf('{!!aviso &&') < campo.indexOf("formatearTelefonoLive(actual)}\n      </Text>") || campo.indexOf('{!!aviso &&') < campo.indexOf('{formatearTelefonoLive(actual)}'), 'the preview is rendered above the big number');
});

// Day cap: a customer who already stamped today. The text names them; the cobro completes without a stamp.
test('the day-cap text is exact and the closing outcome shows it (never "no hay llegada")', () => {
  assert.equal(L.textoYaSelloHoy('Rosa'), 'Fidelidad: Rosa ya recibió su sello hoy (máximo uno por día)');
  assert.equal(L.textoLealtadCobro({ resultado: 'ya_sello_hoy', nombre: 'Rosa' }), 'Fidelidad: Rosa ya recibió su sello hoy (máximo uno por día)');
  assert.equal(L.textoLealtadCobro({ resultado: 'ya_sello_hoy' }), 'Fidelidad: este cliente ya recibió su sello hoy (máximo uno por día)');
  assert.doesNotMatch(L.textoLealtadCobro({ resultado: 'ya_sello_hoy', nombre: 'Rosa' }), /no hay llegada/);
});
test('static guard: the screen handles the day-cap answer in the preview, Verificar, the confirm and "Sí"', () => {
  const screen = readFileSync(new URL('../screens/AdminScreen.js', import.meta.url), 'utf8');
  assert.match(screen, /j\.ya_sello_hoy/, 'the preview reads the day-cap flag');
  assert.match(screen, /c\.error === 'ya_sello_hoy'/, 'Verificar and "Sí" treat the 409 as an answer, not a failure');
  assert.match(screen, /yaSelloNombre: vista\.nombre/, 'Confirmar closes without asking about a new arrival');
  assert.match(screen, /opciones\.yaSelloNombre \? textoYaSelloHoy/, 'the result shows the day-cap text');
});

test('mismatch resend: the choice the closing was sent with is resent (not the sheet state, which is empty on the "Sí" path)', async () => {
  const { readFileSync } = await import('node:fs');
  const screen = readFileSync(new URL('../screens/AdminScreen.js', import.meta.url), 'utf8');
  assert.match(screen, /onPress: \(\) => reenviarCobroConEleccion\(base, o\.tipo, est, eleccionUsada\)/, 'the mismatch buttons pass the choice of this closing');
  assert.match(screen, /const reenviarCobroConEleccion = async \(base, tipo, est, eleccion\) => \{/, 'the resend takes that choice as a parameter');
  assert.match(screen, /cuerpoReenvioConEleccion\(base, eleccion, tipo\)/, 'and sends it through the pure resend function, not cobroEleccion');
  assert.doesNotMatch(screen, /cobroEleccion, tipo\)|cuerpoConLealtad\(base, cobroEleccion\)/, 'the stale state is no longer read on resend');
});

// Behavior, not source text: the "Sí" path closes with the arrival's presence; the server answers a mismatch; the staff pick an
// option; the resent body must carry the arrival's presence id and the picked option (owner retest 2026-12-05, defect 1).
test('resend after "Sí": the chosen option is sent with the arrival\'s presence id, through the real dialog options', () => {
  const base = { queue_id: 358, bid: 'b1', pago: 'efectivo', propina: 0 };
  const eleccionSi = { tipo: 'manual', presencia_id: 22 };   // what confirmarCobro sent on "Sí"
  const conPresencia = { ok: false, error: 'loyalty_mismatch', opciones: ['cola', 'presencia', 'ninguno'],
    cola: { nombre: 'Ana', ultimos4: '1040', puede_sumar: true }, presencia: { nombre: 'Beto', ultimos4: '1039' } };
  const opciones = L.opcionesDeConflicto(conPresencia);
  const elegida = opciones.find((o) => o.tipo === 'presencia');
  assert.ok(elegida, 'the arrival option is offered');
  assert.deepEqual(L.cuerpoReenvioConEleccion(base, eleccionSi, elegida.tipo),
    { ...base, loyalty_presence_id: 22, loyalty_mismatch_choice: 'presencia' });

  // The queue customer chosen: the same arrival id is still sent, with the 'cola' choice (the server then stamps the queue customer).
  const elegidaCola = opciones.find((o) => o.tipo === 'cola');
  assert.deepEqual(L.cuerpoReenvioConEleccion(base, eleccionSi, elegidaCola.tipo),
    { ...base, loyalty_presence_id: 22, loyalty_mismatch_choice: 'cola' });
});

test('resend: "No sumar" keeps the choice of the closing (no stamp) and never invents a presence id', () => {
  const base = { queue_id: 358, bid: 'b1', pago: 'efectivo', propina: 0 };
  assert.deepEqual(L.cuerpoReenvioConEleccion(base, { tipo: 'sin' }, 'ninguno'),
    { ...base, loyalty_sin_sello: true, loyalty_mismatch_choice: 'ninguno' });
  assert.deepEqual(L.cuerpoReenvioConEleccion(base, null, 'cola'), { ...base, loyalty_mismatch_choice: 'cola' });
});

// Defect 2 (owner retest 2026-12-05): a typed phone of a member who may already have stamped today must reach the server as
// loyalty_manual_phone, so the server decides (mismatch dialog or the day cap). A silent 'sin' drops the queue customer's stamp.
test('capped typed phone: the closing carries loyalty_manual_phone (never a silent "sin")', () => {
  const base = { queue_id: 358, bid: 'b1', pago: 'efectivo', propina: 0 };
  assert.deepEqual(L.cuerpoConLealtad(base, { tipo: 'telefono', telefono: '+56988881036' }),
    { ...base, loyalty_manual_phone: '+56988881036' });
  assert.deepEqual(L.cuerpoReenvioConEleccion(base, { tipo: 'telefono', telefono: '+56988881036' }, 'cola'),
    { ...base, loyalty_manual_phone: '+56988881036', loyalty_mismatch_choice: 'cola' });
  assert.deepEqual(L.cuerpoConLealtad(base, { tipo: 'telefono' }), base, 'no phone, nothing sent');
});

test('capped typed phone: the three paths (Verificar, Confirmar, "Sí") no longer send the "sin" choice', async () => {
  const { readFileSync } = await import('node:fs');
  const screen = readFileSync(new URL('../screens/AdminScreen.js', import.meta.url), 'utf8');
  assert.doesNotMatch(screen, /tipo: 'sin' \}, noRegistrada: false, yaSelloNombre/, 'Confirmar and "Sí" do not close silently');
  assert.doesNotMatch(screen, /setCobroEleccion\(\{ tipo: 'sin' \}\); return; \}/, 'Verificar does not set "sin" for a capped phone');
  assert.equal((screen.match(/tipo: 'telefono', telefono/g) || []).length, 3, 'the three capped paths send the phone');
});
