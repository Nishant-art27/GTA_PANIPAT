"""Facade parts as seen on North Indian streets. Each function returns a baked tile (see relief.py). Sizes in metres."""
import numpy as np
from relief import Relief,smooth,srgb,noise
E={}
def el(name,w,h,cut=False,**meta):
    def d(f): E[name]=(f,w,h,cut,meta); return f
    return d
def grain(s,vert=True,k=.16):
    n=s.noise(3 if vert else 60,60 if vert else 3,4); m=s.noise(4,5,3); s.mul(1-k*n-.08*m); return s
def dirty(s,k=.25,edge=True):
    n=s.noise(5,5,5); st=s.noise(2,40,3); s.mul(1-k*n*st)
    if edge: s.mix(smooth(.55,1,n)*smooth(s.h*.22,0,s.Y)*.55,(.30,.26,.21),.95,.6)
    return s
W_=(.86,.86,.86)      # neutral paint, takes the tint
def pane(s,x0,y0,x1,y1,z,kind,ph=0.):
    """glass between bars. kind: c clear, f frosted, u curtain, k curtain half open, n newspaper/ply covered"""
    if kind=='n':
        n=s.noise(8,8,3); return s.rect(x0,y0,x1,y1,z,.001,rgb=np.stack([.55+.1*n,.50+.1*n,.40+.08*n],-1),rough=.8)
    s.rect(x0,y0,x1,y1,z,.001,rgb=(.055,.07,.075),rough=.07,glass=1.)
    if kind=='f': n=s.noise(80,80,2); s.rect(x0,y0,x1,y1,z,.001,rgb=np.stack([.44+.08*n,.52+.08*n,.50+.08*n],-1),rough=.32,glass=.5)
    if kind in'uk':
        u=(s.X-x0)/(x1-x0); f=.5+.5*np.sin((s.X+.03*np.sin(s.Y*4+ph))*75+ph+2.2*np.sin(s.X*17+ph)); c=.36+.34*f; m=np.ones_like(u) if kind=='u' else (smooth(.36,.33,u+.05*np.sin(s.Y*5))+smooth(.70,.73,u-.05*np.sin(s.Y*4)))
        cov=np.clip(.5-s.boxd(x0,y0,x1,y1)/s.aa,0,1)*np.clip(m,0,1); s.put(cov,z,rgb=np.stack([c,c*.97,c*.9],-1),rough=.25,glass=.5)
    return s
def casement(s,cols,rows,kinds,fr=.07,mu=.045,sh=.05,z=.05,rgb=W_,tint=1.,rough=.55,transom=0,gr=True):
    w,h=s.w,s.h; s.rect(0,0,w,h,z,.006,rgb=rgb,rough=rough,tint=tint); cw=(w-2*fr-(cols-1)*mu)/cols; top=h-fr-(transom+mu if transom else 0)
    if transom: 
        for c in range(cols): x=fr+c*(cw+mu); s.sunk(x,h-fr-transom,x+cw,h-fr,.03,.006,rgb=rgb,rough=rough,tint=tint); pane(s,x+.02,h-fr-transom+.02,x+cw-.02,h-fr-.02,z-.035,'f')
    for c in range(cols):
        x=fr+c*(cw+mu); s.sunk(x-.004,fr-.004,x+cw+.004,top+.004,.012,.002,rgb=rgb,rough=rough,tint=tint); s.rect(x,fr,x+cw,top,z-.010,.006,rgb=rgb,rough=rough,tint=tint)
        ih=(top-fr-2*sh-(rows-1)*.03)/rows
        for r in range(rows):
            y=fr+sh+r*(ih+.03); s.sunk(x+sh-.008,y-.008,x+cw-sh+.008,y+ih+.008,.008,.008,rgb=rgb,rough=rough,tint=tint); pane(s,x+sh,y,x+cw-sh,y+ih,z-.032,kinds[(c+r*cols)%len(kinds)],c*2.1+r)
        s.bar(x+cw-sh*.5 if c%2==0 else x+sh*.5,h*.45,x+cw-sh*.5 if c%2==0 else x+sh*.5,h*.45+.09,.006,z+.012,rgb=(.62,.58,.48),rough=.35)
    if gr: grain(s)
    return s
@el('w_casement3',1.5,1.35)
def f(s): casement(s,3,2,'ukf'+'cuc'); return dirty(s,.18).bake()
@el('w_casement2',1.0,1.35)
def f(s): casement(s,2,3,'ffff'+'fc',sh=.055); return dirty(s,.22).bake()
@el('w_steel',1.2,1.2)
def f(s): casement(s,3,4,'ffcffcnfcffc',fr=.035,mu=.02,sh=.022,z=.03,rough=.5,gr=False); s.rust(.16); return dirty(s,.3).bake()
@el('w_slider',1.5,1.2)
def f(s):
    w,h=s.w,s.h; c=(.74,.75,.76); s.rect(0,0,w,h,.05,.004,rgb=c,rough=.33,tint=.35); s.sunk(.045,.045,w-.045,h-.045,.03,.004,rgb=(.4,.4,.41),rough=.4,tint=.3)
    for x0,x1,z,k in((.045,.80,.022,'k'),(.74,w-.045,.036,'c')):
        s.rect(x0,.05,x1,h-.05,z,.003,rgb=c,rough=.33,tint=.35); pane(s,x0+.05,.10,x1-.05,h-.10,z-.012,k,x0*3); s.rect(x0+.012,.48,x0+.03,.68,z+.004,.003,rgb=(.12,.12,.13),rough=.4)
    return dirty(s,.12).bake()
@el('w_upvc',1.5,1.5)
def f(s):
    w,h=s.w,s.h; s.rect(0,0,w,h,.06,.008,rgb=W_,rough=.3,tint=1.); 
    for x0,x1,k in((.055,.73,'k'),(.77,w-.055,'c')): s.sunk(x0,.055,x1,h-.36,.02,.004,rgb=W_,rough=.3,tint=1.); s.rect(x0+.012,.067,x1-.012,h-.372,.05,.006,rgb=W_,rough=.3,tint=1.); pane(s,x0+.075,.13,x1-.075,h-.435,.026,k,x0*4)
    s.sunk(.055,h-.32,w-.055,h-.055,.025,.006,rgb=W_,rough=.3,tint=1.); pane(s,.075,h-.30,w-.075,h-.075,.026,'c'); s.rect(.66,.6,.685,.78,.075,.006,rgb=(.75,.75,.75),rough=.3); return dirty(s,.08,False).bake()
@el('w_shut',1.0,1.35)
def f(s):
    w,h=s.w,s.h; s.rect(0,0,w,h,.05,.006,rgb=W_,rough=.65,tint=1.)
    for x0,x1 in((.06,.495),(.505,w-.06)):
        s.rect(x0,.06,x1,h-.06,.04,.006,rgb=W_,rough=.65,tint=1.)
        for y0,y1 in((.12,.60),(.68,h-.12)):
            s.sunk(x0+.055,y0,x1-.055,y1,.02,.004,rgb=W_,rough=.7,tint=1.); m=np.clip(.5-s.boxd(x0+.06,y0+.005,x1-.06,y1-.005)/s.aa,0,1); t=(s.Y-y0)/.042%1; s.put(m,.018+.018*(1-t),rgb=W_,rough=.7,tint=1.); s.mul(1-.45*m*smooth(.75,1,t))
    s.ring(.47,.63,.02,.004,.05,rgb=(.3,.28,.25),rough=.5); grain(s); n=s.noise(9,9,5); s.mix(smooth(.72,.85,n)*.8,(.47,.38,.29),.85); return dirty(s,.35).bake()
@el('w_plank',1.0,1.35)
def f(s):
    w,h=s.w,s.h; s.rect(0,0,w,h,.05,.006,rgb=W_,rough=.6,tint=1.)
    for x0,x1 in((.065,.496),(.504,w-.065)):
        s.rect(x0,.065,x1,h-.065,.036,.004,rgb=W_,rough=.6,tint=1.)
        for y0,y1 in((.12,.42),(.50,.86),(.94,h-.12)): s.sunk(x0+.06,y0,x1-.06,y1,.014,.012,rgb=W_,rough=.6,tint=1.); s.raised(x0+.085,y0+.025,x1-.085,y1-.025,.010,.03)
    s.bar(.44,.70,.56,.70,.007,.05,rgb=(.35,.33,.3),rough=.45); grain(s,k=.22); return dirty(s,.3).bake()
@el('w_vent',.6,.45)
def f(s):
    w,h=s.w,s.h; s.rect(0,0,w,h,.04,.005,rgb=W_,rough=.6,tint=1.); s.sunk(.045,.045,w-.045,h-.045,.04,.004,rgb=(.05,.05,.05),rough=.8)
    for i in range(5): y=.07+i*.075; m=np.clip(.5-s.boxd(.045,y,w-.045,y+.062)/s.aa,0,1); t=np.clip((s.Y-y)/.062,0,1); s.put(m,.008+.022*(1-t),rgb=(.42,.52,.50),rough=.25,glass=.45)
    return dirty(s,.4).bake()
