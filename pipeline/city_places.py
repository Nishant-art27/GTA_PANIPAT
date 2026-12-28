"""Real places (Overture + named OSM points): clean, group, drop junk, and give every shop its own stretch of a wall that faces a road. Names are never invented, only tidied."""
import re,json,unicodedata,collections,numpy as np,duckdb,shapely
from shapely import STRtree
from geo import *
# ---------------------------------------------------------------- category -> group
G={}
def _g(grp,s):
    for c in s.split(): G[c]=grp
_g('kirana','grocery_store indian_grocery_store convenience_store food_and_beverage_store produce_store organic_grocery_store ethical_grocery_store farmers_market department_store health_food_store specialty_foods_store discount_store liquor_store butcher_shop')
_g('clothes','clothing_store womens_clothing_store mens_clothing_store traditional_clothing fashion_and_apparel_store fashion_boutique uniform_store childrens_clothing_store bridal_shop fashion_accessories_store sportswear_store clothing_company baby_gear_and_nursery_store second_hand_clothing_store costume_store sewing_and_alterations')
_g('mobile','mobile_phone_store mobile_phone_repair telecommunications_company telecommunications_service')
_g('medical','pharmacy medical_supply_store dental_clinic general_dentistry cosmetic_dentistry doctors_office laboratory_testing diagnostic_imaging b2b_clinical_lab health_care naturopathic_medicine physical_therapy dermatology optometry vision_or_eye_care_clinic speech_therapy homeopathy ayurveda pediatric_clinic pulmonology nursing cardiology nutrition_service medical_service_organization blood_and_plasma_donation_center veterinarian eyewear_store hair_loss_center aromatherapy orthopedics obstetrics_and_gynecology fertility_clinic gastroenterology oncology plastic_and_reconstructive_surgery neuropathology surgery surgery_center pharmaceutical_company')
_g('hospital','hospital outpatient_care_facility abuse_and_addiction_treatment_center')
_g('bank','bank bank_or_credit_union credit_union'); _g('atm','atm'); _g('jewellery','jewelry_store jewelry_and_watches_manufacturer')
_g('food','restaurant indian_restaurant fast_food_restaurant cafe coffee_shop pizza_restaurant italian_restaurant bar pub diner vegetarian_restaurant chicken_restaurant barbecue_restaurant burger_restaurant cafeteria bar_and_grill_restaurant buffet_restaurant seafood_restaurant food_truck_stand tea_room food_and_drink lounge cocktail_bar food_delivery_service caterer music_venue')
_g('sweet','bakery candy_store dessert_shop ice_cream_shop')
_g('salon','beauty_salon hair_salon spa barber nail_salon makeup_artist hair_replacement hair_extensions tattoo_and_piercing tattoo laser_hair_removal personal_or_beauty_service beauty_supply_store cosmetics_and_fragrance_store hair_supply_store skin_care_and_makeup massage_therapy wig_store beauty_product_supplier')
_g('hardware','hardware_store building_supply_store paint_store tile_store lumber_store glass_and_mirror_sales_service kitchen_and_bath_store home_improvement_store electrical_supply_store granite_supplier countertop_installation plumbing painting contractor carpenter flooring_contractor metal_supplier hardware_home_and_garden_store nursery_and_gardening_store')
_g('electronics','electronics_store computer_store appliance_store lighting_store battery_store it_service_and_computer_repair computer_hardware_company electronic_parts_supplier electronic_equipment_supplier electronics_repair_shop audio_visual_equipment_store camera_and_photography_store hvac_service solar_installation water_purification_service appliance_repair_service electrician commercial_refrigeration home_security')
_g('auto','auto_dealer motorcycle_dealer automotive_repair auto_parts_store automotive_service used_auto_dealer tire_shop tire_dealer_and_repair auto_detailing car_wash truck_dealer auto_company motorcycle_repair vehicle_dealer auto_restoration_service auto_body_shop engine_repair_service recreational_vehicle_dealer tractor_dealer commercial_vehicle_dealer car_rental_service bike_store truck_rental_service')
_g('fuel','gas_station')
_g('school','school education preschool public_school private_school high_school elementary_school middle_school college_university educational_service tutoring_service vocational_and_technical_school computer_coaching day_care_preschool test_preparation language_school specialty_school dance_studio campus_building library educational_camp cooking_school nursing_school art_school educational_research_institute career_counseling')
_g('temple','hindu_place_of_worship'); _g('mosque','muslim_place_of_worship'); _g('gurudwara','sikh_place_of_worship'); _g('church','christian_place_of_worship')
_g('hotel','hotel lodging resort guest_house motel hostel lodge service_apartment event_venue'); _g('mall','shopping_mall')
_g('factory','textile_manufacturer manufacturer industrial_company industrial_equipment_manufacturer commercial_industrial chemical_plant metal_fabricator steel_fabricator plastic_manufacturer appliance_manufacturer rubber_and_plastics_manufacturer textile_mill cotton_mill apparel_manufacturer machine_shop b2b_oil_refinery b2b_industrial_and_machine_service threads_and_yarns_wholesaler exporter import_export_service')
_g('gym','gym sport_or_fitness_facility fitness_trainer yoga_studio cycle_studio martial_arts_club bowling_alley shooting_range swimming_pool')
_g('furniture','furniture_store mattress_store home_goods_store interior_design home_decor_store furniture_assembly'); _g('textile','fabric_store carpet_store linen_store rug_store warehouse_club_store wholesaler'); _g('shoes','shoe_store'); _g('stationery','bookstore cards_and_stationery_store office_supply_store printing_service educational_supply_store t_shirt_printing_service')
_g('cinema','movie_theater'); _g('station','train_station'); _g('bus','bus_station'); _g('park','park playground stadium_arena water_park botanical_garden cricket_ground lake')
_g('govt','government_office police_station post_office courthouse fire_station community_and_government town_hall public_utility health_department embassy'); _g('landmark','monument historic_site museum')
_g('office','professional_service real_estate_service real_estate_agent property_management financial_service insurance_agency life_insurance auto_insurance software_development information_technology_company attorney_or_law_firm immigration_law accountant travel_service travel_company travel_agent passport_and_visa_service visa_agent stock_and_bond_broker installment_loans financial_advising trusts investing advertising_agency marketing_agency corporate_or_business_office employment_agency home_developer architectural_designer architect engineering_service b2b_business_management_service web_designer courier_and_delivery_service freight_and_cargo_service legal_service non_governmental_association political_organization political_party_office youth_organization community_center social_or_community_service natural_gas_utility_provider internet_service_provider b2b_advertising_and_marketing_service money_transfer_service commercial_real_estate broker')
NAME=[(r'\bATM\b|\bcash point\b','atm'),(r'\b(mandir|temple|shivala|dham|ashram|balaji mandir|sai baba)\b|मंदिर|मन्दिर','temple'),(r'\b(masjid|mosque|dargah|madrasa|idgah)\b|मस्जिद|दरगाह','mosque'),(r'\b(gurudwara|gurdwara|gurudwar)\b|गुरुद्वारा','gurudwara'),(r'\b(church|masih|parish)\b','church'),
 (r'\b(police station|thana|post ?office|tehsil office|nagar nigam|municipal corp|court complex|district court|bsnl|uhbvn|collectorate|panchayat)\b','govt'),(r'\b(petrol pump|filling station|fuel station|service station|petroleum|hpcl|bpcl|iocl|indian ?oil|cng station)\b','fuel'),
 (r'\b(hospital|nursing home|trauma cent)','hospital'),(r'\b(medical (store|hall|agenc)|medicos|medicose|pharmacy|chemist|pharma|jan ?aushadhi|dental|dentist|clinic|path ?lab|diagnostic|physiotherap|eye care|optical|opticians?|ayurved)','medical'),
 (r'\b(school|vidyalaya|vidya mandir|college|academy|institute|coaching|classes|ielts|playway|play way|preschool|montessori|university|tution|tuition|convent|library)\b','school'),(r'\b(jewell?ers?|jewell?ery|jewels)\b','jewellery'),(r'\b(sweets?|mithai|misth?an|halwai|bakers?|bakery|confectioner|confectionery|ice ?cream|cakes?)\b','sweet'),
 (r'\b(kir[iy]?y?ana|karyana|general store|provision|grocer|departmental|dairy|vegetable|fruits?|milk|wine|liquor|theka|atta chakki|flour)\b','kirana'),(r'\b(mobiles?|telecom|communications?|airtel|jio|vodafone|vivo|oppo|samsung smart|cellular)\b','mobile'),
 (r'\b(salon|parlou?r|beauty|makeup|makeover|barber|hair|spa)\b','salon'),(r'\b(gym|fitness|yoga|crossfit)\b','gym'),(r'\b(shoes?|footwear|bata|boots?|chappal)\b','shoes'),(r'\b(book ?(depot|store|shop)|stationer|pustak|xerox|photostat|printers?|printing press)\b','stationery'),
 (r'\b(handloom|textiles?|blankets?|bed ?sheets?|furnishings?|curtains?|carpets?|rugs?|durr?ies|mats|mattings?|woollens?|spinning|weav|fabrics?|fabs?|yarns?|threads?|looms?|kambal|sofa cloth|drapes?|bedding|overseas|exports?|cushions?|mink|towels?|tex)\b','textile'),
 (r'\b(garments?|collections?|boutique|fashions?|sarees?|sari|wear|tailors?|suits?|cloth house|vastra|menswear|clothing|kids|lehenga|emporium)\b','clothes'),(r'\b(hardware|sanitary|paints?|plywood|timber|tiles?|marbles?|granite|cement|electricals?|glass|steel|iron|pipes?|aluminium|building material|bartan)\b','hardware'),
 (r'\b(electronics?|computers?|cctv|laptops?|refrigerat|air condition|batter(y|ies)|inverter|radio|watch(es)?)\b','electronics'),(r'\b(motors?|auto(mobiles?|s)?|tyres?|tractors?|cars?|honda|hero|bajaj|yamaha|tvs|maruti|hyundai|toyota|wheels|spare parts|scooters?|cycles?)\b','auto'),
 (r'\b(furnitures?|sofas?|mattress|foams?|interiors?|modular kitchen|decor|wood ?works?)\b','furniture'),(r'\b(hotel|guest house|residency|banquet|resort|marriage|vatika|garden palace|oyo|palace|dharamshala)\b','hotel'),
 (r'\b(restaurants?|dhaba|cafe|caf[eé]|food|bhojnalaya|pizza|burger|chaat|juice|lassi|paratha|kitchen|chole|bhature|momos?|biryani|chicken|canteen|tea|chai)\b','food'),
 (r'\b(industr(y|ies)|udyog|mills?|works|factory|manufactur|chemicals?|engineering|engineers|packag|plastics?|dyeing|processors)','factory'),
 (r'\b(propert(y|ies)|estate|consultan|associates|advocate|insurance|lic|finance|loans?|travels?|tours?|courier|cargo|transport|services?|solutions|technolog|software|agenc(y|ies)|accountant|immigration|visa|events?|tent house|photo|studio|placement|builders?|developers?|construct)','office'),
 (r'\b(traders?|trading|enterprises?|store|stores|shop|mart|bazaa?r|sons|brothers|bros|company|co|house|point|cent(er|re)|corner|gallery|gifts?|toys?|bhandar|depot|sales|international|cosmetics|crockery|novelty)\b','shop')]
