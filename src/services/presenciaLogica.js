// Presence logic of the App's staff screens (pure: no UI, no network). Tested with `node --test` (see presenciaLogica.test.js).
// The rules come from the server: a stamp needs a presence of the day and a paid service; the App only chooses.

// Pre-selection of the checkout: only the presence of the SAME customer (customer id), never by name.
// Two members with the same first name on the same day are never confused.
function presenciaPreseleccionada(presentes, clienteIdCola) {
  if (!clienteIdCola) return null;
  const p = (presentes || []).find((x) => x && x.cliente_id && x.cliente_id === clienteIdCola);
  return p ? p.presencia_id : null;
}

// Body for POST /api/v2/sillas/cobrar with the loyalty choice.
//   eleccion: { tipo: 'presencia' | 'manual', presencia_id } | { tipo: 'sin' } | null (no choice made)
function cuerpoConLealtad(base, eleccion) {
  if (!eleccion) return { ...base };
  if (eleccion.tipo === 'sin') return { ...base, loyalty_sin_sello: true };
  if (eleccion.tipo === 'presencia' || eleccion.tipo === 'manual') {
    const id = Number(eleccion.presencia_id);
    if (!Number.isInteger(id) || id <= 0) return { ...base };
    return { ...base, loyalty_presence_id: id };
  }
  return { ...base };
}

// The server's 409 for a queue customer and a presence that differ. Returns the payload or null.
function esConflictoDeLealtad(status, cuerpo) {
  if (status !== 409 || !cuerpo || cuerpo.error !== 'loyalty_mismatch') return null;
  return {
    detalle: cuerpo.detalle || 'El cliente de la cola y la presencia no coinciden.',
    cola: cuerpo.cola || null,
    presencia: cuerpo.presencia || null,
  };
}

// Opciones del diálogo de conflicto: lo que el servidor permite, en su orden.
function opcionesDeConflicto(payload) {
  const p = (payload && payload.presencia) || {};
  const c = (payload && payload.cola) || {};
  return [
    { tipo: 'presencia', texto: 'Sumar el sello a ' + (p.nombre || 'la presencia') + (p.ultimos4 ? ' · ••••' + p.ultimos4 : '') },
    { tipo: 'cola', texto: 'Sumar el sello a ' + (c.nombre || 'quien está en cola') + (c.ultimos4 ? ' · ••••' + c.ultimos4 : '') },
    { tipo: 'ninguno', texto: 'No sumar sello a ninguno' },
  ];
}

// Short text of the loyalty outcome returned with a closing (mirrors the panel's wording).
function textoLealtadCobro(l) {
  if (!l) return '';
  switch (l.resultado) {
    case 'sello': return 'Fidelidad: sello ' + l.sellos_ciclo + '/' + l.sellos_requeridos + (l.premio_emitido != null ? ' · premio emitido' : '');
    case 'sin_presencia': return 'Fidelidad: sin sello, no hay llegada registrada de este cliente hoy';
    case 'presencia_usada': return 'Fidelidad: esa llegada ya se usó en otra venta';
    case 'presencia_no_valida': return 'Fidelidad: esa llegada no es válida para esta venta';
    case 'elegido_sin_sello': return 'Fidelidad: venta sin sello (elegido)';
    case 'ninguno_elegido': return 'Fidelidad: venta sin sello (elegido)';
    case 'en_cola': return 'Fidelidad: sello en cola, se registrará';
    case 'no_guardado': return 'Fidelidad: sello NO guardado, avisar a administración';
    default: return '';
  }
}

// Text after a successful check-in (Recepción). presencia_hoy comes from the server.
function textoLlegadaRecepcion(presenciaHoy) {
  return presenciaHoy ? 'Tarjeta de sellos: llegada registrada hoy; el sello se suma al pagar.' : '';
}

// The staff QR refreshes when the server's current code ends. The server sends the relative time (ms_hasta_proxima).
// Never less than 200 ms; a small margin so the new code is already in place.
function msHastaRefresco(msHastaProxima) {
  const n = Number(msHastaProxima);
  if (!Number.isFinite(n)) return null;
  return Math.max(200, n + 150);
}

export {
  presenciaPreseleccionada,
  cuerpoConLealtad,
  esConflictoDeLealtad,
  opcionesDeConflicto,
  textoLealtadCobro,
  textoLlegadaRecepcion,
  msHastaRefresco,
};

// Message for a QR that cannot be shown (the screen never shows an older code instead).
export function mensajeQr(status, j) {
  const e = (j && j.error) || '';
  if (status === 401 || status === 403) return 'Tu sesión venció. Ingresa de nuevo para ver el QR.';
  if (status === 409 && e === 'loyalty_desactivado') return 'La tarjeta de sellos está desactivada.';
  if (status === 409 && e === 'club_url_no_configurada') return 'Falta la dirección del club en la configuración.';
  if (status === 503) return 'El QR no está configurado en el servidor.';
  return 'No se pudo generar el QR.';
}
