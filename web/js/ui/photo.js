// Photo mode (key P): everything on the screen goes away, you can still ride and look around. Enter saves the picture as PNG.
import { h, icon, key, show, coarse } from './dom.js';
import { download } from './forms.js';
export function createPhoto(ui) {
  const { ctx, root } = ui; let on = false, busy = false; const flash = h('div', { class: 'flash', 'aria-hidden': 'true' });
  const bar = h('div', { class: 'photobar plate', role: 'toolbar', 'aria-label': 'Photo' }, h('button', { type: 'button', class: 'main', onclick: () => shoot() }, icon('camera'), 'Save picture', !coarse() && key('Enter')), h('button', { type: 'button', class: 'alt', onclick: () => api.toggle(false) }, 'Back', !coarse() && key('P'))); root.append(flash, bar);
  let t = 0; const wake = () => { if (!on) return; show(bar, true); clearTimeout(t); t = setTimeout(() => show(bar, false), 2600); }; addEventListener('pointermove', wake, { passive: true }); addEventListener('pointerdown', wake, { passive: true });
  /** Draw one frame and take it in the same moment, before the browser clears the buffer */
  async function shoot() {
    if (busy) return; busy = true; try {
      ctx.render(0); const g = ctx.renderer.domElement, c = document.createElement('canvas'); c.width = g.width; c.height = g.height; const x = c.getContext('2d'), k = c.height / 900; x.drawImage(g, 0, 0); x.font = `600 ${13 * k}px Anek, sans-serif`; x.textAlign = 'right'; x.lineWidth = 3 * k; x.strokeStyle = 'rgba(0,0,0,.55)'; x.fillStyle = 'rgba(255,255,255,.92)'; x.lineJoin = 'round';
      const s = `${ui.area?.name && ui.area.name !== 'Panipat' ? ui.area.name + ', ' : ''}Panipat. Map data © OpenStreetMap contributors, Google, Microsoft`; x.strokeText(s, c.width - 12 * k, c.height - 11 * k); x.fillText(s, c.width - 12 * k, c.height - 11 * k); const b = await new Promise(ok => c.toBlob(ok, 'image/png')); if (!b) throw new Error('no picture');
      flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); const d = new Date(), z = n => String(n).padStart(2, '0'); download(`panipat-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`, b); api.last = b; ui.toast('Picture saved in your downloads.', { icon: 'check', ms: 2400 });
    } catch (e) { console.error('photo:', e); ui.toast('The picture could not be saved.', { bad: true }); } busy = false;
  }
  const layer = { blocks: false, close: () => api.toggle(false), key: (e, write) => { if (write) return false; if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (!e.repeat) shoot(); return true; } return false; } };
  const api = { get on() { return on; }, shoot, toggle(v) { v ??= !on; if (v === on || (v && ui.map?.on)) return; on = v; if (v) { ui.edit?.toggle(false); ui.tape?.toggle(false); ui.hud.endHint(); ui.push(layer); } else ui.pop(layer); root.classList.toggle('photo', v); show(bar, false); clearTimeout(t); if (v) wake(); } };
  return api;
}
