// Which jobs there are, what they pay and how long one has. Real places and real streets only; no browser in here, so pipeline/check_jobs.mjs asks the same code at 300 places.
// ESTIMATES, not data: all prices (what such a trip costs in a town like Panipat), the opening hours (world/shops-hours.js), and that somebody lives in a house where no shop is mapped.
import { tradeOf, hash, rng } from '../world/shops-data.js';
import { hours, shutAt } from '../world/shops-hours.js';
import { locate, speedOf } from '../ui/route.js';
const { min, max, hypot, floor, round, abs, atan2 } = Math, to5 = v => 5 * round(v / 5), to10 = v => 10 * round(v / 10);

// ---- when is a place open? The same draw as in world/shops-layout.js record(), so the shutters on the street and the list in the phone agree
const LATE = { medical: .1, atm: 0, dhaba: .05, restaurant: .08, hotel: 0, hospital: 0, fuel: 0, sweet: .1, temple: .05, bank: .75, school: .8, coaching: .5, office: .7, govt: .9, factory: .6, property: .6, playschool: .9 };
export function shopHours(p) { const trade = tradeOf(p), k = hash(p.id), r = rng(k), late = !(r() < (LATE[trade] ?? .24)), day = !(r() < (/fuel|atm|bank|medical|hospital|hotel/.test(trade) ? 0 : .07)); return { trade, day, ...hours(trade, day && late, k) }; }
export const isOpen = (p, h) => { const q = shopHours(p); return q.day && shutAt(h, q.c, q.k) < 0.5; };

// ---- which places can be a part of a job
const CLEAN = /^[\x20-\x7e]{3,36}$/, latin = p => CLEAN.test(p.name), sure = p => p.conf >= 0.6 && p.b >= 0 && !(p.floor > 0) && !p.hidden;
const EAT = /^(restaurant|indian_restaurant|fast_food_restaurant|cafe|pizza_restaurant|diner|chicken_restaurant|burger_restaurant|italian_restaurant|bakery|dessert_shop|candy_store|ice_cream_shop)$/, NOTFOOD = /chowk|colony|market|tent|cater|enterprise|industr|\bpvt|\bltd|\bbar\b|hookah|school|studio|decor|hostel|trader|agenc|foundation/i;
const SHOPS = /store|telecom|communicat|medic|pharma|chemist|electr|garment|fashion|collection|emporium|boutique|saree|hardware|sanitary|paint|book|stationer|computer|gym|mobile|optical|footwear/i, PERSON = /\bdr\b|doctor|\bca\b|advocate| - |loan|insurance/i; // a parcel goes to a shop, never to a person by name
const KNOWN = /hospital|hotel|mandir|temple|gurudwara|gurdwara|station|stand|chowk|mall|mart|cinema|museum|tomb|lodi|dham|dharamshala|gate/i, HALL = /banquet|garden|marriage|palace|vatika|lawn/i, NOTHALL = /ply|zari|store|school|colony|oyo|hotel|furn|cloth|studio/i;
const WARE = [['food', /^(Fast Food|Tea Stall|Sweets|Bakery)$/], ['milk', /^Dairy$/], ['ration', /^(General Store|Fruits & Vegetables)$/], ['med', /^Medical Store$/]], NOTMILL = /securit|cooler|hsiidc|\bgroup\b|agenc|engineer|belt|machin|estate|plaza|market/i;
/** sorts all places into what they are good for */
export function kindsOf(places) {
  const K = { near: [], eat: [], sweet: [], shop: [], goal: [], mill: [], cloth: [], hall: [], temple: [], mobile: [] };
  for (const p of places) {
    if (p.est) { const w = WARE.find(w => w[1].test(p.name)); if (w && p.b >= 0 && !(p.floor > 0)) { K.near.push({ ...p, ware: w[0], name: p.name + ', ' + (p.addr || '').replace(/ market$/, '') }); if (w[0] === 'food' && /sweet/i.test(p.name)) K.near[K.near.length - 1].ware = 'sweet'; } else if (p.name === 'Mobile Shop') K.mobile.push({ ...p, name: 'Mobile Shop, ' + (p.addr || '').replace(/ market$/, '') }); continue; } // the shops of the Vikas Nagar market: there is a row of them, which is which is estimated (pipeline/city_market.py), and so they stand on the street
    if (!sure(p) || !latin(p)) { if (p.grp === 'landmark' && p.conf >= 0.8 && latin(p)) K.goal.push(p); continue; }
    if ((p.grp === 'food' || p.grp === 'sweet') && EAT.test(p.cat) && !NOTFOOD.test(p.name)) { K.eat.push(p); if (p.grp === 'sweet' && /sweet|mithai|misht|halwai|bikaner/i.test(p.name)) K.sweet.push(p); }
    if (/^(mobile|electronics|clothes|medical|salon|hardware|stationery|office|jewellery|gym)$/.test(p.grp) && p.conf >= 0.7 && SHOPS.test(p.name) && !PERSON.test(p.name)) K.shop.push(p); if (/^(station|bus|mall|cinema|hospital|hotel|gurudwara|temple|landmark)$/.test(p.grp) && p.conf >= 0.75 && KNOWN.test(p.name) && !PERSON.test(p.name)) K.goal.push(p);
    if ((p.grp === 'factory' || p.grp === 'textile') && /textile_manufacturer|^manufacturer|industrial_company|commercial_industrial/.test(p.cat)) { if (!NOTMILL.test(p.name)) K.mill.push(p); } else if (p.grp === 'textile' && !/overseas|export|mill|spinn/i.test(p.name)) K.cloth.push(p);
    if (HALL.test(p.name) && !NOTHALL.test(p.name)) K.hall.push(p); if (p.grp === 'temple' && /mandir|temple|dham/i.test(p.name) && p.cat === 'hindu_place_of_worship') K.temple.push(p); if (p.grp === 'mobile' && /store|shopping|repair/.test(p.cat)) K.mobile.push(p);
  } return K;
}
/** the two old cloth markets: the middle of Pachranga Bazaar and the handloom market at Amar Bhawan Chowk (data/work/board/GAME_places.md) */
const MARKET = [[107, -167, 330], [414, 162, 260]];

