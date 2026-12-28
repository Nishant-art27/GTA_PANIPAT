// Geometry kit for the bike and the rider (runs in Node only, the app loads the baked result).
// A geometry g = { p:[x,y,z..], n:[..], t:[u,v..], i:[..] }. Normals are exact wherever the shape allows it, so chrome and paint reflect cleanly.
import * as THREE from '../../../vendor/three/build/three.module.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const { PI, sin, cos, abs, min, max, sqrt, hypot, sign, atan2 } = Math; export const TAU = PI * 2, rad = d => d * PI / 180;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** global budget: scales round segments and fillet steps of everything below */
export const Q = { seg: 0.64, fil: 0.72, sec: 0.7 };
const segs = n => n > 8 ? max(8, Math.round(n * Q.seg)) : n, secs = n => n > 6 ? max(6, Math.round(n * Q.sec)) : n;
export const geo = () => ({ p: [], n: [], t: [], i: [] });
export const vcount = g => g.p.length / 3;
export function vert(g, p, n, u = 0, v = 0) { const k = g.p.length / 3; g.p.push(p.x, p.y, p.z); g.n.push(n.x, n.y, n.z); g.t.push(u, v); return k; }
export function add(a, ...gs) { for (const b of gs) { const o = a.p.length / 3; for (const v of b.p) a.p.push(v); for (const v of b.n) a.n.push(v); for (const v of b.t) a.t.push(v); for (const v of b.i) a.i.push(v + o); } return a; }
export const merge = (...gs) => add(geo(), ...gs.flat(9).filter(Boolean));
/** transform by Matrix4 (normals too); mirrored matrices keep a correct winding */
export function xf(g, m) {
  if (Array.isArray(g)) g = merge(g);
  const n3 = new THREE.Matrix3().getNormalMatrix(m), a = V(), flip = m.determinant() < 0, o = { p: new Array(g.p.length), n: new Array(g.n.length), t: g.t.slice(), i: g.i.slice() };
  for (let k = 0; k < g.p.length; k += 3) { a.set(g.p[k], g.p[k + 1], g.p[k + 2]).applyMatrix4(m); o.p[k] = a.x; o.p[k + 1] = a.y; o.p[k + 2] = a.z; a.set(g.n[k], g.n[k + 1], g.n[k + 2]).applyMatrix3(n3).normalize(); o.n[k] = a.x; o.n[k + 1] = a.y; o.n[k + 2] = a.z; }
  if (flip) for (let k = 0; k < o.i.length; k += 3) { const t = o.i[k]; o.i[k] = o.i[k + 1]; o.i[k + 1] = t; }
  return o;
}
export const move = (g, x, y, z) => xf(g, new THREE.Matrix4().makeTranslation(x, y, z));
export const mirrorX = g => xf(g, new THREE.Matrix4().makeScale(-1, 1, 1));
export const both = (...g) => { const a = merge(g); return merge(a, mirrorX(a)); };
export const scale = (g, x, y = x, z = x) => xf(g, new THREE.Matrix4().makeScale(x, y, z));
export const turn = (g, x, y, z, order = 'XYZ') => xf(g, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, order)));
/** place a shape built around the +y axis so that its axis runs from a towards b (origin at a) */
export function along(g, a, b, spin = 0) { const d = b.clone().sub(a).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), spin)); return xf(g, new THREE.Matrix4().compose(a, q, V(1, 1, 1))); }

