// World generator: climate -> relief -> water erosion -> talus -> lakes/rivers -> 2 m detail + placement masks.
import { Noise, mulberry, clamp, lerp, smooth, hash2 } from '../core/noise.js';

export const WORLD = 4096;          // metres across
export const N = 1024;              // sim grid
export const M = 2048;              // final height grid
export const B = { SNOW: 0, FOREST: 1, JUNGLE: 2, SAHARA: 3 };

export function generateWorld(seed, progress = () => {}) {
  const T0 = Date.now();
  const cell = WORLD / N, NN = N * N;
  const n1 = new Noise(seed), n2 = new Noise(seed ^ 0x51ab), n3 = new Noise(seed ^ 0x9e37), n4 = new Noise(seed ^ 0x1234567);
  const h = new Float32Array(NN), hard = new Float32Array(NN), rain = new Float32Array(NN);
  const bio = new Float32Array(NN * 4);
  progress(0.02, 'Raising the land');

  for (let j = 0, k = 0; j < N; j++) {
    const z = (j + 0.5) * cell - WORLD / 2;
    for (let i = 0; i < N; i++, k++) {
      const x = (i + 0.5) * cell - WORLD / 2;
      const kx = x / 1000, kz = z / 1000;
      // --- climate, warped so borders wander
      const wx = n1.fbm(kx * 1.1 + 3, kz * 1.1, 4) * 420, wz = n1.fbm(kx * 1.1, kz * 1.1 + 40, 4) * 420;
      const cx = x + wx, cz = z + wz;
      const snow = smooth(-820, -1090, cz);
      const south = smooth(-60, 200, cz);
      const east = smooth(-130, 150, cx + cz * 0.12);
      const desert = south * east, jungle = south * (1 - east);
      const forest = Math.max(0, 1 - snow - south);
      const b = k * 4; bio[b] = snow; bio[b + 1] = forest; bio[b + 2] = jungle; bio[b + 3] = desert;
      // --- island shelf
      const ax = Math.abs(x) / 1920, az = Math.abs(z) / 1920;
      const edge = Math.pow(ax ** 3.6 + az ** 3.6, 1 / 3.6) + n2.fbm(kx * 1.5, kz * 1.5, 6) * 0.24;
      const land = smooth(1.03, 0.86, edge);
      // --- relief per biome
      const base = 13 + n2.fbm(kx * 0.9, kz * 0.9 + 7, 4) * 15;
      let hS = 0, hF = 0, hJ = 0, hD = 0, hrd = 0.35;
      if (snow > 0.001) {
        const mask = smooth(-0.22, 0.42, n3.fbm(kx * 0.85 + 5, kz * 0.85, 3));
        const r = n1.ridged(kx * 1.35 + 2, kz * 1.35, 7);
        hS = 26 + n2.fbm(kx * 3, kz * 3, 4) * 11 + mask * Math.pow(r, 1.35) * 430;
        hrd += snow * mask * 0.5;
      }
      if (forest > 0.001) {
        const r = n3.ridged(kx * 1.7 + 9, kz * 1.7, 6), m = smooth(0.02, 0.5, n2.fbm(kx * 1.15, kz * 1.15 + 3, 3));
        hF = 15 + n1.fbm(kx * 2.3, kz * 2.3 + 5, 6) * 26 + m * r * 130;
        hrd += forest * m * 0.35;
      }
      if (jungle > 0.001) {
        const c = n3.fbm(kx * 5.2, kz * 5.2 + 13, 3), m = smooth(-0.1, 0.35, n1.fbm(kx * 1.4 + 20, kz * 1.4, 3));
        const karst = smooth(0.16, 0.36, c) * m;
        hJ = 6 + n2.fbm(kx * 2.6 + 8, kz * 2.6, 5) * 17 + karst * (62 + 40 * n1.n(kx * 9, kz * 9));
        hrd += jungle * karst * 0.5;
      }
      if (desert > 0.001) {
        const flat = smooth(0.08, 0.3, n1.fbm(kx * 1.25 + 31, kz * 1.25 + 4, 3));
        // dunes: wind from the west, soft windward face, steep lee
        const ang = n2.n(kx * 0.8, kz * 0.8) * 0.7, dx = Math.cos(ang), dz = Math.sin(ang);
        const warp = n3.fbm(kx * 3.1, kz * 3.1, 3) * 0.95;
        const prof = p => { p -= Math.floor(p); return p < 0.72 ? Math.sin((p / 0.72) * Math.PI * 0.5) ** 1.5 : Math.cos(((p - 0.72) / 0.28) * Math.PI * 0.5) ** 1.15; };
        const d1 = prof((x * dx + z * dz) / 190 + warp * 1.5), d2 = prof((x * dx - z * dz * 0.7) / 61 + warp * 2.4);
        const amp = smooth(-0.45, 0.4, n1.fbm(kx * 1.7, kz * 1.7 + 9, 3));
        const dunes = d1 * lerp(5, 27, amp) + d2 * lerp(1.2, 4.6, amp);
        // sandstone mesas, cut in steps
        const me = n3.fbm(kx * 2.7 + 50, kz * 2.7, 5) + 0.12, step = v => { const f = v * 4, q = Math.floor(f), r = f - q; return (q + smooth(0.55, 0.95, r)) / 4; };
        const mesa = flat * step(clamp((me - 0.12) * 2.6)) * 96;
        hD = 12 + dunes * (1 - smooth(2, 20, mesa)) * (1 - flat * 0.72) + mesa;
        hrd += desert * smooth(3, 18, mesa) * 0.6 - desert * 0.25 * (1 - flat);
      }
      const sum = snow + forest + jungle + desert || 1;
      let H = base + (hS * snow + hF * forest + hJ * jungle + hD * desert) / sum;
      h[k] = lerp(-34 + n2.n(kx * 4, kz * 4) * 5, H, land);
      hard[k] = clamp(hrd);
      rain[k] = snow * 0.85 + forest * 1.0 + jungle * 1.35 + desert * 0.07;
    }
  }

  // ---------- hydraulic erosion (droplets) ----------
  progress(0.2, 'Rain carves the valleys');
  const rnd = mulberry(seed ^ 0xabcdef), drops = 150000, R = 3;
  const bo = [], bw = []; let bs = 0;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const d = Math.hypot(x, y); if (d < R) { bo.push(y * N + x); bw.push(1 - d / R); bs += 1 - d / R; } }
  for (let i = 0; i < bw.length; i++) bw[i] /= bs;
  const flowVis = new Float32Array(NN), dep = new Float32Array(NN);
  for (let d = 0; d < drops; d++) {
    let px = R + 1 + rnd() * (N - 2 * R - 3), pz = R + 1 + rnd() * (N - 2 * R - 3);
    const sk = (pz | 0) * N + (px | 0);
    if (h[sk] < 1 || rnd() > rain[sk]) continue;
    let dx = 0, dz = 0, v = 1, w = 1, s = 0;
    for (let it = 0; it < 56; it++) {
      const ix = px | 0, iz = pz | 0, k = iz * N + ix, fx = px - ix, fz = pz - iz;
      const a = h[k], b = h[k + 1], c = h[k + N], e = h[k + N + 1];
      const gx = (b - a) * (1 - fz) + (e - c) * fz, gz = (c - a) * (1 - fx) + (e - b) * fx;
      const H0 = a * (1 - fx) * (1 - fz) + b * fx * (1 - fz) + c * (1 - fx) * fz + e * fx * fz;
      dx = dx * 0.08 - gx * 0.92; dz = dz * 0.08 - gz * 0.92;
      const l = Math.hypot(dx, dz); if (l < 1e-5) break; dx /= l; dz /= l;
      const nx = px + dx, nz = pz + dz;
      if (nx < R + 1 || nz < R + 1 || nx > N - R - 2 || nz > N - R - 2) break;
      const jx = nx | 0, jz = nz | 0, q = jz * N + jx, ux = nx - jx, uz = nz - jz;
      const H1 = h[q] * (1 - ux) * (1 - uz) + h[q + 1] * ux * (1 - uz) + h[q + N] * (1 - ux) * uz + h[q + N + 1] * ux * uz;
      const dh = H1 - H0, cap = Math.max(-dh, 0.03) * v * w * 2.6;
      flowVis[k] += w;
      if (s > cap || dh > 0) {
        const amt = dh > 0 ? Math.min(dh, s) : (s - cap) * 0.28; s -= amt; dep[k] += amt;
        h[k] += amt * (1 - fx) * (1 - fz); h[k + 1] += amt * fx * (1 - fz); h[k + N] += amt * (1 - fx) * fz; h[k + N + 1] += amt * fx * fz;
      } else {
        const er = Math.min((cap - s) * 0.32, -dh) * (1 - hard[k] * 0.55);
        for (let i = 0; i < bo.length; i++) h[k + bo[i]] -= er * bw[i];
        s += er;
      }
      v = Math.sqrt(Math.max(0, v * v - dh * 3)); w *= 0.985; px = nx; pz = nz;
      if (H1 < -3) break;
    }
  }
  // ---------- talus slip ----------
  progress(0.42, 'Cliffs crumble');
  for (let it = 0; it < 10; it++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
    const k = j * N + i, lim = lerp(3.0, 9.5, hard[k]) - bio[k * 4 + 3] * (1 - hard[k]) * 0.5;
    let best = 0, bk = -1;
    const t = h[k];
    let d = t - h[k - 1]; if (d > best) { best = d; bk = k - 1; } d = t - h[k + 1]; if (d > best) { best = d; bk = k + 1; }
    d = t - h[k - N]; if (d > best) { best = d; bk = k - N; } d = t - h[k + N]; if (d > best) { best = d; bk = k + N; }
    if (best > lim) { const m = (best - lim) * 0.35; h[k] -= m; h[bk] += m; }
  }

  // ---------- fill pits (priority flood) ----------
  progress(0.52, 'Lakes fill');
  const fill = new Float32Array(NN).fill(1e9), heapK = new Int32Array(NN + 8), heapV = new Float32Array(NN + 8); let hn = 0;
  const push = (k, v) => { let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (heapV[p] <= v) break; heapV[i] = heapV[p]; heapK[i] = heapK[p]; i = p; } heapV[i] = v; heapK[i] = k; };
  const pop = () => { const r = heapK[0], v = heapV[--hn], k = heapK[hn]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && heapV[c + 1] < heapV[c]) c++; if (heapV[c] >= v) break; heapV[i] = heapV[c]; heapK[i] = heapK[c]; i = c; } heapV[i] = v; heapK[i] = k; return r; };
  const down = new Int32Array(NN).fill(-1), order = new Int32Array(NN); let on = 0;
  for (let i = 0; i < N; i++) for (const k of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (fill[k] > 1e8) { fill[k] = Math.max(h[k], 0); push(k, fill[k]); }
  const D8 = [-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1];
  while (hn > 0) {
    const k = pop(); order[on++] = k; const i = k % N, j = (k / N) | 0;
    for (let d = 0; d < 8; d++) {
      const q = k + D8[d]; if (q < 0 || q >= NN || fill[q] < 1e8) continue;
      const qi = q % N; if (Math.abs(qi - i) > 1) continue;
      fill[q] = Math.max(h[q], 0, fill[k] + 0.001 + 0.016 * hash2(q, 5, seed)); down[q] = k; push(q, fill[q]);
    }
  }
  // ---------- flow, rivers ----------
  progress(0.62, 'Rivers find the sea');
  const acc = new Float32Array(NN);
  for (let o = on - 1; o >= 0; o--) { const k = order[o]; acc[k] += rain[k]; const d = down[k]; if (d >= 0) acc[d] += acc[k]; }
  const water = new Float32Array(NN).fill(-100), wW = new Float32Array(NN), riv = new Float32Array(NN), wL = new Float32Array(NN);
  // lakes: connected flooded cells, big enough
  const seen = new Uint8Array(NN), stack = new Int32Array(NN);
  for (let k0 = 0; k0 < NN; k0++) {
    if (seen[k0] || h[k0] < 0 || fill[k0] - h[k0] < 0.5) continue;
    let sn = 0, cn = 0, dm = 0; stack[sn++] = k0; seen[k0] = 1; const list = []; let lv = 1e9;
    while (sn) { const k = stack[--sn]; list.push(k); dm = Math.max(dm, fill[k] - h[k]); lv = Math.min(lv, fill[k]); cn++;
      for (let d = 0; d < 4; d++) { const q = k + D8[d]; if (q >= 0 && q < NN && !seen[q] && h[q] >= 0 && fill[q] - h[q] > 0.12) { seen[q] = 1; stack[sn++] = q; } } }
    const des = bio[k0 * 4 + 3] > 0.5; let ma = 0, lo = 1e9; for (const k of list) { if (acc[k] > ma) ma = acc[k]; if (h[k] < lo) lo = h[k]; }
    if (des && ma < 1500) { // dry basin; a few hold an oasis
      if (cn > 60 && hash2(k0, 3, seed) < 0.3) { const l = Math.min(lv, lo + Math.min(2.6, dm * 0.45)); for (const k of list) { if (h[k] < l) { water[k] = l; } riv[k] = Math.max(riv[k], smooth(l + 3.5, l + 0.3, h[k])); } }
      continue;
    }
    if (cn >= 26 && cn < 9000 && dm > 0.9 && lv < 230) for (const k of list) { water[k] = lv; riv[k] = 1; }
    else for (const k of list) h[k] = Math.max(h[k], fill[k] - 0.1);
  }
  const TH = 1500, sum = new Float32Array(NN), sw = new Float32Array(NN), bed = new Float32Array(NN).fill(1e9);
  for (let o = 0; o < on; o++) {
    const k = order[o]; if (acc[k] < TH || h[k] < -1.5) continue;
    const A = acc[k], rad = clamp(1.25 + Math.sqrt(A - TH) * 0.0105, 1.3, 5.2), depth = clamp(0.9 + rad * 0.55, 1.2, 3.6);
    const lvl = Math.max(fill[k] - 0.55, 0), i = k % N, j = (k / N) | 0, rr = Math.ceil(rad + 3);
    for (let y = -rr; y <= rr; y++) for (let x = -rr; x <= rr; x++) {
      const a = i + x, b = j + y; if (a < 1 || b < 1 || a >= N - 1 || b >= N - 1) continue;
      const q = b * N + a, d = Math.hypot(x, y); if (d > rad + 3) continue;
      const w = 1 / (0.2 + d * d); sum[q] += lvl * w; sw[q] += w;
      const t = d / rad, tgt = d < rad ? lvl - depth * (1 - t * t) : lvl + (d - rad) * 0.85;
      if (tgt < bed[q]) bed[q] = tgt;
      riv[q] = Math.max(riv[q], smooth(rad + 3, rad * 0.6, d));
    }
  }
  for (let k = 0; k < NN; k++) if (sw[k] > 0) { h[k] = Math.min(h[k], bed[k]); const l = sum[k] / sw[k]; water[k] = water[k] > -50 ? Math.max(water[k], l - 0.02) : l; }
  // moisture: grow the river mask outward
  const wet = riv.slice();
  for (let p = 0; p < 3; p++) {
    for (let j = 0; j < N; j++) { let v = 0; for (let i = 0; i < N; i++) { const k = j * N + i; v = Math.max(wet[k], v * 0.86); wet[k] = v; } v = 0; for (let i = N - 1; i >= 0; i--) { const k = j * N + i; v = Math.max(wet[k], v * 0.86); wet[k] = v; } }
    for (let i = 0; i < N; i++) { let v = 0; for (let j = 0; j < N; j++) { const k = j * N + i; v = Math.max(wet[k], v * 0.86); wet[k] = v; } v = 0; for (let j = N - 1; j >= 0; j--) { const k = j * N + i; v = Math.max(wet[k], v * 0.86); wet[k] = v; } }
  }
  // dilate water level so shore interpolation is clean
  for (let k = 0; k < NN; k++) if (water[k] < -50 && h[k] < 0.6) water[k] = 0;
  for (let p = 0; p < 3; p++) { wL.set(water); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (wL[k] > -50) continue; let s = 0, c = 0; for (let d = 0; d < 8; d++) { const v = wL[k + D8[d]]; if (v > -50) { s += v; c++; } } if (c) water[k] = Math.min(s / c, h[k] - [0.15, 0.75, 1.4][p]); } }

  // ---------- final 2 m grid ----------
  progress(0.74, 'Shaping stone and sand');
  const H = new Float32Array(M * M), mc = WORLD / M;
  const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const tmp = new Float32Array(M * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) {
    const g = (i + 0.5) / 2 - 0.5, a = Math.floor(g), t = g - a, o = j * N, c = v => o + (v < 0 ? 0 : v > N - 1 ? N - 1 : v);
    tmp[j * M + i] = cr(h[c(a - 1)], h[c(a)], h[c(a + 1)], h[c(a + 2)], t);
  }
  for (let j = 0; j < M; j++) {
    const g = (j + 0.5) / 2 - 0.5, a = Math.floor(g), t = g - a, c = v => (v < 0 ? 0 : v > N - 1 ? N - 1 : v) * M;
    const o0 = c(a - 1), o1 = c(a), o2 = c(a + 1), o3 = c(a + 2), nj = clamp(a, 1, N - 2);
    for (let i = 0; i < M; i++) {
      let v = cr(tmp[o0 + i], tmp[o1 + i], tmp[o2 + i], tmp[o3 + i], t);
      const k = nj * N + clamp(i >> 1, 1, N - 2);
      const sl = Math.hypot(h[k + 1] - h[k - 1], h[k + N] - h[k - N]) / (2 * cell);
      const x = i * mc, z = j * mc, rk = smooth(0.35, 1.1, sl) * (1 - riv[k]), sand = bio[k * 4 + 3] * (1 - rk);
      const f = n4.fbm(x * 0.045, z * 0.045, 3);
      v += f * lerp(0.55, 0.12, sand) * (1 - riv[k] * 0.8);
      if (rk > 0.01) v += (n4.ridged(x * 0.03, z * 0.03, 4) - 0.45) * rk * 6.5;
      H[j * M + i] = v;
    }
  }

  // ---------- maps ----------
  progress(0.84, 'Seeding life');
  const nrm = new Uint8Array(M * M * 4), clamp255 = v => (v < 0 ? 0 : v > 255 ? 255 : v) | 0;
  // sky visibility at 512
  const Q = 512, sky = new Float32Array(Q * Q), qs = M / Q;
  for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) {
    const a = (i + 0.5) * qs | 0, b = (j + 0.5) * qs | 0, h0 = H[b * M + a]; let o = 0;
    for (let d = 0; d < 8; d++) { const an = d * Math.PI / 4 + 0.2, cx = Math.cos(an), cz = Math.sin(an); let m = 0; for (let s = 2; s < 60; s = (s * 1.7) | 0) { const p = clamp(a + cx * s | 0, 0, M - 1), q = clamp(b + cz * s | 0, 0, M - 1); m = Math.max(m, (H[q * M + p] - h0) / (s * mc)); } o += 1 / Math.sqrt(1 + m * m); }
    sky[j * Q + i] = o / 8;
  }
  const skyAt = (i, j) => { const x = clamp((i + 0.5) / qs - 0.5, 0, Q - 1.01), y = clamp((j + 0.5) / qs - 0.5, 0, Q - 1.01), a = x | 0, b = y | 0, u = x - a, v = y - b, k = b * Q + a; return (sky[k] * (1 - u) + sky[k + 1] * u) * (1 - v) + (sky[k + Q] * (1 - u) + sky[k + Q + 1] * u) * v; };
  for (let j = 0; j < M; j++) { const ju = Math.max(j - 1, 0) * M, jd = Math.min(j + 1, M - 1) * M;
    for (let i = 0; i < M; i++) {
      const gx = (H[j * M + Math.min(i + 1, M - 1)] - H[j * M + Math.max(i - 1, 0)]) / (2 * mc), gz = (H[jd + i] - H[ju + i]) / (2 * mc);
      const l = 1 / Math.sqrt(1 + gx * gx + gz * gz), o = (j * M + i) * 4;
      nrm[o] = clamp255((-gx * l * 0.5 + 0.5) * 255 + 0.5); nrm[o + 1] = clamp255((-gz * l * 0.5 + 0.5) * 255 + 0.5);
      nrm[o + 2] = clamp255(skyAt(i, j) * 255); nrm[o + 3] = 255;
    } }
  const biome = new Uint8Array(NN * 4), aux = new Uint8Array(NN * 4);
  for (let k = 0; k < NN; k++) {
    const b = k * 4, s = bio[b] + bio[b + 1] + bio[b + 2] + bio[b + 3] || 1;
    for (let c = 0; c < 4; c++) biome[b + c] = clamp255((bio[b + c] / s) * 255 + 0.5);
    const i = k % N, j = (k / N) | 0, x = i * cell, z = j * cell;
    const clear = n3.fbm(x * 0.0042, z * 0.0042, 4);            // forest clearings
    const sl = i > 0 && j > 0 && i < N - 1 && j < N - 1 ? Math.hypot(h[k + 1] - h[k - 1], h[k + N] - h[k - N]) / (2 * cell) : 0;
    let tree = bio[b + 1] * smooth(-0.24, 0.16, clear) + bio[b + 2] * smooth(-0.5, 0.0, clear) + bio[b] * smooth(0.0, 0.34, clear) * smooth(190, 95, h[k]) + bio[b + 3] * (smooth(0.25, 0.75, wet[k]) * 0.6 + 0.045 * smooth(-0.1, 0.4, clear));
    tree *= smooth(1.0, 0.5, sl) * smooth(1.2, 3.2, h[k]) * (1 - smooth(0.7, 0.95, riv[k])) * (water[k] > h[k] - 0.25 ? 0 : 1);
    aux[b] = clamp255(wet[k] * 255); aux[b + 1] = clamp255(clamp(flowVis[k] * 0.02) * 255); aux[b + 2] = clamp255(tree * 255); aux[b + 3] = clamp255(clamp(dep[k] * 0.12) * 255);
  }
  progress(1, 'Done');
  return { seed, height: H, normal: nrm, water, biome, aux, ms: Date.now() - T0 };
}

