// Chilean mobile number as staff type it: a fixed "+56 9" prefix, then 8 digits. Pure (no UI): tested with `node --test`.
// Rules: digits only; a pasted full number is reduced to its 8 digits; never more than 8; formatted live as "+56 9 XXXX XXXX".

export const LARGO_DIGITOS = 8;
const PREFIJO_PAIS = '569';   // country 56 + mobile 9, as the server stores them: +569XXXXXXXX

// What the input keeps from the raw text: 8 digits at most.
//   "1234"                     -> "1234"
//   "+56 9 1234 5678"          -> "12345678"   (a pasted full number)
//   "+56988881035"             -> "88881035"
//   "123456789"                -> "12345678"   (extra digits are dropped)
//   "abc"                      -> ""
export function digitosDeEntrada(raw) {
  let d = String(raw == null ? '' : raw).replace(/\D/g, '');
  if (d.length > LARGO_DIGITOS && d.startsWith(PREFIJO_PAIS)) d = d.slice(PREFIJO_PAIS.length);
  return d.slice(0, LARGO_DIGITOS);
}

// The text shown: "+56 9" with the digits grouped 4 + 4, as they are typed.
//   ""        -> "+56 9"
//   "1234"    -> "+56 9 1234"
//   "12345678"-> "+56 9 1234 5678"
export function formatearTelefonoLive(digitos) {
  const d = digitosDeEntrada(digitos);
  if (!d) return '+56 9';
  const grupo1 = d.slice(0, 4);
  const grupo2 = d.slice(4, 8);
  return '+56 9 ' + grupo1 + (grupo2 ? ' ' + grupo2 : '');
}

// True only with all 8 digits: the moment the auto-preview may run.
export function esCompleto(digitos) {
  return digitosDeEntrada(digitos).length === LARGO_DIGITOS;
}

// The number the server receives, or null while incomplete. Never a partial number.
export function telefonoCompleto(digitos) {
  const d = digitosDeEntrada(digitos);
  return d.length === LARGO_DIGITOS ? '+' + PREFIJO_PAIS + d : null;
}
