"""Ground cover rasters for build_nature.py: real field parcels and colours from Sentinel-2, sharpened with buildings, roads, canopy height and OSM."""
import os,sys,json,math,ctypes,subprocess,time,pickle,numpy as np,rasterio,shapely
from affine import Affine
from rasterio.warp import reproject,Resampling
from rasterio.features import rasterize,shapes
from geo import *
from pack import read_pack
from nature_fetch import CHM,WC,S2,SCENES
X0,Z0,RES,W,H=-7000,-9000,5,2800,3400            # 14 x 17 km at 5 m; row 0 = north
GT=Affine(RES,0,X0,0,RES,Z0); WORK='data/work/nature/'; os.makedirs(WORK,exist_ok=True)
T0=time.time()
def log(*a): print(f'[{time.time()-T0:5.1f}s]',*a,flush=True)
def warp(path,rs=Resampling.cubic,res=RES,w=W,h=H,x0=X0,z0=Z0,dtype='float32'):
    la,lo=to_ll(x0,z0); out=np.zeros((h,w),dtype)
    with rasterio.open(path) as d: reproject(rasterio.band(d,1),out,dst_transform=Affine(res/M_LON,0,lo,0,-res/M_LAT,la),dst_crs='EPSG:4326',resampling=rs,num_threads=3)
    return out
def blur(a,k=1):
    for _ in range(k):
        p=np.pad(a,1,'edge'); a=(p[1:-1,:-2]+2*p[1:-1,1:-1]+p[1:-1,2:])/4; p=np.pad(a,1,'edge'); a=(p[:-2,1:-1]+2*p[1:-1,1:-1]+p[2:,1:-1])/4
    return a.astype(np.float32)
def box(a,r):
    """mean over (2r+1)^2"""
    n=2*r+1; p=np.pad(a.astype(np.float64),((r+1,r),(r+1,r)),'edge').cumsum(0).cumsum(1); return ((p[n:,n:]-p[:-n,n:]-p[n:,:-n]+p[:-n,:-n])/n**2).astype(np.float32)
