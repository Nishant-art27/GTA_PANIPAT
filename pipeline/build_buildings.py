"""Buildings + places of Panipat -> web/data/buildings.pack, web/data/places.json (schema: ARCHITECTURE.md).
One command:  pipeline/.venv/bin/python pipeline/build_buildings.py      (needs data/raw/obt2023.tif once: pipeline/city_raster.py)
Stages: footprints (Overture) + 2023 height/presence raster -> register to the roads -> clean -> lane space (city_lanes, city_blocks) -> plots along visible seams (city_plots) -> pipeline/custom/*.json -> heights, kinds, roofs, walls (city_kinds, city_finish) -> places on walls with real sizes (city_places).
buildings.pack and places.json are always written together, their building numbers belong to each other. Results of slow steps are cached in data/work and recomputed only where the input changed."""
import re,os,sys,json,time,glob,hashlib,pickle,numpy as np,duckdb,shapely
from shapely import STRtree
from geo import *; from pack import write_pack
import city_align,city_raster as cr,city_geom as cg
os.chdir(cr.ROOT); OUT='web/data/'; DST=os.environ.get('CITY_OUT',OUT); TILE=250; T0=time.time()
def log(*a): print(f'[{time.time()-T0:5.1f}s]',*a,flush=True)
import city_lanes,city_blocks,city_plots,city_kinds as ck,city_finish as cf,city_places as cp
KIND=ck.KIND
import fcntl; os.makedirs('data/work',exist_ok=True); _lock=open('data/work/build_buildings.lock','w'); fcntl.flock(_lock,fcntl.LOCK_EX)   # one run at a time, otherwise the two files could come from different runs
# ---------------------------------------------------------------- inputs
edges=json.load(open(OUT+'roads.json'))['edges']; RD=cg.Roads(edges)
osm=json.load(open('data/raw/osm.json'))['elements']
def geom_of(e):
    g=e.get('geometry'); 
    return shapely.Polygon([to_xz(q['lat'],q['lon']) for q in g]).buffer(0) if g and len(g)>3 else None
rows=duckdb.sql("select wkb,src[1],name,class from 'data/raw/buildings.parquet'").fetchall()
raw,ri=shapely.get_parts(shapely.from_wkb([bytes(r[0]) for r in rows]),return_index=True); raw=shapely.transform(raw,lambda c:np.column_stack(to_xz(c[:,1],c[:,0]))); src=np.array([rows[i][1][0] for i in ri]); rname=np.array([rows[i][2] or '' for i in ri],object)
log('inputs',len(edges),'edges',len(raw),'footprints')
os.makedirs('data/work',exist_ok=True)
key=hashlib.md5(open(city_align.__file__,'rb').read()+str(os.path.getsize('data/raw/osm.json')).encode()).hexdigest()[:12]   # measured once per OSM extract: hand-added lanes do not change it
import city_lanes; fn=f'data/work/align_{key}.pkl'
if os.path.exists(fn): AL=city_align.Align(pickle.load(open(fn,'rb')))
else:
    AL=city_align.compute(edges,{'G':raw[src=='G'],'M':raw[src=='M']}); [os.remove(f) for f in glob.glob('data/work/align_*.pkl')]; pickle.dump(AL.F,open(fn+'.tmp','wb')); os.replace(fn+'.tmp',fn)
log('registration ready')
# ---------------------------------------------------------------- hand-made corrections (pipeline/custom/*.json) and the owner's edits
CU=dict(remove=[],vacant=[],buildings=[],cut=[],kinds=[]); PRIO={'landmarks':0,'vikas':1}
for f in sorted(glob.glob('pipeline/custom/*.json'),key=lambda f:PRIO.get(os.path.basename(f)[:-5],2)):
    try: q=json.load(open(f))
    except Exception as ex: log('custom file skipped',f,ex); continue
    for k in CU: CU[k]+=[dict(poly=v,src=os.path.basename(f)[:-5]) if not isinstance(v,dict) else {**v,'src':os.path.basename(f)[:-5]} for v in q.get(k) or []]
def ll(P): p=shapely.Polygon([to_xz(b,a) for a,b in P]); return p if p.is_valid else p.buffer(0)
def polylist(L): L=[ll(q['poly']) for q in L if len(q.get('poly') or [])>=3]; return cg.largest(np.array(L,object),1) if L else np.zeros(0,object)
rem,vac=(np.array([p for p in polylist(CU[k]) if p is not None],object) for k in('remove','vacant')); cus=[q for q in CU['buildings'] if len(q.get('poly') or [])>=3]; cusp=polylist(cus); k=[i for i,p in enumerate(cusp) if p is not None and p.area>4]; cus,cusp=[cus[i] for i in k],cusp[k] if len(k) else np.zeros(0,object)
if len(cusp):      # two agents drew the same house: the earlier file wins
    i,j=STRtree(cusp).query(cusp,predicate='intersects'); m=np.array([cus[a]['src']!=cus[b]['src'] and a<b for a,b in zip(i,j)],bool); i,j=i[m],j[m]; m=shapely.area(shapely.intersection(cusp[i],cusp[j]))>.3*shapely.area(cusp[j]); drop=set(j[m].tolist()); k=[i for i in range(len(cus)) if i not in drop]; cus,cusp=[cus[i] for i in k],cusp[k]
    c=shapely.centroid(cusp); lmr=np.array([ll(q['poly']) for q in CU['remove'] if q['src']=='landmarks'],object)
    if len(lmr): i=np.unique(STRtree(c).query(lmr,predicate='contains')[1]); drop={a for a in i if cus[a]['src']!='landmarks'}; k=[i for i in range(len(cus)) if i not in drop]; cus,cusp=[cus[i] for i in k],cusp[k]
