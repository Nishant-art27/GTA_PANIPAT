// Where every shop stands: turns places + building footprints + roads into "fronts" (one stretch of wall each) with true width and depth.
// Runs inside the workers, no three.js. Frame of a front: origin = left end seen from the street, u = to the right, y = up, n = out of the wall.
import { TRADES, PAL, tradeOf, brandOf, hash, rng, splitName, shortAddr, toHindi, isPhysical, isDeva, weighted } from './shops-data.js';
import { Rows } from './shops-open.js';
import { Lanes } from './shops-lanes.js';
import { hours } from './shops-hours.js';
import { Boards, choose, upstairs, rowTrade } from './shops-trades.js';
export const TILE = 250, SIGN_IDS = 16384;
const CELL = 25, K = (a, b) => a * 100003 + b, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export class City {
  constructor({ b, segs, own = [] }) {
    this.own = own; this.b = b; this.segs = segs; this.road = new Map(); this.house = new Map(); const put = (m, x0, z0, x1, z1, i) => { for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) { const k = K(cx, cz), l = m.get(k); if (l) l.push(i); else m.set(k, [i]); } };
    for (let i = 0; i < segs.length; i += 7) { const m = segs[i + 4] + 2; put(this.road, Math.min(segs[i], segs[i + 2]) - m, Math.min(segs[i + 1], segs[i + 3]) - m, Math.max(segs[i], segs[i + 2]) + m, Math.max(segs[i + 1], segs[i + 3]) + m, i); }
    for (let i = 0; i + 1 < b.start.length; i++) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let v = b.start[i]; v < b.start[i + 1]; v++) { const x = b.xy[2 * v], z = b.xy[2 * v + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } put(this.house, x0, z0, x1, z1, i); }
  }
  /** ground of a hand-made landmark: its module brings its own signs and street furniture */
  owned(x, z) { return this.own.some(o => x > o[0] && x < o[2] && z > o[1] && z < o[3]); }
  /** metres to the edge of the nearest carriageway at street level, negative = on it */
  kerb(x, z, max = 12) { let d = max; const s = this.segs, r = Math.ceil(max / CELL), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) for (const i of this.road.get(K(cx + a, cz + c)) ?? []) { if (s[i + 5] > 1.5 && s[i + 6] > 1.5) continue; const ax = s[i], az = s[i + 1], dx = s[i + 2] - ax, dz = s[i + 3] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), q = Math.hypot(ax + dx * t - x, az + dz * t - z) - s[i + 4]; if (q < d) d = q; } return d; }
  nearestRoad(x, z, max = 40) { let d = max, best = null; const s = this.segs, r = Math.ceil(max / CELL), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) for (const i of this.road.get(K(cx + a, cz + c)) ?? []) { if (s[i + 5] > 1.5 || s[i + 6] > 1.5) continue; const ax = s[i], az = s[i + 1], dx = s[i + 2] - ax, dz = s[i + 3] - az, L = Math.hypot(dx, dz) || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / (L * L), 0, 1), q = Math.hypot(ax + dx * t - x, az + dz * t - z); if (q < d) { d = q; best = { d: q, x: ax + dx * t, z: az + dz * t, dx: dx / L, dz: dz / L, hw: s[i + 4] }; } } return best; }
  inside(i, x, z) { const { xy, start } = this.b; let c = false; for (let a = start[i], j = start[i + 1] - 1; a < start[i + 1]; j = a++) { const xi = xy[2 * a], zi = xy[2 * a + 1], xj = xy[2 * j], zj = xy[2 * j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
  houseAt(x, z, except = -1) { for (const i of this.house.get(K(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) if (i !== except && this.b.h[i] > .5 && this.inside(i, x, z)) return i; return -1; }
  /** free ground in front of a wall point, up to max metres (stops at the carriageway or at another house) */
  room(x, z, nx, nz, max, b) { let w = .15; for (; w <= max; w += .3) { const px = x + nx * w, pz = z + nz * w; if (this.kerb(px, pz, 2) < .12 || this.houseAt(px, pz, b) >= 0) break; } return Math.max(0, w - .3); }
  /** closest outside wall within max metres -> {b, e, t} */
  nearWall(x, z, max) { const { xy, start } = this.b; let d = max, best = null; for (let cx = Math.floor((x - max) / CELL); cx <= Math.floor((x + max) / CELL); cx++) for (let cz = Math.floor((z - max) / CELL); cz <= Math.floor((z + max) / CELL); cz++) for (const b of this.house.get(K(cx, cz)) ?? []) { if (this.b.h[b] < 2) continue; for (let v = start[b]; v < start[b + 1]; v++) { const w = this.wall(b, v - start[b]); if (!w || w.bits & 1 || w.L < 1.6) continue; const t = clamp((x - w.ax) * w.dx + (z - w.az) * w.dz, 0, w.L), q = Math.hypot(w.ax + w.dx * t - x, w.az + w.dz * t - z); if (q < d) { d = q; best = { b, e: v - start[b], t }; } } } return best; }
  wall(b, e) { const { xy, start } = this.b, s = start[b], n = start[b + 1] - s; if (!(e >= 0 && e < n)) return null; const w = s + (e + 1) % n, v = s + e, ax = xy[2 * v], az = xy[2 * v + 1], dx = xy[2 * w] - ax, dz = xy[2 * w + 1] - az, L = Math.hypot(dx, dz); return L < .4 ? null : { ax, az, dx: dx / L, dz: dz / L, L, bits: this.b.edge[v] }; }
}
const YARD = new Set(['school', 'college', 'hospital', 'hotel', 'banquet', 'mall', 'cinema', 'govt', 'police', 'factory', 'temple', 'gurudwara', 'mosque', 'church', 'playschool', 'post']);
/** Everything the painter and the geometry need to know about one place. Same input -> same result in every worker. */
function record(city, p, index) {
  const trade = p.area ? 'landmark' : p.grp && p.grp !== 'shop' && p.edit ? (({ food: 'restaurant', auto: 'garage' })[p.grp] ?? (TRADES[p.grp] ? p.grp : tradeOf(p))) : tradeOf(p), T = TRADES[trade]; if (p.hidden || !isPhysical(p, trade) || T.front === 'none') return null;
  const h = hash(p.id), r = rng(h), f = { p, index, trade, T, h, floor: p.floor | 0, name: splitName(p.name), brand: brandOf(p), dp: clamp(+p.dp || 5, 1.5, 25) };
  f.night = !(r() < (({ medical: .1, atm: 0, dhaba: .05, restaurant: .08, hotel: 0, hospital: 0, fuel: 0, sweet: .1, temple: .05, bank: .75, school: .8, coaching: .5, office: .7, govt: .9, factory: .6, property: .6, playschool: .9 })[trade] ?? .24)); f.day = !(r() < (/fuel|atm|bank|medical|hospital|hotel/.test(trade) ? 0 : .07)); if (!f.day) f.night = false; f.rs = r() * 1e9 | 0; f.hr = hours(trade, f.night, h); return f;
}
function onWall(city, f, b, e, t0, t1) {
  const w = city.wall(b, e); if (!w) return false; t0 = clamp(t0, 0, w.L); t1 = clamp(t1, 0, w.L); if (t1 < t0) [t0, t1] = [t1, t0]; const W = t1 - t0; if (W < 1.1) return false;
  Object.assign(f, { b, e, t0, t1, W, H: city.b.h[b], floors: Math.max(1, city.b.floors[b]), kind: city.b.kind[b], ox: w.ax + w.dx * t1, oz: w.az + w.dz * t1, rx: -w.dx, rz: -w.dz, nx: w.dz, nz: -w.dx, L: w.L, bits: w.bits, veranda: w.L >= 6 && e === city.b.front[b] && (city.b.kind[b] === 5 || city.b.kind[b] === 10 && (city.b.seed?.[b] >>> 5) % 10 < 4) }); f.cx = f.ox + f.rx * W / 2; f.cz = f.oz + f.rz * W / 2; return f.H > 2;
}
/** Market rows: shops the data knows to be there, but not by name (shops-open.js, shops-trades.js). One picture serves many shops, so `index` is that of the board. */
function marketRows(city, named, { taken, max }, first, add, byId) {
  const b = city.b, rows = city.rows ??= new Rows(b), B = new Boards(first, max), G = 80, spots = new Map(taken), around = new Map(), seen = new Map(), at = (m, k) => m.get(k) ?? m.set(k, []).get(k);
  for (const f of named) { const t = !f.floor && !f.free && rowTrade(f.trade); if (t) at(around, K(Math.floor(f.cx / G), Math.floor(f.cz / G))).push(t); }
  for (const d of B.list) byId.set(d.index, { index: d.index, name: d.name, trade: d.trade, T: TRADES[d.trade], brand: null, p: { addr: '' }, type: d.type, pal: d.pal, sseed: d.seed, age: d.age, sw: d.w, sh: d.h, proj: d.tall });
  for (let i = 0; i + 1 < b.start.length; i++) { let last = null; for (const q of rows.of(i, spots.get(i)).rows) {
    const w = city.wall(i, q.e); if (!w) continue; const m = (q.t0 + q.t1) / 2, x = w.ax + w.dx * m, z = w.az + w.dz * m, r = rng(q.seed), cx = Math.floor(x / G), cz = Math.floor(z / G), near = [], used = new Set(), said = new Set(); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) { const k = K(cx + a, cz + c), l = around.get(k), s = seen.get(k); if (l) near.push(...l); if (s) for (let j = 0; j < s.length; j += 3) { const e = (s[j + 1] - x) ** 2 + (s[j + 2] - z) ** 2; if (e < 4900) used.add(s[j]); if (e < 200) said.add(B.list[s[j] - first].name.title); } }
    const lane = city.lanes ? city.lanes.at(x, z, w.dz, -w.dx) : [], d = q.floor ? upstairs(B, r, used, said, Lanes.trades(lane)) : choose(B, r, near, last, used, said, Lanes.trades(lane)); if (!q.floor) last = d.trade; at(seen, K(cx, cz)).push(d.index, x, z); const T = TRADES[d.trade];
    const f = { p: { id: 'row' + q.seed, conf: 0, cat: 'row', addr: '' }, row: d, index: d.index, trade: d.trade, T, h: q.seed, floor: q.floor, name: d.name, brand: null, dp: 3.2 + r() * 3.2, day: q.open, night: q.open && r() < (/medical|sweet|fastfood|dhaba|restaurant|kirana|barber|bakery|dairy/.test(d.trade) ? .9 : /bank|property|clinic|dental|lab|steel|building|timber|courier|computer/.test(d.trade) ? .4 : .72), rs: r() * 1e9 | 0 }; f.hr = hours(d.trade, f.night, q.seed);
    if (onWall(city, f, i, q.e, q.t0, q.t1)) add(f); } }
  return B.list.length;
}
/** All fronts of the city, keyed by tile. extra = the owner's own boards. rows = {taken, max}: also the unnamed shops of the bazaars */
export function layout(city, places, extra, rows) {
  const fronts = [], groups = new Map(), used = new Set(); let dropped = 0;
  const add = f => { fronts.push(f); }, take = (p, index) => {
    if (p.edit) { let { b, e } = p, t = (p.t0 + p.t1) / 2; if (!(b >= 0 && city.wall(b, e))) { const n = city.nearWall(p.x, p.z, 6); if (n) ({ b, e, t } = n); else b = -1; } if (b >= 0) { const w = city.wall(b, e), W = Math.min(w.L, +p.wd || (p.t1 > p.t0 ? p.t1 - p.t0 : 3.5)); if (!Number.isFinite(t)) t = (p.x - w.ax) * w.dx + (p.z - w.az) * w.dz; t = clamp(t, W / 2, w.L - W / 2); p = { ...p, b, e, t0: t - W / 2, t1: t + W / 2 }; } else p = { ...p, b: -1 }; }
    if (!(p.b >= 0) && !p.edit && city.owned(p.x, p.z)) return; const f = record(city, p, index); if (!f) return; const ok = p.b >= 0 && p.b + 1 < city.b.start.length; if (ok && city.b.kind[p.b] === 15) return; // landmarks draw their own signs
    if (ok) { let e = p.e; const w = city.wall(p.b, e); if (!w || w.bits & 1) { const fr = city.b.front[p.b]; e = fr !== 255 ? fr : e; } const wl = city.wall(p.b, e); if (!wl) return; let t0 = p.t0, t1 = p.t1; const key = p.b + '|' + e + '|' + f.floor, g = groups.get(key); const q = { f, e, t0, t1, L: wl.L, pos: clamp((p.x - wl.ax) * wl.dx + (p.z - wl.az) * wl.dz, 0, wl.L) }; if (g) g.push(q); else groups.set(key, [q]); }
    else if (f.T.front === 'fuel' || p.b === -1 || p.b == null) { f.b = -1; f.free = true; f.cx = p.x; f.cz = p.z; f.W = +p.wd || 3; f.dp = +p.dp || 3; add(f); } };
  places.forEach((p, i) => take(p, i)); extra.forEach((p, i) => take(p, SIGN_IDS / 2 - 1 - i));
  const upper = new Map();
  for (const g of groups.values()) {
    g.sort((a, b) => a.t0 - b.t0 || a.pos - b.pos); const L = g[0].L; let bad = false; for (let i = 1; i < g.length; i++) if (g[i].t0 < g[i - 1].t1 - .35) bad = true;
    if (bad) { // old or crowded data: share the wall fairly, best known places first, the rest go upstairs as name boards
      const b = g[0].f.p.b, minW = YARD.has(g[0].f.trade) ? 5 : 2.6, n = Math.max(1, Math.min(g.length, Math.floor(L / minW))), rank = [...g].sort((a, c) => (c.f.p.edit ? 1 : 0) - (a.f.p.edit ? 1 : 0) || c.f.p.conf - a.f.p.conf), keep = rank.slice(0, n).sort((a, c) => a.pos - c.pos), w = Math.min(L / n, YARD.has(g[0].f.trade) ? 12 : 4.4); let s = clamp(keep.reduce((a, q) => a + q.pos, 0) / n - n * w / 2, 0, Math.max(0, L - n * w));
      for (const q of keep) { q.t0 = s; q.t1 = s += w; } for (const q of rank.slice(n)) { const l = upper.get(b) ?? upper.set(b, []).get(b); l.push({ q, w, s0: keep[0].t0, n }); } g.length = 0; g.push(...keep); }
    for (const q of g) if (onWall(city, q.f, q.f.p.b, q.e, q.t0, q.t1)) { if (used.has(q.f.index)) continue; used.add(q.f.index); add(q.f); } else dropped++;
  }
  for (const [b, l] of upper) { const fl = city.b.floors[b]; l.forEach(({ q, w, s0, n }, i) => { const f = q.f, k = Math.floor(i / n) + 1; if (k >= fl || k > 3) { dropped++; return; } f.floor = k; if (onWall(city, f, b, q.e, s0 + (i % n) * w, s0 + (i % n + 1) * w)) { f.guess = true; add(f); } else dropped++; }); }
  const tiles = new Map(), byId = new Map(), first = places.length + 40, shared = rows ? marketRows(city, [...fronts], { ...rows, max: Math.min(rows.max, SIGN_IDS / 2 - 260 - first) }, first, add, byId) : 0;
  for (const f of fronts) { finish(f); if (f.row) wear(f); if (city.lanes && !f.free) f.lane = city.lanes.at(f.cx, f.cz, f.nx, f.nz)[0]?.b ?? null; const k = Math.floor(f.cx / TILE) + ',' + Math.floor(f.cz / TILE); (tiles.get(k) ?? tiles.set(k, []).get(k)).push(f); if (!f.row) byId.set(f.index, f); } return { fronts, tiles, byId, dropped, first, shared };
}
/** a shop without a name takes the look of its board: the board keeps the proportions of the picture */
function wear(f) { const d = f.row; f.type = d.type; f.pal = d.pal; f.age = d.age; f.sseed = d.seed; f.sh = clamp(f.sw * d.h / d.w, .56, f.sh); if (f.proj && d.index % 3) f.proj = null; if (f.proj) { f.proj.w = d.tall.w; f.proj.h = f.H > 6 ? d.tall.h : .95; } }
/** Boards end below the roof slab, which juts out. Very wide fronts are whole buildings: entrance and name board, not 70 m of shop window. */
/** Decides board type, size and colours; heights are shared by the painter and the geometry. */
function finish(f) {
  const r = rng(f.rs ^ 0x5bd1), T = f.T, up = f.floor > 0; f.arch = f.p.area ? 'post' : up ? 'board' : f.free ? (T.front === 'fuel' ? 'fuel' : 'post') : T.front === 'fuel' ? 'fuel' : T.front; if (f.arch === 'board' && !up) { f.arch = f.trade === 'ngo' ? 'glass' : 'gate'; if (!f.T.int?.length) f.T.int = ['office']; } if (f.arch === 'atm' && f.W > 5.5) f.arch = 'glass'; if (f.arch === 'gate' && f.W < 3) f.arch = 'glass'; if (f.W > (/supermarket|autodealer|bikedealer|furniture|sanitary|brandwear|electronics/.test(f.trade) ? 40 : /shutter|garage|open/.test(f.arch) && f.kind !== 4 ? 20 : 13) && /glass|shutter|garage|open|atm/.test(f.arch)) f.arch = 'gate'; if (f.p.conf < .2 && !f.p.edit && !f.p.cat && f.arch === 'shutter') f.day = r() < .35 ? false : f.day; if (!f.day) f.night = false;
  const single = f.floors < 2, FH = (f.H - .25) / (f.floors || 1), wide = f.W; let ty = weighted(T.sign, r()); if (f.brand && ty !== 'l') ty = r() < .72 ? 'a' : 'g'; if (ty === 'a' && wide < 2.2) ty = 'g';
  if (f.arch === 'post') { ty = /park|landmark|station/.test(f.trade) ? 's' : ty === 'a' || ty === 'l' ? 'f' : ty; f.sw = clamp(1.6 + f.name.title.length * .07, 1.8, 3.4); f.sh = f.sw * (ty === 's' ? .42 : .36); f.sy = 2.0 + r() * .3; }
  else if (up) { if (ty === 'a') ty = 'g'; f.sw = clamp(Math.min(f.W - .12, 1.6 + f.name.title.length * .14 + r()), 1, 7); f.sh = clamp(f.sw * (.2 + r() * .12), .5, 1.15); f.su = r() * Math.max(0, f.W - f.sw - .1) + .05; f.sy = .25 + Math.min(f.floor, (f.floors || 1) - 1) * FH + (r() < .5 ? .22 : FH - f.sh - .25); }
  else { const big = T.big && wide > 5; const top = single ? Math.max(f.H - .14, 2.75) : 3.45; f.oh = clamp(Math.min(FH - .55, top - .72, 2.42 + r() * .14), 2.05, 2.7); f.sy = f.oh + .1; f.sh = clamp(top - f.sy, .5, big ? 1.5 : single ? 1.25 : .95); if (wide < 2.6) f.sh = Math.min(f.sh, .78); f.sw = f.arch === 'atm' ? Math.min(wide - .06, 2.6) : big ? Math.min(wide - .3, 13) : Math.min(wide - (ty === 'a' ? 0 : .08), 16); f.su = (wide - f.sw) / 2; if (f.arch === 'gate') { f.sy = f.oh + .3; if (!single) f.sh = clamp(.25 + FH + .12 - f.sy, .55, 1.3); } if (f.sw / f.sh > 11) f.sh = Math.min(f.sh, f.sw / 11 + .4); }
  f.type = ty; const pal = T.pal[Math.floor(r() * T.pal.length)]; f.pal = PAL[pal]; if (f.brand) { const [, bg, fg, ac] = f.brand; f.pal = [bg, bg, fg, bg, ac === bg || ac === fg ? fg : ac, ac === bg || ac === fg ? bg : bg]; } f.age = r() * r() * 1.1; f.sseed = r() * 4e9 >>> 0; if (f.arch === 'fuel') { f.type = 'a'; f.sw = 5.2; f.sh = .7; f.sy = 4.9; f.proj = { u: 0, y: 3.68, w: 1.4, h: 1.45 }; return; }
  f.proj = !f.free && !up && f.H > 4.2 && r() < (T.vert ?? .2) && f.name.title.length < 26 ? { u: r() < .5 ? .12 : f.W - .12, y: 3.62, w: .72, h: f.H > 6 ? 1.15 + r() * .5 : .8 } : null; if (f.proj && f.trade === 'hotel' && f.H > 9) { f.proj.h = Math.min(4.6, f.H - 4.6); f.proj.w = .85; }
}
/** Lines of text: the real name is always the title, everything else comes from the data (category, address, Hindi spelling). */
export function signSpec(f, side = 0) {
  const r = rng(f.sseed ^ 77), { title, rest } = f.name, T = f.T, lines = [], hi = isDeva(title) ? '' : toHindi(title), has = (a, b) => a.toLowerCase().includes(b.toLowerCase()); let cat = T.en && !has(title, T.en) && !T.en.split(/[ &]+/).some(w => w.length > 3 && has(title, w.replace(/s$/, ''))) ? T.en : '';
  const useful = !f.brand || rest.length; if (rest[0] && rest[0].length < 46) lines.push(rest[0]); if (hi && r() < .62) lines.push(hi); else if (!lines.length && T.hi && !T.faith && r() < .5) lines.push(T.hi); if (cat && useful && lines.length < 2 && r() < .55) lines.push(cat); const ad = shortAddr(f.p.addr); if (ad && lines.length < 2 && r() < .6 && !has(title, ad)) lines.push(ad); if (rest[1] && lines.length < 2 && rest[1].length < 40) lines.push(rest[1]);
  for (let i = lines.length; i--;) if (lines[i] === title || title.includes(lines[i])) lines.splice(i, 1); // never the same words twice
  const base = { title, hi: hi || (title.includes(T.hi) ? '' : T.hi), trade: f.trade, pal: f.pal, accent: f.brand?.[3], brand: !!f.brand, seed: f.sseed, age: f.age }; if (side) return { ...base, type: 'v', lines: T.hi && !T.faith ? [T.hi] : [], w: f.proj.w, h: f.proj.h }; if (f.sh < .62) lines.length = Math.min(1, lines.length);
  return { ...base, type: f.type, lines: lines.slice(0, 2), w: f.sw, h: f.sh, big: T.big && f.type === 'p' };
}
export const signId = (f, side = 0) => f.index * 2 + side;
