"""Roads and flyovers: data/raw/osm.json -> web/data/roads.json, data/work/road_area.pkl, data/work/road_struct.pkl

Heights. The big flyovers use profiles that were MEASURED, not guessed: satellite image of 13 Feb 2025 (sun azimuth 149.8 deg, elevation 42.2 deg,
calibrated on an 83 m chimney), length of the shadow of the parapet -> deck height, fitted with grade points + vertical curves (+-0.5 m).
Everything else follows rules: road below = 5.5 m clearance, railway 7.5 m, canal/drain a low hump, ramps 3-5 %, parabolic vertical curves.
Widths: owner > image > footprint > class, see ARCHITECTURE.md "Real measurements"."""
import json,math,os,sys,glob,pickle,collections
import numpy as np,shapely
from shapely import STRtree
from shapely.geometry import LineString,Point,box
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from geo import *
from pack import read_pack
import lane_width
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
OUT='web/data/roads.json'; TILE=250
def log(*a): print(*a,flush=True)
def write(path,mode,fn):
    tmp=path+'.%d.tmp'%os.getpid()
    with open(tmp,mode) as f: fn(f)
    os.replace(tmp,path)

# ------------------------------------------------------------------ measured structures
# ref / twin = chains of OSM ways (order along the road, direction is worked out). pvi = (position, deck height, vertical curve length).
# position: by 'z' = local z of the point, by 's' = metres from the start of way `base` along the ref chain.
STRUCT=[
 dict(name='Panipat Elevated Highway',by='z',ref=[31265168,31265170,31265172],twin=[31265174,31265171,31265169],pvi=[(1369.4,0,160),(1129.3,8.4,100),(-1810,8.4,80),(-2025,0,160)],kind='viaduct'),   # south ramp: owner's Street View pictures (camera solved with the yellow bars, concrete blocks and lamp posts of the satellite picture): wall from s 4440, 3.4 %, deck 4.7 m above the road at the south abutment. North end: wall ends at s 8038 on the satellite picture
 dict(name='NH-44 flyover (north)',by='z',ref=[31265172,31265176,1096746331],twin=[1096746333,31265175,31265174],pvi=[(-3235,0,160),(-3440,7.0,60),(-3605,7.0,60),(-3862.3,0,160)],kind='underpass'),
 dict(name='NH-44 flyover (south end)',by='z',ref=[260851310,1314601798,1285883652],twin=[1285883654,1314601799,83256279],pvi=[(5595,0,50),(5425,6.2,60),(5345,6.2,60),(5175,0,50)],kind='underpass'),   # place and length from the picture, height by rule (other picture date, no usable shadow)
 dict(name='NH-44 flyover (NFL)',by='z',ref=[1285883652,1285886698,1285886696,1285886697,773021980,1285886695],twin=[1285886702,1089057066,1285886701,1285886700,1285883654],pvi=[(4560,0,50),(4400,5.6,60),(4150,5.6,60),(4020,0,40)],kind='underpass'),
 dict(name='NH-44 flyover (south)',by='z',ref=[31265166,31265168],twin=[31265169,31265167],pvi=[(2950,0,50),(2740,6.5,60),(2480,6.5,60),(2250,0,50)],kind='underpass'),
 dict(name='Assandh Road railway overbridge',by='s',base=1284814850,ref=[1284814850,169034044,169034040],pvi=[(295,0,50),(580,10.4,70),(640,10.4,60),(900,0,50)],kind='rob'),
 dict(name='Jatal Road railway overbridge',by='s',base=815163932,ref=[815163934,815163932,895233715,895233717],pvi=[(0,0,46),(285,10.4,70),(395,10.4,60),(700,0,50)],kind='rob'),
 dict(name='Gohana Road railway overbridge',by='s',base=170138420,ref=[170138420,170138434,1358501087],pvi=[(1890,0,60),(2070,9.0,70),(2170,9.6,60),(2470,0,60)],kind='rob'),
 dict(name='Sector railway overbridge',by='s',base=258964155,ref=[321276029,258964155,258964188],twin=[321276030,258964050,258964179],pvi=[(-38,0,16),(60,3.9,60),(190,8.2,60),(345,11.1,60),(430,11.1,60),(840,0,60)],kind='rob'),
 dict(name='Kabri Road railway overbridge',by='s',base=1098788026,ref=[258977476,1098788026,258977416],pvi=[(-4,0,14),(200,8.0,60),(310,8.0,60),(508,0,14)],kind='rob'),
]
WID=dict(motorway=11.0,trunk=7.5,primary=8.0,secondary=7.5,tertiary=6.5,unclassified=5.5,residential=5.0,living_street=4.0,service=4.0,track=3.0,footway=1.8,path=1.5,pedestrian=4.0,cycleway=2.0,steps=1.8,construction=5.0)
WMIN=dict(motorway=10.5,trunk=6.5,primary=6.5,secondary=5.5,tertiary=4.0,unclassified=3.2,residential=1.9,living_street=1.8,service=2.0,track=2.2)
WMAX=dict(residential=6.0,living_street=4.5,service=5.0,unclassified=6.0,tertiary=8.0)
SKIP={'proposed','platform','razed','abandoned','elevator','corridor','bus_stop'}

# ------------------------------------------------------------------ load
osm=json.load(open('data/raw/osm.json'))['elements']
custom=dict(roads=[],road_widths={},road_names={},road_names_at=[],road_surfaces={},road_widths_at=[],road_shift={},road_points=[],road_sections=[],road_bends=[])   # road_bends: [osm way, lon, lat], one more corner point where OpenStreetMap draws the way too straight; [osm way, lon, lat, 1] also divides the road there   # road_shift: {osm way: [dx,dz]} metres, moves its nodes; road_names_at: [lon,lat,name], for the piece nearest to the point (counts before road_names); road_points: [lon,lat,lon,lat], the vertex at the first point goes to the second; road_sections: {way, from:[lon,lat], to:[lon,lat], w, div, lanes}, a measured stretch of a way at street level (div = width of its divider in metres), counts before everything except the owner's own value
for f in sorted(glob.glob('pipeline/custom/*.json')):
    try: c=json.load(open(f))
    except Exception as e: log('custom file skipped',f,e); continue
    for k in custom:
        v=c.get(k)
        if v and isinstance(v,type(custom[k])): custom[k]=custom[k]+v if isinstance(custom[k],list) else {**custom[k],**v}   # signs.json uses the word roads for something else
try: owner=json.load(open('web/data/edits.json')).get('road',{})
except Exception: owner={}
class Way:
    __slots__=('id','t','N','P','Y','cls','bridge','st')
    def __init__(s,id,t,N,P): s.id,s.t,s.N,s.P=id,t,list(N),[tuple(p) for p in P]; s.Y=[0.0]*len(s.N); s.cls=t['highway']; s.bridge=t.get('bridge') not in(None,'no'); s.st=None
SHIFT={n:v for e in osm if e['type']=='way' and str(e['id']) in custom['road_shift'] for v in [custom['road_shift'][str(e['id'])]] for n in e['nodes']}
MOVE=[(to_xz(q[1],q[0]),to_xz(q[3],q[2])) for q in custom['road_points']]
ways={}; NP={}
for e in osm:
    t=e.get('tags',{}); h=t.get('highway')
    if e['type']!='way' or not h or h in SKIP or t.get('area')=='yes' or 'geometry' not in e: continue
    if h=='construction' and(t.get('tunnel') or t.get('cutting')): continue          # the new underpass is not open yet
    P=[to_xz(g['lat'],g['lon']) for g in e['geometry']]; N=e['nodes']
    if SHIFT: P=[(q[0]+SHIFT[n][0],q[1]+SHIFT[n][1]) if n in SHIFT else q for q,n in zip(P,N)]
    if MOVE: P=[next((b for a,b in MOVE if math.dist(a,q)<.6),q) for q in P]
    k=[0]+[i for i in range(1,len(N)) if N[i]!=N[i-1]]; N=[N[i] for i in k]; P=[P[i] for i in k]
    if len(N)<2: continue
    ways[e['id']]=Way(e['id'],t,N,P)
    for n,p in zip(N,P): NP[n]=p
