"""Street lamps, electric poles and wires, high-voltage towers and railway -> web/data/lights.pack   (run from the project folder, about a minute)
Run it again whenever roads.json or buildings.pack changes: every position is derived from them.

MEASURED   which streets are lit: an astronaut photo of Panipat taken at 03:48 IST on 10 Sep 2025 (about 9.7 m per pixel, data/raw/nightlight.npz, see its meta),
           plus a one-year median of NASA Black Marble (VIIRS) where thin cloud veiled the photo. High-voltage towers, lines, rails, level crossings: OpenStreetMap.
RULE       where exactly a pole stands, its make, wires, transformers, meter boxes. No open data has these; they follow Indian practice (25-35 m spans).
Arrays: see ARCHITECTURE.md (lights.pack) and the write_pack call at the bottom."""
import json,math,sys,time,collections,os,numpy as np,shapely
from shapely import STRtree
from geo import *
from pack import write_pack,read_pack
import build_lights_net as net
T0=time.time(); TILE=250
def say(*a): print(f'{time.time()-T0:5.1f}s',*a,flush=True)
R=json.load(open('web/data/roads.json')); E=R['edges']
B,_=read_pack('web/data/buildings.pack'); osm=json.load(open('data/raw/osm.json'))['elements']
rng=np.random.default_rng(44)
MAIN={'motorway','trunk','primary','secondary','tertiary','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link'}
MINOR={'residential','living_street','unclassified','service'}
is_nh=lambda e:'NH44' in e['ref'].replace(' ','') and e['cls'] in('motorway','trunk')
# ------------------------------------------------------------------ road surface and buildings as search trees
sg=[]; se=[]
for i,e in enumerate(E):
    p=e['pts']
    for k in range(0,len(p)-3,3): sg.append((p[k],p[k+1],p[k+2],p[k+3],p[k+4],p[k+5],e['w']/2)); se.append(i)
sg=np.array(sg); se=np.array(se); sg_tree=STRtree(shapely.linestrings(np.stack([sg[:,[0,2]],sg[:,[3,5]]],1)))
drv=np.array([E[i]['cls'] not in('footway','path','steps') for i in se]); tun=np.array([E[i]['tunnel']==1 or min(E[i]['pts'][1::3])<-1 for i in se])
def seg_near(P,r):
    """pairs (point, segment) within r: distance to the centre line, road height there"""
    i,j=sg_tree.query(shapely.points(P),predicate='dwithin',distance=r); a=sg[j]; d=a[:,[3,5]]-a[:,[0,2]]; q=P[i]-a[:,[0,2]]; t=np.clip((q*d).sum(1)/np.maximum((d*d).sum(1),1e-9),0,1)
    return i,j,np.hypot(*(q-d*t[:,None]).T),a[:,1]+(a[:,4]-a[:,1])*t
def road_gap(P,y=0.,r=16.):
    """free distance from each point to the nearest carriageway edge on the same level (negative = on the road)"""
    y=np.broadcast_to(y,(len(P),)); i,j,d,ry=seg_near(P,r); ok=drv[j]&(np.abs(ry-y[i])<2.6); g=np.full(len(P),r); np.minimum.at(g,i[ok],(d-sg[j,6])[ok]); return g
def under_deck(P,pad=.8,r=16.,lo=3.):
    """height of a bridge deck above each point (1e9 if open sky)"""
    i,j,d,ry=seg_near(P,r); ok=(ry>lo)&(d<sg[j,6]+pad); g=np.full(len(P),1e9); np.minimum.at(g,i[ok],ry[ok]); return g
nb=len(B['h']); st=B['start'].astype(np.int64); cnt=np.diff(st); xy=B['xy'].reshape(-1,2).astype(np.float64)
own=np.repeat(np.arange(nb),cnt); clo=np.insert(np.arange(len(xy)),st[1:],st[:-1]); poly=shapely.polygons(shapely.linearrings(xy[clo],indices=np.repeat(np.arange(nb),cnt+1))); bad=~shapely.is_valid(poly); poly[bad]=shapely.buffer(poly[bad],0); bt=STRtree(poly); bh=B['h']
def in_house(P,pad=.12,hmin=0.):
    i,j=bt.query(shapely.points(P),predicate='dwithin',distance=pad); o=np.zeros(len(P),bool); o[i[bh[j]>hmin]]=True; return o
