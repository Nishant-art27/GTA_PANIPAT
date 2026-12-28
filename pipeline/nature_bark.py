"""Bark textures from CC0 photo scans -> web/assets/nature/bark_c.webp, bark_n.webp: N layers of 512 x 512 stacked top to bottom.   usage: nature_bark.py <folder with the unzipped downloads>"""
import sys,os,glob,numpy as np
from PIL import Image
SRC=sys.argv[1].rstrip('/')+'/'; OUT='web/assets/nature/'; S=512
# layer: folder, mean albedo wanted (linear), contrast
L=[('Bark012',(.105,.082,.060),1.0),('Bark009',(.300,.265,.215),.9),('palm_tree_bark',(.165,.140,.110),1.0),('Bark014',(.070,.055,.043),1.0)]
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4); srgb=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-7)**(1/2.4)-.055)
C=[];N=[]
for d,t,k in L:
    f=sorted(glob.glob(SRC+d+'/**/*',recursive=True)); g=lambda *q:next(x for x in f if any(s in os.path.basename(x) for s in q) and x.lower().endswith(('.jpg','.png')))
    c=lin(np.asarray(Image.open(g('_Color','Diffuse')).convert('RGB').resize((S,S),Image.LANCZOS)).astype(np.float32)/255); m=c.mean((0,1)); c=np.clip(np.array(t)*(1+(c/m-1)*k),.005,.9); C.append(srgb(c)*255)
    N.append(np.asarray(Image.open(g('_NormalGL','nor_gl')).convert('RGB').resize((S,S),Image.LANCZOS))); print(d,os.path.basename(g('_Color','Diffuse')),m)
Image.fromarray(np.clip(np.vstack(C),0,255).astype(np.uint8)).save(OUT+'bark_c.webp',quality=80,method=6); Image.fromarray(np.vstack(N)).save(OUT+'bark_n.webp',quality=70,method=6)
print([os.path.getsize(OUT+n)>>10 for n in('bark_c.webp','bark_n.webp')],'KB')
