// Colors of the App: two palettes with the same keys. Pure (no React Native import), so the node tests can read it.
// COLORS is one object whose values change with the theme: always read COLORS.x while rendering or inside hoja(), never copy a value into a
// module-level constant (it would keep the palette that was active when the file loaded).
// Every text color here is at least 4.5:1 on bg, s1, s2 and s3 of its own palette (tests/tema.test.js).
export const PALETAS = {
  clara: {
    bg: '#edf2ef', s1: '#ffffff', s2: '#ffffff', s3: '#e3ebe7',
    border: '#cfdad4', border2: '#7d9087',
    text: '#10201b', text2: '#35443c', text3: '#435249',
    gold: '#0b5a43', gold2: '#0b5a43', gold3: '#5d9a83',   // the main action color (green here, gold in the dark palette)
    sobre: '#ffffff',                                       // text on a filled `gold` or `ok` button
    ok: '#085a39', ok2: '#cfe9dc', red: '#b3261e', blue: '#1c4fae', purple: '#6a2c9c',
    oro: '#7a4a00', oroFondo: '#fff1d2', oroBorde: '#d99a2b',   // "happening now / look here": in the chair, next, coming up
    rojoFondo: '#fde8e6',
    barra: '#ffffff', velo: 'rgba(16,32,27,.55)',
    canto: '#06372a', brillo: 'rgba(255,255,255,.22)', filo: '#b7c6be',   // volume: edge under a main button, light on it, edge under a card
  },
  oscura: {
    bg: '#101715', s1: '#1a2421', s2: '#1f2b27', s3: '#2a3833',
    border: '#3a4b45', border2: '#74887f',
    text: '#ffffff', text2: '#dbe5e0', text3: '#c5d2cc',
    gold: '#f2b33d', gold2: '#f7c869', gold3: '#a8792a',
    sobre: '#231600',
    ok: '#6fdcaa', ok2: '#1a4a38', red: '#ffa49c', blue: '#a9c5ff', purple: '#dcb8ff',
    oro: '#ffcf70', oroFondo: '#3d3214', oroBorde: '#a8792a',
    rojoFondo: '#43211f',
    barra: '#1a2421', velo: 'rgba(0,0,0,.72)',
    canto: '#9c6a14', brillo: 'rgba(255,255,255,.35)', filo: '#0a0f0d',
  },
};
export const TEMA_INICIAL = 'clara';

export const COLORS = { ...PALETAS[TEMA_INICIAL] };
let _tema = TEMA_INICIAL;
export const temaActual = () => _tema;
export function ponerPaleta(nombre) {
  if (!PALETAS[nombre]) return false;
  _tema = nombre;
  Object.assign(COLORS, PALETAS[nombre]);
  return true;
}

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const aHex = (c) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
// A color of the palette (key) or a #rrggbb with transparency.
export function tono(color, alfa) {
  const [r, g, b] = rgb(COLORS[color] || color);
  return `rgba(${r},${g},${b},${alfa})`;
}
const luz = (hex) => {
  const [r, g, b] = rgb(hex).map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contraste(a, b) {
  const [x, y] = [luz(a) + 0.05, luz(b) + 0.05];
  return Math.max(x, y) / Math.min(x, y);
}
// Each barber has a color of their own (from the server), chosen for a black screen. As text it is darkened (or lightened, in the dark palette)
// until it reads on the theme's surfaces; the hue is kept. Anything that is not #rrggbb falls back to the main color.
export function legible(color) {
  if (!/^#[0-9a-fA-F]{6}$/.test(color || '')) return COLORS.gold;
  const fondo = _tema === 'oscura' ? COLORS.s3 : COLORS.bg;
  const hacia = _tema === 'oscura' ? 255 : 0;
  let c = rgb(color);
  for (let i = 0; i < 40 && contraste(aHex(c), fondo) < 5.5; i++) c = c.map((x) => x + (hacia - x) * 0.08);
  return aHex(c);
}
