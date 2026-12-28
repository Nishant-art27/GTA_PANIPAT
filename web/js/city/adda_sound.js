// The sounds of a waiting hall, worked out in code (no recordings): the three notes before an announcement and the hum of many voices nobody can understand. No Web Audio in here, so node can test it.
export const RATE = 24000;
const { sin, cos, exp, PI, floor, max, min, abs } = Math, rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
/** ding, dong, ding out of an old loudspeaker with some echo */
export function chime() {
  const n = floor(3.4 * RATE), d = new Float32Array(n); for (const [f, t, g] of [[784, 0, 1], [659.3, 0.42, 0.95], [523.3, 0.84, 1.05]]) for (const [m, a, k] of [[1, 1, 2.6], [2.01, 0.42, 4.2], [3.02, 0.20, 6.5], [4.1, 0.07, 9]]) for (let i = floor(t * RATE), q = 0; i < n; i++, q++) { const u = q / RATE; d[i] += sin(2 * PI * f * m * u) * a * g * exp(-k * u) * min(1, u * 160) * 0.20; }
  for (const [e, g] of [[0.063, 0.30], [0.117, 0.22], [0.191, 0.15]]) { const k = floor(e * RATE); for (let i = n - 1; i >= k; i--) d[i] += d[i - k] * g; } let lo = 0, p = 0; for (let i = 0; i < n; i++) { lo += (d[i] - lo) * 0.62; d[i] = lo * min(1, (n - i) / 2400); p = max(p, abs(d[i])); } for (let i = 0; i < n; i++) d[i] *= 0.8 / p; return d;
}
/** one voice in the hum: syllables of a throat with two resonances each, words, pauses for breath. Adds itself to d, which is a loop */
export function voice(d, seed) {
  const R = rng(seed * 7919 + 13), n = d.length, f0 = R() < 0.6 ? 100 + 45 * R() : 175 + 60 * R(), g = 0.35 + 0.65 * R(); let i = floor(R() * n), end = i + n, ph = 0, a1 = 0, a2 = 0, b1 = 0, b2 = 0;
  while (i < end) {
    if (R() < 0.16) { i += floor((0.25 + 0.9 * R()) * RATE); continue; } const len = floor((0.10 + 0.15 * R()) * RATE), F1 = 300 + 480 * R(), F2 = 900 + 1200 * R(), p = f0 * (0.88 + 0.3 * R()), slope = 1 + 0.12 * (R() - 0.6), r1 = exp(-PI * 95 / RATE), r2 = exp(-PI * 150 / RATE), c1 = 2 * r1 * cos(2 * PI * F1 / RATE), c2 = 2 * r2 * cos(2 * PI * F2 / RATE), hiss = R() < 0.3;
    for (let k = 0; k < len && i < end; k++, i++) { const u = k / len; ph += p * (1 + (slope - 1) * u) / RATE; let x = 0; if (ph >= 1) { ph -= 1; x = 1; } if (hiss && u < 0.3) x += (R() - 0.5) * 0.22; const y1 = x + c1 * a1 - r1 * r1 * a2; a2 = a1; a1 = y1; const y2 = x + c2 * b1 - r2 * r2 * b2; b2 = b1; b1 = y2; d[i % n] += (y1 + 0.55 * y2) * sin(PI * min(1, u * 1.15)) * g * 0.05; }
  }
}
/** loudest sample = 0.7 */
export function level(d) { let p = 1e-6; for (const v of d) p = max(p, abs(v)); for (let i = 0; i < d.length; i++) d[i] *= 0.7 / p; return d; }
