// What the street does when a cracker goes off: people jump, cover their ears, run some steps, turn round and scold or laugh; children want one more; dogs run off, pigeons and crows fly up, monkeys and buffaloes hurry, drivers brake and honk, now and then a parked car starts to howl.
// Nobody falls and nobody is hurt. Afterwards everybody goes back to what they did before (walkers.again). How brave somebody is is made up from the seed of the person.
//   createStreet(ctx, sound) -> { bang(x, y, z, r, what) = how many got a fright, warn(x, y, z) = somebody sees the fuse, wow(x, y, z, what, r) = something nice to look at, later(secs, fn), update(dt), list, alarms }
import { act } from '../traffic/gestures.js';
const { sin, cos, atan2, hypot, abs, min, max, random, sign, PI, floor } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; }, rnd = (a, b) => a + (b - a) * random(), any = a => a[floor(random() * a.length)];
const CHILD = /^(boy|girl)/, BEAST = /^(cow|buffalo|dog|monkey|bandar|ghodi|sand|pigeon|bull)/, MOST = 14, EARS = 17, LOOK = 42; // metres: up to EARS they cover their ears, up to LOOK they turn their heads
export function createStreet(ctx, sound) {
  const P = ctx.player, M = ctx.modules, T = M.traffic, col = ctx.collision, life = T?.life, W = life?.walkers, sim = T?.sim; if (!W?.again || !sim) return null;
  const list = [], soon = [], hops = [], alarms = [], c0 = { x: 0, y: 0, z: 0 }; let t = 0, crow = 0; const later = (secs, fn) => soon.push({ at: t + secs, fn }), say = (o, what, q) => M.talk?.say?.(o, what, { far: 40, hear: 20, ...q }), name = o => T.fleet.models[o.m]?.name ?? o.kind ?? '', kid = w => CHILD.test(w.kind ?? '') || CHILD.test(name(w));
  // ---------------------------------------------------------------------------------------------------------------- one person (or dog) that runs
  /** where to: away from the noise, where the way is free, rather not onto the road and not in front of a vehicle */
  function away(w, x, z, far) {
    const a = atan2(w.x - x, -(w.z - z)); let best = a, bs = -1e9, len = 0; for (const q of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) { const s = sin(a + q), c = -cos(a + q), free = far * col.raycast(w.x, w.y + 0.6, w.z, w.x + s * (far + 0.4), w.y + 0.6, w.z + c * (far + 0.4)), X = w.x + s * free, Z = w.z + c * free, on = ctx.ground.at(X, Z, w.y, 0.5).onRoad; let v = free - 1.1 * abs(q) - (on ? 2.2 : 0);
      for (const o of sim.list) if (abs(o.x - X) < 6 && abs(o.z - Z) < 6 && abs(o.y - w.y) < 2) { const ux = X - o.x, uz = Z - o.z, l = ux * o.fx + uz * o.fz, b = abs(-ux * o.fz + uz * o.fx); if (b < o.T.hw + 0.7 && l > -o.T.len / 2 - 0.6 && l < o.T.len / 2 + 0.6 + 1.2 * o.v) v -= 5; } if (v > bs) { bs = v; best = a + q; len = free; } } return [best, max(0, len - 0.35)];
  }
  const drop = w => { const f = w.fear; w.fear = null; if (w.after === step) w.after = null; w.lift = 0; const i = list.indexOf(w); if (i >= 0) list.splice(i, 1); return f; };
  function step(w, dt) {
    const f = w.fear; if (!f) { w.after = null; return false; } f.t += dt; f.n++;
    if (w.struck) { w.struck = false; if (hypot(P.vel.x, P.vel.z) > 2.2 && P.mode !== 'walk') { drop(w); W.knock(w, P.vel.x, P.vel.z, sign(-(w.x - P.pos.x) * P.vel.z + (w.z - P.pos.z) * P.vel.x) || 1); return true; } }
    let top = 0, to = w.h, turn = 5; w.lift = 0; if (f.t < f.jump) { w.lift = f.high * sin(PI * f.t / f.jump); if (f.left > 0) { to = f.h; turn = 7; } }
    else if (f.left > 0) { top = f.v; to = f.h; turn = 9; }
    else { f.look += dt; const you = hypot(P.pos.x - w.x, P.pos.z - w.z) < 32 && !f.sky, gx = you ? P.pos.x : f.x, gz = you ? P.pos.z : f.z; if (hypot(gx - w.x, gz - w.z) > 0.5) to = atan2(gx - w.x, -(gz - w.z)); if (!f.told && f.look > (f.cheer ? 0.15 : 0.45)) { f.told = true; if (f.move && !(w.actT > life.t + 0.3 && w.act !== 23)) act(w, f.move, f.stay - f.look + 0.3, life.t); } if (f.cheer) w.lift = 0.15 * abs(sin(f.look * 6.6 + w.seed * 6)) * min(1, (f.stay - f.look) * 3); if (f.dog || f.look > f.stay) { drop(w); W.again(w); if (f.dog) w.rest = 0; return true; } }
    const dh = wrap(to - w.h); w.h = wrap(w.h + clamp(dh, -turn * dt, turn * dt)); w.v += (top * (abs(dh) > 1.3 ? 0.35 : 1) - w.v) * min(1, dt * 7); const mx = sin(w.h) * w.v, mz = -cos(w.h) * w.v, x0 = w.x, z0 = w.z; w.x += mx * dt; w.z += mz * dt;
    if (f.n % 2 === 0) { c0.x = w.x; c0.y = w.y; c0.z = w.z; const q = col.resolve(c0, 0.24, w.y + 0.45); if (q.hit) { if (q.stuck) { w.x = x0; w.z = z0; } else { w.x = c0.x; w.z = c0.z; } } for (const v of sim.list) { const ux = w.x - v.x, uz = w.z - v.z; if (abs(ux) > 7 || abs(uz) > 7 || abs(v.y - w.y) > 2) continue; const a = ux * v.fx + uz * v.fz, b = -ux * v.fz + uz * v.fx, H = v.T.hw + 0.3; if (abs(b) < H && a < v.T.len / 2 + 0.3 && a > -(v.T.tail ?? v.T.len / 2) - 0.3) { const k = (H - abs(b)) * (b < 0 ? -1 : 1); w.x += -v.fz * k; w.z += v.fx * k; } } const g = ctx.ground.at(w.x, w.z, w.y, 0.45).y; if (abs(g - w.y) < 0.6) w.y += (g - w.y) * 0.4; }
    const m = hypot(w.x - x0, w.z - z0) / (dt || 1); if (top) { f.left -= m * dt; f.jam = m < 0.5 ? f.jam + dt : 0; if (f.jam > 0.35 || f.t > 6) f.left = 0; } w.vx = mx; w.vz = mz;
    if (f.dog) { w.ph += min(11.5 * w.v, 15 + 1.1 * w.v) * dt / w.k0; w.amp += (min(1.6, w.v / 1.9) - w.amp) * min(1, 8 * dt); if (w.v > 3) w.lift = 0.07 * abs(sin(w.ph)); } else { w.ph += min(m, 4.5) * dt * (w.sk ? 6.4 : m > 2 ? 3.3 : 4.65) / w.k0; w.amp += (min(1.25, m / 1.6) * (w.sk ? 0.55 : 1) - w.amp) * min(1, dt * 7); }
    w.turn *= 1 - min(1, 5 * dt); w.fade = 1; w.sx = w.sz = 0; w.alarm = 0; w.hold = false; w.gaze = 0; return true;
  }
  /** he gets a fright (o.cheer: is delighted instead). -> did he? */
  function fright(w, x, z, D, o = {}) {
    if (w.down || w.run || !W.list.includes(w)) return false; if (w.fear) { if (!w.dog && !o.cheer) act(w, 'ears', 1.4, life.t); return true; } if (w.after) return false; if (w.on) { if (!w.dog) act(w, 'ears', 1.3, life.t); return true; } // in the middle of the road one only walks on
    if (list.length >= MOST) { w.gaze = W.clock + 2 + 2 * w.seed; w.gx = x; w.gz = z; return false; } if (w.lead) w.lead = null; for (const u of W.list) if (u.lead === w) u.lead = null;
    const child = kid(w), slow = /^(tau|dadi|elder)/.test(w.kind ?? '') ? 0.55 : 1, f = w.fear = { t: 0, n: 0, x, z, look: 0, jam: 0, left: 0, v: 0, h: w.h, jump: 0.34, high: 0, stay: rnd(2.4, 4), move: '', told: false, dog: w.dog, sky: !!o.sky }; w.rest = 0; w.gaze = 0;
    if (w.dog) { const [h, l] = away(w, x, z, 17); f.h = h; f.left = l; f.v = rnd(6, 7.6); f.high = 0.18; f.jump = 0.2; } else if (o.cheer) { f.cheer = child; f.jump = 0.2; f.move = child ? any(['dance', 'wave', 'dance']) : any(['point', 'hips', 'talk', 'folded']); f.stay = rnd(3, 5); }
    else { act(w, 'ears', 1.5 + 0.7 * w.seed, life.t); f.high = (D < 6 ? 0.26 : D < 11 ? 0.17 : 0.07) * (slow < 1 ? 0.5 : 1); if (D < 11.5) { const [h, l] = away(w, x, z, (D < 6 ? rnd(5, 8.5) : rnd(2, 4)) * slow); f.h = h; f.left = l > 0.8 ? l : 0; f.v = (D < 6 ? rnd(3.4, 4.6) : rnd(2.4, 3.2)) * slow; } f.cheer = child; const r = random(); f.move = child ? any(['dance', 'wave']) : r < 0.42 ? 'angry' : r < 0.68 ? 'what' : r < 0.84 ? 'hips' : 'talk'; }
    w.after = step; list.push(w); return true;
  }
  // ---------------------------------------------------------------------------------------------------------------- the others
  const around = (x, y, z, r) => { const o = []; for (const w of W.list) { const D = hypot(w.x - x, w.z - z, (w.y - y) * 0.7); if (D < r) o.push([D, w]); } return o.sort((a, b) => a[0] - b[0]); };
  function hop(o, high) { if (hops.some(h => h.o === o)) return; hops.push({ o, y: o.y, t: 0, high }); }
  /** a dog that lies there gets up and is one of the walkers from now on */
  const rouse = o => { const m = life.id('dog'); if (m < 0) return null; o.gone = true; life.nearT = 0; return W.bring({ m, kind: 'dog', dog: true, top: 1.2, k0: 1, x: o.x, y: o.y, z: o.z, h: o.h, seed: o.seed, col: o.col, col2: o.col2 }); };
  /** dogs, birds, monkeys, cattle */
  function animals(x, y, z, r, mix, B) {
    for (const o of life.near) { if (o.n !== 'doglie' || o.gone || hypot(o.x - x, o.z - z) > 19 * r) continue; const w = rouse(o); if (!w) break; fright(w, x, z, 3); } // it lay there and slept
    for (const f of life.flocks) { const D = hypot(f.x - x, f.z - z); if (f.fly || D > 62 * r) continue; f.fly = 0.01; f.dx = (f.x - x) / (D || 1); f.dz = (f.z - z) / (D || 1); ctx.events.emit('sfx', { name: 'pigeon_flap', x: f.x, y: 1, z: f.z, gain: 0.7 }); }
    const parts = M.moments?.parts ?? {}, H = parts.herd?.herd, A = parts.bandar?.troop; if (H?.men && !H.alone) for (const o of H.men) if (o.beast && !(o.run > 0) && !o.lie && hypot(o.x - x, o.z - z) < 22 * r) o.run = rnd(1.4, 3); if (A?.men) for (const o of A.men) if (o !== A.robber && hypot(o.x - x, o.z - z) < 28 * r) { o.scare = 3; if (A.cryT > 1) A.cryT = rnd(0.3, 0.8); const q = o.W?.[o.k], F = q?.[4] ?? o.home?.w; if (q?.[0] === 'sit' && o.sat && F) { const k = random() < 0.5 ? 0.6 : -0.6, a = -F.dz * k, b = F.dx * k, hop = u => ['hop', q[1] + a * u, q[2], q[3] + b * u]; o.W.splice(o.k + 1, 0, hop(1), hop(-1), hop(0.7), ['sit', q[1], q[2], q[3], q[4]]); o.k++; o.sat = false; o.m = life.id('bandar'); o.limbs = 2; } } // those on the parapet hop to and fro and sit down again (ways: monkeys.js)
    if (!mix || !B) return; const cow = life.near.find(o => o.cow && hypot(o.x - x, o.z - z) < 24 * r); if (cow && random() < 0.8) later(rnd(0.7, 1.5), () => mix().small('cow', any(B().cow), cow.x, 1.2, cow.z, /^buff/.test(cow.n) ? 0.8 : 1)); // the cow lies on and says what she thinks of it
    if (t > crow && (ctx.night ?? 0) < 0.5) { crow = t + 6; for (let k = 0; k < 2; k++) later(rnd(0.5, 1.6), () => { const a = random() * 6.28; mix().small('crow', any(B().crow), x + 14 * cos(a), 9, z + 14 * sin(a), rnd(1, 1.15)); }); } if (random() < 0.6) later(rnd(1.2, 3), () => { const a = random() * 6.28; mix().small('dog', any(B().dog), x + 30 * cos(a), 0.6, z + 30 * sin(a), rnd(0.85, 1.2)); });
  }
  /** drivers brake, then they honk; whatever stands right above it hops */
  function drivers(x, y, z, r) {
    const N = []; for (const v of sim.list) { const D = hypot(v.x - x, v.z - z); if (D > 19 * r + v.T.len / 2 || abs(v.y - y) > 3.5) continue; if (v.v > 0.8) v.shock = max(v.shock, rnd(0.35, 0.85)); if (D < 1.6 + v.T.len / 2) { v.hevV += 1.1; v.pitV = (v.pitV ?? 0) + rnd(-0.5, 0.5); } const I = M.talk?.S?.info?.(v); if (I) I.bang = M.talk.S.t; N.push([D, v]); } N.sort((a, b) => a[0] - b[0]);
    for (const [k, [, v]] of N.slice(0, 3).entries()) if (k === 0 || random() < 0.6) later(rnd(0.55, 1.1) + 0.5 * k, () => { if (sim.list.includes(v)) sim.onHonk(v, true); }); return N;
  }
  function alarm(x, y, z, r) {
    if (alarms.length || random() > 0.45) return null; let best = null, bd = 13 * r; for (const o of life.near) { if (!o.car || o.car.two || o.gone || o.skip || abs(o.y - y) > 2 || /^(auto|erick|truck|bus|tractor|crick|cycle)/.test(o.car.name)) continue; const D = hypot(o.x - x, o.z - z); if (D < bd) { bd = D; best = o; } } if (!best) return null;
    const a = { o: best, left: 6.6, rung: false }; alarms.push(a); return a;
  }
  // ---------------------------------------------------------------------------------------------------------------- the bang itself
  const angry = o => { const k = M.talk?.S?.info?.(o)?.k; return k === 'c' ? {} : random() < 0.62 ? { mood: 'angry' } : { mood: 'laugh' }; };
  /** those who stand round the dancing player (naach.js) run as well; if he goes on dancing they come back */
  const scatter = (x, z, R) => { const C = M.naach?.crowd; if (C?.n && C.list.some(o => hypot(o.w.x - x, o.w.z - z) < R)) C.go(true); };
  /** r = how loud it is (1 = sutli bomb on the ground), what = list of lines */
  function bang(x, y, z, r = 1, what = 'patakha') {
    const war = what === 'goli'; /* a shot: people are led by game/bhagdad.js, here only the animals, the drivers and the alarms of parked cars */ scatter(x, z, EARS * r); let n = 0; const A = around(x, y, z, LOOK * r), folk = [], kids = []; for (const [D, w] of A) { if (war && !w.dog) continue; const wait = D / 340 + 0.05 + 0.2 * w.seed; if (D < EARS * r) { if (!w.dog) { n++; if (!w.down && !w.on) (kid(w) ? kids : folk).push(w); } later(wait, () => fright(w, x, z, D / r)); } else if (!w.dog && !w.down && !w.on && !w.after && w.seed < 0.7) later(wait + 0.2, () => { if (!w.after) { w.gaze = W.clock + 1.4 + 2.2 * w.seed; w.gx = x; w.gz = z; } }); else if (w.dog && D < 30 * r) later(wait, () => fright(w, x, z, D / r)); }
    for (const o of life.near) { if (war || o.gone || !(o.stand || o.person) || abs(o.y - y) > 3) continue; const D = hypot(o.x - x, o.z - z); if (D > EARS * r) continue; n += o.stand ? 1 : 2; if (!o.stand || o.police) { if (o.person) folk.push(o); continue; } folk.push(o); later(D / 340 + 0.05 + 0.2 * o.seed, () => { if (o.gone) return; act(o, 'ears', 1.3 + 0.6 * o.seed, life.t); hop(o, D < 7 ? 0.2 : 0.09); M.talk?.S?.body?.face?.(o, x, z, 4 + 2 * o.seed); }); later(2 + 0.6 * o.seed, () => { if (!o.gone && !(o.actT > life.t + 0.3)) act(o, any(['angry', 'what', 'hips', 'what']), rnd(2, 3.4), life.t); }); } // customers in front of the shops
    for (const o of life.actors) { if (war || o.thing || o.air || o.hl || o.dog || BEAST.test(name(o)) || abs((o.y ?? 0) - y) > 3) continue; const D = hypot(o.x - x, o.z - z); if (D > EARS * r) continue; n++; (kid(o) ? kids : folk).push(o); later(D / 340 + 0.05 + 0.2 * (o.seed ?? 0.5), () => act(o, 'ears', rnd(1.1, 1.7), life.t)); }
    const snd = () => sound.mix(), B = M.sound?.B, V = drivers(x, y, z, r), S = M.talk?.S; animals(x, y, z, r, snd() ? () => snd() ?? QUIET : null, B ? () => B : null); if (S?.eyes) S.eyes.next = max(S.eyes.next ?? 0, S.t + 7); // the small talk of the street waits
    const near = o => hypot(o.x - P.pos.x, o.z - P.pos.z), first = folk.filter(o => near(o) < 30); if (kids.length) later(rnd(1.1, 1.6), () => say(any(kids), what, { rank: 4, act: undefined })); if (first.length) later(rnd(1.7, 2.3), () => { const o = first[0]; say(o, what, { rank: 4, face: !!o.stand, ...angry(o) }); }); if (first.length > 1) later(rnd(3.7, 4.6), () => { const o = any(first.slice(1, 5)); say(o, what, { rank: 3, face: !!o.stand, ...angry(o) }); }); if (V.length && (first.length < 2 || random() < 0.4)) later(rnd(2.6, 3.4), () => { const v = V[0][1]; if (sim.list.includes(v)) say(v, what, { rank: 3, mood: 'angry' }); });
    const a = alarm(x, y, z, r); if (a && first.length) later(rnd(5, 6), () => say(any(first.slice(0, 4)), 'gaadialarm', { rank: 3, act: 'what' })); return n;
  }
  const QUIET = { small() {} };
  return {
    list, alarms, later, bang, fright,
    /** the fuse burns and somebody stands beside it: run first, shout while running */
    warn(x, y, z) { const A = around(x, y, z, 5.2).filter(([, w]) => !w.dog && !w.down && !w.on && !w.after && !kid(w)).slice(0, 3); let one = null; for (const [D, w] of A) if (random() < 0.75 && fright(w, x, z, min(D, 5))) { w.actT = 0; one ??= w; } if (one) say(one, 'sutli', { rank: 4, mood: 'scared' }); return !!one; },
    /** it only said phuss: whoever is near makes fun of it */
    phuss(x, y, z) { const A = around(x, y, z, 16).filter(([, w]) => !w.dog && !w.down && !w.after), o = A.length ? any(A.slice(0, 4))[1] : life.near.find(o => o.stand && !o.police && !o.gone && hypot(o.x - x, o.z - z) < 14); if (o) { say(o, 'phuss', { rank: 3, mood: 'laugh' }); if (W.list.includes(o) && !o.on) { o.gaze = W.clock + 3; o.gx = x; o.gz = z; } } },
    /** a rocket high up, a fountain on the road: heads turn, children are beside themselves */
    wow(x, y, z, what, r = 34) { const cx = P.pos.x, cz = P.pos.z, A = around(cx, P.pos.y, cz, r), kids = [], folk = []; let n = 0; for (const [D, w] of A) { if (w.dog || w.down || w.on || w.after || !(kid(w) || w.seed < 0.55)) continue; (kid(w) ? kids : folk).push(w); if (++n > 9) break; later(0.15 + D / 340 + 0.5 * w.seed, () => { if (kid(w)) fright(w, x, z, D, { cheer: true, sky: true }); else if (!w.after && !w.on) { w.gaze = W.clock + 2.5 + 2.5 * w.seed; w.gx = x; w.gz = z; if (w.seed < 0.25) act(w, 'point', 2.4, life.t); } }); }
      for (const o of [...life.near, ...life.actors]) if (!o.gone && !o.thing && !o.air && !o.hl && hypot(o.x - cx, o.z - cz) < r * 0.8) { if (kid(o)) { kids.push(o); later(0.4 + 0.6 * (o.seed ?? 0.5), () => act(o, any(['dance', 'wave']), 3, life.t)); } else if (o.stand && !o.police) folk.push(o); } if (kids.length) later(rnd(0.8, 1.4), () => say(any(kids), what, { rank: 3 })); if (folk.length && random() < 0.75) later(rnd(2.4, 3.6), () => say(any(folk.slice(0, 5)), what, { rank: 2 })); return n; },
    /** something lands beside a dog (chappal.js): it has had enough and makes off -> does it? */ shoo(o, x, z) { const w = o.n === 'doglie' ? rouse(o) : o; if (!w || !W.list.includes(w)) return false; if (w.run) { w.run = null; w.lift = 0; } return fright(w, x, z, 3); },
    /** people who stand about somewhere else now */ clear() { for (const w of [...list]) drop(w); soon.length = 0; for (const h of hops) h.o.y = h.y; hops.length = 0; for (const a of alarms) a.o.hoot = false; alarms.length = 0; },
    update(dt) {
      t += dt; for (let i = soon.length - 1; i >= 0; i--) if (soon[i].at <= t) { const q = soon[i]; soon.splice(i, 1); q.fn(); } for (let i = list.length - 1; i >= 0; i--) { const w = list[i]; if (w.after !== step || w.down || !W.list.includes(w)) { w.fear = null; if (w.after === step) w.after = null; list.splice(i, 1); } }
      for (let i = hops.length - 1; i >= 0; i--) { const h = hops[i]; h.t += dt; const u = h.t / 0.34; if (u >= 1) { h.o.y = h.y; hops.splice(i, 1); } else h.o.y = h.y + h.high * sin(PI * u); }
      for (let i = alarms.length - 1; i >= 0; i--) { const a = alarms[i]; if (!a.rung && a.left < 6.3) { a.rung = true; a.o.hoot = true; sound.siren(a.o); } if ((a.left -= dt) <= 0 || a.o.gone) { a.o.hoot = false; alarms.splice(i, 1); } }
    },
  };
}
