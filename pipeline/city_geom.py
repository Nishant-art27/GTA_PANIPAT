"""Vectorised geometry helpers for the building pipeline (numpy + shapely ufuncs). All coordinates are local x (east), z (south) metres."""
import numpy as np,shapely
from shapely import STRtree
def keyhole(p,minhole=1.):
    """a polygon with something standing in its hole: a 10 cm slot from the hole to the outside, so the hole stays free when only the outer ring is kept"""
    e=p.exterior; hs=[shapely.LinearRing(h) for h in p.interiors]; hs=[h for h in hs if shapely.Polygon(h).area>minhole]
    if not hs: return p
    cut=[shapely.Polygon(h) for h in hs]
    for h in hs:
        a,b=shapely.get_coordinates(shapely.shortest_line(h,e)); d=(b-a)/max(np.hypot(*(b-a)),1e-9); cut.append(shapely.LineString([a-.1*d,b+.1*d]).buffer(.05,cap_style='flat'))
    q=shapely.get_parts(shapely.difference(shapely.Polygon(e),shapely.union_all(cut))); return max(q,key=lambda v:v.area)
def largest(g,minarea=0.):
    """polygons/multipolygons/collections -> biggest polygon part, pin holes filled, real holes opened to the outside (None if smaller than minarea)"""
    g=np.asarray(g,object).copy(); t=shapely.get_type_id(g); m=np.where((t!=3)&(t>=0))[0]
    if len(m):
        p,i=shapely.get_parts(g[m],return_index=True); a=shapely.area(p); o=np.lexsort((-a,i)); i2=i[o]; f=np.r_[True,i2[1:]!=i2[:-1]] if len(o) else np.zeros(0,bool); r=np.full(len(m),None,object); r[i2[f]]=p[o][f]; g[m]=r
    t=shapely.get_type_id(g); g[t!=3]=None; ok=t==3
    for k in np.flatnonzero(ok&(shapely.get_num_interior_rings(g)>0)): g[k]=keyhole(g[k])
    g[ok]=shapely.polygons(shapely.get_exterior_ring(g[ok])); a=shapely.area(g); g[~(a>=minarea)]=None; return g
def subtract(g,cut,tree=None,parts=False):
    """g[i] minus every polygon of cut that touches it (loop over the r-th neighbour, so it stays vectorised)"""
    g=np.asarray(g,object).copy(); tree=tree or STRtree(cut); i,j=tree.query(g,predicate='intersects')
    if not len(i): return g
    o=np.argsort(i,kind='stable'); i,j=i[o],j[o]; n=np.bincount(i,minlength=len(g)); st=np.r_[0,np.cumsum(n)]; many=np.flatnonzero(n>12)
    if len(many): g[many]=shapely.difference(g[many],np.array([shapely.union_all(cut[j[st[k]:st[k+1]]]) for k in many],object))
    r=np.arange(len(i))-st[i]; r[n[i]>12]=-1
    for k in range(r.max()+1): m=r==k; g[i[m]]=shapely.difference(g[i[m]],cut[j[m]])
    return g
def rings(g):
    """list of polygons -> xy (V,2), start (n+1) with contract orientation (sum x_i z_j - x_j z_i > 0), closing vertex dropped"""
    e=shapely.get_exterior_ring(g); c,i=shapely.get_coordinates(e,return_index=True); n=np.bincount(i,minlength=len(g)); last=np.cumsum(n)-1; k=np.ones(len(c),bool); k[last]=False; s=np.r_[0,np.cumsum(n-1)]; xy=c[k]; own=np.repeat(np.arange(len(g)),n-1)
    nx=nextv(s); A=np.bincount(own,xy[:,0]*xy[nx,1]-xy[nx,0]*xy[:,1],len(g)); rev=A<0
    if rev.any(): idx=np.arange(len(xy)); m=rev[own]; idx[m]=(s[own]+s[own+1]-1-idx)[m]; xy=xy[idx]
    return xy,s
