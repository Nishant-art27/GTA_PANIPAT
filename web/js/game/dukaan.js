// Buying at the counter: E in front of whoever sells opens a card with goods and prices, 1 to 9 choose. Where one haggles (jhola_goods.js) the price is an opening for a talk (dukaan_bhaav.js), a known face may pay small things later, and what is on his own shelf he also takes back for less.
//   ctx.modules.dukaan  { prompt, use() -> true when E was meant for him, on = the card is open, close(), serve(test, make) = other trades bring their own card (dukaan_*.js), save(), load(o), update(dt) }
// Who stands there comes from the room (inside.now.people). Made up: goods, prices, words. The thing goes from his hand into the jhola, then the coins fall.
import * as THREE from 'three';
import { h, icon, key, text, clear } from '../ui/dom.js';
import { act } from '../traffic/gestures.js';
import { rs } from './money.js';
import { shelf, HAGGLE, CREDIT, TOO_BIG, priceAt, tidy } from './jhola_goods.js';
import { iconOf } from './jhola.js';
import { Bhaav } from './dukaan_bhaav.js';
const { sin, cos, hypot, max, min, floor, round, random, PI, abs } = Math, SELLS = /^(shopkeeper|salesman|owner|cashier|cook|waiter|tailor|mechanic|worker)$/, NEAR = 2.5, OWE = 200, SHOPS = 3, frac = x => x - floor(x), soft = v => { v = max(0, min(1, v)); return v * v * (3 - 2 * v); };
const TINT = { eat: 0xd98a2b, drink: 0x3d8fc4, med: 0xe9efec, wear: 0x8a3b4a, patakha: 0xc22a2a, gift: 0xcf4f8a, ware: 0xcaa56a };
export async function create(ctx) {
  const M = ctx.modules, P = ctx.player, B = M.bike, ui = M.ui, root = ui?.root ?? document.getElementById('hud'); if (!B || !root || !ui?.push || !M.jhola || !M.money) return {};
  if (!document.getElementById('css-jhola')) { const l = document.createElement('link'); l.id = 'css-jhola'; l.rel = 'stylesheet'; l.href = 'css/jhola.css'; document.head.append(l); }
  const J = M.jhola, who = h('b'), purse = h('span', { class: 'purse2' }), list = h('div', { class: 'rows' }), foot = h('p', { class: 'say' }), el = h('section', { class: 'dukaan plate', role: 'group', 'aria-label': 'Dukaan', hidden: true }, h('header', null, who, purse), list, foot); root.append(el);
  const owed = new Map(), cross = new Map(), others = []; const came = { n: null, x: 0, z: 0, in: false }; let cand = null, C = null, rows = [], tick = 0, layer = null, t = 0, quiet = 0;
  // ---------------------------------------------------------------------------------------------------------------- who sells here
  const now = () => M.inside?.now ?? null, idOf = (n, p) => `${n.kind}:${M.inside.visit?.d.key ?? `${round(p.x)}_${round(p.z)}`}${p.plan?.fixed ? ':' + p.lv + '.' + p.i : ''}`, /* the door, for people walk about; in a mall also who it is */ seedOf = id => { let a = 7; for (const c of id) a = Math.imul(a ^ c.charCodeAt(0), 16777619); return frac((a >>> 0) / 4294967296 * 97.13); };
  function find() {
    const n = now(); if (!n && P.mode === 'walk' && !B.act && !M.phone?.asking) { for (const o of others) { const s = o.street?.(); if (s) return { p: s.p, n: { kind: 'street', name: s.name, people: [] }, make: o.make, kind: 'street', id: s.id, out: true }; } return null; } if (!n || M.inside.busy || P.mode !== 'walk' || B.act || M.phone?.asking) return null; if (n !== came.n) { came.n = n; came.x = P.pos.x; came.z = P.pos.z; came.in = false; } came.in ||= hypot(P.pos.x - came.x, P.pos.z - came.z) > 0.45; const door = !!M.inside.prompt; /* in a small shop the counter is in reach from the doorway: E goes out again there, until he has made a step into the shop and looks straight at somebody */ if (door && !came.in && !C) return null; const a = B.camera.yaw, F = [[sin(a), -cos(a)], [sin(P.heading), -cos(P.heading)]]; let best = null, top = 1e9;
    for (const p of n.people) { const dx = p.x - P.pos.x, dz = p.z - P.pos.z, l = hypot(dx, dz) || 1; if (l > NEAR + (C?.p === p ? 0.4 : 0) || abs(p.y - P.pos.y) > 1.2) continue; const f = max(...F.map(q => (q[0] * dx + q[1] * dz) / l)); if (f < (door ? 0.8 : 0.35)) continue; const make = others.find(o => o.test?.(n, p)); if (!make && !SELLS.test(p.who)) continue; if (walled(p, l)) continue; const s = l + (1 - f) * 1.5 + (/shopkeeper|owner|cashier/.test(p.who) ? 0 : 0.5); if (s < top) { top = s; best = { p, n, make: make?.make, id: idOf(n, p), kind: p.plan?.trade ?? n.kind, fixed: !!p.plan?.fixed }; } }
    if (!best) for (const o of others) { const p = o.thing?.(n); if (!p) continue; const q = door ? M.inside.save?.() : null; if (door && !(q && sin(a) * q.nx - cos(a) * q.nz < 0)) continue; /* in a tiny room everything is near the door: he has to look inwards */ return { p, n, make: o.make, kind: n.kind, id: idOf(n, { x: P.pos.x / 20, z: P.pos.z / 20 }), thing: true }; }
    return best;
  }
  /** a wall between two shops of a mall: looked for above the shelves, right under the ceiling */
  const walled = (p, l) => { const y = min(P.pos.y + 2.42, (M.inside.ceiling ?? 9) - 0.1), k = max(0, 1 - 0.3 / l); return ctx.collision.raycast(P.pos.x, y, P.pos.z, P.pos.x + (p.x - P.pos.x) * k, y, P.pos.z + (p.z - P.pos.z) * k, 0.3, 'inside') < 0.97; };
  /** his words. Women behind a counter say the same ones */
  const say = (what, o = 'talk', q) => { const p = C?.p ?? cand?.p; if (!p || p.thing) return; if (o && !p.sits) act(p.hands, o, 1.6, p.t); try { M.talk?.say?.(p, what, { rank: 5, keys: [what + '.s'], hear: 14, ...q }); } catch (e) { console.info('dukaan:', e.message); } };
  const toast = s => ctx.events.emit('toast', { text: s, ms: 2600 }), mood = () => max(-1, min(1, M.talk?.rep ?? 0));
  // ---------------------------------------------------------------------------------------------------------------- the card
  function show(L, note = '') {
    rows = L.slice(0, 9); clear(list, rows.map((r, i) => r && h('button', { type: 'button', class: 'act' + (r.off ? ' off' : ''), onclick: () => press(i) }, key(i + 1), r.icon ? icon(r.icon) : null, h('span', null, r.name), r.price === undefined ? null : h('b', null, typeof r.price === 'number' ? rs(r.price) : r.price)))); text(foot, note); text(purse, `Jeb ${rs(M.money.have)}  ·  Jhola ${J.used} / ${J.limit}`);
  }
  const press = i => { const r = rows[i]; if (r && !(quiet > 0)) { quiet = 0.12; r.run(); } };
  function open(c) {
    C = { ...c, from: 0, seed: seedOf(c.id), page: null, bh: new Map() }; text(who, c.n.name || 'Dukaan'); el.hidden = false; void el.offsetWidth; el.classList.add('on'); root.classList.add('shopping');
    layer = ui.push({ el, blocks: false, close, key(e, w) { if (w || e.ctrlKey || e.metaKey || e.altKey) return false; const d = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]; if (!d || M.phone?.on || M.phone?.asking) return false; if (!e.repeat) press(d - 1); return true; } });
    if (c.make) c.make(api, C); else { say(c.fixed ? 'malldukaan' : 'dukaandikha', 'hand'); goods(); }
  }
  function close() { if (!C) return; C = null; rows = []; el.classList.remove('on'); root.classList.remove('shopping'); setTimeout(() => { if (!C) el.hidden = true; }, 180); if (layer) ui.pop(layer); layer = null; tick = 0; }
  const haggles = () => !C.fixed && HAGGLE.test(C.kind), wares = kind => shelf(kind).filter(g => J.knows(g.id) || api.instant.has(g.kind)), ask = g => priceAt(g, C.seed), back = (fn = goods) => ({ icon: 'undo', name: 'Wapas', run: fn });
  /** page 1: his shelf */
  function goods() {
    const L = wares(C.kind), owe = owed.get(C.id), sells = J.list().filter(o => L.includes(o.g)), out = []; if (owe) out.push({ icon: 'warn', name: 'Udhaar chukao', price: owe, run: settle }); const more = L.length + out.length + (sells.length ? 1 : 0) > 9, n = 9 - out.length - (sells.length ? 1 : 0) - (more ? 1 : 0);
    for (const g of L.slice(C.from, C.from + n)) { const b = C.bh.get(g.id), p = b?.price ?? (haggles() ? null : ask(g)); out.push({ icon: iconOf(g), name: g.name, price: p ?? 'Bhaav?', off: p !== null && p > M.money.have, run: () => haggles() ? talk(g) : buy(g, ask(g)) }); }
    if (sells.length) out.push({ icon: 'redo', name: 'Kuchh bechna hai', run: () => sell(L) }); if (more) out.push({ icon: 'under', name: 'Aur dikhao', run: () => { C.from = C.from + n >= L.length ? 0 : C.from + n; goods(); } }); show(out, 'Daam andaaze se.');
  }
  /** page 2: the price of one thing, where one haggles */
  function talk(g) {
    let b = C.bh.get(g.id); if (!b) { C.bh.set(g.id, b = new Bhaav(ask(g), mood())); say('dukaandaam', 'hand'); } const word = r => { say({ maan: 'dukaanmaan', beech: 'dukaanbeech', bas: 'dukaanbas', naraaz: 'dukaannaraaz' }[r], r === 'naraaz' ? 'angry' : r === 'maan' ? 'hand' : 'what'); if (r === 'maan') { buy(g, b.price, true); return; } if (r === 'naraaz') cross.set(C.id + g.id, t + 240); talk(g); };
    if ((cross.get(C.id + g.id) ?? 0) > t) { show([null, back()].filter(Boolean), `${g.name}: ab nahi bechega. Baad mein aana.`); return; }
    show([{ icon: iconOf(g), name: 'Le lo', price: b.price, off: b.price > M.money.have, run: () => buy(g, b.price) }, ...b.offers.map((v, i) => ({ icon: 'minus', name: ['Itne mein do', 'Isse zyada nahi', 'Bas itne hain'][i], price: v, run: () => word(b.offer(v)) })), { icon: 'close', name: 'Rehne do', run: () => { if (b.leave() === 'bulaya') { say('dukaanbulaya', 'call'); talk(g); } else { say('dukaanjaa', 'talk'); goods(); } } }], b.price < b.quote ? `${g.name}. Pehle ${rs(b.quote)} bola tha.` : `${g.name}. ${b.patience > 0 ? 'Mol bhaav chalega.' : 'Ye aakhri daam hai.'}`);
  }
  function buy(g, price, quietly = false) {
    if (g.size && !J.fits(g.id)) { say('dukaanbhara', 'what'); toast('Jhola bhar gaya. Pehle kuchh nikaalo.'); return; } if (M.money.have < price) { short(g, price); return; }
    if (api.instant.get(g.kind)?.can?.(g) === false) { say('dukaanbhara', 'what'); toast('Itne to pehle se hain.'); return; } if (!M.money.pay(price, g.name)) return; got(g, price, quietly);
  }
  function got(g, price, quietly) { if (!quietly) say('dukaanbik', 'hand'); C.bh.delete(g.id); if (!deliver(g)) J.put(g.id, 1, price, 'buy'); hand(g, 1); if (/^(eat|drink)$/.test(g.kind) && J.usable(g.id)) show([{ icon: iconOf(g), name: g.kind === 'eat' ? 'Abhi kha lo' : 'Abhi pi lo', run: () => { close(); J.use(g.id); } }, { icon: 'p:shop', name: 'Jhole mein rakho', run: goods }], `${g.name} mil gaya.`); else goods(); }
  /** things that never lie in the jhola: api.instant kind -> { can(g), run(g) } */
  const deliver = g => !!api.instant.get(g.kind)?.run(g);
  // too little money: a known face pays later, small sums, at three shops at most
  function short(g, price) {
    if (C.fixed || !CREDIT.test(C.kind) || price > OWE) { say('dukaankadka', 'what'); toast(`Jeb mein sirf ${rs(M.money.have)}.`); return; } if (owed.has(C.id)) { say('dukaanpurana', 'angry'); toast(`Pehle ka udhaar: ${rs(owed.get(C.id))}`); return; } if (owed.size >= SHOPS || mood() < -0.5) { say('dukaannahi', 'what'); toast('Udhaar nahi milega.'); return; }
    show([{ icon: 'pencil', name: 'Udhaar likh lo', price, run: () => { owed.set(C.id, price); say('dukaanudhaar', 'hand'); toast(`Udhaar likh liya: ${rs(price)}`); got(g, price, true); } }, back()], `${g.name}: paise kam hain.`);
  }
  function settle() { const v = owed.get(C.id); if (!M.money.pay(v, 'Udhaar chukaya')) { say('dukaankadka', 'what'); toast(`Jeb mein sirf ${rs(M.money.have)}.`); return; } owed.delete(C.id); say('dukaanchukta', 'namaste'); goods(); }
  /** page 3: he takes back what is on his own shelf, for a little more than half */
  function sell(L) {
    const mine = J.list().filter(o => L.includes(o.g)).slice(0, 8); if (!mine.length) { goods(); return; } show([...mine.map(o => { const v = tidy(ask(o.g) * 0.55); return { icon: iconOf(o.g), name: o.name + (o.n > 1 ? ` × ${o.n}` : ''), price: v, run: () => { if (!J.take(o.id, 1, 'sell')) return; M.money.add(v, o.name + ' becha'); say('dukaankharid', 'hand'); hand(o.g, -1); sell(L); } }; }), back()], 'Aadhe se thoda zyada milega.');
  }
  // ---------------------------------------------------------------------------------------------------------------- the thing on its way over the counter
  const mat = ctx.mat.patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 })), box = new THREE.BoxGeometry(1, 1, 1), thing = new THREE.Mesh(box, mat); thing.name = 'dukaan:thing'; thing.visible = false; thing.castShadow = false; thing.receiveShadow = true; thing.matrixAutoUpdate = false; ctx.scene.add(thing); ctx.warm?.(new THREE.Mesh(box, mat)); const fly = { on: false, t: 0, dir: 1, a: new THREE.Vector3(), b: new THREE.Vector3(), s: new THREE.Vector3() }, q = new THREE.Quaternion(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  function hand(g, dir) { const p = C.p, k = p.g?.heading ?? p.g?.h ?? p.h ?? 0, s = 0.10 + 0.035 * min(5, g.size); fly.a.set(p.x + sin(k) * 0.42, p.y + (p.sits ? 0.75 : 1.12), p.z - cos(k) * 0.42); fly.dir = dir; fly.t = 0; fly.on = true; fly.s.set(s, s * (g.kind === 'drink' ? 1.7 : g.kind === 'wear' ? 0.5 : 0.9), s * 0.75); mat.color.setHex(TINT[g.kind] ?? TINT.ware); }
  function flying(dt) { fly.t += dt; const u = soft((fly.t - 0.25) / 0.6), k = fly.dir > 0 ? u : 1 - u; if (fly.t > 0.95) { fly.on = thing.visible = false; thing.matrixWorld.makeScale(0, 0, 0); return; } fly.b.set(P.pos.x + sin(P.heading) * 0.22, P.pos.y + 1.0, P.pos.z - cos(P.heading) * 0.22); v.lerpVectors(fly.a, fly.b, k); v.y += 0.10 * sin(PI * k); q.setFromAxisAngle(Y, -P.heading + k * 0.6); thing.matrix.compose(v, q, fly.s); thing.matrixWorld.copy(thing.matrix); thing.visible = true; }
  // ----------------------------------------------------------------------------------------------------------------
  const api = {
    open, get on() { return !!C; }, get card() { return C; }, get cand() { return cand; }, get rows() { return rows; }, owed, close, show, say, hand, press, back, toast, find,
    /** a machine without a person: thing(room) -> { thing: true, x, y, z, word } or null */ machine(thing, make) { others.push({ thing, make }); }, /** somebody who sells in the open street: fn() -> { p (x, y, z, h, word), id, name } while he is in reach, or null */ street(fn, make) { others.push({ street: fn, make }); }, /** test(room, person) -> this person has a card of his own, make(api, C) paints it with show([{ icon, name, price, off, run }], note) */
    serve(test, make, word) { others.push({ test, make: Object.assign(make, { word }) }); }, instant: new Map(),
    get prompt() { return C ? 'Bas, chalta hoon' : cand ? cand.p.word ?? (typeof cand.make?.word === 'function' ? cand.make.word(cand.n, cand.p) : cand.make?.word) ?? 'Kuchh lena hai' : ''; },
    use() {
      if (C) { if (!C.make && !C.bought) say('dukaanjaa', 'talk'); close(); return true; } const c = cand && find(); if (!c) return false; if (!c.make && !wares(c.kind).length) { cand = c; say(TOO_BIG.test(c.kind) ? 'dukaanbada' : 'dukaankhaali', 'talk'); return true; } open(c); return true;
    },
    save: () => ({ v: 1, owed: [...owed] }), load(o) { owed.clear(); for (const e of Array.isArray(o?.owed) ? o.owed.slice(0, SHOPS) : []) if (Array.isArray(e) && typeof e[0] === 'string' && e[0].length < 60 && !e[0].includes(',') /* names of before 28 Dec, by the place of the man: nobody could pay there any more */ && Number.isInteger(e[1]) && e[1] > 0 && e[1] <= OWE) owed.set(e[0], e[1]); },
    update(dt) {
      t += dt; if (quiet > 0) quiet -= dt; if (fly.on) flying(dt); if (C && !C.thing && !C.out) M.inside?.crew?.hold?.(C.p, 1.5); if ((tick -= dt) > 0) return; tick = 0.12; cand = find(); if (C?.out ? now() || P.mode !== 'walk' || cand?.id !== C.id : C && (!now() || now() !== C.n || !C.thing && hypot(C.p.x - P.pos.x, C.p.z - P.pos.z) > NEAR + 0.6 || P.mode !== 'walk')) close();
    },
  };
  // crackers go to the others in his pocket (city/patakhe.js): as many as fit there
  const STOCK = { sutli: ['bomb', 5], rocket: ['rocket', 3], anaar: ['anaar', 2] }, FULL = { bomb: 10, rocket: 5, anaar: 3 }; if (M.patakhe?.stock) api.instant.set('patakha', { can: g => M.patakhe.stock[STOCK[g.id][0]] < FULL[STOCK[g.id][0]], run(g) { const [k, n] = STOCK[g.id]; M.patakhe.stock[k] = min(FULL[k], M.patakhe.stock[k] + n); return true; } });
  ctx.events.on('jhola', e => { if (C && e.why === 'buy') C.bought = true; }); ctx.events.on('teleport', close); return api;
}