// ---------------------------------------------------------------- 2D profiles
/** Fillet the corners of a polyline [[x,y,radius?,steps?]..]. -> [{x,y,nx,ny,s}] with exact normals (to the right of the direction of travel). radius 0 = hard edge (point is doubled). */
export function profile(pts, closed = false) {
  const N = pts.length, out = [], P = k => pts[(k + N) % N], dir = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = hypot(dx, dy) || 1; return [dx / L, dy / L, L]; };
  const put = (x, y, d) => out.push({ x, y, nx: d[1], ny: -d[0] });
  for (let k = 0; k < N; k++) {
    const c = P(k); if (!closed && k === 0) { put(c[0], c[1], dir(c, P(1))); continue; } if (!closed && k === N - 1) { put(c[0], c[1], dir(P(k - 1), c)); continue; }
    const a = dir(P(k - 1), c), b = dir(c, P(k + 1)), turnA = atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]); let r = c[2] ?? 0;
    if (abs(turnA) < 1e-4) { put(c[0], c[1], a); continue; }
    if (!r) { put(c[0], c[1], a); put(c[0], c[1], b); continue; }
    const tl = min(r * Math.tan(abs(turnA) / 2), a[2] * 0.499, b[2] * 0.499), R = tl / Math.tan(abs(turnA) / 2), sg = sign(turnA), sx = c[0] - a[0] * tl, sy = c[1] - a[1] * tl, cx = sx - a[1] * R * sg, cy = sy + a[0] * R * sg, n = c[3] ? max(1, Math.round(c[3] * 0.75)) : max(1, Math.ceil(abs(turnA) / Q.fil));
    for (let j = 0; j <= n; j++) { const t = turnA * j / n, co = cos(t), si = sin(t), d = [a[0] * co - a[1] * si, a[0] * si + a[1] * co]; out.push({ x: cx + d[1] * R * sg, y: cy - d[0] * R * sg, nx: d[1], ny: -d[0] }); }
  }
  let s = 0; for (let k = 0; k < out.length; k++) { if (k) s += hypot(out[k].x - out[k - 1].x, out[k].y - out[k - 1].y); out[k].s = s; } return out;
}
/** revolve a profile ([radius, height, fillet]..) round the y axis */
export function lathe(pts, seg = 32, a0 = 0, a1 = TAU, closed = false) {
  seg = segs(seg); const pr = Array.isArray(pts[0]) ? profile(pts, closed) : pts, g = geo(), m = pr.length + (closed ? 1 : 0);
  for (let j = 0; j <= seg; j++) { const a = lerp(a0, a1, j / seg), s = sin(a), c = cos(a); for (let k = 0; k < m; k++) { const q = pr[k % pr.length]; vert(g, V(q.x * s, q.y, q.x * c), V(q.nx * s, q.ny, q.nx * c), j / seg * (a1 - a0) / TAU, q.s); } }
  for (let j = 0; j < seg; j++) for (let k = 0; k + 1 < m; k++) { const q = pr[k % pr.length], w = pr[(k + 1) % pr.length]; if (hypot(q.x - w.x, q.y - w.y) < 1e-7) continue; const a = j * m + k, b = a + m; if (q.x > 1e-7) g.i.push(a, b, a + 1); if (w.x > 1e-7) g.i.push(b, b + 1, a + 1); }
  return fix(g);
}
export const cyl = (r, h, seg = 20, bevel = min(r, h) * 0.12) => lathe([[0, 0], [r, 0, bevel, 2], [r, h, bevel, 2], [0, h]], seg);
export const ring = (r0, r1, h, seg = 32, bevel = h * 0.2) => lathe([[r0, 0, bevel, 1], [r1, 0, bevel, 2], [r1, h, bevel, 2], [r0, h, bevel, 1]], seg, 0, TAU, true);
export const ball = (r, seg = 18, rows = 10) => lathe(Array.from({ length: rows + 1 }, (_, k) => { const a = -PI / 2 + PI * k / rows; return { x: max(0, r * cos(a)), y: r * sin(a), nx: cos(a), ny: sin(a), s: a * r }; }), seg);
export function torus(R, r, seg = 40, sec = 10) { return lathe(Array.from({ length: sec }, (_, k) => { const a = TAU * k / sec; return { x: R + r * cos(a), y: r * sin(a), nx: cos(a), ny: sin(a), s: a * r }; }), seg, 0, TAU, true); }

