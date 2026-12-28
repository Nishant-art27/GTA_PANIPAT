"""Numbers about web/data/buildings.pack + places.json: indices, shop stretches, nothing on the carriageway, overlaps, coverage of the built-up area of the 2023 raster (independent of the pack's own footprints)."""
import os,sys,json,pickle,glob,collections,numpy as np,shapely,rasterio
from rasterio import features
from shapely import STRtree
from pack import read_pack
import city_raster as cr,city_align,city_geom as cg
WD=(sys.argv[1] if len(sys.argv)>1 else os.environ.get('CITY_OUT','web/data/')); B,M=read_pack(WD+'buildings.pack'); P=json.load(open(WD+'places.json')); xy=B['xy'].reshape(-1,2).astype(float); s=B['start'].astype(int); n=len(s)-1; own=cg.owner(s); g=shapely.polygons(shapely.linearrings(xy[np.concatenate([np.r_[np.arange(a,b),a] for a,b in zip(s[:-1],s[1:])])],indices=np.repeat(np.arange(n),np.diff(s)+1))); nx=cg.nextv(s); L=np.hypot(*(xy[nx]-xy).T)
print('buildings',n,'infill',round(100*(B['flags']&1).mean(),1),'%  invalid rings',int((~shapely.is_valid(g)).sum()),'area km2',round(shapely.area(g).sum()/1e6,2),'median m2',round(np.median(shapely.area(g))),'corners',round(len(xy)/n,2)); g=shapely.buffer(g,0)
bad=0; ov=0; by=collections.defaultdict(list); edgebad=0
for p in P:
    if p['b']<0: continue
    i=p['b']; m=s[i+1]-s[i]
    if i>=n or p['e']>=m or p['t1']>L[s[i]+p['e']]+.02 or p['t0']<0: bad+=1; continue
    if p.get('wd') is not None and abs(p['t1']-p['t0']-p['wd'])>.011: bad+=1
    if B['edge'][s[i]+p['e']]&1: edgebad+=1
    by[(i,p['e'],p['floor'])].append((p['t0'],p['t1']))
for v in by.values(): v.sort(); ov+=sum(b[0]<a[1]-.02 for a,b in zip(v,v[1:]))
print('places',len(P),'on a wall',sum(p['b']>=0 for p in P),'bad stretches',bad,'overlapping',ov,'on a party wall',edgebad,'| dsrc',dict(collections.Counter(p.get('dsrc','?') for p in P)),'| wd median',np.median([p['wd'] for p in P if p.get('wd')]) if P and 'wd' in P[0] else '-')
E=json.load(open('web/data/roads.json'))['edges']; RD=cg.Roads(E); k=~RD.elev&(RD.cls!='footway')&(RD.cls!='path')&(RD.cls!='steps'); cw=shapely.buffer(RD.line[k],RD.w[k]/2,cap_style='flat',quad_segs=3); T=STRtree(g); i,j=T.query(cw,predicate='intersects'); a=shapely.area(shapely.intersection(cw[i],g[j])); m=a>.3; print('buildings on a carriageway',len(set(j[m].tolist())),'overlap m2',round(a[m].sum()),'worst',[(int(j[q]),round(float(a[q]),1),[round(float(v)) for v in shapely.get_coordinates(shapely.centroid(g[j[q]]))[0]],int(B['kind'][j[q]])) for q in np.argsort(-a)[:6]])
i,j=T.query(g,predicate='intersects'); m=i<j; i,j=i[m],j[m]; a=shapely.area(shapely.intersection(g[i],g[j])); print('overlapping pairs >1 m2',int((a>1).sum()),'total m2',round(a[a>1].sum()))
AL=city_align.Align(pickle.load(open(glob.glob('data/work/align_*.pkl')[0],'rb'))); c=shapely.get_coordinates(shapely.centroid(g)); d=np.column_stack(AL.road(c[:,0],c[:,1])); co,ix=shapely.get_coordinates(g,return_index=True); G=shapely.set_coordinates(g.copy(),co+d[ix]); R=cr.one_m()[0].astype(np.float32)/250; F=features.rasterize(((p,1) for p in G),out_shape=R.shape,transform=rasterio.Affine(1,0,cr.X0,0,1,cr.Z0),dtype='uint8')>0
c=shapely.get_coordinates(shapely.centroid(cw)); d=np.column_stack(AL.road(c[:,0],c[:,1])); co,ix=shapely.get_coordinates(cw,return_index=True); RR=features.rasterize(((p,1) for p in shapely.set_coordinates(cw.copy(),co+d[ix])),out_shape=R.shape,transform=rasterio.Affine(1,0,cr.X0,0,1,cr.Z0),dtype='uint8')>0
def box(nm,x0,z0,x1,z1):
    q=np.s_[int(z0-cr.Z0):int(z1-cr.Z0),int(x0-cr.X0):int(x1-cr.X0)]; r,f,rd=R[q],F[q],RR[q]; b=(r>.4)&~rd; o=r<.1; print(f'{nm:12} built-up area covered {100*f[b].mean():5.1f} %   building area on ground the raster calls open (<.1) {100*(f&o).sum()/max(f.sum(),1):4.1f} %   built m2/ha {10000*b.mean():.0f}')
box('whole city',-7000,-9000,7000,8000)
for a in(('Vikas Nagar',-150,3600,350,4050),('Model Town',-1450,-150,-900,400),('old city',550,-450,1050,0),('Sector 11-12',1050,450,1700,1100),('Sector 25 ind',750,2250,1250,2750),('NH-44 centre',250,400,900,1100)): box(*a)
