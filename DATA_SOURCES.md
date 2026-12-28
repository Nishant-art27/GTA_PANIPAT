# What is real and what is estimated

Panipat Ride is built on real coordinates. Nothing in it is a made-up city: the roads come from OpenStreetMap, all but 2 km, nine of ten houses stand on a mapped outline. Where nobody has mapped something, the app fills in an estimate and says so. This page lists it layer by layer.

**See it in the app:** open the big map (M) and press the layers button on the right. Blue houses are mapped, light blue ones stand in a mapped block whose dividing lines are estimated, orange ones are estimated, purple ones were traced or modelled by hand. A click on a house or road shows its size and where each number comes from.

## Layer by layer

| Layer | Real data | Source and date | Estimated or generated |
|---|---|---|---|
| Road lines, junctions, one-ways | 2,264 km, 96.7 % of the length within 5 cm of the map, 99.95 % of the junctions unchanged | OpenStreetMap, 23 Dec 2026 (ODbL) | About 34 km are moved by up to 8 m where the satellite picture of February 2025 shows the road elsewhere: NH-709 in the south, Shamli road, Gohana road, lanes beside the railway bridges. 1.9 km that the map does not have are added by hand. The crossings under the big flyover cannot be seen from above, their exact place is an estimate |
| Road names | 12 roads | OpenStreetMap | 23 main roads (Assandh, Gohana, Barsat, Sanoli, Kutani, Babail, Ujha, Khanna, Refinery and Tehsil Road, Ring Road and others) and the bazaar lanes have no name there. They got the one that the addresses along them use (about 6,400 addresses in the open data). Tried on four roads that OpenStreetMap does name: all four came out right. Lanes without a name stay without one |
| Road widths | 935 km (41 %) measured: satellite picture or gap between mapped houses | own measurement | the rest has the usual width for its kind of road. The inner lanes are about 1.5 m wider than measured, because the owner wanted it so; houses are cut back there. A look at 51 lanes on the satellite picture says that the narrowest ones are in reality another 1 to 2 m narrower than our measurement |
| House outlines | 79 % of 219,610 houses have a mapped or traced outline of their own, another 12 % stand in a mapped block that holds several houses | Google Open Buildings v3 (CC BY 4.0), Microsoft building footprints Feb 2026 (ODbL), OpenStreetMap, traced by hand in Vikas Nagar and NFL | 8.5 % of the houses (6.2 % of the built ground): the satellite sees a roof there, but nobody has drawn its outline. In the 12 % the outline of the block is mapped and only the lines between the houses are estimated. Measured against the roof raster of 2023 in the inner 5 x 6 km: 96 % of the clear roof area lies under a house of the app or within 2 m of one, 2 % over roads (the lanes are drawn wider); most of the rest are petrol pumps and landmarks with a model of their own. What is newer than the sources is missing: on the satellite picture of February 2025 about one roof in seven had no house at random places |
| House heights | 99 % measured from space, about 1.5 m exact on average | Google Open Buildings 2.5D Temporal, 2023 (CC BY 4.0) | typical height for the rest; number of floors = height / 3.05 m |
| Use of the land | residential, commercial, industrial, parks, water, power and water works | OpenStreetMap | ground outside these areas is marked "not mapped" |
| Shops, schools, temples, offices | 4,772 real names | Overture Maps, Foursquare OS Places, OpenStreetMap | The position is the one the source gives, and that is not always right. 858 of the places have an address that names a colony, a sector or a bazaar: 91 % stand in it or within 100 m. Before the clearing it was 80 %, and 11 % were more than 800 m off; those moved to a better record or were left out. For the others there is no such test, so about one of ten of them probably stands in the wrong part of the town. Also estimated: the wall on which the sign hangs, the width of most shop fronts; 84 shops without a name in the market of Vikas Nagar |
| Bazaars | the streets of 14 markets. Sure: Insar, Chaura, Pachranga, Halwai Hatta, Gur Mandi, Palika, Railway Road, Kishanpura, Sanoli Road, Amar Bhawan Chowk, Ram Lal Chowk. Likely: Subhash Bazaar (the area is certain, the lane not), Sarafa Bazaar (two addresses) and Shah Market (four addresses), how far these two reach is not known | shop addresses in Overture and Foursquare, OpenStreetMap, press | which of their houses have a shop front, the goods in it. OpenStreetMap also has an outline "Insar Bazar" 600 m east of the bazaar; about 80 addresses contradict it, so it is left out |
| Bus stands | the one in Sewah that the buses have used since the move, and the old one on the GT Road | OpenStreetMap, The Tribune, a question in the Haryana Assembly, satellite picture | |
| Landmarks | place and size measured on the satellite picture, look taken from photos | own models | small details that no picture shows |
| Trees | position, height and crown | Meta / WRI canopy height map 1 m (CC BY 4.0), Sentinel-2 | the kind of tree |
| Railway, canals, high-voltage towers | lines and towers | OpenStreetMap | masts of the overhead line, sleepers, shelters |
| Lamp and power poles, most traffic signals | none | no open data exists | placed by rule along the roads |
| Fronts, colours, roof tanks, balconies, goods in the shops, traffic, people | none | generated | everything: typical for the region, not a picture of the real house |
| Ground height | not used yet | Copernicus GLO-30, GEDTM30 and SRTM agree: the old city stands on a mound about 18 m high | **the ground in the app is flat** |

