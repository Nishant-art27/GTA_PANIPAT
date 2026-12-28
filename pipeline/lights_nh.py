"""NH-44 street lamps where they really stand. Called by build_lights.py after lights_clear; run alone it corrects the present web/data/lights.pack (running it twice changes nothing more).
MEASURED   on the satellite picture (Esri, Feb 2025) by the posts and their shadows, and seen in the owner's photos of the stretch s 4050-4620 (s = metres along the axis of the highway from the south, roadstruct.json):
           big viaduct: double-arm posts on the median, about 30 m apart. Everywhere else from Anaj Mandi to the north end: none on the median, none on the outer edge of the
           service roads, but double-arm posts on both sides, 40 m apart, beside the grill at street level and on the edge of the deck of the small flyovers.
TOLL       no electric pole and no wire on the asphalt of the toll plaza (its outline is TOLL in web/js/world/gohana.js).
RULE       height 10 m, brightness and colour of the light from the lamp of build_lights.py that stood nearest. South of s 1890 (NFL side) nothing is changed."""
import json,os,re,numpy as np,shapely
from shapely import STRtree
from pack import read_pack,write_pack
steps=lambda a,b,d:list(np.arange(a,b+.01,d))
VIA=[4467.3,4499.3,4528.5,4558.,4588.,4618.4]+[4618.4+30.16*k for k in range(1,15)]+steps(5070,6240,30)+steps(6268,6448,30)+steps(6485,7655,30)+steps(7680,7890,30)+[7919.,7944.,7969.5,7999.5,8029.5]
BOTH=steps(1929,4209,40)+steps(8078,10538,40); EAST=[4242.,4275.,4310.,4342.,4374.,4406.]; WEST=steps(4247,4407,40)
SOUTH,V0,V1=1890.,4440.,8040.
def fix(arr,roads='web/data/roads.json',struct='web/data/roadstruct.json'):
    A={k:np.array(v) for k,v in arr.items()}; h=json.load(open(struct))['nh']; X,Z,Y,C,W=(np.array(h[k],float) for k in('x','z','y','c','w')); S=np.r_[0,np.cumsum(np.hypot(np.diff(X),np.diff(Z)))]
    def ax(s):
        d=[np.interp(s+2,S,v)-np.interp(s-2,S,v) for v in(X,Z)]; l=np.hypot(*d); return np.interp(s,S,X),np.interp(s,S,Z),-d[1]/l,d[0]/l,np.interp(s,S,Y),np.interp(s,S,C)+np.interp(s,S,W)/2      # x, z, normal to the east, height, outer edge
    line=shapely.LineString(np.stack([X,Z],1)); P=shapely.points(A['x'],A['z']); off=np.full(len(P),1e9); at=np.zeros(len(P))
    for i in np.flatnonzero(shapely.dwithin(line,P,60)): at[i]=shapely.line_locate_point(line,P[i]); q=ax(at[i]); off[i]=(A['x'][i]-q[0])*q[2]+(A['z'][i]-q[1])*q[3]
    T=A['type']; o=np.abs(off); inn=(at>SOUTH)&(at<S[-1]+1); via=(at>V0)&(at<V1); wide=np.interp(at,S,C)+np.interp(at,S,W)/2
    gone=inn&(((T==1)&(o<3))|(~via&(T==1)&(o>wide)&(o<wide+6))|(~via&(T==0)&(o<27.5))|(~via&(T==5)&(o<16.6)))                  # electric poles: two runs that stood in the grass strip itself
    toll=shapely.Polygon(json.loads(re.search(r'TOLL = (\[\[.*?\]\]);',open('web/js/world/gohana.js').read())[1])); at_toll=(T>=2)&(T!=3)&shapely.dwithin(toll,P,2.5); gone|=at_toll
    # free strip between highway and service road
    E=[e for e in json.load(open(roads))['edges'] if e['cls'] not in('footway','path','steps')]; L=np.array([shapely.LineString(list(zip(e['pts'][0::3],e['pts'][2::3]))) for e in E]); low=np.array([min(e['pts'][1::3])<2.5 for e in E]); w=np.array([e['w']/2 for e in E]); tree=STRtree(L)
    new=[]; old=np.flatnonzero(gone&(T<2)); skipped=[]
    def lamp(s,sd):
        x,z,nx,nz,y,out=ax(s)
        if sd==0: u=0.
        elif y>.06: u=out+1.; y+=.2                                       # behind the crash barrier, beside the parapet
        else:
            O=np.arange(out+.05,out+14,.05); Q=shapely.points(x+nx*sd*O,z+nz*sd*O); i,j=tree.query(Q,predicate='dwithin',distance=9); hit=low[j]&(shapely.distance(Q[i],L[j])<w[j]); free=np.ones(len(O),bool); free[i[hit]]=False
            k=np.flatnonzero(np.diff(np.r_[False,free,False].astype(int))).reshape(-1,2); run=max(k,key=lambda r:min(r[1]-r[0],60)) if len(k) else (0,0)
            a,b=O[run[0]],O[min(run[1],len(O)-1)]
            if b-a<.9: skipped.append((round(s),sd)); return
            l=a+.35; r=b-.23; u=max(l+.05,max(l+.35,r-.85)-.55)              # on the highway side of the grill, which stands .85 m from the kerb of the service road (roads_struct.js, verge)
        p=(x+nx*sd*u,z+nz*sd*u); n=old[np.argmin(np.hypot(A['x'][old]-p[0],A['z'][old]-p[1]))] if len(old) else None; near=n is not None and np.hypot(A['x'][n]-p[0],A['z'][n]-p[1])<70
        new.append(dict(x=p[0],z=p[1],y=y,dir=np.arctan2(nx,-nz),wd=np.arctan2(nx,-nz)+np.pi/2,lum=A['lum'][n] if near else .62,cct=A['cct'][n] if near else 2,seen=A['seen'][n] if near else 2,type=1,src=0,h=10.,fit=0))
    for s in VIA: lamp(s,0)
    for s in BOTH: lamp(s,1); lamp(s,-1)
    for s in EAST: lamp(s,1)
    for s in WEST: lamp(s,-1)
    # put together again, sorted by tile; wires and service lines follow their poles
    keep=np.flatnonzero(~gone); K=[k for k in('x','y','z','dir','lum','type','src','h','cct','seen','fit','wd')]; n0=len(T); R={k:np.concatenate([A[k][keep],np.array([q[k] for q in new],A[k].dtype)]) for k in K}
    tile=np.r_[tile_of(A,keep),np.array([(int(np.floor(q['x']/250)),int(np.floor(q['z']/250))) for q in new]).reshape(-1,2)]; order=np.lexsort((np.arange(len(tile)),tile[:,1],tile[:,0])); R={k:v[order] for k,v in R.items()}; tile=tile[order]
    num=np.full(n0,-1,np.int64); back=np.empty(len(order),np.int64); back[order]=np.arange(len(order)); num[keep]=back[:len(keep)]
    cut=np.flatnonzero(np.r_[True,np.any(np.diff(tile,axis=0)!=0,1)]); R['tiles']=np.concatenate([[tile[a,0],tile[a,1],a,b-a] for a,b in zip(cut,np.r_[cut[1:],len(tile)])]).astype(np.int32)
    a,b=num[A['sa']],num[A['sb']]; ok=(a>=0)&(b>=0); q=np.argsort(a[ok],kind='stable'); R['sa'],R['sb'],R['sk']=a[ok][q].astype(np.uint32),b[ok][q].astype(np.uint32),A['sk'][ok][q]
    d=num[A['dp']]; ok2=d>=0; q=np.argsort(d[ok2],kind='stable'); R['dp']=d[ok2][q].astype(np.uint32); R['dq']=A['dq'].reshape(-1,3)[ok2][q].reshape(-1)
    print('NH-44 lamps: taken away',int((gone&(T<2)).sum()),'electric poles in the strip',int((gone&(T==5)&~at_toll).sum()),'on the toll plaza',int(at_toll.sum()),'| set',len(new),'no room',skipped,'| wires dropped',int((~ok).sum()),'service lines',int((~ok2).sum()))
    return {k:R.get(k,A[k]) for k in A}
def tile_of(A,keep):
    "tile of every pole as the file has it (a pole moved a little by lights_clear keeps its old tile)"
    t=A['tiles'].reshape(-1,4); r=np.zeros((len(A['x']),2),np.int64)
    for x,z,a,n in t: r[a:a+n]=(x,z)
    return r[keep]
if __name__=='__main__':
    import sys
    src=sys.argv[1] if len(sys.argv)>1 else 'web/data/lights.pack'; a,m=read_pack(src); a=fix(a); T=a['type']; m={**m,'count':len(T),'lamps':{**m['lamps'],**{n:int(((T==k)&(a['lum']>0)).sum()) for k,n in enumerate(['highway_single','median_double'])}},'dead':int(((a['lum']==0)&(T!=5)).sum()),'electric':int(((T==5)|(T==2)).sum())}
    write_pack('web/data/lights.pack.tmp',a,m); os.replace('web/data/lights.pack.tmp','web/data/lights.pack'); print('wrote',len(T),'poles')