NAME=[(re.compile(a,re.I),b) for a,b in NAME]
STRONG={'atm','temple','mosque','gurudwara','church','govt','fuel','hospital','medical','school','jewellery','sweet','kirana','textile'}   # these words beat a vague or wrong category
VAGUE={'shopping','','party_and_event_planning','professional_service','arts_and_entertainment','religious_organization','social_or_community_service','travel_and_transportation','health_care','home_service','b2b_service','agricultural_service','specialty_store','flowers_and_gifts_store','commercial_industrial','warehouse_club_store','home_improvement_store','community_and_government','farm','christian_place_of_worship'}
CLEAR=re.compile(r'\b(dental|dentist|clinic|hospital|nursing home|path ?lab|medical (store|hall)|medicos|chemist|pharmacy|public school|high school|sr\.? sec|senior secondary|play ?way|academy|coaching|classes|ielts|tuition|mandir|masjid|gurud?wara|pizza|restaurants?|dhaba|jewell?ers?|sweets|bakery|salon|tyres?|furnitures?|handlooms?|travels|petrol pump|filling station|gym|properties|property dealer|book depot)\b',re.I)
def group(name,cat):
    c=G.get(cat); hits=[g for r,g in NAME if r.search(name)]
    if re.search(r'\b(vidya mandir|vidyalaya|nursery school|sec(ondary|\.)? school|public school)\b|mandir school',name,re.I) and not re.search(r'dress|uniform|books?\b|bags?\b|shoes?',name,re.I): return 'school'   # a Vidya Mandir is a school, not a temple
    if c=='temple' and re.search(r'\bsteels?\b',name,re.I): return 'hardware'
    if re.search(r'\bschool (dress|uniform)',name,re.I): return 'clothes'      # sells to schools, is none
    if re.search(r'\bbooks? (depot|store|shop|centre|center|house)\b',name,re.I): return 'stationery'
    if c in('clothes','textile','jewellery') and re.search(r'\bmandir\b',name,re.I): return c
    if cat=='atm' or (hits and hits[0]=='atm'): return 'atm'
    if c in('bank','cinema','station','bus','mall','fuel') and not(hits and hits[0] in('hospital','temple')): return c
    if c=='hospital' and not re.search(r'hospital|nursing|trauma|medical cent|health|multispec|maternity|heart|child|surgical',name,re.I): c='medical'; hits=hits or ['medical']; cat='' if hits[0] not in('medical','shop') else cat
    if hits and CLEAR.search(name):
        w=CLEAR.search(name).group(0); k=next((g for r,g in NAME if r.search(w)),None)
        if k and k in hits and not(c in('hospital','medical') and k in('hospital','medical')): return k
    if hits and (cat in VAGUE or c is None): return hits[0]
    if hits and hits[0] in STRONG and hits[0]!=c and c in('office','shop','factory','furniture','clothes','hardware','electronics','landmark',None): return hits[0]
    return c or 'shop'
