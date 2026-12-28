// Geometry of Vikas Nagar's in-between things: walls round open plots, their gates, heaps of bricks and rubble, NFL boundary wall with razor wire, township quarters, school buses, water tower, gateway.
// Same vertex format and same textures as the houses (buildings_geom.js / buildings_facade.js), so one material draws all of it. No three.js here.
import { Out, buffersOf, setSizes, Wall, face, card, cheek, flat, box, drum, rod, earcut, inset, rng, lathe, F, FLAG } from './buildings_geom.js';
import { L, setLayers, band, opening, pick, jit, fin, use, lit, BRICKT, CEMT } from './buildings_facade.js';
let S = null, W = new Map(), I = new Map(); const C = 125, O = new Out(30000), K = new Out(4000), key = (x, z) => Math.floor(x / C) + ',' + Math.floor(z / C), put = (m, k, v) => (m.get(k) ?? m.set(k, []).get(k)).push(v);
onmessage = ({ data: m }) => { try { if (m.op === 'init') { init(m); return; } const l = (m.op === 'plots' ? W : I).get(m.key); if (!l) return postMessage({ id: m.id, parts: [] }); const [cx, cz] = m.key.split(',').map(Number), X = { o: O.reset(), c: K.reset(), near: m.near, ox: cx * C, oz: cz * C, walls: [], lamps: [], text: [] }; O.top = 1e9; O.light = O.flag = O.stain = 0;
  for (const [f, a] of l) f(X, a); const parts = [O.done(), K.done()]; postMessage({ id: m.id, parts, walls: X.walls, lamps: X.lamps }, parts.flatMap(buffersOf)); } catch (e) { postMessage({ id: m.id, error: String(e.stack || e) }); } };