// ---------------------------------------------------------------- sweeps
/** straight tube pieces joined by round bends: [[x,y,z,bendRadius?]..] -> dense points */
export function bends(pts, R = 0.05, step = 0.22) {
  const P = pts.map(q => q.isVector3 ? q : V(q[0], q[1], q[2])), out = [P[0].clone()];
  for (let k = 1; k + 1 < P.length; k++) {
    const a = P[k].clone().sub(P[k - 1]), b = P[k + 1].clone().sub(P[k]), la = a.length(), lb = b.length(); a.divideScalar(la); b.divideScalar(lb); const th = Math.acos(clamp(a.dot(b), -1, 1)); if (th < 0.01) { out.push(P[k].clone()); continue; }
    const r0 = pts[k][3] ?? R, tl = min(r0 * Math.tan(th / 2), la * 0.49, lb * 0.49), r = tl / Math.tan(th / 2), n = max(2, Math.ceil(th / step)), A = P[k].clone().addScaledVector(a, -tl), ax = a.clone().cross(b).normalize(), toC = ax.clone().cross(a), C = A.clone().addScaledVector(toC, r);
    for (let j = 0; j <= n; j++) out.push(C.clone().add(toC.clone().multiplyScalar(-r).applyAxisAngle(ax, th * j / n)));
  }
  out.push(P[P.length - 1].clone()); return out;
}
export const spline = (pts, n = 24, closed = false) => new THREE.CatmullRomCurve3(pts.map(q => q.isVector3 ? q : V(...q)), closed, 'centripetal').getPoints(n);
/** frames that do not twist along a path */
export function frames(path, upHint) {
  const N = path.length, T = path.map((p, k) => path[min(k + 1, N - 1)].clone().sub(path[max(k - 1, 0)]).normalize()); let x = upHint ? upHint.clone().cross(T[0]) : V(0, 1, 0).cross(T[0]); if (x.lengthSq() < 1e-6) x = V(1, 0, 0).cross(T[0]); x.normalize();
  const F = []; let s = 0; for (let k = 0; k < N; k++) { if (k) { const ax = T[k - 1].clone().cross(T[k]), l = ax.length(); if (l > 1e-7) x.applyAxisAngle(ax.divideScalar(l), Math.asin(min(1, l))); x.addScaledVector(T[k], -x.dot(T[k])).normalize(); s += path[k].distanceTo(path[k - 1]); } F.push({ o: path[k], t: T[k], x: x.clone(), y: T[k].clone().cross(x), s }); } return F;
}
/** round tube. r = number or (0..1) => radius. ends: 'flat' | 'round' | 'open' */
export function tube(path, r, seg = 12, ends = 'round') {
  seg = secs(seg); const F = frames(path), g = geo(), L = F[F.length - 1].s || 1, R = typeof r === 'function' ? r : () => r, rows = [];
  const row = (o, x, y, rr, nz, t, u) => { const st = vcount(g); for (let j = 0; j <= seg; j++) { const a = TAU * j / seg, d = x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a)); vert(g, o.clone().addScaledVector(d, rr), d.clone().multiplyScalar(sqrt(max(0, 1 - nz * nz))).addScaledVector(t, nz), j / seg * TAU * max(rr, 0.001), u); } rows.push(st); };
  const cap = (f, rr, dirn) => { const seq = ends === 'round' ? [0, 0.55, 1] : null; if (!seq) return; for (const q of dirn < 0 ? seq : seq.slice().reverse()) { const a = q * PI / 2; if (q === 1) continue; row(f.o.clone().addScaledVector(f.t, dirn * rr * cos(a) * 0.55), f.x, f.y, rr * sin(a) + 1e-5, dirn * cos(a), f.t, f.s); } };
  cap(F[0], R(0), -1);
  F.forEach((f, k) => { const t = f.s / L, e = 1e-3, slope = typeof r === 'function' ? (R(min(1, t + e)) - R(max(0, t - e))) / (2 * e * L) : 0; row(f.o, f.x, f.y, R(t), -slope / sqrt(1 + slope * slope), f.t, f.s); });
  cap(F[F.length - 1], R(1), 1);
  for (let k = 0; k + 1 < rows.length; k++) for (let j = 0; j < seg; j++) { const a = rows[k] + j, b = rows[k + 1] + j; g.i.push(a, a + 1, b, a + 1, b + 1, b); }
  if (ends === 'flat') for (const [f, rr, d] of [[F[0], R(0), -1], [F[F.length - 1], R(1), 1]]) { const c = vert(g, f.o, f.t.clone().multiplyScalar(d)), st = vcount(g); for (let j = 0; j <= seg; j++) { const a = TAU * j / seg; vert(g, f.o.clone().addScaledVector(f.x, cos(a) * rr).addScaledVector(f.y, sin(a) * rr), f.t.clone().multiplyScalar(d)); } for (let j = 0; j < seg; j++) g.i.push(c, st + j, st + j + 1); }
  return fix(g);
}
export const pipe = (pts, r, seg = 12, R = 0.05, ends = 'round') => tube(bends(pts, R), r, seg, ends);
/** sweep a closed 2D profile (from profile(..,true)) along a path; hint = direction that profile +y should point to at the start */
export function sweep(path, prof, hint, caps = true) {
  const F = frames(path, hint), g = geo(), m = prof.length; F.forEach(f => { for (let k = 0; k <= m; k++) { const q = prof[k % m]; vert(g, f.o.clone().addScaledVector(f.x, q.x).addScaledVector(f.y, q.y), f.x.clone().multiplyScalar(q.nx).addScaledVector(f.y, q.ny), q.s, f.s); } });
  for (let j = 0; j + 1 < F.length; j++) for (let k = 0; k < m; k++) { const a = j * (m + 1) + k, b = a + m + 1; g.i.push(a, a + 1, b, a + 1, b + 1, b); }
  if (caps) for (const [f, d] of [[F[0], -1], [F[F.length - 1], 1]]) { const st = vcount(g); prof.forEach(q => vert(g, f.o.clone().addScaledVector(f.x, q.x).addScaledVector(f.y, q.y), f.t.clone().multiplyScalar(d))); for (const t of triangulate(prof)) g.i.push(st + t[0], st + t[1], st + t[2]); }
  return fix(g);
}
export const triangulate = (outline, holes = []) => THREE.ShapeUtils.triangulateShape(outline.map(q => new THREE.Vector2(q.x, q.y)), holes.map(h => h.map(q => new THREE.Vector2(q.x, q.y))));
/** ribbon that lies on a surface: pts = [{p:Vector3,n:Vector3}..] */
export function ribbon(pts, width, lift = 0.0004, closed = false) {
  const g = geo(), N = pts.length; let s = 0; for (let k = 0; k < N + (closed ? 1 : 0); k++) { const q = pts[k % N], a = pts[closed ? (k - 1 + N) % N : max(0, k - 1)], b = pts[closed ? (k + 1) % N : min(N - 1, k + 1)], t = b.p.clone().sub(a.p).normalize(), w = q.n.clone().cross(t).normalize(), o = q.p.clone().addScaledVector(q.n, lift); if (k) s += q.p.distanceTo(pts[(k - 1) % N].p); vert(g, o.clone().addScaledVector(w, width / 2), q.n, 0, s); vert(g, o.clone().addScaledVector(w, -width / 2), q.n, 1, s); }
  for (let k = 0; k + 1 < vcount(g) / 2; k++) { const a = 2 * k; g.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } return fix(g);
}

