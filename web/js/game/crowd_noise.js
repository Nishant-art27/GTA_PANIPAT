// What a crowd sounds like, worked out in code (no recordings): people clap, somebody whistles on two fingers. No Web Audio in here, so node can test it.
export const RATE = 24000;
const { sin, exp, PI, floor, max, min, round } = Math, rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
/** n people clap for `secs` seconds. Everybody has his own pace and his own hands; they begin one after the other and stop one after the other */
export function claps(secs = 2.6, n = 7, seed = 11) {
  const R = rng(seed), N = floor((secs + 0.3) * RATE), d = new Float32Array(N);
  for (let p = 0; p < n; p++) {
    const gap = 0.20 + 0.10 * R(), from = 0.35 * R(), to = secs - 0.9 * R(), hz = 850 + 1300 * R(), loud = 0.35 + 0.65 * R(); let t = from;
    while (t < to) {
      const f = hz * (0.93 + 0.14 * R()), r = exp(-PI * (420 + 260 * R()) / RATE), c = 2 * r * Math.cos(2 * PI * f / RATE), len = floor(0.045 * RATE), at = floor(t * RATE), fade = 0.010 + 0.006 * R(), g = loud * (0.8 + 0.4 * R()) * min(1, (t - from) * 3 + 0.4); let y1 = 0, y2 = 0;
      for (let i = 0; i < len && at + i < N; i++) { const x = (2 * R() - 1) * exp(-i / RATE / fade), y = x + c * y1 - r * r * y2; y2 = y1; y1 = y; d[at + i] += y * g * 0.16; } t += gap * (0.9 + 0.2 * R());
    }
  } return level(d, 0.75);
}
/** a whistle on two fingers: up, hold, away */
export function seeti(seed = 5) { const R = rng(seed), N = floor(0.95 * RATE), d = new Float32Array(N); let ph = 0; for (let i = 0; i < N; i++) { const t = i / RATE, f = t < 0.16 ? 1500 + 9500 * t : t < 0.62 ? 3020 + 60 * sin(2 * PI * 7 * t) : 3020 - 5200 * (t - 0.62), g = min(1, t / 0.03) * (t < 0.62 ? 1 : max(0, 1 - (t - 0.62) / 0.3)); ph += 2 * PI * f / RATE; d[i] = g * (sin(ph) + 0.18 * sin(2 * ph) + 0.22 * (2 * R() - 1) * g); } return level(d, 0.6); }
function level(d, top) { let m = 0; for (const x of d) m = max(m, Math.abs(x)); const k = top / (m || 1); for (let i = 0; i < d.length; i++) d[i] = round(d[i] * k * 1e6) / 1e6; return d; }
