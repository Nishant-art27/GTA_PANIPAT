// How each kind of vehicle drives. Sizes, weight, power and turning circle come from traffic/types.js, so a car the player drives is the same car that drives by.
// Here is only what the person at the wheel feels: grip, steering, brakes, springs, engine and gears. The laws that use these numbers are in physics.js.
import { G, MASS } from '../core/physics.js';
import { TYPES } from '../traffic/types.js';
const DEG = Math.PI / 180, KMH = 1 / 3.6;

// ---- engines: pull over revs, x = revs / revs at full power, y = torque / torque at full power
const PULL = {
  single: [[0, 0.31], [0.17, 0.58], [0.35, 0.82], [0.52, 0.95], [0.69, 1.02], [0.86, 1.03], [1, 1], [1.07, 0.84], [1.12, 0]],
  petrol: [[0, 0.50], [0.18, 0.80], [0.35, 0.98], [0.55, 1.12], [0.75, 1.13], [1, 1], [1.10, 0.80], [1.18, 0]],
  diesel: [[0, 0.60], [0.20, 0.90], [0.35, 1.28], [0.50, 1.36], [0.70, 1.25], [1, 1], [1.08, 0.70], [1.15, 0]],
};
/** torque of an engine at x = revs / revs at full power */
export const pullAt = (curve, x) => { for (let i = 1; i < curve.length; i++) if (x <= curve[i][0]) { const [a, y] = curve[i - 1], [b, z] = curve[i]; return y + (z - y) * (x - a) / (b - a); } return 0; };

/* Every row in words
   grip      tyres compared with the dry, dusty road of core/physics.js
   lat       sideways pull in g that full steering asks for, as [km/h, g] points: this is the speed-dependent steering. Below it the turning circle r is the limit
   hand      how quickly the steering follows the keys, 1/s: [walking pace, 100 km/h]. Heavy vehicles have slow hands
   fine      share of the steering that answers at once, the rest builds up while the key is held: a tap is a small correction
    slip      slip angle at which a tyre holds most (deg)
   roll dive how far the body leans out of a curve and dips under the brakes (deg per g)
   ride damp springs [front, rear] in Hz, dampers as a share of critical; room = how far they can be pushed in (m)
   cg        height of the centre of mass (m)
   stop hard brakes with S and with Space, share of the grip
   bite      how much more than the book the tyres give under the brakes. The dusty road alone would make every stop feel late on a screen
   gears     speed in km/h that each gear reaches at full power: for the sound of the engine, the pull is one smooth curve (go)
   top back  highest speed forwards and backwards (km/h)
   push      strongest pull from a stand without a gearbox (m/s2); with legs: what somebody standing on the pedals gives
   go        how it picks up at full gas: [m/s2 from a stand, times the real power]. The owner wants the quick, smooth pickup of a game: real cars of this town felt like hesitating (28 Dec 2026)
   shift     seconds a gear change takes; drag = engine braking (m/s2) */