def market(name):
    """the name of a whole market or bazaar (Insar Market, Pachranga Bazar), not of one shop (Big Bazaar, Malik Car Bazar)"""
    return bool(re.fullmatch(r"([^\W\d_]+ ){1,4}(market|bazaa?r|baazar|mandi)",name,re.I)) and not re.search(r'\b(car|bike|big|smart|super|hyper|mini|grocery|electronics?|gift|basket|presto|sales|online|digital|stock|share|textiles?|handloom|your|is|on)\b',name,re.I)
# ---------------------------------------------------------------- names
KEEP=set('HDFC ICICI SBI PNB IDBI LIC BSNL DAV SD IB OBC BOI ATM LG JBL HP KFC TVS MRF JK CEAT ITI NFL IOCL HPCL BPCL OYO IELTS PTE RO AC LED TV PVC USA UK UAE II III IV VIP GT NH RK SK MK AK DK PK KK BK RS DS JP JMD OM SR VS VK DTDC DHL ESI PHC CNG LPG CCTV BMW MG KTM UCO CSB AU RBL DCB TDI HUDA PVR FBB BIBA USPA KG HR CA GST IT 3D 11D SRS GGS MJR SN IVS WG BMX EMI RP MP SP GS PS SS AS VIVO APIIT MASD RPF DTC CID SDM DC BDO UHBVN HSIIDC FCI NGO CSC'.split())
SMALL=set('and of the for in at on by to a an n'.split())
def tidy(s):
    s=unicodedata.normalize('NFKC',s); s=re.sub(r'[\u200b-\u200f\u2028-\u202e\ufeff\ufffd]','',s); s=''.join(c for c in s if unicodedata.category(c)[0]!='C' and unicodedata.category(c) not in('So','Sk','Cs')); s=s.replace('SM','') if s.startswith('MobilSM') else s
    s=re.sub(r'\s+',' ',s).strip(' "\'“”‘’.,;:|-–—_*•~।'); s=re.sub(r'\s+([,.;:])',r'\1',s); s=re.sub(r'([.,])\1+',r'\1',s); s=re.sub(r'\s*\|\s*',' | ',s)
    p=[q.strip(' -–') for q in s.split(' | ')]           # "Name | Best shop | keywords": the name is the first part
    if len(p)>1 and len(p[0])>=4: s=p[0]
    s=re.sub(r'\s*[-–,(]\s*(best|top|leading|no\.? ?1|manufacturers?|mannufacturer|wholesaler|wholesale|all types?|dealers?|deals? in|supplier|near|opp\.?|opposite|behind)\b.*$','',s,flags=re.I) if len(s)>26 else s
    s=re.sub(r'[\s,\-–]+(panipat|haryana|india|panipat[ ,]+haryana|haryana[ ,]+india|panipat[ ,]+haryana[ ,]+india|ph?anipat[ ,]*\(?hr\.?\)?)\.?$','',s,flags=re.I) if len(s)>22 else s
    if s.count('(')!=s.count(')'): s=re.sub(r'\s*\([^)]*$','',s) if s.count('(')>s.count(')') else s.replace(')','',1)
    L=[c for c in s if c.isalpha() and c.isascii()]
    if L and (all(c.isupper() for c in L) and len(L)>3 or all(c.islower() for c in L)): 
        def w(m):
            t=m.group(0); u=t.upper()
            if u in KEEP or (len(t)<=3 and not re.search('[AEIOUaeiou]',t) and u not in('SHRI','DR','MR','MRS','ST','LTD','PVT')): return u
            return t.lower() if t.lower() in SMALL and m.start()>0 else t[0].upper()+t[1:].lower()
        s=re.sub(r"[A-Za-z0-9][A-Za-z0-9']*",w,s)
    return re.sub(r'\s+',' ',s).strip(' -–,.|&/')