// ---------- tree scatter: jittered grid, deterministic ----------
export const TREE_KINDS = ['pine', 'pineS', 'oak', 'birch', 'jungleA', 'jungleB', 'palm', 'acacia', 'snowpine', 'deadtree', 'bush'];
export function scatterTrees(w) {
  const step = 6.2, G = Math.floor(WORLD / step), out = [];
  const nz = new Noise(w.seed ^ 0x7777), cell = WORLD / N, mc = WORLD / M;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const r0 = hash2(i, j, w.seed), r1 = hash2(i, j, w.seed + 1), r2 = hash2(i, j, w.seed + 2), r3 = hash2(i, j, w.seed + 3), r4 = hash2(i, j, w.seed + 4);
    const px = (i + 0.12 + r1 * 0.76) * step, pz = (j + 0.12 + r2 * 0.76) * step;
    const k = clamp(pz / cell | 0, 0, N - 1) * N + clamp(px / cell | 0, 0, N - 1), d = w.aux[k * 4 + 2] / 255;
    if (r0 > d * 0.62) continue;
    const s = w.biome[k * 4] / 255, f = w.biome[k * 4 + 1] / 255, ju = w.biome[k * 4 + 2] / 255;
    let kind; const q = r3, mix = nz.fbm(px * 0.006, pz * 0.006, 3);
    if (q < s) kind = r4 < 0.94 ? 8 : 9;
    else if (q < s + f) kind = mix > 0.02 ? (r4 < 0.62 ? 0 : r4 < 0.86 ? 1 : r4 < 0.97 ? 3 : 9) : (r4 < 0.55 ? 2 : r4 < 0.84 ? 3 : r4 < 0.96 ? 0 : 9);
    else if (q < s + f + ju) kind = r4 < 0.42 ? 4 : r4 < 0.78 ? 5 : 6;
    else kind = w.aux[k * 4] / 255 > 0.45 ? (r4 < 0.85 ? 6 : 7) : r4 < 0.72 ? 7 : 9;
    const hi = clamp(px / mc | 0, 0, M - 1), hj = clamp(pz / mc | 0, 0, M - 1), y = w.height[hj * M + hi];
    if (y < 0.8 || w.water[k] > y - 0.3) continue;
    out.push(px - WORLD / 2, y, pz - WORLD / 2, 0.72 + r1 * 0.62 + (r4 > 0.985 ? 0.35 : 0), r2 * 6.2832, kind);
  }
  return new Float32Array(out);
}
