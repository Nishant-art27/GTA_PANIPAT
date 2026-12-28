// Where people may walk. Beside every road runs a strip, worked out piece by piece when somebody needs it: clear of houses, walls, trees, parked things and other roads.
// From strip to strip it goes round the corner, or across: at a painted zebra, or at the mouth of a small road. No three.js in here.
const { min, max, abs, hypot, ceil, round, floor, sin, cos, tan, sqrt } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const WALKW = [0.15, 1, 1.2, 1.8, 2.2, 1.8, 1.5, 0]; // how many people per rank of road
const STEP = 2, LEN = 48, DO = 0.35, BIG = 1e4, WET = [0.3, 0.35, 1.5, 4, 7, 7, 7, 9]; // what a step on the carriageway costs
export class Ways {
  /** things(x0, z0, x1, z1) -> [{x, z, r} or {x, z, h, hl, hw}] = what stands about; pit(x, z) -> no ground there: a canal, a drain, a pond */
  constructor(graph, col, sig, things, pit = null) { Object.assign(this, { g: graph, col, sig, things, pit }); this.P = {}; this.Q = {}; this.pieces = new Map(); this.end = new Map(); this.over = new Map(); this.arm = new Map(); this.opt = new Map(); this.out = new Map(); this.S = { x: 0, y: 0, z: 0, nx: 0, nz: 0, o: 0, lo: 0, hi: 0, bad: false }; }
  /** something new stands about here: work it out again */
  clear(x0 = -1e9, z0 = -1e9, x1 = 1e9, z1 = 1e9) { for (const [k, q] of this.pieces) if (q.x1 > x0 && q.x0 < x1 && q.z1 > z0 && q.z0 < z1) this.pieces.delete(k); this.over.clear(); this.opt.clear(); }
  open(i) { const e = this.g.E[i], r = this.g.rank[i]; if (r < 0 || r > 6 || (e.elev && e.bridge) || e.under /* down in an underpass nobody walks or stands about, the service road beside it is for them */) return false; if (e.elev) for (let k = 1; k < e.pts.length; k += 3) if (e.pts[k] > 1.5) return false; return true; }
  /** one half of a divided road: only its left edge has a pavement, the other side is the median or the wall of the flyover */
  outer(i) { let o = this.out.get(i); if (o === undefined) this.out.set(i, o = !!this.g.E[i].oneway && (this.g.rank[i] >= 4 || this.#twin(i))); return o; }
  /** does the other half of a divided road run on our right? */
  #twin(i) { const g = this.g, e = g.E[i], p = g.point(2 * i, e.len / 2, this.P), x = p.x, z = p.z, dx = p.dx, dz = p.dz; for (const q of g.near(x, z, 32, [])) { const f = g.E[q], u = f.pts; if (q === i || !f.oneway || g.rank[q] < 0) continue; for (let k = 0; k + 5 < u.length; k += 3) { const bx = u[k + 3] - u[k], bz = u[k + 5] - u[k + 2], l = hypot(bx, bz) || 1, t = clamp(((x - u[k]) * bx + (z - u[k + 2]) * bz) / (l * l), 0, 1), ex = u[k] + bx * t - x, ez = u[k + 2] + bz * t - z, r = -ex * dz + ez * dx; if ((bx * dx + bz * dz) / l < -0.85 && r > 3 && r < 26 && abs(ex * dx + ez * dz) < 6) return true; } } return false; }
  /** side: +1 left, -1 right, seen from a to b */
  has(i, side) { return this.open(i) && !(side < 0 && this.outer(i)); }
  // -------------------------------------------------------------------------------------------------------------- which road comes next round a corner
  arms(n) { let a = this.arm.get(n); if (a) return a; const g = this.g, D = g.dir; a = []; for (let k = g.at[n]; k < g.at[n + 1]; k++) { const d = g.leave[k], i = d >> 1; if (g.rank[i] < 0) continue; a.push([Math.atan2(D[4 * d], -D[4 * d + 1]), d]); } a.sort((p, q) => p[0] - q[0]); this.arm.set(n, a = a.map(q => q[1])); return a; }
  /** arriving along d with the houses on this hand (+1 left): the next road on that side (the same one back at a dead end) */
  beside(d, hand) { const a = this.arms(this.g.head(d)), k = a.indexOf(d ^ 1); return k < 0 ? -1 : a[(k + hand + a.length) % a.length]; }
  /** where the strip begins and ends, metres from a and b -> [ta, tb], or null when nothing is left (short pieces inside a crossing) */
  ends(i, side) {
    const key = 2 * i + (side > 0 ? 1 : 0); let r = this.end.get(key); if (r !== undefined) return r; r = null; if (this.has(i, side)) {
      const g = this.g, e = g.E[i], L = e.len, hw = e.w / 2, seg = this.#others(i, 0, L), t = [0, 0]; for (const b of [0, 1]) {
        const d = b ? 2 * i : 2 * i + 1, hand = b ? side : -side, q = this.beside(d, hand); if (q >= 0 && q !== (d ^ 1)) { const f = (hand > 0 ? -1 : 1) * g.turn(d, q), wq = g.E[q >> 1].w / 2 + 0.5; if (f > 0.05 && f < 2.8) t[b] = clamp((wq - (hw + 0.5) * cos(f)) / sin(f), 0, 26); }
        for (let u = 0; u < min(42, L); u++) { const p = g.point(d ^ 1, u, this.P), sg = (b ? -1 : 1) * side, x = p.x + p.dz * sg * (hw + 0.5), z = p.z - p.dx * sg * (hw + 0.5); if (this.#gap(x, z, seg) > 0.1) { t[b] = max(t[b], u ? u + 0.3 : 0); break; } if (u + 1 >= min(42, L)) t[b] = 99; }
      } if (t[0] < 60 && t[1] < 60 && t[0] + t[1] < L - 0.8) r = t; } this.end.set(key, r); return r;
  }
  /** segments of other roads at street level near a part of edge i */
  #others(i, s0, s1) { const g = this.g, p = g.point(2 * i, (s0 + s1) / 2, this.Q), x = p.x, z = p.z, R = (s1 - s0) / 2 + g.E[i].w / 2 + 6, o = []; for (const q of g.near(x, z, R + 12, [])) { if (q === i || g.rank[q] < 0) continue; const e = g.E[q], u = e.pts; for (let k = 0; k + 5 < u.length; k += 3) { if (min(u[k + 1], u[k + 4]) > 2.2) continue; const ax = u[k], az = u[k + 2], dx = u[k + 3] - ax, dz = u[k + 5] - az, l2 = dx * dx + dz * dz || 1, f = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1); if (hypot(ax + dx * f - x, az + dz * f - z) < R + e.w / 2) o.push([ax, az, dx, dz, l2, e.w / 2, g.rank[q]]); } } return o; }
  /** metres to the nearest of these carriageways (negative = on it) */
  #gap(x, z, seg) { let b = 99; this.rk = 0; for (const s of seg) { const f = clamp(((x - s[0]) * s[2] + (z - s[1]) * s[3]) / s[4], 0, 1), d = hypot(s[0] + s[2] * f - x, s[1] + s[3] * f - z) - s[5]; if (d < b) { b = d; this.rk = s[6]; } } return b; }
  // -------------------------------------------------------------------------------------------------------------------------------------- one piece of strip
  /** The line people take on it is the cheapest way through a small grid of points beside the road (dynamic programming) */
  #piece(i, side, c, n) {
    const key = (i * 2048 + c) * 2 + (side > 0 ? 1 : 0); let q = this.pieces.get(key); if (q) return q; const g = this.g, col = this.col, e = g.E[i], rk = g.rank[i], hw = e.w / 2, s0 = e.len * c / n, s1 = e.len * (c + 1) / n, N = max(1, ceil((s1 - s0) / STEP)), K = N + 1;
    const om = rk >= 3 ? -1.05 : -clamp(hw - 0.35, 0.35, g.bazaar?.of(i) ? 2.6 : 1.4), J = round(((rk >= 3 ? 2.8 : 1.75) - om) / DO) + 1, pref = rk >= 3 ? 0.8 : rk === 2 ? 0.5 : 0.15, seg = this.#others(i, s0, s1), P = this.P; q = { s0, ds: (s1 - s0) / N, K, a: new Float32Array(K * 8), bad: new Uint8Array(K) }; const A = q.a;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < K; k++) { g.point(2 * i, s0 + q.ds * k, P); const nx = P.dz * side, nz = -P.dx * side; A.set([P.x + nx * hw, P.y, P.z + nz * hw, nx, nz], 8 * k); x0 = min(x0, P.x); x1 = max(x1, P.x); z0 = min(z0, P.z); z1 = max(z1, P.z); } const M = hw + 4, T = this.things?.(x0 - M, z0 - M, x1 + M, z1 + M) ?? []; q.x0 = x0 - M; q.x1 = x1 + M; q.z0 = z0 - M; q.z1 = z1 + M;
    const cost = new Float32Array(K * J), wall = new Float32Array(K).fill(99), b = new Uint8Array(J + 1); for (let k = 0; k < K; k++) {
      const bx = A[8 * k], y = A[8 * k + 1], bz = A[8 * k + 2], nx = A[8 * k + 3], nz = A[8 * k + 4], oe = om + J * DO, f = col.raycast(bx + nx * om, y + 0.6, bz + nz * om, bx + nx * oe, y + 0.6, bz + nz * oe); if (f < 1) wall[k] = om + f * (oe - om); let end = 99; if (this.pit) for (let o = 0.1; o < oe + 0.7; o += 0.12) if (this.pit(bx + nx * o, bz + nz * o)) { end = o; break; } /* here the ground ends */ for (let j = 0; j <= J; j++) b[j] = col.buildingAt(bx + nx * (om + j * DO), bz + nz * (om + j * DO)) >= 0 ? 1 : 0;
      for (let j = 0; j < J; j++) { const o = om + j * DO, x = bx + nx * o, z = bz + nz * o; let w = 0.12 * abs(o - pref) + (o < 0.15 ? (0.15 - o) * WET[rk] : 0); if (b[j] || b[j + 1] || (j && b[j - 1]) || abs(o - wall[k]) < 0.29 || o > end - 0.3 || o > wall[k] && end < wall[k] + 2 /* outside the parapet of a canal */) w += BIG; else { if (this.#gap(x, z, seg) < 0.1) w += this.rk >= 3 ? BIG : 3; /* between two carriageways is no footpath */ for (const t of T) { const dx = x - t.x, dz = z - t.z; let d; if (t.r !== undefined) d = hypot(dx, dz) - t.r; else { const s = sin(t.h), cc = cos(t.h); d = hypot(max(0, abs(dx * s - dz * cc) - t.hl), max(0, abs(dx * cc + dz * s) - t.hw)); } if (d < 0.27) { w += BIG; break; } if (d < 0.5) w += 0.5; } } cost[k * J + j] = w; }
    }
    const from = new Int8Array(K * J), way = new Int8Array(K); let j = 0; for (let pass = 0; pass < 4; pass++) { let cur = cost.slice(0, J), nxt = new Float32Array(J); for (let k = 1; k < K; k++) { for (let j = 0; j < J; j++) { let m = 1e9, mj = 0; for (let u = max(0, j - 3); u <= min(J - 1, j + 3); u++) { const t = (wall[k] < 90 && wall[k - 1] < 90 && (om + j * DO > wall[k]) !== (om + u * DO > wall[k - 1]) ? BIG : 0) + 0.25 * abs(u - j) + cur[u]; if (t < m) { m = t; mj = u; } } nxt[j] = m + cost[k * J + j]; from[k * J + j] = mj; } [cur, nxt] = [nxt, cur]; }
      j = 0; for (let u = 1; u < J; u++) if (cur[u] < cur[j]) j = u; for (let k = K - 1; k >= 0; k--) { way[k] = j; j = from[k * J + j]; } let hit = 0; for (let k = 1; k < K; k++) { const a = 8 * k - 8, b = 8 * k, o = om + way[k - 1] * DO, u = om + way[k] * DO, x = A[a] + A[a + 3] * o, z = A[a + 2] + A[a + 4] * o, X = A[b] + A[b + 3] * u, Z = A[b + 2] + A[b + 4] * u, y = A[b + 1] + 0.6, l = hypot(X - x, Z - z) || 1, ex = -(Z - z) / l * 0.23, ez = (X - x) / l * 0.23; if (cost[k * J + way[k]] < BIG && (col.raycast(x + ex, y, z + ez, X + ex, y, Z + ez) < 1 || col.raycast(x - ex, y, z - ez, X - ex, y, Z - ez) < 1)) { cost[k * J + way[k]] += BIG; hit++; } } if (!hit) break; }
    for (let k = K - 1; k >= 0; k--) { j = way[k]; const o = om + j * DO, C = k * J; let lo = j, hi = j; q.bad[k] = cost[C + j] >= BIG ? 1 : 0; const ok = u => cost[C + u] < 2.5 + 0.12 * 3 && (om + u * DO > wall[k]) === (o > wall[k]) && (om + u * DO >= 0.1 || rk < 3); while (lo > 0 && ok(lo - 1)) lo--; while (hi < J - 1 && ok(hi + 1)) hi++; A[8 * k + 5] = o; A[8 * k + 6] = om + lo * DO; A[8 * k + 7] = om + hi * DO; }
    if (this.pieces.size > 900) { let z = 0; for (const k of this.pieces.keys()) { this.pieces.delete(k); if (++z > 300) break; } } this.pieces.set(key, q); return q;
  }
  /** the strip at s metres from a -> this.S {x, y, z on the kerb line, nx, nz away from the road, o = where the usual line runs, lo..hi = free, bad = blocked}; offsets in metres from the edge of the road */
  at(i, side, s) { const L = this.g.E[i].len, n = max(1, round(L / LEN)), c = clamp(floor(s / L * n), 0, n - 1), q = this.#piece(i, side, c, n), S = this.S, u = clamp((s - q.s0) / q.ds, 0, q.K - 1), k = min(q.K - 2, floor(u)), f = u - k, a = 8 * k, b = a + 8, A = q.a, mix = m => A[a + m] + (A[b + m] - A[a + m]) * f; S.x = mix(0); S.y = mix(1); S.z = mix(2); S.nx = mix(3); S.nz = mix(4); S.o = mix(5); S.lo = max(A[a + 6], A[b + 6]); S.hi = min(A[a + 7], A[b + 7]); S.lo = min(S.lo, S.o); S.hi = max(S.hi, S.o); S.bad = !!(q.bad[k] || q.bad[k + 1]); return S; }
  /** how far one can walk on this strip from s (1000 = to its end) */
  free(i, side, s, dir) { const E = this.ends(i, side), L = this.g.E[i].len, goal = dir > 0 ? L - E[1] : E[0]; for (let u = 0; u < 24; u += 2) { const q = s + u * dir; if ((goal - q) * dir <= 0) return 1000; if (this.at(i, side, q).bad) return u; } return 24; }
  /** is it worth while to turn into this strip at its beginning? */
  leads(i, side, dir) { const E = this.ends(i, side); return !!E && this.free(i, side, dir > 0 ? E[0] : this.g.E[i].len - E[1], dir) >= 10; }
  /** can one walk on after this crossing? */
  lands(c) { const { i, side, s } = c.end, E = this.ends(i, side); if (!E) return false; const q = clamp(s, E[0], this.g.E[i].len - E[1]); return abs(q - s) < 9 && !this.at(i, side, q).bad && max(this.free(i, side, q, 1), this.free(i, side, q, -1)) >= 10; }
  /** What one can do where this strip ends in direction dir -> [{w: how often, b: turn into this road, c: over this crossing first, own: it is the crossing of the road we walk on}] */
  options(i, side, dir) {
    const key = 4 * i + (side > 0 ? 2 : 0) + (dir > 0 ? 1 : 0); let O = this.opt.get(key); if (O) return O; O = []; this.opt.set(key, O); const g = this.g, d = dir > 0 ? 2 * i : 2 * i + 1, hand = dir * side, n = g.head(d), all = g.at[n + 1] - g.at[n], a0 = WALKW[g.rank[i]] || 1;
    const own = this.crossing(d ^ 1, side); if (own && this.lands(own)) O.push({ w: own.zebra ? 0.45 * a0 : g.rank[i] < 2 ? 0.1 : 0.2, c: own, own: true, b: -1 }); let q = d, b = -1; // the next road on our side; short pieces inside the crossing do not count
    for (let k = 0; k < 8; k++) { q = this.beside(q, hand); if (q < 0) break; const sd = q & 1 ? -hand : hand; if (!this.has(q >> 1, sd)) break; if (this.ends(q >> 1, sd)) { b = this.leads(q >> 1, sd, q & 1 ? -1 : 1) ? q : -1; break; } }
    if (b < 0) return O; if (b >> 1 === i) { if (all === 1 && g.rank[i] <= 2) O.push({ w: 0.5, b, c: null, own: false }); return O; } O.push({ w: WALKW[g.rank[b >> 1]], b, c: null, own: false });
    const c = this.crossing(b, b & 1 ? -hand : hand); if (c && this.lands(c)) O.push({ w: (all > 2 ? 1.7 * a0 : 0.4) * (c.zebra ? 1.3 : 1), b, c, own: false }); return O;
  }
  /** a strip without a way out at either end (an island) */
  island(i, side) { return !this.options(i, side, 1).length && !this.options(i, side, -1).length; }
  // ------------------------------------------------------------------------------------------------------------------------------------------- crossings
  /** The place to cross arm d (it leaves the node), starting on its side `side` -> {legs, pts, len, j (its signal), end: {i, side, s}, i, s} or null.
   *  legs = one per carriageway {i, x, z (middle), dx, dz (road), nx, nz (walking direction), hw}; pts = [kerb, far kerb] per leg */
  crossing(d, side) { const key = 2 * d + (side > 0 ? 1 : 0); let c = this.over.get(key); if (c === undefined) this.over.set(key, c = this.#crossing(d, side)); return c; }
  #crossing(d, side) {
    const g = this.g, i = d >> 1, e = g.E[i], rk = g.rank[i], z = this.sig?.zebra.get(d); if (!this.has(i, side) || (!z && (rk > 3 || e.w > 9.5 || e.div))) return null; let s; const L = e.len;
    if (z) s = z.s; else { const a = this.ends(i, side), b = this.has(i, -side) ? this.ends(i, -side) : null; if (!a || !b) return null; s = max(a[d & 1], b[d & 1]) + 0.7; if (s > min(L - 1, 30)) return null; }
    const legs = [], pts = [], leg = (i, x, zz, dx, dz, nx, nz, hw) => { legs.push({ i, x, z: zz, dx, dz, nx, nz, hw }); pts.push([x - nx * (hw + 0.35), zz - nz * (hw + 0.35)], [x + nx * (hw + 0.35), zz + nz * (hw + 0.35)]); };
    const p = g.point(d, s, this.P), sa = d & 1 ? L - s : s, sg = (d & 1 ? -1 : 1) * side, nx = -p.dz * sg, nz = p.dx * sg, px = p.x, pz = p.z, dx = p.dx, dz = p.dz; leg(i, px, pz, dx, dz, nx, nz, e.w / 2); let end = { i, side: -side, s: sa };
    if (!this.has(i, -side)) { // the median: the other half of the road has to follow
      if (!z) return null; let best = null, bl = 48; for (const [d2, z2] of this.sig.zebra) { const i2 = d2 >> 1; if (i2 === i || !g.E[i2].oneway) continue; const q = g.point(d2, z2.s, this.Q), al = (q.x - px) * dx + (q.z - pz) * dz, la = (q.x - px) * nx + (q.z - pz) * nz; if (abs(al) > 7 || la < 4 || la > bl || abs(q.dx * dx + q.dz * dz) < 0.85) continue; bl = la; best = { i: i2, d: d2, s: z2.s, x: q.x, z: q.z, dx: q.dx, dz: q.dz }; } if (!best) return null;
      const f = g.E[best.i], left = d2 => d2 & 1 ? -1 : 1, m = (best.dz * nx - best.dx * nz) > 0 ? 1 : -1, sd = m * left(best.d); if (!this.has(best.i, sd)) return null; const k = m; leg(best.i, best.x, best.z, best.dx, best.dz, best.dz * k, -best.dx * k, f.w / 2); end = { i: best.i, side: sd, s: best.d & 1 ? f.len - best.s : best.s };
    }
    let len = 0; for (let k = 0; k < pts.length; k++) { const [x, zz] = pts[k]; if (this.col.buildingAt(x, zz) >= 0) return null; if (k) { const [ax, az] = pts[k - 1], h = hypot(x - ax, zz - az); len += h; if (this.col.raycast(ax, 0.6, az, x, 0.6, zz) < 1) return null; } }
    const wide = legs.length > 1 ? hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]) : 0; return { legs, pts, len, wide, j: z?.j ?? null, zebra: !!z, half: z ? z.half - 0.35 : 0.5, end, i, s: sa };
  }
}