@el('w_fan',.6,.45)
def f(s):
    w,h=s.w,s.h; s.rect(0,0,w,h,.03,.004,rgb=(.5,.48,.45),rough=.8); s.disc(.3,.225,.185,-.02,rgb=(.03,.03,.03),rough=.9); s.ring(.3,.225,.19,.012,.03,rgb=(.32,.31,.30),rough=.6)
    for a in range(4): t=a*np.pi/2+.4; s.poly([(.3,.225),(.3+.17*np.cos(t-.32),.225+.17*np.sin(t-.32)),(.3+.17*np.cos(t+.3),.225+.17*np.sin(t+.3))],0.,rgb=(.22,.22,.21),rough=.5)
    s.disc(.3,.225,.045,.012,.01,rgb=(.3,.29,.28),rough=.5)
    for a in range(8): t=a*np.pi/8; s.bar(.3-.185*np.cos(t),.225-.185*np.sin(t),.3+.185*np.cos(t),.225+.185*np.sin(t),.0035,.03,rgb=(.4,.39,.37),rough=.5)
    s.mix(smooth(.10,0,s.Y)*.6+.25*s.noise(4,9,4),(.12,.10,.08),.9); return s.bake()
# --- mills, dyeing houses, godowns. glass=.25 = dusty industrial glass: the shader gives it no curtain colour, and all lit windows of a building burn alike
def mill_pane(s,x0,y0,x1,y1,z,dust,t,kind='f'):
    if kind=='o':                                                             # pivot leaf, tilted open
        s.rect(x0,y0,x1,y1,-.03,.001,rgb=(.028,.032,.032),rough=.9); c=np.stack([(.47+.10*dust)*t,(.53+.10*dust)*t,(.51+.09*dust)*t],-1); s.rect(x0+.008,y0+.004,x1-.008,y0+(y1-y0)*.60,z+.03,.004,rgb=c,rough=.28,glass=.25); return s.rect(x0+.008,y0+(y1-y0)*.60-.012,x1-.008,y0+(y1-y0)*.60+.006,z+.036,.003,rgb=W_,rough=.55,tint=1.)
    if kind=='x': return s.rect(x0,y0,x1,y1,-.03,.001,rgb=(.03,.03,.03),rough=.9)   # pane missing
    if kind=='p': return s.rect(x0,y0,x1,y1,z,.001,rgb=np.stack([.43+.10*dust,.36+.09*dust,.26+.07*dust],-1),rough=.85)   # ply in its place
    return s.rect(x0,y0,x1,y1,z,.001,rgb=np.stack([(.45+.13*dust)*t,(.51+.12*dust)*t,(.50+.10*dust)*t],-1),rough=.27+.0*t,glass=.25)
@el('w_factory',2.4,1.5)
def f(s):
    """old steel window with small panes, most of them painted over or grey with cotton dust"""
    w,h=s.w,s.h; r=np.random.default_rng(5); s.rect(0,0,w,h,.03,.004,rgb=W_,rough=.6,tint=1.); d=s.noise(5,8,5); K='f'*34+'opox'+'ff'
    for i in range(8):
        for j in range(5): x0,y0=.03+i*.2945,.03+j*.29; mill_pane(s,x0,y0,x0+.27,y0+.262,.006,d,.93+.11*r.random(),K[r.integers(len(K))])
    for i in(2,4,6): s.bar(.018+i*.2945,0,.018+i*.2945,h,.014,.025,rgb=W_,rough=.6,tint=1.)
    s.rust(.16,s.tint); return dirty(s,.34).bake()
@el('w_mill',3.0,1.5)
def f(s):
    """wide steel window: 5 x 3 large panes of wired glass, the middle row can be tilted"""
    w,h=s.w,s.h; r=np.random.default_rng(11); s.rect(0,0,w,h,.045,.005,rgb=W_,rough=.55,tint=1.); d=s.noise(4,7,5); cw,ch=(w-.05)/5,(h-.05)/3
    for j in range(3):
        for i in range(5): x0,y0=.025+i*cw+.014,.025+j*ch+.014; mill_pane(s,x0,y0,x0+cw-.028,y0+ch-.028,.014,d,.95+.07*r.random(),'o' if (j,i) in((1,1),(1,3)) else 'f')
    g=np.maximum(smooth(.93,.99,np.abs(np.cos(s.X*np.pi/.05))),smooth(.93,.99,np.abs(np.cos(s.Y*np.pi/.05)))); s.mul(1-.10*g*(s.m1>.1)); s.rust(.08,s.tint); return dirty(s,.26).bake()
@el('w_louvre',2.4,1.2)
def f(s):
    """fixed steel louvres"""
    w,h=s.w,s.h; s.rect(0,0,w,h,.05,.006,rgb=W_,rough=.6,tint=1.); n=11
    for x0,x1 in((.04,.79),(.825,1.575),(1.61,2.36)):
        s.sunk(x0,.04,x1,h-.04,.08,.004,rgb=(.035,.035,.035),rough=.9)
        for i in range(n): y=.05+i*(h-.10)/n; m=np.clip(.5-s.boxd(x0,y,x1,y+.082)/s.aa,0,1); t=np.clip((s.Y-y)/.082,0,1); s.put(m,-.02+.055*(1-t),rgb=W_,rough=.55,tint=1.); s.mul(1-.55*m*smooth(.55,1,t))
    s.rust(.13,s.tint); return dirty(s,.34).bake()
@el('w_jaali',2.4,.8)
def f(s):
    """precast cement lattice, the usual ventilator of a godown"""
    w,h=s.w,s.h; n=s.noise(7,20,5); c=np.stack([.56+.12*n,.535+.12*n,.48+.11*n],-1); s.rect(0,0,w,h,.06,.004,rgb=c,rough=.92)
    for i in range(12):
        for j in range(4):
            x,y=.03+i*.195,.028+j*.186; s.sunk(x+.014,y+.014,x+.181,y+.172,.10,.014,rgb=(.045,.042,.038),rough=.95)
            for q in((x+.014,y+.014,x+.181,y+.172),(x+.014,y+.172,x+.181,y+.014)): s.bar(*q,.013,.025,rgb=(.54,.515,.46),rough=.92)
    return dirty(s,.40).bake()
@el('g_slide',5.0,2.7)
def f(s):
    """sliding gate of a factory: sheet panels in a box-section frame, open bars on top"""
    w,h=s.w,s.h; s.rect(0,0,w,h,.0,.001,rgb=(.05,.05,.05),rough=.9); n=s.noise(5,5,5)
    for y0,y1 in((.05,.12),(1.02,1.08),(1.96,2.03),(h-.09,h-.02)): s.rect(0,y0,w,y1,.07,.006,rgb=W_,rough=.45,tint=1.)
    for y0,y1 in((.12,1.02),(1.08,1.96)):
        for i in range(5): x0=.06+i*.985; s.rect(x0,y0,x0+.94,y1,.03,.004,rgb=W_,rough=.45,tint=1.); s.raised(x0+.10,y0+.10,x0+.84,y1-.10,.012,.05)
    for i in range(6): x=.0+i*.985; s.rect(x,.05,x+.06,h-.02,.075,.006,rgb=W_,rough=.45,tint=1.)
    for i in range(48): x=.06+i*.102; s.bar(x,2.03,x,h-.09,.009,.06,rgb=W_,rough=.45,tint=1.)
    s.rect(2.38,1.12,2.62,1.30,.095,.006,rgb=(.30,.29,.28),rough=.4); s.rust(.07,s.tint); return dirty(s,.30).bake()
@el('w_arch',1.0,1.9)
def f(s):
    """arched window of the old town, spandrels are wall plaster (tint = wall colour)"""
    w,h=s.w,s.h; s.rect(0,0,w,h,.06,.001,rgb=W_,rough=.9,tint=1.); cx,R=.5,.42; d=np.where(s.Y>1.30,np.hypot(s.X-cx,s.Y-1.30)-R,np.abs(s.X-cx)-R); d=np.maximum(d,.0-s.Y+.02)
    s.put(np.clip(.5-(np.abs(d-.035)-.035)/s.aa,0,1),.085,rgb=W_,rough=.85,tint=1.); s.put(np.clip(.5-d/s.aa,0,1),.03,rgb='#5b4636',rough=.6)
    g=['#7a2f22','#2f5b3c','#b98a2c','#274a6b','#7a2f22']; a=np.arctan2(s.Y-1.33,s.X-cx)
    for i in range(5): m=np.clip(.5-(d+.05)/s.aa,0,1)*(s.Y>1.335)*smooth(0,.03,np.abs((a/np.pi*5)-np.round(a/np.pi*5)))*(np.floor(np.clip(a/np.pi*5,0,4.99))==i); s.put(m,.005,rgb=g[i],rough=.2,glass=.5)
    for x0,x1 in((.10,.495),(.505,.90)):
        s.rect(x0,.03,x1,1.29,.035,.005,rgb=W_ if False else '#4d6b63',rough=.65)
        for y0,y1 in((.09,.62),(.70,1.23)):
            m=np.clip(.5-s.boxd(x0+.05,y0,x1-.05,y1)/s.aa,0,1); t=(s.Y-y0)/.045%1; s.put(m,.012+.018*(1-t),rgb='#456159',rough=.7); s.mul(1-.4*m*smooth(.75,1,t))
    n=s.noise(8,8,5); s.mix(smooth(.68,.82,n)*(d<0)*.8,(.42,.34,.27),.85); return dirty(s,.3).bake()
@el('w_strip',3.0,1.4)
def f(s):
    w,h=s.w,s.h; s.rect(0,0,w,h,.05,.004,rgb=(.62,.63,.64),rough=.35,tint=.4)
    for i,k in enumerate('kcuc'): x0=.045+i*.7325; s.sunk(x0,.05,x0+.70,h-.05,.03,.003,rgb=(.35,.36,.37),rough=.4,tint=.4); pane(s,x0+.03,.08,x0+.67,h-.08,.018,k,i*1.7)
    for i in(1,3): m=np.clip(.5-s.boxd(.075+i*.7325,.35 if i==1 else .72,.715+i*.7325,h-.08)/s.aa,0,1); t=(s.Y/.045)%1; s.put(m,.018,rgb=np.stack([.62-.2*t,.60-.2*t,.55-.2*t],-1),rough=.3,glass=.5)
    return dirty(s,.12,False).bake()
