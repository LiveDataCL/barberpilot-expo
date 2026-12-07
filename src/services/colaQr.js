// Customers who joined the list by scanning the shop's code: what the screens say and what they send. No React Native
// imports, so it runs in Node tests. The server decides (barberpilot-api services/loyalty/cola.js); this only explains.

export const TEXTO_COBRAR_EN_SILLAS = 'Este cliente se anotó escaneando el código del local. Se cobra desde Sillas (administración) o desde el panel: ahí suma su sello.';

export const esDeEscaneo = (e) => !!e && e.origin === 'qr_scan';

export function insigniasCola(e) {
  const t = [];
  if (esDeEscaneo(e)) t.push('QR');
  if (e && e.preferred_barber) t.push('Prefiere: ' + e.preferred_barber);
  return t;
}

// The services a closing can name: the server's catalog, never the free "Especial…" entry.
export function serviciosElegibles(catalogo) {
  const lista = catalogo && Array.isArray(catalogo.servicios) ? catalogo.servicios : [];
  return lista.filter((s) => s && s.id !== 'custom' && s.precio > 0);
}

// The server's own words when it has them; its code otherwise.
export const mensajeDeError = (e) => (e && (e.detalle || e.message)) || 'Intenta de nuevo.';

// A direct sale: the server may answer "is this another customer?". Only a yes resends it, marked (and audited there).
// Every other refusal goes to the caller as it came.
export async function registrarConCola(registrar, reg, preguntar) {
  try {
    return await registrar(reg);
  } catch (e) {
    if (e.codigo !== 'confirmar_otro_cliente') throw e;
    if (!(await preguntar(e.detalle))) return { ok: false, error: 'cancelado' };
    return registrar({ ...reg, otro_cliente: true });
  }
}

// The phone typed on the Registrar screen travels with the sale only when it looks complete.
export function telefonoParaVenta(texto) {
  const t = String(texto || '').trim();
  const digitos = t.replace(/\D/g, '').length;
  return digitos >= 9 && digitos <= 12 ? t : null;
}
