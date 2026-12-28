// The sounds of the firecrackers, worked out in code like the band of the wedding (wedding_music.js): no recordings. No page needed, so node can test them (data/work/team/patakhe/tests/sound.mjs).
//   make() -> { bang: [3], pop: [2], hiss, whistle, fizz, phuss, siren } as Float32Array at RATE. Costs about 60 ms, behind the loading screen (patakhe.js).
export const RATE = 24000;
const { sin, exp, PI, min, max, abs, floor, tanh } = Math, SR = RATE, TAU = 2 * PI;
const rng = s => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** loudest value = to */
const level = (d, to) => { let p = 0; for (const v of d) p = max(p, abs(v)); if (p > 0) for (let i = 0; i < d.length; i++) d[i] *= to / p; return d; };
/** the end fades into the beginning: no click when it goes round */
const ring = (d, x) => { const n = d.length - x, o = d.slice(0, n); for (let i = 0; i < x; i++) { const t = i / x; o[i] = d[i] * Math.sqrt(t) + d[n + i] * Math.sqrt(1 - t); } return o; };
/** A sutli bomb between houses: a hard crack, the thump in the stomach, then the walls of the lane give it back one after the other and it rolls away */
export function bang(seed, big = 1) {
  const R = rng(seed), n = floor(2.4 * SR), d = new Float32Array(n), kE1 = exp(-1 / (0.009 * SR)), kE2 = exp(-1 / (0.055 * SR)), kE3 = exp(-1 / (0.13 * big * SR)), kE4 = exp(-1 / (0.55 * SR)); let e1 = 1, e2 = 1, e3 = 1, e4 = 1, a = 0, b = 0, ph = 0, l1 = 0, l2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, w = R() * 2 - 1; a += (w - a) * 0.22; b += (w - b) * 0.035; const f = 46 + 95 * exp(-t / 0.045); ph += TAU * f / SR; const wave = t < 0.0007 ? 1 : t < 0.0024 ? -0.8 : 0; // the pressure wave itself: up, down, over
    d[i] = wave * 1.1 + w * e1 * 1.0 + a * e2 * 1.5 + sin(ph) * e3 * 0.95 + b * e4 * (0.9 + 0.4 * sin(t * 21 + seed)) * min(1, t * 9) * 0.9; e1 *= kE1; e2 *= kE2; e3 *= kE3; e4 *= kE4;
  }
  const dry = d.slice(0, floor(0.12 * SR)); for (let k = 0; k < 9; k++) { const at = floor((0.028 + 0.036 * k + 0.02 * R()) * SR), g = 0.42 * 0.74 ** k, c = 0.5 * 0.86 ** k; l1 = l2 = 0; for (let i = 0; i < dry.length && at + i < n; i++) { l1 += (dry[i] - l1) * c; l2 += (l1 - l2) * c; d[at + i] += l2 * g * 1.5; } }
  for (let i = 0; i < n; i++) d[i] = tanh(d[i] * 1.25) * min(1, (n - i) / (0.3 * SR)); return level(d, 0.98);
}
/** a rocket bursts: rounder and duller, then the stars crackle */
export function pop(seed) {
  const R = rng(seed + 90), n = floor(1.7 * SR), d = new Float32Array(n); let e = 1, q = 1, a = 0, ph = 0; const k1 = exp(-1 / (0.04 * SR)), k2 = exp(-1 / (0.16 * SR));
  for (let i = 0; i < n; i++) { const t = i / SR; a += (R() * 2 - 1 - a) * 0.16; ph += TAU * (52 + 80 * exp(-t / 0.05)) / SR; d[i] = a * e * 2.2 + sin(ph) * q * 0.8 + (t < 0.0008 ? 0.6 : 0); e *= k1; q *= k2; }
  for (let k = 0; k < 75; k++) { const i0 = floor((0.24 + 1.15 * R() ** 1.3) * SR), g = (0.10 + 0.22 * R()) * (1 - i0 / n), f = 0.35 + 0.5 * R(); let y = 0, z = 1; for (let i = 0; i < 260 && i0 + i < n; i++) { y += (R() * 2 - 1 - y) * f; d[i0 + i] += y * z * g; z *= 0.982; } }
  for (let i = 0; i < n; i++) d[i] = tanh(d[i] * 1.1) * min(1, (n - i) / (0.2 * SR)); return level(d, 0.9);
}
/** the fuse: sharp and restless. Goes round */
export function hiss() {
  const R = rng(5), n = floor(1.35 * SR), d = new Float32Array(n); let a = 0, g = 0.6, to = 0.6; for (let i = 0; i < n; i++) { const w = R() * 2 - 1; a += (w - a) * 0.45; if (R() < 0.004) to = 0.35 + 0.65 * R(); g += (to - g) * 0.01; d[i] = (w - a) * g; if (R() < 0.0009) for (let j = 0; j < 60 && i + j < n; j++) d[i + j] += (R() * 2 - 1) * 1.3 * exp(-j / 14); } return level(ring(d, floor(0.1 * SR)), 0.5);
}
/** a rocket leaves the hand: whoosh, then the whistle that climbs and thins out */
export function whistle() {
  const R = rng(17), n = floor(1.9 * SR), d = new Float32Array(n); let ph = 0, a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / SR, w = R() * 2 - 1; a += (w - a) * 0.5; b += (w - b) * 0.09; const f = 1250 + 1500 * (1 - exp(-t / 0.35)) - 420 * max(0, t - 1); ph += TAU * f * (1 + 0.016 * sin(TAU * 13 * t)) / SR; const env = min(1, t / 0.06) * min(1, (1.9 - t) / 0.7) ** 2; d[i] = (sin(ph) * 0.42 + 0.16 * sin(2 * ph) + 0.05 * sin(3 * ph)) * env * min(1, t / 0.18) + (w - a) * 0.55 * env + b * 3.2 * exp(-t / 0.13); } return level(d, 0.62);
}
/** the anaar: a wide rush of sparks. Goes round */
export function fizz() {
  const R = rng(29), n = floor(2.2 * SR), d = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = R() * 2 - 1, t = i / SR; a += (w - a) * 0.30; b += (w - b) * 0.05; d[i] = (w - a) * (0.55 + 0.12 * sin(TAU * 3.1 * t)) + b * 0.8; } for (let k = 0; k < 150; k++) { const i0 = floor(R() * n), g = 0.3 + 0.9 * R() * R(); let z = 1; for (let i = 0; i < 90 && i0 + i < n; i++) { d[i0 + i] += (R() * 2 - 1) * z * g; z *= 0.95; } } return level(ring(d, floor(0.12 * SR)), 0.5);
}
/** a damp one: phuss */
export function phuss() {
  const R = rng(41), n = floor(0.75 * SR), d = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { const t = i / SR, u = t / 0.75; a += (R() * 2 - 1 - a) * (0.5 - 0.42 * u); d[i] = a * min(1, t / 0.02) * (1 - u) ** 1.7 + 0.25 * sin(TAU * (300 - 190 * u) * t) * (1 - u) ** 3; } return level(d, 0.55);
}
/** The alarm of a parked car, one of those that go through all their tunes: up and down, fast yelp, two tones, short horn blows */
export function siren() {
  const n = floor(6.2 * SR), d = new Float32Array(n); let ph = 0, l = 0; const saw = (x, k) => { const u = x % k / k; return u < 0.5 ? 2 * u : 2 - 2 * u; };
  for (let i = 0; i < n; i++) { const t = i / SR; let f, g = 1; if (t < 1.8) f = 720 + 830 * saw(t, 0.9); else if (t < 3.2) f = 760 + 900 * saw(t, 0.21); else if (t < 4.6) f = t % 0.44 < 0.22 ? 930 : 690; else { f = 440; g = t % 0.4 < 0.24 ? 1 : 0; } ph += TAU * f / SR; const s = t < 4.6 ? sin(ph) + 0.42 * sin(3 * ph) + 0.18 * sin(5 * ph) : 0.8 * sin(ph) + 0.6 * sin(1.26 * ph) + 0.5 * sin(2 * ph) + 0.35 * sin(3 * ph); l += (s * g - l) * 0.55; d[i] = l * min(1, t / 0.02) * min(1, (6.2 - t) / 0.1); } return level(d, 0.6);
}
export const make = () => ({ bang: [bang(3), bang(11, 1.15), bang(27, 0.9)], pop: [pop(1), pop(2)], hiss: hiss(), whistle: whistle(), fizz: fizz(), phuss: phuss(), siren: siren() });
