// The phone (J): jobs near the player, the running one with the time that is left, messages. Also the small parts of the screen the jobs and the police need: one line for the running job, a question with up to three answers (1 to 3),
// a sentence somebody says when city/talk.js is not there, and a mark above somebody who waves. Nothing here opens by itself; the ride goes on while the phone is open.
//   ctx.modules.phone  { toggle(on), on, ask({who, text, opts: [[label, fn], ..], secs, end}) -> {close()}, asking, tell(who, name, line, o), line(o, 'job' | 'kahani' | 'fight' | 'police') = the line at the upper left or null, the police comes first, mark(p) = {x, y, z, text} or null, note(text) }
import * as THREE from 'three';
import { h, icon, key, text, show, clear } from './dom.js';
import { dist } from './names.js';
import { rs, style } from '../game/money.js';
const { round, floor, max, min, ceil } = Math, V = new THREE.Vector3();
export const clockOf = s => (s = max(0, ceil(s)), floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));
/** "4.2" with a star; 0 jobs done = "Naya" */
export const starText = (s, n) => n ? '★ ' + s.toFixed(1) : '★ naya';
export async function create(ctx) {
  style(); const ui = ctx.modules.ui, root = ui?.root ?? document.getElementById('hud'), M = ctx.modules, P = ctx.player; if (!root || !ui?.push) return {};
  // ---- the phone itself
  const head = h('span', { class: 't' }, 'Kaam dhandha'), time = h('b'), star = h('span', { class: 'stars' }), list = h('div', { class: 'jobs' }), foot = h('p', { class: 'say' }), fine = h('p', { class: 'say fine' }, 'Jagah asli hai. Daam aur log andaaze se.'), el = h('section', { class: 'phone plate', 'aria-label': 'Phone', hidden: true }, h('header', null, time, head, star, h('button', { class: 'x', type: 'button', 'aria-label': 'Close (J)', onclick: () => api.toggle(false) }, icon('close'))), list, foot, fine);
  // ---- the line of the running job, the question, the sentence, the mark
  const lt = h('p', { class: 't' }), lu = h('p', { class: 'u' }), li = h('span', { class: 'i' }), lc = h('b', { class: 'c' }), bar = h('i'), line = h('button', { class: 'jobline plate', type: 'button', 'aria-label': 'Running job, opens the phone (J)', onclick: () => api.toggle() }, li, h('span', { class: 'w' }, lt, lu, h('span', { class: 'bar' }, bar)), lc);
  const qw = h('b'), qt = h('p'), qo = h('ol'), quiz = h('div', { class: 'quiz plate', role: 'group', 'aria-label': 'Answer', hidden: true }, h('div', { class: 'q' }, qw, qt), qo), sw = h('b'), st = h('span'), said = h('p', { class: 'saying plate', role: 'log' }, sw, st), pin = h('div', { class: 'hail', 'aria-hidden': 'true' }, h('span')); root.append(el, line, quiz, said, pin);
  // a button among the tools, and one for the thumb on a phone
  const button = () => h('button', { type: 'button', 'aria-label': 'Phone (J)', 'data-tip': 'Phone  J', 'aria-expanded': 'false', onclick: () => api.toggle() }, icon('p:mobile')), tools = root.querySelector('.tools'), b1 = button(), b2 = button(); tools?.insertBefore(b1, tools.lastElementChild); root.querySelector('.thumbs')?.append(b2);
  const lines = {}; let open = false, layer = null, tick = 0, shown = '', Q = null, sayT = 0, mark = null, W = 1, H = 1; const size = () => { W = innerWidth; H = innerHeight; }; size(); ctx.events.on('resize', size);
  const digit = e => /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1], plain = (e, w) => !w && !e.ctrlKey && !e.metaKey && !e.altKey;
  // ---------------------------------------------------------------------------------------------------------------- what the phone shows
  const ICON = { food: 'p:food', sweet: 'p:sweet', milk: 'p:food', ration: 'p:shop', med: 'p:medical', goods: 'p:textile', fare: 'p:bus', sweets: 'p:sweet', dadi: 'p:temple', phone: 'p:mobile', cow: 'p:park', police: 'signal', fight: 'warn' };
  let rows = [], page = null; const pages = []; // pages of others (game/darshan.js): { title, icon, name() = the words of the button, paint(list, foot, star, again) -> rows for the keys 1 .. 9 }
  const turn = p => { page = p; text(head, p?.title ?? 'Kaam dhandha'); shown = ''; paint(); list.scrollTop = 0; }, more = () => pages.forEach((p, i) => { rows[8 - i] = ['', () => turn(p)]; list.append(h('button', { type: 'button', class: 'act page', onclick: rows[8 - i][1] }, key(9 - i), h('span', null, p.name()), icon(p.icon))); });
  function paint() {
    if (page) { rows = page.paint(list, foot, star, shown !== 'page') ?? rows; rows[8] ??= ['', () => turn(null)]; shown = 'page'; return; }
    const J = M.jobs, now = J?.now, key0 = JSON.stringify([now && [now.kind, now.stage, round(now.ok), floor(now.left / 5)], J?.list?.map(o => [o.id, o.lead, o.pay]), J?.busy, J?.why, M.money?.have, P.type, pages.map(p => p.name())]); if (key0 === shown) return; shown = key0; text(star, starText(J?.stars ?? 3, J?.done ?? 0)); rows = [];
    if (now) {
      const d = J.describe(now); rows = [['Rasta dikhao', () => J.way(true), 'flag'], ['Kaam chhod do', () => { J.quit(); api.toggle(false); }, 'close']];
      clear(list, h('div', { class: 'now' }, h('span', { class: 'i' }, icon(ICON[now.ware ?? now.kind] ?? 'p:shop')), h('div', null, h('b', null, d.title), h('span', null, d.way), h('span', { class: 's' }, d.state))), rows.map(([t, fn, ic], i) => h('button', { type: 'button', class: 'act', onclick: fn }, key(i + 1), h('span', null, t), icon(ic)))); more(); text(foot, `Milega ${rs(now.pay)}${now.kind === 'fare' ? '' : ' aur tip, agar sab theek raha'}`); return;
    }
    const L = J?.list ?? []; rows = L.map(o => ['', () => { if (J.take(o)) api.toggle(false); }]);
    clear(list, L.map((o, i) => h('button', { type: 'button', class: 'job' + (o.can ? '' : ' no'), onclick: rows[i][1] }, key(i + 1), h('span', { class: 'i' }, icon(ICON[o.ware ?? o.kind] ?? 'p:shop')), h('span', { class: 'w' }, h('b', null, o.title, h('i', { class: o.can ? null : 'need' }, o.can ? o.near : o.needs)), h('span', null, o.a), h('span', null, o.b)), h('span', { class: 'p' }, h('b', { class: 'pay' }, rs(o.pay)), h('span', null, o.far), h('span', null, o.min))))); if (!L.length) list.append(h('p', { class: 'wait' }, J?.busy ? 'Dhoondh rahe hain…' : 'Abhi koi kaam nahi. Thodi der baad dekho.'));
    more(); text(foot, P.type === 'auto' || P.type === 'erick' ? 'Sawari sadak par haath hilati hai. Paas mein rok lo.' : L.length ? 'Auto ya e-rickshaw lo, to sawari bhi milegi.' : '');
  }
  // ----------------------------------------------------------------------------------------------------------------
  const api = {
    root: el, /** another list in the phone */ page(p) { pages.push(p); shown = ''; }, turn, get on() { return open; }, get asking() { return !!Q; }, ICON,
    toggle(on = !open) {
      if (on === open) return; open = on; b1.setAttribute('aria-expanded', on); b2.setAttribute('aria-expanded', on); M.money?.keep?.('phone', on); root.classList.toggle('phoning', on);
      if (on) { shown = ''; page = null; text(head, 'Kaam dhandha'); M.jobs?.look?.(); text(time, ctx.clock?.text?.() ?? ''); paint(); el.hidden = false; void el.offsetWidth; el.classList.add('on'); layer = ui.push({ el, blocks: false, close: () => api.toggle(false), key(e, w) { if (!plain(e, w)) return false; if (e.code === 'KeyJ') { if (!e.repeat) api.toggle(false); return true; } const d = digit(e); if (!d || Q || !rows[d - 1]) return false; if (!e.repeat) rows[d - 1][1](); return true; } }); }
      else { el.classList.remove('on'); setTimeout(() => { if (!open) el.hidden = true; }, 200); if (layer) ui.pop(layer); layer = null; }
    },
    /** a question with up to three answers. secs: after that end(null) */
    ask({ who = '', text: t = '', opts, secs = 14, end, tall = false /* on a touch screen a narrow column on the left instead of a flat card: his face stays free */ }) {
      Q?.close(true); quiz.classList.toggle('tall', tall); text(qw, who); text(qt, t); const me = { left: secs, opts, close(quiet) { if (Q !== me) return; Q = null; quiz.classList.remove('on'); setTimeout(() => { if (!Q) quiz.hidden = true; }, 180); ui.pop(me.layer); if (!quiet) end?.(null); } };
      const pick = i => { if (Q !== me || !opts[i]) return; me.close(true); opts[i][1](); }; clear(qo, opts.map((o, i) => h('li', null, h('button', { type: 'button', onclick: () => pick(i) }, key(i + 1), h('span', null, o[0]))))); quiz.hidden = false; void quiz.offsetWidth; quiz.classList.add('on'); Q = me;
      me.layer = ui.push({ el: quiz, blocks: false, close: () => me.close(), key(e, w) { if (!plain(e, w)) return false; const d = digit(e); if (!d || !opts[d - 1]) return false; if (!e.repeat) pick(d - 1); return true; } }); return me;
    },
    /** o = somebody of the street or of game/cast.js, l = {r, d} from jobs_text.js. The talk of the city says it with a bubble and a voice when it is there; the same words stay in the question */
    tell(o, name, l, q = {}) { if (!l) return; let u = null; try { u = o && !o.hidden && M.talk?.say?.(o, 'job', { rank: 4, text: l, face: false, ...q }); } catch (e) { console.info('talk:', e.message); } if (u || Q || q.asked) { show(said, false); sayT = 0; return; } /* the same words stand in the question */ text(sw, name); text(st, l.r); sayT = 2.2 + 0.055 * l.r.length; show(said, true); },
    /** {title, sub, clock (seconds), ok (0..100 or null), kind, bad} */
    line(o, from = 'job') { if (o) lines[from] = o; else delete lines[from]; o = lines.police ?? lines.fight ?? lines.kahani ?? lines.job; show(line, !!o); if (!o) return; if (li.__k !== o.kind) { li.__k = o.kind; clear(li, icon(ICON[o.kind] ?? 'p:shop')); } text(lt, o.title); text(lu, o.sub); text(lc, o.clock === null || o.clock === undefined ? '' : o.clock < 0 ? 'Late' : clockOf(o.clock)); line.classList.toggle('bad', !!o.bad); const has = o.ok !== null && o.ok !== undefined; bar.parentNode.hidden = !has; if (has) { const k = round(o.ok), low = o.low ?? k < 55; if (bar.__k !== k) { bar.__k = k; bar.style.transform = `scaleX(${k / 100})`; } if (bar.__low !== low) { bar.__low = low; bar.classList.toggle('low', low); } } },
    mark(p) { mark = p; if (!p) show(pin, false); else text(pin.firstChild, p.text ?? '₹'); }, note(t, o) { ui.toast(t, { icon: 'info', ms: 5200, ...o }); }, repaint() { shown = ''; if (open) paint(); }, dist,
    update(dt) {
      if (Q && (Q.left -= dt) <= 0) Q.close(); if (sayT > 0 && (sayT -= dt) <= 0) show(said, false);
      if (mark) { V.set(mark.x, mark.y, mark.z).project(ctx.camera); const on = V.z < 1 && V.z > -1 && Math.abs(V.x) < 0.98 && V.y < 0.98 && V.y > -0.98; show(pin, on); if (on) pin.style.transform = `translate3d(${((V.x * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - V.y * 0.5) * H).toFixed(1)}px,0)`; }
      if (!open) return; tick += dt; if (tick < 0.4) return; tick = 0; text(time, ctx.clock?.text?.() ?? ''); paint();
    },
  };
  return api;
}
