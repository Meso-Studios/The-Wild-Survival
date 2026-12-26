// Real scattering sky, volumetric-look clouds, stars, moon; also feeds fog, reflections and ambient light.
import * as THREE from 'three';
import { U, HEAD, mat } from './shared.js';
const fsq = new THREE.BufferGeometry(); fsq.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); fsq.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
export const FSQ = fsq;
const VS = 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,1.0,1.0); }';
const ATM = /* glsl */`
const float RE=6371e3, RA=6471e3; const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6);
uniform vec3 uTrueSun; uniform float uTurb;
float ray(vec3 o,vec3 d,float r){ float b=dot(o,d),c=dot(o,o)-r*r; return -b+sqrt(max(b*b-c,0.0)); }
vec3 atm(vec3 d,vec3 s){ vec3 o=vec3(0,RE+300.0,0); float L=ray(o,d,RA), ds=L/14.0, t=0.0; vec2 od=vec2(0); vec3 R=vec3(0),M=vec3(0); float BM=3.2e-6*uTurb;
  for(int i=0;i<14;i++){ float f=(float(i)+.5)/14.0; f*=f; float f2=(float(i)+1.0)/14.0; f2*=f2; float seg=L*(f2-(float(i)*float(i))/196.0); vec3 p=o+d*L*f; float h=length(p)-RE; vec2 e=exp(-h/vec2(8000.0,1300.0))*seg; od+=e; float mu=dot(normalize(p),s); float LS=ray(p,s,RA)/5.0; vec2 ol=vec2(0); for(int j=0;j<5;j++){ float hh=length(p+s*LS*(float(j)+.5))-RE; ol+=exp(-hh/vec2(8000.0,1300.0))*LS; } vec3 T=exp(-(BR*(od.x+ol.x)+BM*1.1*(od.y+ol.y))-vec3(.65e-6,1.88e-6,.085e-6)*(od.x+ol.x)*1.4); T*=smoothstep(-.12,.02,mu); R+=T*e.x; M+=T*e.y; }
  float c=dot(d,s), g=.76; float pr=3.0/(16.0*PI)*(1.0+c*c), pm=3.0/(8.0*PI)*((1.0-g*g)*(1.0+c*c))/((2.0+g*g)*pow(1.0+g*g-2.0*g*c,1.5)); return (R*BR*pr+M*BM*pm)*21.0; }
`;
const CLOUD = /* glsl */`
float cden(vec2 p){ float n=texture(uNoise,p).r*.6+texture(uNoise,p*2.31+uTime*.0006).r*.27+texture(uNoise,p*6.7).g*.13; return n; }
vec4 clouds(vec3 d,vec3 L,vec3 lc,vec3 am){ if(d.y<.015) return vec4(0); vec2 p=d.xz/(d.y+.09)*.115+uCam.xz*.000012+uTime*uCloud.yz*.12; float cv=.80-uCloud.x*.62; float n=cden(p); float a=smoothstep(cv-.03,cv+.17,n); if(a<.003) return vec4(0);
  vec2 ld=L.xz/(abs(L.y)+.25)*.0085; float s=0.0; for(int i=1;i<=4;i++) s+=smoothstep(cv,cv+.24,cden(p+ld*float(i)))*.27; float dens=a*(.6+.7*smoothstep(cv,cv+.45,n)); float be=exp(-s*2.3), pw=1.0-exp(-dens*3.0); float c=dot(d,L); float ph=.62+1.7*pow(sat(c),14.0)*(1.0-a*.7)+.3*pow(sat(c),3.0); vec3 col=lc*(be*.86+.14)*mix(.62,1.0,pw)*ph*.27+am*(.55+.45*(1.0-dens*.6)); float hz=smoothstep(.015,.17,d.y); return vec4(col,a*hz*.97); }
`;
export class Sky {
  constructor(renderer, size = 128) {
    this.r = renderer; this.turb = { value: 2.2 }; this.trueSun = { value: new THREE.Vector3(0, 1, 0) }; this.moon = { value: new THREE.Vector3(0, 1, 0) };
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.atmT = new THREE.WebGLRenderTarget(size, size, o);
    this.envT = new THREE.WebGLRenderTarget(size, size, { ...o, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    U.uSky.value = this.envT.texture; U.uSkyMip.value = Math.log2(size) - 1;
    const un = { uTrueSun: this.trueSun, uTurb: this.turb, uAtm: { value: this.atmT.texture }, uMoon: this.moon, uIVP: { value: new THREE.Matrix4() } }; this.un = un;
    const mk = (f, x = {}) => mat({ light: false, vert: VS, frag: f, uniforms: un, depthTest: false, depthWrite: false, ...x });
    this.mA = mk(ATM + `in vec2 vUv; out vec4 o; void main(){ vec3 d=octD(vUv); vec3 c=atm(d,uTrueSun); vec3 nt=mix(vec3(.004,.006,.013),vec3(.0012,.002,.006),d.y)*1.6; o=vec4(c+nt*uNight,1); }`);
    this.mE = mk(CLOUD + `in vec2 vUv; uniform sampler2D uAtm; out vec4 o; void main(){ vec3 d=octD(vUv); vec3 c=texture(uAtm,vUv).rgb; vec4 k=clouds(d,uSun,uSunC,uAmbT); o=vec4(mix(c,k.rgb,k.a),1); }`);
    this.mS = mk(CLOUD + `in vec2 vUv; uniform sampler2D uAtm; uniform mat4 uIVP; uniform vec3 uTrueSun,uMoon; out vec4 o;
      void main(){ vec4 q=uIVP*vec4(vUv*2.0-1.0,1.0,1.0); vec3 d=normalize(q.xyz/q.w-uCam); vec3 dd=vec3(d.x,max(d.y,.0),d.z); vec3 c=texture(uAtm,mix(vec2(.5),octE(dd),.99)).rgb;
      float mu=dot(d,uTrueSun); float up=smoothstep(-.02,.03,d.y); c+=uSunC*(smoothstep(.99989,.99996,mu)*42.0+pow(sat(mu),900.0)*.6)*up*(1.0-uNight);
      if(uNight>.02){ vec3 sd=d; float an=uTime*.0008; sd.xz=mat2(cos(an),-sin(an),sin(an),cos(an))*sd.xz; vec3 g=sd*170.0; vec3 id=floor(g); vec3 f=fract(g)-.5; float h=hash13(id); float st=step(.9935,h)*smoothstep(.32,.0,length(f+(vec3(hash13(id+7.0),hash13(id+3.0),hash13(id+5.0))-.5)*.4)); float tw=.65+.35*sin(uTime*3.0+h*900.0); float mw=pow(sat(1.0-abs(dot(sd,normalize(vec3(.4,.55,-.73))))*2.6),2.0); float mn=texture(uNoise,sd.xz*1.3+sd.y).r; c+=(st*tw*vec3(.9,.95,1.1)*(.35+h*.0)+mw*mn*mn*vec3(.018,.02,.034)*1.5)*uNight*up; 
        float mo=dot(d,uMoon); if(mo>.998){ vec3 mr=normalize(cross(uMoon,vec3(0,1,0))),mu2=cross(mr,uMoon); vec2 mp=vec2(dot(d,mr),dot(d,mu2))/.021; float r=length(mp); if(r<1.0){ vec3 mn2=vec3(mp,sqrt(1.0-r*r)); float mt=texture(uNoise,mp*.23+.4).g; c+=vec3(1.0,.97,.9)*(.35+.75*mt)*.95*smoothstep(1.0,.93,r)*sat(mn2.x*.45+mn2.z*.95)*uNight; } } c+=vec3(.10,.12,.17)*pow(sat(mo),260.0)*uNight*.8*up; }
      vec4 k=clouds(d,uSun,uSunC,uAmbT); c=mix(c,k.rgb,k.a); if(d.y<.02){ vec3 f=skyAt(normalize(vec3(d.x,.05,d.z)),4.0)*uFogT; c=mix(c,f,smoothstep(.03,-.01,d.y)); } o=vec4(c,1); }`, { depthTest: true, depthFunc: THREE.LessEqualDepth });
    this.scene = new THREE.Scene(); this.q = new THREE.Mesh(fsq, this.mA); this.q.frustumCulled = false; this.scene.add(this.q); this.cam = new THREE.Camera();
    this.dome = new THREE.Mesh(fsq, this.mS); this.dome.frustumCulled = false; this.dome.renderOrder = 50; this.t = -9; this.n = 0;
  }
  // same maths on the CPU for a few directions -> ambient + sun colour
  cpu(d, s) { const RE = 6371e3, RA = 6471e3, BR = [5.8e-6, 13.5e-6, 33.1e-6], BO = [.65e-6, 1.88e-6, .085e-6], BM = 3.2e-6 * this.turb.value; const o = [0, RE + 300, 0]; const ray = (p, q, r) => { const b = p[0] * q[0] + p[1] * q[1] + p[2] * q[2], c = p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - r * r; return -b + Math.sqrt(Math.max(b * b - c, 0)); };
    const L = ray(o, d, RA), n = 10; let a = 0, b = 0; const R = [0, 0, 0], M = [0, 0, 0]; for (let i = 0; i < n; i++) { const f = ((i + .5) / n) ** 2, seg = L * (((i + 1) / n) ** 2 - (i / n) ** 2), p = o.map((v, k) => v + d[k] * L * f), r = Math.hypot(...p), h = r - RE, e1 = Math.exp(-h / 8000) * seg, e2 = Math.exp(-h / 1300) * seg; a += e1; b += e2; const mu = (p[0] * s[0] + p[1] * s[1] + p[2] * s[2]) / r, LS = ray(p, s, RA) / 4; let c1 = 0, c2 = 0; for (let j = 0; j < 4; j++) { const hh = Math.hypot(...p.map((v, k) => v + s[k] * LS * (j + .5))) - RE; c1 += Math.exp(-hh / 8000) * LS; c2 += Math.exp(-hh / 1300) * LS; } const vis = THREE.MathUtils.smoothstep(mu, -.12, .02); for (let k = 0; k < 3; k++) { const T = Math.exp(-(BR[k] * (a + c1) + BM * 1.1 * (b + c2)) - BO[k] * (a + c1) * 1.4) * vis; R[k] += T * e1; M[k] += T * e2; } }
    const c = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], g = .76, pr = 3 / (16 * Math.PI) * (1 + c * c), pm = 3 / (8 * Math.PI) * ((1 - g * g) * (1 + c * c)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * c, 1.5)); return [0, 1, 2].map(k => (R[k] * BR[k] * pr + M[k] * BM * pm) * 21); }
  trans(s) { const BR = [5.8e-6, 13.5e-6, 33.1e-6], BO = [.65e-6, 1.88e-6, .085e-6], z = Math.max(s[1], -.02), am = 1 / (z + .15 * Math.pow(93.885 - Math.acos(z) * 57.2958, -1.253)); return [0, 1, 2].map(k => Math.exp(-(BR[k] * 8000 + BO[k] * 11000 + 3.5e-6 * this.turb.value * 1300) * Math.min(am, 38))); }
  update(hour, cloud, force) { // hour 0..24
    const a = (hour - 6) / 12 * Math.PI, s = new THREE.Vector3(Math.cos(a), Math.sin(a) * .88, .42 + .12 * Math.sin(a)).normalize(); this.trueSun.value.copy(s); const m = this.moon.value.set(-Math.cos(a) * .9, -Math.sin(a) * .8 + .12, .35).normalize();
    const day = THREE.MathUtils.smoothstep(s.y, -.06, .1), night = 1 - THREE.MathUtils.smoothstep(s.y, -.17, .04); U.uNight.value = night; const S = s.toArray();
    const useSun = s.y > -.035; const L = U.uSun.value; L.copy(useSun ? s : m); if (L.y < .07) { L.y = .07; L.normalize(); }
    const dim = 1 - cloud * .45; if (useSun) { const t = this.trans(S), k = 19 * dim * THREE.MathUtils.smoothstep(s.y, -.035, .06); U.uSunC.value.set(t[0] * k, t[1] * k, t[2] * k); } else { const k = .34 * THREE.MathUtils.smoothstep(m.y, .0, .2) * night * dim; U.uSunC.value.set(.62 * k, .78 * k, 1.12 * k); }
    const z = this.cpu([0, 1, 0], S), h = [0, 0, 0]; for (let i = 0; i < 4; i++) { const q = this.cpu([Math.cos(i * 1.57 + .4) * .97, .24, Math.sin(i * 1.57 + .4) * .97], S); for (let k = 0; k < 3; k++) h[k] += q[k] / 4; }
    const nl = night * .075, sunY = Math.max(0, L.y), C = U.uSunC.value; const gz = cloud * .55; const gray = (z[0] + z[1] + z[2]) / 3 * 1.5 + C.y * .035 * cloud;
    U.uAmbT.value.set(z[0] * (1 - gz) + gray * gz + nl * .42 + C.x * .018, z[1] * (1 - gz) + gray * gz + nl * .58 + C.y * .018, z[2] * (1 - gz) + gray * gz + nl).multiplyScalar(1.5);
    U.uAmbH.value.set(h[0] * .8 + gray * gz * .4 + nl * .4, h[1] * .8 + gray * gz * .4 + nl * .5, h[2] * .8 + gray * gz * .4 + nl * .8);
    const b = this.bounce || [.16, .13, .085]; U.uAmbG.value.set((C.x * sunY * .3 + U.uAmbT.value.x) * b[0], (C.y * sunY * .3 + U.uAmbT.value.y) * b[1], (C.z * sunY * .3 + U.uAmbT.value.z) * b[2]); this.day = day;
    this.n++; if (force || this.n % 20 === 1) { this.pass(this.mA, this.atmT); } if (force || this.n % 6 === 1) this.pass(this.mE, this.envT);
  }
  view(cam) { this.un.uIVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); }
  pass(m, t) { this.q.material = m; const p = this.r.getRenderTarget(); this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); this.r.setRenderTarget(p); }
}
