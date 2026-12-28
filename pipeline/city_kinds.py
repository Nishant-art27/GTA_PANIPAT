"""What a building is and what its roof looks like. Observed: OSM polygons, place categories, size, height, roof colour of big roofs (Sentinel-2, median of 2026 scenes, 10 m). Rest = house."""
import glob,re,numpy as np,shapely,rasterio
from shapely import STRtree
from pyproj import Transformer
from geo import *
KIND=dict(house=0,row=1,commercial=2,mall=3,factory=4,school=5,hospital=6,temple=7,mosque=8,gurudwara=9,office=10,apartment=11,hotel=12,petrol=13,shed=14,custom=15,construction=16)
SCENES=('S2A_43RFN_20260306_0','S2B_43RFN_20260217_1','S2C_43RFN_20261219_0','S2A_43RFN_20261221_0')
def osm_kinds(osm,geom_of):
    """polygons that say what stands inside them -> (polygons, kind, minimum building area)"""
    G=[];K=[];A=[]
    for e in osm:
        t=e.get('tags',{}); a,b=t.get('amenity'),t.get('building')
        if e['type']!='way': continue
        k=m=None
        if a in('school','college','university') or b in('school','college'): k,m=5,110
        elif a=='hospital' or b=='hospital': k,m=6,110
        elif a=='place_of_worship' or b in('temple','mosque','church'): k,m={'muslim':8,'sikh':9}.get(t.get('religion'),8 if b=='mosque' else 7),18
        elif a in('courthouse','police','townhall','fire_station','post_office') or t.get('office')=='government' or b in('government','public','civic') or t.get('public_transport')=='station' or b=='train_station': k,m=10,60
        elif b in('industrial','warehouse','factory'): k,m=4,0
        elif b in('apartments','residential') and (t.get('building:levels') or '0').split('.')[0].isdigit() and int((t.get('building:levels') or '0').split('.')[0])>3: k,m=11,0
        elif b=='hotel' or t.get('tourism')=='hotel': k,m=12,100
        elif t.get('shop')=='mall' or b in('mall',): k,m=3,300
        elif a=='bus_station': k,m=10,60
        if k is None: continue
        g=geom_of(e)
        if g is not None and not g.is_empty and 15<g.area<4e5: G.append(g);K.append(k);A.append(m)
    return np.array(G,object),np.array(K),np.array(A)
def roofs(g,sel,al,log=print):
    """mean reflectance (r,g,b,ndvi) of the middle of the selected roofs, nan where the roof is too small for 10 m pixels"""
    B=[]
    for b in('B04','B03','B02','B08'):
        S=[]
        for s in SCENES:
            f=glob.glob(f'data/raw/s2/{s}*_{b}.tif')
            if f:
                with rasterio.open(f[0]) as r: S.append(r.read(1).astype(np.float32)); T=r.transform
        if not S: log('no Sentinel-2 cache, roof colours stay a guess'); return np.full((len(g),4),np.nan)
        B.append(np.median(S,0)/1e4)   # the -1000 offset is already applied in these COGs
    out=np.full((len(g),4),np.nan); I=np.flatnonzero(sel); c=shapely.get_coordinates(shapely.point_on_surface(g[I])); m=shapely.get_coordinates(shapely.centroid(g[I])); c=np.where(shapely.contains(g[I],shapely.points(m))[:,None],m,c); inn=shapely.buffer(g[I],-3.5); tr=Transformer.from_crs(4326,32643,always_xy=True); acc=np.zeros((len(I),4)); n=np.zeros(len(I))
    for ox in(-14,-7,0,7,14):
        for oz in(-14,-7,0,7,14):
            q=c+(ox,oz); k=shapely.contains(inn,shapely.points(q)); k=k|((ox==0)&(oz==0))
            if not k.any(): continue
            dx,dz=al.road(q[k,0],q[k,1]); la,lo=to_ll(q[k,0]+dx+3,q[k,1]+dz+3); E,N=tr.transform(lo,la); u,v=~T*(E,N); u=np.clip(u-.5,0,B[0].shape[1]-2); v=np.clip(v-.5,0,B[0].shape[0]-2); i=u.astype(int); j=v.astype(int); f=u-i; h=v-j
            for z in range(4): A=B[z]; acc[k,z]+=(A[j,i]*(1-f)+A[j,i+1]*f)*(1-h)+(A[j+1,i]*(1-f)+A[j+1,i+1]*f)*h
            n[k]+=1
    a=acc/np.maximum(n,1)[:,None]; out[I]=np.column_stack((a[:,0],a[:,1],a[:,2],(a[:,3]-a[:,0])/np.maximum(a[:,3]+a[:,0],1e-3))); return out
def roof_class(R,area,metal):
    """-> roof code, tint. Thresholds read off 180 roofs compared with the satellite picture. metal: may carry sheet roofing (sheds, factories)"""
    r,g,b,nd=np.clip(np.nan_to_num(R,nan=0),1e-4,1).T; ok=~np.isnan(R[:,0])&(nd<.3); m=(r+g+b)/3; br,gr=b/r,g/r; roof=np.zeros(len(R),int); big=area>260
    blue=ok&np.where(big,(br>.97)|((br>.885)&(gr>.985)),(br>.96)); green=ok&big&(gr>1.03)&(b<g*.93)&(nd<.18); white=ok&big&(m>.215)&(br>.80); red=ok&metal&big&(gr<.81)&(m<.17); grey=ok&metal&big&(br>.835)&(m<.2)
    for k,c in((grey,2),(white,6),(red,3),(green,4),(blue,1)): roof[k]=c
    s=np.clip(np.stack((r,g,b),1)*np.array([1.62,1.72,2.0]),0.02,.9)**(1/2.2)*255; av=s.mean(1,keepdims=True); boost=np.where(np.isin(roof,(1,3,4))[:,None],2.2,1.0); s=np.clip(av+(s-av)*boost,30,240).astype(int); tint=np.where(ok&(big|(roof>0)),0x1000000|(s[:,0]<<16)|(s[:,1]<<8)|s[:,2],0); return roof,tint
