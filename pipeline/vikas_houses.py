"""Traced plots (picture frame) + corrections by eye + hand-traced schools, temples, quarters -> data/work/vikas/houses.json (lon/lat, road frame) and web/assets/vikas/plots.json (walls round open plots, for the app).
Positions: outlines are warped back from the picture onto the OSM road lines with the shifts found by vikas_lanes.fit(), then cut free of the road surface."""
import os,json,math,numpy as np,shapely
from shapely.ops import unary_union
from scipy.spatial import cKDTree
from vikas_lanes import WD,length,along
from geo import *
FIX=[]; HAND=[]
if os.path.exists('pipeline/vikas_fix.py'): from vikas_fix import FIX,HAND
import vikas_town as TW
def ll(p): la,lo=to_ll(float(p[0]),float(p[1])); return [round(lo,7),round(la,7)]
class Warp:
    """picture -> road frame: shift of the nearest lanes, weighted by distance"""
    def __init__(s,N):
        Q=[];D=[]
        for e in N:
            q,p=np.array(e['Q'],float),np.array(e['P'],float); T=length(q)
            if T<1: continue
            n=max(2,int(T/4)+1); t=np.linspace(0,1,n); a=along(q,t*T)[0]; b=along(p,t*length(p))[0]; Q.append(a); D.append(b-a)
        s.Q=np.concatenate(Q); s.D=np.concatenate(D); s.t=cKDTree(s.Q)
    def __call__(s,P):
        P=np.atleast_2d(np.array(P,float)); d,i=s.t.query(P,k=28); w=1/(d+3)**2; return P+(s.D[i]*w[...,None]).sum(1)/w.sum(1)[:,None]
def corridors(N,wall=True):
    """space no house may enter: up to the building line in the measured lanes, the carriageway + 0.3 m elsewhere"""
    out=[]
    for e in N:
        if e['cls'] in('trunk','motorway'): w=11
        elif e.get('sec'): w=float(np.median([s['gap'] if wall and s['gap'] and e['how']!='eye' else s['w']+.6 for s in e['sec']]))
        else: w=3
        if e['len']>.3: out.append(shapely.LineString(e['P']).buffer(w/2,cap_style='flat'))
    return out
def align(g,L,T,H):
    """a house that stands 0.15-1.6 m behind the building line of its lane is brought forward to it: rows of houses in the colony have one straight front (L = lanes, H = half width)"""
    r=np.array(shapely.geometry.polygon.orient(g,1.).exterior.coords)[:-1]; n=len(r)
    if n>8: return g
    for k in range(n):
        a,b=r[k],r[(k+1)%n]; d=b-a; l=math.hypot(*d)
        if l<2.4: continue
        d/=l; nn=np.array([d[1],-d[0]]); m=(a+b)/2; ray=shapely.LineString([m,m+nn*7]); best=None
        for j in T.query(ray):
            x=ray.intersection(L[j])
            if x.is_empty: continue
            q=np.array(x.representative_point().coords[0]); t=math.hypot(*(q-m)); s=L[j].project(shapely.Point(q)); u=np.array(L[j].interpolate(min(s+1,L[j].length)).coords[0])-np.array(L[j].interpolate(max(0,s-1)).coords[0]); u/=max(math.hypot(*u),1e-6)
            if abs(u@d)>.97 and (best is None or t<best[0]): best=(t,H[j])
        if best and best[1]+.12<best[0]<best[1]+1.6: mv=nn*(best[0]-best[1]); r[k]=a+mv; r[(k+1)%n]=b+mv
    q=shapely.Polygon(r); return q if q.is_valid and q.area<1.6*g.area+12 else g
def biggest(g): return max((k for k in getattr(g,'geoms',[g]) if k.geom_type=='Polygon'),key=lambda k:k.area,default=None)
def tint(rgb,med,roof):
    """albedo of a roof from the picture: the average roof of the colony counts as weathered concrete (0.30 linear). Roofs near the average get no colour of their own, the renderer then uses its concrete textures; darker, lighter and coloured ones keep the difference.
    The renderer multiplies the value with plain plaster (0.70 linear), therefore the division."""
    r=(np.array(rgb,float)/255)**2.2/(np.array(med,float)/255)**2.2; Y=float(r@[.21,.72,.07]); ch=float(np.ptp(r))/max(Y,.1)
    if roof==0 and .74<Y<1.24 and ch<.24: return None
    c=np.clip(.29*r,.07,.40 if roof!=6 else .50)/.70; return '#%02x%02x%02x'%tuple(int(round(255*v**(1/2.2))) for v in c)
