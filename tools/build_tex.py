# Makes the texture layers: ground set + plant/rock set. Sources: Poly Haven (CC0), EZ-Tree (MIT), and drawn here.
import cv2, numpy as np, os, json, struct, io, sys
R='/home/claude/raw/'; EZ='/home/claude/game/node_modules/@dgreenheck/ez-tree/src/lib/assets/'; O='/home/claude/build/tex/'
S=1024; rng=np.random.default_rng(3)
rd=lambda p,f=cv2.IMREAD_COLOR: cv2.imread(p,f)
def fit(im,s=S): return cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA)
def lum(im): return cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype('float32')/255
def nrm(h,k):
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; l=1/np.sqrt(gx*gx+gy*gy+1); return -gx*l*.5+.5, gy*l*.5+.5
def save(n,rgb,a,nx,ny,rough,ao):
    f=lambda x:np.clip(np.broadcast_to(x,(S,S)).astype('float32')*255,0,255).astype('uint8')
    cv2.imwrite(O+n+'_a.png',np.dstack([rgb,f(a)])); cv2.imwrite(O+n+'_n.png',np.dstack([f(ao),f(rough),f(ny),f(nx)][1:3][::-1]+[f(nx),f(ao)]) if False else np.dstack([f(rough),f(ny),f(nx),f(ao)]))
def grade(im,mul=(1,1,1),sat=1,gam=1,gain=1):
    x=(im.astype('float32')/255)**gam; g=x.mean(2,keepdims=True); x=g+(x-g)*sat; x=x*np.array(mul[::-1],'float32')*gain; return np.clip(x*255,0,255).astype('uint8')
def heightof(im,nim):
    # integrate normals (FFT) then add a bit of brightness
    n=nim.astype('float32')/255*2-1; gx=-n[...,2]; gy=n[...,1]
    fx=np.fft.fftfreq(S)[None,:]; fy=np.fft.fftfreq(S)[:,None]; d=(fx*fx+fy*fy)*4*np.pi**2; d[0,0]=1
    Z=(-1j*2*np.pi*fx*np.fft.fft2(gx)-1j*2*np.pi*fy*np.fft.fft2(gy))/d; Z[0,0]=0; z=np.real(np.fft.ifft2(Z)); z-=cv2.GaussianBlur(z.astype('float32'),(0,0),60)
    z=(z-z.mean())/(z.std()*4)+.5; return np.clip(z*.8+lum(im)*.2,0,1)
def ground(n,src,**g):
    a=fit(rd(R+f'textures_{src}.jpg')); nm=fit(rd(R+f'textures_{src}_n.jpg')); r=fit(rd(R+f'textures_{src}_r.jpg')) if os.path.exists(R+f'textures_{src}_r.jpg') else None
    h=heightof(a,nm); a=grade(a,**g); N=nm.astype('float32')/255
    ao=np.clip(.55+h*.75,0,1); save(n,a,h,N[...,2],N[...,1],lum(r) if r is not None else .85,ao)
def tnoise(s,o=5,seed=0):
    r=np.random.default_rng(seed); z=np.zeros((S,S),'float32'); a=1; t=0
    for i in range(o):
        k=s*2**i; g=r.random((k,k)).astype('float32'); g=np.pad(g,2,mode='wrap'); b=cv2.resize(g,None,fx=S/k,fy=S/k,interpolation=cv2.INTER_CUBIC); m=int(2*S/k); z+=a*b[m:m+S,m:m+S]; t+=a; a*=.5
    return z/t
G=['grass','forest','soil','cliff','snow','sand','sandstone','gravel']
ground('g0','grass',mul=(.78,.98,.55),sat=1.05,gain=.95)
ground('g1','forest',mul=(.92,.92,.86),sat=.72,gain=.9)
ground('g2','soil',mul=(1,.93,.82),sat=.9,gain=.85)
ground('g3','cliff',mul=(.98,1.0,1.03),sat=.34,gain=1.08)
h=tnoise(5,6,1)*.6+tnoise(40,4,2)*.4; h=(h-h.min())/(h.max()-h.min()); nx,ny=nrm(h,9); sp=(rng.random((S,S))>.996).astype('float32')
base=np.array([250,244,238],'float32')*(0.90+.10*h[...,None]); save('g4',np.clip(base,0,255).astype('uint8'),h,nx,ny,.62-.45*sp,.85+.15*h)
s=fit(rd(R+'textures_sand.jpg')); hp=lum(s); hp=hp-cv2.GaussianBlur(hp,(0,0),24)+.5; gr=rng.normal(0,.035,(S,S)).astype('float32'); L=np.clip(hp*1.0+gr+.1,0,1)
col=np.array([118,170,214],'float32')*(0.62+.62*L[...,None]); nm=fit(rd(R+'textures_sand_n.jpg')).astype('float32')/255
save('g5',np.clip(col,0,255).astype('uint8'),np.clip(hp,0,1),(nm[...,2]-.5)*.6+.5,(nm[...,1]-.5)*.6+.5,.9,.95)
ground('g6','sandstone',mul=(1.05,.98,.9),sat=.82,gain=1.12)
ground('g7','rock',mul=(1,1,1),sat=.6,gain=.92)
# ---------- plants and props ----------
import subprocess
def glbtex(f):
    b=open(R+f,'rb').read(); jl=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+jl]); o=20+jl+8; out=[]
    for m in j['materials']:
        def t(x):
            if x is None: return None
            tx=j['textures'][x['index']]; i=j['images'][tx.get('source',tx.get('extensions',{}).get('EXT_texture_webp',{}).get('source'))]; bv=j['bufferViews'][i['bufferView']]; q=o+bv.get('byteOffset',0); return cv2.imdecode(np.frombuffer(b[q:q+bv['byteLength']],'uint8'),-1)
        p=m['pbrMetallicRoughness']; out.append((m['name'],t(p.get('baseColorTexture')),t(m.get('normalTexture')),t(p.get('metallicRoughnessTexture'))))
    return out
