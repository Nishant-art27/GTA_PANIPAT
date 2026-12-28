"""Building presence + height for the Vikas Nagar / NFL area from Google Open Buildings 2.5D Temporal v1 (CC BY 4.0), resampled to our metric grid.
-> data/work/vikas/h25.npz: h (m), p (presence 0..1), one layer per year, x0,z0,res"""
import os,sys,numpy as np
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_USERAGENT='city-map-builder/1.0',GDAL_HTTP_MAX_RETRY='4',GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES',VSI_CACHE='TRUE')
import rasterio
from rasterio.windows import from_bounds
from rasterio.warp import transform_bounds
from pyproj import Transformer
from geo import *
import json,urllib.request
X0,Z0,X1,Z1,RES=-1500,2740,1010,4480,0.5
la1,lo0=to_ll(X0-20,Z1+20); la2,lo1=to_ll(X1+20,Z0-20)
def tiles(year):
    u=f'https://storage.googleapis.com/storage/v1/b/open-buildings-temporal-data/o?prefix=v1/geotiffs/390dc_{year}_06_30/&maxResults=200&fields=items(name)'
    return [i['name'] for i in json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'city-map-builder/1.0'}),timeout=30)).get('items',[]) if i['name'].endswith('.tif')]
W,H=int((X1-X0)/RES),int((Z1-Z0)/RES); xs=X0+(np.arange(W)+.5)*RES; zs=Z0+(np.arange(H)+.5)*RES
gx=np.linspace(X0,X1,60); gz=np.linspace(Z0,Z1,60)
def sample(year):
    for n in tiles(year):
        with rasterio.open('/vsicurl/https://storage.googleapis.com/open-buildings-temporal-data/'+n) as r:
            b=transform_bounds('EPSG:4326',r.crs,lo0,la1,lo1,la2)
            if b[0]<r.bounds.left or b[2]>r.bounds.right or b[1]<r.bounds.bottom or b[3]>r.bounds.top: continue
            w=from_bounds(*b,r.transform).round_offsets().round_lengths(); a=r.read([2,3],window=w); T=r.window_transform(w); tr=Transformer.from_crs('EPSG:4326',r.crs,always_xy=True)
            G=np.array([[to_ll(x,z)[::-1] for x in gx] for z in gz]); E,N=tr.transform(G[...,0],G[...,1]); col,row=~T*(E,N)
            import cv2
            M=lambda g:cv2.remap(g.astype(np.float32),np.tile(((xs-X0)/(X1-X0)*59).astype(np.float32),(H,1)),np.tile(((zs-Z0)/(Z1-Z0)*59).astype(np.float32)[:,None],(1,W)),cv2.INTER_LINEAR)-.5
            mc,mr=M(col),M(row); a=np.where(a<-90,0,a); print(year,n,r.crs,a.shape,flush=True)
            return [cv2.remap(a[i].astype(np.float32),mc,mr,cv2.INTER_LINEAR) for i in (0,1)]
    raise SystemExit('no tile covers the area')
ys=[int(y) for y in sys.argv[1:]] or [2023]; R={y:sample(y) for y in ys}
np.savez_compressed('data/work/vikas/h25.npz',years=np.array(ys),h=np.stack([R[y][0] for y in ys]).astype(np.float32),p=np.stack([R[y][1] for y in ys]).astype(np.float32),x0=X0,z0=Z0,res=RES)
