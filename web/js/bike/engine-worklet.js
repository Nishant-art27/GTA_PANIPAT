// Engine of whatever is driven. Written for a 350 cc four-stroke single, one bang every two turns; other engines have more cylinders (cyl), a higher or lower pipe (tone), diesel knock (knock) and a better silencer (soft).
// kind 1 = electric motor (whine of motor and gears), kind 2 = no engine, only the freewheel of a bicycle (rpm = clicks a minute). Each bang is a pressure pulse that runs through an exhaust pipe (delay line with a reflecting end),
// a silencer (resonances) and out. Load makes it hard and loud, a closed throttle makes it soft with small pops. Runs in the audio thread.
class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'rpm', defaultValue: 0, minValue: 0, maxValue: 8000, automationRate: 'k-rate' }, { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }, { name: 'run', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }, { name: 'cyl', defaultValue: 1, minValue: 1, maxValue: 8, automationRate: 'k-rate' }, { name: 'tone', defaultValue: 1, minValue: 0.2, maxValue: 3, automationRate: 'k-rate' }, { name: 'knock', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }, { name: 'soft', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }, { name: 'kind', defaultValue: 0, minValue: 0, maxValue: 2, automationRate: 'k-rate' }]; }
  constructor() {
    super(); const sr = sampleRate; this.rpm = 0; this.load = 0; this.run = 0; this.ph = 0; this.t = 9; this.amp = 0; this.seed = 1; this.pipe = new Float32Array(2048); this.pw = 0; this.lp = 0; this.lp2 = 0; this.n1 = 0; this.n2 = 0; this.tick = 0; this.tk = 0; this.dc = 0; this.pop = 0; this.o1 = 0; this.o2 = 0; this.c1 = 0; this.c2 = 0; this.kh = 1 - Math.exp(-2 * Math.PI * 170 / sr); this.kc = 1 - Math.exp(-2 * Math.PI * 750 / sr); this.jit = 0;
    this.k = 0; this.kn = 0; this.s1 = 0; this.s2 = 0; this.w1 = 0; this.w2 = 0; this.tone = 1; const bp = this.bp = (f, q, g) => { const w = 2 * Math.PI * f / sr, a = Math.sin(w) / (2 * q), n = 1 + a; return { b0: a / n, a1: -2 * Math.cos(w) / n, a2: (1 - a) / n, x1: 0, x2: 0, y1: 0, y2: 0, g }; };
    this.pipes(1); this.mech = [bp(2650, 7, 1), bp(4100, 9, 0.6)];
  }
  /** resonances of the exhaust, t = 1: motorbike, lower for the big pipe of a lorry */
  pipes(t) { const bp = this.bp; this.tone = t; this.res = [bp(58 * t, 1.5, 3.4), bp(96 * t, 1.9, 2.6), bp(168 * t, 2.4, 1.5), bp(290 * t, 2.6, 0.9), bp(530 * t, 2.2, 0.55), bp(1150 * t, 1.6, 0.30), bp(2300 * Math.min(t, 1.6), 1.3, 0.16)]; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 1073741823.5 - 1; }
  process(_, out, P) {
    const o = out[0][0], n = o.length, sr = sampleRate, R = P.rpm[0], L = P.load[0], G = P.run[0], T = P.tone[0], cyl = Math.max(1, Math.round(P.cyl[0])), KN = P.knock[0], SO = P.soft[0], kind = Math.round(P.kind[0]), back = Math.min(2000, Math.round(0.0062 / T * sr)); if (G < 0.001 && this.run < 0.001) { o.fill(0); return true; } if (Math.abs(T - this.tone) > 0.01) this.pipes(T); if (kind) return this.other(o, kind, R, L, G);
    for (let i = 0; i < n; i++) {
      this.rpm += (R - this.rpm) * 0.0009; this.load += (L - this.load) * 0.0012; this.run += (G - this.run) * 0.0006; const l = this.load, rpm = Math.max(120, this.rpm);
      this.ph += rpm / 120 * cyl / sr * (1 + this.jit); if (this.ph >= 1) { this.ph -= 1; this.t = 0; this.k = (this.k + 1) % cyl; const idle = rpm < 1500 ? 1 : 0; this.jit = this.rnd() * 0.035 * idle; this.amp = (0.34 + 0.66 * l) * (1 + this.rnd() * (idle ? 0.16 : 0.07)) * (cyl > 1 ? 0.72 * (1 + 0.12 * Math.cos(this.k * 2.4)) : 1); this.kn = KN * (0.55 + 0.45 * l) * (1 + 0.3 * this.rnd()); this.tick = 1; if (l < 0.05 && rpm > 2200 && this.rnd() > 0.35) this.pop = 0.5 + 0.4 * this.rnd(); }
      const w = this.rnd(), t = this.t; this.t += 1 / sr; const dur = 0.0042 + 2.4 / (rpm * (cyl > 1 ? 1.6 : 1)), x = t / dur; // the valve opens: a steep front, then suction
      let p = x < 1 ? Math.sin(Math.PI * Math.pow(x, 0.62)) * (1 - 0.25 * x) : x < 2.4 ? -0.42 * Math.sin(Math.PI * (x - 1) / 1.4) : 0; const hiss = Math.exp(-t * 55) * w * (0.10 + 0.34 * l); let s = this.amp * (p + hiss);
      if (this.pop > 0.02) { s += this.pop * w * 0.35; this.pop *= 1 - 260 / sr; }
      const r = this.pipe[(this.pw - back + 2048) & 2047]; this.lp += (r - this.lp) * 0.42; const y = s - this.lp * 0.46; this.pipe[this.pw] = y; this.pw = (this.pw + 1) & 2047; // open pipe end reflects with opposite sign
      let v = y * 0.30; for (const b of this.res) { const q = b.b0 * (y - b.x2) - b.a1 * b.y1 - b.a2 * b.y2; b.x2 = b.x1; b.x1 = y; b.y2 = b.y1; b.y1 = q; v += q * b.g; }
      const half = Math.abs(this.ph - 0.5) < rpm / 120 / sr ? 0.7 : 0; if (this.tick || half) { this.tk = this.tick ? 1 : half; this.tick = 0; } this.tk *= 1 - 900 / sr; const m = this.tk * w; let c = 0; for (const b of this.mech) { const q = b.b0 * (m - b.x2) - b.a1 * b.y1 - b.a2 * b.y2; b.x2 = b.x1; b.x1 = m; b.y2 = b.y1; b.y1 = q; c += q * b.g; } // tappets and timing chain
      this.n1 += (w - this.n1) * 0.12; const air = this.n1 * l * 0.10 * (0.5 + 0.5 * Math.cos(2 * Math.PI * (this.ph - 0.5))); v = v * (0.62 + 0.55 * l) + c * (0.55 + rpm / 9000) + air; /* what a small speaker can play: overtones of the thump and the chuff of the exhaust, strongest at idle, gone at full load */ const near = 1.50 * (1 - 0.8 * l) * (1 - 0.6 * Math.min(1, Math.max(0, (rpm - 1500) / 4000))), ov = Math.tanh(v * 5); this.o1 += (ov - this.o1) * this.kh; const e1 = ov - this.o1; this.o2 += (e1 - this.o2) * this.kh; this.c1 += (w * Math.exp(-t * 42) * this.amp - this.c1) * this.kc; this.c2 += (this.c1 - this.c2) * this.kh; v += near / cyl * ((e1 - this.o2) * 1.3 + (this.c1 - this.c2) * 3.50); if (this.kn > 0.004) { v += this.kn * (w * 0.5 + Math.sin(this.t * 7600) * 0.6) * 0.42; this.kn *= 1 - 520 / sr; } /* hard burning of a diesel */ if (SO > 0) { const q = 1 - 0.86 * SO; this.s1 += (v - this.s1) * q; this.s2 += (this.s1 - this.s2) * q; v = this.s2 * (1 + 0.5 * SO); } this.dc += (v - this.dc) * 0.0012; v -= this.dc; o[i] = Math.tanh(v * 1.05) * this.run * 0.8;
    } return true;
  }
  /** no pistons: electric motor or the freewheel of a bicycle */
  other(o, kind, R, L, G) {
    const n = o.length, sr = sampleRate; for (let i = 0; i < n; i++) {
      this.rpm += (R - this.rpm) * 0.0015; this.load += (L - this.load) * 0.0012; this.run += (G - this.run) * 0.0006; const r = this.rpm; let v = 0;
      if (kind === 1) { const f = r / 60, q = Math.min(1, r / 260); this.w1 = (this.w1 + f * 8 / sr) % 1; this.w2 = (this.w2 + f * 21.3 / sr) % 1; this.n1 += (this.rnd() - this.n1) * 0.2; v = q * ((0.10 + 0.16 * this.load) * Math.sin(6.28319 * this.w1) + (0.05 + 0.10 * this.load) * Math.sin(6.28319 * this.w2) + 0.05 * Math.sin(12.56637 * this.w2) + this.n1 * 0.05); }
      else if (r > 30) { this.ph += r / 60 / sr; if (this.ph >= 1) { this.ph -= Math.floor(this.ph); this.tk = 0.8 + 0.2 * this.rnd(); } this.tk *= 1 - 1500 / sr; const m = this.tk * this.rnd(); for (const b of this.mech) { const q = b.b0 * (m - b.x2) - b.a1 * b.y1 - b.a2 * b.y2; b.x2 = b.x1; b.x1 = m; b.y2 = b.y1; b.y1 = q; v += q * b.g * 0.8; } }
      o[i] = Math.tanh(v) * this.run * 0.8;
    } return true;
  }
}
registerProcessor('panipat-engine', Engine);