def nextv(s): n=np.arange(1,s[-1]+1); n[s[1:]-1]=s[:-1]; return n
def owner(s): return np.repeat(np.arange(len(s)-1),np.diff(s))
def tidy(g,tol=.3,minedge=.45):
    """drop collinear points and tiny edges; keeps shape within tol"""
    g=shapely.simplify(g,tol,preserve_topology=True); return g
def square(g,ratio=.86):
    """near-rectangles become true rectangles of the same area around the same centre"""
    a=shapely.area(g); r=shapely.oriented_envelope(g); ra=shapely.area(r); q=a/np.maximum(ra,1e-6); m=(shapely.get_type_id(r)==3)&(q>ratio); out=g.copy(); k=np.sqrt(q[m]); R=r[m]; c=shapely.get_coordinates(shapely.centroid(R)); co,i=shapely.get_coordinates(R,return_index=True); out[m]=shapely.set_coordinates(R.copy(),(co-c[i])*k[i][:,None]+c[i]); return out,m,q
def width(P):
    """short side of the oriented envelope"""
    e=shapely.get_coordinates(shapely.get_exterior_ring(shapely.oriented_envelope(P))).reshape(-1,5,2); return np.hypot(*(e[:,1]-e[:,0]).T).clip(None,np.hypot(*(e[:,2]-e[:,1]).T))
def no_overlap(g,rank,free=None,frac=.5,least=12.):
    """last step: shared ground belongs to the house with the higher rank. A house that loses more than frac of itself or has less than least m2 left goes (None). free: these houses are not touched"""
    g=np.asarray(g,object).copy(); a=shapely.area(g); i,j=STRtree(g).query(g,predicate='intersects'); m=(i!=j)&((rank[i]>rank[j])|((rank[i]==rank[j])&((a[i]>a[j])|((a[i]==a[j])&(i<j))))); m&=True if free is None else ~free[j]; i,j=i[m],j[m]
    I=shapely.area(shapely.intersection(g[i],g[j])); m=I>.3; i,j,I=i[m],j[m],I[m]; lost=np.bincount(j,I,len(g)); dead=lost>frac*a; m=~dead[i]&~dead[j]; i,j=i[m],j[m]
    for u in np.unique(j): g[u]=shapely.difference(g[u],shapely.union_all(g[i[j==u]]))
    u=np.unique(j); q=largest(g[u],least); g[u]=q; bad=np.array([p is None or 4*np.pi*p.area/p.length**2<.15 for p in q],bool); dead[u[bad]]=True; g[dead]=None; return g
def absorb(g,parts,ok=None,minborder=.4):
    """every leftover part joins the polygon it shares the longest border with (only polygons with ok=True may grow)"""
    if not len(parts): return g
    g=np.asarray(g,object).copy(); pb=shapely.buffer(parts,.03,join_style='mitre'); pu=shapely.buffer(parts,.004,join_style='mitre'); i,j=STRtree(g).query(pb,predicate='intersects')
    if ok is not None: m=ok[j]; i,j=i[m],j[m]
    L=shapely.length(shapely.intersection(shapely.boundary(g[j]),pb[i])); m=L>minborder; i,j,L=i[m],j[m],L[m]; o=np.lexsort((-L,i)); i,j=i[o],j[o]; k=np.r_[True,i[1:]!=i[:-1]] if len(i) else np.zeros(0,bool); i,j=i[k],j[k]
    o=np.argsort(j,kind='stable'); i,j=i[o],j[o]; r=np.arange(len(j))-np.r_[0,np.cumsum(np.bincount(j,minlength=len(g)))][j] if len(j) else np.zeros(0,int)
    for t in range((r.max() if len(r) else -1)+1):
        m=r==t; u=shapely.union(g[j[m]],pu[i[m]]); w=shapely.get_type_id(u)==3; e=shapely.polygons(shapely.get_exterior_ring(u[w])); f=np.flatnonzero(w)[shapely.area(e)-shapely.area(u[w])<.25]; g[j[m][f]]=shapely.polygons(shapely.get_exterior_ring(u[f]))
    return g
