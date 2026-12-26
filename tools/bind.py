# Skin weights by distance inside the body, plus fur / muscle / breath / hard maps, mouth interior, teeth, texture repair.
import numpy as np, json, sys, os, cv2, ctypes, struct
sys.path.insert(0,os.path.dirname(__file__)); import rig
from species_src import SRC; from rig_fix import FIX
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix, diags
import coats
G=ctypes.CDLL('/home/claude/build/geo.so'); OUT='/home/claude/build/rig/'; TO='/home/claude/build/atex/'; os.makedirs(TO,exist_ok=True)
BN=['pelvis','spine1','spine2','chest','neck1','neck2','head','jaw','tail0','tail1','tail2','tail3','scapL','humL','radL','metaL','pawL','scapR','humR','radR','metaR','pawR','femL','tibL','mtL','footL','femR','tibR','mtR','footR','earL','earR','trunk0','trunk1','trunk2','trunk3']
SEG=[('pelvis','spine1'),('spine1','spine2'),('spine2','chest'),('chest','neck1'),('neck1','neck2'),('neck2','head'),('head','nose'),('jaw','chin'),('tail0','tail1'),('tail1','tail2'),('tail2','tail3'),('tail3','tail4')]
for s in 'LR': SEG+=[('scap'+s,'shoulder'+s),('shoulder'+s,'elbow'+s),('elbow'+s,'wrist'+s),('wrist'+s,'paw'+s),('paw'+s,'pawTip'+s)]
for s in 'LR': SEG+=[('hip'+s,'knee'+s),('knee'+s,'hock'+s),('hock'+s,'foot'+s),('foot'+s,'footTip'+s)]
SEG+=[('earL','earTipL'),('earR','earTipR')]+[('trunk%d'%i,'trunk%d'%(i+1)) for i in range(4)]
PAR=[-1,0,1,2,3,4,5,6,0,8,9,10,3,12,13,14,15,3,17,18,19,20,0,22,23,24,0,26,27,28,6,6,6,32,33,34]
RAD={**{i:1.25 for i in range(4)},4:1.1,5:1.0,6:1.35,12:.9,17:.9,13:1.0,18:1.0,22:1.15,26:1.15}
sm=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
HOOF={'cervid','bovid','caprid','antelope','suid','equid','camel','giraffid'}
PREDF={'canid','felid','ursid','mustelid','hyaenid','reptile'}
# colour repair: tint, saturation, gain, gamma
GR={'brown_hare':((1.04,.97,.86),1,.9,1.05),'arctic_hare':((1,1,1.03),.08,1.02,.34),'leopard':((1.02,.95,.82),1.1,.93,1.05),'wildcat':((1.06,.98,.86),1.1,.95,1.05),'striped_hyena':((1.04,.98,.88),.9,.88,1.1),'porcupine':((1.05,.98,.88),.8,.85,1.1),'barbary_sheep':((1.05,.95,.80),1,.84,1.1),'black_bear':((1.1,1,.9),.7,1.05,1),'chamois':((1.02,.95,.85),1,.88,1.05),'salamander':((1,1,.92),1,.9,1),'golden_jackal':((1.02,.97,.86),.95,.92,1),'caracal':((1,.93,.82),.8,.86,1),'mountain_lion':((1,.95,.86),.95,.92,1),'iberian_lynx':((1.02,.97,.88),1,.92,1.12),'gray_wolf':((1.02,.98,.92),.9,.92,1),'grizzly_bear':((1.08,.98,.86),1.0,1.25,1),'red_fox':((1.0,.86,.76),.86,.84,1),'elk':((1,.95,.87),.92,.92,1),'moose':((1.05,.96,.86),1,1.05,1),'american_bison':((1.12,.96,.80),.8,.95,1),
'wild_boar':((1.05,.98,.88),1,1.05,1),'badger':((1.05,1,.93),.8,.95,1),'coyote':((1.05,.98,.88),1,.95,1),'roe_deer':((1,.93,.84),.68,.82,1),'whitetail':((1,.95,.88),.85,.95,1),'raccoon':((1.08,1,.9),.6,1.12,1),'polar_bear':((1.0,.97,.89),1,.9,1),'snow_leopard':((1.05,1,.92),.7,.95,1.12),
'arctic_wolf':((1,.98,.93),1,.92,1),'siberian_tiger':((1.0,.93,.82),.80,1.05,1),'musk_ox':((1.05,.97,.88),1,.9,1),'reindeer':((1.05,.98,.9),1,1.0,1),'dall_sheep':((1,.97,.9),1,.93,1),'mountain_goat':((1,.97,.9),1,.93,1),'canada_lynx':((1.04,.98,.9),1,.82,1),'wolverine':((1.1,.98,.85),1,1.1,1),'stoat':((1,.98,.94),1,.93,1),
'wild_yak':((1.2,1.02,.86),.5,.95,1),'saiga':((1,.96,.88),.85,.9,1),'argali':((1.02,.97,.9),.9,.95,1),'bengal_tiger':((1,.95,.85),.92,.98,1),'jaguar':((1.02,.96,.85),1.05,.95,1.05),'black_caiman':((1.02,1.02,.92),1,.8,1),'dhole':((1,.93,.85),.86,.9,1),'malayan_tapir':((1.05,1,.94),.8,.92,1),'gaur':((1.05,.97,.88),.9,.92,1),
'gorilla':((1.10,1.0,.90),.35,.72,1.05),'axis_deer':((1,.95,.86),.66,.82,1),'giant_anteater':((1.05,.98,.9),1,.95,1),'okapi':((1,.96,.9),.8,.95,1),'muntjac':((1,.93,.82),.62,.8,1),'ocelot':((1.02,.98,.9),1,.92,1.08),'komodo_dragon':((1.02,.98,.88),1,.62,1.1),'clouded_leopard':((1.12,1.0,.80),1,.95,1.1),
'lion':((1.02,.95,.84),.92,.9,1),'cheetah':((1,.96,.86),.85,.93,1.12),'spotted_hyena':((1.02,.97,.88),.9,.9,1.08),'wild_dog':((1.02,.97,.88),.9,.95,1),'elephant':((1.04,.97,.88),1.1,.74,1),'black_rhino':((1.08,1,.9),.6,.92,1),'scimitar_oryx':((1,.97,.9),.88,.92,1),'dromedary':((1.03,.96,.85),1,.86,1),
'fennec_fox':((1.02,.96,.84),1,.9,1),'addax':((1,.97,.9),.9,.92,1),'warthog':((1.1,1,.88),.7,.92,1),'giraffe':((1,.96,.86),.95,.92,1.05),'plains_zebra':((1.02,.98,.9),.8,.95,1.05),'gazelle':((1,.95,.86),.85,.9,1),'cape_buffalo':((1.1,1,.9),.6,.85,1)}
def segvox(a,b,org,h,dim,solid,near):
    n=max(2,int(np.linalg.norm(b-a)/h*1.5)); q=a+(b-a)*np.linspace(.04,.96,n)[:,None]; q=((q-org)/h).astype(int); q=np.clip(q,0,np.array(dim)-1); ns=near[:,q[:,0],q[:,1],q[:,2]].T; return np.unique((ns[:,0]*dim[1]+ns[:,1])*dim[2]+ns[:,2]).astype('int32')