@el('w_shopglass',3.0,2.7)
def f(s):
    w,h=s.w,s.h; s.rect(0,0,w,h,.05,.004,rgb=(.30,.31,.32),rough=.35,tint=.5); s.sunk(.04,.06,w-.04,h-.05,.04,.004,rgb=(.03,.035,.04),rough=.05,glass=1.)
    for x in(.98,2.0): s.rect(x-.022,.05,x+.022,h-.05,.045,.004,rgb=(.32,.33,.34),rough=.35,tint=.5)
    s.rect(.04,2.16,w-.04,2.20,.045,.004,rgb=(.32,.33,.34),rough=.35,tint=.5); s.bar(1.10,.85,1.10,1.35,.013,.075,rgb=(.75,.75,.74),rough=.22); s.bar(1.86,.85,1.86,1.35,.013,.075,rgb=(.75,.75,.74),rough=.22); s.rect(1.468,.06,1.482,2.16,.02,.002,rgb=(.02,.02,.02),rough=.3); return s.bake()
# ------------------------------------------------------------------ doors
def leaf(s,x0,x1,y0,y1,rows,cols=1,z=.04,rgb=W_,tint=1.,rough=.45,m=.10,dep=.016,pan=.012):
    s.rect(x0,y0,x1,y1,z,.005,rgb=rgb,rough=rough,tint=tint); H=y1-y0; tot=sum(rows); ih=H-m*(len(rows)+1); y=y0+m; cw=(x1-x0-m*(cols+1))/cols
    for r in rows:
        ph=ih*r/tot
        for c in range(cols): a=x0+m+c*(cw+m); s.sunk(a,y,a+cw,y+ph,dep,.014,rgb=rgb,rough=rough,tint=tint); s.raised(a+.03,y+.03,a+cw-.03,y+ph-.03,pan,.03)
        y+=ph+m
@el('d_teak',1.0,2.1)
def f(s):
    s.rect(0,0,1,2.1,.06,.008,rgb=(.30,.17,.10),rough=.45,tint=.25); leaf(s,.075,.925,.0,2.03,(3,1.1,2.6),2,.045,(.46,.26,.14),.25,.36); grain(s,k=.38); s.rect(.83,.92,.875,1.14,.058,.004,rgb=(.66,.53,.28),rough=.3); s.bar(.80,1.03,.88,1.03,.009,.085,rgb=(.72,.6,.34),rough=.28); s.disc(.5,1.52,.014,.062,.006,rgb=(.6,.5,.3),rough=.3); return dirty(s,.15).bake()
@el('d_double',1.4,2.1)
def f(s):
    s.rect(0,0,1.4,2.1,.06,.008,rgb=W_,rough=.5,tint=1.); leaf(s,.08,.696,.0,2.02,(2.2,1,2.2),1,.045); leaf(s,.704,1.32,.0,2.02,(2.2,1,2.2),1,.045); grain(s,k=.3)
    s.bar(.62,1.02,.78,1.02,.010,.065,rgb=(.5,.46,.38),rough=.35); 
    for x in(.64,.76): s.ring(x,.93,.035,.006,.062,rgb=(.55,.48,.33),rough=.35)
    for y in(.45,1.62): s.disc(.388,y,.055,.05,.006,rgb=W_,rough=.45,tint=1.); s.disc(1.012,y,.055,.05,.006,rgb=W_,rough=.45,tint=1.)
    return dirty(s,.25).bake()
@el('d_flush',.9,2.1)
def f(s): s.rect(0,0,.9,2.1,.055,.006,rgb=W_,rough=.5,tint=.6); s.rect(.06,.0,.84,2.04,.04,.004,rgb=W_,rough=.4,tint=1.); s.bar(.06,.38,.84,.38,.002,.036,rgb=(.3,.3,.3)); s.rect(.745,.95,.785,1.17,.052,.004,rgb=(.72,.72,.70),rough=.28); s.bar(.70,1.08,.78,1.08,.009,.075,rgb=(.78,.78,.76),rough=.25); grain(s,k=.12); return dirty(s,.25).bake()
@el('d_mesh',1.0,2.1)
def f(s):
    s.rect(0,0,1,2.1,.05,.005,rgb=W_,rough=.5,tint=1.); s.sunk(.05,.0,.95,2.05,.02,.003,rgb=(.05,.05,.05),rough=.9)
    s.rect(.055,.01,.945,.72,.035,.003,rgb=W_,rough=.5,tint=1.); s.raised(.14,.10,.86,.62,.008,.03)
    m=np.clip(.5-s.boxd(.06,.72,.94,2.04)/s.aa,0,1); g=np.maximum(smooth(.55,.9,np.abs(np.sin(s.X*np.pi/.022))),smooth(.55,.9,np.abs(np.sin(s.Y*np.pi/.022)))); s.put(m,.018,rgb=np.stack([.05+.20*g]*3,-1),rough=.6)
    for x in(.07,.5,.93): s.rect(x-.016,.01,x+.016,2.04,.045,.003,rgb=W_,rough=.5,tint=1.)
    for y in(.03,.72,1.14,1.58,2.02): s.rect(.055,y-.016,.945,y+.016,.047,.003,rgb=W_,rough=.5,tint=1.)
    s.bar(.86,1.0,.86,1.16,.008,.07,rgb=(.7,.7,.68),rough=.3); s.rust(.10); return dirty(s,.25).bake()
@el('d_old',1.3,2.1)
def f(s):
    s.rect(0,0,1.3,2.1,.07,.01,rgb=(.36,.24,.15),rough=.75); 
    for x0,x1 in((.09,.645),(.655,1.21)):
        s.rect(x0,.0,x1,2.0,.045,.004,rgb=W_,rough=.75,tint=1.)
        for i in range(4): x=x0+(x1-x0)*i/4; s.bar(x,.0,x,2.0,.004,.034,rgb=(.18,.13,.09),rough=.9) if i else None
        for y in(.14,.62,1.10,1.58,1.90):
            s.rect(x0+.01,y-.045,x1-.01,y+.045,.062,.006,rgb=W_,rough=.7,tint=1.)
            for i in range(5): s.disc(x0+.06+i*(x1-x0-.12)/4,y,.015,.062,.012,rgb=(.28,.25,.22),rough=.5)
    s.bar(.60,1.32,.70,1.32,.008,.08,rgb=(.25,.23,.21),rough=.5); s.ring(.65,1.26,.045,.007,.075,rgb=(.25,.23,.21),rough=.5); grain(s,k=.45); n=s.noise(9,14,5); s.mix(smooth(.58,.75,n)*.75,(.40,.30,.21),.85); return dirty(s,.4).bake()
@el('d_balcony',.9,2.1)
def f(s):
    s.rect(0,0,.9,2.1,.055,.006,rgb=W_,rough=.5,tint=1.); leaf(s,.065,.835,.0,2.04,(1,),1,.04); s.rect(.065,.0,.835,2.04,.04,.005,rgb=W_,rough=.5,tint=1.); s.sunk(.17,.12,.73,.78,.014,.014,rgb=W_,rough=.5,tint=1.); s.raised(.20,.15,.70,.75,.010,.03)
    for y0,y1,k in((.90,1.40,'u'),(1.44,1.93,'u')): s.sunk(.165,y0,.735,y1,.012,.006,rgb=W_,rough=.5,tint=1.); pane(s,.175,y0+.01,.725,y1-.01,.015,k)
    s.rect(.755,.95,.79,1.13,.05,.004,rgb=(.68,.62,.45),rough=.3); grain(s); return dirty(s,.2).bake()
@el('d_glass',1.8,2.3)
def f(s):
    s.rect(0,0,1.8,2.3,.05,.004,rgb=(.55,.56,.57),rough=.32,tint=.4); 
    for x0,x1 in((.05,.895),(.905,1.75)): s.rect(x0,.0,x1,2.24,.035,.003,rgb=(.55,.56,.57),rough=.32,tint=.4); pane(s,x0+.06,.12,x1-.06,2.16,.015,'c')
    for x in(.82,.98): s.bar(x,.8,x,1.4,.013,.07,rgb=(.8,.8,.79),rough=.2)
    return dirty(s,.08,False).bake()
# ------------------------------------------------------------------ gates (opaque: sheet behind the pattern)
def gate_frame(s,z=.05,p=.045,rgb=W_,tint=1.,rough=.45):
    w,h=s.w,s.h
    for x0,x1 in((.02,w/2-.008),(w/2+.008,w-.02)):
        for a,b,c,d in((x0,.05,x0+p,h),(x1-p,.05,x1,h),(x0,.05,x1,.05+p),(x0,h-p,x1,h)): s.rect(a,b,c,d,z,.006,rgb=rgb,rough=rough,tint=tint)