# high-voltage towers are mapped, houses under them are not: no plot is filled there, a false footprint of the tower itself goes, a big hall gets a notch
try:
    from pack import read_pack as _rp
    _h=_rp('web/data/lights.pack')[0]['hv_t'].reshape(-1,4); TOW=shapely.buffer(shapely.points(_h[:,0],_h[:,1]),4.0,quad_segs=2); vac=np.concatenate([vac,np.array(list(TOW),object)]) if len(vac) else np.array(list(TOW),object)
except Exception as ex: TOW=np.array([],object); log('no towers known yet',ex)
log('custom:',len(cus),'buildings',len(rem),'remove',len(vac),'vacant')
try: OWN=json.load(open(os.environ.get('CITY_EDITS',OUT+'edits.json')))
except Exception: OWN={}
own_wd={k:(v.get('wd') or 0,v.get('dp') or 0) for k,v in (OWN.get('place') or {}).items() if v.get('wd') or v.get('dp')}; signs=[(v['x'],v['z']) for v in (OWN.get('sign') or {}).values() if 'x' in v and 'z' in v]
# ---------------------------------------------------------------- lanes: how much room every road needs
lk=hashlib.md5(open(city_lanes.__file__,'rb').read()+key.encode()+b''.join(shapely.to_wkb(RD.line))).hexdigest()[:12]; fn=f'data/work/lanes_{lk}.npy'
if os.path.exists(fn): LM=np.load(fn)
else: LM=city_lanes.measure(RD,AL); [os.remove(f) for f in glob.glob('data/work/lanes_*.npy')]; np.save(fn,LM)
ck_=f"data/work/clear_{hashlib.md5(lk.encode()+open(city_blocks.__file__,'rb').read()+RD.w.tobytes()).hexdigest()[:12]}.npz"      # the same answer every time, so it is kept
if os.path.exists(ck_): _c=np.load(ck_); half,lane_q,how=_c['half'],_c['lane_q'],_c['how']
else: half,lane_q,how=city_blocks.clearance(RD,LM); [os.remove(f) for f in glob.glob('data/work/clear_*.npz')]; np.savez(ck_,half=half,lane_q=lane_q,how=np.asarray(how,str))
log('lane space (km by source)',{k:round(RD.len[how==k].sum()/1000) for k in np.unique(how)})
KEEPOUT=shapely.buffer(RD.line,half,quad_segs=3); KT=STRtree(KEEPOUT)
if len(cusp):      # hand-traced houses: corners that reach into the carriageway are cut off, modelled buildings (custom) stay as they are
    k=np.array([i for i,q in enumerate(cus) if not q.get('custom')],int); q=cg.largest(cg.subtract(cusp[k],shapely.buffer(RD.line[~RD.elev],RD.w[~RD.elev]/2+.12,quad_segs=3)),9); ok=np.array([a is not None and a.area>.45*b.area for a,b in zip(q,cusp[k])]); ok|=np.array([a is not None and a.area>=14 for a in q]); cusp[k[ok]]=q[ok]; gone=set(k[~ok].tolist()); log('hand-traced houses cut back from the road',int(sum(a.area<b.area-.3 for a,b in zip(q[ok],[ll(cus[i]['poly']) for i in k[ok]]))),'nothing useful left beside the road, taken out:',[[round(v) for v in cusp[i].centroid.coords[0]] for i in k[~ok]][:12]); K_=[i for i in range(len(cus)) if i not in gone]; cus,cusp=[cus[i] for i in K_],cusp[K_]
# ---------------------------------------------------------------- footprints: the REAL outlines come first (city_footprints: Google v3 complete, Microsoft 2026, OpenStreetMap), already moved to the roads
import city_footprints as fp
def inside(P,polys):
    m=np.zeros(len(P),bool)
    if len(polys) and len(P): m[STRtree(shapely.centroid(P)).query(polys,predicate='contains')[1]]=True
    return m
