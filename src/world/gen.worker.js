import { generateWorld, scatterTrees } from './gen.js';
onmessage = e => { const w = generateWorld(e.data.seed, (p, m) => postMessage({ p, m })); const trees = scatterTrees(w); postMessage({ w, trees }, [w.height.buffer, w.normal.buffer, w.water.buffer, w.biome.buffer, w.aux.buffer, trees.buffer]); };