def gate_base(s,rgb=W_,tint=1.,rough=.5,z=0.): s.rect(0,0,s.w,s.h,z-.05,.001,rgb=(.03,.03,.03),rough=.9); [s.rect(x0,.05,x1,s.h,z,.002,rgb=rgb,rough=rough,tint=tint) for x0,x1 in((.02,s.w/2-.008),(s.w/2+.008,s.w-.02))]
def latch(s,y=1.1,z=.07): c=s.w/2; s.bar(c-.14,y,c+.14,y,.011,z,rgb=(.55,.53,.50),rough=.35); s.rect(c+.03,y-.09,c+.09,y-.02,z,.008,rgb=(.62,.55,.35),rough=.3)
@el('g_vert',3.0,2.1)
def f(s):
    gate_base(s); 
    for i in range(29): x=.10+i*.1; s.bar(x,.10,x,2.05,.0125,.014,rgb=W_,rough=.45,tint=1.) if abs(x-1.5)>.03 else None
    for y in(.62,1.42): s.rect(.02,y-.022,1.49,y+.022,.045,.005,rgb=W_,rough=.45,tint=1.); s.rect(1.51,y-.022,2.98,y+.022,.045,.005,rgb=W_,rough=.45,tint=1.)
    for i in range(14): x=.15+i*.2077; s.ring(x,1.02,.075,.007,.03,rgb=(.80,.66,.34),rough=.35,tint=.15); s.disc(x,1.02,.022,.03,.01,rgb=(.80,.66,.34),rough=.35,tint=.15)
    gate_frame(s); latch(s); s.rust(.08,smooth(.4,0,s.Y)); return dirty(s,.22).bake()
@el('g_slat',3.0,2.1)
def f(s):
    gate_base(s,(.08,.08,.085),0.,.5)
    for i in range(12):
        y=.11+i*.164
        for x0,x1 in((.06,1.45),(1.55,2.94)): s.rect(x0,y,x1,y+.138,.028,.007,rgb=W_,rough=.42,tint=1.)
    n=s.noise(120,3,4); s.mul(1-.28*n*(s.tint>.5)); gate_frame(s,.05,.05,(.10,.10,.105),0.,.38)
    for x0,x1 in((.50,.56),(2.44,2.50)): s.rect(x0,.08,x1,2.06,.045,.004,rgb=(.10,.10,.105),rough=.38)
    s.bar(1.38,.85,1.38,1.35,.016,.09,rgb=(.75,.75,.74),rough=.25); return dirty(s,.15).bake()
@el('g_orn',3.0,2.1)
def f(s):
    gate_base(s); 
    for x0,x1 in((.02,1.492),(1.508,2.98)):
        W=x1-x0
        for a in range(2):
            cx=x0+W*(.25+.5*a)
            for y0,y1 in((.16,.86),(.98,1.52)): s.raised(cx-.31,y0,cx+.31,y1,.018,.02); s.sunk(cx-.25,y0+.06,cx+.25,y1-.06,.012,.012,rgb=W_,rough=.45,tint=1.)
            for cy,R in((.51,.17),(1.25,.14)):
                s.poly([(cx-R,cy),(cx,cy+R*1.4),(cx+R,cy),(cx,cy-R*1.4)],.030,rgb=(.78,.63,.32),rough=.35,tint=.2); s.poly([(cx-R*.62,cy),(cx,cy+R*.87),(cx+R*.62,cy),(cx,cy-R*.87)],.022,rgb=W_,rough=.45,tint=1.); s.disc(cx,cy,R*.33,.03,.012,rgb=(.78,.63,.32),rough=.35,tint=.2)
        s.rect(x0,1.58,x1,2.05,-.04,.002,rgb=(.04,.04,.045),rough=.9)
        for i in range(12): x=x0+.075+i*(W-.15)/11; s.bar(x,1.56,x,2.08,.009,.02,rgb=W_,rough=.45,tint=1.); s.poly([(x-.022,1.90),(x,2.0),(x+.022,1.90),(x,1.86)],.035,rgb=(.78,.63,.32),rough=.35,tint=.2)
        s.rect(x0,1.55,x1,1.60,.05,.006,rgb=W_,rough=.45,tint=1.); s.rect(x0,.895,x1,.94,.05,.006,rgb=W_,rough=.45,tint=1.)
    gate_frame(s); latch(s,1.05); s.rust(.10,smooth(.5,0,s.Y)); return dirty(s,.25).bake()
@el('g_sheet',3.0,2.1)
def f(s):
    gate_base(s)
    for x0,x1 in((.02,1.49),(1.51,2.98)):
        for y in(.74,1.42): s.rect(x0,y-.02,x1,y+.02,.03,.005,rgb=W_,rough=.55,tint=1.)
        c=(x0+x1)/2; s.rect(c-.02,.05,c+.02,2.1,.03,.005,rgb=W_,rough=.55,tint=1.)
        for i in range(12):
            for y in(.74,1.42): s.disc(x0+.06+i*(x1-x0-.12)/11,y,.008,.03,.007,rgb=W_,rough=.5,tint=1.)
    n=s.noise(7,7,3); s.H+=.010*n; s.rect(1.62,.10,2.24,1.80,s.H+.004,.003,rgb=W_,rough=.55,tint=1.) ; gate_frame(s,.045,.04); latch(s,1.0); st=s.noise(3,34,4); s.mix(smooth(.55,.9,st)*smooth(.9,.1,s.Y)*.75,(.38,.21,.12),.92); s.rust(.20); return dirty(s,.4).bake()
@el('g_laser',3.0,2.1)
def f(s):
    g=(.74,.58,.28); gate_base(s,(.10,.095,.09),0.,.4)
    for x0,x1 in((.02,1.49),(1.51,2.98)):
        a,b=x0+.12,x1-.12; s.rect(a,.62,b,1.52,.012,.004,rgb=g,rough=.36,tint=.15); u=(s.X-a)/(b-a); 
        d=np.full(s.H.shape,9.,np.float32)
        for i in range(7):
            for j in range(4): cx,cy=a+(i+.5+(j%2)*.5-.25)*(b-a)/7,.72+j*.235; th=np.arctan2(s.Y-cy,s.X-cx); r=np.hypot(s.X-cx,s.Y-cy); d=np.minimum(d,r-.062*(1+.42*np.cos(6*th)))
        m=np.clip(.5-s.boxd(a+.01,.63,b-.01,1.51)/s.aa,0,1); s.put(m*np.clip(.5+d/s.aa,0,1)*np.clip(.5-(d-.030)/s.aa,0,1)*0+m*np.clip(.5-d/s.aa,0,1),0.,rgb=(.03,.03,.03),rough=.8)
        for y0,y1 in((.12,.50),(1.64,1.98)): s.raised(a,y0,b,y1,.012,.012); s.bar(a+.04,(y0+y1)/2,b-.04,(y0+y1)/2,.012,.016,rgb=g,rough=.36,tint=.15)
        for y in(.56,1.58): s.rect(x0,y-.02,x1,y+.02,.045,.005,rgb=(.10,.095,.09),rough=.4)
    gate_frame(s,.05,.05,(.10,.095,.09),0.,.38); s.bar(1.42,.8,1.42,1.3,.014,.08,rgb=g,rough=.3); return dirty(s,.15).bake()
@el('g_factory',5.0,3.0)
def f(s):
    s.rect(0,0,5,3,-.05,.001,rgb=(.03,.03,.03),rough=.9)
    for x0,x1 in((.03,2.49),(2.51,4.97)):
        s.rect(x0,.06,x1,3,0.,.002,rgb=W_,rough=.55,tint=1.); m=np.clip(.5-s.boxd(x0,.06,x1,2.98)/s.aa,0,1); t=(s.X/.2)%1; s.put(m,.03*smooth(.1,.25,t)*smooth(.9,.75,t),rgb=W_,rough=.55,tint=1.)
        for y in(.09,1.05,2.0,2.96): s.rect(x0,y-.035,x1,y+.035,.05,.008,rgb=W_,rough=.5,tint=1.)
        for x in(x0+.035,x1-.035,(x0+x1)/2): s.rect(x-.035,.06,x+.035,3,.052,.008,rgb=W_,rough=.5,tint=1.)
        s.bar(x0+.04,1.05,(x0+x1)/2,2.0,.02,.05,rgb=W_,rough=.5,tint=1.); s.bar((x0+x1)/2,2.0,x1-.04,1.05,.02,.05,rgb=W_,rough=.5,tint=1.)
    s.rect(2.72,.10,3.62,1.95,.056,.005,rgb=W_,rough=.55,tint=1.); s.sunk(2.77,.14,3.57,1.90,.012,.01,rgb=W_,rough=.55,tint=1.); st=s.noise(3,50,4); s.mix(smooth(.55,.95,st)*smooth(1.3,.1,s.Y)*.7,(.36,.20,.12),.92); s.rust(.17); return dirty(s,.35).bake()
# ------------------------------------------------------------------ cut-outs (m1 = coverage)
def cutter(s): s.cut=True; s.rgb[:]=.8; s.tint[:]=1; s.rough[:]=.45; return s
B_=dict(rgb=W_,rough=.45,tint=1.)
@el('c_square',1.5,1.35,True)
def f(s):
    cutter(s); w,h=s.w,s.h
    for i in range(7): x=.012+i*(w-.024)/6; s.rect(x-.009,0,x+.009,h,.012,.003,**B_)
    for i in range(10): y=.012+i*(h-.024)/9; s.bar(0,y,w,y,.0065,.010,**B_)
    for i in(1,3,5): 
        cx=.012+i*(w-.024)/6; s.ring(cx,h*.5,.085,.007,.02,rgb=W_,rough=.45,tint=1.); s.poly([(cx-.05,h*.5),(cx,h*.5+.05),(cx+.05,h*.5),(cx,h*.5-.05)],.02,**B_)
    return s.rust(.12).bake(ao=.3)
@el('c_bars',1.5,1.35,True)
def f(s):
    cutter(s); w,h=s.w,s.h
    for i in range(13): x=.012+i*(w-.024)/12; s.bar(x,0,x,h,.0072,.01,**B_)
    for y in(.012,h*.25,h*.5,h*.75,h-.012): s.rect(0,y-.011,w,y+.011,.016,.003,**B_)
    return s.rust(.18).bake(ao=.3)