## How the houses are made

1. Every outline in the three open sources is moved onto the roads, because the satellite pictures behind them are a few metres off (Google about 5 m). Test: a lane has to run in the middle between the houses on its two sides. It was 2.0 m off before and is 0.1 m off now.
2. The outlines are drawn from roofs, and in a picture taken at a slant a tall roof stands beside its house. That is measured and taken out: a house of 20 m moved almost 6 m. The tallest ones can still stand about 2 m off.
3. Each outline is compared with the 2023 satellite roof raster. A weak one stays only if a second source has a building there too. 29 open basins and drying beds of the treatment plants, which the data shows as buildings, were taken out one by one. Random samples were checked on the satellite picture.
4. Lanes, railway, canals and the hand-made models keep their room.
5. Many outlines hold a whole row of houses. The raster also counts the buildings: where it counts several under one outline, the outline is divided. The outline is mapped, the lines inside it are an estimate, and each of these houses is marked so. A big roof with one building under it stays whole; large metal roofs, seen by their colour and shape on the satellite picture, are shown as halls.
6. 30 yards that an outline had covered are open again, among them the courts of several schools. Each one was looked at on the satellite picture.
7. Only where the raster clearly shows a roof that nobody mapped, a house is estimated.
8. Every house carries its source in the data (`src`, `hsrc`, `zone` in `buildings.pack`, see ARCHITECTURE.md).

## Sections

The city is cut into 2,809 squares of 250 m that are loaded as you ride. `python pipeline/check_footprints.py web/data sections` proves that they fit together: every house belongs to exactly one square, none is missing, none is twice, and no map house overlaps a neighbour across a border. Roads are one connected network and are not cut at the borders.

## Part by part

Percent of the houses, except where it says ground or road. "Estimated ground" is the share of the built area.

