// How every vehicle drives. Real laws, friendly driver: the forces are physical (core/physics.js), the numbers of each vehicle are in handling.js, and the "driver" in here works wheel, pedals, gears and balance the way a good one would.
// Pure maths (no three.js), so tools can run it without a browser: new VehiclePhysics(ctx, 'swift').step(dt, input)
// One fixed clock: 120 steps a second, whatever the screen does. The picture shows the pose between the last two steps, so the ride is the same, and just as smooth, at 30, 60 or 144 frames a second.
// Frame: heading = compass radians, forward = (sin h, -cos h) in x,z; right = (cos h, sin h). lean > 0 leans right, pitch > 0 lifts the nose. v = speed forwards, u = speed to the right, r = turning to the right (rad/s).
import { G, AIR, mu, roll } from '../core/physics.js';
import { Collision, contact } from '../core/collision.js';
import { handling, latAt } from './handling.js';
export const H = 1 / 120, VMAX = 200 / 3.6, HARD = 35 / 3.6; // one step (s), top speed of the rider's own motorbike, closing speed that throws a two-wheeler over
const SOLID = 0.36; // a road surface that is so much higher than the vehicle is a wall (m). Less than the step wheels can climb (0.4 in height()), so nobody slips under a low bridge
const SOFT = -3; // id of people and dogs in traffic.hitTest: they are knocked aside, never a wall and never something to pass through
export const RF = 0.331, RR = 0.325;                          // wheels of the rider's own motorbike
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const toward = (v, to, by) => v < to ? Math.min(to, v + by) : Math.max(to, v - by), ease = r => 1 - Math.exp(-r * H);
/** everything that is being pushed about at this moment. Whoever makes a step first takes all of them along, so they push each other too */
const MATES = new Set(); let inMates = false, root = null;
/** those that nobody looks after once a picture (the boleros of a road block): their clock, their rest, their picture */
export const lone = fn => { for (const q of MATES) if (q.ahead > 0) { fn(q, q.ahead); q.ahead = 0; if (q.calm > 0.3) MATES.delete(q); } };
export const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// ---- tyre: share of the grip it gives at slip angle x (1 = the angle where it holds most). Rises steeply, then stays: a tyre at its limit never lets go suddenly
const TC = 1.35, TB = Math.tan(Math.PI / 2 / TC), tyre = x => x >= 1 ? 1 : Math.sin(TC * Math.atan(TB * x)), untyre = q => Math.tan(Math.asin(Math.min(q, 0.97)) / TC) / TB;
// ---- unevenness of a surface (m). It belongs to the place: the rear wheel meets the same bump a moment after the front wheel
const ROUGH = { asphalt: 0.0055, concrete: 0.0050, paver: 0.0085, dirt: 0.017 };
const cell = (i, j) => { let n = Math.imul(i, 0x1f123bb5) ^ Math.imul(j, 0x27d4eb2d); n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n ^= n >>> 13; return (n >>> 0) / 2147483648 - 1; };
const wave = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(cell(i, j), cell(i + 1, j), a), lerp(cell(i, j + 1), cell(i + 1, j + 1), a), b); };
const bumps = (x, z) => wave(x * 0.13, z * 0.13) + 0.45 * wave(x * 0.45 + 9, z * 0.45) + 0.16 * wave(x * 1.6, z * 1.6 + 5);

/** A ramp is solid: road surfaces higher than a step but too low to pass under push a circle out, sideways or back to where there is headroom. Moves c, returns the normal or null. */
const RAMP = { nx: 0, nz: 0, depth: 0 }, UP = e => e.elev || e.bridge;
export function rampPush(ground, c, r, y, step = 0.42, head = 2.3) {
  let best = 0; ground.each(c.x, c.z, (i, sy, d, t, k, beyond) => {
    if (sy <= y + step || sy >= y + head || beyond > r + 1) return; /* the piece of road behind or ahead is not here: on a slope it is higher and would push */ const e = ground.edges[i]; if (!e.elev && !e.bridge) return; const p = e.pts, ax = p[k], az = p[k + 2], dx = p[k + 3] - ax, dz = p[k + 5] - az, L = Math.hypot(dx, dz) || 1, g = (p[k + 4] - p[k + 1]) / L, side = e.w / 2 + r - d, back = Math.abs(g) > 0.004 ? (y + head - sy) / Math.abs(g) : 1e9;
    const m = Math.min(side, back); if (m <= best) return; best = m; if (side <= back && d > 0.01) { RAMP.nx = (c.x - ax - dx * t) / d; RAMP.nz = (c.z - az - dz * t) / d; } else { const q = Math.sign(g) || 1; RAMP.nx = dx / L * q; RAMP.nz = dz / L * q; } RAMP.depth = Math.min(m, 0.6);
  }, r); if (!best) return null; c.x += RAMP.nx * RAMP.depth; c.z += RAMP.nz * RAMP.depth; return RAMP;
}

