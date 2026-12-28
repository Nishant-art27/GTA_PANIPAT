"""Builds web/assets/buildings/facade.bin (all facade textures) from CC0 photo scans + our own painted parts.
usage: make_textures.py <folder with polyhaven 1k jpgs>
       make_textures.py --only w_mill,w_factory   paints these parts again (or adds them at the end) and leaves every other layer of facade.bin as it is; no photo scans needed"""
import sys,os,io,json,struct,numpy as np,concurrent.futures as cf
from PIL import Image
from relief import Relief,blur,smooth,shade
from elements import E
SRC=sys.argv[1]; OUT=512; HERE=os.path.dirname(os.path.abspath(__file__))
# name: (poly haven id, tile size in m, mode, gain)   grey = neutral, takes the paint colour | keep = own colour | paint:<rule> = only the painted part takes the colour
S={'p_smooth':('painted_plaster_wall',2.2,'grey',.86),'p_stain':('worn_mossy_plasterwall',2.4,'stain',.80),'p_peel':('white_rough_plaster',1.9,'paint:bright',.86),'p_crack':('peeling_painted_wall',2.0,'paint:red',.86),
 'p_damp':('concrete_wall_003',3.0,'stain',.82),'cement':('plaster_grey_04',1.8,'keep',1.),'cement2':('rough_plasterbrick_05',1.9,'keep',1.),'brick':('red_brick',1.4,'keep',1.),'brick2':('brick_wall_006',3.0,'keep',1.),'brick3':('large_red_bricks',1.05,'keep',1.),
 'brickplaster':('damaged_plaster',1.9,'keep',1.),'spall':('rebar_reinforced_concrete',2.0,'paint:red',.80),'pbrick':('whitewashed_brick',2.0,'grey',.84),'c_stone':('patterned_brick_wall',1.6,'keep',1.),'c_slab':('stone_tile_wall',2.4,'grey',.84),
 'c_brick':('exterior_wall_cladding_02',1.8,'keep',1.),'c_mosaic':('square_tiled_wall',2.0,'keep',1.),'granite':('granite_tile_03',1.8,'keep',1.),'marble':('marble_01',1.8,'grey',.86),'sheet':('box_profile_metal_sheet',2.0,'grey',.80),'sheet2':('corrugated_iron_02',2.2,'grey',.80),
 'asbestos':('asbestos_sheet_02',1.8,'keep',1.),'sheetrust':('worn_corrugated_iron',1.8,'keep',1.),'sh_new':('painted_metal_shutter',2.0,'grey',.82),'sh_rust':('rusted_shutter',1.8,'paint:blue',.80),'sh_old':('rusty_metal_shutter',1.9,'grey',.80),
 'concrete':('concrete_layers_02',2.2,'keep',1.),'roof':('rough_plaster_brick_04',2.6,'keep',1.),'roof2':('concrete_floor_02',2.6,'keep',1.)}
# flatten: how much of the big light/dark blotches is removed so that the tiling does not show
FLAT={'p_smooth':.8,'p_stain':.35,'cement':.55,'cement2':.55,'brick':.6,'brick2':.6,'brickplaster':.2,'roof':.45,'roof2':.4,'p_damp':.25,'concrete':.4,'sheet2':.5,'sheet':.5,'sh_new':.5,'pbrick':.4}
# measured-looking average reflectance (linear rgb) of things that keep their own colour: the scans were lit too dark or too yellow
TONE={'cement':(.30,.285,.255),'cement2':(.33,.305,.265),'concrete':(.29,.275,.25),'roof':(.29,.265,.225),'roof2':(.30,.275,.235),'asbestos':(.25,.236,.215),'c_stone':(.25,.165,.095),'c_brick':(.17,.078,.048),'c_mosaic':(.25,.205,.165)}
def load(k,m,mode='RGB'): return np.asarray(Image.open(f'{SRC}/{k}_{m}.jpg').convert(mode).resize((1024,1024),Image.LANCZOS),np.float32)/255
def dn(a): return a.reshape(OUT,2,OUT,2,-1).mean((1,3))
def surface(n):
    k,size,mode,gain=S[n]; d=load(k,'d'); lin=d**2.2; no=load(k,'n')*2-1; ro=load(k,'r','L'); ao=load(k,'a','L') if os.path.exists(f'{SRC}/{k}_a.jpg') else np.ones_like(ro)
    lum=lin@np.array([.2126,.7152,.0722],np.float32); tint=np.ones_like(lum); fl=FLAT.get(n,.4)
    big=blur(lum,64)/lum.mean(); lin=lin/(big[...,None]**fl); lum=lum/(big**fl)
    if mode=='grey': g=lum/lum.mean()*gain**2.2; ch=lin/(lum[...,None]+1e-4); ch=1+(ch/ch.mean((0,1))-1)*.35; lin=g[...,None]*ch
    elif mode=='stain': g=lum/np.percentile(lum,82)*gain**2.2; ch=lin/(lum[...,None]+1e-4); ch=ch/ch.mean((0,1)); lin=np.minimum(g,1)[...,None]*(1+(ch-1)*.7)
    elif mode.startswith('paint'):
        r=mode.split(':')[1]; m=smooth(.42,.55,d.mean(-1)) if r=='bright' else smooth(.06,.13,d[...,0]-d[...,2]) if r=='red' else smooth(-.01,.08,d[...,2]-d[...,0])
        tint=m; pm=(lum*m).sum()/m.sum(); g=np.clip(lum/pm*gain**2.2,0,1); lin=lin*(1-m[...,None])+g[...,None]*m[...,None]
    if n in('brick','brick2','brick3','broken'): g=lin.mean(-1,keepdims=True); lin=(lin*.74+g*np.array([1.18,.98,.84],np.float32)*.30)*.96
    lin=lin*(.45+.55*ao[...,None])
    if n in TONE: lin=lin*(np.array(TONE[n],np.float32)/lin.mean((0,1)))
    no=dn(no); no/=np.linalg.norm(no,axis=-1,keepdims=True)+1e-6
    return dict(name=n,size=[size,size],rgb=np.clip(dn(lin),0,1)**(1/2.2),nrm=no,rough=dn(ro)[...,0],m1=np.zeros((OUT,OUT),np.float32),tint=dn(tint)[...,0],cut=False,rep=1)
