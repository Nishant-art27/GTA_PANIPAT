// What the shops of the market rows sell, and what their boards say. No three.js here, runs in the shops worker.
// RULE: a board of a shop whose name we do not know carries the trade and nothing else ("Karyana Store", "Mobile Repairing"), never a made-up name.
// Which trade stands where is an ESTIMATE: half of them copy the trade of a real, named shop close by, so a cloth bazaar stays a cloth bazaar; the rest follow the usual mix of a north Indian market.
import { TRADES, PAL, rng, weighted } from './shops-data.js';
// trade: [weight in the usual mix, [title, line below], ...]
export const ROW = {
  kirana: [10, ['General Store', 'Grocery • Cold Drinks • Daily Needs'], ['Karyana Store', 'आटा • दाल • चावल • मसाले'], ['Kirana Store', 'Wholesale & Retail'], ['Provision Store', 'Dry Fruits • Spices • Pulses'], ['किराना स्टोर', 'General & Provision Store'], ['जनरल स्टोर', 'बिस्कुट • नमकीन • कोल्ड ड्रिंक'], ['आटा चक्की', 'गेहूं • बेसन • मसाले'], ['Departmental Store', 'Everything For Daily Use'], ['परचून की दुकान', 'दाल • चावल • मसाले'], ['Dry Fruits & Spices', 'ड्राई फ्रूट • मसाले']],
  gur: [0, ['गुड़ शक्कर', 'गुड़ • शक्कर • खांड'], ['Gur Merchant', 'Gur • Shakkar • Khand'], ['गुड़ की दुकान', 'थोक व परचून'], ['Gur & Khand', 'Wholesale & Retail'], ['गुड़ व घी', 'देसी घी • गुड़ • शक्कर'], ['Shakkar & Khand', 'शक्कर • खांड • बूरा'], ['गुड़ व बूरा', 'थोक विक्रेता'], ['Desi Gur', 'देसी गुड़ • तिल • मूंगफली'], ['शक्कर व खांड', 'थोक व परचून'], ['Gur Traders', 'गुड़ के थोक व्यापारी']],
  medical: [4, ['Medical Store', 'Chemist & Druggist'], ['Medical Hall', 'अंग्रेजी व आयुर्वेदिक दवाइयाँ'], ['Chemist & Druggist', 'Medicines • Surgicals • Baby Food'], ['मेडिकल स्टोर', 'अंग्रेजी व आयुर्वेदिक दवाइयाँ'], ['Pharmacy', 'Medicines & Health Care'], ['दवाइयाँ', 'Chemist & Druggist']],
  mobile: [6, ['Mobile Shop', 'Recharge • Repairing • Accessories'], ['Mobile Repairing', 'सभी मोबाइल ठीक किये जाते हैं'], ['Mobile & Accessories', 'Covers • Chargers • Tempered Glass'], ['मोबाइल रिपेयरिंग', 'Software & Hardware'], ['Mobile Store', 'New & Second Hand Mobiles'], ['मोबाइल की दुकान', 'नये व पुराने मोबाइल'], ['Mobile Covers', 'Covers & Tempered Glass']],
  clothes: [6, ['Readymade Garments', 'Gents • Ladies • Kids'], ['Cloth House', 'Suiting • Shirting • Dress Material'], ['रेडीमेड गारमेंट्स', 'पैंट • शर्ट • जींस'], ['Garments', 'Wholesale & Retail'], ['Winter Wear', 'Jackets • Sweaters • Shawls'], ['Jeans & Shirts', 'Gents Wear'], ['Hosiery', 'Vests • Socks • Thermals'], ['रेडीमेड कपड़े', 'थोक व परचून'], ['Party Wear', 'Suits • Blazers • Kurta Pajama'], ['Kurta Pajama', 'Sherwani • Jodhpuri • Safa'], ['Lower & T-Shirts', 'Track Suits • Nightwear'], ['Men’s Wear', 'Shirts • Trousers • Jeans']],
  ladies: [3, ['Suits & Sarees', 'Bridal Lehnga • Fancy Suits'], ['Ladies Suits', 'लेडीज सूट • साड़ी • लहंगा'], ['साड़ी सेंटर', 'सूट • साड़ी • लहंगा'], ['Boutique', 'Designer Suits & Stitching'], ['Matching Centre', 'Dupatta • Lace • Falls'], ['Fancy Suits', 'Kurti • Plazo • Dupatta'], ['लहंगा चुन्नी', 'शादी का सामान'], ['Bridal Lehnga', 'Sale & On Rent'], ['Shawls & Stoles', 'शॉल • स्टोल • स्वेटर'], ['Kurti House', 'Kurtis • Leggings • Tops'], ['लेडीज सूट', 'कढ़ाई वाले सूट']],
  kids: [1, ['Kids Wear', 'Baby Suits • Frocks'], ['बच्चों के कपड़े', 'Kids Garments']],
  uniform: [1, ['School Uniforms', 'Dress • Shoes • Ties • Belts'], ['School Dress', 'सभी स्कूलों की ड्रेस']],
  tailor: [4, ['Ladies Tailor', 'Suit • Blouse • Lehnga'], ['Gents Tailor', 'Pant • Shirt • Coat'], ['लेडीज टेलर', 'सूट • ब्लाउज • फॉल पीको'], ['Tailors', 'Fitting & Alteration']],
  fabric: [3, ['Cloth Merchant', 'Suiting & Shirting'], ['कपड़े की दुकान', 'थोक व परचून'], ['Fabrics', 'Cotton • Rayon • Velvet'], ['Suiting Shirting', 'Terrycot • Linen • Khadi'], ['Dress Material', 'Unstitched Suits'], ['सूटिंग शर्टिंग', 'थान का कपड़ा'], ['थान व कट पीस', 'सूती • रेयॉन • मखमल'], ['Cut Piece Centre', 'कट पीस • सूट का कपड़ा'], ['Velvet & Satin', 'Cut Pieces & Rolls']],
  textile: [1, ['Textiles', 'Wholesale & Retail'], ['Handloom House', 'Curtains • Sofa Cloth • Durries'], ['हैंडलूम', 'चादर • पर्दे • दरियाँ'], ['Handloom', 'Bed Covers • Durries • Mats'], ['Towels & Napkins', 'Wholesale & Retail'], ['पर्दे व चादर', 'Handloom Items'], ['दरी व खेस', 'सूती दरियाँ • खेस • चादर'], ['Export Surplus', 'Towels • Mats • Cushions'], ['Curtain House', 'पर्दे • सोफा कवर'], ['सूती कपड़ा', 'थोक व परचून'], ['Bath Mats & Rugs', 'Wholesale & Retail'], ['Khes & Durries', 'Handloom Items']],
  bedding: [4, ['Bedsheets & Blankets', 'Wholesale & Retail'], ['Handloom & Furnishing', 'Bedsheets • Curtains • Towels'], ['चादर व कम्बल', 'Handloom Items'], ['Quilts & Comforters', 'रजाई • कम्बल • गद्दे'], ['Blankets', 'कम्बल थोक व परचून'], ['Mink Blankets', 'सिंगल व डबल बेड कम्बल'], ['रजाई गद्दे', 'रजाई • गद्दे • तकिये'], ['Bed Covers', 'Double Bed • Single Bed'], ['कम्बल भण्डार', 'थोक व परचून'], ['Fleece Blankets', 'Wholesale Only']],
  carpet: [1, ['Carpets & Rugs', 'Durries • Door Mats'], ['कालीन व दरियाँ', 'Carpets & Durries']],
  yarn: [1, ['Yarn Traders', 'Cotton • Woollen • Acrylic'], ['Wool Shop', 'Knitting Wool • Needles'], ['धागा', 'सूती व ऊनी धागा']],
  shoes: [3, ['Shoe Shop', 'Gents • Ladies • Kids'], ['Footwear', 'Shoes • Sandals • Chappals'], ['Boot House', 'जूते • चप्पल • सैंडल'], ['जूते चप्पल', 'Footwear'], ['Chappal Store', 'चप्पल • सैंडल • स्लीपर']],
  sweet: [4, ['Sweets', 'Samosa • Jalebi • Namkeen'], ['Sweets & Namkeen', 'देसी घी की मिठाइयाँ'], ['मिठाई की दुकान', 'समोसा • जलेबी • बर्फी'], ['मिष्ठान भण्डार', 'देसी घी की मिठाइयाँ'], ['Sweet House', 'Orders For Marriage & Parties'], ['हलवाई', 'शादी पार्टी के ऑर्डर लिये जाते हैं'], ['Milk Cake & Barfi', 'Peda • Kalakand • Rasgulla'], ['जलेबी व समोसा', 'सुबह की पूरी सब्जी'], ['नमकीन भण्डार', 'भुजिया • मट्ठी • शक्करपारे'], ['Bengali Sweets', 'Rasgulla • Cham Cham • Sandesh'], ['पेठा व गजक', 'पेठा • गजक • रेवड़ी'], ['Desi Ghee Sweets', 'Ladoo • Barfi • Gulab Jamun']],
  dairy: [3, ['Milk Dairy', 'Milk • Curd • Paneer • Ghee'], ['दूध डेयरी', 'दूध • दही • पनीर • घी'], ['Dairy', 'Milk • Paneer • Butter']],
  fastfood: [5, ['Tea Stall', 'चाय • समोसा • ब्रेड पकोड़ा'], ['Fast Food', 'Burger • Momos • Chowmein'], ['Chole Bhature', 'छोले भटूरे • पूरी सब्जी'], ['चाय की दुकान', 'Tea & Snacks'], ['Juice Corner', 'Fresh Juice & Shakes'], ['Snacks Corner', 'Golgappe • Tikki • Chaat'], ['चाट भण्डार', 'गोलगप्पे • टिक्की • भल्ले']],
  dhaba: [1, ['Vaishno Dhaba', 'शुद्ध शाकाहारी भोजन'], ['Dhaba', 'Dal • Paneer • Tandoori Roti'], ['वैष्णो ढाबा', 'शुद्ध शाकाहारी भोजन']],
  bakery: [2, ['Bakery', 'Cakes • Pastries • Rusk'], ['Cake Shop', 'Birthday Cakes To Order'], ['बेकरी', 'केक • पेस्ट्री • बिस्कुट']],
  produce: [3, ['Fruits & Vegetables', 'Fresh Daily'], ['सब्जी व फल', 'ताजी सब्जियाँ व फल'], ['Fruit Shop', 'ताजे फल']],
  hardware: [4, ['Hardware Store', 'Paints • Sanitary • Tools'], ['Hardware & Paints', 'Pipes • Fittings • Locks'], ['हार्डवेयर स्टोर', 'पेंट • पाइप • ताले'], ['Mill Store', 'Belts • Bearings • Tools'], ['Hardware & Sanitary', 'Taps • PVC Pipes • Fittings']],
  paint: [2, ['Paint House', 'Colour • Primer • Putty'], ['Paints & Hardware', 'Wall Putty • Distemper • Enamel'], ['पेंट हाउस', 'रंग • पुट्टी • प्राइमर']],
  electrical: [4, ['Electricals', 'Wires • Switches • Fans'], ['Electric Works', 'Motor Winding • Fan Repair'], ['इलेक्ट्रिक वर्क्स', 'पंखा • मोटर • कूलर रिपेयर'], ['Electric Store', 'LED Lights • Wires • Fittings']],
  electronics: [2, ['Electronics', 'LED TV • Fridge • Washing Machine'], ['TV & Fridge Repair', 'AC • Fridge • Washing Machine'], ['इलेक्ट्रॉनिक्स', 'टीवी • फ्रिज • कूलर'], ['LED TV Repair', 'सभी कम्पनी के टीवी ठीक किये जाते हैं'], ['AC & Fridge', 'Sales • Service • Repair']],
  computer: [1, ['Computers', 'Laptop Repair • CCTV • Printer'], ['Online Centre', 'Forms • PAN Card • Bill Payment'], ['ऑनलाइन सेंटर', 'फॉर्म • पैन कार्ड • बिल भुगतान']],
  lights: [1, ['Light House', 'Fancy Lights & Fans'], ['Fancy Lights', 'LED • Jhoomar • Fans']],
  stationery: [3, ['Book Depot', 'School Books • Copies • Stationery'], ['Stationery Shop', 'Photostat • Lamination • Printout'], ['पुस्तक भण्डार', 'कॉपी • किताब • स्टेशनरी'], ['Photostat', 'Lamination • Online Forms']],
  printing: [2, ['Flex Printing', 'Flex • Visiting Cards • Banners'], ['Printing Press', 'Bill Books • Cards • Pamphlets'], ['शादी कार्ड', 'Wedding Cards & Printing']],
  barber: [4, ['Hair Salon', 'Hair Cut • Shave • Facial'], ['Gents Parlour', 'हेयर कटिंग • शेव • फेशियल'], ['हेयर सैलून', 'Hair Cutting'], ['Hair Dresser', 'Gents Salon']],
  salon: [2, ['Beauty Parlour', 'Bridal Makeup • Facial • Mehndi'], ['ब्यूटी पार्लर', 'दुल्हन मेकअप • मेहंदी'], ['Ladies Parlour', 'Only For Ladies']],
  bangles: [2, ['Bangles & Cosmetics', 'चूड़ियाँ • कॉस्मेटिक'], ['Cosmetics & Gifts', 'Purse • Bangles • Artificial Jewellery'], ['चूड़ी भण्डार', 'चूड़ियाँ • बिंदी • मेहंदी'], ['Cosmetics', 'Make Up • Perfume • Purse']],
  jewellery: [2, ['Jewellers', 'Gold & Silver Ornaments'], ['ज्वैलर्स', 'सोने चाँदी के आभूषण'], ['Gold & Silver', 'Ornaments To Order'], ['सर्राफ', 'सोना चाँदी'], ['Silver Ornaments', 'पायल • बिछिया • चाँदी के सिक्के'], ['Gold Ornaments', 'Hallmark Jewellery'], ['आभूषण भण्डार', 'शादी के गहने']],
  optical: [1, ['Opticals', 'Eye Testing • Spectacles'], ['चश्मे की दुकान', 'नज़र के चश्मे']],
  clinic: [1, ['Clinic', 'Physician'], ['Homoeopathic Clinic', 'होम्योपैथिक दवाइयाँ'], ['Ayurvedic Clinic', 'आयुर्वेदिक उपचार']],
  dental: [1, ['Dental Clinic', 'दाँतों का इलाज'], ['दाँतों का इलाज', 'Dental Care'], ['Dentist', 'Root Canal • Braces • Cleaning']],
  lab: [.6, ['Path Lab', 'Blood Test • ECG • X-Ray'], ['खून की जाँच', 'Blood Test • Sugar • Thyroid']],
  photo: [1, ['Photo Studio', 'Passport Photo • Videography'], ['फोटो स्टूडियो', 'पासपोर्ट फोटो • वीडियो']],
  laundry: [2, ['Dry Cleaners', 'Dry Cleaning • Steam Press'], ['ड्राई क्लीनर्स', 'कपड़े धुलाई व प्रेस']],
  furniture: [2, ['Furniture House', 'Beds • Sofa • Almirah'], ['फर्नीचर', 'बेड • सोफा • अलमारी'], ['Steel Furniture', 'Almirah • Box • Cooler Stand']],
  mattress: [1, ['Mattress House', 'Foam • Coir • Spring'], ['गद्दे', 'रुई व फोम के गद्दे']],
  decor: [1, ['Home Furnishing', 'Curtains • Wallpaper • Blinds'], ['पर्दे', 'Curtains & Sofa Cloth'], ['पर्दे की दुकान', 'पर्दे • सोफा कवर • कुशन'], ['Curtains & Blinds', 'Rods • Tassels • Sofa Cloth']],
  gifts: [1.4, ['Gift Shop', 'Toys • Cards • Soft Toys'], ['Toys & Gifts', 'खिलौने व गिफ्ट'], ['खिलौने', 'Toys & Gift Items']],
  bags: [1, ['Bag House', 'School Bags • Suitcase • Purse'], ['बैग हाउस', 'स्कूल बैग • अटैची • पर्स']],
  watch: [.7, ['Watch House', 'Watches • Clocks • Repair'], ['घड़ीसाज', 'Watch Repair']],
  cycle: [1, ['Cycle Store', 'New Cycles & Spare Parts'], ['Cycle Repair', 'पंक्चर व मरम्मत'], ['साइकिल रिपेयर', 'पंक्चर लगाये जाते हैं']],
  garage: [2, ['Auto Repair', 'Bike & Scooter Service'], ['Motor Garage', 'Denting • Painting • Service'], ['स्कूटर रिपेयर', 'बाइक व स्कूटर सर्विस'], ['Auto Electrician', 'Self • Dynamo • Battery']],
  autoparts: [1, ['Auto Parts', 'Spare Parts • Oil • Accessories'], ['Spare Parts', 'सभी गाड़ियों के पार्ट्स']],
  tyre: [1, ['Tyre Puncture', 'टायर पंक्चर व हवा'], ['Tyre Works', 'New Tyres • Retreading'], ['टायर पंक्चर', 'Tubeless Tyre Repair']],
  battery: [1, ['Battery House', 'Inverter • Battery • Repair'], ['बैटरी इन्वर्टर', 'Sales & Service']],
  property: [1.6, ['Property Dealer', 'Plots • Kothi • Shops'], ['प्रॉपर्टी डीलर', 'प्लॉट • मकान • दुकान'], ['Properties', 'Sale • Purchase • Rent'], ['Property Adviser', 'Plots • Floors • Rent'], ['मकान प्लॉट दुकान', 'खरीदें व बेचें']],
  travel: [1, ['Tour & Travels', 'Taxi • Tickets • Passport'], ['Taxi Service', 'Outstation & Local'], ['टूर एंड ट्रैवल्स', 'टैक्सी व टिकट']],
  courier: [.5, ['Courier', 'Domestic & International Parcels'], ['कूरियर सर्विस', 'Parcel & Cargo']],
  building: [1, ['Building Material', 'Cement • Bajri • Steel'], ['बिल्डिंग मैटेरियल', 'सीमेंट • बजरी • सरिया']],
  sanitary: [1, ['Tiles & Sanitary', 'Tiles • Taps • Wash Basins'], ['सैनिटरी स्टोर', 'टाइल • नल • पाइप']],
  glass: [1, ['Glass House', 'Mirror • Aluminium • Glass'], ['Aluminium & Glass Works', 'Doors • Windows • Partitions']],
  timber: [1, ['Plywood & Timber', 'Ply • Sunmica • Laminates'], ['Timber Store', 'लकड़ी • प्लाई • सनमाइका']],
  steel: [1.4, ['Welding Works', 'Grill • Gate • Shutter'], ['वेल्डिंग वर्क्स', 'गेट • ग्रिल • शटर'], ['Steel Fabricators', 'Railing • Gate • Shed']],
  shop: [4, ['Utensil Store', 'Steel • Brass • Copper'], ['बर्तन भण्डार', 'स्टील व पीतल के बर्तन'], ['Crockery House', 'Dinner Sets & Gift Items'], ['Plastic House', 'Buckets • Containers • Chairs'], ['पूजा सामग्री', 'अगरबत्ती • दीपक • हवन सामग्री'], ['Pooja Samagri', 'अगरबत्ती • दीपक • हवन सामग्री'], ['Steel Utensils', 'Thali • Bhagona • Cooker'], ['पैकिंग सामान', 'डिस्पोजल • पॉलिथीन • डिब्बे']],
  agri: [.6, ['खाद बीज भण्डार', 'Seeds • Fertilizers • Pesticides'], ['Khad Beej Bhandar', 'खाद • बीज • कीटनाशक']],
  water: [.6, ['RO Water Supplier', '20 Litre Water Cans'], ['आर.ओ. वाटर', 'ठंडा व शुद्ध पानी']],
  meat: [.7, ['Chicken Shop', 'Fresh Chicken • Eggs'], ['चिकन शॉप', 'ताजा चिकन • अंडे']],
  restaurant: [1, ['Restaurant', 'Veg & Non Veg'], ['Family Restaurant', 'Pure Veg'], ['रेस्टोरेंट', 'शुद्ध शाकाहारी'], ['Veg Restaurant', 'Thali • Dosa • Chowmein']],
  tent: [.8, ['Tent House', 'Chairs • Crockery • Lights On Hire'], ['टेंट हाउस', 'कुर्सी • टेंट • बर्तन किराये पर']],
};
/** trades of whole bazaars need more boards than their share in the usual mix */
const NEED = { gur: 5, sweet: 7, textile: 6, bedding: 6, fabric: 5, clothes: 8, ladies: 6, jewellery: 4, decor: 2 }, need = k => Math.max(1.5, NEED[k] ?? ROW[k][0]);
const KEYS = Object.keys(ROW), MIX = Object.fromEntries(KEYS.map(k => [k, ROW[k][0]]));
/** The boards. Shops of a row share them: `max` pictures for the whole city, none twice in one street. */
export class Boards {
  constructor(first, max) {
    this.first = first; this.of = {}; this.list = []; const sum = KEYS.reduce((a, k) => a + need(k), 0);
    for (const k of KEYS) { const v = ROW[k].slice(1), n = Math.max(2, Math.floor(max * need(k) / sum)); this.of[k] = []; for (let i = 0; i < n && this.list.length < max; i++) { const d = this.make(k, v[i % v.length], i); d.index = first + this.list.length; this.list.push(d); this.of[k].push(d); } if (!this.of[k].length) this.of[k].push(this.list[this.list.length - 1]); }
  }
  make(trade, [title, line], i) {
    const T = TRADES[trade], r = rng(Math.imul(trade.length * 131 + trade.charCodeAt(0) * 7 + trade.charCodeAt(1), 2654435761) ^ Math.imul(i + 1, 0x9e3779b1)); let type = weighted(T.sign, r()); if (type === 'l') type = 'g'; if (type === 'a' && r() < .5) type = 'f';
    const w = [2.8, 3.3, 4][i % 3], h = [.86, .8, .84][i % 3]; return { trade, type, w, h, pal: PAL[T.pal[Math.floor(r() * T.pal.length)]], name: { title, rest: line && r() < .86 ? [line] : [] }, seed: r() * 4e9 >>> 0, age: .12 + r() * r() * 1.05, tall: { w: .72, h: 1.2 } };
  }
}
/** what else is sold where such shops stand side by side (an estimate) */
const WITH = { clothes: ['kids', 'ladies', 'shoes', 'bags', 'tailor', 'uniform'], ladies: ['bangles', 'ladies', 'tailor', 'jewellery', 'shoes'], fabric: ['tailor', 'textile', 'fabric'], textile: ['bedding', 'decor', 'yarn', 'carpet'], bedding: ['textile', 'decor', 'mattress', 'carpet'], sweet: ['dairy', 'fastfood', 'kirana', 'sweet'], gur: ['kirana', 'shop', 'gur'], kirana: ['kirana', 'shop', 'agri'], jewellery: ['jewellery', 'bangles', 'watch'] };
const UP = ['tailor', 'tailor', 'ladies', 'salon', 'salon', 'computer', 'clinic', 'printing', 'travel', 'property', 'photo', 'dental', 'lab', 'bedding', 'clothes'], from = (B, r, k, used, said) => { const L = B.of[k] ?? B.of.shop, o = Math.floor(r() * L.length); let best = L[o], least = 9; for (let t = 0; t < L.length && least; t++) { const d = L[(o + t) % L.length], bad = (used.has(d.index) ? 1 : 0) + (said.has(d.name.title) ? 2 : 0); if (bad < least) { least = bad; best = d; } } return best; };
/** the board on an upper floor: a tailor, a parlour, a clinic, or more of what the bazaar sells */
export const upstairs = (B, r, used, said, own) => from(B, r, own && r() < .6 ? own[Math.floor(r() * own.length)] : UP[Math.floor(r() * UP.length)], used, said);
/** Chooses trade and board for the next shop. near = trades of real shops around, last = trade next door, used = boards already seen in this street, said = texts next door, own = what this bazaar is known for */
export function choose(B, r, near, last, used, said, own) {
  let k = null; if (own) { const q = r(), o = own[Math.floor(r() * own.length)]; k = q < .66 ? o : q < .86 ? WITH[o]?.[Math.floor(r() * WITH[o].length)] ?? o : null; if (k) return from(B, r, k, used, said); }
  for (let t = 0; t < 3 && (!k || k === last && r() < .75); t++) k = near.length > 3 && r() < .52 ? near[Math.floor(r() * near.length)] : weighted(MIX, r());
  return from(B, r, k, used, said);
}
/** trades of named shops that also make sense for an unnamed one */
export const rowTrade = t => t in ROW ? t : ({ mens: 'clothes', brandwear: 'clothes', supermarket: 'kirana', icecream: 'fastfood', cafe: 'fastfood', toys: 'gifts', pets: 'shop', sports: 'gifts', solar: 'battery', carwash: 'garage', transport: 'courier', music: 'electronics', finance: 'property', insurance: 'property' })[t] ?? null;