const NONE = { steer: 0, gas: 0, brake: 0, hard: 0 }, POSE = ['x', 'z', 'h', 'y', 'Y', 'P', 'R', 'slope', 'bank', 'lean', 'bar', 'odo', 'wf', 'wr', 'sf', 'sr', 'wh']; // what the picture shows between two steps
export class VehiclePhysics {
  /** spec: 'own' = the rider's motorbike, or a name or an entry of traffic/types.js. p: where speed, position ... are published (ctx.player while somebody drives) */
  constructor(ctx, spec = 'own', p = ctx.player) {
    const s = handling(spec), q = s.track / 2, W = (o, side, i, n) => ({ o, q: side, i, k: s.axle[i].k / n, c: s.axle[i].c / n, load: s.axle[i].load / n, stop: s.axle[i].load / n / G * 1400, sag: s.axle[i].sag, travel: s.axle[i].travel, g: 0, road: 0, round: 0, t: 0, vm: 0, v: 0, h: 0, x: 0, n: 0, on: true, out: { y: 0, off: false, near: null } });
    Object.assign(this, { ctx, p, spec: s, two: s.two, hl: s.hl, hw: s.hw, tall: s.tall, hits: [], thrown: [], sf: { x: 0 }, sr: { x: 0 }, down: null, fell: false, acc: 0, N: [0, 0], still: 9 });
    this.wheels = s.two ? [W(s.a, 0, 0, 1), W(-s.b, 0, 1, 1)] : s.three ? [W(s.a, 0, 0, 1), W(-s.b, -q, 1, 2), W(-s.b, q, 1, 2)] : [W(s.a, -q, 0, 2), W(s.a, q, 0, 2), W(-s.b, -q, 1, 2), W(-s.b, q, 1, 2)]; this.f = this.wheels[0]; this.r = this.wheels[this.wheels.length - 1];
    { const f = s.hl - s.hw, n = Math.max(2, Math.ceil(2 * f / (s.hw * 1.5)) + 1); this.dots = Array.from({ length: n }, (_, i) => f - 2 * f * i / (n - 1)); } // circles along the body, for people, cows and ramps
    this.b = Object.fromEntries([...POSE, 'v', 'u', 'r', 'vy', 'wp', 'wR', 'kick', 'kickV', 'barV', 'whV'].map(k => [k, 0])); this.a = {}; this.o = {}; this.list = []; this.mid = {}; this.own = { T: s.T, type: s.name, id: -100, x: 0, y: 0, z: 0, heading: 0, pitch: 0, lean: 0, dist: 0, steer: 0, brake: 0, ind: 0, seed: 0.5, fade: 1, pit: 0, rol: 0, hev: 0, v: 0 };
    this.#set(p.pos.x, p.pos.z, p.heading ?? 0, p.pos.y ?? 0, 0);
  }
  get v() { return this.b.v; } set v(x) { this.b.v = x; } get u() { return this.b.u; } set u(x) { this.b.u = x; } get yaw() { return this.b.r; }
  /** Put the vehicle somewhere, upright and standing still. drop = metres above the ground to be let go from. */
  place(x, z, heading, y, drop = 0) { this.#set(x, z, heading ?? this.p.heading, y ?? 0, drop); this.publish(); return this; }
  #set(x, z, heading, y, drop) {
    const b = this.b, S = Math.sin(heading), C = Math.cos(heading); let g = this.ctx.ground.at(x, z, y); if (y - g.y > 0.1 || g.edge < 0) { const m = this.height(x, z, y, this.mid); if (m.y > g.y && !m.off) g = m; } for (const k in b) b[k] = 0; b.x = x; b.z = z; b.h = wrap(heading);
    Object.assign(this, { down: null, gas: 0, brk: 0, rev: 0, back: false, revT: 0, hard: false, hold: false, k: 0, ay: 0, leanV: 0, steer: 0, steerV: 0, held: 0, side: 0, dl: 0, gear: 0, shiftT: 0, shiftDir: 0, sinceShift: 9, shifted: 0, drive: 0, push: 0, accel: 0, rpm: this.spec.idle, load: 0, spin: 0, lock: 0, skid: 0, skidNow: 0, impact: 0, landing: 0, scrape: 0, air: drop > 0, airT: 0, blockT: 9, offT: 0, fall: 0, deepT: 0, was: 0, pad: 0, foot: 1, still: 9, wag: 0, wagA: 0, wagT: 0, wedge: null, surface: g.surface, edge: g.edge, onRoad: g.onRoad });
    for (const w of this.wheels) { let q = this.ctx.ground.at(x + S * w.o + C * w.q, z - C * w.o + S * w.q, g.y, 0.5).y; if (g.y - q > 0.1) q = this.height(x + S * w.o + C * w.q, z - C * w.o + S * w.q, g.y, w.out).y; w.g = w.road = w.t = Math.abs(q - g.y) < 0.5 ? q : g.y; w.v = w.vm = 0; w.on = !drop; w.n = drop ? 0 : w.load; w.h = w.g + drop; w.x = w.sag; w.round = 0; w.out.off = false; } this.N[0] = this.spec.axle[0].load; this.N[1] = this.spec.axle[1].load;
    this.#plane(); b.Y = b.y; b.P = b.slope; b.R = this.two ? 0 : b.bank; this.#plane(); this.acc = 0; for (const k of POSE) this.a[k] = b[k];
  }
  /** is there room for the vehicle? Walls, houses, ramps, cows and other vehicles count, people do not: they step aside */
  fits(x, z, heading, y = 0, slack = 0.02) { const L = this.free ??= []; let n = this.#walls(L, x, z, heading, y); n = this.#others(L, n, x, z, heading, y); for (let i = 0; i < n; i++) if (L[i].depth > slack) return false; return true; }
  /** somebody ran into the vehicle while it stood: jx, jz = push in kg m/s. Then step(dt, { hold: true }) until resting */
  nudge(jx, jz) { const b = this.b, m = this.spec.m, S = Math.sin(b.h), C = Math.cos(b.h); b.v += clamp((jx * S - jz * C) / m, -6, 6); b.u += clamp((jx * C + jz * S) / m, -4, 4); this.still = 0; }
  get resting() { const b = this.b; return !this.down && Math.abs(b.v) + Math.abs(b.u) + Math.abs(b.r) < 0.01 && Math.abs(b.vy) < 0.02; }
  /** Ground under a wheel that is at height y. Never lets go of a flyover: beyond the edge of its deck it says off = true and keeps the height of the deck. */
  height(x, z, y, out) {
    const ground = this.ctx.ground, g = ground.at(x, z, y, 0.4), drop = y - g.y; out.surface = g.surface; out.edge = g.edge; out.onRoad = g.onRoad; out.y = g.y; out.off = false; out.near = null; if (drop <= 0.1 && g.edge >= 0) return out;
    const n = out.n ??= {}; let over = 2.6; ground.each(x, z, (i, sy, d, t, k) => { const e = ground.edges[i], o = d - e.w / 2, p = e.pts; if (o >= over || !UP(e) || Math.abs(sy - y) > 1.7) return; over = o; n.edge = i; n.d = d; n.y = sy; n.x = p[k] + (p[k + 3] - p[k]) * t; n.z = p[k + 2] + (p[k + 5] - p[k + 2]) * t; }, 2.6); // the raised road whose edge is closest, and how far beyond its carriageway we are
    if (over < 2.6 && n.y > 0.02 && n.y - y < 0.6 && y - n.y < 0.15 && this.#strip(n, x, z)) { if (n.y > g.y) { out.y = n.y; out.edge = n.edge; out.onRoad = true; out.surface = ground.edges[n.edge].surface; } return out; }
    if (drop > 0.5 && !(this.fall > 0)) { const m = over < 2.6 ? n : ground.nearest(x, z, 24, y, UP); if (m && m.y > 0.4 && Math.abs(m.y - y) < 1.7) { out.off = true; out.near = m; out.y = m.y; } } return out;
  }
  /** Is (x, z) between the carriageway of a raised road and its parapet? This footpath carries wheels too: the ground module knows only the first 1.4 m of it, and none where the road is lower than 0.3 m */
  #strip(n, x, z) {
    const h = this.ctx.ground.edges[n.edge].w / 2 - 0.1, d = n.d; if (d <= h) return false; const X = (x - n.x) / d, Z = (z - n.z) / d, r = this.ctx.collision.raycast?.(n.x + X * h, n.y + 0.6, n.z + Z * h, n.x + X * (h + 2.6), n.y + 0.6, n.z + Z * (h + 2.6), 0, 'roads:') ?? 1; /* short pieces count: parapets have some of 0.2 m */ return r < 1 && h + r * 2.6 > d - 0.05;
  }
  /** One frame of the game. input: {steer -1..1, gas 0..1, brake 0..1 (backs up when the vehicle stands), hard 0..1 (Space: everything that stops), hold (stop and stay), analog} */
  step(dt, input) {
    if (!(dt > 0)) return; if (!inMates) this.run = 0; this.led = input.rest ? Math.max(0, (this.led ?? 0) - dt) : 0.3; const p = this.p, o = this.o; if (Math.abs(p.pos.x - o.x) + Math.abs(p.pos.z - o.z) > 0.05) this.#set(p.pos.x, p.pos.z, p.heading, p.pos.y, 0); // moved from outside without place(): start from there
    this.hits.length = this.thrown.length = 0; this.impact = this.landing = 0; this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc > H - 1e-9) { this.acc -= H; for (const k of POSE) this.a[k] = this.b[k]; this.#tick(input); } this.publish();
  }
  /** What this vehicle has struck moves in the same small steps as it does, or it would run into it again and again until the picture is over. Only the one that struck it last moves it, and never further than real time:
   *  q.ahead = seconds it has been moved on in this picture (cars.update counts from zero again). Whoever has a driver of his own (police, a race, the wheel of the player) has got the push and does the rest himself */
  #mates() {
    inMates = true; root = this; for (const q of MATES) { if (q.phys === this || q.by !== this) continue; if (q.phys?.led > 0 || q.calm > 0.3) { MATES.delete(q); continue; } if (q.ahead > this.run - H * 0.5) continue; q.tick(H); q.ahead += H; } inMates = false;
  }
  #tick(I) {
    const b = this.b, v0 = b.v; this.blockT += H; this.run += H; if (MATES.size && !inMates) this.#mates(); this.scrape *= 0.928; this.skidNow = 0;
    if (this.down) { if (b.wh > 0) b.wh = Math.max(0, b.wh - 2.2 * H); b.whV = 0; this.#slide(); this.#move(NONE); } else { this.#hands(I); this.#forces(); this.#move(I); } this.#springs(); if (!this.down) this.#pose();
    this.airT = this.air ? this.airT + H : 0; this.skid += (this.skidNow - this.skid) * ease(14); this.accel += ((b.v - v0) / H - this.accel) * ease(10); this.still = Math.abs(b.v) < 0.05 && !this.down ? this.still + H : 0;
  }
  // ------------------------------------------------------------------------------------------------------------------------- the driver
  /** Keys are on or off, hands and feet are not. A tap is a small correction, holding the key turns on; the faster, the calmer. */
  #hands(I) {
    const s = this.spec, b = this.b, av = Math.abs(b.v); let w = lerp(s.hand[0], s.hand[1], sstep(2, 28, av)), want = clamp(I.steer || 0, -1, 1);
    if (I.analog) want = Math.sign(want) * Math.abs(want) ** 1.5; else { const side = Math.sign(want); if (side !== this.side) { this.side = side; this.held = 0; } this.held = Math.min(1, this.held + H * w / 3); want *= s.fine + (1 - s.fine) * this.held * this.held * (3 - 2 * this.held); } if (b.wh > 0.04) want *= 1 - 0.55 * Math.min(1, b.wh / 0.4); // on the rear wheel it only leans a little
    if (want * this.steer <= 0) w *= 1.2; this.steerV += (w * w * (want - this.steer) - 2 * w * this.steerV) * H; this.steer = clamp(this.steer + this.steerV * H, -1, 1); // a hand follows without ever overshooting
    this.up = !!I.up && (s.two && s.engine !== 'legs' || s.kind === 'tractor') && !I.hold; // Shift: the front wheel off the ground
    // pedals: quickly to the middle, then squeezed
    const hold = !!I.hold, hard = !hold && I.hard > 0.5, gas = hold ? 0 : I.gas, brake = hold ? 1 : Math.max(I.brake, I.hard || 0), wantBack = !hold && !hard && I.brake > 0.1 && gas < 0.1 && b.v < 0.2 && !this.air; this.revT = wantBack ? (this.revT || (this.braked ? 0 : 0.22)) + H : 0; this.back = wantBack && (this.revT > 0.3 || b.v < -0.3); this.braked = I.brake > 0.1; /* braked to a stop: a moment's rest first. Pressed while it stands: at once */
    this.hard = hard; this.hold = hold; this.gas = toward(this.gas, gas, H * (gas < this.gas ? 6 : (I.analog ? 9 : 5.5))); const stop = this.back ? 0 : b.v < -0.3 && gas > 0.1 ? Math.max(brake, 0.6 * gas) : brake; this.brk = toward(this.brk, stop, H * (stop < this.brk ? 12 : hard ? 18 : this.brk < 0.7 ? 14 : 6)); /* a finger is on the lever all the time: 70 % after a twentieth of a second */ this.rev = toward(this.rev, this.back ? I.brake : 0, H * (this.back ? 4 : 6));
  }
  /** engine and automatic gearbox -> force at the wheels (N) for the present throttle, engine braking included */
  #engine(av) {
    const s = this.spec, b = this.b, g0 = this.gear; let F, x, dip = 1; this.sinceShift += H;
    if (s.geared) {
      if (this.shiftT > 0) { this.shiftT = Math.max(0, this.shiftT - H); dip = 1 - 0.08 * Math.sin(Math.PI * this.shiftT / s.shift) ** 2; }
      else if (this.sinceShift > 0.4) { const r = av / s.vg[g0], up = 0.50 + 0.46 * this.gas, dn = 0.20 + 0.22 * this.gas + (this.brk > 0.1 ? 0.08 : 0), d = r > up && g0 < s.vg.length - 1 && this.gas > 0.05 && b.v > 0 ? 1 : r < dn && g0 > 0 ? -1 : 0; if (d) { this.gear += d; this.shiftDir = this.shifted = d; this.shiftT = s.shift; this.sinceShift = 0; } }
      const vg = s.vg[this.gear]; x = av / vg; const slip = this.gear === 0 ? 0.30 + 0.25 * this.gas : 0; F = s.power / Math.sqrt(Math.sqrt(s.knee ** 4 + av ** 4)); /* one smooth curve over all gears: constant push up to the knee, then constant power. The gears are there for the ear */ this.#rev(s.peak * (this.gas > 0.02 || av > 1 ? Math.max(x, this.gas > 0.02 ? slip : 0) : 0) + (this.air ? 1200 * this.gas : 0), dip < 1 ? 9 : 16);
    } else { x = av / s.top; F = Math.min(s.push, s.power / Math.max(av, 1)); if (s.engine === 'legs' && av < 1.5) F = Math.max(F, s.m * (0.35 + G * (roll(this.surface) + clamp(Math.sin(b.slope), 0, 0.32))) * (1 - sstep(0.8, 1.5, av))); /* too steep or too soft for the pedals, or a kerb: gets off and pushes, at walking pace */ this.#rev(s.engine === 'cvt' ? s.peak * (av < 0.3 && this.gas < 0.02 ? 0 : 0.30 + 0.32 * this.gas + 0.38 * x) : s.peak * x, 7); }
    const down = 1 - 0.75 * sstep(0.008, 0.03, -b.slope); this.load = this.gas > 0.02 ? this.gas * dip : 0; // downhill the driver lets it roll
    if (this.blockT < 0.3 && av < 1.5) F *= 0.55; // something stands in the way: nobody presses against it with full power
    return F * this.gas * dip - Math.sign(b.v) * s.m * s.drag * (0.35 + 0.9 * x) * clamp(1 - this.gas * 8, 0, 1) * sstep(0.4, 2.5, av) * down;
  }
  #rev(to, rate) { this.rpm += (clamp(to, this.spec.idle, this.spec.peak * 1.1) - this.rpm) * ease(rate); }
  // ------------------------------------------------------------------------------------------------------------------------- forces on the road
  #forces() {
    const s = this.spec, b = this.b, { v, u, r } = b, m = s.m, L = s.wb, av = Math.abs(v), S = Math.sign(v), grip = mu(this.surface) * s.grip, up = s.two ? Math.cos(b.lean) : 1, Nf = this.N[0] * up, Nr = this.N[1] * up, N = Nf + Nr, hard = this.hard, loose = sstep(0.09, 0.19, Math.abs(Math.atan2(u - s.b * r, Math.max(av, 1.5)))), lock = this.lock = hard && av > 1.6 ? this.brk * (1 - loose) : 0; // Space locks the rear wheels; when the tail has stepped out a little (loose, 5 to 11 degrees) the rear brake lets go and the tyres catch it
    // ---- steering: the driver asks for a curve that the vehicle can hold at this speed, so the wheel turns less the faster it goes, and a little less while braking
    const k = this.steer * Math.min(s.k0, Math.min(latAt(s, av), 0.86 * grip * G) * (1 - 0.25 * this.brk - 0.15 * lock) / Math.max(v * v, 0.01)), q = Math.abs(k) * v * v / (grip * G), room = Math.sqrt(1 - Math.min(0.88, (hard ? 1 : 1.35) * q * q)); this.k = k;
    const some = S > 0 ? sstep(1, 4, av) : 0, own = q * m * G / L, pull = (share, n) => Math.sqrt(Math.max(0.3, 1 - (share * this.drive / s.hold / (grip * n + 1)) ** 2)), pf = s.drive === 'front' ? 1 : s.drive === 'all' ? Nf / (N + 1) : 0, qf = own * s.b / Math.max(Nf, 0.35 * m * G * s.b / L) / pull(pf, Nf), qr = own * s.a / Math.max(Nr, 0.35 * m * G * s.a / L) / s.rear / pull(1 - pf, Nr), ar = Math.sign(k) * untyre(qr) * s.slipR, more = Math.atan2(u - s.b * r, Math.max(av, 1.5)) + ar, slip = some * (Math.sign(k) * untyre(qf) * s.slipF - ar + more * sstep(0.008, 0.045, Math.abs(more))); /* what tyres need on top of the geometry, with the load on each axle now (full throttle at 150 km/h makes the front light) and the grip the engine leaves for the side; more = the tail is further out than the curve explains: steer into it */ this.dl = toward(this.dl, clamp(Math.atan(k * L) + slip, -s.lock, s.lock), 3.2 * H); const d = this.dl, cd = Math.cos(d), sd = Math.sin(d);
    // ---- along: engine, brakes, air, slope. What the curve needs of the grip is not there for them
    const on = N > 0 ? 1 : 0, held = s.drive === 'front' ? Nf : s.drive === 'all' ? N : Nr, way = this.back ? -1 : 1, climb = way * Math.sin(b.slope), most = Math.max(0.95 * s.hold * grip * held * room, on * m * (0.5 + G * (clamp(climb, 0, 0.4) + roll(this.surface))) * (1 - sstep(1, 2.2, av))); /* at walking pace there is always enough to get out of a hole or off an edge: people push */ let F = this.back ? -m * ((s.kg > 5000 ? 2.0 : 3.4) + G * clamp(-Math.sin(b.slope), 0, 0.4)) * this.rev * clamp((s.back - av) / 0.8, 0, 1) : this.#engine(av); if (this.back) { this.gear = 0; this.#rev(s.peak * (0.2 + 0.25 * this.rev), 8); this.load = 0.3 * this.rev; }
    this.spin = on && most > 0 ? clamp((F / most - 1.3) / 0.7, 0, 1) : 0; this.drive += (clamp(F, -most, most) - this.drive) * ease(this.back ? 9 : 16); const bite = s.bite * grip, share = this.brk * (hard ? s.hard : s.stop) * (hard || this.hold ? 1 : lerp(0.72, 1, sstep(0, 1.2, av))), Bf = bite * Nf * Math.min(share, 0.98 * room), Br = bite * Nr * lerp(Math.min(share, 0.98 * room) * (1 - 0.85 * loose), 0.8, lock); // the driver eases off a little just before it stands
    const parked = on && av < 0.6 && (!this.back && this.gas < 0.02 || way * b.v <= 0.02 && climb > 0 && way * this.drive < m * G * (climb + roll(this.surface))) ? G * m * (this.back ? 0.45 : 0.25) : 0, /* standing; uphill the brake holds until the engine pulls, in reverse too */ drag = roll(this.surface) * N + 0.5 * AIR * s.cda * v * v, stop = Bf + Br + parked;
    // ---- across: both axles are held by their tyres. Solved for the end of the step (implicit), so it stays calm at walking pace and at 200 km/h
    const uf = u + s.a * r, lat = uf * cd - v * sd, Vf = Math.max(Math.abs(v * cd + uf * sd), 1.5), ur = u - s.b * r, Vr = Math.max(av, 1.5), xf = Math.abs(lat) / Vf / s.slipF, xr = Math.abs(ur) / Vr / s.slipR, soft = TC * TB, left = (X, n) => n > 0 ? Math.sqrt(Math.max(0.2, 1 - (X / (grip * n)) ** 2)) : 0;
    const dr = this.drive / s.hold, Xf = (s.drive === 'front' ? dr : s.drive === 'all' ? dr * Nf / (N || 1) : 0) - S * Bf / s.bite, Xr = (s.drive === 'front' ? 0 : s.drive === 'all' ? dr * Nr / (N || 1) : dr) - S * Br / s.bite;
    const hr = grip * s.rear * Nr * (lock ? lerp(left(Xr, Nr), 0.16, lock) : left(Xr, Nr)), kr = hr * (xr > 1e-4 ? tyre(xr) / xr : soft) / s.slipR / Vr; let kf = grip * Nf * left(Xf, Nf) * (xf > 1e-4 ? tyre(xf) / xf : soft) / s.slipF / Vf;
    if (lat * ur > 0) { const most = (hr * s.b + s.Iz * 3 * (1 - loose)) / s.a, now = kf * Math.abs(lat); if (now > most) kf *= most / now; } // the front never pulls harder to the side than the tail can follow: this is what a driver does by steering into a slide
    const K = kf * cd * cd, Q = kf * cd * v * sd, A = m / H + K + kr, B = K * s.a - kr * s.b + m * v, C = K * s.a - kr * s.b, D = s.Iz / H + K * s.a * s.a + kr * s.b * s.b, e = m * u / H + Q, f = s.Iz * r / H + s.a * Q, det = A * D - B * C, u1 = (e * D - B * f) / det; let r1 = (A * f - C * e) / det; const Ff = -kf * ((u1 + s.a * r1) * cd - v * sd), Fr = -kr * (u1 - s.b * r1);
    this.ay = (Ff * cd + Fr) / m; // The heading follows the path. Turning beyond what the driver asked for (a hit, a slide) is caught, and once the tail steps out by some 7 degrees it may not turn faster than the path does: no spins
    { const ask = k * v; let lo = Math.min(0, ask) - 0.07, hi = Math.max(0, ask) + 0.07; if (v > 2) { const path = this.ay / v, tail = Math.atan2(u1 - s.b * r1, v); hi = Math.min(hi, path + (0.13 + tail) * 5); lo = Math.max(lo, path - (0.13 - tail) * 5); if (lo > hi) lo = hi = (lo + hi) / 2; } r1 -= (r1 - clamp(r1, lo, hi)) * ease(on ? this.blockT < 0.3 ? 5 : 18 : 0.8); } b.u = u1; b.r = r1;
     this.skidNow = !on ? 0 : Math.max(lock * sstep(1.5, 5, av), sstep(1.05, 2.2, Math.max(xf, xr)) * sstep(1.5, 4, Math.hypot(u, v)), this.gas > 0.6 && av < 6 && this.surface === 'dirt' ? 0.45 * this.spin : 0);
    // ---- engine and slope move it, brakes and drag can only slow it down to a stand
    let v1 = v + (this.drive - m * G * Math.sin(b.slope) * on - Ff * sd) / m * H + u1 * r1 * H; const by = (stop + drag) / m * H, was = v1; v1 = Math.abs(v1) <= by ? 0 : v1 - Math.sign(v1) * by; this.push += (((this.drive * on + (v1 - was) * m / H * (stop + drag > 0 ? stop / (stop + drag) : 0)) / m) - this.push) * ease(30);
    if (v1 > s.top - 1.2 && v1 > v) v1 = Math.min(v1, v + ((s.top - v) / 0.35 + 0.02) * H); b.v = v1; // the throttle eases off, so the top speed is reached gently and never passed
    b.odo += b.v * H; b.wf += b.v / RF * H; b.wr += (lock > 0.5 ? 0 : b.v / RR * H) + this.gas * H * 9 * (this.air ? 1 : this.spin);
  }
  // ------------------------------------------------------------------------------------------------------------------------- moving and hitting things
  #move(I) {
    const s = this.spec, b = this.b, px = b.x, pz = b.z, ph = b.h, L = this.list, hm = b.h + b.r * H / 2, S = Math.sin(hm), C = Math.cos(hm);
    // a rider who stands with the nose against something walks the bike round with the feet
    if (this.two) { const st = Math.abs(I.steer || 0) > 0.3 && this.blockT < 0.35 && Math.abs(b.v) < 0.7 && (I.gas > 0.1 || I.brake > 0.1) ? Math.sign(I.steer) * 0.62 : 0; this.pad += (st - this.pad) * ease(st ? 5 : 12); if (Math.abs(this.pad) > 1e-3) b.h += this.pad * H; }
    b.x += (S * b.v + C * b.u) * H; b.z += (S * b.u - C * b.v) * H; b.h += b.r * H; const rx = b.x, rz = b.z, rh = b.h; let room = Math.hypot(b.v, b.u) * H * 1.6 + 2.5 * H, deep = 0, rim = false, grazed = false; // out of a wall as far as we came in; anything deeper (a wall that was not there before) pushes us out gently
    this.body = 0; for (let pass = 0; pass < 6; pass++) {
      let n = this.deepT > 1.5 ? 0 : this.#walls(L, b.x, b.z, b.h, b.y); n = this.#others(L, n, b.x, b.z, b.h, b.y); deep = 0; let c = null; for (let i = 0; i < n; i++) if (!(rim && L[i].kind === 'edge') && (!c || L[i].depth > c.depth)) c = L[i]; if (!c) break; deep = c.depth; if (deep < 5e-4 && c.id !== SOFT) break;
      let w = 0, x = 0, z = 0; for (let i = 0; i < n; i++) { const k = L[i]; if (k.nx * c.nx + k.nz * c.nz < 0.98 || rim && k.kind === 'edge') continue; const q = Math.max(0, k.depth - deep + 0.012); w += q; x += k.x * q; z += k.z * q; } // a side that lies flat against a wall is pushed in its middle and not turned
      if (c.graze > 0 && c.id !== SOFT && Math.abs(b.v) > 2 && !grazed) { grazed = true; b.v *= 1 - 0.6 * c.graze; this.scrape = Math.max(this.scrape, 0.6); } // it scrapes past
      if (c.kind === 'edge') { const out = Math.max(0, -((S * b.v + C * b.u) * c.nx + (S * b.u - C * b.v) * c.nz)), by = Math.min(deep, (out * 1.6 + 2.5) * H); this.#strike(c, x / w, z / w); b.x += c.nx * by; b.z += c.nz * by; rim = true; deep = 0; continue; } // the edge of a deck is no wall: back onto the road, but gently
      if (this.#strike(c, x / w, z / w) > 2.2 && c.id === SOFT) { this.thrown.push(c.x, c.z); continue; } let by = Math.min(deep + 1e-4, c.id === SOFT ? Math.hypot(b.v, b.u) * H * 1.6 + 0.6 * H : room + Math.hypot(c.vx, c.vz) * H * 1.6); if (c.body) { const k = s.m / (s.m + c.body.m); c.body.shift(-c.nx * by * k, -c.nz * by * k); by *= 1 - k; } /* both make room, the lighter one more */ room = Math.max(0, room - by); b.x += c.nx * by; b.z += c.nz * by;
    }
    if (deep > 0.02 && this.deepT <= 1.5) { // no place without a contact: wedged in. What pushes us out on one side pushes us into something on the other
      const q = this.wedge ??= { w: 1e9, o: 1e9 }, w1 = this.#deepest(b.x, b.z, b.h), o1 = this.#beside(b.x, b.z, b.h), w0 = this.#deepest(px, pz, ph), o0 = this.#beside(px, pz, ph), ok = (w, o) => (w <= Math.max(0.02, Math.min(q.w, w0) + 1e-3) || w < w0 - 1e-6) && (o <= Math.max(0.02, Math.min(q.o, o0) + 1e-3) || o < o0 - 1e-6); let w = w1, o = o1; if (q.at) { q.w += Math.max(0, w0 - q.at[0]); q.o += Math.max(0, o0 - q.at[1]); } // it may go wherever nothing gets deeper than it was: along the gap or out of it. What came closer by itself since the last step (a car that pushes in) does not count against us
      if (!ok(w1, o1)) { w = this.#deepest(rx, rz, rh); o = this.#beside(rx, rz, rh); if (ok(w, o)) { b.x = rx; b.z = rz; b.h = rh; } else { b.x = px; b.z = pz; b.h = ph; w = w0; o = o0; this.#jam(); } } q.w = Math.min(q.w, w); q.o = Math.min(q.o, o); q.at = [w, o]; this.was = w;
    } else { this.was = 0; this.wedge = null; }
    if (this.body) { const k = Math.max(0, 1 - this.body * H / (Math.hypot(b.v, b.u) || 1)); b.v *= k; b.u *= k; }
    this.deepT = this.was > 0.05 ? this.deepT + H : deep > 0.02 && this.deepT > 1.5 ? this.deepT : 0; if (this.deepT > 1.5) { b.v = clamp(b.v, -2.5, 2.5); if (!this.#walls(L, b.x, b.z, b.h, b.y)) this.deepT = 0; } // something was put on top of us: walk out of it
    this.#deck(px, pz, ph);
  }
  /** the way ahead is narrower than the vehicle: like driving into a wall */
  #jam() {
    const b = this.b, w = Math.hypot(b.v, b.u); if (w < 1) { b.v = b.u = b.r = 0; return; } const S = Math.sin(b.h), C = Math.cos(b.h), k = contact(this.list, 0), x = (S * b.v + C * b.u) / w, z = (S * b.u - C * b.v) / w; k.nx = -x; k.nz = -z; k.depth = 0; k.x = b.x + x * this.spec.hl; k.z = b.z + z * this.spec.hl; k.vx = k.vz = 0; k.mass = Infinity; k.kind = 'gap'; k.id = -1; this.#strike(k, k.x, k.z);
  }
  /** how far a pose reaches into walls (m) */
  #deepest(x, z, h) { const L = this.list, n = this.#walls(L, x, z, h, this.b.y); let d = 0; for (let i = 0; i < n; i++) if (L[i].depth > d && L[i].kind !== 'edge') d = L[i].depth; return d; }
  /** the same for other vehicles and animals */
  #beside(x, z, h) { const L = this.list, n = this.#others(L, 0, x, z, h, this.b.y); let d = 0; for (let i = 0; i < n; i++) if (L[i].id !== SOFT && L[i].depth > d) d = L[i].depth; return d; }
  /** contacts with houses, walls, poles, ramps and the edge of a deck */
  #walls(L, x, z, h, y) {
    const s = this.spec, { collision, ground } = this.ctx, S = Math.sin(h), C = Math.cos(h), c = this.mid; let n = collision.boxHits?.(x, z, h, s.il, s.iw, s.rad, y, s.tall, L, 0) ?? 0; if (n && L === this.list && this.#loosen(n, S, C)) n = collision.boxHits(x, z, h, s.il, s.iw, s.rad, y, s.tall, L, 0);
    let ramp = false; const tilt = L === this.free ? 0 : Math.tan(this.b.slope), low = y + SOLID - Math.abs(tilt) * s.hl, top = y + Math.max(2.3, s.tall + 0.2) + Math.abs(tilt) * s.hl; /* compared with the floor of the vehicle where it touches: the tail of a bus that drives down a ramp is higher than its middle */
    ground.each(x, z, (i, sy) => { if (sy > low && sy < top) ramp = true; }, s.hl + s.hw);
    if (ramp) for (const o of this.dots) { const cx = c.x = x + S * o, cz = c.z = z - C * o, w = rampPush(ground, c, s.hw, y + tilt * o, SOLID, Math.max(2.3, s.tall + 0.2)); if (w) { const k = contact(L, n++); k.nx = w.nx; k.nz = w.nz; k.depth = w.depth; k.x = cx - w.nx * s.hw; k.z = cz - w.nz * s.hw; k.kind = 'ramp'; k.id = -1; k.vx = k.vz = 0; k.mass = Infinity; } }
    if (L === this.list) for (const w of this.wheels) { const e = w.out.off && w.out.near; if (!e) continue; const wx = x + S * w.o + C * w.q, wz = z - C * w.o + S * w.q, dx = e.x - wx, dz = e.z - wz, d = Math.hypot(dx, dz) || 1, by = d - ground.edges[e.edge].w / 2 - 1.39; if (by <= 0) continue; const k = contact(L, n++); k.nx = dx / d; k.nz = dz / d; k.depth = by; k.x = wx; k.z = wz; k.kind = 'edge'; k.id = -1; k.vx = k.vz = 0; k.mass = Infinity; } // the edge of a deck works like a kerb
    return n;
  }
  /** Parked vehicles, carts and shop goods of the city are walls until somebody drives into them. Then they become bodies with a weight (vehicles.js loosen()): asked before the push is worked out, so that nobody is stopped by a wall that was a bicycle */
  #loosen(n, S, C) {
    const cars = this.ctx.modules?.bike?.cars, b = this.b; if (!cars?.loosen) return false; const vx = S * b.v + C * b.u, vz = S * b.u - C * b.v; let any = false;
    for (let i = 0; i < n; i++) { const k = this.list[i], e = k.from; if (!e || e.firm || -(vx * k.nx + vz * k.nz) < 0.25) continue; if (e.w[e.i + 5] - b.y > 2.4) { e.firm = true; continue; } if (cars.loosen(k, b.y)) any = true; }
    return any;
  }
  /** contacts with other vehicles (box against box), people and animals */
  #others(L, n, x, z, h, y) {
    const T = this.ctx.modules?.traffic; if (!T) return n; const s = this.spec, S = Math.sin(h), C = Math.cos(h), sim = T.sim;
    if (sim?.list) for (let q = 0; q < 2; q++) for (const v of (q ? sim.still : sim.list) ?? []) {
      const dx = v.x - x, dz = v.z - z, R = s.hl + s.hw + (v.rad ?? 6.5) + 0.3; if (dx * dx + dz * dz > R * R || Math.abs(v.y - y) > 2.2 || v === this.own || v.id === this.own.id || v.driven) continue; const t = v.T, from = n;
      n = Collision.boxBox(x, z, h, s.il, s.iw, s.rad, v.x, v.z, v.fx, v.fz, t.len / 2, t.hw, L, n); if (t.tow && v.tx !== undefined) n = Collision.boxBox(x, z, h, s.il, s.iw, s.rad, v.tx, v.tz, Math.sin(v.th), -Math.cos(v.th), t.tow.len / 2, t.tow.w / 2, L, n);
      for (let i = from; i < n; i++) { const k = L[i]; k.kind = t.name; k.id = v.id; k.vx = v.fx * (v.v || 0) + v.fz * (v.kn || 0); k.vz = v.fz * (v.v || 0) - v.fx * (v.kn || 0); k.mass = t.kg; if (v.body) k.body = v.body; else if (v.id >= 0) k.sim = v; }
    }
    if (T.hitTest) for (const o of this.dots) { const t = T.hitTest(x + S * o, z - C * o, s.hw, y); if (!t?.hit || sim?.list && (t.id >= 0 || t.id <= -10)) continue; let pin = false; if (t.id === SOFT) { if (L !== this.list) continue; const w = this.#lies(T, x + S * o, z - C * o); pin = !!w?.down.pin; if (w && !pin && Math.hypot(this.b.v, this.b.u) > 2.2) { this.body = 5; continue; } if (!pin && this.#gone(t, x + S * o, z - C * o)) continue; } const k = contact(L, n++); k.nx = t.nx; k.nz = t.nz; k.depth = t.depth ?? 0.05; k.x = x + S * o - t.nx * s.hw; k.z = z - C * o - t.nz * s.hw; k.kind = t.kind ?? 'body'; k.id = t.id ?? -1; k.vx = t.vx || 0; k.vz = t.vz || 0; k.mass = pin ? 5000 : t.mass || 1000; }
    return n;
  }
  /** Somebody who was knocked over already. traffic/walkers.js pushes him along and out to the side, we lose speed as long as we touch him (this.body, m/s2): the same at every frame rate. At walking pace, or with a wall behind him (down.pin), he is solid */
  #lies(T, x, z) { for (const w of T.life?.walk ?? []) if (w.down && Math.abs(w.x - x) < 4 && Math.abs(w.z - z) < 4 && Math.hypot(w.x + Math.sin(w.h) * 0.85 * w.down.way - x, w.z - Math.cos(w.h) * 0.85 * w.down.way - z) < this.spec.hw + 1.1) return w; return null; }
  /** People and dogs do not push a vehicle, and whoever was hit in this picture is on the way already (traffic moves them once per picture, we take several steps in that time: it must stay one hit at every frame rate) */
  #gone(t, x, z) { const b = this.b, S = Math.sin(b.h), C = Math.cos(b.h), own = -((S * b.v + C * b.u) * t.nx + (S * b.u - C * b.v) * t.nz); if (own < 0.02 || own + (t.vx || 0) * t.nx + (t.vz || 0) * t.nz < 0.02) return true; for (let i = 0; i < this.thrown.length; i += 2) if (Math.hypot(this.thrown[i] - x, this.thrown[i + 1] - z) < 1.6 + this.spec.hw) return true; return false; }
  /** Momentum exchange at the point (x, z) where we touch c. Head-on it stops, along a wall it slides on, a hit at a corner turns the vehicle a little: never a spin */
  #strike(c, x, z) {
    const s = this.spec, b = this.b, S = Math.sin(b.h), C = Math.cos(b.h), m = s.m, I = s.Iz * (s.two ? 3 : 1.8), { nx, nz } = c, tx = -nz, tz = nx, rx = x - b.x, rz = z - b.z; let vx = S * b.v + C * b.u, vz = S * b.u - C * b.v, Q = c.body;
    const meet = () => { const wx = Q ? Q.vx - Q.w * (z - Q.z) : c.vx, wz = Q ? Q.vz + Q.w * (x - Q.x) : c.vz; return [vx - b.r * rz - wx, vz + b.r * rx - wz]; }; let [cx, cz] = meet(), hit = -(cx * nx + cz * nz); if (c.id !== SOFT || hit < 2.2) this.blockT = 0; if (hit <= 0) return 0;
    if (!Q && c.id <= -20) Q = c.body = this.ctx.modules.bike?.cars?.bodyOf?.(c.id) ?? null; if (c.sim && hit > (c.sim.T.two ? 1.4 : 4.2)) { Q = c.body = this.ctx.modules.bike?.cars?.free?.(c.sim, hit) ?? null; if (Q) { c.sim = null; [cx, cz] = meet(); hit = -(cx * nx + cz * nz); if (hit <= 0) return 0; } } // a hard one: it leaves its lane and is a body like any other
    const wasX = vx, wasZ = vz; // the mass of both, and how easily both turn when they are hit at this point
    const M = Q ? Q.m : c.mass, wn = rx * nz - rz * nx, wt = rx * tz - rz * tx, qn = Q ? (x - Q.x) * nz - (z - Q.z) * nx : 0, qt = Q ? (x - Q.x) * tz - (z - Q.z) * tx : 0, soft = c.id === SOFT, back = (soft && hit < 2.2 || c.id === -2 ? 0 : 1 / M) + (Q ? qn * qn / Q.I : 0), im = 1 / m + back, J = (hit > 1.5 ? 1.12 : 1) * hit / (im + wn * wn / I);
    const vt = cx * tx + cz * tz, F = clamp(-vt / (im + wt * wt / I + (Q ? qt * qt / Q.I : 0)), -0.25 * J, 0.25 * J), jx = J * nx + F * tx, jz = J * nz + F * tz, jolt = soft ? 1.12 * hit / (1 + m / M) : J / m, most = Math.max(s.two ? 1.2 : Q && Q.m > 0.4 * m ? 2.2 : 1.5, Math.abs(b.r));
    vx += jx / m; vz += jz / m; b.v = vx * S - vz * C; b.u = vx * C + vz * S; b.r = clamp(b.r + (J * wn + F * wt) / I, -most, most); if (Q) { Q.push(-jx, -jz, x, z, hit); Q.by = inMates ? root : this; if (!(Q.phys?.led > 0)) MATES.add(Q); } else if (c.id >= 0) this.ctx.modules.traffic.impact?.(c.id, -jx, -jz); if (!soft) this.scrape = Math.max(this.scrape, Math.min(1, Math.abs(vt) / 12));
    if (hit > 0.9) { this.impact = Math.max(this.impact, soft ? Math.min(1.5, jolt) : jolt); /* a person: felt, but no crash of metal (that starts at 1.6 in bike.js) */ this.hits.push({ v: hit, jolt, nx, nz, kind: c.kind, id: c.id, x, z, jx: -jx, jz: -jz, body: Q, key: c.from?.key ?? '' }); const along = nx * S - nz * C, side = nx * C + nz * S; const long = s.two ? 1 : 0.8 / s.wb; b.wp += clamp(along * jolt * 0.16 * long, -1.6 * long, 1.6 * long); if (s.two) b.kickV += clamp(side * jolt * 0.30, -2.4, 2.4); else b.wR -= clamp(side * jolt * 0.14, -1.2, 1.2) / s.w; } // a hit makes it nod, a short vehicle more than a long one
    if (s.two && hit > HARD && jolt > 4.5) { /* what his rider needs to fly on by himself: bike/fall.js */ this.threw = { vx: wasX, vz: wasZ, nx, nz, hit, jolt }; this.tip(Math.sign(-(nx * C + nz * S)) || (b.lean < 0 ? -1 : 1), vx, vz); } return hit;
  }
  /** Nobody falls off a flyover: what lies more than half a metre lower is no way on. */
  #deck(px, pz, ph) {
    const b = this.b, m = this.height(b.x, b.z, Math.max(b.y, this.air ? b.Y - 0.1 : -1e9), this.mid); this.offT = m.off ? this.offT + H : 0;
    if (this.offT > 0.5) { this.fall = 1.5; this.offT = 0; } if (this.fall > 0) { this.fall -= H; this.surface = m.surface; this.edge = m.edge; this.onRoad = m.onRoad; return; } // whoever is still over nothing after half a second is let go and falls
    if (this.airT > 6) { const v = b.v; this.#set(b.x, b.z, b.h, 0, 0); b.v = v * 0.5; return; }
    if (!m.off && !this.air && b.y - m.y > 0.5 && b.y - m.y < 30) { b.x = px; b.z = pz; b.h = ph; b.v *= -0.05; b.u = b.r = 0; this.blockT = 0; }
    if (m.off) { this.edge = m.near.edge; this.onRoad = true; } else { this.surface = m.surface; this.edge = m.edge; this.onRoad = m.onRoad; }
  }
  // ------------------------------------------------------------------------------------------------------------------------- up and down
  /** The body on its springs and dampers above the wheels. Tyres only push, never pull: over a crest or a breaker taken fast the wheels let go. */
  #springs() {
    const s = this.spec, b = this.b, S = Math.sin(b.h), C = Math.cos(b.h), av = Math.hypot(b.v, b.u), rough = (ROUGH[this.surface] ?? 0.017) * sstep(0.2, 5, av), joint = this.surface === 'concrete' ? 0.006 * sstep(1, 5, av) : 0, m = s.m; let sum = 0, tp = 0, tr = 0, any = false; this.N0 = this.N1 = 0;
    for (const w of this.wheels) {
      const x = b.x + S * w.o + C * w.q, z = b.z - C * w.o + S * w.q, g = this.height(x, z, w.on ? w.g : Math.max(w.h, w.g), w.out); let t = g.y + bumps(x, z) * rough; const e = av > 4 && !g.off ? this.ctx.ground.edges[g.edge] : null; w.round += ((e && UP(e) ? this.#round(x, z, g.y, av, S, C) : 0) - w.round) * ease(20); t += w.round; if (joint) { const q = (((b.odo + w.o) % 4.5) + 4.5) % 4.5; if (q < 0.28) t += Math.sin(q / 0.28 * Math.PI) * joint; } // joints of a concrete road
      w.vm += (clamp((t - w.t) / H, -6, 6) - w.vm) * ease(6); w.t = t; if (Math.abs(t - w.road) > 1) { w.road = t; w.v = 0; } else { const most = (clamp(0.42 * av, 0.8, 2.4) + Math.abs(w.vm)) * H, y = clamp(w.road + (t - w.road) * Math.min(1, (av * 9 + 8) * H), w.road - Math.max(most, 1.6 * H), w.road + most); w.v = clamp((y - w.road) / H, -3, 2.7); w.road = y; } w.g = g.y; // a wheel rolls up a kerb and the tyre wraps round it, it does not jump
      const y = b.Y + b.P * w.o - b.R * w.q, vy = b.vy + b.wp * w.o - b.wR * w.q; w.x = w.sag + w.road - y; if (w.x <= 0) { w.on = false; w.n = 0; continue; } if (!w.on && vy < -0.6) this.landing = Math.max(this.landing, -vy); w.on = any = true;
      const dv = w.v - vy, over = w.x - w.travel; w.n = Math.max(0, w.k * w.x + (dv > 0 ? 0.8 : 1.25 + 1.5 * sstep(0.4, 0.95, w.x / w.travel)) * w.c * clamp(dv, -2.6, 2.6) + (over > 0 ? w.stop * over : 0)); { const fast = vy - w.vm - 1.1; if (fast > 0) w.n *= Math.max(0, 1 - fast * 3); } /* a step or a breaker never throws the frame into the air */ sum += w.n; tp += w.n * w.o; tr -= w.n * w.q; if (w.i) this.N1 += w.n; else this.N0 += w.n;
    }
    this.air = !any; const q = ease(16); this.N[0] += (this.N0 - this.N[0]) * q; this.N[1] += (this.N1 - this.N[1]) * q; if (this.air) this.N[0] = this.N[1] = 0; const corner = s.two && any ? G * (1 / Math.cos(b.lean) - 1) : 0, ay = sum / m - G - corner; // in a curve the springs of a two-wheeler carry more
    b.Y += b.vy * H + 0.5 * ay * H * H; b.vy += ay * H; b.wp += (tp + (any ? m * (this.push > 0 ? 0.7 * this.push : s.two && this.push < -6 ? -6 + 0.22 * (this.push + 6) : this.push) * s.cg * s.squat : 0)) / s.Ip * H; if (this.air) b.wp *= 0.99; b.P += b.wp * H; // exact for free fall
    if (!s.two) { b.wR += (tr - s.bar * (b.R - b.bank) - s.rollC * b.wR + (any ? m * G * s.arm * b.R - m * (this.ay || 0) * s.arm : 0)) / s.Ir * H; b.R = clamp(b.R + b.wR * H, -0.3, 0.3); }
    for (const w of this.wheels) { const pen = w.road + w.sag - (w.travel + 0.03) - (b.Y + b.P * w.o - b.R * w.q); if (pen <= 0) continue; b.Y += pen / 2; b.P += pen / 2 / w.o; const ve = b.vy + b.wp * w.o, up = Math.min(w.v, Math.max(0, w.vm) + (s.two ? (w.i ? 0.42 : 0.62) * s.wb : 1.1)); if (ve < up) { b.vy += (up - ve) * 0.55; b.wp += (up - ve) * 0.45 / w.o; b.v *= 1 - Math.min(0.02, pen * 0.4); } } // travel used up: the frame cannot go lower, and the blow takes a little speed
    b.P = clamp(b.P, -0.7, 0.7); this.#plane();
  }
  /** Ramps are straight pieces in the map, real ones are rounded where the slope changes. So the wheels follow the mean height over half a second of way (some cm beside what is drawn): nobody takes off at the top of a flyover */
  #round(x, z, y, av, S, C) {
    const G0 = this.ctx.ground, L = Math.min(18, av * 0.45); let sum = 0; for (let i = 1; i < 4; i += 2) { const d = L * i / 8, most = 0.1 * d + 0.06, a = G0.at(x + S * d, z - C * d, y + 0.1, 0.5).y - y; if (Math.abs(a) > most) continue; const b = G0.at(x - S * d, z + C * d, y + 0.1, 0.5).y - y; if (Math.abs(b) <= most) sum += (a + b) / 4; } return sum;
  }
  /** bottoms of the wheels, on the road or hanging at the end of their travel. From them: height, slope and bank of the vehicle, and how far each axle is squeezed */
  #plane() {
    const b = this.b, s = this.spec; let hf = 0, hr = 0, hl = 0, hR = 0, xf = 0, xr = 0; const n = s.two || s.three ? 1 : 2; for (const w of this.wheels) { const y = b.Y + b.P * w.o - b.R * w.q; w.h = w.on ? w.road : y - w.sag; if (w.i) { hr += w.h / (s.two ? 1 : 2); xr += (w.h - y) / (s.two ? 1 : 2); } else { hf += w.h / n; xf += (w.h - y) / n; } if (w.q < 0) hl += w.h; else if (w.q > 0) hR += w.h; }
    b.slope = Math.atan2(hf - hr, s.wb); b.bank = s.two ? 0 : Math.atan2(hl - hR, s.track * (s.three ? 1 : 2)); b.y = hr + (hf - hr) * s.b / s.wb; b.sf = xf; b.sr = xr;
  }
  /** the front in the air: a motorbike or scooter with Shift and gas, a tractor too, slowly and heavily. Drawn on top of the ride: the springs below go on as if all wheels rolled */
  #nose() {
    const b = this.b, big = !this.spec.two; if (!this.up && !(b.wh > 0)) return; const go = this.up && !this.air && !this.back && this.brk < 0.05 && this.gas > 0.3 && b.v > (big ? 0.7 : 2.6) && b.v < 32 && Math.abs(b.lean) < 0.45 && Math.abs(b.slope) < 0.2; this.whT = (this.whT ?? 0) + H;
    const to = go ? (big ? 0.34 + 0.20 * sstep(1, 7, b.v) : 0.40 + 0.18 * sstep(3, 11, b.v)) + 0.035 * Math.sin(this.whT * 2.3) + 0.02 * Math.sin(this.whT * 5.1) : 0, [k, c] = big ? go ? [7, 4.6] : [17, 3.2] : go ? [24, 9] : [34, 4.5]; b.whV += ((to - b.wh) * k - b.whV * c) * H; b.wh = Math.min(0.75, b.wh + b.whV * H);
    if (b.wh <= 0) { if (b.whV < -0.5) { b.wp += b.whV * 0.40; this.landing = Math.max(this.landing, -b.whV * (big ? 1.5 : 0.8)); } b.wh = b.whV = 0; }
  }
  /** lean, handlebar and feet of a two-wheeler */
  #pose() {
    const s = this.spec, b = this.b, av = Math.abs(b.v); if (!s.two) { b.bar = this.dl; this.foot = 0; if (s.kind === 'tractor') this.#nose(); return; }
    b.kickV += (-52 * b.kick - 11 * b.kickV) * H; b.kick += b.kickV * H; { this.wagA += ((this.lock > 0.5 ? 0.030 * sstep(3, 9, av) : 0) - this.wagA) * ease(9); this.wagT = this.wagA > 1e-4 ? this.wagT + H : 0; const now = this.wagA * Math.sin(this.wagT * 9 + 0.785), d = now - this.wag; this.wag = now; if (d) { const c = Math.cos(d), n = Math.sin(d), { v, u } = b; b.h += d; b.v = v * c + u * n; b.u = u * c - v * n; } } // a locked rear wheel wags its tail a little, evenly to both sides of the way it goes
    this.#nose();
    const was = b.lean, to = this.air ? b.lean : Math.atan(this.k * b.v * Math.abs(b.v) / G) + b.kick; b.lean = clamp(b.lean + (to - b.lean) * ease(22), -0.8, 0.8); this.leanV = (b.lean - was) / H;
    const bar = clamp(this.dl * 1.2 - this.leanV * 0.045 * sstep(4, 10, av), -0.66, 0.66); b.barV += (190 * (bar - b.bar) - 26 * b.barV) * H; b.bar += b.barV * H; // the short push the other way is countersteer
    const slow = Math.abs(b.v) < 0.7 && !(this.gas > 0.25 && b.v > 0.2) && !this.air; this.foot = clamp(this.foot + (slow ? 3.6 : -4.5) * H, 0, 1);
  }
  // ------------------------------------------------------------------------------------------------------------------------- a two-wheeler that was thrown over slides on its side until friction has eaten the speed
  tip(side, vx, vz) { if (this.down) return; const b = this.b, w = Math.hypot(vx, vz), S = Math.sin(b.h), C = Math.cos(b.h); this.down = { t: 0, side, fall: 1.4 + w * 0.06 }; b.v = 0.8 * (vx * S - vz * C); b.u = 0.8 * (vx * C + vz * S); b.r = side * -clamp(w * 0.16, 0.3, 1.6); this.gas = this.brk = this.drive = this.push = this.lock = 0; this.gear = 0; this.fell = true; }
  /** A two-wheeler that lies on the ground is picked up where it lies, or as little aside as it needs to stand free, and turned only as far as it takes to have a free way in front. 0.9 s, longer for a big turn.
   *  phys.down is null as soon as it stands. false = no room within 2 m (nothing happens) */
  rise() {
    const d = this.down, b = this.b, C = this.ctx.collision; if (!d || d.up) return true; let to = null;
    const free = (x, z, h) => this.fits(x, z, h, b.y) && Math.abs(this.ctx.ground.at(x, z, b.y).y - b.y) < 0.35, way = (x, z, h) => [1.2, 2.4].every(q => this.fits(x + Math.sin(h) * q, z - Math.cos(h) * q, h, b.y)), swing = (x, z, h, slack) => [0.25, 0.5, 0.75].every(q => this.fits(b.x + (x - b.x) * q, b.z + (z - b.z) * q, b.h + (h - b.h) * q, b.y, slack)), /* nothing in the way while it is turned */ turns = n => { const T = [0]; for (let a = n; a <= 121; a += n) T.push(a * Math.PI / 180, -a * Math.PI / 180); return T; };
    const look = (T, R, need, slack) => { for (let r = 0; r <= R; r += 0.2) for (let k = 0; k < (r ? 12 : 1); k++) { const a = b.h + k * Math.PI / 6, x = b.x + Math.sin(a) * r, z = b.z - Math.cos(a) * r; if (r && C.raycast?.(b.x, b.y + 0.2, b.z, x, b.y + 0.2, z) < 1) continue; /* never to the other side of a kerb */ for (const t of T) if (free(x, z, b.h + t) && (!need || way(x, z, b.h + t)) && (!slack || swing(x, z, b.h + t, slack))) return { x, z, h: b.h + t }; } return null; };
    to = look(turns(15), 0.1, true, 0.08) ?? look(turns(40), 0.8, true, 0.08) ?? look(turns(40), 0.8, true, 0.2) ?? look([0, 0.5, -0.5], 1, false, 0.2) ?? look(turns(40), 0.8, true) ?? look([0, 0.5, -0.5], 2, false); if (!to) return false; d.up = { t: 0, T: 0.9 + 0.5 * Math.abs(to.h - b.h), x: b.x, z: b.z, h: b.h, lean: b.lean, to }; b.v = b.u = b.r = 0; return true;
  }
  #slide() {
    const d = this.down, b = this.b; d.t += H;
    if (d.up) { const q = d.up, t = q.t = Math.min(1, q.t + H / q.T), e = t * t * t * (t * (6 * t - 15) + 10), to = q.to; b.lean = q.lean * (1 - e); b.x = q.x + (to.x - q.x) * e; b.z = q.z + (to.z - q.z) * e; b.h = q.h + (to.h - q.h) * e; b.v = b.u = b.r = 0; this.foot = e; this.scrape = 0; this.rpm += (this.spec.idle * (t > 0.6 ? 1 : 0) - this.rpm) * ease(5); if (t >= 1) { b.lean = 0; b.kick = b.kickV = 0; this.down = null; this.still = 0; } return; } const flat = 1.36, a = Math.abs(b.lean) + 0.06; d.fall += 11.3 * Math.sin(a) * H; let l = b.lean * d.side + d.fall * H; if (l > flat) { l = flat; if (d.fall > 1) this.landing = Math.max(this.landing, d.fall * 0.6); d.fall *= -0.22; } b.lean = l * d.side; // falls over like the inverted pendulum it is
    const { v, u } = b, w = Math.hypot(v, u), k = w > 1e-3 ? Math.max(0, 1 - (l > 1 ? 0.55 : 0.3) * G * (mu(this.surface) / 0.8) * H / w) : 0, c = Math.cos(b.r * H) * k, n = Math.sin(b.r * H) * k; b.v = v * c + u * n; b.u = u * c - v * n; b.r *= Math.exp(-H * (w > 1 ? 0.8 : 5)); this.scrape = Math.max(this.scrape, l > 1 ? Math.min(1, w / 9) : 0); // it turns while it slides, the way it slides stays
    this.push = this.ay = 0; this.rpm += ((d.t < 0.5 ? 1900 : 0) - this.rpm) * ease(3); this.foot = 0; this.steer = toward(this.steer, 0, H); this.dl = toward(this.dl, 0, H); b.bar = toward(b.bar, 0, H);
  }
  /** What the picture and the other modules see: the pose between the last two steps */
  publish() {
    const p = this.p, s = this.spec, b = this.b, a = this.a, o = this.o, t = clamp(this.acc / H, 0, 1); for (const k of POSE) o[k] = a[k] + (b[k] - a[k]) * t; const S = Math.sin(o.h), C = Math.cos(o.h), w = this.own;
    this.lean = o.lean; this.slope = o.slope; this.Y = o.Y; this.bar = o.bar; this.wheelF = o.wf; this.wheelR = o.wr; this.sf.x = o.sf; this.sr.x = o.sr; this.odo = o.odo;
    p.pos.x = o.x; p.pos.y = o.y; p.pos.z = o.z; p.heading = wrap(o.h); p.vel.x = S * b.v + C * b.u; p.vel.y = b.vy; p.vel.z = S * b.u - C * b.v; p.speed = this.down ? Math.hypot(b.v, b.u) : b.v; p.lean = s.two ? o.lean : o.R; p.pitch = o.slope; p.steer = o.bar; p.throttle = this.gas; p.brake = this.brk; p.edge = this.edge ?? -1; p.onRoad = !!this.onRoad; p.surface = this.surface; p.gear = this.gear + 1; p.reverse = this.back; p.rpm = this.rpm; p.air = this.air; p.down = !!this.down; p.type = s.name; p.hl = s.hl; p.hw = s.hw;
    w.x = o.x; w.y = o.y; w.z = o.z; w.heading = p.heading; w.pitch = o.slope; w.lean = s.two ? o.lean : o.bank; w.dist = o.odo; w.steer = o.bar; w.brake = this.brk; w.v = b.v; if (o.wh > 0) { const l = s.b * (1 - Math.cos(o.wh)); w.pitch += o.wh; w.x -= S * l; w.z += C * l; w.y += s.b * Math.sin(o.wh); } w.pit = o.P - o.slope; w.rol = s.two ? 0 : o.R - o.bank; w.hev = o.Y - o.y; w.fx = S; w.fz = -C;
  }
}
export { VehiclePhysics as BikePhysics };
