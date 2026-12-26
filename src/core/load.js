import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
const B = import.meta.env.BASE_URL; let k2;
export function initKTX(r) { k2 = new KTX2Loader().setTranscoderPath(B + 'basis/').detectSupport(r); if (navigator.maxTouchPoints > 1) k2.setWorkerLimit(2); return k2; }
export async function gz(url, on) { const r = await fetch(B + url); if (!r.ok) throw new Error('Cannot load ' + url + ' (' + r.status + ')'); let b = await r.arrayBuffer(); const u = new Uint8Array(b, 0, 2); if (u[0] === 0x1f && u[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); on?.(); return b; }
export async function ktx(url, { srgb = false, wrap = true, aniso = 4 } = {}) { const t = await k2.loadAsync(B + url); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t; }
