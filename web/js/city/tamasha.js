// What the big gatherings at the roadside have in common (khudai.js, dangal.js, rally.js): put people there, let them jump aside when a vehicle comes at them, let those who were hit fall and get up again (walkers.js), and see that there are not two of them at once.
import { act } from '../traffic/gestures.js'; import { wrap } from './lane.js';
const { sin, cos, min, max, abs, hypot, atan2, sign, random, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export function tamasha(ctx, all) {
  const P = ctx.player, col = ctx.collision, A = { men: [], L: null, sp: 0, vx: 0, vz: 0,
    /** somebody or something that stands there: life.actors draws it, drivers keep off */
    put(kind, x, z, h, more) { const o = { m: A.L.id(kind), kind, x, y: 0, z, h, ph: random() * 6, amp: 0, lean: 0, turn: 0, lift: 0, tilt: 0, roll: 0, v: 0, vx: 0, vz: 0, seed: random(), k0: 0.96 + 0.08 * random(), ...more }; if (o.thing) o.k0 = more?.k0 ?? 1; if (!(o.m >= 0)) return o; A.L.actors.push(o); A.men.push(o); return o; },
    drop(o) { const L = A.L.actors, i = L.indexOf(o), k = A.men.indexOf(o); if (i >= 0) L.splice(i, 1); if (k >= 0) A.men.splice(k, 1); },
    clear() { for (const o of [...A.men]) A.drop(o); A.men.length = 0; A.bare(); },
    /** nothing grows and no litter lies inside this circle (world/groundmesh_plants.js knows one) */
    bare(x = 0, z = 0, r = -1) { ctx.modules.ground?.parts?.plants?.bare?.value.set(x, z, r); },
    /** how fast the player was a moment ago: when somebody is hit the vehicle has already lost its speed */
    tick(dt) { const s = hypot(P.vel.x, P.vel.z); if (P.mode !== 'walk' && s >= A.sp - 14 * dt) { A.sp = s; A.vx = P.vel.x; A.vz = P.vel.z; } else A.sp = max(0, A.sp - 14 * dt); },
    /** a vehicle comes straight at o: a jump to the side. -> true while it lasts */
    dodge(o, dt) {
      if (o.jump) { const j = o.jump; j.t -= dt; const v = 3.6 * min(1, j.t * 3), x = o.x + j.x * v * dt, z = o.z + j.z * v * dt; o.x = x; o.z = z; o.vx = j.x * v; o.vz = j.z * v; o.v = 0; o.ph += v * dt * 3.6; o.amp += (1.1 - o.amp) * min(1, 12 * dt); o.lean = 0.16; o.h += clamp(wrap(atan2(j.x, -j.z) - o.h), -9 * dt, 9 * dt); if (j.t <= 0) { o.jump = null; o.lean = 0; act(o, o.seed < 0.5 ? 'angry' : 'what', 2.6 + 2 * o.seed, A.L.t); o.look = 3; } return true; }
      if (P.mode === 'walk' || A.sp < 2.4 || abs(P.pos.y - o.y) > 1.5) return false; const f = P.vel.x / (A.sp || 1), k = P.vel.z / (A.sp || 1), dx = o.x - P.pos.x, dz = o.z - P.pos.z, al = dx * f + dz * k, si = dz * f - dx * k; if (al < 0 || al > 2.4 + A.sp * 0.95 || abs(si) > 0.75 + (P.hw ?? 0.35)) return false;
      if (al > 2.6 && col.raycast(P.pos.x, 0.8, P.pos.z, o.x, 0.8, o.z) < 1) return false; /* a wall between them */ if (o.brave > 0) { o.brave -= dt; return false; } let s = si < 0 ? -1 : 1; const open = q => { const x = o.x - k * q * 1.7, z = o.z + f * q * 1.7; return col.buildingAt(x, z) < 0 && col.raycast(o.x, 0.7, o.z, x, 0.7, z) >= 1; }; if (!open(s)) { if (!open(-s)) return false; s = -s; } if (random() < 0.05) { o.brave = 1; return false; } o.jump = { t: 0.62 + 0.2 * random(), x: -k * s, z: f * s }; return true;
    },
    /** whoever was hit goes over to the walkers, falls, gets up and is angry. stay(o) = not him. -> those who were hit */
    hurt(stay) {
      const K = A.men.filter(w => w.struck); for (const w of K) w.struck = false; if (!K.length || A.sp < 2.2 || P.mode === 'walk') return []; const W = A.L.walkers, o = K.filter(w => !w.thing && !stay?.(w)); for (const w of o) { A.drop(w); if (w.up && w.sit) { w.kind = w.up; w.m = A.L.id(w.up); } W.join({ m: w.m, kind: w.kind, x: w.x, y: w.y, z: w.z, h: w.h, seed: w.seed, k0: w.k0 }, A.vx, A.vz, sign(-(w.x - P.pos.x) * A.vz + (w.z - P.pos.z) * A.vx) || 1); } return o;
    },
    /** turn the head to a point, at most this far */
    look(o, x, z, dt, most = 0.95) { const a = clamp(wrap(atan2(x - o.x, -(z - o.z)) - o.h), -most, most); o.turn = (o.turn ?? 0) + (a - (o.turn ?? 0)) * min(1, 3.2 * dt); },
    /** four walls round a box: middle, direction, half length, half width, height */
    box(x, z, h, hl, hw, y) { const s = sin(h), c = -cos(h), K = [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => [x + s * hl * a - c * hw * b, z + c * hl * a + s * hw * b]), w = []; for (let a = 0; a < 4; a++) w.push(...K[a], ...K[(a + 1) % 4], 0, y); return w; },
    /** is there another big gathering? me = my own name */
    busy(me) { const p = all.parts ?? {}; return !!(p.baraat?.party || p.herd?.herd || ['khudai', 'dangal', 'rally'].some(k => k !== me && p[k]?.on)); } };
  return A;
}
export { act, wrap, clamp, PI };
