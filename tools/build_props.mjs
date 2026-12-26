// Packs trees (EZ-Tree), palms and big-leaf plants (made here) and Poly Haven scans into one binary with LODs.
import fs from 'fs'; import zlib from 'zlib';
const el = () => ({ addEventListener() {}, removeEventListener() {}, style: {} });
globalThis.document = { createElementNS: el, createElement: el }; globalThis.window = globalThis; globalThis.self = globalThis;
const THREE = await import('three'); const { Tree } = await import('@dgreenheck/ez-tree');
const { MeshoptSimplifier, MeshoptDecoder, MeshoptEncoder } = await import('meshoptimizer');
await MeshoptSimplifier.ready; await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const { NodeIO } = await import('@gltf-transform/core'); const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const RAW = '/home/claude/raw/'; const { mulberry } = await import('../src/core/noise.js');
const out = []; // {name, lods:[{p,n,uv,d,i}]}
const mk = () => ({ p: [], n: [], uv: [], d: [], i: [] });
const add = (g, p, n, uv, d) => { g.p.push(...p); g.n.push(...n); g.uv.push(...uv); g.d.push(...d); return g.p.length / 3 - 1; };

function simplify(g, ratio, err = 0.05) {
  const P = new Float32Array(g.p), I = new Uint32Array(g.i), t = Math.floor(I.length * ratio / 3) * 3;
  const at = new Float32Array(P.length / 3 * 2); for (let k = 0; k < at.length; k++) at[k] = g.uv[k];
  const [ni] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, at, 2, [0.4, 0.4], null, t, err, []);
  return compact(g, ni);
}
function compact(g, idx) { const m = new Map(), o = mk(); for (const v of idx) { let k = m.get(v); if (k === undefined) { k = m.size; m.set(v, k); o.p.push(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]); o.n.push(g.n[v * 4], g.n[v * 4 + 1], g.n[v * 4 + 2], g.n[v * 4 + 3]); o.uv.push(g.uv[v * 2], g.uv[v * 2 + 1]); o.d.push(g.d[v * 4], g.d[v * 4 + 1], g.d[v * 4 + 2], g.d[v * 4 + 3]); } o.i.push(k); } return o; }
const merge = (...gs) => { const o = mk(); for (const g of gs) { const b = o.p.length / 3; for (const k of ['p', 'n', 'uv', 'd']) for (const v of g[k]) o[k].push(v); for (const v of g.i) o.i.push(v + b); } return o; };

function ez(name, preset, mod, { height, barkL, leafL, keep0 = 1, keep1 = 0.24, up1 = 1.95, branch1 = 0.16, branch0 = .55, flat = 0.75, minR = 0 }) {
  const t = new Tree(); t.loadPreset(preset); mod && mod(t.options); t.generate();
  const bg = t.branchesMesh.geometry, lg = t.leavesMesh.geometry, bp = bg.attributes.position, lp = lg.attributes.position;
  let top = 0; for (let i = 0; i < lp.count; i++) top = Math.max(top, lp.getY(i)); for (let i = 0; i < bp.count; i++) top = Math.max(top, bp.getY(i));
  const s = height / top, br = mk(); let maxR = 0; for (let i = 0; i < lp.count; i++) maxR = Math.max(maxR, Math.hypot(lp.getX(i), lp.getZ(i)) * s);
  for (let i = 0; i < bp.count; i++) { const x = bp.getX(i) * s, y = bp.getY(i) * s, z = bp.getZ(i) * s, r = Math.hypot(x, z), fx = Math.min(1, (y / height) ** 1.6 * 0.6 + r / (maxR + 0.01) * 0.6);
    const fl = 1 + 0.55 * Math.exp(-y * 2.4); add(br, [x * fl, y, z * fl], [bg.attributes.normal.getX(i), bg.attributes.normal.getY(i), bg.attributes.normal.getZ(i), 0.75], [bg.attributes.uv.getX(i) * 2, bg.attributes.uv.getY(i) * 1], [barkL, fx * 255, 0, 255]); }
  br.i = Array.from(bg.index.array);
  // leaves: quads of 4 verts
  let cy = 0; for (let i = 0; i < lp.count; i++) cy += lp.getY(i) * s; cy /= lp.count || 1; const quads = lp.count / 4, r = mulberry(77);
  const mkL = (keep, up) => { const o = mk(); for (let q = 0; q < quads; q++) { if (r() > keep) continue; const v = [0, 1, 2, 3].map(k => new THREE.Vector3().fromBufferAttribute(lp, q * 4 + k).multiplyScalar(s)); const c = v[2].clone().add(v[1]).multiplyScalar(.5), cc = v[0].clone().add(v[1]).add(v[2]).add(v[3]).multiplyScalar(.25);
      const pn = new THREE.Vector3().fromBufferAttribute(lg.attributes.normal, q * 4), dir = new THREE.Vector3(cc.x, (cc.y - cy) * .9 + height * .1, cc.z); const rel = Math.min(1, Math.hypot(cc.x / maxR, (cc.y - cy) / (height * .5))); dir.normalize(); if (pn.dot(dir) < 0) pn.negate(); const nn = pn.multiplyScalar(1 - flat).add(dir.multiplyScalar(flat)).normalize(); const ao = .38 + .62 * rel ** 1.2, ph = r() * 255; const b = o.p.length / 3;
      v.forEach((w, k) => { w.sub(c).multiplyScalar(up).add(c); add(o, w.toArray(), [nn.x, nn.y, nn.z, ao], [lg.attributes.uv.getX(q * 4 + k), 1 - lg.attributes.uv.getY(q * 4 + k)], [leafL, Math.min(1, (cc.y / height) ** 1.6 * .6 + Math.hypot(cc.x, cc.z) / maxR * .6) * 255, ph, 128]); }); o.i.push(b, b + 1, b + 2, b, b + 2, b + 3); } return o; };
  const l0 = merge(branch0 < 1 ? simplify(br, branch0, .03) : br, mkL(keep0, keep0 < 1 ? 1 + (1 - keep0) * .5 : 1)), l1 = merge(simplify(br, branch1, 0.2), mkL(keep1 * keep0, up1));
  push(name, [l0, l1], { h: height, r: maxR, trunk: 0 });
}
function push(name, lods, meta = {}) { out.push({ name, lods, meta }); console.log(name.padEnd(12), lods.map(l => (l.i.length / 3 | 0) + 't/' + (l.p.length / 3 | 0) + 'v').join('  '), JSON.stringify(meta)); }

