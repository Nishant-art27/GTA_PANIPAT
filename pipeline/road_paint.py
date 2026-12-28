"""Zebra strips, stop lines and extra openings of dividers -> roadstruct.json (paint, gaps).  road_paint.py [web folder]   run after build_roads.py; asks nothing from outside
paint: [edge, from, to, code] in metres along the edge (8 / 9 = zebra on the left / right half, 2 / 5 = stop line on the left / right half); gaps: [edge, from, to] = divider open"""
import sys,json,math,os
H=os.path.dirname(os.path.abspath(__file__)); W=sys.argv[1] if len(sys.argv)>1 else os.path.join(H,'..','web'); C=os.path.join(H,'custom','shamli_paint.json'); C=C if os.path.exists(C) else os.path.join(H,'shamli_paint.json')
D=json.load(open(C)); E=json.load(open(W+'/data/roads.json'))['edges']; F=W+'/data/roadstruct.json'; S=json.load(open(F)); paint,gaps,far=[],[],0
A=[]
for i,e in enumerate(E):
    if not e.get('div'): continue  # every road that is one line with a divider; not by name, street names change
    p=e['pts']; q=[(p[k],p[k+2]) for k in range(0,len(p),3)]; s=[0]
    for a,b in zip(q,q[1:]): s.append(s[-1]+math.dist(a,b))
    A.append((i,q,s))
def on(x,z):
    best=(1e9,)
    for i,q,s in A:
        for k in range(len(q)-1):
            (ax,az),(bx,bz)=q[k],q[k+1]; dx,dz=bx-ax,bz-az; L=dx*dx+dz*dz or 1; t=max(0,min(1,((x-ax)*dx+(z-az)*dz)/L)); d=math.hypot(ax+dx*t-x,az+dz*t-z)
            if d<best[0]: best=(d,i,s[k]+math.sqrt(L)*t,s[-1],1 if dx>0 else -1,(dx/math.sqrt(L),dz/math.sqrt(L)))
    return best
for c in D['crossings']:
    d,i,s,L,w,t=on(c['x'],c['z']); 
    if d>4: far+=1; continue
    def put(o,a,b,code,lst=paint):  # o = metres east of the point: find the edge there, it may be the next one
        t0=t if w>0 else (-t[0],-t[1]); d2,j,s2,L2,w2,_=on(c['x']+t0[0]*o,c['z']+t0[1]*o); 
        lo,hi=sorted((s2+a*w2,s2+b*w2)); lo,hi=max(.3,lo),min(L2-.3,hi)
        if hi-lo<.2: return
        lst.append([j,round(lo,2),round(hi,2)]+([] if code is None else [code[0] if w2>0 else code[1]]))
    put(c['north'],-1.5,1.5,(8,9)); put(c['north']-3.65,-.15,.15,(2,5)); put(c['south'],-1.5,1.5,(9,8)); put(c['south']+3.65,-.15,.15,(5,2))
    if 'open' in c: m=(c['open'][0]+c['open'][1])/2; h=(c['open'][1]-c['open'][0])/2; put(m,-h,h,None,gaps)
S['paint'],S['gaps']=paint,gaps; json.dump(S,open(F+'.new','w'),separators=(',',':')); os.replace(F+'.new',F); print(f'{len(paint)} strips and lines, {len(gaps)} openings, {far} crossings without a road')
