// The player talks: Q near somebody (on foot or at the wheel), then 1 to 4: greet or say sorry, ask the way, tease, swear. The way comes from the router of the map (ui/route.js) and is put into words by talk_way.js.
// Swearing has consequences: an answer, others who interfere, somebody who comes after the player for some seconds, a policeman. Nobody swears at children, and nobody lays a hand on anybody.
//   ctx.modules.talk.S.ask  { start(who) = Q, choose(1..4), close(), open, opts, target(), tick(dt) }
import { typing, coarse } from '../ui/dom.js';
import { locate, speedOf, footOf } from '../ui/route.js';
import { explain, dist } from './talk_way.js';
const { min, max, hypot, sin, cos, abs, atan2, random } = Math;
export function createAsk(S) {
  const { ctx, info, speak, play, later, body, view, places, pick, YOU, api, pref } = S, P = ctx.player, ui = ctx.modules.ui, E = ctx.data.roads.edges, spot = { x: 0, y: 0, z: 0 }, chance = p => random() < p, foot = () => P.mode === 'walk', at = o => o.of ?? o; let now = null, hint = 0, told = -99;
  /** the player's own words fit whom he talks to: nobody says bhai to a woman or tau to a child */
  const lady = i => i.sex === 'w' && i.k !== 'c', mine = (what, i) => { const k = `${what}.${i.n === 'sikh' && what === 'you.greet' ? 'sikh.m' : lady(i) ? 'w' : i.k}`; return [pick.has(k) ? k : what + '.m']; };
  const gone = o => o.out || o.down || S.away(o) > (foot() ? 9 : 30);
  /** who is meant: the nearest one the player looks at; at the wheel whoever is ahead beside the road as well */
  function target() {
    const e = S.eyes, on = foot(), sp = hypot(P.vel.x, P.vel.z), yaw = ctx.modules.bike?.camera?.viewYaw?.() ?? P.heading, sx = sin(yaw), cz = -cos(yaw), R = on ? 4.6 : sp < 3 ? 7 : 26; let best = null, bs = 1e9; if (!e) return null;
    const look = (o, D) => { if (D > R || o.down || o.after || o.dog || o.cow) return; const i = info(o); if (!i.k) return; const c = ((o.x - P.pos.x) * sx + (o.z - P.pos.z) * cz) / (D || 1); if (D > 1.6 && c < (on ? 0.25 : sp < 3 ? -0.2 : 0.82)) return; const s = D * (1.7 - c); if (s < bs) { bs = s; best = o; } };
    for (let i = 0; i < e.n; i++) look(e.folk[i], hypot(e.folk[i].x - P.pos.x, e.folk[i].z - P.pos.z)); if (!S.inside) for (const v of S.T.sim.list) { const D = hypot(v.x - P.pos.x, v.z - P.pos.z); if (D < R + 3 && abs(v.y - P.pos.y) < 2.5 && (v.v < 1.5 || !on && sp >= 3)) look(v, max(0.2, D - (v.T.two ? 0 : v.T.hw))); } return best;
  }
  // ----------------------------------------------------------------------------------------------------------------------------------- the list
  function start(o = target()) {
    if (now) { close(); return false; } if (ctx.modules.jhagda?.on) return false; if (!o) { if (S.t - told > 6) { told = S.t; ui?.toast?.('Nobody to talk to here. Go closer to somebody, then press Q.', { ms: 2600 }); } return false; }
    const i = info(o), k = i.k, sorry = S.t - (i.hurt ?? -99) < 90 || i.anger > 0.7; now = { o, i, k, left: 9, opts: null, layer: null }; pref.asked++; S.store(); view.hint(null); body.face(o, P.pos.x, P.pos.z, 8);
    now.layer = { el: view.menu, close, blocks: false, key(e, write) { if (write || e.ctrlKey || e.metaKey || e.altKey) return false; if (e.code === 'KeyQ') { if (!e.repeat) close(); return true; } const d = /^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1]; if (!d || !now) return false; if (!e.repeat) choose(+d); return true; } }; ui?.push?.(now.layer);
    show([[sorry ? 'Say sorry' : i.n === 'sikh' ? 'Sat Sri Akaal' : 'Ram Ram', sorry ? pardon : greet], ['Ask the way', where], ['Tease', tease], k === 'c' ? null : [/[wep]/.test(k) || lady(i) || pref.street === 'clean' ? 'Be rude' : 'Swear', swear]], i.name); return true;
  }
  const show = (opts, title) => { now.opts = opts; now.left = 9; view.ask(title, opts); }, choose = n => now?.opts?.[n - 1]?.[1]();
  function close() { if (!now) return; const n = now; now = null; view.unask(); ui?.pop?.(n.layer); }
  /** the words of the player, then what comes back: [[who, what, q], ..] */
  function talk(o, what, back, q = {}) { close(); S.eyes.next = S.t + 9; body.face(o, P.pos.x, P.pos.z, 9); return play([[YOU, what, { keys: mine(what, info(o)) }], ...back], { rank: 5, while: () => !gone(o), ...q }); }
  function greet() { const { o, i, k } = now, cold = api.rep < -0.35 && k === 'm' && chance(0.7); if (!i.met) S.feel(0.05); i.met = true; talk(o, 'you.greet', [[o, 'ans.greet', { keys: cold ? ['ans.greet.low.m'] : i.n === 'sikh' ? ['ans.greet.sikh.m'] : undefined, act: cold ? 'folded' : k === 'c' ? 'wave' : 'namaste' }]]); }
  function pardon() { const { o, i, k } = now, still = i.anger > 2.2 && k !== 'c' && chance(0.4); S.feel(0.05); i.anger = max(0, i.anger - 1.5); i.hurt = -99; if (body.chasing?.w === o) body.calm(); talk(o, 'you.sorry', [[o, still ? 'ans.swear' : 'ans.sorry', { mood: still ? 'angry' : undefined, keys: !still && k === 'p' ? ['ans.sorry.m'] : undefined, act: still ? 'angry' : 'hand' }]]); }
  function tease() { const { o, i, k } = now, good = i.taste > 0.42 && i.anger < 1; S.feel(-0.01); if (!good) i.anger += 0.6; talk(o, 'you.tease', [[o, 'ans.tease', { mood: good ? 'laugh' : 'angry', act: good || k === 'c' ? 'what' : 'angry' }]], { end(done) { if (done && !good && k === 'm' && i.anger > 1.7 && chance(0.5)) later(0.4, () => S.hunt(o, 5 + 3 * random(), chance(0.3))); } }); }
  function swear() {
    const { o, i, k } = now, polite = /[wep]/.test(k) || lady(i), mood = i.anger > 1.2 ? 'angry' : i.taste < 0.24 ? 'laugh' : i.taste > 0.86 ? 'scared' : 'angry', hot = mood === 'angry' && !polite, e = S.eyes, other = e.one('stop', 13, { not: o }), q = at(o); S.feel(-0.12); i.anger += 1.1; i.met = true;
    talk(o, polite ? 'you.rude' : 'you.swear', [[o, 'ans.swear', { mood, act: mood === 'laugh' ? 'what' : 'angry' }]], { end(done) {
      if (!done) return; if (k === 'p') { S.whistle(o); later(1, () => speak(o, 'fight', { rank: 4, mood: 'angry', act: 'point', face: true })); return; } if (hot && k === 'm' && chance(0.6) && ctx.modules.jhagda?.duel?.(o)) return; /* he takes it up: a duel of words */ if (other) later(0.7, () => speak(other, 'stop', { rank: 3, act: 'hand', face: true })); e.police('fight', 32, 1.8);
      if (hot) later(0.3, () => { if (k === 'm' && S.hunt(o, 7 + 5 * random(), chance(0.55)) || gone(o)) return; speak(o, 'threat', { keys: ['threat.m'], rank: 4, mood: 'angry', act: 'angry', face: true }); });
    } }); for (let n = 0, m = 0; n < e.n && m < 3; n++) { const w = e.folk[n]; if (w !== o && w.st && !w.on && !w.dog && !w.down && hypot(w.x - q.x, w.z - q.z) < 11) { body.face(w, q.x, q.z, 6 + 4 * random()); m++; } } // they stop and look
  }
  // ----------------------------------------------------------------------------------------------------------------------------------- the way
  /** first the goal of the map if there is one, then four places everybody knows, near ones and far ones */
  function where() {
    const { o } = now, L = places.four(P.pos.x, P.pos.z, random).map(q => ({ name: q.name, x: q.x, z: q.z, label: q.name.split('|')[0] })), g = ui?.gps?.goal; if (g) L.unshift({ name: places.near(g.x, g.z, 70)?.name ?? 'wahan|वहाँ', x: g.x, z: g.z, label: g.name, goal: true });
    show(L.slice(0, 4).map(q => [q.label, () => way(o, q)]), 'Where to?');
  }
  /** like ui/gps.js: the ends of a route have to be on roads that belong to the network */
  function ends(x, z, bit, flag, y, lim) { const out = [], used = new Set(), can = foot() ? footOf : speedOf, ok = (e, i) => !used.has(i) && can(e) > 0 && !(e.elev && y === null) && (!flag || flag[i] & bit && !(flag[i] & 4 && i !== P.edge)); for (const [r, yr] of y === null ? [[lim, null]] : [[60, y], [lim, null]]) for (let n = 0; n < 2 && out.length < 3; n++) { const m = ctx.ground.nearest(x, z, r, yr, ok); if (!m) break; used.add(m.edge); out.push({ edge: m.edge, ...locate(E[m.edge], x, z) }); } return out; }
  async function route(q) { const mode = foot() ? 'walk' : 'ride', flag = await ui.map.graph(mode), from = ends(P.pos.x, P.pos.z, 2, flag, P.pos.y, 900), to = ends(q.x, q.z, 1, flag, null, 1500); return from.length && to.length ? ui.map.route({ mode, from, to, heading: P.heading }) : null; }
  /** o is asked the way to q = {name: 'Roman|Devanagari', x, z, label}. Some do not know it, children seldom do, and whoever is angry says something else */
  function way(o, q) {
    const i = info(o), k = i.k, D = hypot(q.x - P.pos.x, q.z - P.pos.z), vars = { place: q.name }, mad = k !== 'c' && (i.anger > 1.4 || api.rep < -0.6 && chance(0.5)), lost = k === 'c' ? chance(0.35) : !/[pas]/.test(k) && chance(0.09); let R; close(); S.eyes.next = S.t + 18; body.face(o, P.pos.x, P.pos.z, 9); if (D >= 90 && !lost && !mad) route(q).then(r => { R = r ?? null; }, () => { R = null; });
    const p = play([[YOU, 'you.ask', { keys: mine('you.ask', i), vars }], [() => { p.hold = true; p.until = S.t + 5; }]], { rank: 5, while: () => !gone(o), hold: () => D >= 90 && !lost && !mad && R === undefined, then: answer, end(done) { if (done && R && !q.goal && !S.quiet) ui?.toast?.(`The way to ${q.label}`, { icon: 'flag', ms: 7000, action: ['Show it', () => ui.gps?.to({ x: q.x, z: q.z, name: q.label })] }); } }); if (!p) return;
    function answer() {
      const add = (what, x) => p.turns.push([o, what, { vars, ...x }]); if (D < 90) return add('ans.here', { keys: ['ans.here.m'], act: 'point' }); if (mad) return add('ans.swear', { mood: 'angry', act: 'angry' }); if (lost || !R) return add('ans.dunno', { keys: [k === 'c' ? 'ans.dunno.c' : 'ans.dunno.m'], act: 'what' });
      let n = 3; while (n + 5 < R.pts.length && hypot(R.pts[n] - P.pos.x, R.pts[n + 2] - P.pos.z) < 14) n += 3; const a = atan2(R.pts[n] - P.pos.x, -(R.pts[n + 2] - P.pos.z)), show = () => body.face(o, at(o).x + 20 * sin(a), at(o).z - 20 * cos(a), 4); // turns to where it goes, the arm out
      if (k === 'c') { p.turns.push([show]); return add('way', { keys: ['way.child.c'], vars: { ...vars, d: dist(places.D.DIST, R.len) }, act: 'point' }); }
      explain(places, R, { heading: P.heading, place: q.name, who: lady(i) ? 'w' : /[mep]/.test(k) ? k : 'm', edges: E, say: (keys, v) => { const W = { ...vars, ...v }, V = S.rec; return V?.ready && (pick.line(keys, W, true, e => V.names(i, e, W)) || pick.line(keys, W, false, e => V.names(i, e, W))) || pick.line(keys, W); } }).forEach((t, m, T) => { const [r, d] = t.split('|'); p.turns.push([m < 2 ? show : () => body.face(o, P.pos.x, P.pos.z, 4)]); add('way', { text: { r, d, key: 'way', parts: T.parts?.[m] }, act: m < 2 ? 'point' : 'talk' }); });
    }
  }
  // -----------------------------------------------------------------------------------------------------------------------------------
  /** a passenger or a policeman waits for an answer (ui/phone.js): the numbers belong to him */ const asked = () => !!ctx.modules.phone?.asking;
  addEventListener('keydown', e => { if (e.code !== 'KeyQ' || asked() || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented || now || !api.on || ctx.uiFocus || typing(e)) return; e.preventDefault(); start(); });
  view.onhint(() => { if (api.on && !ctx.uiFocus && !asked()) start(); });
  return { start, close, choose, target, way, route, get open() { return !!now; }, get opts() { return now?.opts?.map(o => o?.[0] ?? null) ?? null; }, get who() { return now?.o ?? null; },
    tick(dt) {
      if (now) { if ((now.left -= dt) < 0 || gone(now.o) || ctx.uiFocus || !api.on || asked()) close(); else body.face(now.o, P.pos.x, P.pos.z, 2.5); return; } if ((hint -= dt) > 0) return; hint = 0.33; // a small Q above whoever can be talked to: the first three times, on a phone always
      const o = !api.on || S.quiet || asked() || !coarse() && pref.asked >= 3 || hypot(P.vel.x, P.vel.z) > 2.2 ? null : target(); view.hint(!o || S.away(o) > (foot() ? 3.6 : 5.5) || info(o).now ? null : S.head(o, spot));
    } };
}