BIZ=re.compile('|'.join(r.pattern for r,_ in NAME)+r'|\b(home|world|city|public|group|ltd|pvt|limited|kendra|bhawan|hub|zone|palace|arts?|graphics|crafts?|designs?|creations?|styles?|trends|sabha|samiti|society|foundation|club|farms?|nursery|society|dr\.?|lab|care|bank)\b',re.I)
OTHER=re.compile(r'\b(rohtak|karnal|samalkha|sonipat|sonepat|madlauda|matlauda|haridwar|kurukshetra|jind|delhi airport|gurugram|gurgaon|noida|ambala|yamunanagar|bapoli|israna|naultha|simdega|patparganj|chulkana|samalkh)\b(?!\s*(road|rd|chowk|bypass|by pass|highway))',re.I)
AREA=re.compile(r'^(village|gram|gaon|v\.?p\.?o\.?)\b|^(sec(tor)?[ .-]*\d+[ \d,/&-]*(huda|panipat|part|phase|[ ,/-])*\d*|huda[ \d/,-]*|panipat|panipat city|haryana|india|nagar|model town|new market|main bazar|bus stand|gt road|g\.?t\.? road)( panipat)?$',re.I)
DROPCAT={'river','canal','airport_terminal','geographic_entities','bridge','public_plaza','private_investigation','game_publisher','animation_studio','movie_television_studio','music_production','sport_league','dj_service'}
def norm(s): return re.sub(r'(panipat|haryana|pvt|ltd|private|limited|the|shri|shree|sri|store|shop|new)','',re.sub(r'[^a-z0-9\u0900-\u097f]','',''.join(c for c in unicodedata.normalize('NFKD',s.lower()) if unicodedata.category(c)!='Mn' or '\u0900'<=c<='\u097f'))) or s.lower()
FSQ=[('ATM','atm'),('> Bank','bank_or_credit_union'),('Factory','manufacturer'),('Manufacturer','manufacturer'),('Carpet','carpet_store'),('Textile','fabric_store'),('Mattress','mattress_store'),('Furniture','furniture_store'),('Hotel','hotel'),('Lodging','hotel'),('Clothing','clothing_store'),('Fashion','clothing_store'),('Boutique','fashion_boutique'),('Shoe','shoe_store'),('Mobile Phone','mobile_phone_store'),('Electronics','electronics_store'),('Sweet','candy_store'),('Bakery','bakery'),('Ice Cream','ice_cream_shop'),('Dessert','dessert_shop'),('Restaurant','restaurant'),('Pizzeria','pizza_restaurant'),('Cafe','cafe'),('Coffee','cafe'),('Dining','restaurant'),('Car Dealer','auto_dealer'),('Motorcycle','motorcycle_dealer'),('Bicycle','bike_store'),('Automotive','automotive_repair'),('Fuel','gas_station'),('Medical Lab','diagnostic_imaging'),('Hospital','hospital'),('Pharmacy','pharmacy'),('Health and Medicine','doctors_office'),('School','school'),('College','college_university'),('Education','educational_service'),('Hardware','hardware_store'),('Construction','building_supply_store'),('Grocery','grocery_store'),('Food and Bev','grocery_store'),('Department','department_store'),('Jewelry','jewelry_store'),('Movie','movie_theater'),('Sikh','sikh_place_of_worship'),('Mosque','muslim_place_of_worship'),('Temple','hindu_place_of_worship'),('Courthouse','courthouse'),('Government','government_office'),('Bus Station','bus_station'),('Shopping Mall','shopping_mall'),('Beauty','beauty_salon'),('Salon','beauty_salon'),('Gym','gym'),('Book','bookstore'),('Travel Agen','travel_agent'),('Real Estate','real_estate_agent'),('Insurance','insurance_agency'),('Financial','financial_service'),('Business and Prof','professional_service'),('Retail','shopping')]
FSQDROP=re.compile(r'> Road|Housing Development|Residential|States and Mun|Historic|Farm|Event|Taxi|Intersection|Neighborhood|Landmarks and Outdoors|Tech Startup|Transport Hub|Bridge')
def fsq():
    """Foursquare OS Places (Apache-2.0): only entries confirmed since 2019 and not closed"""
    try: R=duckdb.sql("select id,name,cats,addr,lat,lon,date_refreshed,date_closed,locality from 'data/raw/places_fsq.parquet' where name is not null and lat is not null").fetchall()
    except Exception: return []
    out=[]
    for i,n,c,ad,la,lo,dr,dc,loc in R:
        c=(c or [''])[0] or ''
        if dc or str(dr)<'2019' or FSQDROP.search(c) or (loc and not re.search('panipat|haryana',loc,re.I)): continue
        out.append(('fsq'+i[-9:],n,next((v for k,v in FSQ if k in c),''),None,.62 if str(dr)>='2022' else .42,ad or '','',la,lo,'Foursquare'))
    return out
# malls: name -> (x, z) of the plot, pattern. A shop whose address says it is IN the mall belongs there, wherever its pin is
MALL={'Mittal Mega Mall':((1324,1528),r"mitt?als?['’]?s? *(?:mega|megal)? *mall"),'Angel Prime Mall':((1010,945),r"(?<!new )angel(?:s|'s)? *(?:prime)? *mall"),'Fun City Mall':((-57,-2300),r'(?:fun ?city|unity one|pvr) *mall'),'Haryana Agro Mall':((311,909),r'agro *mall')}
NOTIN=re.compile(r"\b(near|nr\.?|behind|back ?side|opp\.?|opposite|front of|infront|in front|beside|next to|adjacent|gali|street no|road|sco|scf|h\.? ?no)\b",re.I)
def mall_of(name,addr):
    for k,(xy,rx) in MALL.items():
        for t in(addr,name):
            m=re.search(rx,t,re.I)
            if not m: continue
            if re.match(r'\W*(road|rd|chowk|complex)\b',t[m.end():],re.I): return None
            b=NOTIN.sub(lambda q:' ' if re.search(r'(gt|g\.t\.|bypass|by pass|mg|trunk|barsat|karnal|panipat) *$',t[:q.start()],re.I) and q.group(0).lower()=='road' else q.group(0),t[:m.start()])
            if NOTIN.search(b): return None
            if norm(name)==norm(k) or re.fullmatch(rx,name.strip(),re.I) : return None
            return k
    return None
FLOOR=[(r'\b(lower ground|basement|lgf)\b',0),(r'\b(upper ground|ground|gf|gr\.? ?fl?r?|g/f)\b|\bg[-/ ]?\d',0),(r'\b(1 ?st|first|ff)\b|\bf[-/ ]?o?\d',1),(r'\b(2 ?nd|second|sf)\b|\bs-\d',2),(r'\b(3 ?rd|third)\b',3)]
def floor_of(a):
    for r,f in FLOOR:
        if re.search(r,a,re.I): return f
    return None
