"""Last step of build_lights.py: nothing with a foot on the ground may stand in a carriageway. Moves poles and high-voltage towers sideways, wires follow because they refer to them by index.
The towers' mapped positions are right to a few metres; one drawn in the road is moved to the verge (at most 14 m)."""
import json,os,numpy as np,shapely
from shapely import STRtree
from pack import read_pack
def clear(arr,roads='web/data/roads.json'):
    E=[e for e in json.load(open(roads))['edges'] if e['cls'] not in('footway','path','steps')]; L=np.array([shapely.LineString(list(zip(e['pts'][0::3],e['pts'][2::3]))) for e in E]); T=STRtree(L); w=np.array([e['w']/2 for e in E])
    def edge_y(k,p):
        q=np.array(E[k]['pts']).reshape(-1,3); return q[np.argmin(np.hypot(q[:,0]-p.x,q[:,2]-p.y)),1]
    def push(x,z,y,room,cap):
        x0,z0=x,z
        for _ in range(12):
            p=shapely.Point(x,z); worst=None
            for k in T.query(p,predicate='dwithin',distance=16):
                need=w[k]+room-shapely.distance(p,L[k])
                if need>0.02 and (y is None or abs(edge_y(k,p)-y)<2.5) and (worst is None or need>worst[0]): worst=(need,k)
            if worst is None: break
            q=shapely.line_interpolate_point(L[worst[1]],shapely.line_locate_point(L[worst[1]],p)); dx,dz=x-q.x,z-q.y; d=np.hypot(dx,dz)
            if d<.05:
                a,b=[shapely.line_interpolate_point(L[worst[1]],max(0,shapely.line_locate_point(L[worst[1]],p)+s)) for s in(-1,1)]; dx,dz=-(b.y-a.y),b.x-a.x; d=np.hypot(dx,dz) or 1
            x+=dx/d*(worst[0]+.03); z+=dz/d*(worst[0]+.03)
        else: return None
        return (x,z) if np.hypot(x-x0,z-z0)<=cap else None
    def search(x,z,foot=3.6,start=4.,stop=32.1,step=1.5):
        "no way out sideways: the nearest free spot on rings up to 32 m, off roads and houses"
        B,_=read_pack('web/data/buildings.pack'); q=B['xy'].reshape(-1,2); st=B['start']; f=q[st[:-1]]; near=[shapely.Polygon(q[st[i]:st[i+1]]) for i in np.where(np.hypot(f[:,0]-x,f[:,1]-z)<90)[0]]; HT=STRtree(near) if near else None
        for d in np.arange(start,stop,step):
            for t in np.linspace(0,2*np.pi,36,endpoint=False):
                p=shapely.Point(x+d*np.cos(t),z+d*np.sin(t)); a=T.query(p,predicate='dwithin',distance=16)
                if all(shapely.distance(p,L[k])>=w[k]+foot for k in a) and (HT is None or not len(HT.query(p,predicate='dwithin',distance=foot+min(.4,foot)))): return p.x,p.y
        return None
    _B,_=read_pack('web/data/buildings.pack'); _q=_B['xy'].reshape(-1,2); _s=_B['start']; _s=_s.astype(int); _n=np.diff(_s); _H=shapely.polygons(shapely.linearrings(_q[np.concatenate([np.r_[np.arange(a,b),a] for a,b in zip(_s[:-1],_s[1:])])],indices=np.repeat(np.arange(len(_n)),_n+1))); _HT=STRtree(_H)
    def indoors(x,z): return len(_HT.query(shapely.Point(x,z),predicate='within'))>0
    foot=3.6; out={k:np.array(v) for k,v in arr.items()}; P=shapely.points(out['x'],out['z']); a,k=T.query(P,predicate='dwithin',distance=8); hit=np.unique(np.concatenate([a[shapely.distance(P[a],L[k])<w[k]-.12],_HT.query(P,predicate='within')[0][out['y'][_HT.query(P,predicate='within')[0]]<1]])); moved=0; left=[]
    for i in hit:
        r=push(float(out['x'][i]),float(out['z'][i]),float(out['y'][i]),.2,7)
        if r is None or indoors(*r): r=search(float(out['x'][i]),float(out['z'][i]),.12,.2,8.,.4) or search(float(out['x'][i]),float(out['z'][i]),.02,.1,8.,.1) or r      # narrow lane: close to the wall, but outside
        if r: moved+=r!=(float(out['x'][i]),float(out['z'][i])); out['x'][i],out['z'][i]=r
        else: left.append((round(float(out['x'][i])),round(float(out['z'][i]))))
    H=out['hv_t'].reshape(-1,4).copy(); Q=shapely.points(H[:,0],H[:,1]); a,k=T.query(Q,predicate='dwithin',distance=14); near=np.unique(a[shapely.distance(Q[a],L[k])<w[k]+foot-.05]); tm=0; tl=[]
    for i in near:
        r=push(float(H[i,0]),float(H[i,1]),None,foot,14)
        if r is None: r=search(float(H[i,0]),float(H[i,1]))
        if r: H[i,0],H[i,1]=r; tm+=1
        else: tl.append((round(float(H[i,0])),round(float(H[i,1]))))
    out['hv_t']=H.reshape(-1).astype(np.float32); print('kept clear of roads: poles moved',moved,'left',left,'| towers moved',tm,'left',tl); return out