_new=[-1]
def new_node(p): _new[0]-=1; NP[_new[0]]=tuple(p); return _new[0]
_gi=[i for i,w in ways.items() if w.cls not in('footway','path','steps','cycleway')]; _gt=STRtree([LineString(ways[i].P) for i in _gi])
def touch(p,r=2.5):
    """a hand-made road that ends on another road between two of its corner points: that road gets a node there, otherwise GPS and traffic cannot turn in"""
    q=Point(p); c=[(LineString(ways[_gi[j]].P).distance(q),_gi[j]) for j in _gt.query(q.buffer(r))]; c=[v for v in c if v[0]<r]
    if not c: return None
    w=ways[min(c)[1]]; g=LineString(w.P); sv=g.project(q); D=np.r_[0,np.cumsum(np.hypot(*np.diff(np.array(w.P),axis=0).T))]; k=int(np.searchsorted(D,sv)); a=g.interpolate(sv); n=new_node((a.x,a.y))
    w.N.insert(k,n); w.P.insert(k,(a.x,a.y)); w.Y.insert(k,0.0); return n
for r in custom['roads']:                                     # hand-made extra roads: vertices snap to an existing road node within 2.5 m, ends also to the middle of a road
    P=[to_xz(b,a) for a,b in r['pts']]; wid=-(10**7)-len(ways); N=[]
    for j,p in enumerate(P):
        best=min(NP,key=lambda n:math.dist(NP[n],p)); N.append(best if math.dist(NP[best],p)<2.5 else (touch(p) if j in(0,len(P)-1) else None) or new_node(p))
    ways[wid]=Way(wid,dict(highway=r.get('cls','residential'),name=r.get('name',''),surface={'concrete':'concrete','paver':'paving_stones','dirt':'unpaved'}.get(r.get('surface'),'asphalt'),w=r.get('w')),N,[NP[n] for n in N])
for i,dx in((1100582866,-1),(1100582867,1)):                 # fork behind the station arches, seen on the owner's photo: south arch one-way in (west), north arch one-way out (east)
    if i in ways:
        w=ways[i]; w.t={**w.t,'oneway':'yes'}
        if (w.P[-1][0]-w.P[0][0])*dx<0: w.N,w.P=w.N[::-1],w.P[::-1]
SPLIT=set()
for i,lon,lat,*cut in custom['road_bends']:
    p=to_xz(lat,lon); w=ways.get(i)
    if w is None: log('road_bends: way NOT found',i); continue
    k=min(range(len(w.P)-1),key=lambda j:LineString(w.P[j:j+2]).distance(Point(p)))+1; n=new_node(p); w.N.insert(k,n); w.P.insert(k,tuple(p)); w.Y.insert(k,0.0)
    if cut and cut[0]: SPLIT.add(n)
use=collections.Counter()
def recount():
    use.clear()
    for w in ways.values():
        for n in w.N: use[n]+=1
    for n in SPLIT: use[n]+=1
# NH-44: both carriageways are moved onto the axis measured on the picture (OSM is 1-2 m off, 6 m near z 4800 where the road was rebuilt)
NH=json.load(open('pipeline/roads_nh44.json')); AX=LineString(NH['axis']); AC=np.array(NH['axis']); AS=np.r_[0,np.cumsum(np.hypot(*np.diff(AC,axis=0).T))]
def ax_at(s):
    s=np.asarray(s,float); k=np.clip(np.searchsorted(AS,s,'right')-1,0,len(AS)-2); t=(AC[k+1]-AC[k])/(AS[k+1]-AS[k])[...,None]; return AC[k]+t*(s-AS[k])[...,None],t
def ax_z(z): return float(np.interp(-z,-AC[:,1],AS))
def ax_c(z): a,b=NH['sections'][0],NH['sections'][1]; f=np.clip((z-b['z'])/(a['z']-b['z']),0,1); f=f*f*(3-2*f); return b['c']+(a['c']-b['c'])*f
main_ids=set(NH['west'])|set(NH['east']); moved={}
for ids,sg in((NH['west'],-1),(NH['east'],1)):
    for i in ids:
        w=ways[i]; q=np.array(w.P); s=np.array([AX.project(Point(p)) for p in q]); on=(s>.5)&(s<AX.length-.5)
        if not on.any(): continue
        def pos(sv):
            a,t=ax_at(sv); n=np.stack([-t[...,1],t[...,0]],-1); return a+n*sg*ax_c(a[...,1])[...,None]     # left of travel south->north is west; n points east
        new=pos(s); f=np.where(on,np.clip(np.minimum(s,AX.length-s)/60,0,1),0)[:,None]; P1=q*(1-f)+new*f; N1=[w.N[0]]; PP=[tuple(P1[0])]
        for k in range(1,len(q)):
            lo,hi=sorted((s[k-1],s[k])); m=[a for a in AS if lo+4<a<hi-4 and min(f[k-1][0],f[k][0])>=1]
            if s[k]<s[k-1]: m=m[::-1]
            for a in m: p=tuple(pos(np.array([a]))[0]); N1.append(new_node(p)); PP.append(p)
            N1.append(w.N[k]); PP.append(tuple(P1[k]))
        for n,p0,p in zip(w.N,w.P,P1): moved[n]=(p[0]-p0[0],p[1]-p0[1]); NP[n]=tuple(p)
        w.N,w.P=N1,PP
svc=set(); ST=np.array(NH['service']['table'],float)          # one-way service roads on both sides
for w in ways.values():
    if w.id in main_ids or w.cls not in('trunk','tertiary') or w.t.get('ref') in('NH709','NH709AD'): continue
    q=np.array(w.P); s=np.array([AX.project(Point(p)) for p in q]); a,t=ax_at(s); n=np.stack([-t[:,1],t[:,0]],-1); o=((q-a)*n).sum(1); g=np.gradient(q,axis=0); par=abs((g*t).sum(1))/np.maximum(np.hypot(*g.T),1e-6)>.955; on=par&(abs(o)>11)&(abs(o)<(24.5 if w.cls=='trunk' else 26))&(s>5)&(s<AX.length-5)&((w.cls=='trunk')|(a[:,1]>3960))
    if on.sum()<2: continue
    c=np.interp(-a[:,1],-ST[:,0],ST[:,1]); new=a+n*(np.sign(o)*c)[:,None]
    for k in np.flatnonzero(on):
        if w.N[k] in moved: continue
        moved[w.N[k]]=(new[k][0]-q[k][0],new[k][1]-q[k][1]); NP[w.N[k]]=tuple(new[k]); svc.add(w.id)
