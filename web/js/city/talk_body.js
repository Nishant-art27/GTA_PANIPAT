// What people do while they talk: they turn to the one they mean, raise an arm, come after the player for some seconds, throw a chappal and give up. Nobody is hurt by any of it.
// Walkers belong to traffic/walkers.js. While somebody follows the player, w.after moves him instead of the usual way; afterwards walkers.again(w) brings him back to his pavement. The arms: life.act (traffic/gestures.js).
import * as THREE from 'three'; import { act as gesture } from '../traffic/gestures.js';
const { min, max, abs, hypot, sin, cos, atan2, PI, random } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
export function createBody(ctx) {
  const T = ctx.modules.traffic, W = T.life.walkers, P = ctx.player, col = ctx.collision, turns = [], c0 = { x: 0, y: 0, z: 0 }; let run = null;
  // ---- the chappal: one of the blue and white rubber ones, two at most
  const shape = new THREE.Shape(); shape.absellipse(0, 0.075, 0.05, 0.062, 0, PI); shape.absellipse(0, -0.085, 0.04, 0.05, PI, 2 * PI); const sole = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: false, curveSegments: 7 }).rotateX(-PI / 2), strap = new THREE.TorusGeometry(0.042, 0.007, 5, 9, PI).translate(0, 0.016, -0.045), white = new THREE.MeshStandardMaterial({ color: 0xd9dcda, roughness: 0.9 }), blue = new THREE.MeshStandardMaterial({ color: 0x2456a6, roughness: 0.8 });
  const shoes = [0, 1].map(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(sole, white), new THREE.Mesh(strap, blue)); g.children[0].castShadow = true; g.visible = false; ctx.scene.add(g); return { g, v: new THREE.Vector3(), t: 0, fly: false, done: null }; });
  function fling(w, done) {
    const s = shoes.find(s => !s.fly) ?? shoes[0], D = hypot(P.pos.x - w.x, P.pos.z - w.z), f = clamp(D / 11, 0.35, 0.95), off = 0.12 + 0.035 * D, a = random() * 6.28, x = P.pos.x + P.vel.x * f * 0.8 + sin(a) * off, z = P.pos.z + P.vel.z * f * 0.8 + cos(a) * off; s.g.position.set(w.x + sin(w.h) * 0.3, w.y + 1.65, w.z - cos(w.h) * 0.3); s.v.set((x - s.g.position.x) / f, (P.pos.y + 1.15 - s.g.position.y) / f + 4.9 * f, (z - s.g.position.z) / f); s.g.rotation.set(0, random() * 6, 0); s.g.visible = true; s.fly = true; s.t = 0; s.hit = false; s.done = done; ctx.events.emit('sfx', { name: 'whoosh', x: w.x, y: 1.5, z: w.z, gain: 0.4 });
  }
  function flight(dt) {
    for (const s of shoes) { if (!s.g.visible) continue; s.t += dt; if (!s.fly) { if (s.t > 14) s.g.visible = false; continue; } const p = s.g.position; s.v.y -= 9.8 * dt; p.addScaledVector(s.v, dt); s.g.rotation.x += 11 * dt; s.g.rotation.z += 7 * dt;
      if (!s.hit && hypot(p.x - P.pos.x, p.z - P.pos.z) < 0.42 + (P.hw ?? 0.25) * 0.6 && p.y > P.pos.y + 0.1 && p.y < P.pos.y + 1.85) { s.hit = true; s.v.multiplyScalar(-0.18); s.v.y = 0.8; ctx.events.emit('sfx', { name: 'thud', x: p.x, y: p.y, z: p.z, gain: 0.35 }); ctx.modules.bike?.camera?.kick?.(0.1); s.done?.('hit'); }
      const y = ctx.ground.at(p.x, p.z, P.pos.y, 0.4)?.y ?? 0; if (p.y < y + 0.015 || s.t > 4) { p.y = y + 0.015; s.g.rotation.set(0, s.g.rotation.y, 0); s.fly = false; s.t = 0; if (!s.hit) s.done?.('missed'); ctx.events.emit('sfx', { name: 'step', x: p.x, y: p.y, z: p.z, gain: 0.6 }); } }
  }
  // ---- somebody comes after the player
  function step(w, dt) {
    const c = run; if (!c || c.w !== w) { w.after = null; return false; } c.t += dt; c.n++; const dx = P.pos.x - w.x, dz = P.pos.z - w.z, D = c.D = hypot(dx, dz), stop = P.mode === 'walk' ? 1.45 : 1.5 + (P.hw ?? 0.4) + 0.4, throwing = c.threw && c.t - c.threw < 0.75;
    if (c.t > c.left || D > 34 || c.jam > 1.3 || abs(P.pos.y - w.y) > 2.5) { finish(c.jam > 1.3 ? 'stuck' : 'gaveup'); return true; } if (c.threw && !c.gone && c.t - c.threw > 0.34) { c.gone = true; fling(w, r => c.o.threw?.(r)); }
    if (c.throws && !c.threw && c.t > 1.4 && D > 3.2 && D < 15 && (c.t > c.left - 3.2 || P.speed > c.sp + 0.6)) { c.threw = c.t; act(w, 'wave', 0.7); c.o.throwing?.(); }
    const top = D > stop && !throwing ? c.sp * clamp((D - stop) * 1.4, 0.35, 1) : 0, want = atan2(dx, -dz), dh = wrap(want - w.h); w.h = wrap(w.h + clamp(dh, -6 * dt, 6 * dt)); w.v += (top * (abs(dh) > 1.2 ? 0.3 : 1) - w.v) * min(1, dt * 5); const mx = sin(w.h) * w.v, mz = -cos(w.h) * w.v, x0 = w.x, z0 = w.z; w.x += mx * dt; w.z += mz * dt; c.near = D < stop + 0.8 ? c.near + dt : 0;
    if (c.n % 2 === 0) { c0.x = w.x; c0.y = w.y; c0.z = w.z; const q = col.resolve(c0, 0.24, w.y + 0.45); if (q.hit) { if (q.stuck) { w.x = x0; w.z = z0; } else { w.x = c0.x; w.z = c0.z; } } for (const v of T.sim.list) { const ux = w.x - v.x, uz = w.z - v.z; if (abs(ux) > 7 || abs(uz) > 7 || abs(v.y - w.y) > 2) continue; const a = ux * v.fx + uz * v.fz, b = -ux * v.fz + uz * v.fx, HW = v.T.hw + 0.3; if (abs(b) < HW && a < v.T.len / 2 + 0.3 && a > -(v.T.tail ?? v.T.len / 2) - 0.3) { const k = (HW - abs(b)) * (b < 0 ? -1 : 1); w.x += -v.fz * k; w.z += v.fx * k; } } const g = ctx.ground.at(w.x, w.z, w.y, 0.45)?.y; if (Number.isFinite(g) && abs(g - w.y) < 0.6) w.y += (g - w.y) * 0.4; }
    const m = hypot(w.x - x0, w.z - z0) / (dt || 1); c.jam = top > 1 && m < 0.4 ? c.jam + dt : max(0, c.jam - dt); w.vx = mx; w.vz = mz; w.ph += min(m, 4.5) * dt * (w.sk ? 6.4 : m > 2 ? 3.3 : 4.65) / w.k0; w.amp += (min(1.25, m / 1.6) * (w.sk ? 0.55 : 1) - w.amp) * min(1, dt * 7); w.turn *= 1 - min(1, 5 * dt); w.fade = 1; w.sx = w.sz = 0; w.alarm = 0; w.hold = false; w.gaze = 0; return true;
  }
  function finish(why) { const c = run; if (!c) return; run = null; c.w.after = null; if (!c.w.down) W.again?.(c.w); c.o.end?.(why); }
  /** a movement of the arms for some seconds: talk angry call phone wave namaste back what dance hips folded point hand. Only for people who stand or walk */
  const act = (o, name, secs = 3) => { if (o?.hands) gesture(o.hands, name, secs, o.t); /* in a room: game/inside.js */ else if (o && (o.st || o.stand || o.cast /* game/cast.js */)) T.life.act?.(o, name, secs); };
  return {
    act, get chasing() { return run; }, shoes, fling,
    /** he turns to a point and stays that way for some seconds. A walker stands still meanwhile, people who sit do not turn */
    face(o, x, z, secs = 4) { if (!o) return; if (o.cast) { o.look = atan2(x - o.x, -(z - o.z)); return; } if (o.st) { for (const w of [o, o.lead]) if (w && !w.on && !w.after) { w.gaze = W.clock + secs; w.gx = x; w.gz = z; } } else if (o.stand && !o.police?.on) { let q = turns.find(q => q.o === o); if (!q) turns.push(q = { o, h: o.h, to: 0, t: 0 }); q.t = secs; q.to = atan2(x - o.x, -(z - o.z)); } },
    /** o: {secs, throws, end(why), throwing(), threw('hit' | 'missed')}. One at a time -> true when he comes */
    chase(w, o = {}) { if (run || !w?.st || w.down || w.dog || w.on || typeof W.again !== 'function') return false; if (w.lead) w.lead = null; for (const u of W.list) if (u.lead === w) u.lead = null; run = { w, o, t: 0, n: 0, left: o.secs ?? 9, throws: !!o.throws, threw: 0, gone: false, near: 0, jam: 0, D: 9, sp: 3.2 + 0.8 * w.seed }; w.after = step; w.gaze = 0; w.rest = 0; return true; },
    /** the matter is settled */ calm(why = 'calm') { finish(why); },
    update(dt) {
      for (let i = turns.length - 1; i >= 0; i--) { const q = turns[i], to = q.t > 0 ? q.to : q.h, d = wrap(to - q.o.h); q.t -= dt; q.o.h = wrap(q.o.h + clamp(d, -3.2 * dt, 3.2 * dt)); if (q.t <= 0 && abs(d) < 0.02) { q.o.h = q.h; turns.splice(i, 1); } } // customers turn back to their shop
      if (run && run.w.down) { run.w.after = null; const c = run; run = null; c.o.end?.('fell'); } if (shoes[0].g.visible || shoes[1].g.visible) flight(dt);
    },
    /** six times a second: is he still there? */ slow() { if (run && !W.list.includes(run.w)) { const c = run; run = null; c.o.end?.('gone'); } },
  };
}
