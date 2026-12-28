"""Bakes the foliage atlases from CC0 leaf photographs (ambientCG LeafSet*/Foliage*): every cell is a leafy twig (or a grass / crop clump) put together leaf by leaf,
with depth shading, a normal map and clean alpha.   usage: nature_leaves.py <folder with the unzipped downloads> [leaves|plants]"""
import sys,os,math,json,numpy as np
from PIL import Image,ImageFilter,ImageDraw
from rasterio.features import shapes
import shapely
SRC=sys.argv[1].rstrip('/')+'/'; OUT='web/assets/nature/'; S=1024; CELL=512
def lin(a): return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def srgb(a): a=np.clip(a,0,1); return np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-7)**(1/2.4)-.055)
def sprites(d,rot=0,minarea=3000,erode=1):
    """cut the single leaves out of a photo sheet; base (petiole) at the bottom, tip at the top"""
    fs=os.listdir(SRC+d); g=lambda k:Image.open(SRC+d+'/'+next(f for f in fs if k in f)); c=g('_Color').convert('RGB'); o=g('_Opacity').convert('L'); n=g('_NormalGL').convert('RGB'); out=[]
    if erode: o=o.filter(ImageFilter.MinFilter(3))
    m=np.asarray(o)>110
    for s,v in shapes(m.astype(np.uint8),mask=m):
        p=shapely.geometry.shape(s)
        if p.area<minarea: continue
        x0,y0,x1,y1=[int(q) for q in p.bounds]; b=(max(0,x0-3),max(0,y0-3),x1+3,y1+3); mk=Image.new('L',c.size,0); ImageDraw.Draw(mk).polygon([tuple(q) for q in p.exterior.coords],fill=255); mk=Image.fromarray(np.minimum(np.asarray(mk),np.asarray(o)))
        r=[im.crop(b) for im in(c,mk,n)]
        if rot: r=[im.rotate(rot,expand=True) for im in r]
        w,h=r[0].size; k=min(1,420/max(w,h)); r=[im.resize((max(2,int(w*k)),max(2,int(h*k))),Image.LANCZOS) for im in r]
        A=np.dstack([lin(np.asarray(r[0]).astype(np.float32)/255),np.asarray(r[1]).astype(np.float32)/255,np.asarray(r[2]).astype(np.float32)[...,:2]/127.5-1]).astype(np.float32); out.append((A,rot))
    # sheet normals turn with the sprite
    res=[]
    for A,q in out:
        if q: t=math.radians(q); x,y=A[...,4].copy(),A[...,5].copy(); A[...,4]=x*math.cos(t)-y*math.sin(t); A[...,5]=x*math.sin(t)+y*math.cos(t)
        res.append(A)
    return res
def even(L,k=.65):
    """pull the photos of one set towards their common colour, so that no single leaf jumps out"""
    M=[(a[...,:3]*a[...,3:4]).sum((0,1))/a[...,3].sum() for a in L]; m=np.median(M,0); return [np.dstack([a[...,:3]*(m/q)**k,a[...,3:]]).astype(np.float32) for a,q in zip(L,M)]
