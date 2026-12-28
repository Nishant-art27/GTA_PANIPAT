"""What stands between the houses of Vikas Nagar -> web/assets/vikas/scene.json (road frame, metres), read by web/js/world/vikasnagar_place.js.
measured on the picture: position and outline of the open plots, the NFL boundary wall, gateway, quarters, buses, villa compound.   typical design, NOT measured: height and state of plot walls, their gates, what lies inside, parked two-wheelers."""
import os,json,math,random,numpy as np,shapely
from shapely.ops import unary_union,linemerge
from vikas_lanes import WD,length,along
from vikas_houses import Warp,corridors
import vikas_town as TW
from geo import *
from pack import read_pack
import lane_width
N=json.load(open(WD+'lanes.json')); SC=json.load(open(WD+'scene.json')); W=Warp(N); OUT='web/assets/vikas/'; r2=lambda v:round(float(v),2)
wp=lambda P:[(r2(x),r2(z)) for x,z in W(np.array(P,float))]
ZONE={k:unary_union([shapely.Polygon(wp(p)).buffer(0) for p in v]) for k,v in dict(
 rubble=[[(-194,3982),(-68,3968),(-67,4066),(-65,4122),(-133,4124),(-135,4070),(-194,4068)]],
 field=[[(283,3384),(424,3384),(478,3480),(536,3572),(430,3574),(420,3546),(286,3560)],[(-140,4204),(-66,4204),(-64,4300),(6,4300),(6,4440),(-190,4440),(-150,4300)],[(640,3440),(790,3440),(800,3640),(650,3640)],[(-39,3983),(4,3985),(3,4034),(-39,4032)],[(424,3386),(520,3386),(560,3450),(470,3470)],[(740,3640),(860,3640),(860,3750),(780,3760)]],
 yard=[[(104,3756),(133,3756),(133,3808),(104,3808)],[(78,3757),(104,3757),(104,3793),(78,3793)],[(396,3700),(470,3676),(470,3748),(396,3748)],[(436,3385),(466,3385),(466,3419),(436,3419)],[(612,4100),(690,4100),(690,4166),(612,4166)],[(505,4160),(618,4160),(618,4215),(480,4212)]]).items()}
def houses():      # the houses as they really stand now (build_buildings.py cuts them back from the lanes)
    B,_=read_pack('web/data/buildings.pack'); xy=B['xy'].reshape(-1,2).astype(float); s=B['start'].astype(int); o=[]
    for a,b in zip(s[:-1],s[1:]):
        if -520<xy[a,0]<1020 and 2780<xy[a,1]<4470: o.append(shapely.Polygon(xy[a:b]).buffer(0))
    return o
def lane_w(e): w=float(np.median([s['w'] for s in e['sec']])) if e.get('sec') else 3.; return lane_width.widen('residential',w,float(np.median([s['gap'] for s in e['sec']])) if e.get('sec') else 0)[0]
HOUSE=houses(); HT=shapely.STRtree(HOUSE); COR=[c.buffer(.8,join_style='mitre') for c in corridors(N)]; CT=shapely.STRtree(COR); LINES=[shapely.LineString(e['P']) for e in N if length(e['P'])>.5]; LT=shapely.STRtree(LINES); LW=[lane_w(e) for e in N if length(e['P'])>.5]
def built(x,z,r=.05): p=shapely.Point(x,z).buffer(r); return any(HOUSE[i].intersects(p) for i in HT.query(p))
def kerb(x,z):
    p=shapely.Point(x,z); i=int(LT.nearest(p)); return LINES[i].distance(p)-LW[i]/2,i