// ---------------------------------------------------------------- extrusions, boxes, free surfaces
/** outline [[x,y,fillet]..] (counter-clockwise) in the xy plane, thickness h along +z, rounded edges. holes: same format */
export function extrude(outline, h, bevel = 0.002, holes = [], steps = 2, minSeg) {
  const ccw = q => { let a = 0; for (let i = 0; i < q.length; i++) { const p = q[i], r = q[(i + 1) % q.length]; a += (p.x ?? p[0]) * (r.y ?? r[1]) - (r.x ?? r[0]) * (p.y ?? p[1]); } return a > 0 ? q : q.slice().reverse(); };
  const loop = (pts, hole) => { let L = Array.isArray(pts[0]) ? profile(ccw(pts), true) : pts; if (hole) L = L.slice().reverse().map(q => ({ ...q, nx: -q.nx, ny: -q.ny })); return L; }, O = loop(outline, false), H = holes.map(q => loop(q, true)), g = geo(), b = min(bevel, h / 2 * 0.98);
  const side = L => { const m = L.length, rows = []; const add1 = (off, z, nz) => { const st = vcount(g), c = sqrt(1 - nz * nz); for (let k = 0; k <= m; k++) { const q = L[k % m]; vert(g, V(q.x - q.nx * off, q.y - q.ny * off, z), V(q.nx * c, q.ny * c, nz), q.s, z); } rows.push(st); };
    if (b > 0) for (let j = 0; j <= steps; j++) { const a = PI / 2 * j / steps; add1(b * (1 - sin(a)), b * (1 - cos(a)), -cos(a)); } else add1(0, 0, 0); if (b > 0) for (let j = 0; j <= steps; j++) { const a = PI / 2 * (1 - j / steps); add1(b * (1 - sin(a)), h - b * (1 - cos(a)), cos(a)); } else add1(0, h, 0);
    for (let j = 0; j + 1 < rows.length; j++) for (let k = 0; k < m; k++) { const a = rows[j] + k, c = rows[j + 1] + k; g.i.push(a, a + 1, c, a + 1, c + 1, c); } };
  side(O); H.forEach(side); const inset = L => L.map(q => ({ x: q.x - q.nx * b, y: q.y - q.ny * b })), oi = inset(O), hi = H.map(inset), all = [...oi, ...hi.flat()], tr = triangulate(oi, hi);
  for (const [z, nz] of [[0, -1], [h, 1]]) { const st = vcount(g); for (const q of all) vert(g, V(q.x, q.y, z), V(0, 0, nz), q.x, q.y); for (const t of tr) g.i.push(st + t[0], st + t[1], st + t[2]); }
  return fix(g);
}
export const circle = (x, y, r, n = 10) => Array.from({ length: n }, (_, k) => { const a = TAU * k / n; return { x: x + r * cos(a), y: y + r * sin(a), nx: cos(a), ny: sin(a), s: a * r }; });
export const rrect = (w, h, r, cx = 0, cy = 0) => [[cx - w / 2, cy - h / 2, r], [cx + w / 2, cy - h / 2, r], [cx + w / 2, cy + h / 2, r], [cx - w / 2, cy + h / 2, r]];
/** convex hull of circles [[x,y,r]..] as outline (covers, links) */
export function hullCircles(cs, n = 14) { const pts = []; for (const [x, y, r] of cs) for (let k = 0; k < n * 2; k++) { const a = PI * k / n; pts.push({ x: x + r * cos(a), y: y + r * sin(a), nx: cos(a), ny: sin(a) }); } pts.sort((a, b) => a.x - b.x || a.y - b.y); const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x), half = L => { const h = []; for (const q of L) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 1e-12) h.pop(); h.push(q); } h.pop(); return h; }; const H = [...half(pts), ...half(pts.slice().reverse())]; let s = 0; H.forEach((q, k) => { if (k) s += hypot(q.x - H[k - 1].x, q.y - H[k - 1].y); q.s = s; }); return H; }
/** box with rounded edges, centred */
/** plain box, hard edges, 12 triangles */
export function cube(w, h, d) { const g = geo(); for (let f = 0; f < 6; f++) { const ax = f >> 1, sg = f & 1 ? 1 : -1, st = vcount(g); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0], n = [0, 0, 0], H = [w / 2, h / 2, d / 2]; q[ax] = sg * H[ax]; q[(ax + 1) % 3] = a * H[(ax + 1) % 3]; q[(ax + 2) % 3] = b * H[(ax + 2) % 3]; n[ax] = sg; vert(g, V(...q), V(...n)); } g.i.push(st, st + 1, st + 2, st, st + 2, st + 3); } return fix(g); }
export function rbox(w, h, d, r = 0.004, n = 1) {
  const g = geo(), hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, ts = []; for (let k = 0; k <= n; k++) ts.push([-1, Math.tan((k / n - 1) * PI / 4)]); for (let k = 0; k <= n; k++) ts.push([1, Math.tan(k / n * PI / 4)]);
  for (let f = 0; f < 6; f++) { const ax = f >> 1, sg = f & 1 ? 1 : -1, st = vcount(g), m = ts.length; for (const [sa, ta] of ts) for (const [sb, tb] of ts) { const d3 = [0, 0, 0], c3 = [0, 0, 0], u = (ax + 1) % 3, v = (ax + 2) % 3, hh = [hx, hy, hz]; d3[ax] = sg; d3[u] = ta; d3[v] = tb; c3[ax] = sg * hh[ax]; c3[u] = sa * hh[u]; c3[v] = sb * hh[v]; const nn = V(...d3).normalize(), pp = V(...c3).addScaledVector(nn, r); vert(g, pp, nn, pp.getComponent(u), pp.getComponent(v)); }
    for (let a = 0; a + 1 < m; a++) for (let b = 0; b + 1 < m; b++) { const i = st + a * m + b; g.i.push(i, i + m, i + 1, i + 1, i + m, i + m + 1); } }
  return fix(g);
}
/** free surface fn(u,v)->Vector3 over [0,1]^2 */
export function surface(nu, nv, fn, { wrapU = false, wrapV = false, us, vs, uv } = {}) {
  const U = us ?? Array.from({ length: nu + 1 }, (_, k) => k / nu), W = vs ?? Array.from({ length: nv + 1 }, (_, k) => k / nv), g = geo(), e = 1e-4, w = (v, on) => on ? v - Math.floor(v) : clamp(v, 0, 1);
  for (const u of U) for (const v of W) { const p = fn(u, v), a = fn(w(u + e, wrapU), v), b = fn(w(u - e, wrapU), v), c = fn(u, w(v + e, wrapV)), d = fn(u, w(v - e, wrapV)); let n = a.clone().sub(b).cross(c.clone().sub(d)); if (n.lengthSq() < 1e-22) { const u2 = u < 0.5 ? u + 2e-3 : u - 2e-3, v2 = v < 0.5 ? v + 2e-3 : v - 2e-3; n = fn(u2 + e, v2).sub(fn(u2 - e, v2)).cross(fn(u2, v2 + e).sub(fn(u2, v2 - e))); } n.normalize(); const q = uv ? uv(u, v, p) : [u, v]; vert(g, p, n, q[0], q[1]); }
  const m = W.length; for (let a = 0; a + 1 < U.length; a++) for (let b = 0; b + 1 < m; b++) { const i = a * m + b; g.i.push(i, i + m, i + 1, i + 1, i + m, i + m + 1); } return fix(g, true);
}
/** drop empty triangles and make every triangle face the way its normals point. whole = decide once for the entire surface */
export function fix(g, whole = false) {
  const P = g.p, N = g.n, out = []; let vote = 0; const tri = []; for (let k = 0; k < g.i.length; k += 3) { const a = g.i[k], b = g.i[k + 1], c = g.i[k + 2], ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2], vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, A = hypot(nx, ny, nz); if (A < 1e-13) continue; const d = nx * (N[3 * a] + N[3 * b] + N[3 * c]) + ny * (N[3 * a + 1] + N[3 * b + 1] + N[3 * c + 1]) + nz * (N[3 * a + 2] + N[3 * b + 2] + N[3 * c + 2]); vote += d; tri.push(a, b, c, d); }
  for (let k = 0; k < tri.length; k += 4) { const [a, b, c, d] = [tri[k], tri[k + 1], tri[k + 2], tri[k + 3]]; if ((whole ? vote : d) < 0) out.push(b, a, c); else out.push(a, b, c); } g.i = out; return g;
}
/** closed shapes: make sure the normals look outwards */
export function outward(g) { let x = 0, y = 0, z = 0, d = 0; const n = g.p.length / 3; for (let k = 0; k < g.p.length; k += 3) { x += g.p[k]; y += g.p[k + 1]; z += g.p[k + 2]; } x /= n; y /= n; z /= n; for (let k = 0; k < g.p.length; k += 3) d += (g.p[k] - x) * g.n[k] + (g.p[k + 1] - y) * g.n[k + 1] + (g.p[k + 2] - z) * g.n[k + 2]; return d < 0 ? invert(g) : g; }
/** turn a surface inside out */
export const invert = g => { const o = { p: g.p.slice(), n: g.n.map(v => -v), t: g.t.slice(), i: g.i.slice() }; for (let k = 0; k < o.i.length; k += 3) { const t = o.i[k]; o.i[k] = o.i[k + 1]; o.i[k + 1] = t; } return o; };
/** monotone-ish curve through [[t,v]..] */
export function curve(pts) { return t => { let k = 0; while (k + 2 < pts.length && t > pts[k + 1][0]) k++; const [a, x] = pts[k], [b, y] = pts[k + 1], m = j => { const l = pts[max(0, j - 1)], r = pts[min(pts.length - 1, j + 1)]; return (r[1] - l[1]) / ((r[0] - l[0]) || 1); }, h = b - a, s = clamp((t - a) / h, 0, 1), s2 = s * s, s3 = s2 * s; return x * (2 * s3 - 3 * s2 + 1) + m(k) * h * (s3 - 2 * s2 + s) + y * (3 * s2 - 2 * s3) + m(k + 1) * h * (s3 - s2); }; }

