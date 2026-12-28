// At home with somebody: the family notices the stranger, asks what he wants, gives him tea or throws him out; and the things in a house work: tap, water jar, fridge, television, lamp, fan, bed (sleep till morning), the roof.
// Who is at home at which hour and what he does: rooms_family.js. Invented families, no real address. A house where one was a guest knows him again (saved).
//   ctx.modules.ghar  { on, state, card, save(), load(o), update(dt) }
import { createCard } from './room_card.js';
const { random, floor, hypot, min, max } = Math, WOMAN = /^(salwar|salwar2|saree|saree2|cardigan|college|pony)$/, OLD = /^(tau|elder|dadi)$/, KID = /^(boy|girl|boy2|girl2)$/, pick = L => L[floor(random() * L.length)];
export async function create(ctx) {
  const M = ctx.modules, I = M.inside, P = ctx.player; if (!I?.acts) return {}; const known = new Map(); /* key of the door -> how often he was welcome, -1 thrown out */ let S = null, card = null, wait = 0; const hour = () => ctx.clock?.h ?? 12, night = (h = hour()) => h > 22.4 || h < 5.4, toast = (text, icon) => ctx.events.emit('toast', { text, icon, ms: 2600 }), later = (s, fn) => S?.soon.push([S.t + s, fn]), sfx = (name, gain = 0.6) => ctx.events.emit('sfx', { name, x: P.pos.x, y: P.pos.y + 1, z: P.pos.z, gain });
  const sort = q => KID.test(q.model) ? 'c' : OLD.test(q.model) ? 'e' : WOMAN.test(q.model) ? 'w' : 'm', say = (q, what, o = {}) => { if (!q || q.off) return null; let k = sort(q); if (k === 'e' && !/^(gharkaun|gharaao|gharchai|gharnikal|ghartv|gharbye)$/.test(what)) k = q.model === 'dadi' ? 'w' : 'm'; return M.talk?.say?.(q, what, { rank: 4, hear: 12, keys: [`${what}.${k}`], ...o }); }, you = what => M.talk?.S?.speak?.(M.talk.S.YOU, 'you.' + what, { rank: 5 });
  const adults = () => I.crew.people.filter(q => q.who === 'family' && !q.off && !KID.test(q.model)), awake = () => adults().filter(q => !q.lies && !q.sits && q.lv === S.v.lv).sort((a, b) => hypot(a.x - P.pos.x, a.z - P.pos.z) - hypot(b.x - P.pos.x, b.z - P.pos.z)), host = () => S.host && !S.host.off && I.crew.people.includes(S.host) ? S.host : (S.host = awake()[0] ?? null);
  const [LIKE, GRUDGE] = [0.72, -0.25], feel = by => M.talk?.S?.feel?.(by), rep = () => M.talk?.rep ?? 0;
  // ---------------------------------------------------------------------------------------------------------------- the stranger in the house
  function meet() {
    let q = host(); if (!q) { const L = adults().filter(a => a.lies && a.lv === S.v.lv); if (!L.length) return; q = S.host = pick(L); I.crew.wake(q); } const k = known.get(S.v.d.key) ?? 0; I.crew.hold(q, 5); if (k > 0 && !night()) { S.mood = 'guest'; say(q, 'gharaao', { mood: 'laugh' }); if (random() < 0.6) later(5, tea); return; }
    say(q, night() ? 'gharraat' : 'gharkaun', { rank: 5, mood: k < 0 ? 'angry' : undefined }); I.crew.do(q, [['do', 'what', 3]]); later(1.6, () => S.mood === 'new' && card.open({ title: 'Ghar wale', note: night() ? 'Itni raat ko? Kya bologe?' : 'Kaun ho? Kya bologe?', seconds: 18, late: () => out(), rows: [
      { icon: 'check', name: 'Namaste, milne aaya hoon', run: () => { you('gharaaya'); later(2, () => random() < LIKE + 0.25 * rep() - (night() ? 0.45 : 0) + (k < 0 ? -0.3 : 0) ? welcome() : out()); } },
      { icon: 'info', name: 'Bas paani milega?', run: () => { you('gharaaya'); later(2, () => { S.mood = 'guest'; const h = host(); say(h, 'gharaao'); I.crew.do(h, [['do', 'give', 3]]); later(1.5, () => { if (!M.khana?.eat?.('paani')) toast('Thanda paani mila.'); }); }); } },
      { icon: 'undo', name: 'Galti se aa gaya, maaf karo', run: () => { you('gharmaafi'); S.mood = 'bye'; S.till = S.t + 40; later(2, () => say(host(), 'gharbye')); } }] }));
  }
  function welcome() { S.mood = 'guest'; const k = S.v.d.key; known.set(k, min(9, max(0, known.get(k) ?? 0) + 1)); feel(0.02); say(host(), 'gharaao', { rank: 5, mood: 'laugh' }); if (!night()) later(5.5, tea); }
  /** somebody goes to the kitchen, makes tea and brings it */
  function tea() {
    if (!S || S.tea || S.mood !== 'guest') return; const tap = S.v.Ls[S.v.lv].uses.find(o => o.act === 'tap'), q = adults().find(a => !a.lies && !a.sits && a.lv === S.v.lv && WOMAN.test(a.model)) ?? host(); if (!q || !tap) return; S.tea = 1; S.host = q; const r = I.crew.me ?? [1, 2];
    I.crew.do(q, [['go', tap.u, tap.d], ['do', 'stir', 6], ['go', r[0], r[1]], ['do', 'give', 1.5]], () => { if (!S || S.mood !== 'guest') return; S.tea = 2; const near = hypot(q.x - P.pos.x, q.z - P.pos.z) < 3.5; say(q, 'gharchai', { rank: 5 }); if (near) { if (!M.khana?.eat?.('chai')) toast('Garam chai mil gayi. Dil khush.'); feel(0.01); } });
  }
  function out() { if (!S || S.mood === 'out') return; S.mood = 'out'; card.close(); known.set(S.v.d.key, -1); const q = host(), hot = S.touched > 2 || rep() < GRUDGE; if (q) { I.crew.do(q, [['do', 'finger', 4], ['do', 'point', 5]]); say(q, hot && sort(q) === 'm' ? 'gharnikalgaram' : 'gharnikal', { rank: 5, mood: 'angry' }); } feel(-0.03); S.till = S.t + 9; }
  /** he lays hands on their things */
  function touch(what = 'gharchhua') { if (!S) return; S.touched++; const q = host(); if (!q) return; if (S.mood === 'new' && S.touched > 2) { say(q, what, { mood: 'angry' }); later(2.2, out); return; } if (S.mood !== 'guest' || random() < 0.35) later(0.5, () => { say(q, what); I.crew.do(q, [['do', 'what', 2.5]]); }); }
  // ---------------------------------------------------------------------------------------------------------------- things
  const A = I.acts, mine = () => !!S && !S.v.roof, sw = () => I.view.at.sw;
  A.tap = { can: mine, prompt: () => S?.tap ? 'Nal band karo' : 'Nal kholo', use() { S.tap = !S.tap; S.drip = 0; if (S.tap) touch(); else sfx('switch', 0.5); } };
  A.tv = { can: mine, prompt: () => sw().tv ? 'TV band karo' : 'TV chalao', use() { sw().tv = sw().tv ? 0 : 1; sfx('switch', 0.6); const w = I.crew.people.find(q => q.plan.task === 'tv' && q.lv === S.v.lv && !q.off); if (w && !sw().tv) { S.host = w; touch(); } } };
  A.paani = { can: mine, prompt: 'Paani piyo', use() { if (!M.khana?.eat?.('paani')) toast('Matke ka thanda paani.'); } };
  A.fridge = { can: mine, prompt: 'Fridge kholo', use() { sfx('door_open', 0.4); if (S.mood === 'guest' && !S.ate) { S.ate = true; if (!M.khana?.eat?.('laddoo')) toast('Fridge mein laddoo mila. Mehmaan ke liye hai.'); } else { if (S.ate) toast('Ab bas dabba khaali hai.'); touch(); } } };
  A.bed = { can: (o, v) => mine() && !I.crew.people.some(q => q.lies && q.lv === v.lv && hypot(q.u - o.bed.u, q.d - o.bed.d) < 1.6), prompt: () => hour() > 20 || hour() < 6 ? 'So jao (subah tak)' : 'Thodi der let jao', use: sleep };
  for (const n of ['lamp', 'fan']) { const o = A[n], was = o.use; o.use = (...a) => { was(...a); if (S) touch(); }; }
  async function sleep(o) {
    if (S.mood !== 'guest') { touch('gharsona'); return; } const h = hour(), long = h > 20 || h < 6, v = S.v; say(host(), 'gharsona'); I.sit({ u: o.u, d: o.d, t: 2, h: 0.47 }); await new Promise(ok => setTimeout(ok, 1500)); if (I.visit !== v) return; await I.go(o.u, o.d, v.lv, 0); if (I.visit !== v) return; ctx.clock?.set?.(long ? 6.6 : (h + 1.5) % 24); toast(long ? 'Subah ho gayi. Achhi neend aayi.' : 'Thodi neend ho gayi.'); I.crew.enter(v.at, v.Ls, v.d.seed); if (I.now) I.now.people = I.crew.people; if (S) { S.host = null; S.tea = 0; later(2, () => { say(host(), 'gharaao'); later(5, tea); }); }
  }
  // ---------------------------------------------------------------------------------------------------------------- what they say among themselves
  const WORDS = { rasoi: 'gharrasoi', kaam: 'gharsthi', tv: 'ghartv', bade: 'ghartv' };
  function chatter() {
    const T = M.talk?.S; if (!T || card.on || T.ask?.open || S.t < S.word || S.mood === 'out') return; S.word = S.t + 7 + 8 * random(); const L = I.crew.people.filter(q => !q.off && !q.lies && !q.sits && q.lv === S.v.lv && hypot(q.x - P.pos.x, q.z - P.pos.z) < 8); if (!L.length) return; const q = pick(L), k = sort(q), task = q.plan.task;
    if (k === 'c') { const maa = L.find(a => sort(a) === 'w'); if (task === 'padhai' && maa && random() < 0.6) say(maa, 'gharpadhai', { rank: 1 }); else say(q, 'gharbachcha', { rank: 1 }); return; } let w = WORDS[task]; if (w === 'ghartv' && (!sw().tv || k === 'w') || !w) w = k === 'w' ? 'gharsthi' : null; if (w === 'gharrasoi' && k !== 'w' || w === 'gharsthi' && k !== 'w') w = null; if (w) say(q, w, { rank: 1 });
  }
  ctx.events.on('teleport', () => { S = null; card?.close(); });
  return {
    get on() { return !!S; }, get state() { return S; }, get card() { return card; }, tea, out,
    save: () => ({ v: 1, known: [...known].slice(-80) }), load(o) { known.clear(); if (Array.isArray(o?.known)) for (const e of o.known.slice(-80)) if (Array.isArray(e) && typeof e[0] === 'string' && e[0].length < 60 && Number.isFinite(e[1])) known.set(e[0], max(-1, min(9, Math.round(e[1])))); },
    update(dt) {
      const v = I.visit; if (!v || v.d.type !== 'home' || I.busy && !S) { if (S) { S = null; card?.close(); } return; } if (S?.v !== v) { card ??= createCard(ctx); card.close(); S = { v, t: 0, soon: [], mood: 'new', touched: 0, host: null, tea: 0, tap: false, word: 9, met: false, till: 0 }; const h = hour(), on = h > 6 && h < 9 || h > 14 && h < 22.8; for (const w of [v.r.v, ...v.r.v.up]) if (w) w.sw.tv = on ? 1 : 0; }
      S.t += dt; for (let k = S.soon.length - 1; k >= 0; k--) if (S.soon[k][0] <= S.t) { const f = S.soon[k][1]; S.soon.splice(k, 1); f(); if (!S) return; } card.tick(dt); if (!S) return; if (S.tap && (S.drip -= dt) <= 0) { S.drip = 0.42; sfx('splash', 0.16); }
      if (v.roof) { if (!S.up) { S.up = true; } return; } if (!S.met && S.t > (night() ? 4 : 1.6) && !I.busy) { S.met = true; meet(); }
      if ((wait -= dt) <= 0) { wait = 0.5; chatter(); if (S.till && S.t > S.till && (S.mood === 'out' || S.mood === 'bye') && !I.busy) { if (S.mood === 'bye') { S.till = 0; out(); } else { toast('Ghar se nikaal diya.', 'warn'); S.till = 0; I.leave(); } return; } if (I.prompt !== 'Go out') S.deep = true; if (S.mood === 'guest' && !S.bye && S.deep && S.t > 25 && I.prompt === 'Go out') { S.bye = true; say(host(), 'gharbye'); } }
    },
  };
}
