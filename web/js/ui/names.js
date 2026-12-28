// What things are called: roads, colonies, shop groups. Pure functions, no DOM, used by the HUD, both maps, search and navigation.

/** grp -> [label, colour family, importance on the map 0..9, extra words people type] */
export const GROUPS = {
  station: ['Railway station', 'move', 9, 'railway train rail junction'], bus: ['Bus stand', 'move', 9, 'bus stop adda depot roadways'], mall: ['Mall', 'buy', 9, 'shopping mall'], hospital: ['Hospital', 'care', 7, 'clinic doctor nursing home aspatal dentist lab'],
  landmark: ['Landmark', 'see', 8, 'monument historic tomb'], cinema: ['Cinema', 'see', 7, 'movie film theatre pvr'], temple: ['Mandir', 'pray', 6, 'temple hindu devi shiv'], mosque: ['Masjid', 'pray', 6, 'mosque dargah'], gurudwara: ['Gurudwara', 'pray', 6, 'gurdwara sikh'], church: ['Church', 'pray', 6, 'christian'],
  fuel: ['Petrol pump', 'move', 7, 'petrol diesel cng gas filling station pump tel'], govt: ['Govt office', 'work', 6, 'police thana court post office sarkari municipal'], park: ['Park', 'see', 6, 'garden ground'], school: ['School or college', 'learn', 5, 'college academy tuition coaching institute padhai'],
  hotel: ['Hotel', 'eat', 5, 'lodge guest house oyo banquet'], bank: ['Bank', 'money', 5, 'finance loan'], atm: ['ATM', 'money', 4, 'cash paisa'], food: ['Food', 'eat', 4, 'restaurant dhaba khana cafe pizza chai fast food juice coffee tea bhojnalaya'], sweet: ['Sweets and bakery', 'eat', 4, 'mithai mishthan halwai bakery cake ice cream dairy'],
  medical: ['Chemist', 'care', 4, 'medical store pharmacy dawai medicine'], kirana: ['Kirana store', 'buy', 3, 'grocery general store ration supermarket mart'], clothes: ['Clothes', 'buy', 3, 'kapde garments fashion boutique saree'], mobile: ['Mobile shop', 'buy', 3, 'phone recharge'],
  jewellery: ['Jewellery', 'buy', 3, 'jeweller sona gold sunar'], electronics: ['Electronics', 'buy', 3, 'tv fridge ac computer laptop'], shoes: ['Shoes', 'buy', 3, 'footwear joote chappal'], salon: ['Salon', 'care', 2, 'parlour barber nai beauty spa'], gym: ['Gym', 'care', 3, 'fitness'],
  furniture: ['Furniture', 'buy', 2, 'sofa bed almirah home decor'], textile: ['Textile', 'work', 2, 'handloom carpet blanket bedsheet fabric curtain'], stationery: ['Books and stationery', 'learn', 2, 'kitab book copy print'], hardware: ['Hardware', 'work', 2, 'paint sanitary tools cement'],
  auto: ['Auto and repair', 'move', 2, 'mechanic bike car garage tyre service showroom'], factory: ['Factory', 'work', 2, 'mill industry manufacturer godown'], office: ['Office', 'work', 1, 'services agency consultant'], shop: ['Shop', 'buy', 1, 'dukaan store'],
};
/** family -> [colour on the day map, on the night map] */
export const FAMILY = { move: ['#1f63b5', '#5b9ff0'], buy: ['#6a3fb0', '#a582ea'], care: ['#c62f3d', '#f0727d'], see: ['#1d7f52', '#4fbd8a'], pray: ['#a8500f', '#e8974f'], learn: ['#7a5a12', '#cfa84a'], eat: ['#c4520a', '#f59b57'], money: ['#0f7580', '#4fbcc7'], work: ['#4d5966', '#98a5b3'] };
export const GRP_LIST = Object.keys(GROUPS);
export const groupOf = g => GROUPS[g] || GROUPS.shop;
/** "Kirana store"; the generic group falls back to the open data's own category word */
export const kindLabel = p => (!p.grp || p.grp === 'shop') && p.cat && !/^(shopping|shop|other|point_of_interest)$/.test(p.cat) ? sentence(p.cat.replace(/^b2b_/, '').replace(/_/g, ' ')) : groupOf(p.grp)[0];
const sentence = s => s.charAt(0).toUpperCase() + s.slice(1);