def prop(n,f,i=0,black=False,**g):
    nm,a,nn,r=glbtex(f)[i]; a=fit(a)
    if black: m=a[...,:3].max(2).astype('float32'); a=np.dstack([a[...,:3],np.clip((m-14)*14,0,255).astype('uint8')])
    a=a; al=a[...,3]/255. if a.shape[2]==4 else 1.; c=a[...,:3]
    if a.shape[2]==4: c=bleed(c,a[...,3])
    N=fit(nn)[...,:3].astype('float32')/255 if nn is not None else np.full((S,S,3),.5,'float32'); rg=fit(r)[...,1]/255. if r is not None else .85
    save(n,grade(c,**g),al,N[...,2],N[...,1],rg,np.clip(lum(c)*.5+.6,0,1))
def bleed(c,a):
    c=c.astype('float32'); w=(a>90).astype('float32'); o=c*w[...,None]; W=w.copy(); acc=o.copy(); aw=w.copy()
    for s in (2,5,12,40,120): 
        b=cv2.GaussianBlur(o,(0,0),s); bw=cv2.GaussianBlur(w,(0,0),s); m=(aw<.5)&(bw>1e-3); acc[m]=b[m]/bw[m][...,None]; aw[m]=1
    acc[aw<.5]=o.sum((0,1))/max(w.sum(),1); return np.clip(acc,0,255).astype('uint8')
def bark(n,k,**g):
    a=fit(rd(EZ+f'bark/{k}_color_1k.jpg')); N=fit(rd(EZ+f'bark/{k}_normal_1k.jpg')).astype('float32')/255; r=lum(fit(rd(EZ+f'bark/{k}_roughness_1k.jpg'))); ao=lum(fit(rd(EZ+f'bark/{k}_ao_1k.jpg'))); save(n,grade(a,**g),1.,N[...,2],N[...,1],r,ao)
def leaf(n,k,**g):
    a=fit(rd(EZ+f'leaves/{k}_color.png',-1)); c=bleed(a[...,:3],a[...,3]); h=cv2.GaussianBlur(lum(c),(0,0),1.2); nx,ny=nrm(h,3); save(n,grade(c,**g),a[...,3]/255.,nx,ny,.55,1.)
a=fit(rd(R+'textures_bark.jpg')); N=fit(rd(R+'textures_bark_n.jpg')).astype('float32')/255; save('p0',grade(a,sat=.75,gain=.95),1.,N[...,2],N[...,1],.9,np.clip(lum(a)+.35,0,1))
bark('p1','pine',sat=.8,gain=.85); bark('p2','birch'); bark('p3','willow',mul=(.95,.93,.85),sat=.8)
leaf('p4','oak',mul=(.86,.92,.72),gain=.85,sat=.85)
leaf('p5','aspen',mul=(.62,1.0,.42),gain=.82,sat=.8)
leaf('p6','ash',mul=(.75,.95,.62),gain=.95,sat=.95)
leaf('p7','pine',mul=(.72,.86,.68),gain=.78,sat=.72)
prop('p8','props_ph_island_tree_01.glb',0); prop('p9','props_ph_island_tree_01.glb',1,black=True,gain=1.05); prop('p10','props_ph_island_tree_01.glb',2)
prop('p11','scans_fern_02.glb'); prop('p12','scans_rock_moss_set_01.glb'); prop('p13','scans_rock_moss_set_02.glb'); prop('p14','scans_tree_stump_01.glb'); prop('p15','scans_tree_stump_02.glb')
prop('p16','scans_dead_tree_trunk.glb'); prop('p17','props_ph_coast_land_rocks_02.glb'); prop('p18','props_ph_dry_branches_medium_01.glb'); prop('p19','props_ph_grass_medium_01.glb',black=True); prop('p20','props_ph_flower_gazania.glb',black=True)
# palm frond: rachis goes up, leaflets sweep out
SS=2048; im=np.zeros((SS,SS,4),'uint8')
def poly(p,c): cv2.fillPoly(im,[np.int32(np.array(p)*16)],(*[int(v) for v in c],255),cv2.LINE_AA,4)
for side in (-1,1):
    for i in range(74):
        t=i/73; y=SS*(.955-.9*t); L=SS*.47*np.sin(np.pi*min(1,(t*.86+.13)))**.55*(1-.35*t); an=np.radians(28+34*t+rng.normal(0,2.4)); dx,dy=side*np.cos(an),-np.sin(an); w=SS*.0085*(1-.4*t); g=rng.uniform(.75,1.15); dry=rng.random()<.07
        c=np.array([60,142,104] if not dry else [84,136,160])*g; x0=SS/2
        pts=[];pts2=[]
        for k in range(9):
            u=k/8; dr=u*u*SS*.05; px=x0+dx*L*u; py=y+dy*L*u+dr; ww=w*np.sin(np.pi*min(1,u*.9+.12))**.7; pts.append((px-dy*ww*side,py+dx*ww*side)); pts2.append((px+dy*ww*side,py-dx*ww*side))
        poly(pts+pts2[::-1],c*.86); poly(pts+[( (a[0]+b[0])/2,(a[1]+b[1])/2) for a,b in zip(pts,pts2)][::-1],c*1.12)
