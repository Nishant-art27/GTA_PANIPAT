"""Google Open Buildings 2.5D Temporal v1 (CC BY 4.0), newest epoch 2023-06-30 -> data/raw/obt2023.tif in OUR local frame.
0.5 m pixels, uint8, 3 bands: 1 presence*250, 2 height*4 (metres), 3 building fractional count*2e4 (sum over an area = number of buildings).
Row 0 = z0 (north), so pixel (r,c) centre is x = X0+(c+.5)*RES, z = Z0+(r+.5)*RES. Run once: pipeline/.venv/bin/python pipeline/city_raster.py
Reading elsewhere: from city_raster import window; p,h,n = window(x0,z0,x1,z1)"""
import os,sys,time,threading,concurrent.futures as cf,numpy as np
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_USERAGENT='city-map-builder/1.0',GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES',GDAL_HTTP_MAX_RETRY='5',GDAL_HTTP_RETRY_DELAY='1')
import rasterio
from rasterio.windows import Window
from geo import *
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH=ROOT+'/data/raw/obt2023.tif'
X0,Z0,X1,Z1,RES=-7000,-9000,7000,8000,0.5
W,H=int((X1-X0)/RES),int((Z1-Z0)/RES)
SRC='/vsicurl/https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/390dc_2023_06_30/tile_%s.tif'
TILES=['1YVKpiImVkk','KJZSfmnYxOs','NAWg7md3O4k','kJmS7yroO_A']  # the four of 55 tiles that touch the bbox
_loc=threading.local()
def window(x0,z0,x1,z1,bands=(1,2,3)):
    """uint8 arrays for the local rectangle (snapped outwards to the pixel grid); outside the cache = 0"""
    if not hasattr(_loc,'ds'): _loc.ds=rasterio.open(PATH)
    c0,r0,c1,r1=int(np.floor((x0-X0)/RES)),int(np.floor((z0-Z0)/RES)),int(np.ceil((x1-X0)/RES)),int(np.ceil((z1-Z0)/RES))
    return _loc.ds.read(list(bands),window=Window(c0,r0,c1-c0,r1-r0),boundless=True,fill_value=0)