# built-up share round every 20 m cell
BX0,BZ0,BW=-7000,-9100,20; bw,bhh=int(14000/BW),int(17100/BW); area=np.zeros((bhh,bw)); c=shapely.get_coordinates(shapely.centroid(poly)); ar=shapely.area(poly)
ci=((c[:,0]-BX0)/BW).astype(int); cj=((c[:,1]-BZ0)/BW).astype(int); ok=(ci>=0)&(cj>=0)&(ci<bw)&(cj<bhh); np.add.at(area,(cj[ok],ci[ok]),np.minimum(ar[ok],BW*BW*2)); area/=BW*BW
def blur(x,s):
    fy=np.fft.fftfreq(x.shape[0])[:,None]; fx=np.fft.rfftfreq(x.shape[1])[None]; return np.fft.irfft2(np.fft.rfft2(x)*np.exp(-2*(math.pi*s)**2*(fx**2+fy**2)),s=x.shape)
built=np.clip(blur(area,2.2),0,1)
def built_at(P): return built[np.clip(((P[:,1]-BZ0)/BW).astype(int),0,bhh-1),np.clip(((P[:,0]-BX0)/BW).astype(int),0,bw-1)]
say('roads',len(E),'segments',len(sg),'buildings',nb)
# ------------------------------------------------------------------ night photo
N=np.load('data/raw/nightlight.npz'); RES=6.; NX0,NZ0=-6800.,-8900.; L=(N['L'].astype(np.float64)-400)/20000; nz,nx=L.shape; WARM=N['warm']/51.-2; SH=N['sharp']/100.
def grid(P,A,k=1.):
    u=np.clip((P[:,0]-NX0)/RES/k-.5,0,A.shape[1]-1.001); v=np.clip((P[:,1]-NZ0)/RES/k-.5,0,A.shape[0]-1.001); i=u.astype(int); j=v.astype(int); f=u-i; g=v-j; return (A[j,i]*(1-f)+A[j,i+1]*f)*(1-g)+(A[j+1,i]*(1-f)+A[j+1,i+1]*f)*g
VM=N['viirs'].astype(float); Vd,Vl,Va=float(N['viirs_d']),float(N['viirs_lon0']),float(N['viirs_lat0'])
def viirs(P):
    u=np.clip((LON0+P[:,0]/M_LON-Vl)/Vd-.5,0,VM.shape[1]-1.001); v=np.clip((Va-(LAT0-P[:,1]/M_LAT))/Vd-.5,0,VM.shape[0]-1.001); i=u.astype(int); j=v.astype(int); f=u-i; g=v-j; return (VM[j,i]*(1-f)+VM[j,i+1]*f)*(1-g)+(VM[j+1,i]*(1-f)+VM[j+1,i+1]*f)*g
veiled=lambda P:(grid(P,SH,8)<.27)&(viirs(P)>9)          # thin cloud south of the city: bright area without sharp detail, the photo cannot tell lamps there
L1=blur(L,1.0); NOISE=json.loads(str(N['meta']))['noise']
# ------------------------------------------------------------------ streets = chains of edges that run on straight through junctions
grp=[None]*len(E)
for i,e in enumerate(E):
    y=max(e['pts'][1::3]); lo=min(e['pts'][1::3])
    if e['tunnel'] or lo<-1 or (e['cls'] not in MAIN and e['cls'] not in MINOR): continue
    grp[i]=('nh' if is_nh(e) else 'main' if e['cls'] in MAIN else 'col',e['oneway'],'up' if (y>2.5 and e['cls'] in MAIN) else 'flat')
at=collections.defaultdict(list)
for i,e in enumerate(E):
    if grp[i]: at[e['a']].append((i,0)); at[e['b']].append((i,1))
def leave(i,end):
    p=E[i]['pts']; n=len(p)//3; a=(p[0],p[2]) if end==0 else (p[-3],p[-1]); acc=0; prev=a
    for k in (range(1,n) if end==0 else range(n-2,-1,-1)):
        q=(p[3*k],p[3*k+2]); acc+=math.dist(prev,q); prev=q
        if acc>8: break
    return math.atan2(prev[1]-a[1],prev[0]-a[0])
join={}
for nd,ls in at.items():
    if len(ls)<2: continue
    c=[]
    for x in range(len(ls)):
        for y in range(x+1,len(ls)):
            (i,ei),(j,ej)=ls[x],ls[y]
            if i==j or grp[i][:2]!=grp[j][:2] or (grp[i][1] and ei==ej): continue
            d=abs(math.pi-abs((leave(i,ei)-leave(j,ej)+math.pi)%(2*math.pi)-math.pi));
            if d<math.radians(38): c.append((d+(.3 if E[i]['name']!=E[j]['name'] else 0),ls[x],ls[y]))
    for d,a,b in sorted(c):
        if a not in join and b not in join: join[a]=b; join[b]=a