ALIAS={'ccd':'cafecoffeeday','adidasstore':'adidas','levisexclusive':'levis','reebokindia':'reebok','11dplanet':'11dcinema','cinemaxangelprimemall':'pkcinemas','londonhairsalonhairreplacement':'londonhairsalon'}
NEARBY=r'(?:near|opp|opposite|behind|nr|beside|besides|adjoining|adjacent|front of|infront of|next to|side|by)'
TWICE={'industrial area','temple','green park','housing board colony','ram nagar','virat nagar','vikas nagar','shiv nagar','new grain market'}      # more than one of them in Panipat, or a name that every town has
ROADWORD=r'(?!\s*(?:-|to)?\s*(?:road|rd|chowk|bypass|by pass|highway|mor|mod|mode|naka|flyover|\w+ road|\w+ rd|\w+ highway))'
ELSEWHERE=re.compile(r'(?<!to )(?<!- )\b(samalkha|israna|naultha|manana|kambopura|noida|rai industrial area|gharaunda|panipat industrial park)\b'+ROADWORD,re.I)      # towns and villages outside the map
VILL={'siwah':(1250,6100,1900),'kabri':(-3113,-4210,2600),'jatal':(-5826,2347,1300),'nimbri':(6100,1250,1300),'babarpur':(-700,-7700,1800)}      # x, z, radius
def referee(polys,edges=()):
    """second witness for a pin: f(address,x,z) = metres to the colony or sector that the address names, None if it names none. "near ..." and "... road" do not count, a pin at a side road named in the address is right"""
    nz=lambda s:re.sub(r'\s+',' ',re.sub(r'[^a-z0-9,]+',' ',re.sub(r'\bsec(?:tor)?[\s.-]*(\d+)',r'sector \1',re.sub(r'\b(sewah|siwaha|sewaha)\b','siwah',re.sub(r'\bins(?:aa|ha)r\b','insar',re.sub(r'\bba[zj]+a+r\b','bazar',s,flags=re.I),flags=re.I),flags=re.I),flags=re.I).lower())).strip(); Z=collections.defaultdict(list)
    for a in polys:
        q=np.array(a.get('poly') or [],float).reshape(-1,2); n=re.sub(r'\bpanipat\b','',nz(a.get('name') or '').split(',')[0]).strip(); m=re.match(r'sector \d+',n); n=m.group(0) if m else n
        if a.get('lines') and re.search(r'(bazar|hatta|mandi|chowk)$',re.sub(r' market$','',n)): Z[re.sub(r' market$','',n)].append(shapely.buffer(shapely.union_all([shapely.LineString(np.array(l,float).reshape(-1,2)) for l in a['lines'] if len(l)>3]),90)); continue      # the bazaars: streets known from addresses and the press
        if len(q)>2 and len(n)>4 and n not in TWICE: Z[n].append(shapely.Polygon(q).buffer(0))
    Z={k:shapely.union_all(v) for k,v in Z.items()}; Z.update({k:shapely.Point(x,z).buffer(q) for k,(x,z,q) in VILL.items() if k not in Z})
    if not Z: return lambda a,x,z:None
    rx=re.compile(r'(?P<pre>\b'+NEARBY+r'\b[^,]{0,28})?\b(?P<n>'+'|'.join(re.escape(n) for n in sorted(Z,key=len,reverse=True))+r')\b(?P<post> (?:road|rd|chowk|mode|mod|more|mor|bypass|by pass|fatak|phatak|gate|market road|flyover|crossing|sadak))?')
    RN=[(r'\bsanoli\b','Panipat - Shamli Road'),(r'\bsanoli\b','Sanoli Road'),(r'\bassandh?\b|\basandh\b','Assandh Road Panipat'),(r'\bassandh?\b|\basandh\b','Assandh Road'),(r'\bjatt?al\b','Jatal Road'),(r'\bkabri\b','kabri road'),(r'\bkabri\b','Kabri Road'),(r'\bdevi mandir (road|rd)\b','Devi Mandir Road')]+[(r'\b%s (road|rd)\b'%w,w.title()+' Road') for w in('gohana','barsat','kutani','babail','ujha','khanna','refinery','ring','tehsil','gangapuri','idgah','railway')]; L=collections.defaultdict(list)
    for e in edges:
        if e.get('name'): L[e['name']].append(shapely.LineString(np.array(e['pts'],float).reshape(-1,3)[:,[0,2]]))
    RN=[(re.compile(r),shapely.union_all(L[n])) for r,n in RN if n in L]; GT=re.compile(r'\bg ?t (road|rd)\b|grand trunk'); gt=shapely.union_all(L['Grand Trunk Road']) if 'Grand Trunk Road' in L else None
    def f(a,x,z):
        a=nz(a or ''); H=list(rx.finditer(a)) if a else []
        if not any(not m.group('pre') and not m.group('post') for m in H): return None
        p=shapely.Point(x,z); d=min(float(Z[m.group('n')].distance(p)) for m in H); return 0. if any(r.search(a) and g.distance(p)<200 for r,g in RN) or (d<1500 and gt is not None and GT.search(a) and gt.distance(p)<150) else d
    return f
