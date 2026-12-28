// Where everything sits in the vehicle picture sheet. The baker (texture coordinates) and the painter (canvas) both call cells(), so they always agree.
import { CARS } from './carspec.js';
export const AW = 4096, PAD = 6, NPLATE = 32, BIG = new Set(['venue', 'creta', 'fortuner', 'swift', 'scorpio', 'wagonr', 'dzire']);
export const RIMS = ['venue', 'creta', 'fortuner', 'swift', 'dzire', 'scorpio', 'innova', 'thar', 'cap', 'steel', 'truck', 'rick', 'bikerim', 'spoke'];
/** other pictures: name -> [width m, height m, pixels per metre] */
export const ART = {
  trucktail: [2.40, 1.75, 190], truckside: [5.60, 1.75, 90], truckface: [2.30, 1.95, 190], trucktop: [2.30, 0.55, 190],
  busside: [10.6, 2.75, 96], busface: [2.50, 2.85, 170], bustail: [2.50, 2.85, 150],   pickface: [1.70, 1.90, 170], pickside: [1.75, 1.60, 150], picktail: [1.70, 0.55, 170], autoface: [0.5, 0.2, 60], autotail: [1.30, 1.65, 170], autoside: [1.30, 0.60, 170], erickface: [0.95, 1.10, 230], ericktail: [1.00, 0.95, 200], erickside: [1.30, 0.50, 150],
  trolley: [3.60, 0.60, 110], face: [0.30, 0.30, 420], 'face.man': [0.30, 0.30, 760], 'face.lad': [0.30, 0.30, 760], 'face.elder': [0.30, 0.30, 760], 'face.woman': [0.30, 0.30, 760], 'face.girl': [0.30, 0.30, 760], 'face.kid': [0.30, 0.30, 700], busname: [3.2, 0.34, 130], vanname: [1.10, 0.17, 230],
};
let done = null;
const uvOf = (c, H) => (a, b) => [(c.x + PAD + (a - c.a0) * c.s) / AW, (c.y + PAD + (c.b1 - b) * c.s) / H];
/** the layout that the models were baked with travels inside models.pack: the painter follows it, so pictures and models can not get out of step */
export const saved = J => { const map = {}; for (const [name, a0, a1, b0, b1, s, x, y, w, h] of J.cells) { const c = map[name] = { name, a0, a1, b0, b1, s, x, y, w, h }; c.uv = uvOf(c, J.H); } return { map, W: J.W, H: J.H }; };
export const save = () => { const A = cells(); return { W: A.W, H: A.H, cells: Object.values(A.map).map(c => [c.name, c.a0, c.a1, c.b0, c.b1, c.s, c.x, c.y, c.w, c.h]) }; };
export function cells() {
  if (done) return done; const L = [], add = (name, a0, a1, b0, b1, s) => L.push({ name, a0, a1, b0, b1, s, w: Math.ceil((a1 - a0) * s) + 2 * PAD, h: Math.ceil((b1 - b0) * s) + 2 * PAD });
  for (const k in CARS) { if (CARS[k].own) continue; const c = CARS[k], b = BIG.has(k), m = 0.04, w = c.W / 2 + m; add(k + '.side', -m, c.L + m, 0.08, c.H + 0.02, b ? 226 : 172); add(k + '.front', -w, w, 0.10, c.boxy ? c.H + 0.02 : c.top[6][1] + 0.12, b ? 210 : 160); add(k + '.rear', -w, w, 0.10, c.H + 0.02, b ? 200 : 150); add(k + '.top', -m, c.L + m, -w, w, b ? 104 : 80); }
  for (const r of RIMS) add('rim.' + r, -1.04, 1.04, -1.04, 1.04, 62); for (const k in ART) { const [w, h, s] = ART[k]; add(k, 0, w, 0, h, s); }
  add('plates', 0, 8, 0, 4, 100); add('white', 0, 0.2, 0, 0.2, 100); // plates: 8 x 4 plates of 1 x 1 cell units
  L.sort((a, b) => b.h - a.h || b.w - a.w); let x = 0, y = 0, row = 0; const shelves = [];
  for (const c of L) { let S = shelves.find(s => s.h >= c.h && s.x + c.w <= AW); if (!S) { S = { y: row, h: c.h, x: 0 }; row += c.h; shelves.push(S); } c.x = S.x; c.y = S.y; S.x += c.w; } void x; void y;
  const H = Math.ceil(row / 256) * 256, map = {}; for (const c of L) { c.uv = uvOf(c, H); map[c.name] = c; }
  return done = { map, W: AW, H };
}
/** rectangle for the kit's mat({uv}) : picture corner 0,0 is bottom left */
export const rect = name => { const c = cells().map[name], a = c.uv(c.a0, c.b0), b = c.uv(c.a1, c.b1); return [a[0], a[1], b[0], b[1]]; };
