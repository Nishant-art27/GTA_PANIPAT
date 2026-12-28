// The owner's bazaars (web/data/bazaars.json): which roads belong to them, where the stalls stand, how much of the lane stays free and who may drive there. No three.js in here.
// The streets are real. Which stall stands where is an estimate: worked out from a fixed seed and the room between the houses, so it is the same every day and never blocks the way.
const { min, max, abs, hypot, floor, round, atan2, sin, cos } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = (list, r) => { let s = 0; for (const [w] of list) s += w; r *= s; for (const [w, c] of list) if ((r -= w) <= 0) return c; return list[0][1]; };
/** inn: how far it reaches towards the road from its middle, back: towards the houses (the seller stands there), hl: half its length, top: width of an umbrella or roof above two metres */
export const STALL = { cartveg: { inn: 0.50, back: 1.16, hl: 0.92 }, cartfruit: { inn: 0.50, back: 1.16, hl: 0.92, top: 1.12 }, cartchaat: { inn: 0.62, back: 1.16, hl: 1.0 }, cartjuice: { inn: 0.50, back: 1.18, hl: 1.0 }, cartchai: { inn: 1.18, back: 1.18, hl: 1.0 }, cloths: { inn: 0.48, back: 1.06, hl: 1.0 }, basket: { inn: 0.93, back: 0.58, hl: 0.66, sits: true } };
const FOOD = [[26, 'cartveg'], [24, 'cartfruit'], [14, 'cartchaat'], [10, 'cartjuice'], [10, 'cartchai'], [14, 'basket']], WEAR = [[46, 'cloths'], [16, 'cartfruit'], [12, 'cartchaat'], [8, 'cartjuice'], [8, 'cartchai'], [6, 'basket'], [6, 'cartveg']], VEG = [[46, 'cartveg'], [30, 'basket'], [16, 'cartfruit'], [5, 'cartchai'], [3, 'cartjuice']], SWEET = [[30, 'cartchaat'], [22, 'cartchai'], [18, 'cartfruit'], [16, 'cartjuice'], [10, 'basket'], [8, 'cartveg']];
const CLOTH = [[5, 0xb3261f], [4, 0x1f5a96], [3, 0x2d7a45], [3, 0xd8a01e], [2, 0xd6d2c6], [2, 0x7a2a6a]], CART = [[4, 0xa8231d], [2, 0x1f5a96], [2, 0x2d7a45], [1, 0xd8a01e]];
/** so much of a lane stays free on each side of its middle: two e-rickshaws can pass each other */
const FREE = 1.7;
export class Bazaars {
  constructor(data, graph, col) {
    this.g = graph; this.col = col; this.by = new Map(); this.done = new Map(); this.list = data?.bazaars ?? []; const g = graph, P = {};
    for (const b of this.list) for (const L of b.lines ?? []) for (let k = 0; k + 3 < L.length; k += 2) { const mx = (L[k] + L[k + 2]) / 2, mz = (L[k + 1] + L[k + 3]) / 2, r = hypot(L[k + 2] - L[k], L[k + 3] - L[k + 1]) / 2 + 3; for (const i of g.near(mx, mz, r, [])) { const e = g.E[i]; if (this.by.has(i) || g.rank[i] < 0 || g.rank[i] > 6 || e.len < 3) continue; let on = true; for (const f of [0.2, 0.5, 0.8]) { g.point(2 * i, e.len * f, P); if (P.y > 1.5 || away(P.x, P.z, L) > 1.6) { on = false; break; } } if (on) this.by.set(i, b); } }
    let shut = 0; for (const i of this.by.keys()) if (g.rank[i] <= 2) { g.blocked[2 * i] |= 12; g.blocked[2 * i + 1] |= 12; shut++; } if (shut) for (const k of [2, 3]) g.alive[k] = g.prune(k); // between the stalls of a lane there is no room for cars: two-wheelers, cycles and e-rickshaws only
    g.bazaar = this;
  }
  /** the bazaar this road belongs to */
  of(i) { return this.by.get(i) ?? null; }
  /** how many more people than in another street */
  crowd(i) { const b = this.by.get(i); return !b ? 1 : this.g.rank[i] <= 2 ? 9 : 2.2; }
  /** is there a bazaar within r metres? */
  near(x, z, r) { for (const b of this.list) for (const L of b.lines ?? []) if (away(x, z, L) < r) return true; return false; }
  /** metres from the middle of road i to the first house on one side (+1 left), over the length of a stall */
  #room(i, s, side, hl, far) { const g = this.g, P = this.P ??= {}; let r = far; for (const u of [-hl, 0, hl]) { g.point(2 * i, clamp(s + u, 0, g.E[i].len), P); for (let d = 1; d < r; d += 0.2) if (this.col.buildingAt(P.x + P.dz * side * d, P.z - P.dx * side * d) >= 0) { r = d; break; } } return r; }
  /** the stalls along road i -> [{n, x, z (middle of its ground), mx, mz (where the model stands), h, hw, hl, side, s, col, col2, seed, inn (metres from the middle of the road to its edge)}] */
  stalls(i) {
    let o = this.done.get(i); if (o) return o; this.done.set(i, o = []); const b = this.by.get(i), g = this.g; if (!b) return o; const e = g.E[i], L = e.len, rk = g.rank[i], half = e.w / 2, R = rng((e.osm | 0) * 31 + i * 7 + 5), T = b.trades ?? [], veg = T.includes('veg') /* a vegetable market: one cart beside the next */, kinds = veg ? VEG : T.some(t => /cloth|ladies|fabric|textile|bedding/.test(t)) ? WEAR : T.includes('sweet') ? SWEET : FOOD, P = {}, others = this.#mouths(i), wide = rk >= 3;
    for (const side of e.oneway && rk >= 3 ? [1] : [1, -1]) for (let s = 6 + R() * 6; s < L - 6; s += (wide && !veg ? 10 : veg ? 3.6 : 5.4) * (0.75 + 0.6 * R())) {
      const r = R(), n = pick(kinds, R()), t = STALL[n], seed = R(), col = n === 'cartchaat' ? pick(CART, R()) : pick(CLOTH, R()), c2 = pick(CART, R()); if (r > (veg ? 0.86 : wide ? 0.62 : 0.8)) continue;
      const D = this.#room(i, s, side, t.hl, half + 6), at = min(D - t.back - 0.10, half + (wide ? 0.55 + (t.top ? 0.35 : 0) : 0.15) + t.inn), inn = at - t.inn; if (inn < (wide ? half + 0.1 : FREE)) continue;
      g.point(2 * i, s, P); if (P.y > 0.6 || b.part && (P.x < b.part[0] || P.z < b.part[1] || P.x > b.part[2] || P.z > b.part[3]) /* only a piece of the road */) continue; const nx = P.dz * side, nz = -P.dx * side, mid = at + (t.back - t.inn) / 2, x = P.x + nx * mid, z = P.z + nz * mid, hw = (t.inn + t.back) / 2; let ok = true;
      for (const a of [-t.hl, t.hl]) for (const q of [at - t.inn, at + t.back]) { const X = P.x + nx * q + P.dx * a, Z = P.z + nz * q + P.dz * a; if (gap(X, Z, others) < 0.7 || this.col.buildingAt(X, Z) >= 0) ok = false; } if (!ok) continue;
      o.push({ n, x, z, mx: P.x + nx * at, mz: P.z + nz * at, h: t.sits ? atan2(-nx, nz) : atan2(nz, nx), hw: t.sits ? t.hl : hw, hl: t.sits ? hw : t.hl, side, s, col, col2: c2, seed, inn });
    } return o;
  }
  /** other roads that come close to road i: no stall on their carriageways */
  #mouths(i) { const g = this.g, e = g.E[i], P = g.point(2 * i, e.len / 2, {}), o = []; for (const q of g.near(P.x, P.z, e.len / 2 + 16, [])) { if (q === i || g.rank[q] < 0) continue; const u = g.E[q].pts; for (let k = 0; k + 5 < u.length; k += 3) if (min(u[k + 1], u[k + 4]) < 2.2) o.push([u[k], u[k + 2], u[k + 3] - u[k], u[k + 5] - u[k + 2], g.E[q].w / 2]); } return o; }
  /** what the stalls leave free on the two sides of the middle of road i -> [left, right] (seen a -> b) */
  free(i) { const r = [1e3, 1e3]; for (const q of this.stalls(i)) { const k = q.side > 0 ? 0 : 1; r[k] = min(r[k], q.inn - 0.08); } return r; }
}
function away(x, z, L) { let b = 1e9; for (let k = 0; k + 3 < L.length; k += 2) { const dx = L[k + 2] - L[k], dz = L[k + 3] - L[k + 1], t = clamp(((x - L[k]) * dx + (z - L[k + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = hypot(L[k] + dx * t - x, L[k + 1] + dz * t - z); if (d < b) b = d; } return b; }
function gap(x, z, S) { let b = 99; for (const s of S) { const t = clamp(((x - s[0]) * s[2] + (z - s[1]) * s[3]) / (s[2] * s[2] + s[3] * s[3] || 1), 0, 1), d = hypot(s[0] + s[2] * t - x, s[1] + s[3] * t - z) - s[4]; if (d < b) b = d; } return b; }
void abs; void floor; void round; void sin; void cos; void max;