chains=[]; seen=set()
for i in range(len(E)):
    if not grp[i] or i in seen: continue
    cur=(i,0); guard=0
    while cur in join and guard<4000:                    # walk back to the start of the street
        j,ej=join[cur]; cur=(j,1-ej); guard+=1
        if j==i: break
    if grp[i][1] and cur[1]==1: cur=(cur[0],0)
    ch=[];
    while cur[0] not in seen:
        seen.add(cur[0]); ch.append(cur); far=(cur[0],1-cur[1])
        if far not in join: break
        cur=join[far]
    chains.append(ch)
class Street:
    def __init__(s,ch):
        P=[];W=[];ids=[]
        for i,end in ch:
            p=np.array(E[i]['pts']).reshape(-1,3); p=p if end==0 else p[::-1]; P.append(p if not P else p[1:]); W+= [E[i]['w']]*(len(p)-1); ids+=[i]*(len(p)-1)
        P=np.concatenate(P); d=np.hypot(np.diff(P[:,0]),np.diff(P[:,2])); k=d>1e-3; s.P=np.concatenate([P[:1],P[1:][k]]); s.w=np.array(W)[k]; s.ids=np.array(ids)[k]; s.d=np.r_[0,np.cumsum(d[k])]; s.L=s.d[-1]; s.g=grp[ch[0][0]]
        c=collections.Counter(); [c.update({E[i]['cls']:E[i]['len']}) for i,_ in ch]; s.cls=c.most_common(1)[0][0]; s.up=s.P[:,1].max()>2.5
    def at(s,t):
        """x,z,y, unit direction, half width, edge id at distances t"""
        t=np.asarray(t,float); k=np.clip(np.searchsorted(s.d,t,side='right')-1,0,len(s.w)-1); f=np.clip((t-s.d[k])/(s.d[k+1]-s.d[k]),0,1)[:,None]; q=s.P[k]*(1-f)+s.P[k+1]*f; v=s.P[k+1]-s.P[k]; v=v[:,[0,2]]/np.hypot(v[:,0],v[:,2])[:,None]
        return q[:,[0,2]],q[:,1],v,s.w[k]/2,s.ids[k]
ST=[Street(c) for c in chains]; ST=[s for s in ST if len(s.w) and s.L>3]
say('streets',len(ST),collections.Counter(s.g[0] for s in ST))
# ------------------------------------------------------------------ rails first: poles must keep off them
osm_nodes={e['id']:e for e in osm if e['type']=='node'}
RAIL=net.railway(osm,to_xz,E,sg,sg_tree); say('rail tracks',len(RAIL['tracks']),'crossings',len(RAIL['cross']))
rail_tree=STRtree([shapely.LineString(t['P'][:,[0,2]]) for t in RAIL['tracks']]); HV=net.power_lines(osm,to_xz); say('hv towers',len(HV['tower']),'spans',len(HV['span']))
hv_tree=STRtree(shapely.points(HV['tower'][:,:2]))
import glob
CLR=[shapely.Polygon([to_xz(b,a) for a,b in q['poly']]).buffer(.6) for f in sorted(glob.glob('pipeline/custom/*.json')) for q in (json.load(open(f)).get('clear') or []) if 'poles' in q.get('what',['poles'])]; clr=shapely.union_all(CLR) if CLR else shapely.Point(1e7,1e7); shapely.prepare(clr)
def off_rail(P,r=4.2): i,j=rail_tree.query(shapely.points(P),predicate='dwithin',distance=r); o=np.ones(len(P),bool); o[i]=False; i,j=hv_tree.query(shapely.points(P),predicate='dwithin',distance=5.5); o[i]=False; o&=~shapely.contains_xy(clr,P[:,0],P[:,1]); return o      # also keeps the zones the landmarks asked for free of poles
# ------------------------------------------------------------------ candidate positions
pole=[]       # dicts: x z y dir type h street s side kind
def heading(v): return math.atan2(v[0],-v[1])        # compass heading of a direction (x,z)
def add(P,y,face,typ,h,sid,t,kind,arm=0.,both=0):
    a=len(pole)
    for q,yy,f,tt in zip(P,np.broadcast_to(y,(len(P),)),face,t): pole.append(dict(x=q[0],z=q[1],y=float(yy),dir=heading(f),type=typ,h=h,sid=sid,s=float(tt),kind=kind,arm=arm))
    return a
