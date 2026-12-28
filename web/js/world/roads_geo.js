// Road surfaces as ribbons that know their own coordinates: u = metres right of the centreline, v = metres along, h = half width, d = metres to the nearest real road edge.
// No three.js in here, it runs in a worker. Overlapping ribbons are fine: every road has a rank, the higher one lies on top (a few mm + a small depth bias).
// Vertex: pos f32x3 (tile local) | aR f32x4 (u, v, h, d) | aS u8x4 (layer, marks, tone, rank) | aT u8x4 (paint on 0..255, seed, flags, code of a painted cross strip)
import { PRI, hash, breakerOf, breakerShape, BREAK_L, SIDE } from '../core/ground.js';
export const TILE = 250, OUT = 0.35; // OUT = how far a ribbon reaches past the edge, the shader breaks that part up into a ragged border
export const L = { OLD: 0, NEW: 1, CONC: 2, PAVER: 3, DIRT: 4, WHITE: 10, YELLOW: 11, DRAIN: 12, BUMP: 13, HOLE: 14, EDGE: 15 };
const CELL = 25, K = (a, b) => a * 100003 + b, cl = (v, a, b) => v < a ? a : v > b ? b : v
const DUSTY = new Set([895233714, 1083927874]); // old grey blocks under dirt instead of red ones: seen in the owner's video (shoulder opposite SD College) and pictures (east side at Gohana Mod)
export class Buf {
  constructor(x0, z0) { this.x0 = x0; this.z0 = z0; this.p = []; this.r = []; this.s = []; this.t = []; this.i = []; }
  v(x, y, z, u, v, h, d, lay, marks, tone, rank, on = 0, seed = 0, flag = 0, code = 0) { this.p.push(x - this.x0, y, z - this.z0); this.r.push(u, v, h, d); this.s.push(lay, marks, tone, rank); this.t.push(on, seed, flag, code); return this.p.length / 3 - 1; }
  /** new vertex between a and b */
  mix(a, b, f) { for (const [l, n] of [[this.p, 3], [this.r, 4]]) for (let k = 0; k < n; k++) l.push(l[n * a + k] + (l[n * b + k] - l[n * a + k]) * f); for (let k = 0; k < 4; k++) { this.s.push(this.s[4 * a + k]); this.t.push(k ? this.t[4 * a + k] : Math.round(this.t[4 * a] + (this.t[4 * b] - this.t[4 * a]) * f)); } return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, c, b, d); }
}
/** roundabouts: closed, nearly round loops of one-way pieces of one way -> [{x, z, r, h, p: [[angle, distance from the centre]...], e: [edge numbers in order]}] */
export function rings(E) {
  const G = new Map(), out = []; E.forEach((e, i) => { if (e.oneway && e.osm && !e.elev && e.pts.length < 90) { const l = G.get(e.osm); l ? l.push(i) : G.set(e.osm, [i]); } });
  for (const [osm, L] of G) {
    const next = new Map(L.map(i => [E[i].a, i])), c = []; let i = L[0]; while (i !== undefined && !c.includes(i) && c.length < 24) { c.push(i); i = next.get(E[i].b); } if (i !== L[0]) continue;
    const q = []; for (const j of c) for (let k = 0; k + 5 < E[j].pts.length; k += 3) q.push([E[j].pts[k], E[j].pts[k + 2]]); const x = q.reduce((s, v) => s + v[0], 0) / q.length, z = q.reduce((s, v) => s + v[1], 0) / q.length, p = q.map(v => [Math.atan2(v[1] - z, v[0] - x), Math.hypot(v[0] - x, v[1] - z)]).sort((a, b) => a[0] - b[0]), d = p.map(v => v[1]), lo = Math.min(...d), hi = Math.max(...d);
    if (q.length > 5 && hi < 40 && hi < lo * 1.6) out.push({ osm, x, z, r: (lo + hi) / 2, h: Math.max(...c.map(j => E[j].w)) / 2, p, e: c });
  }
  return out;
}
/** metres from the middle of the road to the house wall on one side (w = wl or wr of the data), 0 = no wall near enough */
const wallAt = (w, h, pri, gap) => w && w <= h + (pri >= 5 ? 13 : 5.5) ? Math.max(w, gap ? gap / 2 : 0, h + .15) : 0;
/** width of the strip beside a carriageway where no house stands (m) */
const stripWide = (pri, town) => pri >= 8 ? 2.4 : pri >= 5 ? (town ? 2.6 : 1.9) : town ? 1.2 : 1;
/** for what grows beside the road: how far the PAVED strip reaches past the carriageway, 0 = bare verge. For the plain road data; the same rules as town and shoulder() in RoadNet */
export function pavedStrips(E) {
  const P = E.map(e => { const c = e.cls.replace('_link', ''); return (PRI[c] ?? 0) - (c !== e.cls ? 1 : 0); }), way = new Map(), houses = i => P[i] >= 2 && !E[i].slip && !!(E[i].wl || E[i].wr || E[i].gap);
  E.forEach((e, i) => { let w = way.get(e.osm); if (!w) way.set(e.osm, w = [0, 0]); w[0] += e.len; if (houses(i)) w[1] += e.len; });
  return E.map((e, i) => { const p = P[i], w = way.get(e.osm); if (p < 2 || e.slip || e.elev || e.surface === 'dirt' || p > 6 && e.cls.endsWith('_link') || !houses(i) && w[1] <= w[0] * .3 || p < 5 && e.surface !== 'asphalt' && hash((e.osm | 0) * 3 + 1) >= .75) return 0;
    const h = e.w / 2, o = s => { const a = wallAt(s, h, p, e.gap); return a ? a + .7 : h + stripWide(p, true); }; return Math.min(4.5, o(e.wl) - h, o(e.wr) - h); });
}
/** the angle between two pieces of a road (radians) */
const bend = (ax, az, bx, bz) => Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz));
const STEP = .12, FOLD = .00007; // after so much bending (radians) a road gets the next step of folds(), and what a step is worth in metres
/** metres between two pieces of road: points k of a and m of b, each with the point after it */
function apart(a, k, b, m) {
  const ax = a[k], az = a[k + 2], ux = a[k + 3] - ax, uz = a[k + 5] - az, bx = b[m], bz = b[m + 2], vx = b[m + 3] - bx, vz = b[m + 5] - bz, D = ux * vz - uz * vx, wx = bx - ax, wz = bz - az; if (Math.abs(D) > 1e-9) { const s = (wx * vz - wz * vx) / D, t = (wx * uz - wz * ux) / D; if (s >= 0 && s <= 1 && t >= 0 && t <= 1) return 0; }
  const to = (x, z, cx, cz, dx, dz) => { const f = cl(((x - cx) * dx + (z - cz) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(cx + dx * f - x, cz + dz * f - z); };
  return Math.min(to(ax, az, bx, bz, vx, vz), to(ax + ux, az + uz, bx, bz, vx, vz), to(bx, bz, ax, az, ux, uz), to(bx + vx, bz + vz, ax, az, ux, uz));
}
export class RoadNet {
  constructor(roads, struct) {
    this.S = struct; const E = this.E = roads.edges, N = this.N = roads.nodes; this.at = N.map(() => []); this.J = new Map(); this.byTile = new Map(); this.cells = new Map(); this.sta = new Map(); this.up = new Map(); this.met = new Map(); this.lev = new Map();
    E.forEach((e, i) => {
      const c = e.cls.replace('_link', ''); e.pri = PRI[c] ?? 0; e.link = e.cls !== c; if (e.link) e.pri -= 1; e.h = e.w / 2; e.n = e.pts.length / 3; const s = e.s = new Float64Array(e.n); for (let k = 1; k < e.n; k++) s[k] = s[k - 1] + Math.hypot(e.pts[3 * k] - e.pts[3 * k - 3], e.pts[3 * k + 2] - e.pts[3 * k - 1]); e.L = s[e.n - 1];
      e.top = 0; for (let k = 1; k < e.pts.length; k += 3) if (e.pts[k] > e.top) e.top = e.pts[k];
      this.at[e.a].push([i, 0]); this.at[e.b].push([i, 1]); this.index(i);
    });
    // streets of one class that meet or overlap (the two halves of a double road) get different ranks: longer way first
    const lap = new Map(), put = (i, j) => (lap.get(i) ?? lap.set(i, []).get(i)).push(j); for (const l of this.cells.values()) for (let a = 2; a < l.length; a += 2) for (let b = 0; b < a; b += 2) { const i = l[a], j = l[b], p = E[i], q = E[j]; if (p.pri === q.pri && p.osm !== q.osm && apart(p.pts, l[a + 1], q.pts, l[b + 1]) < p.h + q.h + 2 * OUT) { put(i, j); put(j, i); } }
    const way = new Map(); E.forEach((e, i) => { let w = way.get(e.osm); if (!w) way.set(e.osm, w = { L: 0, e: [], c: -1, pri: e.pri }); w.L += e.L; w.e.push(i); });
    for (const w of [...way.values()].sort((a, b) => b.L - a.L)) { const used = new Set(); for (const i of w.e) { for (const n of [E[i].a, E[i].b]) for (const [j] of this.at[n]) { const o = way.get(E[j].osm); if (o !== w && o.pri === w.pri && o.c >= 0) used.add(o.c); } for (const j of lap.get(i) ?? []) { const o = way.get(E[j].osm); if (o.c >= 0) used.add(o.c); } } let c = 0; while (used.has(c) && c < 4) c++; w.c = c; for (const i of w.e) E[i].rank = w.pri * 5 + 4 - c; }
    for (const w of way.values()) { let t = 0; for (const i of w.e) { const p = E[i].pts; let b = 0; E[i].turn = t % 3; t++; for (let k = 3; k + 3 < p.length; k += 3) if ((b += bend(p[k] - p[k - 3], p[k + 2] - p[k - 1], p[k + 3] - p[k], p[k + 5] - p[k + 2])) > STEP) { t++; b = 0; } } } // see folds()
    E.forEach(e => { e.town = e.pri >= 2 && !e.slip && !!(e.wl || e.wr || e.gap); }); for (const w of way.values()) { let a = 0; for (const i of w.e) if (E[i].town) a += E[i].L; if (a > w.L * .3) for (const i of w.e) if (E[i].pri >= 2) E[i].town = true; } // town = houses along the street: clean edges, no ragged border
    this.main = new Set([...(struct?.nh?.west ?? []), ...(struct?.nh?.east ?? [])]);
    E.forEach(e => { e.style = this.style(e); }); for (const r of rings(E)) for (const i of r.e) E[i].ring = true;
  }
  index(i) {
    const e = this.E[i], p = e.pts, m = e.h + 1, T = new Set(), C = new Set();
    for (let k = 0; k + 5 < p.length; k += 3) { const x0 = Math.min(p[k], p[k + 3]) - m, x1 = Math.max(p[k], p[k + 3]) + m, z0 = Math.min(p[k + 2], p[k + 5]) - m, z1 = Math.max(p[k + 2], p[k + 5]) + m, L = Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]), n = Math.max(1, Math.ceil(L / 60));
      for (let q = 0; q < n; q++) { const ax = p[k] + (p[k + 3] - p[k]) * q / n, bx = p[k] + (p[k + 3] - p[k]) * (q + 1) / n, az = p[k + 2] + (p[k + 5] - p[k + 2]) * q / n, bz = p[k + 2] + (p[k + 5] - p[k + 2]) * (q + 1) / n;
        for (let a = Math.floor((Math.min(ax, bx) - m) / TILE); a <= Math.floor((Math.max(ax, bx) + m) / TILE); a++) for (let b = Math.floor((Math.min(az, bz) - m) / TILE); b <= Math.floor((Math.max(az, bz) + m) / TILE); b++) T.add(a + ',' + b);
        for (let a = Math.floor((Math.min(ax, bx) - m) / CELL); a <= Math.floor((Math.max(ax, bx) + m) / CELL); a++) for (let b = Math.floor((Math.min(az, bz) - m) / CELL); b <= Math.floor((Math.max(az, bz) + m) / CELL); b++) C.add(K(a, b) * 64 + 0); }
      for (const c of C) { const q = c / 64; (this.cells.get(q) ?? this.cells.set(q, []).get(q)).push(i, k); } C.clear(); }
    for (const t of T) (this.byTile.get(t) ?? this.byTile.set(t, []).get(t)).push(i);
  }
  /** 0, 1 or 2 steps of FOLD more height for each piece between two stations: another one after every bend (7 degrees or more, in one corner or in a curve), and a piece that folds back gets one of its own. On the inside of a bend a road folds over itself, and in one plane its own pattern would jump */
  folds(i, R) {
    if (R.fold) return R.fold; const e = this.E[i], n = R.length - 1, f = R.fold = new Uint8Array(n + 1), W = Math.max(e.h + 2.6, this.wall(e, -1) + .7, this.wall(e, 1) + .7); let u = e.turn, w = 0;
    for (let k = 0; k < n; k++) { if (k && (w += bend(R[k].x - R[k - 1].x, R[k].z - R[k - 1].z, R[k + 1].x - R[k].x, R[k + 1].z - R[k].z)) > STEP) { u = (u + 1) % 3; w = 0; } f[k] = u; } f[n] = u;
    // a short piece whose ends point in different directions folds back over its neighbours: it gets the step that neither of them has
    const over = k => { const p = R[k], q = R[k + 1]; return bend(p.nx, p.nz, q.nx, q.nz) * W > Math.hypot(q.x - p.x, q.z - p.z); };
    for (let k = 0; k < n; k++) { if (!over(k)) continue; let m = k; while (m + 1 < n && over(m + 1)) m++; const a = k ? f[k - 1] : (f[0] + 2) % 3, b = m + 1 < n ? f[m + 1] : (f[n] + 1) % 3, c = a === b ? (a + 1) % 3 : 3 - a - b; for (; k <= m; k++) f[k] = c; }
    return f;
  }
  /** other streets with a smaller number whose strip reaches the one of road i */
  over(i) {
    const e = this.E[i], p = e.pts, me = this.strip(i), R = [], seen = new Set(), C = new Set(); if (me) for (let k = 0; k + 5 < p.length; k += 3) {
      const ux = p[k + 3] - p[k], uz = p[k + 5] - p[k + 2], n = Math.max(1, Math.ceil(Math.hypot(ux, uz) / 12)); C.clear(); for (let q = 0; q <= n; q++) for (const [x, z] of [[-me, -me], [me, -me], [-me, me], [me, me]]) C.add(K(Math.floor((p[k] + ux * q / n + x) / CELL), Math.floor((p[k + 2] + uz * q / n + z) / CELL)));
      for (const c of C) { const l = this.cells.get(c); if (l) for (let m = 0; m < l.length; m += 2) { const j = l[m]; if (j >= i || seen.has(j) || this.E[j].osm === e.osm) continue; const r = this.strip(j); if (r && apart(p, k, this.E[j].pts, l[m + 1]) < me + r) { seen.add(j); R.push(j); } } }
    } return R;
  }
  /** how far the strip beside the carriageway of road i reaches from the middle of the road, 0 = it has none */
  strip(i) { const e = this.E[i], T = e.style, o = w => w ? w + .7 : e.h + stripWide(e.pri, e.town); return T.deck || T.main || e.slip || e.pri < 2 || e.link && e.pri > 6 ? 0 : Math.max(o(this.wall(e, -1)), o(this.wall(e, 1))); }
  /** height 0..4 of the strip of road i (5..9, those of the farm tracks, where all are taken): never the one of another street's strip that it overlaps. In one plane the two would flicker */
  level(i) {
    let l = this.lev.get(i); if (l !== undefined) return l; const e = this.E[i], used = new Set(this.over(i).map(j => this.level(j))), own = (e.pri + 2 * (4 - e.rank % 5)) % 5;
    l = own; for (let n = 1; n < 10 && used.has(l); n++) l = n < 5 ? (own + n) % 5 : n; this.lev.set(i, l); return l;
  }
  setWidth(i, w) { const e = this.E[i]; e.w = w; e.h = w / 2; for (const n of [e.a, e.b]) { this.J.delete(n); for (const [j] of this.at[n]) this.sta.delete(j); } this.up.clear(); this.met.clear(); this.lev.clear(); }
  style(e) {
    const c = e.cls.replace('_link', ''), main = this.main.has(e.osm), hi = e.pri >= 8 || e.link && e.pri >= 7; let lay = { asphalt: hi ? L.NEW : L.OLD, concrete: L.CONC, paver: L.PAVER, dirt: L.DIRT }[e.surface] ?? 0, marks = 0, wear = 90;
    if (e.lined) { lay = L.NEW; marks = 8; wear = 200; } // smooth asphalt, painted only at the borders
    else if (e.surface === 'asphalt') {
      const n = cl(e.lanes, 1, 7);
      if (main) { marks = n | 8 | (e.lanes === 4 ? 0 : 1) << 4; wear = 235; } else if (e.pri >= 8) { marks = Math.max(n, 2) | 8; wear = 205; } else if (e.pri >= 6 && e.w >= 5.5) { marks = Math.max(n, 2) | 8 | 2 << 4; wear = 150; } else if (e.pri >= 5 && e.w >= 5.8) { marks = 2 | (e.oneway ? 8 : 0); wear = e.oneway ? 165 : 105; } else if (e.link) { marks = 8; wear = 150; }
    }
    return { lay, marks, wear, tone: Math.floor(hash(e.osm | 0) * 255), seed: DUSTY.has(e.osm) ? 253 : Math.floor(hash((e.osm | 0) + 77) * 250), deck: !!e.elev && e.top > 0.4 || !!e.under /* between the walls of an underpass: no shoulder, no strip, no footpath either */, main };
  }
  // ---- geometry of one edge ----------------------------------------------------------------------------------------
  pt(e, s) { let k = 0; const S = e.s, n = e.n; if (s >= e.L) k = n - 2; else { let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; S[m] <= s ? a = m : b = m; } k = a; } const p = e.pts, f = cl((s - S[k]) / (S[k + 1] - S[k] || 1), 0, 1), q = 3 * k, dx = p[q + 3] - p[q], dz = p[q + 5] - p[q + 2], l = Math.hypot(dx, dz) || 1; return { x: p[q] + dx * f, y: p[q + 1] + (p[q + 4] - p[q + 1]) * f, z: p[q + 2] + dz * f, dx: dx / l, dz: dz / l, k }; }
  out(e, end) { const s = end ? e.L - Math.min(e.L * .5, 2) : Math.min(e.L * .5, 2), q = this.pt(e, s), m = 3 * (end ? e.n - 1 : 0), dx = q.x - e.pts[m], dz = q.z - e.pts[m + 2], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; }
  /** Junction at node n -> {arms: Map 'edge|end' -> {miter, l:{c,t}, r:{c,t}, cut, dead}, fil:[...]}. l/r seen from the node outwards; c = where the kerb line leaves the junction, t = where the rounding ends */
  junction(n) {
    let J = this.J.get(n); if (J) return J; const arms = [], N = this.N[n]; J = { arms: new Map(), fil: [] }; this.J.set(n, J);
    for (const [i, end] of this.at[n]) { const e = this.E[i], d = this.out(e, end); arms.push({ i, end, e, d, ang: Math.atan2(d[1], d[0]), l: { c: 0, t: 0 }, r: { c: 0, t: 0 }, cut: 0, miter: null, dead: false }); }
    for (const a of arms) J.arms.set(a.i * 2 + a.end, a);
    const V = arms.filter(a => a.e.pri >= 1 || arms.length <= 2); V.sort((a, b) => a.ang - b.ang); if (V.length === 1) { V[0].dead = arms.length === 1; return J; }
    if (V.length === 2) { const [a, b] = V, dot = a.d[0] * b.d[0] + a.d[1] * b.d[1]; if (dot < -.35) { let nx = -(a.d[1] - b.d[1]), nz = a.d[0] - b.d[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const c = Math.abs(-a.d[1] * nx + a.d[0] * nz), h = (a.e.h + b.e.h) / 2; a.miter = [nx / c, nz / c, h]; b.miter = [-nx / c, -nz / c, h]; return J; } }
    // three and more arms: the two that go on into each other (bend under 35 degrees) are joined as if nothing branched off there. Else a thin wedge of the lane below, or of sand, shows on the outer side of the bend, pointing at the middle of the road
    const G = []; for (let p = 0; p < V.length; p++) for (let q = p + 1; q < V.length; q++) { const a = V[p], b = V[q], dot = a.d[0] * b.d[0] + a.d[1] * b.d[1]; if (dot < -.82) G.push([dot - (a.e.osm === b.e.osm ? .5 : 0) - (a.e.pri === b.e.pri ? .2 : 0), a, b]); }
    G.sort((p, q) => p[0] - q[0]); for (const [, a, b] of G) { if (a.miter || b.miter) continue; let nx = -(a.d[1] - b.d[1]), nz = a.d[0] - b.d[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const c = Math.abs(-a.d[1] * nx + a.d[0] * nz), h = (a.e.h + b.e.h) / 2; a.miter = [nx / c, nz / c, h]; b.miter = [-nx / c, -nz / c, h]; a.join = b.i; b.join = a.i; }
    const x = N[0], z = N[2], y = N[1];
    for (let q = 0; q < V.length; q++) {
      const a = V[q], b = V[(q + 1) % V.length]; let th = b.ang - a.ang; if (th <= 1e-6) th += 2 * Math.PI; if (a === b) continue;
      const ra = [-a.d[1], a.d[0]], lb = [b.d[1], -b.d[0]], ha = a.join !== undefined ? a.miter[2] : a.e.h, hb = b.join !== undefined ? b.miter[2] : b.e.h, low = a.e.rank <= b.e.rank ? a : b, other = low === a ? b : a;
      if (th < 2.95) {
        const wx = lb[0] * hb - ra[0] * ha, wz = lb[1] * hb - ra[1] * ha, det = a.d[0] * b.d[1] - a.d[1] * b.d[0]; let t = (wx * b.d[1] - wz * b.d[0]) / det, s = (wx * a.d[1] - wz * a.d[0]) / det;
        const ma = Math.min(a.e.L * .48, 40), mb = Math.min(b.e.L * .48, 40), bad = t > ma || s > mb; t = cl(t, 0, ma); s = cl(s, 0, mb); a.r.c = a.r.t = t; b.l.c = b.l.t = s; if (bad) continue;
        const p = Math.min(a.e.pri, b.e.pri), P = Math.max(a.e.pri, b.e.pri), R = p >= 6 ? 11 : p >= 5 || a.e.link || b.e.link ? 9 : p >= 3 && P >= 5 ? (Math.min(ha, hb) >= 2.4 ? 5.5 : 4) : p <= 1 ? 1.5 : Math.min(ha, hb) >= 2.4 ? 4 : Math.min(ha, hb) >= 1.7 ? 2.6 : 1.6, tt = Math.min(R / Math.tan(th / 2), ma - t, mb - s, 16); if (tt < .25) continue;
        const r = tt * Math.tan(th / 2), cx = x + ra[0] * ha + a.d[0] * t, cz = z + ra[1] * ha + a.d[1] * t, bi = [a.d[0] + b.d[0], a.d[1] + b.d[1]], bl = Math.hypot(...bi) || 1, D = r / Math.sin(th / 2), ox = cx + bi[0] / bl * D, oz = cz + bi[1] / bl * D, town = a.e.town && b.e.town, rr = Math.max(r - (town ? 0 : OUT), .05);
        a.r.t = t + tt; b.l.t = s + tt; const a0 = Math.atan2(-lb[1] * 0 + (cz + a.d[1] * tt - oz), cx + a.d[0] * tt - ox); let a1 = Math.atan2(cz + b.d[1] * tt - oz, cx + b.d[0] * tt - ox) - a0; if (a1 > Math.PI) a1 -= 2 * Math.PI; if (a1 < -Math.PI) a1 += 2 * Math.PI;
        const m = r > 6 ? 10 : r > 3 ? 7 : 5, arc = []; for (let k = 0; k <= m; k++) { const g = a0 + a1 * k / m; arc.push(ox + Math.cos(g) * rr, oz + Math.sin(g) * rr); }
        J.fil.push({ a: low, C: [cx, cz, Math.min(D - r, 3)], T: [[cx + a.d[0] * tt, cz + a.d[1] * tt], [cx + b.d[0] * tt, cz + b.d[1] * tt]], arc, y, wedge: false, o: [ox, oz], r, A: a, Z: b, town });
      } else if (th > 3.32 && !(a.join === b.i && b.join === a.i)) { // outside of a bend: fan round the node
        const s0 = Math.atan2(ra[1], ra[0]), sp = th - Math.PI, m = Math.max(1, Math.ceil(sp / .35)), arc = []; for (let k = 0; k <= m; k++) { const g = s0 + sp * k / m, h = ha + (hb - ha) * k / m + OUT; arc.push(x + Math.cos(g) * h, z + Math.sin(g) * h); }
        J.fil.push({ a: low, C: [x, z, Math.min(ha, hb, 3)], T: null, arc, y, wedge: true, town: low.e.town });
      }
    }
    // paint stops where a road of similar importance crosses
    for (const a of V) { const big = V.some(b => { if (b === a) return false; const dot = a.d[0] * b.d[0] + a.d[1] * b.d[1]; return dot > -.85 && dot < .85 && b.e.pri >= a.e.pri - 1; }); a.cut = big ? Math.max(a.l.t, a.r.t) + .4 : 0; }
    return J;
  }
  arm(i, end) { return this.junction(end ? this.E[i].b : this.E[i].a).arms.get(i * 2 + end); }
  // ---- lanes that meet a climbing road (ramps, the way up to a bridge) -----------------------------------------------
  // A lane is flat across, the road is not: one corner of the lane would stick out of the middle of the road. So everything of the lane is cut off under the road, lies on its slope as far as the paved strip beside it reaches, and has its own height again 4 m further on.
  /** height of the road t metres away from the junction */
  along(a, t) { return this.pt(a.e, a.end ? a.e.L - t : t).y; }
  /** the arm of a junction the road goes on into, or undefined */
  goesOn(g, A) { return g.join !== undefined ? A.find(q => q !== g && q.i === g.join) : g.miter && A.length === 2 ? A.find(q => q !== g) : undefined; }
  /** the biggest road that goes on through node n (three or more arms) -> {P: cross-sections 26 m to both sides [{t, x, y, z, h, rank}], arms, rank} or null */
  through(n) {
    const A = [...this.junction(n).arms.values()], N = this.N[n]; let a = null; if (A.length > 2) for (const q of A) if (q.join !== undefined && (!a || q.e.rank > a.e.rank)) a = q; const b = a && this.goesOn(a, A); if (!b) return null;
    const go = (g, sg) => { const r = []; let t = 0; for (let m = 0; g && t < 26 && m < 9; m++) { const R = this.stations(g.i), e = g.e; for (let k = 1; k < R.length; k++) { const q = R[g.end ? R.length - 1 - k : k]; r.push({ t: sg * (t + (g.end ? e.L - q.s : q.s)), x: q.x, y: q.y, z: q.z, h: q.h, rank: e.rank }); } t += e.L; const F = [...this.junction(g.end ? e.a : e.b).arms.values()], me = F.find(q => q.i === g.i && q.end !== g.end); g = me && this.goesOn(me, F); } return r; };
    return { P: [...go(a, -1).reverse(), { t: 0, x: N[0], y: N[1], z: N[2], h: a.miter[2], rank: a.e.rank }, ...go(b, 1)], arms: [a, b], rank: a.e.rank };
  }
  /** the same road, if it or a lane beside it climbs near the junction (+ kink = where its slope changes), else null */
  climb(n) {
    let c = this.up.get(n); if (c !== undefined) return c; c = this.through(n);
    if (c) {
      const P = c.P, y0 = this.N[n][1], y = t => { let k = 0; while (k < P.length - 2 && P[k + 1].t < t) k++; return P[k].y + (P[k + 1].y - P[k].y) * cl((t - P[k].t) / (P[k + 1].t - P[k].t || 1), 0, 1); };
      if (![-12, -8, -4, 4, 8, 12].some(t => Math.abs(y(t) - y0) > .006) && ![...this.junction(n).arms.values()].some(g => !c.arms.includes(g) && [4, 8, 12].some(t => Math.abs(this.along(g, t) - y0) > .006))) c = null; else c.kink = P.filter((p, k) => k && k < P.length - 1 && Math.abs((P[k + 1].y - p.y) / (P[k + 1].t - p.t || 1) - (p.y - P[k - 1].y) / (p.t - P[k - 1].t || 1)) > .002).map(p => p.t);
    }
    this.up.set(n, c); return c;
  }
  /** the climbing roads that the surfaces of road i meet, at its own ends or where it goes on within 16 m -> [{c, sd = side of that road, strip}] */
  meets(i) {
    let r = this.met.get(i); if (r) return r; r = [];
    for (const end of [0, 1]) {
      let g = this.arm(i, end); for (let left = 16, m = 0; g && m < 4; m++) {
        const n = g.end ? g.e.b : g.e.a, c = this.climb(n), A = [...this.junction(n).arms.values()];
        if (c) { if (!c.arms.some(q => q.i === g.i || q.i === i) && (g.join === undefined || g.e.rank < c.rank)) { const [a, b] = c.arms, turn = v => ((v - b.ang) % 6.283185 + 6.283185) % 6.283185, sd = turn(g.ang) < turn(a.ang) ? 1 : -1; if (Math.max(a.d[0] * g.d[0] + a.d[1] * g.d[1], b.d[0] * g.d[0] + b.d[1] * g.d[1]) < .937) r.push({ c, sd, strip: Math.max(...c.arms.map((q, k) => { const e = q.e, T = e.style, s = (q.end === k ? -1 : 1) * sd, w = this.wall(e, s); return T.deck || T.main || e.slip || e.pri < 2 || e.link && e.pri > 6 ? .3 : (w ? w + .7 : e.h + stripWide(e.pri, e.town)) - e.h + .1; })) }); } break; }
        const o = this.goesOn(g, A); if (!o || (left -= o.e.L) <= 0 && m) break; g = this.arm(o.i, 1 - o.end); if (left <= 0) { m = 3; } } }
    this.met.set(i, r); return r;
  }
  /** where (x,z) lies beside a climbing road -> [metres past its edge, metres along it, its height] */
  beside(o, x, z) { const P = o.c.P; let b = 1e18, r = null; for (let k = 0; k + 1 < P.length; k++) { const p = P[k], q = P[k + 1], dx = q.x - p.x, dz = q.z - p.z, t = cl(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = x - p.x - dx * t, ez = z - p.z - dz * t, d = ex * ex + ez * ez; if (d < b) { b = d; r = [(dx * ez - dz * ex) * o.sd < 0 ? -Math.sqrt(d) - p.h - (q.h - p.h) * t : Math.sqrt(d) - p.h - (q.h - p.h) * t, p.t + (q.t - p.t) * t, p.y + (q.y - p.y) * t]; } } return r; }
  /** what was drawn into B since index `from` is cut and laid onto the climbing roads O. own(x, z, metres along) = its height without them */
  fit(B, from, O, own) {
    for (const o of O) {
      const I = B.i.splice(from), at = new Map(), cut = new Map(), far = o.strip + 4, X = v => B.p[3 * v] + B.x0, Z = v => B.p[3 * v + 2] + B.z0, val = v => { let q = at.get(v); if (!q) at.set(v, q = this.beside(o, X(v), Z(v))); return q; };
      const mid = (a, b, w, lev) => { if (a > b) [a, b] = [b, a]; const k = w + ',' + lev + ',' + a + ',' + b; let m = cut.get(k); if (m !== undefined) return m; let lo = 0, hi = 1, fl = val(a)[w] - lev, fh = val(b)[w] - lev, f = .5; for (let q = 0; q < 4; q++) { f = lo + (hi - lo) * fl / (fl - fh); const g = this.beside(o, X(a) + (X(b) - X(a)) * f, Z(a) + (Z(b) - Z(a)) * f)[w] - lev; if (Math.abs(g) < .002) break; if (g < 0 === fl < 0) { lo = f; fl = g; } else { hi = f; fh = g; } } cut.set(k, m = B.mix(a, b, f)); return m; };
      const split = (p, w, lev) => { const lo = [], hi = []; for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length], fa = val(a)[w] - lev, fb = val(b)[w] - lev; if (fa <= 1e-4) lo.push(a); if (fa >= -1e-4) hi.push(a); if (fa < -1e-4 && fb > 1e-4 || fa > 1e-4 && fb < -1e-4) { const m = mid(a, b, w, lev); lo.push(m); hi.push(m); } } return [lo, hi]; }, used = new Set();
      for (let k = 0; k < I.length; k += 3) {
        const t = [I[k], I[k + 1], I[k + 2]], V = t.map(val); if (V.every(q => q[0] >= far)) { B.i.push(...t); continue; } if (V.every(q => q[0] <= -.6)) continue;
        let S = [t]; for (const T of o.c.kink) S = S.flatMap(p => split(p, 1, T)).filter(p => p.length > 2); S = S.map(p => split(p, 0, -.6)[1]); for (const q of [o.strip, o.strip + 1.3, o.strip + 2.7, far]) S = S.filter(p => p.length > 2).flatMap(p => split(p, 0, q));
        for (const p of S) if (p.length > 2) { for (const v of p) used.add(v); for (let q = 1; q + 1 < p.length; q++) B.i.push(p[0], p[q], p[q + 1]); }
      }
      for (const v of used) { const [d, , y] = val(v), w = cl((far - d) / 4, 0, 1), h = own(X(v), Z(v), B.r[4 * v + 1]), D = y - h; if (w > 0) B.p[3 * v + 1] += D * w * w * (3 - 2 * w) * cl((.6 - Math.abs(D)) / .2, 0, 1); }
    }
  }
  /** is (x,z) well inside another road at the same level? A ramp more than 0.35 m above a street is not joined with it and keeps its barrier */
  covered(x, z, y, self, go) {
    if (this.plaza && y < 1 && this.plaza(x, z)) return true; // open asphalt under the highway: no kerbs, no road edges
    const l = this.cells.get(K(Math.floor(x / CELL), Math.floor(z / CELL))); if (!l) return false;
    for (let q = 0; q < l.length; q += 2) { const i = l[q]; if (i === self || go?.includes(i)) continue; const e = this.E[i], k = l[q + 1], p = e.pts; if (e.pri < 1) continue; const ax = p[k], az = p[k + 2], dx = p[k + 3] - ax, dz = p[k + 5] - az, t = cl(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), D = Math.hypot(ax + dx * t - x, az + dz * t - z); if (D < e.h + (e.slip || this.E[self]?.slip ? .45 : -.25) && Math.abs(p[k + 1] + (p[k + 4] - p[k + 1]) * t - y) < .35) return true; }
    return false;
  }
  /** painted strips across the road: [from, to, code] 1 zebra, 2 stop line left half, 5 right half, 6 full width, 4 yellow bars, 7 dashes at the right border (extra lane beside the carriageway), 8 / 9 zebra on the left / right half of a road with a divider */
  codesOf(i) {
    const e = this.E[i]; if (e.codes) return e.codes; const out = e.codes = [...(e.bars ?? [])], T = e.style, seen = out.some(c => c[2] === 1 || c[2] > 7); if (T.deck || T.main || e.link || e.ring || e.pri < 5 || e.w < 5.5 || e.L < 24 || e.surface !== 'asphalt' || e.lined) return out;
    for (const end of [0, 1]) { const g = this.arm(i, end); if (!g.cut || seen) continue; const n = end ? e.b : e.a, big = this.at[n].filter(([j]) => this.E[j].pri >= 5 && !this.E[j].link).length; if (big < 3) continue; const s = g.cut + .5; if (s + 5 > e.L * .5) continue; const at = (a, b, c) => out.push(end ? [e.L - b, e.L - a, c] : [a, b, c]); if (hash(n * 7 + 3) > .3) at(s, s + 2.6, 1); if (!e.oneway || end) at(s + 3.6, s + 3.95, e.oneway ? 6 : end ? 2 : 5); }
    return out; // rule: at crossings of three or more bigger roads, never on the lane round a roundabout. Keep left: traffic towards b uses the left half
  }
  /** cross-sections of an edge: [{s, x,y,z, nx,nz (right normal, mitred), h, el, er (1 = real edge), on (paint)}] */
  stations(i) {
    let R = this.sta.get(i); if (R) return R; const e = this.E[i], A = this.arm(i, 0), B = this.arm(i, 1), S = new Set([0, e.L]), add = s => { if (s > .05 && s < e.L - .05) S.add(Math.round(s * 100) / 100); }; if (this.plaza && (e.L < 400 || e.pri >= 8) && e.pri > 0) for (let s = 1; s < e.L; s += 1.5) { const q = this.pt(e, s); if (q.y < 1 && this.plaza(q.x, q.z, 9)) add(s); }
    for (let k = 1; k < e.n - 1; k++) add(e.s[k]); // seen from the node: end 0 left = left of the road, end 1 left = right of the road
    const lc0 = A.l, rc0 = A.r, lc1 = B.r, rc1 = B.l; for (const q of [lc0, rc0]) { add(q.c); add(q.t); } for (const q of [lc1, rc1]) { add(e.L - q.c); add(e.L - q.t); }
    if (A.cut) { add(A.cut); add(A.cut + .05); } if (B.cut) { add(e.L - B.cut); add(e.L - B.cut - .05); } for (const c of this.codesOf(i)) { add(c[0]); add(c[1]); } if (e.aged) for (const g of e.gaps ?? []) { add(g[0]); add(g[1]); } if (A.dead) add(1.5); if (B.dead) add(e.L - 1.5); if (A.miter && (A.join === undefined || Math.abs(A.miter[2] - e.h) > .05)) add(Math.min(12, e.L * .4)); if (B.miter && (B.join === undefined || Math.abs(B.miter[2] - e.h) > .05)) add(e.L - Math.min(12, e.L * .4));
    let L0 = [...S].sort((a, b) => a - b); const all = []; L0.forEach((s, k) => { if (k) { const g = s - L0[k - 1], m = Math.ceil(g / (e.slip || e.fine ? 5 : e.style.deck ? 8 : 16)); for (let q = 1; q < m; q++) all.push(L0[k - 1] + g * q / m); } all.push(s); });
    const exp = (s, a, b) => { const f = q => q[0] < q[1].c - .01 ? 0 : q[1].t > q[1].c + .01 ? cl((q[0] - q[1].c) / (q[1].t - q[1].c), 0, 1) : 1; return Math.min(f([s, a]), f([e.L - s, b])); };
    const go = []; for (const [g, n] of [[A, e.a], [B, e.b]]) if (g.join !== undefined) go.push(g.join); else if (g.miter) for (const [j] of this.at[n]) if (j !== i) go.push(j); // the road simply goes on into these
    R = all.map(s => {
      const q = this.pt(e, s); let nx = -q.dz, nz = q.dx, h = e.h;
      const near = s <= .001 ? 0 : s >= e.L - .001 ? 1 : -1, v = Math.abs(s - e.s[q.k]) < .011 ? q.k : Math.abs(s - e.s[q.k + 1]) < .011 ? q.k + 1 : 0; // v = the bend this station lies on
      if (near < 0 && v > 0 && v < e.n - 1) { const p = e.pts, b = 3 * v, ux = p[b] - p[b - 3], uz = p[b + 2] - p[b - 1], ul = Math.hypot(ux, uz) || 1, wx = p[b + 3] - p[b], wz = p[b + 5] - p[b + 2], wl = Math.hypot(wx, wz) || 1; let mx = -(uz / ul + wz / wl), mz = ux / ul + wx / wl; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml; const c = Math.max(.5, mx * -uz / ul + mz * ux / ul); nx = mx / c; nz = mz / c; }
      const g = near === 0 ? A : near === 1 ? B : null; if (g?.miter) { const sg = near === 0 ? 1 : -1; nx = g.miter[0] * sg; nz = g.miter[1] * sg; const o = nx * -q.dz + nz * q.dx; if (o < 0) { nx = -nx; nz = -nz; } }
      if (A.miter) { const r = Math.min(30, e.L * .5), f = cl(1 - s / Math.min(r, 6 + Math.abs(A.miter[2] - e.h) * 14), 0, 1); h += (A.miter[2] - e.h) * f * f * (3 - 2 * f); } if (B.miter) { const r = Math.min(30, e.L * .5), f = cl(1 - (e.L - s) / Math.min(r, 6 + Math.abs(B.miter[2] - e.h) * 14), 0, 1); h += (B.miter[2] - e.h) * f * f * (3 - 2 * f); }
      let el = exp(s, lc0, lc1), er = exp(s, rc0, rc1); if (el > .5 && this.covered(q.x - nx * h, q.z - nz * h, q.y, i, go)) el = 0; if (er > .5 && this.covered(q.x + nx * h, q.z + nz * h, q.y, i, go)) er = 0;
      return { s, x: q.x, y: q.y, z: q.z, nx, nz, dx: q.dx, dz: q.dz, h, el, er, on: (A.cut && s <= A.cut + .01) || (B.cut && s >= e.L - B.cut - .01) ? 0 : 1, dead: (A.dead && s < .01) || (B.dead && s > e.L - .01) };
    });
    this.sta.set(i, R); if (this.sta.size > 6000) this.sta.delete(this.sta.keys().next().value); return R;
  }
  /** everything flat stays below 0.035 m, where vehicles and their contact shadows stand */
  lift(rank) { return .018 + rank * .0002; }
  ribbon(B, i, tile, lod) {
    const codes = lod > 1 ? [] : this.codesOf(i); let code = 0;
    const e = this.E[i], T = e.style, R = this.stations(i), lift = this.lift(e.rank) + (T.deck ? .004 : 0), rk = e.rank, F = lod ? null : this.folds(i, R), fl = (T.deck ? 1 : 0) | (e.pri >= 5 ? 2 : 0) | (T.main ? 4 : 0) | (e.pri <= 3 && e.pri >= 2 ? 8 : 0) | (e.aged ? 32 : 0); let prev = null, pq = null, up = 0;
    const push = q => {
      const y = q.y + lift + up * FOLD, on = T.wear * q.on, h = q.h, V = (u, d) => B.v(q.x + q.nx * u, y, q.z + q.nz * u, u, q.s, h, d, T.lay, T.marks, T.tone, rk, on, T.seed, fl, code);
      if (lod > 1) return [V(-h, 1.2), V(h, 1.2)];
      const iw = Math.min(1.5, h * .92), ou = e.town ? 0 : OUT, d0 = e.town ? .3 : -OUT, dl = 3 + (d0 - 3) * q.el, dr = 3 + (d0 - 3) * q.er, il = 3 + (iw - 3) * q.el, ir = 3 + (iw - 3) * q.er; if (q.dead) return [V(-h - ou, d0), V(-h + iw, d0), V(h - iw, d0), V(h + ou, d0)];
      return [V(-h - ou, dl), V(-h + iw, il), V(h - iw, ir), V(h + ou, dr)];
    };
    for (let k = 0; k < R.length; k++) {
      const q = R[k]; if (lod > 1 && k && k < R.length - 1 && q.s - pq.s < 14 && Math.abs(q.dx * pq.dz - q.dz * pq.dx) < .02) continue;
      if (pq) { const mx = (q.x + pq.x) / 2, mz = (q.z + pq.z) / 2; if (Math.floor(mx / TILE) === tile[0] && Math.floor(mz / TILE) === tile[1]) { if (codes.length) { const m = (q.s + pq.s) / 2, c = codes.find(c => m > c[0] && m < c[1])?.[2] ?? 0; if (c !== code) { code = c; prev = null; } } if (F && up !== F[k - 1]) { up = F[k - 1]; prev = null; } const a = prev ?? push(pq), b = push(q); for (let c = 0; c + 1 < a.length; c++) B.quad(a[c], b[c], a[c + 1], b[c + 1]); prev = b; } else prev = null; }
      pq = q;
    }
  }
  corner(B, f, own) {
    const e = f.a.e, T = e.style, end = f.a.end, nx0 = f.a.d, y = f.y + this.lift(e.rank) - .0002, n = [this.N[end ? e.b : e.a][0], this.N[end ? e.b : e.a][2]], fl = (T.deck ? 1 : 0) | (e.pri >= 5 ? 2 : 0) | (e.pri <= 3 && e.pri >= 2 ? 8 : 0) | (e.aged ? 32 : 0);
    const H = own || !f.T ? [0, 0, 0] : [this.along(f.A, f.A.r.t), Math.max(this.along(f.A, f.A.r.c), this.along(f.Z, f.Z.l.c)), this.along(f.Z, f.Z.l.t)].map(v => v - f.y), up = (x, z, h) => own ? own(x, z) - f.y : h, V = (x, z, d, h = 0) => { const rx = x - n[0], rz = z - n[1], a = rx * nx0[0] + rz * nx0[1], b = rx * -nx0[1] + rz * nx0[0]; return B.v(x, y + up(x, z, h), z, end ? -b : b, end ? e.L - a : a, e.h, d, T.lay, 0, T.tone, Math.max(0, e.rank - 1), 0, T.seed, fl); }; // same u,v as the ribbon it belongs to
    const c = V(f.C[0], f.C[1], f.C[2], H[1]), pts = []; if (f.T) pts.push(V(f.T[0][0], f.T[0][1], 0, H[0])); for (let k = 0; k < f.arc.length; k += 2) pts.push(V(f.arc[k], f.arc[k + 1], this.plaza?.(f.arc[k], f.arc[k + 1]) ? 3 : f.town ? .3 : -OUT, H[0] + (H[2] - H[0]) * k / (f.arc.length - 2))); if (f.T) pts.push(V(f.T[1][0], f.T[1][1], 0, H[2])); for (let k = 0; k + 1 < pts.length; k++) B.tri(c, pts[k], pts[k + 1]);
    if (f.town && !f.wedge && f.r > .5 && !this.plaza?.(f.arc[0], f.arc[1])) { let p = null; for (let k = 0; k < f.arc.length; k += 2) { const x = f.arc[k], z = f.arc[k + 1], g = .16 / f.r, s = k * .5, y1 = .029 + (f.y > .001 || own ? f.y : 0) + up(x, z, H[0] + (H[2] - H[0]) * k / (f.arc.length - 2)), a = [B.v(x, y1, z, 0, s, .16, 1, L.EDGE, 0, 128, 50, 255), B.v(x + (f.o[0] - x) * g, y1, z + (f.o[1] - z) * g, .16, s, .16, 1, L.EDGE, 0, 128, 50, 255)]; if (p) B.quad(p[0], a[0], p[1], a[1]); p = a; } } // concrete edge follows the corner
  }
  /** flat rectangle across a road: centre (x,z), direction along the road, a..b metres to the right of the centre, +-l/2 along */
  rect(B, x, y, z, dx, dz, a, b, l, lay, rank, on, seed = 0) { const P = (u, w) => [x - dz * u + dx * w, z + dx * u + dz * w], q = [[a, -l / 2], [a, l / 2], [b, -l / 2], [b, l / 2]].map(([u, w]) => { const p = P(u, w); return B.v(p[0], y, p[1], u, w, (b - a) / 2, 1, lay, 0, 128, rank, on, seed); }); B.quad(q[0], q[1], q[2], q[3]); }
  // ---- what lies on the road ---------------------------------------------------------------------------------------
  details(B, i, tile) {
    const e = this.E[i], T = e.style; if (T.deck || e.pri < 2) return; const y = .036, inT = q => Math.floor(q.x / TILE) === tile[0] && Math.floor(q.z / TILE) === tile[1];
    const colony = e.pri <= 4 && e.pri >= 2, br = breakerOf(e, i); if (br && inT(br)) this.bump(B, br);
    if (colony && e.surface !== 'dirt') {
      for (let k = 0, m = Math.floor(e.L / 38); k < m; k++) { const g = hash(i * 13 + k), s = (k + .25 + .5 * g) * e.L / m, q = this.pt(e, s), u = (hash(i * 7 + k) - .5) * e.h * .7; if (inT(q) && g > .3) this.rect(B, q.x - q.dz * u, y - .006, q.z + q.dx * u, q.dx, q.dz, -.46, .46, .92, L.HOLE, 50, 200, Math.floor(g * 255)); }
    }
  }
  bump(B, q) { const n = 8, U = [-q.h, -q.h + SIDE / 2, -q.h + SIDE, q.h - SIDE, q.h - SIDE / 2, q.h]; let p = null; for (let k = 0; k <= n; k++) { const w = (k / n * 2 - 1) * BREAK_L, x = q.x + q.dx * w, z = q.z + q.dz * w, a = U.map(u => B.v(x - q.dz * u, .0262 + breakerShape(w, u, q.h), z + q.dx * u, u, w, q.h, 1, L.BUMP, 0, 128, 51, 170 + 80 * q.r, Math.floor(q.r * 255))); if (p) for (let c = 0; c + 1 < a.length; c++) B.quad(p[c], a[c], p[c + 1], a[c + 1]); p = a; } }
  wall(e, sd) { return wallAt(sd < 0 ? e.wl : e.wr, e.h, e.pri, e.gap); }
  /** metres from the middle of climbing road i to the edge of a parallel carriageway beside station q, else 1e9 */
  beside2(i, q, sd) { let b = 1e9; const l = this.cells.get(K(Math.floor((q.x + q.nx * (q.h + 1.5) * sd) / CELL), Math.floor((q.z + q.nz * (q.h + 1.5) * sd) / CELL))) ?? []; for (let k = 0; k < l.length; k += 2) { const o = this.E[l[k]], p = o.pts, m = l[k + 1]; if (l[k] === i || o.pri < 5) continue; const dx = p[m + 3] - p[m], dz = p[m + 5] - p[m + 2], L = Math.hypot(dx, dz) || 1, t = ((q.x - p[m]) * dx + (q.z - p[m + 2]) * dz) / L; if (t < -.5 || t > L + .5 || Math.abs(dx * q.dx + dz * q.dz) < L * .95) continue; const D = ((p[m] + dx * t / L - q.x) * q.nx + (p[m + 2] + dz * t / L - q.z) * q.nz) * sd; if (D > q.h) b = Math.min(b, D - o.h); } return b; }
  /** the strip between carriageway and house walls: pavers, concrete or old asphalt in town, packed sand where there are no houses */
  shoulder(B, i, tile, lod = 0) {
    const e = this.E[i], T = e.style; if (T.deck || T.main || e.slip || e.pri < 2 || e.link && e.pri > 6) return; const R = this.stations(i), r = hash((e.osm | 0) * 3 + 1), sr = this.level(i), y = this.lift(sr);
    for (const sd of [-1, 1]) {
      const wall = this.wall(e, sd), o = wall ? wall + .7 : e.h + stripWide(e.pri, e.town), F = lod ? null : this.folds(i, R), lay = !wall && !e.town || e.surface === 'dirt' || e.aged ? L.DIRT : e.pri >= 5 ? (r < .5 ? L.PAVER : r < .8 ? L.CONC : L.OLD) : r < .5 ? L.CONC : r < .75 ? L.PAVER : e.surface === 'asphalt' ? L.OLD : L.DIRT; if (o - e.h < .3) continue; let p = null, k = -1;
      for (const q of R) { k++; if (this.plaza && q.y < 1 && this.plaza(q.x + q.nx * (q.h + 1) * sd, q.z + q.nz * (q.h + 1) * sd)) { p = null; continue; } const O = Math.min(wall ? Math.max(o, q.h + .3) : o + q.h - e.h, e.elev ? this.beside2(i, q, sd) : 1e9); if (O < q.h) { p = null; continue; } const V = (u, d) => B.v(q.x + q.nx * u * sd, q.y + y + up * FOLD, q.z + q.nz * u * sd, u * sd, q.s, e.h, d, lay, 0, 255 - T.tone, sr, 0, (T.seed * 7 + 40) % 256, 16 | 8 | (e.aged ? 32 : 0)), row = () => [V(q.h - .4, 2.8), V(wall ? O - .7 : O - 1.2 > q.h - .4 ? O - 1.2 : q.h - .3, wall ? .55 : 1.2), V(O, wall ? .3 : e.town ? .1 : -OUT)]; let up = F && k ? F[k - 1] : 0; let a = row(); if (p && Math.floor((q.x + p.q.x) / 2 / TILE) === tile[0] && Math.floor((q.z + p.q.z) / 2 / TILE) === tile[1]) { B.quad(p.a[0], a[0], p.a[1], a[1]); B.quad(p.a[1], a[1], p.a[2], a[2]); } if (F && F[k] !== up) { up = F[k]; a = row(); } p = { a, q }; }
    }
  }
  /** a strip beside the road (from b to b + w) would cross itself on the inside of a sharp bend. null: no such bend. Else its pieces [station, from, to], each end a station or the corner [road side, wall side] where two arms meet */
  arms(R, sd, w, b) {
    const line = m => R.map(q => [q.x + q.nx * (b(q) + m) * sd, q.z + q.nz * (b(q) + m) * sd]), A = line(w), n = R.length - 1, back = R.map((q, r) => r < n && (A[r + 1][0] - A[r][0]) * (R[r + 1].x - q.x) + (A[r + 1][1] - A[r][1]) * (R[r + 1].z - q.z) < 0); if (!back.includes(true)) return null;
    const X = (L, j, k) => { const a = L[j], d = L[k], rx = L[j + 1][0] - a[0], rz = L[j + 1][1] - a[1], sx = L[k + 1][0] - d[0], sz = L[k + 1][1] - d[1], D = rx * sz - rz * sx; if (Math.abs(D) < 1e-9) return null; const t = ((d[0] - a[0]) * sz - (d[1] - a[1]) * sx) / D, u = ((d[0] - a[0]) * rz - (d[1] - a[1]) * rx) / D; return [t, u, a[0] + rx * t, a[1] + rz * t]; };
    const I = line(0), foot = (j, x) => { const a = I[j], rx = I[j + 1][0] - a[0], rz = I[j + 1][1] - a[1], t = ((x[0] - a[0]) * rx + (x[1] - a[1]) * rz) / (rx * rx + rz * rz || 1); return [a[0] + rx * t, a[1] + rz * t]; }, out = [];
    for (let j = 0, t0 = 0, from = 0; j < n;) {
      let k = n - 1, h = null; if (!back[j]) for (; k > j + 1; k--) if (!back[k] && R[k].s - R[j + 1].s < 45) { const x = X(A, j, k); if (x && x[0] > t0 && x[0] <= 1 && x[1] >= 0 && x[1] <= 1) { h = x; break; } }
      if (!h) { if (!back[j]) out.push([j, from, j + 1]); from = ++j; t0 = 0; continue; }
      const o = [h[2], h[3]], y = X(I, j, k), near = y && Math.hypot(y[2] - o[0], y[3] - o[1]) < 4 * w, c = m => [near ? [y[2], y[3]] : foot(m, o), o]; out.push([j, from, c(j)]); from = c(k); j = k; t0 = h[1]; // two arms that run almost the same way each end square
    }
    return out;
  }
  /** open drains along lanes with houses: at the foot of the walls, partly covered with slabs; concrete edge strip where the carriageway of a bigger road ends */
  drains(B, i, tile) {
    const e = this.E[i], T = e.style; if (T.deck || T.main || e.slip || e.pri < 2 || e.surface === 'dirt') return; const R = this.stations(i), F = this.folds(i, R), w = .34, y = .029 + this.level(i) * .0002, one = e.w < 2.7 ? (hash((e.osm | 0) + 5) < .5 ? -1 : 1) : 0; if (e.L < 6) return;
    const inT = j => Math.floor((R[j].x + R[j + 1].x) / 2 / TILE) === tile[0] && Math.floor((R[j].z + R[j + 1].z) / 2 / TILE) === tile[1], st = c => typeof c === 'number';
    for (const sd of [-1, 1]) {
      const wall = this.wall(e, sd); if (one && sd !== one || !wall && !e.town) continue; const o0 = wall ? wall - .4 : e.h + (e.pri >= 5 ? 2.2 : .8), b = q => wall ? Math.max(o0, q.h) : o0 + q.h - e.h, S = [[L.DRAIN, w, b]]; if (!wall || wall > e.h + .9) S.push([L.EDGE, .16, q => q.h - .02]);
      const shut = R.map(q => { const u = (b(q) + w / 2) * sd; return (sd < 0 ? q.el : q.er) < .99 || this.covered(q.x + q.nx * u, q.z + q.nz * u, q.y, i); });
      for (const [lay, W, off] of S) {
        const V = (q, up, x, z, o, s) => B.v(x, y + up * FOLD + q.y, z, o, s, W, sd, lay, 0, T.tone, 50, 255, T.seed), at = (q, o) => [q.x + q.nx * (off(q) + o) * sd, q.z + q.nz * (off(q) + o) * sd], row = (q, up) => [0, W].map(o => V(q, up, ...at(q, o), o, q.s)), quad = (a, c) => sd > 0 ? B.quad(a[0], c[0], a[1], c[1]) : B.quad(a[1], c[1], a[0], c[0]), arms = this.arms(R, sd, W, off);
        if (!arms) { let p = null; for (let n = 0; n < R.length; n++) { if (shut[n]) { p = null; continue; } const q = R[n], up = n ? F[n - 1] : 0, a = row(q, up); if (p && inT(n - 1)) quad(p, a); p = (F[n] ?? up) !== up ? row(q, F[n]) : a; } continue; }
        for (const [j, a, c] of arms) {
          if (!inT(j) || [a, c].some(m => st(m) ? shut[m] : this.covered((m[0][0] + m[1][0]) / 2, (m[0][1] + m[1][1]) / 2, R[j].y, i))) continue; const [p, q] = [a, c].map(m => st(m) ? [0, W].map(o => at(R[m], o)) : m), d = k => Math.hypot(q[k][0] - p[k][0], q[k][1] - p[k][1]), s0 = R[j].s, s1 = R[j + 1].s;
          quad([0, 1].map(k => V(R[j], F[j], ...p[k], k * W, st(a) || !st(c) ? s0 : s1 - d(k))), [0, 1].map(k => V(R[j + 1], F[j], ...q[k], k * W, st(c) ? s1 : s0 + d(k))));
        }
      }
    }
  }
  /** surfaces of a tile */
  tile(tx, tz, lod) {
    const l = this.byTile.get(tx + ',' + tz) ?? [], B = new Buf(tx * TILE, tz * TILE), t = [tx, tz], N = new Set();
    for (const i of l) { const e = this.E[i]; if (lod > 1 && e.pri < 2 || e.cls === 'steps' || e.tunnel) continue; const O = lod < 2 ? this.meets(i) : [], k = B.i.length; this.ribbon(B, i, t, lod); if (lod < 2) this.shoulder(B, i, t, lod); if (lod === 0) this.drains(B, i, t); if (O.length) this.fit(B, k, O, (x, z, s) => this.pt(e, s).y); if (lod < 2) { N.add(e.a); N.add(e.b); } if (lod === 0) this.details(B, i, t); }
    for (const n of N) { const p = this.N[n]; if (Math.floor(p[0] / TILE) !== tx || Math.floor(p[2] / TILE) !== tz) continue; for (const f of this.junction(n).fil) { const c = this.climb(n), g = c && f.a && !c.arms.includes(f.a) ? f.a : null, O = g ? this.meets(g.i).filter(o => o.c === c) : []; if (!O.length) { this.corner(B, f); continue; } const k = B.i.length, own = (x, z) => this.along(g, cl((x - p[0]) * g.d[0] + (z - p[2]) * g.d[1], 0, g.e.L)); this.corner(B, f, own); this.fit(B, k, O, own); } }
    this.more?.(B, t, lod); return B;
  }
}
