# Birds and bats: cleans the web model, places joints, grows real feathered wings on it, paints the feathers.
import numpy as np, json, struct, sys, os, cv2
sys.path.insert(0,os.path.dirname(__file__)); import rig
OUT='/home/claude/build/rig/'; TO='/home/claude/build/atex/'
BN=['pelvis','spine1','spine2','chest','neck1','neck2','head','jaw','tail','nk3','nk4','x11','foldL','armL','foreL','handL','tipL','foldR','armR','foreR','handR','tipR','tibiaL','x23','tarsL','toesL','tibiaR','x27','tarsR','toesR']+['x%d'%i for i in range(30,36)]
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
rgb=lambda *c:np.array(c[::-1],float)/255
# line: tail tip, tail base, pelvis, chest, neck points..., head, beak tip  as (z,y).  leg: knee, ankle, foot, toe
B={
'golden_eagle':dict(src='golden-eagle',line=[(-.82,.12),(-.34,.42),(-.05,.62),(.26,.95),(.40,1.14),(.52,1.30),(.62,1.45),(.91,1.36)],leg=[(.10,.46),(.12,.24),(.22,.06),(.44,.03)],sh=(.34,1.06),span=5.0,cs=.88,tip='slot',grade=((1.04,.98,.9),1.12,.82),
  cov=(rgb(92,66,44),rgb(150,112,70)),fl=(rgb(58,44,34),rgb(92,78,66)),ucov=(rgb(84,62,44),rgb(120,92,62)),ufl=(rgb(128,118,106),rgb(52,42,36)),bar=.35),
'snowy_owl':dict(src='snowy-owl',line=[(-.80,.02),(-.34,.36),(-.06,.60),(.22,.98),(.34,1.18),(.40,1.32),(.42,1.50),(.79,1.42)],leg=[(.16,.40),(.14,.22),(.28,.05),(.42,.03)],sh=(.28,1.12),span=5.0,cs=.98,tip='round',grade=((1,1,1),1,.86),
  cov=(rgb(236,238,240),rgb(250,250,250)),fl=(rgb(232,234,236),rgb(120,112,104)),ucov=(rgb(240,241,242),rgb(250,250,250)),ufl=(rgb(238,239,240),rgb(170,164,156)),bar=.75),
'scarlet_macaw':dict(src='scarlet-macaw',line=[(-.79,0.0),(-.26,.90),(-.10,1.12),(.12,1.40),(.22,1.52),(.34,1.64),(.46,1.74),(.70,1.56)],leg=[(.17,1.16),(.24,1.10),(.28,1.02),(.36,1.03)],sh=(.10,1.46),span=3.5,cs=.60,tip='mid',grade=((1,.96,.92),1.05,.85),perch=1,ft=.08,
  cov=(rgb(186,22,18),rgb(222,170,30)),fl=(rgb(28,74,160),rgb(40,110,190)),ucov=(rgb(176,28,20),rgb(200,60,30)),ufl=(rgb(168,40,26),rgb(120,30,24)),bar=0,third=rgb(34,96,168)),
'flamingo':dict(src='pink-flamingo',line=[(-.50,.84),(-.32,.94),(-.10,1.06),(.22,1.16),(.40,1.20),(.405,1.34),(.32,1.46),(.27,1.60),(.33,1.76),(.51,1.56)],leg=[(-.03,.92),(-.05,.55),(-.02,.04),(.12,.02)],legR=[(-.03,.92),(-.29,.63),(.09,.46),(.13,.40)],legRx=[-.08,-.135,.065,.10],sh=(.24,1.20),span=2.1,cs=.30,tip='mid',grade=((1,.97,.95),.88,.9),
  cov=(rgb(236,128,132),rgb(244,176,172)),fl=(rgb(28,24,26),rgb(44,38,40)),ucov=(rgb(230,92,104),rgb(240,140,142)),ufl=(rgb(30,26,28),rgb(48,42,44)),bar=0),
'raven':dict(src='common-raven',line=[(-.95,.12),(-.42,.42),(-.12,.64),(.22,.94),(.33,1.10),(.42,1.25),(.50,1.38),(.95,1.35)],leg=[(.08,.42),(.12,.30),(.16,.05),(.36,.03)],sh=(.24,1.04),span=4.0,cs=.74,tip='slot',grade=((.80,.84,.95),.55,.55),
  cov=(rgb(24,25,31),rgb(44,47,60)),fl=(rgb(20,20,25),rgb(34,36,46)),ucov=(rgb(26,26,30),rgb(40,40,46)),ufl=(rgb(44,44,48),rgb(26,26,30)),bar=0),
'canada_goose':dict(src='canada-goose',line=[(-.95,.83),(-.52,.80),(-.10,.78),(.34,.84),(.49,1.04),(.53,1.22),(.55,1.40),(.56,1.56),(.64,1.70),(.95,1.62)],leg=[(.04,.42),(.04,.31),(.06,.05),(.34,.03)],sh=(.26,1.00),span=3.6,cs=.50,tip='point',grade=((1,.97,.92),.95,.86),
  cov=(rgb(112,96,78),rgb(168,152,132)),fl=(rgb(58,50,44),rgb(84,74,64)),ucov=(rgb(128,120,110),rgb(158,150,140)),ufl=(rgb(112,106,100),rgb(72,66,62)),bar=0),
'harpy_eagle':dict(src='harpy-eagle',line=[(-.80,.02),(-.28,.50),(-.02,.78),(.20,1.12),(.29,1.30),(.36,1.43),(.46,1.58),(.78,1.48)],leg=[(.08,.66),(.06,.44),(.12,.28),(.28,.22)],sh=(.20,1.28),span=3.9,cs=.92,tip='round',grade=((1,1,1),.95,.86),
  cov=(rgb(54,58,68),rgb(98,102,112)),fl=(rgb(58,60,68),rgb(40,42,50)),ucov=(rgb(214,214,214),rgb(60,60,66)),ufl=(rgb(196,196,196),rgb(50,50,56)),bar=1),
'toucan':dict(src='toucan',line=[(-.95,.03),(-.62,.40),(-.46,.62),(-.34,.98),(-.27,1.16),(-.22,1.34),(-.12,1.58),(.95,1.38)],leg=[(-.38,.46),(-.42,.34),(-.36,.18),(-.30,.16)],ft=.16,sh=(-.34,1.10),span=2.5,cs=.52,tip='mid',grade=((1,1,1),1,.8),
  cov=(rgb(20,20,22),rgb(34,34,38)),fl=(rgb(18,18,20),rgb(30,30,34)),ucov=(rgb(26,26,28),rgb(38,38,42)),ufl=(rgb(40,40,44),rgb(28,28,30)),bar=0),
'griffon_vulture':dict(src='griffon-vulture',line=[(-.95,.03),(-.48,.50),(-.22,.78),(.12,1.18),(.28,1.36),(.45,1.44),(.62,1.42),(.92,1.16)],leg=[(-.04,.56),(-.12,.30),(.02,.24),(.22,.16)],sh=(.10,1.36),span=4.9,cs=1.0,tip='slot',grade=((1.04,.98,.88),1,.80),
  cov=(rgb(158,124,86),rgb(196,164,122)),fl=(rgb(46,38,34),rgb(66,56,48)),ucov=(rgb(142,112,80),rgb(186,158,122)),ufl=(rgb(74,66,60),rgb(48,42,38)),bar=0),
'swallow':dict(src='barn-swallow',mesh=1,line=[(-.52,.02),(-.24,.36),(-.08,.58),(.14,.82),(.21,.90),(.27,.96),(.34,1.04),(.53,1.03)],leg=[(.05,.60),(.06,.56),(.08,.53),(.12,.51)],wing=[(.12,.86,.20),(.32,1.00,.26),(.52,1.14,.30),(.94,1.46,.38)],grade=((1,1,1),1.05,.8)),
'bat':dict(src='bat',mesh=1,line=[(-.42,.04),(-.24,.17),(-.12,.26),(.08,.36),(.14,.38),(.20,.40),(.27,.41),(.41,.35)],leg=[(-.14,.16),(-.16,.10),(-.18,.04),(-.15,.01)],wing=[(.08,.38,.10),(.30,.39,.10),(.47,.44,.20),(.95,.42,.02)],grade=((1,.96,.92),.9,.62)),
}
def leg_x(P,pts):
    r=[]; hz=np.array([[p[0],p[1]] for p in pts[1:]]); return hz
