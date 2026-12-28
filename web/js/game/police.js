// The traffic police: at the crossings where a policeman stands (data/signals.json, by day), and only when he can see it. Over the red light, much too fast past him, on the wrong side, on one wheel, into somebody or into another vehicle: whistle, arm up, "Side pe lagao!".
// Whoever stops gets a challan and three answers. Whoever rides on has a Bolero with a blue and red light behind him (chase.js) until he stops or is out of its reach. No arrest, no shots, no bribes: a joke costs more, the receipt is always written.
// ESTIMATES: the sums have the order of the Motor Vehicles Act of 2019 (red light about 1000 rupees, dangerous driving 1000 to 5000); how strict somebody is that day is made up.
//   ctx.modules.police  { S: { on, jeep } (switches: no police at all; no Bolero, then the challan comes on the phone), state: 'free' | 'stop' | 'talk' | 'chase', busy, catch(kind) = as if he had seen it (tests), save(), load(o) }
import { castOf } from './cast.js';
import { line as words, SAY } from './jobs_text.js';
import { rs } from './money.js';
import { createChase } from './chase.js';
const { sin, cos, atan2, hypot, abs, min, max, round, random, floor, PI } = Math, any = L => L[floor(random() * L.length)];
const SUM = { red: 1000, fast: 1500, hit: 2500, ram: 1500, wrong: 1500, wheelie: 2000, patakha: 500, chappal: 700 }, WHY = { red: 'Laal batti', fast: 'Tez raftaar', hit: 'Aadmi ko takkar', ram: 'Gaadi ko takkar', wrong: 'Ulti side', wheelie: 'Ek pahiye pe', patakha: 'Sadak pe patakha', chappal: 'Police pe chappal', ran: 'Police se bhaagna' }, SEE = 62;
export async function create(ctx) {
  const P = ctx.player, M = ctx.modules, B = M.bike, T = M.traffic, phone = M.phone, ui = M.ui, sig = T?.graph?.sig, life = T?.life; if (!B || !sig?.list?.length || !phone?.ask) return {}; const cast = castOf(ctx), g = T.graph;
  // every stop line of the crossings with a signal: where it is, which way its drivers go
  const lines = []; for (const j of sig.list) for (const a of j.app) { const e = g.E[a.d >> 1], o = {}; g.point(a.d, max(0, e.len - a.stop), o); lines.push({ j, a: sig.by.get(a.d), x: o.x, y: o.y ?? 0, z: o.z, dx: o.dx, dz: o.dz, w: e.w, was: null }); }
  const S = { on: true, jeep: true }; let state = 'free', cop = null, post = null, kind = '', fine = 0, t = 0, calm = 6, tick = 0, caught = 0, later = [], stood = 0, blow = 0; const chase = createChase(ctx, cast);
  const whistle = (k = 0) => { const S = M.sound, o = cop ?? P.pos; S?.mix?.small?.('whistle', S.B?.whistle?.[k], o.x, 1.7, o.z, 1, 1.5); }, tell = (key, v, q) => phone.tell(cop, 'Police', words(key, v), q), moving = () => P.mode !== 'walk' && !!B.vehicle, slow = () => abs(P.speed) < 0.9;
  /** the policeman of a crossing who can see the player, nearest first */
  function eye(r = SEE, j = null) { let best = null, bd = r; for (const o of life.near) { if (!o.police || o.gone || j && o.police !== j || abs(o.y - P.pos.y) > 3.5) continue; const d = hypot(o.x - P.pos.x, o.z - P.pos.z); if (d < bd && (ctx.collision?.raycast?.(o.x, o.y + 1.75, o.z, P.pos.x, P.pos.y + 1.1, P.pos.z) ?? 1) > 0.97) { bd = d; best = o; } } return best; }
  /** somebody did something: the policeman steps out of his duty and lifts the arm */
  function seen(what, o) {
    if (!S.on || M.wanted?.stars /* bigger things are going on */ || M.kahani?.on /* a mission of the story: he follows somebody or is being chased, that is enough */ || state !== 'free' || calm > 0 || !o || !moving() && what !== 'patakha' && what !== 'chappal') return false; kind = what; fine = SUM[what] ?? 1000; post = { o, x: o.x, z: o.z, h: o.h }; o.kind = 'police'; cop = cast.take(o); if (!cop) { post = null; return false; } cop.m = life.id('police2'); cop.k0 = 1.02; cop.name = 'Police'; cop.onhit = () => { cop = null; run(); };
    state = 'stop'; t = 0; stood = 0; blow = 0; whistle(0); cast.face(cop, P.pos.x, P.pos.z); tell('police.stop', {}, { mood: 'angry', rank: 5 }); return true;
  }
  /** back to the crossing, and the crossing gets its policeman back */
  function home() { const a = cop, p = post; cop = post = null; if (!p) { const q = chase.officer(); if (a) { a.habit = null; cast.go(a, q?.x ?? a.x + 6, q?.z ?? a.z, { v: 1.6, fade: true }); a.way.limit = 14; } return; } /* he came with the Bolero: back into it */ const back = () => { p.o.gone = false; p.o.here = true; p.o.back = 0; p.o.h = p.h; life.nearT = 0; if (a) cast.drop(a); }; if (!a || !cast.list.includes(a)) { p.o.back = (life.t ?? 0) + 60; return; } a.m = life.id('police3'); a.habit = null; if (hypot(a.x - p.x, a.z - p.z) < 1) return back(); cast.go(a, p.x, p.z, { v: 1.6, then: back }); a.way.limit = 45; }
  function free(rest = 14) { state = 'free'; calm = rest; phone.line(null, 'police'); chase.stop(); home(); }
  // ---------------------------------------------------------------------------------------------------------------- the challan
  function charge(n, why, key, v) { const q = M.money?.fine?.(n, 'Challan: ' + why) ?? { owed: 0 }; if (key) tell(key, { n, ...v }, { act: 'hand' }); ctx.events.emit('sfx', { name: 'switch', x: P.pos.x, y: P.pos.y + 1, z: P.pos.z, gain: 0.8 }); if (q.owed) ui.toast(`Itne paise nahi the. ${rs(q.owed)} udhaar likha gaya.`, { icon: 'info', ms: 5200 }); caught++; }
  function talk() {
    state = 'talk'; t = 0; phone.line(null, 'police'); const ran = kind === 'ran', l = words('police.' + kind, { n: fine }), why = WHY[ran ? 'ran' : kind]; phone.tell(cop, 'Police', l, { act: 'angry', mood: 'angry', rank: 5, asked: true }); let q = null; const end = () => { if (state === 'talk') free(); };
    const pay = () => { charge(fine, why, 'police.paid'); end(); };
    const mercy = () => { const luck = (ran ? 0.12 : 0.5) / (1 + 0.45 * caught); if (random() < luck) { if (random() < 0.4) { tell('police.free', {}, { act: 'hand' }); caught++; } else charge(200, why, 'police.less', { n: 200 }); } else charge(fine, why, 'police.nomercy'); end(); };
    const joke = () => { if (random() < (ran ? 0.06 : 0.2)) { const n = 50 * round(fine * 0.3 / 50); charge(n, why, 'police.laugh'); } else charge(fine + 500, why + ' aur comedy', 'police.nolaugh', { n: fine + 500 }); end(); };
    q = phone.ask({ who: `Police, ${why}`, text: l.r, secs: 22, end: pay, opts: [[`Challan bharo, ${rs(fine)}`, pay], [`"${any(SAY.mercy)}"`, mercy], [`"${any(SAY.joke[kind] ?? SAY.joke.fast)}"`, joke]] }); talk.q = q;
  }
  // ---------------------------------------------------------------------------------------------------------------- he does not stop
  function run() { if (state === 'free') return; talk.q?.close(true); if (!S.jeep) { if (cop) whistle(1); tell('police.loud', {}, { mood: 'angry' }); ui.toast('Number plate likh li hai. Challan phone par aayega.', { icon: 'info', ms: 5200 }); fine *= 2; online(1); return free(20); } state = 'chase'; t = 0; kind = 'ran'; fine = 2 * fine; tell('police.chase', {}, { mood: 'angry', rank: 5 }); if (cop) { whistle(1); cast.act(cop, 'point', 4); } if (post) cast.after(5, () => { if (state === 'chase') home(); }); chase.start(); }
  /** the number plate is known: the challan comes later on the phone */
  function online(p) { if (random() < p) later.push({ n: fine / 2, at: 25 + 40 * random() }); }
  function pursue(dt) {
    const s = chase.update(dt); if (s === 'caught') { const at = chase.officer(); cop = at && cast.add({ kind: 'police3', name: 'Police', ...at, k0: 1.02 }); if (cop) { cop.kind = 'police'; walkTo(); } state = 'stop'; t = 0; stood = 9; phone.line(null, 'police'); return; }
    if (s === 'lost') { ui.toast('Bach gaye! Par number plate dekh li hai unhone.', { icon: 'info', ms: 5200 }); online(0.4); free(20); return; } if (s === 'tired') { ui.toast('Police ne peecha chhod diya. Challan phone par aayega.', { icon: 'info', ms: 5200 }); online(1); free(20); return; }
    phone.line({ kind: 'police', title: 'Police peeche hai', sub: s === 'near' ? 'Ruk jao, ya gali mein ghuso' : 'Door niklo, ya side pe lagao', clock: null, ok: null, bad: true }, 'police');
  }
  /** he comes to the player, to the side where the handlebar or the window is */
  function walkTo() { const V = B.vehicle ?? { x: P.pos.x, z: P.pos.z, y: P.pos.y, heading: P.heading, hw: 0.4, g: {} }; let best = null; for (const s of [1, -1]) for (const b of [-0.2, 0.7, -1]) { const h = V.heading, X = s * (V.hw + 0.75), x = V.x + cos(h) * X - sin(h) * b, z = V.z + sin(h) * X + cos(h) * b; if (B.cars.stand(x, z, V.y, null, V.g?.id)) continue; const d = hypot(x - cop.x, z - cop.z) + (s < 0 ? 1 : 0); if (!best || d < best.d) best = { x, z, d }; } cop.m = life.id('police3'); cop.habit = null; if (best && best.d < 60) { cast.go(cop, best.x, best.z, { v: best.d > 12 ? 3.4 : 1.9, then: () => cop && cast.face(cop, P.pos.x, P.pos.z) }); cop.way.limit = 9; } }
  // ---------------------------------------------------------------------------------------------------------------- what he sees
  let fell = false, hits = 0;
  function watch(dt) {
    if (!moving()) { for (const l of lines) l.was = null; return; } const x = P.pos.x, z = P.pos.z, hs = sin(P.heading), hc = -cos(P.heading), v = P.speed;
    for (const l of lines) { const dx = x - l.x, dz = z - l.z; if (abs(dx) > 40 || abs(dz) > 40 || abs(P.pos.y - l.y) > 2.5) { l.was = null; continue; } const a = dx * l.dx + dz * l.dz, b = -dx * l.dz + dz * l.dx, was = l.was; l.was = a; if (was === null || was >= 0 || a < 0 || a - was > 6 || abs(b) > l.w / 2 + 0.8 || v < 1.6 || hs * l.dx + hc * l.dz < 0.35 || !l.j.on || !l.j.man) continue; if (sig.light(l.a, T.sim.t) === 2 && sig.light(l.a, T.sim.t - 0.9) === 2) seen('red', eye(SEE, l.j)); }
    hits -= dt; const f = B.phys; if (hits <= 0 && v > 0.5) for (const h of f.hits) if (h.v > 2.4 && h.nx * hs + h.nz * hc < -0.35 /* with our nose: whoever drives into us is not our fault */ && (h.id >= 0 || /^(bike|scooter|auto|erick|cycle)/.test(h.kind))) { hits = 2; seen('ram', eye(45)); break; }
    tick -= dt; if (tick > 0) return; tick = 0.15; if (v > 15.5) { const o = eye(16); if (o) seen('fast', o); }
  }
  // what game/daring.js counts as points he counts as an offence, if he sees it
  ctx.events.on('stunt', e => { if (e?.kind === 'wrong') seen('wrong', eye(55)); else if (e?.kind === 'wheelie' || e?.kind === 'wheelie on') seen('wheelie', eye(48)); }); ctx.events.on('moment', e => { if (/^(rally|dangal|khudai) hit$/.test(e?.kind)) seen('hit', eye(48)); }); ctx.events.on('moment', e => { if (e?.kind === 'baraat hit') seen('hit', eye(48)); else if (e?.kind === 'chappal police') seen('chappal', eye(20)); else if (e?.kind === 'patakha' || e?.kind === 'rocket' && e.low) seen('patakha', eye(48)); });
  ctx.events.on('person-hit', e => { if (e?.speed > 2.4 && moving() && hypot(e.x - P.pos.x, e.z - P.pos.z) < 9) seen('hit', eye(48)); }); ctx.events.on('teleport', o => { if (state !== 'free' && hypot((o?.x ?? 0) - lx, (o?.z ?? 0) - lz) > 60) { talk.q?.close(true); free(8); } });
  let lx = 0, lz = 0;
  const api = {
    S, get state() { return state; }, get busy() { return state !== 'free'; }, get cop() { return cop; }, get fine() { return fine; }, chase, lines, eye, /** for tests */ catch(what = 'red') { calm = 0; const o = eye(90) ?? life.near.find(o => o.police && !o.gone); return seen(what, o); }, /** the Bolero after the player, wherever he is */ hunt() { if (state !== 'free') return; state = 'stop'; kind = 'red'; fine = SUM.red; run(); },
    /** somebody has told them the number: a challan of n rupees comes on the phone after `at` seconds */ report(n, at = 40) { if (S.on && later.length < 4) later.push({ n, at }); }, save: () => ({ on: S.on, jeep: S.jeep, caught, later: later.map(l => ({ n: l.n, at: round(l.at) })) }), load(o) { if (o) { S.on = o.on !== false; S.jeep = o.jeep !== false; } caught = max(0, floor(+o?.caught || 0)); later = (Array.isArray(o?.later) ? o.later : []).filter(l => l?.n > 0 && l.n < 1e5 && l.at >= 0).slice(0, 5).map(l => ({ n: +l.n, at: +l.at })); },
    update(dt) {
      lx = P.pos.x; lz = P.pos.z; calm = max(0, calm - dt); for (const l of later) if ((l.at -= dt) <= 0) { l.done = true; charge(l.n, 'online, number plate se'); caught--; phone.note(`Phone: online challan, ${rs(l.n)}. Photo mein tum muskura rahe ho.`); } later = later.filter(l => !l.done);
      cast.update(dt, 'police'); chase.idle(dt); if (!S.on && state !== 'free') { talk.q?.close(true); free(6); } if (state === 'free') { watch(dt); return; } t += dt; if (state === 'chase') { pursue(dt); return; } chase.step(dt);
      if (state === 'stop') {
        if (!cop) { if (kind === 'ran') { talk(); return; } return run(); } const d = hypot(cop.x - P.pos.x, cop.z - P.pos.z); if (!cop.way) cast.face(cop, P.pos.x, P.pos.z);
        if (slow() || !moving()) { if (!moving() && d > 45) return free(); /* on foot one can run away from him */ stood += dt; if (stood > 0.35 && !cop.come) { cop.come = true; walkTo(); phone.line(null, 'police'); } if (cop.come && (d < 3.2 || !cop.way && t > 1.2 || stood > 7)) { cop.come = false; talk(); } return; }
        if (cop.come && d < 26) { cop.come = false; } stood = 0; if ((blow += dt) > 2.6) { blow = 0; whistle(1); } phone.line({ kind: 'police', title: 'Police: side pe lagao', sub: `${WHY[kind]}. Ruk jao (Space)`, clock: max(0, 9 - t), ok: null, bad: true }, 'police'); if (t > 9 || d > 85) run(); return;
      }
      if (state === 'talk') { const d = cop ? hypot(cop.x - P.pos.x, cop.z - P.pos.z) : 0; if (d > 22 && !slow()) moving() ? run() : free(); }
    },
  };
  void PI; return api;
}
