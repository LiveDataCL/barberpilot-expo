// Which environment this build talks to. Pure (no UI, no network): tested with `node --test` (see ambiente.test.js).
// The decision follows the API host the app actually uses. The build variable only adds information:
//   - production host, no explicit non-production env  -> NO banner (team phones never see a red alert after an OTA)
//   - production host, explicit non-production env      -> RED alert: a test build pointing at production
//   - staging host                                      -> purple STAGING banner
//   - any other host, or a malformed URL                -> purple banner with the host (fail closed: never silent)

export const HOST_PRODUCCION = 'barberpilot-api-production.up.railway.app';
export const HOST_STAGING = 'barberpilot-api-staging-staging.up.railway.app';

// Values of EXPO_PUBLIC_APP_ENV that name a non-production build. Anything else (unset, 'production') is not one.
const ENV_NO_PRODUCCION = ['development', 'staging', 'preview', 'test'];

export function infoAmbiente(appEnv, apiUrl) {
  const env = (appEnv || '').trim() || 'sin-definir';
  let host;
  try {
    host = new URL(String(apiUrl || '')).host || '(sin servidor)';
  } catch (e) {
    host = '(URL inválida)';
  }

  if (host === HOST_PRODUCCION) {
    if (ENV_NO_PRODUCCION.includes(env)) {
      return { visible: true, alerta: true, env, host, texto: 'API DE PRODUCCIÓN en una build "' + env + '" · ' + host };
    }
    return { visible: false, alerta: false, env, host, texto: '' };
  }

  if (host === HOST_STAGING) {
    return { visible: true, alerta: false, env, host, texto: 'AMBIENTE STAGING · API ' + host };
  }

  return { visible: true, alerta: false, env, host, texto: 'API NO RECONOCIDA · ' + host + ' · build ' + env };
}