def seg_d(q,a,b):
    u=b-a; t=np.clip(((q-a)@u)/(u@u+1e-9),0,1); return np.linalg.norm(q-(a+t[:,None]*u),axis=1),t
def build(sid):
    S=B[sid]; P,N,T,I,tx,_=rig.load(S['src']); P=P.copy(); P[:,1]-=P[:,1].min(); P[:,0]-=(P[:,0].min()+P[:,0].max())/2; T=T%1.0; mesh='mesh' in S
    col=tx['col'][...,:3]
    if S.get('perch'):
        ct=P[I].mean(1); uv=T[I].mean(1); c=col[(uv[:,1]*2047).astype(int),(uv[:,0]*2047).astype(int)].astype(int); m=(c.min(1)>150)&(ct[:,1]>.96)&(ct[:,1]<1.14)&(ct[:,2]>.02)&(ct[:,2]<.40); m|=(ct[:,1]>1.0)&(ct[:,1]<1.115)&(np.abs(ct[:,0])>.185)&(ct[:,2]>.14)&(ct[:,2]<.36); I=I[~m]; print('perch tris cut',m.sum())
    L=[np.array([0,y,z]) for z,y in S['line']]; nk=L[4:-2]; tt,tb,pv,ch=L[:4]; hd,ns=L[-2],L[-1]
    # x of each leg read from the mesh
    def side(pts,sg):
        o=[]; 
        for z,y in pts: 
            m=(P[:,0]*sg>.015)&(np.hypot(P[:,2]-z,P[:,1]-y)<.07); o.append(np.median(P[m,0]) if m.sum()>4 else np.nan)
        o=np.array(o); g=np.nanmedian(o[1:]); o=np.where(np.isnan(o),g,o); o[0]=o[1]*.9; return [np.array([x,y,z]) for x,(z,y) in zip(o,pts)]
    lr=S.get('legR')
    if lr: # one leg is drawn up: find which side stands
        m=P[:,1]<.3; sS=1 if np.median(P[m,0])>0 else -1; LG={}; s0=sS; LG[s0]=[np.array([np.median(P[(np.hypot(P[:,2]-z,P[:,1]-y)<.05)&(P[:,0]*s0>-.02),0]),y,z]) for z,y in S['leg']]; m2=(P[:,2]>.06)&(P[:,2]<.18)&(P[:,1]>.36)&(P[:,1]<.55); x2=np.median(P[m2,0]); LG[-s0]=[np.array([x_*s0,y,z]) for x_,(z,y) in zip(S['legRx'],lr)]; LG[s0][0][0]=LG[s0][1][0]; print('stands on',s0,LG[s0][2],LG[-s0][2])
    else: LG={1:side(S['leg'],1),-1:side(S['leg'],-1)}
    th=np.arctan2(ch[1]-tb[1],ch[2]-tb[2]); f=np.array([0,np.sin(th),np.cos(th)]); u=np.array([0,np.cos(th),-np.sin(th)])
    J=dict(pelvis=pv,spine1=pv*.66+ch*.34,spine2=pv*.33+ch*.67,chest=ch,neck1=nk[0],neck2=nk[1],head=hd,nose=ns,jaw=hd+(ns-hd)*.25-u*.02,chin=hd+(ns-hd)*.9-np.array([0,.03,0]))
    for i in range(5): J['tail%d'%i]=tb+(tt-tb)*i/4
    for i,p in enumerate(nk[2:]): J['nk%d'%(3+i)]=p
    n=len(P); W=np.zeros((n,36))
    # ---- along the body line
    pl=[tt,tb]+[pv,ch]+nk+[hd,ns]; bones=[8,1,2,3,4,5]+([9,10][:len(nk)-2])+[6] if len(nk)>2 else [8,1,2,3,4,5,6]
    # segments: tail | tb-pv | pv-ch | ch-nk1 | nk1-nk2 | nk2-(nk3|head) ... | head-nose
    q=P*np.array([.55,1,1]); D=[];A=[];s0=0
    for a,b in zip(pl[:-1],pl[1:]): d,t=seg_d(q,a,b); D.append(d); A.append(s0+t*np.linalg.norm(b-a)); s0+=np.linalg.norm(b-a)
    D=np.array(D);A=np.array(A); w=np.exp(-((D-D.min(0))/.05)**2); arc=(w*A).sum(0)/w.sum(0); ed=np.cumsum([0]+[np.linalg.norm(b-a) for a,b in zip(pl[:-1],pl[1:])]); tau=.10
    for i,b in enumerate(bones): lo=sm(ed[i]-tau,ed[i]+tau,arc) if i>0 else 1; hi=1-sm(ed[i+1]-tau,ed[i+1]+tau,arc) if i<len(bones)-1 else 1; W[:,b]+=lo*hi
    W/=W.sum(1,keepdims=True)+1e-9
    # head is stiff
    # ---- legs
    s0_=sS if lr else 0
    for sg,o in ((1,22),(-1,26)):
        K,An,Ft,To=LG[sg]; J['hip'+('L' if sg>0 else 'R')]=K; J['knee'+('L' if sg>0 else 'R')]=K; J['hock'+('L' if sg>0 else 'R')]=An; J['foot'+('L' if sg>0 else 'R')]=Ft; J['footTip'+('L' if sg>0 else 'R')]=To
        r=.10 if not mesh else .03; r=.038 if lr else r; d1,t1=seg_d(P,K,An); d2,t2=seg_d(P,An,Ft); d3,t3=seg_d(P,Ft,To); dl=np.minimum(d2,d3); wl=np.maximum(sm(r*1.7,r*.9,dl)*sm(An[1]+.10,An[1]-.02,P[:,1]) if not lr else sm(r*1.8,r*.8,dl),sm(r*1.5,r*.7,d1)*sm(K[1]+.03,K[1]-.10,P[:,1])*(1 if not mesh else 0)); wl*=(P[:,0]*sg>0) if not lr else 1
        if not lr: wl*=1-sm(.3,.7,W[:,8])*(P[:,2]<K[2]-.2)
        if not lr and not mesh: back_=S.get('ft',.30); wl=np.maximum(wl,sm(An[1]+.01,An[1]-.04,P[:,1])*sm(An[2]-back_-.05,An[2]-back_+.02,P[:,2])*(P[:,0]*sg>0))
        if lr: # long bare legs: everything under the body belongs to the nearer leg
            K2,A2_,F2,T2_=LG[-sg]; mine=np.minimum(np.minimum(d1,d2),d3*.8); oth=np.minimum(np.minimum(seg_d(P,K2,A2_)[0],seg_d(P,A2_,F2)[0]),seg_d(P,F2,T2_)[0]*.8); near=(mine<oth); wl=np.where(near,sm(.90,.80,P[:,1]),0)
        e=np.stack([np.exp(-(d1/.04)**2),np.exp(-(d2/.04)**2),np.exp(-(d3/.04)**2)],1)+1e-6; e/=e.sum(1,keepdims=True); toe=sm(Ft[1]+.05,Ft[1]+.0,P[:,1]) if not lr or sg==s0_ else sm(.06,-.02,(P-Ft)@((An-Ft)/np.linalg.norm(An-Ft))); W*=(1-wl)[:,None]; W[:,o]+=wl*e[:,0]*(1-toe); W[:,o+2]+=wl*(e[:,1]+e[:,2])*(1-toe); W[:,o+3]+=wl*toe*1.0; W[:,o+2]+=wl*e[:,0]*toe*0
    W/=W.sum(1,keepdims=True)+1e-9
    if lr: # drop the drawn-up leg, give the bird a mirror copy of the standing one
        a,b=(22,26) if sS>0 else (26,22); st=W[:,a:a+4].sum(1); ra=W[:,b:b+4].sum(1); y=P[:,1]; kill=(((ra>.5)&(y<.86))|((P[:,2]>.035)&(y>.28)&(y<.60)))[I].any(1); I=I[~kill]
        src=(st>.35)&(y<.93); fc=I[src[I].all(1)]; vs,ri=np.unique(fc,return_inverse=True); ri=ri.reshape(-1,3)[:,::-1]; n0=len(P); mir=np.array([-1,1,1.]); P=np.vstack([P,P[vs]*mir]); N=np.vstack([N,N[vs]*mir]); T=np.vstack([T,T[vs]]); W2=W[vs].copy(); W2[:,[a,a+1,a+2,a+3,b,b+1,b+2,b+3]]=W2[:,[b,b+1,b+2,b+3,a,a+1,a+2,a+3]]; W=np.vstack([W,W2]); I=np.vstack([I,ri+n0]); n=len(P); print('legs mirrored',len(ri),'faces')
        for q in ('hip','knee','hock','foot','footTip'): S_,R_=('L','R') if sS>0 else ('R','L'); J[q+R_]=J[q+S_]*mir
        LG[-sS]=[q*mir for q in LG[sS]]
    # ---- lower beak
    d,t=seg_d(P,J['jaw'],J['chin']); low=(P-hd)@np.array([0,(ns-hd)[2],-(ns-hd)[1]])/np.linalg.norm(ns-hd); m=(W[:,6]>.8)*sm(.30,.5,((P-hd)@(ns-hd))/((ns-hd)@(ns-hd)))*sm(.0,-.03,low); W[:,7]=W[:,6]*m; W[:,6]*=1-m
    hw=np.percentile(np.abs(P[(np.abs((P-pv)@f)<.35)&(W[:,1:4].sum(1)>.6),0]),97)
    if mesh: hw=S['wing'][0][0]*1.25
    V=dict(P=[P],N=[N],T=[T.copy()],W=[W],B=[np.column_stack([np.zeros(n),np.zeros(n),np.clip(.80+.2*N[:,1],.5,1)])]); F=[I]; nb=n; lo=[]
    dih=0
    if mesh:
        wj=[np.array(p) for p in S['wing']]; ln=[0]+list(np.cumsum([np.linalg.norm(b-a) for a,b in zip(wj[:-1],wj[1:])]))
        for sg,o in ((1,13),(-1,18)):
            jj=[p*np.array([sg,1,1]) for p in wj]; x=P[:,0]*sg; e=np.array([p[0] for p in wj]); out=sm(e[0]*.75,e[0]*1.6,x); a=sm(e[1]-.05,e[1]+.05,x); b=sm(e[2]-.05,e[2]+.05,x); c=sm(e[2]+.02,e[3]-.05,x); W*=(1-out)[:,None]; W[:,o]+=out*(1-a); W[:,o+1]+=out*a*(1-b); W[:,o+2]+=out*b*(1-c); W[:,o+3]+=out*b*c
            s='L' if sg>0 else 'R'
            for nme,p in zip(('shoulder','elbow','wrist','pawTip'),jj): J[nme+s]=p
            J['paw'+s]=jj[2]*.5+jj[3]*.5; J['scap'+s]=jj[0]
        v=wj[2]-wj[0]; dih=float(np.arctan2(v@u,v[0]))
    else:
        # folded wing on the flank: pulled in when the real wing opens
        up=(P-ch)@u; ax=(P-tb)@f; fo=sm(.50,.86,np.abs(P[:,0])/hw)*sm(-.30,-.05,ax)*sm(np.linalg.norm(ch-tb)+.22,np.linalg.norm(ch-tb)-.02,ax)*sm(-hw*1.25,-hw*.6,up)*(1-W[:,22:30].sum(1))*(1-W[:,6]-W[:,7]); 
        for sg,b in ((1,12),(-1,17)): m=fo*(P[:,0]*sg>0); W*=(1-m)[:,None]; W[:,b]+=m
        sh=np.array([0,S['sh'][1],S['sh'][0]]); b=S['span']/2; X0=hw*.52; bb=b-X0; cs=S['cs']; tipk=S['tip']
        def pt(X,Fw,U): return sh+np.array([X,0,0])+f*Fw+u*U
        A2=np.array
        el=(X0+.19*bb,-.075*bb); wr=(X0+.42*bb,.05*bb); he=(X0+.585*bb,.012*bb)
        feats=[] # (attach x,f, angle, length, width, bone weights, kind)
        for i in range(10):
            k=i/9; ph=np.radians(84-(84-(10 if tipk!='point' else 14))*k**1.12); X=wr[0]+(he[0]-wr[0])*min(1,k*1.05); Fw=wr[1]+(he[1]-wr[1])*min(1,k*1.05)-.02*bb*(1-k)
            out=(b-he[0])/np.cos(np.radians(10)); inn=cs*.92; ln={'slot':inn+(out-inn)*sm(0,.62,k)*(1-.05*sm(.85,1,k)),'round':inn+(out-inn)*sm(0,.70,k)*(1-.20*sm(.75,1,k)),'mid':inn+(out-inn)*sm(0,.85,k)*(1-.08*sm(.9,1,k)),'point':inn+(out-inn)*k**1.05}[tipk]
            feats.append((X,Fw,ph,float(ln),cs*(.21-.05*k),{16:k,15:1-k},'P',k))
        for j in range(12): k=j/11; X=wr[0]+(el[0]-wr[0])*k; Fw=wr[1]+(el[1]-wr[1])*k-.02*bb; w3=max(0,.35-k)*1.2; w4_=max(0,k-.7)*1.3; feats.append((X,Fw,np.radians(86+10*k),cs*(.92+.05*np.sin(k*3.1)),cs*.20,{15:w3,13:w4_,14:1-w3-w4_},'S',k))
        for j in range(4): k=(j+.6)/4; X=el[0]+(X0*.55-el[0])*k; Fw=el[1]+(0-el[1])*k-.03*bb; feats.append((X,Fw,np.radians(97+5*k),cs*(.96-.20*k),cs*.24,{13:1-.35*k,3:.35*k},'S',.5))
        prof=lambda v,sl: (np.interp(v,[0,.10,.45,.75,.90,.97,1],[.55,.9,1,.98,.80,.45,.10]) if not sl else np.interp(v,[0,.10,.40,.52,.80,.93,1],[.6,.95,1,.62,.60,.40,.08]))
        def quad_strip(rows,cols,flip):
            q=[]
            for r in range(rows-1):
                for c in range(cols-1): a=r*cols+c; t=[[a,a+1,a+cols],[a+1,a+cols+1,a+cols]]; q+=[t_[::-1] if flip else t_ for t_ in t]
            return np.array(q)
        def wing(sg,low):
            vs=[0,.12,.32,.50,.66,.80,.91,.97,1] if not low else [0,.5,1]; o=13 if sg>0 else 18; mp=lambda b_:{13:o,14:o+1,15:o+2,16:o+3,3:3}[b_]
            for fi,(X,Fw,ph,ln,wd,bw,kd,k) in enumerate(feats):
                if low and fi%2 and fi<22: continue
                wd=wd*(1.9 if low else 1); d=A2([np.cos(ph),-np.sin(ph)]); s=A2([-d[1],d[0]]) # s points to the leading side
                if s[1]<0: s=-s
                sl=kd=='P' and tipk=='slot' and k>.38; lay=.0045*b*((fi if kd=='P' else 9-min(9,fi-10)*.5)/9)+.004*b
                pts=[];uv=[]; cw=(-.62,0,.38) if not low else (-.55,.45); cu=(.02,.60,.98) if not low else (.02,.98)
                for v in vs:
                    w=wd*prof(v,sl) if not low else wd*(.8,1,.45)[vs.index(v)]; ctr=A2([X,Fw])+d*ln*v+A2([0,-1])*(.05*ln*v*v)*np.cos(ph); 
                    for c,uu in zip(cw,cu): e=ctr+s*w*c*1.55; U=lay-.10*wd*abs(c)**1.0+(.05*wd if c==0 else 0)+(-.07*wd*(1 if c>0 else -1))+.012*ln*np.sin(v*2.4)-.05*ln*v*v; pts.append((e[0],e[1],U)); uv.append((uu,v))
                pts=A2(pts); q=quad_strip(len(vs),len(cw),False)
                wP=A2([pt(x*sg,y,z) for x,y,z in pts]); t0=wP[q[0]]; nn=np.cross(t0[1]-t0[0],t0[2]-t0[0]); q=q if nn@u>0 else q[:,::-1]
                fn=np.cross(wP[q[:,1]]-wP[q[:,0]],wP[q[:,2]]-wP[q[:,0]]); nv=np.zeros_like(wP); 
                for c in range(3): np.add.at(nv,q[:,c],fn)
                nv/=np.linalg.norm(nv,axis=1,keepdims=True)+1e-9; ww=np.zeros((len(wP),36))
                for b_,x in bw.items(): ww[:,mp(b_)]+=max(0,x)
                ww/=ww.sum(1,keepdims=True); uv=A2(uv); tile={'P':0,'S':2}[kd]+(fi%2)
                for under in (0,1):
                    tl=tile+4*under; U_=(tl*128+5+uv[:,0]*118)/1024; V_=(512+6+uv[:,1]*500)/1024; yield wP-u*(.0022*b if under else 0),(-nv if under else nv),np.column_stack([.5+.5*U_,V_]),ww,(q[:,::-1] if under else q),np.column_stack([np.zeros(len(wP)),np.full(len(wP),.2),.70+.30*uv[:,1] if not under else .55+.4*uv[:,1]])
            # coverts: a real airfoil over arm and hand
            cols=15 if not low else 6; tr=[0,.05,.16,.38,.68,1.0] if not low else [0,.4,1]; le=[(X0*.35,.035*bb),(X0+.10*bb,.030*bb),wr and (wr[0],wr[1]+.022*bb),(wr[0]+(he[0]-wr[0])*.55,he[1]+.045*bb),(he[0]+.05*bb,he[1]+.008*bb)]; sx=[0,.18,.66,.85,1]; g=np.linspace(0,1,cols); lx=np.interp(g,sx,[p[0] for p in le]); lf=np.interp(g,sx,[p[1] for p in le]); dep=np.interp(g,[0,.2,.6,.85,1],[.62*cs,.60*cs,.55*cs,.42*cs,.20*cs]); an=np.radians(np.interp(g,[0,.62,1],[92,86,34])); hh=np.interp(g,[0,.15,.6,1],[.085*cs,.075*cs,.055*cs,.02*cs]); T0=np.interp(tr,[0,.05,.16,.38,.68,1],[0,.62,.98,1,.62,.16]); B0=np.interp(tr,[0,.05,.16,.38,.68,1],[0,-.42,-.50,-.30,-.12,-.08])
            for under in (0,1):
                pts=[];uv=[];ww=[]
                for c in range(cols):
                    for r,t in enumerate(tr): x=lx[c]+np.cos(an[c])*dep[c]*t; y=lf[c]-np.sin(an[c])*dep[c]*t; pts.append(pt(x*sg,y,(B0 if under else T0)[r]*hh[c]+.006*b*(1 if not under else -.2))); uv.append((g[c],t)); z=np.zeros(36); e1=sm(el[0]-.08*bb,el[0]+.08*bb,x); e2=sm(wr[0]-.06*bb,wr[0]+.06*bb,x); e3=sm(wr[0]+.08*bb,he[0]+.10*bb,x)*.8; e0=1-sm(X0*.3,X0*1.5,x); z[3]=e0*.6; z[o]=(1-e1); z[o+1]=e1*(1-e2); z[o+2]=e2*(1-e3); z[o+3]=e2*e3; z[o]=max(0,z[o]-z[3]); ww.append(z/z.sum())
                wP=A2(pts); q=quad_strip(cols,len(tr),False); m_=len(tr)//2; t0=wP[q[len(q)//2]]; nn=np.cross(t0[1]-t0[0],t0[2]-t0[0]); q=q if (nn@u>0)!=bool(under) else q[:,::-1]; fn=np.cross(wP[q[:,1]]-wP[q[:,0]],wP[q[:,2]]-wP[q[:,0]]); nv=np.zeros_like(wP)
                for c in range(3): np.add.at(nv,q[:,c],fn)
                nv/=np.linalg.norm(nv,axis=1,keepdims=True)+1e-9; uv=A2(uv); U_=(under*512+6+uv[:,0]*500)/1024; V_=(6+uv[:,1]*500)/1024; yield wP,nv,np.column_stack([.5+.5*U_,V_]),A2(ww),q,np.column_stack([np.zeros(len(wP)),np.full(len(wP),.1),np.full(len(wP),.95 if not under else .7)])
            s='L' if sg>0 else 'R'; J['shoulder'+s]=pt(X0*sg,0,0); J['scap'+s]=pt(X0*sg*.8,0,0); J['elbow'+s]=pt(el[0]*sg,el[1],0); J['wrist'+s]=pt(wr[0]*sg,wr[1],0); J['paw'+s]=pt(he[0]*sg,he[1],0); J['pawTip'+s]=pt(b*.98*sg,he[1]-.05*b,0)
        V['T'][0]=np.column_stack([V['T'][0][:,0]*.5,V['T'][0][:,1]])
        for low in (0,1):
            cnt=0
            for sg in (1,-1):
                for p_,n_,t_,w_,q_,b_ in wing(sg,low): V['P'].append(p_);V['N'].append(n_);V['T'].append(t_);V['W'].append(w_);V['B'].append(b_);F.append(q_+nb);nb+=len(p_);cnt+=len(q_)
            lo.append(cnt)
    J={k:np.asarray(v,float) for k,v in J.items()}; sc=1.0
    for s,g in (('L',1),('R',-1)): J['ear'+s]=hd+np.array([.05*g,.05,0]); J['earTip'+s]=hd+np.array([.05*g,.08,0])
    arr={k:np.vstack(v) for k,v in V.items()}; FI=np.vstack(F).astype('u4'); W=arr['W']; top=np.argsort(-W,axis=1)[:,:4]; w4=np.take_along_axis(W,top,1); w4/=w4.sum(1,keepdims=True); na=len(W); A1=np.zeros((na,4)); A1[:n,3]=.35*(W[:n,6]*sm(.35,.6,((P-hd)@(ns-hd))/((ns-hd)@(ns-hd))))+W[:n,7]*.35
    H=float(P[:,1].max()); back=float(ch[1]+hw*.6-min(LG[1][2][1],LG[-1][2][1])+.035); ln=float(np.linalg.norm(ns-tt))
    meta=dict(fam='bat' if sid=='bat' else 'bird',H=H,L=ln,back=back,hl=float(np.linalg.norm(ns-hd)*1.3),mf=.3,mh=.3,zf=float(ch[2]),zh=float(pv[2]),th=float(th),hw=float(hw),dih=dih,mesh=int(mesh),nk=len(nk),span=float(S.get('span',1.9)),bones=BN,longneck=int(len(nk)>2),mouth=[hd.tolist(),ns.tolist()])
    with open(OUT+sid+'.raw','wb') as o:
        h=json.dumps(dict(nv=na,nt=len(FI),base=len(I),lo=lo,J={k:[round(float(x),5) for x in v] for k,v in J.items()},meta=meta)).encode(); h+=b' '*(-len(h)%4); o.write(struct.pack('<I',len(h))+h)
        for a in (arr['P'],arr['N'],arr['T'],w4,A1,arr['B']): o.write(a.astype('<f4').tobytes())
        o.write(top.astype('<u4').tobytes()); o.write(FI.tobytes())
    textures(sid,S,tx,mesh); print(sid,'tris',len(I),lo,'th',round(np.degrees(th)),'hw',round(hw,2),'back',round(back,2),'H',round(H,2),'L',round(ln,2))
