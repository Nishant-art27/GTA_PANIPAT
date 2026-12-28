"""Vikas Nagar tracing helper: satellite picture resampled to our own metric grid (x east, z south), so 1 px = a fixed number of metres.
The imagery is used for checking and tracing only, it is never shipped with the app.
usage as a module: mosaic(x0,z0,x1,z1,res,zoom) -> uint8 rgb array [row=z, col=x]"""
import os,math,urllib.request,concurrent.futures as cf,numpy as np
from PIL import Image
from geo import to_ll
CACHE='data/check/tiles'
def _get(z,x,y):
    f=f'{CACHE}/{z}_{x}_{y}.jpg'
    if not os.path.exists(f):
        os.makedirs(CACHE,exist_ok=True)
        r=urllib.request.Request(f'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',headers={'User-Agent':'city-map-builder/1.0'})
        for k in range(3):
            try: b=urllib.request.urlopen(r,timeout=30).read(); break
            except Exception:
                if k==2: raise
        t=f'{f}.{os.getpid()}.tmp'; open(t,'wb').write(b); os.replace(t,f)
    return np.asarray(Image.open(f).convert('RGB'))
def mosaic(x0,z0,x1,z1,res=0.25,zoom=19):
    n=2**zoom*256; W=int(round((x1-x0)/res)); H=int(round((z1-z0)/res))
    lon=np.array([to_ll(x0+(i+.5)*res,0)[1] for i in range(W)]); lat=np.array([to_ll(0,z0+(j+.5)*res)[0] for j in range(H)])
    px=(lon+180)/360*n-.5; s=np.radians(lat); py=(1-np.arcsinh(np.tan(s))/math.pi)/2*n-.5
    ax,ay=int(px[0]//256),int(py[0]//256); bx,by=int((px[-1]+1)//256),int((py[-1]+1)//256)
    big=np.zeros(((by-ay+1)*256,(bx-ax+1)*256,3),np.uint8); jobs=[(x,y) for x in range(ax,bx+1) for y in range(ay,by+1)]
    with cf.ThreadPoolExecutor(6) as ex:
        for (x,y),t in zip(jobs,ex.map(lambda q:_get(zoom,*q),jobs)): big[(y-ay)*256:(y-ay+1)*256,(x-ax)*256:(x-ax+1)*256]=t
    px-=ax*256; py-=ay*256; ix=np.floor(px).astype(int); iy=np.floor(py).astype(int); fx=(px-ix)[None,:,None].astype(np.float32); out=np.empty((H,W,3),np.uint8)
    for a in range(0,H,512):
        q=iy[a:a+512]; fy=(py[a:a+512]-q)[:,None,None].astype(np.float32); f=lambda r,c:big[r][:,c].astype(np.float32)
        out[a:a+512]=np.clip((f(q,ix)*(1-fx)+f(q,ix+1)*fx)*(1-fy)+(f(q+1,ix)*(1-fx)+f(q+1,ix+1)*fx)*fy+.5,0,255).astype(np.uint8)
    return out