def compact(P): return 4*np.pi*shapely.area(P)/np.maximum(shapely.length(P),1e-6)**2
def dedupe(g,score,frac=.5):      # overlaps: the better footprint wins, the other loses the shared part or disappears
    a=shapely.area(g); i,j=STRtree(g).query(g,predicate='intersects'); m=(i!=j)&((score[i]>score[j])|((score[i]==score[j])&(i<j))); i,j=i[m],j[m]; inter=shapely.area(shapely.intersection(g[i],g[j])); m=inter>.05; i,j,inter=i[m],j[m],inter[m]
    dead=np.zeros(len(g),bool); dead[j[inter>frac*a[j]]]=True; m=~dead[i]&~dead[j]; i,j=i[m],j[m]; o=np.argsort(j,kind='stable'); i,j=i[o],j[o]; r=np.arange(len(j))-np.r_[0,np.cumsum(np.bincount(j,minlength=len(g)))][j]; g=g.copy()
    for k in range((r.max() if len(r) else -1)+1): m=r==k; g[j[m]]=shapely.difference(g[j[m]],g[i[m]])
    return g,dead
ind=np.array(city_blocks.polys(osm,geom_of,lambda t:t.get('landuse')=='industrial'),object); AREA_NO,LINE_NO=city_blocks.forbidden(osm,geom_of,to_xz)
# CITY_BOX=x0,z0,x1,z1 builds only this part (for quick trials, together with CITY_OUT)
BOX=[float(v) for v in os.environ['CITY_BOX'].split(',')] if os.environ.get('CITY_BOX') else None; assert BOX is None or os.environ.get('CITY_OUT'),'CITY_BOX only together with CITY_OUT'
def inbox(P):
    if not BOX or not len(P): return np.ones(len(P),bool)
    b=shapely.bounds(P); x,z=(b[:,0]+b[:,2])/2,(b[:,1]+b[:,3])/2; return (x>=BOX[0])&(z>=BOX[1])&(x<BOX[2])&(z<BOX[3])
HALL=(.56,.42)      # buildings per 100 m2 in the count band (Google 2.5D, 2023): fewer = one hall, not houses; second value inside mapped residential areas. Checked on 129 roofs in the satellite picture: 59 of 61 so named are halls, 17 of 17 in the blind part
q=fp.fuse(log); A,asrc,az,multi=q['g'],q['src'].copy(),q['z'],q['multi'].copy(); m=inbox(A)&~inside(A,rem)&~inside(A,vac)&~(inside(A,AREA_NO)&(az[:,1]<.4)); A,asrc,az,multi=(v[m] for v in(A,asrc,az,multi)); multi[inside(A,ind)]=0; _h=(multi>0)&(az[:,3]/shapely.area(A)*100<HALL[1]); multi[_h]=0; _d=az[:,3]/shapely.area(A)*100; _i=inside(A,ind); multi[(asrc&15==3)&(shapely.area(A)>900)&(az[:,3]>=8)&(_d>.8)&~_i]=1; _h2=(multi==1)&(az[:,3]>=2.5)&((_d>.8)|(shapely.area(A)>600)&(_d>HALL[0]))&~_i; import build_landuse as landuse; _h2|=_i&(landuse.zone(shapely.centroid(A),landuse.areas(osm))==2)&((asrc&15)!=3)&(az[:,3]>=5)&(_d>.6); multi[_h2]=2      # the count band sees several houses: cut like the plots around, also a whole block that OSM draws as one
log('real outlines',len(A),'| large halls that are not cut into houses',int(_h.sum()),'| dense ones that hold several houses',int(_h2.sum()))
CUT=np.array([p for p in polylist(CU['cut']) if p is not None],object); more=[]      # yards and inner courts that the open data draws as roof, each one looked at: the outline opens there, every larger part of it stays, nothing is built inside
if len(CUT):
    hit=set()
    for k in np.unique(STRtree(A).query(CUT,predicate='intersects')[1]):
        p=shapely.difference(A[k],shapely.union_all(CUT[shapely.intersects(CUT,A[k])]))
        if A[k].area-p.area<120: continue
        p=sorted((v for v in shapely.get_parts(shapely.buffer(shapely.buffer(p,-.9,join_style='mitre'),.9,join_style='mitre')) if v.area>60),key=lambda v:-v.area)
        if p: A[k]=p[0]; hit.add(int(k)); more+=[(k,v) for v in p[1:]]
    if more: k=np.array([a for a,_ in more]); A=np.concatenate([A,np.array([v for _,v in more],object)]); asrc,az,multi=(np.concatenate([v,v[k]]) for v in(asrc,az,multi))
    A=cg.largest(A,1); k=np.r_[np.array(sorted(hit),int),np.arange(len(A)-len(more),len(A))]; az[k]=cr.zonal(AL,A[k]); vac=np.concatenate([vac,CUT]) if len(vac) else CUT; log('yards and courts opened',len(CUT),'| outlines that fell into parts',len(more))
if len(TOW):
    _i=np.unique(STRtree(TOW).query(A,'intersects')[0]); _q=cg.largest(cg.subtract(A[_i],TOW),12); _ok=np.ones(len(A),bool)
    for _k,_p in zip(_i,_q):
        if _p is not None and _p.area>.6*A[_k].area: A[_k]=_p
        else: _ok[_k]=False
    A,asrc,az,multi=(v[_ok] for v in(A,asrc,az,multi)); log('outlines cut or taken out at high-voltage towers',len(_i),int((~_ok).sum()))
