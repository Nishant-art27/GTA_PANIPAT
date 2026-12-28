// Panipat Darshan: twenty real sights and well known places. Whoever comes near one of them slowly for the first time gets a card (like the brown boards at tourist roads), 50 rupees and one more on the count.
// The list with what is still missing and the way there is a page of the phone (J, then 9). Sights and words: darshan_list.js. Real: places and facts. Invented: the money and the title at the end.
//   ctx.modules.darshan  { seen (Set of ids), n, all, near = the sight he is at or null, card(sight), save(), load(o), update(dt) }   event 'moment' { kind: 'darshan' }
import { h, icon, key, text, show, clear, coarse } from '../ui/dom.js';
import { dist } from '../ui/names.js';
import { SIGHTS, PAY, LAST } from './darshan_list.js';
import { title, style } from './khitab.js';
import { rs } from './money.js';
const { hypot, round, random } = Math, SLOW = 8, SHOWN = 12.5; // SLOW: m/s, 29 km/h. SHOWN: seconds a card stays
export async function create(ctx) {
  const P = ctx.player, M = ctx.modules, root = M.ui?.root ?? document.getElementById('hud'); if (!root) return {}; style();
  const hi = h('b', { lang: 'hi' }), en = h('span', { class: 'en' }), say = h('p'), count = h('span'), pay = h('span'), box = h('section', { class: 'sight', role: 'status', 'aria-label': 'Panipat Darshan' }, h('div', null, hi, en, say, h('footer', null, count, pay))); root.append(box);
  const seen = new Set(), S = { near: null }; let tick = 0, stay = 0, left = 0, wait = 0, told = false, at = null; // at: the sight on the card, null = opened from the phone
  function card(q, gain) { text(hi, q.hi); text(en, q.en); text(say, q.say); text(count, `Darshan ${seen.size}/${SIGHTS.length}`); text(pay, gain ? `+ ${rs(gain)}` : 'Dekh liya'); show(box, true); left = SHOWN; at = gain ? q : null; }
  function found(q) {
    seen.add(q.id); const last = seen.size === SIGHTS.length; card(q, PAY); M.money?.add?.(PAY, 'Darshan'); ctx.events.emit('moment', { kind: 'darshan', x: q.x, z: q.z, n: seen.size }); M.phone?.repaint?.();
    const T = M.talk, near = what => { const w = T?.S?.eyes?.one?.(what, 14, { view: true }); if (w) T.say(w, what, { rank: 2, face: true }); };
    if (last) { M.money?.add?.(LAST, 'Poora Panipat dekh liya'); T?.S?.later?.(coarse() ? SHOWN + 0.5 : 1.2, () => title(ctx, 'चौथी लड़ाई का विजेता', 'Chauthi ladai ka vijeta', `${SIGHTS.length} jagah dekhi, kisi se jhagda nahi. + ${rs(LAST)}`, 9000)); if (!T?.S) title(ctx, 'चौथी लड़ाई का विजेता', 'Chauthi ladai ka vijeta', `${SIGHTS.length} jagah dekhi. + ${rs(LAST)}`, 9000); M.radio?.news?.('darshan', 11, 4); T?.S?.later?.(6, () => near('darshansab')); return; }
    if (!told) { told = true; T?.S?.later?.(4, () => ctx.events.emit('toast', { text: `Panipat Darshan: ${SIGHTS.length} jagah. Poori list phone mein${coarse() ? '.' : ': J, phir 9.'}`, icon: 'p:landmark', ms: 6500 })); } else if (random() < 0.5) T?.S?.later?.(2.5, () => near('darshan'));
  }
  // ---------------------------------------------------------------------------------------------------------------- the page in the phone
  let last = '', rows = []; const go = q => () => { M.phone?.toggle?.(false); M.ui?.gps?.to?.({ x: q.x, z: q.z, name: q.en }); }, away = q => hypot(q.x - P.pos.x, q.z - P.pos.z);
  const row = (q, i, old) => h('button', { type: 'button', class: 'job' + (old ? ' seen' : ''), 'aria-label': old ? q.en : `Way to ${q.en}`, onclick: old ? () => { card(q, 0); } : go(q) }, i < 8 && !old ? key(i + 1) : null, h('span', { class: 'i' }, icon(q.icon === 'signal' || q.icon === 'sign' ? q.icon : 'p:' + q.icon)), h('span', { class: 'w' }, h('b', { class: 'full' }, q.en), h('span', { lang: 'hi' }, q.hi)), h('span', { class: 'p' }, old ? icon('check') : h('span', null, dist(away(q)))));
  const page = {
    title: 'Panipat Darshan', icon: 'flag', name: () => `Panipat Darshan ${seen.size}/${SIGHTS.length}`,
    paint(list, foot, star, again) {
      const miss = SIGHTS.filter(q => !seen.has(q.id)).sort((a, b) => away(a) - away(b)), was = miss.map(q => q.id + round(away(q) / 100)).join() + seen.size; if (!again && was === last) return rows; last = was; text(star, `${seen.size}/${SIGHTS.length}`); rows = miss.slice(0, 8).map(q => ['', go(q)]);
      const old = SIGHTS.filter(q => seen.has(q.id)); clear(list, miss.length ? h('p', { class: 'part' }, `Abhi baaki: ${miss.length}. Rasta dikhane ke liye chuno.`) : h('p', { class: 'part' }, 'Poora Panipat dekh liya. Wah!'), miss.map((q, i) => row(q, i, false)), old.length ? h('p', { class: 'part' }, 'Dekh liya') : null, old.map(q => row(q, 0, true)), h('button', { type: 'button', class: 'act', onclick: () => M.phone.turn(null) }, key(9), h('span', null, 'Kaam dhandha'), icon('list'))); text(foot, `Paas jao aur dheere ho jao: ${rs(PAY)} har jagah ke.`); return rows;
    } };
  M.phone?.page?.(page);
  return {
    seen, SIGHTS, page, card, get n() { return seen.size; }, all: SIGHTS.length, get near() { return S.near; },
    save: () => ({ seen: [...seen], told }), load(o) { seen.clear(); for (const id of Array.isArray(o?.seen) ? o.seen : []) if (SIGHTS.some(q => q.id === id)) seen.add(id); told = o?.told === true; last = ''; M.phone?.repaint?.(); },
    update(dt) {
      if (left > 0 && (left -= dt) <= 0) show(box, false); if ((tick -= dt) > 0) return; const d = 0.25 - tick; tick = 0.25; wait -= d; if (at && left > 0.01 && hypot(at.x - P.pos.x, at.z - P.pos.z) > at.r + 120) left = 0.01; // he is somewhere else now
      let q = null, near = 1e9; if (P.pos.y < 3 && !M.inside?.now) for (const s of SIGHTS) { const D = hypot(s.x - P.pos.x, s.z - P.pos.z); if (D < s.r && D < near) { near = D; q = s; } }
      stay = q && q === S.near && hypot(P.vel.x, P.vel.z) < SLOW && !ctx.uiFocus ? stay + d : 0; S.near = q; if (q && stay > 0.7 && wait <= 0 && !seen.has(q.id)) { wait = 6; found(q); }
    } };
}
