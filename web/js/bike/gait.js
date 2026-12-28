// How a person walks, jogs, runs, stops and stands, for the player (bike/walk.js). A foot that stands is nailed to the ground in the world: heel first, then flat, then it rolls over the ball and leaves with the toes. So nothing slides, whatever his speed and however he turns.
// The other foot swings to where the next step will be needed. The hips ride over the standing leg (up in the middle of a step when walking, down when running), move to its side, sink a little on the other, turn with the leg in front; the chest turns against them, the arms go with the leg of the other side.
// Numbers: usual values for a man of 1.75 m (steps a minute, share of the time on the ground, angles of joints). Left foot = 0, right = 1. Local frame of the figure: x right, y up, z back.
const { sin, cos, min, max, abs, hypot, sqrt, atan2, PI } = Math, TAU = 2 * PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, ease = (r, dt) => 1 - Math.exp(-r * dt), wrap = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
const ANKLE = 0.09, HEEL = 0.055, BALL = 0.125, WIDE = 0.105, OUT = 0.11; // height of the ankle, heel behind it, ball before it, feet from the middle when he stands, toes outwards (rad)
/** metres of two steps */ export const stride = (v, r) => lerp(max(0.60, 1.15 * v ** 0.55), v / (1.26 + 0.052 * v), r);
/** share of a stride a foot is on the ground */ const duty = (v, r) => lerp(0.645 - 0.03 * v, 0.44 - 0.030 * v, r);
export class Gait {
  constructor() { this.phase = 0; this.r = 0; this.g = 0; this.f = [0, 1].map(i => ({ s: i ? 1 : -1, on: true, x: 0, y: 0, z: 0, h: 0, ax: 0, ay: ANKLE, az: 0, ah: 0, ap: 0, fix: 0, lx: 0, ly: 0, lz: 0, lh: 0, lp: 0, set: 0 })); this.hip = 0; this.steps = 0; this.first = true; this.out = { D: 0.6, L: 1.5 }; }
  /** both feet under him */
  reset(x, y, z, h) { for (const f of this.f) { this.#rest(f, x, z, h); f.y = y; f.on = true; f.set = f.fix = 0; f.start = false; f.ax = f.x; f.az = f.z; f.ay = y + ANKLE; f.ah = f.h; f.ap = 0; } this.hip = 0; this.first = false; this.go = false; }
  #rest(f, x, z, h) { const c = cos(h), s = sin(h); f.x = x + c * WIDE * f.s - s * 0.02; f.z = z + s * WIDE * f.s + c * 0.02; f.h = h + OUT * f.s; }
  /** the ankle of a foot that stands at (x, y, z, h) and is tipped by p: over the heel (p > 0, toes up) or over the ball (p < 0, heel up) */
  #roll(f, p) { const c = cos(p), s = sin(p), b = p > 0 ? -HEEL : BALL, dz = b - (b * c - ANKLE * -s), up = p > 0 ? ANKLE * c + HEEL * s : ANKLE * c + BALL * -s; f.ap = p; f.ah = f.h; f.ax = f.x + sin(f.h) * dz; f.az = f.z - cos(f.h) * dz; f.ay = f.y + up; }
  /** b: x, y (floor under him), z, h, vx, vz; floor(x, z) -> height of the ground there; step(strength) = a foot comes down */
  update(dt, b, floor, step) {
    const v = hypot(b.vx, b.vz), F = this.f; if (this.first || F.some(f => hypot(f.x - b.x, f.z - b.z) > 1.7 && f.on)) this.reset(b.x, b.y, b.z, b.h); const walk = v > 0.14; this.r += (ss(2.05, 2.75, v) - this.r) * ease(9, dt); const r = this.r, D = clamp(duty(v, r), 0.2, 0.7); this.g += ((walk ? min(1, v / 0.9) : 0) - this.g) * ease(walk ? 10 : 7, dt); const dx = walk ? b.vx / v : sin(b.h), dz = walk ? b.vz / v : -cos(b.h), fw = dx * sin(b.h) - dz * cos(b.h), aside = max(0, 1 - 1.25 * abs(fw)), L = stride(max(0.4, v), r) * (1 - 0.42 * aside) * (fw < 0 ? 1 + 0.22 * fw : 1), roll = clamp(fw * 1.6, -0.35, 1), W = lerp(0.058, 0.030, r) + 0.075 * aside; this.out.D = D; this.out.L = L; // to the side and backwards: short steps, legs apart
    const cx = cos(b.h), cz = sin(b.h), T = L / max(v, 0.4), ahead = D * L * lerp(0.415, 0.36, r);
    if (walk && !this.go) { // he sets off: the foot that is further back goes first
      this.go = true; const back = F.map(f => (f.x - b.x) * dx + (f.z - b.z) * dz), i = F[0].on !== F[1].on ? (F[0].on ? 1 : 0) : back[0] < back[1] - 0.02 ? 0 : 1; this.phase = (D + 0.02 - (i ? 0.5 : 0) + 1) % 1; }
    if (!walk && this.go) { this.go = false; for (const f of F) if (!f.on) { f.set = max(0.05, f.fix || (f.t ?? 0.4)); f.fix = 0; } }
    if (walk) this.phase = (this.phase + dt / T) % 1;
    if (!walk) for (const f of F) if (f.on) { const e = hypot(f.x - b.x, f.z - b.z); if (e > 0.60) { f.x = b.x + (f.x - b.x) * 0.60 / e; f.z = b.z + (f.z - b.z) * 0.60 / e; } } // he ran against something
    for (let i = 0; i < 2; i++) {
      const f = F[i]; if (walk) {
        f.set = 0; const q = (this.phase + (i ? 0.5 : 0)) % 1; if (q < D) {
          const a = ahead - q * L, ex = b.x + dx * a + cx * W * f.s, ez = b.z + dz * a + cz * W * f.s, eh = b.h + OUT * 0.6 * f.s; // where this foot should stand now
          if (f.on && !(F[1 - i].fix > 0)) { const e = hypot(f.x - ex, f.z - ez), w = abs(wrap(f.h - eh)); if (e > lerp(0.20, 0.30, r) || w > 0.8) { f.on = false; f.fix = 1e-3; f.lx = f.ax; f.ly = f.ay; f.lz = f.az; f.lh = f.ah; f.lp = f.ap; } } // he has turned or changed his mind: the foot does not wait for its turn but goes there with a quick small step
          if (f.fix > 0) { f.fix = min(1, f.fix + dt / lerp(0.20, 0.14, r)); const k = f.fix, e = k * k * (3 - 2 * k), y1 = floor(ex, ez) + ANKLE; f.ax = lerp(f.lx, ex, e); f.az = lerp(f.lz, ez, e); f.ah = f.lh + wrap(eh - f.lh) * e; f.ap = f.lp * (1 - e); f.ay = lerp(f.ly, y1, e) + 0.07 * sin(PI * k); if (k < 1) continue; f.fix = 0; f.on = true; f.x = ex; f.z = ez; f.h = eh; f.y = y1 - ANKLE; step(0.3); }
          if (!f.on) { f.on = true; f.x = ex; f.z = ez; f.h = eh; f.y = floor(ex, ez); this.steps++; step(lerp(0.30, lerp(0.55, 0.9, ss(3.6, 6.4, v)), r)); }
          const t = q / D, hs = lerp(0.36, 0.10, r) * roll, off = lerp(0.98, 1.08, r) * max(0, roll); const p = t < 0.15 ? hs * (1 - t / 0.15) ** 1.4 : t > lerp(0.56, 0.42, r) ? -off * ((t - lerp(0.56, 0.42, r)) / (1 - lerp(0.56, 0.42, r))) ** lerp(1.75, 1.45, r) : 0; this.#roll(f, p);
        } else {
          if (f.on || f.fix > 0) { f.on = false; f.fix = 0; f.lx = f.ax; f.ly = f.ay; f.lz = f.az; f.lh = f.ah; f.lp = f.ap; } const t = f.t = (q - D) / (1 - D), left = (1 - q) * T, X = b.x + b.vx * left + dx * ahead + cx * W * f.s, Z = b.z + b.vz * left + dz * ahead + cz * W * f.s, H = b.h + OUT * 0.6 * f.s, hs = lerp(0.36, 0.10, r) * roll, y1 = floor(X, Z) + ANKLE * cos(hs) + HEEL * sin(max(0, hs)), e = lerp(t * t * (3 - 2 * t), t ** 1.12, r * 0.5);
          f.ax = lerp(f.lx, X, e); f.az = lerp(f.lz, Z, e); f.ah = f.lh + wrap(H - f.lh) * e; const kick = lerp(0.045 * sin(PI * min(1, t * 1.25)) + 0.012 * sin(PI * t), lerp(0.20, 0.40, ss(3.2, 6.6, v)) * sin(PI * t ** 0.78), r); f.ay = lerp(f.ly, y1, ss(0, 1, t)) + kick * min(1, v / 1.2);
          f.ap = t < 0.5 ? lerp(f.lp - lerp(0, 0.38, r) * sin(PI * t * 1.4), lerp(0.02, -0.55, r), ss(0, 0.5, t)) : lerp(lerp(0.02, -0.55, r), hs, ss(0.5, 0.96, t));
        }
      } else if (f.on) this.#roll(f, f.ap * Math.exp(-dt * 14)); // the heel comes down
      if (!walk && !f.on) { // the last step, or a small one to turn on the spot
        if (f.set <= 0.06 && f.start !== true) { f.start = true; } const t0 = f.set; f.set = min(1, f.set + dt / 0.30); const R = this.R ??= {}; R.s = f.s; this.#rest(R, b.x, b.z, b.h); const k = clamp((f.set - t0) / max(1e-3, 1 - t0), 0, 1), y1 = floor(R.x, R.z) + ANKLE; f.ax = lerp(f.ax, R.x, k); f.az = lerp(f.az, R.z, k); f.ah += wrap(R.h - f.ah) * k; f.ap *= 1 - k; f.ay = lerp(f.ay, y1, k) + 0.05 * sin(PI * f.set) * (dt / 0.30) * 3; if (f.set >= 1) { f.on = true; f.x = R.x; f.z = R.z; f.h = R.h; f.y = y1 - ANKLE; f.set = 0; f.start = false; step(0.16); } }
    }
    if (!walk && F[0].on && F[1].on) { let w = null, bad = 0.055; for (const f of F) { const R = this.R ??= {}; R.s = f.s; this.#rest(R, b.x, b.z, b.h); const e = hypot(R.x - f.x, R.z - f.z) + 0.16 * max(0, abs(wrap(R.h - f.h)) - 0.30); if (e > bad) { bad = e; w = f; } } if (w) { w.on = false; w.set = 0.01; } }
    return this;
  }
}
