"""Tiny relief painter: draws facade parts (windows, gates, railings ...) as height + colour + roughness fields and bakes them to
albedo / normal / roughness / masks. Everything is our own work, no photos of real products. y is up, units are metres."""
import numpy as np
from PIL import Image
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def srgb(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16)/255 for i in(0,2,4)],np.float32)
def _up(a,N):
    """tileable cubic-ish upsample of a small wrapped grid to N x N"""
    n=a.shape[0]; t=np.arange(N)/N*n; i=np.floor(t).astype(int); f=t-i; f=f*f*(3-2*f)
    A=a[i%n]*(1-f)[:,None]+a[(i+1)%n]*f[:,None]; m=a.shape[1]; t=np.arange(N)/N*m; j=np.floor(t).astype(int); g=t-j; g=g*g*(3-2*g)
    return A[:,j%m]*(1-g)+A[:,(j+1)%m]*g
def noise(N,fy,fx,oct=4,seed=0,gain=.5):
    """tileable value noise 0..1. fy, fx = cells over the image height / width"""
    r=np.random.default_rng(seed); s=np.zeros((N,N),np.float32); a=1; tot=0
    for o in range(oct):
        ny,nx=min(N,fy<<o),min(N,fx<<o); s+=a*_up(r.random((ny,nx)).astype(np.float32),N); tot+=a; a*=gain
    s/=tot; lo,hi=np.percentile(s,[1,99]); return np.clip((s-lo)/(hi-lo),0,1)
def blur(a,r):
    """wrapped box blur x2, r in pixels"""
    if r<1: return a
    r=int(r)
    for ax in(0,1):
        for _ in range(2):
            p=np.concatenate([np.take(a,range(-r-1,0),ax),a,np.take(a,range(0,r),ax)],ax); c=np.cumsum(p,ax,dtype=np.float64)
            n=a.shape[ax]; a=((np.take(c,range(2*r+1,2*r+1+n),ax)-np.take(c,range(0,n),ax))/(2*r+1)).astype(np.float32)
    return a
