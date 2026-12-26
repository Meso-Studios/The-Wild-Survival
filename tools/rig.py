# Auto-rig: finds feet, traces legs through a solid voxel body, places joints, then binds skin by distance inside the body.
import numpy as np, json, struct, sys, os, cv2
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
sys.path.insert(0,os.path.dirname(__file__)); from species_src import SRC
from rig_fix import FIX
RAW='/home/claude/raw/mint/'; OUT='/home/claude/build/rig/'
def load(slug):
    b=open(RAW+slug+'.glb','rb').read(); jl=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+jl]); o=20+jl+8
    def acc(i):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; ct={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1',5122:'<i2',5120:'i1'}[a['componentType']]; n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        q=o+bv.get('byteOffset',0)+a.get('byteOffset',0); st=bv.get('byteStride',0); d=np.dtype(ct)
        if st and st!=d.itemsize*n: r=np.lib.stride_tricks.as_strided(np.frombuffer(b[q:q+st*a['count']],'u1'),(a['count'],d.itemsize*n),(st,1)).copy().view(d)
        else: r=np.frombuffer(b[q:q+a['count']*n*d.itemsize],d)
        r=r.reshape(-1,n)
        if a.get('normalized'): r=r.astype('f4')/np.iinfo(d).max
        return r
    P=[];N=[];T=[];I=[];b0=0
    def mat(n):
        if 'matrix' in n: return np.array(n['matrix']).reshape(4,4).T
        M=np.eye(4); s=np.array(n.get('scale',[1,1,1])); x,y,z,w=n.get('rotation',[0,0,0,1]); R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); M[:3,:3]=R*s; M[:3,3]=n.get('translation',[0,0,0]); return M
    def walk(i,M):
        nonlocal b0; n=j['nodes'][i]; M=M@mat(n)
        if 'mesh' in n:
            for p in j['meshes'][n['mesh']]['primitives']:
                q=acc(p['attributes']['POSITION']).astype('f8'); P.append(q@M[:3,:3].T+M[:3,3]); N.append(acc(p['attributes']['NORMAL'])@np.linalg.inv(M[:3,:3])); T.append(acc(p['attributes']['TEXCOORD_0']).astype('f8')); I.append(acc(p['indices']).reshape(-1,3).astype('i8')+b0); b0+=len(q)
        for c in n.get('children',[]): walk(c,M)
    for r in j['scenes'][j.get('scene',0)]['nodes']: walk(r,np.eye(4))
    imgs={}
    def tex(t):
        if t is None: return None
        tx=j['textures'][t['index']]; s=tx.get('source',None)
        for e in tx.get('extensions',{}).values(): s=e.get('source',s)
        im=j['images'][s]; bv=j['bufferViews'][im['bufferView']]; q=o+bv.get('byteOffset',0); return cv2.imdecode(np.frombuffer(b[q:q+bv['byteLength']],'u1'),-1)
    m=j['materials'][0]; pm=m['pbrMetallicRoughness']; 
    return np.vstack(P),np.vstack(N),np.vstack(T),np.vstack(I),dict(col=tex(pm.get('baseColorTexture')),nrm=tex(m.get('normalTexture')),orm=tex(pm.get('metallicRoughnessTexture'))),(j.get('extensionsUsed'),m)
def rotY(P,a): c,s=np.cos(a),np.sin(a); return np.column_stack([P[:,0]*c+P[:,2]*s,P[:,1],-P[:,0]*s+P[:,2]*c])
R=150
def voxel(P,I):
    mn=P.min(0); mx=P.max(0); h=(mx-mn).max()/R; dim=np.ceil((mx-mn)/h).astype(int)+5; A,B,C=P[I[:,0]],P[I[:,1]],P[I[:,2]]
    e=np.maximum(np.linalg.norm(B-A,axis=1),np.maximum(np.linalg.norm(C-A,axis=1),np.linalg.norm(C-B,axis=1))); k=np.clip(np.ceil(e/h*1.6),1,60).astype(int); occ=np.zeros(dim,bool)
    for n in np.unique(k):
        m=k==n; g=[(i/n,j/n) for i in range(n+1) for j in range(n+1-i)]; u=np.array(g); Q=A[m][:,None]*(1-u.sum(1))[None,:,None]+B[m][:,None]*u[None,:,0,None]+C[m][:,None]*u[None,:,1,None]; q=((Q.reshape(-1,3)-mn)/h+2).astype(int); occ[q[:,0],q[:,1],q[:,2]]=True
    ext,_=ndi.label(~occ); solid=ext!=ext[0,0,0]; return solid,mn-2*h,h
