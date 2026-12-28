"""Trees, ground cover, water, parks -> web/data/nature.pack (trees + lc grid, see ARCHITECTURE.md), nature_grid.gz, nature_colour.webp, nature_geo.pack, nature_parks.json
usage: pipeline/.venv/bin/python pipeline/build_nature.py      Run again whenever roads.json or buildings.pack change (about a minute, the satellite steps are cached in data/work/nature).
Sources: Meta/WRI canopy height 1 m (CC BY 4.0), ESA WorldCover 2021 (CC BY 4.0), Copernicus Sentinel-2 L2A 19 and 21 Dec 2026 + 7 earlier dates, OpenStreetMap (ODbL)."""
import gzip,glob,pyproj
from PIL import Image
from shapely import STRtree
from nature_grid import *
from nature_fetch import fetch
from nature_parks import layout
from pack import write_pack
OUT='web/data/'; TILE=250
def save(path,fn): fn(path+'.tmp'); os.replace(path+'.tmp',path)
def tiles_of(x,z):
    tx,tz=np.floor(x/TILE).astype(int),np.floor(z/TILE).astype(int); o=np.lexsort((tz,tx)); k=np.stack([tx[o],tz[o]],1); cut=np.r_[0,np.nonzero(np.any(k[1:]!=k[:-1],1))[0]+1,len(k)]
    return o,np.array([[*k[a],a,b-a] for a,b in zip(cut[:-1],cut[1:]) if b>a],np.int32)
# ------------------------------------------------------------------ water
# water width in metres by OSM way: measured from the near infrared profile across the channel (mean of 8 dates)
WIDTH={178746740:30,259342369:29,247892860:29,259342074:29,258847002:25,259358154:9.5,259587444:10,259587445:12,259587446:9,259587447:10,268096668:5,259534728:5,875003374:6,260851284:7}
WDEF=dict(canal=6,river=6,drain=6,stream=4,ditch=3)
DEPTH=dict(big=1.7,mid=1.3,small=.8)
def water(O,c,E,L,RA,G):
    box=shapely.box(X0,Z0,X0+W*RES,Z0+H*RES); ndwi=(c[...,1]-c[...,3])/(c[...,1]+c[...,3]); chan=[]; ponds=[]
    for e in O:
        t=e.get('tags',{})
        if e['type']!='way' or not t.get('waterway') or t.get('tunnel') or t.get('bridge') or e['id'] in(259342076,259342075): continue   # the two ditches run inside the canal bank
        w=WIDTH.get(e['id'],WDEF.get(t['waterway'],4)); g=line(e).intersection(box)
        for q in getattr(g,'geoms',[g]):
            if q.length>8: chan.append((q,w))
    for e in O:                                                                      # mapped ponds: keep what Sentinel-2 still sees as water this month
        t=e.get('tags',{}); p=poly(e) if t.get('natural')=='water' or t.get('landuse')=='basin' else None
        if p is None or not p.intersects(box): continue
        m=fill([p])>0; wet=(ndwi>-.13)&(c[...,3]<.115)
        if not m.any(): continue
        f=wet[m].mean()
        if f>.55 and p.area<1e5: ponds.append(p.buffer(-1.5).buffer(1.5))
        elif f>.02:
            for g,v in shapes((wet&m).astype(np.uint8),mask=wet&m,transform=GT): 
                g=shapely.geometry.shape(g).buffer(4).buffer(-4)
                if g.area>700: ponds.append(g.simplify(4).buffer(6).buffer(-6).buffer(-2).buffer(2))
    # more open water that nobody mapped: big, clearly wet, not a shadow (needs both December scenes and November to agree)
    wet=(ndwi>.02)&(c[...,3]<.085); n=warp(S2.format(SCENES[2],'B08'))/1e4; wet&=n<.11
    known=shapely.union_all([p.buffer(25) for p in ponds]+[q.buffer(w/2+25) for q,w in chan])
    for g,v in shapes(wet.astype(np.uint8),mask=wet,transform=GT):
        g=shapely.geometry.shape(g)
        if g.area>900 and g.disjoint(known): ponds.append(g.buffer(3).buffer(-3).simplify(4).buffer(5).buffer(-5))
    ponds=[p for p in ponds if not p.is_empty and p.area>150]
    rt=STRtree(RA); keep=[i for i,e in enumerate(E) if not e['elev'] and max(e['pts'][1::3])<1.5]; bt=STRtree(G); parts=[]; decks=[]
    def carve(T,w,cls):
        """keep the trench away from roads that run along it and from buildings; roads that cross become decks"""
        cut=[]
        for k in rt.query(T,'intersects'):
            i=keep[k]; e=E[i]; hw=e['w']/2; x=L[i].intersection(T)
            for q in getattr(x,'geoms',[x]):
                if q.is_empty or q.length<.3: continue
                a,b=np.array(q.coords[0]),np.array(q.coords[-1]); chord=float(np.hypot(*(b-a)))
                inside_end=min(T.boundary.distance(shapely.Point(a)),T.boundary.distance(shapely.Point(b)))>.6
                if q.length<w*2.4+7 and chord>.75*q.length and not inside_end and chord>.6*w: decks.append((i,q,cls))
                else: cut.append(L[i].buffer(hw+1.0,quad_segs=2))
            if x.is_empty: cut.append(L[i].buffer(hw+.8,quad_segs=2))
        cut+=[shapely.buffer(G[k],.8,quad_segs=1) for k in bt.query(T,'intersects')]
        return T.difference(shapely.union_all(cut)) if cut else T
    for cls,lo,hi,bank in(('big',18,99,3.2),('mid',7,18,1.9),('small',0,7,1.0)):
        sel=[(q,w) for q,w in chan if lo<=w<hi]
        T=[q.simplify(.4).buffer(w/2+bank,quad_segs=3,cap_style='flat') for q,w in sel]
        if cls!='small': T+=[p.buffer(bank,quad_segs=3) for p in ponds if (p.area>8000)==(cls=='big')]
        U=shapely.union_all(T); prev=shapely.union_all([p for _,_,p in parts]) if parts else None
        for g in getattr(U,'geoms',[U]):
            if g.is_empty: continue
            wd=max([w for q,w in sel if q.intersects(g)] or [40]); g=carve(g,wd,cls)
            if prev is not None: g=g.difference(prev.buffer(.05))
            for h in getattr(g,'geoms',[g]):
                if h.geom_type=='Polygon' and h.area>6*bank and not h.buffer(-bank*.98).is_empty: parts.append((cls,bank,h.simplify(.25)))
    log('water',len(chan),'channels',len(ponds),'ponds ->',len(parts),'pieces',len(decks),'road crossings'); return parts,decks,ponds,chan