class Canvas:
    def __init__(s,size=S): s.n=size; s.c=np.zeros((size,size,3),np.float32); s.a=np.zeros((size,size),np.float32); s.v=np.zeros((size,size,2),np.float32)
    def put(s,spr,x,y,ang,length,wide=1.,shade=1.,tint=(1,1,1),tilt=(0,0),flat=1.,shadow=.35):
        """stamp a leaf: base at (x,y) px, pointing to ang (radians, 0 = up, clockwise), length in px"""
        h,w=spr.shape[:2]; k=length/h; kx=k*wide; ca,sa=math.cos(ang),math.sin(ang); co=np.array([[-w/2,0],[w/2,0],[-w/2,-h],[w/2,-h]],float)*[kx,k]; R=np.array([[ca,-sa],[sa,ca]]); q=co@R.T+[x,y]; x0,y0=np.floor(q.min(0)).astype(int)-6; x1,y1=np.ceil(q.max(0)).astype(int)+7
        X0,Y0,X1,Y1=max(0,x0),max(0,y0),min(s.n,x1),min(s.n,y1)
        if X1-X0<2 or Y1-Y0<2: return
        # patch pixel -> sprite pixel
        ix,iy=np.meshgrid(np.arange(X0,X1)+.5-x,np.arange(Y0,Y1)+.5-y); u=(ix*ca+iy*sa)/kx+w/2; v=(-ix*sa+iy*ca)/k+h
        step=max(1,int(.7/max(k,1e-3))); src=spr
        if step>1: # shrink first, otherwise thin leaves alias
            hh,ww=h//step*step,w//step*step
            if hh and ww: src=spr[:hh,:ww].reshape(hh//step,step,ww//step,step,6).mean((1,3)); u=u/step; v=v/step
        H,W=src.shape[:2]; u-=.5; v-=.5; i=np.floor(u).astype(int); j=np.floor(v).astype(int); fu,fv=(u-i)[...,None],(v-j)[...,None]; ok=(i>=0)&(j>=0)&(i<W-1)&(j<H-1); i=np.clip(i,0,W-2); j=np.clip(j,0,H-2)
        P=(src[j,i]*(1-fu)+src[j,i+1]*fu)*(1-fv)+(src[j+1,i]*(1-fu)+src[j+1,i+1]*fu)*fv; a=np.where(ok,P[...,3],0); sl=(slice(Y0,Y1),slice(X0,X1))
        if shadow: # soft contact shadow on what lies behind
            sh=np.asarray(Image.fromarray((a*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))).astype(np.float32)/255; s.c[sl]*=(1-shadow*np.roll(np.roll(sh,4,0),2,1))[...,None]
        nx,ny=P[...,4],P[...,5]; n=np.stack([nx*ca+ny*sa,-nx*sa+ny*ca],-1)*flat*.8+np.array(tilt); A=a[...,None]; s.c[sl]=s.c[sl]*(1-A)+P[...,:3]*np.array(tint,np.float32)*shade*A; s.v[sl]=s.v[sl]*(1-A)+n*A; s.a[sl]=s.a[sl]+a*(1-s.a[sl])
    def stem(s,pts,w0,w1,col):
        im=Image.new('L',(s.n,s.n),0); d=ImageDraw.Draw(im); n=len(pts)
        for k in range(n-1): d.line([tuple(pts[k]),tuple(pts[k+1])],fill=255,width=max(1,int(round(w0+(w1-w0)*k/max(1,n-1)))),joint='curve')
        a=np.asarray(im.filter(ImageFilter.GaussianBlur(.7))).astype(np.float32)/255; A=a[...,None]; s.c=s.c*(1-A)+np.array(col,np.float32)*A; s.v*=1-A; s.a=s.a+a*(1-s.a)
    def out(s,target=None,sat=1.,keep=None):
        """grade: mean colour of the leaves goes to `target` (linear albedo), keep = mask of flowers that stay as they are"""
        c=s.c/np.maximum(s.a,1e-3)[...,None]; m=s.a>.5
        if target is not None:
            q=m if keep is None else m&~keep; mean=c[q].mean(0); g=np.array(target)/mean; k=c*g; l=k.mean(-1,keepdims=True); k=l+(k-l)*sat; c=np.where((keep[...,None] if keep is not None else False),c,k)
        f=s.n//CELL; r=lambda a:a.reshape(CELL,f,CELL,f,-1).mean((1,3)); a=r(s.a[...,None]); cc=r(c*s.a[...,None])/np.maximum(a,1e-3); v=r(s.v*s.a[...,None])/np.maximum(a,1e-3); return np.clip(cc,0,1),a[...,0],np.clip(v,-1,1)
def curve(x,y,ang,length,n,bend,rng,wob=.05):
    P=[(x,y)]; A=[ang]
    for k in range(n): ang+=bend/n+rng.normal(0,wob); x+=math.sin(ang)*length/n; y-=math.cos(ang)*length/n; P.append((x,y)); A.append(ang)
    return P,A
TWIG=(.11,.085,.055); GTW=(.10,.12,.05)
def order(items): return sorted(items,key=lambda t:t[0])
def pinnate(cv,L,x,y,ang,length,pairs,leaf,wide,bend,shade,rng,droop=.25,tip=True,col=GTW,jit=.18,open_=1.15,tint=(1,1,1)):
    P,A=curve(x,y,ang,length,pairs,bend,rng,.03); cv.stem(P,3.2,1.6,np.array(col)*shade)
    for k in range(1,pairs+1):
        t=k/pairs; s=leaf*(.62+.38*math.sin(math.pi*min(1,.18+t*.8)))
        for sd in(-1,1): cv.put(L[rng.integers(len(L))],*P[k],A[k]+sd*(open_-.35*t)+rng.normal(0,jit),s*rng.uniform(.88,1.1),wide*rng.uniform(.75,1.1),shade*rng.uniform(.85,1.12),tint,(sd*.25+rng.normal(0,.15),rng.normal(0,.2)),1,.28)
    if tip: cv.put(L[rng.integers(len(L))],*P[-1],A[-1]+rng.normal(0,.1),leaf*.9,wide,shade,tint)
def neem(L,rng):
    cv=Canvas(); P,A=curve(512,1010,0,560,10,rng.normal(0,.3),rng); J=[]
    for k in range(2,11):
        for sd in(-1,1):
            if rng.random()<.92: J.append((rng.random(),k,sd))
    for n,(d,k,sd) in enumerate(order(J)):
        sh=.50+.55*n/len(J); a=A[k]+sd*rng.uniform(.45,1.25); pinnate(cv,L,*P[k],a,rng.uniform(300,400),9,rng.uniform(98,120),.78,sd*rng.uniform(.3,1.0),sh,rng)
    pinnate(cv,L,*P[-1],A[-1],330,9,108,.78,.2,1.05,rng); return cv
def peepal(L,rng):
    cv=Canvas(); J=[]
    for b in range(5):
        P,A=curve(512,1012,(b-2)*.42+rng.normal(0,.08),rng.uniform(560,800),9,rng.normal(0,.4),rng); cv.stem(P,7,3,TWIG)
        for k in range(2,10):
            for q in range(2): J.append((rng.random()+k*.02,P[k],A[k],rng.choice([-1,1])))
    for n,(d,p,a0,sd) in enumerate(order(J)):
        sh=.45+.6*n/len(J); a=a0+sd*rng.uniform(.35,1.6); l=rng.uniform(35,80); Q,B=curve(*p,a,l,3,sd*.5,rng); cv.stem(Q,2.2,1.8,np.array((.16,.17,.07))*sh); cv.put(L[rng.integers(len(L))],*Q[-1],B[-1]+sd*rng.uniform(0,.6),rng.uniform(112,160),rng.uniform(.66,1.04),sh*rng.uniform(.88,1.12),(1,1,1),(rng.normal(0,.35),rng.normal(-.1,.35)),1,.25)
    return cv
def eucalyptus(L,rng):
    cv=Canvas(); J=[]
    for b in range(6):
        P,A=curve(512+rng.normal(0,30),1015,(b-2.5)*.27+rng.normal(0,.08),rng.uniform(560,790),9,rng.normal(0,.35),rng); cv.stem(P,5,2,(.14,.10,.07))
        for k in range(1,10):
            for q in range(5 if k<9 else 7): J.append((rng.random(),P[k],A[k]))
    for n,(d,p,a) in enumerate(order(J)):
        sh=.5+.54*n/len(J); cv.put(L[rng.integers(len(L))],*p,a+rng.normal(0,.62),rng.uniform(125,195),rng.uniform(.42,.66),sh*rng.uniform(.88,1.12),(1,1,1),(rng.normal(0,.35),rng.normal(0,.3)),.8)
    return cv
def shisham(L,rng):
    cv=Canvas(); J=[]
    for b in range(6):
        P,A=curve(512,1012,(b-2.5)*.3+rng.normal(0,.1),rng.uniform(520,700),9,rng.normal(0,.5),rng); cv.stem(P,6,2.5,TWIG)
        for k in range(2,10): J.append((rng.random(),P[k],A[k],1 if k%2 else -1))
    for n,(d,p,a,sd) in enumerate(order(J)):
        sh=.5+.54*n/len(J); Q,B=curve(*p,a+sd*rng.uniform(.5,1.1),rng.uniform(110,170),4,sd*.4,rng); cv.stem(Q,2.2,1.4,np.array(GTW)*sh)
        for k in(1,2,3): cv.put(L[rng.integers(len(L))],*Q[k],B[k]+(1 if k%2 else -1)*rng.uniform(.7,1.2),rng.uniform(66,92),rng.uniform(.8,1.05),sh*rng.uniform(.88,1.1),(1,1,1),(rng.normal(0,.3),rng.normal(0,.3)))
        cv.put(L[rng.integers(len(L))],*Q[-1],B[-1],rng.uniform(78,100),1,sh,(1,1,1),(rng.normal(0,.3),rng.normal(0,.3)))
    return cv
def ashoka(L,rng):
    cv=Canvas(); P,A=curve(512,1015,0,640,12,rng.normal(0,.2),rng); cv.stem(P,7,3,(.12,.12,.06)); J=[(rng.random()+k*.02,k,sd) for k in range(1,13) for sd in(-1,1) for _ in range(3)]
    for n,(d,k,sd) in enumerate(order(J)): sh=.45+.6*n/len(J); cv.put(L[rng.integers(len(L))],*P[k],A[k]+sd*rng.uniform(.25,1.25),rng.uniform(190,275),rng.uniform(.55,.85),sh*rng.uniform(.9,1.1),(1,1,1),(sd*.3+rng.normal(0,.2),rng.normal(0,.25)))
    return cv
def broad(L,rng):
    cv=Canvas(); J=[]
    for b in range(6):
        P,A=curve(512,1012,(b-2.5)*.36+rng.normal(0,.1),rng.uniform(500,740),9,rng.normal(0,.4),rng); cv.stem(P,6,2.5,TWIG)
        for k in range(1,10):
            for sd in(-1,1): J.append((rng.random()+k*.02,P[k],A[k]+sd*rng.uniform(.4,1.25)))
        J.append((1.2,P[-1],A[-1]))
    for n,(d,p,a) in enumerate(order(J)): sh=.45+.6*n/len(J); cv.put(L[rng.integers(len(L))],*p,a,rng.uniform(118,168),rng.uniform(.72,1.0),sh*rng.uniform(.88,1.12),(1,1,1),(rng.normal(0,.3),rng.normal(0,.3)))
    return cv
def feather(rng):
    """bipinnate babul leaf: drawn, there is no photo of it"""
    n=260; im=Image.new('L',(n,n*2),0); d=ImageDraw.Draw(im); 
    for k in range(9):
        y=n*2-40-k*48
        for sd in(-1,1):
            L=95*(1-.35*abs(k-4)/5); 
            for q in range(17): t=q/16; x=n/2+sd*(6+L*t); yy=y-26*t; d.ellipse([x-3.4,yy-15,x+3.4,yy+1],fill=255); d.ellipse([x-3.4,yy+1,x+3.4,yy+15],fill=235)
            d.line([(n/2,y),(n/2+sd*(6+L),y-26)],fill=255,width=3)
    d.line([(n/2,n*2),(n/2,30)],fill=255,width=4); a=np.asarray(im).astype(np.float32)/255; c=np.ones((*a.shape,3),np.float32)*np.array([.09,.12,.045]); c*=1+rng.normal(0,.12,(a.shape[0],a.shape[1],1)); return np.dstack([c,a,np.zeros((*a.shape,2))]).astype(np.float32)
def keekar(rng):
    cv=Canvas(); F=[feather(rng) for _ in range(2)]; J=[]
    for b in range(6):
        P,A=curve(512,1012,(b-2.5)*.36+rng.normal(0,.1),rng.uniform(560,800),10,rng.normal(0,.7),rng,.12); cv.stem(P,6,2,(.10,.075,.055))
        for k in range(1,11):
            J.append((rng.random(),P[k],A[k]+(1 if k%2 else -1)*rng.uniform(.4,1.3)))
            if rng.random()<.6: J.append((rng.random(),P[k],A[k]-(1 if k%2 else -1)*rng.uniform(.4,1.3)))
    for n,(d,p,a) in enumerate(order(J)): sh=.55+.5*n/len(J); cv.put(F[n%2],*p,a,rng.uniform(150,215),rng.uniform(.7,1.1),sh,(1,1,1),(rng.normal(0,.3),rng.normal(0,.3)),1,.2)
    return cv
def shrub(L,rng,flowers=None):
    cv=Canvas(); J=[(rng.random(),b) for b in range(44)]; keep=np.zeros((S,S),bool)
    for n,(d,b) in enumerate(order(J)):
        sh=.5+.55*n/len(J); a=(b%17-8)*.135+rng.normal(0,.08); r=rng.uniform(0,640); x,y=512+math.sin(a)*r*.8,1005-math.cos(a)*r; cv.stem([(512,1015),(x,y)],3,3,(.09,.075,.045)); cv.put(L[rng.integers(len(L))],x,y,a*1.25+rng.normal(0,.25),rng.uniform(210,320),rng.uniform(.8,1.15),sh,(1,1,1),(math.sin(a)*.4,rng.normal(0,.2)))
    if flowers:
        for n in range(150):
            a=rng.uniform(-1.15,1.15); r=940*rng.uniform(.28,.98)**.7; x,y=512+math.sin(a)*r*.62,1005-math.cos(a)*r*.96; col=np.array([.52,.045,.24])*rng.uniform(.6,1.15)
            b0=cv.a.copy() if False else None
            for q in range(3): cv.put(flowers[rng.integers(len(flowers))],x,y,q*2.1+rng.normal(0,.3),rng.uniform(46,66),1,1,tuple(col*3.2),(rng.normal(0,.3),rng.normal(0,.3)),1,.22); 
        c=cv.c/np.maximum(cv.a,1e-3)[...,None]; keep=c[...,0]>c[...,1]*1.25
        c2=c.copy(); m=keep; l=c[m].mean(-1,keepdims=True); c2[m]=l/ max(float(l.mean()),1e-6)*np.array([.46,.05,.23]); cv.c=c2*cv.a[...,None]
    return cv,keep
def palm(L,rng):
    cv=Canvas(); P=[(512,1020-k*50) for k in range(21)]; cv.stem(P,16,3,(.13,.13,.06)); n=46
    for lay in range(2):
        for k in range(n):
            t=(k+.5*lay)/n; y=1000-t*965; l=380*math.sin(math.pi*min(1,.16+t*.86))**.7+60*(1-t)
            for sd in(-1,1): cv.put(L[rng.integers(len(L))],512,y,sd*(1.12-.75*t+rng.normal(0,.05)),l*rng.uniform(.9,1.08),rng.uniform(.75,1.0)*1.05,(.62 if lay==0 else 1)*rng.uniform(.85,1.1),(1,1,1),(sd*.3,rng.normal(0,.2)),1,.3)
    return cv
def grade(name,cv,target,sat=1.,keep=None): r=cv.out(target,sat,keep); print(f'  {name:14s} cover {(r[1]>.5).mean():.2f}'); return r
def sheet(cells,cols,rows,name,qual=86):
    H,W=rows*CELL,cols*CELL; C=np.zeros((H,W,3),np.float32); A=np.zeros((H,W),np.float32); N=np.zeros((H,W,2),np.float32)
    for k,(c,a,v) in enumerate(cells): y,x=k//cols*CELL,k%cols*CELL; b=np.zeros((CELL,CELL),np.float32); b[3:-1,3:-3]=1; C[y:y+CELL,x:x+CELL]=c; A[y:y+CELL,x:x+CELL]=a*b; N[y:y+CELL,x:x+CELL]=v
    # colour under the transparent part = blurred leaf colour, keeps webp and mips clean
    im=(srgb(C)*255).astype(np.uint8); a8=(A*255).astype(np.uint8); acc=np.zeros_like(C); wt=np.zeros((H,W,1),np.float32)
    for r in(3,12,48):
        w=np.asarray(Image.fromarray(a8).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)[...,None]/255+1e-4; p=np.dstack([np.asarray(Image.fromarray((im[...,k]*A).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) for k in range(3)]); k=np.clip(w*4,0,1)*(1-wt); acc+=p/w*k; wt+=k
    fill=acc/np.maximum(wt,1e-3); e=A[...,None]; o=np.where(e>.9,im,im*np.clip(e*1.2,0,1)+fill*(1-np.clip(e*1.2,0,1))); Image.fromarray(np.clip(o,0,255).astype(np.uint8)).save(OUT+name+'_c.webp',quality=qual,method=6)
    Image.fromarray(a8).convert('RGB').save(OUT+name+'_a.webp',quality=88,method=6)
    n=np.clip(N*.5+.5,0,1); Image.fromarray(np.vstack([(n[...,0]*255).astype(np.uint8)[::2,::2],(n[...,1]*255).astype(np.uint8)[::2,::2]])).convert('RGB').save(OUT+name+'_n.webp',quality=72,method=6)
    print(name,[os.path.getsize(OUT+name+s+'.webp')>>10 for s in('_c','_a','_n')],'KB'); chk=np.dstack([o,a8]).astype(np.uint8); bg=Image.new('RGB',(W,H),(150,170,190)); q=Image.fromarray(chk,'RGBA') if False else Image.fromarray(chk); bg.paste(q,(0,0),Image.fromarray(np.where(a8>120,255,0).astype(np.uint8))); return bg
def leaves():
    R=np.random.default_rng; n13=[s for s in sprites('LeafSet013') if s.shape[0]>200]; heart=sprites('LeafSet023',90); lance=[s for s in sprites('Foliage006',0,2500) if s.shape[1]<s.shape[0]*.25]; rnd=sprites('LeafSet024'); ell=sprites('LeafSet022'); box_=sprites('LeafSet002'); lf3=sprites('LeafSet003'); bl=[s for s in sprites('Foliage001',0,4000) if s.shape[1]<s.shape[0]*.2]; br=sprites('LeafSet018')
    n13=even(n13,.9); ell=even(ell,.6); rnd=even(rnd); heart=even(heart); box_=even(box_,.5); lf3=even(lf3)
    print('sprites',len(n13),len(heart),len(lance),len(rnd),len(ell),len(box_),len(bl)); C=[]
    for q in(1,2): C.append(grade('neem',neem(n13[1:],R(q)),(.080,.110,.041),.92))
    for q in(3,4): C.append(grade('peepal',peepal(heart,R(q)),(.088,.128,.045),.9))
    for q in(5,6): C.append(grade('eucalyptus',eucalyptus(n13[1:],R(q)),(.098,.118,.068),.85))
    for q in(7,8): C.append(grade('shisham',shisham(rnd,R(q)),(.115,.130,.046),.95))
    for q in(9,10): C.append(grade('ashoka',ashoka(ell[1:3]+ell[4:],R(q)),(.052,.088,.031),.95))
    for q in(11,12): C.append(grade('jamun',broad(ell,R(q)),(.058,.090,.033),.95))
    C.append(grade('keekar',keekar(R(13)),(.090,.110,.050),.9)); s,_=shrub(box_,R(14)); C.append(grade('shrub',s,(.066,.100,.036),.95)); s,k=shrub(box_,R(15),br); C.append(grade('bougainvillea',s,(.070,.100,.040),.95,k)); C.append(grade('palm',palm(bl,R(16)),(.075,.105,.040),.9))
    return sheet(C,4,4,'leaves')
def tuft(L,rng,n,h,spread,sh0=.5,wide=(.8,1.2),tint=None,x0=512,base=170):
    cv=Canvas(); J=sorted((rng.random(),k) for k in range(n))
    for i,(d,k) in enumerate(J): x=x0+rng.normal(0,base); a=(x-512)/512*spread+rng.normal(0,.14); cv.put(L[rng.integers(len(L))],x,1018,a,h*rng.uniform(.55,1.0),rng.uniform(*wide),sh0+(1-sh0)*i/n+.05,tint[rng.integers(len(tint))] if tint else (1,1,1),(rng.normal(0,.3),.2),1,.25)
    return cv
def plants():
    R=np.random.default_rng; bl=[s for s in sprites('Foliage006',0,2500) if s.shape[1]<s.shape[0]*.25]; long_=[s for s in sprites('Foliage001',0,4000) if s.shape[1]<s.shape[0]*.2]; seed=[q for q in sprites('Foliage002',0,9000) if q.shape[0]>q.shape[1]*3.2]; fine=[s for s in sprites('Foliage003',0,1500)]+[s for s in sprites('Foliage004',0,900)]; ell=sprites('LeafSet022'); lf3=sprites('LeafSet003'); dan=sprites('LeafSet020'); box_=sprites('LeafSet002'); br=sprites('LeafSet018'); C=[]; G=[(1,1,1),(1.15,1.05,.8),(.8,.95,.8)]
    C.append(grade('lawn grass',tuft(bl,R(1),150,560,.55,.42,(.5,.9),G,512,235),(.085,.120,.038),.95))
    seed=[np.dstack([(q[...,:3].mean(-1,keepdims=True)/max(float(q[...,:3][q[...,3]>.5].mean()),1e-3))*np.array([.36,.27,.145],np.float32),q[...,3:]]).astype(np.float32) for q in seed]; print('  seed heads',len(seed)); c=tuft(long_+bl,R(2),95,960,.5,.5,(.35,.6),[(1.9,1.35,.75),(1.5,1.2,.7),(1,1,.8)],512,90); r=R(3)
    for k in range(9): x=512+r.normal(0,70); c.put(seed[r.integers(len(seed))],x,1018,(x-512)/512*.9+r.normal(0,.1),r.uniform(800,1000),1,1,(1,1,1),(0,0),1,.2)
    k=c.c/np.maximum(c.a,1e-3)[...,None]; l=k.mean(-1,keepdims=True); k=.25*k+.75*l*np.array([1.30,1.03,.55]); k*=.150/k[c.a>.5].mean(); c.c=k*c.a[...,None]; C.append(grade('dry grass',c,None))
    c=Canvas(); r=R(4)   # broad-leaved weeds
    for b in range(9):
        P,A=curve(512+r.normal(0,60),1018,(b-4)*.2+r.normal(0,.1),r.uniform(420,820),8,r.normal(0,.4),r); c.stem(P,7,3,(.09,.12,.05))
        for k in range(1,9):
            for sd in(-1,1): c.put((dan+lf3)[r.integers(len(dan)+len(lf3))],*P[k],A[k]+sd*r.uniform(.5,1.2),r.uniform(120,215)*(1.15-k*.05),r.uniform(.7,1),.5+.06*b*r.uniform(.8,1.1),(1,1,1),(r.normal(0,.3),r.normal(0,.3)))
    C.append(grade('weeds',c,(.080,.112,.042),.95))
    C.append(grade('wheat',tuft(bl+long_[:2],R(5),120,760,.42,.45,(.45,.75),[(1,1,1),(.9,1.05,.85),(1.1,1.05,.8)],512,215),(.070,.125,.034),1.0))
    c=Canvas(); r=R(6); fl=[]   # flowering mustard
    for b in range(8):
        P,A=curve(512+r.normal(0,95),1018,(b-3.5)*.13+r.normal(0,.08),r.uniform(700,900),10,r.normal(0,.25),r); c.stem(P,8,3,(.13,.17,.06))
        for k in range(1,6): c.put((dan+lf3)[r.integers(len(dan)+len(lf3))],*P[k],A[k]+r.choice([-1,1])*r.uniform(.6,1.3),r.uniform(230,330)*(1.1-k*.13),r.uniform(.8,1.1),.6+.05*b,(1,1,1),(r.normal(0,.3),r.normal(0,.3)))
        for k in range(6,11):
            for _ in range(3): Q,B=curve(*P[k],A[k]+r.normal(0,.8),r.uniform(30,110),3,0,r); c.stem(Q,3,2,(.14,.18,.06)); fl.append(Q[-1])
        fl.append(P[-1])
    G0=c.out((.075,.115,.035),1.); im=Image.new('L',(S,S),0); d=ImageDraw.Draw(im); col=np.zeros((S,S,3),np.float32); cimg=Image.new('RGB',(S,S)); dc=ImageDraw.Draw(cimg)
    for x,y in fl:
        for _ in range(26): a=r.uniform(0,6.28); q=abs(r.normal(0,24)); X,Y=x+math.cos(a)*q,y+math.sin(a)*q*.9; w=r.uniform(5,9); k=r.uniform(.72,1.05); 
        for _ in range(26): a=r.uniform(0,6.28); q=abs(r.normal(0,24)); X,Y=x+math.cos(a)*q,y+math.sin(a)*q*.9; w=r.uniform(5,9); k=r.uniform(.72,1.05); d.ellipse([X-w,Y-w*.8,X+w,Y+w*.8],fill=255); dc.ellipse([X-w,Y-w*.8,X+w,Y+w*.8],fill=(int(235*k),int(200*k),int(28*k)))
    fa=np.asarray(im).astype(np.float32)/255; fc=lin(np.asarray(cimg).astype(np.float32)/255); c.c=c.c*(1-fa[...,None]); g=c.c/np.maximum(c.a*(1-fa),1e-3)[...,None]; m=(c.a>.5)&(fa<.5); c.c=(c.c*(np.array((.075,.115,.035))/g[m].mean(0)))+fc*fa[...,None]; c.a=np.maximum(c.a,fa); C.append(grade('mustard',c,None))
    C.append(grade('sugarcane',tuft(long_,R(7),62,1000,.75,.42,(.45,.8),[(1,1,1),(1.5,1.25,.8),(1.1,1.1,.8)],512,120),(.105,.135,.050),.95))
    c,_=shrub(box_,R(8)); r=R(9); keep=None   # marigold bed
    c.c*=np.array((.070,.105,.038))/ (c.c[c.a>.5].mean(0)); im=Image.new('L',(S,S),0); d=ImageDraw.Draw(im); cimg=Image.new('RGB',(S,S)); dc=ImageDraw.Draw(cimg)
    for _ in range(46):
        a=r.uniform(-1.1,1.1); q=930*r.uniform(.45,.98)**.7; X,Y=512+math.sin(a)*q*.7,1000-math.cos(a)*q*.95; w=r.uniform(26,42); o=r.random()<.55
        for t in range(3): k=w*(1-t*.27); u=(1-.12*t if t<2 else 1.0); d.ellipse([X-k,Y-k*.8,X+k,Y+k*.8],fill=255); dc.ellipse([X-k,Y-k*.8,X+k,Y+k*.8],fill=(int((205+22*t)*1),int((88+16*t) if o else (150+20*t)),int(8+4*t)))
    fa=np.asarray(im).astype(np.float32)/255; fc=lin(np.asarray(cimg).astype(np.float32)/255); c.c=c.c*(1-fa[...,None])+fc*fa[...,None]; c.a=np.maximum(c.a,fa); C.append(grade('marigold',c,None))
    C.append(grade('pot plant',tuft(ell+long_[:1],R(10),46,820,1.25,.42,(.6,.95),None,512,60),(.055,.095,.034),1.))
    return sheet(C,4,2,'plants')
if __name__=='__main__':
    w=sys.argv[2] if len(sys.argv)>2 else ''; chk='data/check/'; os.makedirs(chk,exist_ok=True)
    if w!='plants': leaves().save(chk+'nature_leaves.png')
    if w!='leaves': plants().save(chk+'nature_plants.png')