FAM={ # wrist frac, hock frac of leg merge height ; foot length style
 'canid':(.36,.40),'felid':(.30,.33),'ursid':(.16,.16),'cervid':(.47,.50),'bovid':(.40,.46),'caprid':(.44,.48),'antelope':(.47,.51),'suid':(.38,.42),'equid':(.46,.52),'camel':(.42,.44),'giraffid':(.46,.47),'elephant':(.24,.24),'rhino':(.30,.32),'tapir':(.32,.36),'hyaenid':(.36,.40),'mustelid':(.22,.22),'reptile':(.3,.3),'ape':(.3,.16),'anteater':(.2,.2),'rodent':(.2,.2),'leporid':(.2,.12)}
def legs(solid,org,h,H,fix):
    # slices from the ground up
    ny=solid.shape[1]; lay0=max(2,int((H*.035)/h)+2); tracks=[]
    lab=None; paths=[]
    def comps(y):
        L,n=ndi.label(solid[:,y,:],structure=np.ones((3,3))); out=[]
        for i in range(1,n+1):
            p=np.argwhere(L==i)
            if len(p)>=3: out.append((p.mean(0),len(p),i))
        return L,out
    L,c=comps(lay0); c=sorted(c,key=lambda t:-t[1]); c=[t for t in c if t[1]>=max(4,c[0][1]*.12)]
    P=[dict(pts=[(lay0,*t[0],t[1])],id=t[2],alive=True) for t in c]
    for y in range(lay0+1,int(ny*.75)):
        L2,c2=comps(y); used={}
        for p in P:
            if not p['alive']: continue
            m=L==p['id']; ov=np.bincount(L2[m],minlength=L2.max()+1); ov[0]=0
            if ov.max()==0: p['alive']=False; continue
            k=int(ov.argmax()); q=np.argwhere(L2==k); area=len(q); base=np.median([t[3] for t in p['pts']][-12:])
            used.setdefault(k,[]).append((p,q,area,base))
        for k,l in used.items():
            for p,q,area,base in l:
                if len(l)>1 or area>max(base*2.1,p['pts'][0][3]*2.6): p['alive']=False; p['merge']=y; continue
                p['pts'].append((y,*q.mean(0),area)); p['id']=k
        L=L2
        if not any(p['alive'] for p in P): break
    return P
