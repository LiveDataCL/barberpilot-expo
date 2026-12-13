// Security step 0b: every App call to a route that needs a logged-in user goes through fetchAutenticado (sends the
// session token). Reads the source only; no network, no installs. Run: node tests/sesion_rutas_0b.test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const RAIZ = path.join(__dirname, '..');
const archivos = ['App.js'];
(function recorrer(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) recorrer(p);
    else if (f.name.endsWith('.js')) archivos.push(path.relative(RAIZ, p));
  }
})(path.join(RAIZ, 'src'));

// Routes the API locks in step 0b (and the ones already locked that the App calls). A bare fetch to any of them
// would reach the server without the session and be refused.
const RUTAS_CON_SESION = ['/queue/control/checkin', '/push/test', '/push/token', '/clientes`', '/clientes\'', '/registros/'];

let fallos = 0, revisadas = 0;
for (const rel of archivos) {
  const lineas = fs.readFileSync(path.join(RAIZ, rel), 'utf8').split('\n');
  lineas.forEach((l, i) => {
    // The call and its URL can be split over two lines: look at this line and the next.
    const tramo = l + ' ' + (lineas[i + 1] || '');
    if (!/(^|[^A-Za-z])fetch\(/.test(l) || /fetchAutenticado\(/.test(l)) return;
    for (const r of RUTAS_CON_SESION) {
      if (tramo.includes(r)) { fallos++; console.error(`✗ ${rel}:${i + 1} llama ${r} sin sesión`); }
    }
  });
  revisadas++;
}

// And the calls this change moved are really on fetchAutenticado.
const debe = {
  'src/screens/AdminScreen.js': ["fetchAutenticado('/queue/control/checkin'", "fetchAutenticado('/push/test'"],
  'src/screens/ConfigScreen.js': ["fetchAutenticado('/push/test'"],
  'App.js': ["'/push/token'"],
  'src/screens/RegistrarScreen.js': ["fetchAutenticado('/clientes'", 'fetchAutenticado(`/registros/${regId}/cliente`'],
};
for (const [rel, trozos] of Object.entries(debe)) {
  const s = fs.readFileSync(path.join(RAIZ, rel), 'utf8');
  for (const t of trozos) {
    try { assert.ok(s.includes(t), `${rel} no contiene ${t}`); } catch (e) { fallos++; console.error('✗ ' + e.message); }
  }
}
// Recepción shows the session message on 401 instead of a raw error.
assert.ok(/resp\.status === 401[\s\S]{0,80}MSG_SESION/.test(fs.readFileSync(path.join(RAIZ, 'src/screens/AdminScreen.js'), 'utf8')), 'Recepción no muestra MSG_SESION en 401');

if (fallos) { console.error(`sesion_rutas_0b: ${fallos} fallo(s)`); process.exit(1); }
console.log(`sesion_rutas_0b: OK (${revisadas} archivos revisados)`);
