"""Real mapped outlines of the whole city in the road frame: Google Open Buildings v3 (complete), Microsoft Feb 2026, OpenStreetMap. Nothing is invented here.
Each source is prepared on its own and cached (data/work/fp_G.pkl, fp_M.pkl), so both can run side by side:  python pipeline/city_footprints.py G & python pipeline/city_footprints.py M & wait
prep(s) -> dict g (polygons), conf, z (city_raster.zonal: m2, mean presence, share > .4, number of buildings by the count band, height q75), rect (true where the outline is a rectangle)"""
import os,sys,glob,time,hashlib,pickle,numpy as np,shapely,duckdb
from shapely import STRtree
from geo import *
import city_raster as cr,city_geom as cg,city_align as ca
FILE=dict(G='google_v3.parquet',M='microsoft_2026.parquet'); PRIOR=dict(G=(-2.,-1.),M=(-4.,-3.)); SRC=dict(estimate=0,google=1,microsoft=2,osm=3,hand=4,model=5)
# Outlines are drawn from roofs, and in a picture taken at a slant a roof stands beside its house, the further the taller. Metres east, south per metre of height above 7 m (lower ones are covered by the registration), Dec 2026:
# 1,250 big Google and 1,340 Microsoft outlines slid over the 2023 raster. Second proof without any raster: with it 17 % less road line runs through Google outlines of 9-12 m, moved the other way 35 % more.
LEAN=dict(G=(.362,.266),M=(-.268,-.161))
def read(s):
    r=duckdb.sql(f"select * from '{cr.ROOT}/data/raw/{FILE[s]}'").fetchnumpy(); p,i=shapely.get_parts(shapely.from_wkb([bytes(x) for x in r['wkb']]),return_index=True)
    return shapely.transform(p,lambda c:np.column_stack(to_xz(c[:,1],c[:,0]))),(np.asarray(r['conf'],float)[i] if 'conf' in r else np.full(len(p),.8))
