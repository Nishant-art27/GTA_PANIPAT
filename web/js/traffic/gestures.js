// What people do with their hands: telephone, look at the phone, scold, wave, talk to each other, hands behind the back. The movements themselves are in the vertex shader (limbs.js); here is who makes which one, and when.
// Others set one for a while with act(o, 'angry', seconds, now): talk.js for whoever speaks, walkers for whoever was hit or had to jump. No three.js in here.
import { GESTURE, GRIPS } from './limbs.js';
const { min, max, floor, abs } = Math, frac = x => x - floor(x);
const OLD = /^(elder|chacha|man3|kurta)$/, YOUNG = /^(man2|lad|jacket|college|pony|office)$/, NONE = /^(tau|dadi|boy|girl)$/; // tau and dadi have the arms under the shawl
/** what somebody does on the way or while standing about: from the kind and the seed, so it stays the same */
export function habit(kind, seed) { const r = frac(seed * 57.31); if (NONE.test(kind)) return 0; if (OLD.test(kind)) return r < 0.42 ? GESTURE.back : r < 0.47 ? GESTURE.call : 0; if (YOUNG.test(kind)) return r < 0.13 ? GESTURE.call : r < 0.27 ? GESTURE.phone : 0; return r < 0.07 ? GESTURE.call : r < 0.12 ? GESTURE.phone : 0; }
/** a pair that stands or walks together: one speaks, the other listens, then the other way round. first = which of the two; -> number of the movement */
/** mood: 'angry' two who quarrel, 'laugh' friends */
export function chat(seed, first, t, walking, mood = '') { const T = 3.2 + 3 * frac(seed * 13.7), n = floor(t / T + seed * 9), turn = (n & 1) === (first ? 0 : 1), r = frac(Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453); if (mood === 'angry') return turn ? [GESTURE.finger, GESTURE.angry, GESTURE.armsup, GESTURE.point, GESTURE.finger, GESTURE.what][floor(r * 6)] : [GESTURE.hips, GESTURE.armsup, GESTURE.folded, GESTURE.what][floor(r * 4)]; if (mood === 'laugh') return turn ? [GESTURE.talk, GESTURE.laugh, GESTURE.taali, GESTURE.talk, GESTURE.armsup][floor(r * 5)] : [GESTURE.laugh, 0, GESTURE.hips, GESTURE.laugh][floor(r * 4)]; if (turn) return r < 0.82 ? GESTURE.talk : r < 0.92 ? GESTURE.what : GESTURE.point; return walking ? 0 : first ? GESTURE.folded : r < 0.5 ? GESTURE.hips : 0; }
/** make this person do something for s seconds */
export function act(o, name, s, t) { o.act = GESTURE[name] ?? 0; o.actT = t + s; }
/** the number for the shader: movement + how much of it, and 128 x the movement before it while the arms go straight over from one to the other, without falling down in between */
export function flow(o, want, t) {
  const dt = min(0.1, max(0, t - (o.gt ?? t))); o.gt = t; if (o.actT > t) want = o.act; if (o.gun || want >= 64) want = armed(o, want); o.ga ??= 0; o.gk ??= 0; o.gp ??= 0;
  if (o.gk !== want) { if (!want) { o.ga = max(0, o.ga - 3.4 * dt); o.gp = 0; if (!o.ga) o.gk = 0; return o.ga > 0.01 ? o.gk + o.ga : 0; } if (o.gp && o.ga < 0.5) return o.gk + o.ga + 128 * o.gp; /* one change after the other */ o.gp = o.gk && o.ga > 0.55 ? o.gk : 0; o.gk = want; o.ga = o.gp ? 0 : o.ga * 0.5; }
  if (o.gk) o.ga = min(0.98, o.ga + (o.gp ? 2.6 : 3.2) * dt); if (o.ga > 0.97) o.gp = 0; return o.gp ? o.gk + max(0.011, o.ga) + 128 * o.gp : o.ga > 0.01 ? o.gk + o.ga : 0;
}