@el('c_diamond',1.5,1.35,True)
def f(s):
    cutter(s); w,h=s.w,s.h; p=.17
    for i in range(-9,10): s.bar(i*p,0,i*p+h,h,.0058,.008,**B_); s.bar(i*p+h,0,i*p,h,.0058,.012,**B_)
    for x in(.012,w*.333,w*.667,w-.012): s.rect(x-.011,0,x+.011,h,.018,.003,**B_)
    for y in(.012,h*.5,h-.012): s.rect(0,y-.011,w,y+.011,.02,.003,**B_)
    return s.rust(.12).bake(ao=.3)
@el('c_curl',1.5,1.35,True)
def f(s):
    cutter(s); w,h=s.w,s.h
    for i in range(9): x=.012+i*(w-.024)/8; s.bar(x,0,x,h,.0065,.01,**B_)
    for y in(.012,.20,h-.20,h-.012): s.rect(0,y-.010,w,y+.010,.014,.003,**B_)
    c=(w-.024)/8
    for i in range(8):
        cx=.012+(i+.5)*c
        for cy in(.106,h-.106): s.ring(cx,cy,.052,.006,.012,**B_)
        for cy in(h*.36,h*.64) if i%2 else(h*.5,): s.ring(cx,cy,.062,.006,.012,**B_); s.ring(cx,cy+.10,.030,.005,.012,**B_); s.ring(cx,cy-.10,.030,.005,.012,**B_)
    return s.rust(.12).bake(ao=.3)
SS=dict(rgb=(.72,.73,.74),rough=.22,tint=.15)
@el('r_steel',1.6,1.0,True,rep=1)
def f(s):
    """stainless steel railing, repeats along u"""
    cutter(s); s.bar(-.1,.955,1.7,.955,.025,.0,**SS)
    for y in(.16,.34,.52,.70): s.bar(-.1,y,1.7,y,.0105,.0,**SS)
    for x in(.0,.8,1.6): s.bar(x,0,x,.96,.021,.0,**SS)
    s.disc(.8,.02,.045,.01,**SS); s.bar(.0,.70,.0,.70,.03,.0,**SS); return s.bake(ao=.2)
@el('r_bars',1.6,1.0,True,rep=1)
def f(s):
    cutter(s); s.rect(-.1,.945,1.7,.99,.02,.005,**B_); s.rect(-.1,.07,1.7,.10,.012,.004,**B_); s.rect(-.1,.80,1.7,.825,.012,.004,**B_)
    for i in range(16): x=.05+i*.1; s.bar(x,.07,x,.95,.0068,.004,**B_)
    for i in range(8): s.ring(.1+i*.2,.882,.045,.0065,.006,**B_)
    for i in range(4): cx=.2+i*.4; s.poly([(cx-.09,.45),(cx,.62),(cx+.09,.45),(cx,.28)],.012,rgb=W_,rough=.45,tint=1.); s.disc(cx,.45,.04,.02,.01,rgb=(.80,.66,.34),rough=.35,tint=.1)
    for x in(.0,1.6): s.rect(x-.02,0,x+.02,1,.02,.005,**B_)
    return s.rust(.14).bake(ao=.25)
@el('r_geo',1.6,1.0,True,rep=1)
def f(s):
    cutter(s)
    for y in(.965,.06): s.rect(-.1,y-.02,1.7,y+.02,.02,.005,**B_)
    for i in range(3): 
        x=i*.8; s.rect(x-.02,0,x+.02,.98,.02,.005,**B_)
    for i in range(2):
        x0=.02+i*.8
        for a,b,c,d in((.10,.18,.66,.86),(.20,.28,.56,.76)):
            for q in((a,b,c,b),(a,d,c,d),(a,b,a,d),(c,b,c,d)): s.rect(x0+q[0]-.009,q[1]-.009,x0+q[2]+.009,q[3]+.009,.012,.003,**B_)
        for q in((.0,.52,.20,.52),(.56,.52,.78,.52),(.38,.06,.38,.28),(.38,.76,.38,.96)): s.rect(x0+q[0]-.007,q[1]-.007,x0+q[2]+.007,q[3]+.007,.010,.003,**B_)
    return s.rust(.12).bake(ao=.25)
@el('r_spear',1.6,1.0,True,rep=1)
def f(s):
    cutter(s)
    for y in(.12,.70): s.rect(-.1,y-.016,1.7,y+.016,.014,.004,**B_)
    for i in range(14): x=.057+i*.1143; s.bar(x,.0,x,.86,.0078,.004,**B_); s.poly([(x-.024,.86),(x,.99),(x+.024,.86),(x,.82)],.012,**B_)
    return s.rust(.2).bake(ao=.25)
@el('j_cross',1.2,.9,True,rep=1)
def f(s):
    """RCC jaali blocks 300 x 300"""
    cutter(s); c=dict(rgb=(.80,.79,.77),rough=.9,tint=1.)
    for i in range(4):
        for j in range(3):
            x,y=i*.3,j*.3; 
            for q in((0,0,.3,.045),(0,.255,.3,.3),(0,0,.045,.3),(.255,0,.3,.3)): s.rect(x+q[0],y+q[1],x+q[2],y+q[3],.05,.006,**c)
            for a,b in(((.03,.03),(.27,.27)),((.27,.03),(.03,.27))): m=np.clip(.5-(s.segd(x+a[0],y+a[1],x+b[0],y+b[1])-.022)/s.aa,0,1)*(np.abs(s.X-x-.15)<.15)*(np.abs(s.Y-y-.15)<.15); s.put(m,.046,**c)
    n=s.noise(8,10,5); s.mul(1-.35*n); return s.bake(ao=.7)
@el('j_petal',1.2,.9,True,rep=1)
def f(s):
    cutter(s); c=dict(rgb=(.80,.79,.77),rough=.9,tint=1.); s.rect(-1,-1,3,3,.05,.001,**c); s.m1[:]=1
    for i in range(4):
        for j in range(3):
            cx,cy=.15+i*.3,.15+j*.3
            for k in range(4):
                a=k*np.pi/2+np.pi/4; ux,uy=np.cos(a),np.sin(a); p=(s.X-cx)*ux+(s.Y-cy)*uy; q=-(s.X-cx)*uy+(s.Y-cy)*ux; e=np.hypot((p-.082)/.058,q/.034)-1; s.m1*=np.clip(.5+e*.034/s.aa,0,1); s.H-=.05*np.clip(.5-(e-.2)*2,0,1)*0
            for k in range(4): a=k*np.pi/2; x,y=cx+.15*np.cos(a),cy+.15*np.sin(a); d=np.hypot(s.X-x,s.Y-y)-.030; s.m1*=np.clip(.5+d/s.aa,0,1)
    n=s.noise(8,10,5); s.mul(1-.35*n); return s.bake(ao=.4)
@el('j_brick',1.2,.9,True,rep=1)
def f(s):
    """honeycomb brick parapet: every second header left out"""
    cutter(s); r=np.random.default_rng(3); ch=.075; n=s.noise(30,30,4)
    for j in range(12):
        y=j*ch; o=.0 if j%2 else .12
        for i in range(-1,6):
            x=i*.24+o; k=.70+.4*r.random(); s.rect(x,y,x+.165,y+ch-.004,.05+.006*r.random(),.007,rgb=(.52*k,.29*k,.20*k),rough=.9)
    s.rect(-1,.86,3,.9,.055,.006,rgb=(.45,.43,.40),rough=.95); s.mul(1-.3*n); return s.bake(ao=.7)
@el('j_baluster',1.2,.9,True,rep=1)
def f(s):
    """cast concrete balusters"""
    cutter(s); c=dict(rgb=(.84,.83,.80),rough=.8,tint=1.)
    for i in range(6):
        cx=.1+i*.2; t=s.Y; R=.030+.036*np.exp(-((t-.30)/.13)**2)+.020*np.exp(-((t-.62)/.09)**2)+.030*(np.exp(-((t-.10)/.022)**2)+np.exp(-((t-.80)/.022)**2)+.7*np.exp(-((t-.48)/.018)**2)); d=np.abs(s.X-cx); s.put(np.clip(.5-(d-R)/s.aa,0,1),np.sqrt(np.clip(R*R-d*d,0,None)),**c)
    s.rect(-1,0,3,.075,.05,.008,**c); s.rect(-1,.825,3,.9,.06,.012,**c); n=s.noise(8,12,5); s.mul(1-.3*n); return s.bake(ao=.6)
@el('g_channel',2.4,2.4,True)
def f(s):
    """collapsible channel gate"""
    cutter(s); w,h=s.w,s.h; n=17; p=w/(n-1)
    for i in range(n):
        x=i*p; s.rect(x-.012,.02,x+.012,h-.02,.01,.004,**B_)
        for y in(.35,.95,1.55,2.05):
            if i<n-1: s.bar(x,y-.13,x+p,y+.13,.0065,.018,**B_); s.bar(x,y+.13,x+p,y-.13,.0065,.022,**B_)
    for y in(.012,h-.012): s.rect(0,y-.022,w,y+.022,.02,.004,**B_)
    s.rust(.3); n=s.noise(5,5,5); s.mul(1-.3*n); return s.bake(ao=.3)
