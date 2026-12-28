"""Plots from the 2023 presence raster. Every road-bounded block is turned into its own street direction and cut, again and again, along the straight line with the strongest visible seam
(dark line between two roofs, step in brightness or height, side of a mapped footprint). What remains are rectangles with shared (party) walls; only those the raster supports are kept.
So positions, gaps, empty plots and most plot borders are OBSERVED (0.5 m pixels, about 4 m true resolution); where no seam is visible a long front is cut to a typical width (estimate)."""
import numpy as np,shapely,rasterio
from rasterio import features
import city_raster as cr
R=.5
def orient(P,xz_edges,ew=.6):
    """street direction in degrees mod 90 from the brightness gradients of the raster patch plus the block outline"""
    Q=(P[:-2,:-2]+P[1:-1,:-2]*2+P[2:,:-2]-P[:-2,2:]-P[1:-1,2:]*2-P[2:,2:]); K=(P[:-2,:-2]+P[:-2,1:-1]*2+P[:-2,2:]-P[2:,:-2]-P[2:,1:-1]*2-P[2:,2:]); m=Q*Q+K*K; a=np.arctan2(K,Q); z=(m*np.exp(4j*a)).sum(); z=z/max(m.sum(),1e-9)
    if xz_edges is not None and len(xz_edges):
        d=np.diff(xz_edges,axis=0); L=np.hypot(d[:,0],d[:,1]); a=np.arctan2(d[:,1],d[:,0]); z=z+ew*(L*np.exp(4j*a)).sum()/max(L.sum(),1e-9)
    return np.degrees(np.angle(z))/4
def sample(A,ox,oz,X,Z):
    u=(X-ox)/R-.5; v=(Z-oz)/R-.5; i=np.clip(u.astype(np.int32),0,A[0].shape[1]-2); j=np.clip(v.astype(np.int32),0,A[0].shape[0]-2); f=(u-i).astype(np.float32); g=(v-j).astype(np.float32); return [(Q[j,i]*(1-f)+Q[j,i+1]*f)*(1-g)+(Q[j+1,i]*(1-f)+Q[j+1,i+1]*f)*g for Q in A]
def seams(P,Hh):
    """seam strength for cuts along rows-direction (vertical lines, axis 1) and column direction"""
    def one(P,Hh):
        S=np.zeros_like(P); w=P.shape[1]
        for k in(3,5,8):
            if w>2*k+1: S[:,k:-k]=np.maximum(S[:,k:-k],(np.minimum(P[:,:-2*k],P[:,2*k:])*.6+np.maximum(P[:,:-2*k],P[:,2*k:])*.4)-P[:,k:-k])
        if w>5: S[:,2:-2]+=.35*np.abs(P[:,4:]-P[:,:-4])+.018*np.minimum(np.abs(Hh[:,4:]-Hh[:,:-4]),5)
        T=S.copy(); T[:,1:-1]=.5*S[:,1:-1]+.25*(S[:,:-2]+S[:,2:]); return T
    return one(P,Hh),one(P.T,Hh.T).T
