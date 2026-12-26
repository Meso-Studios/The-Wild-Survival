// Caves: picks cliff feet, lays out halls and tunnels under the hill, and turns them into rock.
import { Noise, mulberry, clamp, lerp, smooth } from '../core/noise.js';
import { M, N, WORLD } from './gen.js';
export const CN = 144;              // metres across one cave box
export const PER = 3;               // caves in each land
const hAt = (w, x, z) => { const gx = clamp((x + 2048) * .5 - .5, 0, M - 1.01), gz = clamp((z + 2048) * .5 - .5, 0, M - 1.01), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * M + i, H = w.height; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + M] * (1 - u) + H[k + M + 1] * u) * v; };
const cellK = (x, z) => clamp((z + 2048) >> 2, 0, N - 1) * N + clamp((x + 2048) >> 2, 0, N - 1);
const wetAt = (w, x, z) => { const l = w.water[cellK(x, z)]; return l > -50 && l > hAt(w, x, z) - .6; };

export function pickCaves(w, seed) {
  const R = mulberry(seed ^ 0xcafe11), out = [], got = [0, 0, 0, 0];
  const cand = [[], [], [], []];
  for (let t = 0; t < 60000; t++) {
    const x = (R() - .5) * 3560, z = (R() - .5) * 3560, k = cellK(x, z) * 4; let b = 0; for (let c = 1; c < 4; c++) if (w.biome[k + c] > w.biome[k + b]) b = c; if (w.biome[k + b] < 225) continue;
    const h = hAt(w, x, z); if (h < 3 || h > 190 || wetAt(w, x, z)) continue;
    const gx = hAt(w, x + 5, z) - hAt(w, x - 5, z), gz = hAt(w, x, z + 5) - hAt(w, x, z - 5), g = Math.hypot(gx, gz) / 10; if (g < .18 || g > 1.5) continue;
    const dx = gx / g / 10, dz = gz / g / 10, up = d => hAt(w, x + dx * d, z + dz * d) - h; const u8 = up(8), u16 = up(16), u30 = up(30), u60 = up(60), o8 = up(-8), o18 = up(-18), o30 = up(-30);
    if (u8 < 4.6 || u16 < 10 || u30 < 11 || u60 < 7) continue; if (o8 < -4.5 || o18 < -10 || o30 < -17 || o8 > 1 || o18 > 3) continue; if (wetAt(w, x - dx * 10, z - dz * 10)) continue;
    // shoulder check: a wall on both sides, not a spike
    const s1 = hAt(w, x + dx * 14 - dz * 11, z + dz * 14 + dx * 11) - h, s2 = hAt(w, x + dx * 14 + dz * 11, z + dz * 14 - dx * 11) - h; if (Math.min(s1, s2) < 5) continue;
    cand[b].push({ x, z, dx, dz, h, b, sc: Math.min(u8, 8) * 1.2 + Math.min(u16, 20) * .5 + Math.min(u30, 34) * .25 - Math.abs(o8) * 1.1 - Math.abs(o18) * .45 + R() * 2 });
  }
  for (let b = 0; b < 4; b++) { cand[b].sort((p, q) => q.sc - p.sc); for (const c of cand[b]) { if (got[b] >= PER) break; if (out.some(o => Math.hypot(o.mouth.x - c.x, o.mouth.z - c.z) < 430)) continue; const L = layout(w, c, seed); if (!L) continue; got[b]++; L.id = out.length; out.push(L); apron(w, L); } }
  return out;
}
// floors and halls: a small tree of nodes, each with half width, height and floor level
function layout(w, c, seed) {
  for (let tr = 0; tr < 7; tr++) {
    const R = mulberry((seed * 31 + (c.x * 13 | 0) * 7 + (c.z | 0) + tr * 977) >>> 0), nd = [], ed = []; const add = (x, z, y, wd, ht, k, from) => { nd.push({ x, z, y, w: wd, h: ht, k }); if (from !== undefined) ed.push([from, nd.length - 1]); return nd.length - 1; };
    const roof = (x, z, y, ht) => hAt(w, x, z) - (y + ht); const y0 = c.h - .12; const an0 = Math.atan2(c.dx, c.dz); let ok = true;
    const o = add(c.x - c.dx * 13, c.z - c.dz * 13, Math.max(y0, hAt(w, c.x - c.dx * 13, c.z - c.dz * 13) + .1), 6.6, 6.4, 'out'); const e = add(c.x, c.z, y0, 5.8, 6.2, 'mouth', o); let last = add(c.x + c.dx * 8, c.z + c.dz * 8, y0 - .5, 4.4, 5.2, 'way', e), an = an0, x = c.x + c.dx * 8, z = c.z + c.dz * 8, y = y0 - .5;
    const walk = (n, len, dn, wd, ht, from, a0, sp = .55) => { let L = from; an = a0; for (let i = 0; i < n; i++) { let ba = an, bs = -1e9; for (let q = 0; q < 7; q++) { const a = an + (R() - .5) * 2 * sp, X = x + Math.sin(a) * len, Z = z + Math.cos(a) * len, Y = y - dn; let s = Math.min(roof(X, Z, Y, ht), 16) + R() * 3; for (const p of nd) { const d = Math.hypot(p.x - X, p.z - Z); if (d < p.w + wd + 3 && p !== nd[L]) s -= 14; } if (s > bs) { bs = s; ba = a; } } an = ba; x += Math.sin(an) * len; z += Math.cos(an) * len; y -= dn * (.6 + R() * .8); if (roof(x, z, y, ht) < 3.5) ok = false; L = add(x, z, y, wd * (.9 + R() * .25), ht * (.9 + R() * .25), 'way', L); } return L; };
    last = walk(2 + (R() * 2 | 0), 9.5, 1.5, 3.7, 4.6, last, an0); if (!ok) continue;
    const hall = (from, rad, ht, len, dn, k) => { const w0 = rad, X = x + Math.sin(an) * (len + w0 * .7), Z = z + Math.cos(an) * (len + w0 * .7), Y = y - dn; if (roof(X, Z, Y, ht) < 4) ok = false; x = X; z = Z; y = Y; return add(X, Z, Y, rad, ht, k, from); };
    const A = hall(last, 13 + R() * 4, 9.5 + R() * 3.5, 4, 1.4, 'hall'); if (!ok) continue; const ax = x, az = z, ay = y, aa = an, sd = R() < .5 ? 1 : -1;
    // side branch to a den
    x = ax; z = az; y = ay; an = aa + sd * (1.0 + R() * .5); x += Math.sin(an) * nd[A].w * .8; z += Math.cos(an) * nd[A].w * .8; let q = walk(1 + (R() * 2 | 0), 9, .5, 3.1, 4.1, A, an, .35); const C = hall(q, 7.5 + R() * 2, 5.2 + R(), 2, .4, 'den'); if (!ok) continue; const cx = x, cz = z, cy = y;
    // far hall with the pool
    x = ax; z = az; y = ay; an = aa - sd * (.35 + R() * .5); x += Math.sin(an) * nd[A].w * .8; z += Math.cos(an) * nd[A].w * .8; q = walk(1 + (R() * 2 | 0), 9.5, 1.3, 3.5, 4.5, A, an, .4); const D = hall(q, 11.5 + R() * 3.5, 8 + R() * 3, 3, 1.2, 'pool'); if (!ok) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, ylo = 1e9, yhi = -1e9; for (const p of nd) { x0 = Math.min(x0, p.x - p.w); x1 = Math.max(x1, p.x + p.w); z0 = Math.min(z0, p.z - p.w); z1 = Math.max(z1, p.z + p.w); ylo = Math.min(ylo, p.y); yhi = Math.max(yhi, p.y + p.h); } if (x1 - x0 > CN - 6 || z1 - z0 > CN - 6) continue; let wet = 0; for (const p of nd) if (p.k !== 'out' && wetAt(w, p.x, p.z)) wet++; if (wet) continue; if (ylo < -8) continue;
    // hole in the roof where the hill is thin enough
    let sky = null; for (const i of [D, A]) { const p = nd[i]; for (let t = 0; t < 10 && !sky; t++) { const a = R() * 6.28, r = p.w * .42 * R(), X = p.x + Math.sin(a) * r, Z = p.z + Math.cos(a) * r, h = hAt(w, X, Z), th = h - p.y - p.h; const sl = Math.hypot(hAt(w, X + 3, Z) - hAt(w, X - 3, Z), hAt(w, X, Z + 3) - hAt(w, X, Z - 3)) / 6; if (th > 1.5 && th < 24 && sl < .85) sky = { x: X, z: Z, r: 1.9 + R() * .9, y: h, node: i }; } if (sky) break; }
    const P = nd[D], pa = R() * 6.28, pool = { x: P.x + Math.sin(pa) * P.w * .34, z: P.z + Math.cos(pa) * P.w * .34, r: P.w * .52, y: P.y - .22 };
    return { b: c.b, seed: (seed + (c.x | 0) * 3 + (c.z | 0)) >>> 0, x0: Math.round((x0 + x1) / 2 - CN / 2), z0: Math.round((z0 + z1) / 2 - CN / 2), y0: Math.floor(ylo) - 5, y1: Math.ceil(yhi) + 6, nodes: nd, edges: ed, sky, pool, mouth: { x: c.x, z: c.z, y: y0, dx: c.dx, dz: c.dz } };
  } return null;
}
// ease the ground in front of the mouth so paws can walk in, and clear trees there
function apron(w, L) {
  const m = L.mouth, H = w.height; for (let j = -14; j <= 14; j++) for (let i = -14; i <= 14; i++) { const gi = ((m.x + 2048) / 2 | 0) + i, gj = ((m.z + 2048) / 2 | 0) + j; if (gi < 1 || gj < 1 || gi >= M - 1 || gj >= M - 1) continue; const x = (gi + .5) * 2 - 2048, z = (gj + .5) * 2 - 2048, a = (x - m.x) * m.dx + (z - m.z) * m.dz, s = Math.abs(-(x - m.x) * m.dz + (z - m.z) * m.dx); if (a > 2) continue; const k = smooth(11, 4.5, s) * smooth(-25, -8, a) * smooth(2.2, -1, a); if (k <= 0) continue; const q = gj * M + gi; H[q] = lerp(H[q], Math.min(H[q], m.y + .1) * .5 + (m.y + .1) * .5, k * .92); }
  const clr = (X, Z, r) => { const c = Math.ceil(r / 4); for (let j = -c; j <= c; j++) for (let i = -c; i <= c; i++) { const x = X + i * 4, z = Z + j * 4; if (Math.hypot(i, j) * 4 > r) continue; w.aux[cellK(x, z) * 4 + 2] = 0; } }; clr(m.x, m.z, 13); clr(m.x - m.dx * 14, m.z - m.dz * 14, 9); if (L.sky) clr(L.sky.x, L.sky.z, 9);
}
export function fixNormals(w, L) { const H = w.height, m = L.mouth, i0 = ((m.x + 2048) / 2 | 0), j0 = ((m.z + 2048) / 2 | 0); for (let j = j0 - 16; j <= j0 + 16; j++) for (let i = i0 - 16; i <= i0 + 16; i++) { if (i < 1 || j < 1 || i >= M - 1 || j >= M - 1) continue; const k = j * M + i, gx = (H[k + 1] - H[k - 1]) / 4, gz = (H[k + M] - H[k - M]) / 4, l = 1 / Math.sqrt(1 + gx * gx + gz * gz), o = k * 4; w.normal[o] = clamp((-gx * l * .5 + .5) * 255 + .5, 0, 255) | 0; w.normal[o + 1] = clamp((-gz * l * .5 + .5) * 255 + .5, 0, 255) | 0; } }

