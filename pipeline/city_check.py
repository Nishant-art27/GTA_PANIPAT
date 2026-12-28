"""Verification pictures: satellite imagery with OUR FINAL data (web/data/buildings.pack, places.json, roads.json) drawn on top.
usage: city_check.py x,z half_size_m zoom out.png [layers]     (local metres, or lat,lon if the first number is > 20 and the second > 60)
layers: s satellite | n presence raster instead of the picture | b buildings (yellow = observed footprint, cyan = infill, red = custom) | k colour by kind | h height labels | r roads | w road surface width
        p places + their stretch of wall | f front edge | e edge bits | o raw Overture footprints (magenta)     The imagery is only for checking, it is not shipped."""
import sys,json,math,urllib.request,concurrent.futures as cf,os,numpy as np
from PIL import Image,ImageDraw,ImageFont
from geo import *
from pack import read_pack
a,b=map(float,sys.argv[1].split(',')); half=float(sys.argv[2]); z=int(sys.argv[3]); out=sys.argv[4]; L=sys.argv[5] if len(sys.argv)>5 else 'sbr'
cx,cz=to_xz(a,b) if 20<a<40 and b>60 else (a,b); n=2**z
def px(la,lo): return (lo+180)/360*n*256, (1-np.arcsinh(np.tan(np.radians(la)))/math.pi)/2*n*256
la1,lo1=to_ll(cx-half,cz-half); la2,lo2=to_ll(cx+half,cz+half); x1,y1=px(la1,lo1); x2,y2=px(la2,lo2); W,H=int(x2-x1),int(y2-y1)
P=lambda x,zz:(lambda q:(q[0]-x1,q[1]-y1))(px(*to_ll(x,zz))); WD=os.environ.get('CITY_OUT','web/data/')
# the picture (like the raster) lies a few metres beside the mapped roads: show it moved into the road frame
import glob,pickle,city_align; _f=glob.glob('data/work/align_*.pkl'); SX,SZ=city_align.Align(pickle.load(open(_f[0],'rb'))).road(cx,cz) if _f else (0,0); _a=px(*to_ll(cx+SX,cz+SZ)); _b=px(*to_ll(cx,cz)); X1,Y1=x1+_a[0]-_b[0],y1+_a[1]-_b[1]; X2,Y2=X1+W,Y1+H
im=Image.new('RGB',(W,H))
if 's' in L:
    cache='data/check/tiles'; os.makedirs(cache,exist_ok=True)
    def get(t):
        x,y=t; f=f'{cache}/{z}_{x}_{y}.jpg'
        if not os.path.exists(f):
            r=urllib.request.Request(f'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',headers={'User-Agent':'city-map-builder/1.0'}); tmp=f'{f}.{os.getpid()}.tmp'
            with open(tmp,'wb') as h: h.write(urllib.request.urlopen(r,timeout=30).read())
            os.replace(tmp,f)
        return t,Image.open(f).convert('RGB')
    ts=[(x,y) for x in range(int(X1//256),int(X2//256)+1) for y in range(int(Y1//256),int(Y2//256)+1)]
    with cf.ThreadPoolExecutor(6) as ex:
        for (x,y),t in ex.map(get,ts): im.paste(t,(round(x*256-X1),round(y*256-Y1)))
if 'n' in L or 'H' in L:
    from city_raster import window
    p,h,_=window(cx+SX-half,cz+SZ-half,cx+SX+half,cz+SZ+half); q=np.clip(p,0,250) if 'n' in L else np.clip(h.astype(int)*4,0,255).astype(np.uint8); im=Image.fromarray(q.astype(np.uint8)).resize((W,H),Image.BILINEAR).convert('RGB')
d=ImageDraw.Draw(im,'RGBA'); f=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Unicode.ttf',11); lay=set(L)
if lay&set('rw'):
    for e in json.load(open('web/data/roads.json'))['edges']:
        q=e['pts']
        if max(q[0::3])<cx-half or min(q[0::3])>cx+half or max(q[2::3])<cz-half or min(q[2::3])>cz+half: continue
        d.line([P(x,zz) for x,zz in zip(q[0::3],q[2::3])],fill=(255,60,60,120 if 'w' in L else 230),width=max(1,round(e['w']*W/(2*half))) if 'w' in L else 1)
B,M=read_pack(WD+'buildings.pack'); xy=B['xy'].reshape(-1,2); st=B['start']; KC=[(255,220,0),(255,140,0),(255,60,160),(255,0,0),(120,120,255),(0,200,120),(255,255,255),(255,90,0),(0,160,80),(90,90,255),(160,220,255),(200,0,255),(255,0,200),(0,255,255),(170,140,100),(255,0,0),(150,150,150)]
c0=xy[st[:-1]]; near=np.where((abs(c0[:,0]-cx)<half+60)&(abs(c0[:,1]-cz)<half+60))[0]
if lay&set('bkhfe'):
    for i in near:
        r=xy[st[i]:st[i+1]]; q=[P(*v) for v in r]; col=KC[B['kind'][i]] if 'k' in L else (0,235,255) if B['flags'][i]&1 else (255,220,0)
        if B['kind'][i]==15: col=(255,0,0)
        if lay&set('bk'): d.polygon(q,fill=col+(110,) if 'k' in L else None,outline=col+(255,))
        m=len(r)
        if 'f' in L and B['front'][i]<255: j=B['front'][i]; d.line([q[j],q[(j+1)%m]],fill=(0,255,0,255),width=3)
        if 'e' in L:
            for j in range(m):
                e=B['edge'][st[i]+j]; c=(255,0,0) if e&1 else (255,0,255) if e&4 else (0,255,0) if e&2 else (0,255,255) if e&8 else None
                if c: d.line([q[j],q[(j+1)%m]],fill=c+(255,),width=2)
        if 'h' in L: c=np.mean(q,0); d.text((c[0]-6,c[1]-6),f"{B['h'][i]:.0f}",fill=(255,255,255,255),font=f,stroke_width=1,stroke_fill=(0,0,0,255))
if 'o' in L:
    import duckdb,shapely
    bx=shapely.box(lo1,la2,lo2,la1)
    for (w,) in duckdb.sql("select wkb from 'data/raw/buildings.parquet'").fetchall():
        g=shapely.from_wkb(bytes(w))
        if g.intersects(bx):
            for poly in getattr(g,'geoms',[g]): d.line([P(*to_xz(v,u)) for u,v in poly.exterior.coords],fill=(255,0,255,255),width=1)
if 'p' in L:
    for p in json.load(open(WD+'places.json')):
        if abs(p['x']-cx)>half or abs(p['z']-cz)>half: continue
        u,v=P(p['x'],p['z']); d.ellipse([u-3,v-3,u+3,v+3],fill=(0,255,0,255)); w=(u,v)
        if p['b']>=0:
            i=p['b']; m=st[i+1]-st[i]; A=xy[st[i]+p['e']]; Q=xy[st[i]+(p['e']+1)%m]; l=np.hypot(*(Q-A)) or 1; s=P(*(A+(Q-A)*p['t0']/l)); t=P(*(A+(Q-A)*min(p['t1'],l)/l)); d.line([s,t],fill=(255,0,0,255),width=4); w=((s[0]+t[0])/2,(s[1]+t[1])/2); d.line([(u,v),w],fill=(0,255,0,160))
        d.text((w[0]+4,w[1]-6),p['name'][:26]+(f" ^{p['floor']}" if p['floor'] else ''),fill=(255,255,255,255),font=f,stroke_width=1,stroke_fill=(0,0,0,255))
im.save(out); print(out,im.size,'buildings here',len(near),'raster scale',round(W/(2*half),2),'px/m')
