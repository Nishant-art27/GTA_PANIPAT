// A small card with choices for things that happen in rooms: a question of the teacher, the principal, a host at home. Looks like the card at the counter (css/jhola.css), keys 1 to 9 or a click.
//   const card = createCard(ctx); card.open({ title, note, rows: [{ icon, name, run }], seconds, late() }), card.close(), card.on
import { h, icon, key, text, clear } from '../ui/dom.js';
export function createCard(ctx) {
  const M = ctx.modules, ui = M.ui, root = ui?.root ?? document.getElementById('hud'); if (!document.getElementById('css-jhola')) { const l = document.createElement('link'); l.id = 'css-jhola'; l.rel = 'stylesheet'; l.href = 'css/jhola.css'; document.head.append(l); }
  const who = h('b'), left = h('span', { class: 'purse2' }), list = h('div', { class: 'rows' }), foot = h('p', { class: 'say' }), el = h('section', { class: 'dukaan plate', role: 'group', 'aria-label': 'Choice', hidden: true }, h('header', null, who, left), list, foot); root.append(el); let C = null, layer = null;
  const api = {
    get on() { return !!C; }, get rows() { return C?.rows ?? []; },
    open(o) {
      api.close(); M.dukaan?.close?.(); C = o; text(who, o.title ?? ''); text(foot, o.note ?? ''); text(left, ''); clear(list, o.rows.map((r, i) => h('button', { type: 'button', class: 'act', onclick: () => api.press(i) }, key(i + 1), r.icon ? icon(r.icon) : null, h('span', null, r.name)))); el.hidden = false; void el.offsetWidth; el.classList.add('on'); root.classList.add('shopping');
      layer = ui.push({ el, blocks: false, close: api.close, key(e, w) { if (w || e.ctrlKey || e.metaKey || e.altKey) return false; const d = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]; if (!d || M.phone?.on || M.phone?.asking || !C?.rows[d - 1]) return false; if (!e.repeat) api.press(d - 1); return true; } });
    },
    press(i) { const r = C?.rows[i]; if (!r) return; api.close(); r.run(); },
    close() { if (!C) return; C = null; el.classList.remove('on'); root.classList.remove('shopping'); setTimeout(() => { if (!C) el.hidden = true; }, 180); if (layer) ui.pop(layer); layer = null; },
    tick(dt) { if (!C?.seconds) return; C.seconds -= dt; text(left, Math.max(0, Math.ceil(C.seconds)) + ' s'); if (C.seconds <= 0) { const f = C.late; api.close(); f?.(); } },
  }; return api;
}