# --- 1 dual carriageways: double-arm poles on the median
ow=[k for k,s in enumerate(ST) if s.g[1] and s.g[0]!='col' and s.L>60]
mid=[shapely.LineString(ST[k].P[:,[0,2]]) for k in ow]; mt=STRtree(mid); med=collections.defaultdict(list)       # street id -> [(s,gap centre xy,y,dir)]
def partner(k,t):
    s=ST[k]; P,y,v,hw,_=s.at(t); right=np.stack([-v[:,1],v[:,0]],1); got=np.zeros(len(t)); cy=np.array(y)
    ray=shapely.linestrings(np.stack([P+right*(hw[:,None]*.6),P+right*34],1)); i,j=mt.query(ray,predicate='intersects')
    best=np.full(len(t),1e9)
    for a,b in zip(i,j):
        o=ST[ow[b]]
        if ow[b]==k: continue
        x=shapely.intersection(ray[a],mid[b]); x=x if x.geom_type=='Point' else shapely.centroid(x); q=np.array([x.x,x.y]); so=shapely.line_locate_point(mid[b],x); _,yo,vo,hwo,_=o.at([so])
        if (vo[0]*v[a]).sum()>-.8 or abs(yo[0]-y[a])>1.6: continue
        dist=np.hypot(*(q-P[a]))
        if dist<best[a] and dist>hw[a]+hwo[0]-4: best[a]=dist; got[a]=(dist+hw[a]-hwo[0])/2          # middle of the free strip, not of the centre lines
    return got,P,y,v,right
def rank(k): return (0 if ST[k].g[0]=='nh' else 1,-ST[k].L)
taken=[]
for k in sorted(ow,key=rank):
    s=ST[k]; gap=30.6 if s.g[0]=='nh' else 28.; n=max(1,int(s.L/gap)); t=(np.arange(n)+.5)*s.L/n
    if s.g[0]=='nh':                                       # spacing counted on satellite pictures by the roads module
        t=[]; u=5.
        while u<s.L: t.append(u); z=s.at([u])[0][0,1]; u+=32.5 if 4000<z<4580 else 40. if -3870<z<-3220 or 2230<z<2970 else 30.6
        t=np.array(t or [s.L/2]); n=len(t)
    got,P,y,v,right=partner(k,t); ok=got>0; s.dual=np.interp(np.arange(0,s.L+1,5),t,ok.astype(float)) if n>1 else np.full(2,float(ok[0]))
    if not ok.any(): continue
    Q=P+right*got[:,None]
    ok&=(road_gap(Q,y)>.12)&~in_house(Q,.3)&off_rail(Q)                  # a painted line is no median: no pole there
    if taken:
        tr=STRtree(shapely.points(np.concatenate(taken))); i,_=tr.query(shapely.points(Q),predicate='dwithin',distance=gap*.62); ok[i]=False      # the other carriageway already placed them
    if ok.any(): taken.append(Q[ok]); add(Q[ok],y[ok],right[ok],1,10. if s.g[0]=='nh' else 9.,k,t[ok],'med_nh' if s.g[0]=='nh' else 'med',arm=2.0)
say('median poles',len(pole))
MED=STRtree(shapely.points([(p['x'],p['z']) for p in pole])) if pole else None
# --- 2 single-arm lamps on main roads without a median (and on the outer side of NH-44 service roads and links)
def edge_side(s,t,side,off):
    P,y,v,hw,_=s.at(t); left=np.stack([v[:,1],-v[:,0]],1)*side; return P+left*(hw+off)[:,None],y,-left,v,hw
for k,s in enumerate(ST):
    if s.g[0]=='col' or s.L<45: continue
    gap=30.; n=max(1,round(s.L/gap)); t=(np.arange(n)+.5)*s.L/n; best=None
    for side in ((1,) if s.g[1] else (1,-1)):                    # India drives on the left: the outer side of a one-way carriageway is its left
        Q,y,face,v,hw=edge_side(s,t,side,np.full(n,.75)); ok=np.zeros(n,bool)
        for o in(.75,.3,.12):
            q_,_,_,_,_=edge_side(s,t,side,np.full(n,o)); g_=(road_gap(q_,y)>o-.15)&~in_house(q_,.14)&off_rail(q_)&((y>2.5)|(under_deck(q_)>1e8))&~ok; Q[g_]=q_[g_]; ok|=g_
        if best is None or ok.sum()>best[0].sum(): best=(ok,Q,y,face)
    ok,Q,y,face=best
    if MED is not None:
        i,_=MED.query(shapely.points(Q),predicate='dwithin',distance=13. if s.g[0]!='nh' else 25.); same=np.zeros(n,bool); same[i]=True; ok&=~same            # the median lamps do it
    if ok.any(): add(Q[ok],y[ok],face[ok],0,9. if s.cls in('trunk','motorway','primary') else 8.,k,t[ok],'side',arm=1.8)
