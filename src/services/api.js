import * as SecureStore from 'expo-secure-store';
import { API_URL } from '../constants';
import { esCambioDelLocal } from '../widget/ritmo';

const TIMEOUT_MS = 10000;

// Session token saved at login. Sent with every call; routes that do not check it ignore it.
const SESSION_KEY = 'bp_auth_token';
export const MSG_SESION = 'Tu sesión expiró o no está iniciada. Vuelve a ingresar.';

// Listeners told when an authenticated call gets 401 (the session is gone or expired). App.js uses this to send the user
// back to the login screen; an admin goes straight to the 6-digit PIN step. Never leaves the admin UI without a token.
const _listenersSesion = new Set();
export function onSesionExpirada(cb) { _listenersSesion.add(cb); return () => _listenersSesion.delete(cb); }
function _avisarSesionExpirada() { _listenersSesion.forEach(cb => { try { cb(); } catch {} }); }

// Listeners told after this phone wrote something in the shop and the server accepted it (the home screen widget reads again).
// They run apart: nobody waits for them, and whatever happens in one never touches the answer of the call.
const _listenersCambio = new Set();
export function onCambioLocal(cb) { _listenersCambio.add(cb); return () => _listenersCambio.delete(cb); }
function _avisarCambio(path, options) {
  if (esCambioDelLocal(path, options.method)) _listenersCambio.forEach(cb => { try { cb(); } catch {} });
}

async function apiFetch(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const token = await SecureStore.getItemAsync(SESSION_KEY).catch(() => null);
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });

    clearTimeout(timeout);

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      const err = new Error(response.status === 401 ? MSG_SESION : (error.error || `HTTP ${response.status}`));
      err.status = response.status;
      if (response.status === 401 && !path.startsWith('/api/v2/auth/')) _avisarSesionExpirada();
      throw err;
    }

    _avisarCambio(path, options);
    return await response.json();
  } catch (e) {
    clearTimeout(timeout);
    if (e.name === 'AbortError') {
      throw new Error('La conexión tardó demasiado. Intenta de nuevo.');
    }
    throw e;
  }
}

// fetch with the session token (TD-022..TD-024: money reads and booking writes need an authenticated session).
// Takes a path like "/registros/dia?fecha=2026-11-19". Same token store as apiFetch.
export async function fetchAutenticado(path, options = {}) {
  const token = await SecureStore.getItemAsync(SESSION_KEY).catch(() => null);
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (response.ok) _avisarCambio(path, options);
  return response;
}

// Recepción: known client by phone (GET /clientes/lookup). Sent WITH the session token: since the API's TD-024 change
// (Nov 19 2026) a call without a staff session (admin/encargado) only gets { found, visitas } and no name, so the
// name field never filled. Returns the parsed body, or null on any network/HTTP problem (autofill is best-effort).
export async function buscarClientePorTelefono(tel) {
  try {
    const r = await fetchAutenticado(`/clientes/lookup?phone=${encodeURIComponent(tel)}`);
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

export const api = {
  get:    (path)        => apiFetch(path),
  post:   (path, data)  => apiFetch(path, { method: 'POST',   body: JSON.stringify(data) }),
  patch:  (path, data)  => apiFetch(path, { method: 'PATCH',  body: JSON.stringify(data) }),
  delete: (path)        => apiFetch(path, { method: 'DELETE' }),

  // Domain methods
  hoy:     (bid)           => apiFetch(`/barbero/${bid}/hoy`),
  mes:     (bid, periodo)  => apiFetch(`/barbero/${bid}/mes/${periodo}`),

  registrar: async (reg) => {
    try {
      return await apiFetch('/registros', { method: 'POST', body: JSON.stringify(reg) });
    } catch (e) {
      // 409 = duplicate — not a failure, caller handles it
      if (e.status === 409) return { ok: false, error: 'duplicate' };
      throw e;
    }
  },

  subirFoto: (regId, base64, mimeType = 'image/jpeg') =>
    apiFetch('/comprobantes', { method: 'POST', body: JSON.stringify({ regId, imagen: base64, mimeType }) }),

  queue:        (barberId)       => apiFetch(`/queue?barber=${barberId}`),
  queueStats:   ()               => apiFetch('/queue/stats'),
  updateStatus: (id, status) =>
    apiFetch(`/queue/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) }),
  notify:       (id, type)       => apiFetch(`/queue/${id}/notify`, { method: 'POST', body: JSON.stringify({ type }) }),

  agenda: (bid, fecha) => apiFetch(`/appointments?bid=${bid}&fecha=${fecha}`),
};