def grow(g,parts,owner):
    """every part joins the polygon named as its owner, all parts of one owner in one step"""
    g=np.asarray(g,object).copy(); u,k=np.unique(owner,return_inverse=True)
    if not len(u): return g
    q=np.concatenate([g[u],shapely.buffer(parts,.004,join_style='mitre')]); i=np.r_[np.arange(len(u)),k]; o=np.argsort(i,kind='stable'); v=shapely.union_all(shapely.geometrycollections(q[o],indices=i[o]).reshape(-1,1),axis=1,grid_size=.002)
    w=shapely.get_type_id(v)==3; e=shapely.polygons(shapely.get_exterior_ring(v[w])); f=np.flatnonzero(w)[(shapely.area(e)-shapely.area(v[w])<.25)&shapely.is_valid(e)]; g[u[f]]=shapely.polygons(shapely.get_exterior_ring(v[f])); return g
def in_front(g,F,ok,depth=1.35,minborder=.4):
    """cuts every slit at the ends of the walls beside it: a house gets only the piece in front of its own wall, never a thin strip that runs on along its neighbours -> pieces, owner (-1 = in front of no wall)"""
    rest=np.asarray(F,object).copy(); pb=shapely.buffer(rest,.03,join_style='mitre'); i,j=STRtree(g).query(pb,predicate='intersects'); m=ok[j]; i,j=i[m],j[m]; C=shapely.intersection(shapely.boundary(g[j]),pb[i]); L=shapely.length(C); m=L>minborder; i,j,C,L=i[m],j[m],C[m],L[m]; o=np.lexsort((-L,i)); i,j,C=i[o],j[o],C[o]
    r=np.arange(len(i))-np.maximum.accumulate(np.where(np.r_[True,i[1:]!=i[:-1]],np.arange(len(i)),0)) if len(i) else np.zeros(0,int); P,J=[],[]
    def keep(q,own): p,k=shapely.get_parts(q,return_index=True); m=(shapely.get_type_id(p)==3)&(shapely.area(p)>.04); P.append(p[m]); J.append(own[k[m]])
    for t in range((r.max() if len(r) else -1)+1):
        k=np.flatnonzero(r==t); q=shapely.intersection(rest[i[k]],shapely.buffer(C[k],depth,cap_style='flat',join_style='mitre')); k,q=k[shapely.area(q)>.04],q[shapely.area(q)>.04]; rest[i[k]]=shapely.difference(rest[i[k]],q); keep(q,j[k])
    keep(rest,np.full(len(rest),-1)); return np.concatenate(P),np.concatenate(J)
def shave(g,ok,r=.55,least=1.2):
    """takes strips thinner than 2r off an outline, all other corners stay where they are -> outlines, how many were changed"""
    g=np.asarray(g,object).copy(); I=np.flatnonzero(ok); o=shapely.buffer(shapely.buffer(g[I],-r,join_style='mitre',mitre_limit=2),r+.02,join_style='mitre',mitre_limit=2); p,k=shapely.get_parts(shapely.difference(g[I],o),return_index=True); m=(shapely.get_type_id(p)==3)&(shapely.area(p)>least); p,k=p[m],k[m]
    if not len(k): return g,0
    u=np.unique(k); cut=np.array([shapely.union_all(shapely.buffer(p[k==q],.005,join_style='mitre')) for q in u],object); a0=shapely.area(g[I[u]]); q=largest(shapely.simplify(shapely.difference(g[I[u]],cut),.03),8); m=np.array([v is not None and v.area>.6*a for v,a in zip(q,a0)]); g[I[u[m]]]=q[m]; return g,int(m.sum())
def _gaps(job):
    B,b,r=job; P=shapely.from_wkb(B); U=shapely.union_all(P,grid_size=.01); C=shapely.buffer(shapely.buffer(U,r,join_style='mitre',mitre_limit=2),-r,join_style='mitre',mitre_limit=2); F=shapely.get_parts(shapely.difference(C,U,grid_size=.01)); F=F[(shapely.get_type_id(F)==3)&(shapely.area(F)>.04)]
    if not len(F): return []
    c=shapely.get_coordinates(shapely.point_on_surface(F)); return list(shapely.to_wkb(F[(c[:,0]>=b[0])&(c[:,0]<b[2])&(c[:,1]>=b[1])&(c[:,1]<b[3])]))