def wpt(org,h,i,y,k): return np.array([org[0]+(i+.5)*h,org[1]+(y+.5)*h,org[2]+(k+.5)*h])
def process(sid,dbg=True):
    slug,fam=SRC[sid]; P,N,T,I,tx,mt=load(slug); fx=FIX.get(sid,{})
    P=P-np.array([0,P[:,1].min(),0]); yaw=np.radians(fx.get('yaw',0)); P=rotY(P,yaw); N=rotY(N,yaw)
    if 'manual' in fx:
        cx=0 if sid=='black_caiman' else None
        if cx is None: m=np.abs(P[:,2]-np.median(P[:,2]))<.25; P=P-np.array([np.median(P[m,0]),0,0])
        J={k:np.array(v,float) for k,v in fx['manual'].items()}
        if 'tilt' in fx:
            c_,s_=np.cos(fx['tilt']),np.sin(fx['tilt']); rx=lambda q: np.column_stack([q[:,0],q[:,1]*c_-q[:,2]*s_,q[:,1]*s_+q[:,2]*c_]); P=rx(P); N=rx(N); oy=np.percentile(P[:,1],.05); P[:,1]-=oy
            for k in J: J[k][1]-=oy
        s,org,h=voxel(P,I); meta=dict(sid=sid,fam=fam,H=float(P[:,1].max()),L=float(P[:,2].max()-P[:,2].min()),mf=.2,mh=.2,zf=.4,zh=-.2)
        np.savez(OUT+sid+'.npz',P=P,N=N,T=T,I=I,solid=s,org=org,h=h); json.dump(dict(J={k:[round(float(x),4) for x in v] for k,v in J.items()},meta=meta),open(OUT+sid+'.json','w'))
        if dbg: debug(sid,P,I,T,tx,J)
        return J,meta
    for it in range(2):
        s,org,h=voxel(P,I); H=P[:,1].max(); H=fx.get('H',H) if 'H' in fx else H; tr=legs(s,org,h,H*fx.get('hf',1),fx); tr=[t for t in tr if len(t['pts'])>=4]
        ft=np.array([[org[0]+(t['pts'][0][1]+.5)*h,org[2]+(t['pts'][0][2]+.5)*h,len(t['pts']),t['pts'][0][3]] for t in tr])
        sel=np.argsort(-(ft[:,2]*np.sqrt(ft[:,3])))[:4] if 'feet' not in fx else None
        F=ft[sel]; zmid=np.median(P[:,2]) if 'zmid' not in fx else fx['zmid']; o=np.argsort(F[:,1]); hind=sel[o[:2]]; front=sel[o[2:]]
        if it==0 and 'noyaw' not in fx:
            d=ft[front,:2].mean(0)-ft[hind,:2].mean(0); a=-np.arctan2(d[0],d[1]); 
            if abs(a)>np.radians(1.5): P=rotY(P,a); N=rotY(N,a)
            cx=(ft[front,0].mean()+ft[hind,0].mean())/2
    ctr=np.array([(ft[front,0].mean()+ft[hind,0].mean())/2,0,(ft[front,1].mean()+ft[hind,1].mean())/2]); P=P-ctr; org=org-ctr; ft[:,:2]-=ctr[[0,2]]
    if 'px' in fx:
        amin=P[:,2].min(); ext=max(P[:,2].max()-amin,P[:,1].max()); kk=580/ext; q=lambda u: (((u[0]%620)-20)/kk+amin,(600-(u[1]%620))/kk); X=fx['px']; fx=dict(fx)
        def snapx(z,y,r=.055,side=0,hx=0):
            m=(np.hypot(P[:,2]-z,P[:,1]-y)<r*ext)
            if side: m&=((P[:,0]-hx)*side>0)
            return float(np.median(P[m,0])) if m.sum()>2 else 0.
        nz=q(X['nose']); fx['nose']=nz; fx['noseX']=snapx(*nz,.03); fx['head']=q(X['head']); fx['jaw']=q(X['jaw']); fx['chin']=q(X['chin'])
        fx['tail']=[(*q(t),snapx(*q(t),.035) if i else 0) for i,t in enumerate(X['tail'])]
        if X['ear']: b=q(X['ear'][:2]); t=q(X['ear'][2:]); fx['ear']=(*b,*t); fx['earPX']=t
        for k_ in ('neckb','neckm'):
            if k_ in X: fx[k_]=q(X[k_])
        if 'trunk' in X: fx['trunk']=[(*q(t),0) for t in X['trunk']]
    lr=lambda a: (a[0],a[1]) if ft[a[0],0]>ft[a[1],0] else (a[1],a[0])   # left = +x when facing +z
    fl,fr=lr(front); hl,hr=lr(hind); wf,hf=FAM[fam]; J={}
    path=lambda i: np.array([wpt(org,h,a,y,b) for y,a,b,_ in tr[i]['pts']])
    Pf=[path(fl),path(fr)]; Ph=[path(hl),path(hr)]
    mf=np.mean([p[-1,1] for p in Pf]); mh=np.mean([p[-1,1] for p in Ph]); 
    at=lambda p,y: np.array([np.interp(y,p[:,1],p[:,0]),y,np.interp(y,p[:,1],p[:,2])]) if y<=p[-1,1] else p[-1]+np.array([0,y-p[-1,1],0])
    zf=np.mean([p[len(p)//2,2] for p in Pf]); zh=np.mean([p[len(p)//2,2] for p in Ph])
    # torso profile along z on the mid plane
    cxs=s[max(0,int((0-org[0])/h)-1):int((0-org[0])/h)+2].any(0) # y,z
    def prof(z):
        k=int(np.clip((z-org[2])/h,0,s.shape[2]-1)); col=np.argwhere(cxs[:,k])[:,0]
        if len(col)==0: return None
        # biggest run
        r=np.split(col,np.where(np.diff(col)>1)[0]+1); r=max(r,key=len); return org[1]+r[0]*h,org[1]+(r[-1]+1)*h
    meta=dict(sid=sid,fam=fam,H=float(P[:,1].max()),L=float(P[:,2].max()-P[:,2].min()),mf=float(mf),mh=float(mh),zf=float(zf),zh=float(zh))
    pf=prof(zf) or (mf,meta['H']*.8); ph=prof(zh+(zf-zh)*.12) or (mh,meta['H']*.8)
    g=lambda k,d: fx.get(k,d)
    el=g('elbow',mf*1.02); wr=g('wrist',mf*wf); hk=g('hock',mh*hf); kn=g('knee',mh*1.04)
    topF,topH=g('topF',pf[1]),g('topH',ph[1])
    for sd,p,q in (('L',Pf[0],Ph[0]),('R',Pf[1],Ph[1])):
        J['paw'+sd]=at(p,p[0,1]); J['paw'+sd][1]=min(p[0,1],.03*meta['H']); J['wrist'+sd]=at(p,wr); J['elbow'+sd]=at(p,min(el,p[-1,1])); J['elbow'+sd][1]=el; J['elbow'+sd][2]=g('elbowZ',J['elbow'+sd][2])
        sx=J['elbow'+sd][0]*g('shIn',.86); shY=el+(topF-el)*g('shH',.34); J['shoulder'+sd]=np.array([sx,shY,g('shZ',J['elbow'+sd][2]+(topF-el)*.22)]); J['scap'+sd]=np.array([sx*.62,el+(topF-el)*.86,J['elbow'+sd][2]-(topF-el)*.05])
        J['foot'+sd]=at(q,q[0,1]); J['foot'+sd][1]=min(q[0,1],.03*meta['H']); J['hock'+sd]=at(q,hk); J['knee'+sd]=at(q,min(kn,q[-1,1])); J['knee'+sd][1]=kn
        J['knee'+sd][2]=g('kneeZ',J['knee'+sd][2]+(topH-mh)*.10); J['hip'+sd]=np.array([J['knee'+sd][0]*.72,g('hipY',mh+(topH-mh)*.62),g('hipZ',zh-(topH-mh)*.02)])
    # toe tips: front of the foot at ground
    for nm,pp in (('paw',Pf),('foot',Ph)):
        for sd,p in zip('LR',pp):
            c=J[nm+sd]; m=(P[:,1]<.05*meta['H'])&(np.hypot(P[:,0]-c[0],P[:,2]-c[2])<.16*meta['H']); tz=np.percentile(P[m,2],96) if m.sum()>4 else c[2]+.05; J[nm+'Tip'+sd]=np.array([c[0],0.0,tz])
    sp=lambda z,fr_: (lambda q: q[0]+(q[1]-q[0])*fr_)(prof(z) or (mf,topF))
    hz=J['hipL'][2]; D=zf-hz; J['pelvis']=np.array([0,g('pelvisY',mh+(topH-mh)*.74),hz-.02*D]); J['chest']=np.array([0,g('chestY',el+(topF-el)*.66),zf-.02*D]); 
    for k,t in (('spine1',.30),('spine2',.62)): z=J['pelvis'][2]+(J['chest'][2]-J['pelvis'][2])*t; J[k]=np.array([0,(J['pelvis'][1]*(1-t)+J['chest'][1]*t)+.02*meta['H'],z])
    # head: manual where given, else guess from the front-most mid point
    front_=P[:,2]>zf+.05*D
    if 'nose' in fx: nose=np.array([fx.get('noseX',0),fx['nose'][1],fx['nose'][0]])
    else: k=np.argmax(P[:,2]*front_-(1-front_)*9); nose=P[k].copy()
    J['nose']=nose
    if 'head' in fx: J['head']=np.array([fx.get('headX',nose[0]*.35),fx['head'][1],fx['head'][0]])
    else: J['head']=np.array([nose[0]*.4,nose[1]+.10*meta['H'],nose[2]-.24*D])
    nb=fx.get('neckb'); J['neck1']=np.array([0,nb[1],nb[0]]) if nb else np.array([0,el+(topF-el)*.72,zf+.14*D])
    J['neck2']=np.array([fx['neckm'][2] if 'neckm' in fx and len(fx['neckm'])>2 else J['head'][0]*.4,fx['neckm'][1],fx['neckm'][0]]) if 'neckm' in fx else (J['neck1']+J['head'])/2+np.array([0,.0,0])
    if 'jaw' in fx: J['jaw']=np.array([J['head'][0]*.6+nose[0]*.4,fx['jaw'][1],fx['jaw'][0]])
    else: v=J['nose']-J['head']; J['jaw']=J['head']+v*.28+np.array([0,-.22*np.linalg.norm(v),0])
    J['chin']=np.array([nose[0],fx['chin'][1],fx['chin'][0]]) if 'chin' in fx else J['jaw']+(J['nose']-J['jaw'])*.86+np.array([0,-.06*np.linalg.norm(J['nose']-J['head']),0])
    # ears by hand, or guess
    e=fx.get('ear'); vl=np.linalg.norm(J['nose']-J['head'])
    ex=fx.get('earX',.42*vl)
    for sd,sg in (('L',1),('R',-1)):
        if e: J['ear'+sd]=np.array([J['head'][0]+sg*ex*.7,e[1],e[0]]); J['earTip'+sd]=np.array([J['head'][0]+sg*(e[4] if len(e)>4 else ex*1.15),e[3],e[2]])
        else: J['ear'+sd]=J['head']+np.array([sg*ex*.7,.16*vl,.0]); J['earTip'+sd]=J['ear'+sd]+np.array([sg*.12*vl,.42*vl,-.06*vl])
    if 'earPX' in fx:
        z,y=fx['earPX']; hx=J['head'][0]*.5+nose[0]*.5
        for sd,sg in (('L',1),('R',-1)): x=snapx(z,y,.05,sg,hx); J['earTip'+sd][0]=x if x else J['earTip'+sd][0]; J['ear'+sd][0]=hx+(J['earTip'+sd][0]-hx)*.75
    # tail: path through solid from pelvis back
    tb=fx.get('tail')
    if tb: tp=[np.array([t[2] if len(t)>2 else 0,t[1],t[0]]) for t in tb]
    else:
        k=np.argmin(P[:,2]+(P[:,1]<.02*meta['H'])*9); tip=P[k].copy(); b=np.array([0,g('tailY',mh+(topH-mh)*.86),hz-.20*(topH-mh)]); tp=[b,b*.6+tip*.4+np.array([0,.02,0]),tip]
    d=np.cumsum([0]+[np.linalg.norm(tp[i+1]-tp[i]) for i in range(len(tp)-1)]); nt=4
    for i in range(nt+1): u=d[-1]*i/nt; J['tail%d'%i]=np.array([np.interp(u,d,[q[c] for q in tp]) for c in range(3)])
    if 'trunk' in fx:
        tp=[np.array([t[2] if len(t)>2 else 0,t[1],t[0]]) for t in fx['trunk']]; d=np.cumsum([0]+[np.linalg.norm(tp[i+1]-tp[i]) for i in range(len(tp)-1)])
        for i in range(5): u=d[-1]*i/4; J['trunk%d'%i]=np.array([np.interp(u,d,[q[c] for q in tp]) for c in range(3)])
    for k,v in fx.get('J',{}).items(): J[k]=np.array(v,float)
    np.savez(OUT+sid+'.npz',P=P,N=N,T=T,I=I,solid=s,org=org,h=h,J=np.array([0])); json.dump(dict(J={k:[round(float(x),4) for x in v] for k,v in J.items()},meta=meta),open(OUT+sid+'.json','w'))
    if dbg: debug(sid,P,I,T,tx,J)
    return J,meta
BONES=[('pelvis','spine1'),('spine1','spine2'),('spine2','chest'),('chest','neck1'),('neck1','neck2'),('neck2','head'),('head','nose'),('jaw','chin'),('tail0','tail1'),('tail1','tail2'),('tail2','tail3'),('tail3','tail4')]+[(a+s,b+s) for s in 'LR' for a,b in (('scap','shoulder'),('shoulder','elbow'),('elbow','wrist'),('wrist','paw'),('paw','pawTip'),('hip','knee'),('knee','hock'),('hock','foot'),('foot','footTip'),('ear','earTip'))]+[('trunk%d'%i,'trunk%d'%(i+1)) for i in range(4)]
def debug(sid,P,I,T,tx,J,S=620):
    col=tx['col'][...,:3]; hh,ww=col.shape[:2]; A,B,C=[P[I[:,k]] for k in range(3)]; rng=np.random.default_rng(0); n=5; W=[];U=[]
    ta,tb_,tc=[T[I[:,k]] for k in range(3)]; nn=np.cross(B-A,C-A); nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9; NN=[]
    for _ in range(14): r=rng.random((len(I),2)); m=r.sum(1)>1; r[m]=1-r[m]; W.append(A+(B-A)*r[:,:1]+(C-A)*r[:,1:]); U.append(ta+(tb_-ta)*r[:,:1]+(tc-ta)*r[:,1:]); NN.append(nn)
    W=np.vstack(W); U=np.vstack(U)%1; NN=np.vstack(NN); c=col[(U[:,1]*hh).astype(int)%hh,(U[:,0]*ww).astype(int)%ww].astype('f4'); lo=np.array([P[:,2].min(),0]); ext=max(P[:,2].max()-P[:,2].min(),P[:,1].max()); 
    def view(ax,ay,az,sg,flip,name):
        im=np.full((S,S,3),120,'uint8'); amin=P[:,ax].min(); e2=max(P[:,ax].max()-amin,P[:,1].max()); e2=ext if ax==2 else e2; k=(S-40)/ext
        X=lambda q: ((q-amin)*k+20); Y=lambda q: S-20-q*k; o=np.argsort(W[:,az]*sg); xs=X(W[o,ax]).astype(int).clip(0,S-2); ys=Y(W[o,1]).astype(int).clip(0,S-2); sh=np.clip(.55+.45*NN[o,1]+.0,.3,1.15)[:,None]; v=np.clip(c[o]*sh,0,255).astype('uint8')
        for dx in (0,1):
            for dy in (0,1): im[ys+dy,xs+dx]=v
        im=(im*.72+30).astype('uint8')
        for gx in np.arange(np.ceil(amin*10)/10,amin+ext,.1): cv2.line(im,(int(X(gx)),0),(int(X(gx)),S),(90,90,90) if abs(gx*2-round(gx*2))>.01 else (40,40,200),1); cv2.putText(im,f'{gx:.1f}',(int(X(gx))+1,S-4),0,.32,(255,255,255),1)
        for gy in np.arange(0,ext,.1): cv2.line(im,(0,int(Y(gy))),(S,int(Y(gy))),(90,90,90) if abs(gy*2-round(gy*2))>.01 else (40,40,200),1); cv2.putText(im,f'{gy:.1f}',(1,int(Y(gy))-1),0,.32,(255,255,255),1)
        for a,b in BONES:
            if a in J and b in J: cv2.line(im,(int(X(J[a][ax])),int(Y(J[a][1]))),(int(X(J[b][ax])),int(Y(J[b][1]))),(0,255,255) if a[-1]!='R' else (255,200,0),2,cv2.LINE_AA); cv2.circle(im,(int(X(J[a][ax])),int(Y(J[a][1]))),3,(0,0,255),-1)
        cv2.putText(im,name,(8,16),0,.5,(255,255,255),1); return im
    cv2.imwrite(OUT+sid+'_dbg.jpg',np.hstack([view(2,1,0,1,False,sid+' side'),view(0,1,2,1,False,'front')]))
if __name__=='__main__':
    ids=sys.argv[1:] or list(SRC)
    for s_ in ids:
        try: J,m=process(s_); print(s_,{k:(round(v,2) if isinstance(v,float) else v) for k,v in m.items() if k not in('sid',)})
        except Exception as e: print('FAIL',s_,repr(e)[:200])
