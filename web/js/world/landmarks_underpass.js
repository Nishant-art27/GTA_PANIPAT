// The two railway underpasses beside the grain market: the big one of the Sabzi Mandi at the end of the Anaj Mandi Road, and a narrow one at the southern corner. Two open ramps between concrete walls and a box under the two tracks. The road in it is an ordinary road with heights below 0 (web/data/roads.json),
// the hole in the ground is cut by groundmesh.js, the rails run on over it (infra-rail.js). Line, depth and what of it is measured or estimated: pipeline/underpass.mjs. Estimated here: railing, tube lights, painted edges, boards.
import { mat, board } from './landmarks_geo.js';
import { UNDERPASS } from './underpass_data.js';
export const WALL = 0.35, TOP = 0.55, FOOT = -7; // thickness of the walls, their height above the ground
const CON = mat('concrete', '#b9b3a6', 0.94, 0, 0, 0.55), CAP = mat('concrete', '#c9c4b8', 0.92, 0, 0, 0.35), IN = mat('plaster', '#d8d5cb', 0.9, 0, 0, 0.6), PIPE = mat('plaster', '#8d9396', 0.5, 0.7, 0, 0.3), YEL = mat('plaster', '#e8b112', 0.75, 0, 0, 0.3), BLK = mat('plaster', '#17181a', 0.8, 0, 0, 0.3), TUBE = mat('plaster', '#f4f8ff', 0.4, 0, 14, 0), DRAIN = mat('sheet', '#4c4a45', 0.8, 0.4, 0, 0.6);
/** stations with the direction across the road (to the right when one goes on along the line) */
export function stations(P) { return P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, q = i ? [P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]] : [dx, dz], m = Math.hypot(...q) || 1, c = Math.max(0.6, (q[0] * dx + q[1] * dz) / (m * l)); return { x: p[0], z: p[1], y: p[2], s: p[3], nx: -dz / l / c, nz: dx / l / c, tx: dx / l, tz: dz / l }; }); }
/** the three parts of one line. Their directions are worked out together, or the walls would not meet at the portals */
const parts = u => { const S = stations([...u.west, ...u.box.slice(1), ...u.east.slice(1)]), a = u.west.length, b = a + u.box.length - 1; return { west: S.slice(0, a), box: S.slice(a - 1, b), east: S.slice(b - 1) }; };
/** the holes in the sheet of the ground: one convex piece per step of a ramp, [[x, z] x 4] */
export const holes = () => UNDERPASS.flatMap(u => [[parts(u).west, u.w[0]], [parts(u).east, u.w[2]]].flatMap(([S, w]) => { const h = w / 2 + WALL - 0.03, o = []; for (let i = 0; i + 1 < S.length; i++) { const p = S[i], q = S[i + 1]; if (p.y > -0.001 && q.y > -0.001) continue; o.push([[p.x - p.nx * h, p.z - p.nz * h], [q.x - q.nx * h, q.z - q.nz * h], [q.x + q.nx * h, q.z + q.nz * h], [p.x + p.nx * h, p.z + p.nz * h]]); } return o; }));
/** what stops a vehicle between the ramps, [ax, az, bx, bz, y0, y1]: the inner faces of the walls. They belong to the road (roads_struct.js), so that they are there before the model is */
export function walls() {
  const W = [], P = (p, o) => [p.x + p.nx * o, p.z + p.nz * o]; for (const u of UNDERPASS) { const L = parts(u); for (const [S, w, open] of [[L.west, u.w[0], true], [L.box, u.w[1], false], [L.east, u.w[2], true]]) for (let i = 0; i + 1 < S.length; i++) { const p = S[i], q = S[i + 1]; if (open && p.y > -0.001 && q.y > -0.001) continue; for (const e of [-1, 1]) W.push([...P(p, w / 2 * e), ...P(q, w / 2 * e), FOOT, open ? 1.15 : -u.slab]); }
    for (const [p, w] of [[L.box[0], u.w[0]], [L.box.at(-1), u.w[2]]]) if (w < u.w[1] - 0.1) for (const e of [-1, 1]) W.push([...P(p, w / 2 * e), ...P(p, u.w[1] / 2 * e), FOOT, -u.slab]); } return W;
}
export function underpass(k, key) {
  const u = UNDERPASS.find(q => q.key === key), SLAB = u.slab, L = parts(u), at = (p, o, y) => [p.x + p.nx * o, y, p.z + p.nz * o];
  /** a face with a given outside */
  const face = (g, pts, n) => { const m = g.normal(pts); g.poly(m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0 ? [...pts].reverse() : pts, n); };
  const ramp = (S, w, open) => {
    const h = w / 2, deep = S.map(p => p.y < -0.001), on = i => deep[i] || deep[i + 1];
    for (let i = 0; i + 1 < S.length; i++) { if (!on(i)) continue; const p = S[i], q = S[i + 1], g = k.b(p.x, p.z), d = k.d(p.x, p.z);
      for (const e of [-1, 1]) { const N = [p.nx * e, 0, p.nz * e], I = [-N[0], 0, -N[2]], a = h * e, b = (h + WALL) * e, A = o => y => [at(p, o, y), at(q, o, y)]; const [p0, q0] = [at(p, a, p.y - 0.06), at(q, a, q.y - 0.06)], [p1, q1] = A(a)(TOP), [p2, q2] = A(b)(TOP), [p3, q3] = A(b)(-0.05);
        g.use(CON); face(g, [p0, q0, q1, p1], I); face(g, [p3, q3, q2, p2], N); g.use(CAP); face(g, [p1, q1, q2, p2], [0, 1, 0]); k.block(p2[0], p2[2], q2[0], q2[2], -0.6, 1.15);
        // joints of the concrete every four metres and a dark line of damp at the foot
        d.use(BLK); const j = at(p, a - 0.004 * e, 0), y0 = p.y, t = 0.012; if (p.y < -0.8) face(d, [[j[0] - p.tx * t, y0, j[2] - p.tz * t], [j[0] + p.tx * t, y0, j[2] + p.tz * t], [j[0] + p.tx * t, TOP, j[2] + p.tz * t], [j[0] - p.tx * t, TOP, j[2] - p.tz * t]], I);
        // kerb with black and yellow blocks along the foot of the wall
        const c = (h - 0.28) * e; g.use(i % 2 ? YEL : BLK); face(g, [at(p, c, p.y - 0.05), at(q, c, q.y - 0.05), at(q, c, q.y + 0.2), at(p, c, p.y + 0.2)], I); face(g, [at(p, c, p.y + 0.2), at(q, c, q.y + 0.2), at(q, a, q.y + 0.2), at(p, a, p.y + 0.2)], [0, 1, 0]);
        // railing on the wall: posts and two pipes
        const m = (h + WALL / 2) * e; if (!u.plain && (p.y < -0.5 || q.y < -0.5)) { d.use(PIPE); for (const y of [TOP + 0.28, TOP + 0.55]) d.cyl(at(p, m, y), at(q, m, y), 0.024, 0.024, 5, false); d.cyl(at(p, m, TOP), at(p, m, TOP + 0.56), 0.026, 0.026, 5, false); } } }
    // the upper ends of the walls
    const z = open ? deep.findIndex(Boolean) - 1 : deep.lastIndexOf(true) + 1, p = S[Math.max(0, Math.min(S.length - 1, z))], f = open ? -1 : 1, g = k.b(p.x, p.z); for (const e of [-1, 1]) { const a = h * e, b = (h + WALL) * e; g.use(CAP); face(g, [at(p, a, -0.05), at(p, b, -0.05), at(p, b, TOP), at(p, a, TOP)], [p.tx * f, 0, p.tz * f]); const A = at(p, a, 0), Z = at(p, b, 0); k.block(A[0], A[2], Z[0], Z[2], -0.6, 1.15);
      const c = at(p, (h + WALL / 2) * e, 0); g.use(YEL).cyl([c[0], TOP, c[2]], [c[0], TOP + 0.5, c[2]], 0.07, 0.07, 8); g.use(BLK).cyl([c[0], TOP + 0.18, c[2]], [c[0], TOP + 0.32, c[2]], 0.074, 0.074, 8, false); } };
  ramp(L.west, u.w[0], true); ramp(L.east, u.w[2], false);
  // ---- the box under the tracks
  const B = L.box, h = u.w[1] / 2, y0 = B[0].y; for (let i = 0; i + 1 < B.length; i++) { const p = B[i], q = B[i + 1], g = k.b(p.x, p.z), d = k.d(p.x, p.z); for (const e of [-1, 1]) { const I = [-p.nx * e, 0, -p.nz * e], a = h * e; g.use(IN); face(g, [at(p, a, y0 - 0.06), at(q, a, y0 - 0.06), at(q, a, -SLAB), at(p, a, -SLAB)], I);
      const c = (h - 0.28) * e; g.use(i % 2 ? YEL : BLK); face(g, [at(p, c, y0 - 0.05), at(q, c, y0 - 0.05), at(q, c, y0 + 0.2), at(p, c, y0 + 0.2)], I); face(g, [at(p, c, y0 + 0.2), at(q, c, y0 + 0.2), at(q, a, y0 + 0.2), at(p, a, y0 + 0.2)], [0, 1, 0]); }
    g.use(IN); face(g, [at(p, -h, -SLAB), at(q, -h, -SLAB), at(q, h, -SLAB), at(p, h, -SLAB)], [0, -1, 0]); k.floor([at(p, -h - 0.6, 0), at(q, -h - 0.6, 0), at(q, h + 0.6, 0), at(p, h + 0.6, 0)]);
    if (u.plain) continue; const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2; for (const e of [-1, 1]) { const o = 2.9 * e, x = mx + p.nx * o, z = mz + p.nz * o; d.at(x, -SLAB - 0.09, z, Math.atan2(p.tx, p.tz), () => { d.use(TUBE).box(-0.03, 0, -0.6, 0.03, 0.06, 0.6); d.use(PIPE).box(-0.06, 0.06, -0.64, 0.06, 0.09, 0.64); }); }
    k.lamp(mx, -SLAB - 0.3, mz, 0.9, 9); }
  // ---- heads: a beam over each mouth with the clearance, and where the box is wider than the ramp a piece of wall beside it
  for (const [p, f, w, s] of [[B[0], -1, u.w[0], 'w'], [B.at(-1), 1, u.w[2], 'e']]) {
    const g = k.b(p.x, p.z), d = k.d(p.x, p.z), N = [p.tx * f, 0, p.tz * f], H = h + WALL, out = (o, y, t) => { const c = at(p, o, y); return [c[0] + p.tx * f * t, y, c[2] + p.tz * f * t]; };
    g.use(CON); face(g, [out(-H, -SLAB, 0.3), out(H, -SLAB, 0.3), out(H, TOP, 0.3), out(-H, TOP, 0.3)], N); face(g, [out(-H, -SLAB, 0), out(H, -SLAB, 0), out(H, -SLAB, 0.3), out(-H, -SLAB, 0.3)], [0, -1, 0]); g.use(CAP); face(g, [out(-H, TOP, 0), out(H, TOP, 0), out(H, TOP, 0.3), out(-H, TOP, 0.3)], [0, 1, 0]); face(g, [out(-H, -0.05, 0), out(H, -0.05, 0), out(H, TOP, 0), out(-H, TOP, 0)], [-N[0], 0, -N[2]]); const A = out(-H, 0, 0.15), Z = out(H, 0, 0.15); k.block(A[0], A[2], Z[0], Z[2], -SLAB, 1.15);
    for (const e of [-1, 1]) if (w / 2 < h - 0.05 || u.plain) { g.use(CON); for (const [t, m] of [[0, -1], [0.3, 1]]) face(g, [out((w / 2 - 0.12) * e, y0 - 0.06, t), out(H * e, y0 - 0.06, t), out(H * e, -SLAB, t), out((w / 2 - 0.12) * e, -SLAB, t)], [N[0] * m, 0, N[2] * m]); face(g, [out((w / 2 - 0.12) * e, y0 - 0.06, 0), out((w / 2 - 0.12) * e, y0 - 0.06, 0.3), out((w / 2 - 0.12) * e, -SLAB, 0.3), out((w / 2 - 0.12) * e, -SLAB, 0)], [-p.nx * e, 0, -p.nz * e]); }
    if (u.plain) continue; d.use(PIPE); for (const y of [TOP + 0.28, TOP + 0.55]) d.cyl(out(-H, y, 0.15), out(H, y, 0.15), 0.024, 0.024, 5, false);
    const n = Math.round(2 * H / 0.42); for (let i = 0; i < n; i++) { const a = -H + 2 * H * i / n, b = -H + 2 * H * (i + 1) / n; d.use(i % 2 ? YEL : BLK); face(d, [out(a, -SLAB + 0.02, 0.306), out(b, -SLAB + 0.02, 0.306), out(b, -SLAB + 0.26, 0.306), out(a, -SLAB + 0.26, 0.306)], N); }
    const uv = k.signs.text('rub' + s, 3.6, 0.62, 170, '#f4f1e6', [{ t: 'ऊँचाई 3.5 मी.   HEIGHT 3.5 M', s: 0.72, c: '#b3201a', w: 800 }], { border: '#b3201a', bw: 0.05 }), c = out(0, 0.08, 0.32); board(k.s(c[0], c[2]), uv, c[0], 0.08, c[2], Math.atan2(N[0], N[2]), 3.6, 0.62, 0.9);
    // grating of the drain across the lowest point
    const G = out(0, y0, 0.9); d.use(DRAIN); face(d, [out(-w / 2 + 0.3, y0 + 0.012, 0.7), out(w / 2 - 0.3, y0 + 0.012, 0.7), out(w / 2 - 0.3, y0 + 0.012, 1.15), out(-w / 2 + 0.3, y0 + 0.012, 1.15)], [0, 1, 0]); void G; }
  // ---- blue boards where the ramps begin, on the left of whoever drives in
  if (!u.plain) for (const [S, f, w, key2, text] of [[L.west, 1, u.w[0], 'ruw', [{ t: 'अनाज मंडी, सब्ज़ी मंडी', s: 0.42, c: '#fff', w: 700 }, { t: 'ANAJ MANDI, SABZI MANDI', s: 0.36, c: '#fff', w: 700 }]], [L.east, -1, u.w[2], 'rue', [{ t: 'रेलवे अंडरपास', s: 0.46, c: '#fff', w: 700 }, { t: 'RAILWAY UNDERPASS', s: 0.36, c: '#fff', w: 700 }]]]) {
    const R = f > 0 ? S : [...S].reverse(), p = R.find(q => q.y < -0.05) ?? R[1], o = -(w / 2 + 0.62) * f, c = at(p, o, 0), g = k.d(c[0], c[2]), a = Math.atan2(-p.tx * f, -p.tz * f); g.use(PIPE); for (const e of [-0.8, 0.8]) g.cyl([c[0] + p.nx * e, 0, c[2] + p.nz * e], [c[0] + p.nx * e, 3.1, c[2] + p.nz * e], 0.04, 0.04, 6);
    const uv = k.signs.text(key2, 2.3, 0.95, 150, '#1c4f9c', text, { border: '#fff', bw: 0.035 }); board(k.s(c[0], c[2]), uv, c[0] - p.tx * f * 0.06, 2.62, c[2] - p.tz * f * 0.06, a, 2.3, 0.95, 0.6); g.use(PIPE).at(c[0], 2.62, c[2], a, () => g.box(-1.15, -0.475, -0.05, 1.15, 0.475, 0.03, 'f')); k.block(c[0] - p.nx * 0.85, c[2] - p.nz * 0.85, c[0] + p.nx * 0.85, c[2] + p.nz * 0.85, 0, 3); }
}