nl=len(pole); say('main road lamp candidates',nl)
# --- 3 electric poles along colony streets and main roads
VT=STRtree(shapely.points(xy))
def seams(s,t,side):
    """move each wanted spot to the nearest corner between two houses along the street: that is where poles stand, and never a door"""
    g=shapely.LineString(s.P[:,[0,2]]); w=VT.query(g,predicate='dwithin',distance=s.w.max()/2+1.3)
    if not len(w): return t
    sv=shapely.line_locate_point(g,shapely.points(xy[w])); q,_,v,hw,_=s.at(sv); lat=((xy[w]-q)*np.stack([v[:,1],-v[:,0]],1)).sum(1)*side; sv=np.sort(sv[(lat>hw-.3)&(lat<hw+1.2)&(sv>2)&(sv<s.L-2)])
    if not len(sv): return t
    k=np.clip(np.searchsorted(sv,t),1,len(sv)-1) if len(sv)>1 else np.zeros(len(t),int); a=sv[np.maximum(k-1,0)]; b=sv[k]; n=np.where(np.abs(a-t)<np.abs(b-t),a,b); return np.where(np.abs(n-t)<8.5,n,t)
def place(s,t,side,off,shifts=(0,2.5,-2.5,5,-5,8,-8)):
    """try the wanted spot, then slide along the street until it is free of houses, side streets and rails"""
    n=len(t); done=np.zeros(n,bool); Q=np.zeros((n,2)); Y=np.zeros(n); F=np.zeros((n,2)); TT=np.array(t,float)
    for sh in shifts:
        for o in off:
            w=np.nonzero(~done)[0]
            if not len(w): return done,Q,Y,F,TT
            tt=np.clip(t[w]+sh,.5,s.L-.5); q,y,face,v,hw=edge_side(s,tt,side,np.full(len(w),o)); ok=(road_gap(q,0.)>o-.12)&~in_house(q,.13)&off_rail(q)&(np.abs(y)<1.2)&(under_deck(q,3.4,20.,.7)>1e8); g=w[ok]; done[g]=True; Q[g]=q[ok]; Y[g]=0; F[g]=face[ok]; TT[g]=tt[ok]
    return done,Q,Y,F,TT
runs=[]
for k,s in enumerate(ST):
    if s.up or s.L<34 or (s.g[0]=='nh') or (s.g[1] and s.g[0]!='col' and s.L<150): continue
    P0,_,_,hw0,_=s.at(np.arange(5,s.L,10.) if s.L>10 else [s.L/2]); bd=built_at(P0); dens=bd.mean(); town=dens>.07
    if s.g[0]=='col' and not town and not(s.cls=='unclassified' and s.L>350): continue
    ht=s.g[0]!='col' or hw0.mean()*2>=5.4 or (not town)
    span=(float(rng.uniform(26,31)) if s.g[0]=='col' else 32.) if town else 47.; n=max(2,round((s.L-6)/span)+1); base=np.linspace(3.,s.L-3.,n)
    offs=(.3,.18,.08,-.03) if s.g[0]=='col' else (1.9,1.3,.8,.35,.12)
    side0=1 if rng.random()<.5 else -1; best=None
    for side in ((1,) if (s.g[1] and s.g[0]!='col') else (side0,-side0)):
        r=place(s,np.maximum.accumulate(seams(s,base,side)) if town else base,side,offs)
        if best is None or r[0].sum()>best[0][0].sum()+max(1,.12*n): best=(r,side)
    (ok,Q,Y,F,TT),side=best
    if ok.sum()<1: continue
    kind=('lt' if town else 'rural')+('+ht' if ht else ''); a=add(Q[ok],0.,F[ok],5,(9.2 if ht else 7.1) if town else 8.4,k,TT[ok],kind); runs.append((a,len(pole),k,ht,town))
say('electric poles',len(pole)-nl,'runs',len(runs))
# drop electric poles that crowd another one (streets meeting at a corner share a pole)
X=np.array([(p['x'],p['z']) for p in pole]); el=np.array([p['type']==5 for p in pole]); keep=np.ones(len(pole),bool); tr=STRtree(shapely.points(X)); i,j=tr.query(shapely.points(X),predicate='dwithin',distance=7.); alias={}
for a,b in sorted(zip(i.tolist(),j.tolist())):
    if a<b and el[a] and el[b] and keep[a] and keep[b]:
        a1,b1=(b,a) if ('ht' in pole[b]['kind'] and 'ht' not in pole[a]['kind']) else (a,b); keep[b1]=False; alias[b1]=a1
def root(a):
    while a in alias: a=alias[a]
    return a