class Relief:
    def __init__(s,w,h,N=1024,seed=1):
        s.w,s.h,s.N,s.seed=w,h,N,seed; s.px=max(w,h)/N
        s.X=((np.arange(N)+.5)/N*w)[None,:].repeat(N,0).astype(np.float32); s.Y=((N-np.arange(N)-.5)/N*h)[:,None].repeat(N,1).astype(np.float32)
        s.aa=1.0*max(w,h)/N; s.H=np.zeros((N,N),np.float32); s.rgb=np.full((N,N,3),.5,np.float32); s.rough=np.full((N,N),.8,np.float32)
        s.tint=np.zeros((N,N),np.float32); s.m1=np.zeros((N,N),np.float32)     # m1 = glass mask (opaque layers) or coverage (cutouts)
        s.cut=False
    def noise(s,fy,fx,oct=4,gain=.5): s.seed+=1; return noise(s.N,fy,fx,oct,s.seed,gain)
    def put(s,cov,z,rgb=None,rough=None,tint=0.,glass=0.,over=True):
        """cov = 0..1 coverage, z = height field or number. over=False only where it is higher than what is there"""
        z=np.broadcast_to(np.asarray(z,np.float32),s.H.shape)
        if not over: cov=cov*(z>s.H)
        s.H=s.H*(1-cov)+z*cov; c3=cov[...,None]
        if rgb is not None: s.rgb=s.rgb*(1-c3)+(srgb(rgb) if isinstance(rgb,str) else np.asarray(rgb,np.float32))*c3; s.tint=s.tint*(1-cov)+tint*cov
        if rough is not None: s.rough=s.rough*(1-cov)+rough*cov
        s.m1=np.maximum(s.m1,cov) if s.cut else s.m1*(1-cov)+glass*cov
        return s
    # --- shapes -> coverage + profile
    def boxd(s,x0,y0,x1,y1): return np.maximum(np.abs(s.X-(x0+x1)/2)-(x1-x0)/2,np.abs(s.Y-(y0+y1)/2)-(y1-y0)/2)
    def rect(s,x0,y0,x1,y1,z,bevel=.004,**k):
        d=s.boxd(x0,y0,x1,y1); return s.put(np.clip(.5-d/s.aa,0,1),z-np.clip(1+d/max(bevel,1e-5),0,1)*bevel,**k)
    def sunk(s,x0,y0,x1,y1,depth,bevel=.012,**k):
        """cut a panel into what is there"""
        d=s.boxd(x0,y0,x1,y1); cov=np.clip(.5-d/s.aa,0,1); base=s.H.copy(); return s.put(cov,base-depth*np.clip(-d/bevel,0,1),**k)
    def raised(s,x0,y0,x1,y1,height,bevel=.02,**k):
        d=s.boxd(x0,y0,x1,y1); cov=np.clip(.5-d/s.aa,0,1); base=s.H.copy(); return s.put(cov,base+height*np.clip(-d/bevel,0,1),**k)
    def segd(s,x0,y0,x1,y1):
        dx,dy=x1-x0,y1-y0; t=np.clip(((s.X-x0)*dx+(s.Y-y0)*dy)/(dx*dx+dy*dy+1e-12),0,1); return np.hypot(s.X-x0-t*dx,s.Y-y0-t*dy)
    def bar(s,x0,y0,x1,y1,r,z,**k):
        """round bar with its axis at height z"""
        d=s.segd(x0,y0,x1,y1); return s.put(np.clip(.5-(d-r)/s.aa,0,1),z+np.sqrt(np.clip(r*r-d*d,0,None)),**k)
    def ring(s,cx,cy,R,r,z,**k):
        d=np.abs(np.hypot(s.X-cx,s.Y-cy)-R); return s.put(np.clip(.5-(d-r)/s.aa,0,1),z+np.sqrt(np.clip(r*r-d*d,0,None)),**k)
    def disc(s,cx,cy,R,z,dome=0.,**k):
        d=np.hypot(s.X-cx,s.Y-cy); return s.put(np.clip(.5-(d-R)/s.aa,0,1),z+dome*np.sqrt(np.clip(1-(d/R)**2,0,1)),**k)
    def poly(s,pts,z,**k):
        """filled polygon (even-odd) with soft edge"""
        inside=np.zeros(s.H.shape,bool); d=np.full(s.H.shape,1e9,np.float32)
        for (x0,y0),(x1,y1) in zip(pts,pts[1:]+pts[:1]):
            c=((y0>s.Y)!=(y1>s.Y)); 
            if abs(y1-y0)>1e-9: inside^=c&(s.X<(x1-x0)*(s.Y-y0)/(y1-y0)+x0)
            d=np.minimum(d,s.segd(x0,y0,x1,y1))
        d=np.where(inside,-d,d); return s.put(np.clip(.5-d/s.aa,0,1),z,**k)
    # --- weathering
    def mul(s,f): s.rgb*=f[...,None] if f.ndim==2 else f; return s
    def mix(s,m,rgb,rough=None,untint=1.):
        m=np.clip(m,0,1); c=srgb(rgb) if isinstance(rgb,str) else np.asarray(rgb,np.float32); s.rgb=s.rgb*(1-m[...,None])+c*m[...,None]; s.tint*=1-smooth(.55,1.,m)*untint
        if rough is not None: s.rough=s.rough*(1-m)+rough*m
        return s
    def ao(s,k=.6):
        a=np.ones(s.H.shape,np.float32)
        for r,w in((3,.9),(10,.8),(34,.6)): d=(blur(s.H,r)-s.H)/(r*s.px*1.4); a*=1-np.clip(d,0,1)*w*k
        return a
    def rust(s,amount=.3,where=None,seed=0):
        n=noise(s.N,16,16,5,91+seed+s.seed%7); m=smooth(1-amount,1-amount+.12,n)
        if where is not None: m=m*where
        if not s.cut: m=m*(1-np.clip(s.m1*3,0,1))
        return s.mix(m,np.stack([.36+.12*n,.19+.05*n,.10+.03*n],-1),.92)
    def bake(s,ao=.6,bump=1.0,out=512,slope=1.6):
        px,py=s.w/s.N,s.h/s.N; gx=(np.roll(s.H,-1,1)-np.roll(s.H,1,1))/(2*px); gy=(np.roll(s.H,1,0)-np.roll(s.H,-1,0))/(2*py)
        gx[:,0]=gx[:,1];gx[:,-1]=gx[:,-2];gy[0]=gy[1];gy[-1]=gy[-2]
        gx=np.clip(gx*bump,-slope,slope); gy=np.clip(gy*bump,-slope,slope); n=np.stack([-gx,-gy,np.ones_like(gx)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
        rgb=np.clip(s.rgb*s.ao(ao)[...,None],0,1); f=s.N//out
        def dn(a): return a.reshape(out,f,out,f,-1).mean((1,3))
        cov=s.m1[...,None] if s.cut else np.ones_like(s.m1)[...,None]; w=cov+1e-3   # colour of the bars, not of the holes
        lin=dn(rgb**2.2*w)/dn(w); n=dn(n*w)/dn(w); n/=np.linalg.norm(n,axis=-1,keepdims=True)+1e-9
        if s.cut:                                                                     # bleed colour outwards so mip levels do not pick up the background
            a=dn(cov)[...,0]; c=lin.copy(); wgt=a.copy()
            for r in(2,6,18,60): b=blur(wgt,r); cb=np.stack([blur(lin[...,i]*wgt,r) for i in range(3)],-1)/(b[...,None]+1e-4); k=np.clip(a*6,0,1)[...,None]; c=np.where((a<.02)[...,None]&(b[...,None]>1e-3),cb,c) if r==2 else np.where((a<.02)[...,None]&(np.abs(c-lin).sum(-1,keepdims=True)<1e-6)&(b[...,None]>1e-3),cb,c)
            lin=c
        return dict(rgb=np.clip(lin,0,1)**(1/2.2),nrm=n,rough=dn(s.rough[...,None])[...,0],m1=dn(s.m1[...,None])[...,0],tint=dn(s.tint[...,None])[...,0])
def shade(t,light=(-.5,.6,.62),tint=(.75,.8,.7),bg=(.25,.45,.7)):
    """preview: what a baked tile looks like in the sun"""
    L=np.array(light)/np.linalg.norm(light); c=t['rgb']**2.2; T=np.array(tint)**2.2; k=t['tint'][...,None]; c=c*(1-k)+c*T*k
    nl=np.clip(t['nrm']@L,0,1)[...,None]; o=c*(nl*1.1+.35)
    if t.get('cut'): a=t['m1'][...,None]; o=o*a+np.array(bg)**2.2*(1-a)
    return Image.fromarray((np.clip(o,0,1)**(1/2.2)*255).astype(np.uint8))