walls=[];gates=[];props=[];heaps=[]; seen={}      # wall = [ax,az,bx,bz,h,type,seed]
def dup(x,z,dx,dz):
    for a in(-1,0,1):
        for b in(-1,0,1):
            for u,v,p,q in seen.get((int(x//1)+a,int(z//1)+b),()):
                if math.hypot(u-x,v-z)<.8 and abs(p*dx+q*dz)>.85: return True
    return False
def mark(ax,az,bx,bz):
    L=math.hypot(bx-ax,bz-az); dx,dz=(bx-ax)/L,(bz-az)/L
    for k in range(int(L/.6)+1): x,z=ax+dx*min(L,k*.6),az+dz*min(L,k*.6); seen.setdefault((int(x//1),int(z//1)),[]).append((x,z,dx,dz))
def wall(ax,az,bx,bz,h,t,s): walls.append([r2(ax),r2(az),r2(bx),r2(bz),r2(h),t,s]); mark(ax,az,bx,bz)
def plot(P,o,R):
    """walls round one open plot; no wall where a house closes the side, one gate towards the lane"""
    P=shapely.geometry.polygon.orient(P,1.); q=np.array(P.exterior.coords); A=P.area; h=1.05+1.1*R.random()**1.2; TY=([0,1,2,7,8],[.27,.23,.24,.10,.16]); t=R.choices(*TY)[0]; seed=R.randrange(256); runs=[]
    for a,b in zip(q[:-1],q[1:]):
        L=math.hypot(*(b-a))
        if L<1: continue
        d=(b-a)/L; n=np.array([d[1],-d[0]])     # outwards
        m=max(1,int(round(L/.5))); f=[]
        for k in range(m):
            p=a+d*(k+.5)*L/m; f.append(not(built(*(p+n*.35),.2) or built(*(p-n*.1),.2)) and not dup(p[0],p[1],d[0],d[1]))
        k=0
        while k<m:
            if not f[k]: k+=1; continue
            e=k
            while e<m and f[e]: e+=1
            if (e-k)*L/m>=1.2: s0,s1=k*L/m,e*L/m; mid=a+d*(s0+s1)/2; kd,_=kerb(*(mid+n*.3)); runs.append([a+d*s0-n*.13,a+d*s1-n*.13,s1-s0,kd,n,d])
            k=e
    if not runs: return
    street=[r for r in runs if r[3]<3.4]; gi=max(street,key=lambda r:r[2]-2*r[3]) if street else None; first=True
    for r in runs:
        a,b,L,kd,n,d=r; inner=kd>=3.4
        if inner and R.random()<.22: continue
        hh=h*(1 if not inner else .72+.35*R.random()); tt=t if R.random()<.62 else R.choices(*TY)[0]; seed=R.randrange(256) if tt!=t else seed
        if inner and L>5 and R.random()<.3:                                  # a stretch has fallen down or was never built
            u=R.uniform(.15,.6)*L; v=min(L,u+R.uniform(1.2,4)); u>.5 and wall(*a,*(a+d*u),hh,tt,seed); L-v>.5 and wall(*(a+d*v),*b,hh,tt,seed); m=a+d*(u+v)/2; R.random()<.6 and heaps.append(['rubble',r2(m[0]),r2(m[1]),r2(R.random()*6),r2(.5+.4*R.random()),R.randrange(256)]); continue
        if r is gi and first and L>2.2:
            first=False; w=min(L-.7,R.choice([1.1,2.4,2.8,3.2]) if L>4 else 1.05); s=.35+(L-w-.7)*R.choice([0,0,.5,1,R.random()]); kind=R.choices([0,1,2],[.42,.33,.25])[0]     # tin sheet, steel sheet, open gap
            if s>.3: wall(*a,*(a+d*s),hh,tt,seed)
            if L-s-w>.3: wall(*(a+d*(s+w)),*b,hh,tt,seed)
            g=a+d*s; e=a+d*(s+w); gates.append([r2(g[0]),r2(g[1]),r2(e[0]),r2(e[1]),r2(max(hh,1.7)+.1),kind,r2(kd),seed]); mark(*g,*e)
        else: wall(*a,*b,hh,tt,seed)
    # what lies inside
    c=P.buffer(-1.5)
    if c.is_empty: return
    x0,z0,x1,z1=c.bounds; red=o['rgb'][0]-o['rgb'][2]>62
    for _ in range(min(5,int(A/85+R.random()*.9))):
        for _ in range(12):
            x,z=R.uniform(x0,x1),R.uniform(z0,z1)
            if c.contains(shapely.Point(x,z)): break
        else: continue
        k=R.choices(['brick','sand','gravel','rubble','blocks'],[4,3 if red else 1.6,2,5,1])[0]; heaps.append([k,r2(x),r2(z),r2(R.random()*6.28),r2(.7+.7*R.random()),R.randrange(256)])
def rows():
    n=0
    for i,o in enumerate(SC['open']):
        P=shapely.Polygon(o['p']).buffer(0)
        if P.is_empty or P.area<14: continue
        c=P.representative_point(); R=random.Random(int(c.x*10)*73856093^int(c.y*10)*19349663)
        if any(z.contains(c) for k,z in ZONE.items() if k!='rubble'): continue
        hit=[COR[j] for j in CT.query(P) if COR[j].intersects(P)]
        if hit: P=P.difference(unary_union(hit))
        for h in HT.query(P):
            if HOUSE[h].intersects(P): P=P.difference(HOUSE[h])
        P=P.buffer(-.25,join_style='mitre').buffer(.25,join_style='mitre')
        for g in getattr(P,'geoms',[P]):
            if g.geom_type!='Polygon' or g.area<14: continue
            g=g.simplify(.25); (w,l)=sorted(np.hypot(*np.diff(np.array(shapely.oriented_envelope(g).exterior.coords)[:3],axis=0).T))
            if w<2: continue
            if ZONE['rubble'].contains(c): rub(g,R); continue
            if R.random()<.07: continue
            plot(g,o,R); n+=1
    return n
def rub(g,R):
    """the demolished quarter in the south-west: heaps of broken masonry, wall stubs"""
    x0,z0,x1,z1=g.bounds
    for _ in range(int(g.area/26)+1):
        x,z=R.uniform(x0,x1),R.uniform(z0,z1)
        if g.contains(shapely.Point(x,z)): heaps.append(['rubble' if R.random()<.86 else 'brick',r2(x),r2(z),r2(R.random()*6.28),r2(1.1+1.5*R.random()),R.randrange(256)])
    q=np.array(g.exterior.coords)
    for a,b in zip(q[:-1],q[1:]):
        L=math.hypot(*(b-a))
        if L>4 and R.random()<.5: s=R.uniform(0,L-3); d=(b-a)/L; e=min(L,s+R.uniform(1.5,5)); p,q_=a+d*s,a+d*e; (not built(*((p+q_)/2),.4)) and wall(*p,*q_,R.uniform(.3,1.1),6,R.randrange(256))
def poly(P,h,t,closed=False,s=7,gaps=()):
    P=wp(P); P=P+[P[0]] if closed else P
    for a,b in zip(P[:-1],P[1:]): wall(*a,*b,h,t,s)
# parked two-wheelers and small things in front of houses: beside the lane, never on it
def parked():
    """two-wheelers stand along the walls (they may take up to half a metre of the lane, as they do in every gali, but at least 3.2 m stay free), small things only on the strip beside the lane"""
    R=random.Random(4711); occ={}; n=0
    def free(q,r):
        k=(int(q[0]//4),int(q[1]//4))
        for i in(-1,0,1):
            for j in(-1,0,1):
                for a,b,c in occ.get((k[0]+i,k[1]+j),()):
                    if math.hypot(q[0]-a,q[1]-b)<r+c: return False
        return True
    for g in gates:                                  # keep the plot gates clear
        m=((g[0]+g[2])/2,(g[1]+g[3])/2); occ.setdefault((int(m[0]//4),int(m[1]//4)),[]).append((*m,1.6))
    WL=[shapely.LineString([(w[0],w[1]),(w[2],w[3])]) for w in walls]; WT=shapely.STRtree(WL)
    for e in N:
        if e.get('how') not in('image','weak') or not e['sec']: continue
        T=length(e['P']); w=lane_w(e); big=e['osm'] in(259347077,259347271,259347239); t=R.uniform(3,8); vil=float(np.median([s['gap'] for s in e['sec']]))<4.4
        while t<T-3:
            p,nn=along(e['P'],[t]); p,nn=p[0],nn[0]*R.choice([-1,1]); d=np.array([-nn[1],nn[0]]); t+=R.uniform(3.5,8) if big else R.uniform(5,13); room=None
            for o in np.arange(w/2-.2,w/2+3.4,.1):
                q=p+nn*o; pt=shapely.Point(q).buffer(.08)
                if built(*q,.05) or any(WL[j].intersects(pt) for j in WT.query(pt)): room=o; break
            if room is None: continue
            k=R.choices(['scooter','bike','cycle','charpai','chair','cement','pipes','planters','buckets','bricks','sand'],[30,28,8,3,4,3,2,12,4,5,4])[0]; wide=dict(scooter=.74,bike=.8,cycle=.55,charpai=1.0,chair=.55,cement=.75,pipes=.45,planters=.42,buckets=.42,bricks=.9,sand=1.2)[k]; two=k in('scooter','bike','cycle')
            over=wide+.05-(room-w/2)              # how far it reaches into the lane
            if over>(.5 if two and w-over>3.2 else .12):
                if k in('planters','buckets') or R.random()<.5 or vil: continue
                k='planters'; wide=.42; two=False; over=wide-(room-w/2)
                if over>.12: continue
            q=p+nn*(room-wide/2-.05); r=.95 if two else .6
            if not free(q,r) or built(*q,.15): continue
            occ.setdefault((int(q[0]//4),int(q[1]//4)),[]).append((q[0],q[1],r)); th=math.atan2(d[0],d[1])+(math.pi if R.random()<.5 else 0)
            if k in('bricks','sand'): heaps.append(['brick' if k=='bricks' else 'sand',r2(q[0]),r2(q[1]),r2(math.atan2(d[1],d[0])),.55 if k=='bricks' else .55,R.randrange(256)])
            else: props.append([k,r2(q[0]),r2(q[1]),r2(th+R.uniform(-.09,.09) if two else math.atan2(-nn[0],-nn[1])),R.randrange(1000)]); n+=1
    return n
def clear():
    """no wall, gate or heap on a carriageway"""
    A=[l.buffer(w/2+.03,cap_style='flat') for l,w in zip(LINES,LW)]+[shapely.LineString(np.array(e['pts']).reshape(-1,3)[:,[0,2]]).buffer(e['w']/2,cap_style='flat') for e in json.load(open('web/data/roads.json'))['edges'] if e['len']>.5 and -500<e['pts'][0]<1000 and 2800<e['pts'][2]<4450]; T=shapely.STRtree(A); new=[]; cut=0
    for w in walls:
        l=shapely.LineString([(w[0],w[1]),(w[2],w[3])]); hit=[A[j] for j in T.query(l) if A[j].intersects(l)]
        if not hit: new.append(w); continue
        cut+=1; r=l.difference(unary_union(hit))
        for g in getattr(r,'geoms',[r]):
            if g.length>.4: a,b=g.coords[0],g.coords[-1]; new.append([r2(a[0]),r2(a[1]),r2(b[0]),r2(b[1]),*w[4:]])
    walls[:]=new; on=lambda x,z,q: any(A[j].distance(shapely.Point(x,z))<q for j in T.query(shapely.Point(x,z).buffer(q)))
    gates[:]=[g for g in gates if not on((g[0]+g[2])/2,(g[1]+g[3])/2,.05)]; heaps[:]=[h for h in heaps if not on(h[1],h[2],1.05*h[4])]; print(cut,'walls cut free of a carriageway')
def main():
    n=rows(); print(n,'open plots:',len(walls),'wall pieces',round(sum(math.hypot(w[2]-w[0],w[3]-w[1]) for w in walls)),'m,',len(gates),'gates,',len(heaps),'heaps')
    # NFL boundary: west side towards the colony (x -45), south side along the dirt track, east along the highway side of the bungalows
    B=[(-36,2851),(-38.3,2915),(-38.7,2960),(-40.1,3060),(-41.2,3130),(-41.8,3190),(-42.9,3225),(-43.1,3290),(-43.5,3345),(-44.2,3373.6),(-10,3374.2),(60,3374.8),(120,3375.6),(200,3377),(300,3379),(380,3380.6),(424,3381),(428,3386)]; poly(B,2.75,4)
    poly([(468,3383.4),(560,3383.6),(612,3384)],2.6,4); poly([(436,3386),(429,3387),(436,3402),(440,3410)],1.8,3); poly([(464,3418),(466,3386)],1.9,3); poly([(452,3419),(464,3418)],1.9,3)
    poly([(325,3400),(408.2,3401)],2.1,3); poly([(408.2,3401),(388.2,3453)],2.1,3); poly([(380,3459),(325,3458),(325,3400)],2.1,3)      # villa compound
    # school yards: TCM playground, Chotu Ram yard with the buses
    poly([(104.6,3757),(104.8,3782)],1.9,3); poly([(110.6,3807),(110,3773)],1.6,3); poly([(415,3747),(457.4,3746)],1.8,3); poly([(463.4,3697),(459.6,3722),(457.4,3746)],1.9,3)
    clear()
    for w in walls:      # the west entrance of the township (web/js/world/gates.js) is 5.5 m wide between its posts, z 2852.0 to 2858.2
        if abs(w[0]+35.6)<1.2 and abs(w[2]+35.6)<1.2 and w[1]<2852<w[3]<2856: w[3]=2852.0
        if abs(w[0]+35.6)<1.2 and 2854<w[1]<2858.2 and w[3]>2858.2: w[1]=2858.2
    m=parked()
    buses=[[*wp([(x,z)])[0],r2(h),c] for x,z,h,c in [(85.6,3767.4,0,0),(85.6,3770.8,0,0),(85.6,3774.2,0,0),(85.6,3778.2,0,1),(85.4,3781.8,0,0),(85.4,3785,0,0),(85.4,3788.6,0,1)]+[(587,3067.4,-.02,0),(582.6,3063.4,.12,0),(591.93,3062.6,0,0),(599,3065.4,.05,0),(608.83,3068.2,.03,0),(599.6,3069.6,.05,0),(585.4,3072.6,0,0),(594.6,3072.4,.04,0),(576.8,3057,1.5,0)]]
    tw=TW.WATER_TOWER; tx,tz=wp([(tw[0]+8,tw[1]+6)])[0]     # its top leans in the slanted picture (about 30 m high), the foot is further south-east
    pool=wp([(582.4,3267),(592.4,3267),(592.4,3287),(582.4,3287)]); gate=wp([(675,3197)])[0]
    out=dict(note='made by pipeline/vikas_place.py',walls=walls,gates=gates,heaps=heaps,props=props,quarters=[dict(t=q['t'],hi=[v for p in q['hi'] for v in p],lo=[[v for p in r for v in p] for r in q['lo']],yard=[[v for p in r for v in p] for r in q['yard']]) for q in SC['quarters']],buses=buses,tower=[tx,tz,4.3,28],pool=[v for p in pool for v in p],gateway=[*gate,1.40])
    os.makedirs(OUT,exist_ok=True); json.dump(out,open(OUT+'scene.json.tmp','w'),separators=(',',':')); os.replace(OUT+'scene.json.tmp',OUT+'scene.json'); print(m,'parked/standing things;',round(os.path.getsize(OUT+'scene.json')/1e3),'kB')
if __name__=='__main__': main()
