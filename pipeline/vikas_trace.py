"""House by house tracing of Vikas Nagar + Nangal Kheri from the satellite picture (13 Feb 2025, 0.26 m per pixel) and the yearly height raster (Open Buildings 2.5D, CC BY 4.0) -> data/work/vikas/plots.json, still in the picture frame.
1 blocks between the measured lanes (vikas_lanes.py)   2 every block is cut again and again along the strongest straight line (parapet, shadow, height step) = plots
3 what a roof looks like is learnt from the plots where the height raster is sure, then every plot is judged from the picture   4 pieces of one roof are merged, street strips dropped   5 corrections by eye (FIX)
Run order: vikas_lanes.py, vikas_trace.py, vikas_houses.py, vikas_export.py.   needs numpy opencv shapely scikit-learn"""
import sys,os,json,math,time,collections,numpy as np,cv2,shapely
from shapely.ops import polygonize,unary_union
from vikas_lanes import load,WD,RES,X0,Z0,X1,Z1
from geo import *
T0=time.time(); log=lambda *a:print(f'[{time.time()-T0:5.1f}s]',*a,flush=True)
AREA=shapely.box(-392,2886,880,4400).difference(shapely.box(-36,2800,1000,3388)).difference(shapely.box(405,4205,1010,4460))     # colony + village; the NFL township is done by hand (vikas_town.py), the BBMB township keeps the city data
# ---------------------------------------------------------------- pictures
def layers():
    rgb,H=load(); lab=cv2.cvtColor(rgb.astype(np.float32)/255,cv2.COLOR_RGB2LAB); r,g,b=[rgb[...,i].astype(np.float32) for i in range(3)]; ls=cv2.GaussianBlur(lab,(0,0),1.0); ex=2*g-r-b
    G=cv2.GaussianBlur(lab[...,0],(0,0),.8); g0=cv2.GaussianBlur(cv2.GaussianBlur(lab,(0,0),.8)[...,0],(0,0),1.0); gx,gz=cv2.Sobel(g0,cv2.CV_32F,1,0),cv2.Sobel(g0,cv2.CV_32F,0,1)
    return dict(rgb=rgb,lab=lab,soft=cv2.GaussianBlur(lab,(0,0),.8),H=H,h=H[0]*np.minimum(1,H[3]),sh=ls[...,0]<33,gr=(cv2.GaussianBlur(ex,(0,0),1.0)>13)&(ls[...,1]<-4)&(ls[...,0]<62),ex=ex,gm=np.hypot(cv2.Sobel(G,cv2.CV_32F,1,0),cv2.Sobel(G,cv2.CV_32F,0,1)),
        L30=cv2.blur(lab[...,0],(121,121)),b30=cv2.blur(lab[...,2],(121,121)),GM=np.hypot(gx,gz),GA=np.degrees(np.arctan2(gz,gx))%90)
def px(P): return (np.array(P)-(X0,Z0))/RES
def poly_mask(P,pad=0):
    r=px(P); a=np.floor(r.min(0)).astype(int)-1-pad; b=np.ceil(r.max(0)).astype(int)+1+pad; m=np.zeros((b[1]-a[1],b[0]-a[0]),np.uint8); cv2.fillPoly(m,[np.round((r-a)*16).astype(np.int32)],1,shift=4); return a,b,m.astype(bool)
# ---------------------------------------------------------------- blocks and cuts
def frame(Q,B,L):
    r=px(Q.exterior.coords); a=np.maximum(np.floor(r.min(0)).astype(int),0); b=np.minimum(np.ceil(r.max(0)).astype(int)+1,(L['rgb'].shape[1],L['rgb'].shape[0])); m=np.zeros((b[1]-a[1],b[0]-a[0]),np.uint8); cv2.fillPoly(m,[np.round(r-a).astype(np.int32)],1); m=m.astype(bool); sl=np.s_[a[1]:b[1],a[0]:b[0]]
    w=np.minimum(L['GM'][sl][m],60); w[w<14]=0; hist=np.bincount((L['GA'][sl][m]*2).astype(int)%180,weights=w,minlength=180); k=cv2.getGaussianKernel(17,3)[:,0]; hs=np.convolve(np.r_[hist[-8:],hist,hist[:8]],k,'valid'); th=(np.argmax(hs)+.5)/2; th=th-90 if th>45 else th
    e=np.array(B.exterior.coords); d=np.diff(e,axis=0); l=np.hypot(*d.T); an=np.degrees(np.arctan2(d[:,1],d[:,0]))
    def near(c): q=(an-c+90)%180-90; s=(np.abs(q)<7)&(l>6); return c+(np.average(q[s],weights=l[s]) if s.any() and l[s].sum()>25 else 0)
    au,av=math.radians(near(th)),math.radians(near(th+90)); return np.array([math.cos(au),math.sin(au)]),np.array([math.cos(av),math.sin(av)])
