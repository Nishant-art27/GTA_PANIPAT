"""Lane measurement from the 2023 presence raster (registered to the roads). For every road edge, every metre along it, a cross-section of 16 m to both sides:
1 find the dark valley of the lane next to the mapped line, 2 walk out to the building line on both sides (half way up to the roof brightness), 3 median along the edge.
A lane narrower than the raster can resolve still darkens it: its width is then the "missing brightness" divided by the brightness of the roofs (independent of blur).
gap = wall to wall. measure() -> array per edge: left, right (m from the MAPPED centreline, nan = no building line there), share of length with a building line left/right, gap (nan = not measured), valley offset, contrast."""
import os,numpy as np,shapely
import city_raster as cr
DM=16.; D=np.arange(-DM,DM+.01,.5); ND=len(D); MID=ND//2
def pick(A,ox,oz,x,z):
    u=(x-ox)*2-.5; v=(z-oz)*2-.5; i=np.clip(u.astype(np.int32),0,A.shape[1]-2); j=np.clip(v.astype(np.int32),0,A.shape[0]-2); f=(u-i).astype(np.float32); g=(v-j).astype(np.float32); return ((A[j,i]*(1-f)+A[j,i+1]*f)*(1-g)+(A[j+1,i]*(1-f)+A[j+1,i+1]*f)*g)/250
def measure(RD,al,T=1000.,step=1.,sel=None):
    n=len(RD.line); out=np.full((n,9),np.nan); L=RD.len; mid=shapely.get_coordinates(shapely.line_interpolate_point(RD.line,.5,normalized=True)); key=np.floor(mid/T).astype(int); o=np.lexsort((key[:,0],key[:,1])); ch=np.flatnonzero(np.r_[True,(np.diff(key[o],axis=0)!=0).any(1),True]); use=(L>=7) if sel is None else sel&(L>=7)
    for a,b in zip(ch[:-1],ch[1:]):
        I=o[a:b]; I=I[use[I]]
        if not len(I): continue
        kx,kz=key[I[0]]; x0,z0=kx*T-200,kz*T-200; A=cr.window(x0,z0,x0+T+400,z0+T+400,(1,))[0]
        e=np.minimum(5.,L[I]*.2); m=np.clip(((L[I]-2*e)/step).astype(int),4,300); idx=np.repeat(np.arange(len(I)),m); st=np.r_[0,np.cumsum(m)[:-1]]; t=(np.arange(len(idx))-st[idx]+.5)/m[idx]; s=e[idx]+t*(L[I]-2*e)[idx]; ln=RD.line[I[idx]]; p=shapely.get_coordinates(shapely.line_interpolate_point(ln,s)); q=shapely.get_coordinates(shapely.line_interpolate_point(ln,np.minimum(s+.6,L[I][idx])))-shapely.get_coordinates(shapely.line_interpolate_point(ln,np.maximum(s-.6,0))); q/=np.maximum(np.hypot(q[:,0],q[:,1]),1e-6)[:,None]; N=np.column_stack((q[:,1],-q[:,0]))   # left hand when walking a->b
        sx,sz=al.road(p[:,0],p[:,1]); V=pick(A,x0,z0,(p[:,0]+sx)[:,None]+N[:,0,None]*D,(p[:,1]+sz)[:,None]+N[:,1,None]*D)
        mean=np.add.reduceat(V,st,0)/m[:,None]; c=mean+.012*np.abs(D); w=np.abs(D)<=3.5; k0=np.flatnonzero(w)[0]+np.argmin(c[:,w],1)   # valley of the lane
        K=k0[idx]; J=np.arange(17); r=np.arange(len(K))[:,None]; VR=V[r,np.clip(K[:,None]+J,0,ND-1)]; VL=V[r,np.clip(K[:,None]-J,0,ND-1)]; vm=np.minimum(VR[:,0],V[r[:,0],np.clip(K+1,0,ND-1)]); res=[]; eq=[]
        far=lambda X,sg:V[r,np.clip(K[:,None]+sg*np.arange(26),0,ND-1)]
        for sg in(1,-1):
            X=far(None,sg); w5=np.lib.stride_tricks.sliding_window_view(np.pad(X,((0,0),(0,8)),'edge'),9,1).max(2); hit=(X>=(w5+vm[:,None])/2)&(w5>.36)&(w5>1.35*vm[:,None]+.02); f=np.where(hit.any(1),hit.argmax(1),-1); c1=np.maximum(f,1); a1=X[r[:,0],c1]; a0=X[r[:,0],c1-1]; pl=w5[r[:,0],c1]; h=(pl+vm)/2; fr=np.clip((h-a0)/np.maximum(a1-a0,1e-3),0,1); res.append(np.where(f>0,(c1-1+fr)*.5,np.nan)); y=np.clip(pl[:,None]-X[:,:15],0,None); y[:,0]*=.5; stop=np.arange(15)[None]>(c1+5)[:,None]; y[stop]=0; eq.append(np.where(f>0,y.sum(1)*.5/np.maximum(pl,.1),np.nan))
        def med(R,q=.5):
            g=~np.isnan(R); cn=np.bincount(idx[g],minlength=len(I)); z=np.lexsort((R[g],idx[g])); v=R[g][z]; s0=np.r_[0,np.cumsum(cn)[:-1]]; h=cn>=np.maximum(3,.2*m); u=np.full(len(I),np.nan); u[h]=v[(s0[h]+q*(cn[h]-1)).astype(int)]; return u,cn/m
        off=D[k0]; R_,sR=med(res[0]); L_,sL=med(res[1]); g,_=med(res[0]+res[1]); q,_=med(eq[0]+eq[1]); pl=np.maximum(np.nanmax(mean,1),.05)
        narrow=np.isnan(g)|(g<6.5); G=np.where(narrow&~np.isnan(q),.5*np.nan_to_num(g,nan=0)+.5*q,g); G=np.where(np.isnan(g),q,G)
        k=np.where(~np.isnan(g)&(g>.1),G/np.maximum(g,.1),1); out[I]=np.column_stack((R_*k+off,L_*k-off,sR,sL,G,off,1-mean[np.arange(len(I)),k0]/pl,g,q))
    return out