say('corner poles shared',len(alias))
# ------------------------------------------------------------------ how much light comes from each candidate: positive least squares (Richardson-Lucy) on the photo
PSF=12.6/RES; cand=np.nonzero(keep)[0]; C=X[cand]; gx,gz=np.meshgrid(np.arange(NX0+9,NX0+nx*RES-9,15.),np.arange(NZ0+9,NZ0+nz*RES-9,15.)); G=np.stack([gx.ravel(),gz.ravel()],1)
G=G[(grid(G,L1)>.018)]; far=STRtree(shapely.points(C)); i,_=far.query(shapely.points(G),predicate='dwithin',distance=11.); fr=np.ones(len(G),bool); fr[i]=False; G=G[fr]; S=np.concatenate([C,G]); say('sources: poles',len(C),'other',len(G))
u=(S[:,0]-NX0)/RES-.5; v=(S[:,1]-NZ0)/RES-.5; inside=(u>1)&(v>1)&(u<nx-2)&(v<nz-2); u=np.clip(u,1,nx-2.01); v=np.clip(v,1,nz-2.01); iu=u.astype(int); iv=v.astype(int); fu=u-iu; fv=v-iv; idx=[(iv*nx+iu,(1-fu)*(1-fv)),(iv*nx+iu+1,fu*(1-fv)),((iv+1)*nx+iu,(1-fu)*fv),((iv+1)*nx+iu+1,fu*fv)]
def spread(f): m=np.zeros(nx*nz); [np.add.at(m,k,f*w*inside) for k,w in idx]; return m.reshape(nz,nx)
def gather(A): A=A.ravel(); return sum(A[k]*w for k,w in idx)
fy=np.fft.fftfreq(nz)[:,None]; fx=np.fft.rfftfreq(nx)[None]; GK=np.exp(-2*(math.pi*PSF)**2*(fx**2+fy**2)).astype(np.float32); conv=lambda m:np.fft.irfft2(np.fft.rfft2(m.astype(np.float32))*GK,s=m.shape)
D=np.maximum(blur(L,.5),0); low=blur(np.minimum(D,blur(D,9)),9); haze=np.clip(low*.45,.004,.05)                # glow of dust and haze: does not belong to any lamp
f=np.maximum(gather(conv(D)),1e-3)*.5; one=np.maximum(gather(conv(np.ones((nz,nx)))),1e-3)
for it in range(22): f*=gather(conv(D/(np.maximum(conv(spread(f)),0)+haze)))/one
flux=np.zeros(len(pole)); flux[cand]=f[:len(C)]*RES*RES; say('light solved; flux of electric poles p25/50/75/95',np.percentile(flux[cand][el[cand]],[25,50,75,95]).round(1))
warm=grid(X,blur(WARM*np.minimum(L1,.3),1.5)/np.maximum(blur(np.minimum(L1,.3),1.5),.004)); veil=veiled(X); vi=viirs(X); bdp=built_at(X)
# ------------------------------------------------------------------ decide
LED=33.                                                 # flux of one ordinary 45 W gali LED in the photo, from isolated village lamps
lum=np.zeros(len(pole)); see=np.zeros(len(pole),np.uint8); lit_street=collections.defaultdict(float)
by=collections.defaultdict(list)
for i,p in enumerate(pole):
    if keep[i]: by[(p['sid'],p['type']==5)].append(i)
for (sid,elec),ids in by.items():
    ids.sort(key=lambda i:pole[i]['s']); q=np.array(ids); fl=flux[q]
    if elec: continue
    k=np.convolve(np.pad(fl,2,mode='edge'),np.ones(5)/5,'valid'); amb=grid(X[q],L1); nh=pole[ids[0]]['kind']=='med_nh'; need=95. if nh else 52.
    on=(k>need)&(amb>.07); on=np.where(veil[q],vi[q]>(17. if nh else 24.),on)
    for a in range(1,len(on)-1):                         # no single-pole islands, no single-pole holes
        if on[a-1]==on[a+1]!=on[a]: on[a]=on[a-1]
    lum[q]=np.where(on,np.clip(k/(330. if nh else 150.),.62,1.35),0); dead=on&(fl<.16*k)&~veil[q]&(rng.random(len(q))<.6); lum[q[dead]]=0; see[q]=np.where(veil[q],2,1); keep[q[~on]]=False
    if nh:                                              # on the viaduct and the flyovers of NH-44 the poles were counted on satellite pictures: they stand there even where the lamps are off
        zz=X[q,1]; keep[q[~on&(((zz>-2053)&(zz<1493))|((zz>4000)&(zz<4580))|((zz>-3870)&(zz<-3220))|((zz>2230)&(zz<2970)))]]=True
