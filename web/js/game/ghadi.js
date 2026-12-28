// The black SUV (type `gaadi`, model traffic/bake/suv.mjs): its four doors turn, the windows go down, and whoever sits in it is seen through the dark glass. Everybody gets in and out the way people do: door, one turns on the seat, feet first, stands up, door shut.
// Works for every vehicle of this type, whoever drives it: the player, a man of the gangs (game/gang.js), a film (game/gang_film.js).
//   ctx.modules.ghadi { spawn(x, z, h, { y, color, seed }) -> V   the SUV stands there and can be driven like any other vehicle
//     is(V), side(V, i) -> [x, z, h] where one stands beside door i      seats: 0 front left, 1 back right, 2 back left, 3 back middle, 4 at the wheel (only when it is not the player)
//     sit(a, V, i) at once, enter(a, V, i, then) and leave(a, V, i, then) as one sees it (1.3 s; a = actor of cast.js, hidden there as long as he is in here), men(V), busy(V)
//     door(V, d, open) d = 0 front right, 1 front left, 2 back right, 3 back left      glass(V, d | -1, down) 0 shut .. 1 open
//     byHand(V, side, angle) the door while the player gets in or out (bike/cabin.js), update(dt) }
import * as THREE from 'three';
import { CARS } from '../traffic/carspec.js'; import { SIT, GESTURE } from '../traffic/limbs.js'; import { flow, pose } from '../traffic/gestures.js'; import { castOf } from './cast.js';
const { sin, cos, min, max, abs, hypot, PI } = Math, TYPE = 'gaadi', C = CARS[TYPE], Z = -C.L / 2, OPEN = 1.13, FAR = 170, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, S3 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** seat -> place in CARS.gaadi.seat5, door */ const SEAT = [[1, 1], [2, 2], [3, 3], [4, 3], [0, 0]], TIME = 1.35, SKIN = C.W / 2;
export async function create(ctx) {
  const cast = castOf(ctx), state = new WeakMap(), M = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), T = new THREE.Vector3(), SC = new THREE.Vector3(), V3 = new THREE.Vector3(); let ids = null, hinge = null, shapes = null, now = 0, live = [];
  const TR = () => ctx.modules.traffic, fleet = () => TR()?.fleet, sfx = (name, x, y, z, gain = 0.7) => ctx.events.emit('sfx', { name, x, y, z, gain }), g0 = V => V?.g ?? V, of = V => { const g = g0(V); let s = state.get(g); if (!s) state.set(g, s = { g, door: [0, 0, 0, 0], want: [0, 0, 0, 0], shut: [9, 9, 9, 9], hand: 0, glass: [0, 0, 0, 0], down: [0, 0, 0, 0], gun: [0, 0, 0, 0], men: [], moves: [] }); return s; };
  function ready() {
    if (ids) return true; const F = fleet(); if (!F?.id.has(TYPE)) return false; const id = n => F.id.get(TYPE + n) ?? -1; ids = [0, 1, 2, 3].map(i => id('_d' + i)); if (ids[0] < 0) { ids = null; return false; }
    // the hinges: where the skin is, 3.5 cm further in. The doors were baked round them
    hinge = [0, 1, 2, 3].map(i => [(i & 1 ? -1 : 1) * hingeX(F, i), C.hinge[i >> 1] + Z]); shapes = [cut(F, id('_g')), ...[0, 1, 2, 3].map(i => cut(F, id('_g' + i)))]; return true;
  }
  /** x of a hinge, read from the glass: the pane was cut out of the same skin (its middle lies 1.6 cm under it) */
  const hingeX = (F, i) => { const m = F.models[F.id.get(TYPE)], out = m.hinge?.[i >> 1]; return out ?? SKIN - 0.058; };
  /** a model of the fleet as a geometry of its own (glass has to be see-through, the fleet is not) */
  function cut(F, m) { const [a, n] = F.models[m].lods[0], x = F.mesh.geometry.index.array, at = new Map(), P = [], N = [], I = []; for (let i = a; i < a + n; i++) { const v = x[i]; let k = at.get(v); if (k === undefined) { at.set(v, k = P.length / 3); P.push(F.pack.pos[v * 4] / 2000, F.pack.pos[v * 4 + 1] / 2000, F.pack.pos[v * 4 + 2] / 2000); const e = F.pack.nor[v * 2] / 32767, f = F.pack.nor[v * 2 + 1] / 32767; let X = e, Y = f; const W = 1 - abs(e) - abs(f); if (W < 0) { X = (1 - abs(f)) * (e >= 0 ? 1 : -1); Y = (1 - abs(e)) * (f >= 0 ? 1 : -1); } const l = hypot(X, Y, W) || 1; N.push(X / l, Y / l, W / l); } I.push(k); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.userData.shared = true; return g; }
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x07090b, roughness: 0.03, metalness: 0.0, transparent: true, opacity: 0.66, depthWrite: false, side: THREE.DoubleSide }); glassMat.name = 'ghadi glass'; ctx.mat.patch(glassMat); const group = new THREE.Group(); group.name = 'ghadi'; ctx.scene.add(group); const pool = [];
  const panes = k => pool[k] ??= (() => { const g = new THREE.Group(); g.matrixAutoUpdate = false; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(shapes[i], glassMat); m.matrixAutoUpdate = false; m.raycast = () => {}; m.renderOrder = 4; g.add(m); } group.add(g); return g; })();
  /** the body as it stands on its springs */
  function frame(g, o = M) { o.makeRotationFromEuler(E.set(g.pitch || 0, -g.heading, -(g.lean || 0), 'YXZ')).setPosition(g.x, g.y ?? 0, g.z); A.makeRotationFromEuler(E.set(g.pit || 0, 0, -(g.rol || 0), 'ZXY')).setPosition(0, 0.35 + (g.hev || 0), 0); o.multiply(A).multiply(B.makeTranslation(0, -0.35, 0)); return o; }
  /** where he is: seat k, u = 0 sits .. 1 stands outside. -> x, height of the hip, z, turn, how far he sits, from the middle of the car */
  function path(k, u, k0, o) {
    const [p, d] = SEAT[k], [x, y, z] = C.seat5[p], s = d & 1 ? -1 : 1, door = C.hinge[d >> 1] + 0.50, turn = S3(0, 0.40, u), slide = S3(0.05, 0.42, u), up = S3(0.40, 0.80, u), out = S3(0.34, 0.86, u), step = S3(0.84, 1, u);
    o.x = lerp(lerp(x, s * 0.60, slide), s * (SKIN + 0.34), out); o.z = lerp(lerp(z, door + 0.16, slide * 0.7), door + 0.10 + (k === 3 ? 0.62 : 0) * step, out) + Z; o.h = s * lerp(1.30 * turn, PI / 2, step); o.sit = 1 - up; o.hip = lerp(y, 0.905 * k0, S3(0.36, 0.82, u)); o.walk = S3(0.30, 0.42, u) * (1 - S3(0.88, 1, u)); return o;
  }
  const way = {}, man = (a, V, k, u) => { const o = path(k, u, a.k0 ?? 1, way); frame(g0(V)); T.set(o.x, 0, o.z).applyMatrix4(M); return o; };
  function people(F, t, s) {
    for (let k = 0; k < 5; k++) {
      const m = s.men[k]; if (!m) continue; if (!cast.list.includes(m.a)) { s.men[k] = null; continue; } const a = m.a, k0 = a.k0 ?? 1, o = path(k, m.u, k0, way), ground = o.sit < 0.02 || m.u > 0.45 ? S3(0.45, 0.82, m.u) : 0; T.set(o.x, o.hip - 0.905 * k0, o.z).applyMatrix4(M); let y = T.y; if (ground > 0) { const gy = m.gy ?? s.g.y ?? 0; y = lerp(y, gy, ground); }
      const wheel = k === 4, want = a.aim !== null && a.aim !== undefined ? 0 : wheel ? GESTURE.push : m.u < 0.1 && !a.gun ? GESTURE.lap : 0, gun = a.gun; a.amp = 0.55 * o.walk; a.ph = (a.ph ?? 0) + 0.10 * o.walk; if (m.u < 0.5 && !(a.aim !== null && a.aim !== undefined)) a.gun = ''; const keep = [a.low, a.twist]; a.low = 0; const g = flow(a, want, t), [w] = SIT(o.sit, 0.36, k0), pi = (s.g.pitch || 0) + (s.g.pit || 0), i = F.add(a.m, T.x, y, T.z, s.g.heading + o.h, -pi * (1 - ground), 0, a.ph, a.amp, t + a.seed * 60, g, a.col, a.col2, a.seed, s.g.fade ?? 1, a.turn ?? 0, -0.10 * o.sit + 0.42 * S3(0.30, 0.50, m.u) * (1 - S3(0.55, 0.85, m.u)), 0, w + (a.say ?? 0), k0, true); pose(F, i, a, t); if (o.sit < 0.5) F.contact(T.x, y, T.z, s.g.heading + o.h, 0.27, 0.26, 0, 0.5 * ground); a.gun = gun; [a.low, a.twist] = keep;
      if (abs((s.g.heading + o.h) - a.h) > 1e-4) a.h = s.g.heading + o.h; a.x = T.x; a.y = y; a.z = T.z;
    }
  }
  cast.also((F, t) => {
    now = t; let n = 0; if (ready()) {
      live.length = 0; const cam = F.cam; for (const L of [TR().guests, TR().sim?.list ?? []]) for (const g of L) if (g.type === TYPE || g.T?.name === TYPE) { if (g.hidden && !g.gaadiShown) continue; if (hypot(g.x - cam.x, g.z - cam.z) > FAR) { continue; } live.push(g); }
      for (const g of live) {
        const s = of(g), f = g.fade ?? 1, near = hypot(g.x - cam.x, g.z - cam.z) < 95; frame(g); const G = near ? panes(n++) : null; if (G) { G.matrix.copy(M); G.visible = f > 0.5; G.matrixWorldNeedsUpdate = true; G.children[0].matrix.identity(); }
        for (let i = 0; i < 4; i++) { const a = (i & 1 ? -1 : 1) * OPEN * s.door[i]; A.makeRotationY(a).setPosition(hinge[i][0], 0, hinge[i][1]); if (G) { const p = G.children[i + 1]; p.visible = s.glass[i] < 0.97; if (p.visible) p.matrix.copy(A).multiply(B.makeTranslation(0, -0.43 * s.glass[i], 0)); } B.multiplyMatrices(M, A).decompose(T, Q, SC); E.setFromQuaternion(Q, 'YXZ'); F.add(ids[i], T.x, T.y, T.z, -E.y, -E.x, -E.z, 0, 0, 0, 0, g.color ?? 0x0a0b0d, g.color2 ?? 0x010101, g.seed ?? 0.2, f, 0, 0, 0, 0, 1, true); }
        people(F, t, s);
      }
    } for (let i = 0; i < pool.length; i++) if (i >= n) pool[i].visible = false;
  });
  const api = {
    TYPE, is: V => (V?.type ?? V?.T?.name) === TYPE, get ready() { return ready(); }, state: of, SEATS: SEAT,
    spawn(x, z, h, { y = null, color = 0x0a0b0d, seed = 0.198 } = {}) { const cars = ctx.modules.bike?.cars; if (!cars?.make) return null; const V = cars.make(TYPE, { x, z, y: y ?? ctx.ground.at(x, z, 0.6, 0.6).y, heading: h, color, seed }); V.g.color2 = 0x010101; return V; },
    side(V, i) { const g = g0(V), s = SEAT[i][1] & 1 ? -1 : 1, z = C.hinge[SEAT[i][1] >> 1] + 0.60 + (i === 3 ? 0.62 : 0) + Z, x = s * (SKIN + 0.34), a = sin(g.heading), b = cos(g.heading); return [g.x + b * x - a * z, g.z + a * x + b * z, g.heading + s * PI / 2]; },
    door(V, d, open = true) { const s = of(V); s.want[d] = +open; }, glass(V, d, down = 1) { const s = of(V); if (d < 0) s.down.fill(down); else s.down[d] = down; },
    men: V => of(V).men.map(m => m?.a), busy: V => of(V).moves.length > 0,
    sit(a, V, i) { const s = of(V); a.hidden = true; a.solid = false; a.way = null; a.lie = null; s.men[i] = { a, u: 0 }; return a; },
    /** he opens, gets in and shuts the door */
    enter(a, V, i, then = null) { const s = of(V); api.sit(a, V, i); s.men[i].u = 1; s.men[i].gy = a.y; s.moves.push({ i, a, dir: -1, t: 0, then }); s.want[SEAT[i][1]] = 1; },
    leave(a, V, i, then = null) { const s = of(V); if (s.men[i]?.a !== a) api.sit(a, V, i); const [x, z] = api.side(V, i); s.men[i].gy = ctx.ground.at(x, z, (g0(V).y ?? 0) + 0.6, 0.8).y; s.moves.push({ i, a, dir: 1, t: 0, then }); s.want[SEAT[i][1]] = 1; },
    drop(a, V) { const s = of(V); for (let k = 0; k < 5; k++) if (s.men[k]?.a === a) s.men[k] = null; s.moves = s.moves.filter(m => m.a !== a); a.hidden = false; a.solid = undefined; }, empty(V) { const s = of(V); for (const m of s.men) if (m) api.drop(m.a, V); },
    byHand(V, side, angle) { const s = of(V), d = side > 0 ? 0 : 1, k = clamp(angle / OPEN, 0, 1); s.hand = 2; s.by = d; s.door[d] = s.want[d] = k; },
    update(dt) {
      if (ctx.hold) return; { const B = ctx.modules.bike, V = B?.vehicle, r = B?.rider; if (V && V.type === TYPE && ctx.player.mode !== 'walk' && r?.sit?.group && !B.act) { const w = r.walk.group.visible, aim = ctx.modules.hathiyar?.aiming; r.sit.group.visible = !w; if (aim) { const s = of(V), d = w ? 0 : 1; s.down[d] = 1; s.gun[d] = 3; } } } // he shoots out of the window with the other body (hathiyar_gaadi.js)
      for (const g of live) {
        const s = of(g); if (s.hand > 0 && !--s.hand) s.want[s.by] = 0;
        for (let j = s.moves.length - 1; j >= 0; j--) { const m = s.moves[j], d = SEAT[m.i][1]; if (m.t === 0 && (s.door[d] < 0.62 || s.moves.some(q => q !== m && SEAT[q.i][1] === d && q.t > 0 && q.t < TIME * 0.9))) continue; /* two through one door: one after the other */ m.t += dt; const u = min(1, m.t / TIME), q = s.men[m.i]; if (!q) { s.moves.splice(j, 1); continue; } q.u = m.dir > 0 ? u : 1 - u; if (u < 1) continue; s.moves.splice(j, 1); s.shut[d] = m.dir > 0 ? 0.75 : 0.12; if (m.dir > 0) { s.men[m.i] = null; const a = m.a; a.hidden = false; a.solid = undefined; a.look = undefined; a.amp = 0; } m.then?.(m.a); }
        for (let k = 0; k < 5; k++) { const a = s.men[k]?.a, d = SEAT[k][1]; if (!a || s.men[k].u > 0.1) continue; if (a.aim !== null && a.aim !== undefined) { s.down[d] = 1; s.gun[d] = 3; } } for (let d = 0; d < 4; d++) if (s.gun[d] > 0 && (s.gun[d] -= dt) <= 0) s.down[d] = 0; // the window goes down for whoever points a weapon out of it
        for (let i = 0; i < 4; i++) { if (s.shut[i] < 9 && !s.moves.some(m => SEAT[m.i][1] === i) && (s.shut[i] -= dt) <= 0) { s.shut[i] = 9; s.want[i] = 0; } const was = s.door[i], w = s.want[i]; if (was !== w) { s.door[i] = w > was ? min(w, was + dt * (3.4 - 2.2 * was)) : max(w, was - dt * (1.6 + 3.4 * (1 - was))); if (s.hand <= 0) { const [hx, hz] = hinge ? hinge[i] : [0, 0], a = sin(g.heading), b = cos(g.heading), x = g.x + b * hx - a * hz, z = g.z + a * hx + b * hz; if (was === 0) sfx('door_open', x, (g.y ?? 0) + 1, z); if (s.door[i] === 0 && was > 0) sfx('door_shut', x, (g.y ?? 0) + 1, z, 0.9); } } const v = s.down[i]; if (s.glass[i] !== v) s.glass[i] = v > s.glass[i] ? min(v, s.glass[i] + dt / 0.9) : max(v, s.glass[i] - dt / 1.1); }
      }
    },
  };
  return api;
}