# lanes, railway, canals and hand-made houses take their room; what is left of an outline must still be a building
a0=shapely.area(A); FIXED=[v for v in(cusp,vac,rem) if len(v)]; A=cg.subtract(A,KEEPOUT,KT); A=cg.subtract(A,np.concatenate([LINE_NO]+FIXED)); A=cg.largest(shapely.simplify(A,.12),8); m=A!=None; A,asrc,az,multi,a0=(v[m] for v in(A,asrc,az,multi,a0)); a1=shapely.area(A); m=((a1>=.3*a0)|(a1>=14))&(cg.width(A)>2.2)&((compact(A)>.2)|(2*a1/np.maximum(shapely.length(A),1e-6)>3)&(az[:,1]>=.5)); log('real outlines: kept',int(m.sum()),'| trimmed at a lane or a hand-made house',int((a1[m]<.98*a0[m]).sum()),'| nothing useful left',int((~m).sum()),'| share of their ground kept %.3f'%(a1[m].sum()/a0.sum())); A,asrc,az,multi=(v[m] for v in(A,asrc,az,multi)); MT=STRtree(A)
# ---------------------------------------------------------------- the rest: ground inside the blocks without an outline, wide enough for a house
stop=[v for v in(A,cusp,vac,rem) if len(v)]; BL,isl,_,NO=city_blocks.blocks(RD,half,AL,osm,geom_of,to_xz,np.concatenate([shapely.buffer(A,.35,join_style='mitre')]+stop[1:]),log); BL,i=shapely.get_parts(shapely.buffer(shapely.buffer(BL,-1.6,join_style='mitre'),1.6,join_style='mitre'),return_index=True); isl=isl[i]; m=(shapely.get_type_id(BL)==3)&(shapely.area(BL)>14)&inbox(BL); BL,isl=BL[m],isl[m]; log('patches without an outline',len(BL),round(shapely.area(BL).sum()/1e6,1),'km2')
sp=np.flatnonzero(multi>0); PL,PQ=city_plots.run(np.concatenate([BL,A[sp]]),np.r_[inside(BL,ind)*1+isl*2,np.where(multi[sp]==1,1,0)+4].astype(int),None,AL,log=log,cache='data/work/plots%s.pkl'%('_box' if BOX else '')); s4=(PQ[:,3].astype(int)&4)>0
# outlines with several houses: cut only along seams the satellite shows (long rows of quarters also at typical widths); the pieces always fill the mapped outline
SP=PL[s4]; i,j=STRtree(A[sp]).query(shapely.point_on_surface(SP),predicate='intersects'); k=np.unique(i,return_index=True)[1]; i,j=i[k],sp[j[k]]; SP=cg.largest(shapely.intersection(SP[i],A[j]),4); m=SP!=None; SP,par=SP[m],j[m]; small=(cg.width(SP)<3.4)|(shapely.area(SP)<20); big=SP[~small]; bp=par[~small]; n2=np.bincount(bp,minlength=len(A)); m=n2[bp]>1; big,bp=big[m],bp[m]
if len(big): u=np.unique(bp); left=shapely.get_parts(cg.subtract(A[u],shapely.buffer(big,.005,join_style='mitre'))); left=left[(shapely.get_type_id(left)==3)&(shapely.area(left)>.05)]; SP=cg.largest(shapely.simplify(cg.absorb(big,left),.12),9)
else: SP=big
m=SP!=None if len(SP) else np.zeros(0,bool); SP,bp=SP[m],bp[m]; tot=np.bincount(bp,shapely.area(SP),len(A)); m=(tot[bp]>np.where(multi[bp]==2,.75,.88)*shapely.area(A)[bp])&(np.bincount(bp,minlength=len(A))[bp]>1); SP,bp=SP[m],bp[m]; single=np.ones(len(A),bool); single[bp]=False; log('outlines divided into several houses',int((~single).sum()),'->',len(SP))
# estimates: only where the raster itself shows a roof, not the blur beside a mapped one
PL,PQ=PL[~s4],PQ[~s4]; PL=cg.largest(shapely.simplify(cg.subtract(PL,np.concatenate([KEEPOUT,NO]+stop)),.2),12); m=PL!=None; PL,PQ=PL[m],PQ[m]; q,dead=dedupe(PL,shapely.area(PL)*(.2+PQ[:,0]),.45); q[dead]=None; PL=cg.largest(q,12); PL=PL[PL!=None]
def roofs_only(P): z_=cr.zonal(AL,P); w=cg.width(P); a_=shapely.area(P); return P[(z_[:,1]>=np.where(a_<45,.56,.5))&(z_[:,2]>.7)&(w>=3.3)&(a_>=14)&(compact(P)>.28)]
PL=roofs_only(PL); log('estimated houses where the satellite sees a roof without an outline',len(PL))
from rasterio import features; import rasterio
def toraster(P): c=shapely.get_coordinates(shapely.centroid(P)); d=np.column_stack(AL.road(c[:,0],c[:,1])); co,ix=shapely.get_coordinates(P,return_index=True); return shapely.set_coordinates(P.copy(),co+d[ix])
have=np.concatenate([PL]+stop+[NO,KEEPOUT]); TR=rasterio.Affine(1,0,cr.X0,0,1,cr.Z0); RS=cr.one_m()[0]; MS=(RS>.5*250)&(features.rasterize(((q,1) for q in toraster(have)),out_shape=RS.shape,transform=TR,dtype='uint8')==0)
for _ in range(2): q=MS.copy(); q[1:-1,1:-1]=MS[1:-1,1:-1]&MS[:-2,1:-1]&MS[2:,1:-1]&MS[1:-1,:-2]&MS[1:-1,2:]; MS=q
bl=np.array([shapely.geometry.shape(v) for v,_ in features.shapes(MS.astype('uint8'),mask=MS,connectivity=4,transform=TR)],object); bl=bl[shapely.area(bl)>20]; bl=bl[inbox(bl)] if len(bl) else bl; EX=np.zeros(0,object)
if len(bl):
    c=shapely.get_coordinates(shapely.centroid(bl)); d=np.column_stack(AL.road(c[:,0],c[:,1])); co,ix=shapely.get_coordinates(bl,return_index=True); bl=shapely.set_coordinates(bl,co-d[ix]); bl=shapely.simplify(shapely.buffer(bl,2.2,join_style='mitre'),1.3); r=shapely.oriented_envelope(bl); bl=np.where(shapely.area(bl)>.78*shapely.area(r),r,bl); bl=cg.largest(cg.subtract(bl,have),45); bl=bl[bl!=None]; bl=bl[(cg.width(bl)>4)&(compact(bl)>.32)]; EX,dead=dedupe(bl,shapely.area(bl)); EX=cg.largest(EX[~dead],45); EX=EX[EX!=None]; EX=roofs_only(EX) if len(EX) else EX
