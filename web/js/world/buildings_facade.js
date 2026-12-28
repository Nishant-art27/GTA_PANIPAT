// What a building in Panipat looks like: from footprint, height, kind and seed to walls, windows, gates, balconies, roofs.
// Everything is decided by the seed, so a house always looks the same. X = {o: opaque mesh, c: cut-out mesh, near: bool}.
import { Wall, face, card, cheek, flat, box, drum, rod, earcut, inset, inside, clip, rng, F, FLAG } from './buildings_geom.js';
export let L = {}; let NAMES = [];
export const setLayers = names => { NAMES = names; L = {}; names.forEach((n, i) => { L[n] = i; }); };
const pick = (R, a) => a[Math.min(a.length - 1, R() * a.length | 0)];
const pickW = (R, a) => { let t = 0; for (let i = 1; i < a.length; i += 2) t += a[i]; let r = R() * t; for (let i = 0; i < a.length; i += 2) if ((r -= a[i + 1]) < 0) return a[i]; return a[0]; };
const mix = (a, b, t) => { const f = s => Math.round((a >> s & 255) * (1 - t) + (b >> s & 255) * t) << s; return f(16) | f(8) | f(0); };
const jit = (R, c, k = 8) => { const d = (R() - 0.5) * k; let o = 0; for (const s of [16, 8, 0]) o |= Math.max(0, Math.min(255, (c >> s & 255) + d + (R() - 0.5) * k * 0.6)) << s; return o; };
// ---------------------------------------------------------------- colours seen on the streets of the town (sRGB)
// solid paints (owner, 24 Dec: solid colours, not faded). Whites, creams and beiges are about six of ten houses; lime, lilac and pink are rare
const PAINT = [0xf0dca6, 13, 0xf1ead6, 13, 0xefeee9, 12, 0xe8d3b0, 6, 0xd9c2ae, 4, 0xe3b75c, 5, 0xe6aa7c, 5, 0xe2c162, 5, 0xd58c80, 4, 0x7dab82, 3, 0x70a9d0, 4, 0xa99bc0, 1, 0xc9cac8, 7, 0xa85a42, 4, 0xcf9348, 3, 0xa3b176, 1, 0x66ada3, 2, 0xdf9bb1, 1, 0xeeda82, 3, 0xf4f4f0, 10, 0x9c6b42, 2, 0xc87c4e, 2, 0x4f9478, 1, 0x4a7fb8, 1];
const MODERN = [0xe9e8e4, 14, 0xd9d8d4, 8, 0xbfbfbd, 6, 0xe6dfd0, 8, 0x8f9092, 4, 0xcfc4b2, 5, 0x6f7073, 2, 0xddd0bb, 4];
const OLD = [0xe2d5a8, 7, 0x9fcdbb, 7, 0x9cc4de, 7, 0xe2bd62, 7, 0xda9880, 6, 0x97b480, 3, 0xe8e2c8, 6, 0x7fb9c4, 5, 0xcb9f58, 5];
const ACCENT = [0x7d2a20, 10, 0x643a24, 8, 0x4a4b50, 6, 0xf2efe8, 9, 0x1f6d70, 4, 0x24457a, 5, 0xc98a26, 4, 0x3f7a40, 4, 0xb4552c, 7, 0x9c2c28, 5, 0xdccfae, 5];
const FRAME = [0x6a4732, 14, 0x4c3325, 10, 0xe6e4dd, 10, 0xd5cbb0, 6, 0x8b8e8f, 5, 0x4f6b54, 6, 0x4d6c86, 5, 0x303033, 5, 0x7ea3b1, 5, 0x7c5a3f, 6];
const GATE = [0x262629, 20, 0x4b3024, 16, 0x5d2524, 10, 0x6f7376, 9, 0xa2a5a6, 6, 0x86643a, 5, 0x406049, 7, 0x6c9ab0, 7, 0xc8ba97, 5, 0x2f4159, 6, 0x7b4c2e, 6, 0x8f2f2b, 3];
const RAIL = [0x2b2b2d, 12, 0xe4e2dc, 10, 0x5a3d2c, 8, 0x8d9092, 8, 0x4e6d55, 5, 0x5f8ca3, 4, 0xb48d4b, 3, 0x702f2b, 4];
const BRICKT = [0xfff4ea, 0xf3e6dc, 0xe9ddd2, 0xffe9d8, 0xe0d2c6, 0xf8ddc8];
const CEMT = [0xffffff, 0xf2efe8, 0xe6e6e4, 0xfaf4e8, 0xdcdad4];
const TILEC = [0xe9e1d2, 10, 0xd9cab0, 9, 0xc2ab92, 7, 0xb3aeaa, 6, 0x9a8878, 4, 0xe4e2dc, 8, 0xb87f62, 3, 0x918f8f, 4, 0xcfae88, 5, 0xc9d2d0, 3];
const TANK = [0x26262a, 52, 0x1f1f21, 14, 0xe2e2dd, 14, 0x3a6fa5, 7, 0xc9ae52, 4, 0x3f7f57, 3, 0xb9b9b4, 6];
// ---------------------------------------------------------------- finishes: which texture, which colour
const fin = (layer, c, k = 1) => ({ layer: L[layer], c, k });
function paintFin(R, c, age) { const r = R(); return fin(age < 0.45 ? 'p_smooth' : age < 0.72 ? (r < 0.72 ? 'p_smooth' : r < 0.86 ? 'p_crack' : 'p_stain') : (r < 0.3 ? 'p_smooth' : r < 0.62 ? 'p_stain' : r < 0.8 ? 'p_peel' : r < 0.9 ? 'p_damp' : 'pbrick'), c); }
const brickFin = R => { const r = R(); return fin(r < 0.45 ? 'brick' : r < 0.82 ? 'brick2' : 'brick3', pick(R, BRICKT), 0.86 + R() * 0.16); };
const cemFin = R => fin(R() < 0.55 ? 'cement' : 'cement2', pick(R, CEMT), 0.9 + R() * 0.12);
const cladFin = R => { const n = pickW(R, ['t_elev', 26, 't_ledge', 12, 't_gutka', 11, 'c_slab', 13, 't_block', 3, 'marble', 10, 'c_stone', 5, 'c_brick', 4, 'p_groove', 8]); return fin(n, /t_elev|c_slab|marble|p_groove/.test(n) ? pickW(R, TILEC) : n === 't_block' ? pick(R, [0xffffff, 0xf0dcc4, 0xd8dcdc]) : 0xffffff); };
const use = (o, f) => o.mat(f.layer, f.c, f.k);
const STY = { // zone: weights of the house types. col = finished colonies such as Vikas Nagar
  std: ['classic', 42, 'tile', 21, 'modern', 13, 'raw', 7, 'cement', 9, 'old', 8], col: ['classic', 42, 'tile', 29, 'modern', 18, 'raw', 3, 'cement', 5, 'old', 3], posh: ['classic', 20, 'tile', 30, 'modern', 46, 'raw', 1, 'cement', 2, 'old', 1],
  old: ['classic', 38, 'old', 27, 'raw', 8, 'cement', 9, 'tile', 13, 'modern', 5], rural: ['raw', 27, 'cement', 17, 'classic', 37, 'old', 9, 'tile', 8, 'modern', 2], ind: ['classic', 22, 'cement', 33, 'raw', 31, 'tile', 6, 'modern', 4, 'old', 4], com: ['classic', 28, 'modern', 26, 'cement', 22, 'tile', 14, 'raw', 7, 'old', 3], nfl: ['classic', 62, 'cement', 26, 'tile', 6, 'modern', 4, 'raw', 2] };