def cloth(s,x0,x1,y0,y1,rgb,stripe=None,sl=0,ph=0.):
    """one hanging garment. sl: 1 shirt/kurta with sleeves"""
    u=(s.X-x0)/(x1-x0); wav=.012*np.sin(s.X*26+ph)+.02*np.sin(s.X*9+ph*2); d=np.maximum(np.maximum(x0-s.X,s.X-x1),np.maximum(y0+wav-s.Y,s.Y-y1)); c=np.stack([np.full(s.H.shape,v,np.float32) for v in srgb(rgb)],-1)
    if stripe: k,q,n=stripe; c=np.where(((s.X if n>0 else s.Y)*abs(n)%1>k)[...,None],srgb(q),c)
    if sl:
        W=x1-x0; 
        for sx,dx in((x0,-1),(x1,1)): d=np.minimum(d,s.segd(sx-dx*.04,y1-.05,sx+dx*W*.42,y1-.30)-.065)
        d=np.maximum(d,-(np.hypot(s.X-(x0+x1)/2,(s.Y-y1)*1.2)-.07))
    f=np.sin(s.X*38+ph+2*np.sin(s.Y*3+ph)); s.put(np.clip(.5-d/s.aa,0,1),.012*f,rgb=c*(.86+.14*f)[...,None],rough=.92,tint=0.)
def rope(s,y): s.bar(-.1,y,s.w+.1,y,.004,.0,rgb=(.75,.72,.62),rough=.9,tint=0.)
@el('k_cloth1',3.0,1.2,True)
def f(s):
    cutter(s); s.tint[:]=0; rope(s,1.16); cloth(s,.16,.62,.42,1.15,'#c9d3dc',sl=1,ph=1); cloth(s,.98,1.42,.30,1.15,'#8a3b42',sl=1,ph=2); cloth(s,1.72,2.18,.50,1.16,'#e3d9c3',(.5,'#b8574b',14),ph=3); cloth(s,2.30,2.78,.12,1.16,'#3d5a7a',ph=4); return s.bake(ao=.2)
@el('k_cloth2',3.0,1.2,True)
def f(s):
    cutter(s); s.tint[:]=0; rope(s,1.16); cloth(s,.06,1.28,.08,1.16,'#d7b46a',(.62,'#a84a5e',-7),ph=1); cloth(s,1.44,1.86,.45,1.15,'#efeae0',sl=0,ph=2); cloth(s,2.10,2.52,.36,1.15,'#4f7d6d',sl=1,ph=5); return s.bake(ao=.2)
@el('k_cloth3',3.0,1.2,True)
def f(s):
    cutter(s); s.tint[:]=0; rope(s,1.16); cloth(s,.10,1.02,.02,1.16,'#b5476b',(.80,'#e2c15a',-9),ph=1); cloth(s,1.10,2.02,.05,1.16,'#5f86a8',(.55,'#dfe6ea',11),ph=2); cloth(s,2.12,2.40,.62,1.16,'#e9e4da',ph=3); cloth(s,2.46,2.90,.40,1.15,'#6b6f45',ph=6); return s.bake(ao=.2)
@el('k_plants',1.6,1.0,True,rep=1)
def f(s):
    cutter(s); s.tint[:]=0; r=np.random.default_rng(11)
    for i in range(5):
        cx=.16+i*.32; pw=.10+.03*r.random(); ph=.20+.06*r.random(); c=[(.55,.27,.17),(.60,.32,.20),(.72,.72,.70),(.50,.24,.16),(.25,.36,.30)][i]
        top=ph; H=.35+.40*r.random(); sp=.10+.05*r.random()
        for k in range(130):
            a=r.random()*2*np.pi; t=r.random()**.6; lx=cx+np.cos(a)*sp*t*1.15; ly=top+.05+H*r.random()*(1-.45*t); th=r.random()*np.pi; L=.020+.030*r.random(); g=.55+.75*r.random(); s.bar(lx,ly,lx+L*np.cos(th),ly+L*np.sin(th),.011+.007*r.random(),.02+.05*r.random(),rgb=(.16*g,.29*g,.085*g),rough=.6)
        s.poly([(cx-pw*.75,0),(cx+pw*.75,0),(cx+pw,ph),(cx-pw,ph)],.05,rgb=c,rough=.85); s.rect(cx-pw-.012,ph-.04,cx+pw+.012,ph,.065,.006,rgb=c,rough=.85)
    return s.bake(ao=.5)
# ------------------------------------------------------------------ machines and claddings (opaque)
@el('a_ac',.85,.58)
def f(s):
    s.rect(0,0,.85,.58,.05,.012,rgb=(.80,.80,.77),rough=.45); s.disc(.31,.29,.235,.02,rgb=(.05,.05,.05),rough=.8)
    for a in range(3): t=a*2.094+.5; s.poly([(.31,.29)]+[(.31+.21*np.cos(t+d),.29+.21*np.sin(t+d)) for d in(-.45,-.15,.15,.45)],.022,rgb=(.13,.13,.13),rough=.6)
    for R in np.arange(.045,.25,.022): s.ring(.31,.29,R,.0025,.055,rgb=(.62,.62,.60),rough=.5)
    for a in range(12): t=a*np.pi/6; s.bar(.31+.03*np.cos(t),.29+.03*np.sin(t),.31+.24*np.cos(t),.29+.24*np.sin(t),.003,.055,rgb=(.62,.62,.60),rough=.5)
    s.disc(.31,.29,.04,.06,.006,rgb=(.75,.75,.72),rough=.4); s.bar(.60,.02,.60,.56,.003,.047,rgb=(.3,.3,.3)); 
    for i in range(6): s.sunk(.65,.10+i*.03,.80,.115+i*.03,.008,.003,rgb=(.3,.3,.3),rough=.7)
    return dirty(s,.35).bake()
@el('a_cooler',.95,1.05)
def f(s):
    c=(.62,.66,.68); s.rect(0,0,.95,1.05,.05,.01,rgb=c,rough=.5,tint=.5); s.sunk(.07,.24,.88,.95,.03,.004,rgb=(.30,.25,.17),rough=.95); n=s.noise(60,40,3); m=np.clip(.5-s.boxd(.07,.24,.88,.95)/s.aa,0,1); s.mul(1-.5*n*m)
    for i in range(11): y=.265+i*.0625; mm=np.clip(.5-s.boxd(.07,y,.88,y+.036)/s.aa,0,1); t=np.clip((s.Y-y)/.036,0,1); s.put(mm,.035+.03*(1-t),rgb=c,rough=.5,tint=.5)
    s.rect(.0,.0,.95,.17,.055,.01,rgb=c,rough=.5,tint=.5); s.rust(.24,smooth(.6,0,s.Y)); return dirty(s,.35).bake()
@el('a_meter',.45,.55)
def f(s): s.rect(0,0,.45,.55,.03,.012,rgb=(.66,.67,.64),rough=.5); s.rect(.09,.24,.36,.46,.045,.006,rgb=(.10,.10,.10),rough=.25); s.rect(.13,.33,.32,.40,.05,.003,rgb=(.42,.50,.40),rough=.3); s.disc(.225,.12,.022,.04,.008,rgb=(.3,.3,.3),rough=.4); s.rust(.16); return dirty(s,.4).bake()
@el('a_solar',2.0,1.0)
def f(s):
    s.rect(0,0,2,1,.03,.004,rgb=(.70,.71,.72),rough=.35); s.sunk(.025,.025,1.975,.975,.01,.002,rgb=(.02,.035,.085),rough=.10,glass=0.)
    for i in range(13): s.bar(.025+i*.1625,.02,.025+i*.1625,.98,.0016,.02,rgb=(.42,.46,.52),rough=.4)
    for i in range(7): s.bar(.02,.025+i*.158,1.98,.025+i*.158,.0016,.02,rgb=(.42,.46,.52),rough=.4)
    return s.bake()
@el('s_tank',1.0,1.0,rep=1)
def f(s):
    """ribbed polyethylene water tank wall"""
    t=(s.Y/.25)%1; s.rect(-1,-1,3,3,0,.001,rgb=W_,rough=.45,tint=1.); s.H+=.022*smooth(.0,.12,t)*smooth(.62,.5,t); n=s.noise(5,8,5); st=s.noise(2,30,3); s.mul(1-.22*n*st); s.mix(.35*n,(.55,.50,.42),.8,.5); return s.bake(ao=.5)
@el('s_acp',2.4,2.4,rep=1)
def f(s):
    """aluminium composite panels 1200 x 600 with dark joints"""
    s.rect(-1,-1,4,4,.02,.001,rgb=W_,rough=.28,tint=1.); r=np.random.default_rng(2)
    for i in range(2):
        for j in range(4): k=.93+.07*r.random(); m=s.boxd(i*1.2,j*.6,i*1.2+1.2,j*.6+.6)<0; s.rgb[m]*=k; s.H+=m*(.004*r.random()*(s.X-i*1.2)+.003*r.random()*(s.Y-j*.6))
    for i in range(3): s.rect(i*1.2-.007,-1,i*1.2+.007,4,.004,.003,rgb=(.06,.06,.06),rough=.8)
    for j in range(5): s.rect(-1,j*.6-.007,4,j*.6+.007,.004,.003,rgb=(.06,.06,.06),rough=.8)
    n=s.noise(3,12,4); s.mul(1-.10*n); return s.bake(ao=.2)
@el('s_curtain',2.4,3.0,rep=1)
def f(s):
    """glass curtain wall 1200 x 1500 with aluminium caps"""
    s.rect(-1,-1,4,4,.0,.001,rgb=(.045,.075,.10),rough=.06,glass=1.); r=np.random.default_rng(8)
    for i in range(2):
        for j in range(2): m=s.boxd(i*1.2,j*1.5,i*1.2+1.2,j*1.5+1.5)<0; a,b=(r.random(2)-.5)*.012; s.H+=m*(a*(s.X-i*1.2)+b*(s.Y-j*1.5)); s.rgb[m]*=.8+.5*r.random()
    m=((s.Y%3)<.55); s.rgb[m]=s.rgb[m]*.5+np.array([.05,.07,.09],np.float32)*.5; s.m1[m]=0
    for i in range(3): s.rect(i*1.2-.028,-1,i*1.2+.028,4,.05,.006,rgb=(.42,.44,.46),rough=.32,tint=.3)
    for j in(0,.55,1.5,3.0): s.rect(-1,j-.024,4,j+.024,.045,.006,rgb=(.42,.44,.46),rough=.32,tint=.3)
    return s.bake(ao=.2)