# ---------- feathers ----------
def feather(w,h,base,tip,bar,seed,under,rng):
    y,x=np.mgrid[0:h,0:w].astype('f4'); v=y/h; u_=x/w; r=.60; s=(u_-r); vane=np.where(s<0,-s/r,s/(1-r)); barb=np.sin((v*h*.55+vane*h*.055*(1 if not under else 1.1))*1.05+rng.random((1,1))*6)*.5+.5; n=cv2.GaussianBlur(rng.random((h,w)).astype('f4'),(0,0),1.1); n=(n-n.mean())/n.std(); n2=cv2.GaussianBlur(rng.random((h,w)).astype('f4'),(0,0),9); n2=(n2-n2.mean())/n2.std()
    k=sm(.45,1.0,v)*.55+n2*.10; c=base*(1-k[...,None])+tip*k[...,None]
    if bar>0: b=(np.sin((v*7.0+vane*.35+n2*.10)*2*np.pi)>.35).astype('f4'); b=cv2.GaussianBlur(b,(0,0),2.2)*sm(.12,.25,v)*(1-.4*sm(.93,1,v)); c=c*(1-b[...,None]*bar*.75)+tip*.75*b[...,None]*bar*.75
    c=c*(.90+.16*barb[...,None])*(1+.05*n[...,None]); edge=sm(.80,1.0,vane); c=c*(1+.10*edge[...,None]); sp=(rng.random((h,1))>.985)*sm(.4,.9,vane); c=c*(1-.35*sp[...,None]); ra=np.exp(-(s/.022)**2)*sm(1.02,.85,v); rc=np.clip(base*(1.7 if base.mean()<.35 else .72)+(.10 if base.mean()<.35 else 0),0,1); c=c*(1-ra[...,None]*.75)+rc*ra[...,None]*.75; hgt=1-vane*.55+ra*.35+barb*.045; return np.clip(c,0,1),hgt.astype('f4')