def noise3(p,seed=0):
    r=np.random.default_rng(seed); g=r.random((32,32,32)).astype('f4'); f=np.floor(p); t=p-f; t=t*t*(3-2*t); i=f.astype(int); o=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1): o=o+g[(i[...,0]+a)&31,(i[...,1]+b)&31,(i[...,2]+c)&31]*(t[...,0] if a else 1-t[...,0])*(t[...,1] if b else 1-t[...,1])*(t[...,2] if c else 1-t[...,2])
    return o
def bind(sid,tex=True):
    slug,fam=SRC[sid]; fx=FIX.get(sid,{}); z=np.load(OUT+sid+'.npz',allow_pickle=True); P,N,T,I,solid,org,h=[z[k] for k in ('P','N','T','I','solid','org','h')]; h=float(h); D=json.load(open(OUT+sid+'.json')); J={k:np.array(v) for k,v in D['J'].items()}; meta=D['meta']; P=P.copy()
    _,wid,inv=np.unique(np.round(P*4000).astype('i8'),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); nw=len(wid); WI=inv[I]
    e=np.vstack([WI[:,[0,1]],WI[:,[1,2]],WI[:,[2,0]]]); A=coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(nw,nw)).tocsr(); A.data[:]=1; Lp=diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    Q=P[wid]
    for (z0,z1),(y0,y1),c in fx.get('collapse',[]): m=(Q[:,2]>z0)&(Q[:,2]<z1)&(Q[:,1]>y0)&(Q[:,1]<y1); Q[m]=Q[m]*.02+np.array(c)*.98
    for (z0,z1),(y0,y1),c,s in fx.get('shrink',[]): m=(Q[:,2]>z0)&(Q[:,2]<z1)&(Q[:,1]>y0)&(Q[:,1]<y1); Q[m]=np.array(c)+(Q[m]-np.array(c))*s
    if sid=='gray_wolf': # flatten the lump on the withers
        m=((Q[:,2]-.20)/.17)**2+((Q[:,1]-1.02)/.13)**2<1; w=sm(1,.35,np.sqrt(((Q[:,2]-.20)/.17)**2+((Q[:,1]-1.02)/.13)**2))[:,None]
        for _ in range(140): Q=Q*(1-w*.8)+(Lp@Q)*w*.8
    H=meta['H']; dim=solid.shape; near=ndi.distance_transform_edt(~solid,return_distances=False,return_indices=True); vq=np.clip(((Q-org)/h).astype(int),0,np.array(dim)-1); vi=near[:,vq[:,0],vq[:,1],vq[:,2]]; s8=solid.astype('u1').copy(order='C')
    use=[i for i,(a,b) in enumerate(SEG) if a in J and b in J]; Dm=np.full((nw,len(BN)),1e6,'f4'); buf=np.zeros(dim,'f4')
    for i in use:
        if i==7: continue
        sv=segvox(J[SEG[i][0]],J[SEG[i][1]],org,h,dim,solid,near); G.geodist(s8.ctypes.data_as(ctypes.c_void_p),*dim,sv.ctypes.data_as(ctypes.c_void_p),len(sv),buf.ctypes.data_as(ctypes.c_void_p)); Dm[:,i]=buf[vi[0],vi[1],vi[2]]*h/RAD.get(i,1)
    hl=np.linalg.norm(J['nose']-J['head'])
    W=1/((Dm/(.05*H))**3.4+2e-3); W[Dm>9e5]=0
    for i,s in ((30,'L'),(31,'R')):
        el=np.linalg.norm(J['earTip'+s]-J['ear'+s])+1e-6; W[:,i]*=sm(.75,.38,Dm[:,i]/el)*sm(-.15,.35,((Q-J['ear'+s])@(J['earTip'+s]-J['ear'+s]))/el**2)*3
        if fam in('cervid','antelope','caprid','bovid','giraffid'): W[:,i]*=sm(.55,.3,Dm[:,i]/el)
    lost=W.sum(1)<1e-3
    if lost.any():
        best=np.full(lost.sum(),1e9); bi=np.zeros(lost.sum(),int); q=Q[lost]
        for i in use:
            if i==7: continue
            a,b=J[SEG[i][0]],J[SEG[i][1]]; t=np.clip(((q-a)@(b-a))/((b-a)@(b-a)+1e-9),0,1)[:,None]; d=np.linalg.norm(q-(a+t*(b-a)),axis=1)/RAD.get(i,1); m=d<best; best[m]=d[m]; bi[m]=i
        W[lost]=0; W[np.where(lost)[0],bi]=1
    W/=W.sum(1,keepdims=True)+1e-9
    # legs own only their own tube and the shoulder/thigh patch on the flank; the rest goes to the nearest part of the spine
    if fam!='reptile':
        W0=W.copy(); sp=np.array([J['pelvis'],J['spine1'],J['spine2'],J['chest'],J['neck1']]); best=np.full(nw,1e9); par=np.zeros(nw)
        for i in range(4):
            u,v=sp[i][1:],sp[i+1][1:]; t=np.clip(((Q[:,1:]-u)@(v-u))/((v-u)@(v-u)),0,1); d=np.linalg.norm(Q[:,1:]-(u+t[:,None]*(v-u)),axis=1); m=d<best; best[m]=d[m]; par[m]=i+t[m]
        q=np.clip(par-.5,0,3); i0=np.floor(q).astype(int); fr=q-i0; TW=np.zeros((nw,4)); TW[np.arange(nw),i0]+=1-fr; TW[np.arange(nw),np.minimum(i0+1,3)]+=fr
        for sd,sg,b in (('L',1,0),('R',-1,1)):
            for nm,js,ids,z0 in (('f',('paw','wrist','elbow'),[13+5*b,14+5*b,15+5*b,16+5*b],J['elbow'+sd]),('h',('foot','hock','knee'),[22+4*b,23+4*b,24+4*b,25+4*b],J['knee'+sd])):
                pts=np.array([J[j+sd] for j in js]); o=np.argsort(pts[:,1]); yy=np.clip(Q[:,1],pts[o[0],1],pts[o[-1],1]); cx=np.interp(yy,pts[o,1],pts[o,0]); cz=np.interp(yy,pts[o,1],pts[o,2]); r=np.hypot(Q[:,0]-cx,(Q[:,2]-cz)*.8); share=W0[:,ids].sum(1)
                jy=z0[1]; m=(W0[:,ids[1:]].sum(1)>.6)&(Q[:,1]<jy*.82)&(Q[:,1]>.10*jy); rad=np.percentile(r[m],88) if m.sum()>8 else .07*H
                tube=sm(rad*1.9,rad*1.2,r)*sm(-.05,.20,Q[:,0]*sg/abs(z0[0])); lat=sm(.38,.80,Q[:,0]*sg/abs(z0[0]))
                tube=np.maximum(tube,sm(jy*.80,jy*.62,Q[:,1])*(Q[:,0]*sg>-.02))
                upper=lat*(sm(z0[2]-.17*H,z0[2]-.04*H,Q[:,2]) if nm=='f' else sm(z0[2]+.17*H,z0[2]+.04*H,Q[:,2])); k=sm(jy-.02*H,jy+.08*H,Q[:,1]); M=tube*(1-k)+upper*k
                if fam=='ape' and nm=='f': M=np.maximum(M,sm(.55,.8,Q[:,0]*sg/abs(z0[0]))*(Q[:,1]<J['shoulder'+sd][1]+.1))
                rem=share*(1-M); W[:,ids]*=M[:,None]; W[:,:4]+=TW*rem[:,None]
                g_=sm(jy+.07*H,jy-.02*H,Q[:,1]); mv=W[:,ids[1]]*(1-g_); W[:,ids[1]]-=mv; W[:,ids[0]]+=mv
                for q_ in ids[2:]: g_=sm(jy+.0*H,jy-.10*H,Q[:,1]); mv=W[:,q_]*(1-g_); W[:,q_]-=mv; W[:,ids[1]]+=mv
    for _ in range(5): W=W*.45+(Lp@W)*.55
    W[:,30]=np.where(W[:,30]>.02,W[:,30],0); W[:,31]=np.where(W[:,31]>.02,W[:,31],0)
    # everything rigid on the skull stays on the skull (horns, antlers, tusks)
    ax=(J['nose']-J['head'])/hl; along=((Q-J['head'])@ax)/hl; hd=Dm[:,6]*RAD[6]; ownhead=(W[:,6]+W[:,30]+W[:,31])
    # nearest distance to the straight head segment -> horn mask
    tt=np.clip(along,0,1)[:,None]; off=np.linalg.norm(Q-(J['head']+tt*(J['nose']-J['head'])),axis=1)
    hornfam=fam in('cervid','bovid','caprid','antelope','rhino') ; horn=np.zeros(nw)
    if hornfam:
        col0=None; up=Q[:,1]-(J['head'][1]+tt[:,0]*(J['nose'][1]-J['head'][1])); lim={'cervid':.42,'bovid':.50,'caprid':.40,'antelope':.42,'rhino':.42}[fam]*hl; horn=sm(lim*.92,lim*1.12,off)*(ownhead>.35)*(1-np.clip(W[:,30]+W[:,31],0,1))*(up>-.1*hl if sid not in('cape_buffalo','dall_sheep','argali','musk_ox') else 1); 
        if fam=='rhino': horn=((Q[:,2]>J['nose'][2]-.12)&(Q[:,1]>J['nose'][1]+.14)).astype(float)
    if sid in('muntjac','elk','moose','reindeer','axis_deer','roe_deer','whitetail','gazelle','addax','scimitar_oryx','saiga','mountain_goat'):
        far=(Q[:,1]>max(J['earTipL'][1]*.4+J['earL'][1]*.6,J['head'][1]+.18*hl))&(off>.30*hl); horn=np.maximum(horn,far*(W[:,30]+W[:,31]<.25)); 
    m=horn>.4; W[m]*=0; W[m,6]=1
    # jaw split along the mouth line
    M1=J['chin']*.55+J['nose']*.45; M0=J['jaw']; dv=M1-M0; dl=np.linalg.norm(dv[1:]); nrm2=np.array([dv[2],-dv[1]])/dl  # (y,z) normal, up
    rel=Q-M0; sd=rel[:,1]*nrm2[0]+rel[:,2]*nrm2[1]; al=(rel[:,1]*dv[1]+rel[:,2]*dv[2])/dl**2
    tr=.016*hl; jf=sm(tr,-tr,sd)*sm(.02,.34,al)*sm(1.6,1.35,al)*(sd>-.55*hl); hs=W[:,6].copy(); hasjaw=fam not in('elephant',)
    if hasjaw: W[:,7]=hs*jf; W[:,6]=hs*(1-jf)
    mouth=np.clip(1-np.abs(sd)/(.03*hl),0,1)*sm(.44,.56,al)*sm(1.5,1.2,al)*(hs>.6)
    # trunk joint sits on the head
    top=np.argsort(-W,axis=1)[:,:4]; w4=np.take_along_axis(W,top,1); w4/=w4.sum(1,keepdims=True)
    # ---- shape edits that need weights
    ts=fx.get('tailScale'); 
    if ts:
        tw=np.clip(W[:,8:12].sum(1)*1.3-.15,0,1)[:,None]; a=J['tail4']-J['tail0']; a/=np.linalg.norm(a); r=Q-J['tail0']; lo=(r@a)[:,None]*a; Q=Q+tw*(J['tail0']+lo*ts+(r-lo)*(fx.get('tailThin') or max(ts,.75))-Q)
        for k in range(1,5): J['tail%d'%k]=J['tail0']+(J['tail%d'%k]-J['tail0'])*ts
    es=fx.get('earScale')
    if es:
        for i,s in ((30,'L'),(31,'R')): w=np.clip(W[:,i]*1.4-.1,0,1)[:,None]; Q=Q+w*(J['ear'+s]+(Q-J['ear'+s])*es-Q); J['earTip'+s]=J['ear'+s]+(J['earTip'+s]-J['ear'+s])*es
    # ---- vertex maps
    g=lambda *ids: W[:,list(ids)].sum(1)
    body=g(0,1,2,3); neck=g(4,5); head=g(6,7); tail=g(8,9,10,11); up=g(13,18,22,26)+g(12,17); mid=g(14,19,23,27); low=g(15,20,24,28); ft=g(16,21,25,29); ear=g(30,31); trk=g(32,33,34,35)
    fur=.55*body+.7*neck+(.34-.22*np.clip(along,0,1))*head+.75*tail+.5*up+.26*mid+.14*low+.08*ft+.16*ear
    yb=(Q[:,1]-meta['mf'])/(H*.35); 
    if sid=='lion': mane=np.clip(neck*1.2+g(12,17)*.35+head*sm(.35,.0,along)*1.1+g(3)*sm(.18,.40,Q[:,2])*sm(1.05,.75,Q[:,1])*.9,0,1); fur=fur*.34*(1-mane)+mane; 
    elif sid=='american_bison': f=sm(.02,.30,Q[:,2])*(1-low-ft); fur=fur*.28*(1-f)+f*np.where(head>.5,.8,.75)
    elif sid in('musk_ox','wild_yak'): fur=np.where(low+ft>.6,.12,np.clip(fur*1.6,0,1)); 
    elif sid in('giant_anteater',): fur=np.clip(tail+fur*.45,0,1)
    elif sid in('mountain_goat','dall_sheep'): fur=np.clip(fur*1.25,0,1)
    elif fam in('canid','mustelid','ursid') or sid in('canada_lynx','snow_leopard'): fur=np.clip(fur*1.25,0,1)
    nose=sm(.09,.05,np.linalg.norm(Q-J['nose'],axis=1)/1.0*(.35/hl)); hoof=sm(.045,.03,Q[:,1]/H)*(fam in HOOF)*np.clip(ft+low,0,1); hard=np.clip(np.maximum(horn,np.maximum(hoof,nose*.9)),0,1); fur=fur*(1-np.clip(hard*1.5,0,1))
    if sid=='warthog' or sid=='wild_boar': tusk=((Q[:,1]>J['nose'][1]+.03)&(np.abs(Q[:,0]-J['nose'][0])>.085)&(along>.75)); hard=np.maximum(hard,tusk); fur=fur*(1-tusk)
    if sid=='elephant': tusk=(Q[:,2]>J['chin'][2]+.0)&(np.abs(Q[:,0])>.08)&(Q[:,1]<J['nose'][1]-.12)&(Q[:,1]>.55); hard=np.maximum(hard,tusk); W[tusk]=0; W[tusk,6]=1; top[tusk]=[6,0,0,0]; w4[tusk]=[1,0,0,0]
    mus=np.clip(.62*body+.85*neck+.16*head+.12*tail+1.0*up+.72*mid+.22*low+.02*ft+.1*trk,0,1); mus*=(1-hard)*(1-ear); belly=np.clip(g(1,2)*sm(.9,.2,yb)+g(3)*.4,0,1)
    if sid=='gorilla': mus=np.clip(mus*1.1,0,1)
    # soft occlusion from the voxel body
    occ=ndi.uniform_filter(solid.astype('f4'),13); nn=np.zeros((nw,3)); np.add.at(nn,inv,N); nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9; aq=np.clip(((P[wid]+nn*h*5-org)/h).astype(int),0,np.array(dim)-1); ao=np.clip(1.12-occ[aq[:,0],aq[:,1],aq[:,2]]*1.5,.25,1); 
    for _ in range(2): ao=ao*.5+(Lp@ao)*.5
    P=Q[inv]; N=N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-9); Nw=nn[inv]; ok=((N*Nw).sum(1)>.35)[:,None]; N=np.where(ok,Nw,N)
    if sid in('gray_wolf',) or ts or es: # rebuild normals where edited
        fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); n2=np.zeros((nw,3)); 
        for k in range(3): np.add.at(n2,WI[:,k],fn)
        n2/=np.linalg.norm(n2,axis=1,keepdims=True)+1e-12; N=n2[inv]
    SI=top[inv].astype('u1'); SW=w4[inv]; A1=np.column_stack([fur,mus,belly,hard])[inv]; A2=np.column_stack([mouth,np.zeros(nw),ao])[inv]
    V=dict(P=[P],N=[N],T=[T],SI=[SI],SW=[SW],A=[A1],B=[A2]); F=[I]; nb=len(P); base=len(I)
    # ---- mouth lining: a slightly smaller, inside-out copy of the muzzle
    if hasjaw:
        keep=(hs>.75)&(al>.12)&(sd<.34*hl)&(sd>-.4*hl)&(horn<.2)&(np.abs(sd)<.32*hl); kt=keep[WI].all(1); KI=I[kt]; vs,ri=np.unique(KI,return_inverse=True); ri=ri.reshape(-1,3)[:,::-1]
        if len(vs)>20:
            q=P[vs].copy(); c=M0+np.clip(al[inv][vs],0,1.2)[:,None]*dv; c[:,0]=J['head'][0]+(J['nose'][0]-J['head'][0])*np.clip((c[:,2]-J['head'][2])/(J['nose'][2]-J['head'][2]+1e-6),0,1); q=c+(q-c)*np.array([.80,.72,.90]); jj=jf[inv][vs]; hh=(jj>.5).astype(float)
            si=np.zeros((len(vs),4),'u1'); si[:,0]=6; si[:,1]=7; sw=np.zeros((len(vs),4)); sw[:,0]=1-jj; sw[:,1]=jj
            V['P'].append(q);V['N'].append(-N[vs]);V['T'].append(T[vs]);V['SI'].append(si);V['SW'].append(sw);V['A'].append(np.zeros((len(vs),4)));V['B'].append(np.column_stack([np.zeros(len(vs)),np.full(len(vs),.4),np.full(len(vs),.45)])); F.append(ri+nb); nb+=len(vs)
        # teeth and tongue
        if fam in PREDF or sid in('gorilla','wild_boar','warthog'):
            px=lambda t: M0+dv*t; cx=lambda q: J['head'][0]+(J['nose'][0]-J['head'][0])*np.clip((q[2]-J['head'][2])/(J['nose'][2]-J['head'][2]+1e-6),0,1)
            def halfw(t): q=px(t); mm=(np.abs(sd)<.07*hl)&(np.abs(al-t)<.08)&(hs>.5)&(horn<.2); return np.percentile(np.abs(Q[mm,0]-cx(q)),80)*.74 if mm.sum()>3 else .1*hl
            def cone(b,d,r,L,bone,flag=1.0):
                nonlocal nb; d=d/np.linalg.norm(d); a=np.cross(d,[0,0,1.]); a=a/np.linalg.norm(a) if np.linalg.norm(a)>1e-3 else np.array([1.,0,0]); c=np.cross(d,a); k=5; pts=[];ns=[]
                for ring,(u,rr) in enumerate(((0,1),(.55,.72),(1,0.06))):
                    for i in range(k): an=i/k*2*np.pi; n=a*np.cos(an)+c*np.sin(an); pts.append(b+d*L*u+n*r*rr+np.array([0,0,-1.])*(L*.16*u*u if fam!='gorilla' else 0)); ns.append(n)
                f=[]; 
                for ring in range(2):
                    for i in range(k): p,q=ring*k+i,ring*k+(i+1)%k; f+=[[p,q,p+k],[q,q+k,p+k]]
                f=np.array(f); tri=np.array(pts); v0=np.cross(tri[f[0,1]]-tri[f[0,0]],tri[f[0,2]]-tri[f[0,0]]); f=f if v0@ns[0]>0 else f[:,::-1]
                m_=len(pts); si=np.zeros((m_,4),'u1'); si[:,0]=bone; sw=np.zeros((m_,4)); sw[:,0]=1; V['P'].append(tri);V['N'].append(np.array(ns));V['T'].append(np.zeros((m_,2)));V['SI'].append(si);V['SW'].append(sw);V['A'].append(np.column_stack([np.zeros((m_,3)),np.ones(m_)]));V['B'].append(np.column_stack([np.zeros(m_),np.full(m_,flag),np.repeat([.55,.85,1],k)])); F.append(f+nb); nb+=m_
            big={'felid':.15,'canid':.12,'ursid':.13,'mustelid':.12,'hyaenid':.12,'reptile':.06,'ape':.10,'suid':.05}[fam]*hl; upv=np.array([0,nrm2[0],nrm2[1]])
            for sg in (-1,1):
                for t,L,bone in ([(.90,1,6),(.96,.85,7)]+[(.35+.09*i,.42 if fam!='reptile' else 1,6) for i in range(5)]+[(.33+.09*i,.40 if fam!='reptile' else 1,7) for i in range(5)]):
                    q=px(t).copy(); w=halfw(min(t,.95)); q[0]=cx(q)+sg*w; s_=1 if bone==6 else -1; q=q+upv*(s_*.035*hl); cone(q,-upv*s_,big*(.20 if L>.6 else .26)*(.7 if L>.6 else .8),big*L,bone)
                for i in range(3):
                    for bone in (6,7): q=px(1.0).copy(); w=halfw(.95); q[0]=cx(q)+sg*w*(.18+.27*i); q[2]+=.02*hl*(1-.3*i); s_=1 if bone==6 else -1; q=q+upv*(s_*.03*hl); cone(q,-upv*s_,big*.13,big*.34,bone)
            # tongue
            pts=[];ns=[];f=[]; nU,nV=7,7
            for i in range(nU+1):
                t=.12+.76*i/nU; q=px(t).copy(); w=halfw(min(t,.95))*(.62*np.sqrt(max(0,1-(i/nU)**5))+.02); 
                for j in range(nV+1): u=j/nV*2-1; p_=q.copy(); p_[0]=cx(q)+u*w; p_=p_-upv*(.045*hl+.03*hl*(u*u)-.012*hl*np.sin(i/nU*np.pi)); pts.append(p_); ns.append(upv+np.array([u*.5,0,0]))
            for i in range(nU):
                for j in range(nV): a=i*(nV+1)+j; f+=[[a,a+1,a+nV+1],[a+1,a+nV+2,a+nV+1]]
            f=np.array(f); tri=np.array(pts); v0=np.cross(tri[f[0,1]]-tri[f[0,0]],tri[f[0,2]]-tri[f[0,0]]); f=f if v0@upv>0 else f[:,::-1]; m_=len(pts); si=np.zeros((m_,4),'u1'); si[:,0]=7; sw=np.zeros((m_,4)); sw[:,0]=1
            V['P'].append(tri);V['N'].append(np.array(ns));V['T'].append(np.zeros((m_,2)));V['SI'].append(si);V['SW'].append(sw);V['A'].append(np.zeros((m_,4)));V['B'].append(np.column_stack([np.zeros(m_),np.full(m_,.6),np.full(m_,.8)])); F.append(f+nb); nb+=m_
    back=float(np.percentile(Q[(np.abs(Q[:,2]-J['elbowL'][2])<.06)&(head<.3),1],99)) if fam not in('reptile',) else float(J['chest'][1]+.08)
    if fam=='leporid': back=float(J['chest'][1]+.16)
    meta.update(back=back,hl=float(hl),bones=[BN[i] for i in range(36)],mouth=[M0.tolist(),M1.tolist()])
    arr={k:np.vstack(v) for k,v in V.items()}; FI=np.vstack(F).astype('u4')
    with open(OUT+sid+'.raw','wb') as f:
        hd_=json.dumps(dict(nv=len(arr['P']),nt=len(FI),base=int(base),nbase=int(len(P)),J={k:[round(float(x),5) for x in v] for k,v in J.items()},meta=meta)).encode(); hd_+=b' '*(-len(hd_)%4); f.write(struct.pack('<I',len(hd_))+hd_)
        for k in ('P','N','T','SW','A','B'): f.write(arr[k].astype('<f4').tobytes())
        f.write(arr['SI'].astype('<u4').tobytes()); f.write(FI.tobytes())
    if tex: textures(sid,fam,P,T,I,J,A1,inv,Q,W)
    return meta
