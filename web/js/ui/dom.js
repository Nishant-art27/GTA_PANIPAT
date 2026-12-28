// Small DOM helpers. Strings always become text nodes, so names from the open data can never turn into markup.
import { PLACE, LINE } from './icons.js';
const NS = 'http://www.w3.org/2000/svg';
/** h('button', {class:'x', onclick(){}, 'aria-label':'..', style:{..}}, 'text', node, [more]) */
export function h(tag, props, ...kids) { const e = document.createElement(tag); apply(e, props); add(e, kids); return e; }
export function s(tag, props, ...kids) { const e = document.createElementNS(NS, tag); apply(e, props); add(e, kids); return e; }
function apply(e, props) {
  for (const k in props || {}) { const v = props[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.setAttribute('class', v); else if (k === 'style' && typeof v === 'object') { for (const q in v) q.startsWith('--') ? e.style.setProperty(q, v[q]) : e.style[q] = v[q]; }
    else if (k === 'value') e.value = v; else if (k === 'data') Object.assign(e.dataset, v); else e.setAttribute(k, v === true ? '' : v); }
}
function add(e, kids) { for (const c of kids) { if (c == null || c === false) continue; if (Array.isArray(c)) add(e, c); else e.append(c instanceof Node ? c : document.createTextNode(String(c))); } }
export const clear = (e, ...kids) => { e.textContent = ''; e.__t = undefined; add(e, kids); return e; };
/** Write text only when it changed */
export const text = (e, v) => { if (e.__t !== v) { e.__t = v; e.textContent = v; } };
export const show = (e, on) => { on = !!on; if (e.__on !== on) { e.__on = on; e.classList.toggle('on', on); } };
/** Line icon (interface) or filled place icon ('p:kirana') */
export function icon(name, cls = '') {
  if (name.startsWith('p:')) { const [u, d] = PLACE[name.slice(2)] || PLACE.shop; return s('svg', { class: 'ico fill ' + cls, viewBox: `0 0 ${u} ${u}`, 'aria-hidden': 'true' }, s('path', { d })); }
  return s('svg', { class: 'ico ' + cls, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: LINE[name] || LINE.info }));
}
export const key = (...k) => k.map(x => h('kbd', null, x));
/** Round symbol of a shop group in its family colour */
export const badge = (grp, fam) => h('span', { class: 'badge', style: { '--c': `var(--f-${fam})` } }, icon('p:' + grp));
/** Milestone: the coloured cap says what kind of road it is, like the stones at the roadside */
export const stone = (sh, cap) => h('span', { class: `stone ${cap}`, role: 'img', 'aria-label': sh.text }, h('b', null, sh.code), h('i', { class: sh.num.length > 3 ? 'long' : '' }, sh.num));
export const typing = e => { const t = e?.target ?? e; return t instanceof HTMLElement && (t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/^(checkbox|radio|button|range|color|file)$/.test(t.type))); };
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const coarse = () => matchMedia('(pointer: coarse)').matches;