/** Open data writes names in every style: "rajiv colony", "Ashok Vihar, panipat". Tidy the capitals and drop the city's own name at the end; the words stay as they are. */
export function tidy(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim(); const t = s.replace(/\s*,\s*panipat\s*$/i, '').replace(/(road|marg)\s+panipat$/i, '$1'); if (t) s = t;
  return s.replace(/(^|[\s\-(,/])([a-z])(?=[a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(And|Of|Ka|Ki|Ke|To|The)\b(?!$)/g, (m, w, i) => i ? m.toLowerCase() : m).replace(/\bTdi\b/g, 'TDI').replace(/\bHsvp\b/g, 'HSVP').replace(/\bNfl\b/g, 'NFL').replace(/\bGt\b/g, 'GT');
}
/** "NH44" -> {code:'NH', num:'44', text:'NH 44'} */
export function shield(ref) { const m = /^\s*(NH|SH|NE|MDR|ODR)[\s-]*([0-9]+[A-Z]*)/i.exec(String(ref || '').split(';')[0]); return m ? { code: m[1].toUpperCase(), num: m[2].toUpperCase(), text: m[1].toUpperCase() + ' ' + m[2].toUpperCase() } : null; }
/** Milestones along Indian roads: yellow cap = national highway, green = state highway, black and white = city roads, orange = village road */
export const capOf = e => { const s = shield(e?.ref); if (s) return s.code === 'SH' ? 'sh' : s.code === 'NH' || s.code === 'NE' ? 'nh' : 'city'; const c = e?.cls || ''; return /^(motorway|trunk)/.test(c) ? 'nh' : /^primary/.test(c) ? 'sh' : c === 'track' ? 'village' : 'city'; };
export const MAJOR = /^(motorway|trunk|primary|secondary|tertiary)/;
/** What to call a road that has no name in the open data */
export function roadKind(e) {
  if (!e) return 'Off the road'; const c = e.cls || '', w = e.w || 4;
  if (/_link$/.test(c)) return e.elev ? 'Flyover ramp' : 'Slip road'; if (/^(motorway|trunk)/.test(c)) return 'Highway'; if (/^(primary|secondary|tertiary)/.test(c)) return 'Main road';
  if (c === 'service') return 'Service road'; if (c === 'track') return 'Kachcha rasta'; if (/^(footway|path|steps|pedestrian|cycleway)$/.test(c)) return 'Footpath'; if (c === 'construction') return 'Road being built';
  return c === 'unclassified' || w >= 6.5 ? 'Road' : 'Gali';
}
/** {name, shield, kind, full} for an edge of roads.json. name is '' when the data has none. */
export function roadInfo(e) { const s = shield(e?.ref), name = tidy(e?.name); return { name, shield: s, cap: capOf(e), kind: roadKind(e), full: name || s?.text || roadKind(e), up: !!(e && (e.elev || (e.bridge && MAJOR.test(e.cls)))) }; }

/** Which colony is this? Smallest polygon that contains the point, else the nearest named place point, else the city. */
export class Areas {
  constructor(list) {
    this.polys = []; this.points = []; const skip = /^(temple|industrial area)$/i;
    for (const a of list || []) {
      if (!a?.name) continue; const name = tidy(a.name);
      if (Array.isArray(a.poly) && a.poly.length >= 6) {
        const p = a.poly; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, A = 0, cx = 0, cz = 0;
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); const f = p[j] * p[i + 1] - p[i] * p[j + 1]; A += f; cx += (p[j] + p[i]) * f; cz += (p[j + 1] + p[i + 1]) * f; }
        const area = Math.abs(A / 2) || 1; cx = A ? cx / (3 * A) : (x0 + x1) / 2; cz = A ? cz / (3 * A) : (z0 + z1) / 2; const o = { name, kind: a.kind || '', poly: p, x0, z0, x1, z1, area, x: cx, z: cz, minor: skip.test(name) };
        if (!inside(p, cx, cz)) { o.x = (x0 + x1) / 2; o.z = (z0 + z1) / 2; } this.polys.push(o);
      } else if (Number.isFinite(a.x) && Number.isFinite(a.z)) this.points.push({ name, kind: a.kind || '', x: a.x, z: a.z, area: 0 });
    }
    this.polys.sort((a, b) => a.area - b.area); this.all = [...this.polys, ...this.points];
  }
  poly(x, z) { let weak = null; for (const a of this.polys) if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1 && inside(a.poly, x, z)) { if (!a.minor) return a; weak ??= a; } return weak; }
  /** -> {name, exact}. exact = false: no outline in the data, the name of the closest village or colony */
  at(x, z) {
    const a = this.poly(x, z); if (a) return { name: a.name, exact: true, area: a }; let best = null, bd = 1300; for (const p of this.points) { if (p.kind === 'city' || p.kind === 'town') continue; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    let near = null, nd = Math.min(bd, 260); for (const p of this.polys) { if (p.minor || p.kind === 'park') continue; const dx = Math.max(p.x0 - x, 0, x - p.x1), dz = Math.max(p.z0 - z, 0, z - p.z1); if (Math.hypot(dx, dz) >= nd) continue; const d = edgeDist(p.poly, x, z); if (d < nd) { nd = d; near = p; } }
    return { name: (near || best)?.name || 'Panipat', exact: false, area: near || best };
  }
}
export function inside(p, x, z) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; }
function edgeDist(p, x, z) { let b = 1e9; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], t = Math.max(0, Math.min(1, ((x - p[j]) * dx + (z - p[j + 1]) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(p[j] + dx * t - x, p[j + 1] + dz * t - z)); } return b; }

export const dist = m => m < 950 ? `${m < 100 ? Math.max(5, Math.round(m / 5) * 5) : Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`;
export const mins = s => s < 50 ? 'under 1 min' : s < 3570 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`;
export const compass = h => ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'][((Math.round(h / (Math.PI / 4)) % 8) + 8) % 8];
