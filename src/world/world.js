// Holds everything outside of animals: land, water, plants, sky, light, weather.
import * as THREE from 'three';
import { U, makeNoise, setShadowHQ } from '../render/shared.js';
import { Terrain } from './terrain.js'; import { Water } from './water.js'; import { Plants } from './plants.js'; import { Grass } from './grass.js'; import { Weather } from './weather.js';
import { Sky, FSQ } from '../render/sky.js'; import { Shadows } from '../render/shadows.js'; import { Trail } from '../render/trail.js'; import { Post } from '../render/post.js';
import { ktx, gz } from '../core/load.js';
import GenWorker from './gen.worker.js?worker';
export class World {
  constructor(r, q) { this.r = r; this.q = q; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(58, 1, .12, 9000); setShadowHQ(!!q.shHQ); this.hour = 8.2; this.cloud = .35; this.dayLen = 1500; this.bw = [0, 1, 0, 0]; this.mix = [0, 1, 0, 0]; }
  async load(seed, on) {
    on(.02, 'Waking the wild'); U.uNoise.value = makeNoise(256); const wp = new Promise((ok, no) => { const w = new GenWorker(); w.onmessage = e => { if (e.data.w) { ok(e.data); w.terminate(); } else on(.05 + e.data.p * .5, e.data.m); }; w.onerror = e => no(new Error('World worker: ' + e.message)); w.postMessage({ seed }); });
    const [gA, gN, pA, pN, props, gen] = await Promise.all([ktx('tex/ground_a.ktx2', { aniso: this.q.mobile ? 4 : 8 }), ktx('tex/ground_n.ktx2', { aniso: 4 }), ktx('tex/plant_a.ktx2'), ktx('tex/plant_n.ktx2'), gz('geo/props.bin'), wp]);
    on(.6, 'Growing the forests'); U.uPlantA.value = pA; U.uPlantN.value = pN; const t = this.terrain = new Terrain(gen.w, { gA, gN }, this.q); this.scene.add(t.mesh); this.sky = new Sky(this.r, 128); this.scene.add(this.sky.dome); this.water = new Water(t, this.q); this.scene.add(this.water.mesh, this.water.sea);
    await 0; this.plants = new Plants(this.r, t, props, gen.trees, this.q); this.scene.add(this.plants.scene); this.grass = new Grass(t, this.q); this.scene.add(this.grass.g); this.shadows = new Shadows(this.r, this.q); this.shadows.scene.add(this.plants.shadow); this.trail = new Trail(this.r, this.q.trail); this.post = new Post(this.r, this.q); this.weather = new Weather(this); this.scene.add(this.weather.g); on(.72, 'Light breaks'); this.sky.update(this.hour, this.cloud, true); t.sunShadow(this.r, FSQ, true);
  }
  resize(w, h, s) { this.r.setSize(w, h, false); const d = Math.min(devicePixelRatio || 1, this.q.dpr); this.r.setPixelRatio(d); this.post.resize(w * d * s, h * d * s); this.cam.aspect = w / h; this.cam.fov = w < h ? 72 : 58; this.cam.updateProjectionMatrix(); }
  update(dt, focus, force) {
    U.uTime.value += dt; this.hour = (this.hour + dt * 24 / this.dayLen * (this.hour > 19.5 || this.hour < 5 ? 2.2 : 1)) % 24; const c = this.cam; c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); U.uCam.value.copy(c.position); const b = this.terrain.bioW(focus.x, focus.z, this.bw), m = this.mix, k = force ? 1 : 1 - Math.exp(-dt * .6); for (let i = 0; i < 4; i++) m[i] += (b[i] - m[i]) * k; this.weather.update(dt, focus, force);
    const [s, f, j, d] = m, w = this.weather; this.sky.bounce = [s * .75 + f * .10 + j * .07 + d * .46, s * .78 + f * .115 + j * .10 + d * .33, s * .84 + f * .07 + j * .055 + d * .19]; this.sky.turb.value = 1.1 * s + 1.5 * f + 2.2 * j + 2.3 * d + w.dust * 7; this.sky.update(this.hour, w.cover, force); U.uCloud.value.x = w.cover; U.uCloud.value.w = .35 + .45 * w.cover;
    const mist = Math.max(0, 1 - Math.abs(this.hour - 6.6) / 1.9); U.uFog.value.set(.00052 * s + .0008 * f + .0021 * j + .00055 * d + mist * .0022 * (f + j) + w.rain * .0022 + w.snow * .0062 + w.dust * .011, .011 * f + .016 * j + .007 * s + .02 * d, Math.max(0, focus.y - 6), .00006); U.uFogT.value.set(1 + d * .05 + w.dust * .5, 1 - .0 * d + w.dust * .15, 1 - d * .04 - w.dust * .3);
    this.sky.view(c); this.terrain.sunShadow(this.r, FSQ); this.terrain.update(c); this.plants.update(c, force); this.grass.update(c); this.trail.update(focus.x, focus.z, dt); this.shadows.update(focus, c, force);
    const P = this.post.un, lum = U.uAmbT.value.y * .5 + U.uSunC.value.y * .13; const te = Math.min(3.6, Math.max(.58, 1.2 / (lum + .16))) * (1 - .30 * s) * (1 + .75 * this.terrain.aux(focus.x, focus.z, 2) * (f + j + s * .4) * Math.min(1, this.sky.day * 1.5)); this.ev = force || !this.ev ? te : this.ev + (te - this.ev) * (1 - Math.exp(-dt * 1.2)); P.uExp.value = this.ev; P.uSat.value = 1.13 + .03 * j - .07 * s - w.dust * .2; P.uGr.value.set(1 + .035 * d - .02 * s, 1, 1 + .045 * s - .05 * d, 0); const wl = this.terrain.water(c.position.x, c.position.z); P.uUW.value = c.position.y < wl - .02 ? 1 : 0;
  }
  render() { const r = this.r; r.setRenderTarget(this.post.rt); r.clear(); r.render(this.scene, this.cam); this.post.render(this.cam, null); }
}
