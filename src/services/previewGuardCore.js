// Guard for the PREVIEW build. Pure: no React Native, no Expo, so the node tests can drive it.
// The App installs it only when the build-time variant is 'preview' (see previewGuard.js). Production: the install is a no-op.
// Fail closed: anything not explicitly allowed is refused BEFORE it reaches the network, with a distinct error code.
//
// Policy (owner, 2026-12-02):
//   - WRITES reach the network only when the build's API host is the STAGING host AND the request goes to the staging host.
//   - Otherwise the guard is read-only: GET/HEAD are allowed (except the GET endpoints that change server state), and
//     the one write allowed is the login POST on the configured API host. Every other write is refused.
//   - A request to any host other than the configured one, when it is a write, is refused (this includes the self-test).

import { HOST_STAGING } from './ambiente.js';

export const MENSAJE_BLOQUEO = 'Esta acción no está disponible en la copia de prueba.';
export const CODIGO_BLOQUEO = 'GUARD_BLOQUEADO';
// Self-test target: a local discard port. The guard must refuse it (own error); a network error means the guard is not on the global fetch.
export const URL_AUTOPRUEBA = 'http://127.0.0.1:9/__guard_selftest';

// The only write the read-only mode allows: the login, on the configured API host.
export const ESCRITURA_LOGIN = Object.freeze({ method: 'POST', path: '/api/v2/auth/login' });

// GET requests that change server state (the server marks messages as read on GET /mensajes/:bid): refused in every mode.
export const GET_BLOQUEADOS = Object.freeze([/^\/mensajes\//]);

// Decides one request. Returns { permitido, motivo?, modo }. Any URL that does not parse is refused.
//   modo: 'escritura' (staging, full access) | 'solo_lectura'
export function decidir(method, url, apiHost) {
  let u;
  try { u = new URL(String(url), 'http://guard.invalid'); }
  catch { return { permitido: false, motivo: 'url_invalida', modo: 'solo_lectura' }; }
  const m = String(method || 'GET').toUpperCase();
  const path = u.pathname;
  const host = u.host;

  // Full access only when the build points at staging and this request goes to staging.
  if (apiHost === HOST_STAGING && host === HOST_STAGING) return { permitido: true, modo: 'escritura' };

  if (m === 'GET' || m === 'HEAD') {
    if (GET_BLOQUEADOS.some(re => re.test(path))) return { permitido: false, motivo: 'get_con_escritura', modo: 'solo_lectura' };
    return { permitido: true, modo: 'solo_lectura' };
  }
  if (m === ESCRITURA_LOGIN.method && path === ESCRITURA_LOGIN.path && host === apiHost) {
    return { permitido: true, modo: 'solo_lectura' };
  }
  return { permitido: false, motivo: 'escritura_no_permitida', modo: 'solo_lectura' };
}

// Installs the guard on `target.fetch` when variante === 'preview'. `realFetch` is the function captured before the install.
// Returns { activo, wrapper, modo }. With any other variant nothing is touched and the function returns { activo: false }.
export function instalarGuardia({ variante, target, realFetch, onBloqueo, apiHost }) {
  if (variante !== 'preview') return { activo: false };
  const original = realFetch;
  const wrapper = (input, init) => {
    const url = typeof input === 'string' ? input : (input && input.url) || String(input);
    const method = (init && init.method) || (input && input.method) || 'GET';
    const d = decidir(method, url, apiHost);
    if (!d.permitido) {
      if (typeof onBloqueo === 'function') { try { onBloqueo(d.motivo); } catch {} }
      return Promise.reject(Object.assign(new Error(MENSAJE_BLOQUEO), { code: CODIGO_BLOQUEO, motivo: d.motivo }));
    }
    return original(input, init);
  };
  target.fetch = wrapper;
  return { activo: true, wrapper, modo: apiHost === HOST_STAGING ? 'escritura' : 'solo_lectura' };
}

// Self-test, run after the install through the GLOBAL fetch. 'activo': the refusal came from the guard.
// 'fallido': the request reached the network, or failed for another reason. The App then blocks itself.
export async function autoprueba(fetchGlobal) {
  try {
    await fetchGlobal(URL_AUTOPRUEBA, { method: 'POST' });
    return 'fallido';
  } catch (e) {
    return e && e.code === CODIGO_BLOQUEO ? 'activo' : 'fallido';
  }
}
