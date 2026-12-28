"""Registration. Four sources, four slightly different positions: OSM roads (our reference, the rider is on them), the 2023 raster (Sentinel-2 geometry, same as the satellite picture),
Google footprints, Microsoft footprints. Measured, not guessed: slide the raster until the roads lie on its dark bands / the footprints on its bright patches, on a grid, then smooth.
S(x,z) = raster position - road position; T[src](x,z) = raster position - footprint position. Footprint -> road frame: p + T - S. Raster value at road-frame (x,z) = raster(x+Sx, z+Sz)."""
import os,json,numpy as np,shapely,rasterio
from city_raster import PATH,X0,Z0,W,H,ROOT
G0X,G0Z,GS,GNX,GNZ=-7000,-9000,500,29,35   # grid nodes every 500 m
def _bilin(F,x,z):
    u=np.clip((np.asarray(x,float)-G0X)/GS,0,GNX-1.001); v=np.clip((np.asarray(z,float)-G0Z)/GS,0,GNZ-1.001); i=u.astype(int); j=v.astype(int); f=(u-i)[...,None]; g=(v-j)[...,None]
    return (F[j,i]*(1-f)+F[j,i+1]*f)*(1-g)+(F[j+1,i]*(1-f)+F[j+1,i+1]*f)*g
class Align:
    def __init__(s,F): s.F=F
    def road(s,x,z): q=_bilin(s.F['S'],x,z); return q[...,0],q[...,1]
    def foot(s,src,x,z):
        """what to add to a footprint of source G|M|O at (x,z) to bring it to the road frame"""
        if src=='O': return np.zeros_like(x,float),np.zeros_like(x,float)
        q=_bilin(s.F[src]-s.F['S'],x,z); return q[...,0],q[...,1]
def _field(px,pz,P,sign,prior,reach,minn,smooth=1.6,sigma=350.):
    """local shift on the grid: mean of P under the points moved by (dx,dz), min (sign -1) or max (+1); window = gaussian around the node; then confidence-weighted smoothing"""
    rg=np.arange(-reach,reach+.01,1.); nd=len(rg); V=np.empty((nd*nd,len(px)),np.float32)
    fx,fz=px-X0-.5,pz-Z0-.5
    for k,(a,b) in enumerate((a,b) for b in rg for a in rg):
        u,v=fx+prior[0]+a,fz+prior[1]+b; i=np.clip(u.astype(np.int32),0,P.shape[1]-2); j=np.clip(v.astype(np.int32),0,P.shape[0]-2); f=(u-i).astype(np.float32); g=(v-j).astype(np.float32)
        V[k]=(P[j,i]*(1-f)+P[j,i+1]*f)*(1-g)+(P[j+1,i]*(1-f)+P[j+1,i+1]*f)*g
    # accumulate per 100 m cell first, then gaussian windows on cells: fast
    c=100.; ci=((px-G0X)/c).astype(int); cj=((pz-G0Z)/c).astype(int); nx,nz=int((GNX-1)*GS/c)+1,int((GNZ-1)*GS/c)+1; key=np.clip(cj,0,nz-1)*nx+np.clip(ci,0,nx-1)
    N=np.bincount(key,minlength=nx*nz).reshape(nz,nx).astype(float); A=np.stack([np.bincount(key,V[k],nx*nz).reshape(nz,nx) for k in range(nd*nd)])
    gx=G0X+(np.arange(nx)+.5)*c; gz=G0Z+(np.arange(nz)+.5)*c; WX=np.exp(-.5*((G0X+np.arange(GNX)*GS)[:,None]-gx[None])**2/sigma**2); WZ=np.exp(-.5*((G0Z+np.arange(GNZ)*GS)[:,None]-gz[None])**2/sigma**2)
    n=WZ@N@WX.T; M=np.einsum('ja,kab,ib->kji',WZ,A,WX)/np.maximum(n,1e-9); F=np.zeros((GNZ,GNX,2)); C=np.zeros((GNZ,GNX))
    for j in range(GNZ):
        for i in range(GNX):
            if n[j,i]<minn: continue
            m=sign*M[:,j,i].reshape(nd,nd); q=np.unravel_index(m.argmax(),m.shape)
            def ref(v,k):
                if k in(0,nd-1): return 0.
                a,b,c_=v[k-1],v[k],v[k+1]; d=a-2*b+c_; return .5*(a-c_)/d if d else 0.
            F[j,i]=rg[q[1]]+ref(m[q[0]],q[1])+prior[0],rg[q[0]]+ref(m[:,q[1]],q[0])+prior[1]
            C[j,i]=min(n[j,i],8*minn)*max(m.max()-np.median(m),0)**2*(.2 if 0 in q or nd-1 in q else 1)
    med=np.array([np.average(np.sort(F[...,k][C>0]),weights=None) if (C>0).any() else prior[k] for k in(0,1)]); med=np.array([np.median(F[...,k][C>0]) if (C>0).any() else prior[k] for k in(0,1)])
    bad=np.hypot(*(F-med).transpose(2,0,1))>4.5; C[bad]=0
    D=np.exp(-.5*((np.arange(GNX)[:,None]-np.arange(GNX)[None])/smooth*1.6)**2); E=np.exp(-.5*((np.arange(GNZ)[:,None]-np.arange(GNZ)[None])/smooth*1.6)**2); base=np.median(C[C>0])*.03 if (C>0).any() else 1
    S=np.stack([(E@(C*F[...,k])@D.T+base*med[k])/(E@C@D.T+base) for k in(0,1)],-1); return S,C,med
def compute(edges,foot,verbose=True):
    """edges: roads.json edges; foot: {'G':geoms,'M':geoms} already in local metres"""
    with rasterio.open(PATH) as r: P=r.read(1,out_shape=(H//2,W//2),resampling=rasterio.enums.Resampling.average).astype(np.float32)/250
    ls=[shapely.LineString(np.array(e['pts']).reshape(-1,3)[:,[0,2]]) for e in edges if e['cls'] in('residential','living_street','unclassified','tertiary') and e['len']>12]
    n=np.array([int(l.length//3) for l in ls]); c=shapely.get_coordinates(shapely.line_interpolate_point(np.repeat(ls,n),np.concatenate([np.arange(k)*3+1.5 for k in n])))
    near=np.maximum.reduce([P[np.clip((c[:,1]-Z0+b).astype(int),0,H//2-1),np.clip((c[:,0]-X0+a).astype(int),0,W//2-1)] for a in(-12,0,12) for b in(-12,0,12)]); c=c[near>.45]
    F={}; F['S'],C,m=_field(c[:,0],c[:,1],P,-1,(2.,-1.),6,250)
    if verbose: print('align: raster-road median',np.round(m,2),'points',len(c))
    for s,pr in(('G',(-2.,-1.)),('M',(-4.,-3.))):
        g=foot[s]; a=shapely.area(g); g=g[(a>30)&(a<2500)]; b=shapely.bounds(g); pts=[]
        for q in(np.linspace(.12,.88,5)):
            for t in np.linspace(.12,.88,5): pts.append(np.column_stack((b[:,0]+(b[:,2]-b[:,0])*q,b[:,1]+(b[:,3]-b[:,1])*t)))
        p=np.concatenate(pts); ok=shapely.contains_xy(np.tile(g,25),p[:,0],p[:,1]); p=p[ok]; F[s],C2,m=_field(p[:,0],p[:,1],P,1,pr,5,400)
        if verbose: print('align: raster-footprint',s,'median',np.round(m,2),'points',len(p))
    return Align(F)
