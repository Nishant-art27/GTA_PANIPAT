"""Lanes of Vikas Nagar measured on the zoom-19 picture (0.26 m per pixel, 13 Feb 2025).    -> data/work/vikas/lanes.json (used by vikas_trace.py / vikas_export.py)
1 fit()    moves the OSM centrelines (up to 3 m) into the middle of the gaps between the houses as the picture shows them. Only used for tracing; houses are warped back onto the OSM lines at the end.
2 walls()  every 9 m a cross-section: position of both building lines, from the brightness steps added up over 24 m of lane.
           The satellite looked from the SE (a roof of height H appears moved by LEAN*H) and the sun stood in the SSE (shadow SHD*H), so the visible gap is narrower than the real one; corrected per section.
3 EXTRA    lanes that exist in the picture but not in OSM (width by eye).
needs numpy opencv shapely + cached picture/raster (vikas_img.py, vikas_height.py)."""
import os,sys,json,numpy as np,cv2,shapely
from vikas_img import mosaic
from geo import *
WD='data/work/vikas/'; RES=.25; X0,Z0,X1,Z1=-520,2820,1010,4460
LEAN=np.array([-.268,-.203]); SHD=np.array([-.585,-.973]); HS=(-1.6,1.3)
O=np.arange(-12,12.001,.125); C0=len(O)//2
def load():
    f=WD+'rgb.npy'
    if not os.path.exists(f): np.save(f,mosaic(X0,Z0,X1,Z1,RES,19))
    rgb=np.load(f); f=WD+'h.npy'
    if not os.path.exists(f):
        d=np.load(WD+'h25.npz'); x0,z0,r=float(d['x0']),float(d['z0']),float(d['res']); sl=np.s_[int((Z0-z0)/r):int((Z1-z0)/r),int((X0-x0)/r):int((X1-x0)/r)]
        YS=[(0,0),(-.15,-.25),(-1.85,-2.4)]   # the yearly rasters are not registered to each other: measured shifts to 2023, then HS to the picture
        np.save(f,np.stack([cv2.warpAffine(cv2.resize(d[k][i][sl],(rgb.shape[1],rgb.shape[0]),interpolation=cv2.INTER_LINEAR),np.float32([[1,0,(YS[i][0]+HS[0])/RES],[0,1,(YS[i][1]+HS[1])/RES]]),(rgb.shape[1],rgb.shape[0])) for k in 'hp' for i in range(3)]).astype(np.float16))
    return rgb,np.load(f).astype(np.float32)
