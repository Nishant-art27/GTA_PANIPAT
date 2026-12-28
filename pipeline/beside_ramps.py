"""Side lanes beside the walls of ramps. OpenStreetMap often draws them on the edge of the ramp or inside it; the satellite picture shows them between the ramp and the houses (looked at six railway bridges, 24 Dec 2026).
Called by build_roads.py before roads.json is written: a lane at street level comes no closer to a ramp than its wall and is at most 4.4 m wide there; before and after it swings back slowly (6 m along the lane for 1 m sideways), junctions and side roads follow.
Below the open part of a bridge a lane that runs along it leaves the middle free for the piers (piers.py makes them single columns there).
Only points and widths change, no number. RULE, not measured: the 0.7 m between wall and lane, the 1.15 m beside the middle of the piers.
Not touched: the NH-44 (its service roads are measured), main roads, roads that cross under the open part of a bridge, junctions on a ramp or main road."""
import json,sys,math,os,numpy as np,shapely
W,GAP,LOW,HIGH,SWING,PIER=4.4,.7,.45,5.2,6.0,1.15
MAIN=('motorway','motorway_link','trunk','trunk_link','primary'); FOOT=('footway','path','steps')
length=lambda p:round(sum(math.hypot(p[k+3]-p[k],p[k+5]-p[k+2]) for k in range(0,len(p)-3,3)),2)
def fix(nodes,edges,skip=()):
    R=[]                                                          # ramps: line, heights along it, half width with the parapet
    for e in edges:
        if not e['elev'] or e['cls'] in FOOT or e['cls'].startswith('motorway') or max(e['pts'][1::3])<1.2: continue
        p=np.array(e['pts']).reshape(-1,3); R.append((shapely.LineString(p[:,[0,2]]),np.r_[0,np.cumsum(np.hypot(*np.diff(p[:,[0,2]],axis=0).T))],p[:,1],e['w']/2+.55))
    T=shapely.STRtree([r[0] for r in R]); stay={n for e in edges if e['elev'] or e['osm'] in skip or e['cls'] in MAIN for n in(e['a'],e['b'])}
    def push(x,z,half,wide,run,over,side=0):
        "way out of the ramp (or away from the piers) for a point of the middle of the lane, and the side; run = direction of the lane, over = bridges it crosses"
        q=shapely.Point(x,z)
        for k in T.query(q,predicate='dwithin',distance=9.5):
            g,D,Y,h=R[k]; s=g.project(q)
            y=np.interp(s,D,Y)
            if s<.6 or s>D[-1]-.6 or y<=LOW: continue
            a,b=g.interpolate(max(0,s-1.5)),g.interpolate(min(D[-1],s+1.5)); dx,dz=b.x-a.x,b.y-a.y; l=math.hypot(dx,dz); m=g.interpolate(s); o=((x-m.x)*-dz+(z-m.y)*dx)/l; sd=side or(1 if o>=0 else -1); need=h+GAP+half
            if y>=HIGH:
                if k in over or abs(dx*run[0]+dz*run[1])/l<.9 or o*sd>=PIER+wide: continue
                need=max(PIER+half,o*sd)
            if o*sd<=need: return m.x-dz/l*sd*need-x,m.y+dx/l*sd*need-z,sd
    def fine(e):
        p=np.array(e['pts']).reshape(-1,3)[:,[0,2]]; P=[p[0]]
        for a,b in zip(p,p[1:]): m=max(1,int(math.hypot(*(b-a))//4)); P+=[a+(b-a)*k/m for k in range(1,m+1)]
        P=np.array(P); return P,np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]
    def swing(D,V):
        "largest shift of the neighbours, fading out along the lane"
        m=np.hypot(*V.T); f=m[None,:]-abs(D[:,None]-D[None,:])/SWING; j=f.argmax(1); u=np.maximum(f[np.arange(len(D)),j],0); return V[j]/np.maximum(m[j],1e-9)[:,None]*u[:,None]
    todo={}
    for i,e in enumerate(edges):
        if e['elev'] or e['osm'] in skip or e['cls'] in MAIN+FOOT: continue
        p=np.array(e['pts']).reshape(-1,3)[:,[0,2]]; g=shapely.LineString(p); near=T.query(g,predicate='dwithin',distance=9.5)
        if not len(near): continue
        half,wide=min(e['w'],W)/2,e['w']/2; P,D=fine(e); G=np.gradient(P,axis=0); G/=np.hypot(*G.T)[:,None]+1e-9
        cut=[(k,c) for k in near for c in getattr(g.intersection(R[k][0]),'geoms',[g.intersection(R[k][0])]) if c.geom_type=='Point']
        over={k for k,_ in cut}; hit=[push(*v,half,wide,r,over) for v,r in zip(P,G)]; n=sum(h is not None for h in hit)
        if n<2 or any(LOW<np.interp(R[k][0].project(c),R[k][1],R[k][2])<HIGH for k,c in cut): continue
        side=1 if sum(h[2] for h in hit if h)>=0 else -1; hit=[push(*v,half,wide,r,over,side) if h else None for v,r,h in zip(P,G,hit)]; V=np.array([h[:2] if h else(0.,0.) for h in hit]); todo[i]=(P,D,swing(D,V),n/len(P))
    move={}                                                       # junctions take the largest shift of their lanes, all roads there follow
    for i,(P,D,V,_) in todo.items():
        for n,v in((edges[i]['a'],V[0]),(edges[i]['b'],V[-1])):
            if n not in stay and math.hypot(*v)>max(.1,math.hypot(*move.get(n,(0,0)))): move[n]=v
    report=[]; metres=0
    for i,e in enumerate(edges):
        a,b=e['a'],e['b']
        if i not in todo and a not in move and b not in move: continue
        P,D,V,share=todo.get(i) or (*fine(e),None,0)
        if V is None: V=np.zeros_like(P)
        V=V.copy(); L=D[-1]; O=(0.,0.); V[0],V[-1]=move.get(a,O),move.get(b,O); V=swing(D,V)
        for n,d in((a,D),(b,L-D)):                                # the lane leaves a fixed junction by 1 m sideways for 1.5 m along it
            if n not in move: m=np.hypot(*V.T); V=V*np.minimum(1,np.maximum(d,0)/1.5/np.maximum(m,1e-9))[:,None]
        V[0],V[-1]=move.get(a,O),move.get(b,O); c=list(shapely.simplify(shapely.LineString(P+V),.1).coords); e['pts']=[v for x,z in c for v in(round(x,2),0.0,round(z,2))]; e['len']=length(e['pts'])
        if share>.3 and e['w']>W: e['w']=W
        if share: metres+=L*share; report.append((i,e['osm'],round(float(np.hypot(*V.T).max()),1),round(L)))
    for n,(x,z) in move.items(): nodes[n][0],nodes[n][2]=round(nodes[n][0]+x,2),round(nodes[n][2]+z,2)
    for e in edges:                                               # same rounding for a junction and the ends of its roads
        for n,k in((e['a'],0),(e['b'],-3)):
            if n in move: j=k if k>=0 else len(e['pts'])+k; e['pts'][j],e['pts'][j+2]=nodes[n][0],nodes[n][2]
    print('lanes beside ramps: pieces',len(report),'junctions moved',len(move),'metres %.0f'%metres,'largest shift %.1f'%max([r[2] for r in report] or[0])); return report
if __name__=='__main__':
    R=json.load(open(sys.argv[1]))
    for r in fix(R['nodes'],R['edges'],(774936236,169034047,-20000001)): e=R['edges'][r[0]]; print('  ',r,(round(e['pts'][0]),round(e['pts'][2])),e['cls'],e['w'])
    if len(sys.argv)>2: json.dump(R,open(sys.argv[2]+'.tmp','w'),separators=(',',':'),ensure_ascii=False); os.replace(sys.argv[2]+'.tmp',sys.argv[2])
