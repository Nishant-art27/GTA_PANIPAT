// Hair as hair: every strand is a curve of four points that grows out of the skin, combed by a field of directions. bike/hero.js draws each as a thin band that always shows its broad side. Baked by hero.mjs.
// A set of strands: [x0 y0 z0 rnd, x1 y1 z1 width, x2 .. , x3 ..] in the frame of the head, metres (z = -f). They lie in random order, so the first tenth is a thinner head of hair (further away).
import { sin, cos, abs, min, max, hypot, atan2, clamp, lerp, sstep, PI } from './geo.mjs';
import { skull, head, noise } from './face.mjs';
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647, S = p => skull(abs(p[0]), p[1], -p[2]), H = p => head(p[0], p[1], p[2]), add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l); }, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const grad = (F, p, e = 0.0012) => unit([0, 1, 2].map(i => { const a = [...p], b = [...p]; a[i] += e; b[i] -= e; return F(a) - F(b); })), flat = (v, n) => unit(add(v, n, -dot(v, n)));
/** the skin in direction v from the middle of the skull */
const MID = [0, 0.036, -0.004], out = (v, F = S) => { let r = 0.135; for (let i = 0; i < 40; i++) { const d = F(add(MID, v, r)); if (abs(d) < 5e-5) break; r -= d * 0.9; } return add(MID, v, r); };
/** the skin of the face behind (x, y), seen from the front */
const front = (x, y) => { let f = 0.128; for (let i = 0; i < 60; i++) { const d = H([x, y, -f]); if (d < 4e-5) break; f -= max(2e-4, d * 0.7); if (f < 0) return null; } return [x, y, -f]; };
/** root, its normal, direction of the comb, how much it stands up over the three thirds, length -> four points. Never under the skin */
function grow(p0, n, g, up, L, clear, F = S) { const P = [p0]; let p = p0, m = n; for (let i = 0; i < 3; i++) { const t = flat(Array.isArray(g[0]) ? g[i] : g, m), u = up[i], d = unit(add(t.map(v => v * Math.sqrt(max(0, 1 - u * u))), m, u)); p = add(p, d, L / 3); const h = F(p), want = clear * (i + 1) / 3; m = grad(F, p); if (h < want) p = add(p, m, want - h); P.push(p); } return P; }
/** strands near each other run together to the ends of one of them: locks instead of a brush */
function locks(L, cell, pull) { const G = new Map(), key = p => p.map(v => Math.round(v / cell)).join(); for (const q of L) { const k = key(q.P[0]); (G.get(k) ?? G.set(k, []).get(k)).push(q); } for (const l of G.values()) { const a = l[0]; for (const q of l.slice(1)) { const o = add(q.P[0], a.P[0], -1), k = pull * (0.6 + 0.4 * q.r); q.P[2] = mix(q.P[2], add(a.P[2], o, 0.6), k * 0.7); q.P[3] = mix(q.P[3], add(a.P[3], o, 0.25), k); } } return L; }
const pack = L => { const o = new Float32Array(L.length * 16); L.forEach((q, i) => { for (let k = 0; k < 4; k++) { o.set(q.P[k], i * 16 + k * 4); } o[i * 16 + 3] = q.r; o[i * 16 + 7] = q.w; o[i * 16 + 11] = q.s ?? 0; o[i * 16 + 15] = 0; }); return o; };
const shuffle = (L, R) => { for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };
// ---- the head. edge(a) = height of the hairline over the angle round the head (0 = forehead, PI = back)
const ang = (X, f) => atan2(X, f + 0.004);
export const EDGES = { lambe: [0.0900, -0.022, -0.060], side: [0.0910, -0.008, -0.040], hero: [0.0900, -0.012, -0.045], fauji: [0.0925, 0.004, -0.026], zero: [0.0920, -0.002, -0.034] };
export const edge = (a, [fr, burn, low]) => { const top = fr - 0.0080 * sstep(0.40, 0.75, a) + 0.0022 * Math.exp(-((a / 0.14) ** 2)); return a < 0.80 ? top : a < 1.18 ? lerp(top, 0.050, sstep(0.80, 1.18, a)) : a < 1.38 ? lerp(0.050, burn, sstep(1.18, 1.35, a)) : a < 1.56 ? lerp(burn, 0.040, sstep(1.50, 1.56, a)) : lerp(0.040 + 0.006 * sin(PI * sstep(1.56, 2.05, a)), low, sstep(1.84, 2.22, a)); };
const UP = [0, 1, 0], BACK = [0, 0, 1], DOWN = [0, -1, 0];
/** per cut: n strands, comb(x, y, f, a, R) -> { L, up, g, w, clear } */
const COMB = {
  hero(x, y, f, a) { const top = sstep(0.074, 0.094, y + 0.010 * cos(a)), fr = sstep(-0.010, 0.062, f), s = Math.sign(x) || 1; const side = { L: lerp(0.0130, 0.0340, sstep(-0.010, 0.075, y)), up: [0.42, 0.18, 0.05], g: unit([0, -0.58, 0.80]), w: 0.00031, clear: lerp(0.0020, 0.0080, sstep(0, 0.075, y)) }; if (top <= 0) return side;
    const sweep = 0.62 + 0.34 * noise(x * 26, 3, f * 26), g1 = unit([-sweep * 0.5, lerp(0.2, 1, fr), 0.55]), g2 = unit([-sweep, lerp(0, 0.6, fr), 0.80]), t = { L: lerp(0.058, 0.082, fr) * (1 - 0.22 * sstep(0.030, 0.060, abs(x))), up: [lerp(0.48, 0.80, fr), lerp(0.10, 0.20, fr), lerp(-0.12, -0.22, fr)], g: [g1, g2, unit([-sweep * 1.3, -0.1, 1])], w: 0.00036, clear: lerp(0.0110, 0.0215, fr) }; void s; return { L: lerp(side.L, t.L, top), up: side.up.map((v, i) => lerp(v, t.up[i], top)), g: t.g.map(v => unit(mix(side.g, v, top))), w: lerp(side.w, t.w, top), clear: lerp(side.clear, t.clear, top) }; },
  side(x, y, f, a) { const top = sstep(0.055, 0.085, y), r = x > 0.030 + 0.05 * (f - 0.06) ? 1 : -1; const side = { L: lerp(0.008, 0.018, sstep(0.0, 0.06, y)), up: [0.45, 0.18, 0.08], g: unit([0, -0.9, 0.40]), w: 0.00028, clear: 0.0020 }; const fr = sstep(-0.02, 0.06, f), g = unit([r * 0.95, -0.05, lerp(0.45, 0.18, fr)]), t = { L: r > 0 ? 0.034 : 0.058, up: [lerp(0.48, 0.70, fr), 0.18, 0], g: [g, g, unit([r * 0.8, -0.6, 0.35])], w: 0.00036, clear: r > 0 ? 0.006 : 0.012 }; return { L: lerp(side.L, t.L, top), up: side.up.map((v, i) => lerp(v, t.up[i], top)), g: t.g.map(v => unit(mix(side.g, v, top))), w: lerp(side.w, t.w, top), clear: lerp(side.clear, t.clear, top) }; },
  lambe(x, y, f, a) { const top = sstep(0.050, 0.090, y), fr = sstep(-0.02, 0.06, f), s = Math.sign(x) || 1, b = unit([s * 0.25, 0.05, 1]), d = unit([s * 0.05, -1, 0.35]); return { L: lerp(0.050, 0.085, top), up: [lerp(0.35, 0.62, top * fr), lerp(0.12, 0.16, top), 0], g: [unit(mix(d, b, top)), unit(mix(d, b, top * 0.8)), unit(mix(d, b, top * 0.35))], w: 0.00036, clear: lerp(0.008, 0.013, top) }; },
  fauji(x, y, f, a) { const top = sstep(0.070, 0.095, y), fr = sstep(0, 0.06, f); return { L: lerp(lerp(0.0022, 0.0055, sstep(0, 0.07, y)), 0.013, top), up: [0.75, 0.70, 0.62], g: unit(mix([0, -0.7, 0.6], [0.15, 0, lerp(0.5, -0.6, fr)], top)), w: 0.00028, clear: lerp(0.001, 0.007, top) }; },
  zero() { return { L: 0.0026, up: [0.7, 0.6, 0.5], g: unit([0, -0.6, 0.6]), w: 0.00024, clear: 0.0006 }; },
};
/** machine cut at the sides: the skin shines through above the ear */
export const FADE = { hero: 0, fauji: 1, zero: 0.8, side: 0, lambe: 0 };
const COUNT = { hero: 15000, side: 14000, lambe: 13000, fauji: 13000, zero: 12000 };
export function headHair(cut) {
  const R = rng(4711 + cut.length * 97), L = [], E = EDGES[cut], n = COUNT[cut]; let guard = 0; while (L.length < n && guard++ < n * 9) {
    const u = R() * 2 - 1, q = R() * 2 * PI, s = Math.sqrt(1 - u * u), v = [s * cos(q), u, s * sin(q)]; if (v[1] < -0.72) continue; const p = out(v), X = abs(p[0]), f = -p[2], a = ang(X, f), e = p[1] - edge(a, E) + 0.0026 * noise(p[0] * 150, p[1] * 150, f * 150) + 0.0030 * noise(p[0] * 45 + 7, p[1] * 45, f * 45) + 0.0020 * (R() - 0.5), sides = sstep(0.95, 1.25, a) * FADE[cut], thin = lerp(1, 0.40 + 0.60 * sstep(0.004, 0.052, p[1] - 0.012), sides); if (e < -0.0025 || R() > (0.06 + 0.94 * sstep(-0.002, 0.0125, e)) * thin || sides > 0 && R() < sides * sstep(0.046, 0.026, p[1] - 0.012)) continue; /* low at the sides only the shade of the fade is left (paint of bike/hero.js): single short hairs looked like dirt there */
    if (X > 0.060 && hypot((p[1] - 0.012) / 0.036, (f + 0.013) / 0.0245) < 1) continue; /* the ear */ const c = COMB[cut](p[0], p[1], f, a), nn = grad(S, p), r = R(), j = () => (R() - 0.5), len = c.L * (0.68 + 0.50 * R()) * lerp(0.28, 1, sstep(-0.002, 0.016, e)), wob = 0.16, G = (Array.isArray(c.g[0]) ? c.g : [c.g, c.g, c.g]).map(g => add(g, [j() * wob, j() * wob, j() * wob]));
    L.push({ P: grow(p, nn, G, c.up.map(v => clamp(v + j() * 0.16, -0.05, 0.985)), len, c.clear * (0.35 + 0.75 * R())), r, w: c.w * (0.75 + 0.5 * R()) * lerp(0.34, 1, sstep(-0.001, 0.016, e)) * lerp(1, 0.45 + 0.55 * sstep(0.030, 0.062, p[1] - 0.012), sides), s: len > 0.016 ? 1 : 0 });
  }
  return pack(shuffle(locks(L, cut === 'fauji' || cut === 'zero' ? 0.004 : 0.0075, cut === 'fauji' || cut === 'zero' ? 0.1 : 0.62), R));
}
// ---- moustache: combed from the middle to both sides, thick, its ends lie a little upwards
export function moustache() {
  const R = rng(911), L = []; while (L.length < 3400) {
    const x = 0.0335 * (2 * R() - 1), X = abs(x), hi = -0.0268 - 0.0092 * sstep(0.007, 0.028, X) - 0.0022 * sstep(0.020, 0.0335, X), lo = -0.0398 - 0.0052 * sstep(0.008, 0.024, X) + 0.0034 * sstep(0.020, 0.0335, X), v = R(), y = lerp(hi, lo, v); if (R() > sstep(-0.0004, 0.0034, X) * 0.92 + 0.08 || R() > 1.1 - 0.75 * sstep(0.022, 0.0335, X) || R() > 0.35 + 0.65 * sstep(0, 0.22, v)) continue; // a gap under the nose, thin towards the ends and the upper edge
    const p = front(x, y); if (!p) continue; const n = grad(H, p), s = Math.sign(x) || 1, k = sstep(0.002, 0.016, X), tail = sstep(0.016, 0.032, X), j = () => (R() - 0.5) * 0.30, low = sstep(0.55, 1, v) * (1 - tail);
    const g = [unit([s * lerp(0.55, 1, k) + j(), lerp(-0.95, -0.50, k) + 0.40 * tail + j(), 0]), unit([s * lerp(0.75, 1, k), lerp(-0.75, -0.30, k) + 1.05 * tail + j(), 0]), unit([s, lerp(-0.50, -0.05, k) + 1.95 * tail + j(), 0])], len = lerp(0.0078, 0.0124, k) * (0.45 + 0.75 * R()) * (1 - 0.30 * low), P = grow(p, n, g, [0.66, 0.36, 0.08], len, 0.0012 + 0.0040 * R() * R() * (1 - 0.35 * tail) + 0.0012 * (1 - low), H);
    const stop = -0.0418 - 0.0030 * R() + 0.06 * X; for (const q of P) if (q[1] < stop) q[1] = lerp(q[1], stop, 0.55); L.push({ P, r: R(), w: 0.00026 * (0.65 + 0.6 * R()) }); }
  return pack(shuffle(locks(L, 0.0036, 0.42), R));
}
/** where a full beard grows: < 0 */
export const beardMask = (X, y, f) => { const l = -0.030 + 0.046 * sstep(0.050, 0.004, f) - 0.012 * sstep(0.030, 0.048, X) * sstep(0.03, 0.06, f), m = hypot(X / 0.0290, (y + 0.0470) / 0.0150) * 0.02 - 0.02, throat = -0.106 + 0.034 * sstep(0.02, -0.02, f) + 0.02 * sstep(0.03, 0.06, X); return max(y - l, throat - y, f > 0.05 ? -m : -1, -0.013 - f); };
export function beard() {
  const R = rng(77), L = []; let g0 = 0; while (L.length < 7000 && g0++ < 90000) { const u = R() * 2 - 1, q = R() * 2 * PI, s = Math.sqrt(1 - u * u), v = [s * cos(q), u, s * sin(q)]; if (v[1] > 0.1 || v[2] > 0.35) continue; const p = out(v, H), X = abs(p[0]), f = -p[2], m = beardMask(X, p[1], f); if (m > 0 || R() > 0.2 + 0.8 * sstep(0, -0.007, m) || p[1] < -0.112 || X > 0.060 && f < 0.016 && p[1] > -0.034) continue; /* not on the ear */ const n = grad(H, p), j = () => (R() - 0.5) * 0.35, g = unit([p[0] * 2 + j(), -1 + j(), -0.35 - 0.5 * sstep(0.03, 0.08, f) + j()]); L.push({ P: grow(p, n, g, [0.62, 0.36, 0.14], lerp(0.0065, 0.0125, sstep(-0.05, -0.085, p[1])) * (0.7 + 0.5 * R()), 0.0010 + 0.0050 * R(), H), r: R(), w: 0.00030 * (0.75 + 0.5 * R()) }); }
  return pack(shuffle(locks(L, 0.0055, 0.4), R));
}
/** the brows, the same line as in the paint of bike/hero.js: b = 0 at the nose .. 1 outside */
export const browAt = b => [0.0336 + 0.0062 * sin(b * 2.20) - 0.0030 * b * b, 0.0052 * sstep(0, 0.12, b) * (1 - 0.70 * sstep(0.45, 1, b))];
export function brows() {
  const R = rng(313), L = []; while (L.length < 1700) { const b = R() ** 0.85, s = R() < 0.5 ? -1 : 1, X = lerp(0.0080, 0.0520, b), [yb, bw] = browAt(b), v = (R() + R() + R()) / 1.5 - 1, x = s * X, y = yb + v * bw * 1.25; if (s < 0 && abs(X - 0.0405 + 0.30 * (y - 0.040)) < 0.0017) continue; /* the scar */ const p = front(x, y); if (!p) continue; const n = grad(H, p), j = () => (R() - 0.5) * 0.25, g = unit([s * lerp(0.25, 1, sstep(0, 0.35, b)) + j(), lerp(0.75, 0.30, sstep(0, 0.30, b)) - 0.55 * sstep(0.45, 1, b) - 0.45 * v * sstep(0.1, 0.4, b) + j(), 0]); L.push({ P: grow(p, n, g, [0.50, 0.26, 0.08], lerp(0.0052, 0.0086, sin(b * PI)) * (0.75 + 0.45 * R()), 0.0007 + 0.0012 * R(), H), r: R(), w: 0.00019 * (0.75 + 0.5 * R()) }); }
  return pack(shuffle(L, R));
}
void BACK; void DOWN; void UP;
