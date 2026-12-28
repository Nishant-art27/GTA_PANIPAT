// What makes the real bazaars of the city: cloths tied across the lane, clothes on hangers, dressed dummies, tables with folded clothes.
// KNOWN from the press picture of the Insar Bazaar (3 Nov 2026) and the report on it: yellow, blue and black cloths over the lane, clothes and dummies in front of the
// shops on both sides, goods take 1.5 to 1.8 m on each side of a lane of 8 m. ESTIMATE: where each cloth hangs and what stands in front of which shop.
// Everything here is part of the still geometry of the tile: no draw calls of its own.
import { K, Frame, ROOMS, shade } from './shops-geom.js';
import { grid, tube, bx, ball, P } from './shops-props.js';
import { rng } from './shops-data.js';
import { codeOf } from './shops-hours.js';
const pick = (r, L) => L[Math.floor(r() * L.length)], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), SKIN = [0xe2bf9c, 0xe2bf9c, 0xf1efe8, 0x2b2b2e, 0xcfae8c];
const LADIES = [0x0f7a78, 0x7a3f1e, 0xe6d2a4, 0xc01830, 0xdb9c14, 0x24519e, 0x6a2a78, 0x1c7d49, 0xd6347f, 0xf0e8da, 0x8f1f4a, 0x2f9aa8], GENTS = [0xf0eee8, 0x22365f, 0x1d1e22, 0x4f7fa8, 0x7d1a22, 0x44593a, 0xd2bb8c, 0x7f868c, 0xc7471c, 0x2a6a5a], KIDS = [0xf4b81c, 0xe23a5e, 0x2d8fd0, 0x4aa84a, 0xf28fb4, 0xf5f2ea, 0xe8641c], SHEETS = [0xffffff, 0xffe9c9, 0xd5e6ff, 0xffd3dc, 0xdff2d4, 0xf6dfff];
// cells of the picture 'bazaar' (shops-interiors.js): [x, y, w, h] in parts of the sheet
const c4 = (x, y, h) => [x * .25 + .004, y + .004, .242, h - .008], CELL = { suit: c4(0, 0, .5), dots: c4(1, 0, .5), bridal: c4(2, 0, .5), teal: c4(3, 0, .5), shirt: c4(0, .5, .25), tee: c4(1, .5, .25), check: c4(2, .5, .25), frock: c4(3, .5, .25), fold: c4(0, .75, .25), floral: c4(1, .75, .25), leheriya: c4(3, .75, .25) };
const TEX = () => [ROOMS.indexOf('bazaar'), 0, 0], uvIn = (c, u, v) => [c[0] + c[2] * clamp(u, 0, 1), c[1] + c[3] * clamp(v, 0, 1)];
// shapes from the hem up: [height below the hanger, half width, how far the front bulges]
const SHAPE = { kurta: { b: [[-1.04, .275, .05], [-.74, .24, .065], [-.44, .185, .065], [-.15, .197, .055], [-.03, .165, .03], [0, .07, .012]], arm: [[.155, -.015], [.2, -.14], [.262, -.57], [.325, -.53]] }, shirt: { b: [[-.68, .215, .05], [-.38, .205, .065], [-.14, .208, .055], [-.03, .175, .03], [0, .08, .012]], arm: [[.165, -.015], [.208, -.15], [.262, -.54], [.325, -.5]] }, tee: { b: [[-.66, .215, .05], [-.38, .205, .065], [-.14, .208, .055], [-.03, .175, .03], [0, .085, .012]], arm: [[.165, -.015], [.208, -.15], [.275, -.3], [.335, -.21]] }, frock: { b: [[-.6, .27, .08], [-.4, .2, .075], [-.25, .125, .05], [-.1, .135, .04], [0, .09, .015]], arm: [[.09, -.01], [.13, -.09], [.17, -.17], [.21, -.11]] } };
/** one piece of clothing on its hanger, seen from the front only: it hangs against a wall or in a row */
function garment(G, shape, cell, col, seed = 0) {
  const { b, arm } = SHAPE[shape], H = -b[0][0], hw = Math.max(...b.map(q => q[1])), C = CELL[cell], n = 5, rows = b.map(([y, w, z], i) => Array.from({ length: n }, (_, j) => { const t = j / (n - 1) * 2 - 1; return [t * w, y + (i ? 0 : .012 * Math.sin(seed + j * 2.1)), z * Math.sqrt(1 - t * t * .96) + (i < 2 ? .022 * Math.sin(seed * 1.7 + j * 2.6) : 0)]; }));
  const flat = rows.map(q => q.map(p => uvIn(C, .5 + p[0] / hw * .47, -p[1] / H))); grid(G, rows, col, TEX(), { k: K.TEX, uv: (i, j) => flat[Math.round(i * (rows.length - 1))][Math.round(j * (n - 1))] });
  for (const s of [-1, 1]) { const p = arm.map(([x, y], i) => [s * x, y, i > 1 ? .035 : .02]), uv = [uvIn(C, .1, .06), uvIn(C, .1, .2), uvIn(C, .1, .62), uvIn(C, .3, .6)]; G.quad(s > 0 ? [p[1], p[2], p[3], p[0]] : [p[2], p[1], p[0], p[3]], s > 0 ? [uv[1], uv[2], uv[3], uv[0]] : [uv[2], uv[1], uv[0], uv[3]], col, K.TEX, TEX()); }
}
/** what such a shop hangs out: [shape, cell, colours] */
function wares(trade, r) {
  const k = r(); if (/ladies|tailor|bangles/.test(trade)) return k < .42 ? ['kurta', 'suit', LADIES] : k < .7 ? ['kurta', 'dots', LADIES] : k < .86 ? ['kurta', 'bridal', [0xffffff]] : ['kurta', 'teal', [0xffffff]];
  if (/kids|uniform/.test(trade)) return k < .5 ? ['frock', 'frock', [0xffffff]] : k < .8 ? ['tee', 'tee', KIDS] : ['shirt', 'shirt', KIDS]; return k < .3 ? ['shirt', 'shirt', GENTS] : k < .5 ? ['shirt', 'check', [0xffffff, 0xffe2c2, 0xd9ecff]] : k < .74 ? ['tee', 'tee', GENTS] : k < .9 ? ['kurta', 'suit', GENTS] : ['kurta', 'suit', LADIES];
}
/** one below the other, tied to a pillar */
function chain(F, u, y, w, turn, r, ware, low) { const [shape, cell, C] = ware, H = -SHAPE[shape].b[0][0], step = H * (shape === 'kurta' ? .74 : .86); let c = Math.floor(r() * C.length); for (let k = 0; k < 5; k++) { const top = y - k * step; if (top - H < low) break; garment(F.sub(u + (r() - .5) * .03, top, w + k * .022, turn + (r() - .5) * .12), shape, cell, C[(c += 1 + Math.floor(r() * 2)) % C.length], r() * 6); } }
/** smooth body: rings from below, [height, half width, half depth, how far in front] */
const rings = (G, L, n, c, a, o) => grid(G, L.map(([y, x, z, f = 0]) => Array.from({ length: n + 1 }, (_, j) => { const t = -j / n * Math.PI * 2; return [Math.cos(t) * x, y, f + Math.sin(t) * z]; })), c, a, { wrap: true, pole: [0, 1, 0], ...o });
/** shop window dummy in a long suit, or in shirt and trousers */
function dummy(G, r, suit) {
  const S = pick(r, SKIN), H = suit ? 1.46 : 1.5, C = suit ? CELL[pick(r, ['suit', 'dots', 'bridal', 'teal', 'suit'])] : CELL[pick(r, ['shirt', 'tee', 'check'])], own = C === CELL.bridal || C === CELL.teal || C === CELL.check, c = own ? 0xffffff : pick(r, suit ? LADIES : GENTS), leg = suit ? (own ? 0xd9a83a : pick(r, [shade(c, .62), 0xf0e8da, 0x1d1e22, 0xc9a23a])) : pick(r, [0x1d1e22, 0x2a3f66, 0x6a5a44, 0x4a4f55]);
  rings(G, [[0, .17, .17], [.022, .17, .17], [.024, 0, 0]], 8, 0xd2d5d8, P(.3)); for (const s of [-1, 1]) tube(G, [[s * .06, .03, 0], [s * .085, suit ? .55 : .86, 0]], [suit ? .042 : .066, suit ? .075 : .1], 6, leg, P(.85));
  const lo = suit ? .44 : .78, L = suit ? [[lo, .265, .18], [.68, .225, .155], [.94, .165, .115], [1.06, .15, .11], [1.22, .175, .125, .01], [1.34, .18, .105], [1.42, .12, .075], [H, .05, .045]] : [[lo, .19, .125], [1.0, .175, .12], [1.18, .2, .125], [1.34, .205, .11], [1.45, .14, .08], [H, .06, .055]], hw = Math.max(...L.map(q => q[1]));
  const N = 10, uv = L.map(([y, x]) => Array.from({ length: N + 1 }, (_, j) => uvIn(C, .5 + Math.cos(-j / N * Math.PI * 2) * x / hw * .46, (H - y) / (H - lo)))); rings(G, L, N, c, TEX(), { k: K.TEX, uv: (i, j) => uv[Math.round(i * (L.length - 1))][Math.round(j * N)] });
  for (const s of [-1, 1]) { const w = suit ? .165 : .19; tube(G, [[s * w, H - .07, 0], [s * (w + .05), H - .28, .01], [s * (w + .07), H - .52, .05]], [.052, .046, .036], 6, own ? (C === CELL.bridal ? 0x8c1230 : C === CELL.teal ? 0x0f7472 : 0xb9c4d4) : c, P(.85)); }
  rings(G, [[H - .02, .046, .046], [H + .06, .044, .046], [H + .1, .06, .074, .012], [H + .17, .074, .09, .012], [H + .25, .07, .088, 0], [H + .31, .035, .045, -.005], [H + .322, 0, 0]], 8, S, P(.35));
  if (suit && r() < .7) { const q = own ? 0xe0b04a : pick(r, [shade(c, 1.5), 0xf0e6d4, 0xd9a83a, 0xc23a62]), y = H; for (const s of [-1, 1]) { const x = s * .115; for (const [a, b] of [[[y - .05, .09], [y - .28, .15]], [[y - .28, .15], [y - .8, .17]]]) G.quad([[x - .05, b[0], b[1]], [x + .05, b[0], b[1]], [x + .05, a[0], a[1]], [x - .05, a[0], a[1]]], null, q, K.CLOTH, [0, 220, 3]); } }
}
/** table with a cloth and piles of folded clothes */
function table(G, W, D, r) {
  const c = pick(r, [0xf0ece2, 0x24519e, 0xa3222a, 0x1c7d49, 0xe8e0cc]), h = .7 + r() * .08; G.box(-W / 2, W / 2, .06, h, -D / 2, D / 2, c, 'flrt', K.CLOTH, [0, 220, Math.floor(r() * 250)]);
  for (let x = -W / 2 + .05; x < W / 2 - .3;) { const w = .32 + r() * .08, q = h + .1 + r() * .3, u0 = r() * .5, C = CELL.fold, z0 = -D / 2 + .06, z1 = z0 + .3 + r() * .14, v = Math.min(1, (q - h) / .5), A = uvIn(C, u0, 0), B = uvIn(C, u0 + .45, v), uv = [[A[0], B[1]], B, [B[0], A[1]], A], t = pick(r, [0xffffff, 0xffe4d0, 0xdfe9ff]);
    G.face(x, x + w, h, q, z1, t, K.TEX, TEX(), undefined, uv); G.quad([[x, h, z0], [x, h, z1], [x, q, z1], [x, q, z0]], uv, t, K.TEX, TEX()); G.quad([[x + w, h, z1], [x + w, h, z0], [x + w, q, z0], [x + w, q, z1]], uv, t, K.TEX, TEX()); G.quad([[x, q, z1], [x + w, q, z1], [x + w, q, z0], [x, q, z0]], null, pick(r, [...LADIES, ...GENTS]), K.CLOTH, [0, 220, 7]); x += w + .03; }
}
const WEAR = /^(clothes|ladies|mens|kids|uniform|brandwear|tailor)$/, LINEN = /^(fabric|textile|bedding|decor|carpet|mattress)$/;
/** Goods of a cloth shop in one of the bazaars. F = frame of the front, X as in shops-geom.js. Only what fits between the wall and the road. */
export function dress(X, F, f, city) {
  const wear = WEAR.test(f.trade), linen = LINEN.test(f.trade); if (!wear && !linen || !f.day || f.arch === 'gate' || f.W < 1.8) return; const g = X.geo, r = rng(f.rs ^ 0x6b21), W = f.W, kb = X.kb, out = X.out, glass = f.arch === 'glass', top = f.oh - .02, own = wares(f.trade, r); f.dressed = true; g.belongs(f); // in the evening the shop takes its goods in (shops-hours.js)
  // on the pillars, one below the other
  for (const s of [0, 1]) { if (r() > (glass ? .55 : .85)) continue; const u = s ? W - .3 : .3, w = out + .04; if (wear) chain(F, u, top - .02, w, (s ? .22 : -.22) * r(), r, r() < .5 ? own : wares(f.trade, r), .28); else { const q = pick(r, ['floral', 'leheriya', 'floral']), c = pick(r, q === 'floral' ? SHEETS : [0xffffff, 0xffe0b0]); panel(F.sub(u, top, w, (s ? .15 : -.15) * r()), .42 + r() * .16, 1.45 + r() * .4, q, c, r() * 6); } }
  // a rail under the board, all along the front
  if (!glass && W > 2.2 && r() < .72) { const u0 = .72, u1 = W - .72, step = wear ? (own[0] === 'frock' ? .46 : .54) : .95, n = Math.max(1, Math.floor((u1 - u0) / step)), w = clamp(out + .16, .2, .4), y = top - .03; tube(F, [[.1, y + .03, w - .03], [W - .1, y + .03, w - .03]], .011, 3, 0xb9bec2, P(.35, 1)); let c = Math.floor(r() * 9);
    for (let i = 0; i < n; i++) { if (r() < .12) continue; const u = u0 + (u1 - u0) * (i + .5) / n; if (wear) { const q = own[0] === 'kurta' && n > 2 && r() < .3 ? wares('clothes', r) : own; garment(F.sub(u, y, w, (r() - .5) * .5), q[0], q[1], q[2][(c += 1 + Math.floor(r() * 3)) % q[2].length], r() * 6); } else panel(F.sub(u, y, w, (r() - .5) * .16), .74 + r() * .14, .95 + r() * .35, r() < .7 ? 'floral' : 'leheriya', pick(r, SHEETS), r() * 6); } }
  // on the ground
  const base = (f.stepW ?? out) + .05, room = kb - base, put = (u, w, q, make) => { const x = f.ox + f.rx * u + f.nx * w, z = f.oz + f.rz * u + f.nz * w; if (city.houseAt(x, z, f.b) >= 0 || city.owned(x, z)) return; const G = F.sub(u, 0, w, (r() - .5) * .5); make(G); X.occ.push([x, z, q]); if (g.mark) X.dayOf.push(codeOf(f.hr), -1, codeOf(f.hr), -1); (g.mark ? X.dayWalls : X.walls).push(x - f.rx * q * .7, z - f.rz * q * .7, x + f.rx * q * .7, z + f.rz * q * .7, 0, 1.2, x - f.nx * .15, z - f.nz * .15, x + f.nx * .15, z + f.nz * .15, 0, 1.2); };
  let left = .55, right = W - .55; if (wear && room > .42) { const n = W > 4 ? 3 : W > 2.6 ? 2 : 1, suit = own[0] === 'kurta' || /ladies/.test(f.trade); for (let i = 0; i < n; i++) if (r() < .8) { const u = i % 2 ? right : left; if (right - left < .5) break; if (i % 2) right -= .58; else left += .58; put(u, base + .2, .22, G => dummy(G, r, suit ? r() < .9 : r() < .25)); } }
  if (room > .72 && right - left > 1.5 && r() < .6) { const w = Math.min(1.7, (right - left) * .55), at = r() < .5 ? left + w / 2 - .2 : right - w / 2 + .2; put(at, base + .34, w * .5, G => table(G, w, .58, r)); }
  g.belongs(null);
}
/** a length of cloth, a bedsheet or a saree, hung up */
function panel(G, W, H, cell, col, seed) { const C = CELL[cell], n = 6, rows = [0, 1, 2].map(i => Array.from({ length: n }, (_, j) => [(j / (n - 1) - .5) * W, -H * (1 - i / 2), .035 + .03 * Math.sin(seed + j * 1.9) * (1 - i * .3)])); grid(G, rows, col, TEX(), { k: K.TEX, uv: (i, j) => uvIn(C, j, (1 - i) * .98) }); }
// ---------------------------------------------------------------- cloths across the lane
const SKY = [0xf0b31a, 0xf0b31a, 0xeaa414, 0x1f5cb4, 0x2a6cc4, 0x303238, 0x3b3e45, 0x1f5cb4, 0xf0b31a, 0xb9241f, 0xe9e2d0];
/** all cloths of the city, by tile: [{x, z, dx, dz: along the lane, w, a, b: metres to the wall on both sides, ya, yb, sag, ...}] */
function plan(city) {
  const out = new Map(), side = (x, z, nx, nz) => { for (let t = .6; t < 8; t += .2) { const h = city.houseAt(x + nx * t, z + nz * t); if (h >= 0) return { t: t - .1, h: city.b.h[h] }; } return null; };
  city.lanes.list.forEach((b, i) => { if (b.cloths) (b.lines ?? []).forEach((l, j) => {
    const r = rng(0x51ed27 + i * 7919 + j * 104729), cut = [0]; for (let k = 0; k + 3 < l.length; k += 2) cut.push(cut[cut.length - 1] + Math.hypot(l[k + 2] - l[k], l[k + 3] - l[k + 1])); const L = cut[cut.length - 1]; let s = 1.5 + r() * 5, row = 3 + Math.floor(r() * 5), hue = r();
    while (s < L - 2) {
      const w = 2.3 + r() * r() * 3.2, m = s + w / 2; s += w + .25 + r() * 1.3; if (--row < 0) { row = 3 + Math.floor(r() * 6); s += 5 + r() * 13; hue = r(); } if (m > L - 1.5) break; let k = 0; while (k < cut.length - 2 && cut[k + 1] < m) k++; const q = (m - cut[k]) / Math.max(cut[k + 1] - cut[k], .01), dx = l[2 * k + 2] - l[2 * k], dz = l[2 * k + 3] - l[2 * k + 1], D = Math.hypot(dx, dz) || 1, x = l[2 * k] + dx * q, z = l[2 * k + 1] + dz * q, ex = dx / D, ez = dz / D;
      const c = hue < .55 && r() < .5 ? 0xf0b31a : pick(r, SKY), v = [r(), r(), r(), r(), r(), r()]; const A = side(x, z, ez, -ex), B = side(x, z, -ez, ex); if (!A || !B || A.t + B.t < 3.2 || A.t + B.t > 13.5 || city.owned(x, z)) continue; const ya = Math.min(A.h + .7, 4.35 + v[0] * 1.5), yb = Math.min(B.h + .7, 4.35 + v[1] * 1.5); if (Math.min(ya, yb) < 4) continue;
      const S = A.t + B.t, sag = Math.min(.25 + S * .035 + v[2] * .35, Math.min(ya, yb) - 3.75), key = Math.floor(x / 250) + ',' + Math.floor(z / 250), one = { x, z, ex, ez, w, a: A.t, b: B.t, ya, yb, sag: Math.max(.1, sag), tilt: (v[3] - .5) * .7, c, seed: v[4] * 6.28, lamp: v[5] < .4 }; (out.get(key) ?? out.set(key, []).get(key)).push(one); }
  }); }); return out;
}
export function cloths(X, city) {
  if (!city.lanes || X.lod > 1) return; const L = (city.hung ??= plan(city)).get(Math.round(X.x0 / 250) + ',' + Math.round(X.z0 / 250)); if (!L) return; const near = X.lod === 0, N = near ? 8 : 3, M = near ? 3 : 1;
  for (const c of L) {
    X.geo = X.at(c.x, c.z); // frame: u across the lane, from the wall on the one side to the wall on the other; w along the lane
    const G = new Frame(X.geo, c.x - X.x0, 0, c.z - X.z0, c.ez, -c.ex), in0 = .3, u0 = -c.b + in0, u1 = c.a - in0, y = (p, q) => { const t = p * 2 - 1; return c.yb + (c.ya - c.yb) * p - c.sag * (1 - t * t) * (.85 + .3 * q) + c.tilt * (q - .5) * (.4 + .6 * p) + (near ? .05 * Math.sin(p * 11 + c.seed) * Math.sin(q * 6 + c.seed * 2) : 0) - .09 * Math.abs(Math.sin(q * Math.PI)); };
    const at = (i, j) => { const p = j / N, q = i / M; return [u0 + (u1 - u0) * p, y(p, q), (.5 - q) * c.w * (1 - .1 * Math.sin(p * Math.PI))]; }, up = Array.from({ length: M + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j) => at(i, j))), under = up.map(q => q.map(p => [p[0], p[1] - .012, p[2]])).reverse(), a = [0, 255, Math.floor(c.seed * 40)];
    grid(G, up, c.c, a, { k: K.CLOTH }); X.geo.wide = 1; grid(G, under, c.c, a, { k: K.CLOTH }); X.geo.wide = 0; if (!near) continue;
    for (const [i, j, e, h] of [[0, 0, -c.b, c.yb], [M, 0, -c.b, c.yb], [0, N, c.a, c.ya], [M, N, c.a, c.ya]]) { const p = at(i, j); tube(G, [p, [e, h + .12, p[2] * 1.12]], .009, 3, 0xa8997a, P(.9)); } // tied to the houses with cord
    if (c.lamp) { const m = at(0, N / 2), y1 = Math.max(3.3, m[1] - .45); tube(G, [m, [m[0], y1 + .05, m[2]]], .006, 3, 0x1c1c1e, P(.6)); ball(G, [m[0], y1, m[2]], [.045, .06, .045], 8, 0xffffff, [0, 0, 0], { k: K.LAMP }); }
  }
  for (const c of L) if (c.lamp) { X.lights.push(c.x, 3.3, c.z, .62, .6, .54, 7.5); X.lit.push(0); }
}
