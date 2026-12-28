// Dates as the shop's phone sees them (local time, never UTC: after 21:00 in Santiago the UTC date is already tomorrow).
export const fechaLocal = (d) =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const mayus = (s) => s[0].toUpperCase() + s.slice(1);
// '2026-12' → 'Diciembre 2026';  '2026-12-28' → 'Lunes 28 de diciembre'
export const mesTexto = (periodo) => mayus(MESES[parseInt(periodo.slice(5, 7), 10) - 1]) + ' ' + periodo.slice(0, 4);
export const diaTexto = (fecha) =>
  mayus(DIAS[new Date(fecha + 'T12:00:00').getDay()]) + ' ' + parseInt(fecha.slice(8, 10), 10) + ' de ' + MESES[parseInt(fecha.slice(5, 7), 10) - 1];
