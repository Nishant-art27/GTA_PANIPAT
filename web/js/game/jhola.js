// The jhola: what the player carries. Goods, their size and fair price: jhola_goods.js. Whoever wants to know what he has, give him something or let a thing do something, goes through here (data/work/flow/JHOLA_API.md).
//   ctx.modules.jhola  { GOODS, limit, used, list() -> [{ id, name, kind, n, paid, g }], count(id), has(id), fits(id, n), put(id, n, paid) -> true | false when it does not fit, take(id, n) -> true | false, on(kind or id, { label(g), can(g), run(g) }), use(id), save(), load(o) }
//   event 'jhola' { id, n = how many he has now, change, why }
// A page of the phone (J, then its number) shows it. Everything in it is made up.
import { h, icon, key, text, clear } from '../ui/dom.js';
import { rs } from './money.js';
import { GOODS } from './jhola_goods.js';
const { min } = Math, LIMIT = 20, MOST = 30, ICON = { eat: 'p:food', drink: 'p:food', med: 'p:medical', wear: 'p:clothes', sim: 'p:mobile', patakha: 'bomb', gift: 'p:sweet', ware: 'p:kirana' };
export const iconOf = g => ICON[g.kind] ?? 'p:shop';
export async function create(ctx) {
  const M = ctx.modules, bag = new Map(), uses = new Map(); let sel = null, was = '', inner = false;
  const whole = (v, m) => Number.isInteger(v) && v >= 0 ? min(m, v) : 0, tell = (id, change, why) => ctx.events.emit('jhola', { id, n: api.count(id), change, why: why ?? '' }), again = () => { was = ''; inner = true; M.phone?.repaint?.(); inner = false; }; // inner: the same page once more, not opened anew
  const way = id => { const g = GOODS[id]; return g && (uses.get(id) ?? uses.get(g.kind)) || null; };
  const api = {
    GOODS, limit: LIMIT, get used() { let n = 0; for (const [id, o] of bag) n += GOODS[id].size * o.n; return n; },
    list: () => [...bag].map(([id, o]) => ({ id, name: GOODS[id].name, kind: GOODS[id].kind, n: o.n, paid: o.paid, g: GOODS[id] })), count: id => bag.get(id)?.n ?? 0, has: id => bag.has(id),
    fits: (id, n = 1) => !!GOODS[id] && api.used + GOODS[id].size * n <= LIMIT && api.count(id) + n <= MOST,
    /** paid = rupees for all n together */
    put(id, n = 1, paid = 0, why) { if (!(n >= 1) || !api.fits(id, n)) return false; const o = bag.get(id) ?? { n: 0, paid: 0 }; o.n += n; o.paid += whole(Math.round(paid), 1e6); bag.set(id, o); tell(id, n, why); again(); return true; },
    take(id, n = 1, why) { const o = bag.get(id); if (!o || !(n >= 1) || o.n < n) return false; o.paid -= Math.round(o.paid * n / o.n); o.n -= n; if (!o.n) { bag.delete(id); if (sel === id) sel = null; } tell(id, -n, why); again(); return true; },
    /** what a thing does when it is taken out. run(g) -> false: not now, nothing is used up; anything else: one of it is gone, unless keep is set */
    on(what, o) { uses.set(what, o); }, /** is it good for anything here? What is not stays off the shelves */ knows: id => !!way(id) || /^(gift|ware)$/.test(GOODS[id]?.kind), usable(id) { const w = way(id); return !!w && (w.can?.(GOODS[id]) ?? true); },
    use(id) { const w = way(id); if (!w || !bag.has(id) || !(w.can?.(GOODS[id]) ?? true)) return false; if (w.run(GOODS[id]) === false) return false; if (!w.keep) api.take(id, 1, 'use'); return true; },
    /** rows of others on the page of the phone, above the goods: fn() -> [{ icon, name, note, run }] (what he wears, a shopping list) */ extra: [], again,
    save: () => ({ v: 1, l: [...bag].map(([id, o]) => [id, o.n, o.paid]) }),
    load(o) { bag.clear(); sel = null; for (const e of Array.isArray(o?.l) ? o.l.slice(0, 200) : []) { if (!Array.isArray(e) || typeof e[0] !== 'string' || !Object.hasOwn(GOODS, e[0]) || bag.has(e[0])) continue; let n = whole(e[1], MOST); while (n && api.used + GOODS[e[0]].size * n > LIMIT) n--; if (n) bag.set(e[0], { n, paid: whole(e[2], 1e6) }); } again(); },
  };
  // ---------------------------------------------------------------------------------------------------------------- the page in the phone
  let from = 0; const row = (i, ic, a, b, fn) => h('button', { type: 'button', class: 'act good', onclick: fn }, key(i), icon(ic), h('span', null, a), b ? h('b', null, b) : null);
  const page = {
    title: 'Jhola', icon: 'p:shop', name: () => `Jhola, ${api.used} / ${LIMIT} bhara`,
    paint(list, foot, star, fresh) {
      if (fresh && !inner) { was = ''; sel = null; from = 0; } const L = api.list(), X = api.extra.flatMap(f => f()).slice(0, 6), now = JSON.stringify([L.map(o => [o.id, o.n]), X.map(o => [o.name, o.note]), sel, from]), rows = []; if (now === was) return null; was = now; text(star, `${api.used} / ${LIMIT}`); const back = () => { if (sel) { sel = null; again(); } else M.phone.turn(null); };
      if (sel) { const g = GOODS[sel], w = way(sel), ok = api.usable(sel), add = (ic, a, fn) => { rows.push(['', fn]); return row(rows.length, ic, a, '', fn); }; clear(list, h('p', { class: 'wait' }, `${g.name}, ${api.count(sel)}`), ok ? add(iconOf(g), w.label(g), () => { const id = sel; if (api.use(id)) M.phone.toggle(false); }) : null, add('trash', 'Ek phenk do', () => api.take(sel, 1, 'drop')), row(9, 'undo', 'Wapas', '', back)); text(foot, ok ? '' : { ware: 'Kisi ke kaam aayega, ya dukaan pe bik jaayega.', gift: 'Kisi ko dene ke liye.' }[g.kind] ?? 'Abhi iska kaam nahi.'); }
      else { const k0 = X.length, n = L.length > 7 - k0 ? 6 - k0 + (k0 > 5 ? 1 : 0) : 7 - k0, part = L.slice(from, from + n); clear(list, X.map((o, i) => { rows[i] = ['', o.run]; return row(i + 1, o.icon, o.name, o.note ?? '', o.run); }), part.map((o, j) => { const i = j + k0, fn = () => { sel = o.id; again(); }; rows[i] = ['', fn]; return row(i + 1, iconOf(o.g), o.name, o.n > 1 ? '× ' + o.n : '', fn); })); if (L.length > n) { const fn = () => { from = from + n >= L.length ? 0 : from + n; again(); }; rows[7] = ['', fn]; list.append(row(8, 'under', 'Aur dikhao', '', fn)); } if (!L.length && !k0) list.append(h('p', { class: 'wait' }, 'Khaali hai. Kisi dukaan mein jao, counter pe E.')); list.append(row(9, 'undo', 'Wapas', '', back)); const paid = L.reduce((s, o) => s + o.paid, 0); text(foot, paid ? `Kul ${rs(paid)} ka saamaan` : ''); }
      rows[8] = ['', back]; return rows;
    },
  }; ctx.events.on('ready', () => M.phone?.page?.(page)); // after the pages of the others, their numbers stay

  return api;
}
