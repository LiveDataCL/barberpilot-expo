// Texts and checks of "Cambiar mi PIN". Pure, for the node tests; the server has the last word.
export function faltaDelPin({ actual, nuevo, repetido }) {
  if (!actual) return 'Escribe tu PIN de ahora';
  if (!/^\d{4}$/.test(nuevo)) return 'Escribe el PIN nuevo';
  if (nuevo === actual) return 'Elige un PIN distinto';
  if (repetido.length < 4) return 'Repite el PIN nuevo';
  if (repetido !== nuevo) return 'Los PIN nuevos no coinciden';
  return null;
}
export function mensajePin(estado, r) {
  if (estado === 200 && r && r.ok) return 'Listo, tu PIN cambió. Úsalo la próxima vez que entres.';
  if (r && r.error === 'PIN actual incorrecto') return 'Ese no es tu PIN de ahora. Tu PIN no cambió.';
  if (estado === 401) return 'Tu sesión se cerró. Entra de nuevo para cambiar el PIN.';
  return 'No se pudo guardar. Tu PIN no cambió.';
}
