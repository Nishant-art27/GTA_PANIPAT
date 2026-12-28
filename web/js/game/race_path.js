// The line somebody rides along: the track of the player (while he comes alongside) or a route of the GPS (in the race). Both answer at(s, o) = the point s metres along, with its direction.
// No browser in here: pipeline and tests can ask the same code.
const { hypot, abs, min, max, sqrt, floor, atan2, sin, cos, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
export const DS = 1.5;
/** The track the player leaves behind him, a point every 1.2 m. Ahead of him it goes on straight in the direction he looks */
export class Trail {
  constructor(P) { this.P = P; this.L = []; this.k = 0; }
  /** metres past the last point of the track; less than 0: he rolls back */
  past() { const L = this.L, n = L.length, l = L[n - 1], p = L[n - 2], P = this.P.pos; if (!l) return 0; const x = P.x - l.x, z = P.z - l.z; if (!p) return hypot(x, z); const h = hypot(l.x - p.x, l.z - p.z) || 1, a = (x * (l.x - p.x) + z * (l.z - p.z)) / h; return a < 0 ? max(a, -h) : hypot(x, z); }
  note() { const P = this.P.pos, L = this.L, l = L[L.length - 1], d = l ? hypot(P.x - l.x, P.z - l.z) : 9; if (l && d > 45) { L.length = 0; this.k = 0; } else if (L.length > 2 && this.P.speed < -0.1 && this.past() < -0.6) { L.pop(); return; } if (l && (d < 1.2 || this.P.speed < -0.1)) return; const p = L[L.length - 1]; L.push({ x: P.x, y: P.y, z: P.z, s: p ? p.s + d : 0 }); if (L.length > 160) { L.splice(0, 40); this.k = max(0, this.k - 40); } }
  get end() { const l = this.L[this.L.length - 1]; return l ? l.s + this.past() : 0; }
  get start() { return this.L[0]?.s ?? 0; }
  /** somebody who has only just got on his bike has no track yet: pts = the road that leads to its first point */
  lay(pts) { const L = this.L, a = []; if (!L.length) this.note(); let s = L[0].s, x = L[0].x, z = L[0].z; for (let i = pts.length - 3; i >= 0; i -= 3) { const d = hypot(pts[i] - x, pts[i + 2] - z); if (d < 0.8) continue; s -= d; x = pts[i]; z = pts[i + 2]; a.push({ x, y: pts[i + 1], z, s }); } L.unshift(...a.reverse()); this.k = 0; }
  at(s, o) {
    const L = this.L, P = this.P; let i = clamp(this.k, 0, L.length - 1); while (i < L.length - 1 && L[i + 1].s < s) i++; while (i > 0 && L[i].s > s) i--; this.k = i;
    const e = this.end, a = L[i] ?? { x: P.pos.x, y: P.pos.y, z: P.pos.z, s: 0 }, b = L[i + 1] ?? { x: P.pos.x, y: P.pos.y, z: P.pos.z, s: e }, u = clamp((s - a.s) / ((b.s - a.s) || 1), 0, 1), p = L[max(0, i - 1)] ?? a, q = L[min(L.length - 1, i + 2)] ?? b, h1 = hypot(b.x - p.x, b.z - p.z) || 1, h2 = hypot(q.x - a.x, q.z - a.z) || 1; let dx = (b.x - p.x) / h1 * (1 - u) + (q.x - a.x) / h2 * u, dz = (b.z - p.z) / h1 * (1 - u) + (q.z - a.z) / h2 * u; const l = hypot(dx, dz);
    o.x = a.x + (b.x - a.x) * u; o.y = a.y + (b.y - a.y) * u; o.z = a.z + (b.z - a.z) * u; if (l > 0.2) { o.dx = dx / l; o.dz = dz / l; } else { o.dx = sin(P.heading); o.dz = -cos(P.heading); } o.k = 0; o.w = 6; o.one = false; if (L.length && s < L[0].s) { o.x -= o.dx * (L[0].s - s); o.z -= o.dz * (L[0].s - s); } /* before its beginning: straight back */
    const more = s - e; if (i >= L.length - 2 && more > -1) { const w = clamp(more + 1, 0, 1); let x = o.dx + (sin(P.heading) - o.dx) * w, z = o.dz + (-cos(P.heading) - o.dz) * w; const n = hypot(x, z) || 1; o.dx = x / n; o.dz = z / n; if (more > 0) { o.x = P.pos.x + sin(P.heading) * more; o.z = P.pos.z - cos(P.heading) * more; o.y = P.pos.y; } } return o;
  }
}
/** Directed edges after the last one of a route, always the straightest way on: whoever has finished rolls on along them. g = graph of the traffic */
export function onward(g, d, s0, far) {
  const pts = [], q = {}; let L = g.E[d >> 1].len, s = s0, D = d, left = far; const seen = new Set([d >> 1]);
  for (let n = 0; n < 24 && left > 0; n++) { for (s = min(s + DS, L); ; s = min(s + 3, L)) { g.point(D, s, q); pts.push(q.x, q.y, q.z); left -= 3; if (s >= L || left <= 0) break; } const u = g.head(D); let best = -1, b = 1.1; for (let k = g.at[u]; k < g.at[u + 1]; k++) { const e = g.leave[k]; if (seen.has(e >> 1) || !g.fits(e, 1)) continue; const a = abs(g.turn(D, e)); if (a < b) { b = a; best = e; } } if (best < 0) break; D = best; seen.add(D >> 1); L = g.E[D >> 1].len; s = 0; }
  return pts;
}
/** The straightest way that leads to the point s0 of the directed edge d, from far behind up to it */
export function inward(g, d, s0, far) {
  const pts = [], q = {}; let s = s0, D = d, left = far; const seen = new Set([d >> 1]);
  for (let n = 0; n < 24 && left > 0; n++) { for (s = max(s - DS, 0); ; s = max(s - 3, 0)) { g.point(D, s, q); pts.push([q.x, q.y, q.z]); left -= 3; if (s <= 0 || left <= 0) break; } const u = g.head(D ^ 1); let best = -1, b = 1.1; for (let k = g.at[u]; k < g.at[u + 1]; k++) { const e = g.leave[k] ^ 1; if (seen.has(e >> 1) || !g.fits(e, 1)) continue; const a = abs(g.turn(e, D)); if (a < b) { b = a; best = e; } } if (best < 0) break; D = best; seen.add(D >> 1); s = g.E[D >> 1].len; }
  return pts.reverse().flat();
}
/** A route {pts, cum, len, edges, ends} as a smooth line with a point every 1.5 m: corners are cut like somebody on a motorbike cuts them. more = points after its end (onward()), E = the roads.
 *  finish = metres to the end of the route; W = width of the road there, K = how sharp the bend is (1/m, + = to the right), one = a road with one direction */
export class Line {
  constructor(R, E, more = [], { round = 6, back = 14 } = {}) {
    const P = [], I = []; let e = 0; for (let i = 0; i < R.pts.length / 3; i++) { while (e < R.ends.length - 1 && i > R.ends[e]) e++; P.push([R.pts[3 * i], R.pts[3 * i + 1], R.pts[3 * i + 2]]); I.push(R.edges[e]); } const last = R.edges[R.edges.length - 1]; for (let i = 0; i + 2 < more.length; i += 3) { P.push([more[i], more[i + 1], more[i + 2]]); I.push(last); }
    { const a = P[0]; let i = 1; while (i < P.length - 1 && hypot(P[i][0] - a[0], P[i][2] - a[2]) < 3) i++; const b = P[i], l = hypot(b[0] - a[0], b[2] - a[2]) || 1; P.unshift([a[0] - (b[0] - a[0]) / l * back, a[1], a[2] - (b[2] - a[2]) / l * back]); I.unshift(I[0]); }
    const X = [], Y = [], Z = [], G = []; let rest = 0; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = hypot(b[0] - a[0], b[2] - a[2]); if (l < 1e-6) continue; let q = rest; for (; q < l; q += DS) { const u = q / l; X.push(a[0] + (b[0] - a[0]) * u); Y.push(a[1] + (b[1] - a[1]) * u); Z.push(a[2] + (b[2] - a[2]) * u); G.push(I[i + 1]); } rest = q - l; }
    const n = this.n = X.length, r = max(1, floor(round / DS)); this.x = new Float64Array(n); this.y = new Float32Array(n); this.z = new Float64Array(n); this.w = new Float32Array(n); this.one = new Uint8Array(n); this.k = new Float32Array(n); this.s = new Float64Array(n); this.back = back;
    for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0; const m = min(r, i, n - 1 - i); for (let j = -m; j <= m; j++) { x += X[i + j]; y += Y[i + j]; z += Z[i + j]; } const c = 2 * m + 1; this.x[i] = x / c; this.y[i] = y / c; this.z[i] = z / c; const q = E[G[i] >> 1]; this.w[i] = q?.w ?? 6; this.one[i] = q?.oneway ? 1 : 0; }
    for (let i = 1; i < n; i++) this.s[i] = this.s[i - 1] + hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]); this.end = this.s[n - 1]; this.tx = new Float32Array(n); this.tz = new Float32Array(n); for (let i = 0; i < n; i++) { const a = max(0, i - 1), b = min(n - 1, i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = hypot(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l; }
    for (let i = 0; i < n; i++) { const a = max(0, i - 2), b = min(n - 1, i + 2), h0 = atan2(this.x[i] - this.x[a], -(this.z[i] - this.z[a])), h1 = atan2(this.x[b] - this.x[i], -(this.z[b] - this.z[i])); this.k[i] = i - a < 2 || b - i < 2 ? 0 : wrap(h1 - h0) / max(1, (this.s[b] - this.s[a]) / 2); }
    // where the route ends on this line
    const L = R.pts.length, fx = R.pts[L - 3], fz = R.pts[L - 1]; let bd = 1e9, bi = 0; for (let i = 0; i < n; i++) { const d = hypot(this.x[i] - fx, this.z[i] - fz); if (d < bd && this.s[i] > R.len * 0.7) { bd = d; bi = i; } } this.finish = max(60, this.s[bi] - 17); /* before the GPS says that one has arrived */ this.from = this.s[min(n - 1, floor(back / DS))]; this.i = 0;
  }
  /** index of the piece in which s lies */
  idx(s) { let i = clamp(this.i, 0, this.n - 2); while (i < this.n - 2 && this.s[i + 1] < s) i++; while (i > 0 && this.s[i] > s) i--; return this.i = i; }
  at(s, o) { const i = this.idx(s), u = clamp((s - this.s[i]) / ((this.s[i + 1] - this.s[i]) || 1), 0, 1), dx = this.tx[i] + (this.tx[i + 1] - this.tx[i]) * u, dz = this.tz[i] + (this.tz[i + 1] - this.tz[i]) * u, l = hypot(dx, dz) || 1; o.x = this.x[i] + (this.x[i + 1] - this.x[i]) * u; o.y = this.y[i] + (this.y[i + 1] - this.y[i]) * u; o.z = this.z[i] + (this.z[i + 1] - this.z[i]) * u; o.dx = dx / l; o.dz = dz / l; o.k = this.k[i] + (this.k[i + 1] - this.k[i]) * u; o.w = this.w[i]; o.one = !!this.one[i]; return o; }
  /** how fast one may be at every point: side = m/s2 in a bend, brake = m/s2 before it, cap(width, one) = top speed there */
  speeds(side, brake, cap) { const V = this.v = new Float32Array(this.n); for (let i = 0; i < this.n; i++) { let k = 0; for (let j = max(0, i - 1); j <= min(this.n - 1, i + 1); j++) k = max(k, abs(this.k[j])); V[i] = min(cap(this.w[i], this.one[i]), sqrt(side / max(k, 1e-4))); } for (let i = this.n - 2; i >= 0; i--) V[i] = min(V[i], sqrt(V[i + 1] ** 2 + 2 * brake * (this.s[i + 1] - this.s[i]))); return V; }
  vAt(s) { return this.v?.[this.idx(s)] ?? 9; }
  /** where somebody at (x, z) is along the line: {s, d, side (+ = right of it)}. near = index to begin with, or -1 for the whole line */
  find(x, z, y, near = -1, span = 40) { let a = 0, b = this.n - 1; if (near >= 0) { a = max(0, near - span); b = min(this.n - 1, near + span); } let bd = 1e9, bi = a; for (let i = a; i <= b; i += near >= 0 ? 1 : 2) { const d = hypot(this.x[i] - x, this.z[i] - z) + (abs(this.y[i] - y) > 3 ? 40 : 0); if (d < bd) { bd = d; bi = i; } } const i = min(this.n - 2, max(0, bi - (bi && hypot(this.x[bi - 1] - x, this.z[bi - 1] - z) < hypot(this.x[min(this.n - 1, bi + 1)] - x, this.z[min(this.n - 1, bi + 1)] - z) ? 1 : 0))), dx = this.x[i + 1] - this.x[i], dz = this.z[i + 1] - this.z[i], l = hypot(dx, dz) || 1, u = clamp(((x - this.x[i]) * dx + (z - this.z[i]) * dz) / (l * l), 0, 1), qx = x - this.x[i] - dx * u, qz = z - this.z[i] - dz * u; return { s: this.s[i] + l * u, d: hypot(qx, qz), side: (-dz * qx + dx * qz) / l, i }; }
}
export { clamp, wrap };
