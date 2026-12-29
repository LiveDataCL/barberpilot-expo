// Colors of the App: one palette, dark. Pure (no React Native import), so the node tests can read it.
// Every text color here is at least 4.5:1 on bg, s1, s2 and s3 (tests/tema.test.js).
export const COLORS = {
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
};

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const aHex = (c) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
// A color of the palette (key) or a #rrggbb with transparency.
export function tono(color, alfa) {
  const [r, g, b] = rgb(COLORS[color] || color);
  return `rgba(${r},${g},${b},${alfa})`;
}
// `a` with some of `b` in it (0 to 1): what a light of color `b` leaves on a surface of color `a`.
export const mezcla = (a, b, cuanto) => { const x = rgb(COLORS[a] || a), y = rgb(COLORS[b] || b); return aHex(x.map((v, i) => v + (y[i] - v) * cuanto)); };
const luz = (hex) => {
  const [r, g, b] = rgb(hex).map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contraste(a, b) {
  const [x, y] = [luz(a) + 0.05, luz(b) + 0.05];
  return Math.max(x, y) / Math.min(x, y);
}
// Each barber has a color of their own (from the server), chosen for a black screen. As text it is lightened until it
// reads on the App's surfaces; the hue is kept. Anything that is not #rrggbb falls back to the main color.
export function legible(color) {
  if (!/^#[0-9a-fA-F]{6}$/.test(color || '')) return COLORS.gold;
  let c = rgb(color);
  for (let i = 0; i < 40 && contraste(aHex(c), COLORS.s3) < 5.5; i++) c = c.map((x) => x + (255 - x) * 0.08);
  return aHex(c);
}
