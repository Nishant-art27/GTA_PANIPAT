"""Ground of the places in web/js/world/landmarks_sites.js (LANDMARKS) -> pipeline/custom/site_landmarks.json. Outlines in game metres (x east, z south), read from the satellite picture.
remove = false or replaced houses of the data, vacant = no estimated house either, clear = no tree / no pole. Run it after a change here, then the house, tree and light builds."""
import json,os,sys,shapely
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')); sys.path.insert(0,'pipeline'); from geo import to_ll
box=lambda a,b,c,d:[(a,b),(c,b),(c,d),(a,d)]
# --- houses: the model stands here, or the picture shows open ground
HOUSE=dict(
 kosminar=[[(1099.4,2163.2),(1108.6,2163.2),(1108.6,2169.8),(1105.6,2171.4),(1102.3,2171.4),(1099.4,2169.8)]],
 kossewah=[[(2463.2,6122),(2466,6118.4),(2471.8,6117.2),(2477.6,6118.4),(2480.6,6122),(2480.9,6127),(2480.6,6138.6),(2471,6138.6),(2465.6,6133.2),(2463,6128)],box(2464.8,6143.6,2470.2,6149.2)],
 hemu=[[(-4314.0,-345.4),(-4315.7,-355.5),(-4306.2,-357.0),(-4304.7,-347.1)]],
 # gate of the Devi Mandir with both wings (the road goes through its arch at x 490.1), start of the garden path, open ground west of the gate and the house whose real part is in the model
 devi_gate=[[(474.0,-1045.5),(501.8,-1045.5),(501.8,-1042.4),(496.8,-1035.2),(483.6,-1035.2),(474.0,-1042.8)]],
 devi_path=[box(492.6,-1069.4,504.2,-1055.8)],
 devi_west=[[(458.2,-1057.4),(458.2,-1053.4),(468,-1047.6),(470.4,-1047.4),(470.4,-1043.8),(480.4,-1043.8),(480.4,-1050),(477.2,-1050),(477.2,-1070),(464.6,-1070),(464.6,-1057.4)]],
 devi=[[(490.5,-1090.8),(499.0,-1127.9),(543.6,-1127.9),(543.6,-1112.4),(521,-1112.4),(517,-1096),(512.4,-1088),(515.7,-1078.6),(508.8,-1081.4),(503.4,-1080.6),(502.2,-1084.8),(491.6,-1089.6)],box(475.6,-1119.2,485.2,-1109.8)])
# --- trees and poles: built or paved ground of the models. Crowns that the picture shows over it stay (the list keeps their trunks outside)
CLEAR=dict(
 kosminar=HOUSE['kosminar'],kossewah=HOUSE['kossewah'],hemu=[[(-4334,-358.2),(-4334,-354),(-4316.8,-356.8),(-4315,-345),(-4304.6,-346.8),(-4306,-358.4),(-4317,-360)]],
 devi=[HOUSE['devi_gate'][0],[(501.0,-1127.9),(543.6,-1127.9),(543.6,-1112.0),(516.5,-1112.0),(513.5,-1104.5),(510.2,-1104.5),(508.4,-1091.5),(515.7,-1078.6),(491.6,-1089.6),(490.5,-1090.8),(499,-1127.9)],box(475.6,-1119.2,485.2,-1109.8),[(499.2,-1070.2),(502.6,-1068.6),(507.8,-1080.6),(503.8,-1082.4)]],
 kalaamb=[[(4983,-702.6),(4983.4,-721),(4986.5,-725.5),(4995,-725.5),(4998.4,-720),(5003.2,-727),(5005,-731),(5015.3,-724),(5018.2,-713),(5018,-706.2),(5012,-690.5),(4999.8,-690),(4997,-693),(4995,-700)],[(4973,-703),(4981.6,-700.6),(4981.6,-693),(4985.5,-688),(4986.4,-685),(4981.8,-677.5),(4975.3,-676),(4972,-675.2),(4966,-681),(4965.6,-690),(4973,-699)],[(4953.5,-638.8),(4963,-635),(4969.4,-628),(4968.8,-622.2),(4957.8,-622),(4953,-627),(4950,-628.4),(4950,-632.4)]])
ll=lambda q:[[round(v,7) for v in to_ll(*p)[::-1]] for p in q]; T='pipeline/custom/site_landmarks.json'
for d in (HOUSE,CLEAR):
    for k,v in d.items():
        for q in v: assert shapely.Polygon(q).is_valid,(k,q)
h=[ll(q) for v in HOUSE.values() for q in v]
json.dump({'note':'Made by pipeline/landmark_ground_sites.py, do not edit by hand. Kos Minars of Taraf Afghan and Sewah, Hemu Samadhi Sthal, Devi Mandir with its gate, Kala Amb.','remove':h,'vacant':h,'clear':[{'poly':ll(q),'what':['poles','trees'],'of':k} for k,v in CLEAR.items() for q in v]},open(T+'.tmp','w'),ensure_ascii=False,separators=(',',':')); os.replace(T+'.tmp',T)
print(len(h),'grounds without houses,',sum(map(len,CLEAR.values())),'without trees and poles ->',T)
