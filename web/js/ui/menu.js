// The big menu: the same one for the title (game/intro.js) and for the pause (ui/pause.js). A list of heavy words at the left; what is chosen lies on a number plate, HR 06, that slides from word to word and is stamped when one takes it.
// Beside it a pane that belongs to the chosen word. Mouse, touch, or keys: up, down, Enter, right into the pane, Esc back.
//   createMenu(cls) -> { el, open(items, at), close(), key(e) -> true when used, choose(i), back(), pane, dive(on), on }
//   item: { id, label, pane() -> node (shown when the word is chosen), run() | dive: true = Enter goes into the pane, wide: true = the pane gets the whole screen, sfx }
import { h, calm } from './dom.js';
import { sfx } from './sfx.js';
export const LOGO = () => h('div', { class: 'logo', 'aria-label': 'Panipat' }, h('span', { lang: 'hi' }, 'पानीपत'), h('b', null, 'PANIPAT'), h('i', null, 'HR 06'));
export function createMenu(cls = '') {
  const /* the plate */ plate = h('i', { class: 'numplate', 'aria-hidden': 'true' }, h('s', null, 'IND')), list = h('nav', { class: 'words2', role: 'menu', 'aria-label': 'Menu' }, plate), pane = h('section', { class: 'pane' }), head = h('div', { class: 'head' }), foot = h('footer', { class: 'low2' }), el = h('div', { class: 'gmenu ' + cls, hidden: true }, h('div', { class: 'dim' }), head, list, pane, foot);
  let L = [], at = -1, on = false, deep = false, onpick = null, timer = 0, gone = 0, todo = null;
  /** the plate goes behind the word */
  function lay() { const b = L[at]?.btn; if (!b) return; const w = b.firstChild, s = plate.style; s.setProperty('--y', b.offsetTop + 'px'); s.setProperty('--h', b.offsetHeight + 'px'); s.setProperty('--w', w.offsetWidth + 'px'); }
  function choose(i, quiet) {
    i = (i % L.length + L.length) % L.length; if (i === at) return; const old = L[at]; at = i; const it = L[i]; old?.btn.classList.remove('at'); it.btn.classList.add('at'); lay(); if (!quiet) sfx.play('tick', 0.9 + 0.05 * i); onpick?.(it.id);
    clearTimeout(timer); const put = todo = () => { todo = null; deep = false; el.classList.remove('deep', 'wide'); const n = it.pane?.(); pane.replaceChildren(...(n ? [n] : [])); pane.classList.remove('in'); void pane.offsetWidth; pane.classList.add('in'); }; quiet ? put() : timer = setTimeout(put, 70);
  }
  const inner = () => [...pane.querySelectorAll('button:not(:disabled),input,summary,a[href]')].filter(b => b.offsetParent);
  function dive(v = true) {
    const it = L[at]; if (v === deep) return; if (v) { clearTimeout(timer); todo?.(); /* the pane may still be on its way */ if (it.wide) { el.classList.add('wide'); const n = it.pane(true); pane.replaceChildren(n); pane.classList.remove('in'); void pane.offsetWidth; pane.classList.add('in'); } deep = true; el.classList.add('deep'); (pane.querySelector('[data-first]') ?? inner()[0])?.focus({ preventScroll: true }); }
    else { deep = false; el.classList.remove('deep', 'wide'); sfx.play('back'); it.left?.(); if (it.wide) { const n = it.pane(false); pane.replaceChildren(...(n ? [n] : [])); } document.activeElement?.blur?.(); }
  }
  function take(i = at) { if (!on) return; choose(i, true); const it = L[at]; if (it.off) return sfx.play('deny'); plate.classList.remove('stamp'); void plate.offsetWidth; plate.classList.add('stamp'); it.btn.classList.remove('hit'); void it.btn.offsetWidth; it.btn.classList.add('hit'); sfx.play(it.sfx ?? 'stamp'); if (it.dive) dive(true); else setTimeout(() => { if (on) it.run?.(); }, calm() ? 0 : 170); }
  /** the arrows walk to the nearest thing in that direction */
  function roam(dx, dy) {
    const A = inner(), a = document.activeElement; if (!A.includes(a)) { A[0]?.focus(); return true; } const r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; let best = null, m = 1e9; for (const b of A) { if (b === a) continue; const q = b.getBoundingClientRect(), X = q.left + q.width / 2 - x, Y = q.top + q.height / 2 - y, f = X * dx + Y * dy, s = Math.abs(X * dy) + Math.abs(Y * dx); if (f < 4) continue; const c = f + s * 2.2; if (c < m) { m = c; best = b; } }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); sfx.play('tick'); } else if (dx < 0) dive(false); return true;
  }
  function key(e) {
    if (!on || e.metaKey || e.ctrlKey || e.altKey) return false; const k = e.key, a = document.activeElement, range = a?.type === 'range' && el.contains(a); if (k === 'Tab') return false;
    if (deep) { if (range && /^Arrow(Left|Right)$/.test(k)) return false; if (L[at].key?.(e)) return true; if (k === 'ArrowUp') return roam(0, -1); if (k === 'ArrowDown') return roam(0, 1); if (k === 'ArrowLeft') return roam(-1, 0); if (k === 'ArrowRight') return roam(1, 0); if (k === 'Enter' || k === ' ') { if (!e.repeat) (a?.type === 'checkbox' || el.contains(a) && a !== el) && a.click(); return true; } if (k === 'Backspace') dive(false); return true; }
    if (k === 'ArrowUp' || e.code === 'KeyW') choose(at - 1); else if (k === 'ArrowDown' || e.code === 'KeyS') choose(at + 1); else if (k === 'Enter' || k === ' ') { if (!e.repeat) take(); } else if (k === 'ArrowRight' && L[at].dive) take(); return true;
  }
  addEventListener('resize', () => { if (on) lay(); }); document.fonts?.ready.then(() => on && lay());
  const api = {
    el, head, foot, pane, key, choose, take, dive, get on() { return on; }, get deep() { return deep; }, get id() { return L[at]?.id; }, get count() { return L.length; }, set onpick(f) { onpick = f; },
    /** Esc: out of the pane. false = nothing to go back from */
    back() { if (!deep) return false; dive(false); return true; },
    open(items, first = 0) {
      clearTimeout(gone); L = items.filter(Boolean); at = -1; deep = false; el.classList.remove('deep', 'wide'); list.replaceChildren(plate, ...L.map((it, i) => it.btn = h('button', { type: 'button', role: 'menuitem', class: it.small ? 'small' : '', 'data-sfx': '', style: { '--i': i }, onpointermove: e => { if (e.pointerType !== 'touch' && !deep && i !== at) choose(i); }, onclick: () => { if (deep) dive(false); take(i); } }, h('b', null, it.label)))); plate.style.transition = 'none'; el.hidden = false; on = true; choose(first, true); void el.offsetWidth; plate.style.transition = ''; el.classList.add('on'); requestAnimationFrame(lay);
    },
    close() { if (!on) return; on = false; clearTimeout(timer); el.classList.remove('on', 'deep', 'wide'); document.activeElement?.blur?.(); gone = setTimeout(() => { el.hidden = true; pane.replaceChildren(); }, calm() ? 0 : 420); },
  };
  sfx.listen(el); return api;
}
/** lines of figures: [[what, value], ..] */
export const facts = rows => h('dl', { class: 'facts' }, rows.filter(Boolean).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
export const hints = rows => rows.map(([k, t]) => h('span', null, [].concat(k).map(x => h('kbd', null, x)), t));