def load(areas,osm,log=print,polys=(),edges=()):
    FX=json.load(open('pipeline/custom/places_fix.json'))['places_fix']; PIN,REN,GRP,OUTP=(FX.get(k,{}) for k in('points','names','groups','drop'))      # checked corrections, see the file
    R=duckdb.sql("select id,name,cat,basic,confidence,addr,brand,lat,lon,src[1] from 'data/raw/places.parquet' where name is not null").fetchall(); nov=len(R); R+=fsq(); why=collections.Counter(); P=[]
    st=collections.Counter((round(r[7],5),round(r[8],5)) for r in R); an={norm(a) for a in areas}
    for pid,nm,cat,bas,conf,ad,br,la,lo,src in R:
        cat=cat or ''; n=tidy(nm); k=(round(la,5),round(lo,5)); g=group(n,cat)
        if market(n): g,cat='shop','market'
        f4=pid.startswith('fsq'); trusted=(bool(br) or src in('AllThePlaces','Microsoft','Foursquare','DAC','Uberall','PinMeTo')); mall=mall_of(n,ad or '')
        if len(n)<3 or not any(c.isalnum() for c in n): why['no name']+=1; continue
        if not mall and abs(la-29.39)<3e-5 and abs(lo-76.97)<3e-5: why['city centroid']+=1; continue
        if not mall and (st[k]>=6 or (st[k]>=4 and (not trusted or f4))): why['stacked on a default pin']+=1; continue
        if cat in DROPCAT or re.search('[\u0400-\u04ff\u0600-\u06ff]',n): why['not a place with a sign']+=1; continue
        if OTHER.search(n): why['belongs to another town']+=1; continue
        chowk=re.search(r'\b(chowk|chawk|red light|crossing|fatak|phatak|gate)$',n,re.I) and not re.search(r"\b(police|thana|fire|branch|bank|store|hospital|medical|school|academy|sweets|atm|hotel|inn|centre|center|byju'?s|tuition|shop|market|dhaba|restaurant|cafe|studio|lab)\b",n,re.I)
        if cat in('historic_site','monument','shopping_mall','arts_and_entertainment','community_and_government','') and (AREA.search(n) or norm(n) in an) or AREA.search(n): why['name of a colony or village']+=1; continue
        if cat in('historic_site','arts_and_entertainment') and re.search(r'\b(nagar|colony|enclave|estate|grande|regencia|sector|huda|villa|house|township|pundri|vihar)\b',n,re.I): why['name of a colony or village']+=1; continue
        if not mall and conf<.35 and not BIZ.search(n) and (g=='shop' or cat in VAGUE): why['person / online page, low confidence']+=1; continue
        if not mall and conf<.2 and g in('shop','office','landmark'): why['very low confidence']+=1; continue
        if chowk or re.search(r'\btoll (plaza|tax|booth)|\btomb\b|\bmakbara\b|\bwar memorial\b',n,re.I): g='landmark'
        if g=='landmark' and cat=='historic_site' and re.search(r'\bcourt',n,re.I): g='govt'
        if g=='govt' and norm(n) in an: why['name of a colony or village']+=1; continue
        if n in OUTP: why['checked by hand: wrong or double']+=1; continue
        m=ELSEWHERE.search(ad or '')
        if m and not mall and not (m.group(1).lower()=='gharaunda' and 'barsat' in ad.lower()) and not re.search(r'\b(near|opp|opposite|behind|from|towards)\b[^,]*$',ad[:m.start()],re.I): why['address in another town']+=1; continue
        if n in PIN: lo,la=PIN[n]
        g=GRP.get(n,g)
        if g=='mall' and not re.search(r'\b(mall|plaza|complex|mart|city cent(er|re))\b',n,re.I): g=next((h for r,h in NAME if r.search(n)),'shop')
        if g=='park' and norm(n) in an: why['park, mapped in OpenStreetMap']+=1; continue
        n=REN.get(n,n)
        x,z=to_xz(la,lo); q=dict(id=pid[:12],name=n,cat=cat,grp=g,conf=round(conf,2),x=x,z=z,addr=(ad or '').strip(),brand=br or '',prec=trusted and not f4)
        if mall:
            mx,mz=MALL[mall][0]; q['mall']=mall; q['mf']=floor_of((ad or '')); q['far']=float(np.hypot(x-mx,z-mz))
            if q['far']>110: why['(moved into its mall)']+=1; q['x'],q['z']=float(mx),float(mz)
            q['name']=re.sub(r"\s*[-@,|]?\s*(mitt?als?'?s? *mega *mall|angel prime mall|unity one mall|fun ?city mall)( *sec *\d+)?$",'',n,flags=re.I).strip(' -@,|') or n
        P.append(q)
    A={'hospital':('hospital','hospital'),'clinic':('medical','clinic'),'dentist':('medical','dental_clinic'),'doctors':('medical','doctors_office'),'blood_bank':('medical','blood_bank'),'cafe':('food','cafe'),'restaurant':('food','restaurant'),'cinema':('cinema','movie_theater'),'school':('school','school'),'college':('school','college_university'),'bus_station':('bus','bus_station'),'place_of_worship':('temple','hindu_place_of_worship'),'fuel':('fuel','gas_station'),'bank':('bank','bank')}
    A['marketplace']=('shop','market')
    for e in osm:
        t=e.get('tags',{}); nm=t.get('name') or t.get('name:en'); k='halt' if t.get('railway') in('station','halt') else t.get('amenity'); A['halt']=('station','train_station')
        if not nm or not (k in A or t.get('office') in('educational_institution','courier','company') or t.get('tourism')=='museum' or t.get('historic')) or re.search('chowk|phatak',nm,re.I): continue
        g,c=A.get(k,('school','educational_institution') if t.get('office')=='educational_institution' else ('office','courier') if 'office' in t else ('landmark',t.get('tourism') or 'monument'))
        if k=='place_of_worship' and t.get('religion')=='muslim': g,c='mosque','muslim_place_of_worship'
        q=e.get('geometry') or [e]; x,z=to_xz(sum(v['lat'] for v in q)/len(q),sum(v['lon'] for v in q)/len(q)); n=tidy(nm.split(' / ')[0]); n=re.sub('Hoapital','Hospital',n); g='hospital' if g=='medical' and re.search('hospital|nursing home',n,re.I) else g
        if n in OUTP: continue
        if n in PIN: x,z=to_xz(PIN[n][1],PIN[n][0])
        n=REN.get(n,n); P.append(dict(id=f"osm{e['type'][0]}{e['id']}",name=n,cat=c,grp=g,conf=.8,x=x,z=z,addr=t.get('addr:full',''),brand='',prec=True))
    for q in FX.get('add',[]): x,z=to_xz(q['at'][1],q['at'][0]); P.append(dict(id='fix'+norm(q['name'])[:9],name=q['name'],cat=q['cat'],grp=q['grp'],conf=1.,x=x,z=z,addr='',brand='',prec=True))
    # the address is the second witness of a pin. Same name twice: the record whose pin fits the address wins, then the one mapped by hand in OpenStreetMap, then the surer one
    key=lambda n:ALIAS.get(norm(n),norm(n)); ref=referee(polys,edges); K=collections.defaultdict(list)
    MN={norm(k):v[0] for k,v in MALL.items()}
    for p in P:
        if p['name'] in PIN or p['name'] in REN.values(): p['fit']=0.
        elif norm(p['name']) in MN: p['x'],p['z']=map(float,MN[norm(p['name'])]); p['fit']=None
        else: p['fit']=None if p.get('mall') else ref(p['addr'],p['x'],p['z'])
        K[key(p['name'])].append(p)
    for L in K.values():
        A=[p for p in L if p['fit'] is not None and not p['brand']] if len(L)>1 else []
        for p in L:
            if A and p['fit'] is None and not p['brand'] and not p.get('mall'): d=[ref(q['addr'],p['x'],p['z']) for q in A if not p['addr'] or norm(p['addr'])==norm(q['addr'])]; p['fit']=min((v for v in d if v is not None),default=None); p['lent']=p['fit'] is not None
    def st_(p):      # -1 good, 0 unknown, 1 wrong. Points mapped by hand in OpenStreetMap: 94 of 98 fit their address, Overture 80 %; so they win and are never dropped
        far=p['fit'] is not None and p['fit']>1000
        if p['id'].startswith(('osm','fix')): return 0 if far and not p.get('lent') else -1
        return 1 if far else -1 if p['fit'] is not None and p['fit']<300 else 0
    # duplicates: same name close by, or an unbranded name repeated all over the city; in a mall the entry whose pin already lies there wins
    P.sort(key=lambda p:(p.get('far',0)>110,st_(p),not p['id'].startswith(('osm','fix')),-p['conf']-(.05 if p['prec'] else 0),p['id'])); seen=collections.defaultdict(list); out=[]
    for p in P:
        k=key(p['name']); tw=p.get('mall') and next((q for q in out if q.get('mall')==p['mall'] and min(len(k),len(key(q['name'])))>4 and (key(q['name']).startswith(k) or k.startswith(key(q['name'])))),None)
        if tw: why['duplicate']+=1; continue
        own=st_(p)<0 and not p.get('lent'); far=250 if p['grp'] in('atm','bank','fuel','temple','mosque','gurudwara') or p['brand'] or (own and seen[k] and all(st_(q)<0 and not q.get('lent') for q in seen[k])) else 1e9
        if any((p.get('mall') and p.get('mall')==q.get('mall')) or np.hypot(p['x']-q['x'],p['z']-q['z'])<far and (q['grp']==p['grp'] or np.hypot(p['x']-q['x'],p['z']-q['z'])<120 or far>1e8) for q in seen[k]): why['duplicate']+=1; continue
        if p['id'].startswith('fsq') and p['grp'] in('atm','bank') and any(q['grp'] in('atm','bank') and np.hypot(p['x']-q['x'],p['z']-q['z'])<150 and key(q['name'])[:5]==k[:5] for q in out): why['duplicate']+=1; continue
        if st_(p)>0 and not p.get('lent'): why['address and pin contradict each other']+=1; continue
        if p.get('lent') and p['fit']<300: why['(position from a second record that fits the address)']+=1
        seen[k].append(p); out.append(p)
    bank=[p for p in out if p['grp']=='bank']; bx=np.array([[p['x'],p['z']] for p in bank]).reshape(-1,2)
    def dupatm(p):
        if p['grp']!='atm': return False
        d=np.hypot(bx[:,0]-p['x'],bx[:,1]-p['z']); return any(norm(bank[i]['name'])[:6]==norm(p['name'])[:6] for i in np.flatnonzero(d<40))
    for p in out: p.pop('fit',None); p.pop('lent',None)
    m=[p for p in out if not dupatm(p)]; why['ATM next to its own bank']+=len(out)-len(m); log('places: kept',len(m),'of',nov,'Overture +',len(R)-nov,'Foursquare + OSM;',sum(p['id'].startswith('fsq') for p in m),'new from Foursquare; dropped',dict(why.most_common())); return m
