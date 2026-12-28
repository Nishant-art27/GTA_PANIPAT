"""Overture Maps places (shops, malls, banks, schools...) for the Panipat bbox -> data/raw/places.parquet"""
import duckdb,time
from bbox import S,W,N,E
REL='2026-12-16.0'
t=time.time()
c=duckdb.connect(); c.execute("install httpfs;load httpfs;install spatial;load spatial;set s3_region='us-west-2'")
R=f's3://overturemaps-us-west-2/release/{REL}/theme=places/type=place/*'
c.execute(f"""copy (select id, names.primary as name, taxonomy.primary as cat, basic_category as basic, taxonomy.hierarchy as hier, confidence,
 addresses[1].freeform as addr, brand.names.primary as brand, [x.dataset for x in sources] as src, operating_status as status,
 st_x(geometry) lon, st_y(geometry) lat
 from read_parquet('{R}') where bbox.xmin between {W} and {E} and bbox.ymin between {S} and {N}) to 'data/raw/places.parquet'""")
print(c.execute("select count(*) from 'data/raw/places.parquet'").fetchall(), round(time.time()-t),'s')
print(c.execute("select src,count(*),round(avg(confidence),2) from 'data/raw/places.parquet' group by 1 order by 2 desc limit 8").fetchall())
print(c.execute("select status,count(*) from 'data/raw/places.parquet' group by 1").fetchall())
print('; '.join(f'{a}:{b}' for a,b in c.execute("select cat,count(*) n from 'data/raw/places.parquet' group by 1 order by 2 desc limit 90").fetchall()))
