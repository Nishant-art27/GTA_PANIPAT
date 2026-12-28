"""Streets that the owner says are markets (pipeline/custom/markets.json): every front wall there becomes a row of open shops.
The shops exist, their names are unknown: boards carry only the trade ("General Store"), never a made-up name, and every record has est=1, so search and map leave them out.
Runs at the end of build_buildings.py on the finished files."""
import sys,json,math,os,random,heapq,numpy as np,shapely
from pack import read_pack,write_pack
TRADE=[('General Store','kirana',6),('Fruits & Vegetables','kirana',3),('Mobile Shop','mobile',3),('Medical Store','medical',2),('Sweets','sweet',2),('Dairy','kirana',2),('Cloth House','clothes',3),('Tailor','clothes',2),('Hair Salon','salon',2),('Beauty Parlour','salon',1),('Hardware Store','hardware',2),
 ('Electricals','electronics',2),('Stationery','stationery',2),('Shoe Shop','shoes',2),('Fast Food','food',3),('Tea Stall','food',2),('Juice Corner','food',1),('Bakery','sweet',1),('Cosmetics','shop',2),('Photostat','stationery',1),('Jewellers','jewellery',1),('Cycle Repair','auto',1),('Toys & Gifts','shop',1)]
# ---- the owner's bazaars (custom/markets.json "bazaars", streets and sources from GAME_places.md, 24 Dec 2026)
def stretch(b,E,N):
    """road pieces of one bazaar: the way along its OSM ways "from" a point (over "via") "to" a point, or all pieces of the ways around "at" within r metres, or inside "box" [x0,z0,x1,z1]"""
    if 'parts' in b: return sorted(set().union(*(stretch({'name':b['name'],**q},E,N) for q in b['parts'])))
    W=set(b['ways']); K=[i for i,e in enumerate(E) if e['osm'] in W]; mid=lambda i:np.array(E[i]['pts'],float).reshape(-1,3)[:,[0,2]].mean(0)
    if 'box' in b: x0,z0,x1,z1=b['box']; return [i for i in K if x0<=mid(i)[0]<=x1 and z0<=mid(i)[1]<=z1]
    if 'at' in b: return [i for i in K if math.dist(mid(i),b['at'])<b['r']]
    G={}; out=set()
    for i in K: e=E[i]; G.setdefault(e['a'],[]).append((e['b'],e['len'],i)); G.setdefault(e['b'],[]).append((e['a'],e['len'],i))
    ks=np.array(list(G)); near=lambda p:int(ks[np.argmin(np.hypot(*(N[ks]-np.array(p,float)).T))]); P=[b['from'],*b.get('via',[]),b['to']]
    for p,q in zip(P,P[1:]):
        s,t=near(p),near(q); D={s:0.}; F={}; h=[(0.,s)]
        while h:
            d,u=heapq.heappop(h)
            if u==t: break
            if d>D[u]: continue
            for v,l,i in G[u]:
                if d+l<D.get(v,1e9): D[v]=d+l; F[v]=(u,i); heapq.heappush(h,(d+l,v))
        assert t in F or s==t,('bazaar without a continuous street',b['name'],p,q)
        while t!=s: t,i=F[t]; out.add(i)
    return sorted(out)
