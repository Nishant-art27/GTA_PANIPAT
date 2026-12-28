"""Pick real road positions for the ride-through (tools/shot.mjs --tour). Each wish is snapped to the nearest road and looks along it."""
import json,math,sys
E=json.load(open('web/data/roads.json'))['edges']
W=[('01_start',-112,3826,97,0),('02_vikas_lane',60,3699,0,0),('03_vikas_chowk',206,3864,97,0),('04_vikas_east',420,3700,0,0),('05_nfl_view',-260,3560,270,0),('06_gt_service',391,1303,350,0),('07_flyover',395,900,350,8.4),('08_under_flyover',60,-300,345,0),
 ('09_station_gate',-470,-30,270,0),('10_station_front',-515,-30,270,0),('11_mittal_mall',1330,1420,180,0),('12_redlight_bazaar',-200,-480,270,0),('13_insar_bazar',250,-680,45,0),('14_model_town',-1150,-100,0,0),('15_sector11',1000,900,90,0),('16_industrial',900,3000,0,0),('17_funcity_mall',-60,-2290,0,0),('18_field_edge',-2300,3600,270,0)]
def near(x,z,y,h):
    b=None
    for e in E:
        if e['cls'] in('footway','path','steps','track') : continue
        p=e['pts']
        for k in range(0,len(p)-5,3):
            dx,dz=p[k+3]-p[k],p[k+5]-p[k+2]; L=dx*dx+dz*dz
            if L<4: continue
            t=max(.1,min(.9,((x-p[k])*dx+(z-p[k+2])*dz)/L)); px,pz,py=p[k]+dx*t,p[k+2]+dz*t,p[k+1]+(p[k+4]-p[k+1])*t; d=math.hypot(px-x,pz-z)+abs(py-y)*20
            a=math.degrees(math.atan2(dx,-dz))%360
            if e['oneway'] or abs((a-h+180)%360-180)<=90: ang=a
            else: ang=(a+180)%360
            if b is None or d<b[0]: b=(d,px,pz,ang,py)
    return b
out=[]
for n,x,z,h,y in W:
    d,px,pz,a,py=near(x,z,y,h); out.append(dict(n=n,x=round(px,1),z=round(pz,1),h=round(a),y=round(py,2)))
json.dump(out,open('data/check/tour.json','w')); print(*out,sep='\n')
