"""Packs the CC0 ground textures for the app: albedo 1K colour webp + detail mosaic (normal x | normal y / height | ambient*rough) as one grey webp per layer.
usage: nature_tex.py <folder with the unzipped ambientCG / Poly Haven 1K downloads>   (asset ids below, sources in web/assets/nature/CREDITS.txt)"""
import sys,os,json,numpy as np
from PIL import Image
SRC=sys.argv[1].rstrip('/')+'/'; OUT='web/assets/nature/'; os.makedirs(OUT,exist_ok=True)
# name, asset, size of one repeat in metres, how strongly the satellite colour replaces the photo colour
LAYERS=[('earth','Ground103',2.6,.8),('dust','Ground088',3.1,.8),('hard','Ground107',2.8,.55),('brick','Ground111',2.8,.35),('rubble','Ground108',1.6,.5),('weeds','Ground003',2.2,.88),('lawn','Grass004',1.5,.88),('plough','dry_mud_field_001',3.0,.85),('litter','Ground023',2.1,.5),('concrete','Ground091',2.2,.45)]
def find(d,*keys):
    for k in keys:
        for f in sorted(os.listdir(SRC+d)):
            if k in f and f.endswith('.jpg'): return Image.open(SRC+d+'/'+f)
    return None
def grey(im,s): return np.asarray(im.convert('L').resize((s,s),Image.LANCZOS)) if im is not None else np.full((s,s),255,np.uint8)
meta=[]
for name,d,size,tint in LAYERS:
    c=find(d,'_Color','Diffuse').convert('RGB').resize((1024,1024),Image.LANCZOS); a=np.asarray(c).astype(np.float32)/255; lin=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4); mean=lin.mean((0,1))
    n=find(d,'NormalGL','nor_gl').convert('RGB').resize((512,512),Image.LANCZOS); n=np.asarray(n); h=grey(find(d,'Displacement'),512).astype(np.float32); lo,hi=np.percentile(h,[.5,99.5]); h=np.clip((h-lo)/max(hi-lo,1)*255,0,255).astype(np.uint8)
    ao=grey(find(d,'AmbientOcclusion','AO'),512)
    m=np.vstack([np.hstack([n[...,0],n[...,1]]),np.hstack([h,ao])]); c.save(OUT+f'g_{name}_c.webp',quality=78,method=6); Image.fromarray(m).convert('RGB').save(OUT+f'g_{name}_d.webp',quality=80,method=6)
    meta.append(dict(name=name,size=size,tint=tint,mean=[round(float(v),4) for v in mean])); print(name,meta[-1]['mean'],os.path.getsize(OUT+f'g_{name}_c.webp')>>10,'+',os.path.getsize(OUT+f'g_{name}_d.webp')>>10,'KB')
json.dump(meta,open(OUT+'ground.json','w'))
