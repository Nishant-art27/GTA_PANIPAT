"""More real places from an open, login-free source -> data/raw/places_fsq.parquet
Foursquare OS Places release 2025-02-06 (Apache-2.0, (c) 2024 Foursquare Labs, Inc.) through the public Source Cooperative mirror made by Fused."""
import duckdb,time,os
from bbox import S,W,N,E
t=time.time(); c=duckdb.connect(); c.execute("install httpfs;load httpfs;install spatial;load spatial;set s3_region='us-west-2'")
F="s3://us-west-2.opendata.source.coop/fused/fsq-os-places/2025-02-06/places/*.parquet"; O='data/raw/places_fsq.parquet'
c.execute(f"""copy (select fsq_place_id as id,name,latitude lat,longitude lon,address addr,locality,postcode,date_created,date_refreshed,date_closed,fsq_category_labels cats from read_parquet('{F}')
 where bbox.xmin between {W} and {E} and bbox.ymin between {S} and {N}) to '{O}.tmp' (format parquet)"""); os.replace(O+'.tmp',O)
print(c.execute(f"select count(*),count(*) filter(where date_closed is null) from '{O}'").fetchall(),round(time.time()-t),'s')