// ---- pay and time
/** kind -> [rupees for the start, rupees a kilometre, least, rounding]. What an auto really takes in a small North Indian city, what a delivery boy gets for a trip, what a small tempo costs across the town */
const FARE = { food: [34, 9, 40, to5], erick: [18, 9, 20, to5], auto: [28, 12, 40, to5], goods: [260, 38, 320, to10], sweets: [170, 22, 220, to10], dadi: [70, 16, 90, to10], phone: [60, 12, 80, to10], cow: [150, 0, 150, to10] };
/** more stars, more money: 0.85 with none, 1.15 with five */
export const starsPay = s => 0.85 + 0.06 * max(0, min(5, s));
export function payFor(kind, metres, { stars = 3, hour = 14, rain = 0 } = {}) { const [a, b, least, q] = FARE[kind] ?? FARE.food, night = hour >= 22 || hour < 6 ? 1.25 : 1; return max(least, q((a + b * metres / 1000) * night * (1 + 0.15 * min(1, rain * 2)) * (kind === 'erick' || kind === 'auto' ? 1 : starsPay(stars)))); }
/** fair time in seconds for a route {len, time (router: free roads)}: what one needs at a relaxed 27 km/h, or what the router says when that is more, times 1.6, and something for stopping and handing over */
export const RELAX = 27 / 3.6;
/** the longest way in metres somebody in Panipat would ask for: a canal or the railway in between can make it silly, then the job is not offered */
export const MOST = { food: 9500, fare: 9000, goods: 17000, sweets: 10000, dadi: 6500, phone: 9000, cow: 3000 };
export const fairTime = (R, extra = 1) => 10 * Math.ceil((max(R.time, R.len / RELAX) * 1.6 * extra + 35) / 10);

/** is this piece of road at least 12 m long? Nobody is sent to a stub, and the player who stands beside one starts from the next real road */
const long = p => { let l = 0; for (let i = 3; i < p.length && l < 12; i += 3) l += hypot(p[i] - p[i - 3], p[i + 2] - p[i - 1]); return l >= 12; };

