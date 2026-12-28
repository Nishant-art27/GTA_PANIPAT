// The people in a room one has walked into: they stand and talk, sit down and get up, walk round the furniture and do a job. They are drawn as actors of traffic/life.js (kind `air`: the street does not know them).
// A person of the plan (rooms.js person(), sitter(), seated()): { m model, u, d, t quarter turn, turn, y, who, act = gesture, lie: he lies there, u and d are his feet, t points from head to feet, sits: true (model with a chair of its own) | seat: height of the seat he is on, hrs: [from, to] only at these hours, k size, calm, job: [steps], pace }
// Steps of a job, over and over again: ['go', u, d, t?] ['sit', u, d, t, height] ['do', gesture, seconds] ['wait', seconds] ['face', t] ['give', act, data] ['out', seconds] (gone, comes back where he went) ['roam', seconds] ['pick', seconds] (bends down, takes something from the floor or a low board) ['end'] (stays as he is). Numbers of seconds vary by a third.
//   crew.people [{ x, y, z, u, d, lv, who, model, h, hands, sits, job ... }]   crew.do(p, steps, then)  crew.hold(p, seconds)  crew.near(r, test)  crew.add(plan person, storey)  crew.remove(p)
import { GESTURE, SIT } from '../traffic/limbs.js';
import { habit, chat, act, flow } from '../traffic/gestures.js';
import { toWorld, toRoom } from './rooms_site.js';
import { Nav } from './room_nav.js';
import { DIR } from './room_storeys.js';
const MOOD = { angry: 2, laugh: 3, scared: 4 }, OLD = /^(elder|tau|chacha|dadi)$/, YOUNG = /^(lad|college|pony|boy|girl|boy2|girl2|jacket|man2)$/; const { min, max, abs, hypot, floor, atan2, PI, exp, sin, cos } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - 2 * PI * Math.round(a / (2 * PI)), frac = x => x - floor(x);
const HOST = /^(shopkeeper|waiter|owner|receptionist|salesman|cashier|priest|granthi|family|teacher|trainer|hairdresser)$/, KID = /^(boy|girl|boy2|girl2)$/, STILL = /^(sitman|sitelder|charpai2|sitlady)$/;
export class Crew {
  constructor(ctx) { this.ctx = ctx; this.people = []; this.walls = 0; this.beat = 0; this.t = 0; this.lv = 0; this.speaks = new Map(); }
  get hour() { return this.ctx.clock?.h ?? 12; }
  get life() { return this.ctx.modules.traffic?.life; }
  /** at = frame of the room, L = the storeys (numbers of room_worker.js), seed of the house */
  enter(at, L, seed) {
    this.leave(); this.at = at; this.L = L; this.t = 0; this.lv = 0; /* the last visit may have ended upstairs */ this.navs = []; this.worn = new Set(); this.seed = seed; this.count = 0; this.out = atan2(at.nx, -at.nz); for (const R of L) for (const [i, p] of R.people.entries()) if (!p.hrs || this.hour >= p.hrs[0] && this.hour < p.hrs[1] || p.hrs[0] > p.hrs[1] && (this.hour >= p.hrs[0] || this.hour < p.hrs[1])) this.add(p, R.level, i);
    for (const a of this.people) { if (a.sits || a.want || a.pair || a.job || a.seat) continue; const b = this.people.find(q => q !== a && q.lv === a.lv && !q.sits && !q.want && !q.pair && !q.job && !q.seat && hypot(q.x - a.x, q.z - a.z) < 2.3 && abs(wrap(atan2(q.x - a.x, a.z - q.z) - a.h)) < 0.8 && abs(wrap(atan2(a.x - q.x, q.z - a.z) - q.h)) < 0.8); if (b) { a.pair = b; b.pair = a; a.first = true; } } // two who stand close and look at each other talk in turns
    this.see(0, true); return this.people;
  }
  /** clothes come from the seed (fleet.js): one with a clear colour for this man that nobody else in the room wears */
  dress(s, young) { const worn = this.worn; if (young && frac(s * 13.7) > 0.95) s = frac(s + 0.013); /* no grey hair on the young */ for (let k = 0; k < 40; k++, s = frac(s + 0.61803)) { const c = floor(frac(s * 17.13) * 11.99); if (k < 30 ? !/^(1|3|5|7|9|10|11)$/.test(c) || worn.has(c) : false) continue; if (worn.size > 5) worn.clear(); worn.add(c); return s; } return s; }
  add(p, lv = 0, i = -1) {
    const life = this.life, m = life?.id?.(p.m) ?? -1, k = this.count++, s = this.dress(((this.seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0) / 4294967296, YOUNG.test(p.m)), still = !!p.sits || STILL.test(p.m), h = wrap(this.out - p.t * PI / 2 + (p.turn ?? 0)), k0 = p.k ?? (KID.test(p.m) ? 0.70 + 0.12 * frac(s * 91.7) : 0.95 + 0.09 * frac(s * 53.1));
    const o = { m, kind: p.m, x: 0, y: 0, z: 0, h, ph: 0, amp: 0, lift: 0, turn: 0, lean: 0, tilt: 0, roll: 0, limbs: 1, raw: 0, seed: s, k0: still ? 1 : k0, col: 0xffffff, air: true, floor: true, room: true }, q = { o, g: o, i, plan: p, lv, u: p.u, d: p.d, up: p.y ?? 0, h, home: h, who: p.who ?? 'person', model: p.m, name: p.name, lies: !!p.lie, sits: still, seat: p.seat ?? 0, down: p.seat ? 1 : 0, turn: 0, t: s * 60, hands: {}, want: GESTURE[p.act] ?? null, calm: !!p.calm, greets: !still && !p.seat && !p.quiet && !p.lie && HOST.test(p.who), job: p.job ?? null, at: 0, mode: '', left: 0, v: 0, round: 0, pace: p.pace ?? (OLD.test(p.m) ? 0.7 : 0.95), stay: 0, face: p.mood ?? 0 /* his face: FACE in traffic/limbs.js */, stoop: OLD.test(p.m) ? 0.09 : 0, x: 0, y: 0, z: 0 };
    o.extra = F => { if (!q.off && this.near2(q) < 400) F.contact(q.x, q.y, q.z, o.h, 0.26 * k0, 0.24 * k0, 0, still || q.down > 0.5 ? 0.3 : 0.42); }; this.set(q); if (q.job) q.at = floor(frac(s * 7.7) * q.job.length * (p.start ?? 1)) % q.job.length; this.people.push(q); if (m >= 0 && this.L) { life.actors.push(o); q.shown = true; } return q;
  }
  near2(q) { const c = this.ctx.camera.position; return (q.x - c.x) ** 2 + (q.z - c.z) ** 2; }
  set(q) { const [x, z] = toWorld(this.at, q.u, q.d), o = q.o; o.tilt = q.lies ? -PI / 2 : 0; q.x = o.x = x; q.z = o.z = z; q.y = this.at.y + this.L[q.lv].base + q.up; o.y = q.y; if (q.down > 0 && q.seat) { const [c, low] = SIT(q.down, q.seat, o.k0); o.limbs = c + q.face; o.lift = low; } else if (q.bend > 0) { const [c, low] = SIT(q.bend * 0.8, 0.5 * o.k0, o.k0); o.limbs = c + q.face; o.lift = low; o.x += 0.26 * q.bend * sin(q.h); o.z -= 0.26 * q.bend * cos(q.h); } else { o.limbs = 1 + q.face; o.lift = 0; } if (!q.sits) o.h = q.h; }
  /** does this one move about by himself? Then he is no wall of the room */
  moves(q) { return !!(q.job || q.task); }
  nav(lv) { return this.navs[lv] ??= new Nav(this.L[lv], i => { const q = this.people.find(p => p.lv === lv && p.i === i); return !q || this.moves(q); }); }
  remove(q) { const i = this.people.indexOf(q); if (i >= 0) this.people.splice(i, 1); this.hide(q); }
  hide(q) { const A = this.life?.actors, i = A ? A.indexOf(q.o) : -1; if (i >= 0) A.splice(i, 1); q.shown = false; }
  leave() { for (const q of this.people) this.hide(q); this.people = []; this.ctx.collision?.clearWalls('inside#'); this.walls = 0; this.L = null; }
  /** whoever is on another floor is not drawn, unless he is near the hole of the stairs */
  see(dt, now) { this.beat -= dt; if (this.beat > 0 && !now) return; this.beat = 0.3; const A = this.life?.actors; if (!A) return; for (const q of this.people) { const on = !q.off && q.o.m >= 0 && (q.lv === this.lv || abs(q.lv - this.lv) === 1 && this.byHole(q)) && (this.people.length < 26 || q.lv !== this.lv || this.sees(q)); if (on && !q.shown) { A.push(q.o); q.shown = true; } else if (!on && q.shown) this.hide(q); } }
  byHole(q) { const R = this.L[max(q.lv, this.lv)]; return R.holes.some(h => q.u > h[0] - 3 && q.u < h[1] + 3 && q.d > h[2] - 3 && q.d < h[3] + 3); }
  /** many people in many rooms: only those he can see, or who are close */
  sees(q) { const c = this.ctx.camera.position, D = hypot(q.x - c.x, q.z - c.z); if (D < 3.5) return true; const K = this.ctx.collision, y = this.at.y + this.L[q.lv].base + 2.0; for (const e of [0, 0.7, -0.7]) { const nx = (c.z - q.z) / D * e, nz = (q.x - c.x) / D * e; if (K.raycast(c.x, y, c.z, q.x + nx, y, q.z + nz, 0.3, 'inside') >= 0.97) return true; } return false; }
  // ---- what others tell them
  /** these steps now, once; then() afterwards. Then his own job goes on */
  do(q, steps, then = null) { q.task = { steps, k: 0, then }; q.mode = ''; q.path = null; q.left = 0; }
  /** somebody who lies in bed gets up and stands beside it */
  wake(q) { if (!q.lies) return; const c = this.nav(q.lv).near(q.u, q.d, 2.2); q.lies = false; q.up = 0; q.plan.mood = 0; if (c) [q.u, q.d] = c; q.task = { steps: [['wait', 1]], k: 0 }; q.job = [['do', 'talk', 4], ['wait', 5]]; q.mode = ''; this.navs[q.lv] = null; this.set(q); }
  hold(q, s) { q.stay = max(q.stay, this.t + s); }
  near(r, test = () => true) { const P = this.ctx.player.pos; let best = null, top = r; for (const q of this.people) { if (q.off || q.lv !== this.lv || !test(q)) continue; const D = hypot(q.x - P.x, q.z - P.z); if (D < top) { top = D; best = q; } } return best; }
  // ---- one step after the other
  next(q) { q.mode = ''; q.path = null; const T = q.task; if (T) { T.k++; if (T.k >= T.steps.length) { q.task = null; T.then?.(q); } } else if (q.job) q.at = (q.at + 1) % q.job.length; }
  span(q, s) { return s * (0.72 + 0.56 * frac(sin((q.at + 1) * 12.9 + q.o.seed * 78 + floor(this.t)) * 43758.5)); }
  begin(q, s) {
    const [n, ...a] = s; q.mode = n; q.gest = null; if (q.down && n !== 'do' && n !== 'wait' && n !== 'face' && n !== 'end' && n !== 'give' && !(n === 'sit' && hypot(q.u - a[0], q.d - a[1]) < 0.05)) { q.mode = 'rise'; q.left = 0.75; q.spot ??= this.nav(q.lv).near(q.u, q.d, 1.2) ?? [q.u, q.d]; q.from = [q.u, q.d]; return; }
    if (n === 'do') { q.gest = GESTURE[a[0]] ?? null; q.left = this.span(q, a[1] ?? 4); } else if (n === 'wait') q.left = this.span(q, a[0] ?? 3); else if (n === 'out') { q.left = this.span(q, a[0] ?? 20); q.off = true; } else if (n === 'pick') { q.left = q.long = a[0] ?? 1.9; q.gest = GESTURE.pick; } else if (n === 'face') q.aim = this.out - a[0] * PI / 2; else if (n === 'give') { this.on?.(q, a[0], a[1]); this.next(q); }
    else if (n === 'roam') { const N = this.nav(q.lv), R = this.L[q.lv]; let to = null; for (let k = 0; k < 12 && !to; k++) { const e = Math.random() * 6.28, r = 1 + Math.random() * 3.5, u = q.u + cos(e) * r, d = q.d + sin(e) * r; if (u > 0.3 && d > 0.6 && u < R.W - 0.3 && d < R.D - 0.3 && N.free(u, d)) to = [u, d]; } if (!to) { q.mode = 'wait'; q.left = 3; return; } q.rest = a[0] ?? 4; this.walk(q, to); }
    else if (n === 'go') this.walk(q, a); else if (n === 'sit') { if (q.down) { this.next(q); return; } q.goal = a; this.walk(q, a); }
  }
  walk(q, to, no) { q.to = to; const p = this.nav(q.lv).path([q.u, q.d], to, no); q.path = p; q.jam = 0; if (!p) { q.fail = (q.fail ?? 0) + 1; q.path = []; if (q.mode === 'sit') q.lost = true; } else q.fail = 0; }
  /** towards the next corner of his way. true = he is there */
  move(q, dt) {
    const P = q.path; if (!P?.length) { q.v = 0; return true; } const [u, d] = P[0], L = hypot(u - q.u, d - q.d); if (L < (P.length > 1 ? 0.12 : 0.05)) { P.shift(); return !P.length; } const du = (u - q.u) / L, dd = (d - q.d) / L; let want = q.pace * (P.length === 1 ? clamp(L / 0.45, 0.35, 1) : 1);
    // the player, or somebody else, in his way
    const [pu, pd] = this.me, x = pu - q.u, y = pd - q.d, D = hypot(x, y), block = this.lv === q.lv && D < (this.t < q.round ? 0.56 : 0.95) /* on the way round him he may come closer */ && (x * du + y * dd) / (D || 1) > 0.35; if (!block) q.stuck = max(0, (q.stuck ?? 0) - dt); if (block) { want = 0; q.jam += dt; q.stuck = (q.stuck ?? 0) + dt; if (hypot(q.to[0] - pu, q.to[1] - pd) < 0.95 || q.stuck > 6) { q.stuck = 0; q.v = 0; return true; } /* he wanted to come to the player, or there is no way round him */ if (q.jam > 1.1) { const p = this.nav(q.lv).path([q.u, q.d], q.to, [pu, pd, 0.62]); if (p) { q.path = p; q.jam = 0; q.round = this.t + 3; } else if (q.jam > 5) { q.jam = 0; return true; } else q.jam = 0.4; } }
    else for (const o of this.people) if (o !== q && o.v > 0.1 && o.lv === q.lv && o.i + o.o.seed < q.i + q.o.seed) { const a = o.u - q.u, b = o.d - q.d, E = hypot(a, b); if (E < 0.6 && (a * du + b * dd) / (E || 1) > 0.5 && (q.jam += dt) < 1.6) { want = 0; break; } }
    const g = this.angle(du, dd), e = wrap(g - q.h); q.h = wrap(q.h + clamp(e, -5.5 * dt, 5.5 * dt)); if (abs(e) > 1.2) want *= 0.25; q.v += clamp(want - q.v, -4 * dt, 2.6 * dt); const s = min(L, q.v * dt); q.u += du * s; q.d += dd * s; return false;
  }
  angle(du, dd) { const { nx, nz } = this.at; return atan2(nz * du - nx * dd, nx * du + nz * dd); }
  step(q, dt) {
    if (this.t < q.stay && !q.down && q.mode !== 'rise') { q.v = max(0, q.v - 4 * dt); return; } const T = q.task, J = T ? T.steps[T.k] : q.job?.[q.at]; if (!J) return; if (!q.mode) { this.begin(q, J); if (!q.mode) return; }
    switch (q.mode) {
      case 'go': if (this.move(q, dt)) { if (J[3] !== undefined && this.turnTo(q, this.out - J[3] * PI / 2, dt)) return; this.next(q); } return;
      case 'roam': if (this.move(q, dt)) { q.mode = 'wait'; q.left = this.span(q, q.rest); } return;
      case 'sit': { const [u, d, t, h] = q.goal; if (!q.spot) { if (!this.move(q, dt)) return; q.spot = [q.u, q.d]; q.left = 0.8; q.seat = h ?? 0.45; } if (hypot(q.spot[0] - u, q.spot[1] - d) > 1.75) { q.spot = null; this.next(q); return; } const a = this.out - t * PI / 2; if (q.left > 0.79 && this.turnTo(q, a, dt)) return; q.left -= dt; const k = 1 - max(0, q.left) / 0.8, e = k * k * (3 - 2 * k); q.u = q.spot[0] + (u - q.spot[0]) * e; q.d = q.spot[1] + (d - q.spot[1]) * e; q.down = clamp((k - 0.25) / 0.75, 0, 1); q.h = q.home = wrap(a); if (q.left <= 0) { q.down = 1; this.next(q); } return; }
      case 'rise': { q.left -= dt; const k = 1 - max(0, q.left) / 0.75, e = k * k * (3 - 2 * k); q.down = 1 - clamp(k / 0.8, 0, 1); q.u = q.from[0] + (q.spot[0] - q.from[0]) * e; q.d = q.from[1] + (q.spot[1] - q.from[1]) * e; if (q.left <= 0) { q.down = 0; q.spot = null; q.mode = ''; } return; }
      case 'face': if (!this.turnTo(q, q.aim, dt)) this.next(q); return;
      case 'pick': { q.left -= dt; const k = 1 - max(0, q.left) / q.long, e = sin(PI * clamp(k, 0, 1)); q.bend = e * e * (3 - 2 * e); if (q.left <= 0) { q.bend = 0; this.next(q); } return; }
      case 'end': return;
      default: q.v = max(0, q.v - 4 * dt); if ((q.left -= dt) <= 0) { q.off = false; this.next(q); }
    }
  }
  turnTo(q, a, dt) { const e = wrap(a - q.h); q.v = 0; if (abs(e) < 0.06) return false; q.h = wrap(q.h + clamp(e, -4.5 * dt, 4.5 * dt)); return true; }
  /** every frame while he is inside. lv = the floor the player is on, busy: the picture is dark */
  update(dt, lv, busy) {
    const { ctx } = this, P = ctx.player.pos; this.lv = lv; this.t += dt; dt = min(dt, 0.1); this.me = toRoom(this.at, P.x, P.z); const TS = ctx.modules.talk?.S, ask = TS?.ask?.open; this.speaks.clear(); for (const u of TS?.live ?? []) if (!u.you) this.speaks.set(u.o, MOOD[u.mood] ?? 1); if (ask) { const q = this.near(3); if (q) this.hold(q, 0.6); }
    for (const q of this.people) {
      const { o } = q; if (this.moves(q)) { this.step(q, dt); if (q.off) continue; this.set(q); o.ph += q.v * dt * 4.65 / o.k0; o.amp += (min(1.25, q.v / 0.9) - o.amp) * min(1, 7 * dt); } o.lean = q.stoop + 0.03 * o.amp + 0.95 * (q.bend ?? 0); if (!q.sits) { const say = this.speaks.get(q) ?? q.plan.mood ?? 0; if (say !== q.face) { q.face = say; this.set(q); } } q.t += dt; if (q.sits || q.lv !== lv) { if (q.sits) o.raw = 0; continue; }
      let T = P; for (const o of this.speaks.keys()) if (o !== q && o.x !== undefined && (o.lv ?? lv) === lv && hypot(o.x - q.x, o.z - q.z) < 7) T = o; /* whoever speaks is looked at */ const dx = T.x - q.x, dz = T.z - q.z, l = T === P ? hypot(dx, dz) : 1.5, a = l < (q.down ? 2.6 : 4.5) ? wrap(atan2(dx, -dz) - q.h) : 0, busyHands = q.gest && q.gest !== GESTURE.talk, look = abs(a) < 2.2 && !(busyHands && l > 1.6) ? clamp(a, -1.05, 1.05) : 0; q.turn += (look - q.turn) * (1 - exp(-dt * 3.2)); o.turn = -q.turn;
      if (q.lies) { o.raw = 0; o.turn = 0; continue; } if (q.greets && !busy && this.t > 0.5 && l < 6 && abs(a) < 1.5 && q.v < 0.1) { q.greets = false; act(q.hands, KID.test(q.model) ? 'wave' : 'namaste', 2.0, q.t); }
      o.raw = flow(q.hands, q.v > 0.15 ? (q.carry ?? 0) : q.gest ?? q.want ?? (q.pair ? chat(q.pair.first ? q.pair.o.seed : o.seed, !!q.first, this.t + 40, false) : q.calm ? GESTURE.folded : q.down ? GESTURE.lap : habit(q.model, o.seed)), q.t);
    }
    this.see(dt); this.solid();
  }
  /** whoever moves about is solid for the player: two short walls that go along with him */
  solid() {
    const P = this.ctx.player.pos, W = []; for (const q of this.people) { if (!this.moves(q) || q.off || q.lv !== this.lv || q.down > 0.3) continue; if (abs(q.x - P.x) > 1.8 || abs(q.z - P.z) > 1.8) continue; const y = q.y, r = 0.1; W.push(q.x - r, q.z, q.x + r, q.z, y - 0.1, y + 1.7, q.x, q.z - r, q.x, q.z + r, y - 0.1, y + 1.7); }
    if (!W.length && !this.walls) return; const key = W.map(v => Math.round(v * 40)).join(); if (key === this.key) return; this.key = key; this.walls = W.length; if (W.length) this.ctx.collision.setWalls('inside#', W); else this.ctx.collision.clearWalls('inside#');
  }
}
void DIR;