def gates(out,parks='web/data/nature_parks.json',roads='web/data/roads.json'):
    "no pole and no park lamp in the opening of a park gate (found by VISUALS): it moves along the fence to 2.3 m beside the middle of the gate, on its own side if there is room"
    if not os.path.exists(parks): return out
    X,Z=out['x'],out['z']; E=[e for e in json.load(open(roads))['edges'] if e['cls'] not in('footway','path','steps')]; T=STRtree(np.array([shapely.LineString(list(zip(e['pts'][0::3],e['pts'][2::3]))) for e in E])); w=np.array([e['w']/2 for e in E])
    B,_=read_pack('web/data/buildings.pack'); q=B['xy'].reshape(-1,2); st=B['start'].astype(int); f=q[st[:-1]]; moved=0; left=[]
    for p in json.load(open(parks)):
        for x,z,ux,uz,nx,nz in p['gates']:
            dx,dz=X-x,Z-z; t=dx*ux+dz*uz; n=dx*nx+dz*nz
            for i in np.flatnonzero((np.abs(t)<2.1)&(np.abs(n)<6)&(out['y']<1)):
                near=[shapely.Polygon(q[st[k]:st[k+1]]) for k in np.flatnonzero(np.hypot(f[:,0]-x,f[:,1]-z)<90)]; ok=False
                sg=1 if t[i]>=0 else -1
                for to,o in [(k*sg,float(n[i])) for k in(2.3,-2.3,2.9,-2.9,3.6,-3.6,4.5,-4.5)]+[(k*sg,o) for o in(1.2,-1.2,2.,-2.,3.,-3.) for k in(2.3,-2.3,3.2,-3.2)]:      # along the fence, else also nearer to it or further away
                    r=shapely.Point(float(x+ux*to+nx*o),float(z+uz*to+nz*o))
                    if all(shapely.distance(r,T.geometries[k])>=w[k]+.15 for k in T.query(r,predicate='dwithin',distance=16)) and not any(b.contains(r) for b in near): out['x'][i],out['z'][i]=r.x,r.y; moved+=1; ok=True; break
                if not ok: left.append((round(float(X[i])),round(float(Z[i]))))
    print('park gates: poles moved beside the opening',moved,'left',left); return out
if __name__=='__main__':
    from pack import write_pack
    a,m=read_pack('web/data/lights.pack'); write_pack('web/data/lights.pack.tmp',gates(clear(a)),m); os.replace('web/data/lights.pack.tmp','web/data/lights.pack')
