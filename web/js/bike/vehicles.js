// Everything the player can drive: the own motorbike, every empty vehicle standing in the city, and the ones left behind somewhere. Says what is close, where a person stands to get in,
// and where one can come out without ending up in a house, behind a wall, in the canal or in front of a truck.
import * as THREE from 'three';
import { TYPES } from '../traffic/types.js';
import { CARS } from '../traffic/carspec.js';
import { Loose } from './loose.js';
import { castOf } from '../game/cast.js';
import { VehiclePhysics, wrap, lone } from './physics.js';
import { RAD } from './walk.js';
const { sin, cos, hypot, abs, min, max, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, byName = new Map(TYPES.map(t => [t.name, t]));
/* Seats in metres in the frame of the vehicle (x right, y up, -z forward), measured on the models in traffic/bake/others.mjs.
   how    the way in: swing = leg over the tail, step = through the gap in front of the seat, cab = open side, mount = up on the foot plate of a tractor, between front wheel and mudguard, door = driver's door on the right (India drives on the left)
   at     where one stands beside it (z)      clear  height the foot has to clear
   hip    middle of the pelvis of the driver  back   how much more upright than on the own bike (rad), the rest as in rider.js
   door   front and back edge of the driver's door at the belt line, low = front edge at the sill where a wheel is in the way, sill / belt / top = its heights, floor = of the cab when it is not at the sill
   climb  the step on the way up into a high cab: {y, z, u = metres outside the skin} */
const SEATS = {
  own: { how: 'swing', at: 0.10, clear: 0.99, name: 'motorbike', get: 'Get on your motorbike', lamp: null },
  bike: { how: 'swing', hip: [0, 0.905, 0.19], back: 0.06, grip: [0.325, 1.036, -0.335], steer: [0, 1, -0.50], foot: [0.185, 0.405, 0.01], at: 0.02, clear: 0.95, model: 'bikep', name: 'motorbike', lamp: [0, 0.905, -0.68] },
  scooter: { how: 'step', hip: [0, 0.89, 0.22], back: 0.09, grip: [0.30, 0.992, -0.350], steer: [0, 1, -0.50], foot: [0.115, 0.395, -0.15], at: 0.02, clear: 0.60, model: 'scooterp', name: 'scooter', lamp: [0, 0.965, -0.62] },
  cycle: { how: 'swing', hip: [0, 1.02, 0.22], back: -0.02, grip: [0.28, 0.985, -0.245], steer: [0, 1, -0.44], foot: [0.115, 0.395, 0.05], crank: [0.29, 0.07, 0.10], twist: false, at: 0.04, clear: 0.88, model: 'cyclep', name: 'bicycle', lamp: null },
  erick: { how: 'cab', two: false, hip: [0, 0.745, -0.40], back: 0.10, grip: [0.255, 0.985, -0.755], steer: [0, 1, -0.98], foot: [0.14, 0.455, -0.745], twist: false, at: -0.45, floor: 0.37, roof: 1.62, model: 'erickp', name: 'e-rickshaw', lamp: [0, 0.84, -1.22] },
  auto: { how: 'cab', two: false, hip: [0, 0.77, -0.33], back: 0.10, grip: [0.245, 0.978, -0.715], steer: [0, 1, -0.98], foot: [0.14, 0.475, -0.69], twist: false, at: -0.40, floor: 0.39, roof: 1.55, model: 'autop', name: 'auto-rickshaw', lamp: [0, 0.73, -1.38] },
  tractor: { how: 'mount', two: false, hip: [0, 1.115, 0.59], back: 0.12, grip: [0.19, 1.375, 0.14], steer: [0, 1.33, 0.09], axis: [0, 0.732, 0.682], foot: [0.26, 0.685, 0.06], twist: false, at: -0.42, model: 'tractorp', name: 'tractor', lamp: [0, 1.15, -1.72] },
  pickup: { how: 'door', door: [-1.38, -0.56], low: -1.10, sill: 0.46, belt: 1.21, top: 1.77, rake: 0.42, back: -0.13, handle: 1.10, skin: 0.80, hip: [0.36, 0.83, -0.62], name: 'pickup', lamp: [0, 0.92, -2.36] },
  truck: { how: 'door', door: [-3.70, -2.58], sill: 1.15, belt: 1.74, top: 2.47, rake: 0.10, back: -2.45, floor: 1.17, handle: 1.42, wheelY: 1.93, climb: { y: 0.58, z: -2.92, u: 0.05 }, skin: 1.15, hip: [0.55, 1.60, -3.02], name: 'truck', lamp: [0, 1.14, -4.42] },
  bus: { how: 'door', door: [-4.60, -3.78], sill: 0.44, belt: 1.50, top: 2.44, rake: 0, back: -3.10, floor: 0.96, handle: 1.30, wheelY: 1.80, climb: { y: 0.50, z: -4.10, u: -0.16 }, skin: 1.24, hip: [0.62, 1.46, -4.14], name: 'bus', lamp: [0, 0.86, -5.46] },
};
SEATS.bike2 = SEATS.bike; SEATS.scooter2 = SEATS.scooter;
for (const k in CARS) { const c = CARS[k], Z = -c.L / 2, [a, b] = c.doors; SEATS[k] = { how: 'door', door: [max(...a) + Z, min(...b) + Z], sill: c.sill, belt: c.belt, handle: c.handle, top: c.H - 0.13, skin: c.W / 2, hip: [c.W * 0.215, clamp(c.H - 0.95, c.sill + 0.27, c.sill + 0.60), min(...b) + Z - 0.15], lamp: [0, c.belt * 0.76, Z - 0.04] }; }
{ const g = CARS.gaadi, S = SEATS.gaadi, [x, y, z] = g.seat5[0], Z = -g.L / 2; Object.assign(S, { hip: [x, y, z + Z], floor: 0.53, back: 1.40, name: 'kaali gaadi', get: 'Kaali gaadi chalao', seen: { two: false, twist: false, back: 0.14, hip: [0, y - 0.02, z + Z + 0.03], grip: [0.165, 1.215, 1.945 + Z], steer: [0, 1.20, 1.935 + Z], axis: [0, 0.40, 0.92], foot: [0.12, 0.640, 1.680 + Z] } }); }
const nice = s => /^[a-z]*\d/.test(s) ? s : s.toLowerCase().replace(/\b[a-z]/g, m => m.toUpperCase()).replace('Wagonr', 'WagonR').replace('Crysta', 'Crysta');
export const nameOf = type => SEATS[type]?.name ?? nice(byName.get(type)?.label ?? type), seatOf = type => SEATS[type];
export const callOf = type => SEATS[type]?.get ?? (SEATS[type]?.how === 'swing' || SEATS[type]?.how === 'step' ? 'Get on the ' : 'Drive the ') + nameOf(type);
const LIFT = 1.42; /** how far from the wheels he stands when he picks up a two-wheeler (m) */
const can = t => !!SEATS[t] && t !== 'own', HOLD = { steer: 0, gas: 0, brake: 0, hard: 0, hold: true, rest: true };
let serial = -20;

/** One vehicle the player has driven or is driving */
class Vehicle {
  constructor(ctx, type, at) {
    this.ctx = ctx; this.type = type; this.own = type === 'own'; const T = this.T = byName.get(this.own ? 'bike' : type), S = this.S = SEATS[type]; this.name = nameOf(type); this.hl = this.own ? 1.02 : T.len / 2; this.hw = this.own ? 0.37 : T.hw; this.tall = T.h; this.two = !!T.two; this.lie = at.lean ?? 0.12;
    this.rest = { pos: new THREE.Vector3(at.x, at.y ?? 0, at.z), vel: new THREE.Vector3(), heading: at.heading ?? 0 }; const f = this.phys = at.phys ?? new VehiclePhysics(ctx, type, this.rest); if (!at.phys) f.place(at.x, at.z, this.rest.heading, at.y ?? 0);
    /** what the traffic module draws and drives round. The own motorbike has its own model: there it is only solid while it stands somewhere */
    const g = this.g = this.own ? { hidden: true } : f.own; Object.assign(g, { T, type: T.name, id: this.own ? -11 : serial--, driven: false, empty: true, hidden: this.own, seed: at.seed ?? 0.5, color: at.color, model: S.model }); f.own.id = g.id; g.body = this; this.stand = 1; this.calm = 9; /* seconds it has been standing quite still */ this.node = at.node ?? new THREE.Group(); if (!at.node) { this.node.rotation.order = 'YXZ'; this.node.matrixAutoUpdate = false; } this.sync();
  }
  get x() { return this.phys.p.pos.x; } get y() { return this.phys.p.pos.y; } get z() { return this.phys.p.pos.z; } get heading() { return this.phys.p.heading; }
  /** pose for the picture. stand: 1 = leaning on its stand */
  sync() {
    const g = this.g, f = this.phys, p = f.p; if (this.own) { g.x = p.pos.x; g.y = p.pos.y; g.z = p.pos.z; g.heading = p.heading; return; } if (g.empty) g.brake = 0; // the physics writes the pose of all others into g
    if (this.two) { g.lean = (f.lean - (g.driven ? f.foot * 0.045 : 0)) * (1 - this.stand) + this.lie * this.stand; g.y = p.pos.y + (f.down ? sin(min(1.5, abs(f.lean))) * 0.10 : f.o.wh > 0 ? f.spec.b * sin(f.o.wh) : 0); }
    const M = this.node.matrix; M.makeRotationFromEuler(_e.set(g.pitch || 0, -g.heading, -(g.lean || 0), 'YXZ')); M.setPosition(g.x, g.y, g.z); _m.makeRotationFromEuler(_e.set(g.pit || 0, 0, -(g.rol || 0), 'ZXY')); _m.setPosition(0, 0.35 + (g.hev || 0), 0); M.multiply(_m).multiply(_down); this.node.matrixWorldNeedsUpdate = true;
  }
  /** the player takes the handlebar or the wheel (or lets go of it): from now on the physics writes into ctx.player (or into the place where it stands) */
  drive(on) {
    const p = this.ctx.player, q = this.rest, f = this.phys, g = this.g, S = this.S; this.freed = false; this.crew = null; g.model = S.model; g.driven = on; g.empty = !on; g.ind = 0; this.calm = 0; f.skid = f.scrape = 0;
    if (on) { p.pos.copy(q.pos); p.heading = q.heading; f.p = p; if (f.down || !(hypot(q.pos.x - f.o.x, q.pos.z - f.o.z) < 0.02)) f.place(q.pos.x, q.pos.z, q.heading, q.pos.y); else f.publish(); } else { q.pos.copy(p.pos); q.heading = p.heading; f.p = q; p.hl = p.hw = 0.25; p.type = 'foot'; p.reverse = p.air = p.down = false; } this.sync();
  }
  /** nobody at the wheel, the brake is on: it rocks out on its springs, or rolls on a little when something ran into it */
  settle(dt) { const t = max(0, dt - this.ahead); this.ahead = 0; if (this.calm > 0.5) return; const f = this.phys, b = f.b; if (t > 1e-4) f.step(t, HOLD); this.#rest(dt); this.sync(); }
  /** how long it has been standing quite still */
  #rest(dt) { const f = this.phys, b = f.b; this.calm = (f.down ? f.down.t > 1.2 && hypot(b.v, b.u) < 0.02 && abs(b.r) < 0.02 : f.resting && abs(b.wp) + abs(b.wR) < 0.01) ? this.calm + dt : 0; }
  // ---- as a body that somebody runs into (bike/physics.js #strike): mass, turning, speed of its middle over the ground, push at a point, room to make. An empty two-wheeler is lighter than one with its rider
  ahead = 0; get m() { return this.phys.spec.m - (this.two ? (this.type === 'cycle' ? 60 : 72) : 0); } get I() { return this.phys.spec.Iz * (this.two ? 1.1 : 1.35); } get w() { return this.phys.b.r; }
  get vx() { const b = this.phys.b; return sin(b.h) * b.v + cos(b.h) * b.u; } get vz() { const b = this.phys.b; return sin(b.h) * b.u - cos(b.h) * b.v; }
  push(jx, jz, x, z, hit = 0) {
    const f = this.phys, b = f.b, m = this.m, S = sin(b.h), C = cos(b.h), dv = hypot(jx, jz) / m, vx = this.vx + jx / m, vz = this.vz + jz / m, turn = ((x - b.x) * jz - (z - b.z) * jx) / this.I, most = this.two ? 7 : 2.6; this.calm = 0; f.still = 0;
    if (this.two && !f.down && dv > 0.7) { f.tip(jx * C + jz * S < 0 ? -1 : 1, 0, 0); f.fell = false; f.down.fall = min(6, 1.4 + dv * 0.35); this.stand = 0; b.r = 0; this.ctx.events.emit('sfx', { name: 'clatter', x: this.x, y: this.y + 0.4, z: this.z, gain: min(1, 0.4 + dv * 0.07) }); }
    b.v = vx * S - vz * C; b.u = vx * C + vz * S; b.r = clamp(b.r + turn, -most, most); if (!this.two) { b.wR -= clamp((jx * C + jz * S) / m * 0.16, -1.3, 1.3) / f.spec.w; b.wp += clamp((jx * S - jz * C) / m * 0.10, -1, 1); } if (this.riders) this.ctx.modules.bike.cars.throwRiders(this);
  }
  shift(dx, dz) { const f = this.phys, g = this.g; for (const o of new Set([f.b, f.a, f.o, f.p.pos, g])) { o.x += dx; o.z += dz; } }
  tick(h) { if (this.calm > 0.5) return; this.phys.step(h, HOLD); const g = this.g; g.fx = sin(g.heading); g.fz = -cos(g.heading); }
  /** its clock when nobody calls settle() */
  alone(dt) { this.#rest(dt); this.sync(); }
  /** something ran into it while it stood. A car rolls on a little, a two-wheeler falls over and slides on its side. jx, jz = push in kg m/s */
  rammed(jx, jz) {
    const f = this.phys, b = f.b, m = f.spec.m, v = hypot(jx, jz) / m; if (v < 0.02) return; this.calm = 0;
    const has = ((b.v * sin(b.h) + b.u * cos(b.h)) * jx + (b.u * sin(b.h) - b.v * cos(b.h)) * jz) / (v * m), miss = clamp(1 - has / v, 0, 1), k = min(1, 7 / v) / m * miss; // the bumper touches it for several steps in a row: it is pushed up to the speed of the hit, not with the whole push every time
    if (!this.two || v < 0.9 && !f.down) { f.nudge(jx * miss, jz * miss); return; }
    if (f.down) { b.v += (jx * sin(b.h) - jz * cos(b.h)) * k; b.u += (jx * cos(b.h) + jz * sin(b.h)) * k; return; } f.tip(jx * cos(b.h) + jz * sin(b.h) < 0 ? -1 : 1, jx * k, jz * k); f.fell = false; this.stand = 0; this.ctx.events.emit('sfx', { name: 'clatter', x: this.x, y: this.y + 0.4, z: this.z, gain: 0.8 });
  }
  /** 1 = it lies on its right side, -1 = on the left, 0 = it stands */
  get lies() { return this.phys.down?.side ?? 0; }
  /** picked up again: on its stand */
  raise() { const p = this.phys.p; this.phys.place(p.pos.x, p.pos.z, p.heading, p.pos.y); this.stand = 1; this.calm = 9; this.sync(); }
}
const _e = new THREE.Euler(), _m = new THREE.Matrix4(), _down = new THREE.Matrix4().makeTranslation(0, -0.35, 0), _v4 = new THREE.Vector4(), _c = new THREE.Color();

export function createVehicles(ctx, walker, own, inWater) {
  const p = ctx.player, mine = [own], R = { mine, now: own, best: null }, col = ctx.collision, traffic = () => ctx.modules.traffic, solid = v => { const G = traffic()?.guests; if (G && !G.includes(v.g)) G.push(v.g); }, soft = v => { const G = traffic()?.guests, i = G?.indexOf(v.g) ?? -1; if (i >= 0) G.splice(i, 1); };
  // ---- points of a vehicle. c: anything with x, y, z, heading, hl, hw
  const world = (c, mx, mz) => { const s = sin(c.heading), k = cos(c.heading); return [c.x + k * mx - s * mz, c.z + s * mx + k * mz]; }, local = (c, x, z) => { const s = sin(c.heading), k = cos(c.heading), dx = x - c.x, dz = z - c.z; return [dx * k + dz * s, -dx * s + dz * k]; };
  const gap = (c, x, z) => { const [a, b] = local(c, x, z); return hypot(max(0, abs(a) - c.hw), max(0, abs(b) - c.hl)); };
  R.world = world; R.local = local; R.gap = gap;
  // ---- the things in front of shops and houses belong to the picture of the street (world/shops-street.js), not to the traffic. Close to a walking player they are swapped for the better models that can also be ridden
  const swap = new Map(), gone = new Set(), seen = new WeakSet(), M4 = new THREE.Matrix4(), KIND = ['scooter', 'bike', 'cycle'], keyOf = o => Math.round((o.x0 ?? o.x) * 10) + '_' + Math.round(o.z * 10); let clock = 0, look = 0;
  const streets = () => [ctx.modules.shops?.street, ctx.modules.vikas?.parts?.place?.street].filter(s => s?.items && s.mesh), hide = (st, o) => { if (o.x0 !== undefined) return; st.mesh.setVisibleAt(o.id, false); o.on = false; o.x0 = o.x; o.x = 1e9; }, unhide = o => { if (o.x0 === undefined) return; o.x = o.x0; delete o.x0; };
  function props(dt, foot) {
    for (const [k, s] of swap) { if (s.v) continue; s.g.fade = min(1, s.g.fade + dt * 3); if (s.g.fade >= 1 && !s.hidden) { s.hidden = true; hide(s.st, s.o); } const d = hypot(s.g.x - p.pos.x, s.g.z - p.pos.z); if (d > (foot ? 26 : 40)) { unhide(s.o); const G = traffic()?.guests, i = G?.indexOf(s.g) ?? -1; if (i >= 0) G.splice(i, 1); swap.delete(k); } }
    clock -= dt; if (clock > 0) return; clock = 0.25; const G = traffic()?.guests; if (!G) return;
    for (const st of streets()) {
      const names = st.names ??= new Map(KIND.filter(n => st.geo[n]).map(n => [st.geo[n], n]));
      for (const l of st.items.values()) {
        if (!seen.has(l)) { seen.add(l); if (gone.size || swap.size) for (const o of l) { if (!names.has(o.g)) continue; const k = keyOf(o), s = swap.get(k); if (gone.has(k)) hide(st, o); else if (s) { s.o = o; if (s.hidden) hide(st, o); } } }
        if (foot) for (const o of l) { if (abs(o.x - p.pos.x) > 13 || abs(o.z - p.pos.z) > 13 || !o.on || !names.has(o.g)) continue; const k = keyOf(o); if (swap.has(k) || gone.has(k)) continue; st.mesh.getMatrixAt(o.id, M4); const e = M4.elements, y = e[13]; if (abs(y - p.pos.y) > 2) continue; st.mesh.getColorAt(o.id, _v4); const type = names.get(o.g), T = byName.get(type), seed = abs(sin(o.x * 12.9 + o.z * 78.2)) % 1;
          const g = { T, type, id: serial--, x: e[12], y, z: e[14], heading: wrap(PI - Math.atan2(e[8], e[0])), lean: 0.10, seed, color: _c.setRGB(_v4.x, _v4.y, _v4.z).getHex(), model: SEATS[type].model, empty: true, driven: false, fade: 0.02 }; G.push(g); swap.set(k, { g, o, st, hidden: false }); }
      }
    }
  }
  // ---- what is close
  /** everything one could get into within r metres of (x, z), as {type, x, y, z, heading, hl, hw, ...} */
  R.around = (x, z, y, r) => {
    const out = [], add = c => { if (abs(c.y - y) > 1.6 || gap(c, x, z) > r) return; c.gap = gap(c, x, z); out.push(c); }; for (const v of mine) if (v !== R.now) add({ v, type: v.type, x: v.x, y: v.y, z: v.z, heading: v.heading, hl: v.hl, hw: v.hw, lean: v.lie, lies: v.lies });
    const take = (q, from) => { if (!can(q.type)) return; const T = byName.get(q.type); add({ ...from, type: q.type, x: q.x, y: q.y ?? 0, z: q.z, heading: q.heading, lean: q.lean, color: q.color, seed: q.seed, hl: T.len / 2, hw: T.hw }); };
    for (const q of traffic()?.parkedNear?.(x, z, r + 5.5) ?? []) take(q, { ref: q.ref }); for (const [k, s] of swap) if (!s.v) take(s.g, { prop: k }); return out;
  };
  /** no wall between two points on the ground, low ones included */
  const clear = (ax, az, bx, bz, y) => { if (hypot(bx - ax, bz - az) < 0.02) return true; for (const u of [0.22, 0.6, 1.05, 1.55]) if (col.raycast(ax, y + u, az, bx, y + u, bz) < 1) return false; return true; };
  /** may a person stand here? from: point the way to it starts at (null = do not care). Says why not: 'wall' 'house' 'height' 'behind' 'traffic' 'water' or '' */
  R.stand = (x, z, y, from, me) => {
    if (!walker.free(x, z, y, 0.03)) return 'wall'; const b = col.buildingAt(x, z); if (b >= 0 && !col.disabled.has(b) && col.b.h[b] > y + 0.3) return 'house'; const h = {}; own.phys.height(x, z, y, h); if (h.off || abs(h.y - y) > 0.6) return 'height'; if (y < 0.5 && !h.onRoad && inWater(x, z)) return 'water';
    if (from && !clear(from[0], from[1], x, z, y)) return 'behind'; const t = traffic()?.hitTest?.(x, z, RAD + 0.03, y); if (t?.hit && t.id !== me) return 'traffic'; return '';
  };
  /** does something parked stand here? For people who are put into the street while the rider is still far away: the walls of parked things exist only when he is near */
  R.parkedAt = (x, z, y, r = 0.3) => { if (R.around(x, z, y, r).length) return true; for (const st of streets()) { const names = st.names ??= new Map(KIND.filter(n => st.geo[n]).map(n => [st.geo[n], n])); for (const l of st.items.values()) for (const o of l) if (abs(o.x - x) < 2 && abs(o.z - z) < 2 && !o.out && names.has(o.g) && hypot(o.x - x, o.z - z) < 0.85 + r) return true; } return false; };
  /** is something about to drive through this spot? */
  const danger = (x, z, y) => { for (const v of traffic()?.sim?.list ?? []) { if (abs(v.v) < 1.2 || abs(v.y - y) > 2) continue; const dx = x - v.x, dz = z - v.z, a = dx * v.fx + dz * v.fz, b = abs(-dx * v.fz + dz * v.fx); if (a > -v.T.len / 2 && a < v.T.len / 2 + abs(v.v) * 1.7 + 0.5 && b < v.T.hw + 0.55) return true; } return false; };
  const ways = (c, S, near) => { const [mx] = local(c, p.pos.x, p.pos.z), at = S.how === 'door' ? S.door[1] + 0.16 : S.at, u = c.hw + (c.type === 'own' ? 0.27 : RAD + 0.09), first = S.how === 'door' ? 1 : near ? (mx < 0 ? -1 : 1) : S.how === 'cab' ? 1 : -1; return [first, -first].map(side => ({ side, m: [side * u, at] })); };
  /** where to stand to get into c: {x, z, side} or null. side 0 = from behind or in front, when it stands in a tight row; lift = a two-wheeler that lies there, to be picked up. no: sides that were tried already */
  R.entry = (c, no = []) => {
    const S = SEATS[c.type], id = c.v ? c.v.g.id : c.prop ? swap.get(c.prop)?.g.id : 0; if (c.lies) for (const at of [S.at + 0.1, S.at + 0.4, S.at - 0.2]) { const [x, z] = world(c, c.lies * LIFT, at); if (!R.stand(x, z, c.y, null, id)) return { x, z, side: c.lies, lift: true }; } for (const w of ways(c, S, true)) { if (no.includes(w.side)) continue; const [x, z] = world(c, ...w.m); if (!R.stand(x, z, c.y, null, id)) return { x, z, side: w.side }; } if (S.how === 'door' || no.includes(0)) return null;
    const [, mz] = local(c, p.pos.x, p.pos.z); for (const e of mz > 0 ? [1, -1] : [-1, 1]) { const [x, z] = world(c, 0, e * (c.hl + RAD + 0.12)); if (!R.stand(x, z, c.y, null, id)) return { x, z, side: 0 }; } return null;
  };
  /** the way on foot to a point beside c, round the vehicle and never through a wall: [[x, z], ...] or null */
  R.route = (c, x, z) => {
    const A = local(c, p.pos.x, p.pos.z), B = local(c, x, z), W = c.hw + 0.12, L = c.hl + 0.12, y = c.y, on = q => world(c, ...q);
    const through = (a, b) => { let t0 = 0, t1 = 1; for (const [o, d, h] of [[a[0], b[0] - a[0], W], [a[1], b[1] - a[1], L]]) { if (abs(d) < 1e-9) { if (abs(o) >= h) return false; continue; } let u = (-h - o) / d, v = (h - o) / d; if (u > v) [u, v] = [v, u]; t0 = max(t0, u); t1 = min(t1, v); } return t1 - t0 > 1e-3; };
    const leg = (a, b) => !through(a, b) && clear(...on(a), ...on(b), y); if (leg(A, B)) return [[x, z]]; const w = c.hw + RAD + 0.14, l = c.hl + RAD + 0.14, K = [[w, l], [w, -l], [-w, -l], [-w, l]], d = (a, b) => hypot(a[0] - b[0], a[1] - b[1]), ok = K.map(k => walker.free(...on(k), y)); let best = null, len = 9;
    const tryIt = way => { let n = 0, q = A; for (const k of [...way.map(i => K[i]), B]) { n += d(q, k); q = k; } if (n >= len) return; q = A; for (const k of [...way.map(i => K[i]), B]) { if (!leg(q, k)) return; q = k; } len = n; best = way; }; for (let i = 0; i < 4; i++) if (ok[i]) { tryIt([i]); for (const j of [(i + 1) % 4, (i + 3) % 4]) if (ok[j]) tryIt([i, j]); } return best && [...best.map(i => on(K[i])), [x, z]];
  };
  /** The way to a point beside c round everything that stands there at this moment, people and animals too: looked for on a grid of 0.22 m. Costs a few ms, only for the moment when he is stuck. -> [[x, z], ...] or null */
  R.detour = (c, x, z) => {
    const G = 0.22, X = p.pos.x, Z = p.pos.z, y = c.y, id = c.v ? c.v.g.id : c.prop ? swap.get(c.prop)?.g.id : 0, T = traffic(), room = (a, b) => { if (hypot(a - x, b - z) < 0.12) return true; if (gap(c, a, b) < 0.22 || !walker.free(a, b, y, 0.03)) return false; const t = T?.hitTest?.(a, b, RAD + 0.03, y); return !t?.hit || t.id === id; };
    const seen = new Map(), open = [{ i: 0, j: 0, g: 0, f: 0, from: null }]; seen.set(0, open[0]); let end = null; for (let n = 0; n < 900 && open.length; n++) {
      let m = 0; for (let k = 1; k < open.length; k++) if (open[k].f < open[m].f) m = k; const q = open[m]; open[m] = open[open.length - 1]; open.pop(); q.done = true; const qx = X + q.i * G, qz = Z + q.j * G; if (hypot(qx - x, qz - z) < G) { end = q; break; }
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const i = q.i + a, j = q.j + b, k = i * 4096 + j; if (!a && !b || abs(i) > 32 || abs(j) > 32) continue; let o = seen.get(k); if (o === null || o?.done) continue; const g = q.g + G * hypot(a, b), px = X + i * G, pz = Z + j * G; if (!o) { if (!room(px, pz)) { seen.set(k, null); continue; } seen.set(k, o = { i, j, g: 1e9 }); open.push(o); } if (g < o.g) { o.g = g; o.f = g + hypot(px - x, pz - z); o.from = q; } }
    }
    if (!end) return null; const L = [[x, z]]; for (let q = end.from; q?.from; q = q.from) L.unshift([X + q.i * G, Z + q.j * G]); const line = (a, b) => { const d = hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 0.12); for (let k = 1; k < n; k++) if (!room(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)) return false; return true; };
    const out = []; let at = [X, Z], k = 0; while (k < L.length) { let far = k; for (let m = L.length - 1; m > k; m--) if (line(at, L[m])) { far = m; break; } out.push(at = L[far]); k = far + 1; } return out; // corners that are not needed are left out
  };
  /** the vehicle the player means: close, in front of the eyes, and one can walk to its door or saddle */
  R.find = (yaw, r = 2.6) => {
    const L = R.around(p.pos.x, p.pos.z, p.pos.y, r); for (const c of L) { const dx = c.x - p.pos.x, dz = c.z - p.pos.z, d = hypot(dx, dz) || 1; c.score = c.gap + 0.55 * (1 - (dx * sin(yaw) - dz * cos(yaw)) / d) * min(1, d / 1.2) - (c.v ? 0.35 : 0); }
    L.sort((a, b) => a.score - b.score); for (const c of L.slice(0, 7)) { const e = R.entry(c); if (!e) continue; const way = R.route(e.lift ? { ...c, x: c.x + cos(c.heading) * c.lies * 0.5, z: c.z + sin(c.heading) * c.lies * 0.5, hw: 0.55 } : c, e.x, e.z); /* a lying one is wide */ if (!way) continue; c.entry = e; c.way = way; return c; } return null;
  };
  /** make it the player's: out of the picture of the street or the car park, walls away. -> Vehicle */
  R.take = c => {
    if (c.v) return c.v; let at = c; if (c.ref) { const q = traffic().takeParked(c.ref); if (!q) return null; } const v = new Vehicle(ctx, c.type, at); if (c.prop) { const s = swap.get(c.prop); if (s) { const G = traffic().guests, i = G.indexOf(s.g); if (i >= 0) G.splice(i, 1); hide(s.st, s.o); swap.delete(c.prop); } gone.add(c.prop); }
    col.cut?.('v' + v.g.id, { x: c.x, z: c.z, heading: c.heading, ...ownWall(byName.get(c.type)) }); mine.push(v); solid(v); if (mine.length > 14) { let far = null, d = 90; for (const q of mine) if (!q.own && q !== R.now && q !== v) { const e = hypot(q.x - p.pos.x, q.z - p.pos.z); if (e > d) { d = e; far = q; } } if (far) { soft(far); mine.splice(mine.indexOf(far), 1); } } return v;
  };
  /** the player sits in v now (null = on foot) */
  R.use = v => { if (R.now) { R.now.drive(false); solid(R.now); } R.now = v; if (!v) return; v.drive(true); if (v.own) soft(v); else solid(v); };
  /** Where to put a person who gets out of v: the usual side, the other side, further along, behind, in front, then all round, close first. Never in a house, behind a wall or fence, in water or in the way of traffic when there is another place. */
  R.exit = v => {
    const S = v.S, c = { x: v.x, y: v.y, z: v.z, heading: v.heading, hl: v.hl, hw: v.hw, type: v.type }, u = v.own ? 0.68 : v.hw + RAD + 0.12, list = ways(c, S, false).map(w => ({ side: w.side, m: [w.side * u, w.m[1]] })), a = list[0].side, at = list[0].m[1], more = (x, z, side = 0) => list.push({ side, m: [x, z] });
    for (const s of [a, -a]) for (const d of [0.55, -0.55]) if (abs(at + d) < v.hl) more(s * u, at + d, S.how === 'door' ? 0 : s); more(0, v.hl + 0.45); more(0, -v.hl - 0.45); for (const e of [1, -1]) for (const s of [a, -a]) more(s * (v.hw + 0.3), e * (v.hl + 0.4)); for (const r of [0.75, 1.3, 2.0, 2.8]) for (let i = 0; i < 16; i++) { const q = i / 16 * 2 * PI; more(sin(q) * (v.hw + r), cos(q) * (v.hl + r)); }
    const seat = S.hip ?? [0, 0.93, 0.3], from = world(c, S.how === 'door' ? seat[0] * list[0].side : 0, seat[2]); let second = null; for (const w of list) { const [x, z] = world(c, ...w.m); if (R.stand(x, z, c.y, from, v.g.id)) continue; const o = { x, z, y: ctx.ground.at(x, z, c.y, 0.4).y, side: w.side }; if (!danger(x, z, c.y)) return o; second ??= o; } return second;
  };
  /** a vehicle of m kg ran into one that stands (h: an entry of its physics.hits) */
  R.ram = (h, m) => {
    if (h.body) return; /* has had its push already, in the step in which they met */ if (h.id >= 0 || h.kind === 'person') return; let v = h.id < -10 && mine.find(q => q.g.id === h.id); if (!v && mine.length < 30) for (const c of R.around(h.x, h.z, h.y ?? p.pos.y, 0.2)) if (!c.v && (h.id < -10 ? swap.get(c.prop)?.g.id === h.id : c.ref && h.kind === 'wall')) { v = R.take(c); if (v && c.ref) { const k = v.phys.spec.m / (v.phys.spec.m + m); h.jx *= k; h.jz *= k; } break; } // the parked cars of the city are walls until somebody touches them: the push of that wall is shared between both masses
    if (v && v !== R.now) v.rammed(h.jx, h.jz);
  };
  R.update = (dt, foot) => { try { tidy(dt, foot); } finally { lone((q, s) => q.alone?.(s)); } };
  const tidy = (dt, foot) => { props(dt, foot); for (const o of loose) o.settle(dt); for (let i = loose.length - 1; i >= 0; i--) if (loose[i].o?.dead || hypot(loose[i].x - p.pos.x, loose[i].z - p.pos.z) > 160) drop(loose[i]); freed(dt); for (const v of mine) if (v !== R.now) { v.settle(dt); if (v.calm < 0.5) for (const h of v.phys.hits) R.ram(h, v.phys.spec.m); if (!v.own && v.stand < 1 && !v.phys.down) { v.stand = min(1, v.stand + dt * 4); v.sync(); } } look -= dt; if (foot && look <= 0) { look = 0.12; R.best = R.find(R.yaw ?? p.heading); } else if (!foot) R.best = null; };
  // ---------------------------------------------------------------------------------------------------------------- what is a wall in the picture of the city and light in truth (called by bike/physics.js in the step in which a vehicle touches it)
  const loose = R.loose = [], any = L => L[Math.floor(Math.random() * L.length)], rnd = a => (Math.random() - 0.5) * a, inside = (o, x, z, q = 0.35) => { const s = sin(o.h), c = cos(o.h), dx = x - o.x, dz = z - o.z; return abs(dx * c + dz * s) < o.hw + q && abs(dx * s - dz * c) < o.hl + q; };
  const drop = o => { const i = loose.indexOf(o); if (i < 0) return; loose.splice(i, 1); const G = traffic()?.guests, k = G?.indexOf(o.g) ?? -1; if (k >= 0) G.splice(k, 1); if (o.cutId) col.uncut?.(o.cutId); };
  /** a light thing as a body: { name, x, y, z, h, hl, hw, tall, kg, roll } */
  R.put = o => { if (loose.length > 28) drop(loose[0]); const b = new Loose(ctx, { id: serial--, ...o }); loose.push(b); const T = traffic(); if (T) { T.guests.push(b.g); T.now(b.g); } return b; };
  /** kilograms with the load, height, how easily it rolls. ESTIMATES: a wooden cart weighs 60 to 80 kg, a day's fruit about as much again */
  const CART = { cartveg: [165, 1.0, 1, 0.84, 0.1], cartfruit: [165, 1.0, 1, 0.84, -0.2], cartchaat: [130, 1.5, 1, 0.84, 0.05], cartjuice: [190, 1.4, 0.8, 0.86, -0.35], cartchai: [120, 1.2, 0.5, 0.84, -0.35], cloths: [70, 1.5, 0.1, 0.78, -0.25], basket: [30, 0.4, 0, 0, 0.28] /* last two: where the seller stands */, rehriV: [165, 1.0, 1], rehriF: [165, 1.0, 1], foodcart: [130, 1.5, 1], chai: [120, 1.2, 0.5], icecream: [150, 1.3, 1] }, FRUIT = [0xb3261f, 0xd8a01d, 0x3f7a2a, 0xc9641c, 0x6b2a4a, 0xa08762];
  /** things in front of the shops: half length (across the shop front), half width. What is not named here is fixed (pumps, posts, steps) */
  const FRONT = { scooter: [0.9, 0.35], bike: [1, 0.38], cycle: [0.85, 0.25], rehriF: [0.55, 0.95], rehriV: [0.55, 0.95], foodcart: [0.55, 0.95], chai: [0.5, 0.85], icecream: [0.4, 0.7] };
  /** the goods roll over the road */
  const spills = (b, n) => { b.onhit = dv => { const K = ctx.modules.bike?.props; if (dv < 1.6 || b.spilt || !K?.spill) return; b.spilt = true; for (let i = 0; i < n; i++) K.spill(b.x + rnd(1.2), b.y + 0.85 + 0.2 * Math.random(), b.z + rnd(1.2), b.vx * (0.5 + 0.6 * Math.random()) + rnd(2.4), 1 + 1.8 * Math.random(), b.vz * (0.5 + 0.6 * Math.random()) + rnd(2.4), any(FRUIT)); for (let i = 0; i < 3; i++) { const o = K.add(1, b.x + rnd(0.9), b.z + rnd(0.9), b.y + 0.95, rnd(6), undefined); o.v.set(b.vx * (0.6 + 0.5 * Math.random()) + rnd(2), 1.5 + 2 * Math.random(), b.vz * (0.6 + 0.5 * Math.random()) + rnd(2)); o.w.set(rnd(12), rnd(8), rnd(12)); o.sleep = false; } }; }; // and three crates
  /** k: a contact with a registered wall, y: height of the road. -> true when the wall is gone and a body stands in its place */
  R.loosen = (k, y) => {
    const e = k.from, key = e.key, T = traffic(), L = T?.life; if (!T) return false; const kx = k.x, kz = k.z;
    const c = R.around(kx, kz, y, 0.35).filter(c => !c.v && (c.ref || c.prop)).sort((a, b) => a.gap - b.gap)[0]; if (c) { const v = R.take(c); if (v) { T.now(v.g); return true; } } // a parked vehicle
    if (key.startsWith('life') && L) for (const tile of L.tiles.values()) { if (tile.key !== key) continue; const o = tile.items.find(q => q.seg && !q.gone && !q.skip && q.here !== false && inside(q, kx, kz)); const q = CART[o?.n]; if (!q || !L.loosen(tile, o)) break; const X = o.mx ?? o.x, Z = o.mz ?? o.z, S = sin(o.h), C = cos(o.h), kind = o.n === 'basket' ? 'saree' : any(['worker', 'man2', 'chacha', 'sweater']), m = T.fleet.id.get(kind); if (m !== undefined) L.flee({ m, kind, x: X + C * q[3] - S * q[4], y: o.y, z: Z + S * q[3] + C * q[4], seed: Math.random() }, kx, kz);
      const b = R.put({ name: 'cart', x: X, y: o.y ?? 0, z: Z, h: o.h, hl: o.hl, hw: o.hw, kg: q[0], tall: q[1], roll: q[2], flat: o.n === 'basket', fleet: [T.fleet.bare(o.m), o.col ?? 0xffffff, o.col2 ?? 0x333333, o.seed ?? 0.5, o.k ?? 1] }); if (/veg|fruit|rehri|sabzi|phal/i.test(o.n)) spills(b, 26); return true; }
    if (!/^(roads|life)/.test(key)) for (const st of streets()) for (const l of st.items.values()) for (const o of l) {
      if (!o.on || abs(o.x - kx) > 2.2 || abs(o.z - kz) > 2.2) continue; const n = st.nameOf(o), F = FRONT[n]; if (!F) continue; st.mesh.getMatrixAt(o.id, M4); const E = M4.elements, box = { x: E[12], z: E[14], h: wrap(PI - Math.atan2(E[8], E[0])), hl: F[0], hw: F[1] }; if (abs(E[13] - y) > 0.6 || !inside(box, kx, kz, 0.3)) continue;
      if (KIND.includes(n)) { st.mesh.getColorAt(o.id, _v4); const c = { type: n, x: E[12], y: E[13], z: E[14], heading: box.h, lean: 0.10, seed: abs(sin(o.x * 12.9 + o.z * 78.2)) % 1, color: _c.setRGB(_v4.x, _v4.y, _v4.z).getHex(), prop: keyOf(o) }; hide(st, o); const v = R.take(c); if (v) { T.now(v.g); return true; } continue; }
      const id = 'l' + serial, q = CART[n], b = R.put({ name: 'cart', x: box.x, y: E[13], z: box.z, h: box.h, hl: F[0], hw: F[1], tall: q[1], kg: q[0], roll: q[2], st, o, cutId: id }); col.cut?.(id, { x: box.x, z: box.z, heading: box.h, hl: F[0], hw: F[1] }); L?.scatter?.(box.x, box.z); if (/rehri/.test(n)) spills(b, 26); return true; }
    e.firm = true; return false;
  };
  // the picture of the loose ones: models of the traffic are drawn in its own call, goods of the shops are moved where they are, in the batch of the street
  let hooked = false; const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
  R.paint = () => {
    if (!hooked && loose.length) { hooked = true; castOf(ctx).also((F, t) => { for (const o of loose) if (o.fleet) { const a = o.pose(), [m, c1, c2, seed, k] = o.fleet; F.add(m, a.x, a.y, a.z, a.h, a.pitch, a.lean, 0, 0, 0, 0, c1, c2, seed, 1, 0, 0, 0, 0, k); if (o.tip < 0.3) F.contact(o.x, o.y, o.z, o.h, o.hw, o.hl, 0, 0.5); } }); }
    for (const b of loose) if (b.st && !b.o.dead) { const a = b.pose(); _q.setFromEuler(_e.set(a.pitch, PI - a.h, a.lean, 'YXZ')); b.st.mesh.setMatrixAt(b.o.id, M4.compose(_p.set(a.x, a.y, a.z), _q, _s)); }
  };
  /** one of the two-wheelers before a shop that had been swapped for the better model while he was on foot */
  R.bodyOf = id => { for (const [k, s] of swap) if (!s.v && s.g.id === id) { const g = s.g, v = R.take({ type: g.type, x: g.x, y: g.y, z: g.z, heading: g.heading, lean: g.lean, color: g.color, seed: g.seed, prop: k }); if (v) traffic().now(v.g); return v; } return null; };
  /** A vehicle of the traffic that is hit hard leaves its lane and is a body: riders are thrown, the driver of a car brakes. Heavy ones (bus, lorry, tractor with its trolley) stay in the traffic, they hardly notice. -> Vehicle or null */
  const BASE = { bike2: 'bike', scooter2: 'scooter', bikelad: 'bike', bike3: 'bike', scooter3: 'scooter' }, LADS = [['man1', 'lad', 'jacket', 'sweater', 'man2'], ['lad', 'man3', 'salwar', 'college', 'man1']];
  R.free = (u, hit) => {
    const T = traffic(), sim = T?.sim, type = BASE[u.T.name] ?? u.T.name, i = sim ? sim.list.indexOf(u) : -1; if (i < 0 || u.out || !can(type) || u.T.tow || u.T.g === 3) return null; const two = !!u.T.two, [c1, c2] = T.paintFor(u);
    if (mine.length > 20) { let far = null, d = 45; for (const q of mine) if (!q.own && q !== R.now) { const e = hypot(q.x - p.pos.x, q.z - p.pos.z); if (e > d) { d = e; far = q; } } if (far) { soft(far); mine.splice(mine.indexOf(far), 1); } }
    const v = new Vehicle(ctx, type, { x: u.x, y: u.y, z: u.z, heading: u.heading, seed: u.seed, color: c1, lean: 0.10 }), b = v.phys.b; b.v = u.v; b.u = -(u.kn || 0); v.calm = 0; v.freed = true; v.g.color2 = c2; if (two) v.stand = 0; else { v.g.empty = false; v.g.model = undefined; v.crew = { t: 0 }; }
    sim.remove(u); sim.list.splice(i, 1); mine.push(v); solid(v); T.now(v.g);
    if (two) { v.riders = []; for (let q = 0, n = /2$/.test(u.T.name) ? 2 : 1; q < n; q++) { const kind = LADS[q][Math.floor((u.seed * 97 + q * 0.37) % 1 * 5)], m = T.fleet.id.get(kind); if (m !== undefined) v.riders.push({ m, kind, x: u.x - u.fx * (0.1 + 0.6 * q), y: u.y, z: u.z - u.fz * (0.1 + 0.6 * q), h: u.heading, seed: (u.seed * 7.7 + q * 0.31) % 1, k0: 1 }); } }
    ctx.events.emit('thrown', { type: u.T.name, x: u.x, z: u.z, hit }); return v;
  };
  /** the riders fly on with what the hit has given them; called when the push is known */
  R.throwRiders = v => { const L = v.riders, W = traffic()?.life?.walkers; v.riders = null; if (W) for (const o of L) { const vx = v.vx * 0.85 + rnd(1), vz = v.vz * 0.85 + rnd(1), w = W.join(o, vx, vz, Math.random() < 0.5 ? 1 : -1); if (w?.down) { w.down.u = min(3.2, w.down.u + 0.8 + hypot(vx, vz) * 0.10); w.down.lie = max(w.down.lie, 4); w.down.a = 0.5; w.down.t = 0.13; w.down.x = vx * 0.8; w.down.z = vz * 0.8; } /* he comes from the saddle, not from the ground, and flies as fast as he was pushed */ } };
  /** the driver of a car that was hit gets out when it stands and has something to say; the car goes when nobody looks any more */
  function freed(dt) {
    for (let i = mine.length - 1; i >= 0; i--) { const v = mine[i]; if (!v.freed) continue; const d = hypot(v.x - p.pos.x, v.z - p.pos.z), T = traffic();
      if (v.crew && v.calm > 0.2 && (v.crew.t += dt) > 1.6) { v.crew = null; const e = R.exit(v), L = T?.life, kind = any(['man1', 'man2', 'jacket', 'sweater', 'man3']), m = T?.fleet.id.get(kind); v.g.empty = true; v.g.model = v.S.model; if (e && L && m !== undefined) { const w = L.walkers.bring({ m, kind, x: e.x, y: e.y, z: e.z, h: Math.atan2(p.pos.x - e.x, -(p.pos.z - e.z)), seed: Math.random(), k0: 1 }); L.act(w, 'angry', 5); } }
      if (d > 70 && !T?.sim.canSee(v.x, v.y + 0.6, v.z, 2.5)) { soft(v); mine.splice(i, 1); } }
  }
  R.make = (type, at) => { const v = new Vehicle(ctx, type, at); mine.push(v); solid(v); return v; };
  R.solid = solid; R.soft = soft; R.gone = gone; R.swap = swap; return R;
}
/** Half length and half width of the wall that goes when somebody gets in. The city draws 3.9 x 1.74 m round a car it knows no size of (underdeck.js): that is more than an Alto, it would stay caged */
const ownWall = T => T.car ? { hl: Math.max(T.len / 2, 1.85), hw: Math.max(T.hw, 0.8) } : { hl: T.len / 2, hw: T.hw };
export { Vehicle, SEATS, clamp, ownWall };
