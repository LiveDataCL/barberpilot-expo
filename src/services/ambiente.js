// Which environment this build talks to. Pure (no UI, no network): tested with `node --test` (see ambiente.test.js).
// Rule (fail closed): the banner is hidden only when the build is explicitly 'production' AND the API is the production host.
// Anything else (unset variable, another host, a malformed URL) shows the banner with the API host.

export const HOST_PRODUCCION = 'barberpilot-api-production.up.railway.app';

export function infoAmbiente(appEnv, apiUrl) {
  const env = (appEnv || '').trim() || 'sin-definir';
  let host;
  try {
    host = new URL(String(apiUrl || '')).host || '(sin servidor)';
  } catch (e) {
    host = '(URL inválida)';
  }
  const esHostProduccion = host === HOST_PRODUCCION;
  const visible = !(env === 'production' && esHostProduccion);
  // A staging build that points at production is the misconfiguration this guard exists for: say so loudly.
  const alerta = env !== 'production' && esHostProduccion;
  const texto = alerta
    ? 'API DE PRODUCCIÓN en una build "' + env + '" · ' + host
    : 'AMBIENTE ' + env.toUpperCase() + ' · API ' + host;
  return { visible, alerta, env, host, texto };
}
