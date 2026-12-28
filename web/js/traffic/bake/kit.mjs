// Model builder used only at build time (node bake/bake.mjs). Collects simple solids into one mesh with per-vertex colour, roughness, metalness,
// paint zone, lamp id, rig data and baked ambient occlusion. Models face -z, y is up, x is to the right, metres.
import * as THREE from '../../../vendor/three/build/three.module.js';
const { Vector3: V3, Matrix4, Euler, Quaternion } = THREE;
export const v = (x, y, z) => new V3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => x < a ? a : x > b ? b : x, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
// zones: 0 = fixed colour, otherwise the row of the palette texture that an instance picks its colour from (see palette.mjs). uv: [u0,v0,u1,v1] cell in the atlas
export const mat = (c, r = 0.6, m = 0, x = {}) => ({ c: typeof c === 'number' ? hex(c) : c, r, m, z: 0, g: 0, ...x });
export class Model {
  constructor(name, q = 0) { this.name = name; this.q = q; this.V = []; this.F = []; this.stack = [new Matrix4()]; this.flip = false; this.rigs = [{ k: 0 }]; this.lamps = []; this.meta = {}; }
  get M() { return this.stack[this.stack.length - 1]; }
  /** Run fn inside a moved / turned / scaled frame */
  at(x, y, z, fn, { rx = 0, ry = 0, rz = 0, s = 1, order = 'YXZ' } = {}) { const S = typeof s === 'number' ? v(s, s, s) : v(...s), m = new Matrix4().compose(v(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz, order)), S), f = this.flip; if (S.x * S.y * S.z < 0) this.flip = !f; this.stack.push(this.M.clone().multiply(m)); fn(this); this.stack.pop(); this.flip = f; return this; }
  /** both sides: fn(side) with side = 1 (right) and -1 (left, mirrored) */
  sides(fn) { fn(1); this.at(0, 0, 0, () => fn(-1), { s: [-1, 1, 1] }); return this; }
  /** everything made in fn moves with this rig: {k: kind, r: wheel radius, p: [py,pz,qx,qz], w: [w1,w2] or function(point) -> [w1,w2]} */
  rig(r, fn) { if ((r.k === 2 || r.k === 3) && r.p?.[2] && this.M.elements[0] < 0) r = { ...r, p: [r.p[0], r.p[1], -r.p[2], r.p[3]] }; /* on the mirrored side the wheel steers round its own king pin, not round the one of the other side */ this.rigs.push(r); fn(this); this.rigs.pop(); return this; }
  seg(n, lo = 3) { return Math.max(lo, Math.round(n * [1, 0.6, 0.36][this.q])); }
  // ---- raw triangles -------------------------------------------------------------------------------------------------------------------
  /** pos: array of [x,y,z], idx: triangles (counter-clockwise seen from outside), o: {mat | mats(faceIndex), crease (degrees), nrm, uv} */
  add(pos, idx, o = {}) {
    const m = this.M, nm = new THREE.Matrix3().getNormalMatrix(m), P = pos.map(p => v(p[0], p[1], p[2]).applyMatrix4(m)), rig = this.rigs[this.rigs.length - 1], T = [];
    for (let i = 0; i < idx.length; i += 3) { let a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (this.flip) [b, c] = [c, b]; const N = P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a])), A = N.length(); if (A < 1e-9) continue; T.push({ i: [a, b, c], N: N.divideScalar(A), A, f: i / 3 }); }
    let normals = null; if (o.nrm) normals = o.nrm.map(q => v(...q).applyMatrix3(nm).normalize());
    const key = p => Math.round(p.x * 5000) + '_' + Math.round(p.y * 5000) + '_' + Math.round(p.z * 5000), weld = new Map(), id = P.map(p => { const k = key(p); if (!weld.has(k)) weld.set(k, weld.size); return weld.get(k); }), by = Array.from({ length: weld.size }, () => []);
    if (!normals) for (const t of T) for (const c of t.i) by[id[c]].push(t); const cr = Math.cos((o.crease ?? 38) * Math.PI / 180), out = new Map();
    for (const t of T) {
      const M = o.mats ? o.mats(t.f) : o.mat; if (!M) continue; const f = [];
      for (const c of t.i) {
        let N; if (normals) N = normals[c]; else { N = v(0, 0, 0); for (const u of by[id[c]]) if (u.N.dot(t.N) > cr) N.addScaledVector(u.N, u.A); if (N.lengthSq() < 1e-14) N.copy(t.N); N.normalize(); }
        const uv = o.uv ? o.uv[c] : null, k = (o.uv ? c : id[c]) + '|' + Math.round(N.x * 60) + ',' + Math.round(N.y * 60) + ',' + Math.round(N.z * 60) + '|' + (M.id ??= ++MID); let q = out.get(k);
        if (q === undefined) { const w = typeof rig.w === 'function' ? rig.w(v(...pos[c]), P[c]) : rig.w; q = this.V.length; this.V.push({ p: P[c], n: N.clone(), m: M, uv: uv && M.uv ? [lerp(M.uv[0], M.uv[2], uv[0]), lerp(M.uv[1], M.uv[3], uv[1])] : null, rig, w: w ?? [0, 0], ao: 1, noao: !!M.noao }); out.set(k, q); }
        f.push(q);
      }
      this.F.push(f);
    }
    return this;
  }
  // ---- solids ----------------------------------------------------------------------------------------------------------------------------
  /** box centred at (x,y,z). r = soft edge (chamfer with blended normals), tx tz = scale of the top, dx dz = shift of the top, skip = sides to leave out: x+ 'x', x- 'X' ... */
  box(x, y, z, w, h, d, M, { r = 0, tx = 1, tz = 1, dx = 0, dz = 0, skip = '' } = {}) {
    if (this.q > 0 && r < 0.04) r = 0; if (this.q > 1) r = 0; const X = w / 2, Y = h / 2, Z = d / 2, f = (px, py, pz) => { const t = (py + Y) / (2 * Y); return [x + px * lerp(1, tx, t) + dx * t, y + py, z + pz * lerp(1, tz, t) + dz * t]; };
    const pos = [], nrm = [], idx = [], n = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], S = 'xXyYzZ', H = [X, Y, Z], at = {}; r = Math.min(r, X * 0.95, Y * 0.95, Z * 0.95);
    n.forEach((N, i) => { const a = i >> 1, b = (a + 1) % 3, e = (a + 2) % 3; for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) { const c = [0, 0, 0], s = [0, 0, 0]; c[a] = N[a] * H[a]; s[a] = N[a]; c[b] = s1 * (H[b] - r); s[b] = s1; c[e] = s2 * (H[e] - r); s[e] = s2; at[i + ',' + s.join()] = pos.length; pos.push(f(...c)); nrm.push(N); } });
    const g = (i, a, b, c) => at[i + ',' + [a, b, c].join()], quad = (a, b, c, e, N) => { const A = v(...pos[a]), n2 = v(...pos[b]).sub(A).cross(v(...pos[c]).sub(A)); if (n2.dot(N) < 0) idx.push(a, c, b, a, e, c); else idx.push(a, b, c, a, c, e); };
    n.forEach((N, i) => { if (skip.includes(S[i])) return; const a = i >> 1, b = (a + 1) % 3, e = (a + 2) % 3, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const s = [0, 0, 0]; s[a] = N[a]; s[b] = p; s[e] = q; return at[i + ',' + s.join()]; }); quad(...c, v(...N)); });
    if (r > 0) {
      const sg = [1, -1], F = (ax, s) => ax * 2 + (s > 0 ? 0 : 1);
      for (const s of sg) for (const t of sg) { quad(g(F(0, s), s, t, 1), g(F(0, s), s, t, -1), g(F(1, t), s, t, -1), g(F(1, t), s, t, 1), v(s, t, 0)); quad(g(F(0, s), s, 1, t), g(F(0, s), s, -1, t), g(F(2, t), s, -1, t), g(F(2, t), s, 1, t), v(s, 0, t)); quad(g(F(1, s), 1, s, t), g(F(1, s), -1, s, t), g(F(2, t), -1, s, t), g(F(2, t), 1, s, t), v(0, s, t)); }
      for (const a of sg) for (const b of sg) for (const c of sg) { const A = g(F(0, a), a, b, c), B = g(F(1, b), a, b, c), C = g(F(2, c), a, b, c), N = v(...pos[B]).sub(v(...pos[A])).cross(v(...pos[C]).sub(v(...pos[A]))); if (N.dot(v(a, b, c)) > 0) idx.push(A, B, C); else idx.push(A, C, B); }
    }
    const plain = tx === 1 && tz === 1 && !dx && !dz; return this.add(pos, idx, { mat: M, nrm: plain ? nrm : undefined, crease: r > 0 ? 80 : 20 });
  }
  /** rings: arrays of points with the same count. closed: each ring is a loop. mat or mats(i,j). cap0/cap1 close the ends. out: 1 or -1 forces which way is outside (default: away from the middle of the rings) */
  loft(rings, { closed = true, mat: M, mats, cap0 = false, cap1 = false, crease = 45, uv = false, flip = null, capMat } = {}) {
    const n = rings[0].length, m = rings.length, pos = rings.flat(), idx = [], cells = [], L = closed ? n : n - 1;
    if (flip === null) { let s = 0; const cen = r => r.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n, a[2] + p[2] / n], [0, 0, 0]); for (let i = 0; i + 1 < m; i++) { const a = cen(rings[i]), b = cen(rings[i + 1]), c = v((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); for (let j = 0; j < L; j++) { const A = v(...rings[i][j]), B = v(...rings[i][(j + 1) % n]), C = v(...rings[i + 1][(j + 1) % n]), D = v(...rings[i + 1][j]), N = C.clone().sub(A).cross(D.clone().sub(B)); s += N.dot(A.add(C).multiplyScalar(0.5).sub(c)); } } flip = s < 0; }
    const q = (a, b, c, d, k) => { if (flip) [b, d] = [d, b]; idx.push(a, b, c, a, c, d); cells.push(k, k); };
    for (let i = 0; i + 1 < m; i++) for (let j = 0; j < L; j++) { const k = (j + 1) % n; q(i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j, [i, j]); }
    const uvs = uv ? rings.flatMap((r, i) => r.map((_, j) => [j / L, i / (m - 1)])) : undefined; this.add(pos, idx, { mats: mats ? f => mats(...cells[f]) : () => M, crease, uv: uvs });
    const cap = (r, last) => { const c = r.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n, a[2] + p[2] / n], [0, 0, 0]), I = []; for (let j = 0; j < L; j++) { const k = (j + 1) % n; if (last !== flip) I.push(n, j, k); else I.push(n, k, j); } this.add([...r, c], I, { mat: capMat ?? M ?? mats(last ? m - 2 : 0, 0), crease: 30 }); };
    if (cap0) cap(rings[0], false); if (cap1) cap(rings[m - 1], true); return this;
  }
  /** pipe along points. r = radius or function(t). sq: [a,b] flattens the cross-section */
  tube(pts, r, M, { seg = 8, smooth = 0, closed = false, caps = true, up = null, crease = 50, sq = null, mats, raw = false } = {}) {
    let P = pts.map(p => v(...p)); if (smooth && P.length > 2) { const n = this.q ? Math.max(1, Math.round(smooth * [1, 0.6, 0.34][this.q])) : smooth, c = new THREE.CatmullRomCurve3(P, closed, 'centripetal'); P = c.getPoints((P.length - (closed ? 0 : 1)) * n); if (closed) P.pop(); }
    const n = this.seg(seg), m = P.length, R = typeof r === 'function' ? r : () => r, len = [0]; for (let i = 1; i < m; i++) len.push(len[i - 1] + P[i].distanceTo(P[i - 1])); let N = up ? v(...up) : null, pt = null; const rings = [];
    for (let i = 0; i < m; i++) {
      const T = (closed ? P[(i + 1) % m].clone().sub(P[(i - 1 + m) % m]) : P[Math.min(m - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)])).normalize(); if (!N) N = Math.abs(T.y) > 0.9 ? v(0, 0, 1) : v(0, 1, 0);
      if (pt && !up) N.applyQuaternion(new Quaternion().setFromUnitVectors(pt, T)); else if (up) N.set(...up); N.addScaledVector(T, -N.dot(T)).normalize(); pt = T.clone(); const B = T.clone().cross(N), rr = R(len[i] / len[m - 1], i), ring = [];
      for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2 + Math.PI / n, c = Math.cos(a) * (sq ? sq[0] : 1), s = Math.sin(a) * (sq ? sq[1] : 1); ring.push([P[i].x + (N.x * c + B.x * s) * rr, P[i].y + (N.y * c + B.y * s) * rr, P[i].z + (N.z * c + B.z * s) * rr]); } rings.push(ring);
    }
    if (closed) rings.push(rings[0].map(p => [...p])); return raw ? rings : this.loft(rings, { mat: M, mats, cap0: caps && !closed, cap1: caps && !closed, crease });
  }
  /** turned solid around an axis. prof: [[radius, along], ...]. axis 'x' 'y' 'z'. mats(i) per profile step. The outside is on the left when walking along the profile with the axis below (away from the axis for a tyre) */
  lathe(x, y, z, prof, M, { seg = 16, axis = 'y', from = 0, to = 1, crease = 40, mats, lo = 6, inside = false } = {}) {
    const n = this.seg(seg, lo), full = to - from > 0.999, rings = prof.map(([r, h]) => { const o = []; for (let j = 0; j < (full ? n : n + 1); j++) { const a = (from + (to - from) * j / n) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; o.push(axis === 'y' ? [x + c, y + h, z - s] : axis === 'x' ? [x + h, y + c, z + s] : [x + c, y + s, z + h]); } return o; });
    return this.loft(rings, { closed: full, mat: M, mats: mats ? i => mats(i) : undefined, crease, flip: inside });
  }
  cyl(x, y, z, r, h, M, { axis = 'y', seg = 12, r2 = r, b = 0 } = {}) { const p = b && this.q < 1 ? [[0, -h / 2], [r - b, -h / 2], [r, -h / 2 + b], [r2, h / 2 - b], [r2 - b, h / 2], [0, h / 2]] : [[0, -h / 2], [r, -h / 2], [r2, h / 2], [0, h / 2]]; return this.lathe(x, y, z, p, M, { axis, seg, crease: b ? 50 : 35 }); }
  ball(x, y, z, rx, ry, rz, M, { seg = 12, rings = 8, y0 = -1, y1 = 1 } = {}) { const n = this.seg(rings, 4), p = []; for (let i = 0; i <= n; i++) { const a = lerp(Math.asin(y0), Math.asin(y1), i / n); p.push([Math.cos(a), Math.sin(a)]); } return this.at(x, y, z, () => this.lathe(0, 0, 0, p, M, { seg, crease: 80 }), { s: [rx, ry, rz] }); }
  /** flat outline (list of [a,b]) with a thickness. plane 'zy' (side view, a = z), 'xy' (front view) or 'xz' (plan). c = coordinate of the middle, r = soft edge */
  slab(outline, c, depth, M, { plane = 'zy', r = 0, edge = M } = {}) {
    let O = outline.map(p => [...p]), A = 0; for (let i = 0; i < O.length; i++) { const [a, b] = O[i], [d, e] = O[(i + 1) % O.length]; A += a * e - d * b; } if (A < 0) O.reverse(); const n = O.length, tri = THREE.ShapeUtils.triangulateShape(O.map(p => new THREE.Vector2(...p)), []).flat(), put = ([a, b], d) => plane === 'zy' ? [c + d, b, a] : plane === 'xy' ? [a, b, c + d] : [a, c + d, b], h = depth / 2;
    const inset = k => !k ? O : O.map((p, i) => { const q = O[(i - 1 + n) % n], w = O[(i + 1) % n], n1 = norm2(p[1] - q[1], -(p[0] - q[0])), n2 = norm2(w[1] - p[1], -(w[0] - p[0])), mx = n1[0] + n2[0], my = n1[1] + n2[1], l = Math.max(0.35, (mx * mx + my * my) / 2); return [p[0] - mx / l * k, p[1] - my / l * k]; }); if (this.q > 0) r = 0;
    const I = inset(r), want = plane === 'zy' ? v(1, 0, 0) : plane === 'xy' ? v(0, 0, 1) : v(0, 1, 0); for (const s of [1, -1]) { const P = I.map(p => put(p, s * h)), T = []; for (let i = 0; i < tri.length; i += 3) { const [a, b, d] = [tri[i], tri[i + 1], tri[i + 2]], N = v(...P[b]).sub(v(...P[a])).cross(v(...P[d]).sub(v(...P[a]))); T.push(...(N.dot(want) * s > 0 ? [a, b, d] : [a, d, b])); } this.add(P, T, { mat: M, crease: 20 }); }
    const rows = r ? [[I, -h], [O, -h + r], [O, h - r], [I, h]] : [[O, -h], [O, h]], R = rows.map(([o, d]) => o.map(p => put(p, d))); return this.loft(R, { mat: edge, crease: r ? 60 : 30, flip: plane !== 'xy' });
  }
  /** four corners a b c d (counter-clockwise from outside), uv corners 0,0 1,0 1,1 0,1 */
  quad(a, b, c, d, M, { two = false } = {}) { this.add([a, b, c, d], [0, 1, 2, 0, 2, 3], { mat: M, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); if (two) this.add([a, b, c, d], [0, 2, 1, 0, 3, 2], { mat: M, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); return this; }
  /** lamp for the night glow: type 'head' | 'tail', size in metres */
  lamp(type, x, y, z, s = 0.1) { const p = v(x, y, z).applyMatrix4(this.M); this.lamps.push({ type, x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), s }); return this; }
  // ---- stickers: thin patches that lie on what has been built so far -------------------------------------------------------------------------
  freeze() { this.T0 = this.F.map(f => f.map(i => this.V[i].p)); this.N0 = this.F.map(f => f.map(i => this.V[i].n)); return this; }
  /** first hit of a ray with the front side of the frozen surface -> {p, n} */
  ray(o, d) {
    let best = 1e9, hit = null; for (let t = 0; t < this.T0.length; t++) { const [a, b, c] = this.T0[t], e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z, e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z, hx = d.y * e2z - d.z * e2y, hy = d.z * e2x - d.x * e2z, hz = d.x * e2y - d.y * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (det < 1e-12) continue; const f = 1 / det, sx = o.x - a.x, sy = o.y - a.y, sz = o.z - a.z, u = f * (sx * hx + sy * hy + sz * hz); if (u < -1e-5 || u > 1.00001) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = f * (d.x * qx + d.y * qy + d.z * qz); if (w < -1e-5 || u + w > 1.00001) continue; const s = f * (e2x * qx + e2y * qy + e2z * qz); if (s > 1e-5 && s < best) { best = s; const N = this.N0[t]; hit = { p: v(o.x + d.x * s, o.y + d.y * s, o.z + d.z * s), n: N[0].clone().multiplyScalar(1 - u - w).addScaledVector(N[1], u).addScaledVector(N[2], w).normalize() }; } }
    return hit;
  }
  /** frames in which outlines are drawn. front/rear: [x,y], right/left: [z,y], top: [x,z]; or your own {o,u,v,d} */
  static VIEW = { front: { u: [1, 0, 0], v: [0, 1, 0], d: [0, 0, 1], o: [0, 0, -12] }, rear: { u: [1, 0, 0], v: [0, 1, 0], d: [0, 0, -1], o: [0, 0, 12] }, right: { u: [0, 0, 1], v: [0, 1, 0], d: [-1, 0, 0], o: [12, 0, 0] }, left: { u: [0, 0, 1], v: [0, 1, 0], d: [1, 0, 0], o: [-12, 0, 0] }, top: { u: [1, 0, 0], v: [0, 0, 1], d: [0, -1, 0], o: [0, 12, 0] } };
  #frame(view) { const f = Model.VIEW[view] ?? view; return [f.u, f.v, f.d, f.o].map(a => v(...a)); }
  project(view, a, b, off = 0) { const [U, W, Z, O] = this.#frame(view), h = this.ray(O.addScaledVector(U, a).addScaledVector(W, b), Z.normalize()); if (h) h.p.addScaledVector(h.n, off); return h; }
  /** Sticker with any outline, cut into cells so that it follows the curved surface. uv runs over the bounding box (u to the right as seen, v up). */
  decal(view, outline, M, { cell = 0.07, off = 0.004, box = null, flipu = false } = {}) {
    if (this.q) { cell *= [1, 2.4, 6][this.q]; off *= [1, 2.2, 4][this.q]; } const O = outline, xs = O.map(p => p[0]), ys = O.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), nx = Math.max(1, Math.round((x1 - x0) / cell)), ny = Math.max(1, Math.round((y1 - y0) / cell)), B = box ?? [x0, y0, x1, y1];
    const pos = [], nrm = [], uv = [], idx = [], memo = new Map(), pt = p => { const k = Math.round(p[0] * 20000) + '_' + Math.round(p[1] * 20000); if (memo.has(k)) return memo.get(k); const h = this.project(view, p[0], p[1], off); let i = -1; if (h) { i = pos.length; pos.push([h.p.x, h.p.y, h.p.z]); nrm.push([h.n.x, h.n.y, h.n.z]); const s = (p[0] - B[0]) / (B[2] - B[0]); uv.push([flipu ? 1 - s : s, (p[1] - B[1]) / (B[3] - B[1])]); } memo.set(k, i); return i; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const a = lerp(x0, x1, i / nx), b = lerp(x0, x1, (i + 1) / nx), c = lerp(y0, y1, j / ny), d = lerp(y0, y1, (j + 1) / ny); let P = O; P = clip(P, p => p[0] - a, 0); P = clip(P, p => b - p[0], 0); P = clip(P, p => p[1] - c, 1); P = clip(P, p => d - p[1], 1); P = P.filter((p, k) => { const q = P[(k + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5; }); if (P.length < 3) continue;
      const T = P.length === 3 ? [[0, 1, 2]] : THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(...p)), []); for (const t of T) { const [e, f, g] = t.map(k => P[k]), ar = (f[0] - e[0]) * (g[1] - e[1]) - (f[1] - e[1]) * (g[0] - e[0]); if (Math.abs(ar) < 1e-8) continue; const q = t.map(k => pt(P[k])); if (q.some(k => k < 0)) continue; const A = v(...pos[q[0]]), N = v(...pos[q[1]]).sub(A).cross(v(...pos[q[2]]).sub(A)), n = v(...nrm[q[0]]); idx.push(...(N.dot(n) < 0 ? [q[0], q[2], q[1]] : q)); }
    }
    const k = this.stack, f = this.flip; this.stack = [new Matrix4()]; this.flip = false; this.add(pos, idx, { mat: M, nrm, uv }); this.stack = k; this.flip = f; return this;
  }
  /** Raised strip or wire that follows the surface: mouldings, chrome lines, grille bars, door gaps (flat). w = width, h = how far it stands out */
  rail(view, pts, w, h, M, { step = 0.09, seg = 6, smooth = 0, sink = 0.35, taper = false } = {}) {
    if (this.q > 0 && w < 0.012) return this; let P = pts; if (smooth) { const c = new THREE.CatmullRomCurve3(pts.map(p => v(p[0], p[1], 0)), false, 'centripetal'); P = c.getPoints((pts.length - 1) * smooth).map(p => [p.x, p.y]); } if (this.q) step *= 2.5; const Q = [];
    for (let i = 0; i + 1 < P.length; i++) { const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), n = Math.max(1, Math.round(L / step)); for (let k = 0; k < n; k++) Q.push([lerp(P[i][0], P[i + 1][0], k / n), lerp(P[i][1], P[i + 1][1], k / n)]); } Q.push(P[P.length - 1]);
    const H = Q.map(p => this.project(view, p[0], p[1])).filter(Boolean); if (H.length < 2) return this; const n = this.q ? 3 : seg, rings = H.map((q, i) => { const T = H[Math.min(H.length - 1, i + 1)].p.clone().sub(H[Math.max(0, i - 1)].p).normalize(), S = q.n.clone().cross(T).normalize(), e = taper ? Math.min(1, 0.25 + 2.2 * Math.min(i, H.length - 1 - i) / H.length) : 1, r = []; for (let j = 0; j <= n; j++) { const a = Math.PI * j / n, c = Math.cos(a) * w / 2 * e, s = Math.sin(a) * h * e - h * sink; r.push([q.p.x + S.x * c + q.n.x * s, q.p.y + S.y * c + q.n.y * s, q.p.z + S.z * c + q.n.z * s]); } return r; });
    const k = this.stack, f = this.flip; this.stack = [new Matrix4()]; this.flip = false; const mid = H[H.length >> 1], a = v(...rings[H.length >> 1][n >> 1]).sub(mid.p); // outside = away from the surface
    const A = rings[0], C = rings[1], N = v(...C[(n >> 1) + 1]).sub(v(...A[n >> 1])).cross(v(...C[n >> 1]).sub(v(...A[(n >> 1) + 1]))); this.loft(rings, { closed: false, mat: M, crease: 70, flip: N.dot(H[0].n) < 0 }); this.stack = k; this.flip = f; void a; return this;
  }
  get tris() { return this.F.length; }
  bounds() { const b = new THREE.Box3(); for (const q of this.V) b.expandByPoint(q.p); return b; }
}
let MID = 0; const norm2 = (a, b) => { const l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
function clip(P, f) { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = f(a), db = f(b); if (da >= 0) o.push(a); if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; }
/** outline with rounded corners. pts: [a,b] or [a,b,r] with its own radius */
export function round(pts, r = 0.02, n = 4) {
  const o = [], N = pts.length; for (let i = 0; i < N; i++) { const p = pts[i], a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N], R = p[2] ?? r, la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]); const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb], c = clamp(ua[0] * ub[0] + ua[1] * ub[1], -1, 1), h = Math.acos(c) / 2, t = Math.min(R / Math.tan(h), la * 0.48, lb * 0.48); if (R < 1e-4 || !(t > 1e-4)) { o.push([p[0], p[1]]); continue; }
    const A = [p[0] + ua[0] * t, p[1] + ua[1] * t], B = [p[0] + ub[0] * t, p[1] + ub[1] * t]; for (let k = 0; k <= n; k++) { const s = k / n, m = 1 - s; o.push([m * m * A[0] + 2 * m * s * p[0] + s * s * B[0], m * m * A[1] + 2 * m * s * p[1] + s * s * B[1]]); } } return o;
}
/** outline grown (+) or shrunk (-) by k */
export function grow(P, k) { let A = 0; const n = P.length; for (let i = 0; i < n; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % n]; A += a * d - c * b; } const s = A > 0 ? 1 : -1; return P.map((p, i) => { const q = P[(i - 1 + n) % n], w = P[(i + 1) % n], n1 = norm2(p[1] - q[1], -(p[0] - q[0])), n2 = norm2(w[1] - p[1], -(w[0] - p[0])), mx = n1[0] + n2[0], my = n1[1] + n2[1], l = Math.max(0.5, (mx * mx + my * my) / 2); return [p[0] + mx / l * k * s, p[1] + my / l * k * s]; }); }
export const mirror = P => P.map(p => [-p[0], ...p.slice(1)]).reverse();
/** smooth function through [x,y] points without overshoot (monotone cubic); a third value 1 marks a kink */
export function curve(pts) {
  const n = pts.length, d = [], m = new Array(n).fill(0).map(() => [0, 0]); for (let i = 0; i + 1 < n; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0] || 1e-9));
  for (let i = 0; i < n; i++) { const a = d[i - 1] ?? d[i], b = d[i] ?? d[i - 1]; if (pts[i][2]) m[i] = [a, b]; else { const s = a * b <= 0 ? 0 : 2 * a * b / (a + b); m[i] = i === 0 ? [b, b] : i === n - 1 ? [a, a] : [s, s]; } }
  return x => { if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1]; let i = 0; while (x > pts[i + 1][0]) i++; const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i][1] + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1][0]; };
}