log('roofs added from the raster itself',len(EX)); PL=np.concatenate([PL,EX])
# ---------------------------------------------------------------- one list of buildings
def valid(P):
    P=shapely.transform(P,lambda c:np.round(c,2)); b=~shapely.is_valid(P)
    if b.any():      # stays the same house: snapped to the centimetre grid as a valid polygon, never replaced by its bounding rectangle
        q=cg.largest(shapely.set_precision(shapely.make_valid(P[b]),.01),2); u=q==None; q[u]=shapely.set_precision(shapely.convex_hull(P[b][u]),.01); P=P.copy(); P[b]=q
    f=~shapely.is_valid(shapely.transform(P,lambda c:c.astype(np.float32).astype(float)))      # the file holds 32-bit numbers: a corner that lies on a wall can slip through it
    if f.any(): q=cg.largest(shapely.set_precision(shapely.buffer(shapely.buffer(P[f],-.03,join_style='mitre'),.03,join_style='mitre'),.01),2); u=q==None; q[u]=P[f][u]; P=P.copy(); P[f]=q
    return P
one=A[single]; g=np.concatenate([PL,SP,one,cusp]); origin=np.repeat([0,2,1,3],[len(PL),len(SP),len(one),len(cusp)]); bsrc=np.r_[np.zeros(len(PL),int),asrc[bp]|128,asrc[single],[5 if q.get('custom') else 4 for q in cus]].astype(int); infill=origin==0; n=len(g)
g,_n=cg.close_gaps(g,origin<3,np.concatenate([KEEPOUT,LINE_NO]+([vac] if len(vac) else [])),cache='data/work/slits%s.pkl'%('_box' if BOX else '')); m=origin<3; g[m]=shapely.simplify(g[m],.05); g,_s=cg.shave(g,m); g=valid(g); log('slits between neighbours closed',_n,'| thin strips taken off',_s)
g=cg.no_overlap(g,np.array([0,3,2,4])[origin]+(bsrc&15==3)*.5,origin==3); m=g!=None; log('estimated or doubled houses on the ground of a mapped one taken out',int((~m).sum())); PL,SP,one=(shapely.area(g[m&(origin==t)]) for t in(0,2,1)); g,origin,bsrc,infill=g[m],origin[m],bsrc[m],infill[m]; g=valid(g); n=len(g)
log('buildings',n,'= real outlines',len(one),'+ parts of a real outline',len(SP),'+ hand-made',len(cusp),'+ estimated',len(PL),'(%.1f %%)'%(100*len(PL)/n))
W=cf.walls(g,RD); fv=W['fv']; road=W['road'][fv]; z=cr.zonal(AL,g,(.75,)); area=shapely.area(g); c=shapely.get_coordinates(shapely.centroid(g)); inI=inside(g,ind)
log('walls: party',W['party'].mean().round(3),'front on a road',W['hasroad'].mean().round(3))
# ---------------------------------------------------------------- heights, kinds
hr=z[:,4]; floors=np.clip(np.round((hr-.8)/3.05),1,30).astype(int); floors[area<14]=1; kind=np.zeros(n,int)
KP,KK,KA=ck.osm_kinds(osm,geom_of); C=STRtree(shapely.points(c))
for p,k,m in sorted(zip(KP,KK,KA),key=lambda q:-q[0].area): i=C.query(p,predicate='contains'); i=i[area[i]>=max(m,18)]; kind[i]=k
import build_landuse as landuse; ZA=landuse.areas(osm); _z=landuse.zone(shapely.points(c),ZA)
hall=((bsrc&15)>0)&((bsrc&128)==0)&(area>250)&(floors<=2)&(z[:,3]/np.maximum(area,1)*100<np.where(_z==1,HALL[1],HALL[0]))      # one large low roof that the 2023 count band sees as a single building: mill, workshop, store
free=kind==0; shed=((area>300)&inI|(area>900)&(z[:,3]/np.maximum(area,1)*100<.7)|hall)&(hr<13); log('halls outside the mapped industrial areas',int((free&hall&~(((area>300)&inI)|(area>900))).sum())); kind[free&shed]=4; kind[free&(area<13)]=14
u=free&(_z==7); kind[u]=np.where(area[u]>=60,4,14)      # pump houses, tanks and halls inside mapped sewage, water and power plants are not dwellings
frm=(road>=0)&RD.main[np.maximum(road,0)]&(W['gap'][fv]<7)
for i,q in zip(range(n-len(cus),n),cus):
    k=q.get('kind','house'); kind[i]=15 if q.get('custom') else KIND.get(k,0) if isinstance(k,str) else int(k)
    if q.get('floors'): floors[i]=int(q['floors'])
