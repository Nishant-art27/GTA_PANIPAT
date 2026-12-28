// The Sabzi Mandi along the Anaj Mandi Road (owner's video, Street View of June 2023, and the satellite picture of 13 Feb 2025): behind the carts at the edge of the road stand rows of shacks, poles with tarpaulins and old tin,
// under them tables with vegetables, plastic crates and sacks. MEASURED on the satellite picture: where the rows run and how deep they are (west side z 2286 to 2418, about 19 m deep; east side z 2296 to 2406, one row).
// ESTIMATED: every single shack, its colour and what lies in it. The sellers with their carts in front come from the bazaars (web/data/bazaars.json, traffic/bazaar.js).
import { mat, rng } from './landmarks_geo.js';
const P = (c, r = 0.92, a = 0.5) => mat('plaster', c, r, 0, 0, a), POLE = P('#8a6f48'), WOOD = P('#7a5b3a', 0.95, 0.8), IRON = mat('plaster', '#6a6c6b', 0.6, 0.5, 0, 0.6), TIN = [mat('sheet', '#8c9296', 0.6, 0.35, 0, 0.8), mat('sheet', '#7d6a58', 0.8, 0.25, 0, 0.9)], JUTE = P('#a88f63', 0.97, 0.6), BULB = mat('plaster', '#ffe2ac', 0.4, 0, 15, 0);
const TARP = ['#3f6a9c', '#5680ab', '#c2a24a', '#b3954a', '#45474b', '#696b6b', '#b5b1a3', '#6b6f72', '#9c6a42', '#55775d', '#3a5a84', '#8d8a7e'].map(c => P(c, 0.82, 0.95)), CRATE = ['#3c62a0', '#c09c38', '#3f7a52', '#a0442f', '#2c2f33'].map(c => P(c, 0.65, 0.6)), VEG = [['#a5382a', 0.13, 0], ['#a85a34', 0.13, 0], ['#74404f', 0.12, 0], ['#a08762', 0.12, 0], ['#a08762', 0.13, 0], ['#55703a', 0.17, 1], ['#6f8a4a', 0.18, 1], ['#c2bfa2', 0.15, 1], ['#bb7633', 0.12, 0], ['#476032', 0.17, 1], ['#4b3350', 0.12, 0]].map(([c, h, leaf]) => [mat(leaf ? 'clump' : 'stone', c, 0.85, 0, 0, 0.2), h]);
/** rows: first corner, direction along the row (z grows), how the front looks (-1 west side looks east .. ) */
const ROWS = [{ x: z => -474.6 + (z - 2286) * 0.0245, z0: 2287, z1: 2417, f: 1, d: 3.1 }, { x: z => -482.4 + (z - 2286) * 0.0245, z0: 2288, z1: 2414, f: 1, d: 3.0 }, { x: z => -450.5 + (z - 2286) * 0.0112, z0: 2297, z1: 2405, f: -1, d: 1.7, j: 0.15 }];
export function sabzi(k) {
  const R = rng(20250213), any = a => a[Math.floor(R() * a.length)];
  /** a heap: a low cone with a round top, n sides */
  const heap = (g, x, y, z, r, h, m) => g.use(m).lathe(x, z, [[r, y], [r * 0.86, y + h * 0.42], [r * 0.58, y + h * 0.76], [r * 0.26, y + h * 0.95], [0.012, y + h]], 9);
  const crate = (g, x, y, z, a, m) => g.at(x, y, z, a, () => { g.use(m).box(-0.27, 0, -0.19, 0.27, 0.27, 0.19, 'bt'); g.box(-0.24, 0.0, -0.16, 0.24, 0.2, 0.16, 'blrfk'); });
  for (const q of ROWS) for (let z = q.z0; z < q.z1 - 2.6;) {
    const w = 3.0 + 1.9 * R(), gone = R(); if (gone < 0.08) { z += 2.2 + 1.6 * R(); continue; } const zc = z + w / 2, X = q.x(zc) + (R() - 0.5) * (q.j ?? 0.5), d = q.d * (0.88 + 0.24 * R()), F = q.f, a = (R() - 0.5) * 0.07, h0 = 2.25 + 0.35 * R(), h1 = h0 - 0.2 - 0.25 * R(), g = k.b(X, zc), e = k.d(X, zc); z += w + 0.25 + 0.7 * R();
    // local frame: x to the front (street), z along the row
    const S = Math.sin(a), C = Math.cos(a), W = (x, y, zz) => [X + (x * C + zz * S) * F, y, zc + zz * C - x * S], ang = F > 0 ? a : Math.PI - a, box = (G, x0, y0, z0, x1, y1, z1, skip = '') => G.at(X, 0, zc, ang, () => G.box(x0, y0, F > 0 ? z0 : -z1, x1, y1, F > 0 ? z1 : -z0, skip));
    for (const [x, zz, h] of [[d / 2, -w / 2, h0], [d / 2, w / 2, h0 + 0.1 * R()], [-d / 2, -w / 2, h1], [-d / 2, w / 2, h1]]) { const p = W(x, 0, zz); g.use(R() < 0.75 ? POLE : IRON).cyl(p, [p[0] + (R() - 0.5) * 0.08, h, p[2]], 0.035, 0.03, 5, false); }
    // the roof: a tarpaulin that sags between the poles and hangs over in front, or two sheets of old tin
    const o = 0.32, tin = R() < 0.24, m = tin ? any(TIN) : any(TARP); g.use(m); const n = tin ? 1 : 3, yy = (u, v) => h1 + (h0 - h1) * u - (tin ? 0 : 0.17 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)) + 0.03, pt = (u, v) => W(-d / 2 - o * 0.4 + (d + o * 1.4) * u, yy(u, v), -w / 2 - 0.15 + (w + 0.3) * v);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const c = [pt(i / n, j / n), pt((i + 1) / n, j / n), pt((i + 1) / n, (j + 1) / n), pt(i / n, (j + 1) / n)], N = g.normal(c), up = N[1] > 0 ? c : [...c].reverse(); g.poly(up); g.poly([...up].reverse()); }
    if (!tin) for (let j = 0; j < 3; j++) { const p = pt(1, j / 3), r = pt(1, (j + 1) / 3), l = 0.22 + 0.16 * R(), c = [[p[0], p[1] - l, p[2]], [r[0], r[1] - l, r[2]], r, p]; g.poly(c); g.poly([...c].reverse()); }
    // one side or the back closed with a cloth or a plank wall
    if (R() < 0.55) { const s = R() < 0.6 ? 0 : R() < 0.5 ? -1 : 1, M = any(TARP), y1 = h1 - 0.12, c = s ? [W(-d / 2, 0.15, s * w / 2), W(d / 2 - 0.5, 0.15, s * w / 2), W(d / 2 - 0.5, y1, s * w / 2), W(-d / 2, y1, s * w / 2)] : [W(-d / 2, 0.1, -w / 2), W(-d / 2, 0.1, w / 2), W(-d / 2, y1, w / 2), W(-d / 2, y1, -w / 2)]; g.use(M).poly(c); g.poly([...c].reverse()); }
    // the table in front with the vegetables, or a plank on crates; some shacks are packed up under a cloth
    const T = d / 2 - 0.62, ty = 0.55 + 0.22 * R(), l = w / 2 - 0.25; k.ring([W(T - 0.45, 0, -l), W(T + 0.45, 0, -l), W(T + 0.45, 0, l), W(T - 0.45, 0, l)].map(p => [p[0], p[2]]), 0, ty + 0.1);
    g.use(WOOD); box(g, T - 0.45, ty - 0.06, -l, T + 0.45, ty, l); for (const s of [-1, 1]) box(g, T - 0.4, 0, s * (l - 0.12) - 0.05, T + 0.4, ty - 0.06, s * (l - 0.12) + 0.05, 'bt');
    if (R() < 0.14) { const M = any(TARP), p = W(T, ty, 0); g.use(M); box(g, T - 0.42, ty, -l * 0.9, T + 0.42, ty + 0.34, l * 0.9, 'b'); void p; }
    else { const m2 = Math.max(3, Math.round(2 * l / 0.62)); for (let i = 0; i < m2; i++) for (const row of [-0.2, 0.2]) { const [M, h] = any(VEG), p = W(T + row, 0, -l + 0.3 + (2 * l - 0.6) * i / (m2 - 1)); heap(e, p[0], ty + 0.004, p[2], 0.22 + 0.06 * R(), h * (0.8 + 0.5 * R()), M); } }
    if (R() < 0.5) { const p = W(d / 2 - 0.35, h0 - 0.42, (R() - 0.5) * w * 0.5); e.use(BULB).lathe(p[0], p[2], [[0.012, p[1] - 0.05], [0.045, p[1]], [0.012, p[1] + 0.06]], 6); e.use(IRON).cyl([p[0], p[1] + 0.05, p[2]], [p[0], h0 - 0.02, p[2]], 0.006, 0.006, 3, false); k.lamp(p[0], p[1], p[2], 0.75, 5.5, [1, 0.86, 0.62]); }
    // crates and sacks behind and beside it
    const M = any(CRATE), side = R() < 0.5 ? -1 : 1; for (let i = 0; i < 2 + Math.floor(3 * R()); i++) for (let y = 0, t = 1 + Math.floor(4 * R()); y < t; y++) { const p = W(-d / 2 + 0.45 + 0.02 * y, 0, side * (w / 2 - 0.4 - 0.58 * i)); crate(e, p[0], y * 0.275, p[2], ang + Math.PI / 2 + (R() - 0.5) * 0.12, R() < 0.8 ? M : any(CRATE)); }
    for (let i = 0; i < Math.floor(4 * R()); i++) { const p = W(-0.35 + 0.5 * R(), 0, -side * (w / 2 - 0.5 - 0.52 * i)); e.use(JUTE).lathe(p[0], p[2], [[0.2, 0], [0.27, 0.12], [0.26, 0.48], [0.16, 0.66], [0.10, 0.72], [0.012, 0.73]], 7); }
    if (R() < 0.35) { const [Mv, h] = any(VEG), p = W(d / 2 + 0.55, 0, (R() - 0.5) * w * 0.6); e.use(JUTE); heap(e, p[0], 0, p[2], 0.42, h * 1.6, Mv); }
  }
}
