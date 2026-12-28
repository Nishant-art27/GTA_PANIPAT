"""Piers of all raised roads except the NH-44 (whose piers are measured): none may stand in a lane that runs below. First choice: moved along the bridge by the shortest way into a free place, at least 8 m from the next pier. Second: one thick column in the middle instead of two (list "mono", for lanes that run along below the bridge). Third: left out when the span stays under 42 m.
build_roads.py calls clear() before it writes roadstruct.json; run alone it corrects a finished pair: piers.py roads.json roadstruct.json [write]. Where the piers really stand cannot be seen from above: ESTIMATED like all of them."""
import json,sys,os,math,numpy as np,shapely
R=.62; ONE=.8; AIR=.3                                                   # radius of a column as in web/js/world/roads_struct.js, room beside the lane
def clear(edges,decks):
    lanes=[e for e in edges if not e['elev'] and e['cls'] not in('footway','path','steps')]; L=np.array([shapely.LineString(np.array(e['pts']).reshape(-1,3)[:,[0,2]]) for e in lanes],object); H=np.array([e['w']/2 for e in lanes]); T=shapely.STRtree(L); out=[]
    for i,d in decks.items():
        if d['low'] or not d['piers']: continue
        e=edges[int(i)]; g=shapely.LineString(np.array(e['pts']).reshape(-1,3)[:,[0,2]]); hw=e['w']/2+.1; end=g.length; one=[]
        def room(s,mono=0):
            "smallest distance between a column and the edge of a lane below"
            m=g.interpolate(s); a,b=g.interpolate(max(0,s-.5)),g.interpolate(min(end,s+.5)); l=math.hypot(b.x-a.x,b.y-a.y) or 1; n=(-(b.y-a.y)/l,(b.x-a.x)/l); r=9.0
            for u in [0] if mono or hw<=3.2 else [-hw*.5,hw*.5]:
                p=shapely.Point(m.x+n[0]*u,m.y+n[1]*u); k=T.query(p,predicate='dwithin',distance=12)
                if len(k): r=min(r,float((shapely.distance(L[k],p)-H[k]).min())-(ONE if mono else R))
            return r
        P=list(d['piers'])
        for k,s in enumerate(P):
            r0=room(s)
            if r0>=AIR: continue
            ok=lambda q:any(a+.5<=q<=b-.5 for a,b in d['open']) and all(abs(q-v)>=8 for j,v in enumerate(P) if j!=k and v is not None)
            c=[(abs(v),v) for v in np.arange(-11.5,11.6,.5) if v and ok(s+v)]; f=[(a,v) for a,v in c if room(s+v)>=AIR]
            q=g.interpolate(s); say=lambda how,s1,r1: out.append((int(i),e['osm'],round(q.x),round(q.y),s,how,s1,round(r0,1),round(r1,1)))
            if f and min(f)[0]<=4: P[k]=round(float(s+min(f)[1]),1); say('moved',P[k],room(P[k])); continue
            m=[(a,v) for a,v in [(0,0)]+c if a<=4 and room(s+v,1)>=AIR]
            if m: P[k]=round(float(s+min(m)[1]),1); one.append(P[k]); say('one column',P[k],room(P[k],1)); continue
            if f: P[k]=round(float(s+min(f)[1]),1); say('moved',P[k],room(P[k])); continue
            m=[(a,v) for a,v in c if room(s+v,1)>=AIR]
            if m: P[k]=round(float(s+min(m)[1]),1); one.append(P[k]); say('one column',P[k],room(P[k],1)); continue
            o=next(o for o in d['open'] if o[0]-.1<=s<=o[1]+.1); N=[o[0],o[1]]+[v for j,v in enumerate(P) if j!=k and v is not None]; lo,hi=max(v for v in N if v<s),min(v for v in N if v>s)
            if hi-lo<=42: P[k]=None; say('left out',0,9); continue
            say('NOT FREE',s,r0)
        d['piers']=sorted(v for v in P if v is not None)
        if one: d['mono']=sorted(one)
    n=lambda w:sum(o[5]==w for o in out); print('piers in a lane:',len(out),'| moved',n('moved'),'one column',n('one column'),'left out',n('left out'),'NOT FREE',n('NOT FREE')); return out
if __name__=='__main__':
    E=json.load(open(sys.argv[1]))['edges']; Q=json.load(open(sys.argv[2])); r=clear(E,Q['decks']); [print('  ',o) for o in r]
    if sys.argv[3:]==['write']: json.dump(Q,open(sys.argv[2]+'.tmp','w'),separators=(',',':')); os.replace(sys.argv[2]+'.tmp',sys.argv[2])
