// HMAC-SHA256 in plain JavaScript, and a text mask made with it. For the admin's fingerprint only (deviceAdminCore.js): the text can be read
// back only with the key, and the key can be read only after the phone checks the finger. ASCII text (ids and base64url tokens).
// A (clave, etiqueta) pair must never mask two different texts: the caller puts a counter in the label.
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const H0 = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];

export function sha256(bytes) {
  const largo = bytes.length;
  const total = ((largo + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(total);
  m.set(bytes);
  m[largo] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, Math.floor((largo * 8) / 4294967296));
  dv.setUint32(total - 4, (largo * 8) >>> 0);
  const h = H0.slice();
  const w = new Int32Array(64);
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let p = 0; p < total; p += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getInt32(p + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, x] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (x + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      x = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, x].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  const r = new Uint8Array(32);
  const rv = new DataView(r.buffer);
  h.forEach((v, i) => rv.setInt32(i * 4, v));
  return r;
}

const aBytes = (t) => {
  const r = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c > 127) throw new Error('mascara: ASCII only');
    r[i] = c;
  }
  return r;
};
const juntar = (a, b) => { const r = new Uint8Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; };

export function hmacSha256(clave, texto) {
  let k = aBytes(clave);
  if (k.length > 64) k = sha256(k);
  const ki = new Uint8Array(64).fill(0x36), ko = new Uint8Array(64).fill(0x5c);
  k.forEach((v, i) => { ki[i] ^= v; ko[i] ^= v; });
  return sha256(juntar(ko, sha256(juntar(ki, aBytes(texto)))));
}

function mezclar(bytes, clave, etiqueta) {
  const r = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i += 32) {
    const cinta = hmacSha256(clave, etiqueta + '|' + i / 32);
    for (let j = i; j < Math.min(i + 32, bytes.length); j++) r[j] = bytes[j] ^ cinta[j - i];
  }
  return r;
}

export function enmascarar(texto, clave, etiqueta) {
  return Array.from(mezclar(aBytes(texto), clave, etiqueta), (b) => b.toString(16).padStart(2, '0')).join('');
}
// null when it is not a mask, or was not made with this key and label (the result is not a token).
export function desenmascarar(hex, clave, etiqueta) {
  if (typeof hex !== 'string' || !/^([0-9a-f]{2})+$/.test(hex)) return null;
  const b = new Uint8Array(hex.length / 2);
  for (let i = 0; i < b.length; i++) b[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  const t = String.fromCharCode(...mezclar(b, clave, etiqueta));
  return /^[A-Za-z0-9_-]+$/.test(t) ? t : null;
}