// ---- trees
const less = (o, sec, seg) => { for (const k in sec) o.branch.sections[k] = sec[k]; for (const k in seg) o.branch.segments[k] = seg[k]; };
/*PINES*/
ez('oak', 'oak_large', o => { o.leaves.count = 5; o.leaves.size = 3.0; less(o, { 0: 10, 1: 6, 2: 4, 3: 2 }, { 0: 10, 1: 5, 2: 3, 3: 3 }); }, { height: 14.5, barkL: 0, leafL: 4, keep0: 1, keep1: .22 });
ez('birch', 'aspen_large', o => { less(o, { 0: 10, 1: 4, 2: 3 }, { 0: 7, 1: 3, 2: 3 }); o.leaves.size *= 1.25; }, { height: 15, barkL: 2, leafL: 5, keep1: .25 });
ez('jungleA', 'ash_large', o => { less(o, { 0: 10, 1: 5, 2: 3, 3: 2 }, { 0: 9, 1: 4, 2: 3, 3: 3 }); o.branch.start[1] = .58; o.branch.length[0] *= 1.35; o.branch.length[1] *= 1.05; o.branch.radius[0] *= 1.15; o.leaves.size *= 1.15; o.seed = 911; }, { height: 24, barkL: 3, leafL: 6, keep1: .24, up1: 2.0 });
ez('jungleB', 'ash_medium', o => { less(o, { 0: 8, 1: 5, 2: 3 }, { 0: 8, 1: 4, 2: 3 }); o.branch.start[1] = .42; o.leaves.size *= 1.75; o.leaves.type = 'oak'; o.seed = 5150; }, { height: 15, barkL: 3, leafL: 6, keep1: .25, up1: 1.95 });