for i in svc: ways[i].P=[NP[n] if n in moved else p for n,p in zip(ways[i].N,ways[i].P)]
cnt=collections.Counter(n for w in ways.values() for n in w.N)
for w in ways.values():                                       # roads that end on the highway follow it, fading out over 60 m (junctions further away stay)
    if w.id in main_ids: continue
    q0=dict(zip(w.N,w.P)); m=[k for k,n in enumerate(w.N) if n in moved]
    if not m: continue
    q=np.array(w.P); D=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]
    for j in range(len(q)):
        if w.N[j] not in moved and cnt[w.N[j]]>1: continue
        k=min(m,key=lambda k:abs(D[k]-D[j])); v=moved[w.N[k]]; f=max(0,1-abs(D[k]-D[j])/60)
        if w.id in svc and w.N[j] in moved: continue
        w.P[j]=(q[j][0]+v[0]*f,q[j][1]+v[1]*f)
        if w.N[j] not in moved and f>0 and j not in(0,len(q)-1): NP[w.N[j]]=w.P[j]
for i in NH['slips']['drop']: ways.pop(i,None)                  # short two-way stubs in the map where the picture shows real slip lanes
def onto(ids,z,sg):
    """node on the way of `ids` that passes nearest to height z on side sg: inserted there"""
    a,t=ax_at(ax_z(z)); best=None
    for i in ids:
        w=ways[i]; q=np.array(w.P); g=LineString(q); nrm=np.array([-t[1],t[0]])*sg; h=g.intersection(LineString([a+nrm*2,a+nrm*34]))
        for p in getattr(h,'geoms',[h]):
            if p.geom_type=='Point' and not p.is_empty: best=(i,g.project(p),(p.x,p.y))
    if best is None: raise SystemExit('slip lane: no road at z %s'%z)
    i,sv,p=best; w=ways[i]; D=np.r_[0,np.cumsum(np.hypot(*np.diff(np.array(w.P),axis=0).T))]; k=int(np.argmin(abs(D-sv)))
    if abs(D[k]-sv)<6: return w.N[k],w.P[k]
    k=int(np.searchsorted(D,sv)); n=new_node(p); w.N.insert(k,n); w.P.insert(k,p); w.Y.insert(k,0.0); return n,p
AUX={}
for k,q in enumerate(NH['slips']['lanes']):
    sg=1 if q['side']=='e' else -1; N=[];P=[]
    for z,o in q['path']:
        if o in('M','S'): n,p=onto(NH['east' if sg>0 else 'west'] if o=='M' else sorted(svc),z,sg)
        else: a,t=ax_at(ax_z(z)); p=tuple(a+np.array([-t[1],t[0]])*o); n=new_node(p)
        N.append(n); P.append(p)
    i=-(2*10**7)-k; ways[i]=Way(i,dict(highway='trunk_link',oneway='yes',surface='asphalt',lanes='1',ref='NH44',w=q['w']),N,P); AUX[i]=q
log('slip lanes',len(AUX)); log('NH-44 recentred on the measured axis: nodes',len(moved),'largest shift %.1f m'%max(math.hypot(*v) for v in moved.values()))
recount(); at_node=collections.defaultdict(set)
for w in ways.values():
    for n in w.N: at_node[n].add(w.id)
log('ways',len(ways),'custom',{k:len(v) for k,v in custom.items()},'owner road edits',len(owner))

# ------------------------------------------------------------------ profiles
def smooth_profile(pvi,s):
    """tangents between grade points, parabolic vertical curve of length L at each point"""
    s=np.asarray(s,float); p=np.array([(a[0],a[1]) for a in pvi],float); y=np.interp(s,p[:,0],p[:,1]); g=np.r_[0,np.diff(p[:,1])/np.diff(p[:,0]),0]
    for k,a in enumerate(pvi):
        l=a[2]
        if l<=0: continue
        m=(s>a[0]-l/2)&(s<a[0]+l/2); u=s[m]-(a[0]-l/2); y[m]=a[1]-g[k]*l/2+g[k]*u+(g[k+1]-g[k])*u*u/(2*l)
    return np.maximum(y,0)
def cum(P): return np.r_[0,np.cumsum(np.hypot(*np.diff(np.asarray(P,float),axis=0).T))]
def orient(ids):
    """chain of ways -> [(way id, +1/-1)] so that consecutive ones share an end node"""
    r=[]; end=None
    for k,i in enumerate(ids):
        w=ways[i]
        if k==0:
            nx=ways[ids[1]] if len(ids)>1 else None; d=1 if nx is None or w.N[-1] in(nx.N[0],nx.N[-1]) else -1
        else:
            d=1 if w.N[0]==end else -1
            if end not in(w.N[0],w.N[-1]): log('  chain gap at',i)
        end=w.N[-1] if d>0 else w.N[0]; r.append((i,d))
    return r
def chain_line(ch):
    P=[]; start={}; L=0
    for i,d in ch:
        q=ways[i].P if d>0 else ways[i].P[::-1]; start[i]=L; L+=cum(q)[-1]; P+=q[1:] if P else q
    return LineString(P),start
