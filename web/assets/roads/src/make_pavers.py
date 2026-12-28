"""More block patterns for lanes and footpaths (own work): adds or repaints c7/d7 (rectangular blocks in herringbone) and c8/d8 (hexagons) in web/assets/roads and lists them in road.json.
The other layers come from pipeline/build_roadtex.py; run this one after it.   usage: python make_pavers.py"""
import os,json,numpy as np
from PIL import Image
O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')+'/'; N=1024; rng=np.random.default_rng(23)
def lin(c): return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def srgb(c): c=np.clip(c,0,1); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def noise(f,seed,oct=5,p=.5):
    r=np.random.default_rng(seed); out=np.zeros((N,N)); amp=1; tot=0
    for o in range(oct):
        n=f*2**o
        if n>N//2: break
        g=r.random((n,n)); x=np.arange(N)/N*n; i=x.astype(int); t=x-i; t=t*t*(3-2*t); a=g[i%n][:,i%n]; b=g[i%n][:,(i+1)%n]; c=g[(i+1)%n][:,i%n]; d=g[(i+1)%n][:,(i+1)%n]; out+=amp*((a*(1-t)+b*t)*(1-t[:,None])+(c*(1-t)+d*t)*t[:,None]); tot+=amp; amp*=p
    return out/tot
def save(a,name,q): Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(O+name,quality=q,method=6)
def herring(S,w):
    """2:1 blocks at right angles -> distance to the joint (m), number of the block"""
    n=round(S/w); y,x=np.mgrid[0:N,0:N]/N*n; i=np.floor(x).astype(int); j=np.floor(y).astype(int); fx=x-i; fy=y-j; m=(i-j)%4
    u=np.select([m==0,m==1,m==3],[fx,1+fx,fy],1+fy); v=np.where(m<2,fy,fx); bi=np.where(m==1,i-1,i)%n; bj=np.where(m==2,j-1,j)%n
    return np.minimum(np.minimum(u,2-u),np.minimum(v,1-v))*w,bj*n+bi,n*n
def hexa(S,nx,ny):
    y,x=np.mgrid[0:N,0:N]/N*S; w=S/nx; h=S/ny; d1=np.full((N,N),9.); d2=d1.copy(); id1=np.zeros((N,N),int); c1=np.zeros((N,N,2)); c2=c1.copy()
    for r in range(ny):
        for c in range(nx):
            dx=(x-(c+.5*(r%2)+.25)*w+S/2)%S-S/2; dy=(y-(r+.5)*h+S/2)%S-S/2; d=np.hypot(dx,dy); a=d<d1; b=~a&(d<d2); v=np.dstack([dx,dy])
            d2=np.where(a,d1,np.where(b,d,d2)); c2=np.where(a[...,None],c1,np.where(b[...,None],v,c2)); d1=np.where(a,d,d1); c1=np.where(a[...,None],v,c1); id1=np.where(a,r*nx+c,id1)
    return (d2**2-d1**2)/(2*np.linalg.norm(c1-c2,axis=2)+1e-9),id1,nx*ny
def paver(k,name,S,shape,bevel,seed):
    dist,idx,n=shape; r1=rng.random(n)[idx]; r2=rng.random(n)[idx]; r3=rng.random(n)[idx]; fine=noise(128,seed,3); h=np.clip((dist-.0016)/bevel,0,1); h=h*h*(3-2*h)
    hh=h*.006+fine*.0012+(r2-.5)*.0018*h; gx=(np.roll(hh,-1,1)-np.roll(hh,1,1))/(2*S/N); gy=(np.roll(hh,-1,0)-np.roll(hh,1,0))/(2*S/N); gx=gx+(r1-.5)*.03; gy=gy+(r3-.5)*.03; nz=1/np.sqrt(1+gx**2+gy**2)
    chip=np.clip((noise(40,seed+3,3)-.70)*9,0,1)*np.clip(1-(dist-.002)/.018,0,1); tone=(.80+.34*r1+.25*(fine-.5)+.26*(noise(6,seed+2)-.5))*(1-.45*chip)
    c=np.array([.36,.34,.31])*tone[...,None]; joint=np.array([.13,.11,.085]); c=c*h[...,None]+joint*(1-h[...,None])*(.7+.6*fine[...,None])
    save(srgb(c),f'c{k}.webp',86); save(np.dstack([-gx*nz*.5+.5,gy*nz*.5+.5,np.clip(.78+.2*(1-h),0,1)]),f'd{k}.webp',88); return dict(name=name,size=S,mean=[round(float(v),4) for v in c.reshape(-1,3).mean(0)])
if __name__=='__main__':
    J=json.load(open(O+'road.json')); L=J['layers'][:7]; L.append(paver(7,'rectangular paver, herringbone (own)',1.6,herring(1.6,.1),.0055,61)); L.append(paver(8,'hexagon paver (own)',1.4,hexa(1.4,7,8),.007,71)); J['layers']=L
    json.dump(J,open(O+'road.json.tmp','w')); os.replace(O+'road.json.tmp',O+'road.json'); t=open(O+'CREDITS.txt').read(); a='Rectangular and hexagon paver blocks: made for this project by src/make_pavers.py.\n'
    if a not in t: open(O+'CREDITS.txt','w').write(t.rstrip('\n')+'\n'+a)
    print(L[-2:],[os.path.getsize(O+f'{q}{k}.webp')//1024 for k in(7,8) for q in'cd'],'KB')
