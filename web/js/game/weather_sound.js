// The sound of the weather: rain on the street, rain on the roof above one's head, wind, thunder. Synthesised like everything else in bike/audio.js, and played on its bus, so volume and mute count for it too.
// Birds, crickets, bazaar and highway are not made here (bike/audio.js, city/sound.js); they read ctx.weather.rain and get quieter by themselves.
import * as REC from '../city/recordings.js';
const RATE = 32000, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** a loop whose end fades into its beginning */
function loop(sec, fn) { const n = Math.floor(sec * RATE), x = Math.floor(0.3 * RATE), raw = new Float32Array(n + x), b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: RATE }), d = b.getChannelData(0); fn(raw); d.set(raw.subarray(0, n)); for (let i = 0; i < x; i++) { const t = i / x; d[i] = raw[i] * Math.sqrt(t) + raw[n + i] * Math.sqrt(1 - t); } return b; }
/** single drops: short, bright ticks at random moments. f0..f1 Hz, many per second, how long one rings */
const drops = (many, f0, f1, ring) => d => { const N = Math.floor(many * d.length / RATE); for (let k = 0; k < N; k++) { let i = Math.floor(Math.random() * d.length); const f = f0 * (f1 / f0) ** Math.random(), a = (0.15 + 0.85 * Math.random() ** 3) * 0.5, q = Math.exp(-1 / (ring * (0.5 + Math.random()) * RATE)), w = 2 * Math.PI * f / RATE; let e = a, p = 0; while (e > 0.004 && i < d.length) { d[i++] += Math.sin(p) * e; p += w; e *= q; } } };
const hiss = d => { let a = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = 0.72 * a + 0.28 * w; d[i] = (w - a) * 0.32 + a * 0.38; } };
const brown = d => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { a = 0.996 * a + (Math.random() * 2 - 1) * 0.055; b = 0.93 * b + (Math.random() * 2 - 1) * 0.05; d[i] = a + b * 0.4; } };
/** thunder of a strike: first the nearest part of the bolt, then the rest of it, later and lower. near 0..1 */
function thunder(near) {
  const T = 5 + 4 * (1 - near) + Math.random() * 2, n = Math.floor(T * RATE), b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: RATE }), d = b.getChannelData(0), hits = []; let t = 0.02; const many = 9 + Math.floor(Math.random() * 7); for (let k = 0; k < many; k++) { hits.push([t, (0.45 + 0.75 * Math.random()) * Math.exp(-t * (0.42 + 0.25 * near)), 0.10 + 0.35 * Math.random() + t * 0.08]); t += Math.random() ** 1.6 * (0.55 + 0.9 * (1 - near)); if (t > T - 1) break; }
  let lp = 0, lp2 = 0; for (let i = 0; i < n; i++) { const s = i / RATE; let e = 0; for (const [at, g, len] of hits) if (s > at) { const q = s - at; e += g * Math.min(1, q * 60) * Math.exp(-q / len); } const w = Math.random() * 2 - 1, c = clamp(0.045 + 0.30 * near * Math.exp(-s * 5) - 0.006 * s, 0.012, 0.4); lp += (w - lp) * c; lp2 += (lp - lp2) * Math.min(1, c * 2.2); d[i] = lp2 * e * 2.6 / Math.sqrt(c * 3) * Math.min(1, (T - s) / 0.8); }
  if (near > 0.45) for (let i = 0; i < RATE * 0.09; i++) d[Math.floor(0.018 * RATE) + i] += (Math.random() * 2 - 1) * Math.exp(-i / RATE * 45) * (near - 0.45) * 1.5; // the crack of a close one
  let top = 0; for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > top) top = a; } if (top > 0) for (let i = 0; i < n; i++) d[i] *= 0.9 / top; return b;
}
export class WeatherSound {
  constructor(ctx) { this.ctx = ctx; this.S = null; this.ready = false; this.queue = []; this.t = 0; }
  /** the loops, while the loading screen is there: a quarter of a second of work that must not come with the first drop */
  prepare() { try { this.buf = { hiss: loop(4.3, hiss), tick: loop(5.9, drops(520, 2300, 6800, 0.0016)), roof: loop(4.7, drops(260, 190, 720, 0.011)), wind: loop(6.7, brown), far: thunder(0.15), mid: thunder(0.5), close: thunder(1) }; this.ready = true; } catch (e) { console.info('weather: no sound', e.message); } }
  #start(ac, bus) {
    const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; }, filt = (type, f, q, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }, play = (b, to, rate = 1) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * b.duration * 0.8); return s; }, B = this.buf, S = this.S = { ac, bus };
    const out = S.out = gain(0, bus); S.open = filt('lowpass', 15000, 0.4, out); S.hiss = gain(0, S.open); const made = play(B.hiss, S.hiss); /* a recorded rain takes its place, as loud as it was, when it is there */ REC.want(['amb_rain'], ac).then(([L]) => { const b = L?.[0]; if (!b) return; REC.match(b, B.hiss); play(b, S.hiss); made.stop(); this.real = true; }).catch(e => console.info('rain:', e.message)); S.tick = gain(0, S.open); play(B.tick, S.tick, 0.94); S.roof = gain(0, out); play(B.roof, filt('lowpass', 1500, 0.5, S.roof)); play(B.roof, filt('lowpass', 900, 0.5, S.roof), 0.71);
    S.wind = gain(0, out); S.windF = filt('bandpass', 380, 0.55, S.wind); play(B.wind, S.windF); S.howl = gain(0, out); S.howlF = filt('bandpass', 640, 5.5, S.howl); play(B.hiss, S.howlF, 0.6); S.thunder = gain(1, bus); S.thF = filt('lowpass', 9000, 0.3, S.thunder);
  }
  /** a strike so many metres away, a = direction seen from above relative to the view, -1 left .. 1 right */
  strike(metres, side = 0) { this.queue.push([metres / 343, metres, clamp(side, -1, 1)]); }
  /** st: { rain, wind, roof 0..1 (something above the head), car 0..1 (sits in a closed car) } */
  update(dt, st) {
    const A = this.ctx.modules.audio; if (!this.S) { if (!this.ready || !A?.bus || !A.ac) return; this.#start(A.ac, A.bus); } const S = this.S, now = S.ac.currentTime, at = (p, v, k = 0.35) => p.setTargetAtTime(v, now, k);
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; q[0] -= dt; if (q[0] > 0) continue; this.queue.splice(i, 1); const near = clamp(1.15 - q[1] / 2600, 0, 1), b = near > 0.72 ? this.buf.close : near > 0.32 ? this.buf.mid : this.buf.far, s = S.ac.createBufferSource(), g = S.ac.createGain(), p = S.ac.createStereoPanner(); s.buffer = b; s.playbackRate.value = 0.86 + Math.random() * 0.26; g.gain.value = (0.22 + 0.68 * near) * (1 - 0.35 * st.car); p.pan.value = q[2] * 0.6; s.connect(g).connect(p).connect(S.thF); s.onended = () => { g.disconnect(); p.disconnect(); }; s.start(); }
    this.t -= dt; if (this.t > 0) return; this.t = 0.12; const r = st.rain, w = st.wind, shut = Math.max(st.car, st.roof), T = performance.now() / 1000, gust = 0.72 + 0.28 * Math.sin(T * 0.53) * Math.sin(T * 0.21 + 1.3) + 0.12 * Math.sin(T * 1.7);
    at(S.out.gain, 1); at(S.open.frequency, 15000 * (1 - shut) ** 2 + 1500 * st.roof + 700 * st.car + 300, 0.25); at(S.hiss.gain, (0.80 * r ** 0.85) * (1 - 0.35 * shut)); at(S.tick.gain, Math.min(0.62, 1.05 * r ** 0.55) * (1 - 0.45 * shut)); at(S.roof.gain, r ** 0.7 * (1.30 * st.car + 0.70 * st.roof));
    const v = Math.max(0, w - 0.24) / 0.76; at(S.wind.gain, 0.85 * v * gust * (1 - 0.6 * shut), 0.5); at(S.windF.frequency, 240 + 330 * w * gust, 0.6); at(S.howl.gain, 0.16 * Math.max(0, v - 0.35) * gust ** 3 * (1 - 0.7 * shut), 0.6); at(S.howlF.frequency, 480 + 380 * gust, 0.8);
  }
  save() { return null; }
}
export { thunder, loop, hiss, drops, brown };