def coverts(sz,cA,cB,cC,seed,under,rng,third=None):
    im=np.zeros((sz,sz,3),'f4'); im[:]=cC; hg=np.zeros((sz,sz),'f4'); rows=9
    yy,xx=np.mgrid[0:sz,0:sz].astype('f4')
    for r in range(rows): # from the trailing row forward
        t=1-r/(rows-1); ln=sz*(.30-.17*(r/(rows-1))); wd=sz*(.075-.040*(r/(rows-1))); cnt=int(sz/wd*1.35)+2; base=t*sz*.98
        for i in range(cnt):
            cx=(i+.5*(r%2)+rng.normal()*.12)*wd/1.35; tipy=base+rng.normal()*sz*.006; j=rng.random(); y0=tipy-ln; x0,x1=int(max(0,cx-wd)),int(min(sz,cx+wd)); a,b=int(max(0,y0)),int(min(sz,tipy+2)); 
            if x1<=x0 or b<=a: continue
            X=(xx[a:b,x0:x1]-cx)/(wd*.72); V=(yy[a:b,x0:x1]-y0)/ln; hw=np.sqrt(np.clip(1-np.clip((V-.62)/.38,0,1)**2,0,1)); m=sm(1.0,.90,np.abs(X)/np.maximum(hw,.05))*(V<1); k=np.clip(.25+.6*sm(.5,1,V)+.25*(j-.5),0,1); col=cA*(1-k[...,None])+cB*k[...,None]
            if third is not None: g=sm(.42,.70,t); g2=sm(.18,.42,t); col=col*(1-g2)+(cB*(.85+.2*j))*g2; col=col*(1-g)+third*(.8+.4*j)*g
            barb=np.sin((V*ln*.9+np.abs(X)*7))*.5+.5; col=col*(.86+.22*j)*(.93+.10*barb[...,None]); ra=np.exp(-(X/.07)**2); col=col*(1-.22*ra[...,None]); col*=(.60+.40*sm(0,.55,V))[...,None]; ed=sm(.75,.98,np.maximum(np.abs(X)/np.maximum(hw,.05),V)); col=col*(1+.12*ed[...,None]); im[a:b,x0:x1]=im[a:b,x0:x1]*(1-m[...,None])+col*m[...,None]; hh=(r*.10+.55*V-.18*X*X+.06*ra).astype('f4'); hg[a:b,x0:x1]=hg[a:b,x0:x1]*(1-m)+hh*m
    return np.clip(im,0,1),hg