def textures(sid,fam,P,T,I,J,A1,inv,Q,W):
    tx=rig.load(SRC[sid][0])[4]; S=2048; t=(T%1.0).astype('f8'); at=np.column_stack([P,A1[:,0],A1[:,3]]).astype('f4'); C=5; out=np.zeros((S,S,C),'f4'); mk=np.zeros((S,S),'u1')
    t=t.copy(order='C'); I8=I.astype('i8').copy(order='C'); at=at.copy(order='C'); G.uvbake(t.ctypes.data_as(ctypes.c_void_p),I8.ctypes.data_as(ctypes.c_void_p),ctypes.c_long(len(I)),at.ctypes.data_as(ctypes.c_void_p),C,S,out.ctypes.data_as(ctypes.c_void_p),mk.ctypes.data_as(ctypes.c_void_p))
    col=cv2.resize(tx['col'][...,:3],(S,S)).astype('f4')/255; mul,sat,gain,gam=GR[sid]; hard=out[...,4:5]; g=col.mean(2,keepdims=True); c2=np.clip(g+(col-g)*sat,0,1)**gam*np.array(mul[::-1],'f4')*gain; col=c2*(1-hard)+col*hard
    if sid=='arctic_hare': o0=cv2.resize(tx['col'][...,:3],(S,S)).astype('f4')/255; d0=sm(.24,.10,o0.max(2,keepdims=True)); col=(col*(1-d0)+o0*.8*d0).astype('f4')
    p=out[...,:3]; m=mk>0
    if sid in('siberian_tiger',):
        n1=noise3(p*np.array([3.,5.,5.]),1)-.5; n2=noise3(p*np.array([9.,14.,14.]),2)-.5; ph=(p[...,2]*19+n1*3.2+np.abs(p[...,0])*3+n2*.8); st=np.abs((ph%1)-.5)*2; th=.62+.25*(noise3(p*7+9,4)-.5)*2; s=sm(th,th+.14,st); reg=sm(-.70,-.6,p[...,2])*sm(.52,.40,p[...,2])*sm(.36,.52,p[...,1])*sm(.02,.09,np.abs(p[...,0])+.05); wht=sm(.55,.8,col.min(2)); s=s*reg*(1-.6*wht)*.9; col=col*(1-s[...,None])+np.array([.05,.045,.06])*s[...,None]
    if sid in coats.SET: col=coats.coat(sid,p,col.astype('f4'),m,P,I,J,noise3,float(np.percentile(P[(np.abs(P[:,2]-J['elbowL'][2])<.06),1],97))).astype('f4')
    if sid=='gray_wolf':
        d=sm(1.25,.6,np.sqrt(((p[...,2]-.20)/.15)**2+((p[...,1]-1.0)/.12)**2))[...,None]; col=col*(1-d*.85)+np.array([.40,.41,.43])*(col.mean(2,keepdims=True)/max(col[m].mean(),.01)*.55+.45)*.95*d*.85
    if sid in('lion',):
        d=sm(.18,.5,p[...,2])*sm(1.15,.75,p[...,1])*sm(.5,.9,out[...,3]); col*=(1-.45*d[...,None])
    # natural variation: dust below, darker back, blotch
    v=noise3(p*np.array([6.,6.,6.]),7)*.6+noise3(p*17.,8)*.4; col*=(.90+.2*v)[...,None]
    H=P[:,1].max(); mud=sm(.16*H,.0,p[...,1])*.35*(fam not in('reptile',)); col=col*(1-mud[...,None])+np.array([.16,.21,.27])*mud[...,None]*.9
    # fine hair streaks along the body
    f=out[...,3]; r=np.random.default_rng(5).random((S,S)).astype('f4'); st=cv2.GaussianBlur(r,(0,0),1.1)-.5; col*=(1+st*1.5*np.clip(f*2,0,1))[...,None]
    c8=(np.clip(col,0,1)*255).astype('u1'); bad=(mk==0).astype('u1'); k=np.ones((3,3),'u1')
    for _ in range(6): # bleed gutters
        d=cv2.dilate(c8,k); c8=np.where(bad[...,None]>0,d,c8); bad=cv2.erode(bad,k)
    nr=cv2.resize(tx['nrm'][...,:3],(S,S),interpolation=cv2.INTER_AREA); ro=cv2.resize(tx['orm'][...,1],(S,S),interpolation=cv2.INTER_AREA) if tx['orm'] is not None else np.full((S,S),200,'u1')
    half=lambda a: cv2.resize(a,(1024,1024),interpolation=cv2.INTER_AREA); cv2.imwrite(TO+sid+'_a2k.png',c8,[16,1]); cv2.imwrite(TO+sid+'_a.png',half(c8),[16,1]); cv2.imwrite(TO+sid+'_n.png',half(np.dstack([ro,nr[...,1],nr[...,2]])),[16,1])
if __name__=='__main__':
    nt='-notex' in sys.argv
    for s in [a for a in sys.argv[1:] if a[0]!='-'] or list(SRC):
        try: m=bind(s,not nt); print(s,'back %.2f hl %.2f'%(m['back'],m['hl']),flush=True)
        except Exception as e:
            import traceback; print('FAIL',s,traceback.format_exc()[-600:],flush=True)