def field(g,s):
    """registration of this outline set to the raster, measured on all of its outlines (same method as city_align.compute)"""
    import rasterio
    with rasterio.open(cr.PATH) as r: P=r.read(1,out_shape=(cr.H//2,cr.W//2),resampling=rasterio.enums.Resampling.average).astype(np.float32)/250
    a=shapely.area(g); g=g[(a>30)&(a<2500)]; b=shapely.bounds(g); q=np.linspace(.12,.88,5); p=np.concatenate([np.column_stack((b[:,0]+(b[:,2]-b[:,0])*u,b[:,1]+(b[:,3]-b[:,1])*v)) for u in q for v in q]); p=p[shapely.contains_xy(np.tile(g,25),p[:,0],p[:,1])]; return ca._field(p[:,0],p[:,1],P,1,PRIOR[s],5,400)[0]
def prep(s,log=print):
    """outlines of one source, moved to the roads, cleaned; from the cache if nothing changed"""
    al=sorted(glob.glob(f'{cr.ROOT}/data/work/align_*.pkl'))[0]; f=f'{cr.ROOT}/data/raw/{FILE[s]}'; st=os.stat(f); key=hashlib.md5(open(__file__,'rb').read().split(b'# ---- fusion')[0]+open(al,'rb').read()+f'{st.st_size}{st.st_mtime_ns}'.encode()).hexdigest(); out=f'{cr.ROOT}/data/work/fp_{s}.pkl'
    try:
        q=pickle.load(open(out,'rb'))
        if q['key']==key: q['g']=shapely.from_wkb(q['g']); return q
    except Exception: pass
    t=time.time(); g,conf=read(s); F=dict(pickle.load(open(al,'rb'))); F[s]=field(g,s); A=ca.Align(F); log(s,'read and registered',len(g),round(time.time()-t,1),'s')
    c=shapely.get_coordinates(shapely.centroid(g)); d=np.column_stack(A.foot(s,c[:,0],c[:,1])); co,i=shapely.get_coordinates(g,return_index=True); g=shapely.set_coordinates(g,co+d[i]); bad=~shapely.is_valid(g); g[bad]=shapely.buffer(g[bad],0)
    g=cg.largest(shapely.simplify(g,.4),6); ok=g!=None; g,conf=g[ok],conf[ok]; g,rect,_=cg.square(g,.93); z=cr.zonal(A,g)
    up=np.flatnonzero((z[:,4]>=9)&(z[:,1]>.35)&(shapely.area(g)>=60)); co,i=shapely.get_coordinates(g[up],return_index=True); g[up]=shapely.set_coordinates(g[up],co+np.outer(np.minimum(z[up,4],20)-7,LEAN[s])[i]); z[up]=cr.zonal(A,g[up]); log(s,'cleaned and measured',len(g),'| tall ones moved back under their leaning roofs',len(up),round(time.time()-t,1),'s')
    q=dict(key=key,g=shapely.to_wkb(g),conf=conf,z=z,rect=rect,field=F[s]); pickle.dump(q,open(out+'.tmp','wb')); os.replace(out+'.tmp',out); q['g']=g; return q
# ---- fusion
# open basins and drying beds of the five treatment plants, and bare ground, that the outline data shows as buildings: checked one by one on the satellite picture, Dec 2026 (a point inside each)
OPEN_BASINS=[[2425.7,4438.3],[2431.5,4356.7],[2467.5,4380.6],[2416.8,4372.1],[2382.8,4446.3],[2473.2,4460.6],[2356.9,4419.9],[2461.4,4526.0],[2457.7,4532.9],[2454.4,4540.4],[2450.1,4547.1],[2451.7,4553.5],[-2524.2,2168.9],[-2490.3,2151.8],[-2480.3,2159.3],[-2442.2,2054.0],[-2433.2,2060.8],[2971.1,-5132.6],[2976.5,-5054.1],[3005.2,-5056.3],[2980.9,-5081.3],[2800.2,4303.5],[2809.7,4279.5],[2887.9,4334.5],[2414.2,6048.0],[2413.7,6088.1],[2413.4,6127.9],[2412.9,6033.7],[2444.4,6100.6]]
def dry(g):
    k=np.ones(len(g),bool); k[STRtree(g).query(shapely.points(OPEN_BASINS),predicate='intersects')[1]]=False; return k
def osm_outlines():
    r=duckdb.sql(f"select wkb,name from '{cr.ROOT}/data/raw/buildings.parquet' where src[1]='OpenStreetMap'").fetchall(); p,i=shapely.get_parts(shapely.from_wkb([bytes(x[0]) for x in r]),return_index=True)
    return shapely.transform(p,lambda c:np.column_stack(to_xz(c[:,1],c[:,0]))),np.array([r[k][1] or '' for k in i],object)
def sides(g):
    """short and long side of the oriented envelope"""
    e=shapely.get_coordinates(shapely.get_exterior_ring(shapely.oriented_envelope(g))).reshape(-1,5,2); a,b=np.hypot(*(e[:,1]-e[:,0]).T),np.hypot(*(e[:,2]-e[:,1]).T); return np.minimum(a,b),np.maximum(a,b)
def over(a,b,tree=None):
    """pairs (i of a, j of b) that share ground, and how much"""
    i,j=(tree or STRtree(b)).query(a,predicate='intersects'); I=shapely.area(shapely.intersection(a[i],b[j])); m=I>.05; return i[m],j[m],I[m]
def fuse(log=print):
    """one outline per building -> dict g, src, conf, z, name, multi (0 one building, 1 perhaps several: cut only where a seam is visible, 2 a long row of houses).
    OpenStreetMap wins, then Google, Microsoft fills in what Google does not have (mostly big halls). Outlines of the same roof are never kept twice."""
    key=hashlib.md5(open(__file__,'rb').read()+b''.join(f'{os.stat(p).st_mtime_ns}{os.stat(p).st_size}'.encode() for p in sorted(glob.glob(cr.ROOT+'/data/raw/*.parquet'))+sorted(glob.glob(cr.ROOT+'/data/work/align_*.pkl')))).hexdigest(); out=cr.ROOT+'/data/work/fp_fused.pkl'
    try:
        q=pickle.load(open(out,'rb'))
        if q.get('key')==key: q['g']=shapely.from_wkb(q['g']); log('real outlines from the cache',len(q['g'])); return q
    except Exception: pass
    G,M=prep('G',log),prep('M',log); g,z,conf=G['g'],G['z'],G['conf']; a=shapely.area(g); ok=((z[:,1]>.12)|(a>60))&~((a<12)&(z[:,1]<.35)); ok&=dry(g); g,z,conf=g[ok],z[ok],conf[ok]; a=shapely.area(g); n0=len(g)
    # two witnesses: a Google outline that the 2023 roof raster hardly supports stays only if the newer Microsoft data (Feb 2026) has a building there too.
    # Random samples on the satellite picture: of the unconfirmed ones below .3 two thirds are yards, lanes, fields and shadows; from .3 on most are real roofs, they all stay
    i,_,I=over(g,M['g']); weak=(z[:,1]<.3)&(np.bincount(i,I,len(g))<=.4*a); log('google outlines without a second witness taken out',int(weak.sum()),'of',int((z[:,1]<.3).sum()),'weak ones, km2 %.2f'%(a[weak].sum()/1e6)); g,z,conf=g[~weak],z[~weak],conf[~weak]; a=shapely.area(g)
    # the same roof drawn twice: several small outlines inside a big one stay if they fill it, otherwise the big one stays
    i,j,I=over(g,g); m=(i!=j)&(a[i]<a[j]); i,j,I=i[m],j[m],I[m]; ins=I>.55*a[i]; fill=np.bincount(j[ins],I[ins],len(g))/a; num=np.bincount(j[ins],minlength=len(g)); dead=np.zeros(len(g),bool); dead[(num>=2)&(fill>.6)]=True; dead[i[ins&~dead[j]]]=True; g,z,conf=g[~dead],z[~dead],conf[~dead]; a=shapely.area(g)
    # OpenStreetMap
    o,on=osm_outlines(); b=shapely.area(o); zo=cr.zonal(ca.Align({**pickle.load(open(sorted(glob.glob(f'{cr.ROOT}/data/work/align_*.pkl'))[0],'rb'))}),o)
    i,j,I=over(g,o); full=np.bincount(j[I>.5*a[i]],minlength=len(o))>=20; seen=np.bincount(j,I,len(o)); i,j,I=over(M['g'],o); seen=np.maximum(seen,np.bincount(j,I,len(o))); gone=(b>400)&(zo[:,1]<.1)&(seen<.15*b)      # a market ground drawn as one building (20 or more houses inside); big ones that neither the raster nor Google nor Microsoft shows any more (cooling towers that were taken down): both looked at on the satellite picture
    log('osm outlines that are no building: whole grounds',int(full.sum()),'| gone',int(gone.sum())); o,on=o[~(full|gone)],on[~(full|gone)]
    i,j,I=over(g,o); dead=np.zeros(len(g),bool); dead[i[I>.4*a[i]]]=True; g,z,conf=g[~dead],z[~dead],conf[~dead]; a=shapely.area(g)
    # Microsoft
    m,zm=M['g'],M['z']; b=shapely.area(m); comp=4*np.pi*b/shapely.length(m)**2; k=(b>25)&(zm[:,1]>.4)&(comp>.3)&dry(m); m,zm,b=m[k],zm[k],b[k]; T=STRtree(g); i,j,I=over(m,g,T); cov=np.bincount(i,I,len(m))/b; i2,_,I2=over(m,o); covo=np.bincount(i2,I2,len(m))/b
    one=zm[:,3]<1.5+b/600; new=(cov<.25)&(covo<.2); hall=(b>400)&(cov>=.25)&(cov<.62)&(covo<.2)&(zm[:,1]>.5)&one; dead=np.zeros(len(g),bool); q=hall[i]&(I>.6*a[j]); dead[j[q]]=True; k=new|hall; log('outlines: google',n0,'| same roof twice',n0-len(g),'| osm',len(o),'| microsoft new',int(new.sum()),'halls that google has only in pieces',int(hall.sum()),'(pieces replaced',int(dead.sum()),')')
    g=np.concatenate([o,g[~dead],m[k]]); src=np.r_[np.full(len(o),3),np.full((~dead).sum(),1),np.full(k.sum(),2)]; zo=cr.zonal(ca.Align({**pickle.load(open(sorted(glob.glob(f'{cr.ROOT}/data/work/align_*.pkl'))[0],'rb'))}),o); z=np.concatenate([zo,z[~dead],zm[k]]); conf=np.r_[np.ones(len(o)),conf[~dead],np.full(k.sum(),.8)]; name=np.r_[on,np.full(len(g)-len(o),'',object)]
    # roofs that only Microsoft has, inside a bigger outline: what the others leave of it, only compact pieces at least 6 m wide where the raster shows a roof. The block is mapped, its division is not: bit 128
    r=M['g'][(M['z'][:,1]>.3)&(shapely.area(M['g'])>90)&dry(M['g'])]; i,j=STRtree(g).query(r,predicate='intersects'); q=np.argsort(i,kind='stable'); i,j=i[q],j[q]; st=np.flatnonzero(np.r_[True,i[1:]!=i[:-1]]) if len(i) else np.zeros(0,int); fat=shapely.buffer(g,.3,join_style='mitre'); r[i[st]]=[shapely.difference(r[u],shapely.union_all(fat[v])) for u,v in zip(i[st],np.split(j,st[1:]))]
    r=shapely.get_parts(shapely.buffer(shapely.buffer(r,-3,join_style='mitre'),3,join_style='mitre')); r=r[shapely.area(r)>=60]; zr=cr.zonal(ca.Align(pickle.load(open(sorted(glob.glob(f'{cr.ROOT}/data/work/align_*.pkl'))[0],'rb'))),r); k=(zr[:,1]>.5)&(4*np.pi*shapely.area(r)/shapely.length(r)**2>.42); r,zr=r[k],zr[k]
    log('roofs that only microsoft has, inside a bigger outline',len(r),'km2 %.3f'%(shapely.area(r).sum()/1e6)); g=np.concatenate([g,r]); src=np.r_[src,np.full(len(r),2|128)]; conf=np.r_[conf,np.full(len(r),.6)]; z=np.concatenate([z,zr]); name=np.r_[name,np.full(len(r),'',object)]
    # what still overlaps: the better outline keeps the shared strip
    a=shapely.area(g); score=np.minimum(a,400)*(.3+z[:,1])*(.5+conf)+(src==3)*1e4; i,j,I=over(g,g); m=(i!=j)&((score[i]>score[j])|((score[i]==score[j])&(i<j))); i,j,I=i[m],j[m],I[m]; dead=np.zeros(len(g),bool); dead[j[I>.7*a[j]]]=True; m=~dead[i]&~dead[j]; i,j=i[m],j[m]; o_=np.argsort(j,kind='stable'); i,j=i[o_],j[o_]; r=np.arange(len(j))-np.r_[0,np.cumsum(np.bincount(j,minlength=len(g)))][j]
    for t in range((r.max() if len(r) else -1)+1): m=r==t; g[j[m]]=shapely.difference(g[j[m]],g[i[m]])
    g=cg.largest(g,9); ok=~dead&(g!=None); g,src,conf,z,name=g[ok],src[ok],conf[ok],z[ok],name[ok]; a=shapely.area(g); lo,hi=sides(g); multi=np.where((a>170)&(z[:,3]>=2.5)&(src!=3),1,0); multi[(multi==1)&(hi>=26)&(hi>=2.6*lo)&(lo<19)]=2
    log('one outline per building:',len(g),'| source',{k:int((src&15==v).sum()) for k,v in SRC.items() if (src&15==v).any()},'| km2',round(a.sum()/1e6,2),'| perhaps several houses',int((multi==1).sum()),'long rows',int((multi==2).sum())); q=dict(key=key,g=shapely.to_wkb(g),src=src,conf=conf,z=z,name=name,multi=multi); pickle.dump(q,open(out+'.tmp','wb')); os.replace(out+'.tmp',out); q['g']=g; return q
if __name__=='__main__':
    import warnings; warnings.filterwarnings('ignore'); t=time.time()
    if sys.argv[1:]==['fuse']: fuse(); print(round(time.time()-t,1),'s')
    else: [prep(s) for s in sys.argv[1:]]
