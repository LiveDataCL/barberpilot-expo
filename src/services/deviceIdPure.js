// The staff device's stable id, as the App sends it (X-Device-Id). Pure: no storage, so the node tests can drive it.
// It identifies the phone for the audit trail (who closed, from which device). It is not a secret and not a credential.
export const MAX_LARGO_DISPOSITIVO = 100;

export function generarIdDispositivo() {
  const trozo = () => Math.random().toString(36).slice(2, 10);
  return 'app-' + Date.now().toString(36) + '-' + trozo() + trozo();
}

// The header for one request. No id, no header: the server then falls back to the session's device, never to a guess.
export function cabeceraDispositivo(id) {
  if (!id || typeof id !== 'string') return {};
  return { 'X-Device-Id': id.slice(0, MAX_LARGO_DISPOSITIVO) };
}