def main():
    N=json.load(open(WD+'lanes.json')); C=json.load(open(WD+'plots.json')); W=Warp(N); cor=corridors(N); CT=shapely.STRtree(cor); med=np.median([c['rgb'] for c in C if c['k']=='B' and c['A']>30],0)
    G=[shapely.Polygon(c['p']) for c in C]; T=shapely.STRtree(G); at=lambda x,z:[int(i) for i in T.query(shapely.Point(x,z),predicate='within')]; drop=set(); nfix=0
    for f in FIX:                                                       # corrections by eye: (what, x, z[, floors])
        for i in at(f[1],f[2]):
            nfix+=1; c=C[i]
            if f[0]=='B': c['k']='B'; c['fl']=f[3] if len(f)>3 else 1
            elif f[0] in('O','G'): c['k']=f[0]
            elif f[0]=='F': c['fl']=f[3]
            elif f[0]=='X': drop.add(i)
    hand=[]
    for h in HAND:                                                      # hand-traced buildings replace what they cover
        p=shapely.Polygon(h['p']).buffer(0); hand.append((h,p))
        for i in T.query(p):
            if G[i].intersection(p).area>(.3*G[i].area if C[i]['k']=='B' else .9*G[i].area): drop.add(int(i))
    HU=unary_union([p for h,p in hand]) if hand else shapely.Point(1e6,1e6); main_=unary_union([shapely.LineString(e['Q']) for e in N if e['osm'] in(259347077,259347271)]); out=[]; op=[]
    for i,c in enumerate(C):
        if i in drop or c['k']=='street': continue
        g=G[i].difference(HU) if G[i].intersects(HU) else G[i]; g=biggest(g)
        if g is None or g.area<7: continue
        if c['k']!='B': op.append((g,c)); continue
        (u,v)=np.ptp(np.array(shapely.minimum_rotated_rectangle(g).exterior.coords),axis=0)
        if g.area<9 and c['hm']<3: continue
        fl=c.get('fl') or int(np.clip(round((1.15*c['hm']+.3-1.3)/3.2),1,5)); L_,a_,b_=c['L'],c['a'],c['b']; roof=1 if b_<7 and a_<-3 and L_>38 and c['sh']<.5 else 4 if a_<-7.5 and L_>45 and c['gr']<.5 else 3 if a_>3 and b_>15 and c['cells']<3 else 6 if L_>84 else 0      # the picture has a warm cast: plain concrete sits at a -2, b 12
        kind='row' if g.distance(main_)<7.5 and g.area>20 else 'shed' if g.area<16 and fl==1 else 'house'; h=fl*3.15+.35
        if roof in(1,4) and g.area>90: kind,h,fl='shed' if g.area<140 else 'factory',max(4.2,min(8,1.15*c['hm']+.3)),1
        out.append(dict(g=g,h=round(h,2),floors=fl,kind=kind,roof=roof,**({'roofTint':q} if (q:=tint(c['rgb'],med,roof)) else {})))
    for h,p in hand: out.append(dict(g=p,**{k:v for k,v in h.items() if k!='p'}))
    rem=json.load(open(WD+'blocks_area.json')) if os.path.exists(WD+'blocks_area.json') else None
    # warp, cut free of the roads
    R=[];cut=0; LL=[shapely.LineString(e['P']) for e in N if e.get('how') in('image','weak')]; LH=[float(np.median([q['gap'] for q in e['sec']]))/2 for e in N if e.get('how') in('image','weak')]; LT=shapely.STRtree(LL)
    for o in out:
        g=shapely.Polygon(W(np.array(o['g'].exterior.coords)[:-1])).buffer(0); g=align(g,LL,LT,LH) if g.geom_type=='Polygon' and not o.get('name') else g; hit=[cor[j] for j in CT.query(g) if cor[j].intersects(g)]
        if hit and not o.get('over'):
            q=biggest(g.difference(unary_union(hit)))
            if q is None or q.area<.45*g.area or q.area<7: cut+=1; continue
            g=q
        g=biggest(shapely.simplify(g,.12).buffer(0)); 
        if g is None or g.area<6: continue
        r=np.array(g.exterior.coords)[:-1]; R.append(dict(poly=[ll(p) for p in r],**{k:v for k,v in o.items() if k not in('g','over')}))
    # township: ordinary buildings + the repeated quarters (drawn by vikasnagar_place.js, here only their outline for collision and map)
    near=lambda p: W(np.array(p,float))
    for b in TW.TOWN: R.append(dict(poly=[ll(p) for p in near(b['p'])],**{k:v for k,v in b.items() if k!='p'}))
    QT=[]
    for q in TW.QUARTERS:
        c=near(np.mean(q['hi'],axis=0))[0]-np.mean(q['hi'],axis=0); mv=lambda r:[[round(float(x+c[0]),2),round(float(z+c[1]),2)] for x,z in r]      # a quarter moves as one piece, it keeps its right angles
        QT.append(dict(t=q['t'],hi=mv(q['hi']),lo=[mv(r) for r in q['lo']],yard=[mv(r) for r in q['yard']])); R.append(dict(poly=[ll(p) for p in QT[-1]['hi']],h=6.6,floors=2,kind='custom',custom=True,roof=0,tint='#e9dfc6'))
        for r in QT[-1]['lo']: R.append(dict(poly=[ll(p) for p in r],h=3.4,floors=1,kind='custom',custom=True,roof=0,tint='#e9dfc6'))
    area=[[ll(p) for p in W(np.array(a))] for a in (rem or [])+[TW.AREA]]
    json.dump(dict(quarters=QT,open=[dict(k=c['k'],A=round(g.area),rgb=c['rgb'],sh=c['sh'],p=[[round(float(v),2) for v in q] for q in W(np.array(g.exterior.coords)[:-1])]) for g,c in op],houses=[[[round(float(v),2) for v in to_xz(la,lo)] for lo,la in b['poly']] for b in R]),open(WD+'scene.json','w'))
    json.dump(dict(remove=area,vacant=[],buildings=R),open(WD+'houses.json.tmp','w')); os.replace(WD+'houses.json.tmp',WD+'houses.json'); import collections
    print(len(R),'buildings (',len(hand)+len(TW.TOWN)+len(TW.QUARTERS),'by hand,',nfix,'corrections,',cut,'lost to roads)',collections.Counter(o['kind'] for o in R),'floors',collections.Counter(o['floors'] for o in R),'roofs',collections.Counter(o['roof'] for o in R),'own roof colour',sum('roofTint' in o for o in R)); return op,W,N,C
if __name__=='__main__': main()
