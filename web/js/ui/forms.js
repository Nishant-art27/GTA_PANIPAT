// Form pieces for edit mode, the shop list and the settings. Lengths can be typed in metres or feet; the program always gets metres.
import { h, icon, clear, text } from './dom.js';
import { store } from './store.js';
import { parseLen, FT } from './sizes.js';
export const unit = () => store.flag('unit') === 'ft' ? 'ft' : 'm';
let n = 0;
/** Label above (or beside) a control */
export const field = (label, control, note) => { const id = control.id ||= 'x' + ++n; return h('div', { class: 'field' }, h('label', { for: id }, label), control, note && h('p', { class: 'note' }, note)); };
/** - 3 + */
export function stepper(value, min, max, on, words = v => v) {
  const out = h('output', null, words(value)), go = d => { const v = Math.min(max, Math.max(min, value + d)); if (v === value) return; value = v; text(out, String(words(v))); dn.disabled = v <= min; up.disabled = v >= max; on(v); }, dn = h('button', { type: 'button', 'aria-label': 'Less', onclick: () => go(-1) }, icon('minus')), up = h('button', { type: 'button', 'aria-label': 'More', onclick: () => go(1) }, icon('plus')); dn.disabled = value <= min; up.disabled = value >= max; return h('div', { class: 'stepper' }, dn, out, up);
}
export function select(options, value, on) { const s = h('select', { onchange: () => on(s.value) }, options.map(([v, l]) => h('option', { value: v }, l))); s.value = String(value); return s; }
/** Text that is saved when the box is left or Enter is pressed */
export function line(value, on, o = {}) { const i = h('input', { type: 'text', value: value ?? '', maxlength: 90, spellcheck: 'false', autocomplete: 'off', placeholder: o.placeholder, onchange: () => on(i.value.trim()), oninput: o.live && (() => o.live(i.value)), onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { i.blur(); o.enter?.(); } } }); return i; }
/** Length box with a metre/feet switch. on(metres | null | undefined = not readable) */
export function length(value, on, o = {}) {
  const show = v => v > 0 ? String(+(unit() === 'ft' ? v / FT : v).toFixed(unit() === 'ft' ? 1 : 2)) : ''; let last = value; const other = h('span', { class: 'echo' }), echo = v => text(other, v > 0 ? unit() === 'ft' ? `= ${v.toFixed(2)} m` : `= ${(v / FT).toFixed(1)} ft` : v === undefined ? 'Write it like 4.5 or 15 ft' : '');
  const read = () => { const t = i.value.trim(); if (!t) return null; const v = parseLen(t, unit()); return v === null || !(v >= (o.min ?? 0.3)) || v > (o.max ?? 300) ? undefined : v; };
  const i = h('input', { type: 'text', inputmode: 'decimal', maxlength: 14, autocomplete: 'off', placeholder: o.placeholder || '', value: show(value), oninput: () => { const v = read(); echo(v); i.setAttribute('aria-invalid', String(v === undefined)); o.live?.(v); }, onchange: () => { const v = read(); if (v === undefined) return; last = v; i.value = show(v); echo(v); on?.(v); }, onkeydown: e => { if (e.key === 'Enter') i.blur(); } });
  const u = h('button', { type: 'button', class: 'unit', title: 'Metres or feet', onclick: () => { const v = read(); store.flag('unit', unit() === 'ft' ? 'm' : 'ft'); document.dispatchEvent(new Event('unit')); if (v) { last = v; i.value = show(v); } sync(); } }), sync = () => { clear(u, h('b', { class: unit() === 'm' ? 'on' : '' }, 'm'), h('b', { class: unit() === 'ft' ? 'on' : '' }, 'ft')); u.setAttribute('aria-label', unit() === 'ft' ? 'Feet. Change to metres' : 'Metres. Change to feet'); echo(read()); };
  const box = h('div', { class: 'len' }, i, u, other), flip = () => { if (!box.isConnected) return document.removeEventListener('unit', flip); if (document.activeElement !== i && last > 0 && i.value) i.value = show(last); sync(); }; document.addEventListener('unit', flip); sync(); box.read = read; box.input = i; box.set = v => { last = v; i.value = show(v); echo(v); }; return box;
}
export const row = (...k) => h('div', { class: 'btns' }, k);
export const btn = (label, on, o = {}) => h('button', { type: 'button', class: o.main ? 'main' : 'alt', title: o.title, onclick: on }, o.icon && icon(o.icon), label);
/** Save text as a file on the rider's computer */
export function download(name, textOrBlob, type = 'application/json') { const u = URL.createObjectURL(textOrBlob instanceof Blob ? textOrBlob : new Blob([textOrBlob], { type })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); }
export const readFile = (accept, on) => { const i = h('input', { type: 'file', accept, style: { display: 'none' }, onchange: async () => { const f = i.files[0]; i.remove(); if (f) on(f.size > 8e6 ? null : await f.text(), f.name); } }); document.body.append(i); i.click(); };
