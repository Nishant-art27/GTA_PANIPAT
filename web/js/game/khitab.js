// A title for something big: it comes in the middle of the screen, stays some seconds and goes. Used by the golgappa seller's game (khana.js) and by Panipat Darshan (darshan.js).
import { h, text, show } from '../ui/dom.js';
let el = null, big = null, small = null, sub = null, timer = 0;
/** the style sheet of stalls and sights: linked by whichever of them starts first */
export function style() { if (document.getElementById('css-khana')) return; const l = document.createElement('link'); l.id = 'css-khana'; l.rel = 'stylesheet'; l.href = 'css/khana.css'; document.head.append(l); }
/** hi = Devanagari, big; en = the same in Roman letters; more = one line below */
export function title(ctx, hi, en, more = '', ms = 6500) {
  const root = ctx.modules.ui?.root ?? document.getElementById('hud'); if (!root) return;
  if (!el) { big = h('b', { lang: 'hi' }); small = h('span'); sub = h('p'); el = h('div', { class: 'khitab', role: 'status' }, big, small, sub); root.append(el); }
  text(big, hi); text(small, en); text(sub, more); show(el, false); void el.offsetWidth; show(el, true); clearTimeout(timer); timer = setTimeout(() => show(el, false), ms);
}
