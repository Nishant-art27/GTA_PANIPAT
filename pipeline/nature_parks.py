"""Layout of every mapped park -> web/data/nature_parks.json. The outline, houses, roads and trees are real; path, benches, beds and swings follow the usual pattern of a Haryana
city park (walking track round the edge, hedge, low wall with railing, gate at the road) and are flagged est."""
import json,math,numpy as np,shapely,shapely.affinity
from shapely import STRtree
from nature_grid import poly,line,to_xz
L_=lambda g:[q for q in getattr(g,'geoms',[g]) if not q.is_empty]
big=lambda g:max([q for q in L_(g) if q.geom_type=='Polygon'],key=lambda q:q.area,default=None)
R1=lambda a:[round(float(v),2) for v in np.asarray(a).ravel()]
def tri(p):
    v=[];ix=[];key={}
    for t in shapely.constrained_delaunay_triangles(p).geoms:
        for a in t.exterior.coords[:3]:
            k=(round(a[0],2),round(a[1],2))
            if k not in key: key[k]=len(v); v.append(k)
            ix.append(key[k])
    return v,ix
def along(l,d): p=l.interpolate(d); q=l.interpolate(min(l.length,d+.3)); r=l.interpolate(max(0,d-.3)); t=np.array([q.x-r.x,q.y-r.y]); t/=max(np.hypot(*t),1e-6); return np.array([p.x,p.y]),t
def layout(parks,RA,G,E,L,O):
    """parks [(osm element, polygon)] -> list for the app, solid shapes (paths, plazas) that trees must keep clear of"""
    rt,gt=STRtree(RA),STRtree(G); keep=[i for i,e in enumerate(E) if not e['elev'] and e['cls'] not in('motorway','track','construction','steps')]; ln=np.array([L[i] for i in keep],object); lt=STRtree(ln)
    wet=[p for p in (poly(e) for e in O if e.get('tags',{}).get('natural')=='water' or e.get('tags',{}).get('landuse')=='basin') if p is not None]
    out=[]; solid=[]; seen=[]
    for e,P in sorted(parks,key=lambda q:-q[1].area):
        t=e['tags']
        if t['leisure']!='park' or any(P.intersection(s).area>.5*P.area for s in seen): continue
        seen.append(P); rnd=np.random.default_rng(e['id']&0xffffffff); near=shapely.union_all(RA[rt.query(P,'intersects')]).buffer(.45) if len(rt.query(P,'intersects')) else shapely.Point(1e7,1e7); gb=[G[k] for k in gt.query(P,'intersects')]; B=shapely.union_all(gb) if gb else shapely.Point(1e7,1e7)
        F=big(P.buffer(-.4).difference(near).buffer(-1.2).buffer(1.2))
        if F is None or F.area<180: continue
        F=shapely.Polygon(F.exterior).simplify(.5); A=F.area; hol=[w for w in wet if w.intersects(F)]; W=shapely.union_all(hol) if hol else shapely.Point(1e7,1e7); Bb=B.buffer(.9)
        rim=shapely.LineString(F.exterior.coords); per=rim.length
        # gates: where a road is closest; big parks get more, well apart
        cand=[]
        for d in np.arange(0,per,3.):
            p,_=along(rim,d); q=shapely.Point(p); k=lt.nearest(q); dist=ln[k].distance(q)-E[keep[k]]['w']/2
            if dist<14 and B.distance(q)>3.5: cand.append((dist-min(E[keep[k]]['w'],9)*.35,d))
        cand.sort(); gates=[]; want=1 if A<2500 else 2 if A<15000 else 4
        for s,d in cand:
            if len(gates)<want and all(min(abs(d-g),per-abs(d-g))>max(25,per*.18) for g in gates): gates.append(d)
        if not gates: gates=[per*.1]
        gp=[]
        for d in gates:
            p,u=along(rim,d); n=np.array([-u[1],u[0]]); n=n if F.contains(shapely.Point(p+n*1.5)) else -n; gp.append((p,u,n))
        cut=shapely.union_all([shapely.Point(p).buffer(1.75) for p,_,_ in gp]); fence=[f for f in L_(rim.difference(cut).difference(B.buffer(.35))) if f.length>1.5]
        # walking track
        small=A<900; w=1.4 if small else 1.9 if A<9000 else 2.6; ins=1.6 if small else 3.0 if A<9000 else 4.5; T=big(F.buffer(-ins-w/2,join_style='mitre').buffer(-3 if A>900 else -1).buffer(3 if A>900 else 1)); lines=[]; plaza=None; gaz=None
        if T is not None and T.area>25:
            ring=shapely.LineString(T.simplify(.35).exterior.coords); lines.append(ring)
            for p,u,n in gp: q=ring.interpolate(ring.project(shapely.Point(p))); lines.append(shapely.LineString([p-n*1.2,(q.x,q.y)]))
            if A>25000:
                for k in range(1,4):
                    I=big(T.buffer(-k*38).buffer(-6).buffer(6))
                    if I is not None and I.area>900: lines.append(shapely.LineString(I.simplify(.6).exterior.coords))
            if A>1500:
                c=T.centroid if T.contains(T.centroid) else T.representative_point(); m=T.minimum_rotated_rectangle; k=np.array(m.exterior.coords[:3]); a=(k[1]-k[0])/max(np.hypot(*(k[1]-k[0])),1e-6)
                if W.distance(c)<10 or B.distance(c)<7:
                    o=[shapely.Point(x) for x in np.array(shapely.minimum_rotated_rectangle(T).centroid.coords)+rnd.normal(0,1,(60,2))*math.sqrt(A)*.22]; o=[q for q in o if T.buffer(-9).contains(q) and W.distance(q)>10 and B.distance(q)>8]; c=o[0] if o else None
                if c is not None:
                    r=2.6 if A<4000 else 4.6; plaza=(c.x,c.y,r)
                    for d in(a,-a,np.array([-a[1],a[0]]),np.array([a[1],-a[0]])):
                        x=[q for q in L_(shapely.LineString([(c.x,c.y),(c.x+d[0]*900,c.y+d[1]*900)]).intersection(T)) if q.distance(c)<.1]
                        if x and x[0].length>r+3 and x[0].intersection(W).is_empty and x[0].intersection(Bb).is_empty: lines.append(x[0])
                    gaz=A>3500
        paths=[l.buffer(w/2,quad_segs=4,cap_style='flat',join_style='round') for l in lines]+([shapely.Point(plaza[:2]).buffer(plaza[2],quad_segs=8)] if plaza else [])
        U=shapely.union_all(paths).intersection(P.buffer(1.5)).difference(Bb).difference(W.buffer(2)) if paths else shapely.Polygon(); U=shapely.union_all([q for q in L_(U) if q.geom_type=='Polygon' and q.area>4]).simplify(.04)
        v,ix=[],[]
        for q in L_(U):
            if q.geom_type!='Polygon' or q.is_empty: continue
            a,b=tri(q); ix+=[i+len(v) for i in b]; v+=a
        edge=[R1(q.coords) for g in L_(U) if g.geom_type=='Polygon' for q in [g.exterior,*g.interiors]]
        busy=[U.buffer(.5),Bb,W.buffer(2.5)]; free=lambda g:F.buffer(-1.4).contains(g) and all(b.disjoint(g) for b in busy)
        # play corner near the first gate
        play=[]
        if A>600 and T is not None and lines:
            for _ in range(140):
                p0,_,n=gp[0]; s=min(60,math.sqrt(A)*.75); c=p0+n*rnd.uniform(5,s)+np.array([-n[1],n[0]])*rnd.uniform(-s,s); ang=math.atan2(n[1],n[0]); pw,pd=(11,7) if A>1500 else (7,5); q=shapely.affinity.rotate(shapely.box(c[0]-pw/2,c[1]-pd/2,c[0]+pw/2,c[1]+pd/2),ang,use_radians=True)
                if free(q): play=[R1([c[0],c[1],ang,pw,pd])]; busy.append(q.buffer(1)); break
        benches=[]
        if lines:
            ring=lines[0]; step=16 if A<9000 else 24; T2=T
            for d in np.arange(step*.4,ring.length,step):
                p,u=along(ring,d); n=np.array([-u[1],u[0]]); n=n if T2.contains(shapely.Point(p+n*(w/2+1))) else -n; c=p+n*(w/2+.42); q=shapely.Point(c).buffer(.8)
                if all(b.disjoint(shapely.Point(c).buffer(.35)) for b in [Bb,W,*busy[3:]]) and U.distance(shapely.Point(c))>.2: benches.append(R1([*c,math.atan2(-n[1],-n[0])])); busy.append(q)
            if plaza:
                for k in range(4 if gaz else 3): a=k*math.pi/2+.785; c=np.array(plaza[:2])+np.array([math.cos(a),math.sin(a)])*(plaza[2]-.5); benches.append(R1([*c,a+math.pi]))
        hedge=[]
        if A>350:
            H=big(F.buffer(-.95,join_style='mitre'))
            if H is not None:
                l=shapely.LineString(H.exterior.coords).difference(shapely.union_all([shapely.Point(p).buffer(3.0) for p,_,_ in gp])).difference(Bb).difference(W.buffer(2.)).difference(shapely.union_all([q.buffer(.4) for q in paths]))
                hedge=[R1(q.simplify(.1).coords) for q in L_(l) if q.length>3]
        beds=[]
        def bed(c,r):
            q=shapely.Point(c).buffer(r)
            if free(q): beds.append(R1([*c,r])); busy.append(q.buffer(.3))
        for p,u,n in gp:
            for s in(-1,1): bed(p+n*(ins+w+1.6)+u*s*3.1,1.05)
        if plaza:
            for k in range(8): a=k*math.pi/4+.39; bed(np.array(plaza[:2])+np.array([math.cos(a),math.sin(a)])*(plaza[2]+1.7),1.0 if gaz else .75)
        shr=[]
        for _ in range(int(min(60,A/140))):
            x0,z0,x1,z1=F.bounds; c=(rnd.uniform(x0,x1),rnd.uniform(z0,z1)); q=shapely.Point(c).buffer(.75)
            if free(q) and (T is None or F.exterior.distance(shapely.Point(c))<9 or rnd.random()<.3): shr.append(R1([*c,rnd.uniform(.7,1.25)])); busy.append(q)
        if solid is not None: solid+=[g for g in L_(U) if g.geom_type=='Polygon']+[shapely.Point(p-n*0).buffer(1.6) for p,_,n in gp]
        c=F.centroid; out.append(dict(id=e['id'],name=t.get('name'),x=round(c.x,1),z=round(c.y,1),r=round(max(math.hypot(a-c.x,b-c.y) for a,b in F.exterior.coords),1),area=round(A),fence=[R1(f.coords) for f in fence],gates=[R1([*p,*u,*n]) for p,u,n in gp],v=R1(v),i=ix,edge=edge,
            seg=[R1(l.simplify(.3).coords) for l in lines],w=w,plaza=R1(plaza) if plaza else None,gazebo=bool(gaz) and e['id']!=1448399393,benches=benches,hedge=hedge,beds=beds,play=play,shrubs=shr,est=1))
    return out,solid
