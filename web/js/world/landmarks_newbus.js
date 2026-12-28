// The main bus stand of Panipat in Sewah, in use since July 2023 (OSM way 1318750311, operator Haryana Roadways).
// Measured on the satellite picture (0.5 to 1 m): outlines of the hall, the two end blocks, the porch, the two-wheeler sheds and the boundary wall, column grid, joints and stair head on the roof, places of the parked buses and cars.
// Height of the hall about 5.5 m: height raster of 2023, good to about 1.5 m. ESTIMATED: all fronts, colours, the inside, lettering, bay numbers, lamp masts.
import { HALL } from './landmarks_lines.js'; import { M, highMast, shrub, tube, fan, bench, water, stall, clock, board, mat, lit, tint } from './landmarks_props.js';
const PI = Math.PI;
/** hall: centre, turn, half width (east-west), half length (north-south), floor, ceiling, roof */
export { HALL };
export const NORTH = [[1094.4, 5294.2], [1104, 5303.4], [1104.4, 5317.1], [1099.8, 5317.1], [1099.7, 5311.7], [1098.8, 5311.5], [1095.9, 5314.9], [1089.1, 5307.2], [1091.5, 5304.8], [1087.8, 5301.1]];
export const SOUTH = [[1101, 5408.6], [1105.7, 5408.6], [1106, 5421.2], [1096.8, 5433.8], [1089.6, 5426.5], [1092.9, 5423.1], [1090, 5420], [1096.2, 5412.9], [1099.4, 5416], [1101, 5413.8]];
/** boundary wall, open in the east between its two ends: there the buses drive in and out */
export const FENCE = [[1216.5, 5381], [1216.2, 5367], [1213.6, 5340], [1204.2, 5301], [1200.5, 5260.5], [1066.3, 5260.5], [1066.5, 5340], [1067.7, 5392], [1067.7, 5443], [1074.5, 5453], [1187, 5453], [1197, 5446], [1201.4, 5436], [1202, 5400]];
export const YARD = [[1067.9, 5301], [1204, 5301], [1213.2, 5340], [1216, 5367], [1216.4, 5381.5], [1239.6, 5381.5], [1243.2, 5397], [1202, 5399.5], [1201.2, 5436], [1197, 5445.6], [1187, 5452.6], [1074.8, 5452.6], [1068, 5443]];
export function newbus(k) {
  const { x: cx, z: cz, a: A, w: W, l: L, f: F, h: H, t: T } = HALL, ca = Math.cos(A), sa = Math.sin(A), P = (x, z) => [cx + x * ca + z * sa, cz - x * sa + z * ca], g = k.b(cx, cz), d = k.d(cx, cz), s = k.s(cx, cz);
  const COL = [-12, -4.2, 3.3, 10.5], ROW = Array.from({ length: 19 }, (_, i) => -43.85 + 4.878 * i), R0 = -12.7, R1 = -4.2, blue = '#1f4f8f', post = mat('plaster', '#d9d3c4', 0.9, 0, 0, 0.55), body = mat('plaster', '#ddd3bd', 0.92, 0, 0, 0.55), trim = mat('plaster', '#9d4a35', 0.9, 0, 0, 0.5), shut = mat('sheet', '#7f8a90', 0.5, 0.4, 0, 0.6), room = tint(lit(M.room, 0.42), '#cdbb95'); // light behind the counters, warm and not blown out at night
  // ---- ground: dusty concrete of the yard, garden and hedge strip in the south
  g.use(mat('concrete', '#847b6b', 0.95, 0, 0, 0.85)).prism(YARD, 0, 0.012, { sides: null }); k.paved(YARD);
  for (const r of [[[1110, 5414], [1137, 5413], [1145, 5420], [1177, 5420], [1177, 5431], [1110, 5431]], [[1138, 5443.4], [1186, 5443.4], [1191, 5446.5], [1186.6, 5451], [1138, 5451]]]) { g.use(M.grass).prism(r, 0, 0.05, { sides: M.kerb }); for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; g.use(M.kerb).bar([a[0], 0.08, a[1]], [b[0], 0.08, b[1]], 0.15, 0.16); } }
  // ---- boundary wall
  for (let i = 0; i + 1 < FENCE.length; i++) { const a = FENCE[i], b = FENCE[i + 1]; g.use(M.cream).bar([a[0], 1.0, a[1]], [b[0], 1.0, b[1]], 0.23, 2.0); g.use(M.pale).bar([a[0], 2.04, a[1]], [b[0], 2.04, b[1]], 0.34, 0.08); k.block(...a, ...b, 0, 2.1); }
  for (const p of [FENCE[0], FENCE[FENCE.length - 1]]) { g.use(M.cream).box(p[0] - 0.35, 0, p[1] - 0.35, p[0] + 0.35, 2.9, p[1] + 0.35, 'b'); g.use(M.pale).box(p[0] - 0.45, 2.9, p[1] - 0.45, p[0] + 0.45, 3.05, p[1] + 0.45); }
  // ---- hall: slab, roof with parapet, joints, column stubs, stair head
  g.at(cx, 0, cz, A, () => {
    g.use(M.slab).box(-W, 0, -L, W, F, L, 'b'); g.use(mat('plaster', '#d3a321', 0.7, 0, 0, 0.6)).box(W, 0.04, -L, W + 0.02, F, L, 'wb'); g.use(M.pale).box(-W, H, -L, W, T, L, 't'); g.use(M.roof).box(-W + 0.2, T - 0.02, -L + 0.2, W - 0.2, T + 0.04, L - 0.2, 'b');
    g.use(post); for (const [a, b] of [[[-W, -L], [W, -L]], [[W, -L], [W, L]], [[W, L], [-W, L]], [[-W, L], [-W, -L]]]) g.bar([a[0], T + 0.4, a[1]], [b[0], T + 0.4, b[1]], 0.24, 0.9); g.use(M.pale); for (const i of [6, 12]) g.box(-W + 0.2, T, ROW[i] - 0.45, W - 0.2, T + 0.5, ROW[i] + 0.45, 'b');
    for (const [i, z] of ROW.entries()) for (const x of COL) { const top = i < 7 || i > 9 || x > -4; if (top) g.use(M.pale).box(x - 0.17, T + 0.04, z - 0.17, x + 0.17, T + 0.6, z + 0.17, 'b'); if (x > 0) { g.use(post).box(x - 0.22, F, z - 0.22, x + 0.22, H, z + 0.22, 'tb'); g.use(trim).box(x - 0.235, F, z - 0.235, x + 0.235, 1.25, z + 0.235, 'b'); } }
    g.use(post); for (const [a, b] of [[[-12.2, -10.5], [-3.2, -10.5]], [[-3.2, -10.5], [-3.2, -4.9]], [[-12.2, -4.9], [-12.2, -10.5]]]) g.bar([a[0], T + 0.6, a[1]], [b[0], T + 0.6, b[1]], 0.23, 1.2); g.use(mat('plaster', '#d8b377', 0.9, 0, 0, 0.5)).box(-12.2, T, -4.9, -3.2, T + 2.7, -0.7, 'bt'); g.use(M.roof).box(-12.4, T + 2.7, -5.1, -3, T + 2.85, -0.5);
    g.use(M.black); for (const x of [-10.2, -7.6]) { g.cyl([x, T + 2.85, -2.8], [x, T + 4.1, -2.8], 0.72, 0.72, 14); g.cyl([x, T + 4.1, -2.8], [x, T + 4.35, -2.8], 0.72, 0.3, 14); }
    // rooms along the west side, passage in the middle behind the porch
    const bays = (n, off, f) => Array.from({ length: n }, (_, i) => f(i, off + i * 4.878));
    for (const [z0, z1, j] of [[-L + 0.25, -1.3, 0], [8.3, L - 0.25, 1]]) {
      const n = Math.floor((z1 - z0) / 4.878), off = (z1 - z0 - n * 4.878) / 2; g.use(body);
      g.wall([R1, z0], [R1, z1], F, H, bays(n, off, (i, q) => (i + j) % 3 === 2 ? { s0: q + 0.5, s1: q + 4.4, y0: F + 0.02, y1: 3, back: (i & 1) ? shut : room, frame: M.frame, cols: 1, d: 0.35 } : { s0: q + 0.7, s1: q + 4.2, y0: 1.15, y1: 2.8, back: room, frame: M.frame, cols: 3, d: 0.3, sill: M.slab }));
      g.wall([R0, z1], [R0, z0], 0, H, bays(n, off, (i, q) => ({ s0: q + 1.2, s1: q + 3.7, y0: 1.3, y1: 2.9, back: (i % 3) ? M.glass : M.glassLit, frame: M.frame, cols: 3, d: 0.2, sill: M.pale, shade: M.pale, shadeD: 0.5 }))); g.wall([R0, z0], [R1, z0], 0, H); g.wall([R1, z1], [R0, z1], F, H);
      g.use(mat('plaster', blue, 0.6, 0, 0, 0.3)).box(R1, 3.25, z0 + 0.1, R1 + 0.1, 3.95, z1 - 0.1, 'w'); k.ring([P(R0, z0), P(R1, z0), P(R1, z1), P(R0, z1)], 0, H);
    }
    g.use(trim).box(R0 - 0.02, 0, -L + 0.25, R0, 0.6, -1.3, 'e').box(R0 - 0.02, 0, 8.3, R0, 0.6, L - 0.25, 'e');
    // porch where cars set people down
    g.use(M.pale).box(-20.75, 4.0, -0.55, -W, 4.45, 7.55, 't'); g.use(M.roof).box(-20.6, 4.4, -0.4, -W, 4.5, 7.4, 'b'); g.use(trim).box(-20.8, 4.0, -0.6, -20.7, 4.7, 7.6).box(-20.8, 4.0, -0.65, -W, 4.7, -0.55).box(-20.8, 4.0, 7.55, -W, 4.7, 7.65); g.use(post); for (const z of [-0.15, 7.15]) g.box(-20.5, 0, z - 0.25, -20, 4, z + 0.25, 'tb');
    // lines of the bus bays
    g.use(mat('plaster', '#d4d0c2', 0.8, 0, 0, 0.8)); for (const z of ROW) g.box(W + 0.4, 0, z - 0.06, W + 12, 0.02, z + 0.06, 'b');
  });
  for (const z of ROW) for (const x of COL) if (x > 0) { const p = P(x, z); k.block(p[0] - 0.22, p[1], p[0] + 0.22, p[1], 0, H); k.block(p[0], p[1] - 0.22, p[0], p[1] + 0.22, 0, H); } for (const z of [-0.15, 7.15]) { const p = P(-20.25, z); k.block(p[0] - 0.25, p[1], p[0] + 0.25, p[1], 0, 4); k.block(p[0], p[1] - 0.25, p[0], p[1] + 0.25, 0, 4); }
  k.floor([P(-W, -L), P(W, -L), P(W, L), P(-W, L)].map(p => [p[0], F, p[1]]));
  // ---- the two end blocks
  for (const r of [NORTH, SOUTH]) {
    for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor((l - 0.8) / 3.1), q0 = (l - n * 3.1) / 2, o = []; for (let j = 0; j < n; j++) o.push({ s0: q0 + j * 3.1 + 0.6, s1: q0 + j * 3.1 + 2.5, y0: 1.2, y1: 2.8, back: (i + j) % 3 ? M.glass : M.glassLit, frame: M.frame, cols: 2, d: 0.2, sill: M.pale, shade: M.pale, shadeD: 0.45 }); g.use(body).wall(a, b, 0, T + 0.7, o); g.use(trim).band([a, b], 0, 0.6, 0.02); g.use(M.pale).band([a, b], T - 0.35, T, 0.1); g.use(post).bar([a[0], T + 0.72, a[1]], [b[0], T + 0.72, b[1]], 0.3, 0.1); }
    g.use(M.roof).prism(r, T - 0.1, T, { sides: null }); k.ring(r, 0, T);
  }
  // ---- sheds for two-wheelers, west of the hall
  for (const [i, z] of [5327.4, 5330, 5332.9, 5336, 5339.4].entries()) { const x0 = [1072.4, 1072, 1071.2, 1071, 1071.4][i], x1 = [1081, 1082, 1080.8, 1080.8, 1081][i]; g.use(M.under).sheet([[x0, 2.45, z + 1.2], [x1, 2.45, z + 1.2], [x1, 2.75, z - 1.2], [x0, 2.75, z - 1.2]], 0.03, M.galva); g.use(M.galva); for (const x of [x0 + 0.3, (x0 + x1) / 2, x1 - 0.3]) { g.cyl([x, 0, z - 1.1], [x, 2.72, z - 1.1], 0.04, 0.04, 6, false); k.block(x - 0.05, z - 1.1, x + 0.05, z - 1.1, 0, 2.7); } for (let j = 0; j < 9; j++) if ((i * 7 + j * 5) % 11 < 7) k.park(['bike', 'scooter', 'bike2', 'scooter2'][(i + j) % 4], x0 + 0.9 + j * 0.98, z + 0.15, j % 3 ? 180 : 0); }
  // ---- buses and cars where they stood on the picture
  for (const i of [0, 1, 8, 10, 12, 15]) { const p = P(W + 5.9, ROW[i] + 2.44); k.park('bus', p[0], p[1], 270); } for (const [i, x] of [1155.3, 1158.9, 1162.4, 1165.9, 1169.4, 1173, 1176.5, 1180.1, 1183.6, 1187.1, 1190.7].entries()) k.park('bus', x, 5309.6, i % 4 === 2 ? 0 : 180);
  for (const [x, z, h] of [[1175.4, 5328, 90], [1172.4, 5331.7, 268], [1172.6, 5335.2, 91], [1175, 5348.4, 82], [1180, 5353, 97], [1181.4, 5356.9, 95], [1180, 5362, 272], [1152.4, 5366.5, 81], [1154.8, 5372.6, 94], [1205, 5342.7, 90], [1206.2, 5349.5, 89], [1208, 5354, 84], [1143.6, 5410.6, 168], [1162.4, 5413, 180]]) k.park('bus', x, z, h);
  const cars = ['swift', 'dzire', 'bolero', 'alto', 'wagonr', 'brezza', 'ertiga', 'i20', 'creta', 'baleno', 'scorpio', 'venue']; let n = 0; const car = (x, z, h) => k.park(cars[n++ * 5 % 12], x, z, h);
  for (const z of [5346, 5348.9, 5351.7, 5357.2, 5361.3, 5364, 5366.7, 5369.5, 5372.3, 5385.6, 5388.6, 5391.4, 5396.7, 5421.8, 5424.6, 5427.6, 5432, 5434.8, 5437.5]) car(1074.4, z, n % 3 ? 270 : 90); for (const [x, z] of [[1087.4, 5407.2], [1086.4, 5414.8], [1087, 5417.7]]) car(x, z, 90); for (const x of [1089.7, 1092.2, 1094.7, 1097.2, 1099.7]) car(x, 5437.6, 0); for (const x of [1087, 1096.5, 1102.5, 1105.2, 1111.5, 1114.2, 1117.6, 1125.5, 1128.4, 1132]) car(x, 5447.2, 180); for (const [x, z] of [[1190.6, 5392.4], [1195, 5389.8]]) car(x, z, 60);
  // ---- small things, drawn only near
  d.at(cx, 0, cz, A, () => {
    for (let i = 0; i < 18; i++) { const z = ROW[i] + 2.44; if (i % 2 === 0) { bench(d, -0.6, F, z, PI / 2, '#2f5c86'); bench(d, 0.4, F, z, -PI / 2, '#2f5c86'); bench(d, 7, F, z, PI / 2, '#2f5c86'); } else { fan(d, -0.4, H, z, 0.9); fan(d, 7, H, z, 0.9); } for (const x of [-2, 1.4, 5.2, 8.8]) if ((i + (x > 3)) % 2) tube(d, x, H - 0.02, z, PI / 2); }
    d.use(M.frame).box(W - 0.34, 3.95, -L + 1, W - 0.28, 4.01, L - 1); for (let i = 0; i < 18; i++) for (const e of [-0.3, 0.3]) d.box(W - 0.33, 4.0, ROW[i] + 2.44 + e - 0.015, W - 0.29, H, ROW[i] + 2.44 + e + 0.015, 'tb');
  });
  const text = (key, w, h, t, bg = blue) => k.signs.text(key, w, h, 80, bg, [{ t, s: 0.66 }], { border: '#e6e4da', bw: 0.02 }), put = (u, x, y, z, a, w, h, glow = 1.6) => { const p = P(x, z); board(s, u, p[0], y, p[1], A + a, w, h, glow); };
  for (let i = 0; i < 18; i++) { const u = k.signs.text('bay' + i, 0.95, 0.72, 80, '#f0c52c', [{ t: String(i + 1), s: 0.86, c: '#1b1b1b', w: 800 }]); for (const e of [1, -1]) put(u, W - 0.31 + e * 0.04, 3.6, ROW[i] + 2.44, e * PI / 2, 0.95, 0.72, 1.4); }
  const main = text('newbus', 20, 1.7, 'पानीपत बस अड्डा   PANIPAT BUS STAND'); g.at(cx, 0, cz, A, () => g.use(M.frame).box(W - 0.02, T + 0.05, -10.1, W + 0.2, T + 2, 10.1).box(-W - 0.2, T + 0.05, -6.6, -W + 0.02, T + 2, 13.6)); put(main, W + 0.24, T + 1.02, 0, PI / 2, 20, 1.7, 2); put(main, -W - 0.24, T + 1.02, 3.5, -PI / 2, 20, 1.7, 2);
  const shops = ['टिकट खिड़की  TICKETS', 'पूछताछ  ENQUIRY', 'जलपान  REFRESHMENTS', 'पास काउंटर  BUS PASSES', 'प्रतीक्षालय  WAITING ROOM', 'जन सुविधाएं  TOILETS']; for (const [i, z] of [-41, -31.2, -21.5, -11.7, -4, 11.2, 18.6, 28.3, 38].entries()) put(text('nb' + i % 6, 5.2, 0.62, shops[i % 6]), R1 + 0.13, 3.6, z, PI / 2, 5.2, 0.62, 1.8);
  stall(k, d, ...[P(6.9, -26.8), P(6.9, 22)].flatMap((p, i) => i ? [] : [p[0], F, p[1]]), PI / 2); { const p = P(6.9, 26.9); stall(k, d, p[0], F, p[1], PI / 2, 3, 2.2, '#2f5c86', 'पत्र-पत्रिकाएं  BOOKS'); const q = P(R1 + 0.02, 6.9); water(k, d, q[0] - 1.2, F, q[1] + 1.35, PI); const c = P(3.3, 0.05); clock(k, c[0], H, c[1], PI / 2); }
  for (const z of [-26.8, 26.9]) { const p = P(6.9, z); k.ring([[p[0] - 1.1, p[1] - 1.5], [p[0] + 1.1, p[1] - 1.5], [p[0] + 1.1, p[1] + 1.5], [p[0] - 1.1, p[1] + 1.5]], 0, 2.6); }
  for (let i = 0; i < 18; i += 2) for (const x of [-0.4, 7]) { const p = P(x, ROW[i] + 2.44); k.lamp(p[0], 4.4, p[1], 1.25, 9.5, [0.95, 0.97, 1]); } { const p = P(-17, 3.5); k.lamp(p[0], 3.8, p[1], 0.6, 8, [0.95, 0.97, 1]); }
  g.at(cx, 0, cz, A, () => { for (const z of [-38, -26, -14, 14, 26, 38]) { g.use(M.dark).box(R0 - 0.34, 3.86, z - 0.05, R0, 3.92, z + 0.05); g.use(M.tube).box(R0 - 0.62, 3.8, z - 0.14, R0 - 0.3, 3.88, z + 0.14); } }); for (const z of [-38, -26, -14, 14, 26, 38]) { const p = P(R0 - 1.6, z); k.lamp(p[0], 3.8, p[1], 0.95, 13, [1, 0.96, 0.88]); }
  for (let i = 0; i < 14; i++) { const z = 5322 + i * 6.1; if (z > 5358 && z < 5375) continue; shrub(d, 1092.8 + (i % 3) * 0.5, 0, z, 0.9 + (i % 4) * 0.15, 1.6 + (i % 5) * 0.3, i); } for (let i = 0; i < 12; i++) shrub(d, 1141 + i * 3.9, 0.05, 5449.6, 0.85, 1.2 + (i % 3) * 0.2, 40 + i);
  highMast(k, 1140, 5344, 20, 6); highMast(k, 1196, 5371, 20, 6); for (const [x, z] of [[1140, 5344], [1196, 5371]]) k.ring([[x - 0.9, z - 0.9], [x + 0.9, z - 0.9], [x + 0.9, z + 0.9], [x - 0.9, z + 0.9]], 0, 2);
}