def cut_block(P,Hh,N,M,ind=False,Sx=None,Sz=None,snap=4):
    """rectangles (r0,r1,c0,c1) in the rotated patch. M: allowed ground. ind: industrial (bigger units). snap: a dark margin narrower than this many pixels is blur, the wall goes to the line"""
    h,w=P.shape; Sv,Sh=seams(P,Hh)
    if Sx is not None: Sv=Sv+Sx; Sh=Sh+Sz
    m=M.astype(np.float32); PM=P*m; z0=lambda A:np.pad(np.cumsum(A,0),((1,0),(0,0))); z1=lambda A:np.pad(np.cumsum(A,1),((0,0),(1,0))); CV=z0(Sv*m); CM=z0(m); CH=z1(Sh*m); CN=z1(m); PC=z0(PM); PR=z1(PM); IP=np.pad(np.cumsum(PC[1:],1),((1,0),(1,0))); IM=np.pad(np.cumsum(CM[1:],1),((1,0),(1,0))); IC=np.pad(np.cumsum(np.cumsum(N*m,0),1),((1,0),(1,0)))
    box=lambda I,a,b,c,d:I[b,d]-I[a,d]-I[b,c]+I[a,c]; out=[]; st=[(0,h,0,w,0)]; mw=7 if not ind else 14; small=22 if not ind else 60
    def side(v,k):   # profile (mean brightness) and mask share of the lines from one side inwards -> how many to drop
        i=np.flatnonzero(v); j=np.flatnonzero(k)
        if not len(i): return None
        q=i[0]; e=j[0] if len(j) else q; return e if q-e<snap else q
    while st:
        r0,r1,c0,c1,dep=st.pop(); dead=False
        for _ in range(4):
            H_,W_=r1-r0,c1-c0
            if H_<5 or W_<5: dead=True; break
            mc=CM[r1,c0:c1]-CM[r0,c0:c1]; mr=CN[r0:r1,c1]-CN[r0:r1,c0]; col=(PC[r1,c0:c1]-PC[r0,c0:c1])/np.maximum(mc,1); row=(PR[r0:r1,c1]-PR[r0:r1,c0])/np.maximum(mr,1); mm=mc>.12*H_; nn=mr>.12*W_
            if not mm.any() or not nn.any(): dead=True; break
            pc=np.sort(col[mm])[int(mm.sum()*.7)]; pr=np.sort(row[nn])[int(nn.sum()*.7)]; vc=(col>max(.5*pc,.17))&mm; vr=(row>max(.5*pr,.17))&nn
            a,b,c,d=side(vc,mm),side(vc[::-1],mm[::-1]),side(vr,nn),side(vr[::-1],nn[::-1])
            if None in(a,b,c,d): dead=True; break
            if not(a or b or c or d): break
            # what is trimmed away can still hold a small building
            for q in((r0,r1,c0,c0+a),(r0,r1,c1-b,c1),(r0,r0+c,c0+a,c1-b),(r1-d,r1,c0+a,c1-b)):
                if q[1]-q[0]>=8 and q[3]-q[2]>=8 and dep<30 and box(IP,*q)*.25>14 and box(IP,*q)>.12*box(IM,*q): st.append((*q,dep+6))
            r0,r1,c0,c1=r0+c,r1-d,c0+a,c1-b
        if dead: continue
        H_,W_=r1-r0,c1-c0; area=box(IM,r0,r1,c0,c1)*R*R
        if area<8: continue
        pm=box(IP,r0,r1,c0,c1)*R*R/area; full=H_*W_*R*R; best=(-1,None,None,0)
        if area>=2*small*.9 or (pm<.3 and area>30):
            T=.012 if area>900 else .03 if area>400 else .05 if area>220 else .075 if area>130 else .10 if area>70 else .15
            if ind: T=.03 if area>4000 else .06 if area>1500 else .10 if area>500 else .16
            for ax in(0,1):
                n,L=(W_,H_) if ax==0 else (H_,W_); k=min(mw,max(5,n//3))
                if n<2*k+1: continue
                if ax==0: q=CM[r1,c0+k:c1-k]-CM[r0,c0+k:c1-k]; s=(CV[r1,c0+k:c1-k]-CV[r0,c0+k:c1-k])/np.maximum(q,1)
                else: q=CN[r0+k:r1-k,c1]-CN[r0+k:r1-k,c0]; s=(CH[r0+k:r1-k,c1]-CH[r0+k:r1-k,c0])/np.maximum(q,1)
                s=s*np.clip(q/L*1.4,0,1); t=np.arange(len(s))+k; pos=np.minimum(t,n-t)*R; b=s*(1+.25*np.log2(max(n/L,.25)))-np.where(pos<4,.03,0); i=int(np.argmax(b))
                if b[i]>best[0]: best=(b[i],ax,i+k,s[i])
            long_=max(H_,W_)*R; short=min(H_,W_)*R; cnt=box(IC,r0,r1,c0,c1); force=not ind and area>150 and ((long_>17 and short>5) or area>330) and cnt>1.7
            if best[1] is not None and (best[0]>T or force):
                if best[0]<=T*.6 and force:      # nothing visible: a long front is cut to typical widths, never across the short side of a deep plot
                    ax=0 if W_>=H_ else 1; n=max(W_,H_); u=max(2,round(n*R/8.5)); best=(0,ax,int(round(n/u)),0)
                ax,i=best[1],best[2]; st+=[(r0,r1,c0,c0+i,dep+1),(r0,r1,c0+i,c1,dep+1)] if ax==0 else [(r0,r0+i,c0,c1,dep+1),(r0+i,r1,c0,c1,dep+1)]; continue
        out.append((r0,r1,c0,c1,pm,area/full))
    return out
def rot(xy,th,c): a=np.radians(th); co,si=np.cos(a),np.sin(a); d=np.asarray(xy)-c; return np.column_stack((d[:,0]*co+d[:,1]*si,-d[:,0]*si+d[:,1]*co))
def unrot(uv,th,c): a=np.radians(th); co,si=np.cos(a),np.sin(a); uv=np.asarray(uv); return np.column_stack((uv[:,0]*co-uv[:,1]*si,uv[:,0]*si+uv[:,1]*co))+c
def patch(poly,A,ox,oz,th,c):
    """rotated patch around a polygon: arrays, mask, origin (u0,v0) in the rotated frame"""
    uv=rot(shapely.get_coordinates(poly.exterior),th,c); u0,v0=np.floor(uv.min(0)*2)/2-1; u1,v1=np.ceil(uv.max(0)*2)/2+1; w,h=int((u1-u0)/R),int((v1-v0)/R); U,V=np.meshgrid(u0+(np.arange(w)+.5)*R,v0+(np.arange(h)+.5)*R); q=unrot(np.column_stack((U.ravel(),V.ravel())),th,c); B=sample(A,ox,oz,q[:,0].reshape(h,w),q[:,1].reshape(h,w))
    rp=shapely.Polygon(uv,[rot(shapely.get_coordinates(i),th,c) for i in poly.interiors]); M=features.rasterize([(rp,1)],out_shape=(h,w),transform=rasterio.Affine(R,0,u0,0,R,v0),dtype='uint8').astype(bool); return B,M,u0,v0
def halves(poly,th,c,ax,t):
    """cut a polygon along a line of the rotated frame"""
    B=4000.; q=[(-B,-B),(t,-B),(t,B),(-B,B)] if ax==0 else [(-B,-B),(B,-B),(B,t),(-B,t)]; s=[(t,-B),(B,-B),(B,B),(t,B)] if ax==0 else [(-B,t),(B,t),(B,B),(-B,B)]; out=[]
    for k in(q,s): out+=[p for p in shapely.get_parts(shapely.intersection(poly,shapely.Polygon(unrot(k,th,c)))) if p.geom_type=='Polygon' and p.area>12]
    return out
def block(poly,A,ox,oz,ind=False,foot=None,maxa=9000.,isl=False):
    """-> list of (polygon in road frame, mean presence, covered share, th, mostly-a-footprint id)"""
    out=[]; st=[(poly,None,0)]
    while st:
        p,th0,d=st.pop(); c=np.array(p.centroid.coords[0]); e=shapely.get_coordinates(p.exterior); B,M,u0,v0=patch(p,A,ox,oz,0,c)
        if M.sum()<40 or (B[0]*M).max()<.25: continue
        th=orient(B[0]*M,e if d==0 and p.area<40000 else None) ; B,M,u0,v0=patch(p,A,ox,oz,th,c); P,Hh,N=B; built=(P>.35)&M
        if built.sum()<30: continue
        if p.area>maxa and d<14:   # large land: first cut along the strongest straight gap, then look at the direction of each half again
            rr=np.flatnonzero(built.any(1)); cc=np.flatnonzero(built.any(0)); r0,r1,c0,c1=rr[0],rr[-1]+1,cc[0],cc[-1]+1; best=None
            if (r1-r0)*(c1-c0)*.25>maxa*.8 or p.area>4*maxa:
                b=built[r0:r1,c0:c1]; Q=(P*M)[r0:r1,c0:c1]
                for ax in(0,1):
                    s=Q.mean(ax); n=len(s); k=max(8,n//6)
                    if n<=2*k+2: continue
                    s=np.convolve(np.pad(s,2,'edge'),np.ones(5)/5,'valid')[k:n-k]; i=int(np.argmin(s+.05*np.abs(np.linspace(-1,1,len(s))))); v=s[i]/max(np.median(s),.02)-.15*(n/max(b.shape))
                    if best is None or v<best[0]: best=(v,ax,i+k)
                if best: ax,i=best[1:]; t=(u0+(c0+i)*R) if ax==0 else (v0+(r0+i)*R); st+=[(q,None,d+1) for q in halves(p,th,c,ax,t)]; continue
        Sx=Sz=None; ids=None
        if foot is not None and len(foot):   # mapped footprints: their sides are seams, their inside is not
            F,fid,fth=foot; k=np.flatnonzero(shapely.intersects(F,p)); k=k[np.abs((fth[k]-th+45)%90-45)<9] if len(k) else k
            if len(k):
                Sx,Sz=np.zeros_like(P),np.zeros_like(P); h,w=P.shape
                for j in k:
                    q=rot(shapely.get_coordinates(F[j].exterior),th,c); a=((q.min(0)-(u0,v0))/R).round().astype(int); b=((q.max(0)-(u0,v0))/R).round().astype(int); x0,x1,y0,y1=max(a[0],0),min(b[0],w),max(a[1],0),min(b[1],h)
                    if x1-x0<5 or y1-y0<5: continue
                    Sx[y0:y1,x0+2:x1-2]-=.05; Sz[y0+2:y1-2,x0:x1]-=.05
                    for x in(x0,x1): Sx[y0:y1,max(x-1,0):x+1]+=.07
                    for y in(y0,y1): Sz[max(y-1,0):y+1,x0:x1]+=.07
        for r0,r1,c0,c1,pm,cov in cut_block(P,Hh,N,M,ind,Sx,Sz):
            q=unrot([(u0+c0*R,v0+r0*R),(u0+c1*R,v0+r0*R),(u0+c1*R,v0+r1*R),(u0+c0*R,v0+r1*R)],th,c); q=shapely.Polygon(q); q=q if cov>.995 or (isl and cov>.72) else shapely.intersection(q,p); out.append((q,float(pm),float(cov),th))
    return out
def work(job):
    """one square of the city: blocks whose centre lies in it. job=(polygons as wkb, industrial flags, footprints wkb, ids, angles, shift dx dz)"""
    B,I,F,fid,fth,(sx,sz)=job; B=shapely.from_wkb(B); F=shapely.from_wkb(F) if len(F) else np.zeros(0,object); b=shapely.total_bounds(B); ox,oz=np.floor(b[0]+sx)-6,np.floor(b[1]+sz)-6; A=cr.window(ox,oz,np.ceil(b[2]+sx)+6,np.ceil(b[3]+sz)+6); A=[A[0].astype(np.float32)/250,A[1].astype(np.float32)/4,A[2].astype(np.float32)/2e4]; T=shapely.STRtree(F) if len(F) else None; G=[];Q=[]
    for p,i in zip(B,I):
        f=None
        if T is not None: k=T.query(p,predicate='intersects'); f=(F[k],fid[k],fth[k]) if len(k) else None
        for g,pm,cov,th in block(p,A,ox-sx,oz-sz,bool(int(i)&1),f,isl=bool(int(i)&2)):
            g=max(shapely.get_parts(g),key=lambda q:q.area) if g.geom_type!='Polygon' and not g.is_empty else g
            if g.geom_type=='Polygon' and g.area>=9: G.append(shapely.to_wkb(g)); Q.append((pm,cov,th,float(i)))
    return G,np.array(Q,np.float32).reshape(-1,4)
def run(blocks,flag,foot,al,T=1000.,procs=3,log=print,cache='data/work/plots.pkl'):
    """blocks (road frame), flag 1 industrial 2 island -> plots, attributes (presence, share inside the block, direction, flag). Squares whose input did not change come from the cache."""
    import multiprocessing as mp,hashlib,os,pickle
    ver=hashlib.md5(open(__file__,'rb').read()).digest()+str(os.path.getmtime(os.path.join(cr.ROOT,'data/raw/obt2023.tif'))).encode()
    c=shapely.get_coordinates(shapely.centroid(blocks)); key=np.floor(c/T).astype(int); o=np.lexsort((np.round(c[:,1],1),np.round(c[:,0],1),key[:,0],key[:,1])); ch=np.flatnonzero(np.r_[True,(np.diff(key[o],axis=0)!=0).any(1),True]); F,fth=foot if foot is not None else (np.zeros(0,object),np.zeros(0)); FT=shapely.STRtree(F) if len(F) else None; W=shapely.to_wkb(blocks); FW=shapely.to_wkb(F) if len(F) else F
    try: old=pickle.load(open(cache,'rb'))
    except Exception: old={}
    jobs=[];new={}
    for a,b in zip(ch[:-1],ch[1:]):
        i=o[a:b]; k=np.unique(FT.query(blocks[i],predicate='intersects')[1]) if FT is not None else np.zeros(0,int); sh=np.round(np.array(al.road(*((key[i[0]]+.5)*T))),2); h=hashlib.md5(ver+b''.join(W[i])+flag[i].tobytes()+b''.join(FW[k])+sh.tobytes()).hexdigest()
        if h in old: new[h]=old[h]
        else: jobs.append((W[i],flag[i],FW[k] if len(k) else [],np.arange(len(k)),fth[k] if len(k) else np.zeros(0),tuple(sh),h))
    log('plots:',len(new),'squares from cache,',len(jobs),'to cut'); jobs.sort(key=lambda j:-sum(map(len,j[0])))
    if jobs:
        with mp.get_context('fork').Pool(procs) as pool:
            for h,r in pool.imap_unordered(work_,jobs,1): new[h]=r
        pickle.dump(new,open(cache+'.tmp','wb')); os.replace(cache+'.tmp',cache)
    hs=sorted(new); return shapely.from_wkb(np.array([g for h in hs for g in new[h][0]],object)),np.concatenate([new[h][1] for h in hs])
def work_(j): return j[6],work(j[:6])
