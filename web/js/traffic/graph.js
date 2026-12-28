// The road network prepared for driving. Directed edge d = 2*i (a->b) or 2*i+1 (b->a). Pure data, no three.js, so the tests can run it in node.
import { RANK, DENSITY } from './types.js';
const CELL = 100, { min, max, abs, hypot } = Math;
// groups: 0 slow and small (e-rickshaw, cycles) 1 two-wheelers 2 car-sized 3 big. Narrowest road they use, two-way / one-way
const TWO = [2.4, 2.4, 4.2, 5.8], ONE = [1.6, 1.6, 2.7, 3.5];
export class RoadGraph {
  constructor(roads, bounds) {
    const E = this.E = roads.edges, N = this.N = roads.nodes, n = E.length; this.n = n;
    const rank = this.rank = new Int8Array(n), at = this.at = new Uint32Array(N.length + 1);
    for (let i = 0; i < n; i++) { const r = RANK[E[i].cls]; rank[i] = r === undefined || E[i].tunnel ? -1 : r; at[E[i].a + 1]++; at[E[i].b + 1]++; }
    for (let k = 0; k < N.length; k++) at[k + 1] += at[k];
    const leave = this.leave = new Uint32Array(2 * n), fill = at.slice(0, N.length); // directed edges leaving a node (whether or not driving that way is allowed)
    const dir = this.dir = new Float32Array(8 * n); // per directed edge: unit direction at its start and at its end
    for (let i = 0; i < n; i++) {
      const e = E[i]; leave[fill[e.a]++] = 2 * i; leave[fill[e.b]++] = 2 * i + 1; const [ax, az] = aim(e.pts, 0), [bx, bz] = aim(e.pts, 1);
      dir.set([ax, az, -bx, -bz, bx, bz, -ax, -az], 8 * i);
    }
    // leaving the mapped area = the end of the trip
    const [x0, z0, x1, z1] = bounds ?? [-1e9, -1e9, 1e9, 1e9], sink = this.sink = new Uint8Array(N.length), M = 150;
    for (let k = 0; k < N.length; k++) { const [x, , z] = N[k]; if (x < x0 + M || x > x1 - M || z < z0 + M || z > z1 - M) sink[k] = 1; else if (at[k + 1] - at[k] === 1 && rank[leave[at[k]] >> 1] >= 3) sink[k] = 1; }
    this.#index(); this.#sides();
    // speed breakers: same rule as world/roads_geo.js details(), so drivers brake where the hump really is drawn
    const PRI = { service: 2, living_street: 2, residential: 3, unclassified: 4, tertiary_link: 4 }, mix = n => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
    this.hump = new Float32Array(n).fill(-1); for (let i = 0; i < n; i++) { const e = E[i], pri = PRI[e.cls] ?? 0; if (pri >= 2 && e.surface !== 'dirt' && !(e.elev && e.bridge) && e.len > 60 && e.w >= 3.2 && mix((e.osm | 0) + i * 31) < 0.55) this.hump[i] = e.len * (0.3 + 0.4 * mix(i + 5)); }
    this.seen = new Uint8Array(n); this.col = null; this.blocked = new Uint8Array(2 * n); for (let i = 0; i < n; i++) if (E[i].low < 3.4) this.blocked[2 * i] = this.blocked[2 * i + 1] = 8; /* a low underpass: no lorries, no buses */ // bit g set: group g may not use this direction (something stands in the way)
    this.alive = [0, 1, 2, 3].map(g => this.prune(g));
  }
  head(d) { const e = this.E[d >> 1]; return d & 1 ? e.a : e.b; }
  tail(d) { const e = this.E[d >> 1]; return d & 1 ? e.b : e.a; }
  /** May this group of vehicles drive along d at all? */
  fits(d, g) {
    const i = d >> 1, e = this.E[i], r = this.rank[i]; if (r < 0 || (e.oneway && d & 1) || (this.blocked[d] >> g & 1)) return false;
    if (e.oneway ? this.sl[i] + this.sr[i] < ONE[g] : 2 * min(this.sl[i], this.sr[i]) < TWO[g]) return false;
    if (g === 3) return r >= 2; if (g === 0) return r < 7 && e.cls !== 'motorway_link'; return true;
  }
  /** signed turn from directed edge p into q: > 0 right, < 0 left (radians) */
  turn(p, q) { const D = this.dir, a = 4 * p + 2, b = 4 * q; return Math.atan2(D[a] * D[b + 1] - D[a + 1] * D[b], D[a] * D[b] + D[a + 1] * D[b + 1]); }
  /** Some houses stand closer to the middle of the road than its drawn edge. Looked up when somebody first drives there (this.col = Collision), then kept: sl / sr get smaller */
  tight(i) {
    if (!this.col || this.seen[i]) return; this.seen[i] = 1; const e = this.E[i], L = e.len, n = max(2, Math.ceil(L / 2.5)), p = {}; if (this.rank[i] < 0 || (e.elev && e.bridge)) return;
    for (const left of [true, false]) { const s = left ? this.sl : this.sr, sg = left ? 1 : -1; let r = s[i]; for (let k = 0; k <= n; k++) { this.point(2 * i, L * k / n, p); if (p.y > 1.5) continue; while (r > 0.9 && this.col.buildingAt(p.x + p.dz * (r + 0.12) * sg, p.z - p.dx * (r + 0.12) * sg) >= 0) r -= 0.15; } s[i] = r; }
    if (this.parking) { this.sl[i] = min(this.sl[i], e.w / 2 - this.parking.row(i, true)); this.sr[i] = min(this.sr[i], e.w / 2 - this.parking.row(i, false)); } // vehicles that stand at the kerb (parking.js)
    if (this.bazaar?.of(i)) { const [l, r] = this.bazaar.free(i); this.sl[i] = min(this.sl[i], l); this.sr[i] = min(this.sr[i], r); } // the stalls of a bazaar
  }
  /** Directed edges from which a vehicle of group g can keep driving for ever (or out of the map). */
  prune(g) {
    const n2 = 2 * this.n, ok = new Uint8Array(n2), cnt = new Uint8Array(n2), { at, leave, sink } = this, q = [];
    for (let d = 0; d < n2; d++) ok[d] = this.fits(d, g) ? 1 : 0;
    const pair = (p, s) => s !== (p ^ 1) && Math.abs(this.turn(p, s)) < (g < 2 ? 2.95 : 2.5) && !this.lanes?.no(p, s, g);
    for (let d = 0; d < n2; d++) if (ok[d]) { const h = this.head(d); if (sink[h]) { cnt[d] = 255; continue; } for (let k = at[h]; k < at[h + 1]; k++) if (ok[leave[k]] && pair(d, leave[k])) cnt[d]++; if (!cnt[d]) q.push(d); }
    while (q.length) { const d = q.pop(); if (!ok[d]) continue; ok[d] = 0; const t = this.tail(d); for (let k = at[t]; k < at[t + 1]; k++) { const p = leave[k] ^ 1; if (ok[p] && cnt[p] !== 255 && pair(p, d) && --cnt[p] === 0) q.push(p); } }
    return ok;
  }
  /** Pick where to go after d. Mostly along the bigger road, sometimes off it. -> directed edge or -1 (end of the trip) */
  next(d, g, rnd, slow = false, from = -1, prev = -1) { // from: d is so short that it is left out, what counts is the turn from the road before it. prev: the road before d, always
    const h = this.head(d), ok = this.alive[g], { at, leave, rank } = this, r0 = rank[d >> 1]; let sum = 0, pick = -1; if (this.sink[h]) return -1;
    for (let k = at[h]; k < at[h + 1]; k++) {
      const q = leave[k]; if (!ok[q] || q === (d ^ 1) || this.lanes?.no(d, q, g, prev)) continue; const t = Math.abs(this.turn(d, q)), r = rank[q >> 1]; if (t > (g < 2 ? 2.95 : 2.5)) continue;
      let w = WEIGHT[r] * (from >= 0 && Math.abs(this.turn(from, q)) > 2.3 ? 1e-4 : 1) * (t < 0.5 ? 5 : t < 1.2 ? 1.6 : t < 2 ? 1 : t < 2.45 ? 0.12 : 0.004); if (r > r0 + 1 || r < r0 - 1) w *= 0.7; if (slow && r === 6) w *= 0.6;
      sum += w; if (rnd() * sum < w) pick = q;
    }
    return pick;
  }
  /** How far the crossing at the end/start of d reaches along d (metres from the node). */
  reach(d, node) {
    const out = this.tail(d) === node ? d : d ^ 1, D = this.dir, a = 4 * out; let r = 0, m = 0;
    for (let k = this.at[node]; k < this.at[node + 1]; k++) { const q = this.leave[k]; if (q >> 1 === d >> 1 || this.rank[q >> 1] < 0) continue; const w = this.E[q >> 1].w / 2, k0 = D[a] * D[4 * q] + D[a + 1] * D[4 * q + 1], c = abs(k0); if (k0 > 0.88) r = max(r, min(26, 2.7 / Math.sqrt(1.001 - c * c))); else if (c > 0.92) m = max(m, w); else r = max(r, w * (0.35 + 0.65 * min(1, 1.3 * Math.sqrt(1 - c * c))) + c * this.E[d >> 1].w * 0.25); } // side by side for a while: until the lines are apart
    return (r || min(m, 2)) + 0.9;
  }
  /** real junction = three or more drivable roads meet */
  isJunction(node) { let c = 0; for (let k = this.at[node]; k < this.at[node + 1]; k++) if (this.rank[this.leave[k] >> 1] >= 0) c++; return c > 2; }
  /** Room to the left and right of each centre line (seen a->b). Roads drawn wider than the gap to the road beside them share that gap. */
  #sides() {
    const { E, rank, n } = this, sl = this.sl = new Float32Array(n), sr = this.sr = new Float32Array(n); for (let i = 0; i < n; i++) sl[i] = sr[i] = E[i].w / 2;
    for (let i = 0; i < n; i++) {
      if (rank[i] < 4) continue; const e = E[i], p = e.pts;
      for (let k = 0; k + 5 < p.length; k += 3) {
        const dx = p[k + 3] - p[k], dz = p[k + 5] - p[k + 2], L = hypot(dx, dz); if (L < 1) continue; const ux = dx / L, uz = dz / L, m = max(1, Math.round(L / 14));
        for (let j = 0; j < m; j++) {
          const t = (j + 0.5) / m, x = p[k] + dx * t, z = p[k + 2] + dz * t, y = p[k + 1] + (p[k + 4] - p[k + 1]) * t;
          for (const q of this.cells.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) ?? []) {
            if (q === i || rank[q] < 0 || (rank[q] >= 4 && q < i)) continue; const o = E[q], R = (e.w + o.w) / 2, u = o.pts;
            for (let c = 0; c + 5 < u.length; c += 3) {
              const ax = u[c], az = u[c + 2], bx = u[c + 3] - ax, bz = u[c + 5] - az, l2 = bx * bx + bz * bz; if (l2 < 1) continue; const f = ((x - ax) * bx + (z - az) * bz) / l2; if (f < 0 || f > 1) continue; const px = ax + bx * f - x, pz = az + bz * f - z, D = hypot(px, pz); if (D >= R || D < 0.5) continue;
              const l = Math.sqrt(l2), cs = (bx * ux + bz * uz) / l; if (abs(cs) < 0.93 || abs(u[c + 1] + (u[c + 4] - u[c + 1]) * f - y) > 2.5) continue; if (this.#joined(i, q, x, z)) continue;
              const mine = D * e.w / (e.w + o.w), side = px * uz - pz * ux > 0; if (side) sl[i] = min(sl[i], mine); else sr[i] = min(sr[i], mine); if (side === cs > 0) sr[q] = min(sr[q], D - mine); else sl[q] = min(sl[q], D - mine);
            }
          }
        }
      }
    }
  }
  /** Do i and q meet at a node close to (x,z)? Then they are supposed to run into each other. */
  #joined(i, q, x, z) { const e = this.E[i], o = this.E[q]; for (const n of [e.a, e.b]) if (n === o.a || n === o.b) { const N = this.N[n]; if (hypot(N[0] - x, N[2] - z) < 32) return true; } return false; }
  // ---- which roads are near a point ------------------------------------------------------------------------------------------
  #index() {
    const m = this.cells = new Map();
    this.E.forEach((e, i) => { const p = e.pts, seen = new Set(); for (let k = 0; k + 5 < p.length; k += 3) { const L = Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]), s = Math.max(1, Math.ceil(L / 50)); for (let j = 0; j <= s; j++) { const c = Math.floor((p[k] + (p[k + 3] - p[k]) * j / s) / CELL) * 100003 + Math.floor((p[k + 2] + (p[k + 5] - p[k + 2]) * j / s) / CELL); if (!seen.has(c)) { seen.add(c); (m.get(c) ?? m.set(c, []).get(c)).push(i); } } } });
    this.mark = new Uint32Array(this.n); this.stamp = 0;
  }
  /** Edge indices that pass within about r of (x,z) */
  near(x, z, r, out = []) {
    out.length = 0; const s = ++this.stamp; for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) for (const i of this.cells.get(cx * 100003 + cz) ?? []) if (this.mark[i] !== s) { this.mark[i] = s; out.push(i); }
    return out;
  }
  /** Point at distance s along directed edge d -> out {x,y,z,dx,dz} */
  point(d, s, out = {}) {
    const e = this.E[d >> 1], p = e.pts; let q = d & 1 ? e.len - s : s, k = 0; for (; k + 8 < p.length; k += 3) { const L = Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]); if (q <= L) break; q -= L; }
    const ax = p[k], az = p[k + 2], dx = p[k + 3] - ax, dz = p[k + 5] - az, L = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, q / L)), sg = d & 1 ? -1 : 1;
    out.x = ax + dx * t; out.z = az + dz * t; out.y = p[k + 1] + (p[k + 4] - p[k + 1]) * t; out.dx = dx / L * sg; out.dz = dz / L * sg; return out;
  }
}
const WEIGHT = [0.12, 0.5, 1.2, 2.2, 3.4, 4, 5, 6];
/** direction into the road at one end, measured over the first few metres so a tiny kink at the node does not matter */
function aim(p, end) {
  const n = p.length / 3, at = k => (end ? (n - 1 - k) : k) * 3, x = p[at(0)], z = p[at(0) + 2]; let k = 1, L = 0;
  for (; k < n; k++) { L = Math.hypot(p[at(k)] - x, p[at(k) + 2] - z); if (L > 5 || k === n - 1) break; }
  const f = Math.min(1, 9 / (L || 1)), dx = (p[at(k)] - x) * f, dz = (p[at(k) + 2] - z) * f, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l];
}
export const density = e => DENSITY[e.cls] ?? 0;
