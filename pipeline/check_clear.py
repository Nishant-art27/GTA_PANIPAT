"""After a rebuild: does anything stand on a carriageway? houses, trees, poles, walls and gates of Vikas Nagar, shops in front of nothing. About 15 s."""
import sys,json,os,re,numpy as np,shapely
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')); sys.path.insert(0,'pipeline')
from pack import read_pack
E=[e for e in json.load(open('web/data/roads.json'))['edges'] if not e['elev'] and e['cls'] not in('footway','path','steps')]
L=np.array([shapely.LineString(np.array(e['pts']).reshape(-1,3)[:,[0,2]]) for e in E],object); H=np.array([e['w']/2 for e in E]); R=shapely.buffer(L,H,cap_style='flat')
B,_=read_pack('web/data/buildings.pack'); xy=B['xy'].reshape(-1,2).astype(float); s=B['start'].astype(int); n=np.diff(s); ring=np.concatenate([np.r_[np.arange(a,b),a] for a,b in zip(s[:-1],s[1:])]); P=shapely.polygons(shapely.linearrings(xy[ring],indices=np.repeat(np.arange(len(n)),n+1)))
T=shapely.STRtree(P); i,j=T.query(R,predicate='intersects'); a=shapely.area(shapely.intersection(R[i],P[j])); A=np.zeros(len(P)); np.maximum.at(A,j,a); o=np.argsort(-A)[:8]; c=shapely.get_coordinates(shapely.centroid(P[o]))
bad=[]; big=int((A>5).sum()); big>1 and bad.append(f'{big} houses reach into a road')   # 24 Dec 2026, 210,510 houses: none
print('houses',len(P),'| on a road >1 m2',int((A>1).sum()),'>5 m2',int((A>5).sum()),'| biggest',[(int(x),int(z),round(float(A[k]),1)) for (x,z),k in zip(c,o)])
RT=shapely.STRtree(shapely.buffer(L,H-.15,cap_style='flat'))
def pts(name,Q):
    Q=np.asarray(Q,float).reshape(-1,2); p=shapely.points(Q); r=np.unique(RT.query(p,predicate='intersects')[0]); h=np.unique(T.query(p,predicate='within')[0]); len(r) and name in('trees','poles') and bad.append(f'{len(r)} {name} on a road'); print(name,len(Q),'on a road',len(r),[tuple(Q[k].round().astype(int).tolist()) for k in r[:6]],'in a house',len(h),[tuple(Q[k].round().astype(int).tolist()) for k in h[:6]])
def pack(f):
    try: return read_pack(f)[0]
    except Exception as x: print(f,x); return {}
LL=re.sub(r'/\*.*?\*/','',open('web/js/world/landmarks_list.js').read(),flags=re.S); arr=lambda n: json.loads(re.search(r'const '+n+r' = (\[.*?\]);',LL,re.S)[1])
D=pack('web/data/nature.pack'); tr=np.column_stack((D['x'],D['z'])); cut=np.zeros(len(tr),bool)   # trees that the app takes away or plants when it starts
for a,b,c,d in arr('FELLED'): cut|=(tr[:,0]>a)&(tr[:,0]<c)&(tr[:,1]>b)&(tr[:,1]<d)
pts('trees',np.vstack((tr[~cut],[q[:2] for q in arr('PLANTED')])))
D={k:np.array(v) for k,v in pack('web/data/lights.pack').items()}; m=D['y']<.4
for a,b,c,d in json.loads(re.search(r'const MOVED = (\[.*?\]);',open('web/js/world/landmarks_list.js').read())[1]): k=(abs(D['x']-a)<.3)&(abs(D['z']-b)<.3); D['x'][k],D['z'][k]=c,d   # poles that the app moves when it starts
pts('poles',np.column_stack((D['x'],D['z']))[m])
S=json.load(open('web/assets/vikas/scene.json')); W=shapely.linestrings([[(w[0],w[1]),(w[2],w[3])] for w in S['walls']]); k=np.unique(RT.query(W,predicate='intersects')[0]); print('Vikas Nagar walls',len(W),'on a road',len(k),[S['walls'][q][:4] for q in k[:5]])
pts('Vikas Nagar things',[(q[1],q[2]) for q in S['props']])
print('on the roads: problems',len(bad),*bad)
