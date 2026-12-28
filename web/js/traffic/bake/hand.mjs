// A hand of a grown man in its own coordinates, metres: t across (thumb side +), l from the wrist to the finger tips, o out of the palm. One shape for everybody: a palm with its two balls of muscle,
// knuckles, four fingers of three links each with a gap between them, and a thumb that stands against them. curl = [index, middle, ring, little] 0 straight .. 1 closed, thumb 0 beside the palm .. 1 over the fingers.
// Walkers get the open hand and the vertex shader closes it (kinds 29, 30 in limbs.js, the same joints as JOINT here); whoever sits, rides or works has it closed from the start.
import { sculpt, smin, smax, ell, cap, box, step } from './sculpt.mjs';
/** x across and l of the knuckle, lengths of the three links, radius at the knuckle and at the tip, how far the finger stands to the side */
export const FINGERS = [[0.0282, 0.090, 0.042, 0.025, 0.018, 0.0086, 0.0068, 0.075], [0.0090, 0.094, 0.046, 0.029, 0.019, 0.0088, 0.0070, 0.010], [-0.0094, 0.090, 0.042, 0.027, 0.019, 0.0083, 0.0066, -0.060], [-0.0268, 0.082, 0.033, 0.020, 0.017, 0.0074, 0.0060, -0.140]];
/** thumb: root, middle, last joint, tip */
export const THUMB = [[0.0190, 0.0200, 0.0050], [0.0400, 0.0530, 0.0120], [0.0520, 0.0830, 0.0150], [0.0575, 0.1070, 0.0165]];
/** angles of the three links and of the thumb at curl 1 */
export const BEND = [1.42, 1.72, 0.95], CLOSE = [1.15, 0.75];
const rot = (p, c, ax, a) => { const [i, j] = ax, s = Math.sin(a), k = Math.cos(a), q = [...p], x = p[i] - c[i], y = p[j] - c[j]; q[i] = c[i] + k * x - s * y; q[j] = c[j] + s * x + k * y; return q; };
export function joints(curl = [0.1, 0.1, 0.1, 0.1], thumb = 0) {
  const F = FINGERS.map(([x, l, a, b, c, r0, r1, sp], i) => { const P = [[x, l, 0]], k = curl[i]; let w = 0; for (const [j, n] of [a, b, c].entries()) { w += BEND[j] * k; const p = P[P.length - 1]; P.push([p[0] + Math.sin(sp) * n * Math.cos(w), p[1] + Math.cos(w) * n, p[2] + Math.sin(w) * n]); } return { P, r0, r1 }; });
  let T = THUMB.map(p => [...p]); T = T.map((p, i) => i > 2 ? rot(p, T[2], [1, 2], CLOSE[1] * thumb) : p); T = T.map((p, i) => i ? rot(p, T[0], [0, 2], CLOSE[0] * thumb) : p); return { F, T };
}
const memo = new Map();
/** three levels of detail {P, F, N} plus for every corner which finger it belongs to: id 0 palm, 1..4 fingers, 5 thumb, and how far out on the thumb (0..1) */
export function hand(curl, thumb) {
  const key = JSON.stringify([curl, thumb]); if (memo.has(key)) return memo.get(key); const { F, T } = joints(curl, thumb), rT = [0.0125, 0.0112, 0.0100, 0.0080];
  const finger = ({ P, r0, r1 }, x, y, z) => { const r = [r0, r0 * 0.94, r0 * 0.86, r1]; let d = 9; for (let i = 0; i < 3; i++) { d = smin(d, cap(x, y, z, P[i], P[i + 1], r[i], r[i + 1]), 0.0022); if (i) d = smin(d, Math.hypot(x - P[i][0], y - P[i][1], z - P[i][2]) - r[i] * 1.03, 0.002); } return d; };
  const thumbAt = (x, y, z) => { let d = 9; for (let i = 0; i < 3; i++) d = smin(d, cap(x, y, z, T[i], T[i + 1], rT[i], rT[i + 1]), 0.003); return d; };
  const f = (t, l, o) => { const w = 0.0265 + 0.0145 * step(-0.004, 0.066, l), bend = 0.004 * (t / 0.04) ** 2; let d = box(t * 0.040 / w, l, o - bend + 0.001, 0, 0.046, 0, 0.040, 0.048, 0.0128, 0.0120) * Math.min(1, w / 0.040); // the palm is a little hollow
    d = smin(d, Math.hypot(t, (o + 0.0005) * 1.30) * 0.9 - 0.0245 + Math.max(0, l - 0.010) * 0.8 + Math.max(0, -0.050 - l), 0.014); /* wrist: broad and flat */ d = smin(d, ell(t, l, o, 0.0215, 0.036, 0.0080, 0.0150, 0.0300, 0.0125), 0.010); d = smin(d, ell(t, l, o, -0.0235, 0.034, 0.0060, 0.0125, 0.0300, 0.0105), 0.010);
    let g = 9; for (const q of F) { g = Math.min(g, finger(q, t, l, o)); d = smin(d, Math.hypot(t - q.P[0][0], l - q.P[0][1] + 0.002, o + 0.0035) - q.r0 * 0.98, 0.005); } d = smin(d, g, 0.0048); return smin(d, thumbAt(t, l, o), 0.0075); };
  const all = [...F.flatMap(q => q.P), ...T], lo = [0, 1, 2].map(i => Math.min(...all.map(p => p[i]), [-0.045, -0.055, -0.020][i]) - 0.014), hi = [0, 1, 2].map(i => Math.max(...all.map(p => p[i]), [0.045, 0, 0.020][i]) + 0.014), S = sculpt(f, lo, hi, 0.0029, [640, 150, 34], { half: false, weight: p => p[1] > 0.07 ? 1.8 : 1 });
  const out = S.lods.map(L => ({ ...L, id: L.P.map(p => { const d = F.map(q => finger(q, ...p)), i = d.indexOf(Math.min(...d)), h = thumbAt(...p); if (h < 0.004 && h < d[i] && p[1] > 0.022) { const a = T[0], b = T[3], s = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]) + (p[2] - a[2]) * (b[2] - a[2])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2); return [5, Math.min(1, Math.max(0, s))]; } return p[1] > F[i].P[0][1] - 0.014 && d[i] < 0.006 ? [i + 1, 0] : [0, 0]; }) })); memo.set(key, out); return out;
}
