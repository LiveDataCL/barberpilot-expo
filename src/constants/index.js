// ─── COLORES ─────────────────────────────────────────────────
// The palettes live in src/tema/paleta.js (light by default, dark by choice).
export { COLORS } from '../tema/paleta.js';

// ─── API ──────────────────────────────────────────────────────
// Production by default. EXPO_PUBLIC_API_URL is set only for a staging test session (dev server); release builds never set it.
export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://barberpilot-api-production.up.railway.app';

export const IS_STAGING = false;

// ─── BARBEROS ─────────────────────────────────────────────────
// The barbers come from the server (hooks/useBarberos.js), or from the last list it sent.
export const ADMIN = {
  bid: 'admin', nombre: 'Admin', color: null,   // null = the main color of the theme
  letra: '⚡', rol: 'admin',
  useBiometrics: true,
};

export const SOCIOS = [
  { bid: 'socio', nombre: 'Socios', color: '#5580d4',
    letra: '👁', rol: 'socio' },
];

// ─── HELPERS ──────────────────────────────────────────────────
export const fmt = (n) =>
  Math.round(n).toLocaleString('es-CL');

export const fmtM = (n) =>
  n >= 1000000
    ? '$' + (n / 1000000).toFixed(1) + 'M'
    : n >= 1000
    ? '$' + Math.round(n / 1000) + 'K'
    : '$' + Math.round(n);

export const hoy = () => {
  const d = new Date();
  return (
    d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0')
  );
};

export const mesPeriodo = () => {
  const d = new Date();
  return (
    d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0')
  );
};

export { fechaLocal, mesTexto, diaTexto } from './fechas.js';