csrc=np.array(['']*(n-len(cus))+[q['src'] for q in cus],object); fixed=np.zeros(n,bool); fixed[n-len(cus):]=[bool(q.get('custom')) or q.get('kind','house')!='house' for q in cus]
# ---------------------------------------------------------------- places on walls
areas=json.load(open(OUT+'areas.json')) if os.path.exists(OUT+'areas.json') else []; areas=areas if isinstance(areas,list) else sum((v for v in areas.values() if isinstance(v,list)),[]); _ap=areas+([dict(name=b['name'],lines=b['lines']) for b in json.load(open(OUT+'bazaars.json'))['bazaars'] if b['sure']!='weak'] if os.path.exists(OUT+'bazaars.json') else []); areas=[a['name'] for a in areas if a.get('name')]
P=cp.load(areas,osm,log,_ap,edges); named={cp.norm(q['name']):i for i,q in zip(range(n-len(cus),n),cus) if q.get('name')}; MB={}
for k,((mx,mz),_) in cp.MALL.items():
    q=[named[cp.norm(v)] for v in(k,{'Fun City Mall':'Unity One Mall','Haryana Agro Mall':'Agro Mall'}.get(k,k)) if cp.norm(v) in named]
    if not q: i=C.query(shapely.Point(mx,mz).buffer(45),predicate='intersects'); q=[i[np.argmax(area[i])]] if len(i) and area[i].max()>600 else []
    if q: MB[k]=int(q[0]); kind[q[0]]=kind[q[0]] if fixed[q[0]] else 3
for a_,b_ in json.load(open('pipeline/custom/places_fix.json'))['places_fix'].get('names',{}).items():      # a place that got another name keeps its building (the old bus stand)
    if cp.norm(a_) in named: named[cp.norm(b_)]=named.pop(cp.norm(a_))
for p in P:
    b_=named.get(cp.norm(p['name']))
    if b_ is not None and np.hypot(c[b_,0]-p['x'],c[b_,1]-p['z'])<400: MB[p['name']]=b_
# petrol pumps: the canopy seen near the pin belongs to the pump, the shops module draws it
gone=np.zeros(n,bool)
for p in P:
    if p['grp']!='fuel': continue
    i=C.query(shapely.Point(p['x'],p['z']).buffer(38),predicate='intersects'); i=i[(origin[i]<3)&(area[i]>45)&(area[i]<330)&(hr[i]>3)&(hr[i]<8.5)&~gone[i]&(np.bincount(W['own'],W['party'],n)[i]==0)]
    if len(i): r,D,_=RD.nearest(c[i],60.); i=i[np.argmin(np.hypot(*(c[i]-(p['x'],p['z'])).T)+D*.5)]; q=shapely.get_coordinates(shapely.oriented_envelope(g[i]).exterior); e=sorted((np.hypot(*(q[1]-q[0])),np.hypot(*(q[2]-q[1])))); p.update(x=float(c[i,0]),z=float(c[i,1]),can=(round(float(e[1]),1),round(float(e[0]),1)),src='row' if infill[i] else 'footprint'); gone[i]=True
