// Way finding over roads.json. Pure code: runs in the map worker, testable with node.
// The search runs over DIRECTED EDGES (id = 2 * edge + 0 for a->b, + 1 for b->a), so turns have a price: fewer zigzags through the galis, no silly U-turns.
const KMH = { motorway: 82, trunk: 66, primary: 50, secondary: 42, tertiary: 34, unclassified: 27, residential: 19, living_street: 14, service: 14, track: 9, road: 20 }, VMAX = 82 / 3.6;
export const speedOf = e => { const c = e.cls.replace('_link', ''), v = KMH[c]; return v ? (e.cls.endsWith('_link') ? Math.min(v, 34) : v) * (e.surface === 'dirt' && c !== 'track' ? 0.6 : 1) / 3.6 : 0; }; // m/s, 0 = not for a motorbike
// On foot: every street in both directions, footpaths and steps too. The number says how much a metre counts: 100 m beside the trucks are as good as 145 m through a quiet gali (an estimate, not map data).
// Nobody walks on the motorway or up the flyover of the NH-44 when there is any other way.
export const WALK = 1.75; // m/s, the walking pace of bike/walk.js
const FOOT = { footway: 1, path: 1, pedestrian: 1, cycleway: 1, steps: 1.3, living_street: 1, residential: 1, service: 1, track: 1.1, road: 1.1, unclassified: 1.05, tertiary: 1.1, secondary: 1.2, primary: 1.3, trunk: 1.45, motorway: 9 };
export const footOf = (e, raised = false) => { const c = e.cls.replace('_link', ''); return raised && c === 'trunk' ? 9 : FOOT[c] ?? 0; }; // 0 = no way at all (a road that is being built)
const FAST = /^(motorway|trunk)$/; // bicycles, rickshaws and tractors keep off these if they can
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a; };

/** Position on an edge -> {s: metres from its start, d: distance from the line, x, y, z, len} */
export function locate(e, x, z) {
  const p = e.pts; let best = { s: 0, d: 1e9, x, y: 0, z }, run = 0;
  for (let k = 0; k + 5 < p.length; k += 3) { const dx = p[k + 3] - p[k], dz = p[k + 5] - p[k + 2], L = Math.hypot(dx, dz), t = L ? Math.max(0, Math.min(1, ((x - p[k]) * dx + (z - p[k + 2]) * dz) / (L * L))) : 0, qx = p[k] + dx * t, qz = p[k + 2] + dz * t, d = Math.hypot(qx - x, qz - z); if (d < best.d) best = { s: run + L * t, d, x: qx, y: p[k + 1] + (p[k + 4] - p[k + 1]) * t, z: qz }; run += L; }
  best.len = run; return best;
}