// ---- weapons and danger. Fields of an actor: gun = id of a weapon ('' none), aim = null | angle up or down: he points it, twist = trunk to the right of where his feet stand, low 0..1 crouches, lie = null | { t, side: 1 on his back, -1 on his face }, stance = what he does with it while he does not aim:
// '' (one hand: it hangs at his side; two hands: across the body) | 'ready' (muzzle low in front of him) | 'swag' (muzzle up, elbow at the hip) | 'up' (beside his head). duo: a pistol in both hands. kick: 1 with every shot. All of them may jump: pose() lets the body follow.
const LONG = /dunali|pump|shot|rifle|raifal|smg/i, BUSY = new Set([GESTURE.reload, GESTURE.hurt, GESTURE.surrender, GESTURE.signal, GESTURE.duck]);
/** 1 or 2 hands */
export const handsOf = (id, W = handsOf.weapons) => W?.[id]?.hands ?? (LONG.test(id) ? 2 : 1);
function armed(o, want) {
  if (o.lie) return 0; if (!o.gun) return want; const two = handsOf(o.gun) === 2; if (want === GESTURE.hurt) return GESTURE.hurtl; if (want === GESTURE.signal) return GESTURE.signall; if (want === GESTURE.duck) return two ? GESTURE.carry : GESTURE.up; if (BUSY.has(want)) return want;
  if (o.aim !== null && o.aim !== undefined) return two ? GESTURE.aimtwo : o.duo ? GESTURE.aimduo : GESTURE.aimone; if (o.stance === 'swag' && (o.amp ?? 0) < 0.5) return GESTURE.swag; if (o.stance === 'up') return GESTURE.up; if (two) return GESTURE.carry; return o.stance === 'ready' ? GESTURE.lowone : want;
}
const ease = (a, b, k) => a + (b - a) * k;
/** weapon, crouching, falling of actor o, drawn as number i of the fleet F at the time t: call it with what F.add() gave back. -> i */
export function pose(F, i, o, t) {
  const L = typeof o.lie === 'object' ? o.lie : null; /* cattle that lies has lie = true (city/herd.js) */ if (!o.gun && !L && !o.low && !o.twist && !o.Pq) return talks(F, i, o); const q = o.Pq ??= { t, low: 0, twist: 0, aim: 0, kick: 0 }, dt = min(0.1, max(0, t - q.t)); q.t = t;
  q.low = ease(q.low, L ? 0 : o.low ?? 0, 1 - Math.exp(-9 * dt)); q.twist = ease(q.twist, L ? 0 : max(-1.3, min(1.3, o.twist ?? 0)), 1 - Math.exp(-14 * dt)); q.aim = ease(q.aim, max(-1.1, min(1.2, o.aim ?? 0)), 1 - Math.exp(-16 * dt)); if (o.kick) { q.kick = max(q.kick, o.kick); o.kick = 0; } q.kick *= Math.exp(-13 * dt); if (L) L.t = (L.t ?? 0) + dt;
  if (i < 0) return i; const two = o.gun ? handsOf(o.gun) : 0, D = F.data, k = i * 16 + 12; D[k] = q.aim + q.kick * (two === 2 ? 0.055 : 0.13); D[k + 1] = q.twist; D[k + 2] = q.low; D[k + 3] = (L ? 0.98 * min(1, L.t / 0.7) + (L.side < 0 ? 1 : 0) : 0) + 2 * two;
  if (o.gun && !(L && L.t > 0.3)) F.held?.put(i, o.gun, F.mod[i]); /* it slips out of the hand of one who falls: hathiyar.drop() lays it there */ if (!o.gun && !L && !o.low && !o.twist && q.low < 0.004 && abs(q.twist) < 0.004) o.Pq = null; return talks(F, i, o);
}
/** somebody who speaks or listens (city/chehra.js): jaw, lips, brows and lids as one number above the crouching, head and trunk */
export function talks(F, i, o) { const b = o.bol; if (!b || i < 0) return i; const D = F.data, k = i * 16; D[k + 8] += b.yaw; D[k + 9] += b.lean; if (!o.gun) D[k + 12] += b.nod; D[k + 13] += b.twist; D[k + 14] += 2 * b.n; return i; }
/** the shadow of the feet for one who may be lying: false = nothing done, draw the usual one */
export function shade(F, o, k = 0.5) { const L = o.lie; if (!L || !(L.t > 0.35)) return false; const s = L.side < 0 ? 1 : -1; F.contact(o.x + Math.sin(o.h) * 0.85 * s, o.y, o.z - Math.cos(o.h) * 0.85 * s, o.h, 0.34, 0.92, 0, k); return true; }
/** steps for a way of v m/s: legs, and running from 2.4 m/s on. Whoever moves an actor himself calls it every frame instead of counting ph and amp */
export function stride(a, v, dt, skirt = false) {
  const run = skirt ? 0 : max(0, min(1, (v - 2.2) / 1.6)), want = min(1, v / 0.9) * (skirt ? 0.52 : 1) + run; a.ph = (a.ph ?? 0) + v * dt * (skirt ? 8.4 : 4.65 - 2.15 * run) / (a.k0 ?? 1); a.amp = (a.amp ?? 0) + (want - (a.amp ?? 0)) * min(1, dt * 8);
}
/** where the muzzle is while he aims (or the hand, when he does not): out = [x, y, z, dx, dy, dz]. reach = metres from the hand to the muzzle, high = how far it is above the hand */
export function muzzle(o, out = [], reach = 0.2, high = 0.06) {
  const q = o.Pq, k = o.k0 ?? 1, a = q ? q.aim : o.aim ?? 0, two = handsOf(o.gun) === 2, g = GRIPS[two ? GESTURE.aimtwo : o.duo ? GESTURE.aimduo : GESTURE.aimone], low = q?.low ?? o.low ?? 0, w = min(1, o.amp ?? 0), h = o.h + (q?.twist ?? o.twist ?? 0), s = Math.sin(h), c = -Math.cos(h), ca = Math.cos(a), sa = Math.sin(a);
  const y0 = g[1] - 1.355 + high, f0 = g[2] + reach, f = (f0 * ca - y0 * sa + 0.42 * Math.sin(0.36 * low + 0.05 - 0.35 * a)) * k, y = (1.355 + y0 * ca + f0 * sa - 0.45 * (1 - Math.cos(0.36 * low)) - 0.03 - low * (0.385 * (1 - w) + 0.12 * w)) * k; // right of a heading: (-c, s)
  out[0] = o.x + s * f - c * g[0] * k; out[1] = o.y + y; out[2] = o.z + c * f + s * g[0] * k; out[3] = s * ca; out[4] = sa; out[5] = c * ca; return out;
}
