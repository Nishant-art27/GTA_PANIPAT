"""Ground of the modelled places (web/js/world/landmarks_gt.js and landmarks_civic.js, agro in landmarks_malls.js), taken from the models themselves -> pipeline/custom/gt_landmarks.json
remove, vacant = no other house there, clear = no tree, no pole. Run it after a change of one of these models, then the house, tree and light builds."""
import json,subprocess,os,sys,numpy as np,shapely
JS=r"""
const noop = () => {}, pen = () => new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : /^create.*Gradient$/.test(String(k)) ? () => ({ addColorStop: noop }) : k in t ? t[k] : noop, set: (t, k, v) => (t[k] = v, true) });
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return this.c ??= pen(); } }; globalThis.createImageBitmap = async () => ({});
const W = './web/js/world/', { Kit } = await import(W + 'landmarks_geo.js'), { LIST } = await import(W + 'landmarks_list.js'), out = {}, r = v => +v.toFixed(3);
for (const m of LIST) { if (!['gt', 'civic'].includes(m.file) && m.key !== 'agro' && m.key !== 'funcity' || m.key === 'verge' || m.key === 'redlight') continue; const k = new Kit(m.cell ?? 0); (await import(W + `landmarks_${m.file}.js`))[m.fn](k, m.data); const o = await k.out(); out[m.key] = { walls: [...o.walls].map(r), pave: [...o.pave].map(r) }; }
console.log(JSON.stringify(out));"""
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')); sys.path.insert(0,'pipeline'); from geo import to_ll
D=json.loads(subprocess.run(['node','--input-type=module','-e',JS],capture_output=True,text=True,check=True).stdout); E=[e for e in json.load(open('web/data/roads.json'))['edges'] if not e['elev'] and e['cls'] not in('footway','path','steps')]
R=shapely.union_all([shapely.LineString(np.array(e['pts']).reshape(-1,3)[:,[0,2]]).buffer(e['w']/2+.3,cap_style='flat') for e in E if any(abs(e['pts'][k]-x)<400 and a<e['pts'][k+2]<b for k in(0,-3) for x,a,b in((430,700,2800),(0,-2500,-2100),(50,-1300,-900),(-1441,-150,200)))])
# free ground on the owner's pictures beside these places: the plot between the two houses in the HP row and the strip in front of the white house
EMPTY=dict(plot=[(396,1748),(426,1744),(432,1768),(402,1773)],strip=[(405,1722),(423,1719),(424.5,1731),(406.5,1734)],
 # satellite picture: open strip beside the lane of the hospital, porch at its south end
 lane=[(48.8,-1107),(55,-1107),(55,-1088),(48.8,-1088)],porch=[(62,-1049),(74.5,-1049),(74.5,-1038),(62,-1038)])
YARD=dict(hospital=[[(49.3,-1081.5),(60,-1081.5),(60,-1048.8),(51.4,-1048.8)],[(-3.4,-1143.7),(4.8,-1143.7),(4.8,-1135),(-3.4,-1135)],[(39.4,-1131),(41.8,-1131),(41.8,-1110),(39.4,-1110)]],
 secretariat=[[(-238.6,-1592),(-222,-1602),(-222,-1551),(-238.6,-1551)],[(-297,-1533.6),(-289,-1533.6),(-289,-1484.4),(-297,-1484.4)]],stadium=[[(-1502,6),(-1484.6,4),(-1480,59),(-1499.5,60.5)]])
parts=lambda g:[p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>6]; rem,clr=[],[]
for k,d in D.items():
    w=np.array(d['walls']).reshape(-1,6); w=w[w[:,5]>2.2]; s=shapely.union_all([shapely.LineString([q[:2],q[2:4]]).buffer(.35,cap_style='square') for q in w]); s=shapely.union_all([shapely.Polygon(p.exterior) for p in parts(s)])        # closed rings become solid ground
    p=np.array(d['pave']).reshape(-1,6); p=shapely.union_all([shapely.box(min(q[0],q[2])-.3,q[1]-q[4],max(q[0],q[2])+.3,q[3]+q[4]) for q in p]) if len(p) else shapely.Polygon(); g=shapely.union_all([s,p]).buffer(1.6,join_style='mitre').buffer(-1.3,join_style='mitre').difference(R).simplify(.15); g=[shapely.Polygon(q.exterior) for q in parts(g)]
    for q in g: rem.append((k,q))
    # civic places: car parks, lawns and the playing field keep the trees of the canopy map, only the houses themselves and the yards in front of their doors are cleared
    if k in YARD: g2=[shapely.Polygon(q.exterior) for q in parts(shapely.union_all([s,*map(shapely.Polygon,YARD[k])]).buffer(1.6,join_style='mitre').buffer(-1.3,join_style='mitre').difference(R).simplify(.15))]
    else: g2=g
    c=shapely.union_all(g2).buffer(.5,join_style='mitre').difference(R).simplify(.2); clr+=[(k,q) for q in parts(c)]; print(k.ljust(10),'ground m2',[round(q.area) for q in g],'solid m2',round(s.area),'paved m2',round(p.area))
rem+=[(k,shapely.Polygon(q)) for k,q in EMPTY.items()]
ll=lambda q:[[round(v,7) for v in to_ll(*p)[::-1]] for p in q.exterior.coords[:-1]]; T='pipeline/custom/gt_landmarks.json'
json.dump({'note':'Made by pipeline/landmark_ground.py from the models of the places on the GT Road, do not edit by hand.','remove':[ll(q) for k,q in rem],'vacant':[ll(q) for k,q in rem],'clear':[{'poly':ll(q),'what':['poles','trees'],'of':k} for k,q in clr]},open(T+'.tmp','w'),separators=(',',':')); os.replace(T+'.tmp',T); print(len(rem),'grounds,',len(clr),'cleared ->',T)