@el('s_plain',1.0,1.0,rep=1)
def f(s): s.rect(-1,-1,3,3,0,.001,rgb=(.9,.9,.9),rough=.5,tint=1.); n=s.noise(5,5,6); m=s.noise(24,24,4); s.mul(1-.16*n); s.H+=.0012*m; s.rough=.42+.25*n; return s.bake(ao=0)
@el('s_wood',1.2,1.2,rep=1)
def f(s):
    s.rect(-1,-1,3,3,.0,.001,rgb=(.42,.25,.14),rough=.5,tint=.35); r=np.random.default_rng(4)
    for i in range(8): x=i*.15; m=s.boxd(x,-1,x+.15,3)<0; s.rgb[m]*=.75+.5*r.random(); s.rect(x-.003,-1,x+.003,3,-.004,.002,rgb=(.10,.06,.04),rough=.9)
    grain(s,k=.4); return s.bake()
@el('s_rooftile',.96,.96,rep=1)
def f(s):
    """terrace finished with clay tiles 240 x 120, grey pointing, years of dust"""
    r=np.random.default_rng(6); s.rect(-1,-1,3,3,0,.001,rgb=(.42,.40,.37),rough=.95)
    for j in range(8):
        for i in range(-1,5): x=i*.24+(.12 if j%2 else 0); y=j*.12; k=.78+.35*r.random(); s.rect(x+.006,y+.006,x+.234,y+.114,.006+.002*r.random(),.003,rgb=(.50*k,.31*k,.24*k),rough=.92)
    n=s.noise(4,4,5); s.mix(.25+.55*n,(.42,.38,.33),.95); return s.bake()
@el('s_shopboard',3.0,.9)
def f(s): s.rect(0,0,3,.9,.05,.01,rgb=(.5,.5,.5),rough=.4); s.sunk(.03,.03,2.97,.87,.01,.004,rgb=W_,rough=.45,tint=1.); return dirty(s,.25).bake()
@el('s_glass',1.2,1.0,rep=1)
def f(s):
    """toughened glass pane of a balcony railing: greenish, reflective"""
    n=s.noise(3,4,4); s.rect(-1,-1,3,3,0,.001,rgb=np.stack([.33+.10*n,.43+.10*n,.41+.10*n],-1),rough=.08); st=s.noise(2,30,3); s.mul(1-.12*st); s.rough=.07+.10*n; return s.bake(ao=0)
@el('w_march',1.8,3.2)
def f(s):
    """tall pointed arch with a jaali fanlight and panelled door: mosque, gurudwara, old hall. Spandrels take the wall colour"""
    w,h=s.w,s.h; s.rect(0,0,w,h,.10,.001,rgb=W_,rough=.8,tint=1.); cx=.9; yb=2.05; R=1.02; a=.70
    arc=np.maximum(np.hypot(s.X-(cx-a+R),s.Y-yb),np.hypot(s.X-(cx+a-R),s.Y-yb))-R; side=np.abs(s.X-cx)-a; d=np.where(s.Y>yb,arc,side)
    for o,z,c,t in((.10,.135,W_,1.),(.045,.115,(.93,.92,.88),.0),(.0,.05,(.55,.50,.42),.0)): s.put(np.clip(.5-(d-o)/s.aa,0,1),z,rgb=c,rough=.7,tint=t)
    inn=np.clip(.5-(d+.05)/s.aa,0,1); s.put(inn,.0,rgb=(.05,.055,.06),rough=.2,glass=.5); g=np.maximum(smooth(.62,.9,np.abs(np.sin((s.X+s.Y)*np.pi/.13))),smooth(.62,.9,np.abs(np.sin((s.X-s.Y)*np.pi/.13)))); s.put(inn*(s.Y>yb+.02)*g,.03,rgb=(.80,.78,.72),rough=.8)
    s.rect(cx-a+.05,yb-.05,cx+a-.05,yb+.02,.045,.006,rgb=(.80,.78,.72),rough=.8); leaf(s,.25,.892,.0,yb-.05,(2.2,1.2,2.2),1,.03,(.36,.22,.13),.35,.5,.09); leaf(s,.908,1.55,.0,yb-.05,(2.2,1.2,2.2),1,.03,(.36,.22,.13),.35,.5,.09); return dirty(s,.18).bake()
# ---- finishes of newer homes (all drawn here, tile patterns are generic)
def cells(s,cw,ch,off=.5):
    """running bond: cell number and distance to the joint. The picture must hold whole cells"""
    r=np.floor(s.Y/ch); x=s.X+(r%2)*off*cw; c=np.floor(x/cw); nx=round(s.w/cw); u=x-c*cw; v=s.Y-r*ch; d=np.minimum(np.minimum(u,cw-u),np.minimum(v,ch-v)); return r.astype(int),(c%nx).astype(int),u,v,d
def rnd(s,r,c,k=0): return np.random.default_rng(s.seed*7+k).random((256,256)).astype(np.float32)[r%256,c%256]
@el('t_ledge',1.2,1.2,rep=1)
def f(s):       # split stone strips, cream to rust
    g=np.random.default_rng(3); y=0; s.rect(-1,-1,3,3,0,.001,rgb=(.16,.13,.10),rough=.95); pal=[(.80,.70,.55),(.72,.60,.45),(.86,.78,.65),(.62,.49,.36),(.76,.66,.54),(.68,.62,.55)]; n=s.noise(60,18,4); m=s.noise(10,10,4)
    hs=g.choice([.04,.05,.06,.075],40); k=0; tops=[0.]
    while tops[-1]<1.2-.03: tops.append(min(1.2,tops[-1]+hs[k])); k+=1
    tops[-1]=1.2
    for a,b in zip(tops,tops[1:]):
        x=-g.random()*.3; first=x
        while x<1.2:
            w=.14+.28*g.random(); z=.012+.022*g.random(); c=np.array(pal[g.integers(len(pal))])*(.86+.24*g.random()); c3=c[None,None]*(.72+.42*n[...,None])*(.9+.18*m[...,None]); s.rect(x+.0015,a+.0015,min(x+w,1.3)-.0015,b-.0015,z+.006*n,.006,rgb=c3,rough=.88); x+=w
    return s.bake(ao=.9,bump=1.1)
@el('t_elev',1.8,1.8,rep=1)
def f(s):       # glossy 60 x 30 wall tiles, some with a wavy relief; takes the tint
    r,c,u,v,d=cells(s,.6,.3,0); q=rnd(s,r,c); hi=(rnd(s,r,c,1)<.30)&(r%3!=1); n=s.noise(9,14,5); m=s.noise(26,70,3); base=.70+.13*n+.05*m+.10*(q-.5); s.rgb=np.stack([base,base*.985,base*.955],-1); s.tint[:]=1; s.rough[:]=.24+.10*n
    wave=np.sin((v/.3*5+.45*np.sin(u/.6*6.283))*6.283); s.H=np.where(hi,.0016*wave,.0012*n); s.rgb*=np.where(hi,.965+.035*wave,1.)[...,None]; j=smooth(.0035,.0015,d); s.H-=.003*j; s.mix(j,(.55,.53,.49),.8,.4); return s.bake(ao=.4)
@el('t_block',1.2,1.2,rep=1)
def f(s):       # printed "3D cube" elevation tile in three greys-browns; takes the tint a little
    a,b=.2,.1155*2; y=s.Y/1.2*6; r=np.floor(y); fy=y-r; x=s.X/.4+.5*(r%2); c=np.floor(x); fx=x-c; up=fy>.5-np.abs(fx-.5)*1.; n=s.noise(20,20,4)
    k=np.where(np.abs(fx-.5)+np.abs(fy-.62)*1.25<.36,.82,np.where(fx<.5,.72,.62)); e=np.minimum(np.abs(fx-.5),np.abs(np.abs(fx-.5)+np.abs(fy-.62)*1.25-.36)); q=k*(.90+.16*n); s.rgb=np.stack([q,q*.97,q*.92],-1); s.tint[:]=.75; s.rough[:]=.30+.12*n; j=smooth(.02,.006,np.minimum(np.minimum(s.X%.4,.4-s.X%.4),np.minimum(s.Y%.4,.4-s.Y%.4))*2.5); s.H=.004*k-.003*j; s.mix(j,(.42,.40,.37),.8,.3); return s.bake(ao=.3)
@el('t_gutka',1.2,1.2,rep=1)
def f(s):       # thin machine-made brick slips with grey pointing
    r,c,u,v,d=cells(s,.24,.075,.5); q=rnd(s,r,c); q2=rnd(s,r,c,1); n=s.noise(50,50,4); s.rgb=np.stack([.60+.14*q,.29+.09*q+.03*q2,.185+.06*q],-1)*(.80+.3*n)[...,None]; s.rough[:]=.82; s.H=.007*smooth(.004,.010,d)+.0015*n; s.mix(smooth(.0065,.0045,d),(.60,.57,.52),.95); return s.bake(ao=.7)