// ---- scans
async function scan(name, file, meshIdx, layer, { len, r0 = 1, r1 = 0.2, sink = 0, wind = 0, split = null, up = null }) {
  const d = await io.read(RAW + file), all = []; let mi = 0;
  for (const node of d.getRoot().listNodes()) { const m = node.getMesh(); if (!m) continue; const k = mi++; if (meshIdx !== null && k !== meshIdx) continue; const wm = new THREE.Matrix4().fromArray(node.getWorldMatrix()), nm = new THREE.Matrix3().getNormalMatrix(wm);
    m.listPrimitives().forEach((pr, pi) => { const g = mk(), P = pr.getAttribute('POSITION'), Nn = pr.getAttribute('NORMAL'), U = pr.getAttribute('TEXCOORD_0'), a = [], v = new THREE.Vector3(); for (let i = 0; i < P.getCount(); i++) { v.fromArray(P.getElement(i, a)).applyMatrix4(wm); const q = v.toArray(); v.fromArray(Nn.getElement(i, a)).applyMatrix3(nm).normalize(); const u = U.getElement(i, []); add(g, q, [v.x, v.y, v.z, .9], u, [Array.isArray(layer) ? layer[pi] : layer, 0, 0, 255]); } g.i = Array.from(pr.getIndices().getArray()); g.pi = pi; all.push(g); }); }
  let g = merge(...all); const bb = b => { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < b.p.length; i++) { const c = i % 3; mn[c] = Math.min(mn[c], b.p[i]); mx[c] = Math.max(mx[c], b.p[i]); } return [mn, mx]; };
  let parts = [g]; if (split) parts = split(g);
  parts.forEach((p, k) => { const [mn, mx] = bb(p), L = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]), s = (Array.isArray(len) ? len[k % len.length] : len) / L, cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2, hgt = (mx[1] - mn[1]) * s;
    const minY = mn[1]; for (let i = 0; i < p.p.length; i += 3) { p.p[i] = (p.p[i] - cx) * s; p.p[i + 1] = (p.p[i + 1] - minY) * s - sink * hgt; p.p[i + 2] = (p.p[i + 2] - cz) * s; const vi = i / 3; if (wind) { const y = Math.max(0, p.p[i + 1] / hgt), rr = Math.hypot(p.p[i], p.p[i + 2]) / (len * .5 || 1); p.d[vi * 4 + 1] = Math.min(1, wind * (y * .6 + rr * .6)) * 255; p.d[vi * 4 + 3] = 128; if (up) { p.n[vi * 4] *= 1 - up; p.n[vi * 4 + 1] = p.n[vi * 4 + 1] * (1 - up) + up; p.n[vi * 4 + 2] *= 1 - up; } } }
    const l0 = r0 < 1 ? simplify(p, r0, .02) : p, l1 = simplify(p, r1 * r0, .12); push(parts.length > 1 ? name + k : name, [l0, l1], { h: hgt, r: Math.max(mx[0] - mn[0], mx[2] - mn[2]) * s / 2 }); });
}
// connected parts, so each plant or rock is its own mesh
const islands = (minT, n) => g => { const cnt = g.p.length / 3, par = new Int32Array(cnt).map((_, i) => i), f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, key = new Map(); for (let i = 0; i < cnt; i++) { const k = [0, 1, 2].map(c => Math.round(g.p[i * 3 + c] * 2000)).join(); if (key.has(k)) par[f(i)] = f(key.get(k)); else key.set(k, i); } for (let i = 0; i < g.i.length; i += 3) { par[f(g.i[i])] = f(g.i[i + 1]); par[f(g.i[i + 1])] = f(g.i[i + 2]); }
  // join near islands by xz closeness
  const m = new Map(); for (let i = 0; i < g.i.length; i += 3) { const r = f(g.i[i]); if (!m.has(r)) m.set(r, []); m.get(r).push(g.i[i], g.i[i + 1], g.i[i + 2]); } return [...m.values()].filter(a => a.length / 3 >= minT).sort((a, b) => b.length - a.length).slice(0, n).map(a => compact(g, a)); };
for (let k = 0; k < 6; k++) await scan('rockA' + k, 'scans_rock_moss_set_01.glb', k, 12, { len: 2.4, r0: .32, r1: .16, sink: .16 });
for (let k = 0; k < 7; k++) await scan('rockB' + k, 'scans_rock_moss_set_02.glb', k, 13, { len: 2.2, r0: .32, r1: .16, sink: .16 });
for (let k = 0; k < 4; k++) await scan('fern' + k, 'scans_fern_02.glb', k, 11, { len: 1.7, r0: .7, r1: .35, wind: .7, up: .55 });
await scan('stumpA', 'scans_tree_stump_01.glb', null, 14, { len: 1.9, r0: .3, r1: .15, sink: .06 }); await scan('stumpB', 'scans_tree_stump_02.glb', null, 15, { len: 1.7, r0: .4, r1: .15, sink: .06 });
await scan('log', 'scans_dead_tree_trunk.glb', null, 16, { len: 7.5, r0: .25, r1: .15, sink: .12 });
await scan('desertRock', 'props_ph_coast_land_rocks_02.glb', null, 17, { len: 7, r0: .3, r1: .15, sink: .1 });
await scan('branches', 'props_ph_dry_branches_medium_01.glb', null, 18, { len: 2.6, r0: .5, r1: .2 });
await scan('gazania', 'props_ph_flower_gazania.glb', null, 20, { len: 1.5, r0: .4, r1: .2, wind: .3, up: .6 });
await scan('acacia', 'props_ph_island_tree_01.glb', null, [8, 9, 10], { len: 9.5, r0: .42, r1: .16, wind: .55, up: .2 });
await scan('acaciaB', 'props_ph_island_tree_02.glb', null, [8, 9, 10], { len: 8, r0: .5, r1: .16, wind: .55, up: .2 });

