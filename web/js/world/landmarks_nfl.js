// The boundary wall of National Fertilizers Limited, 4.2 km all round the plant, with two gates for the road, one for the siding and the two watch towers at the bend beside the railway (owner's video of 28 Dec 2026: Street View of June 2023).
// MEASURED: the line (outline of the plant in the open map, checked on the satellite picture; along the road in the north it stands 1.3 m beside our carriageway, as in the video), the places of the gates and of the yellow tower.
// FROM THE VIDEO: bays of brick with a plastered panel and a thin pier, height 3.1 m, iron Y with four wires and a coil, the notice at the corner, the towers, the lower wall with trees along the railway, the yellow and white kerb.
// ESTIMATED: that the sides nobody filmed (east, south, west) look the same, the look of the gates. The gates stand open: the roads of the plant can be ridden as before.
import { mat, board, rng } from './landmarks_geo.js';
const P = (c, r = 0.92, a = 0.5) => mat('plaster', c, r, 0, 0, a), B = (c, a = 0.6) => mat('brick', c, 0.94, 0, 0, a), BRICK = [B('#86604f'), B('#7b5848'), B('#8d6a58')], TOPB = B('#58443a', 0.8), PLAST = [P('#9a8b78', 0.95, 0.8), P('#8f8374', 0.95, 0.8), P('#a39683', 0.95, 0.7)], TOPP = P('#5b4e42', 0.96, 0.8), PIER = B('#63493e', 0.7), CAP = P('#6a5d50', 0.95, 0.6);
const IRON = mat('plaster', '#2e2d2e', 0.6, 0.5, 0, 0.4), WIRE = mat('plaster', '#8f9294', 0.45, 0.6, 0, 0.1), STEEL = mat('plaster', '#5d6266', 0.55, 0.5, 0, 0.5), LEG = P('#ab6446', 0.85, 0.4), CREAM = P('#dcbf74', 0.88, 0.4), ROOFC = P('#e3cd8e', 0.88, 0.3), GLASS = mat('plaster', '#23292c', 0.2, 0.1, 0, 0), SHEET = mat('sheet', '#c4c8c5', 0.6, 0.35, 0, 0.6), DARK = mat('sheet', '#3a3c3e', 0.7, 0.3, 0, 0.7), GREEN = P('#2f7d55', 0.7, 0.2), WHITE = P('#d6d3c8', 0.92, 0.8), YEL = P('#dba21c', 0.85, 0.4), BLUE = mat('sheet', '#4f83b8', 0.55, 0.3, 0, 0.4), GATE = mat('plaster', '#3f6f94', 0.55, 0.45, 0, 0.4), RED = P('#b3261c', 0.7, 0.2);
const HIGH = 3.1, T = 0.115, BAY = 5; // height, half thickness, one bay (brick, plaster, pier)
/** pieces of the wall, always clockwise round the plant (outside = left hand seen from above). low = the wall of the wood along the railway: no wire */
export const RUNS = {
  n1: [[-1333.2, 3218.4], [-1306.02, 3213.81], [-1297.19, 3214.29], [-1132.76, 3211.7], [-1085.37, 3210.11], [-950, 3206.19]], n2: [[-950, 3206.19], [-834.15, 3202.84], [-576.43, 3195.4], [-541.2, 3193.9], [-523.6, 3193.4]],
  e1: [[-523.6, 3193.4], [-515.4, 3456], [-509.4, 3611], [-503.4, 3611], [-502.2, 3680]], e2: [[-502.2, 3680], [-500.6, 3752], [-439.4, 3922], [-374.2, 4132], [-357.7, 4174.6], [-316.3, 4265], [-322.1, 4267.25]],
  s1: [[-326.9, 4269.1], [-341.3, 4274.7], [-356.6, 4278], [-437.5, 4177.2]], s2: [[-437.5, 4177.2], [-557.4, 4025.8], [-694.3, 3969.3], [-809.6, 3972.9]], s3: [[-809.6, 3972.9], [-1065.6, 3981.7], [-1285.8, 3986.2]],
  w1: [[-1303.7, 3987.9], [-1328.9, 3988.7], [-1327.3, 4059.6], [-1496.1, 4065.6], [-1501.6, 3994.1], [-1504.4, 3883.1]], w2: [[-1504.4, 3883.1], [-1443.3, 3627.9], [-1432.1, 3622.2], [-1351.8, 3619.1]], w3: [[-1351.8, 3619.1], [-1361.4, 3328.3], [-1345.7, 3326.9]], w4: [[-1337.6, 3309.4], [-1338.7, 3224.4], [-1333.2, 3218.4]],
  low: [[-534.45, 2921], [-531.3, 3012], [-526.75, 3163]],
};
/** what one landmark of the list builds */
const PART = { ne: ['n2'], nw: ['n1', 'w4'], east: ['e1'], se: ['e2', 's1'], south: ['s2', 's3'], sw: ['w1'], west: ['w2', 'w3'], wood: ['low'] };
/** a face with a given outside */
const face = (g, pts, n) => { const m = g.normal(pts); g.poly(m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0 ? [...pts].reverse() : pts, n); };
function wall(k, line, seed, low, note) {
  const R = rng(seed), H = low ? 2.45 : HIGH, any = a => a[Math.floor(R() * a.length)];
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, N = [uz, 0, -ux], I = [-uz, 0, ux], n = Math.max(1, Math.round(L / BAY)), l = L / n, at = (s, y, o) => [ax + ux * s + N[0] * o, y, az + uz * s + N[2] * o];
    k.block(...[at(0, 0, T + 0.05), at(L, 0, T + 0.05)].flatMap(p => [p[0], p[2]]), -0.6, H); k.block(...[at(0, 0, -T), at(L, 0, -T)].flatMap(p => [p[0], p[2]]), -0.6, H);
    for (let j = 0; j < n; j++) {
      const last = j === n - 1 && i === line.length - 2, s0 = j * l, s1 = s0 + l, m = at(s0 + l / 2, 0, 0), g = k.b(m[0], m[2]), h = H + (low ? (R() - 0.5) * 0.12 : 0), flip = R() < 0.3, w = l * (0.27 + 0.1 * R()), cut = note && last ? s1 : flip ? s0 + w : s1 - w /* the notice at the corner stands on a bay that is all plaster */, br = any(BRICK), pl = any(PLAST), side = note && last || flip;
      for (const [a, b, M, top] of side ? [[s0, cut, pl, TOPP], [cut, s1, br, TOPB]] : [[s0, cut, br, TOPB], [cut, s1, pl, TOPP]]) { if (b - a < 0.01) continue; const y = h - (M === pl ? 0.3 + 0.35 * R() : 0.16 + 0.14 * R()), q = (x0, x1, y0, y1) => face(g, [at(x0, y0, T), at(x1, y0, T), at(x1, y1, T), at(x0, y1, T)], N); g.use(M); q(a, b, -0.05, y); g.use(top); q(a, b, y, h); }
      g.use(br); face(g, [at(s0, -0.05, -T), at(s1, -0.05, -T), at(s1, h, -T), at(s0, h, -T)], I); g.use(CAP); face(g, [at(s0, h, T), at(s1, h, T), at(s1, h, -T), at(s0, h, -T)], [0, 1, 0]);
      if (j || !i) pier(k, at(s0, 0, 0), ux, uz, N, 0.13, h + 0.04); if (!low) wire(k, at, s0, s1, h, last);
    }
    if (i + 2 < line.length) { const [cx, cz] = line[i + 2], M = Math.hypot(cx - bx, cz - bz), vx = ux + (cx - bx) / M, vz = uz + (cz - bz) / M, V = Math.hypot(vx, vz) || 1; pier(k, [bx, 0, bz], vx / V, vz / V, [vz / V, 0, -vx / V], 0.2, H + 0.05); } else pier(k, [bx, 0, bz], ux, uz, N, 0.17, H + 0.05);
  }
}
/** a pier, standing out 9 cm on the outer side */
function pier(k, p, ux, uz, N, w, h) { const g = k.b(p[0], p[2]).use(PIER), at = (s, o, y) => [p[0] + ux * s + N[0] * o, y, p[2] + uz * s + N[2] * o], a = -T - 0.02, b = T + 0.09, q = (s, o, u, v, n) => face(g, [at(s, o, -0.05), at(u, v, -0.05), at(u, v, h), at(s, o, h)], n); q(-w, b, w, b, N); q(-w, a, w, a, N.map(v => -v)); q(-w, a, -w, b, [-ux, 0, -uz]); q(w, a, w, b, [ux, 0, uz]); face(g, [at(-w, a, h), at(w, a, h), at(w, b, h), at(-w, b, h)], [0, 1, 0]); }
/** iron Y on the pier, four straight wires and the coil over them. Only drawn near */
function wire(k, at, s0, s1, h, last) {
  const m = at((s0 + s1) / 2, 0, 0), g = k.d(m[0], m[2]); for (const s of last ? [s0, s1 - 0.05] : [s0]) { g.use(IRON).bar(at(s, h, 0), at(s, h + 0.2, 0), 0.045); for (const e of [-1, 1]) g.bar(at(s, h + 0.17, 0), at(s, h + 0.62, 0.34 * e), 0.04); }
  g.use(WIRE); for (const e of [-1, 1]) for (const t of [0.5, 0.94]) g.cyl(at(s0, h + 0.17 + 0.45 * t, 0.34 * e * t), at(s1, h + 0.17 + 0.45 * t, 0.34 * e * t), 0.006, 0.006, 3, false);
  const turns = Math.max(2, Math.round((s1 - s0) / 0.62)), q = turns * 9, r = 0.29, t = 0.0075, c = i => { const a = i / 9 * 2 * Math.PI; return [s0 + (s1 - s0) * i / q, Math.sin(a) * r, Math.cos(a) * r]; }; let was = -1;
  for (let i = 0; i <= q; i++) { const [s, y, o] = c(i), id = []; for (const [ds, dr] of [[-t, -t], [t, -t], [0, t]]) { const f = 1 + dr / r, p = at(s + ds, h + 0.5 + y * f, o * f), n0 = at(0, 0, 0), n1 = at(ds * 60, y / r * Math.sign(dr), o / r * Math.sign(dr)), d = [n1[0] - n0[0], n1[1], n1[2] - n0[2]], l = Math.hypot(...d) || 1; id.push(g.v(p[0], p[1], p[2], d[0] / l, d[1] / l, d[2] / l, 0, 0)); }
    if (was >= 0) for (let j = 0; j < 3; j++) { const a = was + j, b = was + (j + 1) % 3, e = id[j], f = id[(j + 1) % 3]; g.tri(a, b, f); g.tri(a, f, e); } was = id[0]; }
}
/** the yellow tower: four red legs, a gallery all round, a cabin, a flat roof with a high edge */
function tower(k, x, z) {
  const g = k.b(x, z); g.at(x, 0, z, 0, () => {
    for (const a of [-1.65, 1.65]) for (const b of [-1.65, 1.65]) g.use(LEG).box(a - 0.24, -0.05, b - 0.24, a + 0.24, 6.1, b + 0.24, 'tb'); g.use(LEG); for (const a of [-1.65, 1.65]) { g.box(-1.41, 2.9, a - 0.13, 1.41, 3.2, a + 0.13); g.box(a - 0.13, 2.9, -1.41, a + 0.13, 3.2, 1.41); }
    g.use(CREAM).box(-2.5, 6.1, -2.5, 2.5, 6.35, 2.5); for (const [a, b, c, d] of [[-2.5, -2.5, 2.5, -2.36], [-2.5, 2.36, 2.5, 2.5], [-2.5, -2.36, -2.36, 2.36], [2.36, -2.36, 2.5, 2.36]]) g.box(a, 6.35, b, c, 7.35, d, 'b');
    g.use(ROOFC).box(-1.6, 6.35, -1.6, 1.6, 9.2, 1.6, 'tb'); g.use(GLASS); for (const e of [-1, 1]) { g.box(-1.05, 7.45, e * 1.6, 1.05, 8.65, e * 1.63); g.box(e * 1.6, 7.45, -1.05, e * 1.63, 8.65, 1.05); } g.use(ROOFC).box(-2.45, 9.2, -2.45, 2.45, 9.85, 2.45);
    const d = k.d(x, z); d.at(x, 0, z, 0, () => { d.use(STEEL); for (const e of [-0.24, 0.24]) d.bar([e, 0, 1.3], [e, 6.1, 1.3], 0.05); for (let y = 0.35; y < 6; y += 0.33) d.bar([-0.24, y, 1.3], [0.24, y, 1.3], 0.03); for (const e of [-1, 1]) { d.use(CREAM).box(-0.04, 7.45, e * 1.63, 0.04, 8.65, e * 1.66); d.box(e * 1.63, 7.45, -0.04, e * 1.66, 8.65, 0.04); } });
  }); for (const a of [-1.65, 1.65]) for (const b of [-1.65, 1.65]) k.ring([[x + a - 0.24, z + b - 0.24], [x + a + 0.24, z + b - 0.24], [x + a + 0.24, z + b + 0.24], [x + a - 0.24, z + b + 0.24]], 0, 6.1); k.lamp(x, 8.9, z - 2.2, 0.7, 14, [1, 0.86, 0.6]);
}
/** the old steel tower beside it: lattice legs, a parapet of corrugated sheet, a hipped roof */
function lookout(k, x, z) {
  const g = k.b(x, z), F = 5.1, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], leg = (c, y) => { const r = 1.42 - 0.24 * y / F; return [c[0] * r, y, c[1] * r]; }; g.at(x, 0, z, 0.06, () => {
    g.use(STEEL); for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4]; g.bar(leg(a, -0.05), leg(a, F), 0.1); for (const [y0, y1] of [[0.2, 2.6], [2.6, F - 0.1]]) { g.bar(leg(a, y0), leg(b, y1), 0.05); g.bar(leg(b, y0), leg(a, y1), 0.05); g.bar(leg(a, y1), leg(b, y1), 0.06); } }
    g.use(DARK).box(-1.4, F, -1.4, 1.4, F + 0.1, 1.4); g.use(SHEET); for (const [a, b, c, d] of [[-1.4, -1.4, 1.4, -1.35], [-1.4, 1.35, 1.4, 1.4], [-1.4, -1.35, -1.35, 1.35], [1.35, -1.35, 1.4, 1.35]]) g.box(a, F + 0.1, b, c, F + 1.15, d);
    g.use(STEEL); for (const c of C) g.bar([c[0] * 1.33, F + 0.1, c[1] * 1.33], [c[0] * 1.33, F + 2.75, c[1] * 1.33], 0.07); for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4]; g.bar([a[0] * 1.33, F + 1.95, a[1] * 1.33], [b[0] * 1.33, F + 1.95, b[1] * 1.33], 0.04); } g.use(GREEN).box(0.1, F + 1.15, -1.36, 0.85, F + 2.6, -1.32); g.use(CREAM).box(-0.95, F + 1.15, -1.3, 0.0, F + 2.6, -1.26);
    const E = [[-1.85, -1.85], [1.85, -1.85], [1.85, 1.85], [-1.85, 1.85]], y = F + 2.65, top = [0, F + 3.4, 0]; g.use(DARK); for (let i = 0; i < 4; i++) { const a = E[i], b = E[(i + 1) % 4], q = [[a[0], y, a[1]], [b[0], y, b[1]], top]; face(g, q, g.normal(q)[1] > 0 ? g.normal(q) : g.normal([...q].reverse())); } face(g, E.map(p => [p[0], y, p[1]]), [0, -1, 0]);
  }); k.ring(C.map(c => [x + c[0] * 1.42, z + c[1] * 1.42]), 0, 6.2);
}
const NOTE = c => ({ border: '#4f8fae', bw: 0.022, ...c });
export function nfl(k, part) {
  PART[part].forEach((r, i) => wall(k, RUNS[r], 6100 + 37 * i + part.charCodeAt(0) * 7 + part.length, r === 'low', r === 'n2'));
  if (part === 'ne') {
    tower(k, -530.9, 3197.9); lookout(k, -536.4, 3196.6);
    // the notice at the corner, painted on the plaster: dip your lights at night; no posters and no writing on this wall
    const z = x => 3193.4 + (x + 523.6) * (3193.9 - 3193.4) / (-541.2 + 523.6), a = Math.PI + Math.atan2(0.5, 17.6), O = 0.03, put = (key, y, h, lines) => { const uv = k.signs.text(key, 3.3, h, 190, '#dfe0da', lines, NOTE()), x = -525.82; board(k.s(x, z(x)), uv, x, y, z(x) - T - O, a, 3.3, h, 0); };
    put('nfl1', 2.02, 0.68, [{ t: 'रात को डीपर का प्रयोग करें', s: 0.6, c: '#a5513c', w: 700 }]); put('nfl2', 1.02, 1.28, [{ t: 'इस दीवार पर पोस्टर लगाना', s: 0.34, c: '#a5513c', w: 700 }, { t: 'व लिखना सख्त मना है।', s: 0.34, c: '#a5513c', w: 700 }]);
  }
  if (part === 'wood') {
    // white parapets where the ramp of the small underpass ends, and the kerb of the bend
    const low = (p, q, y, M, w) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), g = k.b((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); g.use(M).at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, Math.atan2(q[0] - p[0], q[1] - p[1]), () => g.box(-w, -0.05, -l / 2, w, y, l / 2)); };
    for (const [p, q] of [[[-533.65, 2903.6], [-534.4, 2920.6]], [[-526.2, 2903.6], [-525.9, 2915]]]) { low(p, q, 0.68, WHITE, 0.14); k.block(p[0], p[1], q[0], q[1], -0.3, 0.68); }
    const K = [[-545.5, 3186.62], [-541.65, 3186.44], [-535.6, 3185.5], [-531.56, 3184.56], [-529.1, 3182.7], [-527.2, 3180.34], [-526.1, 3176.4], [-525.22, 3171.92], [-525.3, 3168.2]]; let n = 0; for (let i = 0; i + 1 < K.length; i++) { const p = K[i], q = K[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.round(l / 0.55)); k.block(p[0], p[1], q[0], q[1], -0.3, 0.24); for (let j = 0; j < m; j++) low([p[0] + (q[0] - p[0]) * j / m, p[1] + (q[1] - p[1]) * j / m], [p[0] + (q[0] - p[0]) * (j + 1) / m, p[1] + (q[1] - p[1]) * (j + 1) / m], 0.24, n++ % 2 ? YEL : WHITE, 0.09); }
  }
  /** a leaf of a gate, open: frame with upright bars, from p to q */
  const leaf = (p, q, h) => { const g = k.d(p[0], p[1]), l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(l / 0.16), at = (t, y) => [p[0] + (q[0] - p[0]) * t, y, p[1] + (q[1] - p[1]) * t]; g.use(GATE); for (const y of [0.12, h * 0.5, h]) g.bar(at(0, y), at(1, y), 0.06); for (let i = 0; i <= n; i++) g.bar(at(i / n, 0.12), at(i / n, h), i % n ? 0.025 : 0.08); g.poly([at(0, 0.12), at(1, 0.12), at(1, h * 0.5), at(0, h * 0.5)]); g.poly([at(1, 0.12), at(0, 0.12), at(0, h * 0.5), at(1, h * 0.5)]); k.block(p[0], p[1], q[0], q[1], 0, h); };
  const post = (x, z, h, w = 0.28) => { const g = k.b(x, z); g.use(CREAM).box(x - w, -0.05, z - w, x + w, h, z + w); g.use(RED).box(x - w - 0.05, h, z - w - 0.05, x + w + 0.05, h + 0.14, z + w + 0.05); k.ring([[x - w, z - w], [x + w, z - w], [x + w, z + w], [x - w, z + w]], 0, h); };
  if (part === 'nw') { // main gate at the western end: blue roof over both lanes, from the last pier to the guard house
    const x0 = -1343, x1 = -1335.6, z0 = 3308.4, z1 = 3323.6, y = 5.7, g = k.b(-1339, 3316); post(-1337.6, 3309.9, 3.6); g.use(STEEL); for (const [x, z, b] of [[-1342.2, 3308.9, 0], [-1336.2, 3309.2, 0], [-1341, 3323.1, 3.7], [-1337.6, 3323.3, 3.7]]) { g.bar([x, b, z], [x, y, z], 0.2); if (!b) k.ring([[x - 0.1, z - 0.1], [x + 0.1, z - 0.1], [x + 0.1, z + 0.1], [x - 0.1, z + 0.1]], 0, y); }
    for (const x of [x0 + 0.4, (x0 + x1) / 2, x1 - 0.4]) { g.bar([x, y + 0.05, z0], [x, y + 0.05, z1], 0.14); g.bar([x, y + 0.75, z0 + 0.4], [x, y + 0.75, z1 - 0.4], 0.1); for (let i = 0; i < 8; i++) { const a = z0 + (z1 - z0) * i / 8, b = z0 + (z1 - z0) * (i + 1) / 8; g.bar([x, i % 2 ? y + 0.72 : y + 0.08, a], [x, i % 2 ? y + 0.08 : y + 0.72, b], 0.05); } }
    g.use(BLUE).box(x0, y + 0.82, z0, x1, y + 0.92, z1); g.use(CREAM).box(x0 - 0.12, y - 0.1, z0, x0, y + 1.25, z1); const uv = k.signs.text('nflg', 12.4, 1.12, 90, '#f1ead2', [{ t: 'नेशनल फर्टिलाइज़र्स लिमिटेड, पानीपत', s: 0.44, c: '#1d3f86', w: 800 }, { t: 'NATIONAL FERTILIZERS LIMITED, PANIPAT', s: 0.34, c: '#1d3f86', w: 800 }]); board(k.s(x0, 3316), uv, x0 - 0.15, y + 0.58, 3316, -Math.PI / 2, 12.4, 1.12, 1.5);
    for (const z of [3311.5, 3316.3, 3321]) k.lamp(-1339.4, y - 0.3, z, 0.9, 10); leaf([-1336.9, 3309.2], [-1337.0, 3301.4], 2.3); }
  if (part === 'sw') { post(-1303.75, 3987.9, 3.4); leaf([-1303.5, 3987.3], [-1303.9, 3981.9], 2.3); k.lamp(-1303.6, 3.8, 3987.6, 0.8, 10); }
  if (part === 'se') { leaf([-322.3, 4267], [-323.3, 4262.2], 2.2); leaf([-327.1, 4268.9], [-328.1, 4264.1], 2.2); }
}
