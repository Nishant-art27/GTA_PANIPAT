// Driving: every vehicle follows its own line through the road graph, keeps its distance to whatever is on that line, books crossings before it
// enters them, and squeezes past slower ones when there is room. No three.js in here, the tests run it in node.
import { TYPES, TID, MIXES, wish, fast } from './types.js';
import { G, AIR, roll, mu } from '../core/physics.js';
import { Path, ST, polyline } from './path.js';
import { density } from './graph.js';
import { GREEN, AMBER, RED } from './signals.js';
const { min, max, abs, sqrt, hypot, atan2, floor } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const A = {}, B = {}, pl = [], X = [], Y = [], Z = [], C = [], empty = u => u.T && !u.path?.at; /* a vehicle nobody drives: the player has left it there */

/** How deep are two vehicles in each other? Boxes with cut corners, as round as the models are: cars 17 cm, two-wheelers 26. (x, z), (fx, fz): place and direction of the one of type T. 0 = not at all */
const cut = T => T.cut ??= T.two ? 0.26 : T.car ? 0.17 : 0.06, K = Math.SQRT1_2;
function depth(x, z, fx, fz, T, u) {
  const U = u.T, dx = u.x - x, dz = u.z - z, c = cut(T), r = cut(U); let best = 1e9;
  const axis = (X, Z) => { const f = abs(fx * X + fz * Z), g = abs(fx * Z - fz * X), h = abs(u.fx * X + u.fz * Z), k = abs(u.fx * Z - u.fz * X), d = T.len / 2 * f + T.hw * g - c * min(f, g) + U.len / 2 * h + U.hw * k - r * min(h, k) - abs(dx * X + dz * Z); if (d < best) best = d; return d > 0; };
  return axis(fx, fz) && axis(-fz, fx) && axis(u.fx, u.fz) && axis(-u.fz, u.fx) && axis((fx - fz) * K, (fz + fx) * K) && axis((fx + fz) * K, (fz - fx) * K) && axis((u.fx - u.fz) * K, (u.fz + u.fx) * K) && axis((u.fx + u.fz) * K, (u.fz - u.fx) * K) ? best : 0;
}

