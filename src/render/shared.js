// Uniforms and GLSL used by every material, so all things share one light, one fog, one shadow.
import * as THREE from 'three';
const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
export const U = {
  uTime: { value: 0 }, uCam: v3(), uSun: v3(0.4, 0.7, 0.3), uSunC: v3(6, 5.6, 5), uAmbT: v3(0.7, 1, 1.5), uAmbH: v3(0.8, 0.9, 1), uAmbG: v3(0.2, 0.18, 0.14),
  uFog: { value: new THREE.Vector4(0.0011, 0.012, 0, 0.0) }, uFogT: v3(1, 1, 1), uWind: { value: new THREE.Vector4(1, 0.35, 0.6, 0) },
  uHgt: { value: null }, uNrm: { value: null }, uBio: { value: null }, uAux: { value: null }, uWat: { value: null }, uTSh: { value: null }, uNoise: { value: null },
  uSky: { value: null }, uSkyMip: { value: 7 },
  uShT: { value: null }, uShM: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] }, uShB: { value: new THREE.Vector4(0.03, 0.08, 0.25, 1 / 2048) }, uShN: { value: 3 }, uShOn: { value: 1 },
  uTrail: { value: null }, uTrailC: { value: new THREE.Vector2() }, uCloud: { value: new THREE.Vector4(0.45, 0.02, 0.006, 0.35) }, uWet: { value: 0 }, uSnowFall: { value: 0 },
  uNight: { value: 0 }, uPlantA: { value: null }, uPlantN: { value: null }, uGndA: { value: null }, uGndN: { value: null }, uPush: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, -999, 0, 0)) }, uFlash: { value: 0 },
  uCl0: { value: null }, uCl1: { value: null }, uClF: { value: 1 },
  uCvT: { value: null }, uCvB: { value: new THREE.Vector4(0, 0, 0, -1) }, uCvH: { value: new THREE.Vector4() }, uCvA: v3(.03, .05, .06),
};
export const HEAD = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;
#define WORLD 4096.0
#define PI 3.14159265
#define sat(x) clamp(x,0.0,1.0)
uniform float uTime; uniform vec3 uCam, uSun, uSunC, uAmbT, uAmbH, uAmbG, uFogT; uniform vec4 uFog, uWind, uCloud; uniform float uSkyMip, uNight, uWet;
uniform sampler2D uNoise, uSky, uTSh;
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float hash13(vec3 q){ q=fract(q*.1031); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 octE(vec3 d){ d.y=max(d.y,0.0); d/=(abs(d.x)+abs(d.y)+abs(d.z)); return vec2(d.x+d.z,d.x-d.z)*.5+.5; }
vec3 octD(vec2 u){ u=u*2.0-1.0; vec2 p=vec2(u.x+u.y,u.x-u.y)*.5; return normalize(vec3(p.x,1.0-abs(p.x)-abs(p.y),p.y)); }
vec3 skyAt(vec3 d,float lod){ return textureLod(uSky,mix(vec2(.5),octE(d),.985),lod).rgb; }
`;
export const HGLSL = /* glsl */`
uniform highp sampler2D uHgt; uniform sampler2D uNrm,uBio,uAux; uniform highp sampler2D uWat;
float hTex(ivec2 p){ return texelFetch(uHgt,clamp(p,ivec2(0),ivec2(2047)),0).r; }
float hAt(vec2 xz){ vec2 g=(xz+2048.0)*.5-.5; vec2 f=fract(g); ivec2 i=ivec2(floor(g)); float a=hTex(i),b=hTex(i+ivec2(1,0)),c=hTex(i+ivec2(0,1)),d=hTex(i+ivec2(1,1)); return f.x+f.y<1.0? a+(b-a)*f.x+(c-a)*f.y : d+(c-d)*(1.0-f.x)+(b-d)*(1.0-f.y); }
vec3 nAt(vec2 xz){ vec4 t=texture(uNrm,(xz+2048.0)/WORLD); vec2 n=(t.xy*255.0-127.5)/127.5; return vec3(n.x,sqrt(max(.02,1.0-dot(n,n))),n.y); }
float wAt(vec2 xz){ vec2 g=(xz+2048.0)*.25-.5; vec2 f=fract(g); ivec2 i=ivec2(floor(g)); float s=0.0,w=0.0; for(int k=0;k<4;k++){ ivec2 o=ivec2(k&1,k>>1); float v=texelFetch(uWat,clamp(i+o,ivec2(0),ivec2(1023)),0).r; float q=(o.x==1?f.x:1.0-f.x)*(o.y==1?f.y:1.0-f.y); if(v>-50.0){ s+=v*q; w+=q; } } return w>.001? s/w : -100.0; }
`;
export const LIGHT = /* glsl */`
uniform sampler2DShadow uShT; uniform mat4 uShM[3]; uniform vec4 uShB; uniform int uShN; uniform float uShOn, uFlash;
#ifdef CAVE
uniform highp sampler2DArray uCvT; uniform vec4 uCvB,uCvH; uniform vec3 uCvA; float gCv=-1.0;
float caveL(vec3 p){ if(uCvB.w<-.5) return 1.0; vec2 u=(p.xz-uCvB.xy+.5)/144.0; if(u.x<0.0||u.y<0.0||u.x>1.0||u.y>1.0) return 1.0; vec4 c=texture(uCvT,vec3(u,uCvB.w)); float y=p.y-uCvB.z; return c.a<-2.5||y>c.g+.9||y<c.r-3.0? 1.0 : sat(c.b); }
#endif
float cloudSh(vec3 p){ vec2 q=(p.xz-uSun.xz/max(uSun.y,.15)*p.y)*.00052+uTime*uCloud.yz*.35; float c=texture(uNoise,q).r*.65+texture(uNoise,q*2.7+.3).r*.35; return 1.0-uCloud.w*smoothstep(1.0-uCloud.x-.12,1.0-uCloud.x+.2,c); }
float shCas(int c,vec3 p,float r){ vec2 t=vec2(uShB.w/float(3),uShB.w)*r; vec2 o=vec2((float(c)+clamp(p.x,.004,.996))/3.0,p.y); 
#ifdef SH_HQ
  float a=ign(gl_FragCoord.xy)*6.2831,s=0.0; float ca=cos(a),sa=sin(a); mat2 R=mat2(ca,-sa,sa,ca);
  s+=texture(uShT,vec3(o+R*vec2(-.94,-.4)*t*1.5,p.z)); s+=texture(uShT,vec3(o+R*vec2(.945,-.77)*t*1.5,p.z)); s+=texture(uShT,vec3(o+R*vec2(-.094,.93)*t*1.5,p.z)); s+=texture(uShT,vec3(o+R*vec2(.345,.29)*t*1.5,p.z)); s+=texture(uShT,vec3(o+R*vec2(-.8,.6)*t*2.2,p.z)); s+=texture(uShT,vec3(o+R*vec2(.2,-1.1)*t*2.2,p.z)); return s/6.0;
#else
  float s=texture(uShT,vec3(o+vec2(-.7,-.7)*t,p.z))+texture(uShT,vec3(o+vec2(.7,-.7)*t,p.z))+texture(uShT,vec3(o+vec2(-.7,.7)*t,p.z))+texture(uShT,vec3(o+vec2(.7,.7)*t,p.z)); return s*.25;
#endif
}
float terrSh(vec3 p){ float h=texture(uTSh,(p.xz+2048.0)/WORLD).r; float s=smoothstep(-2.2,2.2,p.y+1.2-h);
#ifdef CAVE
  if(uCvH.w>0.0&&p.y<uCvH.y-1.0){ vec2 q=p.xz+uSun.xz/max(uSun.y,.05)*(uCvH.y-p.y)-uCvH.xz; s=max(s,smoothstep(uCvH.w,uCvH.w-.8,length(q))); }
#endif
  return s; }
float shadowAt(vec3 p,vec3 n){ float s=terrSh(p)*cloudSh(p); if(s<.01||uShOn<.5) return s; 
  for(int c=0;c<uShN;c++){ vec3 q=(uShM[c]*vec4(p+n*uShB[c],1.0)).xyz; if(all(greaterThan(q,vec3(.012,.012,.0)))&&all(lessThan(q,vec3(.988,.988,1.0)))){ float k=shCas(c,q,1.0); if(c==uShN-1){ vec2 e=abs(q.xy-.5)*2.0; k=mix(k,1.0,smoothstep(.8,.97,max(e.x,e.y))); } return s*k; } } return s; }
struct Mat{ vec3 alb; vec3 n; float rough; float ao; float trans; float f0; float sheen; };
float ggxV(float a2,float nl,float nv){ return .5/max(.012,nl*sqrt(nv*nv*(1.0-a2)+a2)+nv*sqrt(nl*nl*(1.0-a2)+a2)); }
vec3 ambient(vec3 n){ float u=n.y; vec3 a=mix(uAmbH,uAmbT,sat(u)); return mix(a,uAmbG,sat(-u*.85+.12*(1.0-abs(u)))); }
vec3 shade(Mat m,vec3 wp,vec3 v,float sh){
  float nl=dot(m.n,uSun), nv=clamp(dot(m.n,v),1e-3,1.0); vec3 h=normalize(uSun+v); float nh=sat(dot(m.n,h)), vh=sat(dot(v,h)); float NL=sat(nl);
  float a=max(m.rough*m.rough,.003),a2=a*a; float d=nh*nh*(a2-1.0)+1.0; float D=a2/(PI*d*d); float f9=sat(m.f0*26.0); float F=m.f0+(f9-m.f0)*pow(1.0-vh,5.0);
  float spec=min(D*ggxV(a2,NL,nv)*F*NL,mix(.16,2.4,smoothstep(.55,.12,m.rough))); vec3 c=(m.alb/PI*(1.0-F)*NL+spec)*uSunC*sh;
  if(m.trans>0.0){ float b=pow(sat(dot(-v,uSun)),6.0)*.75+.25; c+=m.alb*m.alb*1.9*uSunC*m.trans*b*sat(-nl*.75+.35)*sh/PI*vec3(1.05,1.0,.62)*1.6; }
  if(m.sheen>0.0){ float r=pow(1.0-nv,3.5); c+=m.sheen*r*(uSunC*sh*(.12+.5*pow(sat(dot(-v,uSun)),3.0))+ambient(m.n)*.55)*(m.alb*.6+.12); }
  vec3 am=ambient(m.n)*m.ao; float cvk=1.0;
#ifdef CAVE
  if(gCv<0.0) gCv=caveL(wp); cvk=gCv; am=am*gCv+uCvA*(1.0-gCv)*m.ao*(.75-.25*m.n.y);
#endif
  c+=am*m.alb; vec3 r=reflect(-v,m.n); float Fe=m.f0+(max(min(1.0-m.rough,f9),m.f0)-m.f0)*pow(1.0-nv,5.0); float so=sat(m.ao*1.2-.1)*smoothstep(-.35,.25,r.y); c+=mix(uAmbG,skyAt(r,m.rough*uSkyMip),sat(r.y*2.0+.5))*Fe*so*(1.0-m.rough*.55)*cvk;
#ifdef CAVE
  c+=uCvA*(1.0-gCv)*Fe*so*(.5+.5*sin(r.x*9.0+r.z*7.0+r.y*5.0))*1.4;
#endif
 
  return c+m.alb*uFlash*sat(m.n.y*.5+.5)*3.0; }
vec3 fogged(vec3 c,vec3 wp){ vec3 d=wp-uCam; float L=length(d); d/=max(L,1e-3); float hf=uFog.y; float b=uFog.x*exp(-max(uCam.y-uFog.z,-20.0)*hf); float t=d.y*hf; float f=b*(abs(t)>1e-5? (1.0-exp(-L*t))/t : L); f+=L*uFog.w+L*L*1.6e-8; f=1.0-exp(-f); f*=smoothstep(0.0,18.0,L);
  vec3 fc=skyAt(normalize(vec3(d.x,max(d.y,.02)+.03,d.z)),4.0)*uFogT; float sg=pow(sat(dot(d,uSun)),8.0); fc+=uSunC*.055*sg*(1.0-uNight*.7); 
#ifdef CAVE
  float cv=gCv<0.0?caveL(wp):gCv; fc=fc*cv+uCvA*.35*(1.0-cv);
#endif
  return mix(c,fc,sat(f)); }
`;
export const LEAFT = /* glsl */`
// every tree its own green: some blue, some yellow, none like plastic
vec3 leafTint(vec3 c,float t){ float a=fract(t*7.31),b=fract(t*13.7); float g=dot(c,vec3(.25,.65,.10)); float w=smoothstep(.50,.22,min(c.r,min(c.g,c.b))); vec3 o=c; c=mix(vec3(g),c,.86); return mix(o,c*mix(vec3(.70,.86,.88),vec3(1.02,.90,.62),a)*mix(.80,1.12,b),w); }
`;
export const TRAIL = /* glsl */`
uniform sampler2D uTrail; uniform vec2 uTrailC;
vec4 trailAt(vec2 xz){ vec2 d=abs(xz-uTrailC); float m=smoothstep(31.0,27.0,max(d.x,d.y)); return m<=0.0? vec4(0): texture(uTrail,xz/64.0)*m; }
`;
export const GRASSCOL = /* glsl */`
vec3 grassCol(vec2 xz,vec4 bio,float wet){ float a=texture(uNoise,xz*.0031).g, b=texture(uNoise,xz*.021+.37).b; float dry=sat(a*1.7-.45+(b-.5)*.5-wet*.5);
  vec3 f=mix(vec3(.044,.080,.019),vec3(.118,.112,.043),dry*.75), j=mix(vec3(.026,.078,.014),vec3(.06,.105,.02),b), s=vec3(.17,.155,.085), d=mix(vec3(.30,.235,.10),vec3(.10,.14,.03),sat(wet*1.6-.4)); return f*bio.y+j*bio.z+s*bio.x+d*bio.w; }
`;
let HQ = false;
export function setShadowHQ(v) { HQ = v; }
export function mat(opts) {
  const { vert, frag, uniforms = {}, light = true, defines = {}, ...rest } = opts;
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: HEAD.replace('precision highp sampler2DShadow;', 'precision highp sampler2DShadow;') + vert, fragmentShader: HEAD + (light ? LIGHT : '') + frag, uniforms: { ...U, ...uniforms }, defines: { ...(HQ && light ? { SH_HQ: 1 } : {}), ...defines }, ...rest });
  m.toneMapped = false; return m;
}
// tiling noise: R billow (clouds), G smooth fbm, B blotch, A fine grain
export function makeNoise(size = 256) {
  const S = size, d = new Uint8Array(S * S * 4), rnd = (() => { let a = 12345; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  const lat = (k) => { const g = new Float32Array(k * k); for (let i = 0; i < k * k; i++) g[i] = rnd(); return (x, y) => { const X = x * k / S, Y = y * k / S, i = Math.floor(X), j = Math.floor(Y); let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const q = (a, b) => g[((b % k + k) % k) * k + ((a % k + k) % k)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; }; };
  const wor = (k) => { const px = new Float32Array(k * k), py = new Float32Array(k * k); for (let i = 0; i < k * k; i++) { px[i] = rnd(); py[i] = rnd(); } return (x, y) => { const X = x * k / S, Y = y * k / S, i = Math.floor(X), j = Math.floor(Y); let m = 9; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b, q = ((jj % k + k) % k) * k + ((ii % k + k) % k), dx = ii + px[q] - X, dy = jj + py[q] - Y; m = Math.min(m, dx * dx + dy * dy); } return Math.max(0, 1 - Math.sqrt(m)); }; };
  const V = [4, 8, 16, 32, 64].map(lat), W = [6, 12, 24].map(wor), V2 = [3, 6, 12, 24].map(lat), V3 = [8, 16, 32, 64].map(lat);
  const f = [new Float32Array(S * S), new Float32Array(S * S), new Float32Array(S * S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x; let v = 0, a = .5; for (const l of V) { v += l(x, y) * a; a *= .5; } const w = W[0](x, y) * .6 + W[1](x, y) * .27 + W[2](x, y) * .13; f[0][k] = v * .55 + w * .55; v = 0; a = .53; for (const l of V2) { v += l(x, y) * a; a *= .5; } f[1][k] = v; v = 0; a = .53; for (const l of V3) { v += l(x, y) * a; a *= .5; } f[2][k] = v; }
  for (let c = 0; c < 3; c++) { let mn = 9, mx = -9; for (const v of f[c]) { mn = Math.min(mn, v); mx = Math.max(mx, v); } for (let k = 0; k < S * S; k++) d[k * 4 + c] = (f[c][k] - mn) / (mx - mn) * 255; }
  for (let k = 0; k < S * S; k++) d[k * 4 + 3] = rnd() * 255;
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
