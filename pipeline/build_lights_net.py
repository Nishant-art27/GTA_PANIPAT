"""Networks for build_lights.py: railway, high-voltage lines, colony wires. Positions of rails, towers, lines, platforms and mapped level crossings are OpenStreetMap;
overhead masts, signals, gates' exact spot, wires, transformers, service lines are rule based."""
import math,collections,numpy as np,shapely
from shapely import STRtree
BOX=(-7050,-9100,7050,7950)
inbox=lambda x,z,m=0:BOX[0]-m<x<BOX[2]+m and BOX[1]-m<z<BOX[3]+m
# ================================================================== high-voltage lines
HV_H={0:24.,1:29.,2:31.,3:36.,4:38.,5:47.,9:15.}          # height by type: 132 kV single / double circuit, 220 single / double, 400 single / double, 9 = end gantry in a substation
def power_lines(osm,to_xz):
    node={e['id']:e for e in osm if e['type']=='node' and e.get('tags',{}).get('power')=='tower'}; T={}; order=[]; spans=[]; per=collections.Counter()
    for w in osm:
        t=w.get('tags',{})
        if w['type']!='way' or t.get('power')!='line': continue
        v=int(t.get('voltage','132000').split(';')[0]); dbl=t.get('circuits')=='2' or t.get('cables')=='6'; kind=(4 if v>=400000 else 2 if v>=220000 else 0)+(1 if dbl else 0); prev=None
        ends=(w['nodes'][0],w['nodes'][-1])
        for nid,g in zip(w['nodes'],w['geometry']):
            x,z=to_xz(g['lat'],g['lon'])
            if not inbox(x,z,900): prev=None; continue
            if nid not in T: T[nid]=dict(x=x,z=z,kind=kind,dirs=[],real=nid in node or nid not in ends or not inbox(x,z,-260),tag=nid in node); order.append(nid)   # an untagged end inside the map = gantry of a substation
            T[nid]['kind']=max(T[nid]['kind'],kind)
            if prev and prev!=nid:
                a,b=T[prev],T[nid]; L=math.hypot(b['x']-a['x'],b['z']-a['z'])
                if L>12: u=((b['x']-a['x'])/L,(b['z']-a['z'])/L); a['dirs'].append(u); b['dirs'].append(u); spans.append((prev,nid,kind)); per[v//1000]+=L
            prev=nid
    ix={n:i for i,n in enumerate(order)}; tw=[]
    for n in order:
        t=T[n]; c=s=0.
        for ux,uz in t['dirs']: a=2*math.atan2(uz,ux); c+=math.cos(a); s+=math.sin(a)           # mean axis, a line has no direction
        a=math.atan2(s,c)/2; h=HV_H[t['kind'] if t['real'] else 9]; tw.append((t['x'],t['z'],math.atan2(math.cos(a),-math.sin(a)),h,t['kind'] if t['real'] else 9))
    real=sum(T[n]['tag'] for n in order); return dict(tower=np.array(tw),span=np.array([(ix[a],ix[b],k) for a,b,k in spans]),meta=dict(towers_mapped=int(real),gantries=sum(not T[n]['real'] for n in order),km={str(k):round(v/1000,1) for k,v in per.items()}))
def pack_hv(H):
    t,s=H['tower'],H['span']; return dict(hv_t=t[:,:4].astype(np.float32),hv_k=t[:,4].astype(np.uint8),hv_s=s[:,:2].astype(np.uint32),hv_sk=s[:,2].astype(np.uint8))
# ================================================================== railway
RAIL_Y=.62; STATION_Y=.30; FLUSH=.045                                  # rail top above the ground: open line, station yard, level crossing
STATION=(-720.,-430.,-560.,960.)                                       # x0,x1,z0,z1 of the Panipat Junction yard
def smooth(P,keep_ends=True,step=10.,win=5):
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; n=max(2,int(round(d[-1]/step))+1); s=np.linspace(0,d[-1],n); Q=np.stack([np.interp(s,d,P[:,0]),np.interp(s,d,P[:,1])],1)
    if n>2*win:
        K=np.array([1,2,3,2,1.])/9
        for _ in range(3): pad=np.concatenate([2*Q[:1]-Q[2:0:-1],Q,2*Q[-1:]-Q[-2:-4:-1]]); Q=np.stack([np.convolve(pad[:,k],K,'valid') for k in(0,1)],1)
    return Q
def railway(osm,to_xz,E,sg,sg_tree):
    ways=[e for e in osm if e['type']=='way' and e.get('tags',{}).get('railway')=='rail' and 'geometry' in e]; lcn=[to_xz(e['lat'],e['lon']) for e in osm if e['type']=='node' and e.get('tags',{}).get('railway')=='level_crossing']
    tracks=[]; ends=collections.defaultdict(list)
    for w in ways:
        P=np.array([to_xz(g['lat'],g['lon']) for g in w['geometry']]); N=w['nodes']; k=[i for i in range(len(P)) if inbox(*P[i],150)]
        if not k: continue
        a,b=max(0,k[0]-1),min(len(P)-1,k[-1]+1); P=P[a:b+1]; N=N[a:b+1]; t=w['tags']
        if len(P)<2: continue
        tracks.append(dict(id=w['id'],N=(N[0],N[-1]),nodes=set(N),P=P,elec=t.get('electrified')=='contact_line',main=t.get('usage')=='main' and t.get('passenger_lines')=='2' and 'name' in t,line=t.get('usage')=='main',bridge='bridge' in t,service=t.get('service','')))
    # clip long ways to the box, then resample
    for t in tracks:
        g=shapely.LineString(t['P']); c=shapely.box(BOX[0]-150,BOX[1]-150,BOX[2]+150,BOX[3]+150).intersection(g); c=max(getattr(c,'geoms',[c]),key=lambda q:q.length); P=np.array(c.coords); t['Q']=P if t['bridge'] or len(P)<3 and c.length<30 else smooth(P)
    lines=[shapely.LineString(t['Q']) for t in tracks]
    # every place where a road crosses the rails
    foot=np.array([E[i]['bridge']==1 and E[i]['cls'] in('footway','path','steps') for i in range(len(E)) for _ in range(len(E[i]['pts'])//3-1)])        # a foot bridge is no level crossing, whatever height the data gives it
    cross=[]; tr=STRtree(lines); segl=sg_tree.geometries; i,j=tr.query(segl,predicate='intersects')
    for a,b in zip(i,j):
        x=shapely.intersection(segl[a],lines[b])
        for q in getattr(x,'geoms',[x]):
            if q.geom_type!='Point': continue
            s=sg[a]; L=math.hypot(s[3]-s[0],s[5]-s[2]) or 1; f=math.hypot(q.x-s[0],q.y-s[2])/L; y=s[1]+(s[4]-s[1])*f; mapped=min((math.dist((q.x,q.y),n) for n in lcn),default=1e9)<9
            if y>2.5 or y<-1 or foot[a]: continue
            cross.append(dict(x=q.x,z=q.y,track=int(b),w=2*s[6],dir=((s[3]-s[0])/L,(s[5]-s[2])/L),mapped=mapped,seg=int(a)))
    # height of the rail: up on its ballast, flush with the road where a road crosses at grade, low in the station yard
    cp=np.array([(c['x'],c['z']) for c in cross]) if cross else np.zeros((0,2))
    def rail_y(Q):
        st=np.clip(np.maximum.reduce([STATION[0]-Q[:,0],Q[:,0]-STATION[1],STATION[2]-Q[:,1],Q[:,1]-STATION[3],np.zeros(len(Q))])/130.,0,1); y=STATION_Y+(RAIL_Y-STATION_Y)*st
        if len(cp): d=np.min(np.hypot(Q[:,None,0]-cp[None,:,0],Q[:,None,1]-cp[None,:,1]),1); f=np.clip((d-9.)/95.,0,1); f=f*f*(3-2*f); y=np.minimum(y,FLUSH+(y-FLUSH)*f)
        return y
    for t in tracks:
        Q=t['Q'];
        if len(cp):                                                    # make sure there is a point at each crossing
            g=shapely.LineString(Q); d=np.array([c['x'] for c in cross if tracks[c['track']] is t]);
        t['P']=np.stack([Q[:,0],rail_y(Q),Q[:,1]],1)
    # level crossings: group the single hits of one road
    groups=[]
    for c in cross:
        for g in groups:
            if any(math.hypot(c['x']-o['x'],c['z']-o['z'])<13 for o in g): g.append(c); break
        else: groups.append([c])
    lc=[]
    for g in groups:
        c=max(g,key=lambda q:q['w']); d=c['dir']; near=[o for o in g if abs(o['dir'][0]*d[0]+o['dir'][1]*d[1])>.8 and abs((o['x']-c['x'])*-d[1]+(o['z']-c['z'])*d[0])<max(4,c['w'])]; s=[(o['x']-c['x'])*d[0]+(o['z']-c['z'])*d[1] for o in near]
        lc.append(dict(x=c['x']+d[0]*(min(s)+max(s))/2,z=c['z']+d[1]*(min(s)+max(s))/2,dir=d,half=(max(s)-min(s))/2,w=c['w'],mapped=any(o['mapped'] for o in g)))
    routes=make_routes(tracks); plat=[shapely.Polygon([to_xz(g['lat'],g['lon']) for g in e['geometry']]).buffer(0) for e in osm if e['type']=='way' and e.get('tags',{}).get('railway')=='platform' and len(e.get('geometry',()))>3 and e['nodes'][0]==e['nodes'][-1]]; up=np.maximum(sg[:,1],sg[:,4])>3.4; deck=shapely.union_all(shapely.buffer(sg_tree.geometries[up],sg[up,6]+1.)) if up.any() else shapely.Point(1e7,1e7); sup=overhead(tracks,cross,shapely.union_all(plat),deck); stops=buffers(osm,to_xz,tracks)
    return dict(tracks=tracks,cross=lc,routes=routes,sup=sup,stops=stops,hits=cross,meta=dict(tracks=len(tracks),km=round(sum(l.length for l in lines)/1000,1),level_crossings=sum(c['mapped'] for c in lc),unmapped_at_grade=sum(not c['mapped'] for c in lc),rail_top=dict(line=RAIL_Y,station=STATION_Y,crossing=FLUSH),station_box=STATION,routes=[(r['name'],round(r['L'])) for r in routes]))
def make_routes(tracks):
    """two running lines right through the map for the trains, south to north, plus which of them passes a platform"""
    ends=collections.defaultdict(list); M=[t for t in tracks if t['main'] or (t['bridge'] and t['line'])]; out=[]
    for t in M: ends[t['N'][0]].append((t,0)); ends[t['N'][1]].append((t,1))
    start=sorted([t for t in M if t['main'] and max(t['P'][0,2],t['P'][-1,2])>7000 and abs(t['P'][0,0])<6000],key=lambda t:t['P'][-1,0])
    for n,t in enumerate(start):
        P=t['P'] if t['P'][0,2]>t['P'][-1,2] else t['P'][::-1]; node=t['N'][1] if t['P'][0,2]>t['P'][-1,2] else t['N'][0]; used={t['id']}; got=[P]
        while True:
            nx=[(o,e) for o,e in ends[node] if o['id'] not in used]
            if not nx: break
            o,e=max(nx,key=lambda q:len(q[0]['P'])); used.add(o['id']); p=o['P'] if e==0 else o['P'][::-1]; got.append(p[1:]); node=o['N'][1-e]
        P=np.concatenate(got); L=np.hypot(*np.diff(P[:,[0,2]],axis=0).T).sum(); out.append(dict(name='main %d'%(n+1),P=P,L=L))
    return out
def buffers(osm,to_xz,tracks):
    out=[]
    for e in osm:
        if e['type']!='node' or e.get('tags',{}).get('railway')!='buffer_stop' or e.get('lat') is None: continue
        x,z=to_xz(e['lat'],e['lon'])
        for t in tracks:
            P=t['P']
            for a,b in((P[0],P[1]),(P[-1],P[-2])):
                if math.hypot(a[0]-x,a[2]-z)<3: d=np.array([a[0]-b[0],a[2]-b[2]]); d/=np.hypot(*d) or 1; out.append((a[0],a[1],a[2],d[0],d[1])); break
            else: continue
            break
    return out
def overhead(tracks,cross,plat,deck):
    """25 kV supports: common frames across parallel tracks every 54 m or so. Rule based; platforms keep their shelters clear, frames there stand outside the platforms."""
    el=[t for t in tracks if t['elec']]; ln=[shapely.LineString(t['P'][:,[0,2]]) for t in el]; tr=STRtree(ln); done=[]; frames=[]; parts=[]; hang=[[] for _ in el]
    for k in sorted(range(len(el)),key=lambda k:(-el[k]['main'],-ln[k].length)):
        g=ln[k]; n=max(1,int(round(g.length/54)));
        if g.length<60 and not el[k]['bridge']: continue
        for s in (np.arange(n)+.5)*g.length/n:
            p=g.interpolate(s); q=g.interpolate(min(s+1,g.length)); o=g.interpolate(max(s-1,0)); d=np.array([q.x-o.x,q.y-o.y]); d/=np.hypot(*d) or 1; nrm=np.array([-d[1],d[0]]); c=np.array([p.x,p.y])
            if any(h[0]==k and abs(h[1]-s)<34 for h in done): continue
            for sh in(0,8,-8,14,-14,20,-20,27,-27,34,-34):              # not below a road bridge
                q=c+d*sh
                if not deck.dwithin(shapely.Point(*q),2.5) and all(abs(x_['x']-q[0])>30 or math.hypot(x_['x']-q[0],x_['z']-q[1])>x_['w']/2+7 for x_ in cross): c=q; break
            ray=shapely.LineString([c-nrm*75,c+nrm*75]); hit=[]
            for m in tr.query(ray,predicate='intersects'):
                x=shapely.intersection(ray,ln[m]); x=x if x.geom_type=='Point' else shapely.centroid(x); sm=ln[m].project(x); hit.append((float((np.array([x.x,x.y])-c)@nrm),int(m),sm))
            hit.sort()
            if k not in [h[1] for h in hit]: continue
            a=b=[h[1] for h in hit].index(k)
            yard=STATION[0]<p.x<STATION[1] and STATION[2]<p.y<STATION[3]-400; wide=19. if yard else 13.5               # in the station one frame reaches over the platforms
            while a>0 and hit[a][0]-hit[a-1][0]<wide: a-=1
            while b<len(hit)-1 and hit[b+1][0]-hit[b][0]<wide: b+=1
            grp=hit[a:b+1]
            grp=[h for h in grp if h[1]==k or not any(D[0]==h[1] and abs(D[1]-h[2])<30 for D in done)]
            o0,o1=grp[0][0]-2.9,grp[-1][0]+2.9; onp=lambda o:plat.dwithin(shapely.Point(*(c+nrm*o)),.5)
            for _ in range(40):                                        # no mast on a platform
                if len(grp)>1 and onp(o0): o0-=.5
                if len(grp)>1 and onp(o1): o1+=.5
            if len(grp)==1 and onp(o0): o0,o1=o1,o0
            A=c+nrm*o0; Bp=c+nrm*o1; f=len(frames); frames.append((A[0],A[1],Bp[0],Bp[1],len(grp))); flip=-1 if o1<o0 else 1
            for h in grp: parts.append((f,abs(h[0]-o0),0))
            if len(grp)>2:                                             # posts between the tracks of a wide yard where there is room
                last=o0
                for u,w in zip(grp,grp[1:]):
                    m=(u[0]+w[0])/2
                    if w[0]-u[0]>=4.7 and m-last>17 and o1-m>8 and not onp(m): parts.append((f,m-o0,1)); last=m
            for off,m,sm in grp: done.append((m,sm)); hang[m].append((sm,*(c+nrm*off)))
    wires=[]
    for k,h in enumerate(hang):
        h.sort(); t=el[k]; P=t['P']; d=np.r_[0,np.cumsum(np.hypot(*np.diff(P[:,[0,2]],axis=0).T))]; pts=[(0.,P[0,0],P[0,2])]+h+[(d[-1],P[-1,0],P[-1,2])]
        for a,b in zip(pts,pts[1:]):
            if b[0]-a[0]>3: wires.append((a[1],float(np.interp(a[0],d,P[:,1])),a[2],b[1],float(np.interp(b[0],d,P[:,1])),b[2],1. if deck.intersects(shapely.LineString([a[1:],b[1:]])) else 0.))
    return dict(frames=frames,wires=wires,parts=parts)
def pack_rail(R,rng):
    P=[];I=[]
    for t in R['tracks']: I+=[len(P),len(t['P']),(1 if t['elec'] else 0)|(2 if t['main'] else 0)|(4 if t['bridge'] else 0)|(8 if t['line'] else 0)]; P+=t['P'].tolist()
    r=[];ri=[]
    for q in R['routes']: ri+=[len(r),len(q['P'])]; r+=q['P'].tolist()
    f=lambda a:np.array(a,np.float32)
    return dict(rl_p=f(P),rl_i=np.array(I,np.int32),rl_x=f([(c['x'],c['z'],c['dir'][0],c['dir'][1],c['half'],c['w'],1. if c['mapped'] else 0.) for c in R['cross']]),rl_r=f(r),rl_ri=np.array(ri,np.int32),oh_f=f(R['sup']['frames']),oh_w=f(R['sup']['wires']),oh_p=f(R['sup']['parts']),rl_b=f(R['stops']))
# ================================================================== colony wires
def wires(rec,runs,pole,keep,root,newid,ST,poly,bt,bh,road_gap,in_house,off_rail,rng,shops=None,tail={},rails=None):
    n=len(rec); X=np.array([(q[0],q[1]) for q in rec]); H=np.array([q[5] for q in rec]); fit=np.zeros(n,np.uint8); el=np.array([q[4] in(2,5) and q[11]>=0 and pole[q[11]]['type']==5 for q in rec]); sa=[];sb=[];sk=[];have=set()
    ht=np.array([q[11]>=0 and 'ht' in q[10] for q in rec]); town=np.array(['lt' in q[10] for q in rec]); fit[ht&el]|=64
    def blocked(A,Bq,hmin):
        """length of each span that runs through houses taller than hmin"""
        seg=shapely.linestrings(np.stack([A,Bq],1)); i,j=bt.query(seg,predicate='intersects'); k=bh[j]>hmin; i,j=i[k],j[k]; L=np.zeros(len(A)); np.add.at(L,i,shapely.length(shapely.intersection(seg[i],poly[j]))); return L
    cand=[]; ends=[]
    for a0,a1,k,hot,tw in runs:
        ids=sorted((pole[i]['s'],i) for i in range(a0,a1)); q=[newid[root(i)] for _,i in ids if root(i) in newid]; u=[]; [u.append(v) for v in q if not u or u[-1]!=v]; style=int(rng.random()<(.3 if tw else 1.))
        for a,b in zip(u,u[1:]): cand.append((a,b,(1 if tw else 0)|(2 if hot else 0)|(8 if style else 0),58. if tw else 82.))
        if u: ends.append((u[0],set(u),tw,hot)); ends.append((u[-1],set(u),tw,hot))
    el_ix=np.nonzero(el)[0]; tr=STRtree(shapely.points(X[el_ix])); p=np.array([e[0] for e in ends]); i,j=tr.query(shapely.points(X[p]),predicate='dwithin',distance=40.); near=collections.defaultdict(list)
    for a,b in zip(i,j): near[a].append(int(el_ix[b]))
    for e,(a,own,tw,hot) in enumerate(ends):                              # the end of a street is tied to the line it branches from
        c=sorted((math.dist(X[a],X[b]),b) for b in near[e] if b not in own)
        for d,b in c[:1]: cand.append((a,b,(1 if tw else 0)|(2 if hot and ht[b] else 0)|4,40.))
    c=np.array([(a,b) for a,b,_,_ in cand]); d=np.hypot(*(X[c[:,0]]-X[c[:,1]]).T); bl=blocked(X[c[:,0]],X[c[:,1]],6.2)
    if rails is not None: i,_=rails.query(shapely.linestrings(np.stack([X[c[:,0]],X[c[:,1]]],1)),predicate='intersects'); bl[np.unique(i)]=99.; tail['spans_cut_at_rails']=int(len(np.unique(i)))      # town lines pass a railway underground, below the 25 kV wires
    for (a,b,k,mx),dd,q in zip(cand,d,bl):
        if a==b or dd>mx or dd<2.5 or q>(1.6 if k&4 else 3.) or (min(a,b),max(a,b)) in have: continue
        have.add((min(a,b),max(a,b))); sa.append(a); sb.append(b); sk.append(k)
    deg=np.bincount(np.r_[sa,sb].astype(int),minlength=n) if sa else np.zeros(n,int); axis=np.zeros((n,2))
    for a,b,k in sorted(zip(sa,sb,sk),key=lambda q:-((q[2]&2)*3+(0 if q[2]&4 else 1))):                        # the arm stands square to the 11 kV line, else to the first street; side branches only tie on
        v=(X[b]-X[a])/max(math.dist(X[a],X[b]),1e-6); w=(.15 if k&4 else 1.)*(3. if k&2 else 1.)
        for e in(a,b): L0=np.hypot(*axis[e]); c=axis[e]@v/L0 if L0>1e-6 else 1.; axis[e]+=v*(1 if c>=0 else -1)*w*(1. if abs(c)>.75 else .1)
    L=np.hypot(*axis.T); face=np.stack([np.sin([q[3] for q in rec]),-np.cos([q[3] for q in rec])],1); ax=np.where(L[:,None]>.1,axis/np.maximum(L,1e-6)[:,None],np.stack([-face[:,1],face[:,0]],1)); wd=np.arctan2(ax[:,0],-ax[:,1])
    r=rng.random((n,6)); steel=r[:,0]<.24; fit[el&steel]|=1; fit[el&town&(r[:,1]<.42)]|=4; fit[el&town&(r[:,2]<.2)]|=8; fit[el&town&(r[:,3]<.17)]|=16; fit[el&(deg==1)&(r[:,4]<.75)]|=128
    # transformers: one per 230 m or so of dense colony, on a double pole where there is room
    tx=[]; order=[i for i in np.argsort(-(ht*1.+r[:,5]+(deg>=3)*.8)) if el[i] and town[i]]
    if order:
        o=np.array(order); ok=np.ones(len(o),bool); out=-face[o]                                             # away from the road
        for f in(-1.9,0,1.9):
            q=X[o]+ax[o]*f; ok&=~in_house(q,.35)&(road_gap(q,0.)>.12)&off_rail(q)
        for i in o[ok]:
            if all(math.dist(X[i],X[t])>225 for t in tx): tx.append(int(i))
        fit[tx]=(fit[tx]&~np.uint8(1|4|16|128))|32|64
    # service lines: every house hangs on the nearest pole it can see
    e2=np.nonzero(el&town)[0]; tr=STRtree(shapely.points(X[e2])); good=np.nonzero((bh>2.6)&(shapely.area(poly)>18))[0]; i,j=tr.query_nearest(poly[good],max_distance=24.,all_matches=False); hs=good[i]; pl=e2[j]; ln=shapely.shortest_line(poly[hs],shapely.points(X[pl])); c=shapely.get_coordinates(ln).reshape(-1,2,2); d=np.hypot(*(c[:,0]-c[:,1]).T); v=(c[:,1]-c[:,0])/np.maximum(d,1e-6)[:,None]
    m,o=bt.query(shapely.linestrings(np.stack([c[:,0]+v*.12,c[:,1]],1)),predicate='intersects'); bad=np.zeros(len(hs),bool); w=(o!=hs[m])&(bh[o]>4.2); bad[m[w]]=True; ok=(d>.8)&~bad&(rng.random(len(hs))<.86); per=collections.Counter(); D=[]
    for a in np.nonzero(ok)[0][np.argsort(d[ok])]:
        if per[pl[a]]>=6: continue
        per[pl[a]]+=1; top=bh[hs[a]]; y=min(top-.35,3.1+2.6*rng.random()) if top<7 else 3.6+2.6*rng.random(); D.append((pl[a],c[a,0,0]+v[a,0]*.05,y,c[a,0,1]+v[a,1]*.05))
    # markets: cables cross the street from the pole to houses all around (as on Railway Road). More of them the more shops there are
    if shops is not None and len(shops):
        ct=STRtree(shapely.points(shops)); i,_=ct.query(shapely.points(X[e2]),predicate='dwithin',distance=55.); busy=np.bincount(i,minlength=len(e2)); mk=np.nonzero(busy>=6)[0]; g=good[bh[good]>3.4]; gt=STRtree(poly[g]); i,j=gt.query(shapely.points(X[e2[mk]]),predicate='dwithin',distance=24.)
        near=collections.defaultdict(list)
        for a,b in zip(i,j): near[a].append(b)
        A_=[];Q_=[];H_=[]; want={}; got_=collections.Counter()
        for a,l in near.items():
            want[e2[mk[a]]]=int(2+min(busy[mk[a]],24)/4+rng.integers(0,3)); l=rng.permutation(l)[:36]; p=X[e2[mk[a]]]
            for b in l:
                e=shapely.get_coordinates(poly[g[b]]); k=rng.integers(0,len(e)-1); q=e[k]+(e[k+1]-e[k])*rng.uniform(.1,.9)
                if 5.<math.dist(p,q)<26.: A_.append(e2[mk[a]]); Q_.append(q); H_.append(bh[g[b]])
        if A_:
            A_,Q_,H_=np.array(A_),np.array(Q_),np.array(H_); v=Q_-X[A_]; d=np.hypot(*v.T); v/=d[:,None]; m,o=bt.query(shapely.linestrings(np.stack([X[A_],Q_-v*.15],1)),predicate='intersects'); bad=np.zeros(len(A_),bool); bad[m[bh[o]>5.8]]=True
            if rails is not None: bad[np.unique(rails.query(shapely.linestrings(np.stack([X[A_],Q_],1)),predicate='intersects')[0])]=True
            for a,q,h,w,b in zip(A_,Q_,H_,v,bad):
                if not b and got_[a]<want[a]: got_[a]+=1; D.append((a,q[0]-w[0]*.05,min(h-.2,rng.uniform(6.,8.5)),q[1]-w[1]*.05))
        tail['market_poles']=int(len(mk)); tail['market_cables']=sum(got_.values())
    D.sort(key=lambda q:q[0]); D=np.array(D) if D else np.zeros((0,4)); o=np.argsort(np.array(sa),kind='stable') if sa else []
    return dict(fit=fit,wd=wd.astype(np.float32),sa=np.array(sa,np.uint32)[o],sb=np.array(sb,np.uint32)[o],sk=np.array(sk,np.uint8)[o],dp=D[:,0].astype(np.uint32),dq=D[:,1:].astype(np.float32))
