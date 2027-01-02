// Whose App this is: the shop's name and place, from the server (GET /config/negocio/publico → local; edited in the panel, Administración → Datos del local).
// None is written here: without the server the last copy kept on the phone is used, and without that the lines go on without a name.
// Pure (no React Native imports): the node tests read it all.
const LOGO = /^\/marca\/logo\/[0-9a-f]{24}\.png$/;   // edited in the panel, Administración → Logo y colores; another image has another address
const texto = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

// The server's answer, or the copy → { nombre, lugar, horas, logo }; null when it has no name. logo: the path of its image in the server; null = it has none;
// undefined = not known yet.
export function leerLocal(l) {
  const nombre = l && texto(l.nombre);
  return nombre ? { nombre, lugar: texto(l.lugar), horas: Array.isArray(l.horas) && l.horas.length ? l.horas : null, logo: LOGO.test(l.logo || '') ? l.logo : l.logo === null ? null : undefined } : null;
}
// What stands in for the logo of a shop that has none, or while its image cannot be loaded: two letters of its name.
export const siglas = (local) => (local ? local.nombre.split(/\s+/).filter((p) => /^[A-Za-zÀ-ÿ]/.test(p)).slice(0, 2).map((p) => p[0].toUpperCase()).join('') : '');
// horario (GET /config/negocio/publico: { weekday: { open, close } | null }) → every hour of the day in which the shop is open on some weekday, or null.
export function horasAbiertas(horario) {
  const abiertos = Object.values(horario || {}).filter((d) => d && d.open && d.close);
  if (!abiertos.length) return null;
  const de = Math.min(...abiertos.map((d) => parseInt(d.open, 10))), a = Math.max(...abiertos.map((d) => parseInt(d.close, 10) + (d.close.slice(3, 5) > '00' ? 1 : 0)));
  return Array.from({ length: Math.max(0, a - de) }, (_, i) => de + i);
}
// The hours of a chart: the shop's, or from the first to the last one with a sale while they are not known.
export function horasDelGrafico(horas, conVentas) {
  if (horas && horas.length) return horas;
  if (!conVentas.length) return [];
  const de = Math.min(...conVentas), a = Math.max(...conVentas);
  return Array.from({ length: a - de + 1 }, (_, i) => de + i);
}
// The line under the name in the header: "<shop>, acceso total", or only "Acceso total".
export function lineaLocal(local, detalle) {
  if (!local) return detalle ? detalle.charAt(0).toUpperCase() + detalle.slice(1) : '';
  return detalle ? local.nombre + ', ' + detalle : local.nombre;
}
// The WhatsApp text after a service.
export const mensajeGracias = (cliente, local) =>
  `Gracias ${cliente} por visitarnos${local ? ' en ' + local.nombre : ''} ✂️ ` +
  `Si tienes un momento, te agradecemos una reseña en Google. ¡Hasta pronto!`;