const CLASS = {
  car: { go: [6.2, 1.75], grip: 1.06, lat: [[0, 0.44], [25, 0.60], [70, 0.60], [110, 0.46], [160, 0.32]], hand: [9.5, 6.4], fine: 0.40, slip: 7, roll: 4.0, dive: 2.8, ride: [1.45, 1.6], damp: 0.36, cg: 0.54, stop: 0.76, hard: 0.96,
    engine: 'petrol', rpm: [850, 5800], gears: [44, 82, 122, 160, 192], shift: 0.22, drag: 0.36, drive: 'front', eff: 0.88, back: 22, round: 0.30 },
  suv: { go: [5.9, 1.8], grip: 1.00, lat: [[0, 0.38], [25, 0.50], [65, 0.50], [110, 0.37], [160, 0.27]], hand: [8.2, 5.4], fine: 0.36, slip: 8, roll: 6.4, dive: 4.0, ride: [1.35, 1.5], damp: 0.32, cg: 0.72, stop: 0.74, hard: 0.94,
    engine: 'diesel', rpm: [800, 3800], gears: [36, 66, 104, 146, 185], shift: 0.28, drag: 0.42, drive: 'all', eff: 0.86, back: 20, round: 0.26 },
  pickup: { go: [4.6, 2.2], grip: 0.94, lat: [[0, 0.34], [25, 0.44], [60, 0.44], [110, 0.31]], hand: [7.4, 4.8], fine: 0.36, slip: 8.5, roll: 5.6, dive: 3.6, ride: [1.55, 1.9], damp: 0.30, cg: 0.80, stop: 0.72, hard: 0.92,
    engine: 'diesel', rpm: [800, 3400], gears: [30, 54, 84, 120, 150], shift: 0.32, drag: 0.46, drive: 'rear', eff: 0.86, back: 18, top: 118, round: 0.24 },
  van: { go: [5.0, 1.9], grip: 0.94, lat: [[0, 0.36], [25, 0.44], [60, 0.43], [110, 0.31]], hand: [8.4, 5.2], fine: 0.38, slip: 8, roll: 6.2, dive: 3.8, ride: [1.5, 1.8], damp: 0.30, cg: 0.72, stop: 0.72, hard: 0.92,
    engine: 'petrol', rpm: [850, 5400], gears: [36, 66, 100, 138], shift: 0.26, drag: 0.40, drive: 'rear', eff: 0.86, back: 18, top: 122, round: 0.22 },
  auto: { go: [3.9, 2.0], grip: 0.86, lat: [[0, 0.30], [20, 0.38], [60, 0.31]], hand: [10, 7], fine: 0.40, slip: 8, roll: 6.0, dive: 4.2, ride: [1.9, 2.1], damp: 0.28, cg: 0.62, stop: 0.70, hard: 0.90,
    engine: 'single', rpm: [1100, 5200], gears: [17, 30, 46, 64], shift: 0.24, drag: 0.42, drive: 'rear', eff: 0.98, back: 9, top: 58, round: 0.22 },
  rick: { grip: 0.80, lat: [[0, 0.26], [15, 0.32], [30, 0.28]], hand: [10, 8], fine: 0.42, slip: 8, roll: 5.0, dive: 3.2, ride: [2.1, 2.3], damp: 0.26, cg: 0.66, stop: 0.62, hard: 0.86,
    engine: 'electric', rpm: [0, 3000], gears: [30], push: 2.4, more: 1.8, shift: 0, drag: 0.22, drive: 'rear', eff: 1.35, back: 7, top: 25, round: 0.18 },
  bus: { go: [3.0, 2.1], grip: 0.80, lat: [[0, 0.24], [25, 0.32], [60, 0.30], [100, 0.24]], hand: [5.6, 3.7], fine: 0.34, slip: 9, roll: 4.6, dive: 1.9, ride: [1.25, 1.35], damp: 0.30, cg: 1.15, stop: 0.70, hard: 0.90,
    engine: 'diesel', rpm: [600, 2400], gears: [15, 28, 47, 72, 100], shift: 0.55, drag: 0.40, drive: 'rear', eff: 0.88, back: 9, top: 88, round: 0.28 },
  truck: { go: [2.8, 2.3], grip: 0.75, lat: [[0, 0.22], [25, 0.29], [60, 0.27], [100, 0.21]], hand: [5.0, 3.3], fine: 0.34, slip: 10, roll: 3.8, dive: 1.6, ride: [1.7, 2.0], damp: 0.26, cg: 1.40, stop: 0.70, hard: 0.90,
    engine: 'diesel', rpm: [600, 2300], gears: [13, 25, 43, 66, 95], shift: 0.6, drag: 0.46, drive: 'rear', eff: 0.88, back: 9, top: 82, round: 0.20 },
  tractor: { go: [2.8, 1.3], grip: 0.80, lat: [[0, 0.22], [15, 0.27], [35, 0.24]], hand: [6.2, 4.8], fine: 0.38, slip: 9, roll: 1.6, dive: 1.2, ride: [2.4, 2.5], damp: 0.16, cg: 0.85, stop: 0.55, hard: 0.80,
    engine: 'diesel', rpm: [700, 2100], gears: [7, 13, 21, 34], shift: 0.5, drag: 0.8, drive: 'rear', eff: 0.80, back: 8, top: 34, round: 0.18 },
  // two wheels: they lean into the curve, lat is the lean the rider goes for (tan of the angle)
  two: { two: true, go: [5.4, 2.2], grip: 0.98, lat: [[0, 0.24], [14, 0.40], [32, 0.62], [70, 0.60], [100, 0.48]], hand: [11, 7.2], fine: 0.42, roll: [8.6, 5.8], slip: 5, ride: [1.95, 2.1], damp: 0.42, cg: 0.60, stop: 0.76, hard: 0.95, dive: 1,
    engine: 'single', rpm: [1300, 7500], gears: [32, 54, 76, 104], shift: 0.18, drag: 0.42, eff: 0.86, back: 5, top: 96, round: 0.32 },
  scooter: { two: true, grip: 0.94, lat: [[0, 0.24], [14, 0.40], [30, 0.55], [60, 0.52], [90, 0.42]], hand: [12, 8], fine: 0.44, roll: [9.4, 6.6], slip: 5, ride: [2.2, 2.4], damp: 0.36, cg: 0.56, stop: 0.70, hard: 0.92, dive: 1,
    engine: 'cvt', rpm: [1500, 7000], gears: [84], push: 4.6, more: 2.0, shift: 0, drag: 0.40, eff: 0.92, back: 4.5, top: 84, round: 0.32 },
  cycle: { two: true, grip: 0.86, lat: [[0, 0.22], [12, 0.34], [25, 0.40]], hand: [11, 9], fine: 0.44, roll: [9, 7], slip: 5, ride: [4, 4], damp: 0.3, room: 0.03, cg: 0.95, stop: 0.46, hard: 0.66, dive: 0.5,
    engine: 'legs', rpm: [0, 90], gears: [24], push: 1.7, more: 1.35, shift: 0, drag: 0.02, eff: 1.5, back: 3.5, top: 23, round: 0.28 },
  crick: { grip: 0.80, lat: [[0, 0.20], [15, 0.26]], hand: [8, 7], fine: 0.42, slip: 8, roll: 2.0, dive: 1.0, ride: [3, 3], damp: 0.24, room: 0.04, cg: 0.75, stop: 0.42, hard: 0.62,
    engine: 'legs', rpm: [0, 80], gears: [15], push: 1.3, more: 1.35, shift: 0, drag: 0.03, eff: 1.5, back: 3.5, top: 14, round: 0.18 },
};
const byCat = T => T.car ? (T.h > 1.75 || T.kg > 1850 ? 'suv' : 'car') : T.name === 'van' ? 'van' : T.name === 'crick' ? 'crick' : /^scooter/.test(T.name) ? 'scooter' : { two: 'two', cycle: 'cycle', auto: 'auto', rick: 'rick', pickup: 'pickup', bus: 'bus', truck: 'truck', tractor: 'tractor' }[T.cat] ?? 'car';

