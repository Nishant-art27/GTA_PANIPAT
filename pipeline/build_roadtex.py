"""Road textures: data/raw/road_tex/*.jpg (Poly Haven, CC0, 1K) + own procedural ones -> web/assets/roads/
c<k>.webp colour (sRGB), d<k>.webp R,G = normal x,y  B = roughness.  mask.webp R cracks, G oil and stains, B sand drift noise.  road.json layer list with size (m) and mean colour (linear)."""
import os,json,numpy as np
from PIL import Image
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')); R='data/raw/road_tex/'; O='web/assets/roads/'; os.makedirs(O,exist_ok=True); N=1024; rng=np.random.default_rng(7)
def im(f): return np.asarray(Image.open(R+f).convert('RGB').resize((N,N),Image.LANCZOS),dtype=np.float32)/255
def lin(c): return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def srgb(c): c=np.clip(c,0,1); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def noise(f,seed,oct=5,p=.5):
    """tileable value noise 0..1, f cells per tile"""
    r=np.random.default_rng(seed); out=np.zeros((N,N)); amp=1; tot=0
    for o in range(oct):
        n=f*2**o; 
        if n>N//2: break
        g=r.random((n,n)); x=np.arange(N)/N*n; i=x.astype(int); t=x-i; t=t*t*(3-2*t); a=g[i%n][:,i%n]; b=g[i%n][:,(i+1)%n]; c=g[(i+1)%n][:,i%n]; d=g[(i+1)%n][:,(i+1)%n]; out+=amp*((a*(1-t)+b*t)*(1-t[:,None])+(c*(1-t)+d*t)*t[:,None]); tot+=amp; amp*=p
    return out/tot
def save(a,name,q=88): Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(O+name,quality=q,method=6)
layers=[]
def layer(name,c,n,rough,size,ao=None):
    k=len(layers); l=lin(c)
    if ao is not None: l=l*(.35+.65*ao[...,None])
    save(srgb(l),f'c{k}.webp',86); save(np.dstack([n[...,0],n[...,1],rough]),f'd{k}.webp',88); layers.append(dict(name=name,size=size,mean=[round(float(v),4) for v in l.reshape(-1,3).mean(0)]))
def ph(n,size,flat=0):
    c=im(n+'_c.jpg')
    if flat: # take out slow brightness changes so that the tiling does not show
        l=lin(c); g=l.mean(2); f=np.fft.rfft2(g); ky=np.fft.fftfreq(N)[:,None]*N; kx=np.fft.rfftfreq(N)[None]*N; low=np.fft.irfft2(f*np.exp(-(kx**2+ky**2)/(2*flat**2)),(N,N)); c=srgb(l*(g.mean()/np.maximum(low,1e-3))[...,None])
    layer(n,c,im(n+'_n.jpg'),im(n+'_r.jpg')[...,0],size,im(n+'_a.jpg')[...,0])
ph('asphalt_02',3.0,2); ph('asphalt_04',4.0,2); ph('cracked_concrete_02',2.6,1.5)
# --- zigzag interlocking paver, the block seen on every Indian footpath: 200 x 100 mm (own work)
S=1.6; H=.1; L=.2; y,x=np.mgrid[0:N,0:N]/N*S; tri=lambda t:np.abs((t%1)*2-1)*2-1
a=.011; v=(y+a*tri(x/(L/2)))/H; row=np.floor(v); fy=v-row; sh=(row%2)*.5; u=(x+a*tri(y/(H*2)+.25)+sh*L)/L; col=np.floor(u); fx=u-col
dist=np.minimum(np.minimum(fy,1-fy)*H,np.minimum(fx,1-fx)*L); nx_,ny_=round(S/L),round(S/H); idx=((row%ny_)*nx_+(col%nx_)).astype(int); r1=rng.random(nx_*ny_)[idx]; r2=rng.random(nx_*ny_)[idx]
fine=noise(128,3,3); h=np.clip((dist-.0015)/.006,0,1); h=h*h*(3-2*h); hh=h*.006+fine*.0012+(r2-.5)*.0016*h
gx=(np.roll(hh,-1,1)-np.roll(hh,1,1))/(2*S/N); gy=(np.roll(hh,-1,0)-np.roll(hh,1,0))/(2*S/N); nz=1/np.sqrt(1+gx**2+gy**2); nor=np.dstack([-gx*nz*.5+.5,gy*nz*.5+.5,nz*.5+.5])
base=np.array([.36,.34,.31]); tone=(.8+.35*r1+.25*(fine-.5)+.25*(noise(6,5)-.5)); c=base*tone[...,None]; joint=np.array([.13,.11,.085]); c=c*h[...,None]+joint*(1-h[...,None])*(.7+.6*fine[...,None]); layer('zigzag paver (own)',srgb(c),nor,.78+.2*(1-h),S)
ph('dirt_floor',3.0,2); ph('gravelly_sand',2.48,2); ph('concrete_wall_006',3.0)
# --- masks
def cracks(n,seed,w,warp):
    """thin lines between warped Voronoi cells, tileable"""
    r=np.random.default_rng(seed); p=r.random((n,2)); X,Y=np.meshgrid(np.arange(N)/N,np.arange(N)/N); X=X+(noise(7,seed+1)-.5)*warp+(noise(40,seed+3,3)-.5)*warp*.28; Y=Y+(noise(7,seed+2)-.5)*warp+(noise(40,seed+4,3)-.5)*warp*.28
    d1=np.full((N,N),9.);d2=d1.copy()
    for a,b in p:
        dx=(X-a+.5)%1-.5; dy=(Y-b+.5)%1-.5; d=np.hypot(dx,dy); m=d<d1; d2=np.where(m,d1,np.minimum(d2,d)); d1=np.where(m,d,d1)
    return np.clip(1-(d2-d1)/w,0,1)
sel=np.clip((noise(4,11,4)-.50)*7,0,1); al=cracks(150,21,.0032,.05)*np.clip((noise(3,12,4)-.60)*10,0,1); big=cracks(9,31,.0024,.17)*sel; K=np.clip(np.maximum(big,al*.9),0,1)
G=np.clip((noise(9,41,4)-.60)*5,0,1)*.55
for i in range(150): # oil drips
    a,b=rng.random(2); rr=rng.uniform(.0015,.009)*(1 if i%6 else 2.4); X,Y=np.meshgrid((np.arange(N)/N-a+.5)%1-.5,(np.arange(N)/N-b+.5)%1-.5); G=np.maximum(G,np.clip(1.4-np.hypot(X*rng.uniform(.7,1.3),Y)/rr,0,1)*rng.uniform(.4,1))
save(np.dstack([K,G,noise(5,51,7,.62)]),'mask.webp',88)
json.dump(dict(layers=layers,mask=8.0),open(O+'road.json','w'))
open(O+'CREDITS.txt','w').write('''Road textures. Colour, normal, roughness and ambient occlusion maps from Poly Haven (polyhaven.com), all CC0 1.0 (public domain):
asphalt_02 (Rob Tuytel), asphalt_04 (Jenelle van Heerden, Sergej Majboroda), cracked_concrete_02 (Charlotte Baglioni), dirt_floor (eye-candy.xyz), gravelly_sand (Dario Barresi), concrete_wall_006 (Dario Barresi, Charlotte Baglioni)
Zigzag paver blocks, crack / oil / sand masks: made for this project by pipeline/build_roadtex.py.
''')
print([(l['name'],l['mean']) for l in layers],sum(os.path.getsize(O+f) for f in os.listdir(O))/1e6,'MB')
