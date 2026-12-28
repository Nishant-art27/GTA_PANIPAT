"""First quick version of the shared data files, straight from the raw downloads, in the FINAL schema (see ARCHITECTURE.md).
build_roads.py / build_buildings.py / build_nature.py / build_lights.py replace these outputs with the real ones."""
import json,math,collections,numpy as np,duckdb,shapely
from shapely import STRtree
from geo import *
from pack import write_pack
OUT='web/data/'; TILE=250
osm=json.load(open('data/raw/osm.json'))['elements']
WID=dict(motorway=11.5,trunk=11,primary=9,secondary=8,tertiary=6.5,unclassified=5.5,residential=4.5,living_street=4,service=3.6,track=3,footway=1.8,path=1.5,steps=2,construction=5)
use=collections.Counter(); ways=[]
for e in osm:
    t=e.get('tags',{}); h=t.get('highway')
    if e['type']!='way' or not h or h in('proposed','platform','razed') or t.get('area')=='yes': continue
    ways.append(e); use.update(e['nodes']); use[e['nodes'][0]]+=1; use[e['nodes'][-1]]+=1
nodes=[]; nid={}; edges=[]
def node(i,x,z):
    if i not in nid: nid[i]=len(nodes); nodes.append([round(x,2),0,round(z,2)])
    return nid[i]
for e in ways:
    t=e['tags']; h=t['highway']; base=h.replace('_link',''); w=WID.get(base,4)
    if h.endswith('_link'): w=6
    if 'width' in t:
        try: w=float(t['width'].split()[0])
        except ValueError: pass
    P=[to_xz(g['lat'],g['lon']) for g in e['geometry']]; N=e['nodes']; s=0
    for i in range(1,len(N)):
        if use[N[i]]>1 or i==len(N)-1:
            seg=P[s:i+1]; L=sum(math.dist(a,b) for a,b in zip(seg,seg[1:]))
            if L>0.3:
                edges.append(dict(osm=e['id'],cls=h,name=t.get('name',''),ref=t.get('ref',''),w=w,lanes=int(t['lanes']) if t.get('lanes','').isdigit() else (2 if w>=5.5 else 1),oneway=1 if t.get('oneway')=='yes' or base=='motorway' else 0,
                 surface='dirt' if t.get('surface')=='unpaved' or h=='track' else 'asphalt' if base in('motorway','trunk','primary','secondary','tertiary') else 'concrete',bridge=int(t.get('bridge') not in(None,'no')),tunnel=int(t.get('tunnel') not in(None,'no')),elev=0,lit=0,
                 a=node(N[s],*P[s]),b=node(N[i],*P[i]),len=round(L,2),pts=[v for x,z in seg for v in(round(x,2),0,round(z,2))]))
            s=i
json.dump({'nodes':nodes,'edges':edges},open(OUT+'roads.json','w'),separators=(',',':'),ensure_ascii=False)
print('roads',len(edges),'nodes',len(nodes))
# ---- buildings
lines=[shapely.LineString(list(zip(e['pts'][0::3],e['pts'][2::3]))) for e in edges]; tree=STRtree(lines)
rows=duckdb.sql("select wkb,name,class,src[1] from 'data/raw/buildings.parquet'").fetchall(); B=[]
for w,nm,cl,src in rows:
    for g in getattr(shapely.from_wkb(bytes(w)),'geoms',[shapely.from_wkb(bytes(w))]):
        p=shapely.Polygon([to_xz(b,a) for a,b in g.exterior.coords]).simplify(0.35)
        if not p.is_valid: p=p.buffer(0)
        if p.geom_type!='Polygon' or p.area<6: continue
        r=list(p.exterior.coords)[:-1]; A=sum(r[i][0]*r[(i+1)%len(r)][1]-r[(i+1)%len(r)][0]*r[i][1] for i in range(len(r)))
        if A<0: r.reverse()
        B.append((r,p))
