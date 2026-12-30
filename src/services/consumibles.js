// Consumables (admin) and "Mis productos" (each barber): the calls and the words. Pure except pedir(), which gets the fetch it uses, so the node
// tests read it all. The server does the counting (barberpilot-api, services/consumibles.js); here nothing is worked out again.
const ERROR_RED = 'Sin conexión. No se guardó nada, intenta de nuevo.';

// One call. Gives back the server's answer, or throws an Error whose text can be shown as it is.
export async function pedir(fetchAut, ruta, metodo = 'GET', cuerpo) {
  let r, j;
  try {
    r = await fetchAut(ruta, metodo === 'GET' ? {} : { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo || {}) });
    j = await r.json().catch(() => null);
  } catch { throw new Error(metodo === 'GET' ? 'Sin conexión. Desliza hacia abajo para intentar de nuevo.' : ERROR_RED); }
  if (r.ok && j && j.ok) return j;
  if (r.status === 401) throw new Error('Tu sesión se cerró. Vuelve a entrar para seguir.');
  if (r.status === 404 && !(j && j.detalle)) throw new Error('El servidor todavía no tiene esta función.');
  throw new Error((j && j.detalle) || 'No se pudo completar. Intenta de nuevo.');
}

// One per form opened: if the answer gets lost and the button is tapped again, the server sees the same key and does not record twice.
export const claveNueva = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12).padEnd(10, '0');

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const diaCorto = (f) => parseInt(f.slice(8, 10), 10) + ' ' + MESES[parseInt(f.slice(5, 7), 10) - 1];
const restar = (f, n) => new Date(Date.parse(f + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
export const ayerDe = (hoy) => restar(hoy, 1);
// "5/12" typed by hand → the last 5 December, never a future day. null while it is not a date.
export function fechaEscrita(texto, hoy) {
  const m = String(texto || '').trim().match(/^(\d{1,2})[/\-. ](\d{1,2})$/);
  if (!m) return null;
  for (const anio of [Number(hoy.slice(0, 4)), Number(hoy.slice(0, 4)) - 1]) {
    const f = anio + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    const d = new Date(f + 'T12:00:00Z');
    if (!isNaN(d) && d.toISOString().slice(0, 10) === f && f <= hoy) return f;
  }
  return null;
}
export const mesVecino = (mes, n) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); };

export const SE_USA_EN = [
  { id: 'corte', texto: 'Cortes', uno: 'corte', varios: 'cortes' },
  { id: 'barba', texto: 'Barbas', uno: 'barba', varios: 'barbas' },
  { id: 'corte_o_barba', texto: 'Cortes y barbas', uno: 'servicio', varios: 'servicios' },
  { id: 'todos', texto: 'Todos los servicios', uno: 'servicio', varios: 'servicios' },
];
const cuantos = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
const conUno = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const palabra = (c) => SE_USA_EN.find((x) => x.id === c.cuenta_en) || SE_USA_EN[3];
const dias = (n) => (n === 0 ? 'desde hoy' : 'en ' + cuantos(n, 'día', 'días'));

// The three lines of a product in a barber's card. tono: a color of the theme.
export function textosDe(fila, consumible) {
  const p = palabra(consumible), pack = consumible.unidades > 0, envase = pack ? 'paquete' : 'envase', u = fila.en_uso;
  const ahora = 'Lleva ' + cuantos(u.servicios, p.uno, p.varios) + ' ' + dias(u.dias) + (u.cantidad > 1 ? ' con ' + u.cantidad + ' ' + envase + 's' : '');
  if (!fila.terminados) return { ahora, antes: null, nota: 'Se mide cuando le entregues el siguiente', tono: 'text2' };
  const antes = 'Le rinde ' + cuantos(Math.round(fila.promedio), p.uno, p.varios) + ' por ' + envase + (fila.terminados > 1 ? ' en promedio' : '');
  if (pack) {
    if (fila.piezas_por_servicio === null) return { ahora, antes: 'No hizo ' + p.varios + ' con el anterior', nota: 'Revisa la fecha de la entrega', tono: 'oro' };
    const x = conUno(fila.piezas_por_servicio);
    return { ahora, antes, nota: fila.nivel === 'menos' ? 'Gasta ' + x + ' por servicio, más de lo normal' : 'Gasta ' + (x === '1' ? 'cerca de 1' : x) + ' por servicio', tono: fila.nivel === 'menos' ? 'oro' : 'ok' };
  }
  if (fila.equipo === null) return { ahora, antes, nota: 'Falta otro barbero para comparar', tono: 'text2' };
  const resto = ' (' + Math.round(fila.equipo) + ')';
  return { ahora, antes, nota: { menos: 'Le dura menos que al resto', mas: 'Le dura más que al resto', normal: 'Le dura parecido al resto' }[fila.nivel] + resto, tono: fila.nivel === 'menos' ? 'oro' : 'ok' };
}

// What is still missing in each form; null when it can be saved.
export const faltaEntrega = ({ bid, cantidades, fecha }) =>
  (!bid ? 'Elige a quién se lo entregas' : !Object.values(cantidades).some((n) => n > 0) ? 'Elige qué le entregas' : !fecha ? 'Escribe la fecha' : null);
export const itemsDe = (cantidades, quedaba) => Object.entries(cantidades).filter(([, n]) => n > 0).map(([id, n]) => ({ consumible_id: Number(id), cantidad: n, quedaba_anterior: !!quedaba[id] }));
export const faltaCompra = ({ nombre, costo, fecha }) => (!nombre.trim() ? 'Escribe el producto' : costo === '' ? 'Escribe cuánto pagaste' : !fecha ? 'Escribe la fecha' : null);
// Quick names in "Mis productos": the last five he bought first, then the usual ones he has not bought yet. The usual ones never drop off.
const USUALES = ['After shave', 'Cool care', 'Hojillas', 'Colonia', 'Talco'];
export const sugerencias = (ultimas) => { const v = ultimas.slice(0, 5).map((u) => u.nombre), min = v.map((x) => x.toLowerCase()); return [...v, ...USUALES.filter((x) => !min.includes(x.toLowerCase()))]; };