def blocks():
    st=[]
    for e in json.load(open(WD+'lanes.json')):
        q=np.array(e['Q']); q=q[np.r_[True,np.hypot(*np.diff(q,axis=0).T)>.05]]
        if len(q)<2: continue
        df=11 if e['cls'] in('trunk','motorway') else 2.6 if e['cls']=='tertiary' else 1.5; lo=lambda v:max(1.1,min(v*.85,df*3)) if v is not None else df
        st.append((shapely.LineString(q),lo(e['l']),lo(e['r'])) if not e.get('extra') else (shapely.LineString(q),e['W']/2+.3,e['W']/2+.3))
    fr=shapely.box(X0+15,Z0+15,X1-15,Z1-15); bands=[]
    for ln,l,r in st:
        for w,sd in((l,1),(r,-1)):
            try: bands.append(ln.buffer(w*sd,single_sided=True,join_style='mitre',mitre_limit=2))
            except Exception: bands.append(ln.buffer(w,cap_style='flat'))
    T=shapely.STRtree(bands); out=[]
    for B in polygonize(unary_union([s[0] for s in st]+[fr.exterior])):
        if not 90<B.area<150000: continue
        q=B.difference(unary_union([bands[i] for i in T.query(B)]).buffer(.02)).buffer(-.05)
        for g in getattr(q,'geoms',[q]):
            if g.geom_type=='Polygon' and g.area>40: out.append((shapely.Polygon(g.exterior).simplify(.15),B))
    return out
