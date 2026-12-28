// Lines of the settings dialog that belong to saved games. ui/settings.js calls this with its own small helpers.
import { h, clear } from './dom.js';
import { nameOf } from '../bike/vehicles.js';
const when = t => { const s = (Date.now() - t) / 1000; if (!t) return ''; if (s < 90) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; const d = new Date(t), clock = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); return s < 86400 && d.getDate() === new Date().getDate() ? `today ${clock}` : `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${clock}`; };
export function saveLines(ctx) {
  const S = ctx.modules.save; if (!S?.on) return []; const box = h('div', { class: 'sets slots' }), tip = h('p', { class: 'tip' }), how = g => g.inside ? 'inside a building' : g.me.how === 'walk' ? 'on foot' : g.me.at === 'own' ? 'motorbike' : nameOf(g.cars[g.me.at].type);
  /** asks again on the same button, so nothing is lost by a wrong click */
  const sure = (label, ask, fn) => { let t = 0; const b = h('button', { type: 'button', class: 'alt', onclick: () => { if (ask && !t) { b.textContent = ask; b.classList.add('ask'); t = setTimeout(() => { t = 0; b.textContent = label; b.classList.remove('ask'); }, 3000); return; } clearTimeout(t); t = 0; b.disabled = true; Promise.resolve(fn()).finally(fill); } }, label); return b; };
  function fill() {
    tip.textContent = `The ride goes on by itself where you stopped${S.last ? ` (kept ${when(S.last)})` : ''}. Three more places can be kept here. K saves at once.`;
    clear(box, S.slots.map((g, i) => h('div', { class: 'set' }, h('span', null, `Game ${i + 1}`), h('div', null, h('p', { class: 'what' }, g ? [h('b', null, g.area || 'Panipat'), h('small', null, [when(g.t), how(g), `${g.km.toFixed(1)} km ridden`].join(', '))] : h('small', null, 'Empty')), sure('Save', g ? 'Replace it?' : '', () => S.keep(i)), g && sure('Load', 'Leave this ride?', () => S.load(i)), g && sure('Delete', 'Delete it?', () => S.drop(i))))),
      h('div', { class: 'set' }, h('span', null, 'New game'), h('div', null, h('p', { class: 'what' }, h('small', null, 'On the motorbike in Vikas Nagar')), sure('Start again', 'Leave this ride?', () => S.fresh()))));
  }
  fill(); return [h('h3', { id: 'saved' }, 'Saved games'), tip, box];
}