def densify(w,fn,step=10.0):
    """insert vertices where the height function is not straight, then set Y"""
    q=np.array(w.P); d=cum(q); N=[w.N[0]]; P=[w.P[0]]; S=[0.0]
    for k in range(1,len(d)):
        m=int((d[k]-d[k-1])//step)
        if m>0:
            s=np.linspace(d[k-1],d[k],m+2); y=fn(s)
            for j in range(1,m+1):
                if abs(y[j-1]-2*y[j]+y[j+1])>1e-4 or (max(y[j-1],y[j+1])>.02>=min(y[j-1],y[j+1])):
                    f=(s[j]-d[k-1])/(d[k]-d[k-1]); p=tuple(q[k-1]+f*(q[k]-q[k-1])); N.append(new_node(p)); P.append(p); S.append(s[j])
        N.append(w.N[k]); P.append(w.P[k]); S.append(d[k])
    w.N,w.P=N,P; w.Y=[float(v) for v in fn(np.array(S))]
# railway overbridges: the decks lie where the picture shows them
ROBS=json.load(open('pipeline/roads_robs.json'))['decks']; ROBW={}; big=0
for r in ROBS:
    M=LineString(r['pts']); ROBW.update({i:r for i in r['ids']}); mv={}
    def target(p):
        q=Point(p); a=M.project(q); f=min(a,M.length-a)/40; f=max(0,min(1,f)); f=f*f*(3-2*f); t=M.interpolate(a); return (p[0]+(t.x-p[0])*f,p[1]+(t.y-p[1])*f),f
    for i in r['ids']:
        w=ways[i]; N=[w.N[0]];P=[w.P[0]]                       # enough vertices to follow the curve
        for k in range(1,len(w.P)):
            L=math.dist(w.P[k-1],w.P[k]); n=int(L//14)
            for j in range(1,n+1):
                g=j/(n+1); p=(w.P[k-1][0]+(w.P[k][0]-w.P[k-1][0])*g,w.P[k-1][1]+(w.P[k][1]-w.P[k-1][1])*g)
                if target(p)[1]>0: N.append(new_node(p)); P.append(p)
            N.append(w.N[k]); P.append(w.P[k])
        w.N,w.P,w.Y=N,P,[0.0]*len(N)
        for n,p in zip(N,P):
            if n not in mv: t=target(p); mv[n]=t[0] if t[1]>0 else p; big=max(big,math.dist(mv[n],p))
    for w in ways.values():
        if w.id in r['ids']: w.P=[mv[n] for n in w.N]; continue
        m=[k for k,n in enumerate(w.N) if n in mv]
        if not m: continue
        q=list(w.P); D=cum(q)
        for j,n in enumerate(w.N):
            if n in mv: w.P[j]=mv[n]
            elif cnt[n]==1:
                k=min(m,key=lambda k:abs(D[k]-D[j])); f=max(0,1-abs(D[k]-D[j])/40); v=mv[w.N[k]]; w.P[j]=(q[j][0]+(v[0]-q[k][0])*f,q[j][1]+(v[1]-q[k][1])*f)
    for n,p in mv.items(): NP[n]=p
recount(); at_node=collections.defaultdict(set)
for w in ways.values():
    for n in w.N: at_node[n].add(w.id)
log('railway overbridges moved onto the measured decks, largest shift %.1f m'%big)
structs=[]; done=set()
for st in STRUCT:
    line,start=chain_line(orient(st['ref'])); C=np.array(line.coords); D=cum(C)
    if st['by']=='z': dd=np.arange(0,line.length,1.0); zz=np.interp(dd,D,C[:,1]); pos=[float(dd[np.argmin(abs(zz-a[0]))]) for a in st['pvi']]
    else: pos=[start[st['base']]+a[0] for a in st['pvi']]
    if min(pos)<0 or max(pos)>line.length: raise SystemExit('grade point outside the chain: '+st['name'])
    pts=[line.interpolate(p) for p in pos]
    for ids in [st['ref']]+([st['twin']] if 'twin' in st else []):
        ch=orient(ids); ln,sta=chain_line(ch); s=[ln.project(p) for p in pts]; o=slice(None,None,-1) if s[0]>s[-1] else slice(None)
        pv=[(a,b[1],b[2]) for a,b in zip(s[o],st['pvi'][o])]
        for i,d in ch:
            w=ways[i]; L=cum(w.P)[-1]; f=(lambda q,a=sta[i],d=d,L=L,pv=pv: smooth_profile(pv,a+(q if d>0 else L-q)))
            if max(w.Y)>0: # a way shared by two structures: both profiles, they never overlap
                D0,Y0=cum(w.P),np.array(w.Y); f=(lambda q,g=f,D0=D0,Y0=Y0: np.maximum(g(q),np.interp(q,D0,Y0)))
            densify(w,f); w.st=st['name']; done.add(i)
        structs.append(dict(name=st['name'],kind=st['kind'],chain=ch,pvi=pv,measured=True))
log('measured structures',len(structs))

# ------------------------------------------------------------------ everything else that is tagged as a bridge: rules
obst=[(LineString(w.P),w) for w in ways.values()]; OT=STRtree([g for g,_ in obst]); rail=[]; water=[]
for e in osm:
    t=e.get('tags',{})
    if e['type']!='way' or 'geometry' not in e or len(e['geometry'])<2: continue
    if t.get('railway') in('rail','subway','light_rail'): rail.append(LineString([to_xz(p['lat'],p['lon']) for p in e['geometry']]))
    elif 'waterway' in t: water.append((LineString([to_xz(p['lat'],p['lon']) for p in e['geometry']]),t['waterway']))
RT=STRtree(rail); WT=STRtree([g for g,_ in water])
BIG={'motorway':6,'trunk':5,'primary':4,'secondary':3,'tertiary':2,'unclassified':1,'residential':1}
rank=lambda w:BIG.get(w.cls.replace('_link',''),0)
def F(d,H,g,L):
    """height at distance d outside the level part (d<0 = inside)"""
    D=H/g; return smooth_profile([(0,H,min(L,D)),(D,0,min(L,D))],d)
def crossings(w):
    g=LineString(w.P); r=[]
    for j in OT.query(g):
        o=obst[j][1]
        if o.id==w.id or o.bridge or set(o.N)&{w.N[0],w.N[-1]}: continue
        q=g.intersection(obst[j][0]); r+=[(g.project(p),'road',o) for p in getattr(q,'geoms',[q]) if p.geom_type=='Point' and not p.is_empty]
    for j in RT.query(g):
        q=g.intersection(rail[j]); r+=[(g.project(p),'rail',None) for p in getattr(q,'geoms',[q]) if p.geom_type=='Point' and not p.is_empty]
    return r
jobs=[]
for w in [w for w in ways.values() if w.bridge and w.id not in done and w.cls not in('steps','footway','path','cycleway')]:
    g=LineString(w.P); X=crossings(w); R=[x for x in X if x[1]=='rail']; O=[x for x in X if x[1]=='road']; r=rank(w)
    if R: H,gr,L,lo,hi=9.4,.04 if r<4 else .035,60,min(x[0] for x in X)-10,max(x[0] for x in X)+10
    elif O and r>=2 and g.length>10: H,gr,L,lo,hi=(7.6 if max(rank(x[2]) for x in O)>=5 else 6.4),.035 if r>=4 else .045,50,min(x[0] for x in O)-9,max(x[0] for x in O)+9
    else:
        k=[water[j][1] for j in WT.query(g) if water[j][0].intersects(g)]; H=1.0 if('canal' in k or 'river' in k) and g.length>24 else .6 if g.length>14 else .4
        gr,L,lo,hi=.03 if r>=4 else .045,14,0,g.length
    jobs.append([w,H,gr,L,max(0,lo),min(g.length,hi),H>2,X])
for a in jobs:                                                 # parallel carriageways get the same height
    for b in jobs:
        if a is not b and a[6] and b[6] and a[0].cls==b[0].cls and LineString(a[0].P).distance(LineString(b[0].P))<16: a[1]=b[1]=max(a[1],b[1])
def ends_dir(o,n): return np.subtract(o.P[1],o.P[0]) if o.N[0]==n else np.subtract(o.P[-2],o.P[-1])     # direction leaving node n
def goes_on(w,pv,o,n):
    """does the ramp continue from way pv into way o at node n?"""
    if n not in(o.N[0],o.N[-1]) or rank(o)<min(rank(w),5): return False
    a,b=ends_dir(o,n),ends_dir(pv,n); return np.dot(a,b)/(np.hypot(*a)*np.hypot(*b)+1e-9)<-.35 or len(at_node[n])==2
loose=set(); fun=collections.defaultdict(list)
def spread(w,H,g,L,lo,hi,big):
    """height depends only on the distance from the level part, along the bridge way and every way that carries the ramp on"""
    D=H/g+L; W=cum(w.P)[-1]; fun[w.id].append(lambda q:F(np.maximum(lo-q,q-hi),H,g,L)); seen={w.id}
    st=[(w.N[0],lo,w),(w.N[-1],W-hi,w)]
    while st:
        n,d,pv=st.pop()
        if d>=D: continue
        for i in at_node[n]:
            o=ways[i]
            if i in seen: continue
            if not goes_on(w,pv,o,n): loose.add((n,i)); continue
            seen.add(i); LL=cum(o.P)[-1]; fwd=o.N[0]==n
            fun[i].append(lambda q,d=d,LL=LL,fwd=fwd:F(d+(q if fwd else LL-q),H,g,L)); st.append((o.N[-1] if fwd else o.N[0],d+LL,o))
for w,H,g,L,lo,hi,big,X in sorted(jobs,key=lambda j:-j[1]):
    if not big:                                                # low hump: back on the ground where the first side street joins
        for n,s in((w.N[0],lo),(w.N[-1],cum(w.P)[-1]-hi)):
            cur,pv=n,w
            while s<H/g+L:
                o=[ways[i] for i in at_node[cur] if i!=pv.id]
                if len(o)!=1 or cur not in(o[0].N[0],o[0].N[-1]): H=min(H,.1+g*max(0,s-1)); break
                q=o[0]; P,NN=(q.P,q.N) if q.N[0]==cur else (q.P[::-1],q.N[::-1]); D=cum(P); k=next((k for k in range(1,len(P)-1) if len(at_node[NN[k]])>1),None)
                if k: H=min(H,.1+g*max(0,s+D[k]-1)); break
                s+=D[-1]; cur=NN[-1]; pv=q
        H=max(H,.1); L=min(L,H/g*.8)
    else: structs.append(dict(name=w.t.get('name') or w.t.get('ref') or 'bridge %d'%w.id,kind='rob' if any(x[1]=='rail' for x in X) else 'underpass',chain=[(w.id,1)],H=H,measured=False,cross=[(x[0],x[1]) for x in X],lohi=(lo,hi)))
    spread(w,H,g,L,lo,hi,big)
for i,fs in fun.items():
    w=ways[i]
    if i in done: D0,Y0=cum(w.P),np.array(w.Y); fs=fs+[lambda q,D0=D0,Y0=Y0:np.interp(q,D0,Y0)]      # measured way that also carries a ramp of its neighbour
    densify(w,lambda q:np.max([f(q) for f in fs],axis=0)); w.st=w.st or 'rule'
log('rule based bridges',len(jobs),'of them high',sum(j[6] for j in jobs))

# ------------------------------------------------------------------ one height per node; side streets are not dragged up
NY={}; elev=done|set(fun)
for i in elev:
    for n,y in zip(ways[i].N,ways[i].Y): NY[n]=max(NY.get(n,0),y)
for i in elev: ways[i].Y=[NY[n] for n in ways[i].N]
cutoff=0
for w in ways.values():
    if w.id in elev: continue
    for k,n in enumerate(w.N):
        y=NY.get(n,0)
        if y<=.03: continue
        if y>.4: w.N[k]=new_node(w.P[k]); cutoff+=1             # the ramp is above: this road stays on the ground, on its own node
        else: w.Y[k]=y
    if max(w.Y)>0:
        d=cum(w.P); src=[(d[k],y) for k,y in enumerate(w.Y) if y>0]; densify(w,lambda s:np.max([np.maximum(0,y-abs(s-a)*.03) for a,y in src],axis=0),step=5)
log('side street ends kept on the ground below a ramp',cutoff); recount()

# ------------------------------------------------------------------ edges
E=[]
for w in ways.values():
    N,P,Y=w.N,w.P,w.Y; s=0; up=[y>.02 for y in Y]
    for i in range(1,len(N)):
        if not(use[N[i]]>1 or i==len(N)-1 or (up[i-1] and not up[i]) or (i+1<len(N) and not up[i] and up[i+1])): continue
        L=float(cum(P[s:i+1])[-1])
        if L>.3: E.append(dict(w=w,N=(N[s],N[i]),P=P[s:i+1],Y=Y[s:i+1],L=L,e=max(Y[s:i+1])>.05))
        s=i
lines=shapely.linestrings(np.concatenate([np.array(e['P']) for e in E]),indices=np.repeat(np.arange(len(E)),[len(e['P']) for e in E])); ET=STRtree(lines)
log('edges',len(E),'elevated',sum(e['e'] for e in E))

# ------------------------------------------------------------------ widths
_base='data/base/buildings_measured.pack'; B,_=read_pack(_base if os.path.exists(_base) else 'web/data/buildings.pack'); xy=B['xy'].reshape(-1,2).astype(float); sb=B['start'].astype(int); mapped=(B['flags']&1)==0   # infill houses are placed from OUR width, so they must not be measured
M_=np.flatnonzero(mapped); ring=np.concatenate([np.r_[np.arange(sb[i],sb[i+1]),sb[i]] for i in M_]); walls=shapely.linestrings(xy[ring],indices=np.repeat(np.arange(len(M_)),np.diff(sb)[M_]+1)); BT=STRtree(walls)
RAY=15.0; ow=[];PA=[];PB=[]
for i,e in enumerate(E):
    if rank(e['w'])==0 and e['w'].cls not in('service','track','living_street'): continue
    C=np.array(e['P']); D=cum(C); n=max(1,int(D[-1]//7)); s=(np.arange(n)+.5)/n*D[-1]; k=np.clip(np.searchsorted(D,s,'right')-1,0,len(C)-2); t=(C[k+1]-C[k])/np.maximum(D[k+1]-D[k],1e-6)[:,None]; p=C[k]+t*(s-D[k])[:,None]; nr=np.stack([-t[:,1],t[:,0]],1)
    PA+=[p,p];PB+=[p+nr*RAY,p-nr*RAY]; ow+=[(i,0)]*n+[(i,1)]*n
PA=np.concatenate(PA);PB=np.concatenate(PB); rays=shapely.linestrings(np.stack([PA,PB],1)); a,b=BT.query(rays,predicate='intersects')
d=np.full(len(rays),np.inf); np.minimum.at(d,a,shapely.distance(shapely.points(PA[a]),shapely.intersection(rays[a],walls[b])))
LR=collections.defaultdict(lambda:([],[])); WG=collections.defaultdict(lambda:([],[]))
for (i,k),x in zip(ow,d): x=min(float(x),RAY); LR[i][k].append(x); WG[E[i]['w'].id][k].append(x)
def gapstat(g):
    """(wall to wall width or 0, smallest half width)"""
    l,r=np.array(g[0]),np.array(g[1]); m=(l<RAY)&(r<RAY)
    return (float(np.median((l+r)[m])) if m.mean()>=.5 else 0.0), float(np.percentile(np.minimum(l,r),25))
SEC=json.load(open('pipeline/roads_sections.json')); DIV={q[0] for q in SEC['samples'] if q[4]}
def class_width(w):
    """typical value per class = median of my own cross-sections on the picture (pipeline/roads_sections.json); lanes: median of the measured gaps"""
    b=w.cls.replace('_link',''); v=WID.get(b,4.0); one=w.t.get('oneway')=='yes'; v=SEC['typical'].get(b+('1' if one else '2'),v)
    if w.cls.endswith('_link'): v=6.5 if b=='trunk' else 5.5
    elif b in('motorway','trunk') and w.t.get('lanes')=='3': v=11.0
    elif w.t.get('junction')=='roundabout': v=8.0 if rank(w)>=3 else 7.0
    return v
measured=collections.defaultdict(list); nm=0                    # measured cross-sections (image) -> nearest edge
def snap(x,z,r=9):
    p=Point(x,z); c=ET.query(p.buffer(r)); c=[j for j in c if lines[j].distance(p)<r]; return min(c,key=lambda j:lines[j].distance(p)) if c else None
HANDW={}
for q in custom['road_widths_at']:                              # [lon,lat,width,gap] is a measurement among others, [lon,lat,width,"fix"] counts as it is, [lon,lat,width,"fix",0] also takes the divider away, [lon,lat,width,"wall"] is the real width from wall to wall: paved but for a drain of 0.2 m on each side, the houses stand exactly there
    j=snap(*to_xz(q[1],q[0]))
    if j is not None and len(q)>3 and q[3] in('fix','wall'): HANDW[j]=q[2:]
    elif j is not None: measured[j].append((float(q[2]),float(q[3]) if len(q)>3 and q[3] else 0)); nm+=1
LG={}                                                         # wall to wall widths measured on the 2023 height raster (city data), key = rounded midpoint of the edge
try:
    q=json.load(open('data/work/lane_gaps.json'))['gap']; kp=shapely.points([list(map(float,k.split('_'))) for k in q]); kv=list(q.values()); KT=STRtree(kp); mid=shapely.line_interpolate_point(lines,.5,normalized=True)
    for i,j in zip(*KT.query(mid,predicate='dwithin',distance=2.6)):
        d_=float(shapely.distance(mid[i],kp[j]))
        if i not in LG or d_<LG[i][1]: LG[i]=(float(kv[j]),d_)
except Exception as x: log('lane_gaps.json not used:',x)
log('lanes with a gap from the height raster',len(LG))
for q in SEC['samples']:
    j=snap(q[1],q[2])
    if j is not None and E[j]['w'].id==q[0]: measured[j].append((float(q[3]),0)); nm+=1
FIX=[]                                                        # modelled buildings (NFL quarters, malls ...) stand where they were measured and are not cut: a lane is not widened into them
for f in glob.glob('pipeline/custom/*.json'):
    for q in json.load(open(f)).get('buildings') or []:
        if q.get('custom') and len(q['poly'])>=3: FIX.append(shapely.Polygon([to_xz(b,a) for a,b in q['poly']]).buffer(0))
XT=STRtree(FIX); _i,_d=XT.query_nearest(lines,return_distance=True,all_matches=False); FREE=np.full(len(E),99.0); FREE[_i[0]]=_d
NAMED={j:q[2] for q in custom['road_names_at'] for j in [snap(*to_xz(q[1],q[0]))] if j is not None}
own={}
for k,v in owner.items():
    try: x,z=(float(v['x']),float(v['z'])) if 'x' in v else map(float,k.split('_'))
    except Exception: continue
    j=snap(x,z,25)
    if j is not None and (v.get('w') or v.get('gap')): own[j]=v
bywid=collections.defaultdict(list)
for j,v in measured.items(): bywid[E[j]['w'].id]+=v
SECT={}                                                       # pieces whose middle lies in a measured stretch
for q in custom['road_sections']:
    m=[i for i,e in enumerate(E) if e['w'].id==q['way'] and not e['e']]
    if not m: log('road section without a road',q['way']); continue
    l=LineString(E[m[0]]['w'].P); a,b=sorted(l.project(Point(*to_xz(p[1],p[0]))) for p in(q['from'],q['to'])); SECT.update({i:q for i in m if a<=l.project(lines[i].interpolate(.5,normalized=True))<=b})
log('pieces in measured stretches',len(SECT))
PAIR={}
for i,e in enumerate(E):
    if e['w'].t.get('oneway')!='yes' or rank(e['w'])<2 or e['L']<8: continue
    m=lines[i].interpolate(.5,normalized=True); t=np.subtract(e['P'][-1],e['P'][0]); t=t/max(np.hypot(*t),1e-6)
    for j in ET.query(m.buffer(24)):
        f=E[j]
        if j==i or f['w'].t.get('oneway')!='yes' or rank(f['w'])<2 or f['L']<8: continue
        u=np.subtract(f['P'][-1],f['P'][0]); u=u/max(np.hypot(*u),1e-6); q=lines[j].interpolate(lines[j].project(m)); r=np.array([q.x-m.x,q.y-m.y]); d_=float(np.hypot(*r))
        if abs(u@t)>.9 and d_>3 and abs(r@t)<.35*d_: PAIR[i]=min(PAIR.get(i,99),d_)
FILL={'residential','living_street','service','unclassified','tertiary','pedestrian'}
def paved(g,b,v):
    """carriageway for a wall to wall width g: narrow lanes are paved from wall to wall (0.4 m left for the drain), wider ones keep a shoulder or parking strip"""
    if g<=7: return max(g-.4,WMIN.get(b,1.5))
    if g<=12: return max(5.5+(g-7)*.3,min(v,g-2)) if b in('tertiary','unclassified') else 5.5+(g-7)*.3
    return v
for i,e in enumerate(E):
    w=e['w']; b=w.cls.replace('_link',''); lo=WMIN.get(b,1.5); v=class_width(w); src='class'; g=0.0; gs=''; m=measured.get(i) or bywid.get(w.id); iw=0.0
    if m: iw=float(np.median([q[0] for q in m])); ig=[q[1] for q in m if q[1]]; g,gs=(float(np.median(ig)),'image') if ig else (0.0,'')
    lg=LG[i][0] if i in LG and not e['e'] else 0.0
    if lg and (not m or (max(g,iw)<4 and lg>max(g,iw)+.8)): g,gs=lg,'footprint'; iw=0.0
    if not g and not iw and i in LR and not e['e']:
        g0,_=gapstat(LR[i]); g1,_=gapstat(WG[w.id]); g=g0 or g1; gs='footprint' if g else ''
    hand=str(w.id) in custom['road_widths'] or w.t.get('w')      # a width somebody entered on purpose is taken as it is
    if hand: iw=float(custom['road_widths'].get(str(w.id)) or w.t['w']); g,gs=(0.0,'') if str(w.id) in custom['road_widths'] else (g,gs)
    if e['e'] or w.id in done:
        g=0.0; v,src=v if not DIV&{w.id} else 9.5,'class'
        if w.id in ROBW and e['e']: v,src=ROBW[w.id]['w'],'image'
        elif iw and w.id not in ROBW: v,src=iw,'image'
    elif g and b in FILL:
        v=paved(g,b,iw or v); src=gs
        if iw and iw>v: v,src=iw,'image'
    elif g: v=min(v,max(lo,g-1.0)); src='class'
    elif iw: v,src=(iw,'image') if hand or iw>=3.5 or e['L']<25 or b not in FILL else (3.5,'class')   # under 3.5 m without known walls: shade or parked cars in the picture
    if i in PAIR and src=='class' and w.id not in ROBW: v=max(5.5,min(v,PAIR[i]-1.0))
    if w.id in main_ids:
        z=float(np.mean([p[1] for p in e['P']])); a,b=NH['sections']
        if NH['axis'][-1][1]<z<NH['axis'][0][1]: q=a if z>=a['z']-2 else b; v,src,g=q['w'],'image',0.0; e['lanes']=q['lanes']
        elif z>=NH['axis'][0][1]: v,src,g,e['lanes']=NH['sections'][0]['w'],'class',0.0,4     # the widened road goes on
    elif w.id in svc and src!='owner' and AX.distance(lines[i].interpolate(.5,normalized=True))<26: v,src=NH['service']['w'],'image'
    if i in SECT: q=SECT[i]; v,src,g=float(q['w']),'image',0.0; e['lanes']=q.get('lanes') or(4 if q.get('div') else None); e['div']=q.get('div') or 0
    if i in HANDW:
        v,src,g=float(HANDW[i][0]),'image',0.0
        if HANDW[i][1]=='wall': g=v; v-=.4
        if len(HANDW[i])>2: e['div']=HANDW[i][2]; e['lanes']=2 if not HANDW[i][2] else e.get('lanes')
    name=None
    if i in own: v,src=float(own[i].get('w') or v),'owner'; g=float(own[i].get('gap') or g); name=own[i].get('name')
    if i in own and own[i].get('gap') and not own[i].get('w'): v=paved(float(own[i]['gap']),b,v)
    e['W0']=v                                                # as measured: decides surface and lanes
    if src!='owner' and not e['e'] and i not in PAIR and i not in SECT and i not in HANDW and w.id not in main_ids and w.id not in svc and w.id not in AUX and str(w.id) not in custom['road_widths']: v0=v; v,g=lane_width.widen(w.cls,v,g); v=max(v0,min(v,2*FREE[i]-.4))
    e.update(W=round(v,2),src=src,gap=round(max(g,v if g else 0),2),name=name)
tot=collections.Counter()
for e in E: tot[e['src']]+=e['L']
for c in('trunk','primary','secondary','tertiary','unclassified','residential','living_street','service'):
    z=[(e['W'],e['gap'],e['L'],e['src']) for e in E if e['w'].cls==c]
    if z: q=np.array([a[:3] for a in z]); k=q[:,1]>0; log(f'  {c:13s} edges {len(z):6d} w 10/50/90% {np.percentile(q[:,0],[10,50,90]).round(1).tolist()} gap known {k.mean():.0%} median {np.median(q[k,1]) if k.any() else 0:.1f}',{t:f'{sum(a[2] for a in z if a[3]==t)/sum(q[:,2]):.0%}' for t in('owner','image','footprint','class')})
log('width source share of length',{k:f'{v/sum(tot.values()):.1%}' for k,v in tot.items()},'cross-sections used',nm)
def surface(w,v):
    s=str(custom['road_surfaces'].get(str(w.id),'')) or w.t.get('surface',''); b=w.cls.replace('_link','')
    if s=='asphalt': return 'asphalt'
    if s in('unpaved','ground','dirt','earth','gravel','compacted','sand','mud') or b in('track','construction'): return 'dirt'
    if s.startswith('concrete'): return 'concrete'
    if s in('paving_stones','sett','paver','bricks','cobblestone') or b in('footway','path','pedestrian','steps'): return 'paver'
    if b in('motorway','trunk','primary','secondary','tertiary','unclassified'): return 'asphalt'
    k=(w.id*2654435761&0xffffffff)/2**32                       # colony streets: estimate, the same for a whole street
    return ('asphalt' if k<.75 else 'paver') if v>=5.6 else 'concrete' if k<.62 else 'paver' if k<.9 else 'asphalt'
WS=collections.defaultdict(list)
for e in E: WS[e['w'].id].append(e['W0'])
# distance from the centreline to the first house on each side (all houses, also estimated ones): only used to pave the strip between carriageway and wall
B,_=read_pack('web/data/buildings.pack'); xy=B['xy'].reshape(-1,2).astype(float); sb=B['start'].astype(int)   # from here on the houses as they stand now
aw=shapely.linestrings(xy[np.concatenate([np.r_[np.arange(a,b),a] for a,b in zip(sb[:-1],sb[1:])])],indices=np.repeat(np.arange(len(sb)-1),np.diff(sb)+1)); AT=STRtree(aw); FAR=26.0; ow=[];PA=[];PB=[]
for i,e in enumerate(E):
    if e['e'] or (rank(e['w'])==0 and e['w'].cls not in('service','living_street')): continue
    C=np.array(e['P']); D=cum(C); n=min(12,max(1,int(D[-1]//14))); q=(np.arange(n)+.5)/n*D[-1]; k=np.clip(np.searchsorted(D,q,'right')-1,0,len(C)-2); t=(C[k+1]-C[k])/np.maximum(D[k+1]-D[k],1e-6)[:,None]; c=C[k]+t*(q-D[k])[:,None]; nr=np.stack([-t[:,1],t[:,0]],1); r=FAR if rank(e['w'])>=2 else 12
    PA+=[c,c];PB+=[c-nr*r,c+nr*r]; ow+=[(i,0)]*n+[(i,1)]*n
PA=np.concatenate(PA);PB=np.concatenate(PB); rays=shapely.linestrings(np.stack([PA,PB],1)); a,b=AT.query(rays,predicate='intersects'); d=np.full(len(rays),99.0); np.minimum.at(d,a,shapely.distance(shapely.points(PA[a]),shapely.intersection(rays[a],aw[b])))
WD=collections.defaultdict(lambda:([],[]))
for (i,k),x in zip(ow,d): WD[i][k].append(x)
def wside(i,k):
    v=np.array(WD[i][k]) if i in WD else np.array([99.]); m=v<90; return round(float(np.percentile(v[m],60)),1) if m.mean()>=.4 else 0
log('edges with a house line left/right',sum(wside(i,0)>0 for i in WD),sum(wside(i,1)>0 for i in WD),'of',len(WD))
nodes=[]; nid={}; edges=[]
def node(n,p,y):
    if n not in nid: nid[n]=len(nodes); nodes.append([round(p[0],2),round(y,2),round(p[1],2)])
    return nid[n]
for ei,e in enumerate(E):
    w=e['w']; P,Y=e['P'],e['Y']; ln=w.t.get('lanes',''); wl,wr=wside(ei,0),wside(ei,1)
    edges.append(dict(osm=w.id,cls=w.cls,name=e['name'] or NAMED.get(ei) or custom['road_names'].get(str(w.id),w.t.get('name','')),ref=w.t.get('ref',''),w=e['W'],gap=e['gap'],wsrc=e['src'],lanes=e.get('lanes') or(int(ln) if ln.isdigit() else 4 if w.id in DIV else 2 if e['W0']>=5.5 else 1),**({'div':e['div']} if e.get('div') else {'div':1} if w.id in DIV and not e['e'] and 'div' not in e else {}),**({'slip':1} if w.id in AUX else {}),
      oneway=1 if w.t.get('oneway')=='yes' or w.cls=='motorway' or w.t.get('junction')=='roundabout' else 0,surface=surface(w,float(np.median(WS[w.id]))),bridge=int(w.bridge),tunnel=int(w.t.get('tunnel') not in(None,'no')),elev=int(e['e']),lit=0,wl=wl,wr=wr,
      a=node(e['N'][0],P[0],Y[0]),b=node(e['N'][1],P[-1],Y[-1]),len=round(e['L'],2),pts=[v for p,y in zip(P,Y) for v in(round(p[0],2),round(y,2),round(p[1],2))]))
import service_nh; SX,_=ax_at(np.append(np.arange(0,AX.length,5.0),AX.length)); service_nh.fix(nodes,edges,dict(x=SX[:,0].round(2),z=SX[:,1].round(2)))   # measured place of the service roads beside the northern slip lanes
import beside_ramps; had=[tuple(e['pts']) for e in edges]; beside_ramps.fix(nodes,edges,service_nh.WAY)                      # side lanes out of the walls of the ramps
for i,e in enumerate(edges):
    if e['osm'] in service_nh.WAY or tuple(e['pts'])!=had[i]: lines[i]=LineString(list(zip(e['pts'][::3],e['pts'][2::3])))
write(OUT,'w',lambda f:json.dump({'nodes':nodes,'edges':edges},f,separators=(',',':'),ensure_ascii=False))
log('roads.json written: edges',len(edges),'nodes',len(nodes),'elevated',sum(e['elev'] for e in edges),'max height',max(n[1] for n in nodes))

# ------------------------------------------------------------------ shared footprint
half=np.array([e['w']/2 for e in edges]); up=np.array([e['elev']==1 and max(e['pts'][1::3])>.35 for e in edges]); poly=shapely.buffer(lines,np.where(up,half+.55,half),quad_segs=4)
def tiles(ps):
    T=STRtree(ps); x0,z0,x1,z1=shapely.total_bounds(ps); out={}; bs={(tx,tz):box(tx*TILE,tz*TILE,tx*TILE+TILE,tz*TILE+TILE) for tx in range(math.floor(x0/TILE),math.floor(x1/TILE)+1) for tz in range(math.floor(z0/TILE),math.floor(z1/TILE)+1)}
    for k,bx in bs.items():
        q=T.query(bx,predicate='intersects')
        if len(q): g=shapely.intersection(shapely.union_all(ps[q]),bx); out.update({k:g} if not g.is_empty else {})
    return out
area=dict(tile=TILE,note='local x,z polygons per 250 m tile (tx,tz). ground = at-grade carriageways, deck = flyover decks and ramps incl. parapets (roads may run below), all = both',ground=tiles(poly[~up]),deck=tiles(poly[up]))
area['all']={k:shapely.union_all([a[k] for a in(area['ground'],area['deck']) if k in a]) for k in set(area['ground'])|set(area['deck'])}
write('data/work/road_area.pkl','wb',lambda f:pickle.dump(area,f)); write('data/work/road_struct.pkl','wb',lambda f:pickle.dump(structs,f))
log('road_area.pkl tiles',len(area['all']),'km2 %.2f'%(sum(p.area for p in area['all'].values())/1e6))

# ------------------------------------------------------------------ what the app needs to build decks, walls and piers: web/data/roadstruct.json
def rnd(v,n=2): return [round(float(x),n) for x in v]
SS=np.append(np.arange(0,AX.length,5.0),AX.length); XY,_=ax_at(SS); HH=np.zeros(len(SS))
for st in STRUCT:
    if st['name'].startswith(('NH-44','Panipat')): HH=np.maximum(HH,smooth_profile([(ax_z(a[0]),a[1],a[2]) for a in sorted(st['pvi'],key=lambda a:-a[0])],SS))
CC=np.array([ax_c(z) for z in XY[:,1]]); fz=np.clip((XY[:,1]-NH['sections'][1]['z'])/(NH['sections'][0]['z']-NH['sections'][1]['z']),0,1); WW=NH['sections'][1]['w']+(NH['sections'][0]['w']-NH['sections'][1]['w'])*fz*fz*(3-2*fz)
jz=[ax_z(z) for z in NH['joints']['z']]; piers=[]
for k in range(len(jz)-1):
    for q in range(NH['joints']['per_unit']): piers.append(jz[k]+(jz[k+1]-jz[k])*q/NH['joints']['per_unit'])
piers.append(jz[-1])                                          # pier k = k-th support from the south abutment, that is how the pillars are numbered in shop addresses
nh=dict(step=5,x=rnd(XY[:,0]),z=rnd(XY[:,1]),y=rnd(HH,3),c=rnd(CC),w=rnd(WW),west=NH['west'],east=NH['east'],joints=rnd(jz),piers=rnd(piers),open=[[round(ax_z(o['z0']),1),round(ax_z(o['z1']),1),round(ax_z(o.get('d0',o['z0'])),1),round(ax_z(o.get('d1',o['z1'])),1),o['kind']] for o in NH['open']],
  bars=dict(w=rnd([ax_z(z) for z in NH['bars']['w']],1),e=rnd([ax_z(z) for z in NH['bars']['e']],1)),fob=[dict(s=round(ax_z(f['z']),1),w=f['w'],roof=f['roof'],a=f['from_'],b=f['to'],deck=f['deck'],stairs=[[q['o'],round(ax_z(q['z0']),1),round(ax_z(q['z1']),1)] for q in f['stairs']]) for f in NH['fob']],gantry=[dict(s=round(ax_z(g['z']),1),a=g['from_'],b=g['to'],h=g['h']) for g in NH['gantry']])
# all other raised roads, edge by edge: open = [from, to] without wall, piers, low = canal or drain bridge
OT2=STRtree(lines); dk={}; robways={i for q in structs for i,_ in q['chain'] if q['kind']=='rob'}
for i,e in enumerate(E):
    w=e['w']; y=np.array(e['Y'],float)
    if w.id in main_ids or w.cls in('steps','footway','path') or y.max()<.35 and not(w.bridge and w.cls!='motorway' and any(water[j][0].intersects(lines[i]) for j in WT.query(lines[i]))): continue     # a low bridge over a canal or drain has parapets too (Jatal Road, SH 14)
    P=np.array(e['P']); D=cum(P); g=lines[i]; X=[]
    for j in OT2.query(g,predicate='crosses'):
        for q in getattr(g.intersection(lines[j]),'geoms',[g.intersection(lines[j])]):
            if q.geom_type!='Point': continue
            a=g.project(q); o=E[j]; yo=float(np.interp(lines[j].project(q),cum(o['P']),o['Y']))
            if np.interp(a,D,y)-yo>2.5:
                u=np.subtract(*np.array(g.interpolate([max(0,a-1),min(D[-1],a+1)]).tolist() and [g.interpolate(min(D[-1],a+1)).coords[0],g.interpolate(max(0,a-1)).coords[0]])); v=np.subtract(o['P'][-1],o['P'][0]); sn=max(.4,abs(u[0]*v[1]-u[1]*v[0])/(np.hypot(*u)*np.hypot(*v)+1e-9)); X.append((a,(o['W']/2+1.8)/sn))
    for j in RT.query(g,predicate='crosses'):
        for q in getattr(g.intersection(rail[j]),'geoms',[g.intersection(rail[j])]):
            if q.geom_type=='Point': X.append((g.project(q),4.6))
    op=[]
    if w.bridge and y.max()<2.2: op=[[0,D[-1]]]
    else:
        ss=np.arange(0,D[-1]+.5,1.0); ys=np.interp(ss,D,y); m=np.zeros(len(ss),bool)
        if w.id in robways or w.st in{q['name'] for q in structs if q['kind']=='rob'}: m|=ys>=5.2
        for a,h in X: m|=abs(ss-a)<h+2.5
        k=np.flatnonzero(np.diff(np.r_[0,m,0])); op=[[float(ss[a]),float(min(D[-1],ss[b-1]))] for a,b in zip(k[::2],k[1::2])]
        op=[[0.0 if a<8 and ys[0]>3 else a,float(D[-1]) if b>D[-1]-8 and ys[-1]>3 else b] for a,b in op]
        op=[o for k_,o in enumerate(op) if k_==0 or o[0]-op[k_-1][1]>6] if len(op)<2 else [list(o) for o in op]
    pr=[]
    for a,b in op:
        if y.max()<2.2: continue
        n=max(1,round((b-a)/24)); c=[a+(b-a)*k/n for k in range(0 if a==0 and e['N'][0]!=E[max(i-1,0)]['N'][1] and False else 1,n)]
        if b>=D[-1]-.1 and any(E[j]['N'][0]==e['N'][1] and max(E[j]['Y'])>5 for j in range(max(0,i-3),min(len(E),i+4)) if j!=i): c.append(b)
        for q in c:
            for _ in range(3):
                for x,h in X:
                    if abs(q-x)<h+.9: q=x+(h+.9)*(1 if q>=x else -1)
            if a+4<q<=b and all(abs(q-r)>6 for r in pr): pr.append(q)
    rb=ROBW.get(w.id,{}); dk[i]=dict(**({'fp':rb['fp'],'med':rb['med']} if rb.get('med') or any(rb.get('fp',[0])) else {}),low=int(y.max()<2.2),open=[rnd(o,1) for o in op],piers=rnd(pr,1))
import piers as pier_rule; pier_rule.clear(edges,dk)                            # no pier in a lane that runs below
write('web/data/roadstruct.json','w',lambda f:json.dump(dict(nh={**nh,'mid':[round(ax_z(z),1) for o in NH['open'] for z in o.get('mid',[])]},decks=dk,slips={str(i):[round(ax_z(z),1) for z in q['aux']] if q['aux'] else [] for i,q in AUX.items()}),f,separators=(',',':')))
log('roadstruct.json: NH-44 stations',len(SS),'piers',len(piers),'other raised edges',len(dk),'with piers',sum(bool(d['piers']) for d in dk.values()))
