// Geometry kit of the landmarks. Runs inside the worker (no three.js here): boxes, walls with openings, roofs, arches, domes, railings, sign boards.
// Everything is in metres, world axes (x east, y up, z south). Materials are plain numbers per vertex, one shader draws them all (landmarks.js).
export const L = { plaster: 0, concrete: 1, sheet: 2, brick: 3, lakhori: 4, tile: 5, slab: 6, asphalt: 7, panel: 8, tactile: 9, stone: 10, paver: 11, earth: 12, clump: 13 };
export const SCALE = [2.5, 3, 1, 0.96, 1.05, 1.6, 1.2, 2.5, 1, 0.3, 2, 1, 4, 1.4];
const SQ = Array.from({ length: 256 }, (_, i) => { const s = i / 255, l = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; return Math.round(Math.sqrt(l) * 255); }); // colours travel to the shader as square roots of linear light
const hex = h => { const n = typeof h === 'number' ? h : parseInt(h.slice(1), 16); return [SQ[n >> 16 & 255], SQ[n >> 8 & 255], SQ[n & 255]]; };
/** surface: layer, colour, roughness, metalness, glow (light given off at night, 0..15), age (dirt) */
export const mat = (l, c, r = 0.92, m = 0, g = 0, a = 0.4) => ({ l: L[l] ?? l, c: hex(c), r, m, g, a });
export const lit = (m, g) => ({ ...m, g }), tint = (m, c) => ({ ...m, c: hex(c) });
export const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => a + (b - a) * t;
export class Geo {
  constructor(ox = 0, oz = 0) { this.ox = ox; this.oz = oz; this.cap = 4096; this.n = 0; this.pos = new Float32Array(this.cap * 3); this.nor = new Int8Array(this.cap * 4); this.uv = new Float32Array(this.cap * 2); this.col = new Uint8Array(this.cap * 4); this.srf = new Uint8Array(this.cap * 4); this.idx = []; this.m = mat('plaster', '#cccccc'); this.f = null; }
  #grow() { const c = this.cap *= 2, g = (a, k) => { const b = new a.constructor(c * k); b.set(a); return b; }; this.pos = g(this.pos, 3); this.nor = g(this.nor, 4); this.uv = g(this.uv, 2); this.col = g(this.col, 4); this.srf = g(this.srf, 4); }
  /** run fn in a local frame: origin (x,y,z), turned by a (radians): local z axis points to (sin a, cos a) */
  at(x, y, z, a, fn) { const o = this.f, s = Math.sin(a), c = Math.cos(a), n = { x, y, z, s, c }; if (o) { n.x = o.x + x * o.c + z * o.s; n.z = o.z - x * o.s + z * o.c; n.y = o.y + y; n.s = o.s * c + o.c * s; n.c = o.c * c - o.s * s; } this.f = n; try { fn(this); } finally { this.f = o; } return this; }
  /** local -> world */
  w(x, y, z) { const f = this.f; return f ? [f.x + x * f.c + z * f.s, f.y + y, f.z - x * f.s + z * f.c] : [x, y, z]; }
  use(m) { this.m = m; return this; }
  v(x, y, z, nx, ny, nz, u, w) {
    if (this.n === this.cap) this.#grow(); const i = this.n++, f = this.f, m = this.m; if (f) { const X = f.x + x * f.c + z * f.s, Z = f.z - x * f.s + z * f.c, a = nx * f.c + nz * f.s, b = -nx * f.s + nz * f.c; x = X; z = Z; y += f.y; nx = a; nz = b; }
    this.pos[3 * i] = x - this.ox; this.pos[3 * i + 1] = y; this.pos[3 * i + 2] = z - this.oz; this.nor[4 * i] = Math.round(nx * 127); this.nor[4 * i + 1] = Math.round(ny * 127); this.nor[4 * i + 2] = Math.round(nz * 127);
    this.uv[2 * i] = u; this.uv[2 * i + 1] = w; const c = m.c; this.col[4 * i] = c[0]; this.col[4 * i + 1] = c[1]; this.col[4 * i + 2] = c[2]; this.col[4 * i + 3] = m.a * 255; this.srf[4 * i] = m.l; this.srf[4 * i + 1] = m.r * 255; this.srf[4 * i + 2] = m.m * 255; this.srf[4 * i + 3] = Math.min(255, m.g * 17); return i;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  /** planar texture coordinates for a face with this normal */
  #uv(p, n, k) { if (Math.abs(n[1]) > 0.985) return [p[0] / k, p[2] / k]; const l = Math.hypot(n[0], n[2]), t = [n[2] / l, 0, -n[0] / l], b = cross(n, t); return [(p[0] * t[0] + p[2] * t[2]) / k, (p[0] * b[0] + p[1] * b[1] + p[2] * b[2]) / k]; }
  /** flat face, corners counter-clockwise seen from outside */
  poly(pts, n = null) { n ??= this.normal(pts); const k = SCALE[this.m.l], q = pts.map(p => { const t = this.#uv(p, n, k); return this.v(p[0], p[1], p[2], n[0], n[1], n[2], t[0], t[1]); }); for (let i = 1; i + 1 < q.length; i++) this.idx.push(q[0], q[i], q[i + 1]); return this; }
  normal(p) { let n = [0, 0, 0]; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return nrm(n); }
  /** the same face from both sides, t apart */
  sheet(pts, t = 0.03, under = null) { const n = this.normal(pts); this.poly(pts, n); const m = this.m; if (under) this.m = under; this.poly(pts.map(p => [p[0] - n[0] * t, p[1] - n[1] * t, p[2] - n[2] * t]).reverse(), n.map(v => -v)); this.m = m; return this; }
  /** axis box. skip = string of faces to leave out: w e n s t b */
  box(x0, y0, z0, x1, y1, z1, skip = '') {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0]; const o = c => !skip.includes(c);
    if (o('s')) this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]); if (o('n')) this.poly([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]);
    if (o('e')) this.poly([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]); if (o('w')) this.poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    if (o('t')) this.poly([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]); if (o('b')) this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]); return this;
  }
  /** beam between two points, w wide (level) and h deep */
  bar(a, b, w, h = w) {
    const d = nrm(sub(b, a)), x = nrm(Math.abs(d[1]) > 0.97 ? [1, 0, 0] : [d[2], 0, -d[0]]), y = cross(d, x), P = (p, i, j) => [p[0] + x[0] * i + y[0] * j, p[1] + x[1] * i + y[1] * j, p[2] + x[2] * i + y[2] * j], c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; this.poly([P(a, ...p), P(a, ...q), P(b, ...q), P(b, ...p)]); } this.poly(c.map(p => P(a, ...p)).reverse()); this.poly(c.map(p => P(b, ...p))); return this;
  }
  /** round bar, cone or column */
  cyl(a, b, r0, r1 = r0, seg = 8, cap = true) {
    const d = nrm(sub(b, a)), x = nrm(Math.abs(d[1]) > 0.97 ? [1, 0, 0] : [d[2], 0, -d[0]]), y = cross(d, x), len = Math.hypot(...sub(b, a)), sl = (r0 - r1) / (len || 1), k = SCALE[this.m.l], s = this.n;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), q = Math.sin(t), e = [x[0] * c + y[0] * q, x[1] * c + y[1] * q, x[2] * c + y[2] * q], n = nrm([e[0] + d[0] * sl, e[1] + d[1] * sl, e[2] + d[2] * sl]), u = t * Math.max(r0, r1) / k; this.v(a[0] + e[0] * r0, a[1] + e[1] * r0, a[2] + e[2] * r0, ...n, u, a[1] / k); this.v(b[0] + e[0] * r1, b[1] + e[1] * r1, b[2] + e[2] * r1, ...n, u, (a[1] + len) / k); }
    for (let i = 0; i < seg; i++) { const q = s + i * 2; this.idx.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    if (cap) for (const [p, r, n] of [[b, r1, d], [a, r0, d.map(v => -v)]]) { if (r < 0.03) continue; const c = this.v(...p, ...n, 0, 0), e = this.n; for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, C = Math.cos(t) * r, Q = Math.sin(t) * r; this.v(p[0] + x[0] * C + y[0] * Q, p[1] + x[1] * C + y[1] * Q, p[2] + x[2] * C + y[2] * Q, ...n, C / k, Q / k); } for (let i = 0; i < seg; i++) n === d ? this.idx.push(c, e + i, e + i + 1) : this.idx.push(c, e + i + 1, e + i); }
    return this;
  }
  /** body of revolution round (x,z): profile [[r,y],...] from bottom to top. crease = angle above which edges stay hard. ribs = gores of a melon dome */
  lathe(x, z, prof, seg = 24, { a0 = 0, a1 = Math.PI * 2, ribs = 0, depth = 0.04, hard = 0.6 } = {}) {
    const k = SCALE[this.m.l]; let run = 0;
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], len = Math.hypot(r1 - r0, y1 - y0); if (len < 1e-5) continue; const nn = i => { if (i < 0 || i + 1 >= prof.length) return null; const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
      const me = nn(j), mix = o => o && o[0] * me[0] + o[1] * me[1] > hard ? nrm([o[0] + me[0], o[1] + me[1], 0]) : me, A = mix(nn(j - 1)), B = mix(nn(j + 1)), s = this.n;
      for (let i = 0; i <= seg; i++) { const t = lerp(a0, a1, i / seg), c = Math.cos(t), q = Math.sin(t), g = ribs ? 1 - depth * (1 - Math.abs(Math.sin(t * ribs / 2))) : 1, u = t * Math.max(r0, r1) / k; this.v(x + c * r0 * g, y0, z + q * r0 * g, c * A[0], A[1], q * A[0], u, run / k); this.v(x + c * r1 * g, y1, z + q * r1 * g, c * B[0], B[1], q * B[0], u, (run + len) / k); }
      for (let i = 0; i < seg; i++) { const q = s + i * 2; this.idx.push(q, q + 1, q + 3, q, q + 3, q + 2); } run += len;
    }
    return this;
  }
  /** dome: r at the springing, h = height, pointed 0..1 */
  dome(x, y, z, r, h, seg = 24, { pointed = 0.15, ribs = 0, depth, neck = 0, finial = 0, fm = null } = {}) {
    const p = []; if (neck) p.push([r, y - neck], [r, y]); const n = Math.max(5, seg >> 1); for (let i = neck ? 1 : 0; i <= n; i++) { const t = i / n * Math.PI / 2, c = Math.cos(t), s = Math.sin(t); p.push([r * c * (1 - s * 0.18 * pointed * 4), y + h * s]); } p[p.length - 1][0] = 0.02; this.lathe(x, z, p, seg, { ribs, depth, hard: 0.5 });
    if (finial) { const m = this.m; if (fm) this.m = fm; const f = finial, q = y + h; this.lathe(x, z, [[f * 0.16, q - f * 0.06], [f * 0.2, q + f * 0.08], [f * 0.06, q + f * 0.2], [f * 0.15, q + f * 0.34], [f * 0.05, q + f * 0.48], [f * 0.09, q + f * 0.6], [0.012, q + f]], 8); this.m = m; } return this;
  }
  /** vertical prism over a ring [[x,z],...] (any direction). top/bottom optional materials, null = none */
  prism(ring, y0, y1, { top = this.m, bottom = null, sides = this.m, closed = true, skip = null } = {}) {
    const m = this.m, r = area(ring) < 0 ? [...ring].reverse() : ring; // counter-clockwise seen from above (x right, z down) = outward (dz,-dx)
    if (sides) { this.m = sides; for (let i = 0; i < r.length - (closed ? 0 : 1); i++) { if (skip?.(i)) continue; const a = r[i], b = r[(i + 1) % r.length]; this.poly([[b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]]); } }
    if (top) { this.m = top; this.cap2(r, y1, 1); } if (bottom) { this.m = bottom; this.cap2(r, y0, -1); } this.m = m; return this;
  }
  cap2(ring, y, up = 1, yf = null) { const r = area(ring) < 0 ? [...ring].reverse() : ring, k = SCALE[this.m.l], q = r.map(p => this.v(p[0], yf ? yf(p[0], p[1]) : y, p[1], 0, up, 0, p[0] / k, p[1] / k)); for (const [a, b, c] of ears(r)) up > 0 ? this.idx.push(q[a], q[c], q[b]) : this.idx.push(q[a], q[b], q[c]); return this; }
  /** wall face a -> b (x,z), seen from the left hand when walking a -> b turned outward: outward normal = (dz,-dx). Openings [{s0,s1,y0,y1,d,back,frame,bars,sill}] are cut out and get reveals. */
  wall(a, b, y0, y1, ops = [], d0 = 0.18) {
    const L0 = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L0, uz = (b[1] - a[1]) / L0, nx = uz, nz = -ux, n = [nx, 0, nz], P = (s, y, d = 0) => [a[0] + ux * s - nx * d, y, a[1] + uz * s - nz * d], main = this.m;
    const F = (s0, s1, ya, yb, d = 0) => { if (s1 - s0 > 1e-3 && yb - ya > 1e-3) this.poly([P(s1, ya, d), P(s0, ya, d), P(s0, yb, d), P(s1, yb, d)], n); };
    ops = ops.filter(o => o.s1 > 0.01 && o.s0 < L0 - 0.01).sort((p, q) => p.s0 - q.s0); if (!ops.length) { F(0, L0, y0, y1); return this; }
    const xs = [...new Set([0, L0, ...ops.flatMap(o => [Math.max(0, o.s0), Math.min(L0, o.s1)])].map(v => +v.toFixed(4)))].sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i++) { const s0 = xs[i], s1 = xs[i + 1], m = (s0 + s1) / 2, cut = ops.filter(o => o.s0 < m && o.s1 > m).sort((p, q) => p.y0 - q.y0); let y = y0; for (const o of cut) { F(s0, s1, y, Math.min(y1, o.y0)); y = Math.max(y, o.y1); } F(s0, s1, y, y1); }
    for (const o of ops) {
      const d = o.d ?? d0, { s0, s1 } = o, ya = o.y0, yb = o.y1; this.m = o.reveal ?? main;
      this.poly([P(s0, ya), P(s0, yb), P(s0, yb, d), P(s0, ya, d)]); this.poly([P(s1, ya, d), P(s1, yb, d), P(s1, yb), P(s1, ya)]); this.poly([P(s1, yb), P(s1, yb, d), P(s0, yb, d), P(s0, yb)]); if (ya > y0 + 0.01) this.poly([P(s1, ya, d), P(s1, ya), P(s0, ya), P(s0, ya, d)]);
      if (o.back) { this.m = o.back; F(s0, s1, ya, yb, d); }
      if (o.frame) { this.m = o.frame; const w = o.fw ?? 0.06, e = 0.035, B = (p0, p1, q0, q1) => { const z = d - e; this.poly([P(p1, q0, z), P(p0, q0, z), P(p0, q1, z), P(p1, q1, z)], n); this.poly([P(p0, q0, d), P(p0, q1, d), P(p0, q1, z), P(p0, q0, z)]); this.poly([P(p1, q0, z), P(p1, q1, z), P(p1, q1, d), P(p1, q0, d)]); this.poly([P(p0, q0, d), P(p0, q0, z), P(p1, q0, z), P(p1, q0, d)]); };
        B(s0, s0 + w, ya, yb); B(s1 - w, s1, ya, yb); B(s0 + w, s1 - w, yb - w, yb); B(s0 + w, s1 - w, ya, ya + w); const c = o.cols ?? 1, r = o.rows ?? 1; for (let i = 1; i < c; i++) { const s = lerp(s0, s1, i / c); B(s - w / 2, s + w / 2, ya + w, yb - w); } for (let j = 1; j < r; j++) { const y = lerp(ya, yb, j / r); B(s0 + w, s1 - w, y - w / 2, y + w / 2); } }
      if (o.bars) { this.m = o.bars; const nB = Math.max(2, Math.round((s1 - s0) / 0.13)); for (let i = 1; i < nB; i++) { const s = lerp(s0, s1, i / nB); this.bar(P(s, ya, 0.05), P(s, yb, 0.05), 0.014); } for (let y = ya + 0.35; y < yb - 0.1; y += 0.45) this.bar(P(s0, y, 0.05), P(s1, y, 0.05), 0.02); }
      if (o.sill) { this.m = o.sill; this.at2(P, s0 - 0.08, s1 + 0.08, ya - 0.07, ya, 0.07); } if (o.shade) { this.m = o.shade; this.at2(P, s0 - 0.2, s1 + 0.2, yb + 0.08, yb + 0.16, o.shadeD ?? 0.45); }
    }
    this.m = main; return this;
  }
  /** small box standing out of a wall by d */
  at2(P, s0, s1, y0, y1, d) { const q = (s, y, e) => P(s, y, -e); this.poly([q(s1, y0, d), q(s0, y0, d), q(s0, y1, d), q(s1, y1, d)]); this.poly([q(s0, y1, 0), q(s1, y1, 0), q(s1, y1, d), q(s0, y1, d)]); this.poly([q(s0, y0, d), q(s1, y0, d), q(s1, y0, 0), q(s0, y0, 0)]); this.poly([q(s0, y0, d), q(s0, y0, 0), q(s0, y1, 0), q(s0, y1, d)]); this.poly([q(s1, y0, 0), q(s1, y0, d), q(s1, y1, d), q(s1, y1, 0)]); return this; }
  /** band standing out of a polygonal wall line */
  band(line, y0, y1, d) { for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; this.at2((s, y, e) => [a[0] + ux * s - uz * e, y, a[1] + uz * s + ux * e], 0, l, y0, y1, d); } return this; }
  /** arch in a vertical plane: feet at (x,z) +- hw along direction (ux,uz), legs up to ys, half circle above, bar t wide in the plane and d deep */
  arch(x, z, ux, uz, hw, y0, ys, t, d, seg = 20, rise = null) {
    const nx = -uz, nz = ux, R = hw, h = rise ?? hw, pt = (r, i) => { const a = Math.PI * i / seg, q = r === 0 ? 0 : t; return [-Math.cos(a) * (R - q), ys + Math.sin(a) * (h - q)]; }, out = [[-R, y0]], inn = [[-(R - t), y0]]; for (let i = 0; i <= seg; i++) { out.push(pt(0, i)); inn.push(pt(1, i)); } out.push([R, y0]); inn.push([R - t, y0]); let run = 0;
    const W = (p, e) => [x + ux * p[0] + nx * e, p[1], z + uz * p[0] + nz * e]; for (let i = 0; i + 1 < out.length; i++) { const a = out[i], b = out[i + 1], c = inn[i], e = inn[i + 1], k = d / 2; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), q = SCALE[this.m.l], v0 = run / q, v1 = (run + l) / q, w = d / q, e0 = t / q; run += l; const F = (p, uv) => { const n = this.normal(p), o = p.map((x, j) => this.v(x[0], x[1], x[2], n[0], n[1], n[2], uv[j][0], uv[j][1])); this.idx.push(o[0], o[1], o[2], o[0], o[2], o[3]); }; // courses follow the curve
      F([W(a, k), W(b, k), W(b, -k), W(a, -k)], [[w, v0], [w, v1], [0, v1], [0, v0]]); F([W(e, -k), W(e, k), W(c, k), W(c, -k)], [[0, v1], [w, v1], [w, v0], [0, v0]]); F([W(c, k), W(e, k), W(b, k), W(a, k)], [[0, v0], [0, v1], [e0, v1], [e0, v0]]); F([W(c, -k), W(a, -k), W(b, -k), W(e, -k)], [[0, v0], [e0, v0], [e0, v1], [0, v1]]); } return this;
  }
  /** wall panel with an arched (or multifoil / pointed) opening. Local frame: x along, y up, front face at z = d, back at z = 0. top(s) = height of the opening at s (-hw..hw) */
  archWall(x0, x1, y0, y1, d, holes, seg = 14) {
    const face = (z, f) => { let x = x0; for (const h of holes) { if (h.x - h.hw > x) this.poly(f ? [[x, y0, z], [h.x - h.hw, y0, z], [h.x - h.hw, y1, z], [x, y1, z]] : [[h.x - h.hw, y0, z], [x, y0, z], [x, y1, z], [h.x - h.hw, y1, z]]); for (let i = 0; i < seg; i++) { const a = lerp(-h.hw, h.hw, i / seg), b = lerp(-h.hw, h.hw, (i + 1) / seg), q = [[h.x + a, h.top(a), z], [h.x + b, h.top(b), z], [h.x + b, y1, z], [h.x + a, y1, z]]; this.poly(f ? q : q.reverse()); if (h.y0 > y0) { const g = [[h.x + a, y0, z], [h.x + b, y0, z], [h.x + b, h.y0, z], [h.x + a, h.y0, z]]; this.poly(f ? g : g.reverse()); } } x = h.x + h.hw; } if (x1 > x) this.poly(f ? [[x, y0, z], [x1, y0, z], [x1, y1, z], [x, y1, z]] : [[x1, y0, z], [x, y0, z], [x, y1, z], [x1, y1, z]]); };
    face(d, true); face(0, false); for (const h of holes) { const b0 = Math.max(y0, h.y0 ?? y0); for (let i = 0; i < seg; i++) { const a = lerp(-h.hw, h.hw, i / seg), b = lerp(-h.hw, h.hw, (i + 1) / seg); this.poly([[h.x + a, h.top(a), 0], [h.x + b, h.top(b), 0], [h.x + b, h.top(b), d], [h.x + a, h.top(a), d]]); } this.poly([[h.x - h.hw, b0, d], [h.x - h.hw, b0, 0], [h.x - h.hw, h.top(-h.hw), 0], [h.x - h.hw, h.top(-h.hw), d]]); this.poly([[h.x + h.hw, b0, 0], [h.x + h.hw, b0, d], [h.x + h.hw, h.top(h.hw), d], [h.x + h.hw, h.top(h.hw), 0]]); if (h.y0 > y0) this.poly([[h.x - h.hw, h.y0, d], [h.x + h.hw, h.y0, d], [h.x + h.hw, h.y0, 0], [h.x - h.hw, h.y0, 0]]); }
    this.poly([[x0, y1, d], [x1, y1, d], [x1, y1, 0], [x0, y1, 0]]); this.poly([[x0, y0, 0], [x0, y0, d], [x0, y1, d], [x0, y1, 0]]); this.poly([[x1, y0, d], [x1, y0, 0], [x1, y1, 0], [x1, y1, d]]); return this;
  }
  /** railing along points [x,y,z]: posts, top rail, optional middle rails or X fields */
  rail(pts, h = 1, { post = 2, r = 0.022, mid = 2, x = false, bars = 0, seg = 5, solid = true } = {}) {
    // what one sees one cannot ride through: every railing is a wall as well, in short pieces where it climbs (they were only drawn before, and the bike stood in the fence)
    if (solid && h >= 0.55 && this.kit) for (let i = 0; i + 1 < pts.length; i++) { const a = this.w(...pts[i]), b = this.w(...pts[i + 1]), rise = Math.abs(b[1] - a[1]), n = Math.max(1, Math.ceil(rise / 0.25)); if (Math.hypot(b[0] - a[0], b[2] - a[2]) < 0.15) continue; for (let k = 0; k < n; k++) { const t = k / n, u = (k + 1) / n, y0 = lerp(a[1], b[1], t), y1 = lerp(a[1], b[1], u); this.kit.block(lerp(a[0], b[0], t), lerp(a[2], b[2], t), lerp(a[0], b[0], u), lerp(a[2], b[2], u), Math.min(y0, y1), Math.max(y0, y1) + h); } }
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], len = Math.hypot(...sub(b, a)), n = Math.max(1, Math.round(len / post)), P = (t, y) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + y, lerp(a[2], b[2], t)]; this.cyl(P(0, h), P(1, h), r, r, seg, false);
      for (let k = 1; k <= mid; k++) this.cyl(P(0, h * k / (mid + 1)), P(1, h * k / (mid + 1)), r * 0.8, r * 0.8, seg, false); for (let k = 0; k <= n; k++) if (k < n || i === pts.length - 2) this.cyl(P(k / n, 0), P(k / n, h), r, r, seg, false);
      if (x) for (let k = 0; k < n; k++) { this.bar(P(k / n, 0.12), P((k + 1) / n, h), 0.022, 0.012); this.bar(P(k / n, h), P((k + 1) / n, 0.12), 0.022, 0.012); } if (bars) { const q = Math.round(len / bars); for (let k = 0; k <= q; k++) this.bar(P(k / q, 0.05), P(k / q, h), 0.018); } } return this;
  }
  get tris() { return this.idx.length / 3; }
  /** typed arrays for the main thread */
  pack() {
    const n = this.n; if (!this.idx.length) return null; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const p = this.pos; for (let i = 0; i < n; i++) { const x = p[3 * i], y = p[3 * i + 1], z = p[3 * i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    return { ox: this.ox, oz: this.oz, pos: p.slice(0, n * 3), nor: this.nor.slice(0, n * 4), uv: this.uv.slice(0, n * 2), col: this.col.slice(0, n * 4), srf: this.srf.slice(0, n * 4), idx: n < 65536 ? new Uint16Array(this.idx) : new Uint32Array(this.idx), bb: [x0, y0, z0, x1, y1, z1] };
  }
}
export const area = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
/** does the pattern of triangle t run on into u, which lies in the same plane? Looked up at two corners of u */
const runsOn = (t, u) => { const q = t.q, a = q[2] - q[0], b = q[3] - q[1], c = q[4] - q[0], d = q[5] - q[1], D = a * d - b * c; return [0, 2].every(k => { const x = u.q[k] - q[0], y = u.q[k + 1] - q[1], m = (x * d - y * c) / D, n = (a * y - b * x) / D; return [0, 1].every(e => { const g = t.u[e] + m * (t.u[2 + e] - t.u[e]) + n * (t.u[4 + e] - t.u[e]) - u.u[k + e]; return Math.abs(g - Math.round(g)) < 0.03; }); }); };
/** area that two triangles [x y x y x y] have in common */
function shared(a, b) {
  if ((b[2] - b[0]) * (b[5] - b[1]) - (b[4] - b[0]) * (b[3] - b[1]) < 0) b = [b[0], b[1], b[4], b[5], b[2], b[3]]; let P = a; for (let i = 0; i < 6 && P.length; i += 2) { const x = b[i], y = b[i + 1], u = b[(i + 2) % 6] - x, v = b[(i + 3) % 6] - y, Q = []; for (let k = 0; k < P.length; k += 2) { const n = (k + 2) % P.length, s = u * (P[k + 1] - y) - v * (P[k] - x), t = u * (P[n + 1] - y) - v * (P[n] - x); if (s >= 0) Q.push(P[k], P[k + 1]); if (s >= 0 !== t >= 0) { const f = s / (s - t); Q.push(P[k] + (P[n] - P[k]) * f, P[k + 1] + (P[n + 1] - P[k + 1]) * f); } } P = Q; }
  let r = 0; for (let k = 0; k < P.length; k += 2) { const n = (k + 2) % P.length; r += P[k] * P[n + 1] - P[n] * P[k + 1]; } return Math.abs(r) / 2;
}
/** triangles of a simple polygon whose area() is positive */
function ears(r) {
  const n = r.length, V = [...Array(n).keys()], out = []; if (n === 3) return [[0, 1, 2]]; const X = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = 0;
  while (V.length > 3 && guard++ < 4000) { let cut = false; for (let i = 0; i < V.length; i++) { const a = V[(i + V.length - 1) % V.length], b = V[i], c = V[(i + 1) % V.length]; if (X(r[a], r[b], r[c]) <= 1e-9) continue; if (V.some(k => k !== a && k !== b && k !== c && X(r[a], r[b], r[k]) >= -1e-9 && X(r[b], r[c], r[k]) >= -1e-9 && X(r[c], r[a], r[k]) >= -1e-9)) continue; out.push([a, b, c]); V.splice(i, 1); cut = true; break; } if (!cut) { V.splice(0, 1); } }
  out.push([V[0], V[1], V[2]]); return out;
}
/** moves a closed ring inwards (d > 0) */
export function inset(ring, d) { const r = area(ring) < 0 ? [...ring].reverse() : ring, n = r.length; return r.map((p, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, n1 = [-u[1] / lu, u[0] / lu], n2 = [-v[1] / lv, v[0] / lv], k = 1 + n1[0] * n2[0] + n1[1] * n2[1], m = Math.min(2.5, 1 / Math.max(k, 0.25)); return [p[0] + (n1[0] + n2[0]) * d * m, p[1] + (n1[1] + n2[1]) * d * m]; }); }
/** arc of points round (x,z), angles in radians (0 = east, PI/2 = south) */
export const arcPts = (x, z, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(a0, a1, i / n); return [x + Math.cos(t) * r, z + Math.sin(t) * r]; });
export const FONT = '"Arial Narrow","Helvetica Neue",Arial,"Kohinoor Devanagari","Devanagari Sangam MN","Nirmala UI","Noto Sans Devanagari",Mangal,sans-serif', URDU = '"Noto Nastaliq Urdu","Geeza Pro","Noto Sans Arabic","Segoe UI",sans-serif';
/** Boards with text: drawn once into an atlas (plain text, no logos). */
export class Signs {
  constructor(size = 2048) { this.size = size; this.cv = new OffscreenCanvas(size, size); this.c = this.cv.getContext('2d'); this.x = 2; this.y = 2; this.row = 0; this.seen = new Map(); this.full = false; }
  /** reserve w x h pixels and draw -> [u0,v0,u1,v1] */
  add(key, w, h, draw) {
    if (key && this.seen.has(key)) return this.seen.get(key); w = Math.ceil(w); h = Math.ceil(h); if (this.x + w + 2 > this.size) { this.x = 2; this.y += this.row + 4; this.row = 0; } if (this.y + h + 2 > this.size) { this.full = true; console.warn('landmarks: sign atlas full', key); return [0, 0, 0.001, 0.001]; }
    const { c, x, y } = this; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); draw(c, w, h); c.restore(); this.x += w + 4; this.row = Math.max(this.row, h); const s = this.size, r = [(x + 0.5) / s, (y + 0.5) / s, (x + w - 0.5) / s, (y + h - 0.5) / s]; if (key) this.seen.set(key, r); return r;
  }
  /** text board: lines [{t, s(share of height), c, f(font), w(eight)}] */
  text(key, wm, hm, ppm, bg, lines, { border = null, bw = 0.03, pad = 0.05, r = 0 } = {}) {
    return this.add(key, wm * ppm, hm * ppm, (c, w, h) => { if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); } if (border) { c.strokeStyle = border; c.lineWidth = bw * h * 2; c.strokeRect(0, 0, w, h); } let y = 0; const tot = lines.reduce((a, l) => a + l.s, 0); y = (1 - tot) / 2 * h; for (const l of lines) this.fit(c, l.t, w * (l.x ?? 0.5), y + l.s * h * 0.5, w * (l.mw ?? 1 - 2 * pad), l.s * h, l.c ?? '#fff', l.f ?? FONT, l.w ?? 700), y += l.s * h; });
  }
  fit(c, t, x, y, mw, h, col, font = FONT, weight = 700, align = 'center') { c.fillStyle = col; c.textAlign = align; c.textBaseline = 'middle'; let s = h * 0.86; c.font = `${weight} ${s}px ${font}`; const w = c.measureText(t).width; if (w > mw) { const k = Math.max(mw / w, 0.62); if (mw / w < 0.62) { s *= mw / w / 0.62; c.font = `${weight} ${s}px ${font}`; } c.save(); c.translate(x, y + s * 0.05); c.scale(k, 1); c.fillText(t, 0, 0); c.restore(); } else c.fillText(t, x, y + s * 0.05); }
}
/** face with a piece of the sign atlas: centre x,y,z, facing angle a (0 = south +z, PI/2 = east) */
export function board(g, uv, x, y, z, a, w, h, glow = 0, tilt = 0, m = null) {
  const s = Math.sin(a), c = Math.cos(a), t = Math.sin(tilt), k = Math.cos(tilt), old = g.m; g.m = m ?? { l: 0, c: [255, 255, 255], r: 0.45, m: 0, g: glow, a: 0 }; const P = (u, v) => [x + c * u * w / 2 + s * v * h / 2 * t, y + v * h / 2 * k, z - s * u * w / 2 + c * v * h / 2 * t], n = [s * k, -t, c * k];
  quadUV(g, [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], n, uv); g.m = old; return g;
}
/** any quad (bottom left, bottom right, top right, top left) with a piece of the atlas */
export function quadUV(g, p, n, uv) { n ??= g.normal(p); const [u0, v0, u1, v1] = uv, q = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], i = p.map((a, k) => g.v(a[0], a[1], a[2], n[0], n[1], n[2], q[k][0], q[k][1])); g.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); return g; }
/** What a landmark hands over: geometry in cells, signs, walls, lamps, floors to walk on */
export class Kit {
  constructor(cell = 0) { this.cell = cell; this.big = new Map(); this.det = new Map(); this.signs = new Signs(); this.sg = null; this.walls = []; this.lamps = []; this.floors = []; this.pave = []; this.parked = []; this.seats = []; /* middle of a bench and its direction: x, y, z, angle, .. (landmarks_props.js) */ }
  #get(map, x, z) { const c = this.cell, i = c ? Math.floor(x / c) : 0, j = c ? Math.floor(z / c) : 0, k = i + ',' + j; let g = map.get(k); if (!g) { g = new Geo(c ? (i + 0.5) * c : x, c ? (j + 0.5) * c : z); g.kit = this; map.set(k, g); } return g; }
  /** big = always drawn and casts shadows; d = small things, drawn only near */
  b(x, z) { return this.#get(this.big, x, z); }
  d(x, z) { return this.#get(this.det, x, z); }
  /** geometry of the sign boards */
  s(x, z) { return this.sg ??= new Geo(x, z); }
  block(ax, az, bx, bz, y0, y1) { this.walls.push(ax, az, bx, bz, y0, y1); }
  ring(r, y0, y1, closed = true) { for (let i = 0; i < r.length - (closed ? 0 : 1); i++) { const a = r[i], b = r[(i + 1) % r.length]; this.block(a[0], a[1], b[0], b[1], y0, y1); } }
  /** flat or sloping floor: corners [x,y,z], convex */
  floor(pts) { const [a, b, c] = pts, u = sub(b, a), v = sub(c, a), n = cross(u, v); if (Math.abs(n[1]) < 1e-6) return; this.floors.push({ p: pts.flatMap(q => [q[0], q[2]]), a: -n[0] / n[1], b: -n[2] / n[1], c: a[1] + (n[0] * a[0] + n[2] * a[2]) / n[1] }); }
  flat(x0, z0, x1, z1, y) { this.floor([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]); }
  /** a vehicle that stands here for good. type = name in traffic/types.js, deg = compass heading. The traffic module draws it (landmarks.parked), the wall round it is ours */
  park(type, x, z, deg, c = 0) { // two-wheelers are meant to stand here without a rider (empty: true)
    const [l, w] = SIZE[type] ?? [3.8, 1.7], h = deg * Math.PI / 180, f = [Math.sin(h) * l / 2, -Math.cos(h) * l / 2], s = [Math.cos(h) * w / 2, Math.sin(h) * w / 2]; this.parked.push({ type, x, y: 0, z, heading: h, seed: (Math.abs(x * 12.9898 + z * 78.233) * 43.7585) % 1, color: c, empty: true }); this.ring([[x + f[0] + s[0], z + f[1] + s[1]], [x + f[0] - s[0], z + f[1] - s[1]], [x - f[0] - s[0], z - f[1] - s[1]], [x - f[0] + s[0], z - f[1] + s[1]]], 0, 1.4); }
  /** tells the ground layer that this area is paved: no weeds, no litter heaps */
  paved(ring) { let a = 1e9, b = -1e9; for (const p of ring) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); } const n = Math.max(1, Math.ceil((b - a) / 3)), h = (b - a) / n; for (let i = 0; i < n; i++) { const z = a + (i + 0.5) * h, x = []; for (let j = 0; j < ring.length; j++) { const p = ring[j], q = ring[(j + 1) % ring.length]; if ((p[1] > z) !== (q[1] > z)) x.push(p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1])); } x.sort((u, v) => u - v); for (let j = 0; j + 1 < x.length; j += 2) this.pave.push(x[j] + 0.3, z, Math.max(x[j] + 0.31, x[j + 1] - 0.3), z, h / 2 + 0.2, 3); } }
  /** whatever is level, up to knee height and big enough for a foot, and no floor yet: three corners x z and the height, for landmarks.js */
  low() {
    const out = [], has = (x, z, y) => this.floors.some(f => { if (Math.abs(f.a * x + f.b * z + f.c - y) > 0.03) return false; let c = false; for (let p = f.p, i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; });
    for (const g of [...this.big.values(), ...this.det.values()]) { const p = g.pos, n = g.nor, q = g.idx; for (let i = 0; i < q.length; i += 3) { const a = 3 * q[i], b = 3 * q[i + 1], c = 3 * q[i + 2], y = p[a + 1]; if (y < 0.045 || y > 0.8 || n[4 * q[i] + 1] < 120 || Math.abs(p[b + 1] - y) > 0.01 || Math.abs(p[c + 1] - y) > 0.01) continue; if (Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c] - p[a])) < 0.08) continue; const mx = (p[a] + p[b] + p[c]) / 3, mz = (p[a + 2] + p[b + 2] + p[c + 2]) / 3; if (has(mx + g.ox, mz + g.oz, y) && [a, b, c].every(k => { const t = 1 - 0.05 / (Math.hypot(p[k] - mx, p[k + 2] - mz) || 1); return has(mx + (p[k] - mx) * t + g.ox, mz + (p[k + 2] - mz) * t + g.oz, y); })) continue; /* a floor carries all of it */ out.push(p[a] + g.ox, p[a + 2] + g.oz, p[b] + g.ox, p[b + 2] + g.oz, p[c] + g.ox, p[c + 2] + g.oz, y); } } return out;
  }
  /** Whatever one can stand under: roofs above head height that are not walled in (platform shelters, halls, porches, canopies). Nobody has to say so, it is read from the finished model and the walls.
   *  Worked out on cells of half a metre -> rectangles as four corners and a height, [x z x z x z x z y, ..], for the height field that stops the rain (sky/sky_cityheight.js), or null */
  roofs() {
    const C = 0.5, T = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const g of [...this.big.values(), ...this.det.values()]) { const p = g.pos, n = g.nor, q = g.idx; for (let i = 0; i < q.length; i += 3) {
      const a = 3 * q[i], b = 3 * q[i + 1], c = 3 * q[i + 2]; if (n[4 * q[i] + 1] < 32 || p[a + 1] < 2.3 || p[b + 1] < 2.3 || p[c + 1] < 2.3 || p[a + 1] > 12) continue; /* higher ones keep nobody dry */ const k = (p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c] - p[a]); if (Math.abs(k) < 0.24) continue; /* lamps, finials, letters */
      const t = [p[a] + g.ox, p[a + 2] + g.oz, p[a + 1], p[b] + g.ox, p[b + 2] + g.oz, p[b + 1], p[c] + g.ox, p[c + 2] + g.oz, p[c + 1]]; T.push(t); x0 = Math.min(x0, t[0], t[3], t[6]); x1 = Math.max(x1, t[0], t[3], t[6]); z0 = Math.min(z0, t[1], t[4], t[7]); z1 = Math.max(z1, t[1], t[4], t[7]); } }
    if (!T.length) return null; x0 = Math.floor(x0) - 1; z0 = Math.floor(z0) - 1; const nx = Math.ceil((x1 - x0 + 1) / C), nz = Math.ceil((z1 - z0 + 1) / C); if (nx * nz > 3e6) return null; const h = new Uint8Array(nx * nz), shut = new Uint8Array(nx * nz), at = (x, z) => Math.floor((z - z0) / C) * nx + Math.floor((x - x0) / C);
    for (const [ax, az, ay, bx, bz, by, cx, cz, cy] of T) { const k = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / C)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / C)), j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / C)), j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - z0) / C));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + (i + 0.5) * C, z = z0 + (j + 0.5) * C, u = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / k, v = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / k; if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue; const y = Math.min(255, Math.round((ay + (cy - ay) * u + (by - ay) * v) * 10)); if (y > h[j * nx + i]) h[j * nx + i] = y; } }
    const W = this.walls; for (let i = 0; i < W.length; i += 6) { if (W[i + 4] > 1.5 || W[i + 5] < 2.4) continue; const dx = W[i + 2] - W[i], dz = W[i + 3] - W[i + 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2)); for (let k = 0; k <= n; k++) { const x = W[i] + dx * k / n, z = W[i + 1] + dz * k / n; if (x > x0 && z > z0 && x < x0 + nx * C && z < z0 + nz * C) shut[at(x, z)] = 1; } }
    const out = new Uint8Array(nx * nz), todo = []; const go = k => { if (!out[k] && !shut[k]) { out[k] = 1; todo.push(k); } }; for (let i = 0; i < nx; i++) { go(i); go((nz - 1) * nx + i); } for (let j = 0; j < nz; j++) { go(j * nx); go(j * nx + nx - 1); }
    while (todo.length) { const k = todo.pop(), i = k % nx; if (i) go(k - 1); if (i < nx - 1) go(k + 1); if (k >= nx) go(k - nx); if (k < nx * (nz - 1)) go(k + nx); } let any = false; for (let k = 0; k < h.length; k++) if (!out[k]) h[k] = 0; else if (h[k]) any = true; if (!any) return null; // nobody gets in there: the inside of a house
    const R = [], used = new Uint8Array(nx * nz), lv = k => Math.round(h[k] / 3); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (!h[k] || used[k]) continue; const y = lv(k); let e = j + 1; while (e < nz && h[e * nx + i] && !used[e * nx + i] && lv(e * nx + i) === y) e++; let w = i + 1; grow: for (; w < nx; w++) for (let q = j; q < e; q++) { const c = q * nx + w; if (!h[c] || used[c] || lv(c) !== y) break grow; } for (let q = j; q < e; q++) used.fill(1, q * nx + i, q * nx + w); const X = x0 + i * C, Z = z0 + j * C, U = x0 + w * C, V = z0 + e * C; R.push(X, Z, U, Z, U, V, X, V, y * 0.3); }
    return new Float32Array(R);
  }
  lamp(x, y, z, k, r, c = [1, 0.95, 0.86]) { this.lamps.push(x, y, z, c[0] * k, c[1] * k, c[2] * k, r); }
  /** Faces that lie in one plane, overlap and look different (another colour or a shifted pattern) would flicker. The smaller one gets a rank and the shader (landmarks.js) draws it a hair nearer: nothing is moved, so no gap opens. The rank travels with the layer of its corners: layer + 16 * rank */
  order() {
    const all = [...this.big.values(), ...this.det.values()], by = new Map(), faces = []; if (!all.length) return; const { ox, oz } = all[0], R = Math.round, A = Math.abs;
    for (const g of all) { const p = g.pos, I = g.idx, X = g.ox - ox, Z = g.oz - oz, C = g.col, S = g.srf, U = g.uv; let f = null, hi = -1; for (let k = 0; k < I.length; k += 3) {
      const i = I[k], j = I[k + 1], l = I[k + 2], lo = Math.min(i, j, l), up = Math.max(i, j, l), a = 3 * i, b = 3 * j, c = 3 * l, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const n = Math.hypot(nx, ny, nz);
      if (lo > hi) faces.push(f = { g, lo, up, s: 0, by: [], r: 0 }); hi = Math.max(hi, up); f.lo = Math.min(f.lo, lo); f.up = Math.max(f.up, up); f.s += n; if (n < 2e-3) continue; nx /= n; ny /= n; nz /= n; const d = nx * (p[a] + X) + ny * p[a + 1] + nz * (p[a + 2] + Z), m = A(ny) > 0.7 ? 1 : A(nx) > A(nz) ? 0 : 2, e = m ? 0 : 2, h = m === 1 ? 2 : 1, E = m ? X : Z, H = m === 1 ? Z : 0;
      const t = { f, d, w: A(m === 1 ? ny : m ? nz : nx), q: [p[a + e] + E, p[a + h] + H, p[b + e] + E, p[b + h] + H, p[c + e] + E, p[c + h] + H], x0: 0, x1: 0, y0: 0, y1: 0, k: [C[4 * i], C[4 * i + 1], C[4 * i + 2], C[4 * i + 3], S[4 * i + 1], S[4 * i + 2], S[4 * i + 3]], l: S[4 * i], u: [U[2 * i], U[2 * i + 1], U[2 * j], U[2 * j + 1], U[2 * l], U[2 * l + 1]] }, q = t.q; t.x0 = Math.min(q[0], q[2], q[4]); t.x1 = Math.max(q[0], q[2], q[4]); t.y0 = Math.min(q[1], q[3], q[5]); t.y1 = Math.max(q[1], q[3], q[5]);
      const K = (((R(nx * 400) + 400) * 801 + R(ny * 400) + 400) * 801 + R(nz * 400) + 400) * 1048576 + R(d * 1000) + 524288; (by.get(K) ?? by.set(K, []).get(K)).push(t); } }
    const hit = (t, u) => { if (t.f === u.f || A(t.d - u.d) > 1.5e-4 || t.x0 > u.x1 - 0.004 || u.x0 > t.x1 - 0.004 || t.y0 > u.y1 - 0.004 || u.y0 > t.y1 - 0.004 || t.l === u.l && t.k.every((v, i) => A(v - u.k[i]) < 6) && (t.w * t.f.s > u.w * u.f.s ? runsOn(t, u) : runsOn(u, t)) || shared(t.q, u.q) < 6e-4 * t.w) return; t.f.by.push(u.f); u.f.by.push(t.f); };
    for (const [K, L] of by) { const M = by.get(K + 1); for (let i = 0; i < L.length; i++) { for (let j = 0; j < i; j++) hit(L[i], L[j]); if (M) for (const u of M) hit(L[i], u); } }
    const F = faces.filter(f => f.by.length).sort((a, b) => b.s - a.s); F.forEach((f, i) => { f.o = i; }); for (const f of F) { for (const u of f.by) if (u.o < f.o) f.r = Math.max(f.r, Math.min(15, u.r + 1)); if (f.r) for (let v = 4 * f.lo; v <= 4 * f.up; v += 4) f.g.srf[v] = f.g.srf[v] % 16 + 16 * f.r; }
  }
  async out() {
    this.order(); const bmp = this.sg ? await crop(this.signs) : null, P = m => [...m.values()].map(g => g.pack()).filter(Boolean); return { big: P(this.big), det: P(this.det), sign: this.sg?.pack() ?? null, bmp, walls: new Float32Array(this.walls), lamps: new Float32Array(this.lamps), floors: this.floors, low: this.low(), roof: this.roofs(), pave: this.pave, parked: this.parked, seats: this.seats, tris: [...this.big.values(), ...this.det.values()].reduce((a, g) => a + g.tris, 0) };
  }
}
const SIZE = { venue: [4, 1.77], creta: [4.3, 1.79], fortuner: [4.8, 1.86], swift: [3.85, 1.74], scorpio: [4.5, 1.82], wagonr: [3.66, 1.62], dzire: [4, 1.74], baleno: [3.99, 1.75], brezza: [4, 1.79], ertiga: [4.4, 1.74], alto: [3.45, 1.49], bolero: [4, 1.75], nexon: [4, 1.81], punch: [3.83, 1.74], seltos: [4.37, 1.8], i20: [4, 1.78], innova: [4.74, 1.83], van: [3.68, 1.48], bike: [2, 0.7], bike2: [2.04, 0.8], scooter: [1.86, 0.72], scooter2: [1.86, 0.74], thar: [3.99, 1.82], tractor: [3.3, 1.75], cycle: [1.84, 0.6], crick: [2.46, 1.1], erick: [2.8, 1.02], auto: [2.66, 1.32], pickup: [4.7, 1.7], bus: [10.7, 2.52], truck: [8.6, 2.44] };
const crop = async s => createImageBitmap(s.cv);