// ---- ambient occlusion: how much sky each vertex sees, with the ground underneath ---------------------------------------------------------------
class BVH {
  constructor(T) { this.T = T; this.nodes = []; const n = T.length; this.id = Array.from({ length: n }, (_, i) => i); this.c = T.map(t => [(t[0].x + t[1].x + t[2].x) / 3, (t[0].y + t[1].y + t[2].y) / 3, (t[0].z + t[1].z + t[2].z) / 3]); if (n) this.#build(0, n); }
  #build(a, b) { const N = { a, b, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], l: -1, r: -1 }, me = this.nodes.push(N) - 1; for (let i = a; i < b; i++) for (const p of this.T[this.id[i]]) { N.lo[0] = Math.min(N.lo[0], p.x); N.lo[1] = Math.min(N.lo[1], p.y); N.lo[2] = Math.min(N.lo[2], p.z); N.hi[0] = Math.max(N.hi[0], p.x); N.hi[1] = Math.max(N.hi[1], p.y); N.hi[2] = Math.max(N.hi[2], p.z); } if (b - a > 4) { const e = [0, 1, 2].map(k => N.hi[k] - N.lo[k]), ax = e.indexOf(Math.max(...e)), s = this.id.slice(a, b).sort((x, y) => this.c[x][ax] - this.c[y][ax]); for (let i = a; i < b; i++) this.id[i] = s[i - a]; const m = (a + b) >> 1; N.l = this.#build(a, m); N.r = this.#build(m, b); } return me; }
  cast(ox, oy, oz, dx, dy, dz, max) {
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9), st = [0]; let best = max;
    while (st.length) { const N = this.nodes[st.pop()]; if (!N) continue; const a = (N.lo[0] - ox) * ix, b = (N.hi[0] - ox) * ix, c = (N.lo[1] - oy) * iy, d = (N.hi[1] - oy) * iy, e = (N.lo[2] - oz) * iz, f = (N.hi[2] - oz) * iz, t0 = Math.max(Math.min(a, b), Math.min(c, d), Math.min(e, f)), t1 = Math.min(Math.max(a, b), Math.max(c, d), Math.max(e, f)); if (t1 < 0 || t0 > t1 || t0 > best) continue;
      if (N.l >= 0) { st.push(N.l, N.r); continue; } for (let i = N.a; i < N.b; i++) { const [A, B, C] = this.T[this.id[i]], e1x = B.x - A.x, e1y = B.y - A.y, e1z = B.z - A.z, e2x = C.x - A.x, e2y = C.y - A.y, e2z = C.z - A.z, hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-12) continue; const g = 1 / det, sx = ox - A.x, sy = oy - A.y, sz = oz - A.z, u = g * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = g * (dx * qx + dy * qy + dz * qz); if (w < 0 || u + w > 1) continue; const t = g * (e2x * qx + e2y * qy + e2z * qz); if (t > 1e-4 && t < best) best = t; } }
    return best;
  }
}
const DIRS = n => { const o = []; for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; o.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return o; };
/** reach: how far things shade each other. occ: another version of the model that casts (so that the simple versions get the same shading) */
export function bakeAO(m, { rays = 64, reach = 1.6, ground = 0, min = 0.12, occ = null } = {}) {
  const S = occ ?? m, B = new BVH(S.F.filter(f => !S.V[f[0]].m.sticker).map(f => f.map(i => S.V[i].p))), D = DIRS(rays), up = v(0, 1, 0), memo = new Map();
  for (const q of m.V) {
    if (q.noao) { q.ao = 1; continue; } const key = [q.p.x, q.p.y, q.p.z].map(a => Math.round(a * 60)).join() + '|' + [q.n.x, q.n.y, q.n.z].map(a => Math.round(a * 6)).join(); if (memo.has(key)) { q.ao = memo.get(key); continue; }
    const Q = new Quaternion().setFromUnitVectors(up, q.n), d = v(0, 0, 0); let s = 0, w = 0; const o = q.p.clone().addScaledVector(q.n, 0.015);
    for (const [x, y, z] of D) { d.set(x, y, z).applyQuaternion(Q); const t = B.cast(o.x, o.y, o.z, d.x, d.y, d.z, reach); let vis = t >= reach ? 1 : Math.pow(t / reach, 0.8) * 0.85; if (ground !== null && d.y < -0.02) { const g = (o.y - ground) / -d.y; if (g < t) vis = Math.min(1, 0.42 + 0.18 * Math.min(1, g / 1.5)); } s += vis * y; w += y; }
    q.ao = Math.max(min, Math.min(1, s / w * 1.04)); memo.set(key, q.ao);
  }
  return m;
}