if gone.any():
    m=~gone; ren=np.cumsum(m)-1; g,origin,infill,floors,kind,hr,area,c,inI,csrc,fixed,bsrc=(q[m] for q in(g,origin,infill,floors,kind,hr,area,c,inI,csrc,fixed,bsrc)); MB={k:int(ren[v]) for k,v in MB.items()}; n=len(g); W=cf.walls(g,RD); fv=W['fv']; road=W['road'][fv]; frm=(road>=0)&RD.main[np.maximum(road,0)]&(W['gap'][fv]<7)
P=cp.assign(P,g,W,floors,kind,RD,infill,MB,(csrc=='landmarks'),signs,own_wd,log)
for p in P:
    if 'can' in p: p['wd'],p['dp'],p['dsrc']=*p.pop('can'),p.pop('src')
# what a place is tells what its building is
SCH=re.compile(r'school|vidyalaya|vidya mandir|college|convent|gurukul|polytechnic|university',re.I)
for p in P:
    b=p['b']
    if b<0 or fixed[b] or p['mv']>32: continue
    a,G=area[b],p['grp']; k=None
    if G=='temple' and 18<a<900: k=7
    elif G=='mosque' and a>30: k=8
    elif G=='gurudwara' and a>30: k=9
    elif G=='school' and a>170 and SCH.search(p['name']): k=5
    elif G=='hospital' and a>110: k=6
    elif G=='hotel' and a>110 and p['cat']!='event_venue': k=12
    elif G=='mall' and a>900: k=3
    elif G=='factory' and a>220: k=4
    elif G in('govt','bus') and a>70: k=10
    elif G in('cinema','bank','gym') and a>150: k=2
    if k and (kind[b] in(0,1,2,4,14) or k in(7,8,9)) and not(kind[b]==5 and k==7 and a>400): kind[b]=k
for q in CU['kinds']:      # what a building is, known by its name and seen on the picture
    i=STRtree(g).query(shapely.Point(*to_xz(q['at'][1],q['at'][0])),predicate='within')
    if len(i)==1: kind[i]=KIND[q['kind']]
    else: log('kind by hand: no single building there',q.get('name'),len(i))
# the dargah and Devi Mandir are modelled by hand; ordinary houses around them must not get domes and spires just because the mapped temple ground covers them
_lm=[i for i in range(len(kind)) if csrc[i]=='landmarks' and kind[i]==15]; _wor={p['b'] for p in P if p['b']>=0 and p['grp'] in('temple','mosque','gurudwara')}
if _lm:
    _q=shapely.points([(q.x,q.y) for q in shapely.centroid(np.array(g))]); _t=STRtree(_q[_lm]); _n=0
    for i in np.unique(_t.query(_q,'dwithin',140.)[0]):
        if kind[i] in(7,8,9) and not fixed[i] and i not in _wor: kind[i]=0; _n+=1
    log('houses next to landmarks no longer shown as temple or mosque',_n)
# ---------------------------------------------------------------- shops: known ones, and closed shutters without a name where the street is clearly a bazaar
own,rw=W['own'],W['road']; shop=np.zeros(len(own),bool); NOSHOP={'school','factory','temple','mosque','gurudwara','church','park','landmark','station','govt','hospital','hotel'}
pw=np.array([p['_w'] for p in P if p['b']>=0 and p['floor']==0 and p['grp'] not in NOSHOP],int); shop[pw]=True; mid=W['mid']; sp=mid[pw]; ST=STRtree(shapely.points(sp)); f=np.flatnonzero((rw>=0)&(W['L']>2.4)&(W['gap']<7.5)&np.isin(kind[own],(0,1,2))&(csrc[own]!='landmarks')); i,j=ST.query(shapely.points(mid[f]).astype(object),predicate='dwithin',distance=45.); same=(rw[f[i]]==rw[pw[j]])|(RD.name[np.maximum(rw[f[i]],0)]==RD.name[np.maximum(rw[pw[j]],0)])&(RD.name[np.maximum(rw[f[i]],0)]!=''); dens=np.bincount(i[same],minlength=len(f)); rk=RD.rank[rw[f]]; need=np.where(rk>=5,1,np.where(rk==4,2,np.where(rk==3,3,4))); built=np.bincount(own,W['party'],n)[own[f]]>0
shop[f[(dens>=need)&(built|(dens>=2*need))]]=True
# bazaars: commercial areas and streets named so in OpenStreetMap, and blocks where the open data already knows many shops
BZ=re.compile(r'ba+z+a+r|mandi|market|chowk',re.I); com=[p for p in(geom_of(e) for e in osm if (e.get('tags',{}).get('landuse') in('commercial','retail') or e.get('tags',{}).get('amenity')=='marketplace') and BZ.search(e['tags'].get('name',''))) if p is not None]; pf=shapely.points(mid[f]); near=np.bincount(ST.query(pf,predicate='dwithin',distance=60.)[0],minlength=len(f)); inC=np.zeros(len(f),bool)
if com: inC[STRtree(pf).query(np.array(com,object),predicate='contains')[1]]=True
street=np.array([bool(re.search(r'ba+z+a+r',v,re.I)) for v in RD.name],bool)[rw[f]]; shop[f[(inC|street|(near>=8)|((near>=5)&(rk>=3)))&(W['L'][f]<45)]]=True; log('shop walls',int(shop.sum()),'of them with a known name',len(set(pw.tolist())))
sb=np.zeros(n,bool); sb[own[shop]]=True; k=np.isin(kind,(0,1)); kind[k&sb]=1; kind[(kind==1)&((area>300)|(floors>3))]=2; tall=(kind==0)&((floors>4)|((floors>3)&(area>280)))&(area>90); kind[tall]=11
# ---------------------------------------------------------------- roofs, heights
met=np.isin(kind,(4,14))|(inI&(area>150)); RF=ck.roofs(g,area>100,AL,log); roof,rt=ck.roof_class(RF,area,met); roof=np.where((roof==0)&(kind==4)&(area>1500)&~inI,2,roof); roof[kind==14]=2; tint=np.zeros(n,int); hx=lambda s:0x1000000|int(str(s).lstrip('#')[:6],16)
per=np.clip((hr-.35)/floors,2.9,3.45); h=np.where(kind==4,np.clip(hr,4.2,18),floors*per+.35); floors=np.where(kind==4,np.where(hr>8,2,1),floors); h=np.where(kind==14,np.clip(hr,2.3,3.4),h); hand=np.zeros(n,bool)
for i,q in zip(range(n-len(cus),n),cus):
    if q.get('h'): h[i]=float(q['h'])
    if q.get('floors'): floors[i]=int(q['floors'])
    roof[i]=q.get('roof',0) or 0; rt[i]=hx(q['roofTint']) if q.get('roofTint') else 0; tint[i]=hx(q['tint']) if q.get('tint') else 0
