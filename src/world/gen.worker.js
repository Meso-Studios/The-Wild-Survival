import { generateWorld, scatterTrees, M } from './gen.js';
import { pickCaves, fixNormals, buildCave, CN } from './cavegen.js';
onmessage = e => {
  const w = generateWorld(e.data.seed, (p, m) => postMessage({ p, m })); const caves = pickCaves(w, e.data.seed); for (const c of caves) fixNormals(w, c); const H = w.height;
  const hf = (x, z) => { const gx = (x + 2048) * .5 - .5, gz = (z + 2048) * .5 - .5, i = Math.floor(gx), j = Math.floor(gz); if (i < 0 || j < 0 || i >= M - 1 || j >= M - 1) return -30; const u = gx - i, v = gz - j, k = j * M + i, b = H[k + 1], c = H[k + M]; if (u + v < 1) { const a = H[k]; return a + (b - a) * u + (c - a) * v; } const d = H[k + M + 1]; return d + (c - d) * (1 - u) + (b - d) * (1 - v); };
  postMessage({ p: 1, m: 'Caves open' }); const built = caves.map(c => buildCave(c, hf));
  // no grass or small plants where the land is cut away
  caves.forEach((c, q) => { const F = built[q].F; for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) { const k = (j * CN + i) * 4; if (F[k + 3] <= 0) continue; const x = c.x0 + i, z = c.z0 + j, h = hf(x, z) - c.y0; if (h < F[k] + .05 || h > F[k + 1] + .4) continue; const a = (x + 2048) / 2 - .5, b = (z + 2048) / 2 - .5; for (let v = Math.floor(b); v <= Math.floor(b) + 1; v++) for (let u = Math.floor(a); u <= Math.floor(a) + 1; u++) w.normal[(v * M + u) * 4 + 3] = 0; } });
  const trees = scatterTrees(w); postMessage({ w, trees, caves, built }, [w.height.buffer, w.normal.buffer, w.water.buffer, w.biome.buffer, w.aux.buffer, trees.buffer, ...built.flatMap(b => [b.F.buffer, b.pos.buffer, b.nor.buffer, b.lit.buffer, b.ix.buffer])]);
};
