// What the shops of the town sell: name, fair price, what it is for, how much room it takes, and which trades have it on the shelf. Pure data without the page (pipeline and tests read it too).
// Made up: goods and prices are an estimate of what a small town in Haryana pays, no shop gave us its list. No brands.
// kind: eat, drink (eaten or drunk by himself), med, wear, patakha, gift (made to be given away), ware (for a house or a workshop: lists, presents, selling on)
const T = `
aata|Aata, 5 kilo|190|ware|4|kirana supermarket
chawal|Chawal, 1 kilo|70|ware|1|kirana supermarket
daal|Arhar daal, 1 kilo|150|ware|1|kirana supermarket
cheeni|Cheeni, 1 kilo|45|ware|1|kirana supermarket
namak|Namak ka packet|25|ware|1|kirana supermarket
tel|Sarson ka tel, 1 litre|165|ware|1|kirana supermarket agri
chaipatti|Chai patti|75|ware|1|kirana supermarket
haldi|Haldi aur mirch|40|ware|1|kirana supermarket
sabun|Nahaane ka sabun|35|ware|1|kirana supermarket gifts
surf|Kapde dhone ka powder|60|ware|1|kirana supermarket laundry
biscuit|Biscuit ka packet|10|eat|1|kirana supermarket bakery cafe general
namkeen|Namkeen ka packet|20|eat|1|kirana supermarket sweet bakery liquor general
chips|Aloo chips|20|eat|1|kirana supermarket bakery liquor cafe general
paani|Paani ki bottle|20|drink|1|kirana supermarket general sweet bakery medical water dhaba restaurant fastfood cafe liquor
thanda|Thanda, nimbu wala|40|drink|1|kirana supermarket general bakery liquor fastfood restaurant cafe icecream
soda|Khaara soda|20|drink|1|liquor general
gur|Desi gur, 1 kilo|60|ware|1|gur kirana
shakkar|Shakkar, 1 kilo|80|ware|1|gur
gurdali|Gur ki dali|5|eat|1|gur
gachak|Gachak|50|eat|1|gur sweet
revdi|Revdi ka packet|40|gift|1|gur sweet
aloo|Aloo, 1 kilo|25|ware|1|produce
pyaaz|Pyaaz, 1 kilo|35|ware|1|produce
tamatar|Tamatar, 1 kilo|40|ware|1|produce
gobhi|Gobhi|30|ware|1|produce
gajar|Gajar|5|eat|1|produce
mooli|Mooli|5|eat|1|produce
seb|Seb|20|eat|1|produce
amrood|Amrood|10|eat|1|produce
doodh|Doodh, 1 litre|62|ware|1|dairy
dahi|Dahi, aadha kilo|45|ware|1|dairy
paneer|Paneer, paav kilo|95|ware|1|dairy
ghee|Desi ghee, aadha kilo|360|ware|1|dairy kirana
lassi|Meethi lassi|40|drink|1|dairy sweet dhaba
chhaachh|Chhaachh|15|drink|1|dairy
kulfi|Kulfi|20|eat|1|icecream dairy
icecream|Ice cream, stick wali|30|eat|1|icecream
samosa|Samosa|12|eat|1|sweet fastfood cafe
laddoo|Boondi laddoo|15|eat|1|sweet
jalebi|Jalebi|30|eat|1|sweet
mithai|Mithai ka dibba, aadha kilo|260|gift|2|sweet
kajukatli|Kaju wali barfi, paav|280|gift|1|sweet
pattice|Garam pattice|25|eat|1|bakery cafe fastfood
cake|Chhota cake|320|gift|2|bakery
bread|Double roti|45|ware|1|bakery kirana dairy
rusk|Rusk|50|ware|1|bakery
burger|Aloo tikki burger|45|eat|1|fastfood cafe
roll|Paneer roll|70|eat|1|fastfood restaurant dhaba
parantha|Aloo parantha, pack kiya|50|eat|1|dhaba restaurant
kachchamurga|Murga, 1 kilo|240|ware|1|meat
ande|Ande, ek darjan|90|ware|1|meat bakery
patti|Patti ka packet|15|med|1|medical
dard|Dard ki goli|20|med|1|medical
malham|Malham ki tube|55|med|1|medical
ors|ORS ka ghol|22|med|1|medical
khansi|Khaansi ka syrup|85|ware|1|medical
helmetlal|Helmet, laal|950|wear|4|autoparts bikedealer cycle
helmetneela|Helmet, neela|950|wear|4|autoparts bikedealer
helmetpeela|Helmet, peela|990|wear|4|autoparts bikedealer
kambalshawl|Garam shawl, bhoori|450|wear|2|textile fabric bedding clothes mens general
lalshawl|Shawl, laal kinaari|650|wear|2|textile fabric clothes
jacketkaali|Jacket, kaali|1400|wear|3|clothes mens brandwear
jackethari|Jacket, hari|1250|wear|3|clothes mens brandwear
sweaterlal|Sweater, laal|700|wear|2|clothes mens uniform brandwear
muffler|Muffler|180|wear|1|clothes mens uniform general
golijacket|Bulletproof jacket|6500|wear|5|mistri
sportsjoote|Sports ke joote|900|wear|2|shoes sports
kaalejoote|Kaale chamde ke joote|1100|wear|2|shoes
chappal|Hawai chappal, ek jodi|150|wear|1|shoes general
mojri|Kadhai wali jutti|550|gift|1|shoes
cover|Mobile ka cover|150|gift|1|mobile
charger|Charger|250|ware|1|mobile electronics
earphone|Earphone|200|gift|1|mobile electronics
pendrive|Pen drive|400|ware|1|computer
mouse|Computer ka mouse|350|ware|1|computer
taar|Bijli ka taar, 10 metre|280|ware|2|electrical hardware
bulb|LED bulb|90|ware|1|electrical lights general
torch|Torch|180|ware|1|electrical lights solar hardware
jhaalar|Jhaalar wali light|150|gift|1|lights electrical decor
switch|Switch aur socket|70|ware|1|electrical
press|Kapde ki press|850|ware|3|electronics
heater|Kamre ka heater|1200|ware|4|electronics electrical
bansuri|Baansuri|120|gift|1|music
dholki|Chhoti dholki|900|gift|4|music
chashma|Dhoop ka chashma|300|gift|1|optical
payal|Chaandi ki payal|1800|gift|1|jewellery
angoothi|Chaandi ki angoothi|900|gift|1|jewellery
ghadi|Haath ki ghadi|850|gift|1|watch
deewarghadi|Deewar ghadi|350|ware|2|watch gifts
choodi|Kaanch ki choodiyan|80|gift|1|bangles ladies
bindi|Bindi ka patta|20|gift|1|bangles
hathoda|Hathoda|220|ware|2|hardware
keel|Keel, aadha kilo|50|ware|1|hardware building
taala|Taala chaabi|160|ware|1|hardware
paana|Paana, 10 ka|140|ware|1|hardware autoparts tyre
sheesha|Chhota sheesha|120|ware|2|glass decor
rang|Rang ka dibba, 1 litre|380|ware|2|paint
brush|Rang ka brush|60|ware|1|paint hardware
nalka|Nalka|320|ware|1|sanitary hardware
copy|Copy, 200 panne|50|ware|1|stationery school
pen|Pen, teen ka set|30|ware|1|stationery general
kitaab|Kahaniyon ki kitaab|180|gift|1|stationery
card|Badhai ka card|40|gift|1|printing gifts stationery
gudiya|Gudiya|250|gift|2|toys gifts
gaadi|Khilaune wali gaadi|150|gift|1|toys gifts
patang|Patang aur manjha|60|gift|1|toys general
gend|Cricket ki gend|70|gift|1|sports toys
balla|Cricket ka balla|750|gift|3|sports
dogbiscuit|Kutte ke biscuit|90|ware|1|pets
sutli|Sutli bomb, 5 ka packet|50|patakha|0|toys gifts general
rocket|Rocket, 3 ka packet|60|patakha|0|toys gifts general
anaar|Anaar, 2 ka packet|50|patakha|0|toys gifts general
fulldaan|Phooldaan|280|gift|2|gifts decor
photoframe|Photo frame|200|gift|1|gifts decor photo
hornbada|Zor wala horn|350|ware|1|autoparts
engineoil|Engine oil, 1 litre|420|ware|1|autoparts bikedealer tyre garage
batterypaani|Battery ka paani|40|ware|1|battery
oon|Oon ke gole|160|ware|1|yarn
paudha|Tulsi ka paudha|40|gift|2|nursery
gulaab|Gulaab ka paudha|80|gift|2|nursery
beej|Sarson ke beej|120|ware|1|agri
khaad|Khaad ki thaili|150|ware|3|agri nursery
baalti|Steel ki baalti|380|ware|3|steel
thaali|Steel ki thaali|140|ware|1|steel
rumaal|Rumaal|30|gift|1|tailor mens uniform
kapda|Suit ka kapda|650|gift|2|fabric textile
saree|Sooti saree|900|gift|2|textile ladies clothes
dupatta|Dupatta|220|gift|1|ladies fabric
bedsheet|Panipat ki chaadar|450|ware|2|bedding textile
kambal|Panipat ka kambal|700|gift|4|bedding textile carpet
takiya|Takiya|220|ware|3|mattress bedding
dari|Panipat ki dari|600|ware|4|carpet textile
paydaan|Paydaan|120|ware|2|carpet bedding decor
kidsfrock|Bachchi ki frock|380|gift|1|kids
kidskurta|Bachche ka kurta|350|gift|1|kids
schoolshirt|School ki shirt|280|ware|1|uniform
basta|School ka basta|450|ware|2|bags uniform
thaila|Kapde ka thaila|60|gift|1|bags general
purse|Ladies purse|380|gift|1|bags ladies
batua|Batua|220|gift|1|bags mens
modha|Sarkande ka modha|350|ware|4|furniture
tube|Cycle ki tube|110|ware|1|cycle tyre
ghanti|Cycle ki ghanti|60|gift|1|cycle toys
paanijar|Paani ka jar, 20 litre|40|ware|6|water`;
export const GOODS = Object.fromEntries(T.trim().split('\n').map(l => { const [id, name, price, kind, size, at] = l.split('|'); return [id, { id, name, price: +price, kind, size: +size, at: at.split(' ') }]; }));
/** kitchens and shops whose things nobody can carry say so instead of selling (words: dukaanbada) */
export const TOO_BIG = /^(building|timber|autodealer|tent|solar)$/;
const ALIAS = { shop: 'general', dhaba: 'dhaba' }, cache = new Map();
/** what a shop of this trade sells, in the order of the list above */
export function shelf(trade) { const t = ALIAS[trade] ?? trade; if (!cache.has(t)) cache.set(t, Object.values(GOODS).filter(g => g.at.includes(t))); return cache.get(t); }
/** where one haggles in a small town. Food, medicine and the big stores have a fixed price */
export const HAGGLE = /^(clothes|ladies|mens|kids|fabric|textile|shoes|bags|bangles|jewellery|gifts|toys|sports|carpet|bedding|decor|mattress|furniture|watch|music|optical|hardware|paint|electrical|lights|electronics|computer|autoparts|cycle|steel|nursery|glass|sanitary|yarn|tyre)$/;
/** where a face that is known may pay later, small sums only */
export const CREDIT = /^(kirana|gur|dairy|medical|produce|stationery|shop|bakery)$/;
/** a price as it is written on a label */
export const tidy = v => v < 20 ? Math.max(1, Math.round(v)) : v < 200 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10;
/** what this shop asks for it: every shop is a little dearer or cheaper than the next one. s = seed of the shop, 0..1 */
export const priceAt = (g, s) => g.price <= 100 ? g.price : tidy(g.price * (0.94 + 0.14 * s));
