// raw bind data -> 3 LODs, packed small, gzipped
import fs from 'fs'; import zlib from 'zlib'; import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; const R = '/home/claude/build/rig/', O = 'public/animals/'; fs.mkdirSync(O, { recursive: true });
const ids = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(R).filter(f => f.endsWith('.raw')).map(f => f.slice(0, -4));
for (const id of ids) {
  const b = fs.readFileSync(R + id + '.raw'), hl = b.readUInt32LE(0), H = JSON.parse(b.subarray(4, 4 + hl)); let o = 4 + hl; const nv = H.nv, F = n => { const a = new Float32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + nv * n * 4)); o += nv * n * 4; return a; };
  const P = F(3), N = F(3), T = F(2), SW = F(4), A = F(4), B = F(3), SI = new Uint32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + nv * 16)); o += nv * 16; const I = new Uint32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + H.nt * 12));
  const body = I.subarray(0, H.base * 3), ex0 = I.subarray(H.base * 3), bird = !!H.lo, extra = bird ? ex0.subarray(0, (H.lo[0] || 0) * 3) : ex0, exLo = bird ? ex0.subarray((H.lo[0] || 0) * 3) : ex0.subarray(0, 0); let S = 0; for (const v of P) S = Math.max(S, Math.abs(v));
  // simplify the body, guided by normals, uv and bones
  const at = new Float32Array(nv * 6); for (let i = 0; i < nv; i++) { at[i * 6] = N[i * 3]; at[i * 6 + 1] = N[i * 3 + 1]; at[i * 6 + 2] = N[i * 3 + 2]; at[i * 6 + 3] = T[i * 2] * 3; at[i * 6 + 4] = T[i * 2 + 1] * 3; at[i * 6 + 5] = SI[i * 4] / 36; }
  const simp = (t, e) => MeshoptSimplifier.simplifyWithAttributes(body, P, 3, at, 6, [.35, .35, .35, .25, .25, .4], null, Math.floor(t) * 3, e, [])[0];
  const concat = (a, c) => { const r = new Uint32Array(a.length + c.length); r.set(a); r.set(c, a.length); return r; };
  const sets = bird ? [concat(simp(14000, .01), extra), concat(simp(3600, .03), extra), concat(simp(900, .12), exLo)] : [concat(body, extra), concat(simp(5600, .03), extra), simp(1500, .12)], lods = [], chunks = []; let off = 0;
  const put = ta => { const q = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength), p = (4 - q.length % 4) % 4, r = off; chunks.push(q, Buffer.alloc(p)); off += q.length + p; return r; };
  for (const set of sets) { // own vertex buffer per LOD
    const Iu = new Uint32Array(set), [rm, un] = MeshoptEncoder.reorderMesh(Iu, true, true); // Iu is remapped in place
    const p = new Int16Array(un * 4), n = new Int8Array(un * 4), t = new Uint16Array(un * 2), si = new Uint8Array(un * 4), sw = new Uint8Array(un * 4), a = new Uint8Array(un * 4), c = new Uint8Array(un * 4);
    for (let i = 0; i < rm.length; i++) { const r = rm[i]; if (r === 0xffffffff) continue; for (let k = 0; k < 3; k++) { p[r * 4 + k] = Math.round(P[i * 3 + k] / S * 32767); n[r * 4 + k] = Math.round(Math.max(-1, Math.min(1, N[i * 3 + k])) * 127); c[r * 4 + k] = Math.round(Math.max(0, Math.min(1, B[i * 3 + k])) * 255); } for (let k = 0; k < 2; k++) { let u = T[i * 2 + k]; u = u < 0 || u > 1 ? u - Math.floor(u) : u; t[r * 2 + k] = Math.round(u * 65535); }
      let q = 0; for (let k = 0; k < 4; k++) { si[r * 4 + k] = SI[i * 4 + k]; const w = Math.round(SW[i * 4 + k] * 255); sw[r * 4 + k] = w; q += w; a[r * 4 + k] = Math.round(Math.max(0, Math.min(1, A[i * 4 + k])) * 255); } sw[r * 4] += 255 - q; }
    const idx = un < 65536 ? new Uint16Array(Iu) : Iu; lods.push({ nv: un, ni: idx.length, p: put(p), n: put(n), t: put(t), si: put(si), sw: put(sw), a: put(a), c: put(c), i: put(idx), w: un < 65536 ? 2 : 4 }); }
  const J = Buffer.from(JSON.stringify({ id, S, J: H.J, meta: H.meta, lods })), pad = Buffer.alloc((4 - J.length % 4) % 4, 32), l = Buffer.alloc(4); l.writeUInt32LE(J.length + pad.length); const gz = zlib.gzipSync(Buffer.concat([l, J, pad, ...chunks]), { level: 9 }); fs.writeFileSync(O + id + '.bin', gz); console.log(id.padEnd(16), lods.map(x => x.ni / 3 | 0).join(' / '), (gz.length >> 10) + ' KB');
}
