"""Ground on which buildings may stand: road-bounded blocks minus the real lane space, minus parks, water and railway. Big open areas are first reduced to their built-up islands (raster)."""
import numpy as np,shapely,rasterio
from rasterio import features
from shapely import STRtree
import city_raster as cr,city_geom as cg
def clearance(RD,M):
    """half width (m) kept free on each side of every edge. roads.json gap (owner / image / raster / footprints) is the wall-to-wall width: walls stand at gap/2. Without it: carriageway plus shoulder, or the raster's own building line if that is nearer"""
    e=RD.e; w=RD.w; g=np.array([x.get('gap') or 0 for x in e],float); src=np.array([x.get('wsrc','class') for x in e]); q=M[:,4]*.87+.99; q=np.where(RD.rank<=3,q,np.nan)   # raster width, calibrated on 310 lanes measured in the satellite picture (typical error 0.9 m)
    main=RD.rank>=4; hard=w/2+np.where(main,2.5,1.); how=np.full(len(e),'class',object); m=(g<=0)&~np.isnan(M[:,4]); hard[m]=np.clip(M[m,4]*.435+.5,w[m]/2+.3,hard[m]); how[m]='raster'
    m=g>0; hard[m]=np.maximum(np.where(g[m]>12,np.minimum(g[m]/2,w[m]/2+3.5),g[m]/2),w[m]/2+.2); how[m]=src[m]
    tr=np.isin(RD.cls,('track','footway','path','steps')); hard[tr]=np.minimum(hard[tr],w[tr]/2+.5); hard=np.where(RD.elev,w/2+1.2,hard); return hard,q,how
def polys(osm,geom_of,test): return [p for p in (geom_of(e) for e in osm if e['type']=='way' and test(e.get('tags',{}))) if p is not None and not p.is_empty]
def forbidden(osm,geom_of,to_xz):
    """-> parks, pitches, water (areas) ; railway, canals, drains (lines with their own width)"""
    ar=polys(osm,geom_of,lambda t:(t.get('leisure') in('park','pitch') and 'emple' not in t.get('name','')) or t.get('natural')=='water' or t.get('landuse')=='basin')
    no=[]
    for e in osm:
        t=e.get('tags',{}); g=e.get('geometry')
        if e['type']!='way' or not g or len(g)<2: continue
        l=shapely.LineString([to_xz(q['lat'],q['lon']) for q in g])
        if t.get('railway')=='rail': no.append(l.buffer(3.4,quad_segs=1))
        elif t.get('waterway') in('canal','river'): no.append(l.buffer(9,quad_segs=1))
        elif t.get('waterway') in('drain','ditch','stream'): no.append(l.buffer(2,quad_segs=1))
    return np.array(ar,object),np.array(no,object)
def blocks(RD,half,AL,osm,geom_of,to_xz,anchors,log=print,big=16000.):
    buf=shapely.buffer(RD.line,half,quad_segs=3); T=STRtree(buf); u=shapely.union_all(RD.line[~RD.elev],grid_size=.01); F=np.array([p for p in shapely.get_parts(shapely.polygonize(shapely.get_parts(u)))],object); a=shapely.area(F); small=F[a<big]
    # built-up islands in everything that is not a small block
    P=cr.one_m()[0]; H2,W2=P.shape[0]//2,P.shape[1]//2; Q=P[:H2*2,:W2*2].reshape(H2,2,W2,2).mean((1,3),dtype=np.float32); tr=rasterio.Affine(2,0,cr.X0,0,2,cr.Z0); c=shapely.get_coordinates(shapely.centroid(small)); d=np.column_stack(AL.road(c[:,0],c[:,1])); co,i=shapely.get_coordinates(small,return_index=True); sm=shapely.set_coordinates(small.copy(),co+d[i]); B=(Q>.34*250); B&=features.rasterize(((p,1) for p in sm),out_shape=B.shape,transform=tr,dtype='uint8')==0
    # roads cut the islands apart
    c=shapely.get_coordinates(shapely.centroid(buf)); d=np.column_stack(AL.road(c[:,0],c[:,1])); co,i=shapely.get_coordinates(buf,return_index=True); B&=features.rasterize(((p,1) for p in shapely.set_coordinates(buf.copy(),co+d[i])),out_shape=B.shape,transform=tr,dtype='uint8',all_touched=False)==0
    I=np.array([shapely.geometry.shape(s) for s,v in features.shapes(B.astype('uint8'),mask=B,connectivity=4,transform=tr)],object); I=I[shapely.area(I)>=12]; c=shapely.get_coordinates(shapely.centroid(I)); d=np.column_stack(AL.road(c[:,0],c[:,1])); co,i=shapely.get_coordinates(I,return_index=True); I=shapely.set_coordinates(I,co-d[i]); wide=shapely.buffer(shapely.simplify(I,1.),3.,quad_segs=1,join_style='mitre'); i,j=STRtree(I).query(wide,predicate='intersects'); k=i!=j; i,j=i[k],j[k]; o=np.argsort(i,kind='stable'); i,j=i[o],j[o]; r=np.arange(len(i))-np.r_[0,np.cumsum(np.bincount(i,minlength=len(I)))][i]
    for q in range((r.max() if len(r) else -1)+1): m=r==q; wide[i[m]]=shapely.difference(wide[i[m]],I[j[m]])
    i,j=STRtree(small).query(wide,predicate='intersects'); keep=np.ones(len(wide),bool); o=np.argsort(i,kind='stable'); i,j=i[o],j[o]; r=np.arange(len(i))-np.r_[0,np.cumsum(np.bincount(i,minlength=len(wide)))][i]
    for q in range((r.max() if len(r) else -1)+1): m=r==q; wide[i[m]]=shapely.difference(wide[i[m]],small[j[m]])
    G=np.concatenate([small,wide]); isl=np.r_[np.zeros(len(small),bool),np.ones(len(wide),bool)]
    no=list(forbidden(osm,geom_of,to_xz)[0])+list(forbidden(osm,geom_of,to_xz)[1])
    cut=np.concatenate([buf,np.array(no,object),anchors]) if len(anchors) else np.concatenate([buf,np.array(no,object)]); G=cg.subtract(G,cut); G,i=shapely.get_parts(G,return_index=True); isl=isl[i]; m=(shapely.get_type_id(G)==3)&(shapely.area(G)>22); G,isl=G[m],isl[m]; w=2*shapely.area(G)/np.maximum(shapely.length(G),1); m=w>1.3; log('blocks',int((~isl[m]).sum()),'road-bounded +',int(isl[m].sum()),'islands,',round(shapely.area(G[m]).sum()/1e6,1),'km2'); return G[m],isl[m],buf,np.array(no,object)
