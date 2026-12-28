// The player: riding the own motorbike, driving anything else that stands in the city, walking, and the way from one to the other. input -> physics -> pose -> camera.
// Publishes everything other modules need in ctx.player. mode stays 'bike' at the wheel of anything and is 'walk' on foot; type, hl, hw say what he is in (foot: 0.25 x 0.25).
import * as THREE from 'three';
import { Fall } from './fall.js';
import { createControls } from './controls.js';
import { VehiclePhysics, VMAX } from './physics.js';
import { createCamera } from './camera.js';
import { createModel } from './model.js';
import { createRider } from './rider.js';
import { createLights } from './lights.js';
import { createEffects } from './effects.js';
import { Walker } from './walk.js';
import { createProps } from './props.js';
import { Vehicle, createVehicles, callOf, nameOf, seatOf } from './vehicles.js';
import { Boarding } from './boarding.js';
import { createCabin } from './cabin.js';
const lerp = (a, b, t) => a + (b - a) * t, { hypot, abs } = Math;
export async function create(ctx) {
  const p = ctx.player, C = createControls(ctx), ownPhys = new VehiclePhysics(ctx), model = await createModel(ctx), rider = createRider(ctx, model), lights = createLights(ctx, model), fx = createEffects(ctx, model), props = createProps(ctx), root = model.root; ctx.scene.add(root);
  const walker = new Walker(ctx, rider, (x, z, y, o) => ownPhys.height(x, z, y, o)), camera = createCamera(ctx, C), view = { eye: new THREE.Vector3(), phys: ownPhys, moving: false, run: false, Y: 0 };
  const sfx = (name, gain, y = 0.6, q = p.pos) => ctx.events.emit('sfx', { name, x: q.x, y: q.y + y, z: q.z, gain }), toast = t => ctx.events.emit('toast', t);
  const own = new Vehicle(ctx, 'own', { node: root, phys: ownPhys, x: p.pos.x, y: p.pos.y, z: p.pos.z, heading: p.heading }), IDLE = { steer: 0, gas: 0, brake: 0, hard: 0, hold: true, horn: false, run: false, mx: 0, mz: 0, jump: false, look: C.look };
  p.mode = 'bike'; p.type = 'own'; p.hl = own.hl; p.hw = own.hw; p.headlight = ctx.nightTarget > 0.5; p.bike = p; own.stand = 0; own.g.driven = true; let now = own, last = own, act = null, crash = 0, look = 0, ahead = '';
  const road = e => e.cls !== 'footway' && e.cls !== 'steps' && e.cls !== 'path' && e.cls !== 'cycleway';
  // ---- water: triangles of canals, drains and ponds in a coarse grid
  let wet = null; const inWater = (x, z) => {
    const g = ctx.modules.ground?.geo; if (!g?.wi || !g.wv) return false; if (!wet) { wet = new Map(); for (let i = 0; i < g.wi.length; i += 3) { const X = [0, 1, 2].map(k => g.wv[3 * g.wi[i + k]]), Z = [0, 1, 2].map(k => g.wv[3 * g.wi[i + k] + 2]); for (let a = Math.floor(Math.min(...X) / 40); a <= Math.floor(Math.max(...X) / 40); a++) for (let b = Math.floor(Math.min(...Z) / 40); b <= Math.floor(Math.max(...Z) / 40); b++) { const c = a * 100003 + b; (wet.get(c) ?? wet.set(c, []).get(c)).push(i); } } }
    for (const i of wet.get(Math.floor(x / 40) * 100003 + Math.floor(z / 40)) ?? []) { const q = k => [g.wv[3 * g.wi[i + k]] - x, g.wv[3 * g.wi[i + k] + 2] - z], [a, b, c] = [q(0), q(1), q(2)], u = a[0] * b[1] - a[1] * b[0], v = b[0] * c[1] - b[1] * c[0], w = c[0] * a[1] - c[1] * a[0]; if ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) return true; } return false; };
  const cars = createVehicles(ctx, walker, own, inWater), cabin = createCabin(ctx), boarding = new Boarding(ctx, rider, walker, cabin), fall = new Fall(ctx, rider, walker);
  // ---- back on the road, teleports
  /** back on the nearest road, upright, facing along it (the way closest to where we were heading, or the legal way on one-way roads) */
  const toRoad = () => { if (!now) jumpOn(own); const n = ctx.ground.nearest(p.pos.x, p.pos.z, 80, p.pos.y > 1.5 ? p.pos.y : null, road) ?? ctx.ground.nearest(p.pos.x, p.pos.z, 900, null, road); if (n) put(n, p.heading); };
  function put(n, heading) {
    const e = ctx.ground.edges[n.edge], phys = now.phys; let h = Math.atan2(n.dx, -n.dz); if (!e.oneway && Math.cos(h - heading) < 0) h += Math.PI; const side = e.oneway ? 0 : -Math.min(e.w / 4, 2.2);
    for (const off of [side, 0, side * 0.5, -side]) for (const along of [0, 3, -3, 7, -7]) { const x = n.x + Math.cos(h) * off + Math.sin(h) * along, z = n.z + Math.sin(h) * off - Math.cos(h) * along; if (phys.fits(x, z, h, n.y)) { phys.place(x, z, h, n.y); camera.snap = true; return; } } phys.place(n.x, n.z, h, n.y); camera.snap = true;
  }
  /** nobody swims: from the surface of a canal straight back to the nearest road */
  const dry = () => { if (p.pos.y > 0.5 || act) return; if (ctx.ground.at(p.pos.x, p.pos.z, p.pos.y).onRoad || !inWater(p.pos.x, p.pos.z)) return; if (!now) { own.rest.pos.copy(p.pos); own.rest.heading = p.heading; } toRoad(); toast('That was the canal: back on the road'); };
  const blocked = () => p.pos.y < 1.5 && ctx.collision.buildingAt(p.pos.x, p.pos.z) >= 0 || (now.two ? ctx.collision.resolve({ x: p.pos.x, y: p.pos.y, z: p.pos.z }, 0.5, p.pos.y).stuck : !now.phys.fits(p.pos.x, p.pos.z, p.heading, p.pos.y)); // a flyover may pass over a house
  ctx.events.on('teleport', t => { if (!Number.isFinite(t.x) || !Number.isFinite(t.z)) return; if (!now) jumpOn(own); else calm(); now.phys.place(t.x, t.z, t.heading ?? p.heading, t.y ?? 0); if (blocked()) toRoad(); look = 0; camera.snap = true; });
  ctx.events.on('night', on => { p.headlight = on; }); if (blocked()) toRoad();
  // ---- between walking and driving. act: go = on the way to the door, lift = picks up a two-wheeler that lies there, on = getting in, stop = braking to get out, off = getting out
  const body = () => rider.show(!now || act?.do === 'on' ? 'walk' : now.S.how === 'door' && !now.S.seen ? 'none' : 'bike'), calm = () => { act = null; if (fall.on) fall.end(); boarding.on = false; cabin.hide(); if (now) { now.stand = 0; now.g.empty = false; body(); } };
  /** V becomes the vehicle of the player, he sits in it */
  function drives(V) { cars.use(V); now = last = V; p.mode = 'bike'; p.bike = own === V ? p : own.rest; walker.bike = own === V ? null : own.rest; if (V.own) rider.sitOn(model.sprung, null); else { ctx.scene.add(V.node); if (V.S.seen) { /* a car with real windows: he is seen at the wheel */ if (!V.seat) { V.seat = new THREE.Group(); V.seat.position.x = V.S.hip[0]; V.node.add(V.seat); } rider.sitOn(V.seat, V.S.seen); } else if (V.S.how !== 'door') rider.sitOn(V.node, V.S); } lights.attach(V.own ? null : V.node, V.S.lamp); if (document.pointerLockElement) document.exitPointerLock?.(); C.look.yaw = C.look.pitch = 0; camera.yaw = p.heading; }
  /** without any animation: R, a jump on the map */
  function jumpOn(V) { if (act?.do === 'lift') act.V.raise(); act = null; if (fall.on) fall.end(); if (V.phys.down) V.raise(); cabin.hide(); boarding.on = false; drives(V); V.stand = 0; body(); camera.snap = true; sfx('start', 0.8, 0.4); }
  function getIn(c) {
    const V = cars.take(c); if (!V) { act = null; return; } boarding.begin(V, 1, c.entry.side); act = { do: 'on', V }; drives(V); V.g.empty = true; body(); camera.glide(boarding.time + 0.1);
  }
  function getOut() {
    const V = now, s = cars.exit(V); if (!s) { act = null; toast('No room to get out here, move a little'); return; } const h = V.heading + (V.S.how === 'door' ? s.side * 0.3 : 0);
    cars.use(null); now = null; p.mode = 'walk'; p.bike = own.rest; walker.bike = own.rest; walker.place(s.x, s.z, s.y, h); boarding.begin(V, -1, s.side); act = { do: 'off', V }; body(); lights.attach(walker.fig.group); camera.yaw = camera.viewYaw(); C.look.yaw = C.look.pitch = 0; C.jump = false; camera.glide(boarding.time + 0.1); sfx('switch', 0.5);
  }
  /** A hard hit: he and his two-wheeler part at once. From here on he has a body of his own (bike/fall.js), and the machine slides on by itself (cars.settle) and stays where it stops */
  function thrown() {
    const V = now, t = V.phys.threw; V.phys.threw = null; cars.use(null); now = null; fall.begin(V, t); p.mode = 'walk'; p.bike = own.rest; walker.bike = own.rest; V.g.empty = true; act = { do: 'fall', V }; boarding.on = false; cabin.hide(); body(); lights.attach(walker.fig.group); camera.yaw = camera.viewYaw(); C.look.yaw = C.look.pitch = 0; C.jump = false; camera.glide(0.6); const a = ctx.modules.asar; if (t.hit > 6) a?.harm?.(Math.min(0.6, 0.12 + (t.hit - 6) / 24));
  }
  const pushing = () => C.gas > 0.1 || C.mx || C.mz;
  const mount = () => {
    if (act?.do === 'fall') return; if (act?.do === 'go' || act?.do === 'stop') { act = null; return; } if (act) { act.again = !act.again; return; } if (now) { act = { do: 'stop', held: pushing() }; return; }
    if (ctx.modules.mez?.use?.()) return; // he sits at a table (game/dukaan_mez.js)
    if (ctx.modules.khel?.use?.()) return; // a game or a favour in the street (game/khel.js)
    if (ctx.modules.dukaan?.use?.()) return; // whoever sells in the room (game/dukaan.js)
    if (ctx.modules.khana?.use?.()) return; // a stall he looks at (game/khana.js)
    if (ctx.modules.inside?.use?.()) return; // a door of a house, not of a vehicle
    const c = cars.find(camera.yaw); if (c) { act = { do: 'go', c, way: c.way, held: pushing(), t: 0 }; return; } const d = Math.round(hypot(own.x - p.pos.x, own.z - p.pos.z)); toast(cars.around(p.pos.x, p.pos.z, p.pos.y, 2.6).length ? 'No way to the door from here' : `No vehicle close by. Your motorbike is ${d} m away (R brings it to the road here)`);
  };
  /** he does not get to the door, people stand in the way for example: round them, or to another side of the vehicle */
  const another = c => { if ((act.tries = (act.tries ?? 0) + 1) > 4) return null; for (let q = c.entry, no = []; q; q = cars.entry(c, no)) { no.push(q.side); const way = cars.detour(c, q.x, q.z); if (way) { c.entry = q; return way; } } return null; };
  const taps = { camera: () => camera.next(), light: () => { p.headlight = !p.headlight; sfx('switch', 0.5); }, load: () => ctx.modules.hathiyar?.reload(), reset: () => { if (ctx.modules.hathiyar?.armed && (ctx.modules.hathiyar.reload() || !now)) return; if (!now) { own.rest.pos.copy(p.pos); own.rest.heading = p.heading; } else calm(); toRoad(); }, mount,
    night: () => { const before = ctx.nightTarget; setTimeout(() => { if (ctx.nightTarget === before) ctx.toggleNight(); }, 40); } }; // the UI module owns N; this only helps when it is missing
  const api = { get phys() { return last.phys; }, model, rider, fall, lights, fx, props, walker, camera, cars, boarding, cabin, controls: C, root, parked: own.rest, own, vmax: VMAX, get vehicle() { return now; }, get act() { return act?.do ?? ''; }, /** does the engine run? Not while he still climbs in */ get engine() { return !!now && (act?.do !== 'on' || boarding.ready); }, get gear() { return p.gear; }, get rpm() { return p.rpm; }, toRoad, mount, inWater, /** at the wheel of V (one of cars.mine) at once, without getting in */ enter: jumpOn, set paint(c) { model.material.paint = c; },
    /** what E would do now, for the HUD: a text or '' */
    get prompt() { const b = cars.best; return now || act ? '' : ctx.modules.mez?.prompt || ctx.modules.khel?.prompt || ctx.modules.dukaan?.prompt || ctx.modules.khana?.prompt || ctx.modules.inside?.prompt || (!b ? '' : b.lies ? 'Pick up the ' + nameOf(b.type) : callOf(b.type)); },
    /** on foot at this place at once, whatever he was doing. His vehicle stays where it is. Nobody looks here whether a person can stand there */
    onFoot(x, z, y = 0, heading = p.heading) { if (act?.do === 'lift') act.V.raise(); act = null; if (fall.on) fall.end(); boarding.on = false; cabin.hide(); if (now) { const V = now; cars.use(null); now = null; V.stand = 1; V.g.empty = true; p.mode = 'walk'; p.bike = own.rest; walker.bike = own.rest; lights.attach(walker.fig.group); } walker.place(x, z, y, heading); body(); camera.yaw = heading; C.look.yaw = C.look.pitch = 0; C.jump = false; camera.snap = true; } };
  api.update = dt => {
    C.update(dt); while (C.taps.length) taps[C.taps.shift()]?.(); look -= dt; if (look <= 0) { look = 0.2; dry(); } if (act && 'held' in act) { if (!pushing()) act.held = false; else if (!act.held) act = null; } // a new push on the keys = changed his mind
    const riding = !!now, phys = last.phys;
    if (riding) {
      const stop = act?.do === 'stop'; IDLE.steer = stop ? C.steer : 0; IDLE.analog = C.analog; phys.step(dt, api.script?.drive ?? (stop || !api.engine ? IDLE : C)); /* script: the film at the beginning drives and walks him (game/intro.js) */ for (const h of phys.hits) { cars.ram(h, phys.spec.m); if (h.v > 6 && phys.spec.engine !== 'legs' && (h.body?.phys || h.id >= 0)) fx.burst(h.x, p.pos.y, h.z, p.vel.x, p.vel.z, h.v); } if (stop && !phys.down && !phys.air && abs(phys.v) < 0.12) getOut();
    }
    if (now) { p.horn = C.horn; C.jump = false; if (phys.fell) { phys.fell = false; crash = 0; sfx('crash', 1); if (abs(phys.v) > 3) sfx('clatter', 0.8); if (phys.threw && now.two && !act) thrown(); }
      if (phys.impact > 0.9) { camera.kick(Math.min(1, phys.impact / 8)); C.rumble(phys.impact / 8, 220); if (phys.impact > 1.6 && !phys.down) sfx('crash', Math.min(0.8, phys.impact / 9)); } if (phys.landing > 1) { camera.kick(Math.min(0.5, phys.landing * 0.12)); C.rumble(Math.min(0.7, phys.landing * 0.15), 120); }
      if (phys.down) { crash += dt; if (crash > 2.1 && !phys.down.up) { crash = 0; if (!phys.rise?.()) toRoad(); camera.snap = false; sfx('start', 0.6, 0.4); } } /* gets up where it lies; back to the road only when there is no room */
    } else {
      p.horn = false; const eyes = camera.name() === 'eyes'; if (!ctx.debugCam) camera.turn(); cars.yaw = camera.yaw;
      if (act?.do === 'fall') { if (!fall.update(dt, pushing())) { act = null; camera.glide(0.35); } } else if (act?.do === 'go') { act.t += dt; const c = act.c, e = c.entry, r = walker.follow(dt, act.way, c.heading + (e.lift ? -e.side * Math.PI / 2 : e.side ? 0 : cars.local(c, p.pos.x, p.pos.z)[1] > 0 ? 0 : Math.PI), C, eyes), near = hypot(e.x - p.pos.x, e.z - p.pos.z) < 0.55; if (r === 'there' || near && (r === 'stuck' || act.t > 5)) { if (e.lift && c.v?.lies) { act = { do: 'lift', V: c.v }; boarding.lift(c.v, c.lies); } else getIn(c); } else if (r === 'stuck' || act.t > 8) { const way = another(c); if (way) { act.way = way; act.t = 0; walker.jam = 0; } else { act = null; toast('Something is in the way'); } } }
      else { const free = !act || act.do === 'off' && boarding.ready; if (!free) IDLE.jump = false; if (ctx.modules.asar?.limps) C.run = false; /* hurt (game/dukaan_asar.js) */ const gun = ctx.modules.hathiyar; C.aim = !!gun?.slows; if (C.aim) C.run = false; /* he aims or loads (game/hathiyar.js) */ if (api.script?.walk) walker.step(dt, api.script.walk, api.script.yaw, false); else if (ctx.modules.mez?.seat) ctx.modules.mez.hold(dt, C); else walker.step(dt, free ? C : Object.assign(IDLE, { mx: 0, mz: 0 }), camera.yaw, eyes || !!gun?.facing); } if (act?.do === 'lift' && boarding.lifting(dt)) { act.V.raise(); sfx('stand', 0.5, 0.2); const on = !act.again && !pushing(); act = null; if (on) mount(); } if (!phys.down) phys.skid = phys.scrape = 0; phys.rpm += (0 - phys.rpm) * Math.min(1, dt * 4);
    }
    const drive = !!now, f = last.phys, down = f.down;
    // ---- getting in or out: runs beside everything else
    if (act?.do === 'on' || act?.do === 'off') { const V = act.V, t0 = boarding.t, end = boarding.update(dt, act.do === 'off' && pushing()), pass = (inn, out) => { const q = boarding.dir > 0 ? inn : out; return (t0 - q) * (boarding.t - q) <= 0 && t0 !== boarding.t; }; if (!V.two && pass(0.78, 0.74)) { const k = boarding.dir / V.phys.spec.m, b = V.phys.b; b.vy -= 85 * k; b.wR += 55 * k * boarding.side; } /* the springs feel the driver sit down and get up */ if (V.two && pass(0.78, 0.86)) sfx('stand', 0.55, 0.2); if (boarding.openTo) { const [d0, , , d3] = boarding.T.door; if (pass(d0, d3 - 0.005)) sfx('door_open', 0.6, 0.9); if (pass(d3 - 0.01, d0 + 0.01)) sfx('door_shut', 0.7, 0.9); } if (end) { const again = act.again, on = act.do === 'on'; act = null; V.stand = on ? 0 : 1; V.g.empty = !on; body(); if (on && V.type !== 'cycle') sfx('start', V.own ? 0.8 : 0.5, 0.4); if (again) mount(); } }
    // ---- pose of the own motorbike
    const b = ownPhys.p, mineNow = now === own, od = ownPhys.down; if (!act || act.V !== own) own.stand += ((mineNow ? 0 : 1) - own.stand) * (1 - Math.exp(-dt * 7)); const stand = own.stand, tilt = od && !od.up ? 0 : lerp(ownPhys.foot * 0.045, 0.175, stand), lay = od ? Math.sin(Math.min(1.5, abs(ownPhys.lean))) : 0; // lying: it rests on bar end, peg and crash guard, not on the middle of the tyre
    root.visible = mineNow || hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 160; root.position.copy(b.pos); root.position.y += lay * 0.13; { const w = mineNow ? ownPhys.o.wh || 0 : 0, r = ownPhys.spec.b; if (w > 0) { const l = r * (1 - Math.cos(w)); root.position.x -= Math.sin(b.heading) * l; root.position.z += Math.cos(b.heading) * l; root.position.y += r * Math.sin(w); } root.rotation.set(ownPhys.slope + w, -b.heading, -ownPhys.lean + tilt); } const buzz = mineNow && !od ? Math.sin(ctx.uniforms.uTime.value * 97) * 0.00045 * (1 - Math.min(1, abs(ownPhys.v) / 9)) : 0;
    if (root.visible) { model.pose({ steer: ownPhys.bar + stand * -0.42, wheelF: ownPhys.wheelF, wheelR: ownPhys.wheelR, xf: ownPhys.sf.x - stand * 0.012, xr: ownPhys.sr.x - stand * 0.015, kmh: mineNow ? p.speed * 3.6 : 0, stand }); model.sprung.position.y += buzz; model.env.update(b.heading); model.material.u.uSeated.value = mineNow && act?.do !== 'on' ? 1 : 0; model.material.u.uChain.value = -ownPhys.wheelR * 0.09; root.updateMatrixWorld(); }
    for (const V of [now, act?.V]) if (V && !V.own) { V.sync(); V.node.updateMatrixWorld(true); }
    // ---- the door, and the inside of the car when one can look in or out of it
    const boxed = act?.V ?? now; if (boxed?.S.how === 'door') cabin.show(boxed, boarding.on ? boarding.side : 1, boarding.on ? boarding.door * boarding.openTo : 0, (f.bar ?? 0) * 9, drive && !boarding.on && camera.name() === 'first' && !ctx.debugCam); else { cabin.hide(); if (!drive && cars.best?.type && cars.best.type !== ahead) { ahead = cars.best.type; cabin.ready({ S: seatOf(ahead), type: ahead }); } }
    // ---- the body
    const seated = now ?? (act?.do === 'off' ? act.V : null), open = seated && (seated.S.how !== 'door' || !!seated.S.seen), first = drive && camera.name() === 'first' && !ctx.debugCam, eyesNow = !drive && camera.name() === 'eyes' && !ctx.debugCam, climb = boarding.on;
    if (open) { const mine = seated.own; rider.ride(dt, { bar: f.bar ?? 0, lean: f.lean, speed: drive ? p.speed : 0, accel: f.accel ?? 0, yaw: f.yaw ?? 0, foot: climb ? 1 : f.foot ?? 0, gas: f.gas, brake: f.brk, look: first ? 0 : C.look.yaw, lookPitch: first ? 0 : C.look.pitch, reverse: drive && p.speed < -0.15 && !down, air: f.air, bounce: mine ? -(f.sf.x + f.sr.x) / 2 : 0, drop: mine ? model.sprung.position.y : 0, tilt: mine ? tilt : -(seated.g.lean || 0), pedal: (seated.g.dist || 0) / 3.9 }); rider.sit.headless(first && !climb); }
    const lift = act?.do === 'lift'; if (climb) boarding.pose(); else if (lift) boarding.bend(); if (climb || !drive) rider.walk.headless(first || eyesNow || !drive && !climb && camera.name() === 'third' && camera.arm < 0.6);
    if (fall.on) view.eye.copy(fall.eye); else if (climb || lift) view.eye.copy(boarding.eye); else if (!drive) view.eye.copy(walker.eye); else if (open) { view.eye.copy(rider.sit.eye); view.eye.x *= 0.6; view.eye.applyMatrix4(rider.sit.group.parent.matrixWorld); } else view.eye.set(now.S.hip[0], now.S.hip[1] + 0.67, now.S.hip[2] + 0.02).applyMatrix4(now.node.matrixWorld);
    view.phys = f; view.moving = !drive && p.speed > 0.4; view.pace = drive ? 0 : p.speed; view.Y = walker.visY;
    lights.update(dt, { on: p.headlight, brake: drive ? f.brk : 0, steer: C.steer, speed: p.speed, still: mineNow && f.still > 0.2 && f.gear === 0, mode: p.mode, hazard: !!down && mineNow }); if (now && !now.own) now.g.ind = lights.side;
    fx.update(dt, f, drive ? p : f.p, drive); props.update(dt, f); cars.update(dt, !now); cars.paint(); camera.update(dt, view);
  };
  inWater(1e7, 1e7); rider.show('bike'); return api; // the grid of the water is built now, not in the middle of the ride
}
