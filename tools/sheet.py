import sys,glob,os
from PIL import Image,ImageDraw,ImageFont
d,out=sys.argv[1],sys.argv[2]; F=sorted(glob.glob(d+'/*.jpg'))[int(sys.argv[3]):int(sys.argv[4])]; W,H=800,450; c=2
im=Image.new('RGB',(W*c,H*((len(F)+c-1)//c))); f=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf',22); dr=ImageDraw.Draw(im)
for i,p in enumerate(F): x,y=(i%c)*W,(i//c)*H; im.paste(Image.open(p).resize((W,H)),(x,y)); dr.text((x+8,y+6),os.path.basename(p)[:-4],font=f,fill='yellow',stroke_width=2,stroke_fill='black')
im.save(out,quality=85)
