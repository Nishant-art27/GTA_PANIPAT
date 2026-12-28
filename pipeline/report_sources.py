"""What is mapped and what is estimated, for the whole city and for every named part of it. Read only, about 10 s.
python pipeline/report_sources.py [folder with buildings.pack, default web/data] [--md file]     prints a table, with --md it is also written as Markdown"""
import sys,os,json,numpy as np,shapely
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')); sys.path.insert(0,'pipeline')
from pack import read_pack
A=[a for a in sys.argv[1:] if not a.startswith('--')]; md=sys.argv[sys.argv.index('--md')+1] if '--md' in sys.argv else None; A=[a for a in A if a!=md]; D=(A[0] if A else 'web/data').rstrip('/')+'/'
B,_=read_pack(D+'buildings.pack'); xy=B['xy'].reshape(-1,2).astype(float); s=B['start'].astype(int); n=len(s)-1; own=np.repeat(np.arange(n),np.diff(s)); c=np.column_stack([np.bincount(own,xy[:,k],n)/np.diff(s) for k in(0,1)]); nx=np.arange(1,len(xy)+1); nx[s[1:]-1]=s[:-1]; m2=abs(np.bincount(own,xy[:,0]*xy[nx,1]-xy[nx,0]*xy[:,1],n))/2
src=B['src']&15; part=(B['src']&128)>0; hs=B['hsrc']; E=json.load(open('web/data/roads.json'))['edges']; L=[np.array(e['pts']).reshape(-1,3)[:,[0,2]] for e in E]; km=np.array([np.hypot(*np.diff(p,axis=0).T).sum() for p in L])/1000; mid=np.array([p[len(p)//2] for p in L]); wm=np.array([e.get('wsrc','class')!='class' for e in E]); osm=np.array([bool(e.get('osm')) and e['osm']>0 for e in E])
def line(name,b,r):
    k=int(b.sum()); est=(src[b]==0).mean() if k else 0; return [name,k,100*((src[b]>0)&(src[b]<4)&~part[b]).mean(),100*((src[b]>0)&part[b]).mean(),100*(src[b]>=4).mean(),100*est,100*(m2[b][src[b]==0].sum()/max(m2[b].sum(),1)),100*(hs[b]==1).mean(),km[r].sum(),100*km[r&wm].sum()/max(km[r].sum(),1e-9)]
R=[line('Whole city',np.ones(n,bool),np.ones(len(E),bool))]; P=[a for a in json.load(open('web/data/areas.json')) if a.get('poly') and len(a['poly'])>=6 and a.get('name') and a.get('kind') not in('park','water')]; seen=set()
for a in P:
    q=shapely.Polygon(np.array(a['poly']).reshape(-1,2)).buffer(0); b=shapely.contains_xy(q,c); r=shapely.contains_xy(q,mid)
    if b.sum()<300 or a['name'] in seen: continue
    seen.add(a['name']); R.append(line(a['name'],b,r))
R[1:]=sorted(R[1:],key=lambda q:-q[1]); H=['Part of the city','Houses','Mapped outline %','Mapped block, divided %','Traced or modelled %','Estimated %','Estimated ground %','Height measured %','Road km','Road width measured %']
print(' | '.join(H)); [print(f'{q[0][:28]:28} {q[1]:7,} '+' '.join(f'{v:6.1f}' for v in q[2:])) for q in R]
if md: open(md,'w').write('| '+' | '.join(H)+' |\n|'+'---|'*len(H)+'\n'+''.join(f'| {q[0]} | {q[1]:,} | '+' | '.join(f'{v:.0f}' if v>=10 or v==0 else f'{v:.1f}' for v in q[2:])+' |\n' for q in R))