def bazaars(out='web/data/',log=print,roads='web/data/roads.json'):
    """Front walls on both sides of the bazaar streets get the shop mark (edge bit 4); world/shops-open.js of the app puts the shops there. Nothing is named, no shop is written into places.json.
    Writes bazaars.json for the app: {bazaars:[{name, lines:[[x,z,...]], sure: sure|likely|weak, w, trades, cloths, floors}]}"""
    M=json.load(open('pipeline/custom/markets.json')).get('bazaars') or []; R=json.load(open(roads)); E=R['edges']; N=np.array(R['nodes'],float); N=N[:,[0,-1]]; B,meta=read_pack(out+'buildings.pack'); B={k:np.array(v) for k,v in B.items()}; xy=B['xy'].reshape(-1,2).astype(float); st=B['start'].astype(int)
    n=len(st)-1; own=np.repeat(np.arange(n),np.diff(st)); nx=np.arange(1,len(xy)+1); nx[st[1:]-1]=st[:-1]; H=shapely.polygons(shapely.linearrings(xy[np.concatenate([np.r_[np.arange(a,b),a] for a,b in zip(st[:-1],st[1:])])],indices=np.repeat(np.arange(n),np.diff(st)+1))); T=shapely.STRtree(H); V=np.zeros(len(xy),bool); res=[]
    for b in M:
        k=stretch(b,E,N) if b.get('ways') or b.get('parts') else []; L=[np.array(E[i]['pts'],float).reshape(-1,3)[:,[0,2]] for i in k]; q={x:b[x] for x in('name','w','trades','cloths','floors','about') if x in b}; res.append(dict(name=b['name'],lines=[[round(float(v),1) for v in l.ravel()] for l in L],sure=b['sure'],**{x:v for x,v in q.items() if x!='name'},**({'at':b['at']} if 'at' in b else {})))
        if not L or b['sure']=='weak': log('bazaar',b['name'],'| not certain, no walls marked'); continue
        a=np.concatenate([l[:-1] for l in L]); d=np.concatenate([np.diff(l,axis=0) for l in L]); hw=np.concatenate([np.full(len(l)-1,E[i]['w']/2) for l,i in zip(L,k)]); ok=np.hypot(*d.T)>.2; a,d,hw=a[ok],d[ok],hw[ok]
        lo,hi=np.minimum(a,a+d).min(0)-30,np.maximum(a,a+d).max(0)+30; c=(xy+xy[nx])/2; w=xy[nx]-xy; ln=np.hypot(*w.T); v=np.flatnonzero((c>lo).all(1)&(c<hi).all(1)&(ln>=2.2)&((B['edge']&1)==0)&(B['h'][own]>=2.6)&np.isin(B['kind'][own],(0,1,2)))
        t=np.clip((((c[v,None]-a[None])*d[None]).sum(2))/(d**2).sum(1),0,1); f=a[None]+d[None]*t[...,None]; r=np.hypot(*np.moveaxis(f-c[v,None],2,0)); j=(r-hw).argmin(1); i=np.arange(len(v)); f,r,g=f[i,j],r[i,j],(r-hw)[i,j]; nn=np.column_stack((w[v,1],-w[v,0]))/ln[v,None]; face=((f-c[v])*nn).sum(1)/np.maximum(r,.1)
        m=(g<5.5)&(face>.8); v,f,r=v[m],f[m],r[m]; ray=shapely.linestrings(np.stack((c[v]+(f-c[v])*(.25/np.maximum(r,.3))[:,None],f),1)); x,y=T.query(ray,predicate='intersects'); bad=np.zeros(len(v),bool); bad[x[y!=own[v[x]]]]=True; v=v[~bad]    # nothing else may stand between the wall and the middle of the street
        new=(B['edge'][v]&4)==0; V[v]=True; log('bazaar',b['name'],'| street m',round(float(np.hypot(*d.T).sum())),'| shop front m',round(float(ln[v].sum())),'of these new',round(float(ln[v][new].sum())),'| houses',len(set(own[v].tolist())))
    B['edge'][V]|=4; h=np.unique(own[V]); h=h[B['kind'][h]==0]; B['kind'][h]=1; write_pack(out+'buildings.pack.tmp',B,meta); os.replace(out+'buildings.pack.tmp',out+'buildings.pack')
    json.dump(dict(note="The owner's bazaars. Streets from addresses in Overture, Foursquare and OpenStreetMap (GAME_places.md). sure = how certain the street is. trades only where the name of the bazaar or the press says so. What stands in each unnamed shop is an estimate.",date='2026-12-24',bazaars=res),open(out+'bazaars.json.tmp','w'),separators=(',',':'),ensure_ascii=False); os.replace(out+'bazaars.json.tmp',out+'bazaars.json'); log('bazaars',len(res),'walls marked',int(V.sum()),'houses that became shop houses',len(h))
