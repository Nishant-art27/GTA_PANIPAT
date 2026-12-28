// Jobs: khana by bike, sawari with auto and e-rickshaw, blankets for the bazaar, and now and then something special (mithai for a wedding, dadi to the temple, a phone that was forgotten, a buffalo that ran away).
// Which ones there are, what they pay and the time: jobs_plan.js. What is said: jobs_text.js. The people and the box: cast.js. The phone and the line on the screen: ui/phone.js.
// Nothing starts by itself. A job begins when the player takes one from the phone (J) or stops beside somebody who waves, and that happens only while he drives an auto or an e-rickshaw.
//   ctx.modules.jobs  { now = the running job or null, list, look(), take(offer), quit(), way(), stars, done, describe(job), save(), load(o) }
import { castOf, loadOf } from './cast.js';
import { Plan, MOST, fits, NEED } from './jobs_plan.js';
import { line as words } from './jobs_text.js';
import { rs } from './money.js';
import { toHindi } from '../world/shops-data.js';
import { locate } from '../ui/route.js';
import { dist } from '../ui/names.js';
import { store } from '../ui/store.js';
const { sin, cos, atan2, hypot, abs, min, max, round, floor, random, sign, PI } = Math, any = L => L[floor(random() * L.length)], to5 = v => 5 * round(v / 5), num = v => typeof v === 'number' && Number.isFinite(v);
const FOLK = ['man2', 'salwar', 'office', 'college', 'kurta', 'lad', 'saree', 'jacket', 'man1', 'salwar2', 'cardigan', 'chacha'], SHOPMAN = ['man3', 'chacha', 'man1', 'sikh'], SPECIAL = ['sweets', 'dadi', 'phone', 'cow'], NAME = { dadi: 'Dadi', fare: 'Sawari', house: 'Customer' };
const TITLE = { food: 'Khana', goods: 'Maal', sweets: 'Shaadi ki mithai', dadi: 'Dadi ko mandir', phone: 'Bhoola hua phone', cow: 'Bhaagi hui bhains', fare: 'Sawari' }, LOAD = { food: 'Khana', sweet: 'Mithai', milk: 'Doodh', ration: 'Ration', med: 'Dawai' }, STATE = { food: 'Khana', goods: 'Maal', sweets: 'Mithai', dadi: 'Dadi ka mood', phone: 'Phone', fare: 'Sawari ka mood' }, WARE = { blanket: 'Kambal', durrie: 'Dariyan', yarn: 'Dhaaga' };
export async function create(ctx) {
  const P = ctx.player, M = ctx.modules, B = M.bike, ui = M.ui, E = ctx.data.roads.edges, phone = M.phone; if (!B || !ui?.push || !phone?.ask) return {}; const cast = castOf(ctx);
  let J = null, plan = null, list = [], busy = false, why = '', madeAt = -1e9, mx = 0, mz = 0, t = 0, stars = 3, done = 0, day = 0, used = new Set(), h0 = ctx.clock?.h ?? 12, waiting = null, serial = 1;
  const sfx = (name, gain = 0.7) => ctx.events.emit('sfx', { name, x: P.pos.x, y: P.pos.y + 1, z: P.pos.z, gain }), two = () => P.mode !== 'walk' && !!B.vehicle?.two, riding = () => P.mode !== 'walk', rickshaw = () => riding() && (P.type === 'auto' || P.type === 'erick'), changed = () => ctx.events.emit('job', J && { kind: J.kind, stage: J.stage });
  const may = need => riding() ? fits(need, P.type, two()) : need === 'two' || need === 'any';
  // ---------------------------------------------------------------------------------------------------------------- finding work
  async function planner() { if (plan) return plan; const flag = await ui.map?.graph?.('ride'); return plan ??= new Plan({ places: ctx.data.places ?? [], areas: ui.areas, ground: ctx.ground, collision: ctx.collision, flag, by: ctx.data.placesByBuilding }); }
  const route = (a, b, heading = null) => ui.map.route({ mode: 'ride', from: [Plan.end(a)], to: [Plan.end(b)], heading }), here = () => plan.stop(P.pos.x, P.pos.z, 700);
  function dress(j) { j.id = serial++; j.title = j.kind === 'food' ? LOAD[j.ware] : j.kind === 'goods' ? WARE[j.what] : TITLE[j.kind]; j.a = j.from ? j.from.name : 'Dekhi gayi:'; j.b = (j.from ? '→ ' : '') + j.to.name.replace('Bhains, ', ''); j.near = j.lead ? dist(j.lead) + (j.title.length > 12 ? '' : ' dur') : ''; j.far = dist(j.len); j.min = `${round(j.time / 60)} min`; j.needs = NEED[j.need]; return j; }
  /** the phone was opened: is the list still good? */
  async function look(force) {
    if (J || busy) return; for (const o of list) o.can = may(o.need); if (!force && list.length && t - madeAt < 260 && hypot(P.pos.x - mx, P.pos.z - mz) < 800) return;
    busy = true; list = []; madeAt = t; mx = P.pos.x; mz = P.pos.z; phone.repaint();
    try {
      await planner(); const h = ctx.clock?.h ?? 14, rain = ctx.weather?.rain ?? 0, load = riding() && fits('load', P.type), extra = SPECIAL.filter(k => !used.has(k)), special = extra.length ? extra[(day * 7 + floor(h / 3)) % extra.length] : null, kinds = [...(load ? ['goods', 'goods', 'food', 'food'] : ['food', 'food', 'food', 'goods']), special];
      for (const k of kinds) {
        if (!k) continue; const me = here(); if (!me) break; let j = null; for (let n = 0; n < 4 && !j; n++) { j = plan.make(k, P.pos.x, P.pos.z, h, random); if (j && list.some(o => o.to.name === j.to.name || o.from && o.from.name === j.from?.name)) j = null; } if (!j) continue;
        const R0 = j.from ? await route(me, j.from.at, P.heading) : null, R = await route(j.from?.at ?? me, j.to.at); if (J) break; if (!R || j.from && !R0 || R.len > MOST[k]) continue; Plan.terms(j, R0, R, { stars, hour: h, rain }); dress(j); j.can = may(j.need); list.push(j); list.sort((a, b) => b.can - a.can || (a.lead + a.len) - (b.lead + b.len)); phone.repaint();
      }
    } catch (e) { console.info('jobs:', e.message); } busy = false; phone.repaint();
  }
  function way(force) { if (!J) return; const q = J.stage === 'fetch' ? J.from : J.to, g = ui.gps?.goal; if (!q?.at || !force && g && hypot(g.x - q.at.x, g.z - q.at.z) < 30) return; if (hypot(q.at.x - P.pos.x, q.at.z - P.pos.z) > (riding() ? 20 : 9)) ui.gps?.to({ x: q.at.x, z: q.at.z, name: q.name }); }
  const unway = () => { const g = ui.gps?.goal; if (g && J && [J.from, J.to].some(q => q?.at && hypot(g.x - q.at.x, g.z - q.at.z) < 30)) ui.gps.clear(); };
  function take(o) {
    if (J) return false; if (!may(o.need)) { ui.toast(`Iske liye chahiye: ${NEED[o.need]}`, { icon: 'info', ms: 3600 }); return false; }
    J = { ...o, stage: o.from ? 'fetch' : 'seek', ok: 100, left: o.time, late: 0, gone: 0 }; if (SPECIAL.includes(o.kind)) used.add(o.kind); if (J.kind === 'cow') hide(); list = []; M.money?.keep?.('job', true); sfx('switch'); way(true); changed(); return true;
  }
  // ---------------------------------------------------------------------------------------------------------------- people of the job
  /** a free spot at the edge of the road near the place, on its side first. The walls of the street exist only near the player, so this is asked when he comes close */
  function standAt(q, r = 1, ok = null, L0 = [0.8, 1.2, 0.5, 1.8, 2.6]) {
    const e = E[q.at.edge], L = locate(e, q.at.x, q.at.z), s = sin(q.at.h), c = -cos(q.at.h), rx = -c, rz = s, y = q.at.y, sd = sign((q.x - L.x) * rx + (q.z - L.z) * rz) || -1; // right of (s, c) in x, z
    for (const side of [sd, -sd]) for (const l of L0) for (const a of [1.5, -1.5, 3.5, -3.5, 6, -6, 9, -9]) { const x = L.x + rx * side * (e.w / 2 + l) + s * a * r, z = L.z + rz * side * (e.w / 2 + l) + c * a * r; if (!B.cars.stand(x, z, y, null) && !B.cars.parkedAt(x, z, y) && (!ok || ok(x, z, y))) return { x, z, y, h: atan2(L.x - x, -(L.z - z)) }; } return null;
  }
  function man(q, kind, name) { const p = standAt(q); if (!p) return null; const a = cast.add({ kind, ...p, fresh: true, name, k0: kind === 'dadi' ? 0.93 : 0.97 + 0.06 * random() }); if (a) a.onhit = () => { if (J?.man === a) { J.man = null; J.gone = 2; J.ok = max(0, J.ok - 35); } }; return a; }
  const leave = (a, x, z) => { if (!a) return; a.habit = null; cast.go(a, x, z, { fade: true, v: 1.25 }); a.way.limit = 14; };
  /** along the road and out of the picture */
  function stroll(a) { const n = ctx.ground.nearest(a.x, a.z, 20, a.y), k = n && random() < 0.5 ? 1 : -1; leave(a, a.x + (n ? n.dx : 1) * 11 * k, a.z + (n ? n.dz : 0) * 11 * k); }
  const tell = (a, name, key, v, q) => phone.tell(a, name, words(key, v), q);
  // ---------------------------------------------------------------------------------------------------------------- the load on the vehicle
  let box = null; function unload() { if (box) { box.g.parent?.remove(box.g); box = null; } }
  function carry() {
    const kind = J && (J.stage === 'bring') ? J.kind === 'food' ? J.ware : J.kind === 'sweets' ? 'sweet' : J.kind === 'goods' ? J.what : null : null; if (!kind) return unload(); const V = B.vehicle ?? box?.V; if (!V) return; if (box?.V === V && box.kind === kind) return; unload(); const g = loadOf(kind, V.type); if (!g) { box = { V, kind, g: { parent: null } }; return; } (V.own ? B.model.sprung : V.node).add(g); box = { V, kind, g };
  }
  // ---------------------------------------------------------------------------------------------------------------- the end of a job
  function over() { J = null; list = []; madeAt = -1e9; unload(); phone.line(null); M.money?.keep?.('job', false); phone.repaint(); changed(); }
  function rate(q) { const s = 5 * max(0, min(1, q)), k = max(0.14, 1 / (done + 2)); stars = max(0, min(5, stars + (s - stars) * k)); done++; }
  function finish() {
    const late = J.left < 0 ? min(1, -J.left / (0.6 * J.time)) : 0, q = (J.ok / 100) * (1 - 0.6 * late), kind = J.kind, a = J.man, name = NAME[kind] ?? (J.to.grp === 'house' ? 'Customer' : 'Dukaandaar'); let pay = J.pay, tip = 0, key;
    if (J.jumped) { pay = to5(pay / 2); key = 'jump'; } else if (kind === 'fare') { if (J.ok < 40) { pay = max(10, to5(pay * (0.6 + J.ok / 200))); key = 'fare.bad'; } else if (J.ok > 85) { tip = any([5, 10, 10, 15]); key = 'fare.good'; } else key = 'fare.pay'; }
    else if (kind === 'cow') { tip = J.left > 0 ? 50 : 0; key = 'cow.good'; } else if (J.ok < 18) { pay = to5(pay / 2); key = kind === 'food' ? 'food.awful' : kind + '.bad'; } else if (J.ok < 58) { pay = to5(pay * 0.75); key = kind + '.bad'; } else if (late > 0.12) { pay = to5(pay * (1 - 0.35 * late)); key = kind === 'dadi' ? 'dadi.good' : kind + '.late'; } else { tip = J.ok > 82 && random() < 0.85 ? max(5, to5(pay * (0.1 + 0.2 * random()) * (J.left > J.time * 0.35 ? 1.4 : 1))) : 0; key = kind === 'food' && !tip ? 'food.ok' : kind + '.good'; }
    rate(q); if (kind === 'fare' || kind === 'dadi') { const p = out(a); if (p) { tell(p, name, key, { n: pay + tip }, { act: 'hand' }); cast.after(2.6, () => stroll(p)); } else tell(null, name, key, { n: pay + tip }); }
    else { if (key.startsWith('food.') && J.ware === 'milk' && J.ok < 58) key = 'milk.bad'; tell(a, name, key, { n: pay + tip }, { act: J.ok < 58 ? 'angry' : 'hand', mood: J.ok < 58 ? 'angry' : undefined }); if (a) { const x = J.to.x, z = J.to.z; a.habit = null; cast.act(a, J.ok < 58 ? 'angry' : 'namaste', 2.4); cast.after(2.6, () => leave(a, x, z)); } }
    M.money?.add?.(pay + tip, (LOAD[J.ware] ?? TITLE[kind]) + (tip ? `, tip ${rs(tip)}` : '')); sfx('switch', 0.9); ui.toast(`${kind === 'fare' ? 'Sawari utri' : 'Kaam ho gaya'}. Ab tum ho ${stars.toFixed(1)} ★`, { icon: 'check', ms: 4600 }); if (J.beast) stroll(J.beast); unway(); over();
  }
  /** the job ends without pay. key = what is said */
  function fail(say, text, cost = 0.25) { const a = J.man; if (J.kind === 'fare' || J.kind === 'dadi') { const p = out(a); if (p) { if (say) tell(p, NAME[J.kind], say, {}, { act: 'angry', mood: 'angry' }); cast.after(1.5, () => stroll(p)); } } else if (a) leave(a, J.to.x, J.to.z); if (J.beast) stroll(J.beast); if (cost) { stars = max(0, stars - cost); done = max(done, 1); } if (text) ui.toast(text, { icon: 'warn', ms: 4800 }); unway(); over(); }
  // ---------------------------------------------------------------------------------------------------------------- passengers
  /** beside the vehicle on its left, where the footpath is; the other side when there is no room */
  function beside(V, back = 0.5) { for (const s of [-1, 1]) for (const b of [back, back - 0.8, back + 0.8]) { const [x, z] = B.cars.world(V, s * (V.hw + 0.55), b); if (!B.cars.stand(x, z, V.y, null, V.g?.id)) return { x, z, y: ctx.ground.at(x, z, V.y, 0.4).y, s }; } return null; }
  function out(a) { if (!a) return null; if (!a.seat) return a; const V = a.seat, p = beside(V) ?? { x: V.x - cos(V.heading) * (V.hw + 0.6), z: V.z - sin(V.heading) * (V.hw + 0.6), y: V.y, s: -1 }; cast.stand(a, p.x, p.y, p.z, V.heading + p.s * PI / 2); cast.face(a, V.x, V.z); if (!cast.list.includes(a)) cast.list.push(a); return a; }
  /** a walks to the vehicle, gets in, then fn() */
  function board(a, fn, n = 0) { const V = B.vehicle; if (!V) return; const p = beside(V), into = () => { if (B.vehicle !== V) return; if (hypot(V.x - a.x, V.z - a.z) > V.hl + 2.4 && p) { if (n < 4) board(a, fn, n + 1); return; } /* the vehicle has rolled on: after it */ cast.sit(a, V, p?.s === 1 ? 1 : -1); sfx('stand', 0.6); fn(); }; a.habit = null; if (!p || hypot(p.x - a.x, p.z - a.z) > 14) return into(); cast.go(a, p.x, p.z, { v: 1.7, then: into }); a.way.limit = 6; }
  // ---- somebody waves
  let hail = null, wait = 6, ran = 0;
  const clear = o => (ctx.collision?.raycast?.(P.pos.x, P.pos.y + 1.5, P.pos.z, o.x, o.y + 1.6, o.z) ?? 1) > 0.97; let look0 = 0, sees = true;
  function gone() { if (!hail) return; hail.q?.close(true); const a = hail.a; if (a) stroll(a); hail = null; phone.mark(null); wait = 9 + 9 * random(); }
  async function seek() {
    const f = M.traffic?.life; if (!f?.walk || (ctx.clock?.busy ?? 1) < 0.08 || M.police?.busy) return; const s = sin(P.heading), c = -cos(P.heading); let best = null, bs = 1e9;
    const see = o => { if (o.dog || o.down || o.lead || o.on || o.police || o.pair || !o.kind || /boy|girl/.test(o.kind) || abs(o.y - P.pos.y) > 1.2) return; const dx = o.x - P.pos.x, dz = o.z - P.pos.z, a = dx * s + dz * c, b = -dx * c + dz * s; if (a < 20 || a > 80 || abs(b) > 13 || abs(b) > a * 0.6) return; const q = abs(a - 45) + (b > 0 ? 22 : 0); if (q < bs && clear(o)) { bs = q; best = o; } }; for (const w of f.walk) see(w); for (const o of f.near) if (o.stand) see(o); if (!best || f.walk.some(u => u.lead === best)) return;
    wait = 4; await planner(); if (hail || J || !rickshaw()) return; const j = plan.make('fare', best.x, best.z, ctx.clock?.h ?? 14, random), at = plan.stop(best.x, best.z, 20); if (!j || !at) return; const R = await route(at, j.to.at); if (!R || hail || J || !rickshaw() || R.len < 500 || R.len > MOST.fare || best.down || hypot(best.x - P.pos.x, best.z - P.pos.z) > 95) return;
    j.type = P.type; Plan.terms(j, null, R, { stars, hour: ctx.clock?.h ?? 14, rain: ctx.weather?.rain ?? 0 }); const a = cast.take(best); if (!a) return; a.habit = 'wave'; a.name = 'Sawari'; hail = { a, j, stage: 'wave', t: 0 }; a.onhit = () => { if (hail?.a === a) { hail.a = null; gone(); } else if (J?.man === a) J.man = null; };
  }
  function haggle() {
    const { a, j } = hail, p = j.pay, high = to5(p * 1.5), v = { p: j.to.name, pd: toHindi(j.to.name) }, l = words('fare.ask', v), yes = (n, key) => () => { j.pay = n; tell(a, 'Sawari', key ?? 'fare.yes', { n }, { act: 'hand' }); hail.stage = 'board'; phone.mark(null); board(a, () => { if (!hail) return; hail = null; J = { ...j, id: serial++, stage: 'bring', ok: 100, left: j.time, late: 0, gone: 0, man: a, title: TITLE.fare, talk: 9, went: 0 }; list = []; M.money?.keep?.('job', true); way(true); changed(); }); };
    const no = key => () => { tell(a, 'Sawari', key, {}, { act: 'angry' }); gone(); }, ask = (text, opts) => { hail.stage = 'talk'; hail.q = phone.ask({ who: `Sawari, ${dist(j.len)}`, text, opts, secs: 16, end: () => no('fare.no')() }); };
    cast.act(a, 'talk', 3); phone.tell(a, 'Sawari', l, { act: 'talk', asked: true }); ask(l.r, [[`${rs(p)}, baitho`, yes(p)], [`${rs(high)} lagenge`, () => {
      if (random() < 0.25) return yes(high)(); const mid = to5(p * 1.15), top = to5(p * 1.32), m = words('fare.high', { n: mid }); cast.act(a, 'angry', 2.6); phone.tell(a, 'Sawari', m, { act: 'angry', asked: true }); ask(m.r, [[`Theek hai, ${rs(mid)}`, yes(mid)], [`${rs(top)}, aakhri daam`, () => random() < 0.5 ? yes(top, 'fare.last')() : no('fare.no')()], ['Rehne do', no('fare.no')]]);
    }], ['Udhar nahi jaana', () => { cast.act(a, 'what', 2); gone(); }]]);
  }
  function fares(dt) {
    if (!rickshaw() || P.down) { ran = 0; if (hail && hail.stage !== 'board') gone(); return; } ran += dt; if (!hail) { if (ran > 7 && (wait -= dt) <= 0 && abs(P.speed) < 15) { wait = 1.2; seek().catch(e => console.info('fares:', e.message)); } return; }
    const { a } = hail; if (!a) return gone(); hail.t += dt; const dx = a.x - P.pos.x, dz = a.z - P.pos.z, d = hypot(dx, dz), ahead = dx * sin(P.heading) - dz * cos(P.heading); if (hail.stage === 'board') { if (hail.t > 60 || d > 30) gone(); return; }
    if ((look0 -= dt) <= 0) { look0 = 0.25; sees = clear(a); } phone.mark(d < 85 && sees && hail.stage === 'wave' ? { x: a.x, y: a.y + 2.02, z: a.z, text: rs(hail.j.pay) } : null); cast.face(a, P.pos.x, P.pos.z);
    if (hail.stage === 'talk') { if (d > 14) { hail.q?.close(true); gone(); } return; } if (d < 7 && abs(P.speed) < 1.6) { hail.still = (hail.still ?? 0) + dt; if (hail.still > 0.35) { hail.t = 0; haggle(); } } else { hail.still = 0; if (d > 100 || ahead < -14 && d > 18 || hail.t > 70) gone(); }
  }
  // ---------------------------------------------------------------------------------------------------------------- on the way: what the load and the passengers go through
  let v0 = 0, acc = 0, cool = 0, fell = false, bump = 0;
  function care(dt) {
    const f = B.phys, v = riding() ? P.speed : 0; if (dt > 0) acc += ((v - v0) / dt - acc) * min(1, dt / 0.09); v0 = v; cool -= dt; bump -= dt; if (!riding()) { acc = 0; return; } const alive = J.kind === 'fare' || J.kind === 'dadi', set = J.kind === 'dadi' ? 'dadi.fast' : null, soft = J.kind === 'dadi' ? 1.5 : J.kind === 'sweets' ? 1.4 : J.kind === 'goods' || J.kind === 'phone' ? 0.45 : 1; let say = null;
    const brk = max(0, -acc * sign(v || 1) - (alive ? 5.2 : 5.8)); if (brk > 0 && abs(v) > 0.8) { J.ok -= brk * 7 * soft * dt; if (brk > 0.8) say = set ?? 'fare.brake'; } if (f.impact > 1.3 && bump <= 0) { bump = 0.6; J.ok -= (4 + 3.4 * min(6, f.impact)) * soft; say = set ?? 'fare.hit'; } if (f.landing > 1.4 && bump <= 0) { bump = 0.6; J.ok -= 3.5 * f.landing * soft; say ??= set ?? 'fare.brake'; }
    if (P.down && !fell) { J.ok -= 38 * min(1, soft + 0.2); if (J.kind === 'food') ui.toast(`${LOAD[J.ware]} sadak pe! Jo bacha hai, le chalo.`, { icon: 'warn', ms: 3200 }); } fell = !!P.down; const side = abs(v * (f.yaw ?? 0)); if (alive) { const lim = J.kind === 'dadi' ? 8.4 : 13; if (abs(v) > lim) { J.ok -= (abs(v) - lim) * 0.9 * dt * soft; J.fast = (J.fast ?? 0) + dt; if (J.fast > 0.9) say ??= set ?? 'fare.fast'; } else J.fast = 0; if (side > 4.4) { J.ok -= (side - 4.4) * 4 * dt; say ??= set ?? 'fare.fast'; } } else if (side > 7.2) J.ok -= (side - 7.2) * 3 * dt;
    if (J.kind === 'goods') J.ok -= 0.05 * (ctx.weather?.rain ?? 0) * dt * 10; J.ok = max(0, J.ok);
    if (alive && say && cool <= 0) { cool = 5.5; J.talk = 14; tell(J.man, NAME[J.kind], say, {}, { mood: 'angry', rank: 4 }); if (J.ok < 6 && J.kind === 'fare') fail('fare.out', 'Sawari utar gayi. Paise nahi mile.'); }
  }
  /** what game/daring.js gives points for: whoever sits in the back sees it differently, and a box does not like to stand on its end */
  const FEAR = { near: 3, gap: 4, big: 5, wrong: 5, head: 7, air: 8, wheelie: 9, 'wheelie on': 5 };
  ctx.events.on('stunt', e => { const n = FEAR[e?.kind]; if (!n || J?.stage !== 'bring' || !riding()) return; if (J.kind === 'fare' || J.kind === 'dadi') { J.ok = max(0, J.ok - n * (J.kind === 'dadi' ? 1.5 : 1)); if (cool <= 0) { cool = 5.5; J.talk = 14; tell(J.man, NAME[J.kind], J.kind === 'dadi' ? 'dadi.fast' : 'fare.near', {}, { mood: 'angry', rank: 4 }); } } else if (/^wheelie/.test(e.kind)) { J.ok = max(0, J.ok - n * (J.kind === 'phone' ? 0.3 : 1)); if (!J.tilt) { J.tilt = true; ui.toast('Peeche ka saamaan khisak raha hai!', { icon: 'warn', ms: 2600 }); } } });
  function chat(dt) { J.went += abs(P.speed) * dt; if (J.kind === 'fare' && !J.longer && J.went > J.len * 1.7 + 350) { J.longer = true; J.ok = max(0, J.ok - 14); tell(J.man, 'Sawari', 'fare.long', {}, { mood: 'angry' }); J.talk = 16; return; } if ((J.talk -= dt) > 0 || cool > 0) return; J.talk = 19 + 17 * random(); tell(J.man, NAME[J.kind], J.kind === 'dadi' ? 'dadi.chat' : 'fare.chat', {}, { rank: 3 }); }
  // ---------------------------------------------------------------------------------------------------------------- the buffalo
  /** she stands at the edge of a street somewhere round the place where she was last seen */
  function hide() { const q = plan?.home(J.to.x, J.to.z, 45, 210, random) ?? J.to; J.spot = { name: 'Bhoori', x: q.x, z: q.z, grp: 'cow', at: q.at }; }
  function herd(dt) {
    const s = J.spot, b = J.beast; if (!b) { if (s?.at && hypot(s.at.x - P.pos.x, s.at.z - P.pos.z) < 130) { const turn = s.at.h + 0.12; let p = standAt(s, 1, (x, z, y) => !B.cars.parkedAt(x, z, y, 1) && !ctx.collision.boxHits?.(x, z, turn, 1.25, 0.36, 0.1, y, 1.5, [], 0), [0.5, 0.1, 0.9, -0.5, 1.4]); /* she is two and a half metres long: along the road, not with half of her in a wall. No free place at the edge: then she stands in the middle of the road, as buffaloes do */ if (!p && (s.none = (s.none ?? 0) + dt) > 1.5) p = { x: s.at.x, y: s.at.y, z: s.at.z }; if (p) { J.beast = cast.add({ kind: 'buffalo', beast: true, ...p, h: turn, fresh: true, col: 0x2a2725, col2: 0x232120, k0: 1 }); if (J.beast) J.beast.onhit = () => { J.beast = null; }; } } return; }
    const d = hypot(b.x - P.pos.x, b.z - P.pos.z); if (J.stage === 'seek') { if (d < 7.5 && abs(P.speed) < 2.2) { J.stage = 'lead'; J.track = []; ui.toast('Bhoori mil gayi! Dheere chalo, woh peeche aayegi.', { icon: 'check', ms: 5200 }); M.sound?.mix?.small?.('cow', M.sound.B?.cow?.[0], b.x, 1.2, b.z, 0.8); way(true); changed(); } return; }
    /* she walks beside his track, on the side where there is room, and close to him: in the track itself she is between the camera and him, where everything is dissolved */ const T = J.track, l = T[T.length - 1], ux = P.pos.x - (l ? l[2] : b.x), uz = P.pos.z - (l ? l[3] : b.z), u = hypot(ux, uz) || 1; if (!l || u > 1.1) { const fx = ux / u, fz = uz / u, a = atan2(fx, -fz), free = s => { const X = P.pos.x - fz * s, Z = P.pos.z + fx * s; return !ctx.collision.boxHits?.(X, Z, a, 1.25, 0.36, 0.1, P.pos.y, 1.5, [], 0) && !B.cars.parkedAt(X, Z, P.pos.y, 1); }; b.off = [b.off ?? 1.5, 1.5, -1.5, 1, -1].find(free) ?? 0; T.push([P.pos.x - fz * b.off, P.pos.z + fx * b.off, P.pos.x, P.pos.z]); } if (T.length > 400) T.shift(); if (d > 3.2 && d < 26) { while (T.length > 1 && hypot(T[0][0] - b.x, T[0][1] - b.z) < 1.3) T.shift(); if (T[0]) { b.way = { x: T[0][0], z: T[0][1], v: min(3.2, max(0.7, abs(P.speed) + (d - 3.2) * 0.8)), then: null, fade: false, t: 0 }; } } else if (b.way && !b.way.fade) b.way = null;
  }
  // ---------------------------------------------------------------------------------------------------------------- one frame of a job
  function run(dt) {
    const q = J.stage === 'fetch' ? J.from : J.to, x = P.pos.x, z = P.pos.z, d = hypot(q.at.x - x, q.at.z - z), slow = abs(P.speed) < (riding() ? 1.3 : 4.2) /* on foot a jog will do */ && !P.down, alive = J.kind === 'fare' || J.kind === 'dadi';
    if (!J.man && J.gone !== 2 && !(alive && J.stage === 'bring') && d < 120) { J.tried = (J.tried ?? 0) - dt; if (J.tried <= 0) { J.tried = 1.5; J.man = man(q, J.stage === 'fetch' ? J.kind === 'dadi' ? 'dadi' : any(SHOPMAN) : J.kind === 'cow' ? 'tau' : J.to.grp === 'house' ? any(FOLK) : any(SHOPMAN), J.stage === 'fetch' ? 'Dukaandaar' : 'Customer'); if (!J.man) J.miss = (J.miss ?? 0) + 1; } }
    if (J.man && !J.man.seat && !J.man.way && d > 22 && d < 95 && (J.look = (J.look ?? 0) - dt) <= 0) { J.look = 0.7; const a = J.man; if (B.cars.parkedAt(a.x, a.z, a.y, 0.1) || B.cars.stand(a.x, a.z, a.y, null) === 'wall') { const p = standAt(q); if (p) Object.assign(a, p, { fade: 0 }); } } // the scooters and stalls in front of the shops are only known now
    if (J.man && !J.man.seat && !J.man.way) { cast.face(J.man, x, z); J.man.habit = d < 60 && d > 6 && J.stage !== 'fetch' ? 'wave' : null; } if (J.kind === 'cow') herd(dt); if (!J) return;
    if (J.stage !== 'fetch') { J.left -= dt; if (J.stage === 'bring') { care(dt); if (!J) return; if (alive) chat(dt); } if (J.left < -max(120, J.time * 0.8)) return fail(alive ? 'fare.out' : null, alive ? 'Sawari thak ke utar gayi.' : 'Bahut der ho gayi. Kaam kisi aur ko mil gaya.'); }
    if (alive && J.stage === 'bring') { const V = J.man?.seat, far = V ? hypot(V.x - x, V.z - z) : 0; J.apart = far > 22 || !riding() && far > 8 ? (J.apart ?? 0) + dt : 0; if (J.apart > 25) return fail('fare.out', 'Sawari akeli chhoot gayi thi. Utar gayi.'); if (V && riding() && B.vehicle !== V && far < 12) cast.sit(J.man, B.vehicle, J.man.side); }
    // stopping at the place: it is handed over
    const close = (d < (riding() ? 13 : 8) || hypot(q.x - x, q.z - z) < 9) && abs(P.pos.y - q.at.y) < 3, ready = close && slow && !B.act && !J.busy; J.wait = ready ? (J.wait ?? 0) + dt : 0;
    if (J.wait > 0.6) { J.wait = 0; if (J.stage === 'fetch') { if (riding() && !may(J.need)) J.warn = 4; else if (!riding() && alive) J.warn = 4; else give(); } else if (J.stage === 'bring') return finish(); else if (J.stage === 'lead') { if (J.beast && hypot(J.beast.x - x, J.beast.z - z) < 14) return finish(); } } if (!J) return; carry();
    J.warn = max(0, (J.warn ?? 0) - dt); const c = J.kind === 'food' ? LOAD[J.ware] : STATE[J.kind], rest = ui.gps?.goal ? ui.gps.left : d, sub = J.warn > 0 ? 'Chahiye: ' + NEED[J.need] : close && !slow ? 'Yahin rok lo' : J.stage === 'fetch' ? `${dist(rest || d)}, phir ${J.to.name}` : J.stage === 'seek' ? d < 260 ? 'Yahin kahin hai, dhoondho' : dist(rest || d) : J.stage === 'lead' ? 'Dheere, Bhoori peeche hai' : `${c} ${round(J.ok)} %, ${dist(rest || d)}`;
    phone.line({ kind: J.ware ?? J.kind, title: (J.stage === 'fetch' ? J.kind === 'dadi' ? 'Dadi ko lo: ' : 'Lena hai: ' : '') + (J.stage === 'fetch' ? J.from.name : J.kind === 'cow' ? 'Bhoori, ' + J.to.name.replace('Bhains, ', '') : J.to.name), sub, clock: J.stage === 'fetch' ? null : J.left, ok: J.stage === 'bring' ? J.ok : null, bad: J.stage !== 'fetch' && J.left < 40 || J.warn > 0 });
  }
  /** the first half is done: the box is on the bike, or somebody sits behind */
  function give() {
    const a = J.man, key = (J.kind === 'food' ? J.ware : J.kind) + '.give', name = J.kind === 'dadi' ? 'Dadi' : 'Dukaandaar'; tell(a, name, key, {}, { act: 'hand' }); const go = () => { if (!J) return; J.stage = 'bring'; J.busy = false; J.man = J.kind === 'dadi' ? a : null; J.gone = 0; J.tried = 0; J.ok = 100; J.went = 0; J.talk = 12; sfx('stand', 0.6); carry(); way(true); changed(); };
    if (J.kind === 'dadi') { if (a) { J.busy = true; board(a, go); cast.after(7, () => { if (J?.busy && J.stage === 'fetch') { cast.sit(a, B.vehicle ?? B.own, -1); go(); } }); } else go(); return; } if (a) { cast.act(a, 'hand', 2.2); const x = J.from.x, z = J.from.z; cast.after(2.3, () => leave(a, x, z)); } go();
  }
  // ---------------------------------------------------------------------------------------------------------------- keeping it
  const spot = q => q && { name: q.name, x: +q.x.toFixed(1), z: +q.z.toFixed(1), grp: q.grp }, KEEP = ['kind', 'ware', 'what', 'type', 'need', 'len', 'lead', 'pay', 'time', 'left', 'ok', 'jumped', 'stage', 'went', 'longer'];
  const save = () => { let job = null; if (J) { job = { from: spot(J.from), to: spot(J.to) }; for (const k of KEEP) if (J[k] !== undefined) job[k] = num(J[k]) ? round(J[k] * 100) / 100 : J[k]; if (J.man && (J.kind === 'fare' || J.kind === 'dadi')) job.who = { kind: J.man.kind, seed: +J.man.seed.toFixed(4), k0: J.man.k0 }; if (job.stage === 'lead') job.stage = 'seek'; } return { v: 1, stars: +stars.toFixed(2), done, day, used: [...used], job }; };
  function load(o) { if (num(o?.stars)) stars = max(0, min(5, o.stars)); if (num(o?.done)) done = max(0, floor(o.done)); if (num(o?.day)) day = max(0, floor(o.day)); used = new Set((Array.isArray(o?.used) ? o.used : []).filter(k => SPECIAL.includes(k))); waiting = o?.job && typeof o.job === 'object' ? o.job : null; if (window.__ready) resume(); }
  async function resume() {
    const o = waiting; waiting = null; if (!o || J) return; try {
      const ok = q => q && typeof q.name === 'string' && num(q.x) && num(q.z), S = TITLE[o.kind] && /^(fetch|bring|seek)$/.test(o.stage) && ok(o.to) && (o.stage !== 'fetch' || ok(o.from)) && ['len', 'pay', 'time', 'left', 'ok'].every(k => num(o[k])); if (!S) return; await planner(); const full = q => { const at = q && plan.stop(q.x, q.z, 100); return at && { ...q, name: String(q.name).slice(0, 60), at }; }, to = full(o.to), from = o.from ? full(o.from) : null; if (!to || o.stage === 'fetch' && !from || J) return;
      const alive = o.kind === 'fare' || o.kind === 'dadi'; if (alive && o.stage === 'bring' && !riding()) return; const j = { gone: 0, late: 0, talk: 10, went: 0, id: serial++, title: TITLE[o.kind], need: 'any' }; for (const k of KEEP) if (o[k] !== undefined) j[k] = o[k]; Object.assign(j, { to, from, pay: max(0, min(5000, j.pay)), ok: max(0, min(100, j.ok)), time: max(30, min(7200, j.time)) }); J = j; if (J.kind === 'cow') hide();
      if (alive && J.stage === 'bring') { const a = cast.add({ kind: FOLK.includes(o.who?.kind) || o.who?.kind === 'dadi' ? o.who.kind : any(FOLK), x: P.pos.x, y: P.pos.y, z: P.pos.z, seed: num(o.who?.seed) ? o.who.seed : random(), k0: 1 }); if (a) { cast.sit(a, B.vehicle, -1); J.man = a; } } M.money?.keep?.('job', true); way(); changed();
    } catch (e) { console.info('job:', e.message); }
  }
  ctx.events.on('ready', () => setTimeout(resume, 1300));
  let px = P.pos.x, pz = P.pos.z; ctx.events.on('teleport', o => { if (num(o?.x) && hypot(o.x - px, o.z - pz) > 250) { if (J && J.stage !== 'fetch' && J.kind !== 'cow') J.jumped = true; if (hail) { hail.a = null; gone(); } } });
  // ----------------------------------------------------------------------------------------------------------------
  // ---- said once in the life of a player, after the first bit of riding, and never on a page that shows a place (?at=, tests): there is a phone
  let ridden = ['at', 'cam', 'skip', 'traffic', 'measure'].some(k => ctx.params?.has(k)) || navigator.webdriver || store.flag('jobs-hint') ? -1 : 0;
  function hint(dt) { if (J || !riding() || (ridden += abs(P.speed) * dt) < 1400 || ui.gps?.goal || P.speed > 14) return; ridden = -1; store.flag('jobs-hint', '1'); ui.toast(document.getElementById('hud')?.classList.contains('touch') ? 'Kaam chahiye? Phone ka button dabao.' : 'Kaam chahiye? J dabao, phone khulega.', { icon: 'info', ms: 6500 }); }
  const api = {
    get now() { return J; }, get list() { return list; }, get busy() { return busy; }, get why() { return why; }, get stars() { return stars; }, get done() { return done; }, get hail() { return hail; }, cast, look, take, way, save, load, finish, /** for tests */ planner, seek, get plan() { return plan; },
    describe: j => ({ title: j.title ?? TITLE[j.kind], way: (j.from ? j.from.name + ' → ' : '→ ') + j.to.name, state: j.stage === 'fetch' ? 'Pehle yahan se uthao' : `${LOAD[j.ware] ?? STATE[j.kind] ?? 'Time'}${STATE[j.kind] ? ` ${round(j.ok)} %` : ''}${j.left < 0 ? ', late' : ''}` }),
    quit() { if (!J) return; if (J.stage === 'fetch' || J.stage === 'seek') fail(null, 'Kaam chhod diya.', 0); else fail('fare.out', 'Kaam beech mein chhoda. Star kam ho gaye.', 0.4); },
    update(dt) { t += dt; const h = ctx.clock?.h ?? h0; if (h < h0 - 12) { day++; used.clear(); } h0 = h; cast.update(dt, 'jobs'); if (J) run(dt); else fares(dt); if (ridden >= 0) hint(dt); px = P.pos.x; pz = P.pos.z; },
  };
  return api;
}