// ---- palms, banana, reeds (made here)
const rnd = mulberry(4242);
function tube(g, pts, rad, seg, layer, vscale, fx) { const b = g.p.length / 3; let len = 0; pts.forEach((p, i) => { if (i) len += p.distanceTo(pts[i - 1]); const t = (pts[i + 1] || p).clone().sub(pts[i - 1] || p).normalize(), a = new THREE.Vector3(0, 0, 1).cross(t).normalize(), c = t.clone().cross(a); for (let s = 0; s <= seg; s++) { const an = s / seg * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(an)).add(c.clone().multiplyScalar(Math.sin(an))); add(g, p.clone().addScaledVector(n, rad(i / (pts.length - 1))).toArray(), [n.x, n.y, n.z, .8], [s / seg * 2, len * vscale], [layer, fx(i / (pts.length - 1)) * 255, 0, 255]); } }); for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < seg; s++) { const q = b + i * (seg + 1) + s; g.i.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); } }
function frond(g, o, az, el, L, W, droop, layer, seg, fold, flex) { const d = new THREE.Vector3(Math.cos(az), 0, Math.sin(az)), side = new THREE.Vector3(-d.z, 0, d.x), b = g.p.length / 3; let p = o.clone(), a = el; const ph = rnd() * 255; for (let i = 0; i <= seg; i++) { const t = i / seg, w = W * .5, up = new THREE.Vector3(-d.x * Math.sin(a), Math.cos(a), -d.z * Math.sin(a)); for (const s of [-1, 0, 1]) { const q = p.clone().addScaledVector(side, s * w * Math.cos(fold)).addScaledVector(up, Math.abs(s) * w * Math.sin(fold)); const n = up.clone().addScaledVector(side, -s * Math.sin(fold) * .9).addScaledVector(d, .1).normalize(); add(g, q.toArray(), [n.x, n.y, n.z, .55 + .45 * t], [.5 + s * .5, 1 - t], [layer, Math.min(1, flex * (.35 + t * .65)) * 255, ph, 128]); } const st = L / seg; p = p.clone().add(new THREE.Vector3(d.x * Math.cos(a) * st, Math.sin(a) * st, d.z * Math.cos(a) * st)); a -= droop / seg * (1 + t); } for (let i = 0; i < seg; i++) for (let s = 0; s < 2; s++) { const q = b + i * 3 + s; g.i.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } }
function palm(name, H, bend, n, L) { const f = (seg, nn, ts, fs) => { const g = mk(), pts = []; for (let i = 0; i <= ts; i++) { const t = i / ts; pts.push(new THREE.Vector3(bend * t * t, H * t, bend * .3 * Math.sin(t * 2.5))); } tube(g, pts, t => .24 - .08 * t + .16 * Math.exp(-t * 16) + .05 * Math.exp(-((1 - t) * 22)), seg, 23, .55, t => t * t * .5); const top = pts[ts]; for (let i = 0; i < nn; i++) { const u = i / nn, el = 1.15 - 1.75 * u; frond(g, top.clone().add(new THREE.Vector3(0, .1, 0)), i * 2.39996 + rnd() * .3, el, L * (.85 + rnd() * .3), L * .42, 1.35 + rnd() * .5, 21, fs, .42, .75); } return g; }; const s0 = f(9, n, 12, 6), s1 = f(5, Math.round(n * .7), 5, 3); push(name, [s0, s1], { h: H + 1.5, r: L * .85 }); }
palm('palm', 9.5, 1.6, 26, 3.9); palm('palmS', 5, .7, 20, 3.1);
function banana(name, n, L, W) { const f = (nn, fs) => { const g = mk(); for (let i = 0; i < nn; i++) { const u = i / nn; frond(g, new THREE.Vector3(0, .05 + u * .5, 0), i * 2.39996, 1.25 - .55 * (1 - u), L * (.75 + .4 * rnd()), W, 1.5 + rnd() * .4, 22, fs, .22, .7); } return g; }; push(name, [f(n, 6), f(Math.ceil(n * .6), 3)], { h: L * .8, r: L * .8 }); }
banana('banana', 9, 2.6, 1.05); banana('philo', 11, 1.3, .8);
function cards(name, n, H, W, layer, spread, flex) { const f = nn => { const g = mk(); for (let i = 0; i < nn; i++) { const a = i / nn * Math.PI + rnd() * .5, ox = (rnd() - .5) * spread, oz = (rnd() - .5) * spread, c = Math.cos(a) * W / 2, s = Math.sin(a) * W / 2, h = H * (.8 + rnd() * .35), b = g.p.length / 3, ph = rnd() * 255; for (const [x, y] of [[-1, 1], [-1, 0], [1, 0], [1, 1]]) add(g, [ox + c * x, h * y, oz + s * x], [s * .25, .95, -c * .25, .5 + .5 * y], [x * .5 + .5, 1 - y], [layer, y * flex * 255, ph, 128]); g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); } return g; }; push(name, [f(n), f(Math.ceil(n / 2))], { h: H, r: W * .6 }); }
// sprig quad: base point, direction, size
function sprig(g, o, dir, up, L, W, layer, ao, flex, ctr, flat, fold = 0) { const side = dir.clone().cross(up).normalize(), b = g.p.length / 3, ph = rnd() * 255; const nn = side.clone().cross(dir).normalize(); const cc = o.clone().addScaledVector(dir, L * .5), out = cc.clone().sub(ctr).normalize(); if (nn.dot(out) < 0) nn.negate(); const n = nn.multiplyScalar(1 - flat).addScaledVector(out, flat).normalize(); for (const [x, y] of [[-1, 1], [-1, 0], [1, 0], [1, 1]]) { const q = o.clone().addScaledVector(dir, L * y).addScaledVector(side, x * W * .5); q.y -= fold * Math.abs(x) * W * .5 + fold * y * L * .3; add(g, q.toArray(), [n.x, n.y, n.z, ao], [x * .5 + .5, 1 - y], [layer, Math.min(1, flex * (.6 + .4 * y)) * 255, ph, 128]); } g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
function pine(name, H, R, whorls, per, sp, droop, start, wid) {
  const f = (wq, pp, ss, up, seg, ts) => { const g = mk(), pts = []; for (let i = 0; i <= ts; i++) { const t = i / ts; pts.push(new THREE.Vector3(Math.sin(t * 3) * .12, H * t, Math.cos(t * 2.3) * .1 - .1)); } tube(g, pts, t => (H * .017) * (1 - t * .95) + H * .012 * Math.exp(-t * 22), seg, 1, .4, t => t * t * .35);
    for (let w = 0; w < wq; w++) { const u = w / (wq - 1), y = H * (start + (1 - start) * .985 * Math.pow(u, .92)), rr = R * Math.pow(1 - u, .82) * (.8 + .35 * rnd()) + H * .012; for (let k = 0; k < pp; k++) { const az = w * 2.1 + k / pp * Math.PI * 2 + rnd() * .5, el = -droop * (1 - u) + .55 * u * u + (rnd() - .5) * .16, d = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); const o = new THREE.Vector3(0, y, 0), ctr = new THREE.Vector3(0, y - R * .55, 0); const len = rr * (.85 + rnd() * .3);
        for (let s = 0; s < ss; s++) { const t = ss === 1 ? .12 : .1 + .62 * s / (ss - 1), sl = len * (ss === 1 ? 1.0 : .62) * up, base = o.clone().addScaledVector(d, len * t); base.y -= t * t * len * .16; const yaw = ss === 1 ? 0 : (s === ss - 1 ? 0 : (s % 2 ? 1 : -1) * .72), dd = new THREE.Vector3(d.x * Math.cos(yaw) - d.z * Math.sin(yaw), d.y - .12 * t, d.x * Math.sin(yaw) + d.z * Math.cos(yaw)).normalize(); sprig(g, base, dd, new THREE.Vector3(0, 1, 0).applyAxisAngle(dd, (rnd() - .5) * 1.1), sl, sl * wid, 7, .32 + .68 * Math.min(1, t * 1.1 + .15), .2 + .8 * t * (.4 + u), ctr, .6, .22); } } }
    sprig(g, new THREE.Vector3(0, H * .93, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), H * .09, H * .07, 7, 1, .5, new THREE.Vector3(0, H * .5, 0), .7); sprig(g, new THREE.Vector3(0, H * .93, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), H * .09, H * .07, 7, 1, .5, new THREE.Vector3(0, H * .5, 0), .7); return g; };
  push(name, [f(whorls, per, sp, 1, 8, 7), f(Math.round(whorls * .62), Math.max(4, per - 1), 1, 1.28, 4, 3)], { h: H, r: R });
}
pine('pine', 20, 4.3, 30, 7, 5, .3, .14, .95); pine('pineS', 8.5, 2.5, 17, 6, 4, .22, .06, 1.0); pine('snowpine', 16, 3.3, 27, 7, 5, .5, .07, .9);
function bush(name, n, H, L, layer, spread) { const f = (nn, up) => { const g = mk(), ctr = new THREE.Vector3(0, H * .1, 0); for (let i = 0; i < nn; i++) { const az = i * 2.39996, u = (i + .5) / nn, el = .25 + 1.15 * u, d = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), o = d.clone().multiplyScalar(H * .22 * rnd()).setY(H * .08 * rnd()); o.x += Math.cos(az) * spread * (1 - u); o.z += Math.sin(az) * spread * (1 - u); const l = L * up * (.75 + rnd() * .5); sprig(g, o, d, new THREE.Vector3(rnd() - .5, rnd() * .5, rnd() - .5).normalize(), l, l, layer, .5 + .5 * u, .6, ctr, .7, .1); } return g; }; push(name, [f(n, 1), f(Math.ceil(n * .45), 1.35)], { h: H, r: L * .8 + spread }); }
bush('bushA', 34, 1.6, 1.35, 4, .35); bush('bushB', 30, 1.4, 1.25, 6, .4); bush('bushC', 26, 1.2, 1.1, 5, .3);
cards('reeds', 6, 2.1, 1.7, 24, .8, .8); cards('dryTuft', 4, .75, .8, 24, .25, .8);

