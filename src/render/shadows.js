// Three shadow layers in one depth picture. Stable (no swimming); far layers refresh less often.
import * as THREE from 'three';
import { U } from './shared.js';
export class Shadows {
  constructor(r, q) { this.r = r; this.S = q.shadow; this.n = q.cascades; const w = this.S * 3; this.rt = new THREE.WebGLRenderTarget(w, this.S, { depthBuffer: true, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const d = this.rt.depthTexture = new THREE.DepthTexture(w, this.S, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; U.uShT.value = d; U.uShB.value.set(.035, .11, .34, 1 / this.S); U.uShN.value = this.n; this.ext = q.shExt || [15, 48, 150]; this.cams = [0, 1, 2].map(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600)); this.f = 0; this.scene = new THREE.Scene(); this.lay = this.ext.map(() => null); }
  update(focus, cam, force) {
    const L = U.uSun.value, r = this.r, pr = r.getRenderTarget(); this.f++; const dir = cam.getWorldDirection(new THREE.Vector3()); dir.y = 0; dir.normalize(); U.uShOn.value = U.uNight.value > .85 && U.uSunC.value.y < .02 ? 0 : 1; if (!U.uShOn.value && !force) return;
    const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt);
    for (let c = 0; c < this.n; c++) { if (!force && c > 0 && (this.f + c) % (c === 1 ? 2 : 4)) continue; const e = this.ext[c], k = this.cams[c]; const ct = new THREE.Vector3().copy(cam.position).addScaledVector(dir, e * .72); if (c === 0) ct.lerp(focus, .6); ct.y = focus.y; k.left = -e; k.right = e; k.top = e; k.bottom = -e; k.near = 1; k.far = 420; k.up.set(0, 1, 0); if (Math.abs(L.y) > .98) k.up.set(0, 0, 1); k.position.copy(ct).addScaledVector(L, 220); k.lookAt(ct); k.updateMatrixWorld(); // snap to texels
      const t = 2 * e / this.S, v = new THREE.Vector3().copy(k.position).applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(k.quaternion).invert()); const sx = Math.round(v.x / t) * t - v.x, sy = Math.round(v.y / t) * t - v.y; k.position.add(new THREE.Vector3(sx, sy, 0).applyQuaternion(k.quaternion)); k.updateMatrixWorld(); k.updateProjectionMatrix(); k.matrixWorldInverse.copy(k.matrixWorld).invert();
      this.rt.viewport.set(c * this.S, 0, this.S, this.S); this.rt.scissor.set(c * this.S, 0, this.S, this.S); this.rt.scissorTest = true; r.setRenderTarget(this.rt); r.clear(false, true, false); this.pass?.(c); r.render(this.scene, k); const b = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); U.uShM.value[c].multiplyMatrices(b, new THREE.Matrix4().multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse)); }
    r.setRenderTarget(pr); r.autoClear = ac;
  }
}