def down(a,k): h,w=a.shape; return a[:h//k*k,:w//k*k].reshape(h//k,k,w//k,k).mean((1,3),dtype=np.float32)
def fill(geoms,res=RES,w=W,h=H,all_touched=False):
    g=[x for x in geoms if x is not None and not x.is_empty]
    return rasterize(g,out_shape=(h,w),transform=Affine(res,0,X0,0,res,Z0),fill=0,default_value=1,dtype='uint8',all_touched=all_touched) if g else np.zeros((h,w),np.uint8)
def osm(): return json.load(open('data/raw/osm.json'))['elements']
def poly(e):
    if e['type']!='way' or len(e.get('geometry',[]))<4: return None
    p=shapely.Polygon([to_xz(g['lat'],g['lon']) for g in e['geometry']]); return p if p.is_valid else p.buffer(0)
def line(e): return shapely.LineString([to_xz(g['lat'],g['lon']) for g in e['geometry']])
def buildings():
    a,_=read_pack('web/data/buildings.pack'); xy=a['xy'].reshape(-1,2).astype(float); n=len(a['start'])-1; ri=np.repeat(np.arange(n),np.diff(a['start'].astype(np.int64)))
    # closed rings: append the first vertex of every ring
    s=a['start'][:-1].astype(np.int64); o=np.lexsort((np.concatenate([np.zeros(len(xy)),np.ones(n)]),np.concatenate([ri,np.arange(n)]))); P=np.concatenate([xy,xy[s]])[o]; I=np.concatenate([ri,np.arange(n)])[o]
    g=shapely.polygons(shapely.linearrings(P,indices=I)); return np.where(shapely.is_valid(g),g,shapely.buffer(g,0)),a
def roads():
    E=json.load(open('web/data/roads.json'))['edges']; L=[shapely.LineString(np.array(e['pts']).reshape(-1,3)[:,[0,2]]) for e in E]; return E,L
def road_area(E,L):
    """at-grade carriageway polygons. Uses the exact shapes of the roads agent when they exist."""
    keep=[i for i,e in enumerate(E) if not e['elev'] and max(e['pts'][1::3])<1.5]; return shapely.buffer(np.array(L,object)[keep],np.array([E[i]['w']/2 for i in keep]),quad_segs=2)
def road_all():
    """every carriageway and deck, as drawn by build_roads.py (falls back to centre line + width)"""
    f='data/work/road_area.pkl'
    if not os.path.exists(f): E,L=roads(); return list(shapely.buffer(np.array(L,object),np.array([e['w']/2 for e in E]),quad_segs=2))
    return [q for g in pickle.load(open(f,'rb'))['all'].values() for q in getattr(g,'geoms',[g]) if q.geom_type=='Polygon' and not q.is_empty]
def road_deck():
    f='data/work/road_area.pkl'; return [q for g in pickle.load(open(f,'rb'))['deck'].values() for q in getattr(g,'geoms',[g]) if q.geom_type=='Polygon' and not q.is_empty] if os.path.exists(f) else []
def scene(s): return [warp(S2.format(s,b)) for b in('B04','B03','B02','B08')]
def dark(a,r=30):
    k=6; h,w=a.shape; m=a[:h//k*k,:w//k*k].reshape(h//k,k,w//k,k).min((1,3)); q=np.pad(m,5,'edge'); d=np.min([q[5+i:5+i+m.shape[0],5+j:5+j+m.shape[1]] for i in range(-5,6) for j in range(-5,6)],0); d=box(d,6); d=np.kron(d,np.ones((k,k),np.float32)); return np.pad(d,((0,h-d.shape[0]),(0,w-d.shape[1])),'edge')
def ground_colour():
    """December surface reflectance (R,G,B,NIR), two scenes merged so that the haze of one is replaced by the other"""
    f=WORK+'colour.npy'
    if os.path.exists(f): return np.load(f)
    a,b=scene(SCENES[0]),scene(SCENES[1]); da,db=dark(a[2]),dark(b[2]); m=np.minimum(da,db); K=(.72,.86,1,.25); ha,hb=da-m,db-m; wa=1/(40+ha)**2; wb=.8/(40+hb)**2
    c=np.stack([((x-k*ha)*wa+(y-k*hb)*wb)/(wa+wb) for x,y,k in zip(a,b,K)],-1); c=np.clip(c,60,9000)/1e4; np.save(f,c.astype(np.float32)); return c
def parcels():
    """labels (H,W) of land parcels + mean December reflectance and the yearly NDVI of each one"""
    f=WORK+'parcels.npz'
    if os.path.exists(f): d=np.load(f); return d['lab'],d['nd']
    G=np.zeros((H,W),np.float32); F=[]; ND=[]
    for s in SCENES:
        r,g,_,n=[blur(x) for x in scene(s)]; nd=(n-r)/(n+r+1); ND.append(nd); F+=[nd,r/3000]
        for v,wt in((nd,1.),(r,.5),(n,.7),(g,.4)):
            gx=np.zeros_like(v); gy=np.zeros_like(v); gx[:,1:-1]=v[:,2:]-v[:,:-2]; gy[1:-1]=v[2:]-v[:-2]; m=np.hypot(gx,gy); m/=np.percentile(m,75)+1e-6; G+=wt*np.minimum(m,4)
    G/=np.percentile(G,99.5); g=np.ascontiguousarray((np.clip(G,0,1)**.7*255).astype(np.uint8)); F=np.ascontiguousarray(np.stack(F,-1).astype(np.float32)); ND=np.stack(ND,-1)
    lib=WORK+'seg.dylib'
    if not os.path.exists(lib): subprocess.run(['cc','-O3','-shared','-fPIC','-o',lib,'pipeline/nature_seg.c'],check=True)
    L=ctypes.CDLL(os.path.abspath(lib)); P=np.ctypeslib.ndpointer; lab=np.zeros((H,W),np.int32); i,fl=ctypes.c_int,ctypes.c_float
    L.watershed.argtypes=[P(np.uint8),i,i,P(np.int32)]; n=L.watershed(g,W,H,lab); L.merge.argtypes=[P(np.int32),P(np.uint8),P(np.float32),i,i,i,i,fl,fl,i]; k=L.merge(lab,g,F,F.shape[-1],W,H,n,115,70,60)
    log('parcels',n,'->',k); np.savez(f,lab=lab,nd=ND.astype(np.float16)); return lab,ND
def straighten(lab,mask):
    """parcel rasters -> polygons with straight shared borders (metres)"""
    # majority filter first: removes single-pixel teeth
    l=lab.copy()
    for _ in range(2):
        p=np.pad(l,1,'edge'); N=np.stack([p[1+a:1+a+H,1+b:1+b+W] for a in(-1,0,1) for b in(-1,0,1)]); c=(N[:,None]==N[None]).sum(0) if False else None
        s=np.sort(N,0); best=s[4].copy(); run=np.ones((H,W),np.int8); mx=np.ones((H,W),np.int8); mode=s[0].copy()
        for k in range(1,9): same=s[k]==s[k-1]; run=np.where(same,run+1,1); up=run>mx; mode[up]=s[k][up]; mx=np.maximum(mx,run)
        l=np.where(mx>=5,mode,l)
    P=[(shapely.geometry.shape(g),int(v)) for g,v in shapes(l.astype(np.int32),mask=mask,connectivity=4,transform=GT)]
    return [p for p,_ in P],[v for _,v in P],l