e_ids=np.nonzero(keep&el)[0]; fl=flux[e_ids]; r=rng.random(len(pole)); rate=float(np.mean(fl[bdp[e_ids]>.2]>.42*LED)); say('share of colony poles with a lamp (photo)',round(rate,3))
on=(fl>.42*LED); v_=veil[e_ids]; on=np.where(v_,(r[e_ids]<rate*np.clip(bdp[e_ids]/.3,0,1.1))&(vi[e_ids]>8),on)
main_e=np.array([pole[i]['kind'].endswith('ht') and ST[pole[i]['sid']].g[0]!='col' for i in e_ids])
LT=STRtree(shapely.points(X[np.nonzero(keep&~el&(lum>0))[0]])); i,_=LT.query(shapely.points(X[e_ids]),predicate='dwithin',distance=17.); near=np.zeros(len(e_ids),bool); near[i]=True; on&=~near     # a real street lamp next to it already makes that light
lum[e_ids]=np.where(on,np.where(v_,rng.uniform(.6,1.1,len(e_ids)),np.clip(fl/LED,.55,1.5)),0); see[e_ids]=np.where(v_,2,1)
typ=np.array([p['type'] for p in pole]); typ[e_ids[on]]=2
say('gali lamps',int(on.sum()),'electric poles without lamp',int((~on).sum()),'main lamps',int((lum[~el]>0).sum()))
# --- mapped lamps, high masts, park lamps
extra=[]
for e in osm:
    if e['type']=='node' and e.get('tags',{}).get('highway')=='street_lamp': x,z=to_xz(e['lat'],e['lon']); extra.append(dict(x=x,z=z,y=0,dir=0,type=0,h=8,lum=1.,src=1,see=1,warm=0))
deg=collections.defaultdict(list)
for i,e in enumerate(E):
    if grp[i] and grp[i][0]!='col': deg[e['a']].append(i); deg[e['b']].append(i)
Jn=[n for n,l in deg.items() if len(l)>=3]; JP=np.array([(R['nodes'][n][0],R['nodes'][n][2]) for n in Jn]) if Jn else np.zeros((0,2)); mast=[]
if len(JP):
    yy=np.array([R['nodes'][n][1] for n in Jn]); br=grid(JP,blur(L,3)); wsum=np.array([sum(E[i]['w'] for i in deg[n]) for n in Jn])
    for a in np.argsort(-br*np.minimum(wsum,40)):
        if br[a]<.2 or wsum[a]<24 or yy[a]>2 or len(mast)>=26: continue
        if any(math.dist(JP[a],m)<420 for m in mast): continue
        ang=np.arange(0,2*math.pi,math.pi/18); best=None
        for rad in (0,8,12,16,20,25,30,36):
            Q=JP[a]+np.stack([np.cos(ang),np.sin(ang)],1)*rad; g=road_gap(Q,0.,18.); ok=(g>1.1)&~in_house(Q,1.)&off_rail(Q,7)&(under_deck(Q,3.)>1e8)
            if ok.any(): w=np.nonzero(ok)[0][np.argmax(g[ok])]; best=Q[w]; break
        if best is not None: mast.append(tuple(best)); extra.append(dict(x=best[0],z=best[1],y=0,dir=0,type=3,h=20.,lum=float(np.clip(br[a]/.4,.7,1.3)),src=0,see=1,warm=0))
say('high masts',len(mast)); npk=0
for e in osm:
    t=e.get('tags',{})
    if e['type']!='way' or t.get('leisure') not in('park','garden') or 'geometry' not in e: continue
    g=shapely.Polygon([to_xz(q['lat'],q['lon']) for q in e['geometry']]) if len(e['geometry'])>3 else None
    if g is None or not g.is_valid or g.area<500: continue
    ins=g.buffer(-2.5); ins=max(getattr(ins,'geoms',[ins]),key=lambda q:q.area)
    if ins.is_empty: continue
    c=np.array(ins.centroid.coords[0]); ringL=ins.exterior.length; n=max(3,round(ringL/24)); Q=np.array([ins.exterior.interpolate((a+.5)/n,normalized=True).coords[0] for a in range(n)]); b=grid(Q,L1)
    if np.median(b)<.05: continue
    ok=(road_gap(Q,0.)>.8)&~in_house(Q,.5)&(rng.random(n)<.85)
    for q,o in zip(Q,ok):
        if o: npk+=1; extra.append(dict(x=q[0],z=q[1],y=0,dir=heading(c-q),type=4,h=4.2,lum=float(rng.uniform(.6,.95)) if rng.random()<.88 else 0.,src=0,see=1,warm=.35 if rng.random()<.3 else 0))
say('park lamps',npk)
# ------------------------------------------------------------------ assemble, sorted by tile
keep&=~np.isin(np.arange(len(X)),np.unique(bt.query(shapely.points(X),predicate='within')[0]))
rec=[]
for i in np.nonzero(keep)[0]: p=pole[i]; rec.append((p['x'],p['z'],p['y'],p['dir'],int(typ[i]),float(p['h']),float(lum[i]),0,int(see[i]),float(warm[i]),p['kind'],i))
for e in extra: rec.append((e['x'],e['z'],e['y'],e['dir'],e['type'],e['h'],e['lum'],e['src'],e['see'],e['warm'],'x',-1))
tl=lambda q:(math.floor(q[0]/TILE),math.floor(q[1]/TILE)); rec.sort(key=tl); newid={q[11]:n for n,q in enumerate(rec) if q[11]>=0}; tiles=[]
for n,q in enumerate(rec):
    if not tiles or tuple(tiles[-1][:2])!=tl(q): tiles.append([*tl(q),n,0])
    tiles[-1][3]+=1