c=[p.centroid for _,p in B]; near=tree.nearest(shapely.points([q.x for q in c],[q.y for q in c]))
def tile(q): return (math.floor(q.x/TILE),math.floor(q.y/TILE))
order=sorted(range(len(B)),key=lambda i:tile(c[i])); xy=[];start=[0];h=[];fl=[];front=[];kind=[];tiles=[];rng=np.random.default_rng(7)
for k in order:
    r,p=B[k]; tl=tile(c[k])
    if not tiles or (tiles[-1][0],tiles[-1][1])!=tl: tiles.append([*tl,len(h),0])
    tiles[-1][3]+=1; f=1 if p.area<25 else int(rng.choice([1,2,2,3])); L=lines[near[k]]
    front.append(int(np.argmin([shapely.LineString([r[i],r[(i+1)%len(r)]]).interpolate(.5,normalized=True).distance(L) for i in range(len(r))])))
    xy+=[v for q in r for v in q]; start.append(len(xy)//2); fl.append(f); h.append(f*3.2+.3); kind.append(4 if p.area>700 else 0)
n=len(h)
write_pack(OUT+'buildings.pack',dict(xy=np.array(xy,np.float32),start=np.array(start,np.uint32),h=np.array(h,np.float32),floors=np.array(fl,np.uint8),kind=np.array(kind,np.uint8),front=np.array(front,np.uint8),
 roof=np.zeros(n,np.uint8),flags=np.zeros(n,np.uint16),tint=np.zeros(n,np.uint32),roofTint=np.zeros(n,np.uint32),seed=rng.integers(0,2**31,n).astype(np.uint32),edge=np.zeros(len(xy)//2,np.uint8),tiles=np.array(tiles,np.int32)),dict(version=0,count=n,tile=TILE))
print('buildings',n,'tiles',len(tiles))
# ---- places
pt=STRtree([B[k][1] for k in order]); P=[]
for i,(pid,nme,cat,bas,conf,ad,br,la,lo) in enumerate(duckdb.sql("select id,name,cat,basic,confidence,addr,brand,lat,lon from 'data/raw/places.parquet' where name is not null").fetchall()):
    x,z=to_xz(la,lo); b=int(pt.nearest(shapely.Point(x,z))); d=pt.geometries[b].distance(shapely.Point(x,z))
    P.append(dict(id=pid[:12],name=nme,cat=cat or '',grp='shop',conf=round(conf,2),x=round(x,1),z=round(z,1),b=b if d<25 else -1,e=front[b] if d<25 else -1,t0=0,t1=4,floor=0,addr=ad or '',brand=br or ''))
json.dump(P,open(OUT+'places.json','w'),separators=(',',':'),ensure_ascii=False); print('places',len(P))
# ---- named areas, meta
areas=[]; SKIP={874629636}      # "Insar Bazar", drawn 600 m east of the bazaar: about 80 addresses and the press put it on the lane from Red Light Chowk past Insar Chowk to Amar Bhawan
for e in osm:
    t=e.get('tags',{})
    if e['id'] in SKIP: continue
    if e['type']=='way' and 'name' in t and ('landuse' in t or t.get('leisure')=='park') and 'geometry' in e: areas.append(dict(name=t['name'],kind=t.get('landuse') or 'park',poly=[round(v,1) for g in e['geometry'] for v in to_xz(g['lat'],g['lon'])]))
    if e['type']=='node' and 'place' in t and 'name' in t: x,z=to_xz(e['lat'],e['lon']); areas.append(dict(name=t['name'],kind=t['place'],x=round(x,1),z=round(z,1)))
json.dump(areas,open(OUT+'areas.json','w'),separators=(',',':'),ensure_ascii=False)
from bbox import S,W,N,E
x0,z0=to_xz(N,W); x1,z1=to_xz(S,E); sx,sz=to_xz(29.35557,76.9705)
json.dump(dict(origin=dict(lat=LAT0,lon=LON0,mLat=M_LAT,mLon=M_LON),bounds=[round(v) for v in(x0,z0,x1,z1)],tile=TILE,spawn=dict(x=round(sx,1),z=round(sz,1),heading=0,label='Vikas Nagar'),
 attribution=['© OpenStreetMap contributors (ODbL)','Overture Maps Foundation','Google Open Buildings (CC BY 4.0)','Microsoft ML Buildings (ODbL)']),open(OUT+'meta.json','w'),indent=1,ensure_ascii=False)
import os
if os.path.exists('pipeline/custom/spawn.json'):
    s=json.load(open('pipeline/custom/spawn.json')); m=json.load(open(OUT+'meta.json')); m['spawn'].update(x=s['x'],z=s['z'],heading=math.radians(s['headingDeg'])); json.dump(m,open(OUT+'meta.json','w'),indent=1,ensure_ascii=False)
print('spawn',sx,sz,'bounds',x0,z0,x1,z1)
