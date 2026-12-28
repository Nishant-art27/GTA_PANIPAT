"""Service roads beside the two northern slip lanes of the NH-44 (s 3911-4398, s = metres along the axis of the highway from the south). Called by build_roads.py; run alone it corrects the present web/data/roads.json (twice changes nothing more).
MEASURED on the satellite picture (Esri/Vantor, 13 Feb 2025) by the bright strips of earth on both sides of the road, every 12 m, good to about 0.4 m. The slip lanes are younger than the owner's pictures of June 2023:
east  the service road lost 2 m on its inner side to the slip lane; west it was moved 1.6 m outwards. Everywhere else the table in roads_nh44.json stays valid.
Only points and widths change, no number of an edge or node."""
import json,os,math,numpy as np
WAY={774936236:'e',169034047:'w',-20000001:'slip'}
MID={'e':[(4139,20.0),(4160,20.4),(4184,20.9),(4364,20.9),(4380,20.4),(4395,19.6)],                       # distance of the middle of the road from the axis
     'w':[(3911,20.1),(3930,20.7),(3950,21.5),(3966,21.65),(4134,21.65),(4150,21.1),(4170,20.1),(4190,19.5),(4206,19.25),(4368,19.25),(4403,18.8),(4455,17.9)],
     'slip':[(4139,20.0),(4165,17.9),(4182,16.4),(4200,14.9),(4220,13.3)]}
WIDTH=[('e',4258,4395,5.0),('e',4139,4258,5.6)]
def fix(nodes,edges,nh):
    X,Z=np.array(nh['x'],float),np.array(nh['z'],float); S=np.r_[0,np.cumsum(np.hypot(np.diff(X),np.diff(Z)))]
    def at(s,o):
        dx,dz=np.interp(s+2,S,X)-np.interp(s-2,S,X),np.interp(s+2,S,Z)-np.interp(s-2,S,Z); l=math.hypot(dx,dz); return round(float(np.interp(s,S,X)-dz/l*o),2),round(float(np.interp(s,S,Z)+dx/l*o),2)
    def near(x,z):
        dx,dz=np.diff(X),np.diff(Z); L=dx*dx+dz*dz; t=np.clip(((x-X[:-1])*dx+(z-Z[:-1])*dz)/L,0,1); d=np.hypot(X[:-1]+dx*t-x,Z[:-1]+dz*t-z); k=int(d.argmin()); l=math.sqrt(L[k]); return S[k]+t[k]*l,((x-X[k])*-dz[k]+(z-Z[k])*dx[k])/l
    moved={}; n=0
    for e in edges:
        side=WAY.get(e['osm'])
        if not side: continue
        p=e['pts']; q=[near(p[k],p[k+2]) for k in range(0,len(p),3)]; T=MID[side]; lo,hi=T[0][0],T[-1][0]; sg=-1 if side=='w' else 1
        if max(a[0] for a in q)<lo+1 or min(a[0] for a in q)>hi-1: continue
        new=[(s,sg*float(np.interp(s,*zip(*T))) if lo-1<=s<=hi+1 else o,p[3*k+1]) for k,(s,o) in enumerate(q)]; down=new[0][0]>new[-1][0]; a,b=sorted((new[0][0],new[-1][0]))
        have=[s for s,_,_ in new]; new+=[(float(s),sg*o,0.0) for s,o in T if a+3<s<b-3 and min(abs(s-h) for h in have)>3]; new.sort(key=lambda r:-r[0] if down else r[0])
        if side=='slip': new=[r for r in new if r[0]>=hi or any(abs(r[0]-s)<3 for s,_ in T)]
        P=[]
        for k,(s,o,y) in enumerate(new):
            same=next((j for j,(s0,o0) in enumerate(q) if s0==s and abs(o0-o)<.02),None); x,z=(p[3*same],p[3*same+2]) if same is not None else at(s,o); P+=[x,y,z]
        for nd,i in((e['a'],0),(e['b'],len(P)-3)): moved[nd]=(P[i],P[i+2])
        e['pts']=P; e['len']=round(sum(math.hypot(P[k+3]-P[k],P[k+5]-P[k+2]) for k in range(0,len(P)-3,3)),2); n+=1
        for sd,s0,s1,w in WIDTH:
            if side==sd and a>s0-3 and b<s1+3: e['w']=w; e['wsrc']='image'
    for nd,(x,z) in moved.items(): nodes[nd][0],nodes[nd][2]=x,z
    for e in edges:                                               # side roads follow with their last point
        for nd,i in((e['a'],0),(e['b'],-3)):
            if nd in moved: p=e['pts']; j=i if i>=0 else len(p)+i; p[j],p[j+2]=moved[nd]; e['len']=round(sum(math.hypot(p[k+3]-p[k],p[k+5]-p[k+2]) for k in range(0,len(p)-3,3)),2)
    print('service roads beside the slip lanes: pieces',n,'nodes',len(moved)); return nodes,edges
if __name__=='__main__':
    f='web/data/roads.json'; R=json.load(open(f)); nh=json.load(open('web/data/roadstruct.json'))['nh']; fix(R['nodes'],R['edges'],nh); json.dump(R,open(f+'.tmp','w'),separators=(',',':'),ensure_ascii=False); os.replace(f+'.tmp',f)
