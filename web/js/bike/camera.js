// All views. On foot: over the shoulder, first person. At the wheel: bike/drive-camera.js (chase, close, first, cinematic). C goes through them, dragging the mouse looks around.
// Getting in and out is one long move: whatever view was there last glides over into the new one, round the person and never through a wall. No cuts except after a jump on the map.
import * as THREE from 'three';
import { createDriveCamera } from './drive-camera.js';
import { TYPES } from '../traffic/types.js';
const TALL = new Map([...TYPES.map(t => [t.name, t.two ? 1.15 : t.h ?? 1.6]), ['own', 1.15]]);
const WALK = ['third', 'eyes'], NAMES = { third: 'Walking camera', eyes: 'First person' };
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const ease = (rate, dt) => 1 - Math.exp(-rate * dt), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, stepUp = (a, b, v = 0) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function createCamera(ctx, C) {
  const cam = ctx.camera, p = ctx.player, drive = createDriveCamera(ctx), pivot = new THREE.Vector3(), want = new THREE.Vector3(), aim = new THREE.Vector3(), tmp = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const S = { drive, walk: 0, yaw: p.heading, arm: 5, fov: 62, snap: true, base: 0, wheel: false }; // wheel: the last picture was one of the driving views
  S.name = () => p.mode === 'walk' ? WALK[S.walk] : drive.name();
  S.next = () => { S.glide(0.5); C.look.pitch = 0; if (p.mode !== 'walk') { C.look.yaw = 0; drive.next(); return; } S.walk = (S.walk + 1) % WALK.length; S.arm = 99; ctx.events.emit('toast', NAMES[S.name()]); };
  S.set = n => { const j = WALK.indexOf(n); if (j >= 0) S.walk = j; else drive.set(n); S.snap = true; };
  /** on foot the mouse turns the walker's view directly */
  S.turn = () => { S.yaw = wrap(S.yaw + C.look.yaw); C.look.yaw = 0; };
  S.kick = v => drive.kick(v);
  /** the direction nearest to h from which one sees him with room behind him: when he steps out of a door the wall is at his back, so the view is along the street */
  S.open = (h = p.heading) => { let best = h, top = -1; for (const d of [0, 0.55, -0.55, 0.95, -0.95, 1.3, -1.3]) { const a = h + d, sn = Math.sin(a), cs = Math.cos(a), x = p.pos.x, y = p.pos.y + 1.5, z = p.pos.z, t = Math.min(1, ctx.collision.raycast(x, y, z, x - sn * 2.9, y + 0.4, z + cs * 2.9, THIN)) - 0.13 * Math.abs(d); if (t > top) { top = t; best = a; } } S.yaw = wrap(best); S.snap = true; };
  const floor = (x, z, y) => Math.max(ctx.ground.at(x, z, y, 0.6).y, ctx.modules.inside?.floor?.(x, z, Math.min(y, p.pos.y + 0.6)) ?? -Infinity), THIN = 0.6, PULL = 5; // THIN: walls shorter than this are poles, trunks and pillars, the camera walks past them. PULL: how fast it comes closer when it knows that a wall is coming (m/s)
  const room = (w, gap) => w - gap > 0.55 ? w - gap : Math.max(0.1, Math.min(0.55, w - 0.14)); // close to a wall: right behind the head instead of behind the wall
  /** On foot: how long may the arm be now, so that it is short enough when he and the view are where they will be within 0.6 s? So a wall that comes in between is known before it is there, and there is no cut */
  let rate = 0, was = 0, lift = 0; function soon(dt, y, cp, sp, D) {
    const c = ctx.collision, v = p.vel, sv = Math.hypot(v.x, v.z); rate += (clamp(wrap(S.yaw - was) / dt, -6, 6) - rate) * ease(12, dt); was = S.yaw; if (S.snap) { rate = 0; return 99; } let k = 0; if (sv > 0.2) { k = c.raycast(pivot.x, y + 0.9, pivot.z, pivot.x + v.x * 0.6, y + 0.9, pivot.z + v.z * 0.6, THIN); k = k < 1 ? Math.max(0, k * 0.6 - 0.3 / sv) : 0.6; } else if (Math.abs(rate) < 0.05) return 99; // k: seconds he can go on before he stands at a wall himself
    let m = 99; for (let i = 1; i < 5; i++) { const t = i * 0.15, u = Math.min(t, k), a = S.yaw + rate * t, sn = Math.sin(a), cs = Math.cos(a), x = pivot.x + v.x * u, z = pivot.z + v.z * u, dx = cs * 0.32 - sn * cp * D, dy = sp * D + 0.1, dz = sn * 0.32 + cs * cp * D, L = Math.hypot(dx, dy, dz); for (const o of [-0.4, 0.4]) { const q = c.raycast(x, pivot.y, z, x + dx + cs * o, pivot.y + dy, z + dz + sn * o, THIN); if (q < 1) m = Math.min(m, room(q * L, 0.25) + PULL * (t - 0.14)); } } return m; // 0.4 m to both sides: he may turn a little, 0.14 s: it arrives before the wall does
  }
  /** keep the camera out of walls: the arm gets shorter in good time (ahead: the longest it should be now), at once when a wall is there all the same, and grows back slowly */
  function place(from, to, dt, minGap = 0.32, ahead = 99) {
    const roof = ctx.modules.inside?.ceiling; if (roof < to.y + 0.15) to.y = Math.max(from.y - 0.3, roof - 0.15);
    tmp.copy(to).sub(from); const L = tmp.length() || 1; let t = ctx.collision.raycast(from.x, from.y, from.z, to.x, to.y, to.z, THIN), max = t < 1 ? room(t * L, minGap) : L;
    // also test a bit to both sides, so a corner does not cut through the picture
    const sx = -tmp.z / L * 0.28, sz = tmp.x / L * 0.28; for (const k of [-1, 1]) { t = ctx.collision.raycast(from.x, from.y, from.z, to.x + sx * k, to.y, to.z + sz * k, THIN); if (t < 1) max = Math.min(max, room(t * L, minGap)); }
    S.arm = max < S.arm || S.snap ? max : ahead < S.arm ? Math.max(ahead, S.arm - (PULL + 6 * (S.arm - ahead)) * dt) : Math.min(ahead, S.arm + (max - S.arm) * ease(2.6, dt)); const d = Math.min(S.arm, L); to.copy(from).addScaledVector(tmp, d / L);
    const g = floor(to.x, to.z, Math.max(to.y, p.pos.y + 0.4)) + 0.32; if (to.y < g) to.y = g; return d / L;
  }
  /** On foot the camera does not go through vehicles: it rises over the roof of a car that stands behind him, and stays on his side of a van, a bus or a lorry. Moves pivot -> want; parked ones are asked for eight times a second */
  let near = [], ask = 0, over = 0; const HIGH = 2.05; function vehicles(dt) {
    if ((ask -= dt) <= 0 || S.snap) { ask = 0.125; near = ctx.modules.inside?.now ? [] : (ctx.modules.bike?.cars?.around?.(p.pos.x, p.pos.z, p.pos.y, 4.5) ?? []).map(c => ({ x: c.x, z: c.z, h: c.heading, hl: c.hl, hw: c.hw, top: c.y + (TALL.get(c.type) ?? 1.2) })); }
    let need = 0, L = Math.hypot(want.x - pivot.x, want.z - pivot.z), stop = L; const box = (x, z, h, hl, hw, top) => {
      const s = Math.sin(h), c = -Math.cos(h), ax = pivot.x - x, az = pivot.z - z, dx = want.x - pivot.x, dz = want.z - pivot.z; let t0 = 0, t1 = 1; for (const [o, d, r] of [[ax * s + az * c, dx * s + dz * c, hl + 0.25], [-ax * c + az * s, -dx * c + dz * s, hw + 0.25]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(o) > r) return; continue; } const u = (-r - o) / d, v = (r - o) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } if (t0 >= t1) return;
      if (top - p.pos.y <= HIGH) need = Math.max(need, top + 0.55); else if (t0 > 0) stop = Math.min(stop, Math.max(0.35, t0 * L - 0.12)); }; for (const c of near) box(c.x, c.z, c.h, c.hl, c.hw, c.top);
    for (const v of ctx.modules.traffic?.sim?.list ?? []) if (Math.abs(v.x - p.pos.x) < 9 && Math.abs(v.z - p.pos.z) < 9 && Math.abs(v.y - p.pos.y) < 2) box(v.x, v.z, v.heading ?? Math.atan2(v.fx, -v.fz), v.T.len / 2, v.T.hw, v.y + (v.T.h ?? 1.6));
    if (stop < L) { const k = stop / L; want.x = pivot.x + (want.x - pivot.x) * k; want.z = pivot.z + (want.z - pivot.z) * k; } const to = need ? Math.max(0, need - want.y) : 0; over = S.snap ? to : over + (to - over) * ease(to > over ? 12 : 4, dt); if (over > 0.005) { want.y += over; aim.y -= over * 0.35; }
  }
  // ---- the move from one view to another
  const N = 40, M = { t: 0, T: 1, p: new THREE.Vector3(), c: new THREE.Vector3(), at: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, fov: 60, da: 0, round: false, arm: 1, v: 0, free: new Float32Array(N + 1), n: -1, to: new THREE.Vector3(), ey: 0, o: new THREE.Vector3(), oy: 0, ox: 0, oz: 0, of: 60 }, c0 = new THREE.Vector3(), c1 = new THREE.Vector3(), v0 = new THREE.Vector3(), last = new THREE.Vector3(), soft = s => s * s * s * (s * (s * 6 - 15) + 10);
  /** the point the camera has to see: the chest of the person, the middle of the vehicle he sits in */
  const heart = f => { const h = f?.spec?.tall ?? 1.7; c1.set(p.pos.x, p.pos.y + (p.mode === 'walk' || f.two ? 1.25 : h > 2 ? 0.3 + 0.66 * h : 0.42 + 0.56 * h), p.pos.z); };
  /** which way the picture looks now (compass) */
  S.viewYaw = () => wrap(-e.setFromQuaternion(cam.quaternion, 'YXZ').y);
  /** from the view of this moment to whatever comes next, in T seconds. Call it after ctx.player.pos has its new place */
  S.glide = (T = 0.95) => { if (S.snap) return; M.t = M.T = T; M.p.copy(cam.position); M.c.copy(last); M.at.copy(p.pos); e.setFromQuaternion(cam.quaternion, 'YXZ'); M.yaw = e.y; M.pitch = e.x; M.roll = e.z; M.fov = cam.fov; M.arm = 1; M.v = 0; M.n = -1; };
  /** share of the way from a to b that is free, with 0.3 m to spare in front of a wall; never closer than 0.35 m to a */
  const reach = (a, b) => { const L = a.distanceTo(b) || 1, q = 1 + 0.3 / L, t = ctx.collision.raycast(a.x, a.y, a.z, a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q, a.z + (b.z - a.z) * q, 1.3); return t < 1 ? clamp((t * (L + 0.3) - 0.3) / L, Math.min(1, 0.35 / L), 1) : 1; };
  function glide(dt, view) {
    heart(view.phys); if (S.snap || M.t <= 0 && M.arm > 0.998) { M.t = 0; M.arm = 1; last.copy(c1); return; }
    v0.copy(cam.position).sub(c1); const ey = e.setFromQuaternion(cam.quaternion, 'YXZ').y, lim = Math.max(0.6, 36 * dt); if (M.n >= 0 && M.t > 0 && (v0.distanceTo(M.to) > lim || Math.abs(wrap(ey - M.ey)) > lim)) { M.t = M.T = Math.max(M.t, 0.6); M.p.copy(M.o); M.c.copy(last); M.yaw = M.oy; M.pitch = M.ox; M.roll = M.oz; M.fov = M.of; M.arm = 1; M.v = 0; M.n = -1; } M.to.copy(v0); M.ey = ey; // the new view has jumped in the meantime (a wall came in between, somebody turned it): a new glide begins from the picture of this moment
    M.t = Math.max(0, M.t - dt); const s = 1 - M.t / M.T, k = soft(s); v0.copy(p.pos).sub(M.at); M.p.add(v0); M.c.add(v0); M.at.copy(p.pos); // the old place comes along when the person already walks or drives on
    // the way goes round a middle that wanders from the old place of the person to the new one (from the door into the seat), so both ends of it are free of walls
    e.setFromQuaternion(cam.quaternion, 'YXZ'); const y1 = e.y, x1 = e.x, z1 = e.z, f1 = cam.fov, E = cam.position, ax = M.p.x - M.c.x, az = M.p.z - M.c.z, bx = E.x - c1.x, bz = E.z - c1.z, r0 = Math.hypot(ax, az), r1 = Math.hypot(bx, bz), a0 = Math.atan2(ax, az), start = M.n < 0; if (start) M.round = r0 > 0.7 && r1 > 0.7;
    let da = M.round ? wrap(Math.atan2(bx, bz) - a0) : 0; if (!start) da += 2 * Math.PI * Math.round((M.da - da) / (2 * Math.PI)); M.da = da; // the way round is chosen once
    const at = (u, o) => { c0.copy(M.c).lerp(c1, u); if (!M.round) return o.copy(M.p).lerp(E, u); const a = a0 + da * u, r = r0 + (r1 - r0) * u; return o.set(c0.x + Math.sin(a) * r, M.p.y + (E.y - M.p.y) * u, c0.z + Math.cos(a) * r); };
    // Walls: how much room there is at every moment of the way is known from the first picture on and looked up again all the time. The camera comes closer in good time, at 8 m/s at most, and is there when the wall comes
    const far = Math.max(r0, r1, 1), i0 = Math.min(N, Math.floor(s * N)), test = i => { at(soft(i / N), v0); M.free[i] = reach(c0, v0); }; if (start) { for (let i = 0; i <= N; i++) test(i); M.n = 0; } else if (M.t > 0) for (let q = 0; q < 8; q++) test(q < 3 ? Math.min(N, i0 + q) : i0 + (M.n = (M.n + 1) % (N - i0 + 1)));
    let goal = 1; if (M.t > 0) for (let i = i0; i <= N; i++) goal = Math.min(goal, M.free[i] + 8 * Math.max(0, (i / N - s) * M.T - 0.16) / far);
    { const w = 20, d = M.arm - goal, q = Math.exp(-w * dt), g = (M.v + w * d) * dt, x = goal + (d + g) * q; M.v = (M.v - w * g) * q; const m = 14 * dt / far; M.arm += clamp(x - M.arm, -m, m); }
    at(k, v0).sub(c0).multiplyScalar(M.arm).add(c0); last.copy(c0); const g = floor(v0.x, v0.z, Math.max(v0.y, p.pos.y + 0.4)) + 0.3; if (v0.y < g) v0.y = g;
    const dy = da + wrap(y1 - M.yaw - da); cam.position.copy(v0); cam.quaternion.setFromEuler(e.set(M.pitch + (x1 - M.pitch) * k, M.yaw + dy * k, M.roll + wrap(z1 - M.roll) * k, 'YXZ')); const fv = M.fov + (f1 - M.fov) * k; if (Math.abs(cam.fov - fv) > 0.01) { cam.fov = fv; cam.updateProjectionMatrix(); } M.o.copy(v0); M.oy = e.y; M.ox = e.x; M.oz = e.z; M.of = cam.fov;
  }
  S.gliding = () => M.t > 0;
  // ---- a closer look at two people who talk to each other: S.stage = { x, y, z, tx, ty, tz, fov } (where the camera stands, where it looks) or null. The usual view goes on underneath, and whoever moves the mouse has it back at once
  const G = { k: 0, p: new THREE.Vector3(), a: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 50, p0: new THREE.Vector3(), q0: new THREE.Quaternion(), f0: 60, m: new THREE.Matrix4(), last: null, hand: 0, ly: 0, lp: 0 }, UP = new THREE.Vector3(0, 1, 0); S.stage = null;
  const under = () => { if (G.k > 0) { cam.position.copy(G.p0); cam.quaternion.copy(G.q0); cam.fov = G.f0; } }; // the usual view goes on from its own last picture
  function staged(dt, hand) {
    if (S.stage !== G.last) { G.last = S.stage; G.hand = 0; } if (S.stage && (G.hand += hand) > 0.15) S.stage = null; const o = S.stage; if (o) { const w = G.k > 0 ? ease(3, dt) : 1; v0.set(o.x, o.y, o.z); G.p.lerp(v0, w); v0.set(o.tx, o.ty, o.tz); G.a.lerp(v0, w); G.fov = o.fov ?? 50; }
    G.k = clamp(G.k + (o ? dt / 1.3 : -dt / 0.9), 0, 1); if (G.k <= 0) return; G.p0.copy(cam.position); G.q0.copy(cam.quaternion); G.f0 = cam.fov; const k = soft(G.k); G.q.setFromRotationMatrix(G.m.lookAt(G.p, G.a, UP)); cam.position.lerp(G.p, k); cam.quaternion.slerp(G.q, k); cam.fov = lerp(cam.fov, G.fov, k); cam.updateProjectionMatrix();
    const g = floor(cam.position.x, cam.position.z, Math.max(cam.position.y, p.pos.y + 0.4)) + 0.3; if (cam.position.y < g) cam.position.y = g;
  }
  S.update = (dt, view) => { if (ctx.debugCam) { S.snap = true; G.k = 0; veil(view); return; } const cut = S.snap, L = C.look, hand = Math.abs(L.yaw - G.ly) + Math.abs(L.pitch - G.lp); if (cut) { G.k = 0; S.stage = null; } under(); usual(dt, view, cut); G.ly = L.yaw; G.lp = L.pitch; staged(dt, hand); veil(view); }; // hand: what the mouse has turned since the last picture
  /** Tells the others where he is in the picture, so that nothing in front of him hides him: ctx.veil = the point the camera has to see (vehicles and people, traffic/fleet.js), uSee = the same as seen from the camera: x, y, radius (per metre of depth), depth (leaves, world/trees-mat.js). Off in the views out of his own eyes and while two people are shown */
  function veil(view) {
    const V = ctx.veil, U = ctx.uniforms.uSee.value, n = S.name(), f = view?.phys; if (ctx.debugCam || n === 'first' || n === 'eyes' || G.k > 0) { V.on = false; U.set(0, 0, 1, 0); return; } heart(f); V.x = c1.x; V.y = c1.y; V.z = c1.z; cam.updateMatrixWorld(); v0.copy(c1).applyMatrix4(cam.matrixWorldInverse); const d = -v0.z, small = p.mode === 'walk' || f?.two; V.on = d > 1.2; if (!V.on) { U.set(0, 0, 1, 0); return; }
    U.set(v0.x / d, v0.y / d, (small ? 1.25 : 1 + 0.42 * (f?.spec?.tall ?? 1.7)) / d, d + 0.3); // + 0.3: also the twigs that hang into his face
  }
  const usual = (dt, view, cut) => { if (p.mode === 'walk') walking(dt, view); else driving(dt, view); if (cut) { M.t = 0; M.arm = 1; heart(view.phys); last.copy(c1); } else glide(dt, view); };
  /** at the wheel. The eyes of a rider are those of the body on the saddle, a driver looks from the seat of the car (cabin.js) */
  function driving(dt, view) {
    const f = view.phys; if (S.snap || !S.wheel) drive.reset(); S.wheel = true; drive.update(dt, { phys: f, eye: f.two ? view.eye : null, look: C.look }); if (!f.two && drive.name() === 'first') cam.position.copy(view.eye); { const h = ctx.modules.hathiyar, k = h?.zoom ?? 0; if (k > 0) { if (drive.name() !== 'first') { cam.translateX(0.75 * k); cam.translateY(0.30 * k); cam.rotateX(0.10 * k); } cam.fov = lerp(cam.fov, 50, k * 0.85); cam.updateProjectionMatrix(); } } /* he aims out of the vehicle (game/hathiyar_gaadi.js) */ S.fov = cam.fov; S.yaw = p.heading; S.base = f.Y; S.arm = 99; S.snap = false;
  }
  function walking(dt, view) {
    S.wheel = false; const L = C.look, y = view.Y; S.base = S.snap || Math.abs(y - S.base) > 3 ? y : S.base + (y - S.base) * ease(14, dt); S.yaw = wrap(S.yaw + L.yaw); L.yaw = 0;
    if (S.name() === 'eyes') { cam.position.copy(view.eye); cam.quaternion.setFromEuler(e.set(-L.pitch, -S.yaw, 0)); { const h = ctx.modules.hathiyar, k = h?.zoom ?? 0; setFov(lerp(72 + 7 * stepUp(4.2, 6.6, view.pace), h?.fov ?? 48, k), dt, k > 0 ? 14 : 4); } S.snap = false; return; }
    const gun = ctx.modules.hathiyar, z = gun?.zoom ?? 0, face = gun?.facing; /* a weapon in the hand (game/hathiyar.js): over the right shoulder, and exactly where the cross is */ if (view.moving && L.idle > 0.6 && !face) { const d = wrap(p.heading - S.yaw); if (Math.abs(d) < 2.4) S.yaw = wrap(S.yaw + d * ease(0.9 + 0.7 * stepUp(4.2, 6.6, view.pace), dt)); } // the view follows slowly where he walks, not when he comes towards the camera
    L.pitch = clamp(L.pitch, -0.9, 1.1); S.gun = S.snap ? (face ? 1 : 0) : (S.gun ?? 0) + ((face ? 1 : 0) - (S.gun ?? 0)) * ease(11, dt); const w = Math.max(z, S.gun), pi = lerp(0.14, 0.02, w) + L.pitch, D = lerp(lerp(2.75, 2.35, w), 1.22, z), cp = Math.cos(pi), sn = Math.sin(S.yaw), cs = Math.cos(S.yaw), off = lerp(lerp(0.32, 0.44, w), 0.47, z), sx = cs * off, sz = sn * off; pivot.set(p.pos.x, S.base + 1.5, p.pos.z);
    want.set(pivot.x - sn * cp * D + sx, pivot.y + Math.sin(pi) * D + 0.1, pivot.z + cs * cp * D + sz); aim.set(pivot.x + sx + sn * 2, pivot.y + 0.06 - Math.tan(pi) * 2 * 0.75, pivot.z + sz - cs * 2); place(pivot, want, dt, 0.25, soon(dt, S.base, cp, Math.sin(pi), D));
    { const near = Math.hypot(want.x - pivot.x, want.z - pivot.z), up = clamp((1.3 - near) / 1.05, 0, 1) * 0.72; lift = S.snap ? up : lift + (up - lift) * ease(up > lift ? 14 : 5, dt); if (lift > 0.01) want.y = Math.max(want.y, Math.min(want.y + lift, (ctx.modules.inside?.ceiling ?? 99) - 0.15)); } // a wall at his back: over his head instead of into his jacket
    vehicles(dt); if (w > 0.001) { aim.sub(want).normalize(); v0.set(sn * cp, -Math.sin(pi), -cs * cp); aim.lerp(v0, Math.min(1, w * 1.02)).multiplyScalar(8).add(want); } cam.position.copy(want); cam.up.set(0, 1, 0); cam.lookAt(aim); setFov(lerp(64 + 4 * stepUp(2.4, 3.4, view.pace) + 9 * stepUp(4.2, 6.6, view.pace), gun?.fov ?? 48, z), dt, z > 0 ? 14 : 4); S.snap = false; // no lag filter on the position itself: it would jitter with the frame time
  }
  function setFov(f, dt, rate = 4) { S.fov = S.snap ? f : S.fov + (f - S.fov) * ease(rate, dt); if (Math.abs(cam.fov - S.fov) > 0.02) { cam.fov = S.fov; cam.updateProjectionMatrix(); } }
  return S;
}
