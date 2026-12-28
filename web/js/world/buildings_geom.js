// Vertex writers and small geometry helpers for the buildings worker (no three.js, no DOM).
// One vertex = position f32x3 | normal i8x4 | uv i16x2 (1/512 tile) | colour u8x4 (rgb sRGB, a = ambient occlusion) | info u8x4 (layer, seed, age, light) | ext u8x4 (decimetres below the top of the wall, stain, glow, flags)
export const FLAG = { FARWIN: 1, NOWEATHER: 2, INTERIOR: 4, SIGN: 8, SHIFT: 16 /* window of a mill: lit all night */ };
export class Out {
  constructor(cap = 6000) { this.n = 0; this.m = 0; this.#alloc(cap); this.layer = 0; this.r = this.g = this.b = 255; this.seed = 0; this.age = 0; this.light = 0; this.top = 1e9; this.stain = 0; this.glow = 0; this.flag = 0; this.nx = 0; this.ny = 0; this.nz = 0; }
  #alloc(c) {
    const p = new Float32Array(c * 3), k = new Int8Array(c * 4), u = new Int16Array(c * 2), q = new Uint8Array(c * 4), f = new Uint8Array(c * 4), e = new Uint8Array(c * 4), i = new Uint32Array(c * 1.5 | 0);
    if (this.n) { p.set(this.pos.subarray(0, this.n * 3)); k.set(this.nrm.subarray(0, this.n * 4)); u.set(this.uv.subarray(0, this.n * 2)); q.set(this.col.subarray(0, this.n * 4)); f.set(this.inf.subarray(0, this.n * 4)); e.set(this.ext.subarray(0, this.n * 4)); i.set(this.idx.subarray(0, this.m)); }
    this.cap = c; this.pos = p; this.nrm = k; this.uv = u; this.col = q; this.inf = f; this.ext = e; this.idx = i;
  }
  need(v, i) { if (this.n + v > this.cap || this.m + i > this.idx.length) this.#alloc(Math.max(this.cap * 2, this.n + v, Math.ceil((this.m + i) / 1.5) + 8)); }
  tint(c, k = 1) { this.r = Math.min(255, (c >> 16 & 255) * k); this.g = Math.min(255, (c >> 8 & 255) * k); this.b = Math.min(255, (c & 255) * k); return this; }
  mat(layer, c, k = 1) { this.layer = layer; return this.tint(c, k); }
  norm(x, y, z) { this.nx = x * 127; this.ny = y * 127; this.nz = z * 127; return this; }
  v(x, y, z, u, v, ao = 1) {
    const n = this.n++, a = n * 3, b = n * 4, c = n * 2;
    this.pos[a] = x; this.pos[a + 1] = y; this.pos[a + 2] = z; this.nrm[b] = this.nx; this.nrm[b + 1] = this.ny; this.nrm[b + 2] = this.nz; this.uv[c] = Math.round(u * 512); this.uv[c + 1] = Math.round(v * 512);
    this.col[b] = this.r; this.col[b + 1] = this.g; this.col[b + 2] = this.b; this.col[b + 3] = ao * 255; this.inf[b] = this.layer; this.inf[b + 1] = this.seed; this.inf[b + 2] = this.age * 255; this.inf[b + 3] = this.light;
    const t = (this.top - y) * 10; this.ext[b] = t > 254 ? 255 : t < 0 ? 0 : t; this.ext[b + 1] = this.stain * 255; this.ext[b + 2] = this.glow * 255; this.ext[b + 3] = this.flag; return n;
  }
  q() { const n = this.n - 4, i = this.idx, m = this.m; i[m] = n; i[m + 1] = n + 1; i[m + 2] = n + 2; i[m + 3] = n; i[m + 4] = n + 2; i[m + 5] = n + 3; this.m += 6; }
  t(a, b, c) { const m = this.m; this.idx[m] = a; this.idx[m + 1] = b; this.idx[m + 2] = c; this.m += 3; }
  /** triangles narrower than `thin` metres (bars, frames, edges) go to the end. -> [index, corners before them] */
  #sorted(thin) {
    const m = this.m, q = this.idx, p = this.pos, a = new (this.n < 65536 ? Uint16Array : Uint32Array)(m), l = (i, j) => Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1], p[i + 2] - p[j + 2]); let lo = 0, hi = m;
    for (let k = 0; k < m; k += 3) { const i = q[k] * 3, j = q[k + 1] * 3, e = q[k + 2] * 3, x = l(i, j), y = l(j, e), z = l(e, i), s = (x + y + z) / 2, wide = 2 * Math.sqrt(Math.max(0, s * (s - x) * (s - y) * (s - z))) >= thin * Math.max(x, y, z), o = wide ? lo : hi -= 3; if (wide) lo += 3; a[o] = q[k]; a[o + 1] = q[k + 1]; a[o + 2] = q[k + 2]; }
    return [a, lo];
  }
  /** exact-size copies, ready to transfer */
  done(thin = 0) { const n = this.n, bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { const v = this.pos[i], k = i % 3; if (v < bb[k]) bb[k] = v; if (v > bb[k + 3]) bb[k + 3] = v; } const [idx, big] = thin ? this.#sorted(thin) : [n < 65536 ? new Uint16Array(this.idx.subarray(0, this.m)) : this.idx.slice(0, this.m), this.m]; return n ? { n, bb, big, pos: this.pos.slice(0, n * 3), nrm: this.nrm.slice(0, n * 4), uv: this.uv.slice(0, n * 2), col: this.col.slice(0, n * 4), inf: this.inf.slice(0, n * 4), ext: this.ext.slice(0, n * 4), idx } : null; }
  reset() { this.n = this.m = 0; return this; }
}
export const buffersOf = d => d ? [d.pos.buffer, d.nrm.buffer, d.uv.buffer, d.col.buffer, d.inf.buffer, d.ext.buffer, d.idx.buffer] : [];
/** Deterministic random stream */
export const rng = s => { let a = (s ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
/** A vertical wall seen from outside: s runs left -> right (metres), d outwards, y up. */
export class Wall {
  constructor(lx, lz, rx, rz) { this.L = Math.hypot(rx - lx, rz - lz) || 1e-6; this.ox = lx; this.oz = lz; this.tx = (rx - lx) / this.L; this.tz = (rz - lz) / this.L; this.nx = -this.tz; this.nz = this.tx; this.u = 0; }
  x(s, d) { return this.ox + this.tx * s + this.nx * d; }
  z(s, d) { return this.oz + this.tz * s + this.nz * d; }
}
let SZ = null; // tile size of each layer
const FOOT = -0.15; // walls go a little into the ground, which is not perfectly flat
export const setSizes = s => { SZ = s; };
/** wall-parallel face. Texture in metres. a = ambient occlusion [bottom, top] */
export function face(o, w, s0, s1, y0, y1, d = 0, ab = 1, at = 1) {
  if (s1 - s0 < 0.004 || y1 - y0 < 0.004) return; if (y0 === 0) y0 = FOOT; o.need(4, 6); o.norm(w.nx, 0, w.nz); const z = SZ[o.layer], k = Math.floor((s0 + w.u) / z[0]) * z[0], u0 = (s0 + w.u - k) / z[0], u1 = (s1 + w.u - k) / z[0], v0 = y0 / z[1], v1 = y1 / z[1];
  const ax = w.x(s0, d), az = w.z(s0, d), bx = w.x(s1, d), bz = w.z(s1, d); o.v(ax, y0, az, u0, v0, ab); o.v(bx, y0, bz, u1, v0, ab); o.v(bx, y1, bz, u1, v1, at); o.v(ax, y1, az, u0, v1, at); o.q();
}
/** wall-parallel face that shows a whole picture once (window, gate ...) */
const E0 = 1 / 512, E1 = 1 - 1 / 512;
export function card(o, w, s0, s1, y0, y1, d = 0, u0 = E0, u1 = E1, v0 = E0, v1 = E1, ao = 1) {
  o.need(4, 6); o.norm(w.nx, 0, w.nz); const ax = w.x(s0, d), az = w.z(s0, d), bx = w.x(s1, d), bz = w.z(s1, d);
  o.v(ax, y0, az, u0, v0, ao); o.v(bx, y0, bz, u1, v0, ao); o.v(bx, y1, bz, u1, v1, ao); o.v(ax, y1, az, u0, v1, ao); o.q();
}
/** face across the wall at s, looking right (+1) or left (-1) */
export function cheek(o, w, s, d0, d1, y0, y1, dir, a0 = 1, a1 = 1) {
  if (d1 - d0 < 0.004 || y1 - y0 < 0.004) return; if (y0 === 0) y0 = FOOT; o.need(4, 6); o.norm(w.tx * dir, 0, w.tz * dir); const z = SZ[o.layer], v0 = y0 / z[1], v1 = y1 / z[1], a = dir > 0 ? d1 : d0, b = dir > 0 ? d0 : d1, L = (d1 - d0) / z[0], aa = dir > 0 ? a1 : a0, ab = dir > 0 ? a0 : a1;
  const ax = w.x(s, a), az = w.z(s, a), bx = w.x(s, b), bz = w.z(s, b); o.v(ax, y0, az, 0, v0, aa); o.v(bx, y0, bz, L, v0, ab); o.v(bx, y1, bz, L, v1, ab); o.v(ax, y1, az, 0, v1, aa); o.q();
}
/** horizontal face, up (+1) or down (-1) */
export function flat(o, w, s0, s1, d0, d1, y, dir, a0 = 1, a1 = 1) {
  if (d1 - d0 < 0.004 || s1 - s0 < 0.004) return; o.need(4, 6); o.norm(0, dir, 0); const z = SZ[o.layer], us = (s1 - s0) / z[0], vs = (d1 - d0) / z[1];
  const p = (s, d, u, v, a) => o.v(w.x(s, d), y, w.z(s, d), u, v, a);
  if (dir > 0) { p(s0, d1, 0, 0, a1); p(s1, d1, us, 0, a1); p(s1, d0, us, vs, a0); p(s0, d0, 0, vs, a0); } else { p(s0, d0, 0, 0, a0); p(s1, d0, us, 0, a0); p(s1, d1, us, vs, a1); p(s0, d1, 0, vs, a1); } o.q();
}
export const F = { FRONT: 1, BACK: 2, LEFT: 4, RIGHT: 8, TOP: 16, BOTTOM: 32, ALL: 63, NOBACK: 61, SIDES: 13 };
export function box(o, w, s0, s1, d0, d1, y0, y1, mask = F.NOBACK, ao = 1, aoWall = ao) {
  if (mask & 1) face(o, w, s0, s1, y0, y1, d1, ao, ao);
  if (mask & 2) { const b = new Wall(w.x(s1, d0), w.z(s1, d0), w.x(s0, d0), w.z(s0, d0)); face(o, b, 0, b.L, y0, y1, 0, ao, ao); }
  if (mask & 4) cheek(o, w, s0, d0, d1, y0, y1, -1, aoWall, ao); if (mask & 8) cheek(o, w, s1, d0, d1, y0, y1, 1, aoWall, ao);
  if (mask & 16) flat(o, w, s0, s1, d0, d1, y1, 1, aoWall, ao); if (mask & 32) flat(o, w, s0, s1, d0, d1, y0, -1, aoWall * 0.55, ao * 0.8);
}
/** upright cylinder / cone section */
export function drum(o, x, z, r0, r1, y0, y1, n = 12, cap = true, uRep = null) {
  const sz = SZ[o.layer], ur = uRep ?? Math.max(1, Math.round(2 * Math.PI * r0 / sz[0])), L = Math.hypot(y1 - y0, r0 - r1) || 1, ny = (r0 - r1) / L, nh = (y1 - y0) / L; o.need((n + 1) * 2 + n + 1, n * 9); let p = -1;
  for (let i = 0; i <= n; i++) { const a = -i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); o.norm(c * nh, ny, s * nh); const v0 = o.v(x + c * r0, y0, z + s * r0, i / n * ur, y0 / sz[1]); o.v(x + c * r1, y1, z + s * r1, i / n * ur, y1 / sz[1]); if (i) { o.t(p, v0, v0 + 1); o.t(p, v0 + 1, p + 1); } p = v0; }
  if (cap && r1 > 0.01) { o.norm(0, 1, 0); const c = o.v(x, y1, z, 0, 0); let q = -1; for (let i = 0; i < n; i++) { const a = -i / n * Math.PI * 2, k = o.v(x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1, Math.cos(a) * r1 / sz[0], Math.sin(a) * r1 / sz[1]); if (i) o.t(c, q, k); q = k; } o.t(c, q, c + 1); }
}
/** bar between two points; round when n > 4 */
export function rod(o, ax, ay, az, bx, by, bz, r, n = 4) {
  let dx = bx - ax, dy = by - ay, dz = bz - az; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L; let ux = Math.abs(dy) > 0.9 ? 1 : 0, uy = ux ? 0 : 1, uz = 0, px = dy * uz - dz * uy, py = dz * ux - dx * uz, pz = dx * uy - dy * ux; const pl = Math.hypot(px, py, pz); px /= pl; py /= pl; pz /= pl; const qx = dy * pz - dz * py, qy = dz * px - dx * pz, qz = dx * py - dy * px;
  o.need(n * 4, n * 6);
  for (let i = 0; i < n; i++) { const a0 = i / n * 6.28319, a1 = (i + 1) / n * 6.28319, am = (a0 + a1) / 2, C = Math.cos, S = Math.sin, N = a => o.norm(px * C(a) + qx * S(a), py * C(a) + qy * S(a), pz * C(a) + qz * S(a)); N(am); const e = (a, x, y, z, v) => (n > 4 && N(a), 0) || o.v(x + (px * C(a) + qx * S(a)) * r, y + (py * C(a) + qy * S(a)) * r, z + (pz * C(a) + qz * S(a)) * r, a / 6.3, v); e(a0, ax, ay, az, 0); e(a1, ax, ay, az, 0); e(a1, bx, by, bz, L); e(a0, bx, by, bz, L); o.q(); }
}
/** Ear clipping for the small simple polygons we have. ring = [x,z]*, sum(x_i z_j - x_j z_i) > 0. Returns index triples that look up (+y). */
export function earcut(p) {
  const n = p.length / 2, id = [...Array(n).keys()], out = []; const X = i => p[2 * i], Z = i => p[2 * i + 1], cr = (a, b, c) => (X(b) - X(a)) * (Z(c) - Z(a)) - (X(c) - X(a)) * (Z(b) - Z(a)); let guard = n * n + 8;
  while (id.length > 3 && guard-- > 0) {
    let best = -1, bq = -1; const m = id.length;
    for (let i = 0; i < m; i++) {
      const a = id[(i + m - 1) % m], b = id[i], c = id[(i + 1) % m], k = cr(a, b, c); if (k <= 1e-9) { if (Math.abs(k) <= 1e-9) { best = i; bq = 9; break; } continue; }
      let ok = true; for (const q of id) { if (q === a || q === b || q === c) continue; if (cr(a, b, q) >= -1e-9 && cr(b, c, q) >= -1e-9 && cr(c, a, q) >= -1e-9) { ok = false; break; } }
      if (!ok) continue; const l = Math.max(Math.hypot(X(a) - X(b), Z(a) - Z(b)), Math.hypot(X(c) - X(b), Z(c) - Z(b)), Math.hypot(X(c) - X(a), Z(c) - Z(a))), ql = k / (l * l); if (ql > bq) { bq = ql; best = i; if (m > 24) break; }
    }
    if (best < 0) best = 0; const a = id[(best + m - 1) % m], b = id[best], c = id[(best + 1) % m]; if (Math.abs(cr(a, b, c)) > 1e-9) out.push(a, c, b); id.splice(best, 1);
  }
  if (id.length === 3) out.push(id[0], id[2], id[1]); return out;
}
/** polygon moved inwards by t (mitre joints, clamped) */
export function inset(p, t) {
  const n = p.length / 2, r = new Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n, b = (i + 1) % n, x = p[2 * i], z = p[2 * i + 1]; let ax = x - p[2 * a], az = z - p[2 * a + 1], bx = p[2 * b] - x, bz = p[2 * b + 1] - z; const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb;
    let nx = -az - bz, nz = ax + bx; const q = nx * -az + nz * ax, k = Math.min(t / Math.max(q, 0.25), t * 2.5); r[2 * i] = x + nx * k; r[2 * i + 1] = z + nz * k; }
  return r;
}
export function inside(p, x, z) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const zi = p[i + 1], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < (p[j] - p[i]) * (z - zi) / (zj - zi) + p[i]) c = !c; } return c; }
/** keep the part of polygon p where a*x + b*z + c >= 0 */
export function clip(p, a, b, c) { const r = []; for (let i = 0, n = p.length; i < n; i += 2) { const x = p[i], z = p[i + 1], X = p[(i + 2) % n], Z = p[(i + 3) % n], d = a * x + b * z + c, D = a * X + b * Z + c; if (d >= 0) r.push(x, z); if ((d >= 0) !== (D >= 0)) { const t = d / (d - D); r.push(x + (X - x) * t, z + (Z - z) * t); } } return r; }
/** surface of revolution, smooth. prof = [[r, y], ...] from bottom to top */
export function lathe(o, x, z, prof, n = 16, ribs = 0, ribK = 0.06) {
  const m = prof.length, sz = SZ[o.layer]; o.need((n + 1) * m, n * (m - 1) * 6); const base = o.n, ur = Math.max(1, Math.round(2 * Math.PI * Math.max(...prof.map(p => p[0])) / sz[0]));
  for (let j = 0; j < m; j++) { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(m - 1, j + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nh = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L; for (let i = 0; i <= n; i++) { const t = -i / n * Math.PI * 2, k = ribs ? 1 + ribK * Math.abs(Math.cos(t * ribs / 2)) : 1, C = Math.cos(t), S = Math.sin(t); o.norm(C * nh, ny, S * nh); o.v(x + C * prof[j][0] * k, prof[j][1], z + S * prof[j][0] * k, i / n * ur, prof[j][1] / sz[1]); } }
  for (let j = 0; j + 1 < m; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; o.t(a, c, d); o.t(a, d, b); }
}
/** vertical shaft of any plan (points [x,z]* anticlockwise like a footprint), scaled k0 -> k1 between y0 and y1, flat shaded */
export function shaft(o, cx, cz, plan, k0, k1, y0, y1) { const n = plan.length / 2, sz = SZ[o.layer]; o.need(n * 4, n * 6); for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = plan[2 * j], az = plan[2 * j + 1], bx = plan[2 * i], bz = plan[2 * i + 1], L = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / L, tz = (bz - az) / L, sl = (k0 - k1) * Math.hypot(ax + bx, az + bz) / 2 / Math.max(y1 - y0, 1e-3), q = Math.hypot(1, sl); o.norm(-tz / q, sl / q, tx / q); const u = L * k0 / sz[0]; o.v(cx + ax * k0, y0, cz + az * k0, 0, y0 / sz[1]); o.v(cx + bx * k0, y0, cz + bz * k0, u, y0 / sz[1]); o.v(cx + bx * k1, y1, cz + bz * k1, u, y1 / sz[1]); o.v(cx + ax * k1, y1, cz + az * k1, 0, y1 / sz[1]); o.q(); } }
/** flat ring or disc of a plan, up or down */
export function lid(o, cx, cz, plan, k, y, dir = 1) { const n = plan.length / 2, p = []; for (let i = 0; i < n; i++) p.push(plan[2 * i] * k, plan[2 * i + 1] * k); const t = earcut(p); o.need(n, t.length); o.norm(0, dir, 0); const b = o.n, sz = SZ[o.layer]; for (let i = 0; i < n; i++) o.v(cx + p[2 * i], y, cz + p[2 * i + 1], p[2 * i] / sz[0], p[2 * i + 1] / sz[1]); for (let i = 0; i < t.length; i += 3) dir > 0 ? o.t(b + t[i], b + t[i + 1], b + t[i + 2]) : o.t(b + t[i], b + t[i + 2], b + t[i + 1]); }
/** triangles of a polygon at the height given by fy(x, z), which must be linear on it */
export function sheetPoly(o, p, fy, nrm, uvOf, ao = 1) { const t = earcut(p), n = p.length / 2; if (!t.length) return; o.need(n, t.length); o.norm(nrm[0], nrm[1], nrm[2]); const b = o.n; for (let i = 0; i < n; i++) { const [u, v] = uvOf(p[2 * i], p[2 * i + 1]); o.v(p[2 * i], fy(p[2 * i], p[2 * i + 1]), p[2 * i + 1], u, v, ao); } for (let i = 0; i < t.length; i += 3) o.t(b + t[i], b + t[i + 1], b + t[i + 2]); }