def road_window(al,x0,z0,x1,z1,bands=(1,2)):
    """float32 bands (presence 0..1, height m, count per pixel) at 0.5 m for a rectangle given in the ROAD frame (see city_align); pixel (r,c) centre = x0+(c+.5)/2, z0+(r+.5)/2"""
    w,h=int(round((x1-x0)/RES)),int(round((z1-z0)/RES)); M=10; A=window(x0-M,z0-M,x1+M,z1+M,bands); g=100 if min(w,h)>=100 else max(8,min(w,h)//2); gr,gc=np.arange(0,h+g,g),np.arange(0,w+g,g); XX,ZZ=np.meshgrid(x0+(gc+.5)*RES,z0+(gr+.5)*RES); dx,dz=al.road(XX,ZZ)
    i=np.arange(h)/g; k=i.astype(int); f=(i-k)[:,None]; j=np.arange(w)/g; q=j.astype(int); s=(j-q)[None]
    def up(D): B=D[k]*(1-f)+D[k+1]*f; return B[:,q]*(1-s)+B[:,q+1]*s
    ox,oz=np.floor((x0-M-X0)/RES)*RES+X0,np.floor((z0-M-Z0)/RES)*RES+Z0
    u=((x0+(np.arange(w)+.5)*RES)[None]+up(dx)-ox)/RES-.5; v=((z0+(np.arange(h)+.5)*RES)[:,None]+up(dz)-oz)/RES-.5; iu,iv=u.astype(np.int32),v.astype(np.int32); fu,fv=(u-iu).astype(np.float32),(v-iv).astype(np.float32); out=[]
    for b,Q in zip(bands,A):
        Q=Q.astype(np.float32); V=(Q[iv,iu]*(1-fu)+Q[iv,iu+1]*fu)*(1-fv)+(Q[iv+1,iu]*(1-fu)+Q[iv+1,iu+1]*fu)*fv; out.append(V/{1:250,2:4,3:2e4}[b])
    return out
_one=None
def one_m():
    """whole city at 1 m, uint8 (3,17000,14000), raster frame; companion file made on first use"""
    global _one
    if _one is None:
        f=ROOT+'/data/work/obt1m.tif'
        if not os.path.exists(f):
            os.makedirs(os.path.dirname(f),exist_ok=True)
            with rasterio.open(PATH,num_threads='all_cpus') as r: A=r.read(out_shape=(3,H//2,W//2),resampling=rasterio.enums.Resampling.average)
            t=f+f'.{os.getpid()}.tmp'
            with rasterio.open(t,'w',driver='GTiff',width=W//2,height=H//2,count=3,dtype='uint8',tiled=True,blockxsize=512,blockysize=512,compress='zstd',interleave='band',num_threads='all_cpus',transform=rasterio.Affine(1,0,X0,0,-1,-Z0)) as o: o.write(A)
            os.replace(t,f)
        with rasterio.open(f,num_threads='all_cpus') as r: _one=r.read()
    return _one
def zonal(al,g,q=(.75,),T=1000,warp=True):
    """per polygon (road frame): n m2, mean presence, share of pixels with presence>.4, number of buildings by the count band, height quantiles q (m, over pixels with presence>.3)"""
    import shapely
    from rasterio import features
    n=len(g); out=np.zeros((n,4+len(q)),np.float32)
    if n==0: return out
    A=one_m(); b=shapely.bounds(g); c=np.column_stack(((b[:,0]+b[:,2])/2,(b[:,1]+b[:,3])/2))
    if warp: d=np.column_stack(al.road(c[:,0],c[:,1])); co,i=shapely.get_coordinates(g,return_index=True); g=shapely.set_coordinates(g.copy(),co+d[i]); b=b+np.tile(d,2); c=c+d
    big=np.maximum(b[:,2]-b[:,0],b[:,3]-b[:,1])>120; key=np.floor(c/T).astype(int); jobs=[]; o=np.lexsort((key[:,0],key[:,1],big)); o=o[~big[o]]; ch=np.flatnonzero(np.r_[True,(np.diff(key[o],axis=0)!=0).any(1),True]) if len(o) else [0]
    for a,e in zip(ch[:-1],ch[1:]): i=o[a:e]; k=key[i[0]]; jobs.append((i,k[0]*T-64,k[1]*T-64,(k[0]+1)*T+64,(k[1]+1)*T+64))
    for i in np.flatnonzero(big): jobs.append((np.array([i]),np.floor(b[i,0])-2,np.floor(b[i,1])-2,np.ceil(b[i,2])+2,np.ceil(b[i,3])+2))
    for i,x0,z0,x1,z1 in jobs:
        c0,c1,r0,r1=int(max(x0-X0,0)),int(min(x1-X0,W//2)),int(max(z0-Z0,0)),int(min(z1-Z0,H//2))
        if c1<=c0 or r1<=r0: continue
        lab=features.rasterize(zip(g[i],range(1,len(i)+1)),out_shape=(r1-r0,c1-c0),transform=rasterio.Affine(1,0,X0+c0,0,1,Z0+r0),dtype='int32').ravel(); m=np.flatnonzero(lab); l=lab[m]-1; P,Hh,N=(A[t,r0:r1,c0:c1].ravel()[m] for t in range(3)); k=len(i); cnt=np.bincount(l,minlength=k); d=np.maximum(cnt,1)
        out[i,0]=cnt; out[i,1]=np.bincount(l,P,k)/d/250; out[i,2]=np.bincount(l,P>100,k)/d; out[i,3]=np.bincount(l,N,k)*4/2e4; s=P>75; l,h=l[s],Hh[s]; r=np.lexsort((h,l)); h=h[r]; cn=np.bincount(l,minlength=k); st=np.r_[0,np.cumsum(cn)[:-1]]
        for t,w in enumerate(q): v=np.zeros(k,np.float32); ok=cn>2; v[ok]=h[(st[ok]+w*(cn[ok]-1)).astype(int)]/4; out[i,4+t]=v
    return out
def _build():
    from pyproj import Transformer
    tl=threading.local(); BL=2048
    def ds():
        if not hasattr(tl,'d'): tl.d=[rasterio.open(SRC%k) for k in TILES]; tl.t=Transformer.from_crs(4326,32643,always_xy=True)
        return tl.d,tl.t
    def job(rc):
        r0,c0=rc; D,T=ds(); h,w=min(BL,H-r0),min(BL,W-c0)
        # exact transform on a coarse grid (64 px), bilinear in between: the residual is < 1 mm
        g=64; gr=np.arange(0,h+g,g); gc=np.arange(0,w+g,g); xs=X0+(c0+gc+.5)*RES; zs=Z0+(r0+gr+.5)*RES; XX,ZZ=np.meshgrid(xs,zs); la,lo=to_ll(XX,ZZ); E,N=T.transform(lo,la)
        def up(A):
            i=np.arange(h)/g; k=i.astype(int); f=(i-k)[:,None]; B=A[k]*(1-f)+A[k+1]*f; j=np.arange(w)/g; q=j.astype(int); s=(j-q)[None]; return B[:,q]*(1-s)+B[:,q+1]*s
        E,N=up(E),up(N); e0,e1,n0,n1=E.min()-2,E.max()+2,N.min()-2,N.max()+2; e0=np.floor(e0*2)/2; n1=np.ceil(n1*2)/2; ww,hh=int(np.ceil((e1-e0)*2)),int(np.ceil((n1-n0)*2)); S=np.zeros((3,hh,ww),np.float32)
        for d in D:
            b=d.bounds; a0,a1,b0,b1=max(e0,b.left),min(e0+ww/2,b.right),max(n1-hh/2,b.bottom),min(n1,b.top)
            if a1<=a0 or b1<=b0: continue
            wn=Window(int((a0-b.left)*2),int((b.top-b1)*2),int((a1-a0)*2),int((b1-b0)*2))
            for t in range(4):
                try: A=d.read([3,2,1],window=wn); break
                except Exception as ex:
                    if t==3: raise
                    time.sleep(2)
            A[A<0]=0; q,p=int((n1-b1)*2),int((a0-e0)*2); S[:,q:q+A.shape[1],p:p+A.shape[2]]=np.maximum(S[:,q:q+A.shape[1],p:p+A.shape[2]],A)
        u,v=(E-e0)*2-.5,(n1-N)*2-.5; iu,iv=np.floor(u).astype(int),np.floor(v).astype(int); fu,fv=(u-iu).astype(np.float32),(v-iv).astype(np.float32); O=np.empty((3,h,w),np.uint8)
        for k,m in enumerate((250,4,2e4)):
            Q=S[k]; V=(Q[iv,iu]*(1-fu)+Q[iv,iu+1]*fu)*(1-fv)+(Q[iv+1,iu]*(1-fu)+Q[iv+1,iu+1]*fu)*fv; O[k]=np.clip(np.rint(V*m),0,255)
        return r0,c0,O
    jobs=[(r,c) for r in range(0,H,BL) for c in range(0,W,BL)]; t0=time.time(); tmp=PATH+f'.{os.getpid()}.tmp'
    with rasterio.open(tmp,'w',driver='GTiff',width=W,height=H,count=3,dtype='uint8',tiled=True,blockxsize=512,blockysize=512,compress='deflate',predictor=2,interleave='band',transform=rasterio.Affine(RES,0,X0,0,-RES,-Z0)) as o, cf.ThreadPoolExecutor(6) as ex:
        for n,(r,c,O) in enumerate(ex.map(job,jobs)):
            o.write(O,window=Window(c,r,O.shape[2],O.shape[1]))
            if n%20==19: print(n+1,'/',len(jobs),round(time.time()-t0),'s',flush=True)
    os.replace(tmp,PATH); print('wrote',PATH,round(os.path.getsize(PATH)/1e6),'MB',round(time.time()-t0),'s')
if __name__=='__main__':
    if os.path.exists(PATH) and '--force' not in sys.argv: print('cached',PATH)
    else: _build()
