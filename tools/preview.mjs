import { generateWorld, scatterTrees, N, M } from '../src/world/gen.js'; import sharp from 'sharp';
const seed = +(process.argv[2] || 7), w = generateWorld(seed, (p, m) => console.log(p, m)); console.log('ms', w.ms);
let t = Date.now(); const tr = scatterTrees(w); console.log('trees', tr.length / 6, Date.now() - t, 'ms');
const cnt = {}; for (let i = 5; i < tr.length; i += 6) cnt[tr[i]] = (cnt[tr[i]] || 0) + 1; console.log(cnt);
let mx = -1e9, mn = 1e9; for (const v of w.height) { mx = Math.max(mx, v); mn = Math.min(mn, v); } console.log('h', mn, mx);
const im = Buffer.alloc(N * N * 3), C = [[235, 240, 248], [70, 105, 52], [38, 92, 40], [214, 178, 120]], area = [0, 0, 0, 0]; let land = 0;
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, o = (j * 2 * M + i * 2), h = w.height[o], nx = w.normal[o * 4] / 255 * 2 - 1, nz = w.normal[o * 4 + 1] / 255 * 2 - 1, ny = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz));
  let sh = Math.max(0, -nx * .55 - nz * .45 + ny * .7) * 1.15 * (w.normal[o * 4 + 2] / 255) + .12, c = [0, 0, 0]; for (let b = 0; b < 4; b++) for (let q = 0; q < 3; q++) c[q] += C[b][q] * w.biome[k * 4 + b] / 255;
  if (h > 0) { land++; let bi = 0; for (let b = 1; b < 4; b++) if (w.biome[k * 4 + b] > w.biome[k * 4 + bi]) bi = b; area[bi]++; }
  const rk = Math.min(1, Math.max(0, (0.82 - ny) * 6)); c = c.map((v, q) => v * (1 - rk) + [118, 108, 98][q] * rk);
  if (w.water[k] > h + 0.05) { c = [30, 90, 130]; sh = 0.9 - Math.min(.5, (w.water[k] - h) * .02); }
  for (let q = 0; q < 3; q++) im[k * 3 + q] = Math.min(255, c[q] * sh); }
for (let i = 0; i < tr.length; i += 6) { const a = (tr[i] + 2048) / 4 | 0, b = (tr[i + 2] + 2048) / 4 | 0, k = (b * N + a) * 3; for (let q = 0; q < 3; q++) im[k + q] *= .72; }
console.log('land', land / N / N, area.map(a => (a / land).toFixed(3)));
await sharp(im, { raw: { width: N, height: N, channels: 3 } }).png().toFile(process.argv[3] || '/tmp/world.png');
