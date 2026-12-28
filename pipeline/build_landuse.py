"""Mapped land use of Panipat -> web/data/landuse.json. Only what OpenStreetMap contains; ground that nobody mapped stays out (= "not mapped"), it is never guessed.
{note, date, classes:{code:label}, areas:[{id (OSM way), c (class code), name, ha, poly:[x,z,...]}]}  big areas first, so whoever draws or looks up in order gets the smaller area on top.
zone(points) gives the class code of the SMALLEST area around each point (0 = not mapped); build_buildings.py stores it per house as buildings.pack 'zone'."""
import os,sys,json,numpy as np,shapely
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from geo import *
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LABEL={0:'not mapped',1:'residential',2:'commercial, market',3:'industrial',4:'public ground (school, hospital, temple, station, office)',5:'park, sports ground',6:'water, basin',7:'utility (power, water, waste water)',8:'construction site'}
def code(t):
    lu,a=t.get('landuse'),t.get('amenity')
    if a in('school','college','university','hospital','clinic','place_of_worship','courthouse','police','townhall','bus_station','community_centre') or t.get('railway') in('station','platform') or t.get('public_transport')=='station' or t.get('tourism')=='museum': return 4
    if a=='marketplace' or lu in('commercial','retail') or t.get('shop')=='mall': return 2
    if t.get('power') in('substation','plant','generator') or t.get('man_made') in('wastewater_plant','water_works'): return 7
    if t.get('leisure') in('park','pitch','garden','playground','stadium'): return 5
    if t.get('natural')=='water' or lu in('basin','reservoir'): return 6
    return {'residential':1,'industrial':3,'construction':8}.get(lu,3 if t.get('man_made')=='works' else 0)
def areas(osm):
    out=[]
    for e in osm:
        t=e.get('tags',{}); g=e.get('geometry') or []
        if e['type']!='way' or len(g)<4 or e['nodes'][0]!=e['nodes'][-1] or 'highway' in t or not code(t): continue
        p=shapely.Polygon([to_xz(q['lat'],q['lon']) for q in g]); p=p if p.is_valid else max(shapely.get_parts(p.buffer(0)),key=lambda q:q.area)
        if p.area>25: out.append((p,code(t),t.get('name',''),e['id']))
    return sorted(out,key=lambda q:-q[0].area)
def zone(points,A):
    z=np.zeros(len(points),np.uint8); T=shapely.STRtree(points)
    for p,c,_,_ in A: z[T.query(p,predicate='contains')]=c      # big ones first, smaller ones overwrite
    return z
if __name__=='__main__':
    d=json.load(open(ROOT+'/data/raw/osm.json')); A=areas(d['elements']); J=dict(note='Land use exactly as mapped in OpenStreetMap (ODbL). Ground outside these areas is not mapped, not empty.',date=d['osm3s']['timestamp_osm_base'][:10],classes=LABEL,areas=[dict(id=i,c=c,name=n,ha=round(p.area/1e4,2),poly=[round(float(v),1) for v in shapely.get_coordinates(p.exterior)[:-1].ravel()]) for p,c,n,i in A])
    out=(sys.argv[1].rstrip('/')+'/' if len(sys.argv)>1 else ROOT+'/web/data/')+'landuse.json'; json.dump(J,open(out+'.tmp','w'),ensure_ascii=False,separators=(',',':')); os.replace(out+'.tmp',out)
    print(out,os.path.getsize(out)//1024,'KB |',{LABEL[c]:(sum(q[1]==c for q in A),round(sum(q[0].area for q in A if q[1]==c)/1e6,2)) for c in range(1,9)},'(number, km2)')