h=np.round(h,2); VN=[p for p in(geom_of(e) for e in osm if e.get('tags',{}).get('name')=='Vikas Nagar' and 'geometry' in e) if p is not None]; flags=infill*1+inside(g,np.array(VN,object))*2+frm*4
nar=(rw>=0)&(RD.w[np.maximum(rw,0)]<4); E=W['party']*1+2*((rw>=0)&~nar)+8*nar+4*(shop&~W['party'])
# ---------------------------------------------------------------- write both files together
tp=DST+f'buildings.pack.{os.getpid()}.new'; hsrc=np.where(hr>0,1,0); hsrc[n-len(cus):]=[2 if q.get('custom') else 0 if q.get('hguess') else 1 for q in cus] if len(cus) else hsrc[n-len(cus):]
zone=landuse.zone(shapely.points(c),ZA)   # mapped land use, 0 = not mapped
order=cf.write(tp,g,W,h,floors,kind,roof,flags,tint,rt,E,TILE,extra=dict(src=bsrc.astype(np.uint8),hsrc=hsrc.astype(np.uint8),zone=zone)); new=np.empty(n,int); new[order]=np.arange(n); J=[]
for p in sorted(P,key=lambda p:p['id']):
    q=dict(id=p['id'],name=p['name'],cat=p['cat'],grp=p['grp'],conf=p['conf'],x=round(p['x'],1),z=round(p['z'],1),b=int(new[p['b']]) if p['b']>=0 else -1,e=p['e'],t0=p['t0'],t1=p['t1'],floor=p['floor'],addr=p['addr'],brand=p['brand'],wd=p['wd'],dp=p['dp'],dsrc=p['dsrc'],mv=p['mv'])
    if p.get('mall'): q['mall']=p['mall']
    J.append(q)
tj=DST+f'places.json.{os.getpid()}.new'; json.dump(J,open(tj,'w'),ensure_ascii=False,separators=(',',':')); os.replace(tp,DST+'buildings.pack'); os.replace(tj,DST+'places.json')
LG_='data/work/lane_gaps.json' if DST==OUT else DST+'lane_gaps.json'   # a trial build never touches the live files
q=lane_q; m=~np.isnan(q)&(RD.rank<=3)&(RD.len>12); mp=shapely.get_coordinates(shapely.line_interpolate_point(RD.line,.5,normalized=True)); json.dump(dict(note='wall-to-wall width of lanes from the 2023 height/presence raster (independent of buildings.pack), typical error 0.9 m. key = rounded edge midpoint',gap={f'{round(a)}_{round(b)}':round(float(w),1) for a,b,w in zip(mp[m,0],mp[m,1],q[m])}),open(LG_+'.tmp','w')); os.replace(LG_+'.tmp',LG_)
log('written: buildings',n,'infill',int(infill.sum()),'places',len(J),'| kinds',{k:int((kind==v).sum()) for k,v in KIND.items()},'| floors',np.bincount(np.minimum(floors,12)).tolist(),'| roofs',np.bincount(roof).tolist())
for k,v in MB.items(): print('  named building',k,int(new[v]),[round(float(q)) for q in c[v]],round(area[v]),'m2')

import city_market; city_market.run(DST,log,OUT+'roads.json')   # streets the owner named as markets
