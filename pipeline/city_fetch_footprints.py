"""Every mapped building outline of Panipat from the two big open datasets, complete, not the thinned selection inside Overture (which had 48,165 Google outlines here; the full set has 211,515).
-> data/raw/google_v3.parquet     Google Open Buildings v3 (CC BY 4.0 / ODbL, images up to May 2023): wkb, conf (0.65..1)
-> data/raw/microsoft_2026.parquet Microsoft Global ML Building Footprints, release 2026-02-03 (ODbL): wkb
Free, no login. Run once: pipeline/.venv/bin/python pipeline/city_fetch_footprints.py [folder with 390d.csv.gz and 123121301.csv.gz already downloaded]   (1.4 GB download, 3-8 minutes)"""
import os,sys,time,shutil,subprocess,tempfile,duckdb
from bbox import S,W,N,E
G='https://storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_6_gzip_no_header/390d_buildings.csv.gz'     # S2 cell 390d holds the whole area
M='https://minedbuildings.z5.web.core.windows.net/global-buildings/2026-02-03/global-buildings.geojsonl/RegionName=India/quadkey=123121301/part-00175-4feead82-d499-422b-94cb-c036c212127a.c000.csv.gz'     # quadkey 123121301 as well; newer releases: dataset-links.csv in the same place
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT=ROOT+'/data/raw/'
have=os.path.abspath(sys.argv[1]) if len(sys.argv)>1 else None; tmp=have or tempfile.mkdtemp(prefix='footprints_'); t=time.time()
def get(url,name):
    f=f'{tmp}/{name}'
    if not (have and os.path.exists(f)): subprocess.run(['curl','-fsS','--retry','8','--retry-delay','3','-C','-','-A','city-map-builder/1.0','-o',f,url],check=True)
    return f
c=duckdb.connect(); c.execute('install spatial;load spatial')
def save(q,name): c.execute(f"copy ({q}) to '{OUT+name}.tmp' (format parquet,compression zstd)"); os.replace(OUT+name+'.tmp',OUT+name); print(name,c.execute(f"select count(*) from '{OUT+name}'").fetchone()[0],'outlines',round(os.path.getsize(OUT+name)/1e6,1),'MB',round(time.time()-t),'s',flush=True)
g=get(G,'390d.csv.gz'); save(f"select ST_AsWKB(ST_GeomFromText(w)) wkb,conf::float conf from read_csv('{g}',header=false,columns={{'lat':'double','lon':'double','a':'double','conf':'double','w':'varchar','code':'varchar'}}) where lat between {S} and {N} and lon between {W} and {E}",'google_v3.parquet')
m=get(M,'123121301.csv.gz'); save(f"with q as(select ST_GeomFromGeoJSON(geometry::varchar) g from read_json('{m}',format='newline_delimited',columns={{'geometry':'json'}},compression='gzip')) select ST_AsWKB(g) wkb from q where ST_X(ST_Centroid(g)) between {W} and {E} and ST_Y(ST_Centroid(g)) between {S} and {N}",'microsoft_2026.parquet')
if not have: shutil.rmtree(tmp)
