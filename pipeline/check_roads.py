"""Checks web/data/roads.json: steps between connected edges, grades, kinks, clearance over roads and railway. Exit code 1 if something is wrong."""
import json,math,sys,os,collections,numpy as np,shapely
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from geo import *
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
R=json.load(open('web/data/roads.json')); E,N=R['edges'],R['nodes']; bad=[]
P=[np.array(e['pts'],float).reshape(-1,3) for e in E]
at=collections.defaultdict(list)
for i,e in enumerate(E):
    at[e['a']].append((i,0)); at[e['b']].append((i,-1))
    L=np.hypot(*np.diff(P[i][:,[0,2]],axis=0).T).sum()
    if abs(L-e['len'])>.05+.001*L: bad.append(('len',i,e['len'],L))
step=0
for n,v in at.items():
    y=[P[i][k][1] for i,k in v]+[N[n][1]]; q=[P[i][k][[0,2]] for i,k in v]; step=max(step,max(y)-min(y))
    if max(y)-min(y)>.15: bad.append(('step',n,min(y),max(y)))
    if max(math.dist(q[0],b) for b in q)>.05: bad.append(('gap in plan',n))
G=collections.defaultdict(float); mg=0; kink=0
for i,p in enumerate(P):
    d=np.hypot(*np.diff(p[:,[0,2]],axis=0).T); g=np.diff(p[:,1])/np.maximum(d,1e-6); m=d>.5
    if m.any(): k=float(np.abs(g[m]).max()); G[E[i]['osm']]=max(G[E[i]['osm']],k); mg=max(mg,k)
    if m.any() and np.abs(g[m]).max()>(.08 if E[i].get('low') else .062): # `low`: the narrow underpass for cars and autos has the short steep ramps of a small subway
        bad.append(('grade',i,E[i]['osm'],round(float(np.abs(g[m]).max()),3),[round(v) for v in p[0]]))
# clearance
L=shapely.linestrings(np.concatenate([p[:,[0,2]] for p in P]),indices=np.repeat(np.arange(len(P)),[len(p) for p in P])); T=shapely.STRtree(L)
hi=[i for i in range(len(E)) if P[i][:,1].max()>2]; mn=collections.defaultdict(lambda:99.0); cs=[]
def yat(i,q): 
    p=P[i]; d=np.r_[0,np.cumsum(np.hypot(*np.diff(p[:,[0,2]],axis=0).T))]; return float(np.interp(L[i].project(q),d,p[:,1]))
for i in hi:
    for j in T.query(L[i],predicate='crosses'):
        for q in getattr(L[i].intersection(L[j]),'geoms',[L[i].intersection(L[j])]):
            if q.geom_type!='Point': continue
            a,b=yat(i,q),yat(j,q)
            if a-b<.5: continue
            cs.append((a-b,E[i]['osm'],E[j]['osm'],E[j]['cls'],round(q.x),round(q.y)))
rail=[(e['id'],shapely.LineString([to_xz(g['lat'],g['lon']) for g in e['geometry']])) for e in json.load(open('data/raw/osm.json'))['elements'] if e['type']=='way' and e.get('tags',{}).get('railway')=='rail' and 'geometry' in e]
rc=[]
for i in hi:
    for rid,g in rail:
        if g.intersects(L[i]):
            for q in getattr(L[i].intersection(g),'geoms',[L[i].intersection(g)]):
                if q.geom_type=='Point': rc.append((yat(i,q),E[i]['osm'],rid,round(q.x),round(q.y)))
low=[c for c in cs if c[0]<4.2]; lowr=[c for c in rc if c[0]<8.4]
print('edges',len(E),'nodes',len(N),'elevated',sum(e['elev'] for e in E),'| biggest step at a node %.3f m | max grade %.1f%%'%(step,mg*100))
print('road crossings below decks',len(cs),'lowest deck above road %.2f'%min(c[0] for c in cs),'| railway crossings',len(rc),'lowest deck above rail %.2f'%min(c[0] for c in rc))
print('low over roads (<4.2 m to deck surface):',[tuple(round(v,1) if isinstance(v,float) else v for v in c) for c in sorted(low)[:20]])
print('low over rail:',[tuple(round(v,1) if isinstance(v,float) else v for v in c) for c in sorted(lowr)[:20]])
t=collections.Counter()
for e in E: t[e.get('wsrc')]+=e['len']
print('width source by length',{k:f'{v/sum(t.values()):.1%}' for k,v in t.items()})
print('problems',len(bad)); [print('  ',b) for b in bad[:25]]
sys.exit(1 if bad else 0)