def sample(a,o,U,V,nu,nv):
    u=(np.arange(nu)+.5)*RES; v=(np.arange(nv)+.5)*RES; X=o[0]+U[0]*u[None]+V[0]*v[:,None]; Z=o[1]+U[1]*u[None]+V[1]*v[:,None]; return cv2.remap(a,((X-X0)/RES-.5).astype(np.float32),((Z-Z0)/RES-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
def evidence(I,hh):
    def ax(I,hh):
        f=lambda k:np.roll(I,-k,1); d=cv2.blur(np.linalg.norm(f(2)-np.roll(I,2,1),axis=2),(1,5)); c=cv2.blur(np.abs(I[...,0]-(f(3)[...,0]+np.roll(I,3,1)[...,0])/2),(1,5)); s=np.abs(np.roll(hh,-4,1)-np.roll(hh,4,1))
        e=np.minimum(1,d/22)*.6+np.minimum(1,c/14)*.6+np.minimum(1,s/2.5)*.45; e[:,:3]=0; e[:,-3:]=0; return np.minimum(1,np.maximum(e,.92*np.maximum(np.roll(e,1,1),np.roll(e,-1,1))))
    return ax(I,hh),ax(I.transpose(1,0,2),hh.T).T
def cut(ev,eh,mask,box0,out,minw=3.0,t0=.25,gn=.9):
    st=[box0]
    while st:
        u0,u1,v0,v1=st.pop(); m=mask[v0:v1,u0:u1]; A=m.sum()*RES*RES
        if A<8: continue
        best=None; mn=int(minw/RES)
        for ax in(0,1):
            e=(ev if ax==0 else eh)[v0:v1,u0:u1]; n=(u1-u0) if ax==0 else (v1-v0)
            if n<2*mn+1: continue
            ms=m.sum(ax).astype(float); S=np.where(ms>4,(e*m).sum(ax)/np.maximum(ms,1),0); c=np.arange(mn,n-mn); base=min(max(np.median(S[c]) if len(c)>8 else .3,.18),.42); sc=(S[c]-base)*np.sqrt(np.minimum(ms[c]*RES,25)/8)*(ms[c]>.5*ms.max()); k=int(np.argmax(sc))
            if best is None or sc[k]>best[0]: best=(sc[k],ax,int(c[k]))
        t=t0*(1 if A>260 else 1+(260-A)/260*gn)*(.55 if A>420 else 1)
        if best and best[0]>t: _,ax,c=best; st+=[(u0,u0+c,v0,v1),(u0+c,u1,v0,v1)] if ax==0 else [(u0,u1,v0,v0+c),(u0,u1,v0+c,v1)]
        else: out.append((u0,u1,v0,v1))
def trim(box,I,ev,eh,mask):
    """street side of a plot: cut off the dark lane / the lit front wall that the slanted view shows in front of the roof"""
    u0,u1,v0,v1=box; H_,W_=mask.shape; Ld=I[...,0]<33; k=3
    rim=dict(n=v0<k or mask[max(0,v0-k),u0:u1].mean()<.4,s=v1>H_-k or mask[min(H_-1,v1+k-1),u0:u1].mean()<.4,w=u0<k or mask[v0:v1,max(0,u0-k)].mean()<.4,e=u1>W_-k or mask[v0:v1,min(W_-1,u1+k-1)].mean()<.4)
    for side in 'nswe':
        if not rim[side]: continue
        ax=side in 'we'; L=(u1-u0) if ax else (v1-v0); mx=min(14,int(L*.35))
        if mx<3: continue
        sub=np.s_[v0:v1,u0:u1]; e=(ev if ax else eh)[sub]; dk=Ld[sub]; m=mask[sub].astype(bool); a=0 if ax else 1; s=np.maximum(m.sum(a),1); E_=np.where(m,e,0).sum(a)/s; D=np.where(m,dk,0).sum(a)/s
        if side in 'se': E_=E_[::-1]; D=D[::-1]
        inner=D[mx:mx+12].mean() if L>mx+4 else D.mean(); best=0;sc=0
        for j in range(1,mx+1):
            v=E_[j]*(.5+max(0,D[:j].mean()-inner)); v=max(v,E_[j]*.62) if side in 'se' and j<=8 else v
            if v>sc: sc=v;best=j
        if sc>.33:
            if side=='n': v0+=best
            elif side=='s': v1-=best
            elif side=='w': u0+=best
            else: u1-=best
    return (u0,u1,v0,v1)
def cell(b,box):
    o,U,V=b['org'],b['U'],b['V']; u0,u1,v0,v1=box; g=shapely.Polygon([o+U*u*RES+V*v*RES for u,v in((u0,v0),(u1,v0),(u1,v1),(u0,v1))]).intersection(b['Q']); return max((k for k in getattr(g,'geoms',[g]) if k.geom_type=='Polygon'),key=lambda k:k.area,default=None)
def do_block(Q,B,L):
    U,V=frame(Q,B,L); A=np.linalg.inv(np.c_[U,V]); r=np.array(Q.exterior.coords)@A.T; o=r.min(0); n=np.ceil((r.max(0)-o)/RES).astype(int); org=np.c_[U,V]@o
    if n.min()<10: return None
    I=sample(L['soft'],org,U,V,*n); mask=np.zeros((n[1],n[0]),np.uint8); cv2.fillPoly(mask,[np.round((r-o)/RES).astype(np.int32)],1); ev,eh=evidence(I,sample(L['h'],org,U,V,*n)); out=[]; cut(ev,eh,mask,(0,n[0],0,n[1]),out); b=dict(org=org,U=U,V=V,n=n,Q=Q,cells=[])
    for box in out:
        box=tuple(int(v) for v in trim(box,I,ev,eh,mask))
        if box[1]-box[0]<6 or box[3]-box[2]<6: continue
        g=cell(b,box)
        if g is not None and g.area>5: b['cells'].append((box,g))
    return b
# ---------------------------------------------------------------- what a plot looks like
def features(g,L):
    P=list(g.exterior.coords)[:-1]; a,b,m=poly_mask(P); a=np.maximum(a,0); sl=np.s_[a[1]:b[1],a[0]:b[0]]; q=L['lab'][sl]; m=m[:q.shape[0],:q.shape[1]]
    if m.sum()<20: return None
    s,gg=L['sh'][sl],L['gr'][sl]; lit=m&~s&~gg; lit=lit if lit.sum()>20 else m; v=q[lit]; hh=L['H'][:,sl[0],sl[1]][:,m]; med=np.median(v,0)
    return dict(L=float(med[0]),a=float(med[1]),b=float(med[2]),sh=float(s[m].mean()),gr=float(gg[m].mean()),pr=[float(x) for x in hh[3:].mean(1)],h=[float(x) for x in np.median(hh[:3],1)],A=g.area,rgb=[int(x) for x in np.median(L['rgb'][sl][lit],0)])
def texture(g,L):
    a,b,m=poly_mask(list(g.exterior.coords)[:-1],16); rgb=L['rgb']
    if a.min()<0 or b[0]>rgb.shape[1] or b[1]>rgb.shape[0] or m.sum()<20: return None
    sl=np.s_[a[1]:b[1],a[0]:b[0]]; q=L['lab'][sl]; s=L['sh'][sl]; gm=L['gm'][sl]; lit=m&~s; v=q[lit] if lit.sum()>12 else q[m]; f=[*np.percentile(v[:,0],[10,50,90]),*np.percentile(v[:,1],[15,50,85]),*np.percentile(v[:,2],[15,50,85]),v[:,0].std(),v[:,1].std(),v[:,2].std(),s[m].mean(),L['gr'][sl][m].mean(),gm[m].mean(),np.percentile(gm[m],80),L['ex'][sl][m].mean(),(v[:,2]-v[:,1]).mean()]
    for dx,dz,n in((-.38,-1,14),(-1,-.3,10),(0,1,7),(1,0,8)):      # shadow thrown to the north / west, lit front walls to the south / east
        r=np.zeros_like(m)
        for k in range(3,n): r|=np.roll(np.roll(m,int(round(dx*k)),1),int(round(dz*k)),0)
        r&=~m; f+=[s[r].mean() if r.any() else 0,q[...,0][r].mean() if r.any() else 0]
    k=cv2.erode(m.astype(np.uint8),np.ones((5,5),np.uint8)).astype(bool); f+=[(q[k][:,0].std() if k.sum()>10 else 0),np.sqrt(m.sum())*RES,L['L30'][sl][m].mean(),L['b30'][sl][m].mean(),v[:,0].mean()-L['L30'][sl][m].mean(),v[:,2].mean()-L['b30'][sl][m].mean()]; return f
def judge(BL,L):
    from sklearn.ensemble import ExtraTreesClassifier
    from sklearn.model_selection import cross_val_predict
    X=[];pr=[];hm=[];K=[]
    for b in BL:
        for c in b['cells']:
            f,q=texture(c['g'],L),c['f']
            if f is None: c['rf']=.5; continue
            X.append(f); pr.append(q['pr']); hm.append(np.mean(q['h'])); K.append(c)
    X=np.array(X,np.float32); pr=np.array(pr); hm=np.array(hm); y=np.where((pr.min(1)>.6)&(hm>3.2),1,np.where((pr.max(1)<.12)&(hm<1.2),0,-1)); k=y>=0; m=ExtraTreesClassifier(300,min_samples_leaf=3,max_features=.4,class_weight='balanced',n_jobs=3,random_state=1); cv=cross_val_predict(m,X[k],y[k],cv=5,method='predict_proba')[:,1]
    log('roof classifier: trained on',(y==1).sum(),'sure roofs +',(y==0).sum(),'sure open plots; cross-validated',f'{((cv>.5)==(y[k]==1)).mean():.1%}'); m.fit(X[k],y[k]); p=m.predict_proba(X)[:,1]; p[k]=cv
    for c,v in zip(K,p): c['rf']=float(v)
def cls(c,N):
    pm=max(c['pr'][:2]); h=c['hm']=float(np.mean(c['h'][:2])); rf,sh,gr=c['rf'],c['sh'],c['gr']; u0,u1,v0,v1=c['box']; w,d=(u1-u0)*RES,(v1-v0)*RES; mn=min(w,d)
    if (d<2.7 and (v0<4 or v1>N[1]-4) and w>d) or (w<2.7 and (u0<4 or u1>N[0]-4) and d>w): return 'street'
    op='G' if gr>.42 else 'O'
    if gr>.7 and not(pm>.65 and h>4): return 'G'
    if mn<3.6: return 'B' if pm>=.58 and h>=3.2 and rf>.3 else op
    if pm>=.55: return 'B' if (rf>.3 or h>5) and h>=2 else op
    if pm>=.4: return 'B' if rf>.62 and sh<.5 and gr<.35 and mn>=4 and h>=2.4 else op
    return 'B' if rf>.86 and sh<.38 and gr<.22 and mn>=4.5 and w*d>=30 else op
def merge(b,L):
    cs=[dict(box=c['box'],rf=c['rf'],cells=1,**c['f']) for c in b['cells']]; N=b['n']
    for c in cs: c['k']=cls(c,N)
    ar=lambda q:(q[1]-q[0])*(q[3]-q[2]); st=[c for c in cs if c['k']=='street']; cs=[c for c in cs if c['k']!='street']
    def cost(a,q):
        A,B=a['box'],q['box']; du=min(A[1],B[1])-max(A[0],B[0]); dv=min(A[3],B[3])-max(A[2],B[2])
        if q['k']!=a['k'] or not((du>=0 and dv>8) or (dv>=0 and du>8)): return None
        u=(min(A[0],B[0]),max(A[1],B[1]),min(A[2],B[2]),max(A[3],B[3])); mis=(ar(u)-ar(A)-ar(B))/ar(u); w,d=(u[1]-u[0])*RES,(u[3]-u[2])*RES; sl=min(A[1]-A[0],A[3]-A[2],B[1]-B[0],B[3]-B[2])*RES<3.7 or min(a['A'],q['A'])<24
        if mis>(.3 if sl else .1) or (a['k']=='B' and (w*d>(330 if sl else 170) or max(w,d)/min(w,d)>4.2)): return None
        c=abs(a['hm']-q['hm'])*4+np.hypot(np.hypot(a['L']-q['L'],2*(a['a']-q['a'])),1.5*(a['b']-q['b']))+mis*40+w*d/40-(14 if sl else 0)-(12 if a['k']!='B' else 0)
        if c>11 or any(k is not a and k is not q and min(u[1],k['box'][1])-max(u[0],k['box'][0])>3 and min(u[3],k['box'][3])-max(u[2],k['box'][2])>3 for k in cs): return None
        return c,u
    while True:
        best=None
        for i,a in enumerate(cs):
            for j in range(i+1,len(cs)):
                r=cost(a,cs[j]) if a['box'][1]>=cs[j]['box'][0]-1 and cs[j]['box'][1]>=a['box'][0]-1 and a['box'][3]>=cs[j]['box'][2]-1 and cs[j]['box'][3]>=a['box'][2]-1 else None
                if r and (best is None or r[0]<best[0]): best=(r[0],i,j,r[1])
        if best is None: break
        _,i,j,u=best; a,q=cs[i],cs[j]; wa,wq=a['A'],q['A']; m={k:(a[k]*wa+q[k]*wq)/(wa+wq) for k in('L','a','b','sh','gr','hm','rf')}
        m.update(box=u,A=wa+wq,k=a['k'],cells=a['cells']+q['cells'],pr=[max(x,y) for x,y in zip(a['pr'],q['pr'])],h=[(x*wa+y*wq)/(wa+wq) for x,y in zip(a['h'],q['h'])],rgb=(a if wa>=wq else q)['rgb']); cs=[c for k,c in enumerate(cs) if k not in(i,j)]+[m]
    out=[]
    for c in cs+st:
        g=cell(b,c['box'])
        if g is None: continue
        f=features(g,L) or {}; c.update({k:f[k] for k in('L','a','b','sh','gr','pr','h','rgb') if k in f}); c['hm']=float(np.mean(c['h'][:2])); c['A']=g.area; out.append(dict(p=[[round(x,2),round(z,2)] for x,z in list(g.exterior.coords)[:-1]],**{k:([round(x,2) for x in v] if isinstance(v,list) else round(v,2) if isinstance(v,float) else v) for k,v in c.items()}))
    return out
if __name__=='__main__':
    L=layers(); log('pictures'); BL=[]
    for Q,B in blocks():
        if not AREA.contains(Q.representative_point()): continue
        b=do_block(Q,B,L)
        if b and b['cells']:
            b['cells']=[dict(box=x,g=g,f=f) for x,g in b['cells'] if (f:=features(g,L))]; BL.append(b)
    U=unary_union([b['Q'].buffer(2.6,join_style='mitre') for b in BL]).buffer(-1.2); json.dump([[[round(x,2),round(z,2)] for x,z in p.simplify(.6).exterior.coords[:-1]] for p in getattr(U,'geoms',[U])],open(WD+'blocks_area.json','w'))   # everything generic inside is replaced
    log(len(BL),'blocks,',sum(len(b['cells']) for b in BL),'pieces'); judge(BL,L); out=[]
    for i,b in enumerate(BL): out+=[dict(bi=i,**c) for c in merge(b,L)]
    json.dump(out,open(WD+'plots.json.tmp','w')); os.replace(WD+'plots.json.tmp',WD+'plots.json'); A=[c['A'] for c in out if c['k']=='B']; log(collections.Counter(c['k'] for c in out),'house area',np.percentile(A,[5,25,50,75,95]).round())
