"""Verification picture: satellite imagery with our roads/buildings/places drawn on top.
usage: check_map.py lat lon half_size_m zoom out.png [layers: r,b,p]   (imagery is only for checking, it is not shipped in the app)"""
import sys,json,math,io,urllib.request,concurrent.futures as cf,os
import duckdb,shapely
from PIL import Image,ImageDraw,ImageFont
from geo import *
lat,lon,half,z,out=float(sys.argv[1]),float(sys.argv[2]),float(sys.argv[3]),int(sys.argv[4]),sys.argv[5]
layers=sys.argv[6] if len(sys.argv)>6 else 'r,b,p'
n=2**z
def px(la,lo): return (lo+180)/360*n*256, (1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n*256
la1,lo1=lat+half/M_LAT,lon-half/M_LON; la2,lo2=lat-half/M_LAT,lon+half/M_LON
x1,y1=px(la1,lo1); x2,y2=px(la2,lo2)
cache='data/check/tiles'; os.makedirs(cache,exist_ok=True)
def get(t):
    x,y=t; f=f'{cache}/{z}_{x}_{y}.jpg'
    if not os.path.exists(f):
        r=urllib.request.Request(f'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',headers={'User-Agent':'city-map-builder/1.0'})
        tmp=f'{f}.{os.getpid()}.tmp'
        with open(tmp,'wb') as h: h.write(urllib.request.urlopen(r,timeout=30).read())
        os.replace(tmp,f)   # atomic, so parallel runs never read a half-written tile
    return t,Image.open(f).convert('RGB')
ts=[(x,y) for x in range(int(x1//256),int(x2//256)+1) for y in range(int(y1//256),int(y2//256)+1)]
im=Image.new('RGB',(int(x2-x1),int(y2-y1)))
with cf.ThreadPoolExecutor(6) as ex:
    for (x,y),t in ex.map(get,ts): im.paste(t,(int(x*256-x1),int(y*256-y1)))
d=ImageDraw.Draw(im,'RGBA')
P=lambda la,lo:(px(la,lo)[0]-x1,px(la,lo)[1]-y1)
box=shapely.box(lo1,la2,lo2,la1)
if 'b' in layers:
    for w,s in duckdb.sql("select wkb,src from 'data/raw/buildings.parquet'").fetchall():
        g=shapely.from_wkb(bytes(w))
        if not g.intersects(box): continue
        c={'G':(255,220,0),'M':(0,220,255),'O':(255,0,255)}[s[0][0]]
        for poly in getattr(g,'geoms',[g]): d.line([P(b,a) for a,b in poly.exterior.coords],fill=c+(255,),width=1)
if 'r' in layers:
    for e in json.load(open('data/raw/osm.json'))['elements']:
        t=e.get('tags',{})
        if e['type']=='way' and 'highway' in t and 'geometry' in e:
            pts=[P(g['lat'],g['lon']) for g in e['geometry']]
            if any(0<=a<=im.width and 0<=b<=im.height for a,b in pts): d.line(pts,fill=(255,60,60,230) if t['highway']!='track' else (255,150,0,230),width=2)
        if e['type']=='way' and t.get('name')=='Vikas Nagar': d.line([P(g['lat'],g['lon']) for g in e['geometry']],fill=(255,255,255,255),width=3)
if 'p' in layers:
    f=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',11)
    for nme,lo,la in duckdb.sql(f"select name,lon,lat from 'data/raw/places.parquet' where lon between {lo1} and {lo2} and lat between {la2} and {la1}").fetchall():
        a,b=P(la,lo); d.ellipse([a-3,b-3,a+3,b+3],fill=(0,255,0,255)); d.text((a+4,b-6),nme or '?',fill=(255,255,255,255),font=f,stroke_width=1,stroke_fill=(0,0,0,255))
im.save(out); print(out,im.size,len(ts),'tiles')
