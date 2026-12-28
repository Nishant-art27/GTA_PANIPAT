"""Collects everything known about Vikas Nagar + NFL -> pipeline/custom/vikas.json (contract: ARCHITECTURE.md).
lanes: data/work/vikas/lanes.json (vikas_lanes.py) | houses: data/work/vikas/houses.json (vikas_trace.py) | plant: pipeline/vikas_nfl.json"""
import os,json,numpy as np
from geo import *
WD='data/work/vikas/'
def ll(p): la,lo=to_ll(float(p[0]),float(p[1])); return [round(lo,7),round(la,7)]
def rd(f,d=None): return json.load(open(f)) if os.path.exists(f) else d
def at(P,t):
    P=np.array(P,float); l=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; s=t*l[-1]; i=min(int(np.searchsorted(l,s,'right'))-1,len(P)-2); i=max(i,0); return P[i]+(P[i+1]-P[i])*((s-l[i])/max(l[i+1]-l[i],1e-6))
# surfaces read from the picture: grey asphalt = township roads and the road along the railway; light concrete = colony; bare earth = tracks beside the NFL wall and between open plots
SURF={'259342231':'asphalt'}
def main():
    out=dict(note='Vikas Nagar + NFL, traced from satellite picture of 13 Feb 2025 and Google Open Buildings 2.5D. Made by pipeline/vikas_*.py, do not edit by hand.',remove=[],vacant=[],buildings=[],roads=[],road_widths={},road_widths_at=[],road_names={},road_surfaces=dict(SURF))
    for e in rd(WD+'lanes.json',[]):
        if e.get('extra'):
            w=float(np.median([s['w'] for s in e['sec']])) if e.get('sec') else 3.5; out['roads'].append(dict(pts=[ll(p) for p in e['P']],cls=e['cls'],w=round(w,1),name='',surface=e['surface']))
        for s in e.get('sec',[]): out['road_widths_at'].append([*ll(at(e['P'],s['t'])),s['w'],s['gap'] if e.get('how')!='weak' else 0])
        if e.get('how') and e['osm']: out['road_surfaces'][str(e['osm'])]=e.get('surface','asphalt')
    for f in (WD+'houses.json','pipeline/vikas_nfl.json','pipeline/vikas_extra.json'):
        d=rd(f)
        if d:
            for k in('remove','vacant','buildings','roads'): out[k]+=d.get(k,[])
            for k in('road_widths','road_names','road_surfaces'): out[k].update(d.get(k,{}))
    os.makedirs('pipeline/custom',exist_ok=True); json.dump(out,open('pipeline/custom/vikas.json.tmp','w'),separators=(',',':'),ensure_ascii=False); os.replace('pipeline/custom/vikas.json.tmp','pipeline/custom/vikas.json')
    print({k:len(v) for k,v in out.items() if k!='note'},round(os.path.getsize('pipeline/custom/vikas.json')/1e6,2),'MB')
if __name__=='__main__': main()
