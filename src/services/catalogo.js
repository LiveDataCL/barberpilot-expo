// The shop's services and prices, and the line that says how current they are. Nothing is written here: the list comes from the server
// (GET /config/negocio) or, with no connection, from the last one it sent, kept on the phone with its date. No list means no list, and the screen says so.
// Pure (no React Native imports): the node tests read it all.

// The server's answer → the shape the screens use, plus "Especial" (name and price typed by hand), which is not in the catalogue.
export function serviciosDesdeServidor(servicios) {
  return [
    ...servicios.map((s) => ({ id: s.servicio_id, nom: s.nombre_canonico, precio: s.precio_activo })),
    { id: 'custom', nom: 'Especial…', precio: 0 },
  ];
}

const ESPECIAL = [{ id: 'custom', nom: 'Especial…', precio: 0 }];
export const serviciosDe = (catalogo) => (catalogo && catalogo.servicios && catalogo.servicios.length > 0 ? catalogo.servicios : ESPECIAL);
export const haySoloEspecial = (servicios) => !servicios.some((s) => s.id !== 'custom');

const dos = (n) => String(n).padStart(2, '0');
export function cuando(iso) {
  const d = new Date(iso || NaN);
  return isNaN(d) ? null : dos(d.getDate()) + '/' + dos(d.getMonth() + 1) + ' a las ' + dos(d.getHours()) + ':' + dos(d.getMinutes());
}

// The banner under the header; null when the list is the server's. Tapping it asks again.
export function avisoCatalogo(catalogo) {
  if (!catalogo || !catalogo.error) return null;
  if (!catalogo.servicios || !catalogo.servicios.length) return 'Sin conexión al servidor: no se pudieron cargar los servicios y precios. Toca para reintentar';
  const c = cuando(catalogo.actualizadoEn);
  return 'Sin conexión al servidor: servicios y precios guardados' + (c ? ' el ' + c : ' en este teléfono') + '. Toca para reintentar';
}
// What the empty service field says.
export const textoSinServicios = (catalogo) => (!catalogo || catalogo.cargando ? 'Cargando servicios…' : 'Sin servicios: revisa la conexión');
