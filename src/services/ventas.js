// Sales of a period, with as few requests as possible and never a silent hole.
// The screens used to ask one request per day: a long period passed the server's limit (100 per minute), the refused days came back empty and the
// totals were too low with no notice. Here a barber's long period is read by month (GET /barbero/:bid/mes/:periodo) and the shop's in one request
// (GET /registros/rango). Whatever could not be read is returned in `faltan`, and the screen says so.
// Pure: the api client is a parameter, so the node tests can drive it.
import { fechaLocal } from '../constants/fechas.js';

export function diasEntre(desde, hasta) {
  const dias = [];
  const cur = new Date(desde + 'T12:00:00');
  const fin = new Date(hasta + 'T12:00:00');
  while (cur <= fin) { dias.push(fechaLocal(cur)); cur.setDate(cur.getDate() + 1); }
  return dias;
}
export const mesesDe = (dias) => [...new Set(dias.map((d) => d.slice(0, 7)))];

// Monday of this week: "Esta semana" means the same on every screen.
export function inicioSemana(d = new Date()) {
  const l = new Date(d);
  l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  return fechaLocal(l);
}

const DIAS_SUELTOS = 7;   // up to a week it is read day by day (the day route also has the display date)
const conFecha = (r, fecha) => ({ ...r, fecha, fecha_display: r.fecha_display || fecha.split('-').reverse().join('/'), ts: r.ts || Date.parse(r.creado_en) || 0 });

async function varias(claves, leer) {
  const faltan = [];
  const partes = await Promise.all(claves.map((c) => leer(c).then((r) => {
    if (!r || !r.ok || !Array.isArray(r.registros)) throw new Error('respuesta inesperada');
    return r.registros.map((x) => ({ x, c }));
  }).catch(() => { faltan.push(c); return []; })));
  return { filas: partes.flat(), faltan: faltan.sort() };
}

// One barber's own sales, both dates included. → { registros, faltan } (faltan: the days or months that could not be read)
export async function ventasBarbero(api, bid, desde, hasta) {
  const dias = diasEntre(desde, hasta);
  if (dias.length <= DIAS_SUELTOS) {
    const { filas, faltan } = await varias(dias, (f) => api.get(`/registros/dia?fecha=${f}`));
    return { registros: filas.filter(({ x }) => x.bid === bid).map(({ x, c }) => conFecha(x, c)), faltan };
  }
  const { filas, faltan } = await varias(mesesDe(dias), (m) => api.mes(bid, m));
  return {
    registros: filas.map(({ x }) => conFecha(x, String(x.fecha).slice(0, 10))).filter((x) => x.fecha >= desde && x.fecha <= hasta),
    faltan,
  };
}

// The whole shop's sales (partner session). Throws when they could not be read.
export async function ventasLocal(api, desde, hasta) {
  const r = await api.get(`/registros/rango?desde=${desde}&hasta=${hasta}`);
  if (!r || !r.ok || !Array.isArray(r.registros)) throw new Error('respuesta inesperada');
  return r.registros.map((x) => conFecha(x, String(x.fecha).slice(0, 10)));
}