poly([(SS/2-11,SS),(SS/2+11,SS),(SS/2+3,SS*.05),(SS/2-3,SS*.05)],(92,150,150))
def cut(n,im,rough=.5,k=4):
    im=cv2.resize(im,(S,S),interpolation=cv2.INTER_AREA); al=im[...,3]; c=im[...,:3].astype('float32'); c=np.where(al[...,None]>0,c*255/np.maximum(al[...,None],1),0); c=np.clip(c,0,255).astype('uint8'); c=bleed(c,al); nx,ny=nrm(cv2.GaussianBlur(lum(c),(0,0),1),k); save(n,c,al/255.,nx,ny,rough,1.)
cut('p21',im)
# broad jungle leaf (split-leaf)
im=np.zeros((SS,SS,4),'uint8'); cx=SS/2; ys=np.linspace(0,1,120)
prof=lambda u: SS*.40*(np.sin(np.pi*u**.72))**.8
L=[(cx-prof(u),SS*(.93-.88*u)) for u in ys]; Rr=[(cx+prof(u),SS*(.93-.88*u)) for u in ys]; poly(L+Rr[::-1],(44,112,58))
yy,xx=np.mgrid[0:SS,0:SS].astype('float32'); d=np.abs(xx-cx)/SS; t=(SS*.93-yy)/SS; v=np.abs(((t-d*.62)*13)%1-.5); vein=np.clip(1-v*22,0,1)*(d>.004); shade=1+.22*np.cos((t-d*.62)*13*2*np.pi)-d*.25; c=im[...,:3].astype('float32')*shade[...,None]; c+=vein[...,None]*np.array([38,52,44]); mid=np.clip(1-d*170,0,1)[...,None]; c=c*(1-mid)+np.array([96,176,140])*mid; im[...,:3]=np.clip(c,0,255)
for side in (-1,1):
    for i in range(8):
        tt=.16+i*.085; x0=cx+side*SS*.10; y0=SS*(.93-tt-.062); x1=cx+side*SS*.5; y1=SS*(.93-tt-.062-.25); cv2.fillPoly(im,[np.int32([(x0,y0),(x1,y1-26),(x1,y1+26+i*3)])],(0,0,0,0),cv2.LINE_AA)
cv2.line(im,(int(cx),SS),(int(cx),int(SS*.9)),(80,150,116,255),22,cv2.LINE_AA); cut('p22',im,.35,3)
# palm bark rings
z=tnoise(6,5,9); y=np.linspace(0,1,S,dtype='float32')[:,None]; x=np.linspace(0,1,S,dtype='float32')[None]; ph=y*9+.10*np.sin(x*2*np.pi*3)+z*.35; f=ph%1; h=np.clip(f*1.3,0,1)*(1-np.clip((f-.86)*7,0,1))*.8+tnoise(64,3,4)*.35; nx,ny=nrm(h,10); c=np.array([92,118,140],'float32')*(.42+.72*h[...,None]); save('p23',np.clip(c,0,255).astype('uint8'),1.,nx,ny,.92,np.clip(h+.4,0,1))
# tall reed / savanna grass card
im=np.zeros((SS,SS,4),'uint8')
for i in range(150):
    x0=SS*(.5+rng.normal(0,.12)); hgt=SS*rng.uniform(.45,.97); lean=rng.normal(0,.2)*SS*.9; w=rng.uniform(5,11); g=rng.uniform(.7,1.2); c=np.array([72,158,150] if rng.random()<.55 else [104,170,186])*g; a=[];b=[]
    for k in range(10): u=k/9; px=x0+lean*u*u; py=SS-hgt*u+abs(lean)*.25*u**3; ww=w*(1-u)**.7; a.append((px-ww,py)); b.append((px+ww,py))
    poly(a+b[::-1],c)
cut('p24',im,.6,3)
print('done',len(os.listdir(O)))