function init({ scene, names, sizes }) {
  S = scene; setLayers(names); setSizes(sizes);
  for (const w of S.walls) { const n = Math.max(1, Math.ceil(Math.hypot(w[2] - w[0], w[3] - w[1]) / 60)); for (let i = 0; i < n; i++) { const f = t => [w[0] + (w[2] - w[0]) * t, w[1] + (w[3] - w[1]) * t], a = f(i / n), b = f((i + 1) / n); put(W, key((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), [w[5] === 4 ? nfl : plotWall, [...a, ...b, w[4], w[5], w[6] + i]]); } }   // long walls in pieces
  for (const g of S.gates) put(W, key(g[0], g[1]), [gate, g]); for (const h of S.heaps) put(W, key(h[1], h[2]), [heap, h]);
  for (const q of S.quarters) put(I, key(q.hi[0], q.hi[1]), [quarter, q]); for (const b of S.buses) put(I, key(b[0], b[1]), [bus, b]); put(I, key(S.tower[0], S.tower[1]), [tower, S.tower]); put(I, key(S.gateway[0], S.gateway[1]), [gateway, S.gateway]); put(I, key(S.pool[0], S.pool[1]), [pool, S.pool]);
  postMessage({ op: 'ready', plots: [...W.keys()], big: [...I.keys()] });
}
const local = (X, a, b, c, d) => new Wall(a - X.ox, b - X.oz, c - X.ox, d - X.oz);
// ---------------------------------------------------------------- walls
/** tops of walls that meet at a corner or stand back to back: a few millimetres apart, else they flicker */
const hair = w => (Math.abs(w.tx) > Math.abs(w.tz) ? 0.004 : 0) + (w.tx + w.tz > 0 ? 0.002 : 0);
/** low wall round an open plot: plain bricks with uneven top courses, some fallen down, some plastered */
function plotWall(X, [ax, az, bx, bz, H, type, seed]) {
  const { o, c, near } = X, w = local(X, ax, az, bx, bz), R = rng(seed * 7919 + Math.round(ax * 7 + az * 13)); if (w.L < 0.12) return; o.seed = seed; o.age = 0.35 + 0.6 * R(); w.u = seed * 0.37;
  const T = type === 3 || type === 8 ? 0.23 : 0.115, dusty = 0.62 + 0.38 * R(), f = type === 2 ? fin(pick(R, ['cement', 'cement2', 'brickplaster', 'brickplaster']), pick(R, [...CEMT, 0xd9d0c0, 0xcfd0cc]), 0.8 + 0.2 * R()) : type === 3 ? fin('p_smooth', pick(R, [0xe9dcc0, 0xe2d8c8, 0xdcc7a4]), 1) : type === 7 ? fin('pbrick', pick(R, [0xa9a79f, 0x9b9c98, 0xb5ab9a]), 0.9) : type === 8 ? fin(pick(R, ['p_peel', 'p_stain', 'p_damp']), pick(R, [0xe8e2d2, 0xd9c9a6, 0xc9d2cc, 0xd8b9a4, 0xb9c7cf]), 0.95)
    : type === 6 ? fin('brickplaster', 0xf0e6dc) : fin(pick(R, ['brick', 'brick2', 'brick3', 'brick3']), pick(R, [...BRICKT, 0xd9cbbd, 0xcdbfae, 0xe6cdb6]), dusty), broke = type === 1 || type === 6;   // old bricks are dusty and dark, new ones red
  let s = 0; const step = 0.075; let h = H; X.walls.push(ax, az, bx, bz, 0, Math.max(0.6, H * 0.8));
  while (s < w.L - 0.01) {
    let e = Math.min(w.L, s + (broke ? 0.5 + R() * 1.7 : 1.4 + R() * 3.2)); if (w.L - e < 0.4) e = w.L; if (type === 3 || type === 8) e = w.L;
    h = type === 3 || type === 8 ? H : broke ? H * (R() < 0.3 ? 0.25 + 0.4 * R() : 0.75 + 0.3 * R()) : H + Math.round((R() - 0.6) * 3) * step; h = Math.max(0.15, h); o.top = h; use(o, f); box(o, w, s, e, -T / 2, T / 2, 0, h + hair(w), near ? F.FRONT | F.BACK | F.LEFT | F.RIGHT | F.TOP : F.FRONT | F.BACK | F.TOP);
    if (near && (type === 2 || type === 8)) { o.mat(L.cement2, 0xf0ece4); box(o, w, s, e, -T / 2 - 0.02, T / 2 + 0.02, h - hair(w), h + 0.04 + hair(w), F.ALL); } s = e;
  }
  if (type === 3) { o.top = H + 0.1; o.mat(L.p_smooth, 0x9b4a34); for (const d of [1, -1]) face(o, d > 0 ? w : local(X, bx, bz, ax, az), 0, w.L, 0, 0.38, T / 2 + 0.006); o.mat(L.cement2, 0xefe9de); box(o, w, 0, w.L, -T / 2 - 0.04, T / 2 + 0.04, H, H + 0.07, F.ALL); }
  // brick piers every three metres hold a half-brick wall
  if (near && w.L > 2.4 && type !== 6) { const n = Math.max(1, Math.round(w.L / 3.1)); for (let i = 0; i <= n; i++) { const q = Math.min(w.L - 0.12, Math.max(0.12, w.L * i / n)), y = H + (type === 3 ? 0.16 : 0.03); o.top = y; use(o, f); box(o, w, q - 0.124, q + 0.124, -0.15, 0.15, 0, y + hair(w), F.ALL & ~F.BOTTOM); } }
  if (near && type === 6) crumbs(X, (ax + bx) / 2 - X.ox, (az + bz) / 2 - X.oz, w.L * 0.4, 6, R);
  o.top = 1e9;
}
/** NFL boundary: 2.75 m, piers every 3 m, plaster panels, razor wire on angle posts */
function nfl(X, [ax, az, bx, bz, H, , seed]) {
  const { o, c, near } = X, w = local(X, ax, az, bx, bz), b = local(X, bx, bz, ax, az), n = Math.max(1, Math.round(w.L / 3)), d = w.L / n; o.seed = seed & 255; o.age = 0.62; o.top = H; X.walls.push(ax, az, bx, bz, 0, H); w.u = b.u = ax % 5 + 5;
  for (const v of [w, b]) { o.mat(L.p_stain, 0xf1ead9); face(o, v, 0, v.L, 0.45, H, 0.115); o.mat(L.cement, 0xe6e0d6); face(o, v, 0, v.L, 0, 0.45, 0.145); if (near) flat(o, v, 0, v.L, 0.115, 0.145, 0.45, 1); } o.top = H + 0.1; o.mat(L.cement2, 0xf0ebe2); box(o, w, 0, w.L, -0.17, 0.17, H, H + 0.08, F.ALL);
  if (near) for (let i = 0; i < n; i++) { const s = i * d; o.mat(L.p_stain, 0xf1ead9); box(o, w, s, s + 0.3, 0.115, 0.17, 0, H, F.NOBACK); box(o, b, w.L - s - 0.3, w.L - s, 0.115, 0.17, 0, H, F.NOBACK); }
  o.mat(L.s_plain, 0x4a4b4d); const x = (s, q) => w.x(s, q), z = (s, q) => w.z(s, q);
  for (let i = 0; i <= n; i++) { const s = Math.min(w.L - 0.02, i * d); rod(o, x(s, 0), H, z(s, 0), x(s, 0), H + 0.62, z(s, 0), 0.022, near ? 4 : 3); }
  for (const y of [0.18, 0.4, 0.6]) rod(o, x(0, 0), H + y, z(0, 0), x(w.L, 0), H + y, z(w.L, 0), near ? 0.006 : 0.011, 3);
  if (near) { o.mat(L.s_plain, 0x9ba0a4); const m = Math.round(w.L / 0.3), q = 11; let px = 0, py = 0, pz = 0; for (let i = 0; i <= m * q; i++) { const t = i / q * 6.28319, s = i / (m * q) * w.L, r = 0.27 + 0.02 * Math.sin(i * 1.7), nx = x(s, Math.cos(t) * r), ny = H + 0.36 + Math.sin(t) * r, nz = z(s, Math.cos(t) * r); if (i) rod(o, px, py, pz, nx, ny, nz, 0.006, 3); px = nx; py = ny; pz = nz; } }
  o.top = 1e9;
}
function gate(X, [ax, az, bx, bz, H, kind, kd, seed]) {
  const { o, near } = X, w = local(X, ax, az, bx, bz), R = rng(seed * 104729 + Math.round(ax * 11)), pw = 0.3; o.seed = seed; o.age = 0.4 + 0.5 * R(); const f = R() < 0.5 ? fin('brick', pick(R, BRICKT)) : fin('cement', pick(R, CEMT)); o.top = H;
  for (const s of [-pw / 2, w.L + pw / 2]) { use(o, f); box(o, w, s - pw / 2 - .008, s + pw / 2 + .008, -pw / 2 - .008, pw / 2 + .008, 0, H, F.ALL & ~F.BOTTOM); if (near) { /* a hair thicker than the piers of the wall */ o.mat(L.cement2, 0xeee8dc); box(o, w, s - pw / 2 - 0.04, s + pw / 2 + 0.04, -pw / 2 - 0.04, pw / 2 + 0.04, H, H + 0.06, F.ALL); } }
  if (kind < 2) {
    const b = local(X, bx, bz, ax, az), wide = w.L > 1.6, h = Math.min(H - 0.12, wide ? 1.75 : 1.9), y0 = 0.07; X.walls.push(ax, az, bx, bz, 0, h);
    if (kind === 1) { o.mat(L[pick(R, wide ? ['g_sheet', 'g_vert', 'g_slat', 'g_orn'] : ['g_sheet', 'g_vert'])], jit(R, pick(R, [0x2f4159, 0x4b3024, 0x406049, 0x6f7376, 0x5d2524, 0x262629, 0x6c9ab0]))); const u1 = wide ? 511 / 512 : 0.36; card(o, w, 0, w.L, y0, h, 0.02, 1 / 512, u1); card(o, b, 0, w.L, y0, h, 0.02, 1 / 512, u1); }
    else { o.mat(L[R() < 0.6 ? 'sheetrust' : 'sheet2'], pick(R, [0xffffff, 0xcdd6da, 0x9fb4c4, 0xd9c8b0])); for (const v of [w, b]) { face(o, v, 0, v.L / (wide ? 2 : 1) - 0.01, y0, h, 0.02); if (wide) face(o, v, v.L / 2 + 0.01, v.L, y0, h - 0.04, 0.02); } if (near) { o.mat(L.s_plain, 0x5b4a3c); for (const v of [w, b]) for (const y of [y0 + 0.2, h - 0.3]) box(o, v, 0.03, v.L - 0.03, 0.02, 0.055, y, y + 0.05, F.NOBACK); } }
  }
  if (kd > 0.25 && w.L > 1.6) { const d = Math.min(1.6, Math.max(0.35, kd - 0.05)); o.mat(L.cement2, 0xd9d3c7); o.need(4, 6); // ramp over the drain: the side towards the lane is found by the sign of kd, both sides look the same from a bike
    for (const v of [w, local(X, bx, bz, ax, az)]) flat(o, v, -0.1, v.L + 0.1, 0.02, d, 0.035, 1); }
  o.top = 1e9;
}
// ---------------------------------------------------------------- heaps
function chunk(o, x, y, z, a, b, c, th, ti) { const C1 = Math.cos(th), S1 = Math.sin(th), w = new Wall(x - C1 * a - S1 * b, z - S1 * a + C1 * b, x + C1 * a - S1 * b, z + S1 * a + C1 * b); void ti; box(o, w, 0, a * 2, 0, b * 2, y, y + c, F.ALL & ~F.BOTTOM); }
function crumbs(X, x, z, r, n, R) { const { o } = X; for (let i = 0; i < n; i++) { const t = R() * 6.28, q = Math.sqrt(R()) * r, k = R(); o.mat(k < 0.55 ? L.brick3 : k < 0.8 ? L.cement : L.concrete, k < 0.55 ? 0xf0ddd0 : 0xe9e4da); chunk(o, x + Math.cos(t) * q, 0, z + Math.sin(t) * q, 0.07 + 0.12 * R(), 0.05 + 0.08 * R(), 0.05 + 0.12 * R(), R() * 3, 0); } }
function mound(o, x, z, r, h, R, n = 9, m = 4) { // uneven heap
  const base = o.n, nz = Array.from({ length: n }, () => 0.78 + 0.44 * R()), p = []; o.need((n + 1) * m + 1, n * (m - 1) * 6 + n * 3); const sz = 1.6;
  for (let j = 0; j < m; j++) for (let i = 0; i <= n; i++) { const t = -i / n * 6.28319, q = 1 - j / m, k = nz[i % n] * (0.94 + 0.12 * R()) * q * r, y = j ? h * (1 - q ** 1.5) * (0.9 + 0.2 * nz[(i + j) % n]) : 0, C1 = Math.cos(t), S1 = Math.sin(t), a = h * 1.35 / r, l = Math.hypot(1, a); o.norm(C1 * a / l, 1 / l, S1 * a / l); if (i === n) { const f = p[j * (n + 1)]; o.v(f[0], f[1], f[2], f[0] / sz, f[2] / sz, j ? 1 : 0.7); p.push(f); } else { const v = [x + C1 * k, y, z + S1 * k]; p.push(v); o.v(...v, v[0] / sz, v[2] / sz, j ? 1 : 0.7); } }
  for (let j = 0; j + 1 < m; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, c = a + n + 1; o.t(a, c, c + 1); o.t(a, c + 1, a + 1); }
  o.norm(0, 1, 0); const c = o.v(x, h * 1.04, z, x / sz, z / sz), t = base + (m - 1) * (n + 1); for (let i = 0; i < n; i++) o.t(t + i, c, t + i + 1);
}
function heap(X, [k, gx, gz, th, s, seed]) {
  const { o, near } = X, x = gx - X.ox, z = gz - X.oz, R = rng(seed * 31337 + Math.round(gx * 5)); o.seed = seed; o.age = 0.4; o.top = 1e9; const dx = Math.cos(th), dz = Math.sin(th);
  if (k === 'brick' || k === 'blocks') { const a = 0.75 * s, b = 0.45 * s, h = (0.5 + 0.7 * R()) * Math.min(1, s), w = new Wall(x - dx * a + dz * b, z - dz * a - dx * b, x + dx * a + dz * b, z + dz * a - dx * b), f = k === 'brick' ? fin(R() < 0.7 ? 'brick3' : 'brick', pick(R, BRICKT)) : fin('cement', 0xf2f0ea); use(o, f); let q = 0; const n = near ? 3 : 1; for (let i = 0; i < n; i++) { const e = 2 * a * (i + 1) / n, y = h * (i ? 0.55 + 0.45 * R() : 1); box(o, w, q, e, -2 * b, 0, 0, y, F.ALL & ~F.BOTTOM); q = e; } if (near) crumbs(X, x, z, 1.1 * s, 5, R); return; }
  if (k === 'sand') { o.mat(L.p_stain, pick(R, [0xcdb58a, 0xc2aa80, 0xd6c29a])); mound(o, x, z, 1.05 * s, 0.62 * s, R, near ? 12 : 7, near ? 4 : 2); return; }
  if (k === 'gravel') { o.mat(L.granite, 0xd8d4cc); mound(o, x, z, 1.0 * s, 0.5 * s, R, near ? 11 : 7, near ? 4 : 2); return; }
  o.mat(R() < 0.6 ? L.brickplaster : L.brick3, R() < 0.5 ? 0xe0d2c2 : 0xcfc6ba); mound(o, x, z, 1.15 * s, 0.42 * s, R, near ? 9 : 6, near ? 3 : 2); if (near) crumbs(X, x, z, 1.35 * s, 9 + (s > 1.6 ? 8 : 0), R);
  if (near && s > 1.5) { o.mat(L.concrete, 0xe6e0d6); for (let i = 0; i < 2; i++) chunk(o, x + (R() - 0.5) * s, 0.25 * s + 0.03 * i, z + (R() - 0.5) * s, 0.35 + 0.4 * R(), 0.25 + 0.2 * R(), 0.1, R() * 3, 0); }
}
// ---------------------------------------------------------------- township quarters: all alike, cream walls with brick-red bands, sunshades, flat roofs
const CREAM = 0xe9dfc6, RED = 0x9c4b37;
function ringOf(X, r) { const n = r.length / 2, p = []; let A = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A += r[2 * i] * r[2 * j + 1] - r[2 * j] * r[2 * i + 1]; } for (let i = 0; i < n; i++) { const k = A > 0 ? i : n - 1 - i; p.push(r[2 * k] - X.ox, r[2 * k + 1] - X.oz); } return p; }
const wallsOf = p => { const n = p.length / 2, w = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; w.push(new Wall(p[2 * j], p[2 * j + 1], p[2 * i], p[2 * i + 1])); } return w; };
function quarter(X, q) {
  const R = rng(Math.round(q.hi[0] * 10) ^ Math.round(q.hi[1] * 10) * 7), { o, near } = X; o.seed = R() * 255 | 0; o.age = 0.42 + 0.25 * R(); storeys(X, ringOf(X, q.hi), 2, 3.15, R, q.t); for (const r of q.lo) storeys(X, ringOf(X, r), 1, 3.15, R, q.t, true);
  const p = ringOf(X, q.hi); let cx = 0, cz = 0; for (let i = 0; i < p.length; i += 2) { cx += p[i] * 2 / p.length; cz += p[i + 1] * 2 / p.length; }
  // stair head and two water tanks on the roof
  const y = 6.55, w = new Wall(cx - 1.5, cz + 1, cx + 1.5, cz + 1), b2 = () => { o.top = y + 2.6; o.mat(L.p_smooth, CREAM); box(o, w, 0, 3, -2.2, 0, y, y + 2.2, F.FRONT | F.BACK | F.LEFT | F.RIGHT); o.mat(L.roof, 0xeee8dc); box(o, w, -0.15, 3.15, -2.35, 0.15, y + 2.2, y + 2.32, F.ALL); };
  if (q.t !== 'd') b2(); o.top = 1e9; for (const s of q.t === 'd' ? [-6, 6] : [-3.4, 3.4]) { const c = R() < 0.6 ? 0x26262a : 0xe2e2dd; o.mat(near ? L.s_tank : L.s_plain, c); drum(o, cx + s, cz - (q.t === 'a' ? 3.2 : 1.2), 0.55, 0.55, y + 0.1, y + 1.1, near ? 12 : 6, !near); if (near) drum(o, cx + s, cz - (q.t === 'a' ? 3.2 : 1.2), 0.55, 0.2, y + 1.1, y + 1.3, 12); }
  for (const r of q.yard) { const g = ringOf(X, r); for (const v of wallsOf(g)) { if (v.L < 2) continue; o.top = 1.6; o.mat(L.p_smooth, 0xded3ba); box(o, v, 0, v.L, -0.115, 0, 0, 1.6, F.FRONT | F.BACK | F.TOP); if (near) { o.mat(L.cement2, 0xece5d8); box(o, v, 0, v.L, -0.15, 0.03, 1.6 - hair(v), 1.66 + hair(v), F.ALL); if (v.nz > 0.8) { o.mat(L.g_sheet, 0x3f5a52); card(o, v, v.L / 2 - 0.6, v.L / 2 + 0.6, 0.05, 1.95, 0.036, 1 / 512, 0.42); } } } }
  o.top = 1e9;
}
function storeys(X, p, n, FH, R, t, low) {
  const { o, near } = X, top = 0.25 + n * FH, ph = low ? 0.15 : 0.55, f = fin(o.age > 0.55 ? 'p_stain' : 'p_smooth', CREAM), red = fin('p_smooth', RED); o.top = top + ph;
  for (const w of wallsOf(p)) {
    if (w.L < 0.7) { use(o, f); face(o, w, 0, w.L, 0, top + ph); continue; } const m = w.L > 2.1 ? Math.max(1, Math.floor((w.L - 0.4) / 3.1)) : 0;
    for (let k = 0; k < n; k++) { const fy = 0.25 + k * FH, y0 = k ? fy : 0, y1 = 0.25 + (k + 1) * FH, ops = [];
      for (let i = 0; i < m; i++) { const s = (i + 0.5) * w.L / m, door = !k && w.L > 3.4 && i === (m >> 1) && Math.abs(w.nz) > 0.7; if (door) ops.push({ s0: s - 0.48, s1: s + 0.48, y0: 0.25, y1: 2.35, layer: R() < 0.5 ? 'd_mesh' : 'd_flush', c: 0x5f7a6a, rec: 0.14, chh: 1 }); else { const a = w.L / m > 2.4 ? 0.72 : 0.46; ops.push({ s0: s - a, s1: s + a, y0: fy + 0.9, y1: fy + 2.15, layer: a > 0.6 ? 'w_casement3' : 'w_casement2', c: 0x5f7a6a, rec: 0.1, light: lit(R, 0.5), grille: 'c_bars', grC: 0x5f7a6a, sill: 1, chh: 1 }); } }
      band(o, w, 0, w.L, y0, y1, ops, 0, f, 0.9, k ? null : { y: 0.55, f: red }); for (const q of ops) opening(X, w, q, 0, f); if (near || k === n - 1) { use(o, red); face(o, w, 0, w.L, y1 - 0.16, y1, 0.02); } }
    use(o, f); face(o, w, 0, w.L, top, top + ph); if (!low) { const b = new Wall(w.x(w.L, -0.115), w.z(w.L, -0.115), w.x(0, -0.115), w.z(0, -0.115)); face(o, b, 0, b.L, top, top + ph, 0, 0.7); o.mat(L.cement2, 0xefe8da); flat(o, w, 0, w.L, -0.115, 0, top + ph + hair(w), 1); }
  }
  const tr = earcut(p), T = o.top; o.top = 1e9; o.mat(L.roof, low ? 0xf4ecd9 : 0xdfd8ca); o.need(p.length / 2, tr.length); o.norm(0, 1, 0); const b = o.n; for (let i = 0; i < p.length; i += 2) o.v(p[i], top, p[i + 1], p[i] / 2.6 % 8, p[i + 1] / 2.6 % 8, 0.9); for (const i of tr) o.idx[o.m++] = b + i; o.top = T;
}
// ---------------------------------------------------------------- buses, tower, gateway, pool
function bus(X, [gx, gz, th, kind]) {
  const { o, near } = X, c = kind ? 0xd9dbd8 : 0xf0b21a, C1 = Math.cos(th), S1 = Math.sin(th), hl = 4.4, hw = 1.18, x = gx - X.ox, z = gz - X.oz, P = (a, b) => [x + C1 * a - S1 * b, z + S1 * a + C1 * b], w = (a, b, c2, d) => new Wall(...P(a, b), ...P(c2, d)); o.age = 0.25; o.seed = (gx * 7 & 255); o.top = 1e9; const y0 = 0.55, y1 = 2.95, F0 = o.flag; o.flag = FLAG.NOWEATHER;
  const sides = [w(-hl, hw, hl, hw), w(hl, -hw, -hl, -hw)], ends = [w(hl, hw, hl, -hw), w(-hl, -hw, -hl, hw)];
  for (const s of sides) { o.mat(L.s_acp, c); face(o, s, 0, s.L, y0, 1.62, 0); face(o, s, 0, s.L, 2.4, y1, 0); o.mat(L.w_strip, 0x2b2b2b); for (let i = 0; i < 4; i++) card(o, s, i * s.L / 4, (i + 1) * s.L / 4, 1.62, 2.4, -0.01); if (near) { o.mat(L.s_plain, 0x1b1b1c); face(o, s, 0, s.L, 1.28, 1.36, 0.006); face(o, s, 0, s.L, 0.78, 0.84, 0.006); for (let i = 0; i <= 8; i++) { o.mat(L.s_acp, c); face(o, s, Math.min(s.L - 0.07, i * s.L / 8), Math.min(s.L, i * s.L / 8 + 0.07), 1.62, 2.4, 0.004); } } }
  for (const [i, s] of ends.entries()) { o.mat(L.s_acp, c); face(o, s, 0, s.L, y0, i ? 1.75 : 1.4, 0); face(o, s, 0, s.L, 2.45, y1, 0); o.mat(L.s_glass, 0x6f7d86); face(o, s, 0, s.L, i ? 1.75 : 1.4, 2.45, -0.005); if (near) { o.mat(L.s_plain, 0x1d1d1f); box(o, s, 0.05, s.L - 0.05, 0, 0.12, 0.42, 0.68, F.NOBACK); o.mat(L.s_plain, i ? 0xb0231d : 0xf4f2ea); for (const q of [0.22, s.L - 0.42]) box(o, s, q, q + 0.2, 0, 0.02, 0.85, 1.02, F.NOBACK); } }
  o.mat(L.s_acp, kind ? 0xe6e7e4 : 0xf2ead2); flat(o, sides[0], 0, 2 * hl, -2 * hw, 0, y1, 1); o.mat(L.s_plain, 0x222325); flat(o, sides[0], 0, 2 * hl, -2 * hw, 0, y0, -1);
  o.mat(L.s_plain, 0x1a1a1b); for (const a of [-2.7, 2.6]) for (const s of sides) { const q = s === sides[0] ? hl + a : hl - a, n = near ? 14 : 8, d = 0.02; for (let i = 0; i < n; i++) { const t0 = i / n * 6.2832, t1 = (i + 1) / n * 6.2832; o.need(3, 3); o.norm(s.nx, 0, s.nz); const m = o.v(s.x(q, d), 0.47, s.z(q, d), 0.5, 0.5), a1 = o.v(s.x(q + Math.cos(t0) * 0.47, d), 0.47 + Math.sin(t0) * 0.47, s.z(q + Math.cos(t0) * 0.47, d), 0, 0), b1 = o.v(s.x(q + Math.cos(t1) * 0.47, d), 0.47 + Math.sin(t1) * 0.47, s.z(q + Math.cos(t1) * 0.47, d), 0, 0); o.t(m, a1, b1); } }
  o.flag = F0; X.walls.push(...P(-hl, hw).map((v, i) => v + (i ? X.oz : X.ox)), ...P(hl, hw).map((v, i) => v + (i ? X.oz : X.ox)), 0, 3, ...P(hl, -hw).map((v, i) => v + (i ? X.oz : X.ox)), ...P(-hl, -hw).map((v, i) => v + (i ? X.oz : X.ox)), 0, 3);
}
/** overhead tank on a ring of columns; height estimated from the height raster (about 30 m), radius measured */
function tower(X, [gx, gz, r, H]) {
  const { o, near } = X, x = gx - X.ox, z = gz - X.oz, n = near ? 28 : 16, h0 = H - 6.4; o.seed = 40; o.age = 0.7; o.top = H + 1; o.mat(L.p_stain, 0xe2ddd0);
  lathe(o, x, z, [[r * 0.72, h0 - 2.2], [r, h0], [r, H - 1.4], [r * 0.9, H - 0.7], [r * 0.5, H - 0.1], [0.4, H + 0.15]], n); o.mat(L.cement, 0xe6e0d4); drum(o, x, z, r + 0.55, r + 0.55, h0 - 0.12, h0 + 0.05, n); drum(o, x, z, r * 0.74, r * 0.74, h0 - 2.6, h0 - 2.1, n);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, c = Math.cos(a) * r * 0.68, s = Math.sin(a) * r * 0.68; o.mat(L.cement, 0xddd6c8); rod(o, x + c, 0, z + s, x + c, h0 - 2.4, z + s, 0.24, near ? 8 : 4); for (const y of [5, 10, 15, 19.4]) if (y < h0 - 3) { const b = (i + 1) / 8 * 6.2832; rod(o, x + c, y, z + s, x + Math.cos(b) * r * 0.68, y, z + Math.sin(b) * r * 0.68, 0.15, 4); } }
  drum(o, x, z, 0.8, 0.8, 0, h0 - 2, near ? 12 : 6); if (near) { o.mat(L.s_plain, 0x8b8d8e); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832, b = (i + 1) / 40 * 6.2832, q = r + 0.5; rod(o, x + Math.cos(a) * q, h0 + 1.05, z + Math.sin(a) * q, x + Math.cos(b) * q, h0 + 1.05, z + Math.sin(b) * q, 0.025, 3); if (i % 2) rod(o, x + Math.cos(a) * q, h0, z + Math.sin(a) * q, x + Math.cos(a) * q, h0 + 1.05, z + Math.sin(a) * q, 0.02, 3); } }
  for (const [a, b] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) X.walls.push(gx + a * 3 - b * 3, gz + b * 3 + a * 3, gx + a * 3 + b * 3, gz + b * 3 - a * 3, 0, 5); o.top = 1e9;
}
/** township gateway: two piers and a beam across the road (position measured), flanking walls */
function gateway(X, [gx, gz, hd]) {
  const { o, near } = X, x = gx - X.ox, z = gz - X.oz, fx = Math.sin(hd), fz = -Math.cos(hd), rx = -fz, rz = fx, w = new Wall(x - rx * 9, z - rz * 9, x + rx * 9, z + rz * 9); /* s runs across the road, front looks along -forward or forward */ o.seed = 12; o.age = 0.35; const H = 5.6; o.top = H + 1.9;
  for (const s of [1.2, 14.6]) { o.mat(L.c_slab, 0xe6d7bd); box(o, w, s, s + 2.2, -1.3, 1.3, 0, H, F.FRONT | F.BACK | F.LEFT | F.RIGHT); o.mat(L.p_smooth, RED); box(o, w, s - 0.05, s + 2.25, -1.35, 1.35, 0, 0.6, F.ALL & ~F.BOTTOM); } o.mat(L.p_smooth, 0xefe6d3); box(o, w, 0.6, 17.4, -1.5, 1.5, H, H + 1.6, F.ALL); o.mat(L.p_smooth, RED); box(o, w, 0.5, 17.5, -1.6, 1.6, H + 1.6, H + 1.85, F.ALL);
  if (false) { /* the boom that opens is in gates.js */ o.mat(L.s_plain, 0xd8d8d4); for (let i = 0; i < 9; i++) { o.tint(i & 1 ? 0xc22a22 : 0xf2f0ea); box(o, w, 3.6 + i * 0.6, 4.2 + i * 0.6, 2.2, 2.28, 1.0, 1.1, F.ALL); } o.mat(L.s_plain, 0x4a4d50); box(o, w, 3.2, 3.6, 2.05, 2.45, 0, 1.25, F.ALL); }
  const P = (s, d) => [w.x(s, d) + X.ox, w.z(s, d) + X.oz]; for (const s of [1.2, 14.6]) { X.walls.push(...P(s, 1.3), ...P(s + 2.2, 1.3), 0, H, ...P(s, -1.3), ...P(s + 2.2, -1.3), 0, H, ...P(s, -1.3), ...P(s, 1.3), 0, H, ...P(s + 2.2, -1.3), ...P(s + 2.2, 1.3), 0, H); } o.top = 1e9;
}
function pool(X, r) { const { o } = X, p = ringOf(X, r); for (const [k, y, c, l] of [[-1.6, 0.06, 0xf4f0e6, 's_rooftile'], [0, 0.09, 0x3fa9c9, 's_plain']]) { const q = k ? inset(p, k) : p, t = earcut(q); o.flag = k ? 0 : FLAG.NOWEATHER; o.mat(L[l], c); o.need(q.length / 2, t.length); o.norm(0, 1, 0); const b = o.n; for (let i = 0; i < q.length; i += 2) o.v(q[i], y, q[i + 1], q[i], q[i + 1]); for (const i of t) o.idx[o.m++] = b + i; } o.flag = 0; }
