"""Brings a road build made in a separate copy into the live files without changing the number of any road or junction, because other files and other people's running work use these numbers.
pipeline/.venv/bin/python pipeline/merge_roads.py <copy>/web/data [write]
Pieces of the same shape keep the values of the live file (width, gap, surface) and take only the distance to the houses (wl, wr) from the new build, except where a file in pipeline/custom/ sets the width (road_widths by way, road_widths_at by place, road_sections with width and divider) or the name (road_names, road_names_at). vikas.json and landmarks.json are older than this rule and do not count. Moved or split pieces take the new shape: the first part stays under the old number, further parts and new roads go to the end of the list.
roadstruct.json: the parts of raised roads follow their pieces. Without "write" it only reports."""
import json,sys,os,math,collections,glob
def wanted(E):
    "pieces whose width or name somebody has set by hand"
    sys.path.insert(0,'pipeline'); from geo import to_xz; ids=set(); at=[]
    for f in glob.glob('pipeline/custom/*.json'):
        if os.path.basename(f) in('vikas.json','landmarks.json'): continue
        q=json.load(open(f)); ids|={int(k) for n in('road_widths','road_names') for k in q.get(n) or {}}|{v['way'] for v in q.get('road_sections') or []}; at+=[to_xz(v[1],v[0]) for n in('road_widths_at','road_names_at') for v in q.get(n) or []]
    def d(e,p):
        b=1e9; q=e['pts']
        for k in range(0,len(q)-5,3):
            dx,dz=q[k+3]-q[k],q[k+5]-q[k+2]; t=max(0,min(1,((p[0]-q[k])*dx+(p[1]-q[k+2])*dz)/(dx*dx+dz*dz or 1))); b=min(b,math.hypot(q[k]+dx*t-p[0],q[k+2]+dz*t-p[1]))
        return b
    out={j for j,e in enumerate(E) if e['osm'] in ids}
    for p in at: j=min((d(e,p),j) for j,e in enumerate(E) if abs(e['pts'][0]-p[0])<900 and abs(e['pts'][2]-p[1])<900); j[0]<9 and out.add(j[1])
    return out
def merge(A,B):
    ea,eb=A['edges'],B['edges']; nodes=[list(n) for n in A['nodes']]; key=lambda e:(e['osm'],tuple(e['pts'])); ia,ib=collections.defaultdict(list),collections.defaultdict(list)
    for i,e in enumerate(ea): ia[e['osm']].append(i)
    for j,e in enumerate(eb): ib[e['osm']].append(j)
    out=list(ea); num={}; new=[]; todo=[]; own=wanted(eb); ch=wd=0; end=lambda e,k:(e['pts'][0],e['pts'][2]) if k==0 else (e['pts'][-3],e['pts'][-1])
    for o in ib:
        have=collections.defaultdict(list); [have[key(ea[i])].append(i) for i in ia[o]]; rb=[]
        for j in ib[o]:
            q=have.get(key(eb[j]))
            if q:
                num[j]=i=q.pop(0)
                if j in own and any(eb[j].get(k)!=ea[i].get(k) for k in('w','gap','div','lanes','name')): out[i]={**eb[j],'a':ea[i]['a'],'b':ea[i]['b']}; ch+=1
                elif any(abs(eb[j][k]-ea[i][k])>.05 for k in('wl','wr')): out[i]={**ea[i],'wl':eb[j]['wl'],'wr':eb[j]['wr']}; wd+=1   # how far the houses stand: always those of today, not those of the build before
            else: rb.append(j)
        ra=[i for i in ia[o] if i in {v for q in have.values() for v in q}]
        if len(rb)==len(ra): todo+=[(i,[j]) for i,j in zip(ra,rb)]; continue
        for i in ra:                                              # one old piece, several new ones: until they reach its old end
            part=[]
            while rb:
                part.append(rb.pop(0))
                if math.dist(end(eb[part[-1]],1),end(ea[i],1))<8: break
            if not part or math.dist(end(eb[part[0]],0),end(ea[i],0))>8: raise SystemExit(f'way {o}: pieces do not fit together, take the whole build instead')
            todo.append((i,part))
        new+=rb
    gone=[o for o in ia if o not in ib]
    if gone: raise SystemExit(f'ways missing in the new build: {gone[:8]}')
    at={}; put=lambda n,e,k: (nodes[n].__setitem__(0,end(e,k)[0]),nodes[n].__setitem__(2,end(e,k)[1]),at.__setitem__(end(e,k),n))
    for i,p in todo: put(ea[i]['a'],eb[p[0]],0); put(ea[i]['b'],eb[p[-1]],1)
    grid=collections.defaultdict(list); [grid[(math.floor(n[0]),math.floor(n[2]))].append(k) for k,n in enumerate(nodes)]
    def node(e,k):
        p=end(e,k)
        if p in at: return at[p]
        c=[(math.dist((nodes[n][0],nodes[n][2]),p),n) for dx in(-1,0,1) for dz in(-1,0,1) for n in grid[(math.floor(p[0])+dx,math.floor(p[1])+dz)]]; c=[v for v in c if v[0]<.3]
        if c: at[p]=min(c)[1]; nodes[at[p]][0],nodes[at[p]][2]=p
        else: at[p]=len(nodes); nodes.append([p[0],e['pts'][1 if k==0 else -2],p[1]])
        return at[p]
    for i,p in todo:
        for m,j in enumerate(p):
            e={**eb[j],'a':node(eb[j],0),'b':node(eb[j],1)}
            if m==0: out[i]=e; num[j]=i
            else: num[j]=len(out); out.append(e)
    for j in new: num[j]=len(out); out.append({**eb[j],'a':node(eb[j],0),'b':node(eb[j],1)})
    if collections.Counter(map(key,out))!=collections.Counter(map(key,eb)): raise SystemExit('the result is not the same net as the new build')
    print('pieces',len(ea),'->',len(out),'| same shape',len(num)-sum(len(p) for _,p in todo)-len(new),'moved or split',len(todo),'new roads',len(new),'new width',ch,'other distance to the houses',wd,'| junctions',len(A['nodes']),'->',len(nodes)); return dict(nodes=nodes,edges=out),num,[i for i,_ in todo]
if __name__=='__main__':
    D=sys.argv[1].rstrip('/')+'/'; L='web/data/'; J=lambda f:json.load(open(f)); R,num,ch=merge(J(L+'roads.json'),J(D+'roads.json')); a,b=J(L+'roadstruct.json'),J(D+'roadstruct.json'); dk={str(num[int(k)]):v for k,v in b['decks'].items()}
    print('raised roads',len(a['decks']),'->',len(dk),'other values',[k for k in dk if a['decks'].get(k)!=dk[k]][:12],'no longer raised',[k for k in a['decks'] if k not in dk][:12],'| highway and slip lanes the same:',a['nh']==b['nh'],a['slips']==b['slips'])
    if 'write' in sys.argv:
        for f,v in((L+'roads.json',R),(L+'roadstruct.json',{**b,'decks':dk})): json.dump(v,open(f+'.tmp','w'),separators=(',',':'),ensure_ascii=False)
        for f in('roads.json','roadstruct.json'): os.replace(L+f+'.tmp',L+f)
        print('written')