/** The rider's own machine. The owner wants 200 km/h, so it has far more power than a real 350: air drag alone needs 51 kW there. The lower gears hold it back so that lanes stay easy to ride. */
const byName = new Map(TYPES.map(t => [t.name, t])), made = new Map();
const OWN = { ...CLASS.two, go: [6.0, 1.05], T: byName.get('bike'), name: 'own', label: 'Motorbike', own: true, len: 2.04, w: 0.74, h: 1.70, a: 0.695, b: 0.695, kg: MASS.bike, kw: 67, cda: 0.50, r: 2.9, cg: 0.62, grip: 1.0, stop: 0.96, hard: 1, bite: 1.5, top: 200, back: 6,
  lat: [[0, 0.20], [14, 0.33], [34, 0.56], [60, 0.61], [85, 0.58], [110, 0.50], [160, 0.37], [200, 0.29]], hand: [10, 7.6], roll: [8.2, 5.4],
  rpm: [1050, 5800], gears: [54, 82, 115, 154, 200], shift: 0.18, drag: 1.05, eff: 0.92,
  springs: [{ k: 21000, c: 1250, travel: 0.145 }, { k: 24500, c: 1350, travel: 0.125 }] };

/** 'own' / 'bike' without a type = the rider's motorbike, a name of traffic/types.js or a TYPES entry -> everything physics.js needs, in metres, seconds, kg and radians */
export function handling(what = 'own') {
  const T = typeof what === 'string' ? (what === 'own' ? null : byName.get(what)) : what, id = T ? T.name : 'own'; if (made.has(id)) return made.get(id);
  // the traffic type weighs what it carries on the road; the player's truck runs half loaded and the tractor without its trolley
  const kind = T ? byCat(T) : 'two', base = T ? { ...CLASS[kind], name: T.name, label: T.label ?? T.name, len: T.len, w: T.w, h: T.h, a: -T.zf, b: T.wb + T.zf, kg: T.name === 'truck' ? 11500 : T.name === 'bus' ? MASS.bus : T.name === 'tractor' ? MASS.tractor : T.kg, kw: T.kw, cda: T.cda, r: T.two ? Math.max(T.r, 2.4) + 0.3 : T.r } : OWN;
  const s = { ...base, T: T ?? base.T, kind, two: !!base.two }, wb = s.wb = s.a + s.b, m = s.m = s.kg; s.top = (s.top ?? 160) * KMH; s.back *= KMH; s.power = s.kw * 1000 * s.eff * (s.go?.[1] ?? s.more ?? 1); s.lat = s.lat.map(([v, g]) => [v * KMH, g * G]); s.vg = s.gears.map(v => v * KMH);
  s.curve = PULL[s.engine] ?? null; s.geared = !!s.curve; s.push = (s.push ?? 0) * m; s.knee = s.go ? s.power / (s.go[0] * m) : 0; s.hold = 1.4; /* the tyres push harder than they hold to the side, as with bite for the brakes: no spinning wheels on the dusty road */ s.idle = s.rpm[0]; s.peak = s.rpm[1]; s.bite ??= s.two ? 1.3 : /bus|truck|tractor|rick/.test(s.kind) ? 1.1 : 1.22; s.slipF = s.slip * DEG; s.slipR = s.slipF * (s.two ? 0.9 : 0.68); s.rear = s.two ? 1.05 : 1.08; // the rear tyres hold a little more than the front ones: at the limit the vehicle runs wide, it does not spin
  s.hl = s.len / 2; s.hw = s.w / 2; s.tall = s.h; s.rad = s.two ? Math.max(Math.min(s.round, s.hw), s.hw - 0.05) : s.round; s.il = s.hl - s.rad; s.iw = s.two ? 0 : s.hw - s.rad; // box with round corners: half sizes of its core, radius around it
  s.Iz = m * s.a * s.b * (s.two ? 1.05 : 1); s.Ip = m * s.a * s.b * (s.two ? 0.56 : 0.92); s.front = s.b / wb; // share of the weight on the front axle
  const load = [m * G * s.front, m * G * (1 - s.front)]; s.track = s.two ? 0 : s.w * (/auto|rick/.test(s.kind) ? 0.86 : 0.84); s.three = !s.two && /auto|rick/.test(s.kind);
  // r is the circle of the outermost wheel, as in a brochure -> curve of the rear axle, steering angle that belongs to it
  s.lock = Math.min(48 * DEG, Math.atan(wb / Math.max(0.4, Math.sqrt(Math.max(0, s.r * s.r - wb * wb)) - (s.two || s.three ? 0 : s.track / 2)))); s.k0 = Math.tan(s.lock) / wb; s.lock += 0.05;
  // springs per axle: a softer spring sags more under the same weight
  s.axle = [0, 1].map(i => { const own = s.springs?.[i], w0 = 2 * Math.PI * s.ride[i], k = own?.k ?? load[i] / G * w0 * w0, sag = load[i] / k; return { k, c: own?.c ?? 2 * s.damp * load[i] / G * w0, sag, travel: own?.travel ?? sag + (s.room ?? (s.two ? 0.075 : 0.085)), load: load[i], o: i ? -s.b : s.a }; });
  // body roll: the bar that ties left and right together is chosen so that the body leans as far as written above
  if (!s.two) { const q = s.track / 2, own = (s.three ? 0 : s.axle[0].k * q * q) + s.axle[1].k * q * q, arm = s.cg * 0.72; s.arm = arm; s.Ir = m * (s.w * 0.36) ** 2 + m * arm * arm * 0.4; s.bar = Math.max(0, m * G * arm / (s.roll * DEG) + m * G * arm - own); const K = own + s.bar; s.rollC = 2 * 0.42 * Math.sqrt(K * s.Ir); }
  // the body dips under the brakes as far as written above, whatever the springs say (real suspensions are built to resist it)
  { const Kp = s.axle[0].k * s.a * s.a + s.axle[1].k * s.b * s.b, free = m * G * s.cg / Kp / DEG; s.squat = s.two ? (s.own ? 1 : 0.9) : Math.min(1, s.dive / free); }
  made.set(id, s); return s;
}
/** speed-dependent steering: the sideways pull (m/s2) that full steering asks for at speed v */
export function latAt(s, v) { const L = s.lat; if (v <= L[0][0]) return L[0][1]; for (let i = 1; i < L.length; i++) if (v <= L[i][0]) { const [a, x] = L[i - 1], [b, y] = L[i], t = (v - a) / (b - a); return x + (y - x) * t * t * (3 - 2 * t); } return L[L.length - 1][1]; }
export const KINDS = Object.keys(CLASS);