def nrm(h,k): gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)*k; gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)*k; l=1/np.sqrt(gx*gx+gy*gy+1); return np.dstack([-gx*l*.5+.5,gy*l*.5+.5]) 
def textures(sid,S,tx,mesh):
    col=tx['col'][...,:3].astype('f4')/255; mul,sat,gain=S['grade']; g=col.mean(2,keepdims=True); col=np.clip(g+(col-g)*sat,0,1)*np.array(mul[::-1],'f4')*gain; Z=1024; c0=cv2.resize(np.clip(col,0,1),(Z,Z),interpolation=cv2.INTER_AREA); n0=cv2.resize(tx['nrm'][...,:3],(Z,Z),interpolation=cv2.INTER_AREA).astype('f4')/255; ro=cv2.resize(tx['orm'][...,1],(Z,Z),interpolation=cv2.INTER_AREA).astype('f4')/255; ro=np.clip(ro,.35,.9)
    if sid=='raven': ro=ro*.72
    nb=np.dstack([ro,n0[...,1],n0[...,2]])
    if mesh: cv2.imwrite(TO+sid+'_a.png',(c0*255).astype('u1'),[16,1]); cv2.imwrite(TO+sid+'_n.png',(nb*255).astype('u1'),[16,1]); return
    rng=np.random.default_rng(len(sid)*7+3); A=np.zeros((Z,Z,3),'f4'); Nn=np.full((Z,Z,3),.5,'f4'); Nn[...,0]=.62 if sid!='raven' else .40
    for un,(cv,fl) in enumerate(((S['cov'],S['fl']),(S['ucov'],S['ufl']))):
        im,h=coverts(512,cv[0],cv[1],fl[0],1,un,rng,S.get('third') if not un else None); A[0:512,un*512:un*512+512]=im; Nn[0:512,un*512:un*512+512,1:]=nrm(cv2.GaussianBlur(h,(0,0),.8),1.1)[...,::-1]
        for t in range(4):
            sec=t>=2; base=fl[0]*(1 if not sec else 1.0); tip=fl[1]; bar=S['bar']*(1 if sec or sid!='golden_eagle' else .6); im,h=feather(128,512,base*(.94+.12*rng.random()),tip,bar,t,un,rng); x=(t+4*un)*128; A[512:,x:x+128]=im; Nn[512:,x:x+128,1:]=nrm(h,1.6)[...,::-1]
    cv2.imwrite(TO+sid+'_a.png',(np.hstack([c0,A])*255).astype('u1'),[16,1]); cv2.imwrite(TO+sid+'_n.png',(np.hstack([nb,Nn])*255).clip(0,255).astype('u1'),[16,1])
if __name__=='__main__':
    for s in sys.argv[1:] or B: build(s)