export class Plan {
  /** o: {places, areas (ui/names.js Areas), ground, collision, flag = Router.reach(), by = places by building} */
  constructor(o) { Object.assign(this, o); this.E = o.ground.edges; this.K = kindsOf(o.places); this.ok = (e, i) => (!this.flag || (this.flag[i] & 3) === 3 && !(this.flag[i] & 4)) && speedOf(e) > 0 && !e.elev && !e.bridge && !e.tunnel && !/^(motorway|track)|_link$/.test(e.cls) && long(e.pts); }
  /** Where one stops for a point: the nearest road that is a part of the network. -> {x, z, y, edge, s, h (along the road, on its left half), d = metres from the middle of the road} or null */
  stop(x, z, far = 45) {
    const n = this.ground.nearest(x, z, far + 12, 0, this.ok) ?? this.ground.nearest(x, z, far + 12, null, this.ok); if (!n) return null; const e = this.E[n.edge], L = locate(e, x, z); if (L.d > far + e.w / 2 || L.len < 12) return null;
    let dx = n.dx, dz = n.dz; const right = (x - L.x) * -dz + (z - L.z) * dx > 0; if (!e.oneway && right) { dx = -dx; dz = -dz; } const o = max(0, e.oneway ? (e.w / 2 - 1.1) * (right ? -1 : 1) : min(e.w / 4, e.w / 2 - 0.9)); // the house on the left hand, as one drives in India; on a one-way road on the side where it is
    return { x: L.x + dz * o, z: L.z - dx * o, y: L.y, edge: n.edge, s: L.s, h: atan2(dx, -dz), d: L.d };
  }
  /** ends for the router */
  static end(q) { return { edge: q.edge, s: q.s, x: q.x, z: q.z, d: 0 }; }
  /** a mapped place with its road, or null when no road leads there */
  spot(p, far) { const at = this.stop(p.x, p.z, far); return at && { name: p.name, x: p.x, z: p.z, grp: p.grp, id: p.id, at }; }
  /** nearest first, a few of them, drawn by lot: list -> place */
  pick(list, x, z, r, near, far, test = () => true) { const c = []; for (const p of list) { const d = hypot(p.x - x, p.z - z); if (d >= near && d <= far) c.push([d, p]); } c.sort((a, b) => a[0] - b[0]); const top = c.slice(0, 16); while (top.length) { const i = floor(r() * r() * top.length), p = top.splice(i, 1)[0][1]; if (test(p)) return p; } return null; }
  /** Somebody's home: a house without a shop beside a street, near..far metres from (x, z). It gets the name of its street, or of its colony when the map knows no name for the gali */
  home(x, z, near, far, r) {
    this.homes ??= this.E.flatMap((e, i) => /^(residential|living_street|unclassified|tertiary)$/.test(e.cls) && e.w >= 3 && this.ok(e, i) && e.pts.length >= 6 ? [i] : []); 
    const c = []; for (const i of this.homes) { const p = this.E[i].pts, d = hypot(p[0] - x, p[2] - z); if (d > near && d < far) c.push(i); } let plain = null;
    for (let n = 0; n < 70 && c.length; n++) {
      const i = c[floor(r() * c.length)], e = this.E[i], p = e.pts, k = 3 * floor(r() * (p.length / 3 - 1)), t = 0.15 + 0.7 * r(), dx = p[k + 3] - p[k], dz = p[k + 5] - p[k + 2], L = hypot(dx, dz); if (L < 9) continue; const X = p[k] + dx * t, Z = p[k + 2] + dz * t, s = r() < 0.5 ? 1 : -1, nx = -dz / L * s, nz = dx / L * s, w = e.w / 2;
      let b = -1, q = w + 0.8; for (; q < w + 9 && b < 0; q += 0.7) b = this.collision.buildingAt(X + nx * q, Z + nz * q); if (b < 0 || this.by?.get(b)?.length || this.collision.disabled?.has(b)) continue; const H = this.collision.b.h[b]; if (!(H > 2.6 && H < 15)) continue;
      const street = e.name && !/trunk|grand trunk/i.test(e.name) ? e.name : '', area = this.areas.at(X, Z); const name = street || (area.exact ? area.name : ''); if (!name || !CLEAN.test(name)) continue; const at = this.stop(X + nx * (w + 1), Z + nz * (w + 1), 12); if (!at) continue;
      const o = { name: 'Ghar, ' + name, x: X + nx * (q - 1.3), z: Z + nz * (q - 1.3), grp: 'house', at }; if (street || n > 24) return o; plain ??= o; if (n > 8 && r() < 0.4) return plain; // a street with a name is better, but not every colony has one
    } return plain;
  }
  /** a job of this kind near (x, z) at hour h, or null: some places have no road, so it is tried a few times */
  make(kind, x, z, h, r) { for (let n = 0; n < 6; n++) { const j = this[kind](x, z, h, r); if (j) return j; } return null; }
  // ---- the kinds of jobs. Each one: {kind, need = what one has to drive, from, to} without pay and time (those need the route), or null
  food(x, z, h, r) {
    const open = p => isOpen(p, h), p = r() < 0.6 && this.pick(this.K.near, x, z, r, 0, 2200, open) || this.pick(this.K.eat, x, z, r, 0, 2600, open) || this.pick(this.K.near, x, z, r, 0, 2600, open) || this.pick(this.K.eat, x, z, r, 0, 9000, open); const from = p && this.spot(p); if (!from) return null;
    const shop = r() < 0.22 && this.pick(this.K.shop, p.x, p.z, r, 500, 2400, q => isOpen(q, h)), to = shop && this.spot(shop) || this.home(p.x, p.z, 450, 2600, r) || this.home(p.x, p.z, 300, 6000, r); return to && { kind: 'food', need: 'two', from, to, ware: p.ware ?? (p.grp === 'sweet' ? 'sweet' : 'food') };
  }
  goods(x, z, h, r) {
    const p = this.pick(this.K.mill, x, z, r, 0, 4500, p => isOpen(p, h)) ?? this.pick(this.K.mill, x, z, r, 0, 14000, p => isOpen(p, h)), from = p && this.spot(p, 80); if (!from) return null;
    const m = MARKET[r() < 0.6 ? 0 : 1], L = this.K.cloth.filter(q => hypot(q.x - m[0], q.z - m[1]) < m[2] && hypot(q.x - p.x, q.z - p.z) > 500 && isOpen(q, h)), q = L[floor(r() * L.length)], to = q && this.spot(q); if (!to) return null; const what = ['blanket', 'durrie', 'yarn'][floor(r() * 3)]; return { kind: 'goods', need: 'load', from, to, what };
  }
  /** where somebody at the roadside may want to go: places everybody knows */
  fare(x, z, h, r) { const p = this.pick(this.K.goal, x, z, r, 700, 4200, p => r() < 0.75), to = p && this.spot(p, 60); return to && { kind: 'fare', need: 'fare', to }; }
  sweets(x, z, h, r) { if (h < 9.5 || h > 21) return null; const p = this.pick(this.K.sweet, x, z, r, 0, 12000, p => isOpen(p, h)), from = p && this.spot(p), q = from && this.pick(this.K.hall, p.x, p.z, r, 900, 9000), to = q && this.spot(q, 90); return to && { kind: 'sweets', need: 'any', from, to }; }
  dadi(x, z, h, r) { if (h < 5.5 || h > 20) return null; const from = this.home(x, z, 200, 2200, r), t = from && this.pick(this.K.temple, from.x, from.z, r, 500, 3800, p => isOpen(p, h)), to = t && this.spot(t, 60); return to && { kind: 'dadi', need: 'cab', from, to }; }
  phone(x, z, h, r) { const p = this.pick(this.K.mobile, x, z, r, 150, 5000, p => isOpen(p, h)), from = p && this.spot(p), to = from && this.home(p.x, p.z, 400, 2600, r); return to && { kind: 'phone', need: 'any', from, to }; }
  /** the buffalo stands at the edge of a street, 350 to 900 m from home. Found there, it is brought back: the way counts as far as the place where it was last seen */
  cow(x, z, h, r) { if (h < 6 || h > 19.5) return null; const to = this.home(x, z, 350, 1100, r); return to && { kind: 'cow', need: 'any', from: null, to: { ...to, name: 'Bhains, ' + to.name.slice(6) } }; }
  /** fills in what depends on the roads. R0 = route from the player to the start (or null), R = from the start to the goal */
  static terms(j, R0, R, o = {}) { j.len = round(R.len); j.lead = R0 ? round(R0.len) : 0; j.pay = payFor(j.type ?? j.kind, R.len, o); j.time = fairTime(R, j.kind === 'dadi' ? 1.5 : j.kind === 'goods' ? 1.25 : j.kind === 'cow' ? 2.2 : 1); return j; }
}
/** may this vehicle do the job? type: ctx.player.type, two: two wheels */
export const fits = (need, type, two) => need === 'any' ? type !== 'foot' : need === 'cab' ? !two && !/^(foot|own|truck|tractor|bus)$/.test(type) : need === 'two' ? two : need === 'fare' ? type === 'auto' || type === 'erick' : need === 'load' ? /^(pickup|truck|tractor)$/.test(type) : true;
export const NEED = { two: 'Bike ya scooty', fare: 'Auto ya e-rickshaw', load: 'Pickup ya truck', cab: 'Auto ya car, bike nahi', any: 'Koi bhi gaadi' };