// ---------- rock ----------
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export function buildCave(L, hf) { // hf(x,z): ground height
  const n = CN, ny = L.y1 - L.y0 + 1, n1 = new Noise(L.seed), S = new Float32Array(n * n * ny).fill(3), at = (i, j, k) => (k * n + j) * n + i; const nd = L.nodes, seg = L.edges.map(([a, b]) => [nd[a], nd[b]]), halls = nd.filter(p => /hall|den|pool/.test(p.k));
  // cheap 3d noise: lattice of random values
  const LN = 32, lat = new Float32Array(LN * LN * LN), rr = mulberry(L.seed ^ 77); for (let i = 0; i < lat.length; i++) lat[i] = rr() * 2 - 1; const n3 = (x, y, z) => { let i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); const q = (a, b, c) => lat[(((c & 31) << 5 | (b & 31)) << 5) | (a & 31)]; return ((q(i, j, k) * (1 - u) + q(i + 1, j, k) * u) * (1 - v) + (q(i, j + 1, k) * (1 - u) + q(i + 1, j + 1, k) * u) * v) * (1 - w) + ((q(i, j, k + 1) * (1 - u) + q(i + 1, j, k + 1) * u) * (1 - v) + (q(i, j + 1, k + 1) * (1 - u) + q(i + 1, j + 1, k + 1) * u) * v) * w; };
  const flo = new Float32Array(n * n), T = [], ice = L.b === 0, sand = L.b === 3; const cyl = L.sky;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = L.x0 + i, z = L.z0 + j, wx = x + n3(x * .11, 3, z * .11) * 1.9 + n3(x * .27, 9, z * .27) * .8, wz = z + n3(x * .11, 31, z * .11) * 1.9 + n3(x * .27, 17, z * .27) * .8; T.length = 0; let fs = 0, fw = 0;
    for (const [a, b] of seg) { const ux = b.x - a.x, uz = b.z - a.z, t = clamp(((wx - a.x) * ux + (wz - a.z) * uz) / (ux * ux + uz * uz)), d = Math.hypot(a.x + ux * t - wx, a.z + uz * t - wz); const big = p => /hall|den|pool/.test(p.k), wa = big(a) ? 3.6 : a.w, wb = big(b) ? 3.6 : b.w, ha = big(a) ? 4.6 : a.h, hb = big(b) ? 4.6 : b.h, wd = lerp(wa, wb, t), q = d / wd; if (q > 1.9) continue; const fy = lerp(a.y, b.y, t); T.push(q, fy, lerp(ha, hb, t), wd); const W = Math.exp(-q * q * 2.2); fs += fy * W; fw += W; }
    for (const p of halls) { const d = Math.hypot(p.x - wx, p.z - wz), q = d / p.w; if (q > 1.6) continue; T.push(q, p.y, p.h, p.w * .8); const W = Math.exp(-q * q * 2.2) * 3; fs += p.y * W; fw += W; }
    if (!fw) continue; let F = fs / fw; if (L.pool) { const d = Math.hypot(L.pool.x - wx, L.pool.z - wz) / L.pool.r; if (d < 1.25) F -= 1.5 * smooth(1.25, .35, d); }
    F += n1.fbm(x * .16, z * .16, 3) * .42; flo[j * n + i] = F; const cd = cyl ? Math.hypot(cyl.x - x, cyl.z - z) + n3(x * .4, 5, z * .4) * .5 : 99;
    for (let k = 0; k < ny; k++) { const y = L.y0 + k; let D = 9; for (let c = 0; c < T.length; c += 4) { const q = T[c], v = Math.max(0, y - T[c + 1]) / T[c + 2]; D = smin(D, (Math.pow(Math.pow(q, 2.5) + Math.pow(v, 2.1), .42) - 1) * Math.min(T[c + 3], T[c + 2]) * .9, 1.6); } if (cd < 8 && y > F + 2.5) D = smin(D, cd - cyl.r - Math.max(0, 2.4 - (cyl.y - y) * .35) * .35, 1.4);
      if (D < 3.2 && D > -3.4) { let nn = n3(x * .19, y * .23, z * .19) * 1.05 + n3(x * .47, y * .52, z * .47) * .48; if (sand) nn = nn * .55 + Math.sin(y * 1.9 + n3(x * .08, y * .1, z * .08) * 3) * .34; else if (ice) nn = nn * .5 - Math.abs(n3(x * .24, y * .34, z * .24)) * .9 + .25; else nn += (Math.abs(n3(x * .15 + 9, y * .42, z * .15)) - .4) * .8; D += nn * smooth(-.2, 1.6, y - F); }
      const fl = F - y; S[at(i, j, k)] = D > fl ? D : fl > 0 || D > fl - .9 ? -smin(-D, -fl, .9) : fl; }
  }
  // only air that joins the mouth is kept
  { const vis = new Uint8Array(n * n * ny), st = [], mi = Math.round(L.mouth.x - L.x0), mj = Math.round(L.mouth.z - L.z0); for (let k = 0; k < ny && !st.length; k++) if (S[at(mi, mj, k)] < 0) st.push(at(mi, mj, k)); vis[st[0]] = 1; const nn2 = n * n; while (st.length) { const q = st.pop(), i = q % n, j = (q / n | 0) % n, k = q / nn2 | 0; for (const [a, ok] of [[q + 1, i < n - 1], [q - 1, i > 0], [q + n, j < n - 1], [q - n, j > 0], [q + nn2, k < ny - 1], [q - nn2, k > 0]]) if (ok && !vis[a] && S[a] < 0) { vis[a] = 1; st.push(a); } } for (let q = 0; q < S.length; q++) if (S[q] < 0 && !vis[q]) S[q] = .4; }
  // columns: floor, ceiling, light, room to stand
  const Q = new Float32Array(n * n * 4), dist = new Float32Array(n * n).fill(1e9), open = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i; let f = -1, c = -1; for (let k = 1; k < ny; k++) { const a = S[at(i, j, k - 1)], b = S[at(i, j, k)]; if (f < 0 && a >= 0 && b < 0) f = k - 1 + a / (a - b); else if (f >= 0 && a < 0 && b >= 0) { c = k - 1 + a / (a - b); if (c - f > 1.1) break; f = c = -1; } } if (f >= 0 && c < 0) c = ny + 60; if (f >= 0 && c - f > .9) { Q[q * 4] = f; Q[q * 4 + 1] = c; Q[q * 4 + 3] = c - f; const h = hf(L.x0 + i, L.z0 + j) - L.y0; if (h <= c) { dist[q] = 0; open.push(q); } } else Q[q * 4 + 3] = -1; }
  // keep only what joins the mouth; then spread floor levels into the rock
  const seen = new Uint8Array(n * n), st = [], mi = Math.round(L.mouth.x - L.x0), mj = Math.round(L.mouth.z - L.z0); st.push(mj * n + mi); seen[st[0]] = 1; while (st.length) { const q = st.pop(), i = q % n, j = q / n | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = i + a, Y = j + b; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const p = Y * n + X; if (!seen[p] && Q[p * 4 + 3] > 0) { seen[p] = 1; st.push(p); } } } for (let q = 0; q < n * n; q++) if (!seen[q]) Q[q * 4 + 3] = -1;
  // distance of light through the halls
  let fr = open.filter(q => seen[q]); const DD = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]; while (fr.length) { const nx = []; for (const q of fr) { const i = q % n, j = q / n | 0; for (const [a, b, d] of DD) { const X = i + a, Y = j + b; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const p = Y * n + X; if (Q[p * 4 + 3] > 0 && dist[p] > dist[q] + d + .01) { dist[p] = dist[q] + d; nx.push(p); } } } fr = nx; }
  for (let q = 0; q < n * n; q++) if (Q[q * 4 + 3] > 0) { let l = Math.exp(-dist[q] / 11); if (cyl) { const d = Math.hypot(cyl.x - L.x0 - q % n, cyl.z - L.z0 - (q / n | 0)); l = Math.max(l * (d < 9 && dist[q] < 9 ? .5 : 1), .62 * Math.exp(-(d * d) / 60)); } Q[q * 4 + 2] = l; }
  { let cur = []; const dn = new Float32Array(n * n).fill(1e9); for (let q = 0; q < n * n; q++) if (Q[q * 4 + 3] > 0) { dn[q] = 0; cur.push(q); } for (let it = 0; it < 14 && cur.length; it++) { const nx = []; for (const q of cur) { const i = q % n, j = q / n | 0; for (const [a, b, d] of DD) { const X = i + a, Y = j + b; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const p = Y * n + X; if (Q[p * 4 + 3] <= 0 && dn[p] > dn[q] + d + .01) { dn[p] = dn[q] + d; Q[p * 4] = Q[q * 4]; Q[p * 4 + 1] = Q[q * 4] + .2; Q[p * 4 + 2] = Q[q * 4 + 2]; Q[p * 4 + 3] = -dn[p]; nx.push(p); } } } cur = nx; } for (let q = 0; q < n * n; q++) if (dn[q] > 1e8) Q[q * 4 + 3] = -15; }
  // surface nets
  const id = new Int32Array(n * n * ny).fill(-1), P = [], NR = [], LT = [], IX = []; const sm = (x, y, z) => { const i = clamp(x | 0, 0, n - 2), j = clamp(z | 0, 0, n - 2), k = clamp(y | 0, 0, ny - 2), u = x - i, v = z - j, w = y - k; const l = (a, b, t) => a + (b - a) * t; return l(l(l(S[at(i, j, k)], S[at(i + 1, j, k)], u), l(S[at(i, j + 1, k)], S[at(i + 1, j + 1, k)], u), v), l(l(S[at(i, j, k + 1)], S[at(i + 1, j, k + 1)], u), l(S[at(i, j + 1, k + 1)], S[at(i + 1, j + 1, k + 1)], u), v), w); };
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], v8 = new Float32Array(8);
  for (let k = 0; k < ny - 1; k++) for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { let m = 0; for (let c = 0; c < 8; c++) { v8[c] = S[at(i + C[c][0], j + C[c][1], k + C[c][2])]; if (v8[c] < 0) m |= 1 << c; } if (m === 0 || m === 255) continue; let x = 0, y = 0, z = 0, c = 0; for (const [a, b] of E) { const p = v8[a], q = v8[b]; if ((p < 0) === (q < 0)) continue; const t = p / (p - q); x += C[a][0] + (C[b][0] - C[a][0]) * t; z += C[a][1] + (C[b][1] - C[a][1]) * t; y += C[a][2] + (C[b][2] - C[a][2]) * t; c++; } x = i + x / c; y = k + y / c; z = j + z / c;
    // outside the hill there is no rock to show
    if (y + L.y0 > hf(L.x0 + x, L.z0 + z) + 5) continue;
    id[at(i, j, k)] = P.length / 3; P.push(x, y, z); const e = .8; let gx = sm(x + e, y, z) - sm(x - e, y, z), gy = sm(x, y + e, z) - sm(x, y - e, z), gz = sm(x, y, z + e) - sm(x, y, z - e), l = -1 / (Math.hypot(gx, gy, gz) || 1); gx *= l; gy *= l; gz *= l; let ao = 0; for (const [d, wt] of [[1.2, .4], [2.6, .33], [5, .27]]) ao += wt * clamp(-sm(clamp(x + gx * d, 0, n - 1.01), clamp(y + gy * d, 0, ny - 1.01), clamp(z + gz * d, 0, n - 1.01)) / d * 1.15 + .12); NR.push(gx * 127, gy * 127, gz * 127, clamp(ao) * 127); const q = clamp(z + gz * 1.2 | 0, 0, n - 1) * n + clamp(x + gx * 1.2 | 0, 0, n - 1); let li = Q[q * 4 + 2]; if (cyl) { const d = Math.hypot(cyl.x - L.x0 - x, cyl.z - L.z0 - z), r = d - cyl.r; if (r < 3 && y + L.y0 > cyl.y - 26) li = Math.max(li, Math.exp(-Math.max(0, cyl.y - y - L.y0) / 11)); } LT.push(li * 255, 0, 0, 255); }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) IX.push(a, c, b, a, d, c); else IX.push(a, b, c, a, c, d); };
  for (let k = 1; k < ny - 1; k++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const s = S[at(i, j, k)] < 0; if (s !== S[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s); if (s !== S[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i - 1, j, k)], s); if (s !== S[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s); }
  return { id: L.id, F: Q, ny, pos: new Float32Array(P), nor: new Int8Array(NR), lit: new Uint8Array(LT), ix: new Uint32Array(IX) };
}