# colour of the light: from the red/blue ratio in the photo. cct code: 0 old sodium orange, 1 warm white, 2 neutral, 3 cool white
cc=np.array([(0 if q[9]>.62 else 1 if q[9]>.34 else 2 if q[9]>.02 else 3) for q in rec],np.uint8); rr=rng.random(len(rec))
cc=np.where((cc==2)&(rr<.35),3,cc); cc=np.where((np.array([q[4] for q in rec])==2)&(cc==3)&(rr>.93),0,cc)             # a few forgotten sodium lamps between the LEDs
# ------------------------------------------------------------------ wires, boxes, transformers, service lines
TAIL={}; W=net.wires(rec,runs,pole,keep,root,newid,ST,poly,bt,bh,road_gap,in_house,off_rail,rng,np.array([(p['x'],p['z']) for p in json.load(open('web/data/places.json')) if p.get('b',-1)>=0]),TAIL,rail_tree); say(TAIL); say('spans',len(W['sa']),'transformers',int(((W['fit']&32)>0).sum()),'service lines',len(W['dp']))
arr=dict(x=np.array([q[0] for q in rec],np.float32),y=np.array([q[2] for q in rec],np.float32),z=np.array([q[1] for q in rec],np.float32),dir=np.array([q[3] for q in rec],np.float32),lum=np.array([q[6] for q in rec],np.float32),
 type=np.array([q[4] for q in rec],np.uint8),src=np.array([q[7] for q in rec],np.uint8),tiles=np.array(tiles,np.int32),
 h=np.array([q[5] for q in rec],np.float32),cct=cc.astype(np.uint8),seen=np.array([q[8] for q in rec],np.uint8),**W,**net.pack_hv(HV),**net.pack_rail(RAIL,rng))
# ------------------------------------------------------------------ share of road length that is lit, by class
XY=np.stack([arr['x'],arr['z']],1); lt=STRtree(shapely.points(XY[arr['lum']>0])); tot=collections.Counter(); lit=collections.Counter()
for i,e in enumerate(E):
    if e['cls'] in('footway','path','steps','construction'): continue
    p=np.array(e['pts']).reshape(-1,3); n=max(1,int(e['len']/12)); g=shapely.LineString(p[:,[0,2]]); q=shapely.line_interpolate_point(g,(np.arange(n)+.5)/n,normalized=True); h=np.zeros(n,bool); a,_=lt.query(q,predicate='dwithin',distance=22.); h[a]=True; tot[e['cls']]+=e['len']; lit[e['cls']]+=e['len']*h.mean()
stat={k:[round(lit[k]/1000,1),round(tot[k]/1000,1)] for k in tot}; say('lit km / all km',stat,'=',round(100*sum(lit.values())/sum(tot.values()),1),'%')
T=arr['type']; count={n:int(((T==k)&(arr['lum']>0)).sum()) for k,n in enumerate(['highway_single','median_double','gali','high_mast','park','none'])}
meta=dict(version=1,count=len(rec),tile=TILE,lamps=count,dead=int(((arr['lum']==0)&(T!=5)).sum()),electric=int(((T==5)|(T==2)).sum()),lit_km=stat,
 types=['highway single arm','median double arm','gali LED on electric pole','high mast','park','electric pole, no lamp'],cct=['old sodium 2000 K','warm white 3000 K','neutral 4300 K','cool white 5700 K'],
 seen='1 = lit or dark decided by the ISS night photo of 10 Sep 2025, 2 = photo veiled by cloud there, decided by VIIRS night light + density',night=json.loads(str(N['meta'])),rail=RAIL['meta'],hv=HV['meta'])
import os
from lights_clear import clear,gates
arr=clear(arr)
import lights_nh; arr=gates(lights_nh.fix(arr)); T=arr['type']; meta.update(count=len(T),dead=int(((arr['lum']==0)&(T!=5)).sum()),electric=int(((T==5)|(T==2)).sum())); meta['lamps'].update({n:int(((T==k)&(arr['lum']>0)).sum()) for k,n in enumerate(['highway_single','median_double'])})   # NH-44: posts where the satellite picture shows them
write_pack('web/data/lights.pack.tmp',arr,meta); os.replace('web/data/lights.pack.tmp','web/data/lights.pack'); say('wrote',os.path.getsize('web/data/lights.pack')//1024,'KB',meta['lamps'],'dead',meta['dead'],'electric',meta['electric'])