export function houseStyle(R, b, zone, first) {
  const st = pickW(R, STY[zone] || STY.std), s = { st }; s.age = st === 'modern' ? 0.03 + 0.2 * R() : st === 'old' ? 0.62 + 0.38 * R() : st === 'tile' ? 0.05 + 0.3 * R() : st === 'classic' ? 0.1 + 0.62 * R() * (zone === 'old' || zone === 'rural' ? 1.25 : R()) : 0.3 + 0.55 * R();
  let c = jit(R, pickW(R, st === 'modern' ? MODERN : st === 'old' ? OLD : PAINT)); if (b.tint && first) c = b.tint; s.c = c; s.acc = jit(R, pickW(R, ACCENT)); s.frame = jit(R, pickW(R, FRAME)); s.gateC = jit(R, pickW(R, GATE)); s.railC = jit(R, pickW(R, RAIL));
  s.trim = R() < 0.45 ? 0xe9e6de : R() < 0.55 ? s.acc : mix(c, 0xffffff, 0.45);
  s.wall = st === 'raw' ? brickFin(R) : st === 'cement' ? cemFin(R) : paintFin(R, c, s.age); if (b.tint && first && (st === 'raw' || st === 'cement')) s.wall = paintFin(R, c, s.age);
  s.low = st === 'tile' || (st === 'modern' && R() < 0.6) || (st === 'classic' && R() < 0.12) ? cladFin(R) : st === 'classic' && R() < 0.38 ? paintFin(R, R() < 0.5 ? mix(c, s.acc, 0.22 + 0.25 * R()) : mix(c, 0xffffff, 0.5), s.age) : s.wall; s.up2 = (st === 'modern' || st === 'tile') && R() < 0.4 ? (R() < 0.5 ? fin('s_wood', 0xffffff) : cladFin(R)) : (st === 'classic' && R() < 0.25 ? paintFin(R, mix(c, s.acc, 0.35 + R() * 0.3), s.age) : null);
  s.dado = R() < (st === 'modern' ? 0.25 : st === 'classic' ? 0.68 : 0.4) ? { h: 0.5 + R() * 0.75, f: pickW(R, [0, 40, 1, 12, 2, 14, 3, 34]) } : null; if (s.dado) { const q = s.dado.f; s.dado.f = q === 0 ? cladFin(R) : q === 1 ? fin('granite', 0xffffff) : q === 2 ? cemFin(R) : paintFin(R, s.acc, s.age); }
  s.fine = st === 'classic' || st === 'tile' || st === 'modern'; s.pil = R() < (st === 'classic' ? 0.5 : st === 'tile' ? 0.45 : st === 'modern' ? 0.15 : 0.06) ? { w: 0.2 + R() * 0.14, f: st === 'tile' && R() < 0.6 ? pick(R, [fin('t_ledge', 0xffffff), fin('t_gutka', 0xffffff), fin('marble', 0xd9cab0), fin('c_slab', 0xc2ab92), fin('t_elev', 0xb3aeaa)]) : paintFin(R, R() < 0.55 ? s.acc : mix(c, 0xffffff, 0.6), s.age) } : null; s.course = s.fine && R() < 0.75 ? (R() < 0.5 ? s.trim : s.acc) : null;
  s.feat = R() < (st === 'modern' ? 0.62 : st === 'tile' ? 0.6 : st === 'classic' ? 0.14 : 0) ? { w: 0.7 + R() * 0.8, f: R() < 0.25 ? fin('s_wood', 0xffffff) : cladFin(R), up: 0.2 + R() * 0.7 } : null; s.box = R() < (st === 'modern' ? 0.5 : st === 'tile' ? 0.22 : 0) ? (R() < 0.6 ? fin('p_smooth', 0xeceae4) : R() < 0.5 ? fin('s_wood', 0xffffff) : fin('p_smooth', s.acc)) : null; s.loggia = R() < (s.fine ? 0.2 : 0.1); s.plinth = R() < 0.5 && s.fine ? fin(R() < 0.6 ? 'granite' : 'marble', R() < 0.6 ? 0xffffff : 0xb9a893) : fin('cement2', 0xe8e4dc);
  s.win = st === 'modern' ? pick(R, ['w_upvc', 'w_slider', 'w_upvc']) : st === 'old' ? pick(R, ['w_shut', 'w_plank', 'w_arch', 'w_casement2']) : st === 'raw' ? pick(R, ['w_plank', 'w_steel', 'w_casement2', 'w_shut']) : pick(R, ['w_casement3', 'w_casement2', 'w_casement3', 'w_steel', 'w_slider', 'w_shut']);
  s.grille = st === 'modern' ? (R() < 0.3 ? 'c_bars' : null) : st === 'old' ? (R() < 0.5 ? 'c_bars' : null) : R() < 0.88 ? pick(R, ['c_square', 'c_bars', 'c_diamond', 'c_curl']) : null; s.grC = R() < 0.35 ? 0xe2e0d8 : R() < 0.5 ? 0x2d2d30 : s.frame;
  if (s.win === 'w_slider' || s.win === 'w_upvc') s.frame = pick(R, [0xf0f0ee, 0xe9e9e6, 0x3a3532, 0x6d4a33, 0xb4b7b9]);
  s.gate = st === 'modern' ? pick(R, ['g_slat', 'g_laser', 'g_wood', 'g_ss', 'g_wood']) : st === 'tile' ? pick(R, ['g_ss', 'g_orn', 'g_wood', 'g_vert', 'g_slat', 'g_laser']) : st === 'old' || st === 'raw' ? pick(R, ['g_sheet', 'g_vert', 'g_sheet', 'd_old']) : pick(R, ['g_vert', 'g_orn', 'g_vert', 'g_ss', 'g_slat', 'g_laser', 'g_sheet', 'g_ss']);
  s.door = st === 'old' ? pick(R, ['d_old', 'd_double']) : st === 'raw' ? pick(R, ['d_flush', 'd_mesh', 'd_old']) : pick(R, ['d_teak', 'd_double', 'd_teak', 'd_mesh', 'd_flush']); s.doorC = s.door === 'd_teak' ? 0xffffff : jit(R, pickW(R, FRAME));
  s.rail = st === 'modern' ? pickW(R, ['glass', 5, 'r_steel', 5, 'r_geo', 2, 'parapet', 2]) : st === 'tile' ? pickW(R, ['r_steel', 8, 'r_bars', 3, 'r_geo', 3, 'parapet', 2, 'glass', 1]) : st === 'old' ? pickW(R, ['j_cross', 3, 'j_petal', 3, 'r_bars', 3, 'j_baluster', 2, 'parapet', 2]) : st === 'raw' ? pickW(R, ['none', 4, 'j_brick', 3, 'parapetB', 3, 'r_bars', 2]) : st === 'cement' ? pickW(R, ['parapet', 4, 'r_bars', 4, 'j_cross', 2, 'none', 2, 'j_brick', 1]) : pickW(R, ['parapet', 5, 'r_bars', 5, 'r_steel', 4, 'r_geo', 3, 'j_petal', 2, 'j_cross', 2, 'j_baluster', 3]);
  s.over = st === 'modern' ? pickW(R, [0, 5, 0.5, 4, 1, 1]) : pickW(R, [0, 6, 0.5, 2, 1, 2]); s.depth = 0.75 + R() * 0.45; s.chh = st === 'modern' ? (R() < 0.4 ? 'band' : 'none') : R() < 0.68 ? 'win' : R() < 0.6 ? 'band' : 'none'; s.lit = 0.35 + R() * 0.4;
  s.frameBand = st === 'classic' && R() < 0.35 ? s.acc : st === 'tile' && R() < 0.3 ? 0xf0ede6 : null; s.fins = st === 'modern' && R() < 0.6; return s;
}
// ---------------------------------------------------------------- wall pieces
/** wall between y0..y1 with holes. ops: [{s0,s1,y0,y1}] sorted, not overlapping in s. shade: how dark it gets under the slab on top */
export function band(o, w, s0, s1, y0, y1, ops, d, f, shade = 1, dado = null) {
  const e = 0.003, put = (a, b, c, t) => {
    if (b - a < 0.004 || t - c < 0.004) return; if (a > (d ? s0 : 0) + 0.002) a -= e; if (b < (d ? s1 : w.L) - 0.002) b += e; /* pieces overlap by 3 mm, but never stick out round a corner */ const run = (c, t) => {
      const k = y1 - 0.95; if (shade < 1 && t > k + 0.05) { if (c < k) { face(o, w, a, b, c, k, d); face(o, w, a, b, k - e, t, d, 1, 1 + (shade - 1) * (t - k) / (y1 - k)); } else face(o, w, a, b, c, t, d, 1 + (shade - 1) * (c - k) / (y1 - k), 1 + (shade - 1) * (t - k) / (y1 - k)); } else face(o, w, a, b, c, t, d); };
    if (dado && c < dado.y) { use(o, dado.f); const m = Math.min(t, dado.y); face(o, w, a, b, c, m, d + 0.012, 1, 1); if (t > dado.y) { use(o, f); run(dado.y - e, t); } } else { use(o, f); run(c, t); } };
  let s = s0; for (const p of ops) { put(s, p.s0, y0, y1); put(p.s0, p.s1, y0, p.y0); put(p.s0, p.s1, p.y1, y1); s = p.s1; } put(s, s1, y0, y1);
}
const UPICT = { w_casement3: 1.5, w_casement2: 1, w_steel: 1.2, w_slider: 1.5, w_upvc: 1.5, w_shut: 1, w_plank: 1, w_arch: 1, w_strip: 3, w_factory: 2.4 };
export { FRAME as FRAMES };
/** window / door / gate / shutter in a hole. p: {s0,s1,y0,y1,layer,c,rec,light,grille,grC,sill,chh,band,flag,u1} */
export function opening(X, w, p, d, f) {
  const { o, c, near } = X, r = near ? p.rec ?? 0.1 : 0, dd = d - r; o.light = p.light || 0; o.flag = p.flag || 0; o.mat(L[p.layer], p.c ?? 0xffffff, p.k ?? 1); card(o, w, p.s0, p.s1, p.y0, p.y1, dd, p.u0 ?? 1 / 512, p.u1 ?? 511 / 512, p.v0 ?? 1 / 512, p.v1 ?? 511 / 512, near ? 0.96 : 0.9); o.light = 0; o.flag = 0; if (!near) { if (p.chh && X.lite) { o.mat(L.cement, p.chhC ?? 0xf0eee8); face(o, w, p.s0 - 0.15, p.s1 + 0.15, p.y1 + 0.1, p.y1 + 0.18, d + 0.4); } else if (p.chh) { o.mat(L.cement, p.chhC ?? 0xf0eee8); face(o, w, p.s0 - 0.15, p.s1 + 0.15, p.y1 + 0.1, p.y1 + 0.18, d + 0.45); flat(o, w, p.s0 - 0.15, p.s1 + 0.15, d, d + 0.45, p.y1 + 0.1, -1, 0.5, 0.7); flat(o, w, p.s0 - 0.15, p.s1 + 0.15, d, d + 0.45, p.y1 + 0.18, 1); } return; }
  use(o, p.rev || f); cheek(o, w, p.s0, dd, d, p.y0, p.y1, 1, 0.62, 0.9); cheek(o, w, p.s1, dd, d, p.y0, p.y1, -1, 0.62, 0.9); flat(o, w, p.s0, p.s1, dd, d, p.y1, -1, 0.5, 0.75); if (p.y0 > 0.02) flat(o, w, p.s0, p.s1, dd, d, p.y0, 1, 0.7, 1);
  if (p.grille) { c.mat(L[p.grille], p.grC); const W = p.s1 - p.s0, H = p.y1 - p.y0; card(c, w, p.s0, p.s1, p.y0, p.y1, d - 0.025, 0, Math.max(0.5, Math.round(W / 1.5 * 6) / 6), 0, Math.max(0.5, Math.round(H / 1.35 * 4) / 4), 1); }
  if (p.sill) { o.mat(L.cement, 0xf4f2ec); box(o, w, p.s0 - 0.06, p.s1 + 0.06, d, d + 0.07, p.y0 - 0.06, p.y0, F.NOBACK); }
  if (p.band != null) { o.mat(L.p_smooth, p.band); const q = 0.09, z = d + 0.03, m = F.NOBACK; box(o, w, p.s0 - q, p.s0, d, z, p.y0 - q, p.y1 + q, m); box(o, w, p.s1, p.s1 + q, d, z, p.y0 - q, p.y1 + q, m); box(o, w, p.s0, p.s1, d, z, p.y1, p.y1 + q, m); if (p.y0 > 0.5) box(o, w, p.s0, p.s1, d, z, p.y0 - q, p.y0 - (p.sill ? 0.006 : 0), m); /* the sill lies on it: not in one plane with its top */ }
  if (p.chh) { o.mat(L.cement, p.chhC ?? 0xf0eee8); box(o, w, p.s0 - 0.15, p.s1 + 0.15, d, d + 0.45, p.y1 + 0.1, p.y1 + 0.175, F.NOBACK, 1, 0.75); }
}
/** height that parts of neighbouring walls of one house differ by where they meet at a corner: in one plane they flicker */
export const hair = (b, w) => (w.i % 3 || (w.i && w.i === b.walls.length - 1 ? 3 : 0)) * 0.004;
/** railing / parapet along a wall-parallel line and round both ends. y = floor level */
export function railing(X, w, s0, s1, d0, d1, y, type, c, trim, f, ends = 3) {
  const { o, near } = X, cut = X.c; if (type === 'none' || s1 - s0 < 0.3) return; const sides = [];
  if (d1 - d0 > 0.25) { if (ends & 1) sides.push(new Wall(w.x(s0, d0), w.z(s0, d0), w.x(s0, d1), w.z(s0, d1))); if (ends & 2) sides.push(new Wall(w.x(s1, d1), w.z(s1, d1), w.x(s1, d0), w.z(s1, d0))); }
  const right = ends & 2 ? sides.at(-1) : null, cap = (q, u, d, y0, y1) => box(o, q, q === right ? u : 0, q === right ? q.L : q.L - u, d, 0.03, y0, y1, F.ALL); // the caps of the sides end where the one in front begins
  if (type === 'parapet' || type === 'parapetB') {
    if (X.lite) { use(o, type === 'parapetB' ? { layer: L.brick, c: 0xf0e2d6, k: 0.95 } : f); face(o, w, s0, s1, y, y + 0.94, d1); for (const q of sides) face(o, q, 0, q.L, y, y + 0.94, 0); return; }
    const H = 0.88, t = 0.11, g = type === 'parapetB' ? { layer: L.brick, c: 0xf0e2d6, k: 0.95 } : f; use(o, g); box(o, w, s0, s1, d1 - t, d1, y, y + H, F.FRONT | F.BACK); for (const [i, q] of sides.entries()) { use(o, g); face(o, q, 0, q.L, y, y + H, 0); if (near) { const b = new Wall(q.x(q.L, -t), q.z(q.L, -t), q.x(0, -t), q.z(0, -t)); face(o, b, 0, b.L, y, y + H, 0, 0.7); } void i; }
    o.mat(L.cement, trim); if (near) { box(o, w, s0 - 0.03, s1 + 0.03, d1 - t - 0.03, d1 + 0.03, y + H, y + H + 0.06, F.ALL); for (const q of sides) cap(q, 0.14, -t - 0.03, y + H, y + H + 0.06); } else { flat(o, w, s0, s1, d1 - t, d1, y + H, 1); } return;
  }
  const jali = type[0] === 'j', H = jali ? 0.9 : 0.98;
  if (X.lite) { if (type === 'glass') o.mat(L.s_glass, 0xffffff); else if (jali) o.mat(L[type === 'j_brick' ? 'brick' : 'cement'], type === 'j_brick' ? 0xe8d8cc : mix(trim, 0x8a8680, 0.35)); else o.mat(L.s_plain, type === 'r_steel' ? 0xb9bcbf : c); face(o, w, s0, s1, jali || type === 'glass' ? y : y + H - 0.07, y + H, d1); return; }
  if (!near) { if (jali) { o.mat(L[type === 'j_brick' ? 'brick' : 'cement'], type === 'j_brick' ? 0xe8d8cc : mix(trim, 0x8a8680, 0.35)); box(o, w, s0, s1, d1 - 0.08, d1, y, y + H, F.FRONT | F.BACK | F.TOP); for (const q of sides) face(o, q, 0, q.L, y, y + H, 0); } else if (type === 'glass') { o.mat(L.s_glass, 0xffffff); face(o, w, s0, s1, y + 0.05, y + H, d1); } else { o.mat(L.s_plain, type === 'r_steel' ? 0xb9bcbf : c); box(o, w, s0, s1, d1 - 0.04, d1, y + H - 0.05, y + H, F.FRONT | F.BACK | F.TOP); } return; }
  if (type === 'glass') {
    o.mat(L.s_plain, 0xc3c7ca); box(o, w, s0, s1, d1 - 0.07, d1 - 0.02, y + H - 0.02, y + H + 0.03, F.ALL); for (const q of sides) box(o, q, 0, q.L, -0.07, -0.02, y + H - 0.02, y + H + 0.03, F.ALL);
    const n = Math.max(1, Math.round((s1 - s0) / 1.2)); for (let i = 0; i <= n; i++) { const s = s0 + 0.045 + (s1 - s0 - 0.09) * i / n; box(o, w, s - 0.02, s + 0.02, d1 - 0.065, d1 - 0.025, y, y + H, F.SIDES | F.BACK); }
    o.mat(L.s_glass, 0xffffff); box(o, w, s0 + 0.02, s1 - 0.02, d1 - 0.05, d1 - 0.04, y + 0.06, y + H - 0.03, F.FRONT | F.BACK); for (const q of sides) box(o, q, 0.02, q.L, -0.05, -0.04, y + 0.06, y + H - 0.03, F.FRONT | F.BACK); return;
  }
  cut.mat(L[type], jali ? trim : type === 'r_steel' ? 0xffffff : c); const rep = jali ? 1.2 : 1.6, n = Math.max(0.5, Math.round((s1 - s0) / rep * 4) / 4), dd = jali ? [d1, d1 - 0.075] : [d1 - 0.04];
  for (const [i, e] of dd.entries()) { if (i) cut.tint(jali ? trim : c, 0.62); card(cut, w, s0, s1, y, y + H, e, 0, n, 0, jali ? 1 : 511 / 512); }
  for (const q of sides) { cut.tint(jali ? trim : type === 'r_steel' ? 0xffffff : c, 1); card(cut, q, 0, q.L, y, y + H, -0.04, 0, Math.max(0.5, Math.round(q.L / rep * 4) / 4), 0, jali ? 1 : 511 / 512); }
  if (jali) { o.mat(L.cement, trim); box(o, w, s0 - 0.02, s1 + 0.02, d1 - 0.11, d1 + 0.03, y + H, y + H + 0.07, F.ALL); for (const q of sides) cap(q, 0.11, -0.11, y + H, y + H + 0.07); for (const s of [s0, s1 - 0.12]) box(o, w, s, s + 0.12, d1 - 0.11, d1 + 0.02, y, y + H, F.ALL); }
  else { if (type === 'r_steel') o.mat(L.s_plain, 0xcfd2d4); else o.mat(L.s_plain, c); const r = type === 'r_steel' ? 0.025 : 0.02, yy = y + 0.955, e = d1 - 0.04; rod(o, w.x(s0, e), yy, w.z(s0, e), w.x(s1, e), yy, w.z(s1, e), r, 6); for (const q of sides) rod(o, q.x(0, -0.04), yy, q.z(0, -0.04), q.x(q.L, -0.04), yy, q.z(q.L, -0.04), r, 6); }
}
/** put parts side by side in a width: items [{w,...}] -> adds s0,s1. Drops from the end when it does not fit */
function lay(R, W, items, gap = 0.28) {
  items = items.slice(); let tot; while (items.length && (tot = items.reduce((a, i) => a + i.w, 0)) + gap * (items.length + 1) > W) items.pop(); if (!items.length) return []; const free = (W - tot) / (items.length + 1); if (R() < 0.5) items.reverse();
  let s = free * (0.7 + 0.6 * R()); const g = (W - tot - s) / items.length; for (const i of items) { i.s0 = s; i.s1 = s + i.w; s += i.w + g; } return items;
}
/** roof colours are read from the satellite picture, where everything looks darker than it is: to paint colour */
const sat = c => { let o = 0; for (const s of [16, 8, 0]) o |= Math.min(238, Math.round((c >> s & 255) * 1.35 + 6)) << s; return o; };
const lit = (R, p) => R() < p ? 1 + (R() * 254 | 0) : 0;
// ---------------------------------------------------------------- factories: colours and materials, the same for the near house and the one on the skyline
const BANDC = [0x2f5f9a, 0x8a3028, 0x2f6f4a, 0xb9631f, 0x53585d, 0x1f6d7a, 0xc39a2a, 0x6b3a2a];
/** several storeys (buildings_big.js works()) */
function worksLook(R, b) {
  const S = houseStyle(R, b, 'posh', true); S.age = 0.22 + R() * 0.55; const ph = 0.95 + R() * 0.25; const kind = pickW(R, ['brick', 24, 'cement', 18, 'paint', 36, 'export', b.h > 6 ? 24 : 8]), col = b.tint || jit(R, pick(R, [0xe8dcb8, 0xdfe3e2, 0xeae8e0, 0xbcd2de, 0xc9dabf, 0xe8cf92, 0xdcc0a8, 0xb9c4c9])), acc = jit(R, pick(R, BANDC)), f = kind === 'brick' ? brickFin(R) : kind === 'cement' ? cemFin(R) : kind === 'paint' ? paintFin(R, col, S.age) : fin(R() < 0.55 ? 's_acp' : 'p_smooth', jit(R, pick(R, [0xe9e9e6, 0xc9cdd0, 0xdcd6c8, 0xa9b0b5, 0xf0eee8]))), rest = kind === 'export' ? (R() < 0.5 ? cemFin(R) : paintFin(R, col, S.age)) : f;
  return { S, ph, kind, col, acc, f, rest };
}
/** a hall with a sheet roof (factory()) -> [kind of wall, finish] */
function shedWall(R, age) { const wallF = pickW(R, [0, 5, 1, 3, 2, 3, 3, 2]); return [wallF, wallF === 0 ? paintFin(R, jit(R, pick(R, [0xd9d2bf, 0xc9c6bb, 0xb9c4c4, 0xd9c49a, 0xd0b7a0, 0xc3d5df, 0xcfdcc6, 0xe6e4dc])), age) : wallF === 1 ? brickFin(R) : wallF === 2 ? cemFin(R) : fin('pbrick', jit(R, pick(R, [0xd9d2bf, 0xb7c6c9, 0xdccba0])))]; }
export { pick, pickW, mix, jit, fin, use, paintFin, brickFin, cemFin, cladFin, lay, lit, sat, PAINT, MODERN, ACCENT, GATE, TILEC, TANK, BRICKT, CEMT, FRAME, UPICT, BANDC, worksLook, shedWall };