@el('t_check',1.2,1.2,rep=1)
def f(s):       # parking tiles with small squares; takes the tint
    r,c,u,v,d=cells(s,.3,.3,0); q=rnd(s,r,c); n=s.noise(12,12,5); w=np.minimum((s.X%.075),.075-(s.X%.075)); h=np.minimum((s.Y%.075),.075-(s.Y%.075)); e=np.minimum(w,h); s.H=.004*smooth(.004,.011,e); b=.60+.12*q-.20*n; b=b*(.72+.28*smooth(.003,.010,e)); s.rgb=np.stack([b,b*.98,b*.94],-1); s.tint[:]=1; s.rough[:]=.75; s.mix(smooth(.005,.002,d),(.33,.31,.28),.95,.8); return s.bake(ao=.7)
@el('p_groove',1.2,1.2,rep=1)
def f(s):       # painted plaster with wide horizontal grooves
    n=s.noise(5,5,6); m=s.noise(70,70,3); y=np.minimum(s.Y%.3,.3-s.Y%.3); s.H=-.012*smooth(.014,.007,y)+.0012*m; b=.86-.10*n-.04*m; b=b*(1-.20*smooth(.013,.006,y)); s.rgb=np.stack([b,b,b],-1); s.tint[:]=1; s.rough[:]=.82; return s.bake(ao=.55)
def om(s,cx,cy,k,z,**kw):
    """the word Om, own brush strokes"""
    P=[]
    def arc(x,y,r,a0,a1,q=1.,n=26): t=np.radians(np.linspace(a0,a1,n)); return list(zip(x+r*np.cos(t),y+r*q*np.sin(t)))
    P.append(arc(-.24,.20,.17,155,-78)+arc(-.25,-.15,.20,78,-150)); P.append([(-.17,.03),(-.05,.05)]+arc(.10,-.13,.19,140,260)[::1][:0]+[(.04,.0),(.10,-.12),(.17,-.24)]+arc(.31,-.13,.17,222,450)+[(.24,.0),(.19,-.08)]); P.append(arc(.20,.47,.18,205,335,.8))
    for p in P:
        for (x0,y0),(x1,y1) in zip(p,p[1:]): s.bar(cx+x0*k,cy+y0*k,cx+x1*k,cy+y1*k,.043*k,z,**kw)
    return s.disc(cx+.20*k,cy+.50*k,.055*k,z+.002,.002,**kw)
@el('e_om',.32,.32)
def f(s):       # the auspicious tile over the door
    s.rect(0,0,.32,.32,.01,.004,rgb=(.93,.88,.74),rough=.18); s.rect(.012,.012,.308,.308,.012,.002,rgb=(.66,.13,.09),rough=.2); s.rect(.024,.024,.296,.296,.013,.002,rgb=(.95,.74,.24),rough=.2)
    for i in range(24): a=i*np.pi/12; s.poly([(.16+.128*np.cos(a),.16+.128*np.sin(a)),(.16+.098*np.cos(a+.13),.16+.098*np.sin(a+.13)),(.16+.098*np.cos(a-.13),.16+.098*np.sin(a-.13))],.014,rgb=(.80,.26,.08),rough=.2)
    s.disc(.16,.16,.100,.015,.002,rgb=(.97,.92,.78),rough=.2); om(s,.158,.150,.155,.016,rgb=(.68,.08,.07),rough=.25); return s.bake()
@el('e_plate',.5,.28)
def f(s):       # house name plate: black granite, engraved lines that cannot be read on purpose
    n=s.noise(90,90,3); s.rect(0,0,.5,.28,.02,.006,rgb=np.stack([.05+.06*n]*3,-1),rough=.12); s.rect(.012,.012,.488,.268,.021,.001,rgb=(.72,.58,.26),rough=.3); s.rect(.018,.018,.482,.262,.021,.001,rgb=np.stack([.05+.06*n]*3,-1),rough=.12); g=np.random.default_rng(5)
    for y,h,x0,x1 in((.165,.045,.07,.43),(.095,.030,.11,.39),(.050,.020,.15,.35)):
        x=x0
        while x<x1: w=.012+.02*g.random(); s.rect(x,y,min(x+w,x1),y+h*(.6+.4*g.random()),.0215,.001,rgb=(.86,.72,.36),rough=.3); x+=w+.006+(.014 if g.random()<.2 else 0)
    return s.bake()
@el('k_bougain',2.0,1.4,True,rep=1)
def f(s):       # creeper that hangs over a parapet: thick on top, thin tails, pink bracts
    cutter(s); s.tint[:]=0; g=np.random.default_rng(11); s.rough[:]=.7
    for _ in range(26):
        x=g.random()*2; y=1.38; L=.35+.95*g.random()**1.3
        for t in np.linspace(0,1,int(L/.035)):
            px=x+.10*np.sin(t*3+x*9)*t; py=y-t*L
            for o in(-2,0,2):
                R=.030+.022*g.random(); a=g.random()*6.28; q=(px+(g.random()-.5)*.17*(1.2-t*.8),py+(g.random()-.5)*.09); bloom=g.random()<.38+.22*np.sin(x*4); c=np.array((.80,.12,.42)) if bloom else np.array((.20,.33,.10)); c=c*(.62+.55*g.random()); cx,cy=np.cos(a)*R,np.sin(a)*R; pts=[(q[0]+cx+o*0,q[1]+cy),(q[0]-cy*.55,q[1]+cx*.55),(q[0]-cx,q[1]-cy),(q[0]+cy*.55,q[1]-cx*.55)]
                x0,x1,y0,y1=[int(v) for v in((q[0]-.07)/2*s.N,(q[0]+.07)/2*s.N,(1-(q[1]+.07)/1.4)*s.N,(1-(q[1]-.07)/1.4)*s.N)]; x0,y0=max(0,x0),max(0,y0); x1,y1=min(s.N,x1),min(s.N,y1)
                if x1<=x0 or y1<=y0: continue
                w=Relief.__new__(Relief); w.__dict__.update({k:(v[y0:y1,x0:x1] if isinstance(v,np.ndarray) and v.ndim>1 else v) for k,v in s.__dict__.items()}); w.poly(pts,.01+.02*g.random(),rgb=tuple(c),rough=.65)
                for k in('H','rgb','rough','tint','m1'): getattr(s,k)[y0:y1,x0:x1]=getattr(w,k)
    return s.bake(ao=.5)
@el('g_wood',3.0,2.1)
def f(s):       # black steel frame with horizontal wood-look boards
    gate_base(s,rgb=(.10,.10,.105),tint=.0,rough=.4); n=s.noise(90,4,5); m=s.noise(6,3,3); g=np.random.default_rng(4)
    for x0,x1 in((.02,1.492),(1.508,2.98)):
        for i in range(12): y=.13+i*.158; k=.82+.3*g.random(); c=np.stack([.50*k+.16*n,.29*k+.11*n,.16*k+.07*n],-1)*(.86+.2*m)[...,None]; s.rect(x0+.05,y,x1-.05,y+.142,.022,.004,rgb=c,rough=.42,tint=.15)
        s.rect(x0+.62,.08,x0+.66,2.06,.034,.004,rgb=(.72,.73,.74),rough=.22)
    for x in(1.42,1.58): s.bar(x,.80,x,1.45,.016,.055,rgb=(.80,.81,.82),rough=.18)
    return dirty(s,.12).bake()
@el('g_ss',3.0,2.1)
def f(s):       # sheet gate with stainless bars, rings and a laser cut band; the sheet takes the tint
    gate_base(s,rgb=W_,tint=1.,rough=.45)
    for x0,x1 in((.02,1.492),(1.508,2.98)):
        for y0,y1 in((.10,.74),(.80,1.36)): s.sunk(x0+.06,y0,x1-.06,y1,.010,.01,rgb=W_,rough=.45,tint=.9)
        s.rect(x0+.06,1.42,x1-.06,2.02,-.04,.002,rgb=(.04,.04,.045),rough=.8)
        for i in range(13): x=x0+.10+i*(x1-x0-.20)/12; s.bar(x,1.42,x,2.02,.010,.02,rgb=(.78,.79,.80),rough=.2)
        for i in range(5): s.ring(x0+.20+i*(x1-x0-.40)/4,1.72,.085,.011,.03,rgb=(.84,.74,.42),rough=.22)
        for y in(.42,1.08): s.bar(x0+.12,y,x1-.12,y,.013,.025,rgb=(.80,.81,.82),rough=.2)
        for i in range(3): s.disc(x0+.36+i*.37,.77,.05,.03,.012,rgb=(.86,.76,.44),rough=.22)
    latch(s); return dirty(s,.12).bake()

if __name__=='__main__':
    import sys
    from PIL import Image,ImageDraw
    from relief import shade
    names=[n for n in E if len(sys.argv)<3 or any(a in n for a in sys.argv[2].split(','))]; C=int(sys.argv[3]) if len(sys.argv)>3 else 8; S=230; R=(len(names)+C-1)//C; im=Image.new('RGB',(C*S,R*(S+12)),(15,15,15)); d=ImageDraw.Draw(im)
    for i,n in enumerate(names):
        f,w,h,cut,meta=E[n]; t=f(Relief(w,h,1024,seed=sum(map(ord,n)))); t['cut']=cut; p=shade(t,tint=[(.80,.72,.55),(.45,.28,.18),(.62,.74,.70),(.35,.42,.50),(.75,.75,.74)][i%5]); k=(S-6)/max(w,h); p=p.resize((max(2,int(w*k)),max(2,int(h*k))),Image.LANCZOS); im.paste(p,(i%C*S+3,i//C*(S+12)+12)); d.text((i%C*S+3,i//C*(S+12)),n,fill=(255,255,120))
    im.save(sys.argv[1]); print(im.size,len(names))
