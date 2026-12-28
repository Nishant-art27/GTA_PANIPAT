"""Attributes for the final footprints: walls (party / road / gali / shops), front, height, floors, kind, roof, colours, and the pack writer."""
import numpy as np,shapely
from shapely import STRtree
import city_geom as cg
def walls(g,RD,open_at=None):
    """per wall: length, outward normal, party flag, road it looks at (index, gap to the kerb) ... and per building the front wall"""
    xy,s=cg.rings(g); nx=cg.nextv(s); own=cg.owner(s); a,b=xy,xy[nx]; d=b-a; L=np.maximum(np.hypot(d[:,0],d[:,1]),1e-6); n=np.column_stack((d[:,1],-d[:,0]))/L[:,None]; mid=(a+b)/2; T=STRtree(g); V=len(xy)
    hit=np.zeros(V,int)
    for t in(.2,.5,.8):
        p=shapely.points(a+d*t+n*.45); i,j=T.query(p,predicate='intersects'); k=j!=own[i]; hit+=np.bincount(i[k],minlength=V)>0
    party=hit>=2
    r,D,Q=RD.nearest(mid+n*.2,22.); v=Q-mid; vl=np.maximum(np.hypot(v[:,0],v[:,1]),1e-6); dot=(v*n).sum(1)/vl; gap=np.where(r>=0,D-RD.w[r]/2,99); face=(r>=0)&~party&(dot>.55)&(gap<11)&(L>1.)
    f=np.flatnonzero(face); sg=shapely.linestrings(np.stack((mid[f]+n[f]*.3,Q[f]),1)); i,j=T.query(sg,predicate='intersects'); k=j!=own[f][i]; face[f[np.unique(i[k])]]=False
    # walls that look at a second, more important road slightly further away (corner plots, service lanes) take that one
    w=dict(xy=xy,s=s,own=own,L=L,n=n,mid=mid,party=party,road=np.where(face,r,-1),gap=gap,dot=dot); rank=np.where(face,RD.rank[r],0)
    op=np.zeros(V) if open_at is None else open_at(mid+n*2.2)   # 0..1 how built-up the ground in front is
    sc=np.where(face,3+rank*.9+np.minimum(RD.w[r],14)*.08+np.minimum(L,14)*.13-gap*.12+dot,np.where(party,-3,0)+np.minimum(L,12)*.08+(1-op)*1.6-np.where(r>=0,np.clip(gap,0,20),20)*.05+np.where(r>=0,dot,0)*.6)
    o=np.lexsort((sc,own)); w['front']=o[s[1:]-1]-s[:-1]; w['fv']=o[s[1:]-1]; w['hasroad']=face[w['fv']]; return w
def write(path,g,W,h,floors,kind,roof,flags,tint,rooftint,edge,tile=250,meta=None,extra=None):
    """sorts by tile, writes the pack, returns the new order (new index -> old index)"""
    from pack import write_pack; import os
    c=shapely.get_coordinates(shapely.centroid(g)); t=np.floor(c/tile).astype(int); o=np.lexsort((np.round(c[:,1]),np.round(c[:,0]),t[:,1],t[:,0])); s=W['s']; ln=np.diff(s)[o]; ns=np.r_[0,np.cumsum(ln)]; idx=np.repeat(s[o]-ns[:-1],ln)+np.arange(ns[-1]); tt=t[o]
    ch=np.flatnonzero(np.r_[True,(np.diff(tt,axis=0)!=0).any(1)]); cnt=np.diff(np.r_[ch,len(o)]); tiles=np.column_stack((tt[ch],ch,cnt)).astype(np.int32); xy=W['xy'][idx].astype(np.float32); front=np.where(W['front']<255,W['front'],255)[o]
    q=np.round(c[o]*10).astype(np.int64); seed=((q[:,0]*73856093)^(q[:,1]*19349663))&0x7fffffff  # position hash: a house keeps its look when the data is rebuilt
    tmp=path+f'.{os.getpid()}.tmp'; write_pack(tmp,dict(xy=xy,start=ns.astype(np.uint32),h=h[o].astype(np.float32),floors=floors[o].astype(np.uint8),kind=kind[o].astype(np.uint8),front=front.astype(np.uint8),roof=roof[o].astype(np.uint8),flags=flags[o].astype(np.uint16),tint=tint[o].astype(np.uint32),roofTint=rooftint[o].astype(np.uint32),seed=seed.astype(np.uint32),edge=edge[idx].astype(np.uint8),tiles=tiles,**{k:v[o] for k,v in (extra or {}).items()}),dict(version=1,count=len(o),tile=tile,**(meta or {}))); os.replace(tmp,path); return o