export class Router {
  /** mode: 'ride' or 'walk' */
  constructor(roads, mode = 'ride') {
    const E = this.E = roads.edges, n = E.length, N = roads.nodes.length, foot = this.foot = mode === 'walk'; this.fly = flyovers(E, N); this.vmax = foot ? WALK : VMAX; this.v = new Float32Array(n); this.len = new Float32Array(n); this.dir = new Float32Array(n * 4); // headings: forward start, forward end, backward start, backward end
    const cnt = new Uint32Array(N + 1);
    for (let i = 0; i < n; i++) {
      const e = E[i], f = foot ? footOf(e, this.fly[i]) : 0, v = this.v[i] = foot ? f && WALK / f : speedOf(e), p = e.pts; let L = 0; for (let k = 0; k + 5 < p.length; k += 3) L += Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]); this.len[i] = L; if (!v) continue;
      const [ax, az] = along(p, Math.min(L, 14)), [bx, bz] = along(p, L - 14), m = p.length - 3, h0 = Math.atan2(ax - p[0], -(az - p[2])), h1 = Math.atan2(p[m] - bx, -(p[m + 2] - bz));
      this.dir[4 * i] = h0; this.dir[4 * i + 1] = h1; this.dir[4 * i + 2] = wrap(h1 + Math.PI); this.dir[4 * i + 3] = wrap(h0 + Math.PI); cnt[e.a + 1]++; if (this.both(i)) cnt[e.b + 1]++;
    }
    for (let i = 0; i < N; i++) cnt[i + 1] += cnt[i]; this.at = cnt; const out = this.out = new Uint32Array(cnt[N]), fill = cnt.slice(0, N);
    for (let i = 0; i < n; i++) if (this.v[i]) { out[fill[E[i].a]++] = 2 * i; if (this.both(i)) out[fill[E[i].b]++] = 2 * i + 1; }
    this.deg = new Uint8Array(N); for (let i = 0; i < n; i++) if (this.v[i]) { this.deg[E[i].a]++; this.deg[E[i].b]++; }
    this.g = new Float64Array(2 * n + 1); this.prev = new Int32Array(2 * n + 1);
  }
  /** may edge i be used in both directions? */
  both(i) { return this.foot || !this.E[i].oneway; }
  head(d) { const e = this.E[d >> 1]; return d & 1 ? e.a : e.b; }
  h0(d) { return this.dir[4 * (d >> 1) + (d & 1 ? 2 : 0)]; }
  /** is directed edge a to the right (> 0) or left (< 0) of b, seen 35 m after they part? */
  side(a, b) { const q = d => { const e = this.E[d >> 1], L = this.len[d >> 1], o = []; cut(e.pts, d & 1 ? L : 0, d & 1 ? Math.max(0, L - 35) : Math.min(L, 35), (x, y, z) => o.push(x, z), d & 1); return [o[0], o[1], o[o.length - 2], o[o.length - 1]]; }, A = q(a), B = q(b), h = this.h0(b); return Math.cos(h) * (A[2] - B[2]) + Math.sin(h) * (A[3] - B[3]); }
  h1(d) { return this.dir[4 * (d >> 1) + (d & 1 ? 3 : 1)]; }
  /** Uint8 per edge: 1 = can be reached from the main network, 2 = the main network can be reached from it (3 = normal road, 0 = island), + 4 = on foot only when there is no other way. One-way stubs and mapping gaps are why this exists. */
  reach() {
    const { E, v, out, at } = this, n = E.length, N = at.length - 1, inn = Array.from({ length: N }, () => []); for (let d = 0; d < 2 * n; d++) if (v[d >> 1] && !(d & 1 && !this.both(d >> 1))) inn[this.head(d)].push(d);
    const tail = d => { const e = E[d >> 1]; return d & 1 ? e.b : e.a; };
    const flood = (seed, back) => { const seen = new Uint8Array(2 * n), q = [seed]; seen[seed] = 1; let c = 0; while (q.length) { const d = q.pop(); c++; if (back) { for (const e of inn[tail(d)]) if (!seen[e]) { seen[e] = 1; q.push(e); } } else { const u = this.head(d); for (let k = at[u]; k < at[u + 1]; k++) if (!seen[out[k]]) { seen[out[k]] = 1; q.push(out[k]); } } } return [seen, c]; };
    const two = []; for (let i = 0; i < n; i++) if (v[i] && this.both(i)) two.push(i); let best = null; for (let t = 0; t < 4 && two.length; t++) { const [f, c] = flood(2 * two[Math.floor(two.length * (t + 0.5) / 4)], false); if (!best || c > best[1]) best = [f, c, 2 * two[Math.floor(two.length * (t + 0.5) / 4)]]; if (c > n) break; }
    const flag = new Uint8Array(n); if (!best) return flag; const [b] = flood(best[2], true); for (let d = 0; d < 2 * n; d++) flag[d >> 1] |= (best[0][d] ? 1 : 0) | (b[d] ? 2 : 0); if (this.foot) for (let i = 0; i < n; i++) if (footOf(E[i], this.fly[i]) > 5) flag[i] |= 4; return flag;
  }
  /** Seconds for the turn between two directed edges. Traffic keeps left, so turning right means crossing the other lane. */
  turn(d1, d2) { if (this.foot) return d1 >> 1 === d2 >> 1 ? 4 : 0; if (d1 >> 1 === d2 >> 1) return 45; const a = wrap(this.h0(d2) - this.h1(d1)), m = Math.abs(a); return m < 0.45 ? 0 : m < 1.05 ? 1.2 : m < 2.6 ? (a > 0 ? 6.5 : 3.5) : 30; }
  /** from/to: {edge, s (metres from the edge's start), x, z}, heading = way the rider faces (or null). o: {top: speed of the vehicle in m/s, slow: true = keeps off the highway}. -> {edges:[directed], pts:[x,y,z..], cum, len, time, turns} or null */
  find(from, to, heading = null, o = {}) {
    const { E, v, len, g, prev, out, at } = this, top = o.top || 1e9, vmax = Math.min(this.vmax, top), slow = !this.foot && !!o.slow; if (this.foot) heading = null;
    const pace = i => (slow && (this.fly[i] || FAST.test(E[i].cls)) ? 3 : 1) / Math.min(v[i], top); // seconds per metre
    const GOAL = 2 * E.length, ge = to.edge; if (!v[from.edge] || !v[ge]) return null;
    g.fill(Infinity); prev.fill(-1); const heap = new Heap(), done = new Uint8Array(GOAL + 1); let lastEdge = -1, beforeGoal = -1; // the goal lies inside an edge: remember how it was entered
    const ahead = d => { const p = E[d >> 1].pts, k = d & 1 ? 0 : p.length - 3; return Math.hypot(p[k] - to.x, p[k + 2] - to.z) / vmax; };
    const relax = (d, c, p) => { if (c < g[d]) { g[d] = c; prev[d] = p; heap.push(d, c + ahead(d)); } }, goal = (c, edge, before) => { if (c < g[GOAL]) { g[GOAL] = c; lastEdge = edge; beforeGoal = before; heap.push(GOAL, c); } };
    const drive = (d, s0, s1) => Math.max(0, d & 1 ? s0 - s1 : s1 - s0) * pace(d >> 1), start = E[from.edge], L0 = len[from.edge], one = !this.both(from.edge);
    for (const d of one ? [2 * from.edge] : [2 * from.edge, 2 * from.edge + 1]) {
      const back = heading === null || one ? 0 : Math.abs(wrap(headingAt(start, from.s, d & 1) - heading)) > 1.9 ? 14 : 0;
      if (ge === from.edge && (d & 1 ? to.s <= from.s : to.s >= from.s)) goal(back + drive(d, from.s, to.s), d, -1);
      relax(d, back + drive(d, from.s, d & 1 ? 0 : L0), -1);
    }
    let pops = 0;
    while (heap.n) {
      const d = heap.pop(); if (done[d]) continue; done[d] = 1; if (d === GOAL) break; pops++; const u = this.head(d);
      for (let k = at[u]; k < at[u + 1]; k++) { const d2 = out[k], i2 = d2 >> 1, c = g[d] + this.turn(d, d2); if (i2 === ge) goal(c + drive(d2, d2 & 1 ? len[i2] : 0, to.s), d2, d); if (!done[d2]) relax(d2, c + len[i2] * pace(i2), d); }
    }
    if (lastEdge < 0) return null; const path = [lastEdge]; for (let d = beforeGoal; d >= 0; d = prev[d]) path.push(d); path.reverse();
    const R = this.describe(path, from, to, g[GOAL], pops); if (this.foot) R.time = R.len / WALK; else if (slow) R.time = this.#seconds(R, top); return R; // the price of a road is not the time it takes
  }
  #seconds(R, top) { let t = 0, a = 0; R.edges.forEach((d, i) => { const b = R.cum[R.ends[i]]; t += (b - a) / Math.min(this.v[d >> 1], top) + (i ? this.turn(R.edges[i - 1], d) : 0); a = b; }); return t; }
  /** Directed edges -> one line plus the places where the rider has to do something */
  describe(path, from, to, time, pops) {
    const { E } = this, pts = [], ends = [], push = (x, y, z) => { const k = pts.length; if (k && Math.hypot(pts[k - 3] - x, pts[k - 1] - z) < 0.05) return; pts.push(x, y, z); };
    path.forEach((d, i) => { const L = this.len[d >> 1]; cut(E[d >> 1].pts, i === 0 ? from.s : d & 1 ? L : 0, i === path.length - 1 ? to.s : d & 1 ? 0 : L, push, d & 1); ends.push(Math.max(0, pts.length / 3 - 1)); });
    if (pts.length < 6) pts.push(pts[0] + 0.1, pts[1], pts[2]);
    const cum = [0]; for (let k = 3; k < pts.length; k += 3) cum.push(cum[cum.length - 1] + Math.hypot(pts[k] - pts[k - 3], pts[k + 2] - pts[k - 1])); const total = cum[cum.length - 1], raw = [];
    for (let i = 0; i + 1 < path.length; i++) {
      const d1 = path[i], d2 = path[i + 1], e1 = E[d1 >> 1], e2 = E[d2 >> 1], u = this.head(d1), s = cum[ends[i]], same = d1 >> 1 === d2 >> 1, a = same ? Math.PI : bend(pts, cum, s, s, 16), m = Math.abs(a); let other = 0, straighter = 9, upHere = false, type = null;
      for (let k = this.at[u]; k < this.at[u + 1]; k++) { const d = this.out[k], e = E[d >> 1]; if (d === d2 || d >> 1 === d1 >> 1) continue; if (this.fly[d >> 1] && !this.fly[d1 >> 1]) upHere = true; if (e.cls === 'service' && !/^(service|residential|living)/.test(e2.cls)) continue; other++; straighter = Math.min(straighter, Math.abs(wrap(this.h0(d) - this.h1(d1)))); }
      if (this.fly[d2 >> 1] && !this.fly[d1 >> 1] && other) type = 'up'; else if (upHere && !this.fly[d2 >> 1] && m < 0.6) type = 'under'; else if (same || m > 2.75) type = 'uturn'; else if (!other && !(this.deg[u] > 2 && m > 0.6)) type = null; /* only one legal way, but a corner all the same: a gali that ends at a one-way road */ else if (m > 2.3) type = a > 0 ? 'sharp-right' : 'sharp-left'; else if (m > 0.9) type = a > 0 ? 'right' : 'left'; else if ((m > 0.42 && straighter < m + 0.35) || (m > 0.16 && straighter < m - 0.05)) type = a > 0 ? 'slight-right' : 'slight-left';
      if (!type && other) { // a slip road leaves almost straight ahead: say it all the same
        const link = d => /_link$/.test(E[d >> 1].cls), rank = d => /^(motorway|trunk)/.test(E[d >> 1].cls); let rival = -1; for (let k = this.at[u]; k < this.at[u + 1]; k++) { const d = this.out[k]; if (d !== d2 && d >> 1 !== d1 >> 1 && (rank(d) || link(d))) rival = d; }
        if (rival >= 0 && link(d2) !== link(rival) && (link(d2) || link(d1))) type = this.side(d2, rival) > 0 ? 'slight-right' : 'slight-left';
      }
      if (type) raw.push({ s, a, type, edge: d2 >> 1, x: pts[3 * ends[i]], z: pts[3 * ends[i] + 2] });
    }
    // two small corners in a row (crossing a divided road) are one turn for the rider
    const turns = []; for (const t of raw) { const p = turns[turns.length - 1]; if (p && t.s - p.s < 24 && !/up|under/.test(p.type + t.type)) { const a = bend(pts, cum, p.s, t.s, 16), m = Math.abs(a), side = a > 0 ? 'right' : 'left'; p.edge = t.edge; p.a = a; p.type = m > 2.6 ? 'uturn' : m > 0.9 ? side : m > 0.42 ? 'slight-' + side : null; if (!p.type) turns.pop(); } else turns.push({ ...t }); }
    return { edges: path, ends, pts, cum, len: total, time, turns, pops }; // ends[i] = index of the last point that belongs to path[i]
  }
}
/** 1 = part of a real flyover (raised road of 220 m or more that gets higher than 4 m), not one of the little bridges over a canal */
function flyovers(E, N) {
  const at = new Map(), out = new Uint8Array(E.length), seen = new Uint8Array(E.length); E.forEach((e, i) => { if (e.elev) for (const u of [e.a, e.b]) (at.get(u) ?? at.set(u, []).get(u)).push(i); }); void N;
  for (const start of new Set([...at.values()].flat())) { if (seen[start]) continue; const part = [start]; seen[start] = 1; let L = 0, top = 0; for (let k = 0; k < part.length; k++) { const e = E[part[k]]; L += e.len || 0; for (let j = 1; j < e.pts.length; j += 3) top = Math.max(top, e.pts[j]); for (const u of [e.a, e.b]) for (const j of at.get(u)) if (!seen[j]) { seen[j] = 1; part.push(j); } } if (L > 220 && top > 4) for (const i of part) out[i] = 1; } return out;
}
/** Point s metres along a polyline [x,y,z..] */
function along(p, s) { s = Math.max(0, s); for (let k = 0; k + 5 < p.length; k += 3) { const l = Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]); if (l >= s && l) return [p[k] + (p[k + 3] - p[k]) * s / l, p[k + 2] + (p[k + 5] - p[k + 2]) * s / l]; s -= l; } return [p[p.length - 3], p[p.length - 1]]; }
const headingAt = (e, s, back) => { const [x0, z0] = along(e.pts, s - 4), [x1, z1] = along(e.pts, s + 4); return wrap(Math.atan2(x1 - x0, -(z1 - z0)) + (back ? Math.PI : 0)); };
/** Emit the part of a polyline between s0 and s1, in driving direction */
function cut(p, s0, s1, push, back) {
  const a = Math.min(s0, s1), b = Math.max(s0, s1), out = []; let run = 0;
  for (let k = 0; k + 5 < p.length; k += 3) { const l = Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]), r1 = run + l; if (l && r1 >= a - 1e-6 && run <= b + 1e-6) for (const t of [Math.max(0, (a - run) / l), Math.min(1, (b - run) / l)]) out.push([p[k] + (p[k + 3] - p[k]) * t, p[k + 1] + (p[k + 4] - p[k + 1]) * t, p[k + 2] + (p[k + 5] - p[k + 2]) * t]); run = r1; }
  if (back) out.reverse(); for (const q of out) push(q[0], q[1], q[2]);
}
const atS = (pts, cum, s) => { s = Math.max(0, Math.min(cum[cum.length - 1], s)); let i = 0, j = cum.length - 1; while (j - i > 1) { const m = (i + j) >> 1; if (cum[m] <= s) i = m; else j = m; } const t = (s - cum[i]) / (cum[j] - cum[i] || 1); return [pts[3 * i] + (pts[3 * j] - pts[3 * i]) * t, pts[3 * i + 2] + (pts[3 * j + 2] - pts[3 * i + 2]) * t]; };
/** Change of direction between s0 and s1, looking r metres before and after, + = right */
function bend(pts, cum, s0, s1, r) { const a = atS(pts, cum, s0 - r), b = atS(pts, cum, s0 - 1), c = atS(pts, cum, s1 + 1), d = atS(pts, cum, s1 + r); return wrap(Math.atan2(d[0] - c[0], -(d[1] - c[1])) - Math.atan2(b[0] - a[0], -(b[1] - a[1]))); }

class Heap {
  constructor() { this.k = []; this.v = []; this.n = 0; }
  push(id, val) { let i = this.n++; const { k, v } = this; while (i > 0) { const p = (i - 1) >> 1; if (v[p] <= val) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = id; v[i] = val; }
  pop() { const { k, v } = this, top = k[0], id = k[--this.n], val = v[this.n], n = this.n; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && v[c + 1] < v[c]) c++; if (v[c] >= val) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = id; v[i] = val; return top; }
}
