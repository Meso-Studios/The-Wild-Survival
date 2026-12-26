// Ground: quadtree LOD with smooth morphing, height from a texture, 8 scanned materials blended by climate, slope and wetness.
import * as THREE from 'three';
import { U, mat, HGLSL, TRAIL, GRASSCOL } from '../render/shared.js';
import { M, N, WORLD } from './gen.js';
const GRID = 16;
export function gridGeo(max) {
  const p = [], ix = []; for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) p.push(i, 0, j);
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const n = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); n.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aNode', n); g.instanceCount = 0; return g;
}
export const NODEV = /* glsl */`in vec4 aNode; 
vec2 nodeXZ(out ivec2 t,out ivec2 tc,out float k){ float st=aNode.z/${GRID}.0; vec2 g=position.xz; vec2 gc=g-mod(g,2.0); ivec2 o=ivec2((aNode.xy+2048.0)*.5); int si=int(st*.5+.01); t=o+ivec2(g)*si; tc=o+ivec2(gc)*si; vec2 w=aNode.xy+g*st+1.0; float h=hTex(t); float d=distance(uCam,vec3(w.x,h,w.y)); k=smoothstep(aNode.w*.72,aNode.w*.97,d); return mix(w,aNode.xy+gc*st+1.0,k); }`;
export const LAY = /* glsl */`
uniform sampler2DArray uGndA,uGndN;
void lay(int l,vec2 p,float far,out vec4 a,out vec4 n){ float s=l==4?.23:l==5?.21:l==3||l==6?.17:.36; vec2 u=p*s, dx=dFdx(p)*s, dy=dFdy(p)*s; a=textureGrad(uGndA,vec3(u,l),dx,dy); n=textureGrad(uGndN,vec3(u,l),dx,dy); if(far>.01){ vec4 a2=textureGrad(uGndA,vec3(u*.173+.31,l),dx*.173,dy*.173); a.rgb=mix(a.rgb,a2.rgb*1.02,far*.62); a.a=mix(a.a,a2.a,far*.5); } }
void rockLay(int l,vec3 p,vec3 n,float far,out vec4 a,out vec4 m){ vec3 q=abs(n); vec4 a1,m1; vec3 w=max(q-.25,0.0); w=w*w*w; float s=w.x+w.y+w.z; w/=s; a=vec4(0); m=vec4(0); if(w.x>.08){ lay(l,p.zy*vec2(n.x<0.0?-1.0:1.0,1),far,a1,m1); a+=a1*w.x; m+=m1*w.x; } if(w.z>.08){ lay(l,p.xy*vec2(n.z<0.0?1.0:-1.0,1),far,a1,m1); a+=a1*w.z; m+=m1*w.z; } if(w.y>.08){ lay(l,p.xz,far,a1,m1); a+=a1*w.y; m+=m1*w.y; } float t=step(.08,w.x)*w.x+step(.08,w.y)*w.y+step(.08,w.z)*w.z; a/=t; m/=t; }
`;
export class Terrain {
  constructor(w, tex, q) {
    this.w = w; this.q = q; this.H = w.height;
    const dt = (d, s, f, t, lin, mip) => { const x = new THREE.DataTexture(d, s, s, f, t); x.minFilter = mip ? THREE.LinearMipmapLinearFilter : lin ? THREE.LinearFilter : THREE.NearestFilter; x.magFilter = lin ? THREE.LinearFilter : THREE.NearestFilter; x.generateMipmaps = !!mip; x.needsUpdate = true; return x; };
    U.uHgt.value = dt(w.height, M, THREE.RedFormat, THREE.FloatType); U.uWat.value = dt(w.water, N, THREE.RedFormat, THREE.FloatType);
    U.uNrm.value = dt(w.normal, M, THREE.RGBAFormat, THREE.UnsignedByteType, true, true); U.uNrm.value.anisotropy = 4; { const n = w.normal, b = this.bare = new Uint8Array(M * M >> 3); for (let i = 0, k = 3; i < M * M; i++, k += 4) if (n[k] === 0) b[i >> 3] |= 1 << (i & 7); const t = U.uNrm.value; t.onUpdate = () => { t.image.data = null; w.normal = null; t.onUpdate = null; }; } // 16 MB lives on the graphics chip only; one bit a cell stays here
    U.uBio.value = dt(w.biome, N, THREE.RGBAFormat, THREE.UnsignedByteType, true, true); U.uAux.value = dt(w.aux, N, THREE.RGBAFormat, THREE.UnsignedByteType, true, true);
    U.uGndA.value = tex.gA; U.uGndN.value = tex.gN;
    // min / max / water per 32 m block, then a pyramid
    const B = 128, b = M / B; this.lv = [{ n: B, mn: new Float32Array(B * B), mx: new Float32Array(B * B), wt: new Uint8Array(B * B) }];
    for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { let a = 1e9, c = -1e9, wt = 0; for (let y = 0; y <= b; y++) for (let x = 0; x <= b; x++) { const X = Math.min(i * b + x, M - 1), Y = Math.min(j * b + y, M - 1), h = w.height[Y * M + X]; if (h < a) a = h; if (h > c) c = h; if (w.water[(Y >> 1) * N + (X >> 1)] > h - .3) wt = 1; } const k = j * B + i; this.lv[0].mn[k] = a; this.lv[0].mx[k] = c; this.lv[0].wt[k] = wt; }
    for (let n = B / 2; n >= 1; n /= 2) { const p = this.lv[this.lv.length - 1], o = { n, mn: new Float32Array(n * n), mx: new Float32Array(n * n), wt: new Uint8Array(n * n) }; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, a = 2 * j * p.n + 2 * i, q4 = [a, a + 1, a + p.n, a + p.n + 1]; o.mn[k] = Math.min(...q4.map(x => p.mn[x])); o.mx[k] = Math.max(...q4.map(x => p.mx[x])); o.wt[k] = q4.some(x => p.wt[x]) ? 1 : 0; } this.lv.push(o); }
    this.geo = gridGeo(900); this.wgeo = gridGeo(600);
    this.mat = mat({ defines: q.triplanar ? { TRI: 1 } : {}, vert: HGLSL + NODEV + `out vec3 vW; void main(){ ivec2 t,tc; float k; vec2 w=nodeXZ(t,tc,k); float h=mix(hTex(t),hTex(tc),k); vW=vec3(w.x,h,w.y); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0); }`, frag: HGLSL + TRAIL + GRASSCOL + FRAG });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.cuts = []; this.hgeo = gridGeo(24); { const a = new THREE.InstancedBufferAttribute(new Float32Array(24 * 4), 4); a.setUsage(THREE.DynamicDrawUsage); this.hgeo.setAttribute('aCv', a); } this.hmesh = new THREE.Mesh(this.hgeo, mat({ defines: { HOLE: 1 }, vert: HGLSL + NODEV + `in vec4 aCv; flat out vec4 vCv; out vec3 vW; void main(){ vCv=aCv; ivec2 t,tc; float k; vec2 w=nodeXZ(t,tc,k); float h=mix(hTex(t),hTex(tc),k); vW=vec3(w.x,h,w.y); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0); }`, frag: HGLSL + TRAIL + GRASSCOL + FRAG })); this.hmesh.frustumCulled = false; this.hmesh.renderOrder = 10; this.mesh.add(this.hmesh); this.fr = new THREE.Frustum(); this.bx = new THREE.Box3(); this.pm = new THREE.Matrix4();
    this.initSunShadow(q.sunShadow || 512);
  }
  // exact ground height, same triangles as the mesh
  h(x, z) { const gx = (x + 2048) * .5 - .5, gz = (z + 2048) * .5 - .5, i = Math.floor(gx), j = Math.floor(gz); if (i < 0 || j < 0 || i >= M - 1 || j >= M - 1) return -30; const u = gx - i, v = gz - j, k = j * M + i, H = this.H, b = H[k + 1], c = H[k + M]; if (u + v < 1) { const a = H[k]; return a + (b - a) * u + (c - a) * v; } const d = H[k + M + 1]; return d + (c - d) * (1 - u) + (b - d) * (1 - v); }
  n(x, z, o) { const e = 1.6, a = this.h(x - e, z) - this.h(x + e, z), b = this.h(x, z - e) - this.h(x, z + e), l = 1 / Math.hypot(a, 2 * e, b); o.set(a * l, 2 * e * l, b * l); return o; }
  water(x, z) { const i = Math.floor((x + 2048) / 4), j = Math.floor((z + 2048) / 4); if (i < 0 || j < 0 || i >= N || j >= N) return 0; const gx = (x + 2048) * .25 - .5, gz = (z + 2048) * .25 - .5, a = Math.floor(gx), b = Math.floor(gz), u = gx - a, v = gz - b; let s = 0, w = 0; for (let k = 0; k < 4; k++) { const p = Math.min(Math.max(a + (k & 1), 0), N - 1), q = Math.min(Math.max(b + (k >> 1), 0), N - 1), t = this.w.water[q * N + p]; if (t > -50) { const f = (k & 1 ? u : 1 - u) * (k >> 1 ? v : 1 - v); s += t * f; w += f; } } return w > .001 ? s / w : -100; }
  biome(x, z) { const i = Math.min(Math.max((x + 2048) >> 2, 0), N - 1), j = Math.min(Math.max((z + 2048) >> 2, 0), N - 1), k = (j * N + i) * 4, b = this.w.biome; let m = 0; for (let c = 1; c < 4; c++) if (b[k + c] > b[k + m]) m = c; return m; }
  bioW(x, z, o) { const i = Math.min(Math.max((x + 2048) >> 2, 0), N - 1), j = Math.min(Math.max((z + 2048) >> 2, 0), N - 1), k = (j * N + i) * 4, b = this.w.biome; for (let c = 0; c < 4; c++) o[c] = b[k + c] / 255; return o; }
  aux(x, z, c) { const i = Math.min(Math.max((x + 2048) >> 2, 0), N - 1), j = Math.min(Math.max((z + 2048) >> 2, 0), N - 1); return this.w.aux[(j * N + i) * 4 + c] / 255; }
  update(cam) {
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm); const c = cam.position, A = this.geo.attributes.aNode.array, W = this.wgeo.attributes.aNode.array; let n = 0, w = 0, nh = 0; const HA = this.hgeo.attributes.aNode.array, HC = this.hgeo.attributes.aCv.array; const R0 = this.q.terrR || 88;
    const rec = (l, i, j) => { const L = this.lv[l], k = j * L.n + i, s = WORLD / L.n, x = -2048 + i * s, z = -2048 + j * s, mn = L.mn[k], mx = L.mx[k]; this.bx.min.set(x, Math.min(mn, L.wt[k] ? 0 : mn), z); this.bx.max.set(x + s + 2, mx + .5, z + s + 2); if (!this.fr.intersectsBox(this.bx)) return;
      if (l > 0) { const r = R0 * 2 ** (l - 1), dx = Math.max(x - c.x, 0, c.x - x - s), dy = Math.max(mn - c.y, 0, c.y - mx), dz = Math.max(z - c.z, 0, c.z - z - s); if (dx * dx + dy * dy + dz * dz < r * r) { rec(l - 1, i * 2, j * 2); rec(l - 1, i * 2 + 1, j * 2); rec(l - 1, i * 2, j * 2 + 1); rec(l - 1, i * 2 + 1, j * 2 + 1); return; } }
      const rr = R0 * 2 ** l; let cut = null; if (s <= 128) for (const q of this.cuts) if (q.x0 < x + s && q.x1 > x && q.z0 < z + s && q.z1 > z) { cut = q; break; } if (cut && nh < 24) { HA[nh * 4] = x; HA[nh * 4 + 1] = z; HA[nh * 4 + 2] = s; HA[nh * 4 + 3] = rr; HC.set(cut.v, nh * 4); nh++; } else if (n < 900 && mx > -28) { A[n * 4] = x; A[n * 4 + 1] = z; A[n * 4 + 2] = s; A[n * 4 + 3] = rr; n++; } if (L.wt[k] && w < 600) { W[w * 4] = x; W[w * 4 + 1] = z; W[w * 4 + 2] = s; W[w * 4 + 3] = rr; w++; } };
    rec(this.lv.length - 1, 0, 0); this.geo.instanceCount = n; this.wgeo.instanceCount = w; for (const [g, m] of [[this.geo, n], [this.wgeo, w]]) { const a = g.attributes.aNode; a.clearUpdateRanges(); a.addUpdateRange(0, m * 4); a.needsUpdate = true; } this.hgeo.instanceCount = nh; this.hmesh.visible = nh > 0; if (nh) for (const k of ['aNode', 'aCv']) { const a = this.hgeo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, nh * 4); a.needsUpdate = true; } this.count = n;
  }
  // far shadows from hills: one small texture that stores the height above which sunlight is seen
  initSunShadow(s) { this.st = new THREE.WebGLRenderTarget(s, s, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); U.uTSh.value = this.st.texture; this.sm = mat({ light: false, vert: 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.0,1.0); }', frag: `uniform highp sampler2D uHgt; in vec2 vUv; out vec4 o; void main(){ vec2 p=vUv*WORLD; float H=-60.0; vec2 d=normalize(uSun.xz+1e-5); float tn=uSun.y/max(length(uSun.xz),1e-3); float s=5.0; for(int i=0;i<46;i++){ vec2 q=p+d*s; if(q.x<0.0||q.y<0.0||q.x>WORLD||q.y>WORLD) break; float h=texelFetch(uHgt,ivec2(q*.5),0).r-s*tn; H=max(H,h); s*=1.115; s+=2.0; } o=vec4(H,0,0,1); }`, depthTest: false, depthWrite: false }); this.sscene = new THREE.Scene(); this.lastSun = new THREE.Vector3(); }
  sunShadow(r, fsq, force) { if (!force && this.lastSun.distanceToSquared(U.uSun.value) < 2e-5) return; this.lastSun.copy(U.uSun.value); if (!this.sq) { this.sq = new THREE.Mesh(fsq, this.sm); this.sq.frustumCulled = false; this.sscene.add(this.sq); this.sc = new THREE.Camera(); } const p = r.getRenderTarget(); r.setRenderTarget(this.st); r.render(this.sscene, this.sc); r.setRenderTarget(p); }
}
const FRAG = `in vec3 vW; out vec4 o;` + LAY + /* glsl */`
void L(int l,vec3 p,vec3 n,float far,out vec4 a,out vec4 m){ if((l==3||l==6)&&n.y<.9||n.y<.80) rockLay(l,p,n,far,a,m); else lay(l,p.xz,far,a,m); }
#ifdef HOLE
flat in vec4 vCv; uniform highp sampler2DArray uCvT;
#endif
void main(){ vec2 xz=vW.xz; 
#ifdef HOLE
  { vec2 u=(xz-vCv.xy+.5)/144.0; if(u.x>0.0&&u.y>0.0&&u.x<1.0&&u.y<1.0){ vec4 q=textureLod(uCvT,vec3(u,vCv.w),0.0); float y=vW.y-vCv.z; if(q.a>0.0&&y>q.r+.12&&y<q.g-.30) discard; } }
#endif
  vec3 V=uCam-vW; float D=length(V); V/=D; vec2 uvw=(xz+2048.0)/WORLD; vec4 nt=texture(uNrm,uvw); vec2 nn=(nt.xy*255.0-127.5)/127.5; vec3 n=vec3(nn.x,sqrt(max(.02,1.0-dot(nn,nn))),nn.y); float sky=nt.z; vec4 bio=texture(uBio,uvw),ax=texture(uAux,uvw); float wl=wAt(xz);
  vec4 N1=texture(uNoise,xz*.0061),N2=texture(uNoise,xz*.047); float nz=N1.g*.6+N2.b*.4; float sl=1.0-n.y, far=smoothstep(14.0,95.0,D);
  // sharpen biome borders with noise
  bio=max(bio-(.32*(.5-abs(nz-.5))),0.0); bio=pow(bio,vec4(1.6)); bio/=dot(bio,vec4(1))+1e-4;
  float W[8]; float rock=smoothstep(.17,.36,sl+(nz-.5)*.16); float wetb=smoothstep(1.3,.05,vW.y-wl)*step(-50.0,wl); float alt=smoothstep(118.0,165.0,vW.y+(nz-.5)*60.0)*(1.0-bio.w)*(1.0-bio.z);
  float snow=max(bio.x,alt)*(1.0-smoothstep(.2,.42,sl+(N2.b-.5)*.22)); float beach=smoothstep(2.4,.7,vW.y+(nz-.5)*1.4)*step(-1.0,wl)*(1.0-bio.x)*step(abs(wl),.4);
  float tree=ax.z; W[0]=(bio.y*mix(1.0,.42,tree)+bio.z*.34+bio.x*.0)*smoothstep(.18,.5,1.0-wetb*.8); W[1]=(bio.y*tree*.95+bio.z*(.45+.5*tree))*smoothstep(.25,.65,nz+.12); W[2]=(bio.y*.16+bio.z*.38)*smoothstep(.42,.68,1.0-nz)+wetb*(1.0-bio.w*.7)*.9+bio.x*wetb*.3; W[3]=0.0; W[7]=smoothstep(.09,.2,sl)*.5*(1.0-bio.w)*(1.0-rock)+wetb*.35+bio.w*smoothstep(.62,.8,N1.b)*.75*smoothstep(.02,.0,abs(sl-.01)); W[5]=bio.w*1.05+beach*1.6; W[4]=0.0; W[6]=0.0;
  for(int i=0;i<8;i++) W[i]*=1.0-rock; W[3]=rock*(1.0-bio.w); W[6]=rock*bio.w; for(int i=0;i<8;i++) W[i]*=1.0-snow*.98; W[4]=snow*1.1;
  int a0=0,a1=0,a2=0; float w0=-1.0,w1=-1.0,w2=-1.0; for(int i=0;i<8;i++){ float w=W[i]; if(w>w0){ w2=w1;a2=a1;w1=w0;a1=a0;w0=w;a0=i; } else if(w>w1){ w2=w1;a2=a1;w1=w;a1=i; } else if(w>w2){ w2=w;a2=i; } }
  // steep rock is mapped from the side
  
  vec4 A,Nm,B,Nb; L(a0,vW,n,far,A,Nm); vec4 col=A; vec2 dn=Nm.xy*2.0-1.0; float ro=Nm.z,ao=Nm.a,hh=A.a; vec3 bw=vec3(w0,max(w1,0.0),max(w2,0.0));
  if(w1>.03){ L(a1,vW,n,far,B,Nb); float ma=max(A.a+w0,B.a+w1)-.22; float x=max(A.a+w0-ma,0.0),y=max(B.a+w1-ma,0.0); float t=y/(x+y+1e-4); col=mix(A,B,t); dn=mix(dn,Nb.xy*2.0-1.0,t); ro=mix(ro,Nb.z,t); ao=mix(ao,Nb.a,t); hh=col.a; if(w2>.08){ vec4 C,Nc; lay(a2,xz,far,C,Nc); float m2=max(hh+max(w0,w1),C.a+w2)-.2; x=max(hh+max(w0,w1)-m2,0.0); y=max(C.a+w2-m2,0.0); t=y/(x+y+1e-4); col=mix(col,C,t); dn=mix(dn,Nc.xy*2.0-1.0,t); ro=mix(ro,Nc.z,t); } }
  vec3 alb=col.rgb*col.rgb*(col.rgb*.3+.7); // srgb-ish to linear
  float gw=W[0]/(w0+max(w1,0.0)+max(w2,0.0)+1e-3); vec3 gc=grassCol(xz,bio,ax.x); alb=mix(alb,gc*mix(.30+.62*hh,.60+.68*hh,far),sat(gw*1.5)*mix(.72,.9,far)); if(bio.z>.2) alb=mix(alb,alb*vec3(.72,.86,.62),bio.z*.6);
  alb*=mix(.80,1.16,N1.r)*mix(.9,1.1,N2.g); { vec4 N0=texture(uNoise,xz*.00115+.17); float gg=sat(gw); alb*=mix(vec3(1.0),mix(vec3(.80,.90,.84),vec3(1.26,1.08,.72),smoothstep(.32,.70,N0.g*.7+N1.b*.3)),gg*.75); float ts=texture(uAux,uvw+uSun.xz/max(uSun.y,.22)*6.5/WORLD).z; alb*=1.0-.55*smoothstep(70.0,190.0,D)*smoothstep(.15,.75,ts); } float dust=bio.w; alb*=mix(vec3(1),vec3(1.06,.98,.88),dust*(N1.g-.3));
  // normals: macro + detail; keep strength far away for crisp hills
  float ds=mix(1.0,.45,far); vec3 T=normalize(vec3(n.y,-n.x,0.0)),Bt=cross(T,n); vec3 nr=normalize(n+(T*dn.x-Bt*dn.y)*ds*(a0==4?.5:1.0));
  // cliffs: ledges, stains and broken faces, read from the side
  if(rock>.2&&D>8.0){ float wx=smoothstep(.36,.64,abs(n.x)/(abs(n.x)+abs(n.z)+1e-4)); vec4 r1=mix(texture(uNoise,vW.xy*vec2(.0105,.0150)),texture(uNoise,vW.zy*vec2(.0105,.0150)+.37),wx),r2=mix(texture(uNoise,vW.xy*vec2(.047,.0110)+.4),texture(uNoise,vW.zy*vec2(.047,.0110)+.1),wx); float st=texture(uNoise,vec2(vW.y*.0190+N1.g*.12,.31)).g; float hgt=r1.g*3.4+r1.b*1.5+st*2.6+r2.g*.9; vec3 dx=dFdx(vW),dy=dFdy(vW); vec3 c1=cross(dy,n),c2=cross(n,dx); float det=dot(dx,c1); vec3 g=sign(det)*(dFdx(hgt)*c1+dFdy(hgt)*c2); float kk=rock*smoothstep(8.0,40.0,D)*smoothstep(2600.0,900.0,D); vec3 np=normalize(max(abs(det),1e-6)*n-g*.75); nr=normalize(mix(nr,normalize(nr+np-n),kk)); alb*=mix(1.0,mix(.58,1.30,sat(r1.g*.55+st*.55-.05))*mix(.76,1.10,r2.b),kk*.9); ao*=mix(1.0,.70+.30*smoothstep(.2,.6,r1.b),kk); }
  float ripple=0.0; if(W[5]>.35&&D<70.0){ vec2 wd=normalize(vec2(1.0,.35)+ (N1.rg-.5)*1.3); float ph=dot(xz,wd)*7.5+N2.r*7.0+N1.b*22.0; float fwp=fwidth(ph); float rp=sin(ph),k=smoothstep(70.0,18.0,D)*W[5]*(1.0-wetb)*smoothstep(.2,.06,sl)*smoothstep(.25,.6,N2.g+.2)*smoothstep(1.7,.5,fwp); nr=normalize(nr-vec3(wd.x,0,wd.y)*cos(ph)*.24*k); ripple=rp*k; alb*=1.0+rp*.07*k; }
  float trD=0.0,bl=0.0; if(D<48.0){ vec4 t=trailAt(xz); if(t.x+t.y>.003){ float e=.09; vec2 g=vec2(trailAt(xz+vec2(e,0)).x-t.x,trailAt(xz+vec2(0,e)).x-t.x); float soft=max(W[4]*1.3,max(W[5],W[2]*.5+wetb*.4)); nr=normalize(nr+vec3(g.x,0,g.y)*4.5*soft); trD=t.x*soft; bl=t.y; ao*=1.0-trD*.45; alb*=1.0-trD*(W[4]>.4?.14:.25); } }
  float wet=max(wetb,uWet*(1.0-bio.x)*(1.0-bio.w)*.8); alb*=mix(1.0,.46,wet*(1.0-snow)); ro=mix(ro,.24,wet*(1.0-snow)*.8); 
  if(wl>vW.y){ float dp=wl-vW.y; vec2 cp=xz*.32; float c1=texture(uNoise,cp+uTime*.018).g,c2=texture(uNoise,cp*1.31-uTime*.021+.4).g; float ca=pow(max(0.0,1.0-abs(c1-c2)*2.6),7.0); alb*=1.0+ca*1.7*exp(-dp*.55)*smoothstep(0.0,.4,dp); }
  float f0=.035; float tr=0.0; if(a0==4&&snow>.4){ vec2 g=floor(xz*46.0); float r=hash12(g); vec3 gn=normalize(vec3(hash12(g+3.1)-.5,.8,hash12(g+7.7)-.5)); float gl=pow(sat(dot(reflect(-V,gn),uSun)),90.0)*step(.72,r)*smoothstep(26.0,5.0,D); alb+=gl*3.5; ro=.62; }
  if(W[5]>.4) alb=mix(alb,vec3(dot(alb,vec3(.333)))*vec3(1.16,1.0,.80),.45*sat(W[5]))*1.08; if(W[5]>.5){ vec2 g=floor(xz*90.0); alb+=step(.9965,hash12(g))*smoothstep(14.0,3.0,D)*.35*uSun.y; }
  if(bl>.01){ float b=sat(bl*1.5-(1.0-hh)*.35); vec3 bc=mix(vec3(.105,.0050,.0016),vec3(.034,.0030,.0012),sat(bl)); alb=mix(alb,bc,b*.95); ro=mix(ro,.36,b); f0=mix(f0,.028,b); }
  Mat m; m.alb=alb; m.n=nr; m.rough=clamp(ro,.05,1.0); m.ao=ao*sky*mix(1.0,.72,tree*(1.0-far*.4)); m.trans=0.0; m.f0=f0; m.sheen=0.0; float sh=shadowAt(vW,n); vec3 c=shade(m,vW,V,sh); if(snow>.3) c+=alb*uSunC*.045*snow*sh; o=vec4(fogged(c,vW),1.0); }
`;
