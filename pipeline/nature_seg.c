/* Field parcels from a gradient picture: watershed, then greedy region merging. Compiled and called by build_nature.py */
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <math.h>
static int find(int*p,int i){while(p[i]!=i){p[i]=p[p[i]];i=p[i];}return i;}
int watershed(const uint8_t*g,int w,int h,int32_t*lab){
  int n=w*h,nl=0; int32_t*q=malloc(sizeof(int32_t)*(size_t)n); uint8_t*seen=calloc(n,1); memset(lab,0,sizeof(int32_t)*(size_t)n);
  for(int s=0;s<n;s++){ if(seen[s])continue; int a=0,b=0,ok=1; q[b++]=s; seen[s]=1;            /* flat local minima are the seeds */
    while(a<b){int i=q[a++],x=i%w,y=i/w; for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){ if(!dx&&!dy)continue; int xx=x+dx,yy=y+dy; if(xx<0||yy<0||xx>=w||yy>=h)continue; int j=yy*w+xx; if(g[j]<g[i])ok=0; else if(g[j]==g[i]&&!seen[j]){seen[j]=1;q[b++]=j;}}}
    if(ok){nl++;for(int k=0;k<b;k++)lab[q[k]]=nl;} }
  int32_t*next=malloc(sizeof(int32_t)*(size_t)n),head[256],tail[256]; for(int i=0;i<256;i++)head[i]=tail[i]=-1;
  #define PUSH(j,l) {int L_=(l);next[j]=-1; if(tail[L_]<0)head[L_]=j;else next[tail[L_]]=j; tail[L_]=j;}
  for(int i=0;i<n;i++) if(lab[i]){int x=i%w,y=i/w; if((x&&!lab[i-1])||(x<w-1&&!lab[i+1])||(y&&!lab[i-w])||(y<h-1&&!lab[i+w])) PUSH(i,g[i]);}
  for(int L=0;L<256;){ int i=head[L]; if(i<0){L++;continue;} head[L]=next[i]; if(head[L]<0)tail[L]=-1; int x=i%w,y=i/w,nb[4]={x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1};
    for(int k=0;k<4;k++){int j=nb[k]; if(j<0||lab[j])continue; lab[j]=lab[i]; int l=g[j]>L?g[j]:L; PUSH(j,l);} }
  free(q);free(seen);free(next); return nl; }
typedef struct{int a,b;float c;}E; static int ce(const void*x,const void*y){float a=((E*)x)->c,b=((E*)y)->c;return a<b?-1:a>b;}
/* cost of a border = mean gradient along it + kf * feature distance; small regions are absorbed first */
int merge(int32_t*lab,const uint8_t*g,const float*feat,int nf,int w,int h,int nl,float T,float kf,int minA){
  int n=w*h; int*p=malloc(sizeof(int)*(nl+1)); for(int i=0;i<=nl;i++)p[i]=i; double*F=calloc((size_t)(nl+1)*nf,sizeof(double)),*A=calloc(nl+1,sizeof(double));
  for(int i=0;i<n;i++) if(lab[i]){A[lab[i]]++; for(int f=0;f<nf;f++)F[(size_t)lab[i]*nf+f]+=feat[(size_t)i*nf+f];}
  for(int pass=0;pass<14;pass++){ size_t cap=1<<20,m=0; E*e=malloc(sizeof(E)*cap);
    for(int y=0;y<h;y++)for(int x=0;x<w;x++){int i=y*w+x,a=find(p,lab[i]); for(int k=0;k<2;k++){ if(k==0&&x==w-1)continue; if(k==1&&y==h-1)continue; int j=k?i+w:i+1,b=find(p,lab[j]); if(a==b)continue; if(m==cap){cap*=2;e=realloc(e,sizeof(E)*cap);} e[m].a=a<b?a:b; e[m].b=a<b?b:a; e[m].c=(g[i]>g[j]?g[i]:g[j]); m++; }}
    if(!m){free(e);break;}
    size_t H=1; while(H<m*2)H<<=1; int*tab=malloc(sizeof(int)*H); memset(tab,-1,sizeof(int)*H); E*u=malloc(sizeof(E)*m); int*cnt=malloc(sizeof(int)*m); size_t nu=0;
    for(size_t i=0;i<m;i++){ uint64_t k=((uint64_t)e[i].a*11400714819323198485ull)^((uint64_t)e[i].b*14029467366897019727ull); size_t s=(k>>20)&(H-1); while(tab[s]>=0&&(u[tab[s]].a!=e[i].a||u[tab[s]].b!=e[i].b))s=(s+1)&(H-1); if(tab[s]<0){tab[s]=(int)nu;u[nu]=e[i];cnt[nu]=1;nu++;} else {u[tab[s]].c+=e[i].c;cnt[tab[s]]++;} }
    for(size_t i=0;i<nu;i++){ int a=u[i].a,b=u[i].b; double d=0; for(int f=0;f<nf;f++){double v=F[(size_t)a*nf+f]/A[a]-F[(size_t)b*nf+f]/A[b]; d+=v*v;} float c=u[i].c/cnt[i]+kf*sqrt(d); double s=A[a]<A[b]?A[a]:A[b]; if(s<minA)c*=0.25+0.75*s/minA; u[i].c=c; }
    qsort(u,nu,sizeof(E),ce); int merged=0; uint8_t*lock=calloc(nl+1,1); float t=T*(0.35f+0.65f*(pass+1)/14.f);
    for(size_t i=0;i<nu;i++){ if(u[i].c>t)break; int a=u[i].a,b=u[i].b; if(lock[a]||lock[b])continue; lock[a]=lock[b]=1; p[b]=a; A[a]+=A[b]; for(int f=0;f<nf;f++)F[(size_t)a*nf+f]+=F[(size_t)b*nf+f]; merged++; }
    free(e);free(u);free(cnt);free(tab);free(lock); if(!merged&&pass>10)break; }
  int*re=calloc(nl+1,sizeof(int)),k=0; for(int i=0;i<n;i++){int r=find(p,lab[i]); if(!re[r])re[r]=++k; lab[i]=re[r];}
  free(p);free(F);free(A);free(re); return k; }
