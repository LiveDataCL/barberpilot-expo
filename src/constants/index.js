// ─── COLORES ─────────────────────────────────────────────────
// The palettes live in src/tema/paleta.js (light by default, dark by choice).
export { COLORS } from '../tema/paleta.js';

// ─── API ──────────────────────────────────────────────────────
// Production by default. EXPO_PUBLIC_API_URL is set only for a staging test session (dev server); release builds never set it.
export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://barberpilot-api-production.up.railway.app';

export const IS_STAGING = false;

// ─── BARBEROS ─────────────────────────────────────────────────
export const BARBEROS_FALLBACK = [
  { bid: 'b1', nombre: 'Didian',  iniciales: 'DI', color: '#c9a84c', letra: 'D',  rol: 'barbero' },
  { bid: 'b5', nombre: 'Steven',  iniciales: 'ST', color: '#e05555', letra: 'S',   rol: 'barbero' },
  { bid: 'b6', nombre: 'Winder',  iniciales: 'WI', color: '#9b5de5', letra: 'W',  rol: 'barbero' },
];

export const ADMIN = {
  bid: 'admin', nombre: 'Admin', color: null,   // null = the main color of the theme
  letra: '⚡', rol: 'admin',
  useBiometrics: true,
};

export const SOCIOS = [
  { bid: 'socio', nombre: 'Socios', color: '#5580d4',
    letra: '👁', rol: 'socio' },
];

export const TODOS_PERFILES = [ADMIN, ...BARBEROS_FALLBACK, ...SOCIOS];

// ─── SERVICIOS ────────────────────────────────────────────────
// Last-resort fallback — used only if no cached server response exists AND
// GET /config/negocio also fails (e.g. first-ever launch, offline). Live data
// comes from App.js's catalogo state, fetched from GET /config/negocio; see
// mapServiciosDesdeServidor() in App.js. Note this fallback is missing s12
// (Corte + Cejas), which only exists server-side — a real gap this cutover
// fixes, not just a naming-drift cleanup.
export const SERVICIOS_FALLBACK = [
  { id: 's01', nom: 'Corte clásico',                        precio: 13000 },
  { id: 's02', nom: 'Barba',                                precio: 10000 },
  { id: 's03', nom: 'Corte + Barba',                        precio: 22000 },
  { id: 's04', nom: 'Corte + Perfilado de barba',           precio: 16000 },
  { id: 's05', nom: 'Perfilado de corte',                   precio:  6000 },
  { id: 's06', nom: 'Perfilado de cejas',                   precio:  4000 },
  { id: 's07', nom: 'Barba + Cejas',                        precio: 13000 },
  { id: 's08', nom: 'Perfilado de barba',                   precio:  6000 },
  { id: 's09', nom: 'Matizado ganas de cabello',            precio:  8000 },
  { id: 's10', nom: 'Matizado ganas de barba',              precio:  5000 },
  { id: 'custom', nom: 'Especial…',                         precio:  0    },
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