# ---------------------------------------------------------------- walls
BIG={'school':900,'hospital':500,'mall':3000,'factory':900,'hotel':500,'temple':250,'mosque':250,'gurudwara':300,'cinema':1200,'govt':500,'church':250,'bus':600}
SHOW={'auto':6,'furniture':6,'bank':6,'hospital':6,'school':6,'hotel':6,'mall':12,'cinema':9,'factory':6,'govt':6,'temple':5,'mosque':5,'gurudwara':5,'electronics':5,'textile':5}; UP={'office','gym','school','medical','salon','hotel','bank'}
FILL={'bank':(16,450),'auto':(16,900),'furniture':(14,700),'textile':(12,500),'electronics':(10,300),'gym':(14,500)}   # showrooms: longest front, biggest building they are believed to fill alone
UNIT=3.5   # typical shop unit where a wall is shared (estimate)
def assign(P,g,W,floors,kind,RD,infill,mallb,noshop,signs=(),own_wd={},log=print):
    """adds b (index in g), e, t0, t1, floor, wd, dp, dsrc, mv. mallb: mall name -> building. noshop: buildings that take no shops except their own mall's"""
    import city_geom as cg
    s,own,L,road,fv=W['s'],W['own'],W['L'],W['road'],W['fv']; xy=W['xy']; nx=cg.nextv(s); area=shapely.area(g); V=len(xy); fr=np.zeros(V,bool); fr[fv]=True; use=((road>=0)|(fr&(road[fv][own]<0)&~W['party']))&(L>=2.4)&~np.isin(kind[own],(13,14))&(area[own]>=14)&~noshop[own]
    ok=np.flatnonzero(use); seg=shapely.linestrings(np.stack((xy[ok],xy[nx[ok]]),1)); T=STRtree(seg); TB=STRtree(g); rank=np.where(road>=0,RD.rank[np.maximum(road,0)],0); occ={}
    N=lambda w:max(1,int(round(L[w]/UNIT)) if L[w]>=5.2 else 1)
    slots=lambda w,f:occ.setdefault((w,f),np.zeros(N(w),bool))
    for x,z in signs:       # the owner's own boards keep their place
        i=T.nearest(shapely.Point(x,z)); w=ok[i]; t=np.clip(((x,z)-xy[w])@((xy[nx[w]]-xy[w])/L[w]),0,L[w]); slots(w,0)[min(N(w)-1,int(t/L[w]*N(w)))]=True
    order=sorted(range(len(P)),key=lambda i:(P[i]['grp'] not in BIG or bool(P[i].get('mall')),-P[i]['conf'],P[i]['id']))
    for i in order:
        p=P[i]; p.update(b=-1,e=-1,t0=0.,t1=0.,floor=0,wd=0.,dp=0.,dsrc='',mv=0.); grp=p['grp']; m=p.get('mall'); mb=mallb.get(m,-1) if m else mallb.get(p['name'],-1)
        if grp in('park','landmark','station','fuel') and mb<0 and not re.search(r'museum|complex',p['name'],re.I): continue
        x,z=p['x'],p['z']; pt=shapely.Point(x,z); want=own_wd.get(p['id'],(0,0))[0] or SHOW.get(grp,3.6)
        if mb>=0:
            w0=np.arange(s[mb],s[mb+1]); v=w0[~W['party'][w0]&(L[w0]>=2.4)]
            if not len(v): continue
            f0=fv[mb]; cost=np.hypot(*(W['mid'][v]-W['mid'][f0]).T)*.25-(W['n'][v]@W['n'][f0])*8; ff=p.get('mf'); fl=[min(ff,int(floors[mb])-1)] if ff is not None else [0]; fl+=[f for f in range(int(min(floors[mb],4))) if f not in fl]
        else:
            R=60 if grp in BIG else 45; c=T.query(pt.buffer(R),predicate='intersects')
            if not len(c): continue
            d=shapely.distance(seg[c],pt); o=np.argsort(d)[:50]; c,d=c[o],d[o]; v=ok[c]; b=own[v]; cost=d.copy(); ins=set(TB.query(pt,predicate='intersects').tolist()); cost-=np.array([14 if q in ins else 0 for q in b]); cost+=np.where(road[v]<0,3 if grp in BIG else 9,0)
            if grp in BIG: cost+=np.clip(-9*np.log2(np.maximum(area[b],20)/BIG[grp]),-9,22)-np.minimum(L[v],15)*.25
            else: cost-=3.2*np.clip(rank[v]-2,0,3); cost+=np.where(kind[b]==4,3,0)
            fl=None
        best=None
        for q in np.argsort(cost,kind='stable'):
            w=v[q]; n=N(w); sw=L[w]/n; A=xy[w]; D=(xy[nx[w]]-A)/L[w]; t=np.clip((np.array([x,z])-A)@D,0,L[w]) if mb<0 else L[w]/2
            for r,f in enumerate(fl if fl is not None else range(int(min(floors[own[w]],4)))):
                pc=cost[q]+(r*60 if fl is not None else f*(3 if grp in UP else 9))
                if best and pc>=best[0]:
                    if fl is None: break
                    continue
                u=slots(w,f); free=np.flatnonzero(~u)
                if not len(free): continue
                j=free[np.argmin(abs((free+.5)*sw-t))]; pc+=min(abs((j+.5)*sw-t),12)*.25
                if best is None or pc<best[0]: best=(pc,w,f,int(j),n,sw,t)
            if best and fl is None and cost[q]>best[0]: break
        if best is None: continue
        _,w,f,j,n,sw,t=best; u=occ[(w,f)]; lo=hi=j
        if grp in BIG and grp!='mall' and mb<0 and f==0 and not u.any(): lo,hi=0,n-1
        else:
            while (hi-lo+2)*sw<=want+.7:
                a,b_=lo>0 and not u[lo-1],hi+1<n and not u[hi+1]
                if b_ and (not a or t>=(lo+hi+1)/2*sw): hi+=1
                elif a: lo-=1
                else: break
        u[lo:hi+1]=True; p.update(b=int(own[w]),e=int(w-s[own[w]]),t0=lo*sw,t1=(hi+1)*sw,floor=int(f),_w=int(w))
    # real sizes
    A=[p for p in P if p['b']>=0]; cnt=collections.Counter(p['b'] for p in A); w=np.array([p['_w'] for p in A])
    for p in A:
        k,b=p['_w'],p['b']; l=L[k]; lone=cnt[b]==1 and p['floor']==0; m=FILL.get(p['grp']); whole=lone and not infill[b] and (p['grp'] in BIG or l<=5.2 or (m and l<=m[0] and area[b]<=m[1]))
        if whole: p['t0'],p['t1']=0.,float(l)
        p['dsrc']='footprint' if whole else 'row'
        if own_wd.get(p['id'],(0,0))[0]: q=(p['t0']+p['t1'])/2; h=min(own_wd[p['id']][0],l)/2; q=np.clip(q,h,l-h); p['t0'],p['t1']=q-h,q+h; p['dsrc']='owner'
        p['t0']=round(float(p['t0']),2); p['t1']=min(round(float(p['t1']),2),float(np.floor(l*100)/100)); p['wd']=round(p['t1']-p['t0'],2)
    if A:
        d=(xy[nx[w]]-xy[w])/L[w][:,None]; t=np.array([(p['t0']+p['t1'])/2 for p in A]); c=xy[w]+d*t[:,None]; nn=W['n'][w]; ln=shapely.intersection(shapely.linestrings(np.stack((c-nn*.02,c-nn*160),1)),g[own[w]]); q=shapely.get_parts(ln,return_index=True); dist=shapely.distance(q[0],shapely.points(c[q[1]])); lg=shapely.length(q[0]); dep=np.zeros(len(A)); near=dist<.1; np.maximum.at(dep,q[1][near],lg[near])
        for p,D,cc,n_ in zip(A,dep,c,nn):
            D=float(max(D,1.5)); own_=own_wd.get(p['id'],(0,0))[1]; p['dp']=round(float(own_ or (D if p['dsrc']=='footprint' else min(D,max(4.5,2.4*p['wd'])))),1); q=cc+n_*.6; p['mv']=round(float(np.hypot(p['x']-cc[0],p['z']-cc[1])),1); p['x'],p['z']=float(q[0]),float(q[1])
    log('places: on a wall',len(A),'of',len(P),'| upper floors',sum(p['floor']>0 for p in A),'| size from',dict(collections.Counter(p['dsrc'] for p in A)),'| moved m 50/90%',np.quantile([p['mv'] for p in A],[.5,.9]).round(1).tolist(),'| groups',dict(collections.Counter(p['grp'] for p in P).most_common())); return P