def close_gaps(g,ok,keepout,r=.6,T=400.,procs=3,cache='data/work/slits.pkl'):
    """outlines from the air leave slits between houses that stand wall to wall: slits narrower than 2r are given to one of the two neighbours, never on a lane"""
    import multiprocessing as mp,hashlib,pickle,os
    try: old=pickle.load(open(cache,'rb'))
    except Exception: old={}
    c=shapely.get_coordinates(shapely.centroid(g)); k=np.floor(c/T).astype(int); T_=STRtree(g); jobs=[]
    for x,z in np.unique(k,axis=0): b=(x*T,z*T,(x+1)*T,(z+1)*T); i=T_.query(shapely.box(b[0]-3,b[1]-3,b[2]+3,b[3]+3)); jobs.append((shapely.to_wkb(g[i]),b,r))
    key=[hashlib.md5(b''.join(sorted(j[0]))+repr(j[1:]).encode()+b'1').hexdigest() for j in jobs]; new={h:old[h] for h in key if h in old}; todo=sorted(((h,j) for h,j in zip(key,jobs) if h not in old),key=lambda q:-len(q[1][0]))
    if todo:
        with mp.get_context('fork').Pool(procs) as pool:
            for (h,_),q in zip(todo,pool.imap(_gaps,[j for _,j in todo],2)): new[h]=q
        pickle.dump(new,open(cache+'.tmp','wb')); os.replace(cache+'.tmp',cache)
    F=[w for h in key for w in new[h]]
    F=shapely.from_wkb(np.array(F,object)) if F else np.zeros(0,object); F=subtract(F,keepout) if len(F) else F; F=shapely.get_parts(F) if len(F) else F; F=F[(shapely.get_type_id(F)==3)&(shapely.area(F)>.04)] if len(F) else F; 
    if not len(F): return g,0
    P,J=in_front(np.asarray(g,object),F,ok); m=J>=0; g=grow(g,P[m],J[m]); p=P[~m]; return absorb(g,p[shapely.area(p)<1.5],ok),len(F)
def angle(g):
    """direction of the long side of the oriented envelope, in degrees modulo 90"""
    c=shapely.get_coordinates(shapely.get_exterior_ring(shapely.oriented_envelope(g))).reshape(-1,5,2); d=c[:,1]-c[:,0]; return np.degrees(np.arctan2(d[:,1],d[:,0]))%90
class Roads:
    def __init__(s,edges,area=None):
        s.e=edges; s.line=np.array([shapely.LineString(np.array(e['pts']).reshape(-1,3)[:,[0,2]]) for e in edges],object); s.w=np.array([e['w'] for e in edges],float); s.cls=np.array([e['cls'] for e in edges]); s.name=np.array([e['name'] for e in edges]); s.ref=np.array([e.get('ref','') for e in edges])
        s.elev=np.array([e.get('elev',0) or e.get('bridge',0) for e in edges],bool); s.len=shapely.length(s.line); s.tree=STRtree(s.line)
        rank=dict(motorway=6,trunk=6,primary=5,secondary=5,tertiary=4,unclassified=3,residential=2,living_street=2,service=1,track=0,footway=0,path=0,steps=0,construction=0); s.rank=np.array([rank.get(c.replace('_link',''),1) for c in s.cls]); s.main=s.rank>=4
        s.buf=shapely.buffer(s.line,s.w/2+.4,quad_segs=3)
        s.area=np.asarray(area,object) if area is not None else s.buf; s.atree=STRtree(s.area)
    def nearest(s,p,maxd):
        """p points -> road index (-1), distance to the centreline, nearest point; ties resolved to the most important road"""
        P=shapely.points(p); i,j=s.tree.query_nearest(P,max_distance=maxd,all_matches=False); R=np.full(len(p),-1); R[i]=j; D=np.full(len(p),np.inf); Q=np.array(p,float).copy(); m=R>=0; L=s.line[R[m]]; q=shapely.line_interpolate_point(L,shapely.line_locate_point(L,P[m])); D[m]=shapely.distance(P[m],q); Q[m]=shapely.get_coordinates(q); return R,D,Q