def grab(a,X,Z): return cv2.remap(a,((X-X0)/RES-.5).astype(np.float32),((Z-Z0)/RES-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
def along(q,ss):
    q=np.array(q,float); seg=np.diff(q,axis=0); l=np.maximum(np.hypot(*seg.T),1e-6); c=np.r_[0,np.cumsum(l)]; i=np.clip(np.searchsorted(c,ss,'right')-1,0,len(l)-1); d=seg[i]/l[i][:,None]; return q[i]+d*(np.asarray(ss)-c[i])[:,None],np.c_[-d[:,1],d[:,0]]
def length(q): return float(np.hypot(*np.diff(np.array(q,float),axis=0).T).sum())
TOWN=[shapely.box(-36,2800,740,3392),shapely.box(405,4212,1010,4460)]   # townships: roads under trees between gardens, no walls to measure
def town(p): return any(t.contains(shapely.Point(p)) for t in TOWN)
def fit(H):
    p=np.minimum(H[3:].max(0),1); R=json.load(open('web/data/roads.json')); E=[e for e in R['edges'] if e['osm']>0 and any(X0<=e['pts'][i]<=X1 and Z0<=e['pts'][i+2]<=Z1 for i in range(0,len(e['pts']),3))]; o=np.arange(-9,9.01,.25); meas=[]
    for e in E:
        P=np.array(e['pts']).reshape(-1,3)[:,[0,2]]; T=length(P); t=min(4,T*.25); q,n=along(P,np.arange(t,T-t+.01,.5)); v=grab(p,q[:,None,0]+n[:,None,0]*o,q[:,None,1]+n[:,None,1]*o)
        m=cv2.blur(v.mean(0)[None],(9,1))[0]; i0=int(np.argmin(np.where(np.abs(o)<=4.6,m+.012*np.abs(o),9))); a=[];b=[]
        for r in v>.47:
            j=i0
            while j>0 and not r[j]: j-=1
            a.append(o[j] if j>0 else np.nan); j=i0
            while j<len(o)-1 and not r[j]: j+=1
            b.append(o[j] if j<len(o)-1 else np.nan)
        a,b=np.array(a),np.array(b); A=np.nanpercentile(a,70) if np.isfinite(a).mean()>.3 else None; B=np.nanpercentile(b,30) if np.isfinite(b).mean()>.3 else None
        if e['cls'] in('trunk','motorway') or town(P.mean(0)): A=B=None
        w=B-A if A is not None and B is not None else None
        if w is not None and w<2: A=B=w=None
        off=(A+B)/2 if w is not None else B-2.9 if B is not None else A+2.9 if A is not None else None; nn=n.mean(0)/np.linalg.norm(n.mean(0)); meas.append(dict(e=e,P=P,off=off,a=A,b=B,w=w,n=nn,wt=0 if off is None else T*(1 if w is not None else .25)))
    ids=sorted({i for m in meas for i in(m['e']['a'],m['e']['b'])}); ix={n:i for i,n in enumerate(ids)}; rows=[];rhs=[]
    def add(cs,r,w): a=np.zeros(2*len(ids)); [a.__setitem__(j,a[j]+v) for j,v in cs]; rows.append(a*w); rhs.append(r*w)
    for m in meas:
        a,b=ix[m['e']['a']],ix[m['e']['b']]
        if m['wt']:
            for k in(a,b): add([(2*k,m['n'][0]),(2*k+1,m['n'][1])],m['off'],min(m['wt'],60)**.5*.7)
        for c in(0,1): add([(2*a+c,1),(2*b+c,-1)],0,2.2/max(1,m['e']['len']/40)**.5)
    for i in range(len(ids)):
        for c,v in((0,-.4),(1,-1.1)): add([(2*i+c,1)],v,.35)
    x=np.linalg.lstsq(np.array(rows),np.array(rhs),rcond=None)[0].reshape(-1,2); mv={n:x[i] for n,i in ix.items()}; out=[]
    for m in meas:
        e,P=m['e'],m['P']; l=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; t=(l/l[-1])[:,None]; Q=P+mv[e['a']]*(1-t)+mv[e['b']]*t; c=m['n']@(mv[e['a']]+mv[e['b']])/2
        out.append(dict(osm=e['osm'],a=e['a'],b=e['b'],cls=e['cls'],name=e['name'],len=e['len'],P=P.round(2).tolist(),Q=Q.round(2).tolist(),l=None if m['a'] is None else round(float(c-m['a']),2),r=None if m['b'] is None else round(float(m['b']-c),2)))
    return out
# lanes seen in the picture but missing in OSM (picture frame; [points], drivable width, surface)
EXTRA=[([(27.2,3985),(6.5,3986.7)],3.3,'concrete'),([(-67,4205.5),(-65.3,4238),(-66.4,4269.7),(-64,4293.3)],3,'dirt'),([(-65.3,4238),(-59.7,4238)],3,'concrete'),
 ([(121.5,4093.6),(131,4098),(134.5,4108),(133.5,4118),(129.5,4123)],4.2,'dirt'),([(260.4,3987),(262,4010.8)],4.2,'dirt'),([(295,3986),(292.4,4010.3)],3,'concrete'),([(291.6,4043.6),(291.5,4065)],4.5,'concrete'),
 ([(91,4217),(98,4228),(110,4246),(121.6,4264)],6.5,'dirt'),([(-383.8,3128),(-397,3130),(-411,3131)],3.5,'dirt'),([(-240.4,3247.5),(-236,3252),(-231.6,3255)],3.4,'concrete'),([(-298.8,3550),(-295.5,3571.5)],3,'concrete'),
 ([(-143.5,3818),(-143,3763)],3.4,'dirt'),([(172.3,3431),(205,3429)],3,'concrete'),([(371,4102.6),(371.6,4135),(371,4172)],3,'dirt'),([(288.6,4170.3),(288.3,4207)],3.8,'concrete'),([(444.4,3573),(445.2,3607.5)],4.4,'concrete')]
def extras(N):
    nodes=[(np.array(v),np.array(p)) for e in N for v,p in((e['Q'][0],e['P'][0]),(e['Q'][-1],e['P'][-1]))]; Q=np.array([n[0] for n in nodes]); D=np.array([n[1]-n[0] for n in nodes]); lines=[shapely.LineString(e['Q']) for e in N if e['len']>.5]; EE=[e for e in N if e['len']>.5]; T=shapely.STRtree(lines); out=[]
    def back(p,end):
        d=np.hypot(*(Q-p).T); k=int(d.argmin())
        if end and d[k]<4: return Q[k],nodes[k][1]
        if end:
            i=int(T.nearest(shapely.Point(p))); s=lines[i].project(shapely.Point(p)); 
            if lines[i].distance(shapely.Point(p))<6: q=np.array(lines[i].interpolate(s).coords[0]); o=along(EE[i]['P'],[s/lines[i].length*length(EE[i]['P'])])[0][0]; return q,o
        w=1/(d+4)**2; return np.array(p,float),np.array(p)+(D*w[:,None]).sum(0)/w.sum()
    for pts,w,sf in EXTRA:
        r=[back(p,k in(0,len(pts)-1)) for k,p in enumerate(pts)]; out.append(dict(osm=0,a=-1,b=-1,cls='residential',name='',surface=sf,W=w,Q=[[round(float(v),2) for v in a] for a,_ in r],P=[[round(float(v),2) for v in b] for _,b in r],l=None,r=None,len=round(length([b for _,b in r]),1),extra=1))
    return out
def walls(q,L,P,Z,win=24,hop=9,trim=3):
    T=length(q)
    if T<5: return []
    t=min(trim,T*.25); ss=np.arange(t,T-t+1e-6,.25); p,n=along(q,ss)
    if n.mean(0)@SHD>0: n=-n        # n points to the sun side B; A = the lit wall we can see
    X=p[:,None,0]+n[:,None,0]*O; Zz=p[:,None,1]+n[:,None,1]*O; I=cv2.GaussianBlur(grab(L,X,Zz),(0,0),1.6); pr=grab(P,X,Zz); hh=grab(Z,X,Zz); ln,sn=np.abs(n@LEAN),np.abs(n@SHD); g=np.zeros_like(I); g[:,3:-3]=I[:,6:]-I[:,:-6]; out=[]; k_=max(1,int(np.ceil((T-2*t)/hop)))
    for k in range(k_):
        s0=t+(k+.5)*(T-2*t)/k_; m=np.abs(ss-s0)<=win/2
        if m.sum()<16: m=np.ones_like(ss,bool)
        F=(np.clip(-g[m],0,24)/24).mean(0); R=(np.clip(g[m],0,24)/24).mean(0); act=np.abs(g[m]).clip(0,24).mean(0)/24; pm=pr[m].mean(0); side=np.median(hh[m][:,(O>2.5)&(O<8)],1); HB=float(np.clip(np.percentile(side,60)*1.15+.6,2,9)); lb,sb=ln[m].mean(),sn[m].mean()
        i=j=int(np.argmin(np.where(np.abs(O)<4,pm+.01*np.abs(O),9)))
        while i>0 and pm[i]<.42: i-=1
        while j<len(O)-1 and pm[j]<.42: j+=1
        pa=np.clip(O[i] if i>0 else -3.2,-6.5,-.6); pb=np.clip(O[j] if j<len(O)-1 else 3.2,.6,6.5); both=i>0 and j<len(O)-1; best=None; cs=np.r_[0,np.cumsum(act)]; FA=np.maximum(F,.75*act)
        for ia in range(C0-64,C0+17):
            if FA[ia]<.06: continue
            va=.95*max(0,.40-pm[max(ia-11,0)])
            for ib in range(ia+8,min(C0+72,ia+90)):
                w=O[ib]-O[ia]; ga=w+lb*min(HB,(w/(1-lb/sb))/sb if sb>.2 else HB); mid=(cs[ib-3]-cs[ia+4])/(ib-ia-7) if ib-ia>9 else 0
                sc=FA[ia]+R[ib]-va-.5*max(0,.30-pm[min(ib+9,len(O)-1)])-.55*mid-.055*abs(O[ia]-pa-.35)-.055*abs(O[ib]-pb+.9)-.12*max(0,1.6-ga)-.02*max(0,ga-7)
                if best is None or sc>best[0]: best=(sc,ia,ib,ga)
        if best is None: continue
        _,ia,ib,ga=best; out.append(dict(t=round(s0/T,4),a=float(O[ia]),b=float(O[ib]),gap=float(ga),ras=float(pb-pa),conf=float(FA[ia]+R[ib]),built=round(float((pm[max(ia-14,0)]>.3)+(pm[min(ib+14,len(O)-1)]>.3))/2,1),both=both))
    return out
def drive(gap,main): return round(max(1.6,min(gap-(.9 if gap<4.5 else 1.2 if gap<8 else 2.0),9 if main else 8)),1)   # minus the drain / ramp strip in front of the houses (not visible in shade: estimate)
MAIN={259347077,259347271,259347239,259346929}
# open tracks (no houses on both sides), width read by eye on unrolled strips: way -> width, gap, surface
EYE={259346921:(4.3,5.5,'dirt'),259347071:(3.4,0,'dirt'),259347084:(3.2,0,'dirt'),259347094:(3.6,0,'dirt'),259347232:(3.4,0,'dirt'),259347237:(3.,0,'dirt'),1099994970:(3.6,4.8,'concrete')}
# wall-to-wall widths read by eye on unrolled strips of the picture (x, z in the picture frame, metres): used to judge the automatic values (median difference 0.6 m, 80 % within 1.4 m) and they win at their place
EYE_AT=[(132,3501,4.5),(-90,3606,2.5),(272,3765,9.5),(-311,3215,4.7),(327,3703,5.5),(-209,3981,4.3),(-86,3303,3.5),(239,3421,4.4),(-4,3965,3.2),(-253,3289,5.0),(244,3690,4.7),(37,3681,4.3),(-224,2995,2.3),(202,4065,6.8),(314,3874,7.8),(-248,2942,3.3),(597,3649,2.0),(-88,3364,4.9),(9,3601,4.6),
 (448,4097,3.7),(70,3978,4.8),(-181,3110,5.2),(109,3545,4.3),(125,3875,4.8),(424,3840,5.1),(-263,3079,4.2),(375,4011,6.5),(-264,3173,4.6),(-365,3171,5.3),(5,3710,3.1),(-136,3128,5.1),(-94,3052,3.3),(-318,3103,3.5),(-36,3774,5.3),(450,3819,8.1),(-204,3268,3.6),(-175,3027,3.0)]
def eyefix(N):
    for x,z,g in EYE_AT:
        L=[(shapely.LineString(e['Q']).distance(shapely.Point(x,z)),k) for k,e in enumerate(N) if e.get('how') in('image','weak')]; d,k=min(L); e=N[k]; T=length(e['Q']); s=shapely.LineString(e['Q']).project(shapely.Point(x,z)); hit=[q for q in e['sec'] if abs(q['t']*T-s)<14] or [min(e['sec'],key=lambda q:abs(q['t']*T-s))]
        for q in hit: q.update(gap=g,w=drive(g,e['osm'] in MAIN),eye=1)
def steady(N):
    """one street keeps its width: a section far below the median of its own street is an open side or a dark patch, not a bottleneck"""
    W={}
    for e in N:
        if e.get('how') in('image','weak'): W.setdefault(e['osm'],[]).extend((q['gap'],e['len']/len(e['sec'])) for q in e['sec'])
    for e in N:
        if e.get('how') not in('image','weak'): continue
        v=sorted(W[e['osm']]); c=np.cumsum([b for _,b in v]); m=v[int(np.searchsorted(c,c[-1]/2))][0]; big=e['osm'] in MAIN; m=min(max(m,9.2),10.4) if big and e['osm']!=259346929 else m
        for q in e['sec']:
            g=q['gap']; g=m if g<(.72 if big else .62)*m else min(g,1.6*m); g=max(g,2.6); q.update(gap=round(g,1),w=max(2.1,drive(g,big)))
            if big: q['w']=min(max(q['w'],6.),8.4)
VILLAGE=shapely.Polygon([(545,3628),(660,3622),(740,3640),(800,3760),(880,3800),(880,4180),(620,4215),(545,4090),(530,3880)])
def ground(N):
    """The picture measures the gap between ROOFS. In the colony balconies and roof slabs reach over the lane, the walls on the ground stand further back. The owner, who lives there, says the lanes are clearly wider than the roof gap; the planned grid has 15-20 ft lanes.
    So: roof gap of the whole street (average of the edge measurement and the spacing of the traced roof rows) + 0.5 m overhang on each side, not under 4.6 m (15 ft); one street = one width. Nangal Kheri keeps its narrow organic lanes: roof gap + 0.5 m."""
    G=[shapely.Polygon(c['p']) for c in json.load(open(WD+'plots.json')) if c['k']=='B' and c['A']>18] if os.path.exists(WD+'plots.json') else []; T=shapely.STRtree(G); W={}
    for e in N:
        if e.get('how') not in('image','weak'): continue
        q=e['Q']; TT=length(q); v=float(np.median([s['gap'] for s in e['sec']])); ss=np.arange(3,TT-3,2.); o=[[],[]]
        if len(ss)>4 and G:
            for a,b in zip(*along(q,ss)):
                for sd in(0,1): m=b if sd else -b; ln=shapely.LineString([a,a+m*6]); d=[ln.intersection(G[j]).distance(shapely.Point(a)) for j in T.query(ln,predicate='intersects')]; d and o[sd].append(min(d))
            if min(len(o[0]),len(o[1]))>.35*len(ss): r=float(np.median(o[0])+np.median(o[1])); v=(v+min(r,v+2.4))/2
        e['roofgap']=round(v,2); W.setdefault(e['osm'],[]).append((v,e['len']))
    for e in N:
        if 'roofgap' not in e: continue
        v=sorted(W[e['osm']]); c=np.cumsum([b for _,b in v]); m=v[int(np.searchsorted(c,c[-1]/2))][0]; vil=VILLAGE.contains(shapely.Point(np.mean(e['Q'],axis=0))); own=e['roofgap']; big=e['osm'] in MAIN
        for s in e['sec']:
            if s.get('eye'): g=s['gap']
            else: g=m if .7*m<own<1.35*m else (m+own)/2
            if big: g=max(s['gap'],8.6); w=min(g-1.6,8.6)
            elif vil: g=max(g+.5,2.4); w=g-.5
            else: g=min(max(g+1.0,4.6),9.5); w=g-.8
            s.update(gap=round(g,1),w=round(min(w,8.6),1))
def surfaces(N,rgb):
    """light, sunny lane pixels = concrete or paver (colony, L 60-73), darker grey = asphalt (township roads, L 49-55); concrete and paver blocks look the same from above"""
    lab=cv2.cvtColor(rgb.astype(np.float32)/255,cv2.COLOR_RGB2LAB); W={}
    for e in N:
        T=length(e['Q'])
        if T<4 or e.get('how') not in('image','weak'): continue
        q,n=along(e['Q'],np.arange(1,T-1,.5))
        for o in(-.8,0,.8): i=np.clip(((q+n*o-(X0,Z0))/RES).astype(int),0,[lab.shape[1]-1,lab.shape[0]-1]); W.setdefault(e['osm'],[]).append(lab[i[:,1],i[:,0]])
    S={}
    for k,v in W.items(): v=np.concatenate(v); v=v[v[:,0]>42]; L=np.median(v[:,0]) if len(v)>12 else 65; S[k]='dirt' if L>74 else 'concrete' if L>57 else 'asphalt'
    for e in N:
        if e['osm'] in S and 'surface' not in e: e['surface']=S[e['osm']]
def main():
    rgb,H=load(); L=cv2.cvtColor(rgb.astype(np.float32)/255,cv2.COLOR_RGB2LAB)[...,0]; N=fit(H); N+=extras(N); P,Z=(H[3]+H[4])/2,(H[0]+H[1])/2; nm=ns=0; un=[]
    for e in N:
        c=np.mean(e['Q'],axis=0); e['sec']=[]
        if e['cls'] in('trunk','motorway') or not(-430<c[0]<900 and 2850<c[1]<4345): continue
        if e.get('extra'): e.update(how='eye',sec=[dict(t=.5,w=e['W'],gap=round(e['W']+.9,1))]); continue
        if e['osm'] in EYE: w,g,sf=EYE[e['osm']]; e.update(how='eye',surface=sf,sec=[dict(t=.5,w=w,gap=g)]); continue
        if town(c) or e['osm']==259342231:      # asphalt strip read by eye on unrolled strips: township 3.2-3.6 m (7 roads), road along the railway 4.8-5.3 m (3 places)
            w=5.1 if e['osm']==259342231 else 3.4; T=length(e['Q']); k=max(1,round(T/25)); e['sec']=[dict(t=round((i+.5)/k,4),w=w,gap=0) for i in range(k)]; e['how']='eye'; continue
        R=walls(e['Q'],L,P,Z)
        if not R: un.append(e); continue
        g=np.array([r['gap'] if r['conf']>.5 else r['ras']-1.1 for r in R]); s=np.array([np.median(g[max(0,i-1):i+2]) for i in range(len(g))]); m=np.median(s); s=np.clip(s,m*.6,m*1.55); good=np.mean([r['conf']>.5 and r['both'] for r in R])
        lo,hi=1.6,13; e['sec']=[dict(t=r['t'],w=drive(float(np.clip(v,lo,hi)),e['osm'] in MAIN),gap=round(float(np.clip(v,lo,hi)),1),a=r['a'],b=r['b'],ras=round(r['ras'],1),raw=round(r['gap'],1),conf=round(r['conf'],2)) for r,v in zip(R,s)]; e['how']='image' if good>=.5 else 'weak'; nm+=1; ns+=len(R)
    steady(N); eyefix(N); ground(N); surfaces(N,rgb); json.dump(N,open(WD+'lanes.json.tmp','w'),separators=(',',':')); os.replace(WD+'lanes.json.tmp',WD+'lanes.json'); G=[x['gap'] for e in N if e.get('how') in('image','weak') for x in e['sec']]
    print(len(N),'pieces of road,',nm,'measured by picture (',sum(e.get('how')=='weak' for e in N),'weak ),',sum(e.get('how')=='eye' for e in N),'read by eye,',len(un),'too short;',ns,'sections; gap percentiles 5/25/50/75/95',np.percentile(G,[5,25,50,75,95]).round(1))
if __name__=='__main__': main()
