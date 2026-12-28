// The city's sounds as samples, worked out in code (no recordings): engines of the traffic, tyres, power looms, calls of the vendors, whistles, glasses, birds, dogs, cows. No Web Audio in here, so node can test it.
// Every loop is written round in a circle (what runs over the end goes on at the beginning), so it has no seam.
const { sin, cos, exp, PI, min, max, floor, round, abs, sqrt } = Math, TAU = 2 * PI;
export const RATE = 24000;
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** same loudness for all: rms r, never above 0.95 */
export function level(d, r = 0.16) { let s = 0, p = 0; for (let i = 0; i < d.length; i++) { s += d[i] * d[i]; p = max(p, abs(d[i])); } const k = min(r / (sqrt(s / d.length) || 1), 0.95 / (p || 1)); for (let i = 0; i < d.length; i++) d[i] *= k; return d; }
/** a struck or fired thing: tones that die away [Hz, strength, seconds] and a breath of noise, added at sample i0, round the end */
function hit(d, i0, tones, g, R, noise = 0, nd = 0.002, bright = 0.5) {
  const n = d.length, L = min(n, floor(RATE * max(nd * 6, ...tones.map(t => t[2] * 6)))); let lp = 0; const ph = tones.map(() => R() * 0.4);
  for (let i = 0; i < L; i++) { const t = i / RATE; let v = 0; for (let k = 0; k < tones.length; k++) { const q = tones[k]; v += sin(TAU * q[0] * t + ph[k]) * q[1] * exp(-t / q[2]); } if (noise) { lp += (R() * 2 - 1 - lp) * bright; v += lp * noise * exp(-t / nd); } d[(i0 + i) % n] += v * g * min(1, i / 12); }
}
/** less rumble below `hp` Hz, (1 + k) times as much above `edge` Hz, round in a circle: small loudspeakers and ears hardly hear the deep part of an engine */
function colour(d, edge = 260, k = 3, hp = 110) { const a = 1 - exp(-TAU * edge / RATE), b = 1 - exp(-TAU * hp / RATE), o = new Float32Array(d.length); let l = 0, h = 0; for (let turn = 0; turn < 2; turn++) for (let i = 0; i < d.length; i++) { h += (d[i] - h) * b; const y = d[i] - h; l += (y - l) * a; o[i] = y + k * (y - l); } return o; }
// ---- engines. hz = explosions per second in the recording, n = how many of them in the loop, beat = their different strength one after the other
const ENGINES = {
  two: { hz: 27, n: 44, beat: [1], tones: [[86, 0.9, 0.017], [171, 0.7, 0.011], [395, 0.36, 0.006], [820, 0.16, 0.004]], noise: 0.42, nd: 0.004, bright: 0.35, tick: 0.10 },
  scooter: { hz: 36, n: 54, beat: [1], tones: [[104, 1, 0.013], [212, 0.45, 0.008], [520, 0.10, 0.004]], noise: 0.20, nd: 0.004, bright: 0.25, tick: 0.05, hum: [[288, 0.05], [576, 0.02]] },
  auto: { hz: 23, n: 38, beat: [1, 0.86], tones: [[128, 1, 0.012], [262, 0.7, 0.009], [610, 0.34, 0.006], [1240, 0.16, 0.004]], noise: 0.75, nd: 0.007, bright: 0.55, tick: 0.22 },
  car: { hz: 72, n: 108, beat: [1, 0.92, 0.97, 0.9], tones: [[74, 0.8, 0.012], [148, 0.55, 0.008], [296, 0.34, 0.006], [610, 0.16, 0.004]], noise: 0.22, nd: 0.003, bright: 0.4, tick: 0.05 },
  diesel: { hz: 66, n: 99, beat: [1, 0.82, 0.93, 0.88, 0.97, 0.8], tones: [[58, 0.9, 0.016], [121, 0.62, 0.010], [242, 0.38, 0.008], [760, 0.26, 0.003], [1530, 0.18, 0.002]], noise: 0.55, nd: 0.0026, bright: 0.6, tick: 0.12, hum: [[33, 0.16], [1980, 0.012]] },
  tractor: { hz: 34, n: 54, beat: [1, 0.72, 0.88], tones: [[68, 0.9, 0.019], [139, 0.8, 0.013], [330, 0.46, 0.008], [900, 0.2, 0.004]], noise: 0.55, nd: 0.004, bright: 0.5, tick: 0.14 },
};
export function engine(kind) {
  const E = ENGINES[kind], R = rng(kind.length * 977 + E.hz), n = round(RATE * E.n / E.hz), d = new Float32Array(n);
  for (let k = 0; k < E.n; k++) { const at = floor(((k + (R() - 0.5) * 0.045) / E.n + 1) % 1 * n), g = E.beat[k % E.beat.length] * (0.88 + 0.24 * R()); hit(d, at, E.tones.map(q => [q[0] * (0.985 + 0.03 * R()), q[1], q[2]]), g, R, E.noise, E.nd, E.bright); if (E.tick) hit(d, floor(at + n / E.n * 0.46) % n, [[3100 + 900 * R(), 0.5, 0.0012]], E.tick, R, 0.8, 0.0015, 0.9); }
  for (const [f, a] of E.hum ?? []) { const w = round(f * n / RATE) * TAU / n, m = round(3 + R() * 4) * TAU / n; for (let i = 0; i < n; i++) d[i] += sin(w * i) * a * (0.85 + 0.15 * sin(m * i)); } return { data: level(colour(d)), hz: E.hz };
}
/** electric rickshaw: whine of the motor, a loose sheet somewhere */
export function electric() { const n = round(RATE * 1.6), d = new Float32Array(n), R = rng(5); for (const [f, a] of [[430, 1], [860, 0.55], [1290, 0.3], [2150, 0.12], [62, 0.5]]) { const w = round(f * n / RATE) * TAU / n, m = round(2 + 5 * R()) * TAU / n, p = R() * 6; for (let i = 0; i < n; i++) d[i] += sin(w * i + 0.6 * sin(m * i + p)) * a * (0.8 + 0.2 * sin(m * 2 * i)); } for (let k = 0; k < 11; k++) hit(d, floor(R() * n), [[900 + 700 * R(), 0.5, 0.004], [2300 + 900 * R(), 0.3, 0.003]], 0.5 + R(), R, 0.8, 0.004, 0.7); return { data: level(d), hz: 430 }; }
/** tyres on asphalt: noise between about 300 and 1500 Hz */
export function tyres() { const n = round(RATE * 2.3), x = 3000, raw = new Float32Array(n + x), d = new Float32Array(n), R = rng(11); let a = 0, b = 0, c = 0; for (let i = 0; i < n + x; i++) { const w = R() * 2 - 1; a += (w - a) * 0.28; b += (a - b) * 0.28; c += (b - c) * 0.055; raw[i] = b - c; } for (let i = 0; i < n; i++) d[i] = i < x ? raw[i] * sqrt(i / x) + raw[n + i] * sqrt(1 - i / x) : raw[i]; return { data: level(d), hz: 0 }; }
/** a shed with power looms (Panipat weaves): each one strikes about three times a second, wood on wood, and rattles */
export function looms() { const sec = 4, n = round(RATE * sec), d = new Float32Array(n), R = rng(23); for (const [per, g, f] of [[11, 1, 1], [12, 0.7, 1.12], [13, 0.55, 0.9], [11, 0.4, 1.25]]) { const o = R(); for (let k = 0; k < per; k++) { const at = ((k + o) / per + (R() - 0.5) * 0.004) % 1, i = floor((at + 1) % 1 * n); hit(d, i, [[240 * f, 1, 0.018], [590 * f, 0.7, 0.010], [1420 * f, 0.4, 0.005]], g * (0.85 + 0.3 * R()), R, 0.9, 0.006, 0.5); hit(d, (i + floor(0.105 * RATE)) % n, [[330 * f, 0.8, 0.012], [860 * f, 0.5, 0.007]], g * 0.5, R, 0.7, 0.008, 0.4); } } return { data: level(d, 0.12), hz: 0 }; }
/** the vocal cords at phase p (0..1): they open slowly and shut suddenly; ta = how soft they shut (small = shouted) */
const cords = (p, ta) => p < 0.58 ? exp(3.8 * p) * sin(PI * p / 0.44) / 7.6 : -exp((0.58 - p) / ta);
/** the throat of an animal: f0(u), amp(u), mouth(u) -> three resonances (Hz); u = 0..1 of its time. rough = how much one swing differs from the next */
function throat(d, at, sec, R, f0, amp, mouth, { rough = 0.2, breath = 0.15, ta = 0.03, wide = [90, 110, 170], mix = [1, 0.7, 0.4] } = {}) {
  const N = min(d.length - at, round(sec * RATE)), st = [0, 0, 0, 0, 0, 0], co = [0, 0, 0].map(() => [0, 0, 0]); let ph = 0, g = 1, j = 1;
  for (let i = 0; i < N; i++) { const u = i / N; if (i % 32 === 0) { const F = mouth(u); for (let q = 0; q < 3; q++) { const w = TAU * F[q] / RATE, r = exp(-PI * wide[q] / RATE); co[q][0] = 2 * r * cos(w); co[q][1] = -r * r; co[q][2] = (1 - r) * sqrt(1 - 2 * r * cos(2 * w) + r * r); } }
    ph += f0(u) * j / RATE; if (ph >= 1) { ph -= 1; g = 1 - rough * R(); j = 1 + 0.12 * rough * (R() - 0.5); } const src = cords(ph, ta) * g + (R() - 0.5) * breath; let y = 0; for (let q = 0; q < 3; q++) { const o = co[q][2] * src + co[q][0] * st[q * 2] + co[q][1] * st[q * 2 + 1]; st[q * 2 + 1] = st[q * 2]; st[q * 2] = o; y += o * mix[q]; } d[at + i] += y * amp(u) * min(1, (N - i) / 60); }
}
// ---- voices from far away: a buzz through the resonances of the mouth. [vowel, seconds, pitch at the start, at the end, loudness]
const MOUTH = { a: [740, 1150, 2500], e: [480, 1900, 2550], i: [300, 2250, 2950], o: [500, 880, 2450], u: [330, 850, 2300], l: [360, 1300, 2650], n: [270, 1250, 2400], r: [420, 1350, 1800], y: [300, 2150, 2800], b: [260, 800, 2200] }, SOFT = { l: 0.42, n: 0.36, r: 0.45, y: 0.5, b: 0.05 };
const CALLS = [ // aloo le lo · sabzi-waala · chai garam chai · kela kela · das ka do · le lo ji · paani puri · kabaadi
  [['a', 0.34, 205, 236], ['l', 0.06, 236, 240], ['u', 0.62, 240, 262, 1], ['-', 0.10], ['l', 0.05, 230, 230], ['e', 0.18, 230, 236], ['l', 0.05, 236, 232], ['o', 0.72, 232, 172]],
  [['s', 0.07], ['a', 0.14, 214, 228], ['b', 0.05, 228, 228], ['i', 0.52, 232, 274], ['b', 0.03, 260, 250], ['a', 0.30, 250, 226], ['l', 0.06, 226, 220], ['a', 0.66, 220, 164]],
  [['s', 0.05], ['a', 0.20, 190, 226], ['i', 0.26, 226, 218], ['-', 0.14], ['a', 0.12, 208, 214], ['r', 0.05, 214, 214], ['a', 0.10, 214, 210], ['n', 0.08, 210, 206], ['-', 0.06], ['s', 0.05], ['a', 0.24, 214, 238], ['i', 0.50, 238, 176]],
  [['e', 0.20, 224, 240], ['l', 0.05, 240, 240], ['a', 0.24, 240, 214], ['-', 0.09], ['e', 0.20, 224, 240], ['l', 0.05, 240, 240], ['a', 0.24, 240, 214], ['-', 0.09], ['e', 0.22, 232, 252], ['l', 0.06, 252, 250], ['a', 0.70, 250, 168]],
  [['b', 0.03, 200, 200], ['a', 0.18, 206, 214], ['s', 0.09], ['a', 0.12, 214, 210], ['b', 0.03, 210, 210], ['o', 0.40, 226, 188], ['-', 0.16], ['a', 0.18, 206, 214], ['s', 0.09], ['a', 0.12, 214, 210], ['b', 0.03, 210, 210], ['o', 0.46, 226, 170]],
  [['l', 0.05, 236, 240], ['e', 0.26, 240, 262], ['l', 0.05, 262, 256], ['o', 0.34, 256, 232], ['-', 0.05], ['i', 0.62, 238, 176]],
  [['a', 0.36, 196, 220], ['n', 0.06, 220, 224], ['i', 0.24, 224, 232], ['-', 0.07], ['u', 0.24, 232, 244], ['r', 0.05, 244, 240], ['i', 0.58, 240, 170]],
  [['a', 0.14, 180, 196], ['b', 0.04, 196, 200], ['a', 0.70, 206, 236], ['b', 0.04, 230, 226], ['i', 0.60, 226, 150]],
];
export const CALL_COUNT = CALLS.length;
export function call(k) {
  const L = CALLS[k % CALLS.length], R = rng(k * 71 + 3), sec = L.reduce((a, q) => a + q[1], 0) + 0.25, n = round(RATE * sec), d = new Float32Array(n), st = [0, 0, 0, 0, 0, 0]; let i = 0, ph = 0, amp = 0, f0 = 200, F = MOUTH.a.slice(), nz = 0; const co = [0, 0, 0].map(() => [0, 0, 0]);
  for (const [v, t, p0 = 0, p1 = p0, g = 1] of [...L, ['-', 0.25]]) { const N = round(t * RATE), M = MOUTH[v], goal = v === '-' || v === 's' ? 0 : (SOFT[v] ?? 1) * g; for (let j = 0; j < N && i < n; j++, i++) {
    const u = j / N; if (p0) f0 += ((p0 + (p1 - p0) * u) * (1 + 0.022 * sin(TAU * 5.4 * i / RATE) * min(1, t * 2.2)) - f0) * 0.004; amp += (goal * (0.75 + 0.25 * sin(PI * min(1, u * 1.2))) - amp) * 0.0035; if (M) for (let q = 0; q < 3; q++) F[q] += (M[q] - F[q]) * 0.0022;
    if (i % 32 === 0) for (let q = 0; q < 3; q++) { const w = TAU * F[q] / RATE, r = exp(-PI * [90, 110, 170][q] / RATE); co[q][0] = 2 * r * cos(w); co[q][1] = -r * r; co[q][2] = (1 - r) * sqrt(1 - 2 * r * cos(2 * w) + r * r); }
    ph += f0 / RATE * (1 + 0.012 * (R() - 0.5)); if (ph >= 1) ph -= 1;  const src = cords(ph, 0.022), breath = (R() - 0.5) * 0.12; let y = 0; for (let q = 0; q < 3; q++) { const o = co[q][2] * (src + breath) + co[q][0] * st[q * 2] + co[q][1] * st[q * 2 + 1]; st[q * 2 + 1] = st[q * 2]; st[q * 2] = o; y += o * [1, 0.95, 0.6][q]; }
    let s = 0; if (v === 's') { nz += (R() * 2 - 1 - nz) * 0.75; s = (R() * 2 - 1 - nz) * 0.05 * sin(PI * u); } d[i] = y * amp + s; } } return level(d, 0.14);
}
/** whistle of a policeman: a pea dances in it. kind 0: short short long, 1: one long */
export function whistle(kind = 0) { const L = kind ? [[0, 0.85]] : [[0, 0.13], [0.22, 0.13], [0.46, 0.6]], n = round(RATE * 1.2), d = new Float32Array(n), R = rng(9 + kind); for (const [t0, len] of L) { const a = floor(t0 * RATE), N = floor(len * RATE); let ph = 0, nz = 0; for (let i = 0; i < N; i++) { const t = i / RATE, pea = 0.5 + 0.5 * sin(TAU * 38 * t + 1.6 * sin(TAU * 7 * t)), f = 2760 + 150 * pea + 40 * sin(TAU * 3 * t); ph += TAU * f / RATE; nz += (R() * 2 - 1 - nz) * 0.6; const e = min(1, i / 180, (N - i) / 500); d[a + i] += (sin(ph) + 0.22 * sin(2 * ph) + nz * 0.22) * e * (0.38 + 0.62 * pea); } } return level(d, 0.13); }
/** pressure cooker in a kitchen: steam pushes the weight up */
export function cooker() { const sec = 2.6, n = round(RATE * sec), d = new Float32Array(n), R = rng(31); let ph = 0, a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / RATE, e = min(1, t / 0.35) * min(1, (sec - t) / 0.5), f = 2350 + 420 * min(1, t / 0.6) + 25 * sin(TAU * 23 * t); ph += TAU * f / RATE; const w = R() * 2 - 1; a += (w - a) * 0.7; b += (a - b) * 0.25; d[i] = (sin(ph) * 0.35 + (a - b) * 0.9) * e * (0.8 + 0.2 * sin(TAU * 23 * t)); } return level(d, 0.1); }
/** glasses and a pan at a tea stall */
export function glasses(k = 0) { const n = round(RATE * 0.9), d = new Float32Array(n), R = rng(50 + k); for (let q = 0, t = 0; q < 2 + k % 3; q++, t += 0.07 + R() * 0.16) { const f = 2100 + 1500 * R(); hit(d, floor(t * RATE), k % 2 ? [[f, 1, 0.05], [f * 2.32, 0.5, 0.03], [f * 3.9, 0.2, 0.015]] : [[640 + 200 * R(), 1, 0.04], [1710, 0.7, 0.05], [2890, 0.4, 0.03]], 0.6 + 0.4 * R(), R, 0.5, 0.002, 0.9); } return level(d, 0.07); }
// ---- animals and birds
/** a house crow: kaan, kaan */
export function crow(k = 0) { const R = rng(300 + k), n = 2 + k % 3, d = new Float32Array(round(RATE * (n * 0.46 + 0.15))); for (let q = 0; q < n; q++) { const len = 0.26 + 0.09 * R(), f = 540 + 70 * R(); throat(d, round(RATE * q * (0.40 + 0.05 * R())), len, R, u => f * (0.90 + 0.18 * sin(PI * min(1, u * 1.3)) - 0.10 * u), u => min(1, u * 9) * min(1, (1 - u) * 4), u => [1250 + 260 * sin(PI * u), 1980, 3100], { rough: 0.75, breath: 0.9, ta: 0.05, wide: [240, 300, 480], mix: [1, 0.8, 0.4] }); } return level(d, 0.12); }
/** a street dog: k even = short barks, odd = a long quarrel */
export function dog(k = 0) { const R = rng(340 + k), n = k % 2 ? 6 : 3, d = new Float32Array(round(RATE * (n * 0.36 + 0.3))), f = 330 + 60 * (k % 3); for (let q = 0, t = 0; q < n; q++, t += 0.23 + 0.16 * R()) { const len = 0.13 + 0.05 * R(), p = f * (0.95 + 0.12 * R()); throat(d, round(RATE * t), len, R, u => p * (0.85 + 0.75 * sin(PI * min(1, u * 1.15)) ** 1.5), u => min(1, u * 14) * (1 - u) ** 0.8, u => [640 + 380 * sin(PI * u), 1500 + 150 * u, 2700], { rough: 0.5, breath: 0.7, ta: 0.03, wide: [170, 220, 340], mix: [1, 0.75, 0.4] }); } return level(d, 0.12); }
/** a cow */
export function cow(k = 0) { const R = rng(380 + k), sec = 1.5 + 0.4 * R(), d = new Float32Array(round(RATE * (sec + 0.1))), f = 118 + 22 * R(); throat(d, 0, sec, R, u => f * (0.86 + 0.42 * sin(PI * min(1, u * 1.2)) ** 1.2), u => min(1, u * 5) * min(1, (1 - u) * 3.2), u => { const o = min(1, max(0, (u - 0.12) * 4)) * min(1, (1 - u) * 3); return [290 + 260 * o, 700 + 320 * o, 2050 + 250 * o]; }, { rough: 0.22, breath: 0.25, ta: 0.035, wide: [80, 110, 200], mix: [1, 0.9, 0.5] }); return level(d, 0.14); }
/** whistled notes: [second, seconds, Hz at the start, in the middle, at the end, strength, flutter in Hz, its depth, overtone] */
function notes(sec, L) { const d = new Float32Array(round(RATE * sec)); for (const [t, s, a, b, c, g = 1, fl = 0, fd = 0, h = 0.12] of L) { const i0 = round(t * RATE), N = min(d.length - i0, round(s * RATE)); let ph = 0; for (let i = 0; i < N; i++) { const u = i / N, f = (u < 0.5 ? a + (b - a) * sin(PI * u) : c + (b - c) * sin(PI * u)) + (fl ? fd * sin(TAU * fl * i / RATE) : 0); ph += TAU * f / RATE; d[i0 + i] += (sin(ph) + h * sin(2 * ph)) * sin(PI * u) ** 0.7 * g; } } return level(d, 0.09); }
export const BIRDS = ['sparrow', 'bulbul', 'myna', 'parakeet', 'dove', 'tailorbird'];
export function bird(kind, k = 0) {
  const R = rng(420 + kind * 17 + k), w = () => 0.95 + 0.1 * R(), L = [];
  if (kind === 0) for (let q = 0, t = 0; q < 4 + k; q++, t += 0.17 + 0.12 * R()) L.push([t, 0.065, 3500 * w(), 4700 * w(), 3300 * w(), 0.7 + 0.3 * R(), 110, 260]);
  else if (kind === 1) for (const o of [0, 0.62]) L.push([o, 0.10, 2050 * w(), 2500 * w(), 2300 * w()], [o + 0.13, 0.09, 2500 * w(), 2950 * w(), 2600 * w(), 0.9], [o + 0.25, 0.18, 2350 * w(), 2650 * w(), 1850 * w()]);
  else if (kind === 2) for (let q = 0, t = 0; q < 7; q++, t += 0.13 + 0.09 * R()) L.push(q % 3 === 1 ? [t, 0.05, 2900 * w(), 3300 * w(), 2800 * w(), 0.8, 0, 0, 0.3] : [t, 0.12, 1450 * w(), 1750 * w(), 1350 * w(), 1, 62, 170, 0.75]);
  else if (kind === 3) for (let q = 0, t = 0; q < 3 + k; q++, t += 0.25 + 0.08 * R()) L.push([t, 0.17, 2550 * w(), 3250 * w(), 2350 * w(), 1, 135, 420, 0.5]);
  else if (kind === 4) for (const o of [0, 1.15]) L.push([o, 0.16, 530, 575, 555, 0.7, 22, 9, 0.2], [o + 0.24, 0.42, 555, 610, 535, 1, 22, 12, 0.2], [o + 0.76, 0.2, 545, 570, 525, 0.7, 22, 9, 0.2]);
  else for (let q = 0; q < 8 + k; q++) L.push([q * 0.165, 0.075, 3000 * w(), 4400 * w(), 3500 * w(), 0.7 + 0.3 * min(1, q / 3), 0, 0, 0.1]);
  return notes(max(...L.map(q => q[0] + q[1])) + 0.08, L);
}
/** sparrows and mynas in one tree, many at once */
export function chatter() { const sec = 5, n = round(RATE * sec), d = new Float32Array(n), R = rng(77); for (let k = 0; k < 120; k++) { const at = floor(R() * n), f = 3000 + 2200 * R(), len = floor(RATE * (0.03 + 0.05 * R())), bend = (R() - 0.35) * 1600, g = 0.2 + 0.8 * R() * R(); let ph = 0; for (let i = 0; i < len; i++) { const u = i / len; ph += TAU * (f + bend * u + 250 * sin(TAU * 90 * i / RATE)) / RATE; d[(at + i) % n] += sin(ph) * sin(PI * u) ** 2 * g; } } return { data: level(d, 0.08), hz: 0 }; }
/** the answer of a street between houses: seconds of echo that die away */
export function echo(sec = 0.9) { const n = round(RATE * sec), out = [0, 1].map(c => { const d = new Float32Array(n), R = rng(101 + c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((R() * 2 - 1) - lp) * (0.55 - 0.4 * t); d[i] = lp * exp(-5.2 * t); } for (const [ms, g] of [[11, 0.7], [19, -0.5], [31, 0.45], [47, -0.35], [68, 0.28]]) { const i = floor((ms + c * 2.3) * RATE / 1000); if (i < n) d[i] += g * 2.2; } let s = 0; for (const v of d) s += v * v; const k = 1 / sqrt(s); for (let i = 0; i < n; i++) d[i] *= k; return d; }); return out; }
