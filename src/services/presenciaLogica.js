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
//   eleccion: { tipo: 'presencia' | 'manual', presencia_id } | { tipo: 'sin' } | { tipo: 'telefono', telefono } | null (no choice made)
function cuerpoConLealtad(base, eleccion) {
  if (!eleccion) return { ...base };
  if (eleccion.tipo === 'sin') return { ...base, loyalty_sin_sello: true };
  // A typed phone of a member who may already have stamped: the server decides (mismatch dialog, or the day cap). Never a silent 'sin'.
  if (eleccion.tipo === 'telefono') return eleccion.telefono ? { ...base, loyalty_manual_phone: eleccion.telefono } : { ...base };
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
    detalle: cuerpo.detalle || 'Elige a quién se suma el sello.',
    cola: cuerpo.cola || null,
    presencia: cuerpo.presencia || null,
  };
}

// Options of the mismatch dialog, in the order the server sends them. The queue customer's stamp is offered only when the
// server says that member can still stamp today (payload.cola.puede_sumar via payload.opciones). Without a list from the
// server, only the safe choices are offered: the arrival's owner, or no stamp.
function opcionesDeConflicto(payload) {
  const p = (payload && payload.presencia) || {};
  const c = (payload && payload.cola) || {};
  const lista = Array.isArray(payload && payload.opciones) ? payload.opciones : ['presencia', 'ninguno'];
  const etiqueta = (x) => (x.nombre || '') + (x.ultimos4 ? ' · ••••' + x.ultimos4 : '');
  const texto = {
    cola: 'Sumar a ' + (etiqueta(c) || 'cliente de la silla'),
    presencia: 'Sumar a ' + (etiqueta(p) || 'dueño de la llegada'),
    ninguno: 'No sumar',
  };
  return lista.filter((t) => Object.prototype.hasOwnProperty.call(texto, t)).map((t) => ({ tipo: t, texto: texto[t] }));
}

// Mismatch dialog title (staff wording: "llegada", never "presencia").
const TITULO_CONFLICTO = 'La llegada no coincide con el cliente de la silla';

// Recepción warning: the customer already has an open queue row today. Warn only; the staff may continue.
const TEXTO_ENTRADA_ABIERTA = 'Este cliente ya tiene una entrada abierta hoy';

// The warning's body: where the customer already is, and the question. Without a name or barber, it stays generic.
function textoAvisoEntradaAbierta(nombre, barbero) {
  const quien = nombre || 'Este cliente';
  const donde = barbero ? ' con ' + barbero : '';
  return quien + ' ya está en la fila' + donde + '. ¿Registrar otra entrada de todas formas?';
}

// The result line of a closing, for both paths (normal and mismatch). One function so the two cannot drift again.
function textoCobroRegistrado(resumen, loyaltyTxt) {
  return (resumen.textoMonto || '') + ' · barbero ' + (resumen.textoBarbero || '') + '. La silla queda libre.' + (loyaltyTxt ? '\n' + loyaltyTxt : '');
}

// Day cap: the customer already stamped today. Said with the first name; the cobro still completes, without a stamp.
function textoYaSelloHoy(nombre) {
  return 'Fidelidad: ' + (nombre || 'este cliente') + ' ya recibió su sello hoy (máximo uno por día)';
}

// Short text of the loyalty outcome returned with a closing (mirrors the panel's wording).
function textoLealtadCobro(l) {
  if (!l) return '';
  if (l.mensaje) return 'Fidelidad: ' + l.mensaje;   // server wording: outcomes that must never be silent
  switch (l.resultado) {
    case 'sello': return 'Fidelidad: sello ' + l.sellos_ciclo + '/' + l.sellos_requeridos + (l.premio_emitido != null ? ' · premio emitido' : '');
    case 'dia_ya_sellado': return textoYaSelloHoy(l.nombre);
    case 'ya_sello_hoy': return textoYaSelloHoy(l.nombre);
    case 'cola_no_puede_sellar': return 'Fidelidad: sin sello, ese cliente no puede recibir sello hoy';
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
  textoCobroRegistrado,
  TITULO_CONFLICTO,
  TEXTO_ENTRADA_ABIERTA,
  textoAvisoEntradaAbierta,
  textoYaSelloHoy,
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

// Cobrar: a phone typed but not registered as an arrival. Asks before closing (never a silent drop). Pure.
// tipoEleccion: the choice the staff already made ('manual' = the arrival is registered; anything else = not registered).
function debeOfrecerRegistroManual(telefonoCompleto, tipoEleccion) {
  return !!telefonoCompleto && tipoEleccion !== 'manual';
}
function textoPreguntaRegistroManual(nombre, ultimos4) {
  return '¿Registrar la llegada de ' + (nombre || 'este cliente') + (ultimos4 ? ' ••••' + ultimos4 : '') + ' y sumar el sello?';
}
// The result text when a phone was typed and the arrival was not registered (the sale closed without the manual stamp).
const TEXTO_SIN_SELLO_MANUAL = 'Fidelidad: sin sello: no se registró la llegada manual';
export { debeOfrecerRegistroManual, textoPreguntaRegistroManual, TEXTO_SIN_SELLO_MANUAL };

// Body of the resend after a mismatch dialog: the same closing, with the choice the closing was sent with (eleccion, as in
// cuerpoConLealtad) and the option picked in the dialog (tipo: 'cola' | 'presencia' | 'ninguno'). Pure.
function cuerpoReenvioConEleccion(base, eleccion, tipo) {
  return { ...cuerpoConLealtad(base, eleccion), loyalty_mismatch_choice: tipo };
}
export { cuerpoReenvioConEleccion };
