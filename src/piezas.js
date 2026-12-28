// Which 3D piece goes with each thing. Pure (no React Native import), so the node tests can read it. The pictures are in components/Pieza.js.
// A piece only accompanies its word: the text always says it too, so a missing picture or a new service never hides anything.
const plano = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// By the words of the name, because each shop writes its own catalogue. The first rule that fits wins; a name that says nothing known gets the pole.
const REGLAS = [
  [/tinte|matizad|color|decolor|mechas|ganas|canas/, 'tinte'],
  [/cort.*barb|barb.*cort|combo|completo/, 'combo'],
  [/cort.*cej|cej.*cort/, 'tijeras'],
  [/perfilad.*barb|afeitad|navaja/, 'navaja'],
  [/barb/, 'brocha'],
  [/ceja/, 'pinza'],
  [/perfilad|maquina|rapad|degrad|fade/, 'maquina'],
  [/cort|pelo|cabello|nino/, 'tijeras'],
];
export function piezaServicio(nombre) {
  const n = plano(nombre);
  const hit = REGLAS.find(([re]) => re.test(n));
  return hit ? hit[1] : 'poste';
}

export const piezaPago = (clave) => ({ efectivo: 'billetes', transferencia: 'celular' }[clave] || 'tarjeta');

// The chair says the server's state: gold = busy now, blue = someone waits for it, green = free, grey = the barber is out.
export const piezaSilla = (estado) => 'silla-' + ({ cortando: 'oro', espera: 'azul', siguiente: 'verde', disponible: 'verde' }[estado] || 'gris');

// Searching the list: every word typed has to be in the name, in any order, without minding accents or capitals. "Especial" answers to its shown name.
export function filtrarServicios(servicios, texto) {
  const palabras = plano(texto).split(/\s+/).filter(Boolean);
  return palabras.length === 0 ? servicios : servicios.filter((x) => { const n = plano(x.id === 'custom' ? x.nom + ' servicio personalizado' : x.nom); return palabras.every((w) => n.includes(w)); });
}
