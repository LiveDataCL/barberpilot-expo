// The widget's own token and its data. Everything it touches is passed in, so the rules are tested with node.
// store: { getItemAsync, setItemAsync, deleteItemAsync } (expo-secure-store: encrypted on the phone).
const TOKEN_KEY = 'bp_widget_token';
const CACHE_KEY = 'bp_widget_ultimo';
const TIMEOUT_MS = 10000;

export function crearServicioWidget({ store, fetch, fetchConSesion, apiUrl }) {
  const leer = (k) => store.getItemAsync(k).catch(() => null);
  const borrar = (k) => store.deleteItemAsync(k).catch(() => {});

  async function conTimeout(fn) {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), TIMEOUT_MS);
    try { return await fn(c.signal); } finally { clearTimeout(t); }
  }
  async function ultimo() {
    try { return JSON.parse(await leer(CACHE_KEY)); } catch { return null; }
  }

  let conAviso = null;   // the widget token whose notices the server accepted since the App started

  return {
    async avisoRegistrado() { return conAviso !== null && conAviso === await leer(TOKEN_KEY); },
    async activo() { return !!(await leer(TOKEN_KEY)); },

    // Admin session needed. Returns { ok } or { ok: false, mensaje } ready to show.
    async activar(etiqueta) {
      let r, j;
      try {
        r = await conTimeout((signal) => fetchConSesion('/api/v2/widget/token', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device_label: etiqueta }), signal,
        }));
        j = await r.json();
      } catch { return { ok: false, mensaje: 'Sin conexión. Intenta de nuevo.' }; }
      if (r.status === 401) return { ok: false, mensaje: 'Tu sesión expiró. Vuelve a ingresar como administrador.' };
      if (!r.ok || !j.ok || !j.token) return { ok: false, mensaje: (j && j.detalle) || 'No se pudo activar. Intenta de nuevo.' };
      await store.setItemAsync(TOKEN_KEY, j.token);
      return { ok: true };
    },

    // Where the server can wake this phone up. The admin's session proves who asks; the widget's own token, which phone it is.
    async registrarAviso(pushToken) {
      const token = await leer(TOKEN_KEY);
      if (!token || !pushToken) return false;
      const r = await conTimeout((signal) => fetchConSesion('/api/v2/widget/aviso', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ widget_token: token, push_token: pushToken }), signal,
      }));
      if (r.ok) conAviso = token;
      return r.ok;
    },

    // The phone forgets everything even with no network; the server's copy then dies unused in 30 days, or from Administración.
    async quitar() {
      const token = await leer(TOKEN_KEY);
      await borrar(TOKEN_KEY); await borrar(CACHE_KEY);
      if (!token) return;
      try { await conTimeout((signal) => fetch(apiUrl + '/api/v2/widget/token', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token }, signal })); } catch { /* see above */ }
    },

    // The last data, with no network (resizing, "Actualizando…").
    async guardado() {
      if (!(await leer(TOKEN_KEY))) return { estado: 'sin_activar', datos: null };
      return { estado: 'ok', datos: await ultimo() };
    },

    // quien: what asked for it, as the User-Agent. It carries nothing of the person or the shop; it tells a tap from a notice in the server's log.
    async obtener(quien) {
      const token = await leer(TOKEN_KEY);
      if (!token) return { estado: 'sin_activar', datos: null };
      try {
        const { status, j } = await conTimeout(async (signal) => {
          const r = await fetch(apiUrl + '/api/v2/widget/hoy', { headers: { Authorization: 'Bearer ' + token, ...(quien ? { 'User-Agent': quien } : {}) }, signal });
          return { status: r.status, j: await r.json() };
        });
        if (status === 401) {   // removed from Administración, or expired: nothing of the shop stays on the phone
          await borrar(TOKEN_KEY); await borrar(CACHE_KEY);
          return { estado: 'sin_activar', datos: null };
        }
        if (status === 403 && j && j.error === 'widget_apagado') { await borrar(CACHE_KEY); return { estado: 'apagado', datos: null }; }
        if (status !== 200 || !j || !j.ok || typeof j.cortes !== 'number') throw new Error('HTTP ' + status);
        await store.setItemAsync(CACHE_KEY, JSON.stringify(j)).catch(() => {});
        return { estado: 'ok', datos: j };
      } catch {
        return { estado: 'sin_conexion', datos: await ultimo() };
      }
    },
  };
}
