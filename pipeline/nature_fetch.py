"""Raw inputs of build_nature.py, cached in data/raw: canopy height (Meta/WRI 1 m), land cover (ESA WorldCover 2021), Sentinel-2 L2A scenes. All open data, only the Panipat window is read."""
import os,concurrent.futures as cf
os.environ.setdefault('GDAL_HTTP_USERAGENT','city-map-builder/1.0'); os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN','EMPTY_DIR')
import rasterio
from rasterio.windows import from_bounds,Window
from rasterio.warp import transform_bounds
from bbox import S,W,N,E
CHM='data/raw/chm.tif'; WC='data/raw/worldcover.tif'; S2='data/raw/s2/{}_L2A_{}.tif'
# newest first. The first two make the ground colours, all of them together make the field boundaries and the crop calendar
SCENES=['S2A_43RFN_20261221_0','S2C_43RFN_20261219_0','S2C_43RFN_20261129_0','S2B_43RFN_20261025_0','S2C_43RFN_20260930_0','S2B_43RFN_20260518_0','S2A_43RFN_20260306_0','S2B_43RFN_20260217_1','S2C_43RFN_20251224_0']
def window(url,dst,pad):
    if os.path.exists(dst): return dst
    os.makedirs(os.path.dirname(dst),exist_ok=True)
    with rasterio.open('/vsicurl/'+url) as d:
        b=transform_bounds('EPSG:4326',d.crs,W-pad,S-pad,E+pad,N+pad); w=from_bounds(*b,transform=d.transform).round_offsets().round_lengths().intersection(Window(0,0,d.width,d.height)); a=d.read(1,window=w)
        p=dict(driver='GTiff',height=a.shape[0],width=a.shape[1],count=1,dtype=a.dtype,crs=d.crs,transform=d.window_transform(w),compress='deflate')
    with rasterio.open(dst+'.tmp','w',**p) as o: o.write(a,1)
    os.replace(dst+'.tmp',dst); return dst
def fetch():
    J=[('https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/123121301.tif',CHM,.004),('https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N27E075_Map.tif',WC,.012)]
    for s in SCENES:
        y,m=s[10:14],int(s[14:16])
        for b in('B02','B03','B04','B08'): J.append((f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/43/R/FN/{y}/{m}/{s}_L2A/{b}.tif',S2.format(s,b),.012))
    with cf.ThreadPoolExecutor(6) as ex: list(ex.map(lambda j:window(*j),J))
if __name__=='__main__': fetch(); print('raw inputs ready')