// ---------------------------------------------------------------- small parts
export function bolt(r = 0.005, h = 0.004) { return merge(lathe([[r * 1.42, 0], [r * 1.42, h * 0.25], [r * 0.95, h * 0.25]], 8), lathe([[r, h * 0.2], [r, h * 0.86], [r * 0.8, h], [0, h]], 6)); }
export function dome(r = 0.005, h = 0.003) { return lathe([{ x: r, y: 0, nx: 1, ny: 0, s: 0 }, { x: r * 0.9, y: h * 0.62, nx: 0.75, ny: 0.66, s: h }, { x: 0, y: h, nx: 0, ny: 1, s: r }], 8); }
export function helix(R, r, turns, h, seg = 6, per = 12) { const n = Math.ceil(turns * per), pts = []; for (let k = 0; k <= n; k++) { const a = TAU * turns * k / n; pts.push(V(R * cos(a), h * k / n, R * sin(a))); } return tube(pts, r, seg, 'flat'); }

// ---------------------------------------------------------------- signed distance fields (castings, casquette, the rider)
const vlen = (x, y, z) => sqrt(x * x + y * y + z * z);
export const sd = {
  sphere: (c, r) => (x, y, z) => vlen(x - c[0], y - c[1], z - c[2]) - r,
  ell: (c, r) => (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = vlen(a, b, d), k1 = vlen(a / r[0], b / r[1], d / r[2]); return k1 < 1e-9 ? -min(...r) : k0 * (k0 - 1) / k1; },
  cap: (a, b, r) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = bx * bx + by * by + bz * bz; return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / L, 0, 1); return vlen(px - bx * t, py - by * t, pz - bz * t) - r; }; },
  /** capsule whose radius changes from r1 to r2 */
  cone: (a, b, r1, r2) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2; return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], yy = px * bx + py * by + pz * bz, zz = yy - l2, qx = px * l2 - bx * yy, qy = py * l2 - by * yy, qz = pz * l2 - bz * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2, k = sign(rr) * rr * rr * x2; if (sign(zz) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2; if (sign(yy) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1; return (sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1; }; },
  /** cylinder along axis 0|1|2, half length h, rounded edge e */
  cyl: (c, r, h, ax = 1, e = 0.004) => (x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]], d = p[ax], q = hypot(p[(ax + 1) % 3], p[(ax + 2) % 3]), a = q - r + e, b = abs(d) - h + e; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - e; },
  box: (c, h, e = 0.004) => (x, y, z) => { const a = abs(x - c[0]) - h[0] + e, b = abs(y - c[1]) - h[1] + e, d = abs(z - c[2]) - h[2] + e; return min(max(a, b, d), 0) + vlen(max(a, 0), max(b, 0), max(d, 0)) - e; },
  smooth: (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) { const e = f[i](x, y, z), h = max(k - abs(d - e), 0) / k; d = min(d, e) - h * h * k * 0.25; } return d; },
  or: (...f) => (x, y, z) => { let d = Infinity; for (const g of f) d = min(d, g(x, y, z)); return d; },
  cut: (k, f, ...g) => (x, y, z) => { let d = f(x, y, z); for (const c of g) { const e = -c(x, y, z), h = max(k - abs(d - e), 0) / k; d = max(d, e) + h * h * k * 0.25; } return d; },
  and: (k, f, g) => (x, y, z) => { const d = f(x, y, z), e = g(x, y, z), h = max(k - abs(d - e), 0) / k; return max(d, e) + h * h * k * 0.25; },
  /** field seen through a rigid transform: m places the local shape in the world */
  at: (m, f) => { const e = m.clone().invert().elements; return (x, y, z) => f(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); },
  mirror: f => (x, y, z) => f(abs(x), y, z),
};
export function gradient(f, x, y, z, e = 5e-4) { const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), L = hypot(gx, gy, gz) || 1; return [gx / L, gy / L, gz / L, L / (2 * e)]; }
/** polygonise f = 0 inside a box: surface nets -> quadric decimation -> vertices snapped back onto the surface with exact normals */
export function mesh(f, lo, hi, cell, tris, { ne = 6e-4 } = {}) {
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / cell) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k), X = i => lo[0] + i * cell, Y = j => lo[1] + j * cell, Z = k => lo[2] + k * cell;
  // coarse pass skips empty space (fields are close to true distances)
  const B = 4; for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) { const h = cell * B * 0.5, d = f(X(i) + h, Y(j) + h, Z(k) + h), far = abs(d) > cell * B * 1.35; for (let c = k; c < min(nz, k + B); c++) for (let b = j; b < min(ny, j + B); b++) for (let a = i; a < min(nx, i + B); a++) D[id(a, b, c)] = far ? d : f(X(a), Y(b), Z(c)); }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [], q = [];
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    let m = 0; const c = []; for (let b = 0; b < 8; b++) { const d = D[id(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2 & 1))]; c.push(d); if (d < 0) m |= 1 << b; } if (m === 0 || m === 255) continue; let sx = 0, sy = 0, sz = 0, cn = 0;
    for (let a = 0; a < 8; a++) for (let ax = 0; ax < 3; ax++) { const b = a | 1 << ax; if (b === a || (c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); sx += (a & 1) + (ax === 0 ? t : 0); sy += (a >> 1 & 1) + (ax === 1 ? t : 0); sz += (a >> 2 & 1) + (ax === 2 ? t : 0); cn++; }
    vid[id(i, j, k)] = P.length / 3; P.push(X(i) + sx / cn * cell, Y(j) + sy / cn * cell, Z(k) + sz / cn * cell);
  }
  for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) { const d0 = D[id(i, j, k)] < 0; const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? q.push(a, b, c, a, c, d) : q.push(a, c, b, a, d, c); };
    if (d0 !== D[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], d0); if (d0 !== D[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], d0); if (d0 !== D[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], d0); }
  const snap = (A, k) => { for (let it = 0; it < 3; it++) { const x = A[k], y = A[k + 1], z = A[k + 2], d = f(x, y, z), g = gradient(f, x, y, z, ne); const s = clamp(d / max(0.4, g[3]), -cell, cell); A[k] -= g[0] * s; A[k + 1] -= g[1] * s; A[k + 2] -= g[2] * s; } };
  for (let k = 0; k < P.length; k += 3) snap(P, k); const S = tris && q.length / 3 > tris ? decimate(P, q, tris) : { p: P, i: q }; const g = geo();
  for (let k = 0; k < S.p.length; k += 3) { snap(S.p, k); const d = gradient(f, S.p[k], S.p[k + 1], S.p[k + 2], ne); vert(g, V(S.p[k], S.p[k + 1], S.p[k + 2]), V(d[0], d[1], d[2]), S.p[k + 2], S.p[k + 1]); } g.i = S.i; return fix(g);
}
/** quadric error decimation (Garland-Heckbert) down to n triangles */
export function decimate(P, I, target) {
  const nv = P.length / 3, Q = new Float64Array(nv * 10), alive = new Uint8Array(nv).fill(1), F = [], vf = Array.from({ length: nv }, () => new Set()); let live = 0;
  const plane = (a, b, c) => { const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2], vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const L = hypot(x, y, z); if (L < 1e-16) return null; x /= L; y /= L; z /= L; return [x, y, z, -(x * P[3 * a] + y * P[3 * a + 1] + z * P[3 * a + 2]), L / 2]; };
  const addQ = (v, [a, b, c, d, w]) => { const o = v * 10; Q[o] += w * a * a; Q[o + 1] += w * a * b; Q[o + 2] += w * a * c; Q[o + 3] += w * a * d; Q[o + 4] += w * b * b; Q[o + 5] += w * b * c; Q[o + 6] += w * b * d; Q[o + 7] += w * c * c; Q[o + 8] += w * c * d; Q[o + 9] += w * d * d; };
  for (let k = 0; k < I.length; k += 3) { const t = [I[k], I[k + 1], I[k + 2]]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; const pl = plane(...t); const id = F.length; F.push(t); live++; for (const v of t) { vf[v].add(id); if (pl) addQ(v, pl); } }
  const cost = (u, v) => { const q = new Float64Array(10); for (let k = 0; k < 10; k++) q[k] = Q[u * 10 + k] + Q[v * 10 + k]; const ev = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
    const a = q[0], b = q[1], c = q[2], d = q[4], e = q[5], g = q[7], det = a * (d * g - e * e) - b * (b * g - e * c) + c * (b * e - d * c), ux = P[3 * u], uy = P[3 * u + 1], uz = P[3 * u + 2], vx = P[3 * v], vy = P[3 * v + 1], vz = P[3 * v + 2], mx = (ux + vx) / 2, my = (uy + vy) / 2, mz = (uz + vz) / 2, L2 = (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2; let best = [ev(mx, my, mz), mx, my, mz];
    if (abs(det) > 1e-14) { const r = [-q[3], -q[6], -q[8]], x = (r[0] * (d * g - e * e) - b * (r[1] * g - e * r[2]) + c * (r[1] * e - d * r[2])) / det, y = (a * (r[1] * g - e * r[2]) - r[0] * (b * g - e * c) + c * (b * r[2] - r[1] * c)) / det, z = (a * (d * r[2] - r[1] * e) - b * (b * r[2] - r[1] * c) + r[0] * (b * e - d * c)) / det; if ((x - mx) ** 2 + (y - my) ** 2 + (z - mz) ** 2 < L2 * 1.5) { const w = ev(x, y, z); if (w < best[0]) best = [w, x, y, z]; } }
    best[0] = max(0, best[0]) + L2 * 1e-7; return best; };
  const heap = [], ver = new Uint32Array(nv), up = e => { heap.push(e); let i = heap.length - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  const push = (u, v) => { const c = cost(u, v); up([c[0], u, v, ver[u], ver[v], c[1], c[2], c[3]]); }, seen = new Set(); F.forEach(t => { for (let k = 0; k < 3; k++) { const u = min(t[k], t[(k + 1) % 3]), v = max(t[k], t[(k + 1) % 3]), key = u * nv + v; if (!seen.has(key)) { seen.add(key); push(u, v); } } });
  while (live > target && heap.length) {
    const [, u, v, au, av, x, y, z] = pop(); if (!alive[u] || !alive[v] || ver[u] !== au || ver[v] !== av) continue;
    const nb = w => { const s = new Set(); for (const f of vf[w]) for (const q of F[f]) if (q !== w) s.add(q); return s; }, nu = nb(u), nv2 = nb(v); let shared = 0; for (const q of nu) if (nv2.has(q)) shared++; if (shared !== 2) continue;
    let bad = false; for (const w of [u, v]) for (const f of vf[w]) { const t = F[f]; if (t.includes(u) && t.includes(v)) continue; const a = plane(...t), o = [P[3 * w], P[3 * w + 1], P[3 * w + 2]]; P[3 * w] = x; P[3 * w + 1] = y; P[3 * w + 2] = z; const b = plane(...t);[P[3 * w], P[3 * w + 1], P[3 * w + 2]] = o; if (!b || (a && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0.35)) { bad = true; break; } } if (bad) continue;
    P[3 * u] = x; P[3 * u + 1] = y; P[3 * u + 2] = z; for (let k = 0; k < 10; k++) Q[u * 10 + k] += Q[v * 10 + k]; alive[v] = 0; for (const f of vf[v]) { const t = F[f]; if (t.includes(u)) { for (const q of t) if (q !== v) vf[q].delete(f); F[f] = null; live--; } else { t[t.indexOf(v)] = u; vf[u].add(f); } } vf[v].clear(); ver[u]++; for (const q of nb(u)) push(min(u, q), max(u, q));
  }
  const map = new Int32Array(nv).fill(-1), p = [], i = []; for (const t of F) if (t) for (const v of t) { if (map[v] < 0) { map[v] = p.length / 3; p.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]); } i.push(map[v]); } return { p, i };
}
export { THREE };
