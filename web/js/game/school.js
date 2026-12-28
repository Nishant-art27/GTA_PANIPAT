// Life in a school or a college one has walked into (plan: rooms_school.js): people say something now and then, the bell rings, in the break they run about, in the evening they are gone. The player may sit down in a class: the teacher asks him
// things (school_quiz.js); whoever makes nonsense is sent to the principal, and whoever argues there stands outside. Everything here is made up; the hours are those of the city's clock.
//   ctx.modules.school  { on = in a school now, state, card, bell(), ask(), update(dt) }
import { SCHOOL, COLLEGE } from './school_quiz.js';
import { createCard } from './room_card.js';
import { DAY } from './rooms_school.js';
import { toWorld } from './rooms_site.js';
const { random, floor, hypot, min, max, abs } = Math, KIND = /^(school|college|coaching|playschool)$/, KID = /^(boy|girl|boy2|girl2)$/, WOMAN = /^(salwar|salwar2|saree|saree2|cardigan|college|pony|dadi)$/, pick = L => L[floor(random() * L.length)];
/** who says what of his own accord: [in a school, in a college] */
const WORDS = { teacher: ['skulteach', 'colprof'], pupil: ['skulbachche', 'colyaar'], student: ['skulbachche', 'colyaar'], reader: ['skulbachche', 'colyaar'], staff: ['skulstaff', 'skulstaff'], principal: ['skulprin', 'skulprin'], peon: ['skulpeon', 'skulpeon'], guard: ['skulguard', 'skulguard'], librarian: ['collib', 'collib'], canteen: ['colcanteen', 'colcanteen'] }, ONLY = { peon: 'm', guard: 'm', librarian: 'w', canteen: 's' };
export async function create(ctx) {
  const M = ctx.modules, I = M.inside, P = ctx.player; if (!I?.acts) return {}; let S = null, card = null, wait = 0; const hour = () => ctx.clock?.h ?? 12, toast = (text, icon) => ctx.events.emit('toast', { text, icon, ms: 2600 }), later = (s, fn) => S?.soon.push([S.t + s, fn]);
  const sex = q => KID.test(q.model) ? 'c' : WOMAN.test(q.model) ? 'w' : 'm', say = (q, what, o = {}) => { if (!q || q.off) return null; return M.talk?.say?.(q, what, { rank: 3, hear: 12, keys: [`${what}.${o.k ?? sex(q)}`], ...o }); }, you = what => M.talk?.S?.speak?.(M.talk.S.YOU, 'you.' + what, { rank: 5 });
  const college = () => /^(college|coaching)$/.test(S.kind), who = w => I.crew.people.find(q => q.who === w && !q.off), roomOf = o => S.v.Ls[S.seat?.lv ?? S.v.lv]?.zones[o], teacherOf = (lv, room) => I.crew.people.find(q => q.lv === lv && room?.teacher !== undefined && q.i === room.teacher && !q.off), mates = room => I.crew.people.filter(q => q.who === 'pupil' && q.lv === S.v.lv && q.u > room.a && q.u < room.b && q.d > room.c && q.d < room.e);
  const act = (q, name, s) => { if (q) I.crew.do(q, [['do', name, s]]); }, ring = () => { const [x, z] = toWorld(S.v.at, S.v.Ls[0].W / 2, 3); for (let k = 0; k < 5; k++) setTimeout(() => ctx.events.emit('sfx', { name: 'bell', x, y: P.pos.y + 2, z, gain: 0.8 }), k * 330); };
  // ---------------------------------------------------------------------------------------------------------------- the player in the class
  I.acts.skulseat = {
    prompt: 'Baith jao (class mein)', can: (o, v) => !!S && !S.off && !S.play && !S.line && !v.sit && !!teacherOf(v.lv, v.Ls[v.lv].zones[o.room]),
    use(o) { if (!I.sit(o)) return; const room = S.v.Ls[S.v.lv].zones[o.room], T = teacherOf(S.v.lv, room); S.seat = { lv: S.v.lv, room, T, right: 0, noise: 0, next: S.t + 7 }; you('skulhaazir'); later(1.8, () => { I.crew.hold(T, 3); say(T, 'skulaya', { rank: 4 }); }); toast('Class shuru. Teacher poochhenge, 1 se 4 se jawaab do.', 'p:school'); },
  };
  function ask() {
    const C = S.seat; if (!C || !C.T || C.T.off) return; const Q = (college() ? COLLEGE : SCHOOL)[sex(C.T) === 'w' ? 'w' : 'm'], L = Q.filter(q => !S.asked.has(q[0])); if (!L.length) S.asked.clear(); const [text, opts, right] = pick(L.length ? L : Q); S.asked.add(text);
    const key = `${college() ? 'colsawaal' : 'skulsawaal'}.${sex(C.T) === 'w' ? 'w' : 'm'}`, d = M.talk?.S?.pick?.data?.L?.[key]?.find(e => e.startsWith(text + '|'))?.split('|')[1]; I.crew.do(C.T, [['do', 'talk', 5]]); I.crew.hold(C.T, 5); say(C.T, 'skulsawaal', { rank: 5, text: { r: text, d: d ?? text } }); const order = [0, 1, 2].sort(() => random() - 0.5);
    C.next = 1e9; card.open({ title: college() ? 'Professor' : 'Teacher', note: text, seconds: 16, late: () => done(false), rows: [...order.map(i => ({ icon: 'info', name: opts[i], run: () => done(i === right, opts[right]) })), { icon: 'warn', name: 'Masti karo', run: nonsense }] });
  }
  function done(ok, right) {
    const C = S?.seat; if (!C) return; C.next = S.t + 13 + 9 * random(); I.crew.hold(C.T, 2.5); say(C.T, ok ? 'skulsahi' : 'skulgalat', { rank: 5, mood: ok ? 'laugh' : undefined }); if (ok) { C.right++; S.right++; for (const q of mates(C.room)) act(q, 'clap', 2.2); M.talk?.S?.feel?.(0.02); if (C.right === 5) { const got = M.jhola?.put?.('revdi', 1, 0, 'jeeta'); toast(got ? 'Paanch sahi jawaab! Teacher ne revdi di.' : 'Paanch sahi jawaab! Shabaash.', 'p:school'); } }
    else { if (right) toast('Sahi jawaab: ' + right); later(2.6, () => { const q = pick(mates(C.room)); if (q) { act(q, 'raise', 3); say(q, college() ? 'colyaar' : 'skuljawab'); } }); }
  }
  function nonsense() {
    const C = S?.seat; if (!C) return; C.noise++; you('skulmasti'); C.next = S.t + 14; for (const q of mates(C.room)) if (random() < 0.6 && C.noise < 2) q.plan.mood = 3; later(2.2, () => { for (const q of mates(C.room)) q.plan.mood = 0; });
    if (C.noise < 2) { later(1.9, () => { I.crew.do(C.T, [['do', 'finger', 3]]); say(C.T, 'skulchup', { rank: 5, mood: 'angry' }); }); return; } C.next = 1e9; later(1.9, () => { I.crew.do(C.T, [['do', 'point', 4]]); say(C.T, 'skulnikal', { rank: 5, mood: 'angry' }); }); later(5.2, office);
  }
  // ---------------------------------------------------------------------------------------------------------------- at the principal's
  /** he is brought there: the picture goes dark for a moment */
  function office() {
    const v = S?.v; if (!v) return; S.seat = null; M.talk?.S?.feel?.(-0.05); for (const R of v.Ls) for (const z of R.zones) if (z.kind === 'principal' && z.person >= 0) { const q = I.crew.people.find(p => p.lv === R.level && p.i === z.person); if (!q || q.off) continue; I.go(q.u, q.d - 2.1, R.level, 2, z, [q.u, q.d]).then(() => { if (!S) return; S.trouble = true; later(0.8, () => { I.crew.do(q, [['do', 'finger', 4]]); say(q, 'skuldaant', { rank: 5, mood: 'angry' }); }); later(4, () => scold(q)); }); return; } out();
  }
  const scold = q => card.open({ title: 'Principal', note: 'Kya bolna hai?', seconds: 20, late: out, rows: [{ icon: 'check', name: 'Maafi maango', run: () => { S.trouble = false; you('skulmaafi'); later(2.4, () => { say(q, 'skulprin', { rank: 5 }); toast('Maaf kar diya. Wapas class mein ja sakte ho.'); }); } }, { icon: 'warn', name: 'Bahas karo', run: () => { you('skulmasti'); later(2, () => { I.crew.do(q, [['do', 'point', 4]]); say(q, 'skuldaant', { rank: 5, mood: 'angry' }); }); later(4.6, out); } }] });
  function out() { if (!S) return; toast('School se bahar kar diya.', 'warn'); I.leave(); }
  I.acts.skulprincipal = { prompt: 'Principal se baat karo', can: () => !!S && !card?.on, use(o) { const q = o.q; I.crew.hold(q, 6); if (S.trouble) { scold(q); return; } say(q, 'skulprin', { rank: 5 }); } };
  I.acts.canteen = { prompt: 'Canteen: chai samosa, 25 rupaye', can: () => !!S && !!M.money, use(o) { if (!M.money.pay(25, 'Canteen')) { toast('Jeb mein 25 rupaye nahi hain.'); return; } act(o.q, 'give', 2); say(o.q, 'colcanteen', { rank: 4, k: 's' }); later(1.2, () => { if (!M.khana?.eat?.('samosa')) toast('Garam samosa aur chai. Mazaa aa gaya.'); }); } };
  // ---------------------------------------------------------------------------------------------------------------- the day
  /** is it break now? Once in the forenoon, a second one in long days */
  const pause = h => h > 10.67 && h < 11.17 || S.day[1] > 15 && h > 13 && h < 13.6, line = (n, R) => [0.8 + (n % 9) * min(1.1, (R.W - 1.6) / 9), 1.3 + floor(n / 9) * 0.8];
  /** the first twenty minutes: everybody of the ground floor stands in rows in the hall, somebody of the staff leads */
  const dawn = h => /^(school|playschool)$/.test(S.kind) && h > S.day[0] && h < 8.35;
  function assembly(on) {
    S.line = on; ring(); const R = S.v.Ls[0], n = max(3, floor((R.W - 1.6) / 0.72)); let k = 0; for (const q of I.crew.people) { if (q.who !== 'pupil' || q.lv || !q.seat || k >= n * 2) continue; const Z = q.own ??= [q.u, q.d, q.plan.t, q.seat]; if (!on) { q.pace = 1.2; I.crew.do(q, [['sit', ...Z]]); continue; } const u = 0.9 + (k % n) * 0.72, d = 1.75 + floor(k / n) * 0.75; k++; q.pace = 1.3; if (S.t < 1.5) { q.u = u; q.d = d; q.down = 0; q.spot = null; q.mode = ''; q.h = I.crew.out; I.crew.set(q); } I.crew.do(q, [['go', u, d, 0], ['do', 'namaste', 9], ['do', 'folded', 7], ['do', 'namaste', 12], ['do', 'lap', 5], ['do', 'namaste', 60]]); }
    if (on) { const L = I.crew.people.filter(q => !q.lv && !q.off && !KID.test(q.model)); for (const w of ['teacher', 'principal', 'staff', 'guard', 'peon']) if ((S.lead = L.find(q => q.who === w))) break; S.lead ??= L[0] ?? null; if (S.lead && S.lead.who !== 'guard') { if (S.lead.seat) S.lead.own ??= [S.lead.u, S.lead.d, S.lead.plan.t, S.lead.seat]; I.crew.do(S.lead, [['go', R.W / 2, 0.85, 2], ['do', 'talk', 90]]); } toast('Subah ki prarthna.', 'p:school'); } else if (S.lead) { const q = S.lead; S.lead = null; q.task = null; q.mode = ''; if (q.own && !q.down) I.crew.do(q, [['sit', ...q.own]]); }
  }
  function bell(h) {
    const a = dawn(h); if (a !== S.line) assembly(a); if (a) return;
    const b = pause(h), over = h > S.day[1] - 0.08; if (b !== S.play) { S.play = b; ring(); let n = 0; for (const q of I.crew.people) { if (!/^(pupil|student|reader)$/.test(q.who) || !q.seat) continue; const R = S.v.Ls[q.lv], Z = q.own ??= [q.u, q.d, q.plan.t, q.seat]; if (b) { if (n++ % 3 === 2) continue; const [u, d] = line(n, R); I.crew.do(q, [['wait', 1 + random() * 3], ['go', u, d], ['do', 'talk', 5], ['roam', 3], ['do', 'cheer', 2], ['roam', 4], ['do', 'talk', 6], ['roam', 5], ['do', 'wave', 3], ['roam', 5], ['do', 'talk', 20]]); q.pace = q.who === 'pupil' && !college() ? 1.9 : 1.1; } else if (!q.down) { q.pace = 1.1; I.crew.do(q, [['sit', ...Z]]); } } if (S.seat) S.seat.next = S.t + (b ? 1e9 : 8); if (b) { card.close(); toast('Break ho gaya.', 'p:school'); } }
    if (over && !S.off) { S.off = true; card.close(); ring(); toast('Chhutti ho gayi.', 'p:school'); const R = S.v.Ls[0]; for (const q of I.crew.people) if (!/^(peon|guard)$/.test(q.who)) { const f = S.v.Ls[q.lv - 1]?.flights.find(f => f.move >= 0), to = q.lv ? f?.top : [(R.door[0] + R.door[1]) / 2, 0.9]; I.crew.do(q, [['wait', random() * 6], ...(to ? [['go', ...to]] : []), ['out', 9999]]); } if (S.seat) { S.seat = null; I.stand(); } }
  }
  function chatter() {
    const T = M.talk?.S; if (!T || card.on || T.ask?.open || S.t < S.word) return; S.word = S.t + 6 + 7 * random(); const h = hour(), L = I.crew.people.filter(q => !q.off && q.lv === S.v.lv && hypot(q.x - P.pos.x, q.z - P.pos.z) < 7.5 && WORDS[q.who]); if (S.line && S.lead) { say(S.lead, 'skulprarthna', { rank: 2, k: sex(S.lead), hear: 16 }); return; } if (!L.length) return; const q = pick(L), c = college() ? 1 : 0; let w = WORDS[q.who][c], k = ONLY[q.who];
    if (S.off && q.who === 'guard') w = 'skulband'; if (S.play && q.who === 'pupil' && !c) w = random() < 0.5 ? 'skulbreak' : 'skulhit'; if (KID.test(q.model)) { k = 'c'; if (c || w === 'colyaar') w = 'skulbachche'; } else if (/^(skulbachche|skulbreak|skulhit)$/.test(w)) w = 'colyaar'; if (S.seat && q.who === 'pupil' && random() < 0.6) return; void h; say(q, w, { rank: 1, k });
  }
  ctx.events.on('teleport', () => { S = null; card?.close(); });
  const api = {
    get on() { return !!S; }, get state() { return S; }, get card() { return card; }, bell: () => S && ring(), ask, office,
    update(dt) {
      const v = I.visit; if (!v || !KIND.test(v.d.trade) || I.busy && !S) { if (S) { S = null; card?.close(); } return; } if (S?.v !== v) { card ??= createCard(ctx); card.close(); S = { v, kind: v.d.trade, day: DAY[v.d.trade] ?? DAY.school, t: 0, soon: [], asked: new Set(), right: 0, seat: null, play: false, line: false, lead: null, off: false, trouble: false, word: 4 }; const h = hour(); S.off = h > S.day[1] - 0.08 || h < S.day[0]; S.play = false; }
      S.t += dt; for (let k = S.soon.length - 1; k >= 0; k--) if (S.soon[k][0] <= S.t) { const f = S.soon[k][1]; S.soon.splice(k, 1); f(); if (!S) return; } card.tick(dt); if (!S) return; if ((wait -= dt) <= 0) { wait = 0.5; if (!S.off) bell(hour()); chatter(); }
      const C = S.seat; if (C) { if (!v.sit) { S.seat = null; if (!S.trouble) card.close(); } else if (S.t > C.next && !card.on && !M.phone?.asking) ask(); }
    },
  }; void abs; return api;
}
