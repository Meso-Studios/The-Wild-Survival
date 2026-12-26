// Seeded RNG + gradient noise. Shared by worker, main thread and tools.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash2(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const GX = new Float32Array(256), GY = new Float32Array(256);
for (let i = 0; i < 256; i++) { GX[i] = Math.cos((i / 256) * Math.PI * 2); GY[i] = Math.sin((i / 256) * Math.PI * 2); }
export class Noise {
  constructor(seed) {
    const r = mulberry(seed), p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
    this.p = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
  }
  // 2D gradient noise, quintic fade, about -1..1
  n(x, y) {
    const p = this.p, xf = Math.floor(x), yf = Math.floor(y);
    const X = xf & 255, Y = yf & 255, fx = x - xf, fy = y - yf;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const A = p[X] + Y, B = p[X + 1] + Y;
    const a = p[A], b = p[B], c = p[A + 1], d = p[B + 1];
    const na = GX[a] * fx + GY[a] * fy, nb = GX[b] * (fx - 1) + GY[b] * fy;
    const nc = GX[c] * fx + GY[c] * (fy - 1), nd = GX[d] * (fx - 1) + GY[d] * (fy - 1);
    const t = na + u * (nb - na);
    return (t + v * (nc + u * (nd - nc) - t)) * 1.5;
  }
  fbm(x, y, o, lac = 2.03, g = 0.5) {
    let s = 0, a = 1, n = 0;
    for (let i = 0; i < o; i++) { s += a * this.n(x, y); n += a; a *= g; const t = x * 0.8 - y * 0.6; y = (x * 0.6 + y * 0.8) * lac + 17.3; x = t * lac + 9.1; }
    return s / n;
  }
  ridged(x, y, o, lac = 2.05, g = 0.5) {
    let s = 0, a = 1, n = 0, w = 1;
    for (let i = 0; i < o; i++) {
      let r = 1 - Math.abs(this.n(x, y)); r *= r; s += a * r * w; n += a; w = Math.min(1, r * 1.6); a *= g;
      const t = x * 0.8 - y * 0.6; y = (x * 0.6 + y * 0.8) * lac + 31.7; x = t * lac + 11.9;
    }
    return s / n;
  }
}
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
