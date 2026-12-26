# Paints real coat patterns on the hide: spots, rosettes, clouds, patches, stripes. Points are spread evenly over the skin itself.
import numpy as np
from scipy.spatial import cKDTree
sm=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a+1e-9),0,1))
def spread(P,I,rad,seed,n=60000):
    r=np.random.default_rng(seed); a,b,c=P[I[:,0]],P[I[:,1]],P[I[:,2]]; A=np.linalg.norm(np.cross(b-a,c-a),axis=1); k=r.choice(len(I),n,p=A/A.sum()); u=r.random((n,2)); f=u.sum(1)>1; u[f]=1-u[f]; X=a[k]+(b-a)[k]*u[:,:1]+(c-a)[k]*u[:,1:]
    R=rad(X); acc=np.zeros((n,3)); ar=np.zeros(n); m=0; g={}; cell=float(R.max())
    for i in np.argsort(r.random(n)):
        if R[i]<=0: continue
        x=X[i]; q=tuple((x/cell).astype(int)); ok=True
        for dx in(-1,0,1):
            for dy in(-1,0,1):
                for dz in(-1,0,1):
                    for j in g.get((q[0]+dx,q[1]+dy,q[2]+dz),()):
                        if ((acc[j]-x)**2).sum()<(max(R[i],ar[j])*.98)**2: ok=False;break
                    if not ok:break
                if not ok:break
            if not ok:break
        if ok: acc[m]=x; ar[m]=R[i]; g.setdefault(q,[]).append(m); m+=1
    return acc[:m],ar[:m]
