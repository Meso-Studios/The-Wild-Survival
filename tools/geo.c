// gcc -O3 -march=native -shared -fPIC geo.c -o geo.so -lm
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
// distance inside the solid from seed voxels (Dial buckets, 3-4-5 chamfer)
void geodist(const uint8_t*s,int X,int Y,int Z,const int32_t*seed,int ns,float*out){
  long N=(long)X*Y*Z; int32_t*d=malloc(N*4); for(long i=0;i<N;i++) d[i]=1<<29; int MAXB=6; 
  int32_t**bk=malloc(sizeof(void*)*MAXB); int cap[6],cn[6]; for(int i=0;i<MAXB;i++){cap[i]=1<<16;cn[i]=0;bk[i]=malloc(cap[i]*4);}
  #define PUSH(b,v) {int q=(b)%MAXB; if(cn[q]==cap[q]){cap[q]*=2;bk[q]=realloc(bk[q],cap[q]*4L);} bk[q][cn[q]++]=(v);}
  for(int i=0;i<ns;i++) if(seed[i]>=0&&seed[i]<N){d[seed[i]]=0;PUSH(0,seed[i]);}
  int empty=0; for(int c=0;empty<MAXB+1;c++){ int q=c%MAXB; if(!cn[q]){empty++;continue;} empty=0; int n=cn[q]; int32_t*l=malloc(n*4L); memcpy(l,bk[q],n*4L); cn[q]=0;
    for(int t=0;t<n;t++){ int v=l[t]; if(d[v]!=c) continue; int z=v%Z,y=(v/Z)%Y,x=v/(Z*Y);
      for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int e=-1;e<=1;e++){ int k=abs(a)+abs(b)+abs(e); if(!k)continue; int nx=x+a,ny=y+b,nz=z+e; if(nx<0||ny<0||nz<0||nx>=X||ny>=Y||nz>=Z)continue; long u=((long)nx*Y+ny)*Z+nz; if(!s[u])continue; int nd=c+2+k; if(nd<d[u]){d[u]=nd;PUSH(nd,(int32_t)u);} } } free(l); }
  for(long i=0;i<N;i++) out[i]=d[i]>=(1<<29)?1e9f:d[i]/3.0f; free(d); for(int i=0;i<MAXB;i++)free(bk[i]); free(bk); }
// raster per-vertex attributes (C channels) into uv space, with gutter fill
void uvbake(const double*uv,const int64_t*I,long nt,const float*attr,int C,int S,float*out,uint8_t*mask){
  for(long t=0;t<nt;t++){ const int64_t*v=I+t*3; double x[3],y[3]; for(int k=0;k<3;k++){x[k]=uv[v[k]*2]*S-.5;y[k]=uv[v[k]*2+1]*S-.5;} double A=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0]); if(fabs(A)<1e-12)continue;
    int x0=floor(fmin(x[0],fmin(x[1],x[2]))-1),x1=ceil(fmax(x[0],fmax(x[1],x[2]))+1),y0=floor(fmin(y[0],fmin(y[1],y[2]))-1),y1=ceil(fmax(y[0],fmax(y[1],y[2]))+1);
    if(x0<0)x0=0;if(y0<0)y0=0;if(x1>=S)x1=S-1;if(y1>=S)y1=S-1; 
    for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){ double a=((x[1]-i)*(y[2]-j)-(x[2]-i)*(y[1]-j))/A,b=((x[2]-i)*(y[0]-j)-(x[0]-i)*(y[2]-j))/A,c=1-a-b; double e=-0.02; int in=a>=e&&b>=e&&c>=e; if(!in){ if(mask[j*S+i])continue; double m=fmin(a,fmin(b,c)); if(m<-.6)continue; }
      for(int k=0;k<C;k++) out[(j*(long)S+i)*C+k]=a*attr[v[0]*C+k]+b*attr[v[1]*C+k]+c*attr[v[2]*C+k]; mask[j*S+i]=in?255:(mask[j*S+i]?mask[j*S+i]:1); } } }
