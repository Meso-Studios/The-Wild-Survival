// Picks a preset for the device, then lets frame size float so speed holds.
export const isTouch = () => matchMedia('(pointer:coarse)').matches;
const P = {
  low: { cloudS: 512, cloudG: 8, shadow: 768, cascades: 2, shExt: [14, 60, 150], grass: .28, grassFar: 60, msaa: 0, ssao: 0, shafts: 0, dof: 0, bloomN: 4, tree0: 14, tree1: 48, treeSh: 48, treeFar: 1400, propR: 80, prop0: 12, shells: 0, furN: 0, waterRefl: 0, dpr: 1, terrR: 70, impS: 128, trail: 512, targetFps: 40, lod0: 8, lod1: 30, act: 70, liveR: 220, shHQ: 0 },
  medium: { cloudS: 768, cloudG: 12, shadow: 1024, cascades: 2, shExt: [14, 70, 150], grass: .5, grassFar: 80, msaa: 0, ssao: 0, shafts: 1, dof: 0, bloomN: 5, tree0: 22, tree1: 60, treeSh: 60, treeFar: 2200, propR: 100, prop0: 18, shells: 8, furN: 2, waterRefl: 0, dpr: 1.25, terrR: 80, impS: 160, trail: 1024, targetFps: 45, lod0: 12, lod1: 40, act: 100, liveR: 270, shHQ: 0 },
  high: { cloudS: 1152, cloudG: 12, shadow: 1536, cascades: 3, shExt: [14, 46, 140], grass: .8, grassFar: 100, msaa: 4, ssao: 1, shafts: 1, dof: 1, bloomN: 6, tree0: 30, tree1: 78, treeSh: 78, treeFar: 4000, propR: 125, prop0: 26, shells: 14, furN: 5, waterRefl: 1, dpr: 1.5, terrR: 88, impS: 192, trail: 1024, targetFps: 55, lod0: 18, lod1: 55, act: 140, liveR: 350, shHQ: 1 },
  ultra: { cloudS: 1536, cloudG: 16, shadow: 2048, cascades: 3, shExt: [13, 44, 150], grass: 1.15, grassFar: 125, msaa: 4, ssao: 1, shafts: 1, dof: 1, bloomN: 6, tree0: 42, tree1: 100, treeSh: 100, treeFar: 6000, propR: 150, prop0: 34, shells: 20, furN: 8, waterRefl: 1, dpr: 2, terrR: 110, impS: 256, trail: 1024, targetFps: 55, lod0: 26, lod1: 75, act: 180, liveR: 430, shHQ: 1 },
};
// Phone "ultra": same art, same textures, same fur and light; only counts that a small screen cannot show are trimmed.
const PHONE_ULTRA = { ...P.ultra, cloudS: 1024, cloudG: 16, shadow: 1024, cascades: 2, shExt: [13, 62, 150], grass: .55, grassFar: 80, msaa: 4, ssao: 0, dof: 0, bloomN: 5, tree0: 20, tree1: 56, treeSh: 56, treeFar: 3600, propR: 100, prop0: 18, shells: 11, furN: 2, dpr: 2, terrR: 80, impS: 192, targetFps: 40, lod0: 14, lod1: 42, act: 100, liveR: 290, shHQ: 0 };
// Mac: laptops share one pool of memory between the game, the picture and everything else, and 8 GB is common.
// Same art as Ultra. The frame is stored in half the bytes, the pixel count has a ceiling (a Retina screen hides the rest),
// shadow depth uses 16 bits, and animals you left behind are let go.
export const isMac = () => /Mac/.test(navigator.platform || '') && !(navigator.maxTouchPoints > 1) || /[?&]mac\b/.test(location.search);
const MAC_ALL = { mac: 1, hdr11: 1, sh16: 1, keep: 24, canvasPx: 4.2e6, rtPx: 3.0e6, targetFps: 50 };
const MAC = {
  low: { canvasPx: 1.8e6, rtPx: 1.0e6, targetFps: 46, keep: 16 },
  medium: { canvasPx: 2.4e6, rtPx: 1.7e6, targetFps: 46, keep: 18, dpr: 1.6 },
  high: { rtPx: 2.6e6, dpr: 2 },
  ultra: { cloudS: 1280, cloudG: 16, grass: 1.0, grassFar: 118, tree0: 38, tree1: 92, treeSh: 88, propR: 138, prop0: 31, shells: 17, furN: 6, terrR: 100, act: 155, liveR: 390, lod0: 23, lod1: 68 },
};
function gpu() { const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'), s = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; const astc = !!g?.getExtension('WEBGL_compressed_texture_astc'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return { s, astc }; }
// Safari calls every Mac "Apple GPU", but only Apple's own chips can read ASTC pictures.
const macTier = ({ s, astc }) => { let t = null; try { const [n, at] = (localStorage.getItem('tws.tier') || '').split('|'); if (MAC[n] && Date.now() - at < 12096e5) t = n; } catch {} if (t) return t; return /apple m\d/i.test(s) || astc ? 'ultra' : /(uhd|hd) graphics (5|6)\d\d\b/i.test(s) && !/iris/i.test(s) ? 'low' : 'medium'; };
export function pickQuality(name) {
  const mobile = isTouch(), mac = !mobile && isMac(); let n = name;
  if (!n || n === 'auto') { if (mobile) n = 'ultra'; else { const g = gpu(), s = g.s; n = /swiftshader|llvmpipe|basic render/i.test(s) ? 'low' : mac ? macTier(g) : /intel|uhd|iris|mali|adreno/i.test(s) ? 'medium' : /rtx|rx [6-9]\d|m[1-9] (pro|max|ultra)|apple/i.test(s) ? 'ultra' : 'high'; } }
  const q = mobile && n === 'ultra' ? { ...PHONE_ULTRA } : { ...P[n] }; if (mac) Object.assign(q, MAC_ALL, MAC[n]); q.name = n; q.mobile = mobile; q.keep ??= mobile ? 22 : 40; if (mobile && n !== 'ultra') { q.msaa = Math.min(q.msaa, 4); q.ssao = 0; q.dof = 0; } return q; }
export class Governor { // holds the target by moving render scale, never art. On a Mac a second gear trims far detail if the scale alone cannot hold it.
  constructor(q) { this.q = q; this.s = q.mobile ? .8 : q.mac ? .9 : 1; this.min = q.mobile ? .5 : .55; this.ms = 16; this.t = 0; this.fps = 60; this.n = 0; this.acc = 0; this.good = 0; this.gear = 0; this.bad = 0; this.easy = 0; this.floor = 0; }
  frame(dt) { if (dt > .25) return false; this.acc += dt; this.n++; this.t += dt; if (this.t < (this.q.mac ? .3 : .5)) return false; const f = this.n / this.acc; this.fps = f; this.t = this.acc = this.n = 0; const T = this.q.targetFps; let s = this.s; if (f < T * .93) { s *= Math.max(.82, Math.sqrt(f / T)); this.good = 0; } else if (f > T * 1.12) { if (++this.good > 5) { s *= 1.05; this.good = 0; } } else this.good = 0; s = Math.min(1, Math.max(this.min, s)); if (this.q.mac) this.shift(f, T, s); if (Math.abs(s - this.s) > .015) { this.s = s; return true; } return false; }
  shift(f, T, s) { // gears 0..3, slow to change so nothing flickers
    if (s <= this.min + .001 && f < T * .88) { this.easy = 0; if (++this.bad > 6) { this.bad = 0; if (this.gear < 3) this.onGear?.(++this.gear); else if (f < 40 && ++this.floor === 4) this.onFloor?.(f); } }
    else { this.bad = 0; this.floor = 0; if (this.gear && s > .8 && f > T * 1.05) { if (++this.easy > 40) { this.easy = 0; this.onGear?.(--this.gear); } } else this.easy = 0; } }
}