def run(out='web/data/',log=print,roads='web/data/roads.json'):
    M=json.load(open('pipeline/custom/markets.json'))['markets']; P=[p for p in json.load(open(out+'places.json')) if not p.get('est')]; B,meta=read_pack(out+'buildings.pack'); B={k:np.array(v) for k,v in B.items()}; E=json.load(open(roads))['edges']
    xy=B['xy'].reshape(-1,2); st=B['start']; cen=np.array([xy[st[i]:st[i+1]].mean(0) for i in range(len(st)-1)]); taken={}
    for p in P:
        if p['b']>=0 and p['floor']==0: taken.setdefault((p['b'],p['e']),[]).append((p['t0'],p['t1']))
    n=0
    for m in M:
        seg=[]
        for e in E:
            if e['osm']!=m['way']: continue
            q=e['pts']
            for k in range(0,len(q)-5,3):
                a,b=(q[k],q[k+2]),(q[k+3],q[k+5])
                if m['z'][0]-5<(a[1]+b[1])/2<m['z'][1]+5: seg.append((*a,*b,e['w']/2))
        S=np.array(seg); bx=(S[:,0].min()-32,S[:,0].max()+32); sg=dict(west=(1,0),east=(-1,0),north=(0,1),south=(0,-1))[m['side']]; rnd=random.Random(m['name']); last=None
        I=np.flatnonzero((cen[:,0]>bx[0])&(cen[:,0]<bx[1])&(cen[:,1]>m['z'][0]-12)&(cen[:,1]<m['z'][1]+12)); W=[]
        for i in I:
            if B['kind'][i] in(5,6,7,8,9,10,14,15): continue
            q=xy[st[i]:st[i+1]]
            for e in range(len(q)):
                a,b=q[e],q[(e+1)%len(q)]; L=math.dist(a,b)
                if L<2.2: continue
                nx,nz=(b[1]-a[1])/L,-(b[0]-a[0])/L
                if nx*sg[0]+nz*sg[1]<.8: continue
                c=(a+b)/2; d=min(abs((s[2]-s[0])*(c[1]-s[1])-(s[3]-s[1])*(c[0]-s[0]))/math.hypot(s[2]-s[0],s[3]-s[1])-s[4] for s in S if min(s[1],s[3])-3<c[1]<max(s[1],s[3])+3) if any(min(s[1],s[3])-3<c[1]<max(s[1],s[3])+3 for s in S) else 99
                if d<5.5 and m['z'][0]<c[1]<m['z'][1]: W.append((c[1],i,e,a,b,L,nx,nz))
        # only the first row: nothing else may stand between the wall and the street
        def blocked(w):
            _,i,e,a,b,L,nx,nz=w; c=(a+b)/2
            for j in I:
                if j==i: continue
                q=xy[st[j]:st[j+1]]
                for s in(1.0,2.2,3.6):
                    x,z=c[0]+nx*s,c[1]+nz*s; ins=False; k=len(q)-1
                    for h in range(len(q)):
                        if (q[h][1]>z)!=(q[k][1]>z) and x<(q[k][0]-q[h][0])*(z-q[h][1])/(q[k][1]-q[h][1])+q[h][0]: ins=not ins
                        k=h
                    if ins: return True
            return False
        W=sorted((w for w in W if not blocked(w)),key=lambda w:w[0]); front=0
        for z,i,e,a,b,L,nx,nz in W:
            busy=sorted(taken.get((i,e),[])); free=[]; t=0.
            for u,v in busy+[(L,L)]:
                if u-t>2.1: free.append((t,u))
                t=max(t,v)
            for u,v in free:
                k=max(1,round((v-u)/m['unit'])); w=(v-u)/k
                for j in range(k):
                    if rnd.random()<.05: continue     # now and then a gate or a closed shutter between the shops
                    c=[q for q in TRADE if q[0]!=last]; nm,grp,_=rnd.choices(c,[q[2] for q in c])[0]; last=nm; t0,t1=u+j*w,u+(j+1)*w; x,zz=a+(b-a)*(t0+t1)/2/L
                    P.append(dict(id=f"est{round(x*10)}_{round(zz*10)}",name=nm,cat='',grp=grp,conf=0.,x=round(float(x+nx*.6),1),z=round(float(zz+nz*.6),1),b=int(i),e=int(e),t0=round(t0,2),t1=round(math.floor(t1*100)/100,2),floor=0,addr=m['name'],brand='',wd=round(t1-t0,2),dp=round(min(6.5,max(4.,2.*w)),1),dsrc='row',mv=0.,est=1)); n+=1
            B['edge'][st[i]+e]|=4; front+=L
            if B['kind'][i]==0: B['kind'][i]=1
        log('market',m['name'],'front walls',len(W),'metres',round(front))
    json.dump(P,open(out+'places.json.tmp','w'),separators=(',',':'),ensure_ascii=False); os.replace(out+'places.json.tmp',out+'places.json'); write_pack(out+'buildings.pack.tmp',B,meta); os.replace(out+'buildings.pack.tmp',out+'buildings.pack'); log('unnamed market shops',n,'places',len(P)); bazaars(out,log,roads)
if __name__=='__main__': bazaars(sys.argv[2]) if sys.argv[1:2]==['bazaars'] else run()