def tri(p):
    """polygon -> vertices, triangles"""
    v=[];ix=[];key={}
    def vid(a):
        k=(round(a[0],3),round(a[1],3))
        if k not in key: key[k]=len(v); v.append(k)
        return key[k]
    for t in shapely.constrained_delaunay_triangles(p).geoms: ix+=[vid(a) for a in t.exterior.coords[:3]]
    return v,ix
def geometry(parts,decks,E,L):
    """meshes of water, banks and the ground sheet with the holes cut out"""
    holes=shapely.union_all([p for _,_,p in parts]); R=26000; sheet=shapely.box(-R,-R,R,R).difference(holes); sheet=shapely.MultiPolygon([g for g in getattr(sheet,'geoms',[sheet]) if g.area>1])   # all of it: land between two canals is a piece of its own
    gv,gi=tri(sheet); A={}; bv,bi,wv,wi=[],[],[],[]; walls=[]
    for cls,bank,p in parts:
        d=DEPTH[cls]; inner=p.buffer(-bank,quad_segs=2,join_style='mitre',mitre_limit=2)
        ring=p.difference(inner); rim=p.boundary
        for g in getattr(ring,'geoms',[ring]):
            if g.is_empty or g.geom_type!='Polygon': continue
            v,ix=tri(g); on=shapely.distance(rim,shapely.points(v))<.02; b=len(bv); bv+=[(x,0. if o else -d,z) for (x,z),o in zip(v,on)]; bi+=[b+i for i in ix]
        for g in getattr(inner,'geoms',[inner]):
            if g.is_empty: continue
            v,ix=tri(g.buffer(.25)); b=len(wv); wv+=[(x,-d+.35,z) for x,z in v]; wi+=[b+i for i in ix]
    # walls stop a rider at the top of the bank, with gaps where a road crosses; the decks get their own side walls
    dk=[]; gaps=[]
    for i,q,cls in decks:
        a,b=np.array(q.coords[0]),np.array(q.coords[-1]); u=(b-a)/max(np.hypot(*(b-a)),1e-6); a=a-u*1.2; b=b+u*1.2; hw=E[i]['w']/2; dk.append([*a,*b,hw,DEPTH[cls],i]); gaps.append(shapely.LineString([a-u*2,b+u*2]).buffer(hw+.35,cap_style='flat')); n=np.array([-u[1],u[0]])*(hw+.3); walls+=[[*(a+n),*(b+n)],[*(a-n),*(b-n)]]
    for i,e in enumerate(E): # bridges that build_roads.py already draws: open the wall for them, and keep riders on them
        if e['elev'] and max(e['pts'][1::3])<2.5 and L[i].intersects(holes):
            for q in getattr(L[i].intersection(holes.buffer(2.5)),'geoms',[L[i].intersection(holes.buffer(2.5))]):
                if q.length<2: continue
                hw=e['w']/2; gaps.append(q.buffer(hw+.6,cap_style='flat'))
                for sd in(1,-1):
                    c=np.array(q.offset_curve(sd*(hw+.45)).coords) if q.offset_curve(sd*(hw+.45)).geom_type=='LineString' else np.zeros((0,2)); walls+=[[*c[k],*c[k+1]] for k in range(len(c)-1)]
    G=shapely.union_all(gaps) if gaps else shapely.Point(1e6,1e6)
    for cls,bank,p in parts:
        for g in getattr(p.buffer(-.35).boundary.simplify(.5).difference(G),'geoms',[]) or [p.buffer(-.35).boundary.simplify(.5).difference(G)]:
            c=np.array(g.coords) if g.geom_type in('LineString','LinearRing') else np.zeros((0,2)); walls+=[[*c[k],*c[k+1]] for k in range(len(c)-1)]
    f=np.float32; walls=np.array(walls,f).reshape(-1,4); mx,mz=(walls[:,0]+walls[:,2])/2,(walls[:,1]+walls[:,3])/2; o,wt=tiles_of(mx,mz)
    write=lambda path:write_pack(path,dict(gv=np.array(gv,f),gi=np.array(gi,np.uint32),bv=np.array(bv,f),bi=np.array(bi,np.uint32),wv=np.array(wv,f),wi=np.array(wi,np.uint32),decks=np.array(dk,f),walls=walls[o],walltiles=wt),dict(note='ground sheet, canal banks, water surfaces (triangles wound either way), road decks [ax,az,bx,bz,halfWidth,depth,edge], bank walls [ax,az,bx,bz]'))
    save(OUT+'nature_geo.pack',write); log('geometry: ground',len(gi)//3,'bank',len(bi)//3,'water',len(wi)//3,'triangles, walls',len(walls)); return holes
# ------------------------------------------------------------------ trees
SP=dict(neem=0,peepal=1,eucalyptus=2,shisham=3,ashoka=4,jamun=5,palm=6,keekar=7,shrub=8,bougainvillea=9)
def canopy():
    with rasterio.open(CHM) as d: return d.read(1),d.transform
def tops(C,T):
    f=WORK+'tops.npy'
    if os.path.exists(f): return np.load(f)
    K=np.array([.06136,.24477,.38774,.24477,.06136],np.float32); S,O=1024,12; out=[]
    def gb(a): p=np.pad(a,2,'edge'); a=sum(K[i]*p[2:-2,i:p.shape[1]-4+i] for i in range(5)); p=np.pad(a,2,'edge'); return sum(K[i]*p[i:p.shape[0]-4+i,2:-2] for i in range(5))
    def mxf(a,r):
        o=a.copy(); p=np.pad(a,r); h,w=a.shape
        for dy in range(-r,r+1):
            k=int((r*r+.6*r-dy*dy)**.5) if r*r+.6*r>=dy*dy else -1
            if k<0: continue
            row=p[r+dy:r+dy+h]; m=row[:,r:r+w].copy()
            for dx in range(1,k+1): np.maximum(m,row[:,r+dx:r+dx+w],out=m); np.maximum(m,row[:,r-dx:r-dx+w],out=m)
            np.maximum(o,m,out=o)
        return o
    for y in range(0,C.shape[0],S):
        for x in range(0,C.shape[1],S):
            y0,x0=max(0,y-O),max(0,x-O); a=C[y0:y+S+O,x0:x+S+O].astype(np.float32)
            if a.max()<3: continue
            s=gb(a)+np.random.default_rng(1).random(a.shape,np.float32)*1e-3; rw=np.clip(np.round(.75+.2*s),1,5).astype(int); top=np.zeros(s.shape,bool)
            for r in range(1,6):
                m=(rw==r)&(s>=2.2)
                if m.any(): top|=m&(s>=mxf(s,r))
            hh=mxf(a,1)*.5+s*.5; done=top.copy()
            # crowns that merged into one canopy: keep adding a tree where the canopy is further from every top than a crown can reach
            for _ in range(3):
                d=s.copy()
                for r in range(1,6):
                    q=done&(rw==r)
                    if q.any(): d[mxf(q.astype(np.float32),int(round(1.35*r+1.5)))>0]=0
                d[s<4]=0; add=(d>0)&(d>=mxf(d,3))
                if not add.any(): break
                done|=add
            j,i=np.nonzero(done); ok=(j+y0>=y)&(j+y0<y+S)&(i+x0>=x)&(i+x0<x+S); j,i=j[ok],i[ok]; out.append(np.stack([i+x0+.5,j+y0+.5,hh[j,i]],1))
    p=np.concatenate(out); lon,lat=pyproj.Transformer.from_crs(3857,4326,always_xy=True).transform(T.c+p[:,0]*T.a,T.f+p[:,1]*T.e); r=np.stack([(lon-LON0)*M_LON,-(lat-LAT0)*M_LAT,p[:,2]],1); np.save(f,r); return r
def crown_radius(x,z,h,C,T):
    """share the canopy pixels (every 2 m) between the nearest tops -> area -> radius"""
    f=WORK+f'crown_{len(x)}.npy'
    if os.path.exists(f): return np.load(f)
    j,i=np.nonzero(C[::2,::2]>=2); lon,lat=pyproj.Transformer.from_crs(3857,4326,always_xy=True).transform(T.c+(i*2+1)*T.a,T.f+(j*2+1)*T.e); px,pz=(lon-LON0)*M_LON,-(lat-LAT0)*M_LAT
    k=np.minimum(((np.array([px,pz])+[[9000],[11000]])//12).astype(int),99999); order=np.lexsort((k[0],k[1])); px,pz=px[order],pz[order]
    t=STRtree(shapely.points(x,z)); n=t.nearest(shapely.points(px,pz)); d=np.hypot(x[n]-px,z[n]-pz); ok=d<np.clip(.35*h[n]+1.2,1.5,7.5); a=np.bincount(n[ok],minlength=len(x))*(2*abs(T.a)*M_LON/111319.49)**2
    r=np.sqrt(a/math.pi); np.save(f,r.astype(np.float32)); return r
# paved places: outlines as drawn by landmarks_station.js, landmarks_malls.js, landmarks_public.js; mapped plots come from OSM in ground()
PAVED=[[(-564.3,-56.4),(-546.6,-56.4),(-546.3,-61),(-540,-65),(-533,-61.5),(-500,-54.5),(-490,-51.8),(-484,-50.2),(-484,-38.6),(-492,-37.6),(-497,-34.2),(-512,-29.6),(-528,-25.4),(-530,-8),(-529,56),(-546,56),(-546.4,8),(-552,6),(-552,-8),(-563.9,-8),(-563.9,-27)],
 [(-525.5,-6.5),(-493,-6.5),(-493,60),(-525.5,60)],[(1265,1544),(1307,1429),(1400,1475),(1360,1580)],[(28,-5040),(-2,-5010),(-20,-4950),(-33,-4905),(-38,-4870),(-38,-4790),(-40,-4740),(-35,-4700),(-32,-4640),(-28,-4590),(42,-4590),(45,-4640),(50,-4740),(50,-4870),(45,-4950)]]
def noise(x,z,s,seed):
    """smooth value noise 0..1 at scale s metres"""
    def hsh(i,j): v=np.sin(i*127.1+j*311.7+seed*74.7)*43758.5453; return v-np.floor(v)
    u,v=x/s,z/s; i,j=np.floor(u),np.floor(v); a,b=u-i,v-j; a,b=a*a*(3-2*a),b*b*(3-2*b); return (hsh(i,j)*(1-a)+hsh(i+1,j)*a)*(1-b)+(hsh(i,j+1)*(1-a)+hsh(i+1,j+1)*a)*b
def trees(c,G,RA,parts,chan,O,bf,lc5,parks,solid,E,L,pvd):
    C,T=canopy(); t=tops(C,T); x,z,h=t.T.copy(); log('canopy tops',len(x)); r=crown_radius(x,z,h,C,T); n0=len(x)
    ndvi=(c[...,3]-c[...,0])/(c[...,3]+c[...,0]); m=np.max([np.roll(ndvi,(a,b),(0,1)) for a in(-1,0,1) for b in(-1,0,1)],0); i=np.clip(((x-X0)/RES).astype(int),0,W-1); j=np.clip(((z-Z0)/RES).astype(int),0,H-1); nv=m[j,i]
    bd=(x>X0+30)&(x<X0+W*RES-30)&(z>Z0+30)&(z<Z0+H*RES-30)
    ok=bd&(nv>np.where(h>6,.17,.23))&(r>np.where(h>4,.8,1.0)); x,z,h,r,nv=[q[ok] for q in(x,z,h,r,nv)]; log('still green in December 2026:',len(x))
    r=np.clip(r,.10*h+.7,.36*h+1.3)
    def push(geoms,clear,limit,x,z):
        """move trunks that stand inside geoms to just outside; give up when the way is too long"""
        tr=STRtree(geoms); q,k=tr.query(shapely.points(x,z),'dwithin',clear); drop=np.zeros(len(x),bool)
        if len(q)==0: return x,z,drop
        u=np.unique(q); own={a:[] for a in u}
        for a,b in zip(q,k): own[a].append(b)
        for a in u:
            g=shapely.union_all([shapely.buffer(geoms[b],clear,quad_segs=2) for b in own[a]]); p=shapely.Point(x[a],z[a])
            if not g.contains(p): continue
            s=shapely.shortest_line(g.boundary,p); e=np.array(s.coords[0]); d=np.hypot(e[0]-x[a],e[1]-z[a])
            if d>limit: drop[a]=True
            else: x[a],z[a]=e
        return x,z,drop
    # the canopy map also sees flyover decks as something 8 m high: nothing on a deck is a tree, next to it only what is really green
    D=np.array(road_deck(),object)
    if len(D): t=STRtree(D); P=shapely.points(x,z); m=np.ones(len(x),bool); m[np.unique(t.query(P,'intersects')[0])]=False; e=np.zeros(len(x),bool); e[np.unique(t.query(P,'dwithin',4.)[0])]=True; m&=~(e&(nv<.36)); log('on or beside flyover decks',(~m).sum()); x,z,h,r,nv=[q[m] for q in(x,z,h,r,nv)]
    GA=np.array(G,object); RAa=np.array(list(RA)+list(solid),object); W_=np.array([p for _,_,p in parts],object)
    x,z,d1=push(RAa,.55,4.5,x,z); x,z,d2=push(GA,.45,3.2,x,z); x,z,d3=push(W_,.3,6,x,z)
    # narrow lanes are paved from wall to wall: nothing grows there. Along the others trunks stay off the carriageway, and out of paved plots
    q=[i for i,e in enumerate(E) if not e['elev'] and max(e.get('wl') or 0,e.get('wr') or 0)>0]; st=[]
    for sd,k in((1,'wl'),(-1,'wr')):
        i=[j for j in q if 0<(E[j].get(k) or 0)-E[j]['w']/2<2.2]
        if i: st.append(shapely.buffer(np.array(L,object)[i],[sd*E[j][k] for j in i],cap_style='flat',single_sided=True))
    st=np.concatenate(st); P=shapely.points(x,z); d4=np.zeros(len(x),bool); d4[np.unique(STRtree(st).query(P,'intersects')[0])]=True; d5=np.zeros(len(x),bool); d5[np.unique(STRtree(pvd).query(P,'dwithin',.3)[0])]=True
    dens=box(bf,5)[np.clip(((z-Z0)/RES).astype(int),0,H-1),np.clip(((x-X0)/RES).astype(int),0,W-1)]; d6=np.zeros(len(x),bool); d6[np.unique(STRtree(RAa).query(P,'dwithin',1.6)[0])]=True; d6&=h<4.2; d6|=(h<3.4)&(dens>.38); log('off lanes',d4.sum(),'off paved plots',d5.sum(),'bushes in the street',d6.sum()); d3|=d4|d5|d6
    RL=[shapely.LineString([to_xz(p['lat'],p['lon']) for p in e['geometry']]) for e in O if e['type']=='way' and e.get('tags',{}).get('railway')=='rail' and len(e.get('geometry',[]))>1]
    d7=np.zeros(len(x),bool); d7[np.unique(STRtree(RL).query(P,'dwithin',3.)[0])]=True; log('off the railway',d7.sum()); d3|=d7
    s=~(d1|d2|d3); x,z,h,r,nv=[q[s] for q in(x,z,h,r,nv)]
    on=np.unique(STRtree(RAa).query(shapely.points(x,z),'dwithin',.3)[0]); inn=np.unique(STRtree(GA).query(shapely.points(x,z),'intersects')[0]); s=np.ones(len(x),bool); s[on]=False; s[inn]=False
    log('off roads',d1.sum(),'off buildings',d2.sum(),'off water',d3.sum(),'second pass',(~s).sum()); x,z,h,r,nv=[q[s] for q in(x,z,h,r,nv)]
    # keep trunks apart, the taller one stays
    o=np.argsort(-h); x,z,h,r,nv=[q[o] for q in(x,z,h,r,nv)]; q,k=STRtree(shapely.points(x,z)).query(shapely.points(x,z),'dwithin',1.5); s=np.ones(len(x),bool); s[q[k<q]]=False; x,z,h,r,nv=[v[s] for v in(x,z,h,r,nv)]
    # species: the pictures do not tell it, so it is an estimate from height, crown shape and place
    P=shapely.points(x,z); sl=h/(2*r); rnd=np.random.default_rng(11).random((len(x),3)); clump=noise(x,z,60,1); clump2=noise(x,z,140,5)
    def near(lines,d):
        m=np.zeros(len(x),bool)
        if len(lines): m[np.unique(STRtree(lines).query(P,'dwithin',d)[0])]=True
        return m
    canal=near([l for l,w in chan if w>=9],42); rail=near([line(e) for e in O if e['type']=='way' and e.get('tags',{}).get('railway')=='rail'],28)
    i=np.clip(((x-X0)/RES).astype(int),0,W-1); j=np.clip(((z-Z0)/RES).astype(int),0,H-1); fld=box((lc5==2).astype(np.float32),3)[j,i]>.45; town=box(bf,10)[j,i]; park=near([p for p in parks],0.) if parks else np.zeros(len(x),bool)
    sp=np.full(len(x),SP['neem'],np.uint8)
    def pick(mask,table):
        names=list(table); w=np.array([table[k] for k in names],float); w/=w.sum(); u=np.clip(rnd[:,0]*.55+clump*.45,0,.9999); u=(u-.0)/1.; q=np.searchsorted(np.cumsum(w),np.clip((np.argsort(np.argsort(u))+.5)/len(u),0,.9999)); sp[mask]=np.array([SP[k] for k in names],np.uint8)[np.minimum(q,len(names)-1)][mask]
    pick(np.ones(len(x),bool),dict(neem=30,jamun=16,shisham=16,peepal=8,keekar=8,ashoka=6,eucalyptus=8,palm=2))
    pick(fld,dict(shisham=24,keekar=22,neem=22,eucalyptus=20,peepal=4,jamun=8)); pick(canal|rail,dict(eucalyptus=44,shisham=20,keekar=20,neem=16)); pick(park|(town<.12)&~fld&~canal&~rail,dict(neem=24,jamun=18,ashoka=14,shisham=10,peepal=7,eucalyptus=12,palm=5,keekar=3))
    slim=(sl>1.55)&(h>6); sp[slim&(h>=12)]=SP['eucalyptus']; sp[slim&(h<12)&(rnd[:,1]<.55)&~fld]=SP['ashoka']; sp[(h>17)&(sl>1.1)&(rnd[:,1]<.75)]=SP['eucalyptus']
    wide=(sl<.95)&(h>8); sp[wide&(rnd[:,1]<.4)]=SP['peepal']; sp[(sp==SP['ashoka'])&(sl<1.05)]=SP['jamun']; sp[(sp==SP['palm'])&((h<4)|(r>3))]=SP['neem']; sp[(sp==SP['eucalyptus'])&((h<8)|(sl<.9))]=SP['neem']; sp[(sp==SP['peepal'])&(h<6)]=SP['jamun']
    low=h<3.4; sp[low]=SP['shrub']; sp[low&(town>.02)&(rnd[:,2]<.045)&~fld]=SP['bougainvillea']; sp[low&fld&(rnd[:,2]<.5)]=SP['keekar']
    log('trees',len(x),{k:int((sp==v).sum()) for k,v in SP.items()},'median h %.1f r %.1f'%(np.median(h),np.median(r))); return x,z,h,r,sp,n0
# ------------------------------------------------------------------ ground classes
def ground(c,lab,nd,bf,rf,G,E,L,O,holes,parks,chan,dk):
    n=lab.max()+1; cnt=np.bincount(lab.ravel(),minlength=n); mean=lambda v:np.bincount(lab.ravel(),np.asarray(v,np.float64).ravel(),n)/np.maximum(cnt,1)
    C,T=canopy(); a=np.zeros((H,W),np.float32); la,lo=to_ll(X0,Z0); dst=Affine(RES/M_LON,0,lo,0,-RES/M_LAT,la); frac=[]
    for th in(3,2):
        out=np.zeros((H,W),np.float32); reproject(((C>=th)*np.uint8(200)),out,src_transform=T,src_crs='EPSG:3857',dst_transform=dst,dst_crs='EPSG:4326',resampling=Resampling.average,num_threads=3); frac.append(out/200)
    ndvi=(c[...,3]-c[...,0])/(c[...,3]+c[...,0]); green5=ndvi>.2; cf=np.where(blur(ndvi,1)>.18,frac[0],0); sf=np.where(green5,frac[1],0)
    veg=np.clip((ndvi-.17)/.45,0,1); opn=np.clip(1-blur(np.clip(bf+rf,0,1),2),0,1); low=np.clip((veg-.85*blur(cf,2))/np.maximum(opn,.3),0,1); low=blur(low,1)
    wc=warp(WC,Resampling.nearest); P=np.stack([mean(nd[...,i]) for i in range(nd.shape[-1])],1); now=P[:,:2].mean(1); BF,CF,WC4,WCb=mean(bf),mean(cf),mean(wc==40),mean(wc==50); col=np.stack([mean(c[...,k]) for k in range(4)],1); yel=(col[:,0]+col[:,1])/np.maximum(2*col[:,2],1e-6); amp=P.max(1)-P.min(1)
    pk=fill(parks) if parks else np.zeros((H,W),np.uint8); PK=mean(pk)
    crop=(cnt>=20)&(BF<.05)&(CF<.35)&(PK<.2)&(((WC4>.45)&(P.max(1)>.5))|((amp>.45)&(P.max(1)>.6)&(WCb<.6)))
    ct=np.zeros(n,np.uint8); w=crop&(now>=.27); ct[w]=1; ct[crop&(now>=.70)&(P[:,2]>.5)]=3; ct[crop&(P[:,4]>.6)&(P[:,3]>.55)&(P[:,2]>.5)&(now>.36)]=5; ct[crop&(P[:,2]>.46)&(P[:,3]<.5)&(now>.5)&(yel>1.6)]=2; ct[crop&(now<.27)]=4; ct[crop&(now<.27)&(P[:,2]>.33)]=6
    log('fields',crop.sum(),{k:round(float(cnt[ct==v].sum()*25/1e4)) for v,k in enumerate(['-','wheat ha','mustard ha','fodder ha','ploughed ha','sugarcane ha','stubble ha']) if v})
    # straight shared borders + exact distance to them
    mask=box((ct[lab]>0).astype(np.float32),2)>0; pol,val,l2=straighten(np.where(ct[lab]>0,lab,0),mask); pol=np.array(pol,object); pol=shapely.coverage_simplify(pol,7.0); log('field polygons',len(pol))
    ok=np.array([v>0 for v in val]); lab2=rasterize([(g,int(v)) for g,v,k in zip(pol,val,ok) if k and not g.is_empty],out_shape=(H,W),transform=GT,fill=0,dtype='int32')
    e=shapely.boundary(pol[ok]); segs=[]; 
    for g in e:
        for q in getattr(g,'geoms',[g]):
            k=np.array(q.coords)
            if len(k)>1: segs.append(shapely.linestrings(np.stack([k[:-1],k[1:]],1)))
    segs=np.concatenate(segs); near=box((lab2>0).astype(np.float32),3)>0; j,i=np.nonzero(near); pts=shapely.points(X0+(i+.5)*RES,Z0+(j+.5)*RES); t=STRtree(segs); sdf=np.full((H,W),25.5,np.float32)
    k,dd=t.query_nearest(pts,max_distance=26,return_distance=True,all_matches=False); sdf[j[k[0]],i[k[0]]]=dd
    # a field never reaches under a house, a road or a pond
    kind=ct[np.where(lab2>0,lab2,0)]; kind[(bf>.6)|(rf>.85)]=0; hol=fill([holes]); kind[hol>0]=0
    lc=np.zeros((H,W),np.uint8); red=c[...,0]; low=np.where(dk>.4,low*.15,low); town=box(bf,8); bare=(ndvi<.27)&(red>.115)&(town<.06)&(kind==0); lc[bare]=5; lc[(low>.42)&(kind==0)]=1; lc[kind>0]=2; lc[(kind==4)|(kind==6)]=5; lc[(pk>0)&(lc!=2)]=1; lc[(cf>.5)&(bf<.4)]=3
    paved=[poly(e) for e in O if e['type']=='way' and (e.get('tags',{}).get('name') in('New Grain Market','Mittal Mega Mall') or e['tags'].get('amenity') in('parking','bus_station','fuel') or (e['tags'].get('area')=='yes' and e['tags'].get('highway')))] if True else []
    pvd=np.array([p for p in paved if p is not None and p.area<9e4]+[shapely.Polygon(p) for p in PAVED]+[shapely.Polygon([to_xz(b,a) for a,b in q['poly']]) for f in sorted(glob.glob('pipeline/custom/*.json')) for q in json.load(open(f)).get('clear',[])],object); pv=fill(list(pvd)+[p for p in paved if p is not None])>0; lc[pv&(lc!=3)&(low<.5)]=6; lc[hol>0]=4
    dn=box(bf,4); near=box(rf,3); tread=(dn>.16).astype(np.uint8)+(dn>.28)+(dn>.42); tread=np.maximum(tread,((dn>.12)&(near>.30))*2); tread=np.where(dk>.4,np.maximum(tread,1),tread)   # how built-up and walked on the ground is, 0..3
    return lc,cf,low,kind,sdf,lab2,town,ndvi,pk,ct,col,sf,pv,tread,pvd
def colour(c,lab2,ct,col,kind,low,lc,bf,rf,town,cf):
    """macro albedo of the bare ground (no roofs, no tree crowns): fields keep their own December colour, the town gets dusty earth"""
    out=c[...,:3].copy(); n=len(ct); f=lab2>0; g0=out.mean(-1,keepdims=True); out=np.maximum(g0+(out-g0)*1.12,.006)*1.2; col=col.copy(); g0=col[:,:3].mean(-1,keepdims=True); col[:,:3]=np.maximum(g0+(col[:,:3]-g0)*1.12,.006)*1.2; m=col[lab2][...,:3]; out[f]=m[f]*.72+out[f]*.28
    ndvi=(c[...,3]-c[...,0])/(c[...,3]+c[...,0]); good=(bf<.05)&(rf<.2)&(cf<.1)&(kind==0)&(lc!=4)
    pure=good&(ndvi<.24)&(town>.05)&(c[...,0]>.09)&(c[...,0]<.24); earth=np.median(c[pure][:,:3],0); earth=earth*.180/earth.mean()*np.array([1.03,1.,.95]); gpure=(lc==1)&good&(ndvi>.45); grass=np.median(c[gpure][:,:3],0); log('dusty earth albedo',earth.round(3).tolist(),'grass',grass.round(3).tolist())
    g=np.clip(low,0,1)[...,None]; model=earth*(1-g)+grass*g
    # weight of the satellite colour itself: high where nothing covers the ground
    w=np.clip(1-blur(bf,3)*3.2-blur(cf,2)*1.6-blur(rf,1)*.9,0,1); w=np.where(kind>0,1,w)[...,None]
    # what Sentinel-2 sees of the quarter itself: darker, greener, greyer blocks stay visible in the town (contrast around the mean of 400 m)
    t=np.stack([box(c[...,k],2) for k in range(3)],-1); m=np.stack([box(c[...,k],40) for k in range(3)],-1); r=t/m; l=r.mean(-1,keepdims=True); mod=np.clip(l,.55,1.6)**1.25*np.clip(r/l,.8,1.25)**.8
    return np.clip(out*w+model*mod*(1-w),.012,.6),earth,grass
def main():
    fetch(); O=osm(); c=ground_colour(); c=np.stack([np.clip(c[...,k]*a+b,.008,1) for k,(a,b) in enumerate(((.837,.003),(.832,.002),(.786,.0055),(.817,.0137)))],-1)   # haze removed: matched to the clear scene of 24 Dec 2025 over buildings
    lab,nd=parcels(); G,ba=buildings(); E,L=roads(); RA=road_area(E,L); AA=road_all(); bf=down(fill(G,2.5,W*2,H*2),2); rf=down(fill(RA,2.5,W*2,H*2),2); log('masks',len(G),'buildings',len(E),'road edges')
    parks=[(e,poly(e)) for e in O if e.get('tags',{}).get('leisure') in('park','pitch')]; parks=[(e,p) for e,p in parks if p is not None and p.area>300]
    PL,solid=layout(parks,np.array(AA,object),np.array(G,object),E,L,O); save(OUT+'nature_parks.json',lambda p:open(p,'w').write(json.dumps(PL,separators=(',',':')))); log('parks',len(PL),os.path.getsize(OUT+'nature_parks.json')>>10,'KB, benches',sum(len(p['benches']) for p in PL))
    parts,decks,ponds,chan=water(O,c,E,L,RA,G); holes=geometry(parts,decks,E,L)
    lc,cf,low,kind,sdf,lab2,town,ndvi,pk,ct,col,sf,pv,tread,pvd=ground(c,lab,nd,bf,rf,G,E,L,O,holes,[p for _,p in parks],chan,down(fill(road_deck(),2.5,W*2,H*2),2)); alb,earth,grass=colour(c,lab2,ct,col,kind,low,lc,bf,rf,town,cf)
    x,z,h,r,sp,n0=trees(c,G,AA,parts,chan,O,bf,lc,[p for e,p in parks if e['tags']['leisure']=='park'],solid,E,L,pvd)
    o,tl=tiles_of(x,z); f=np.float32; meta=dict(x0=X0,z0=Z0,res=RES,w=W,h=H,lc=['built/packed earth','grass','crop','trees','water','bare soil','paved'],species=SP,trees=len(x),detected=int(n0),heights='measured (canopy height map, +-3 m)',species_note='estimated from height, crown shape and surroundings',
     attribution=['Canopy height: Meta / World Resources Institute (CC BY 4.0)','Contains modified Copernicus Sentinel data 2025-2026','ESA WorldCover 2021 (CC BY 4.0)'])
    save(OUT+'nature.pack',lambda p:write_pack(p,dict(x=x[o].astype(f),z=z[o].astype(f),h=h[o].astype(f),r=r[o].astype(f),sp=sp[o],tiles=tl,lc=lc),meta)); log('nature.pack',os.path.getsize(OUT+'nature.pack')>>20,'MB')
    # R low vegetation, G canopy, B distance to the field border (0.1 m), A = crop kind (3 bit) | rows run north-south (1) | parcel random (4 bit)
    q=lambda v,k:(np.clip(np.round(v*k),0,k)/k*255).astype(np.uint8); rng=np.random.default_rng(5).integers(0,16,len(ct)); ns=np.random.default_rng(6).random(len(ct))<.5; code=np.where(kind>0,kind|(ns[lab2]<<3)|(rng[lab2]<<4),(pk>0)*7|((lc==5)*1<<3)|(pv*1<<4)|((pk==0)*(tread<<5))).astype(np.uint8)
    wt=fill([holes],all_touched=True)>0; code[wt]=24; sd=np.where(sdf<4,np.round(sdf*5)*2,np.round(sdf)*10); grid=np.stack([q(low,30),q(blur(cf,1),24),np.clip(sd,0,255).astype(np.uint8),code],-1); save(OUT+'nature_grid.gz',lambda p:open(p,'wb').write(gzip.compress(grid.tobytes(),9)))
    srgb=np.where(alb<=.0031308,alb*12.92,1.055*np.maximum(alb,1e-6)**(1/2.4)-.055); im=Image.fromarray((np.clip(srgb,0,1)*255+.5).astype(np.uint8)); save(OUT+'nature_colour.webp',lambda p:im.save(p,'WEBP',quality=88,method=4)); log('grid',os.path.getsize(OUT+'nature_grid.gz')>>10,'KB colour',os.path.getsize(OUT+'nature_colour.webp')>>10,'KB')
    pickle.dump(dict(parts=parts,decks=decks,ponds=ponds,parks=parks,trees=np.stack([x,z,h,r,sp],1)),open(WORK+'state.pkl','wb'))
    v,k=np.unique(lc,return_counts=True); log('land cover',{meta['lc'][a]:f'{b/lc.size:.1%}' for a,b in zip(v,k)})
if __name__=='__main__': main()
