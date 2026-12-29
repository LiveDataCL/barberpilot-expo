import { enmascarar, desenmascarar } from './mascara.js';

// Admin fingerprint ("huella en este equipo"). Everything it touches is passed in, so the rules are tested with node.
// The server keeps only a hash of the device token, binds it to this device_id and to the admin profile, replaces it on each unlock, and can
// revoke it (Más > Equipos con huella). The master PIN never unlocks.
//
// One finger per entry. On Android a protected item (requireAuthentication) asks for the finger when it is read AND when it is written, so
// writing the new token of each unlock back into it asked a second time. Now the protected item is written once, when the device is
// registered, and each new token is kept outside it, masked with what the protected item holds: without the finger it cannot be read.

const DEVICE_KEY = 'bp_device_admin_v1';           // protected: { device_id, device_token } as registered (or as the last older version left it)
const TURNO_KEY = 'bp_device_admin_turno';         // not protected: { device_id, n, m }: the current token, masked; n counts the unlocks
const MARKER_KEY = 'bp_device_admin_registrado';   // plain flag, no secret: "this device has a registration"
const SESSION_KEY = 'bp_auth_token';
const PROMPT = 'Verifica tu identidad para entrar como Admin';
const TIMEOUT_MS = 10000;

const etiqueta = (id, n) => `bp-huella|${id}|${n}`;

export function crearHuellaAdmin({ store, fetch, apiUrl, equipo }) {
  const protegido = { requireAuthentication: true, authenticationPrompt: PROMPT, keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
  const enEsteEquipo = { keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

  // Asks for the finger. { estado: 'ok', creds } | 'sin_huella' | 'cancelado' (a cancel, a failed check, or no finger enrolled: never a token).
  async function leer() {
    let raw;
    try { raw = await store.getItemAsync(DEVICE_KEY, protegido); } catch { return { estado: 'cancelado' }; }
    // Never registered, or the phone's fingers changed and Android threw the item away: the next PIN login registers it again.
    if (!raw) { await borrar(); return { estado: 'sin_huella' }; }
    try {
      const c = JSON.parse(raw);
      if (c && c.device_id && c.device_token) return { estado: 'ok', creds: c };
    } catch { /* unreadable item: treated as none */ }
    return { estado: 'sin_huella' };
  }

  // The turn of another registration (another device_id) does not count.
  async function leerTurno(id) {
    try {
      const t = JSON.parse(await store.getItemAsync(TURNO_KEY));
      return t && t.device_id === id && Number.isInteger(t.n) && t.n > 0 ? t : null;
    } catch { return null; }
  }

  async function borrar() {
    for (const k of [DEVICE_KEY, TURNO_KEY, MARKER_KEY]) await store.deleteItemAsync(k).catch(() => {});
  }

  return {
    async hayRegistroLocal() {
      return (await store.getItemAsync(MARKER_KEY).catch(() => null)) === '1';
    },

    // Called after a successful admin PIN login, when this device has no registration yet. Failure never blocks the login.
    async registrar(sessionToken) {
      try {
        const r = await fetch(`${apiUrl}/api/v2/auth/device/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
          body: JSON.stringify({ device_label: `Admin · ${equipo}` }),
        });
        if (!r.ok) return false;
        const j = await r.json();
        if (!j.ok || !j.device_id || !j.device_token) return false;
        await store.setItemAsync(DEVICE_KEY, JSON.stringify({ device_id: j.device_id, device_token: j.device_token }), protegido);
        await store.deleteItemAsync(TURNO_KEY).catch(() => {});
        await store.setItemAsync(MARKER_KEY, '1');
        return true;
      } catch {
        return false;
      }
    },

    // The phone checks the finger once, then the server opens an admin session.
    // { estado: 'ok', token } | 'revocado' (the local registration is removed) | 'bloqueado' | 'red' | 'sin_huella' | 'cancelado'.
    async desbloquear() {
      const lectura = await leer();
      if (lectura.estado !== 'ok') return { estado: lectura.estado };
      const { device_id: id, device_token: clave } = lectura.creds;
      const turno = await leerTurno(id);
      const actual = turno ? desenmascarar(turno.m, clave, etiqueta(id, turno.n)) : clave;
      if (!actual) { await borrar(); return { estado: 'revocado' }; }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      let r;
      try {
        r = await fetch(`${apiUrl}/api/v2/auth/device/unlock`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ device_id: id, device_token: actual }),
          signal: controller.signal,
        });
      } catch {
        return { estado: 'red' };
      } finally {
        clearTimeout(timer);
      }
      if (r.status === 429) return { estado: 'bloqueado' };   // too many failed unlocks: wait, or use the PIN
      if (r.status === 401) { await borrar(); return { estado: 'revocado' }; }
      if (!r.ok) return { estado: 'red' };
      let j = {};
      try { j = await r.json(); } catch { return { estado: 'red' }; }
      if (!j.ok || !j.token || !j.device_token) return { estado: 'red' };
      // The new token replaces the old one, already dead on the server. No finger is asked here.
      const n = (turno ? turno.n : 0) + 1;
      try {
        await store.setItemAsync(TURNO_KEY, JSON.stringify({ device_id: id, n, m: enmascarar(j.device_token, clave, etiqueta(id, n)) }), enEsteEquipo);
      } catch {
        // Could not store it: the next unlock fails closed and the PIN registers the device again.
      }
      await store.setItemAsync(SESSION_KEY, j.token);
      return { estado: 'ok', token: j.token };
    },
  };
}
