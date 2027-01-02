// Whose App this is: the shop's name and place, from the server (GET /config/negocio/publico → local; edited in the panel, Administración → Datos del local).
// None is written here: without the server the last copy kept on the phone is used, and without that the lines go on without a name.
// Pure (no React Native imports): the node tests read it all.
const texto = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

// The server's answer, or the copy → { nombre, lugar }; null when it has no name.
export function leerLocal(l) {
  const nombre = l && texto(l.nombre);
  return nombre ? { nombre, lugar: texto(l.lugar) } : null;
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
