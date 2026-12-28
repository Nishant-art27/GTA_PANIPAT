// Sounds of the weapons, worked out on the Mac until the recorded ones are there (names as in data/work/flow/GANG_API.md; when city/recordings.js knows a name, that one is played).
import { has } from '../city/recordings.js';
const RATE = 24000, { sin, exp, min, max, PI, abs, round, floor, tanh, random } = Math;
const rnd = a => () => { a = (a * 16807) % 2147483647; return a / 2147483647; }, buf = s => new Float32Array(round(s * RATE)), level = (d, p) => { let m = 0; for (const v of d) m = max(m, abs(v)); for (let i = 0; i < d.length; i++) d[i] *= p / (m || 1); return d; };
/** crack, body, boom and what comes back from the houses. o = seconds and weights */
function shot(seed, { crack = 1, body = 1, boom = 1, f = 700, tail = 0.35, low = 62, len = 1.0 }) {
  const d = buf(len), R = rnd(seed); let l1 = 0, l2 = 0, b = 0, t1 = 0, hp = 0; const w = 2 * sin(PI * f / RATE), echo = [[0.047, 0.30], [0.083, 0.22], [0.141, 0.15], [0.23, 0.09]].map(([s, g]) => [round(s * RATE * (0.9 + 0.2 * R())), g]); let ph = 0;
  for (let i = 0; i < d.length; i++) { const t = i / RATE, n = R() * 2 - 1; hp = n - l1; l1 += (n - l1) * 0.55; l2 += w * b; const h = n - l2 - 0.75 * b; b += w * h; t1 += (n - t1) * (0.045 + 0.10 * exp(-t * 6)); ph += 2 * PI * (low + 150 * exp(-t * 34)) / RATE; d[i] = tanh(2.6 * (crack * hp * exp(-t / 0.0032) + body * b * 0.9 * exp(-t / 0.030) + boom * sin(ph) * exp(-t / 0.075) + tail * 2.4 * t1 * exp(-t / 0.19))); }
  const dry = d.slice(0, round(0.16 * RATE)); for (const [at, g] of echo) { let s = 0; for (let i = 0; i < dry.length && at + i < d.length; i++) { s += (dry[i] - s) * 0.18; d[at + i] += s * g; } } for (let i = 0, n = round(0.05 * RATE); i < n; i++) d[d.length - 1 - i] *= i / n; return level(d, 0.92);
}
/** little pieces of metal that touch: [seconds, pitch, weight, ring] */
function metal(sec, seed, hits) { const d = buf(sec), R = rnd(seed); for (const [at, f, a, k] of hits) { const i0 = floor(at * RATE); for (const [q, g] of [[1, 1], [1.62, 0.6], [2.43, 0.42], [3.9, 0.22]]) for (let i = 0; i0 + i < d.length && i < k * 7 * RATE; i++) d[i0 + i] += a * g * sin(2 * PI * f * q * i / RATE) * exp(-i / RATE / k); for (let i = 0; i0 + i < d.length && i < 0.02 * RATE; i++) d[i0 + i] += a * 0.9 * (R() * 2 - 1) * exp(-i / RATE / 0.0035); } return level(d, 0.7); }
const MAKE = {
  pistol: () => shot(11, { f: 900, boom: 0.8, tail: 0.28, len: 0.8 }), revolver: () => shot(23, { f: 640, boom: 1.15, tail: 0.38, low: 54, len: 1.0 }), shotgun: () => shot(37, { f: 420, crack: 0.75, body: 1.3, boom: 1.6, tail: 0.55, low: 46, len: 1.25 }), rifle: () => shot(41, { f: 1150, crack: 1.35, body: 1.15, boom: 1.0, tail: 0.46, low: 58, len: 1.2 }), smg: () => shot(53, { f: 1250, crack: 0.95, body: 0.9, boom: 0.55, tail: 0.18, low: 78, len: 0.45 }), katta: () => shot(67, { f: 520, crack: 1.1, body: 1.2, boom: 1.2, tail: 0.42, low: 50, len: 1.05 }),
  dry: () => metal(0.10, 3, [[0, 2500, 1, 0.006], [0.028, 1700, 0.5, 0.006]]), reload_out: () => metal(0.24, 5, [[0, 1500, 0.8, 0.008], [0.055, 900, 0.7, 0.012], [0.13, 2100, 0.35, 0.007]]), reload_in: () => metal(0.24, 7, [[0, 760, 0.6, 0.012], [0.072, 1350, 1, 0.010], [0.084, 2300, 0.6, 0.007]]), bolt: () => metal(0.34, 9, [[0, 1250, 0.8, 0.010], [0.05, 820, 0.5, 0.012], [0.155, 1650, 1, 0.012], [0.17, 2600, 0.5, 0.008]]), casing: () => metal(0.42, 13, [[0, 4300, 1, 0.030], [0.105, 4650, 0.55, 0.026], [0.17, 4500, 0.35, 0.022], [0.215, 4700, 0.2, 0.02]]),
  whizz: () => { const d = buf(0.24), R = rnd(17); let l = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length, w = 2 * sin(PI * (3800 - 2300 * t) / RATE), n = R() * 2 - 1; l += w * b; const h = n - l - 0.22 * b; b += w * h; d[i] = b * sin(PI * t) ** 3; } return level(d, 0.6); },
  hit_metal: () => metal(0.34, 19, [[0, 1900, 1, 0.022], [0.004, 3100, 0.7, 0.03], [0.012, 700, 0.8, 0.02]]), hit_wall: () => { const d = buf(0.30), R = rnd(29); let s = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE, n = R() * 2 - 1; s += (n - s) * 0.32; d[i] = n * exp(-t / 0.004) + 1.5 * s * exp(-t / 0.028) + (R() < 0.004 ? n * 0.8 * exp(-t / 0.09) : 0); } return level(d, 0.7); }, hit_ground: () => { const d = buf(0.26), R = rnd(31); let s = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE; s += (R() * 2 - 1 - s) * 0.14; d[i] = s * exp(-t / 0.035) + 0.4 * sin(2 * PI * 95 * t) * exp(-t / 0.03); } return level(d, 0.7); },
};
export function createSounds(ctx) {
  const jobs = Object.keys(MAKE), B = {}; let wait = 0; const o = { x: 0, y: 0, z: 0, gain: 1, rate: 1, ref: 3, cut: 20000 };
  const make = n => { if (B[n] || !MAKE[n]) return B[n]; const d = MAKE[n](), b = new AudioBuffer({ length: d.length, sampleRate: RATE, numberOfChannels: 1 }); b.copyToChannel(d, 0); return B[n] = b; };
  return { MAKE,
    /** makes one after the other while the game runs, 2 to 6 ms each */
    update(dt) { if (jobs.length && (wait -= dt) <= 0 && ctx.modules.sound?.mix) { wait = 0.25; make(jobs.shift()); } },
    /** ref = metres up to which it has its full strength; the farther away, the duller */
    play(n, x, y, z, gain = 0.5, ref = 3, rate = 0.96 + 0.08 * random()) {
      if (ctx.settings?.mute) return; const c = ctx.camera.position, d = Math.hypot(c.x - x, c.z - z); if (d > 420) return; if (has(n)) { ctx.events.emit('sfx', { name: n, x, y, z, gain: min(1.4, gain * 1.2), rate }); return; }
      const mix = ctx.modules.sound?.mix, b = B[n] ?? (mix && make(n)); if (!mix || !b) return; o.x = x; o.y = y; o.z = z; o.gain = gain; o.rate = rate; o.ref = ref; o.cut = max(500, 16000 * exp(-d / 85)); mix.shot(b, o);
    } };
}
