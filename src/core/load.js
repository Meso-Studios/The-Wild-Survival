import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { FILES } from 'virtual:files';
export { FILES };
const B = import.meta.env.BASE_URL; let k2, rr, busy = 0, slim = false;
// Every file is asked for with its own fingerprint, so a cached copy is right for ever and an update is never missed.
export const url = f => B + f + (FILES[f] ? '?h=' + FILES[f][0] : '');
const mk = n => { const k = new KTX2Loader().setTranscoderPath(B + 'basis/').detectSupport(rr); k.setWorkerLimit(n); return k; };
export function initKTX(r) { rr = r; k2 = mk(navigator.maxTouchPoints > 1 ? 2 : 4); return k2; }
// The start needs several unpackers with big work memory. Afterwards two fresh small ones are enough.
const swap = () => { slim = false; k2.dispose(); k2 = mk(2); };
export function slimKTX() { slim = true; if (!busy) swap(); }
export async function gz(f, on) { const r = await fetch(url(f)); if (!r.ok) throw new Error('Cannot load ' + f + ' (' + r.status + ')'); let b = await r.arrayBuffer(); const u = new Uint8Array(b, 0, 2); if (u[0] === 0x1f && u[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); on?.(); return b; }
export async function ktx(f, { srgb = false, wrap = true, aniso = 4 } = {}) { busy++; let t; try { t = await k2.loadAsync(url(f)); } finally { if (!--busy && slim) swap(); } t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; t.onUpdate = () => { t.mipmaps = []; t.onUpdate = null; }; return t; } // once on the graphics chip, the copy in main memory goes