def coat(sid,p,col,m,P,I,J,noise3,back):
    S=p.shape[0]; X=p[m]; nz=lambda s,sd: (noise3(p*s,sd)-.5)[m]; C=col[m]; B=back; hz,ny=J['head'][2],J['nose'][1]; leg=J['elbowL'][1]
    y=X[:,1]; z=X[:,2]; dark=np.array([.045,.055,.085]); white=sm(.60,.82,C.min(1)); headD=np.linalg.norm(X-np.array(J['head']),axis=1); tail=sm(J['pelvis'][2]-.10*B,J['pelvis'][2]-.22*B,z)*sm(.10*B,.05*B,np.abs(X[:,0]))
    def reg(X_): # body 1, small on legs, head, tail
        y_,z_=X_[:,1],X_[:,2]; lg=sm(leg*1.02,leg*.62,y_); hd=sm(J['neck1'][2] if 'neck1' in J else hz-.2*B,hz,z_)*sm(leg,leg*1.2,y_); return lg,hd
    lgT,hdT=reg(X)
    def pts(body,limb,head,seed): 
        def rad(X_): a,b=reg(X_); q=body*(1-a)+limb*a; q=q*(1-b)+head*b; return q*B
        return spread(P,I,rad,seed)
    def near(c,k=2): d,i=cKDTree(c).query(X,k=k,workers=2); return d,i
    def local(c,i): e=X-c[i]; a=e[:,2]; o=np.sign(e[:,1]*.8+e[:,0]*np.sign(c[i][:,0]+1e-6)*.6+1e-9)*np.sqrt(np.maximum((e**2).sum(1)-a*a,0)); return a,o
    put=lambda k,c: C*(1-k[:,None])+np.asarray(c)*k[:,None]
    fr=nz(38.,3)
    if sid in('cheetah','iberian_lynx','spotted_hyena'):
        b={'cheetah':(.052,.040,.030),'iberian_lynx':(.062,.045,.036),'spotted_hyena':(.105,.075,.07)}[sid]; rr={'cheetah':.40,'iberian_lynx':.31,'spotted_hyena':.38}[sid]; c,ar=pts(*b,11); d,i=near(c); s=np.random.default_rng(3).uniform(.72,1.12,len(c))[i[:,0]]; e=d[:,0]/ar[i[:,0]]/s+fr*(.35 if sid!='spotted_hyena' else .8); k=sm(rr*1.18,rr*.82,e); k*=1-.75*white*(sid!='cheetah'); face=sm(.30*B,.16*B,np.linalg.norm(X-np.array(J['nose']),axis=1)); k*=1-face
        if sid=='spotted_hyena': k*=.72*(1-hdT*.8)*sm(leg*.25,leg*.6,y)
        if sid=='iberian_lynx': k*=.78
        C=put(k*.93,dark if sid!='spotted_hyena' else np.array([.055,.08,.13]))
    elif sid in('jaguar','snow_leopard','ocelot','leopard'):
        b={'jaguar':(.125,.060,.040),'snow_leopard':(.150,.075,.045),'ocelot':(.105,.055,.040),'leopard':(.056,.034,.023)}[sid]; c,ar=pts(*b,21); d,i=near(c); i0=i[:,0]; ra=ar[i0]; a,o=local(c,i0); st={'jaguar':1.0,'snow_leopard':1.05,'ocelot':1.75,'leopard':1.0}[sid]; e=np.sqrt((a/st)**2+o**2*(1 if st<1.5 else 1.35))/ra; e=np.maximum(e,d[:,0]/ra*.75)+fr*.22; an=np.arctan2(o,a); h=np.random.default_rng(5).uniform(0,6.28,(len(c),3)); big=sm(.55,.85,ra/(b[0]*B)); brk=.5+.5*np.sin(an*3+h[i0,0])*.6+.5*np.sin(an*2+h[i0,1])*.4; w=.085+.075*np.clip(brk,0,1.2); ring=sm(.40+w,.40+w-.07,e)*sm(.40-w-.07,.40-w,e)*sm(-.02,.22,brk+nz(22.,9)*.5); inn=sm(.40,.30,e); solid=sm(.47,.33,e)
        dots=np.zeros(len(X))
        if sid=='jaguar':
            q=c+np.random.default_rng(8).normal(0,1,(len(c),3))*ar[:,None]*.12; dd=np.linalg.norm(X-q[i0],axis=1)/ra+fr*.2; dots=sm(.115,.07,dd)
        k=ring*big+solid*(1-big); k=np.maximum(k,dots*big)*(1-.35*white); face=sm(.26*B,.14*B,np.linalg.norm(X-np.array(J['nose']),axis=1)); k*=1-face
        if sid=='leopard': base=np.array([.34,.55,.74]); lum=C.mean(1,keepdims=True); up=(1-white)*.62; C=C*(1-up[:,None])+base*(lum/lum.mean()*.5+.5)*up[:,None]; dk=dark
        elif sid=='snow_leopard': base=np.array([.60,.66,.69]); lum=C.mean(1,keepdims=True); up=(1-white)*.55; C=C*(1-up[:,None])+base*(lum/lum.mean()*.5+.5)*up[:,None]; dk=np.array([.13,.13,.14])
        else: dk=dark
        fill={'jaguar':.30,'snow_leopard':.16,'ocelot':.34,'leopard':.24}[sid]; C=C*(1-(inn*big*fill)[:,None]*np.array([1.,.9,.72])); C=put(k*.94,dk)
        # line of long marks down the spine
        sp=sm(.030*B,.012*B,np.abs(X[:,0]))*sm(.86*B,.93*B,y)*sm(-.05,.10,np.sin(z/B*46+nz(5.,4)*5)); C=put(sp*.8*(1-hdT),dk)
    elif sid=='clouded_leopard':
        c,ar=pts(.215,.085,.055,31); d,i=near(c); i0=i[:,0]; ra=ar[i0]; a,o=local(c,i0); big=sm(.5,.85,ra/(.215*B)); g=(d[:,1]-d[:,0])/ra+fr*.18+nz(9.,6)*.25; ed=.20; ins=sm(ed,ed+.10,g); bd=sm(ed-.03,ed+.02,g)*sm(ed+.20+.16*np.clip(-a/ra*2,-.5,1),ed+.06,g); lum=C.mean(1,keepdims=True); C=C*(1-(1-white[:,None])*big[:,None]*.25)+np.array([.34,.50,.60])*(lum/lum.mean()*.4+.6)*((1-white)*big*.25)[:,None]; C=C*(1-(ins*big*.42)[:,None]); C=put(bd*big*.92,dark); so=sm(.40,.27,d[:,0]/ra+fr*.3)*(1-big); C=put(so*.9*(1-.3*white),dark)
    elif sid=='giraffe':
        c,ar=pts(.155,.085,.075,41); w=nz(6.,2); X2=X+np.column_stack([nz(9.,11),nz(9.,12),nz(9.,13)])*.05*B; d,i=cKDTree(c).query(X2,k=2,workers=2); g=(d[:,1]-d[:,0])/ar[i[:,0]]; tone=np.random.default_rng(2).uniform(.82,1.15,len(c))[i[:,0]]; k=sm(.13,.21,g); kn=J['kneeL'][1] if 'kneeL' in J else leg*.45; on=sm(kn*.75,kn*1.25,y)*(1-sm(.20*B,.10*B,np.linalg.norm(X-np.array(J['nose']),axis=1)))*(1-sm(.10*B,.02*B,headD)*.6); mane=sm(.12,.02,C.max(1)); on*=1-mane; ctr=sm(.21,.75,g); pc=np.array([.115,.235,.43])[None]*tone[:,None]*(1.05-.25*ctr[:,None]); cr=np.array([.50,.70,.83]); shade=(C.mean(1)/max(C.mean(),.01))[:,None]*.35+.65; C=C*(1-on[:,None])+(pc*k[:,None]+cr*(1-k[:,None]))*np.clip(shade,.6,1.25)*on[:,None]
    elif sid=='bengal_tiger':
        n1=nz(np.array([3.,5.,5.]),1); n2=nz(np.array([9.,14.,14.]),2); ph=z*16.5+n1*3.4+np.abs(X[:,0])*2.4+n2*.8; st=np.abs((ph%1)-.5)*2; th=.66+.5*nz(7.,4); s=sm(th,th+.12,st); top=sm(.70*B,.86*B,y); s*=sm(J['pelvis'][2]-.12*B,J['pelvis'][2]-.02*B,z)*sm(hz-.02*B,hz-.14*B,z)*top*(1-.6*white)*.92; C=put(s,dark)
    elif sid=='plains_zebra':
        ph=z/B*9.0+nz(3.5,1)*1.2+np.abs(X[:,0])/B*1.2; st=np.abs((ph%1)-.5)*2; bl=sm(.46,.56,st+nz(20.,2)*.12); ph=np.where(z<J['pelvis'][2]+.12*B,ph-(y/B)*3.2*sm(J['pelvis'][2]+.12*B,J['pelvis'][2]-.12*B,z),ph); st=np.abs((ph%1)-.5)*2; bl=sm(.46,.56,st+nz(20.,2)*.12); a=np.maximum(sm(.70*B,.80*B,y),sm(.52*B,.62*B,y)*sm(J['pelvis'][2]+.02*B,J['pelvis'][2]-.06*B,z))*(1-sm(J['pelvis'][2]-.17*B,J['pelvis'][2]-.24*B,z))*sm(J['neck1'][2]+.02*B,J['neck1'][2]-.10*B,z); sp=sm(.030*B,.016*B,np.abs(X[:,0])); bl=np.maximum(bl,sp); C=C*(1-a[:,None])+(np.array([.80,.85,.87])*(1-bl[:,None])+np.array([.06,.06,.065])*bl[:,None])*a[:,None]
    elif sid=='raccoon':
        t=sm(J['pelvis'][2]-.16*B,J['pelvis'][2]-.26*B,z); zz=(J['pelvis'][2]-z)/B; r=sm(.35,.65,.5+.5*np.sin(zz*24+nz(9.,3)*1.2)); C=C*(1-t[:,None])+(np.array([.30,.38,.44])*(1-r[:,None])+np.array([.045,.055,.065])*r[:,None])*t[:,None]
    out=col.copy(); out[m]=np.clip(C,0,1); return out
SET=('cheetah','leopard','iberian_lynx','spotted_hyena','jaguar','snow_leopard','ocelot','clouded_leopard','giraffe','bengal_tiger','plains_zebra','raccoon')