export class Vehicle {
  constructor() { this.path = new Path(); this.cx = new Float64Array(12); this.cz = new Float64Array(12); }
  reset(T, id, rnd) {
    Object.assign(this, { T, id, d: -1, nx: -1, s: 0, idx: 0, v: 0, a: 0, off: 0, offV: 0, offT: 0, x: 0, y: 0, z: 0, fx: 0, fz: -1, heading: 0, pitch: 0, lean: 0, steer: 0, yaw: 0, dive: 0, dist: rnd() * 50, brake: 0, ind: 0, tx: 0, ty: 0, tz: 0, th: 0, tp: 0,
      gap: 1e3, vl: 0, lead: null, latL: 0, latR: 0, vb: 1e3, sb: 0, stuck: 0, age: 0, fade: 0, ends: false, gone: false, honk: 2 + rnd() * 6, planT: rnd() * 0.3, blocked: 0, stopAt: -1, stopT: 0,
      red: false, hold: 0, imp: 0, lim: 1e9, why: '', back: 0, backT: -99, rest: 0, yieldTo: null, towBy: null, towT: -9, crp: 0, boxed: false, bar: null, barT: -9, backEnd: 0, stay: false, ringT: 0, stopD: 1e3, sk: -1, lp: rnd(), tmp: 0, fac: 1, seed: rnd(), k: 0, surf: 'asphalt', grade: 0, pit: 0, pitV: 0, rol: 0, rolV: 0, hev: 0, hevV: 0, kn: 0, shock: 0, slowBy: 1e3, humps: [], out: false, cn: T.rr.length, rad: T.tail + T.hw + (T.tow ? 0 : 0), waitN: -1, passing: 0, wish: null, keep: 0, shut: -9, wide: 0 }); this.tmp = (rnd() + rnd()) / 2; this.fac = 0.84 + 0.36 * this.tmp; // temper: 0 relaxed .. 1 in a hurry
    this.path.clear(); (this.nb ??= []).length = 0; return this;
  }
  get front() { return this.s + this.T.len / 2; }
  get rear() { return this.s - this.T.tail; }
}
export class Sim {
  constructor({ graph, seed = 7, max: cap = 120, radius = 330 }) {
    this.g = graph; this.rnd = rng(seed); this.cap = cap; this.R = radius; this.list = []; this.pool = []; this.dots = []; this.still = []; // still: vehicles nobody drives, that stand in the way (same fields as a Vehicle)
    this.res = new Map(); this.pend = new Map(); this.rain = 0; /* rain or fog 0..1: slower, longer gaps. Wet roads: core/physics.js */ this.crowd = []; this.crowdT = 0; /* where many wait at a crossing */ this.t = 0; this.frame = 0; this.ids = 1; this.night = 0; this.px = this.pz = this.py = 0;
    this.canSee = () => true; this.onHonk = () => {}; this.areaFactor = () => 1; this.flow = null; /* how busy the streets are at this hour, 0..1; null: only day and night count */ this.slots = []; this.slotX = 1e9; this.want = new Float64Array(8); this.have = new Float64Array(8); this.stats = { spawned: 0, unstuck: 0, forced: 0, guard: 0 };
  }
  // ---- lines through the network ----------------------------------------------------------------------------------------------
  /** Cars and lorries drive in the middle of a painted lane, not over the line: the lane nearest to the place lp this driver likes, give or take a hand. Two-wheelers and e-rickshaws go where there is room */
  mid(v, d, e, lp) { const g = this.g; if (v.T.g < 2 || !g.lanes?.paint?.[d >> 1]) return lp; const [l0] = this.lane(v, d, 0), [l1] = this.lane(v, d, 1), x = l1 - l0 > 0.3 ? g.lanes.middle(d >> 1, e.w, l0 + (l1 - l0) * lp, l0, l1) : NaN; return x === x ? clamp((x + (v.seed - 0.5) * 0.24 - l0) / (l1 - l0), 0, 1) : lp; }
  /** sideways position on edge e -> [lat (left +), room left, room right, room right when borrowing] */
  lane(v, d, lp) {
    const g = this.g, i = d >> 1, hw = v.T.hw, hl = d & 1 ? g.sr[i] : g.sl[i], hr = d & 1 ? g.sl[i] : g.sr[i];
    if (g.E[i].oneway) { const a = hl - hw - 0.15, b = hw + 0.15 - hr; if (a < b) return [(hl - hr) / 2, 0, 0, 0]; const lat = b + (a - b) * lp; return [lat, a - lat, lat - b, lat - b]; }
    const dv = g.E[i].div ? max(0.8, g.E[i].div) / 2 + 0.2 : 0, inn = dv + hw + 0.12, out = hl - hw - 0.12, over = max(0, hr - hw - 0.15); if (out <= inn) return [hl / 2, max(0, out - hl / 2), 0, dv ? 0 : hl / 2 + over];
    const lat = inn + (out - inn) * lp; return [lat, out - lat, lat - inn, dv ? lat - inn : lat + over]; // a divider in the middle: keep clear of it and never use the other side
  }
  addEdge(v, d, nx, s0) {
    const g = this.g, e = g.E[d >> 1], T = v.T, prev = v.d; g.tight(d >> 1); const n = polyline(e, d & 1, pl).length / 3, tail = g.tail(d); let m = 0, len = 0, cut = s0 > 0;
    X.length = Y.length = Z.length = C.length = 0;
    for (let k = 0; k < n; k++) { const x = pl[3 * k], y = pl[3 * k + 1], z = pl[3 * k + 2]; if (k) len += hypot(x - pl[3 * k - 3], z - pl[3 * k - 1]); X.push(x); Y.push(y); Z.push(z); C.push(len); m++; }
    const sg = prev >= 0 ? g.sig?.by.get(v.sk >= 0 ? v.sk : prev) ?? null : null; if (len < 3.2 && prev >= 0) { if (sg) v.sk = v.sk >= 0 ? v.sk : prev; return; } v.sk = -1; // too short to matter: the next road connects straight to the one before it
    const tin = prev >= 0 ? g.turn(prev, d) : 0, tout = nx >= 0 ? g.turn(d, nx) : 0, hl = d & 1 ? g.sr[d >> 1] : g.sl[d >> 1], base = this.mid(v, d, e, e.oneway ? v.lp : clamp(T.keep + (v.lp - 0.5) * 0.45, 0, 1));
    const keep = (x, w) => w ? clamp(x, w[0], w[1]) : x, wa = g.lanes?.at(prev, d, T.g), wb = g.lanes?.at(d, nx, T.g); /* clear of dividers and kerbs: lanes.js */
    const tl = T.small ? 0.85 : e.oneway || e.w > 7 ? 0.7 : 0, la = keep(s0 <= 0 && tin < -0.6 ? tl : base, wa), lb = keep(tout < -0.6 ? tl : tout > 0.6 ? 0 : base, wb), // wide vehicles swing out before a left turn into a narrow road
      lin = min(30, len * 0.3), lout = min(48, len * 0.45), knots = len > 36, at = c => !knots ? (c < len / 2 ? la : lb) : c < lin ? la + (base - la) * c / lin : c > len - lout ? base + (lb - base) * (c - len + lout) / lout : base;
    const cutAt = c => { for (let k = 1; k < X.length; k++) if (c < C[k]) { const t = (c - C[k - 1]) / (C[k] - C[k - 1]); if (c - C[k - 1] < 4 || C[k] - c < 4) return; X.splice(k, 0, X[k - 1] + (X[k] - X[k - 1]) * t); Y.splice(k, 0, Y[k - 1] + (Y[k] - Y[k - 1]) * t); Z.splice(k, 0, Z[k - 1] + (Z[k] - Z[k - 1]) * t); C.splice(k, 0, c); return; } };
    if (knots && la !== base) cutAt(lin); if (knots && lb !== base) cutAt(len - lout);
    const hb = g.hump[d >> 1], hs = hb < 0 ? -1 : d & 1 ? e.len - hb : hb; if (hs > s0 + 1) { cutAt(hs - 4); cutAt(hs + 4); g.point(d, hs, A); v.humps.push([A.x, A.z, 9, 9]); if (v.humps.length > 6) v.humps.shift(); }
    if (cut) { cutAt(s0); while (C.length > 2 && C[1] <= s0 + 0.01) { X.shift(); Y.shift(); Z.shift(); C.shift(); } }
    const speed = wish(T, e) * fast(T, e) * v.fac * (e.surface === 'dirt' ? 0.7 : 1), J = !cut && prev >= 0 && (sg || g.isJunction(tail));
    for (let k = 0; k + 1 < X.length; k++) {
      const dx = X[k + 1] - X[k], dz = Z[k + 1] - Z[k], l = hypot(dx, dz); if (l < 1e-3) continue; const nxx = dz / l, nz = -dx / l, a = this.lane(v, d, at(C[k])), b = this.lane(v, d, at(C[k + 1]));
      v.path.line(X[k] + nxx * a[0], Y[k], Z[k] + nz * a[0], X[k + 1] + nxx * b[0], Y[k + 1], Z[k + 1] + nz * b[0], { v: hs > s0 + 1 && C[k + 1] > hs - 4.5 && C[k] < hs + 3 ? min(speed, (T.two ? 4.6 : 3.4) + 1.6 * v.tmp) : speed, L: min(a[1], b[1]), R: min(a[2], b[2]), W: T.slow && !e.oneway ? min(a[2], b[2]) + 0.4 : min(a[3], b[3]), d, rad: T.r, side: T.side, hw: T.hw, le: hl - (a[0] + b[0]) / 2, ri: (a[0] + b[0]) / 2 + (e.oneway ? (d & 1 ? g.sl[d >> 1] : g.sr[d >> 1]) : 0.7), node: k === 0 && J ? tail : -1, sg, in: J ? (sg ? sg.stop : min(g.reach(prev, tail) + (g.sig?.stops.get(prev) ?? 0), g.E[prev >> 1].len * 0.6)) : 0, out: J ? min(g.reach(d, tail), len * 0.6) : 0, from: prev, to: d });
    }
  }
  extend(v) { const d = v.nx; if (d < 0) { v.path.finish(); v.ends = true; return false; } const nx = this.g.next(d, v.T.g, this.rnd, v.T.slow, this.g.E[d >> 1].len < 3.2 ? v.d : -1, v.d); this.addEdge(v, d, nx, 0); v.path.flush(); v.d = d; v.nx = nx; return true; }
  need(v, s) { let k = 0; while (v.path.end < s && !v.ends && k++ < 40) this.extend(v); }
  // ---- crossings ---------------------------------------------------------------------------------------------------------------
  /** Would v (crossing c) and u (crossing k) touch inside the junction? Only the part u still has to clear counts. When u drives and will be gone before v gets there, they do not */
  clash(v, c, u, k) {
    if (c.from === k.from) return false; const vo = (v.off + v.offT) / 2, uo = (u.off + u.offT) / 2, w = v.T.hw + u.T.hw + 0.35 + (abs(v.off - v.offT) + abs(u.off - u.offT)) / 2, w2 = w * w, P = v.path, Q = u.path, more = c.to >= 0 && c.to === k.to ? 9 : 0, s1 = min(P.end, c.out + more), t0 = max(k.in, u.rear - 0.3), t1 = min(Q.end, k.out + more); if (t0 >= t1) return false;
    let i = P.seek(c.in, v.idx), n = 0; for (let t = t0, j = Q.seek(t0, u.idx); ; t += 1.3) { const e = t >= t1; Q.at(e ? t1 : t, j, uo, B); j = B.j; SX[n] = B.x; SZ[n++] = B.z; if (e || n > 38) break; }
    const soon = k.ok && u.v > 2 && u.a > -0.8 && !more; let first = -1, last = -1; // first: where v would touch his way; last: the last place of u's way that v would touch
    for (let s = c.in; ; s += 1.3) { const e = s >= s1; P.at(e ? s1 : s, i, vo, A); i = A.j; for (let q = 0; q < n; q++) { const dx = SX[q] - A.x, dz = SZ[q] - A.z; if (dx * dx + dz * dz < w2) { if (!soon) return true; if (first < 0) first = s; if (q > last) last = q; } } if (e) break; }
    if (first < 0) return false; const d = max(0, first - v.front - 0.6), a = v.T.a * 1.15, me = (sqrt(v.v * v.v + 2 * a * d) - v.v) / a, he = (min(t1, t0 + last * 1.3 + 0.7) - u.rear) / u.v; return he + 0.35 > me;
  }
  /** Is there going to be room up to position need on my line? false = no, the queue in front will end before that. this.byRed = a red light is the reason */
  clear(v, need) {
    let u = v.lead, at = v.front + v.gap, own = 0, n = 0; this.byRed = false; if (!u || !u.T) return true;
    for (; u && u.T && n < 14; n++) {
      if (u.v < 0.6) { this.byRed = u.hold > 0; return at - own > need; } const L = u.T.len / 2 + u.T.tail; if (u.red && u.stopD < 40) { this.byRed = true; return at + u.stopD - own > need; }
      own += L + u.T.s0; at += L + u.gap; if (u.gap > 30 || at - own > need + 45) break; u = u.lead; if (u === v) break;
    } return true;
  }
  /** At a signal that has turned green: is somebody still waiting inside the junction whose way crosses mine? He goes first */
  leftover(v, i) {
    const cr = v.path.cross, J = cr[i].sg.j; for (let q = i; q < cr.length; q++) { const c = cr[q]; if (!J.nodes.includes(c.node)) break; for (const o of this.pend.get(c.node) ?? []) if (o.v !== v && !o.c.sg && !o.c.full && this.t - o.c.since > 1 && this.t - o.c.since < 25 && this.clash(v, c, o.v, o.c)) return o.v; } return null;
  }
  /** Does somebody who stands still have a part of his vehicle on my line through crossing c? */
  inWay(v, c, to) {
    const P = v.path, s1 = min(P.end, to), T = v.T; for (const u of v.nb) {
      if (u === v || u.out || !u.path || u.v > 0.4 || u === v.lead || abs(u.y - v.y) > 2.5) continue; const dx = u.x - v.x, dz = u.z - v.z, R = s1 - v.s + u.rad; if (dx * dx + dz * dz > R * R) continue; if (!u.path.cross.some(k => k.node === c.node && u.front > k.in - 6)) continue;
      let j = P.seek(c.in, v.idx); for (let s = c.in + 0.5; s < s1; s += 1.2) { P.at(s, j, (v.off + v.offT) / 2, A); j = A.j; for (let k = 0; k < u.cn; k++) { const r = T.hw + u.T.rr[k] + 0.1, ex = u.cx[k] - A.x, ez = u.cz[k] - A.z; if (ex * ex + ez * ez < r * r) return u; } }
    } return null;
  }
  /** Is c only the mouth of a small lane beside the bigger road I am on? */
  mouth(c) {
    if (c.small !== undefined) return c.small; const g = this.g, n = c.node, r = g.rank; if (c.to < 0 || r[c.from >> 1] < 3 || r[c.to >> 1] < 3 || abs(c.turn) > 0.7) return c.small = false;
    for (let k = g.at[n]; k < g.at[n + 1]; k++) { const i = g.leave[k] >> 1; if (i !== c.from >> 1 && i !== c.to >> 1 && r[i] > 1) return c.small = false; } return c.small = true;
  }
  /** For whom does u stand? The one close in front of him, the one he has backed up for, or the one he gives way to at a crossing */
  waits(u, v) { if (u.v > 0.5 || !u.path || u.back > 0) return null; if (u.towBy && !u.towBy.out && this.t - u.towT < 0.4) return u.towBy; const l = u.lead; return l && l.T && (l === v || u.gap < 6) ? l : u.rest > this.t ? u.yieldTo : u.bar && !u.bar.out && this.t - u.barT < 0.6 ? u.bar : null; }
  /** Does u stand because of v, directly or through others (in a queue, or giving way)? Then v must not wait for u, or nobody ever moves */
  behind(u, v) { for (let n = 0; u && n < 16; n++) { u = this.waits(u, v); if (u === v) return true; } return false; }
  book(v, i) {
    const cr = v.path.cross, T = v.T, long = T.len / 2 + T.tail; let k = i; this.need(v, cr[i].out + long + 2);
    while (k + 1 < cr.length && cr[k + 1].in - cr[k].out < long + 1.2) { k++; this.need(v, cr[k].out + long + 2); } // no room to wait between two crossings: book them together
    const front = v.front, c0 = cr[i], can = v.v < 1 || c0.in - front > v.v * v.v / (2 * T.b * 1.25) + 0.3; let wide = true; for (let q = i; q <= k; q++) if (!cr[q].sg && !this.mouth(cr[q])) wide = false; // can: can I still stop at the line? wide: only mouths of small lanes, a queue may stand there
    const mine = v.lead && v.lead.yieldTo === v && v.lead.rest > this.t; // he has gone back for me: my way is as free as it gets
    if (mine); else if (v.lead && v.lead.T) { // somebody in front of me is still waiting at this line, or my way out is full
      const at = front + v.gap; if (at < c0.in && !v.lead.path.cross.some(c => c.ok && c.node === c0.node)) return false;
      if (v.vl < 1 && at < cr[k].out - 1 && can && !wide && v.lead.stuck < 4) { this.#for(v, v.lead, 'one inside'); this.#wait(v, c0, cr[k]); return false; } // he is about to clear the crossing: I keep my turn
      if (v.vl < 1 && at < cr[k].out + long + 0.8 && can && !wide) { this.#full(v, c0, cr[k]); v.boxed = v.lead.hold > 0; this.#for(v, v.lead, 'queue behind'); return false; }
    } else if (v.lead && v.vl < 0.6 && front + v.gap < cr[k].out + long + 0.5 && can) return false;
    if (can && !wide && !mine) {
      if (!this.clear(v, cr[k].out + long + 0.8)) { this.#full(v, c0, cr[k]); v.boxed = this.byRed; this.#for(v, v.lead, 'no room behind'); return false; }
      for (let q = i + 1; q <= k; q++) if (cr[q].sg && this.g.sig.light(cr[q].sg, this.t) !== GREEN) { c0.since ??= this.t; c0.full = true; v.boxed = true; v.why = 'red behind'; return false; } // no room to stop between here and a red light
      const w = this.t - (c0.since ?? this.t) < 9 ? this.inWay(v, c0, cr[k].out) : null; if (w) { this.#wait(v, c0, cr[k]); c0.full = cr[k].full = w.stuck > 4; c0.exit = cr[k].exit = -9; this.#for(v, w, 'in my way'); return false; }
    }
    if (can && c0.sg) { const o = this.leftover(v, i); if (o) { this.#for(v, o, 'let them out'); return false; } }
    for (let q = i; q <= k; q++) {
      const c = cr[q]; for (const o of this.res.get(c.node) ?? []) if (o.v !== v && this.clash(v, c, o.v, o.c) && !this.behind(o.v, v)) { this.#for(v, o.v, 'taken'); this.#wait(v, c0, c); return false; }
      if (can) for (const o of this.pend.get(c.node) ?? []) if (this.older(v, c0, c, o)) { this.#for(v, o.v, 'others first'); this.#wait(v, c0, c); return false; }
    }
    for (let q = i; q <= k; q++) this.#grant(v, cr[q]); return true;
  }
  /** Does v let o go first at crossing c, because he has waited there longer? Not if o could not go anyway, since the one he waits for stands as well */
  older(v, c0, c, o) {
    const w = this.t - o.c.since, b = o.v.bar; if (o.v === v || w < 3.5 || o.c.since >= (c0.since ?? this.t)) return false; if (o.c.full) return o.c.exit === c.to && w > FAIR && !this.behind(o.v, v);
    return !(b && this.t - o.v.barT < 0.6 && b.v < 0.3 && b.stuck > 2) && this.clash(v, c, o.v, o.c) && !this.behind(o.v, v);
  }
  /** v gives way to u, and why */
  #for(v, u, why) { v.bar = u; v.barT = this.t; v.why = why; }
  #grant(v, c) { v.bar = null; if (c.ok) return; c.ok = true; (this.res.get(c.node) ?? this.res.set(c.node, []).get(c.node)).push({ v, c }); this.#unpend(v, c); }
  /** v waits at c0, because of what goes on at c (the same or a later crossing it has to take in one go). Those who want to go there can see it */
  #wait(v, c0, c) { c0.since ??= this.t; c0.full = false; this.#pend(v, c0); if (c !== c0) { c.since = c0.since; c.full = false; this.#pend(v, c); } }
  /** v waits at c0 until there is room in the road behind c. Whoever wants to go into the same road and came later must not take the gap away from it */
  #full(v, c0, c) { c0.since ??= this.t; c0.full = true; c0.exit = c.to; this.#pend(v, c0); if (c !== c0) { c.since = c0.since; c.full = true; c.exit = c.to; this.#pend(v, c); } }
  #pend(v, c) { if (c.p) return; c.p = true; (this.pend.get(c.node) ?? this.pend.set(c.node, []).get(c.node)).push({ v, c }); }
  #unpend(v, c) { if (!c.p) return; c.p = false; const a = this.pend.get(c.node), i = a.findIndex(o => o.c === c); if (i >= 0) a.splice(i, 1); if (!a.length) this.pend.delete(c.node); }
  #free(v, c) { this.#unpend(v, c); if (!c.ok) return; c.ok = false; const a = this.res.get(c.node); if (!a) return; const i = a.findIndex(o => o.c === c); if (i >= 0) a.splice(i, 1); if (!a.length) this.res.delete(c.node); }
  /** -> distance to the line where v has to wait, or a big number */
  crossings(v) {
    const cr = v.path.cross, T = v.T, front = v.front, rear = v.rear; while (cr.length && rear > cr[0].out) this.#free(v, cr.shift());
    const dec = v.v * v.v / (2 * T.b * 0.8) + 3 + v.v * 0.6; v.ind = 0; v.red = false; v.stopD = 1e3;
    for (let i = 0; i < cr.length; i++) {
      const c = cr[i], d = c.in - front; if (d < 28 && abs(c.turn) > 0.5 && !v.ind) v.ind = c.turn > 0 ? 1 : -1;
      if (c.sg && d > -0.6 && d < dec + 30) { // a signal, and I am not over its line yet: red, or amber while I can still stop, takes back what I have booked
        const l = this.g.sig.light(c.sg, this.t); if (l === RED || (l === AMBER && d > v.v * v.v / (2 * T.b * 1.15))) { for (let q = i; q < cr.length; q++) this.#free(v, cr[q]); c.since = undefined; v.red = true; v.stopD = max(0, d); return v.stopD; }
      }
      if (c.ok) { v.boxed = false; if (v.v > 0.3 || d < 0.3) c.idle = 0; else if ((c.idle ||= this.t) < this.t - 1.5 && v.lead && v.gap < d + 1) { this.#free(v, c); c.idle = 0; c.t = this.t + 0.4; } continue; } if (d > dec) break;
      if (d < -0.6) { this.#grant(v, c); this.stats.forced++; continue; }
      if (this.t >= c.t) { c.t = this.t + 0.1 + this.rnd() * 0.06; v.why = ''; v.boxed = false; if (this.book(v, i)) continue; }
      return max(0, d);
    }
    return 1e3;
  }
  // ---- looking ahead --------------------------------------------------------------------------------------------------------------
  /** What is the first thing on my line within D metres? Sets v.gap, v.vl (its speed along my line), v.lead and how far sideways it reaches. */
  scan(v) {
    const T = v.T, P = v.path, a = P.a, front = v.front, cr = P.cross; let D = max(7 + v.v * 1.8 + v.v * v.v / (2 * T.b * 0.8), (v.keep || 0) + 4), next = null; for (const c of cr) if (!c.ok) { next = c; break; } if (next && next.in - front < D) D = max(D, min(60, next.out + T.len / 2 + T.tail + 2 - front));
    const lo = min(v.off, v.offT) - T.hw, hi = max(v.off, v.offT) + T.hw, j0 = P.seek(front - 0.3, v.idx), n = P.n - 1, reach = D + T.len / 2; let best = D, lead = null, vl = 0, lat = 0, rr = 0;
    const look = (x, z, r, m) => {
      for (let j = j0; j < n; j++) {
        const p = j * ST, q = p + ST, s0 = a[p + 3]; if (s0 > front + best + r) return -1; const l = a[q + 3] - s0; if (l <= 0) continue; const ux = (a[q] - a[p]) / l, uz = (a[q + 2] - a[p + 2]) / l;
        const w = (x - a[p]) * ux + (z - a[p + 2]) * uz, t = w < 0 ? 0 : w > l ? l : w, al = w - t; if (al > 0.4 || al < -r - 0.3 || s0 + t + al < front - 0.05) continue; const px = x - a[p] - ux * t, pz = z - a[p + 2] - uz * t, lt = px * uz - pz * ux, c = s0 + t + al - r - front, mm = c > 0 ? m : -0.03;
        if (lt > lo - r - mm && lt < hi + r + mm) { if (c < best) { best = c; LX = ux; LZ = uz; lat = lt; rr = r; return j; } return -1; }
      }
      return -1;
    };
    for (const u of v.nb) {
      if (u === v || u.out) continue; const dx = u.x - v.x, dz = u.z - v.z, R = reach + u.rad; if (dx * dx + dz * dz > R * R || abs(u.y - v.y) > 3.2 + 0.09 * abs(dx + dz) || dx * v.fx + dz * v.fz < -u.rad) continue; let hit = false;
      for (let k = 0; k < u.cn; k++) if (look(u.cx[k], u.cz[k], u.T.rr[k], 0.24) >= 0) hit = true;
      if (hit) { lead = u; vl = u.v * (u.fx * LX + u.fz * LZ); }
    }
    // somebody beside me, a little ahead, whose line runs into mine: he goes first (like a zip)
    for (const u of v.nb) {
      if (u === v || u.out || !u.path?.at || u === lead) continue; const dx = u.x - v.x, dz = u.z - v.z, al = dx * v.fx + dz * v.fz, si = abs(dz * v.fx - dx * v.fz), L = u.T.len / 2, uw = u.T.tow ? u.T.tow.w / 2 : u.T.hw;
      if (!T.two && u.shut > this.t && 2 * T.hw + 0.3 > u.wide && si < 6 && u.fx * v.fx + u.fz * v.fz > 0.8 && abs(u.y - v.y) < 2.5) { const c = al - T.len / 2 - u.T.tail; if (c > 0.2 && c < best) { best = c; lead = u; vl = u.v; lat = v.off + dx * v.fz - dz * v.fx; rr = uw; continue; } } // he does not get past a vehicle nobody drives, and neither would I: I stop behind him, not beside him (plan)
      if (u.wish != null && si < 8 && al > -T.len && al < T.len / 2 + u.T.tail + 8 + v.v * 2.2 && abs(u.y - v.y) < 2.5 && u.fx * v.fx + u.fz * v.fz > 0.5) { // he waits to get into my lane (see plan): who can still stop at leisure and leaves him enough space ahead treats him as if he were in it already
        const all = L + u.T.tail; if (al - T.len / 2 - u.T.tail > v.v * v.v / (1.1 * T.b) - (v.v < 1 ? 1.5 : 0) && u.gap > all - (al + L - T.len / 2) + 0.5) { let hit = false; for (let q = 0.4; q < all; q += 1.3) { u.path.at(u.s + L - q, u.idx, u.wish, B); if (look(B.x, B.z, uw, 0.1) >= 0) hit = true; } if (hit) { lead = u; vl = u.v; continue; } } }
      if (al > T.len / 2 + u.T.tail + 1 || si > T.hw + uw + 1.5 + (u.T.tow ? 1.5 : 0) || al < -u.T.tail || abs(u.y - v.y) > 2.5 || u.fx * v.fx + u.fz * v.fz < 0.5) continue;
      const more = al + L - T.len / 2; if (more < 0 || (more < 0.05 && u.id > v.id)) continue; const w = T.hw + uw + 0.12, Q = u.path, len = L + u.T.tail;
      for (let k = 0.6; k < min(best, 4.2); k += 0.9) { P.at(front + k, v.idx, v.off, A); let hit = false; for (let q = 0; q <= len && !hit; q += 1.1) { Q.at(u.s + L + k - q, u.idx, u.off, B); const ex = B.x - A.x, ez = B.z - A.z; hit = ex * ex + ez * ez < w * w; } if (hit) { best = max(0.05, k - 0.5); lead = u; vl = u.v; rr = uw; lat = si; break; } }
    }
    v.slowBy = 1e3; for (const u of this.dots) { const dx = u.x - v.x, dz = u.z - v.z; if (dx * dx + dz * dz > (reach + 1) * (reach + 1) || abs(u.y - v.y) > 2.4 + 0.09 * abs(dx + dz)) continue; const al = dx * v.fx + dz * v.fz; if (al < -1) continue; if (look(u.x, u.z, u.r, u.m ?? 0.2) >= 0) { lead = u; vl = u.vx * LX + u.vz * LZ; } else if (!u.player && al < 6 + v.v * 1.6) { const side = abs(dx * v.fz - dz * v.fx) - T.hw - u.r; if (side < 0.9) v.slowBy = min(v.slowBy, 4.2 + 5.5 * max(0, side)); } } // people and cows beside the lane: pass them slowly
    v.gap = lead ? best : 1e3; v.lead = lead; v.vl = vl; v.latC = lat; v.latW = rr;
    // slowest point that is coming up
    let vb = 1e3, sb = front; const need = 2 * T.b * 0.62; let e = 1e9; for (let j = P.seek(v.s, v.idx); j <= n; j++) { const p = j * ST, s = a[p + 3]; if (s > front + D + 12) break; const w = a[p + 6], r = w * w + need * max(0, s - v.s); if (r < e) { e = r; vb = w; sb = s; } } v.vb = vb; v.sb = sb;
  }
  /** Is there space for v at sideways position off? */
  room(v, off, borrow) {
    const T = v.T, P = v.path, a = P.a, lo = min(off, v.off) - T.hw - 0.2, hi = max(off, v.off) + T.hw + 0.2, l2 = off - T.hw - 0.2, h2 = off + T.hw + 0.2, j0 = P.seek(v.s - 22, v.idx), far = borrow || 14 + v.v * 2.2, n = P.n - 1; let ok = true;
    const test = (x, z, r, vx, vz) => {
      let bd = 1e9, bs = 0, bl = 0, ux = 0, uz = 0;
      for (let j = j0; j < n; j++) { const p = j * ST, q = p + ST, s0 = a[p + 3]; if (s0 > v.s + far + 6) break; const l = a[q + 3] - s0; if (l <= 0) continue; const hx = (a[q] - a[p]) / l, hz = (a[q + 2] - a[p + 2]) / l, w = (x - a[p]) * hx + (z - a[p + 2]) * hz, t = clamp(w, j === j0 ? -30 : 0, l), px = x - a[p] - hx * t, pz = z - a[p + 2] - hz * t, d = px * px + pz * pz; if (d < bd) { bd = d; bs = s0 + t; bl = px * hz - pz * hx; ux = hx; uz = hz; } }
      const u = vx * ux + vz * uz, f = bs - r - v.s - T.len / 2, b = v.s - T.tail - bs - r;
      if (f > 0.3) { if (bl + r > l2 && bl - r < h2) { if (u < -0.5) { if (f < (borrow || 0) + 4) ok = false; } else if (f < 3 + max(0, v.v + 1 - u) * 1.6) ok = false; } }
      else if (b > 0.3) { if (bl + r > l2 && bl - r < h2 && b < 0.8 + max(0, u - v.v) * 1.9) ok = false; }
      else if (bl + r > lo && bl - r < hi) ok = false;
    };
    for (let q = 0, m = this.list.length; q < m + this.still.length; q++) { const u = q < m ? this.list[q] : this.still[q - m]; if (u === v) continue; const dx = u.x - v.x, dz = u.z - v.z, R = far + u.rad + 6; if (dx * dx + dz * dz > R * R || abs(u.y - v.y) > 3.2) continue; const sh = u.offT - u.off; for (let k = 0; k < u.cn && ok; k++) { test(u.cx[k], u.cz[k], u.T.rr[k], u.v * u.fx, u.v * u.fz); if (ok && abs(sh) > 0.15) test(u.cx[k] + u.fz * sh, u.cz[k] - u.fx * sh, u.T.rr[k], u.v * u.fx, u.v * u.fz); } if (!ok) return false; }
    for (const u of this.dots) { const dx = u.x - v.x, dz = u.z - v.z; if (dx * dx + dz * dz > (far + 4) * (far + 4) || abs(u.y - v.y) > 2.4) continue; test(u.x, u.z, u.r + 0.1, u.vx, u.vz); if (!ok) return false; }
    return true;
  }
  /** Cars and lorries overtake in the middle of the next painted lane, not on the line between two: o metres left (+) of the own line -> the middle of the lane there, NaN = there is none.
   *  Round something that nobody will move, and for who has stood for a while, any place will do */
  beside(v, o, u) { const T = v.T, g = this.g; if (T.g < 2 || abs(o) < 0.6 || v.stuck > 5 || empty(u) || !u.T) return o; const a = v.path.a, j = v.path.seek(v.front, v.idx) * ST, d = a[j + 10] | 0, e = g.E[d >> 1]; if (!e?.oneway || !g.lanes?.paint?.[d >> 1]) return o; const [l0] = this.lane(v, d, 0), [l1] = this.lane(v, d, 1), at = l1 - a[j + 7]; return g.lanes.middle(d >> 1, e.w, at + o, l0, l1, Math.sign(o)) - at; }
  /** Decide which side to pass on, or to come back to the own line. */
  plan(v) {
    const T = v.T, P = v.path, a = P.a, front = v.front, look = front + max(6, v.v * 1.7 + 3); v.wish = null; v.keep = 0; let L = 1e9, R = 1e9, W = 1e9, sl = 1e9;
    for (let j = P.seek(v.s - T.len / 2, v.idx); j < P.n; j++) { const p = j * ST, s = a[p + 3]; if (s > look) break; L = min(L, a[p + 7]); R = min(R, a[p + 8]); W = min(W, a[p + 9]); if (sl > 1e8 && (v.off > a[p + 7] + 0.12 || v.off < -a[p + 9] - 0.12)) sl = s; }
    v.lim = sl; let next = 1e9; for (const c of P.cross) if (c.out > v.rear) { next = c.in - front; break; }
    let t = v.offT; const top = a[P.seek(front, v.idx) * ST + 6] || 5, file = !T.two && v.lead?.shut > this.t && 2 * T.hw + 0.3 > v.lead.wide, slow = !file && v.lead && v.vl < top * 0.8 && v.gap < (empty(v.lead) ? 10 : 5) + v.v * 2.3 && v.gap > -0.5; let done = false; v.blocked = slow && v.v < top * 0.6 ? v.blocked + 0.25 : 0;
    if (file) { // the one in front of me does not get past a vehicle nobody drives, and neither would I: behind him, on his line
      const u = v.lead, l = this.#lat(v, u.x, u.z); v.shut = u.shut; v.wide = u.wide; done = true; if (l !== null) { const o = clamp(l, -R, L); if (v.gap > abs(o - v.off) * 1.2 && this.room(v, o, 0)) t = o; } }
    const queue = v.red || v.lead?.hold > 0; if (slow && next > (T.two && queue ? 2.2 : 6 + v.v * 0.8) && !(T.tow && (queue || v.vl > 1))) {
      const cl = 0.3 + 0.016 * v.v + (v.lead.T ? 0 : 0.1), u = v.lead; let hiL = v.latC + v.latW, loL = v.latC - v.latW; if (u.T) for (let k = 0; k < u.cn; k++) { const l = this.#lat(v, u.cx[k], u.cz[k]); if (l !== null) { hiL = max(hiL, l + u.T.rr[k]); loL = min(loL, l - u.T.rr[k]); } }
      const right = this.beside(v, loL - T.hw - cl, u), left = this.beside(v, hiL + T.hw + cl, u), line = u.T && u.v < 2 && u.lead?.T && u.gap < T.len + 4, /* he stands in a queue himself: whoever drives past on the wrong side meets the others nose to nose */ close = o => v.gap > abs(o - v.off) * (T.g === 3 ? 4.6 : empty(u) ? (v.v > 3 ? 1 + v.v * 0.55 : T.two ? 1.5 : 2.1) : v.v < 3 ? 1.35 : 1.9); // enough distance left to swing out?
      const tr = (o, bor) => { if (done || !close(o) || !this.room(v, o, bor)) return; t = o; done = true; v.passing = 1; };
      if (right >= -R) tr(right, 0); if (!done && left <= L && (T.two || T.slow || this.rnd() < 0.5)) tr(left, 0);
      if (!done && !queue && !line && right >= -W && !(u.T && u.T.g === 3 && T.g === 3)) { let row = v.gap + (u.T ? u.T.len / 2 + u.T.tail : 1); for (let q = u, n = 0; q.lead?.T && q.gap < T.len + 3 + q.v && n < 9; q = q.lead, n++) row += max(0, q.gap) + q.lead.T.len / 2 + q.lead.T.tail; /* the whole row in front of him, up to a gap to get in again */ const dv = max(1.5, min(top, v.v + T.a * 2) - v.vl), time = (row + T.len + 3) / dv, far = min(130, 8 + time * (v.v + 9)); if (time < 8 && next > time * max(v.v, 3) * 0.8) tr(right, far); }
      if (empty(u)) { // nobody will drive this one away. Wait far enough behind it to be able to swing out on the easier side; who stands too close goes back a little, and those behind him with him
        const a = right >= -R ? abs(right - v.off) : 1e9, b = left <= L ? abs(left - v.off) : 1e9, own = min(a, b) < 1e8, o = own ? (a <= b ? right : left) : right >= -W ? right : null; if (done) v.wish = t; else if (o === null) { if (!T.two) { /* a car does not fit past here: it stands right behind the obstacle, so that two-wheelers get past on both sides */ const m = clamp((hiL + loL) / 2, -R, L); done = true; v.keep = 2.5; v.shut = this.t + 4; v.wide = max(L + T.hw - hiL, R + T.hw + loL); if (abs(m - v.off) > 0.1 && v.gap > abs(m - v.off) * 1.3 && this.room(v, m, 0)) t = m; } } else {
          v.keep = abs(o - v.off) * (T.g === 3 ? 4.6 : T.two ? 1.5 : 2.1) + 0.9; if (own && v.stuck > 1.5) v.wish = o; const back = min(9, v.keep - v.gap); if (back > 0.3 && v.v < 0.1 && v.stuck > 1.5 && this.t > v.ringT && !(v.back > 0)) { v.ringT = this.t + 4; const all = this.backs(v, back, new Map()); if (all && all.size < 6) for (const [q, d] of all) { q.stay = true; q.back = d; q.yieldTo = null; q.backEnd = this.t + 3 + d * 2.2; } } } }
    }
    if (!done && t !== 0 && (!slow || v.off * t <= 0 || next < 12)) { if (abs(v.off) < 0.02 && abs(t) < 0.02) t = 0; else if (this.room(v, 0, 0)) { t = 0; v.passing = 0; } }
    if (!done && t < -R - 0.4 && v.v < 5) v.wish = 0; /* he has overtaken and is still on the other side of the road: let him in */ if (!done) t = clamp(t, -max(R, t < -R - 0.1 && this.room(v, t, 0) ? W : R), L); v.offT = t;
  }
  #lat(v, x, z) { const P = v.path, a = P.a; let b = 9, r = null; for (let j = P.seek(v.s, v.idx); j < P.n - 1; j++) { const p = j * ST, q = p + ST, s0 = a[p + 3]; if (s0 > v.front + v.gap + 14) break; const l = a[q + 3] - s0; if (l <= 0) continue; const hx = (a[q] - a[p]) / l, hz = (a[q + 2] - a[p + 2]) / l, w = clamp((x - a[p]) * hx + (z - a[p + 2]) * hz, 0, l), px = x - a[p] - hx * w, pz = z - a[p + 2] - hz * w, d = hypot(px, pz); if (d < b) { b = d; r = px * hz - pz * hx; } } return r; }
  // ---- one step -------------------------------------------------------------------------------------------------------------------
  update(dt) {
    this.t += dt; this.frame++; const L = this.list;
    for (let i = 0; i < L.length; i++) { const v = L[i]; if ((this.frame + v.id) % 12 === 0 || v.age === 0) this.around(v); if ((this.frame + v.id) % 3 === 0 || v.age === 0) { this.need(v, v.front + 45 + v.v * 5); this.scan(v); } else if (v.lead) v.gap -= (v.v - v.vl) * dt; v.planT -= dt; if (v.planT <= 0) { v.planT = 0.22 + this.rnd() * 0.08; this.plan(v); } }
    for (let i = 0; i < L.length; i++) this.drive(L[i], dt);
    this.populate(dt);
  }
  /** who is close enough to matter during the next fifth of a second */
  around(v) { const n = v.nb, T = v.T, R = 34 + v.v * 2 + v.v * v.v / (1.6 * T.b) + T.len; let k = 0; for (const u of this.list) { if (u === v) continue; const dx = u.x - v.x, dz = u.z - v.z, r = R + u.rad; if (dx * dx + dz * dz < r * r && dx * v.fx + dz * v.fz > -16 - u.rad) n[k++] = u; } for (const u of this.still) if (hypot(u.x - v.x, u.z - v.z) < R + u.rad) n[k++] = u; n.length = k; }
  drive(v, dt) {
    if (v.back > 0 && this.reverse(v, dt)) return; if (v.stuck > (this.t - v.towT < 0.4 ? 1.2 : 2.5) && !v.hold && (this.frame + v.id) % 20 === 0) this.tangle(v);
    const T = v.T, wait = this.crossings(v), front = v.front, rain = this.rain, vmax = (1 - 0.22 * rain) * max(0.8, min(v.vb < 900 ? sqrt(v.vb * v.vb + 2 * T.b * 0.62 * max(0, v.sb - v.s)) : 8, max(v.slowBy, 3))), pow = T.a * (0.72 + 0.36 * v.tmp); v.age += dt; v.fade = min(1, v.fade + dt * 1.6);
    let acc = pow * (1 - (v.v / vmax) ** 4); if (v.v > vmax) acc = max(-T.b, -(v.v - vmax) * 1.6);
    const follow = (gap, vl, s0) => { const st = s0 + max(0, v.v * T.head * (1.35 - 0.6 * v.tmp + 0.5 * rain) + v.v * (v.v - vl) / (2 * sqrt(pow * T.b))), q = st / max(0.15, gap); acc = min(acc, pow * (1 - (v.v / vmax) ** 4 - q * q)); };
    if (v.lead) follow(v.gap, v.vl, empty(v.lead) ? (abs(v.offT - v.off) > 0.06 ? 0.3 : max(T.s0, v.keep || 0)) : T.s0 + (v.vl < 0.4 && !v.lead.T ? (T.two ? 0.7 : 1.5) : 0)); if (wait < 900) follow(wait + 0.5, 0, 0.5); if (!(v.lim < 1e8)) v.crp = 0; else if (v.v > 0.9 || v.crp > 6) follow(max(0.2, v.lim - front), 0, 0.6); else if (v.lim < front + 0.5) v.crp += v.v * dt;
    if (v.stopAt >= 0) { follow(max(0.15, v.stopAt - front + 0.4), 0, 0.4); }
    for (const g of this.closed ?? []) { const dx = g.x - v.x, dz = g.z - v.z, al = dx * v.fx + dz * v.fz - g.half - T.len / 2 - 5.4; if (al > -1.2 && al < 70 && abs(dx * v.fz - dz * v.fx) < 7) follow(max(0.15, al), 0, 0.6); } // level crossing closed for a train
    if (v.ends && v.path.end - v.s < 25 && v.path.end - front < 1) v.gone = true;
    if (v.rest > this.t) { const u = v.yieldTo; if (!u || u.out || u.v > 1.5 || u.lead === v) v.rest = Math.min(v.rest, this.t + (u && u.v > 1.5 ? 0.8 : 3.5)); acc = min(acc, v.v > 0.05 ? -T.b : 0); }
    if (v.shock > 0) { v.shock -= dt; acc = min(acc, -T.b * 1.4); }
    const pull = min(T.a, T.kw * 850 / (T.kg * max(v.v, 1.5))), drag = roll(v.surf) * G + 0.5 * AIR * T.cda * v.v * v.v / T.kg + G * Math.sin(v.pitch); // what the engine can do at this speed, what rolling, air and the slope take away
    acc = clamp(acc, -min(T.be, 0.92 * mu(v.surf) * G), max(-1.2, pull - max(0, v.v > 0.3 || drag < pull ? drag : pull - 0.05))); v.a += (acc - v.a) * min(1, dt * (acc < v.a ? 14 : 5)); let nv = max(0, v.v + v.a * dt); if (nv < 0.04 && acc <= 0.02) nv = 0;
    let ds = nv * dt; const free = min(v.lead ? v.gap - 0.25 : 1e3, wait + 0.3); if (ds > free) { ds = max(0, free); nv = min(nv, ds / dt); }
    // sideways
    const rate = min(1.5, 0.04 + (T.g === 3 ? 0.2 : v.v < 3 ? 0.5 : 0.3) * nv), goal = clamp((v.offT - v.off) * 1.5, -rate, rate); v.offV += clamp(goal - v.offV, -3.2 * dt, 3.2 * dt); if (abs(v.offV) > rate) v.offV = Math.sign(v.offV) * rate; let doff = v.offV * dt * (ds > 1e-5 ? 1 : 0); if (abs(doff) > 1e-5 && !this.side(v, doff)) { doff = 0; v.offV = 0; } if (v.kn) { const d = v.kn * dt; if (this.bump(v, 0, d, true)) v.kn = 0; else { v.off += d; v.offT = v.off; v.kn -= Math.sign(v.kn) * min(abs(v.kn), 0.8 * mu(v.surf) * G * dt); } }
    if (ds > 1e-6 && this.bump(v, ds, doff)) { ds = 0; nv = 0; v.a = 0; v.offV = 0; this.stats.guard++; this.place(v, dt); } else { const long = T.len > 5 || T.tow, k0 = v.k, ox = v.x, oz = v.z, ofx = v.fx, ofz = v.fz; if (long) for (let i = 0; i < v.cn; i++) { OX[i] = v.cx[i]; OZ[i] = v.cz[i]; } v.s += ds; v.off += doff; v.dist += ds; this.place(v, dt); let hit = ds > 1e-6 && (long && this.sweep(v) || v.stuck < 3 && this.corner(v, ox, oz, ofx, ofz)); if (hit && abs(doff) > 1e-5) { v.off -= doff; doff = 0; v.offV = 0; v.k = k0; this.place(v, -1); hit = long && this.sweep(v) || this.corner(v, ox, oz, ofx, ofz); } /* perhaps it gets past when it stays on its line */ if (hit) { v.why = 'tow'; v.s -= ds; v.off -= doff; v.dist -= ds; nv = 0; v.a = 0; this.stats.guard++; v.k = k0; this.place(v, -1); } }
    v.v = nv; if (v.lead) v.gap -= 0; const b = v.a < -0.8 || (nv < 0.4 && (wait < 3 || v.gap < 4)); v.brake += ((b ? 1 : 0) - v.brake) * min(1, dt * 12);
    // how long has it been standing, and does the driver complain about it
    // Waiting at a red light, or behind somebody who does, is not being stuck. When it turns green the ones behind get impatient at once
    const u = v.lead, h0 = v.hold; v.hold = (v.red && wait < 14) || v.boxed ? 1 : u && u.T && u.hold && v.v < 2.5 && v.gap < 10 ? u.hold + 1 : 0; if (v.hold > 60) v.hold = 0; if (h0 > 1 && !v.hold && nv < 0.5 && this.rnd() < 0.3) { v.imp = this.t + 4; v.honk = 0.5 + this.rnd() * 1.2; }
    if (nv < 0.25) { if (!v.hold) v.stuck += dt; } else v.stuck = max(0, v.stuck - dt * 3); v.honk -= dt;
    if (v.honk <= 0) { const you = v.lead && v.lead.player; if (v.lead && v.gap < 14 && (you ? v.vl < v.v + 1 || v.stuck > 0.5 : v.stuck > 2.5 || v.imp > this.t || (v.passing && this.rnd() < 0.5)) && !v.hold) { v.honk = (you ? 2.2 : 5) + this.rnd() * 7; this.onHonk(v, you); } else v.honk = 0.5 + this.rnd(); }
  }
  /** v stands because of somebody who stands because of v, nose to nose or round a ring? Then one of them goes back, the one who gets out of the other's way over the shortest distance; those behind him make room for him */
  tangle(v) {
    if (this.t < v.ringT) return; v.ringT = this.t + 0.8; const ring = [v]; let u = this.waits(v, v), best = null; const go = b => { this.stats.back = (this.stats.back ?? 0) + 1; for (const [o, d] of b.all) { o.stay = o === b.m && b.stay; o.back = d; o.yieldTo = o === b.m ? b.w : b.m; o.backEnd = this.t + 3 + d * 2.2; } };
    if (u && u === v.towBy && u.v < 0.2 && (u.rest < this.t || u.yieldTo === v) && !(u.back > 0)) { const b = this.clearing(u, v), all = b && b < 5 && this.backs(u, b, new Map()); if (all && all.size < 5) return go({ m: u, w: v, all, stay: u.stay }); } // the side of a turning bus touches somebody who waits: he makes room, whoever he waits for himself
    while (u && u !== v && ring.length < 14) { if (ring.includes(u) || !u.path?.at || u.back > 0) return; ring.push(u); u = this.waits(u, v); } if (u !== v) return;
    for (let i = 0; i < ring.length; i++) { // w waits for m: what if m went back?
      const w = ring[i], m = ring[(i + 1) % ring.length]; if (m.rest > this.t || w.lead !== m && w.towBy !== m) continue; const b = this.clearing(m, w), all = b && this.backs(m, b, new Map()); if (!all) continue;
      let cost = m.path.cross.some(c => c.ok && m.front > c.in - 0.5) ? 3 : 0; for (const [o, d] of all) cost += 1 + d * (o.T.two ? 1 : o.T.tow ? 6 : o.T.g === 3 ? 3 : 1.5); if (!best || cost < best.cost) best = { cost, m, w, all, stay: m.stay };
    }
    if (best) go(best); else this.stats.knots = (this.stats.knots ?? 0) + 1;
  }
  /** How many metres back is m out of the way of w, who wants to drive on along its line? 0 = that would not help */
  clearing(m, w) {
    const P = w.path, Q = m.path, T = m.T, W = T.tow, n = T.cn, f = T.len / 2 - T.hw, more = w.T.hw + (w.T.len > 5 || w.T.tow ? 0.5 : 0.15), s1 = min(P.end, w.front + 16), most = min(9, m.s - T.tail - 0.9); let way = false; const off = (w.off + w.offT) / 2; let c = 0; for (let s = w.T.tow ? w.s - w.T.tail + 1.2 : w.T.len > 5 ? w.s - w.T.len * 0.35 : w.front + 0.1, j = -1; s < s1 && c < 46; s += 0.7) { P.at(s, j < 0 ? w.idx : j, off, A); j = A.j; /* a long one needs the space beside it as well, its side cuts the bend */ SX[c] = A.x; SZ[c++] = A.z; }
    const free = (s, o, r) => { Q.at(s, m.idx, o, B); for (let k = 0; k < c; k++) { const dx = SX[k] - B.x, dz = SZ[k] - B.z; if (dx * dx + dz * dz < r * r) return false; } return true; };
    let best = 0; for (const stay of abs(m.off) > 0.3 ? [false, true] : [false]) { m.stay = stay; for (let b = 0.5; b <= (best || most); b += 0.5) { const o = home(m, b); let ok = true; for (let i = 0; i < n && ok; i++) ok = free(m.s - b + f - 2 * f * i / (n - 1), o, T.cr + more); if (W) for (let i = 0; i < 4 && ok; i++) ok = free(m.s - b - W.hitch - W.eye + (W.len / 2 - W.w / 2) * (1 - i / 1.5), o, W.w / 2 + more); if (ok) { if (!best || b < best) { best = b; way = stay; } break; } } } m.stay = way; return best && best + 0.15;
  }
  /** m wants to go back b metres: who has to go back with it, and how far? -> Map(vehicle -> metres), or null when somebody can not */
  backs(m, b, all) {
    const T = m.T, Q = m.path, hw = T.tow ? T.tow.w / 2 : T.hw, r0 = hw + 0.12; all.asked = (all.asked ?? 0) + 1; if (all.asked > 14 || all.size > 7 || m.back > 0 || m.shock > 0 || m.s - T.tail - b < 0.8) return null; all.set(m, max(b, all.get(m) ?? 0));
    for (const u of m.nb) {
      if (u === m || u.out || abs(u.y - m.y) > 2.5) continue; const ex = u.x - m.x, ez = u.z - m.z, R = T.tail + b + u.rad + 1; if (ex * ex + ez * ez > R * R) continue; let hit = -1;
      for (let d = 0; d <= b + 0.3 && hit < 0; d += 0.3) { Q.at(m.s - d - T.tail + hw - 0.1, m.idx, home(m, d), B); for (let k = 0; k < u.cn; k++) { const q = r0 + u.T.rr[k], dx = u.cx[k] - B.x, dz = u.cz[k] - B.z; if (dx * dx + dz * dz < q * q && dx * m.fx + dz * m.fz < 0.1) { hit = d; break; } } }
      if (hit < 0) continue; const more = b - hit + 0.35; if (!u.path?.at || u.fx * m.fx + u.fz * m.fz < 0.3) return null; if ((all.get(u) ?? 0) >= more) continue; u.stay = false; if (!this.backs(u, more, all)) return null; // nobody drives it, or it stands across
    }
    for (const u of this.dots) if (abs(u.y - m.y) < 2) for (let d = 0; d <= b + 0.4; d += 0.4) { Q.at(m.s - d - T.tail + hw - 0.1, m.idx, home(m, d), B); if (hypot(u.x - B.x, u.z - B.z) < r0 + u.r + 0.2) return null; } return all;
  }
  reverse(v, dt) {
    const T = v.T, ds = min(v.back, 0.9 * dt), hw = T.tow ? T.tow.w / 2 : T.hw, r = hw + 0.12, still = () => { v.v = 0; v.a = 0; v.offV = 0; v.brake += (1 - v.brake) * min(1, dt * 8); return true; }, end = () => { v.back = 0; for (const c of v.path.cross) if (c.ok && v.front < c.in + 0.2) this.#free(v, c); }; if (this.t > v.backEnd || v.s - T.tail - ds < 0.8) { end(); return false; } const off = home(v, ds); v.path.at(v.s - ds - T.tail + hw - 0.25, v.idx, off, A);
    for (const u of v.nb) if (u !== v && !u.out && abs(u.y - v.y) < 2.5) for (let k = 0; k < u.cn; k++) { const q = r + u.T.rr[k], ex = u.cx[k] - A.x, ez = u.cz[k] - A.z; if (ex * ex + ez * ez < q * q && ex * v.fx + ez * v.fz < 0.1) { if (u.back > 0) return still(); end(); return false; } } // the one behind is on its way back: wait for him
    for (const u of this.dots) if (hypot(u.x - A.x, u.z - A.z) < r + u.r + 0.2 && abs(u.y - v.y) < 2) { end(); return false; }
    v.s -= ds; v.dist -= ds; v.back -= ds; if (off !== v.off && this.side(v, off - v.off)) v.off = off; v.offT = v.off; v.v = 0; v.a = 0; v.offV = 0; v.brake += (0.4 - v.brake) * min(1, dt * 8); this.place(v, dt); if (v.back <= 1e-6) { end(); v.rest = this.t + (v.yieldTo ? 7 : 0.6); } return true;
  }
  /** May v move sideways by doff (left +) without touching a neighbour? */
  side(v, doff) {
    const T = v.T, mx = v.fz * doff, mz = -v.fx * doff; for (const u of v.nb) {
      if (u === v || u.out) continue; const R = v.rad + u.rad + 0.6, ax = u.x - v.x, az = u.z - v.z; if (ax * ax + az * az > R * R || abs(u.y - v.y) > 2.6) continue;
      for (let i = 0; i < v.cn; i++) { const r0 = T.rr[i]; for (let k = 0; k < u.cn; k++) { const r = r0 + u.T.rr[k] + 0.1, dx = u.cx[k] - v.cx[i], dz = u.cz[k] - v.cz[i]; if (dx * dx + dz * dz < (r + 0.1 + abs(doff)) * (r + 0.1 + abs(doff)) && dx * mx + dz * mz > 0) return false; } }
    } return true;
  }
  /** Sides, rear corners and trailer of a long vehicle cut the bend: does this step push any part of it into somebody who drives or waits there? */
  sweep(v) {
    const T = v.T, thin = v.stuck > 10 ? 0.25 : 0.03; /* nobody can go back: squeeze past */ for (const u of v.nb) {
      if (u === v || u.out || !u.path || abs(u.y - v.y) > 2.5) continue; const R = T.tail + u.rad + 0.3, dx = u.x - v.x, dz = u.z - v.z; if (dx * dx + dz * dz > R * R) continue;
      for (let i = 1; i < v.cn; i++) for (let k = 0; k < u.cn; k++) { const r = T.rr[i] + u.T.rr[k] - thin, ex = u.cx[k] - v.cx[i], ez = u.cz[k] - v.cz[i], d = ex * ex + ez * ez; if (d < r * r) { const ox = u.cx[k] - OX[i], oz = u.cz[k] - OZ[i]; if (d < ox * ox + oz * oz - 1e-7) { v.towBy = u; v.towT = this.t; return true; } } }
    } return false;
  }
  /** The circles of bump(), side() and sweep() know nothing of corners: is v deeper in somebody with one of them than before this step, when it stood at (ox, oz)? Only for who has not stood for long: the others may squeeze past */
  corner(v, ox, oz, ofx, ofz) {
    for (const u of v.nb) { if (u === v || u.out || abs(u.y - v.y) > 2.5) continue; const dx = u.x - v.x, dz = u.z - v.z, R = (v.T.len + u.T.len) / 2 + 0.3; if (dx * dx + dz * dz > R * R) continue; const d = depth(v.x, v.z, v.fx, v.fz, v.T, u); if (d > 0.03 && d > depth(ox, oz, ofx, ofz, v.T, u) + 1e-5) { v.towBy = u; v.towT = this.t; return true; } } return false;
  }
  /** Last safety net: would this step push v into somebody? */
  bump(v, ds, doff, force = false) {
    if (!force && v.gap > 6 && abs(doff) < 1e-5 && v.path.cross.length === 0) return false; const T = v.T, c0 = T.cr; v.path.at(v.s + ds + T.len / 2 - T.hw, v.idx, v.off + doff, A); const fx = A.x, fz = A.z, now = v.cx[0], noz = v.cz[0];
    for (const u of v.nb) { if (u === v || u.out) continue; const dx = u.x - fx, dz = u.z - fz, R = u.rad + c0; if (dx * dx + dz * dz > R * R || abs(u.y - v.y) > 2.6) continue; for (let k = 0; k < u.cn; k++) { const r = c0 + u.T.rr[k] - 0.03, ex = u.cx[k] - fx, ez = u.cz[k] - fz, d = ex * ex + ez * ez; if (d < r * r) { const gx = u.cx[k] - now, gz = u.cz[k] - noz; if (d < gx * gx + gz * gz - 1e-7) { v.towBy = u; v.towT = this.t; return true; } } } }
    return false;
  }
  /** Pose from the two axles on the line. */
  place(v, dt) {
    const T = v.T, P = v.path; v.idx = P.seek(v.s, v.idx); const km = T.g === 3 ? 0.22 : 0.5; if (dt > 0) v.k += (clamp(v.offV / max(v.v, 0.9), -km, km) - v.k) * min(1, v.v * dt * 1.6); else if (dt === 0) v.k = 0; /* dt -1: a step is taken back, the pose stays */ const k = v.k, zf = -T.zf, zr = T.wb - zf;
    P.at(v.s + zf, v.idx, v.off + k * zf, A); P.at(v.s - zr, v.idx, v.off - k * zr, B); let dx = A.x - B.x, dz = A.z - B.z; const l = hypot(dx, dz) || 1; dx /= l; dz /= l; v.fx = dx; v.fz = dz; v.x = A.x - dx * zf; v.z = A.z - dz * zf; v.y = B.y + (A.y - B.y) * zr / T.wb;
    const h = atan2(dx, -dz); if (dt > 0) {
      const w = clamp(wrap(h - v.heading) / dt, -2.5, 2.5), q = min(1, dt * 7); v.yaw += (w - v.yaw) * q; const ln = clamp(Math.atan(v.v * v.yaw / 9.81), -0.62, 0.62); v.lean += ((T.two ? ln : 0) - v.lean) * q;
      const S = T.sus ??= T.two ? [11, 0.5, 0.0045, 0] : T.g === 3 ? [6.6, 0.34, 0.0055, 0.011] : T.h > 1.75 ? [8.0, 0.30, 0.0115, 0.017] : [9.4, 0.36, 0.0095, 0.012], h2 = min(dt, 0.04), w2 = S[0] * S[0], c = 2 * S[1] * S[0], lat = clamp(v.v * v.yaw, -5, 5); // body on springs and dampers: [rad/s, damping, pitch per m/s2, roll per m/s2]
      v.pitV += (w2 * (S[2] * clamp(v.a, -8, 4) - v.pit) - c * v.pitV) * h2; v.pit = clamp(v.pit + v.pitV * h2, -0.09, 0.09); v.rolV += (w2 * (-S[3] * lat - v.rol) - c * v.rolV) * h2; v.rol = clamp(v.rol + v.rolV * h2, -0.11, 0.11);
      v.hevV += (w2 * -v.hev - c * v.hevV) * h2 + (this.rnd() - 0.5) * v.v * dt * (v.surf === 'dirt' ? 0.9 : v.surf === 'paver' ? 0.35 : 0.14) * (T.two ? 0.5 : 1); v.hev = clamp(v.hev + v.hevV * h2, -0.06, 0.06);
      const st = clamp(atan2(dx * A.tz - dz * A.tx, dx * A.tx + dz * A.tz) + (T.two ? 0 : k * 0.4), -0.6, 0.6); v.steer += (st - v.steer) * min(1, dt * 9);
    }
    v.heading = h; v.pitch = atan2(A.y - B.y, T.wb); { const e = this.g.E[(P.a[v.idx * ST + 10] | 0) >> 1]; if (e) v.surf = e.surface; } if (dt > 0 && v.v > 0.5) for (const h of v.humps) { // each axle climbs the hump: a push from below, stronger when driven fast
      for (const [q, o] of [[2, zf], [3, -zr]]) { const a = (h[0] - v.x) * dx + (h[1] - v.z) * dz - o, near = abs((h[0] - v.x) * dz - (h[1] - v.z) * dx) < 6; if (h[q] > 0 && a <= 0 && h[q] < 3 && near) { const p = min(1.3, v.v / 5); v.hevV += 0.30 * p * (T.two ? 0.7 : 1); v.pitV += (q === 2 ? 0.42 : -0.42) * p; } h[q] = a; } }
    const n = T.cn, f = T.len / 2 - T.hw; for (let i = 0; i < n; i++) { const o = f - 2 * f * i / (n - 1); v.cx[i] = v.x + dx * o; v.cz[i] = v.z + dz * o; } if (T.corner) { const p = T.len / 2 - T.corner, q = T.hw - T.corner; for (let i = 0; i < 4; i++) { const o = i < 2 ? p : -p, w = i & 1 ? q : -q; v.cx[n + i] = v.x + dx * o - dz * w; v.cz[n + i] = v.z + dz * o + dx * w; } }
    if (T.tow) { const w = T.tow, hx = v.x - dx * w.hitch, hz = v.z - dz * w.hitch, hy = v.y - Math.sin(v.pitch) * w.hitch; P.at(v.s - w.hitch - w.eye - w.axle, v.idx, v.off, A); let ex = hx - A.x, ez = hz - A.z; const m = hypot(ex, ez) || 1; ex /= m; ez /= m; v.tx = hx - ex * w.eye; v.tz = hz - ez * w.eye; v.ty = hy + (A.y - hy) * w.eye / (w.eye + w.axle); v.th = atan2(ex, -ez); v.tp = atan2(hy - A.y, w.eye + w.axle); const g = w.len / 2 - w.w / 2; for (let i = 0; i < w.cn; i++) { const o = w.eye - 0.6 - (w.eye - 0.6 + g) * i / (w.cn - 1); v.cx[T.body + i] = v.tx + ex * o; v.cz[T.body + i] = v.tz + ez * o; } }
    if (v.idx > 60) { const j = P.seek(v.s - T.tail - 12, v.idx) - 1; if (j > 0) v.idx -= P.trim(j); }
  }
  /** The bike (or anything else) bumps into v with an impulse in kg m/s: it slides a little, rocks on its springs, brakes, complains and drives on after a while */
  impact(v, jx, jz) {
    const T = v.T, dl = (jx * v.fx + jz * v.fz) / T.kg, dr = (jz * v.fx - jx * v.fz) / T.kg; v.v = max(0, v.v + clamp(dl, -6, 4)); v.kn = clamp(v.kn - dr, -2.2, 2.2); v.pitV += clamp(dl * 0.35, -0.6, 0.6); v.rolV += clamp(dr * 0.55, -0.9, 0.9);
    if (abs(dl) + abs(dr) > 0.12) { if (v.shock <= 0) { this.onHonk(v, true); v.honk = 1.2 + this.rnd(); } v.shock = max(v.shock, 1.6 + 2.6 * this.rnd()); }
  }
  // ---- who is around ----------------------------------------------------------------------------------------------------------------
  /** Sample points on the roads around the rider, with how many vehicles belong there */
  survey() {
    const g = this.g, R = this.R, S = this.slots, E = this.near ??= []; S.length = 0; this.want.fill(0); g.near(this.px, this.pz, R, E); const nf = this.flow ?? 1 - 0.52 * this.night, long = this.flow === null ? 1 - 0.25 * this.night : 0.5 + 0.5 * this.flow; /* the highway never sleeps */
    for (const i of E) {
      const e = g.E[i], rk = g.rank[i], ds = density(e); if (rk < 0 || !ds) continue; const step = rk >= 4 ? 22 : 30, n = max(1, Math.round(e.len / step)), own = this.street?.own.has(i) ?? false, w = ds * this.areaFactor(e, i) * (rk === 7 ? long : nf) * e.len / n / 1000;
      for (let k = 0; k < n; k++) for (let r = 0; r < (e.oneway ? 1 : 2); r++) { const d = 2 * i + r; if (!g.alive[0][d] && !g.alive[1][d] && !g.alive[2][d]) continue; const s = (k + 0.5) * e.len / n; g.point(d, s, A); const D = hypot(A.x - this.px, A.z - this.pz); if (D > R || (rk < 3 && D > (own ? 270 : 190))) continue; S.push({ d, s, w, own, x: A.x, y: A.y, z: A.z, fx: A.dx, fz: A.dz, D, rk, half: e.len / n / 2 }); this.want[rk] += w; }
    }
    let sum = 0; for (const w of this.want) sum += w; this.scale = sum > this.cap ? this.cap / sum : 1; this.total = min(this.cap, sum); this.slotX = this.px; this.slotZ = this.pz; this.slotN = this.flow ?? this.night;
  }
  /** All at once, also right next to the rider: used at the start and after a jump. */
  reset() { for (const v of this.list) this.remove(v); this.list.length = 0; this.res.clear(); this.pend.clear(); this.survey(); for (let k = 0; k < this.total * 6 && this.list.length < this.total; k++) this.spawn(true); }
  remove(v) { for (const c of v.path.cross) this.#free(v, c); v.path.cross.length = 0; for (const u of this.list) if (u.lead === v) { u.lead = null; u.gap = 1e3; } v.out = true; this.pool.push(v); }
  populate(dt) {
    const L = this.list, R = this.R; if (hypot(this.px - this.slotX, this.pz - (this.slotZ ?? 1e9)) > 22 || abs((this.flow ?? this.night) - (this.slotN ?? -1)) > (this.flow === null ? 0.2 : 0.08)) this.survey();
    for (let i = L.length - 1; i >= 0; i--) { const v = L[i], D = hypot(v.x - this.px, v.z - this.pz); if (v.gone || D > R + 60 || (v.stuck > 14 && (D > 120 || (D > 30 && !this.canSee(v.x, v.y + 1, v.z, 3)))) || (v.stuck > 40 && D > 45)) { if (v.stuck > 14) this.stats.unstuck++; this.remove(v); L.splice(i, 1); } }
    if (this.t > this.crowdT) { this.crowdT = this.t + 1; const n = new Map(), C = this.crowd; C.length = 0; for (const v of L) if (v.stuck > 6 && !v.hold && v.path.cross.length) { const k = v.path.cross[0].node, o = n.get(k) ?? { n: 0, x: 0, z: 0 }; o.n++; o.x += v.x; o.z += v.z; n.set(k, o); } for (const o of n.values()) if (o.n > 3) C.push({ x: o.x / o.n, z: o.z / o.n }); }
    this.spawnT = (this.spawnT ?? 0) - dt; if (this.spawnT > 0) return; this.spawnT = 0.06; let n = 0; for (const v of L) n += v.stuck > 6 && !v.hold ? QUEUE : 1; if (n < this.total) this.spawn(false); // whoever stands in a queue counts three times: the longer the queues, the fewer new ones come
  }
  spawn(anywhere) {
    const g = this.g, S = this.slots, rnd = this.rnd, H = this.have.fill(0); if (!S.length) return false; for (const v of this.list) if (v.d >= 0) H[g.rank[v.path.n ? v.path.a[v.idx * ST + 10] >> 1 : v.d >> 1]] += v.stuck > 6 && !v.hold ? QUEUE : 1;
    let rk = -1, best = 0; for (let r = 0; r < 8; r++) { const m = this.want[r] * this.scale, q = m > 0.05 ? (m - H[r]) / sqrt(m) + rnd() * 0.4 : -1; if (q > best) { best = q; rk = r; } } if (rk < 0) return false;
    let sum = 0, pick = null; for (const o of S) { if (o.rk !== rk) continue; if (!anywhere && o.D < (o.own ? 165 : 250) /* a scooter at the far end of the lane is 8 pixels high */ && (o.D < 70 || this.canSee(o.x, o.y + 1, o.z, 2))) continue; if (this.crowd.some(c => { const dx = c.x - o.x, dz = c.z - o.z; return dx * dx + dz * dz < 48400 && dx * o.fx + dz * o.fz > -15; })) continue; sum += o.w; if (rnd() * sum < o.w) pick = o; } /* not towards a crossing where many wait already */ if (!pick) return false;
    const mix = (this.mix ?? MIXES)[rk]; let m = 0, T = null; for (let i = 0; i < TYPES.length; i++) { const t = TYPES[i]; if (!mix[i] || !g.alive[t.g][pick.d]) continue; const w = mix[i] * (this.typeFactor ? this.typeFactor(t, pick) : 1); m += w; if (rnd() * m < w) T = t; } if (!T) return false;
    return this.enter(pick.d, clamp(pick.s + (rnd() - 0.5) * 2 * pick.half, 0, g.E[pick.d >> 1].len), T);
  }
  /** Put a vehicle of type T on directed edge d, s metres from its start. -> vehicle or null if there is no space */
  enter(d, s, T, still = false) {
    const g = this.g, e = g.E[d >> 1], back = T.tail + 1, lo = min(e.len * 0.5, back + (g.isJunction(g.tail(d)) ? g.reach(d, g.tail(d)) : 0)), hi = e.len - T.len / 2 - max(g.sig?.by.get(d)?.stop ?? 0, g.isJunction(g.head(d)) ? g.reach(d, g.head(d)) + (g.sig?.stops.get(d) ?? 0) : 0) - 0.5; if (hi < lo || lo < back * 0.6) return null; s = clamp(s, lo, hi);
    const v = (this.pool.pop() ?? new Vehicle()).reset(T, this.ids++, this.rnd); if (T.slow) v.lp = 0.8 + 0.2 * v.lp; else if (T.g === 3) v.lp = 0.45 + 0.5 * v.lp;
    v.nx = g.next(d, T.g, this.rnd, T.slow); const past = min(s, T.tail + 9); /* line behind him, for backing up */ this.addEdge(v, d, v.nx, s - past); v.d = d; this.need(v, past + 60); v.s = past; v.idx = v.path.seek(v.s, 0); const top = v.path.a[v.idx * ST + 6]; v.v = still ? 0 : top * 0.7; this.place(v, 0);
    for (const u of this.list) { const D = hypot(u.x - v.x, u.z - v.z); if (D > u.rad + v.rad + 14 || abs(u.y - v.y) > 3) continue; for (let i = 0; i < v.cn; i++) for (let k = 0; k < u.cn; k++) { const dx = u.cx[k] - v.cx[i], dz = u.cz[k] - v.cz[i], al = abs(dx * v.fx + dz * v.fz), si = abs(dx * v.fz - dz * v.fx), w = T.cr + u.T.cr; if (si < w + 0.35 && al < w + 1.2 + 0.7 * max(v.v, u.v)) { this.pool.push(v); return null; } } }
    for (const u of this.dots) if (hypot(u.x - v.x, u.z - v.z) < v.rad + (u.player ? 8 : 1.5) && abs(u.y - v.y) < 3) { this.pool.push(v); return null; }
    for (const u of this.still) if (hypot(u.x - v.x, u.z - v.z) < v.rad + u.rad + 2 && abs(u.y - v.y) < 3) { this.pool.push(v); return null; }
    this.around(v); this.scan(v); const cr = v.path.cross, F = v.front; for (let i = 0; i < cr.length; i++) { const c = cr[i]; if (c.in - F > v.v * v.v / (2 * T.b * 0.8) + 3) break; if (!c.ok && ((c.sg && g.sig.light(c.sg, this.t) !== GREEN) || !this.book(v, i))) { v.v = min(v.v, sqrt(max(0, 2 * T.b * 0.7 * (c.in - F - 0.6)))); break; } }
    this.list.push(v); this.stats.spawned++; for (const u of this.list) if (u !== v && hypot(u.x - v.x, u.z - v.z) < 90) u.nb.push(v); return v;
  }
}
const QUEUE = 3, FAIR = 12; /* vehicles in a queue count this often; seconds somebody waits before the gap in the road behind is kept for him */ const SX = new Float64Array(48), SZ = new Float64Array(48); let LX = 0, LZ = -1; const OX = new Float64Array(12), OZ = new Float64Array(12);
/** sideways position of v after it has gone back b metres: he steers back into his own lane, or goes straight back (stay) when that is where the other one needs room */
const home = (v, b) => v.stay ? v.off : v.off - clamp(v.off, -0.4 * b, 0.4 * b);
