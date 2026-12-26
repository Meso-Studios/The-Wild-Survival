import warnings; warnings.filterwarnings('ignore')
# Original music for the game, played with VSCO-2 CE samples (CC0). Writes public/music/*.mp3
import numpy as np, os, re, glob, subprocess, sys
from scipy.io import wavfile
from scipy.signal import fftconvolve, butter, sosfilt
SR=44100; V='/home/claude/raw/vsco/'; O='/home/claude/game/public/music/'; os.makedirs(O,exist_ok=True); rng=np.random.default_rng(11)
NN={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def mid(s): m=re.match(r'([A-G])([#b]?)(-?\d)',s); return NN[m[1]]+(m[2]=='#')-(m[2]=='b')+12*(int(m[3])+1)
def rd(p):
    try: sr,x=wavfile.read(p)
    except Exception: subprocess.run(['ffmpeg','-y','-loglevel','error','-i',p,'-ar','44100','-c:a','pcm_s16le','/tmp/fixw.wav']); sr,x=wavfile.read('/tmp/fixw.wav')
    x=x.astype('f4')/(32768 if x.dtype==np.int16 else 2147483648 if x.dtype==np.int32 else 1); x=x if x.ndim>1 else np.column_stack([x,x]); x=x[:,:2]
    m=np.abs(x).max(1); th=m.max()*.02; i=np.argmax(m>th); x=x[max(0,i-200):]; 
    if sr!=SR: n=int(len(x)*SR/sr); t=np.arange(n)*sr/SR; x=np.column_stack([np.interp(t,np.arange(len(x)),x[:,c]) for c in (0,1)])
    return x
def pitch(x,guess):
    y=x[int(.25*SR):int(.25*SR)+16384,0]; 
    if len(y)<8192: return guess
    y=y*np.hanning(len(y)); S=np.abs(np.fft.rfft(y,65536))**2; ac=np.fft.irfft(S)[:3000]; c=[]
    for m in (guess+12,guess,guess-12):
        L=SR/(440*2**((m-69)/12)); c.append((ac[int(L*.97):int(L*1.03)+2].max()/ac[0] if L<2900 else -1,m))
    top=max(v for v,_ in c); return next(m for v,m in c if v>=.86*top)
class Ins:
    def __init__(s,pat,oct=None,gain=1,maxv=99):
        s.z=[]; fs=sorted(glob.glob(V+pat)); 
        for f in fs:
            m=re.search(r'_([A-G]#?)(-?\d)(?:_|\.)',os.path.basename(f)); 
            if not m: continue
            v=re.search(r'_v(\d)',f); s.z.append([mid(m[1]+m[2]),int(v[1]) if v else 2,f,None])
        if oct is None and s.z:
            z=s.z[len(s.z)//2]; o=[pitch(rd(q[2]),q[0])-q[0] for q in s.z[::max(1,len(s.z)//6)]]; oct=int(np.median(o)); 
        s.oct=oct or 0; 
        for z in s.z: z[0]+=s.oct
        s.gain=gain; print(pat,len(s.z),'shift',s.oct,'range',min(z[0] for z in s.z),max(z[0] for z in s.z))
    def note(s,m,dur,vel=.7,att=.02,rel=.5):
        vs=sorted({z[1] for z in s.z}); want=vs[min(len(vs)-1,int(vel*len(vs)))]; z=min(s.z,key=lambda z:abs(z[0]-m)*10+abs(z[1]-want)); 
        if z[3] is None: z[3]=rd(z[2])
        x=z[3]; pk=np.sqrt((x[:SR*2]**2).mean())+1e-4; r=2**((m-z[0])/12); n=int((dur+rel)*SR); need=int(n*r)+4
        if need>len(x): # crossfade loop the steady part
            a,b=int(len(x)*.35),int(len(x)*.80); L=b-a; f=int(L*.35); w=np.linspace(0,1,f)[:,None]; seg=x[a:b].copy(); out=[x[:b]]; 
            while sum(map(len,out))<need: nx=x[a:b].copy(); last=out[-1]; last=last.copy(); last[-f:]=last[-f:]*np.cos(w*np.pi/2)+nx[:f]*np.sin(w*np.pi/2); out[-1]=last; out.append(nx[f:])
            x=np.vstack(out)
        t=np.arange(n)*r; y=np.column_stack([np.interp(t,np.arange(len(x)),x[:,c]) for c in (0,1)])/pk*.09; e=np.ones(n); A=max(1,int(att*SR)); e[:A]=np.linspace(0,1,A)**1.3; R=int(rel*SR); e[-R:]*=np.cos(np.linspace(0,np.pi/2,R))**1.5; return y*e[:,None]*s.gain*(.25+.75*vel)
class Hits:
    def __init__(s,pat,gain=1): s.f=[f for f in sorted(glob.glob(V+pat)) if 'imp' not in pat or 'v3_rr1' in f]; s.timp='imp' in pat; s.c={}; s.gain=gain; print(pat,len(s.f))
    def note(s,i,dur=3,vel=.8,rate=1,**k):
        f=s.f[i%len(s.f)] if not s.timp else s.f[1]
        if f not in s.c: s.c[f]=rd(f)
        x=s.c[f]
        if s.timp:
            if not hasattr(s,'r'): S=np.abs(np.fft.rfft(x[2000:2000+SR,0]*np.hanning(len(x[2000:2000+SR,0])),SR*4)); fq=np.fft.rfftfreq(SR*4,1/SR); m=(fq>60)&(fq<180); f0=fq[m][S[m].argmax()]; s.r=min((73.42*k/f0 for k in (1,1.5,2)),key=lambda q:abs(np.log(q))); print('timp f0',f0,'rate',s.r)
            rate=s.r
        n=min(int(dur*SR),int(len(x)/rate)-2); t=np.arange(n)*rate; y=np.column_stack([np.interp(t,np.arange(len(x)),x[:,c]) for c in (0,1)]); y/=np.abs(y).max()+1e-4; R=min(n,int(.4*SR)); y[-R:]*=np.linspace(1,0,R)[:,None]; return y*vel*s.gain*.5
class Choir: # soft "ah": many detuned voices through vowel resonances
    gain=1
    def note(s,m,dur,vel=.6,att=1.2,rel=1.6,**k):
        n=int((dur+rel)*SR); t=np.arange(n)/SR; f=440*2**((m-69)/12); out=np.zeros((n,2)); 
        for v in range(9):
            d=rng.normal(0,.0045); vb=np.sin(2*np.pi*(4.6+rng.random())*t+rng.random()*6)*.0035*np.clip(t/1.5,0,1); ph=2*np.pi*np.cumsum(f*(1+d+vb+np.interp(t,np.arange(0,dur+rel+1,.25),np.cumsum(rng.normal(0,.0006,int((dur+rel+1)/.25)+1))[:len(np.arange(0,dur+rel+1,.25))])))/SR+rng.random()*6; y=np.zeros(n)
            for h in range(1,int(min(34,5200/f))):
                w=f*h; a=0
                for F,B,G in ((700,110,1),(1120,130,.55),(2550,190,.22),(3300,260,.12)): a+=G/(1+((w-F)/B)**2)
                y+=np.sin(ph*h)*(a+.03)/h**.35
            p=rng.uniform(.2,.8); out[:,0]+=y*np.cos(p*np.pi/2); out[:,1]+=y*np.sin(p*np.pi/2)
        br=sosfilt(butter(2,[900,3200],'band',fs=SR,output='sos'),rng.normal(0,1,n))*.05; out+=br[:,None]; e=np.ones(n); A=int(att*SR); e[:A]=np.sin(np.linspace(0,np.pi/2,A))**2; R=int(rel*SR); e[-R:]*=np.cos(np.linspace(0,np.pi/2,R))**2; return out/ (np.sqrt((out**2).mean())+1e-6)*.05*e[:,None]*vel
I=dict(horn=Ins('Brass/F Horn/sus/*.wav'),tbn=Ins('Brass/Tenor Trombone/sus/*.wav'),vc=Ins('Strings/Cello Section/susvib/*.wav'),va=Ins('Strings/Viola Section/susvib/*.wav'),vn=Ins('Strings/Violin Section/susVib/*.wav'),cb=Ins('Strings/Solo Contrabass/SusNV/*.wav'),vntr=Ins('Strings/Violin Section/Trem/*.wav'),vctr=Ins('Strings/Cello Section/trem/*.wav'),harp=Ins('Strings/Harp/*.wav'),fl=Ins('Woodwinds/Flute/susvib/*.wav'),cl=Ins('Woodwinds/Clarinet/susLong/*.wav'),solo=Ins('Strings/Solo Violin/Arco Vib/*.wav'),mar=Ins('Percussion/Marimba/*.wav'),glk=Ins('Percussion/Glock/*.wav'),spc=Ins('Strings/Cello Section/spic/*.wav'),spb=Ins('Strings/Solo Contrabass/Spic/*.wav'),spv=Ins('Strings/Viola Section/spic/*.wav'),choir=Choir(),drum=Hits('VSCO 1 Percussion/drums/other/ethnic/giant/mallet/*.wav'),hand=Hits('VSCO 1 Percussion/drums/other/ethnic/giant/hand/*.wav'),congo=Hits('VSCO 1 Percussion/drums/other/ethnic/congo/open/*.wav'),log=Hits('VSCO 1 Percussion/varWood/log_drum/*_mp_*.wav'),cym=Hits('VSCO 1 Percussion/varMetal/Cymbals/susp/*.wav'),gong=Hits('VSCO 1 Percussion/varMetal/Gong/*.wav'),shk=Hits("VSCO 1 Percussion/varWood/Camo*/*.wav"),timp=Hits('Percussion/Timpani/*.wav'))
PAN=dict(horn=-.35,tbn=.35,vc=.35,va=.12,vn=-.4,cb=.45,vntr=-.4,vctr=.35,harp=-.55,fl=.08,cl=.22,solo=-.15,mar=.4,glk=-.3,spc=.35,spb=.45,spv=.1,choir=0,drum=0,hand=.15,congo=-.3,log=.45,cym=.2,gong=-.2,shk=-.5,timp=.1)
REV=dict(horn=.55,tbn=.5,choir=.7,fl=.55,harp=.45,drum=.4,glk=.6,solo=.5,cl=.5,vn=.42,shk=.25,log=.35)
class Song:
    def __init__(s,bpm,beats): s.b=60/bpm; s.T=beats*s.b; s.n=int((s.T+7)*SR); s.dry=np.zeros((s.n,2)); s.wet=np.zeros((s.n,2))
    def put(s,y,t,ins,g=1):
        i=int(max(0,t+rng.normal(0,.008))*SR); y=y[:max(0,s.n-i)]*g; p=PAN.get(ins,0); y=y*np.array([np.sqrt(.5*(1-p)),np.sqrt(.5*(1+p))])*1.3; s.dry[i:i+len(y)]+=y; s.wet[i:i+len(y)]+=y*REV.get(ins,.36)
    def line(s,ins,start,seq,vel=.6,g=1,leg=1.05,att=.08,rel=.6): # "D4:2 A4:1.5 r:1"
        t=start
        for tok in seq.split():
            n,d=tok.split(':'); d=float(d)
            if n!='r':
                for q in n.split('+'): s.put(I[ins].note(mid(q),d*s.b*leg,np.clip(vel+rng.normal(0,.04),.1,1),att=att,rel=rel),t*s.b,ins,g)
            t+=d
        return t
    def hit(s,ins,beats,i=0,vel=.7,g=1,dur=3,rate=1):
        for k,b in enumerate(beats): s.put(I[ins].note(i+k if True else i,dur,vel=np.clip(vel+rng.normal(0,.05),.05,1),rate=rate),b*s.b,ins,g)
    def done(s,name,secs=5.2,wet=1.0,lp=6500,loop=True):
        n=int(secs*SR); t=np.arange(n)/SR; ir=np.column_stack([rng.normal(0,1,n)*np.exp(-t*6.9/secs) for _ in range(2)]); ir=sosfilt(butter(2,lp,'low',fs=SR,output='sos'),ir,axis=0); ir=sosfilt(butter(1,180,'high',fs=SR,output='sos'),ir,axis=0); d=int(.024*SR); ir=np.vstack([np.zeros((d,2)),ir]); ir[:int(.09*SR)]*=.6; ir/=np.sqrt((ir**2).sum(0))
        w=np.column_stack([fftconvolve(s.wet[:,c],ir[:,c])[:s.n] for c in (0,1)]); x=s.dry+w*1.25*wet; N=int(s.T*SR)
        if loop: tail=x[N:].copy(); x=x[:N]; x[:len(tail)]+=tail   # wrap the tail so it loops with no gap
        else: x[-SR*3:]*=np.linspace(1,0,SR*3)[:,None]
        x=sosfilt(butter(1,32,'high',fs=SR,output='sos'),x,axis=0); x*=.9/np.percentile(np.abs(x),99.97); x=np.tanh(x*1.05)*.88; wavfile.write('/tmp/m.wav',SR,(x*32000).astype('i2')); subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/tmp/m.wav','-c:a','libmp3lame','-b:a','128k',O+name+'.mp3']); print(name,round(len(x)/SR,1),'s',os.path.getsize(O+name+'.mp3')>>10,'KB',flush=True)
def pads(s,start,ch,vel=.4,bar=4,ins=('cb','vc','va','vn'),g=1,att=.9):
    for k,c in enumerate(ch):
        for i,n in zip(ins,c.split()):
            for q in n.split('+'): 
                if q!='-': s.put(I[i].note(mid(q),bar*s.b*1.08,vel+rng.normal(0,.03),att=att,rel=1.3),(start+k*bar)*s.b,i,g)
def arp(s,start,ch,vel=.4,g=1,ins='harp',pat=(0,1,2,3,4,3,2,1),step=.5):
    for k,c in enumerate(ch):
        N=c.split()
        for j,p in enumerate(pat): s.put(I[ins].note(mid(N[p%len(N)]),2.6,np.clip(vel+rng.normal(0,.05)+.08*(j==0),.1,1),att=.002,rel=1.2),(start+k*len(pat)*step+j*step)*s.b,ins,g)
def theme():
    s=Song(58,40*4); q=4
    A=['D2 A2 D3+F3 A3','D2 A2 C3+E3 A3','Bb1 F2 D3 F3+Bb3','C2 G2 C3+E3 G3']; B_=['D2 A2 F3 D4','A1 E2 C3+E3 C4','Bb1 F2 D3+F3 Bb3','F2 C3 A3 F4','G1 G2 D3+Bb3 G4','D2 A2 F3+A3 D4','Bb1 F2 D3 F4','A1 E2 A2+C#3 E4']
    s.put(I['gong'].note(3,7,.35),0,'gong'); s.line('choir',0,'D3+A3:16 D3+A3:8 C3+G3:8',.45,1.0,att=2.5,rel=3)
    pads(s,0,A,.16); arp(s,8,['D3 A3 D4 F4 A4']*1+['Bb2 F3 Bb3 D4 F4','C3 G3 C4 E4 G4'],.30)
    s.hit('drum',[0,14.5,15,16],0,.42,dur=5); 
    t=16; pads(s,t,A+A,.24); arp(s,t,['D3 A3 D4 F4 A4','A2 E3 A3 C4 E4','Bb2 F3 Bb3 D4 F4','C3 G3 C4 E4 G4']*2,.34)
    s.line('horn',t,'D3:2 A3:1.5 G3:.5 F3:1 G3:1 A3:2 C4:2 B3:1 G3:1 A3:4 D3:2 A3:1.5 C4:.5 D4:2 C4:1 A3:1 G3:1.5 F3:.5 E3:1 C3:1 D3:4',.55,1.15,att=.10,rel=.9); s.line('choir',t+16,'D3+A3:4 A3+E4:4 Bb3+D4:4 G3+C4:4',.42,att=1.4)
    s.hit('drum',[t+15,t+16,t+24,t+31,t+31.5],1,.5,dur=5)
    t=48; pads(s,t,B_,.42,att=.6); arp(s,t,['D3 A3 D4 F4 A4','A2 E3 A3 C4 E4','Bb2 F3 Bb3 D4 F4','F2 C3 F3 A3 C4','G2 D3 G3 Bb3 D4','D3 A3 D4 F4 A4','Bb2 F3 Bb3 D4 F4','A2 E3 A3 C#4 E4'],.38)
    s.line('vn',t,'F5:3 E5:1 E5:2 C5:2 D5:2 F5:1 E5:1 C5:4 Bb4:2 D5:2 F5:2 A5:2 G5:1.5 F5:.5 D5:2 E5:4',.55,1.0,att=.25,rel=.8); s.line('va',t,'A4:4 A4:2 G4:2 F4:4 A4:4 G4:4 A4:4 Bb4:4 C#5:4',.4,.8,att=.4)
    s.line('horn',t+16,'D3:3 G3:1 F3:2 D4:2 D4:1.5 C4:.5 Bb3:2 A3:4',.6,1.0,att=.12,rel=.9); s.hit('cym',[t+13],4,.4,dur=6); s.hit('drum',[t+i for i in (0,3,4,8,11,12,16,19,20,24,27,28,29,30,30.5,31,31.5)],2,.6,dur=4); s.hit('timp',[t,t+8,t+16,t+24],0,.5,dur=4)
    t=80; pads(s,t,B_[:4]+['G1 G2 Bb3+D4 G4','A1 E2 C#4 A4','D2 A2 F3+A3 F4+A4','D2 A2 F3+A3 D4'],.62,att=.35); s.line('choir',t,'D4+A3+F4:4 C4+E4+A3:4 D4+F4+Bb3:4 C4+F4+A3:4 D4+G4+Bb3:4 C#4+E4+A3:4 D4+F4+A3:8',.62,1.25,att=.7)
    s.line('horn',t,'D4:2 A3:1 D4:1 E4:2 C4:2 F4:2 E4:1 D4:1 C4:4 D4:2 G3:2 A3:2 C#4:2 D4:8',.85,1.35,att=.06,rel=1.0); s.line('tbn',t,'D3:4 A2:4 Bb2:4 F2:4 G2:4 A2:4 D3:8',.6,.9,att=.15); s.line('vn',t,'A5:4 G5:2 E5:2 F5:4 A5:4 Bb5:2 A5:1 G5:1 E5:4 D5:8',.7,1.0,att=.2)
    s.hit('drum',[t+i for i in range(0,28,2)]+[t+i+1.5 for i in range(0,28,4)]+[t+27,t+27.5],3,.8,dur=4); s.hit('timp',[t+i for i in (0,4,8,12,16,20,24)],0,.7,dur=4); s.hit('cym',[t-1.6,t+14.4],8,.55,dur=7); s.hit('gong',[t],6,.45,dur=7)
    t=112; pads(s,t,A+A[:3]+['A1 E2 C3+E3 A3'],.22); arp(s,t,['D3 A3 D4 F4 A4','A2 E3 A3 C4 E4','Bb2 F3 Bb3 D4 F4','C3 G3 C4 E4 G4']*2,.3); s.line('fl',t,'D5:2 A5:1.5 G5:.5 F5:1 G5:1 A5:2 C6:2 B5:1 G5:1 A5:4 r:16',.4,.8,att=.08); s.line('cl',t+16,'D4:2 A4:1.5 C5:.5 D5:2 C5:1 A4:1 G4:1.5 F4:.5 E4:1 C4:1 D4:4',.4,.85,att=.09); s.line('choir',t+16,'D3+A3:8 C3+G3:4 A2+E3:4',.35,att=2)
    t=144; pads(s,t,['D2 A2 D3 A3','D2 A2 D3 A3','Bb1 F2 D3 F3','A1 E2 A2 E3'],.15); arp(s,t,['D3 A3 D4 F4 A4']*2,.22); s.line('horn',t+4,'D3:3 A3:1 G3:4',.3,.9,att=.3,rel=1.6); s.hit('drum',[t,t+15],0,.32,dur=5); s.done('theme',6.0,1.05)
def forest():
    s=Song(66,24*4); c=['G1 D2 B2+D3 G3','E2 B2 G3 B3','C2 G2 E3 G3','D2 A2 F#3 A3','G1 D2 B2 D4','B1 F#2 D3 F#3','C2 G2 E3+G3 C4','D2 A2 D3 A3']; pads(s,0,c*3,.20,att=1.4)
    h=['G2 D3 G3 B3 D4','E3 B3 E4 G4 B4','C3 G3 C4 E4 G4','D3 A3 D4 F#4 A4','G2 D3 G3 B3 D4','B2 F#3 B3 D4 F#4','C3 G3 C4 E4 G4','D3 A3 D4 E4 A4']; arp(s,0,h*3,.28); s.line('fl',32,'B4:1 D5:1 G5:2 F#5:1 E5:1 B4:2 E5:1.5 D5:.5 C5:1 G4:1 A4:4 B4:1 D5:1 G5:1.5 A5:.5 B5:2 A5:1 F#5:1 G5:2 E5:1 C5:1 D5:4',.42,.9); s.line('horn',64,'G3:3 D3:1 E3:2 G3:2 C4:3 B3:1 A3:4 G3:2 B3:2 D4:2 B3:2 C4:2 G3:2 A3:4',.36,.9,att=.2); s.line('vn',64,'B4:4 B4:4 G4:4 F#4:4 D5:4 F#5:4 E5:4 D5:4',.28,.7,att=.8); s.line('cl',0,'r:16 G4:3 A4:1 B4:4 E4:4 D4:4',.3,.8,att=.2); s.done('forest',4.6)
def snow():
    s=Song(52,22*4); c=['A1 E2 A3 E4','F2 C3 A3 C4','C2 G2 E3 G3','G1 D2 B2 D4','A1 E2 C3 E4','F1 C3 A3 F4','D2 A2 F3 A3','E2 B2 E3 G#3']; pads(s,0,(c*3)[:22],.17,att=1.8); s.line('vntr',0,'E5:8 C5:8 E5:8 F5:4 E5:4 r:16 E5+A5:8 C5+G5:8 D5:8 E5:8',.18,.55,att=2,rel=2)
    g='E5:1 A5:1 B5:2 C6:1.5 B5:.5 A5:2 G5:1 E5:3 D5:4'; s.line('glk',16,g+' '+'E5:1 A5:1 C6:2 E6:3 D6:1 C6:2 A5:2 B5:4',.35,.55,att=.002,rel=2); arp(s,0,[' '.join(x) for x in [['A2','E3','A3','C4','E4'],['F2','C3','F3','A3','C4'],['C3','G3','C4','E4','G4'],['G2','D3','G3','B3','D4']]]*5,.2); s.line('vc',48,'A2:3 C3:1 F3:4 E3:3 D3:1 B2:4 C3:2 E3:2 A3:4 F3:2 D3:2 E3:4',.42,1.1,att=.25,rel=1); s.line('choir',32,'A3+E4:8 G3+C4:4 G3+D4:4 A3+C4:8 F3+A3:4 E3+B3:4 A3+E4:8 G3+E4:8',.36,1,att=2.4,rel=2.6); s.hit('drum',[0,32,64],0,.28,dur=6); s.done('snow',7.0,1.25)
def jungle():
    s=Song(84,32*4); pat=(0,2,1,3,2,4,1,3); h=['E2 B2 E3 G3 B3','E2 B2 E3 G3 A3','A2 E3 A3 C4 E4','B2 F#3 B3 D4 F#4']; arp(s,0,h*8,.34,1.0,'mar',pat); pads(s,0,['E1+E2 B2 G3 -','- - - -','A1 E2 C3+E3 -','B1 F#2 D3 -']*8,.16,att=1.6); L=[]
    for b in range(32): L+=[b*4,b*4+1.5,b*4+2.5]+([b*4+3.5] if b%2 else [])
    s.hit('log',L,0,.34,.8,dur=1.5); s.hit('congo',[b*4+x for b in range(4,32) for x in (.5,1,2,3,3.5)],0,.26,.75,dur=1.2); s.hit('shk',[b*.5 for b in range(16,256)],0,.10,.6,dur=.4); s.hit('drum',[b*4 for b in range(8,32,2)],0,.34,dur=3)
    s.line('fl',32,'B4:1 D5:.5 E5:2.5 G5:1 F#5:.5 E5:.5 D5:2 E5:3 C5:1 B4:4 r:4 E5:1 G5:1 A5:2 B5:1.5 A5:.5 G5:1 E5:1 F#5:4 r:12',.42,.9,att=.05); s.line('fl',96,'E5:.5 G5:.5 B5:3 A5:1 G5:1 E5:2 C5:2 D5:1 E5:1 F#5:4 r:8',.38,.8,att=.05); s.line('cl',64,'E4:3 G4:1 A4:4 C5:2 A4:2 B4:4 E4:3 D4:1 E4:4 A3:4 B3:4',.36,.9); s.line('choir',64,'E3+B3:8 A3+E4:4 B3+F#4:4 E3+B3:8 A3+C4:4 B3+D4:4',.3,.9,att=1.6); s.done('jungle',3.2,.8)
def desert():
    s=Song(60,24*4); 
    for k in range(6): s.line('cb',k*16,'D1:16',.22,.9,att=2,rel=2) if False else s.line('vc',k*16,'D2+A2:16',.20,1,att=2,rel=2.4)
    s.line('solo',8,'D4:2 Eb4:.5 F#4:.5 G4:3 F#4:.5 Eb4:.5 D4:5 r:4 A4:2 Bb4:1 A4:.5 G4:.5 F#4:1 Eb4:1 D4:6 r:4',.42,.9,att=.09,rel=.7); s.line('cl',44,'D4:1 F#4:1 G4:1.5 A4:.5 Bb4:2 A4:2 C5:1 Bb4:.5 A4:.5 G4:1 F#4:1 Eb4:2 D4:6 r:4',.40,1,att=.07); s.line('solo',68,'A4:1 D5:3 C5:.5 Bb4:.5 A4:1 G4:1 A4:4 Bb4:1 A4:1 G4:1 F#4:1 Eb4:1 F#4:1 D4:8',.46,.9,att=.08); s.line('choir',32,'D3+A3:8 Eb3+Bb3:4 D3+A3:4 G3+D4:8 F#3+A3:8 D3+A3:8 C3+G3:4 D3+A3:4',.34,1,att=2)
    H=[b*4+x for b in range(6,24) for x in (0,1.5,2.5,3)]; s.hit('hand',H,0,.36,.9,dur=1.8); s.hit('congo',[b*4+x for b in range(10,24) for x in (.75,1.75,3.5,3.75)],1,.2,.7,dur=1); s.hit('drum',[24+8*i for i in range(9)],0,.34,dur=4); s.hit('shk',[40+i*.5 for i in range(112)],0,.07,.5,dur=.4); s.hit('gong',[0,48],2,.26,dur=7); arp(s,64,['D3 A3 D4 F#4 A4','Eb3 Bb3 Eb4 G4 Bb4','D3 A3 D4 F#4 A4','C3 G3 C4 Eb4 G4']*2,.24); s.done('desert',4.2,.9)
def battle():
    s=Song(138,32*4); o=['D2','D2','F2','D2','G2','D2','Ab2','G2']; 
    for b in range(32):
        r={0:0,1:0,2:-2,3:1}[(b//4)%4]
        for j in range(8): m=mid(o[j])+r; ac=.85 if j in(0,3,6) else .5; s.put(I['spc'].note(m,.22,ac,att=.002,rel=.12),(b*4+j*.5)*s.b,'spc',.9); s.put(I['spb'].note(m-12,.24,ac,att=.002,rel=.12),(b*4+j*.5)*s.b,'spb',.8)
        if b>=8:
            for j in (0,1,2,3,4,5,6,7): s.put(I['spv'].note(m+12+(0 if j%2 else 7),.18,.55,att=.002,rel=.1),(b*4+j*.5)*s.b,'spv',.6)
    s.hit('drum',[b*4+x for b in range(32) for x in (0,1.5,2.5,3)],0,.85,1.2,dur=2.5); s.hit('hand',[b*4+x for b in range(4,32) for x in (.5,1,2,3.25,3.5,3.75)],0,.5,.9,dur=1.2); s.hit('timp',[b*4 for b in range(0,32,2)],0,.8,dur=2); s.hit('cym',[30.5,62.5,94.5],8,.6,dur=4)
    s.line('tbn',32,'D3:6 F3:2 Eb3:8 D3:6 C3:2 D3:8 D3:6 Ab3:2 G3:8 F3:4 Eb3:4 D3:8',.85,1.1,att=.04); s.line('horn',64,'A3:3 Bb3:1 A3:4 D4:3 C4:1 Bb3:4 A3:3 F3:1 G3:4 Ab3:4 A3:4',.9,1.2,att=.04); s.line('horn',96,'D4:3 Eb4:1 D4:4 F4:3 Eb4:1 D4:4 C4:4 Bb3:4 A3:8',.9,1.2,att=.04); s.line('choir',64,'D3+A3+D4:8 Eb3+Bb3:8 D3+A3:8 C3+G3:8 D3+A3+F4:8 Eb3+Bb3+G4:8 F3+C4+A4:8 A3+C#4+E4:8',.7,1.2,att=.3,rel=.8); s.line('vntr',32,'D5:8 Eb5:8 D5:8 C5:8 D5:8 Eb5:8 F5:8 E5:8 A5:8 Bb5:8 A5:8 C#6:8',.5,.7,att=.2); s.done('battle',2.6,.7)
for f in (sys.argv[1:] or ['theme','forest','snow','jungle','desert','battle']): globals()[f]()