// ---- write
const chunks = []; let off = 0; const H = { meshes: [] };
const put = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength), pad = (4 - (b.length % 4)) % 4; const o = off; chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; return o; };
for (const m of out) { const e = { name: m.name, ...m.meta, lods: [] }; for (const l of m.lods) { const nv = l.p.length / 3; // optimise order
    const [remap, uniq] = MeshoptEncoder.reorderMesh(new Uint32Array(l.i), true, true); const I = new Uint32Array(l.i.length); for (let k = 0; k < I.length; k++) I[k] = remap[l.i[k]];
    let S = 0; for (const v of l.p) S = Math.max(S, Math.abs(v)); let U = 1; for (const v of l.uv) U = Math.max(U, Math.abs(v));
    const P = new Int16Array(uniq * 4), Nn = new Int8Array(uniq * 4), T = new Int16Array(uniq * 2), D = new Uint8Array(uniq * 4);
    for (let k = 0; k < nv; k++) { const r = remap[k]; if (r === 0xffffffff) continue; for (let c = 0; c < 3; c++) P[r * 4 + c] = Math.round(l.p[k * 3 + c] / S * 32767); const nl = Math.hypot(l.n[k * 4], l.n[k * 4 + 1], l.n[k * 4 + 2]) || 1; for (let c = 0; c < 3; c++) Nn[r * 4 + c] = Math.round(l.n[k * 4 + c] / nl * 127); Nn[r * 4 + 3] = Math.round(l.n[k * 4 + 3] * 127); for (let c = 0; c < 2; c++) T[r * 2 + c] = Math.round(l.uv[k * 2 + c] / U * 32767); for (let c = 0; c < 4; c++) D[r * 4 + c] = Math.round(l.d[k * 4 + c]); }
    e.lods.push({ s: S, u: U, nv: uniq, ni: I.length, p: put(P), n: put(Nn), t: put(T), d: put(D), i: put(uniq < 65536 ? new Uint16Array(I) : I), w: uniq < 65536 ? 2 : 4 }); } H.meshes.push(e); }
const hj = Buffer.from(JSON.stringify(H)), pad = Buffer.alloc((4 - hj.length % 4) % 4, 32), hl = Buffer.alloc(4); hl.writeUInt32LE(hj.length + pad.length); const all = Buffer.concat([hl, hj, pad, ...chunks]); fs.mkdirSync('public/geo', { recursive: true }); const gz = zlib.gzipSync(all, { level: 9 }); fs.writeFileSync('public/geo/props.bin', gz); console.log('props', all.length >> 10, 'KB ->', gz.length >> 10, 'KB');