| Part of the city | Houses | Mapped outline % | Mapped block, divided % | Traced or modelled % | Estimated % | Estimated ground % | Height measured % | Road km | Road width measured % |
|---|---|---|---|---|---|---|---|---|---|
| Whole city | 219,610 | 76 | 12 | 2.9 | 8.5 | 6.2 | 99 | 2266 | 41 |
| Tehsil camp | 7,944 | 72 | 19 | 0.1 | 9.1 | 6.0 | 100 | 44 | 88 |
| Sector 11 | 5,734 | 64 | 28 | 0.0 | 7.8 | 4.5 | 100 | 31 | 76 |
| Old Housing board Colony | 5,189 | 63 | 29 | 0.0 | 7.7 | 5.2 | 100 | 24 | 83 |
| Hari bagh colony | 5,070 | 71 | 22 | 0 | 7.3 | 4.7 | 99 | 29 | 84 |
| Vikas Nagar | 5,057 | 2.2 | 0.3 | 97 | 0.4 | 0.3 | 93 | 43 | 89 |
| Model Town | 4,929 | 69 | 21 | 0 | 10 | 6.3 | 100 | 27 | 60 |
| Desraj Colony | 4,831 | 76 | 17 | 0 | 7.1 | 4.8 | 100 | 27 | 91 |
| Ashok Vihar, panipat | 3,737 | 77 | 14 | 0.1 | 9.2 | 6.7 | 100 | 22 | 91 |
| Chawla Colony | 3,106 | 68 | 25 | 0.0 | 7.2 | 4.3 | 100 | 14 | 85 |
| baberpur mandi | 2,623 | 70 | 17 | 0 | 12 | 4.9 | 98 | 42 | 21 |
| Amar Bhawan chowk Area | 2,291 | 58 | 36 | 0 | 5.9 | 4.7 | 100 | 6.1 | 93 |
| New housing board colony | 2,223 | 70 | 23 | 0 | 6.8 | 4.5 | 100 | 14 | 72 |
| Rajakhedi | 2,206 | 91 | 2.9 | 0 | 6.5 | 7.3 | 99 | 10 | 68 |
| Sector 12 | 2,060 | 62 | 31 | 0 | 7.0 | 3.5 | 100 | 13 | 71 |
| Ansals sushant city | 1,961 | 74 | 16 | 0 | 10 | 4.0 | 99 | 36 | 25 |
| Shiv Nagar | 1,947 | 69 | 22 | 0 | 8.8 | 5.0 | 100 | 11 | 90 |
| New Model Town | 1,858 | 82 | 9.5 | 0 | 8.9 | 5.9 | 99 | 11 | 76 |
| Sethi chowk Area | 1,824 | 63 | 32 | 0 | 4.6 | 4.5 | 100 | 5.0 | 92 |
| Krishna Nagar | 1,762 | 66 | 25 | 0 | 9.1 | 6.5 | 100 | 9.0 | 94 |
| Netaji Colony | 1,728 | 64 | 27 | 0.1 | 8.9 | 4.3 | 99 | 8.0 | 82 |
| Sector 25 | 1,708 | 83 | 5.7 | 0 | 11 | 5.3 | 99 | 14 | 38 |
| Sector 25 Phase 2 | 1,661 | 83 | 7.9 | 0.1 | 9.0 | 4.4 | 99 | 19 | 44 |
| Ugra Kheri | 1,645 | 75 | 9.1 | 0 | 16 | 8.3 | 99 | 16 | 47 |
| Sector 18 Huda | 1,610 | 81 | 8.2 | 0 | 10 | 4.5 | 100 | 23 | 32 |
| rajiv colony | 1,400 | 75 | 19 | 0 | 5.3 | 3.7 | 100 | 6.0 | 93 |
| Nangal Kheri | 1,390 | 12 | 1.3 | 85 | 1.2 | 1.1 | 100 | 13 | 61 |
| Chadau mohalla | 1,375 | 53 | 41 | 0 | 6.1 | 5.0 | 100 | 4.5 | 86 |
| Shanti nagar | 1,340 | 70 | 22 | 0 | 8.7 | 4.6 | 99 | 8.7 | 92 |
| tdi city | 1,315 | 82 | 11 | 0 | 7.4 | 6.1 | 99 | 57 | 8.3 |
| Sector 6 Huda | 1,310 | 73 | 14 | 0.1 | 13 | 5.4 | 99 | 14 | 32 |
| Sukhdev nagar | 1,226 | 61 | 28 | 0.1 | 11 | 6.2 | 99 | 8.8 | 57 |
| Sector 25 Part 2 | 1,205 | 82 | 7.1 | 0 | 11 | 4.4 | 99 | 12 | 48 |
| Sector 10 Huda | 1,132 | 77 | 12 | 0 | 11 | 6.5 | 99 | 13 | 36 |
| Virat nagar | 1,122 | 77 | 13 | 0 | 10 | 6.3 | 100 | 8.5 | 76 |
| Mahavir Colony | 1,011 | 62 | 26 | 0 | 12 | 8.0 | 100 | 4.1 | 84 |
| Marla colony | 921 | 75 | 14 | 0 | 11 | 8.3 | 99 | 6.3 | 47 |
| Ram Nagar, Tehsil camp , panipat | 898 | 75 | 13 | 0 | 12 | 8.9 | 100 | 5.8 | 72 |
| Patel Nagar | 892 | 70 | 19 | 0 | 10 | 5.5 | 100 | 5.3 | 85 |
| Bishon sarup colony | 883 | 65 | 25 | 0 | 10 | 5.9 | 100 | 5.5 | 68 |
| Weavers colony | 794 | 81 | 9.9 | 0 | 8.9 | 5.4 | 100 | 3.5 | 89 |
| Jagjivan ram colony | 787 | 68 | 23 | 0 | 8.5 | 6.0 | 100 | 2.9 | 89 |
| Ramesh Nagar | 773 | 82 | 10 | 0 | 8.3 | 7.6 | 99 | 4.2 | 94 |
| Yamuna Enclave | 746 | 73 | 18 | 0 | 8.6 | 3.9 | 99 | 8.8 | 56 |
| khatik basti | 739 | 75 | 18 | 0 | 6.8 | 7.6 | 100 | 2.0 | 91 |
| Laxmi Nagar | 688 | 74 | 18 | 0 | 7.3 | 5.7 | 100 | 1.7 | 90 |
| Pachranga bazar | 614 | 43 | 52 | 0 | 5.7 | 4.1 | 100 | 1.2 | 91 |
| National Fertilizer Limited | 487 | 0 | 0 | 100 | 0 | 0 | 20 | 7.8 | 43 |
| krishna Nagar | 433 | 82 | 7.4 | 0 | 11 | 7.8 | 100 | 1.2 | 94 |
| Bichpadi | 431 | 78 | 15 | 0 | 6.5 | 5.6 | 99 | 2.9 | 55 |
| Friends Colony | 418 | 66 | 21 | 0 | 13 | 6.2 | 100 | 2.4 | 77 |
| Industrial Area | 359 | 85 | 5.3 | 0.3 | 9.2 | 2.8 | 97 | 1.2 | 44 |
| Sector 9 Huda | 331 | 77 | 8.2 | 0 | 15 | 8.9 | 99 | 6.1 | 9.8 |
| kacha camp | 328 | 73 | 26 | 0 | 1.8 | 1.7 | 100 | 3.1 | 87 |