def element(n):
    f,w,h,cut,meta=E[n]; t=f(Relief(w,h,1024,seed=sum(map(ord,n)))); return dict(t,name=n,size=[w,h],cut=cut,rep=meta.get('rep',0))
def jpg(a,q,sub=2): b=io.BytesIO(); Image.fromarray(np.uint8(np.clip(a,0,1)*255+.5)).save(b,'JPEG',quality=q,subsampling=sub,optimize=True); return b.getvalue()
def pack(t):
    a=jpg(t['rgb'],84,1); n=jpg(np.dstack([t['nrm'][...,0]*.5+.5,t['nrm'][...,1]*.5+.5,t['rough']]),82,0)
    flat=t['m1'].max()<.02 and t['tint'].min()>.98; m=b'' if flat else jpg(np.vstack([t['m1'],t['tint']]),88)
    lin=t['rgb']**2.2; w=t['m1'][...,None]+1e-4 if t['cut'] else np.ones_like(t['m1'])[...,None]; mean=((lin*w).mean((0,1))/w.mean())
    return dict(name=t['name'],size=t['size'],cut=int(t['cut']),rep=t['rep'],mean=[round(float(x),3) for x in mean],cov=round(float(t['m1'].mean()),3)),(a,n,m)
def job(n): return pack(surface(n) if n in S else element(n))+(n,)
def write(out,head,blob):
    js=json.dumps(dict(size=OUT,layers=head),separators=(',',':')).encode(); js+=b' '*(-len(js)%4); open(out+'.tmp','wb').write(b'FAC1'+struct.pack('<I',len(js))+js+blob); os.replace(out+'.tmp',out); print(len(head),'layers',round(os.path.getsize(out)/1e6,2),'MB')
def only(names,out):
    raw=open(out,'rb').read(); n=struct.unpack('<I',raw[4:8])[0]; old=json.loads(raw[8:8+n])['layers']; body=raw[8+n:]; new={}
    with cf.ProcessPoolExecutor(3) as ex:
        for h,parts,nm in ex.map(job,names): new[nm]=(h,parts)
    head=[]; blob=b''
    for h in old+[new[q][0] for q in names if q not in [o['name'] for o in old]]:
        q=new.get(h['name']); h2=q[0] if q else h; parts=q[1] if q else [body[h[k][0]:h[k][0]+h[k][1]] for k in 'cnm']
        for k,b in zip('cnm',parts): h2[k]=[len(blob),len(b)]; blob+=b
        head.append(h2)
    write(out,head,blob); [print(q,new[q][0]['mean'],new[q][0]['cov'],sum(map(len,new[q][1]))//1024,'KB') for q in names]
if __name__=='__main__' and SRC=='--only': only(sys.argv[2].split(','),os.path.join(HERE,'..','facade.bin'))
elif __name__=='__main__':
    names=list(S)+list(E); head=[]; blob=b''
    with cf.ProcessPoolExecutor(3) as ex:
        for h,(a,n,m),nm in ex.map(job,names):
            for k,b in(('c',a),('n',n),('m',m)): h[k]=[len(blob),len(b)]; blob+=b
            head.append(h)
    write(os.path.join(HERE,'..','facade.bin'),head,blob)
    for h in head: print(h['name'],h['mean'],h['cov'],(h['c'][1]+h['n'][1]+h['m'][1])//1024,'KB',end=' | ')
