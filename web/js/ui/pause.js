// Esc while one plays: the city stops, the big menu comes (ui/menu.js). RESUME, MAP, PHONE, SETTINGS, SAVE, MAIN MENU. ctx.hold = the city is held (main.js draws the last picture and moves nothing).
import { h, text } from './dom.js';
import { createMenu, LOGO, facts, hints } from './menu.js';
import { sfx } from './sfx.js';
import { nameOf } from '../bike/vehicles.js';
const sawaari = v => { const n = !v || v.own ? 'Apni bike' : nameOf(v.type) || 'Gaadi'; return n[0].toUpperCase() + n.slice(1); };
export function createPause(ui) {
  const { ctx } = ui, M = ctx.modules, P = ctx.player, big = createMenu('pause'); document.body.append(big.el); let layer = null, freed = 0, born = 0;
  const rupees = n => '₹' + Math.round(n ?? 0).toLocaleString('en-IN'), where = () => ui.areas?.at(P.pos.x, P.pos.z)?.name || 'Panipat', sheet = (a, b, ...c) => h('div', { class: 'sheet' }, h('h2', null, a), b && h('p', null, b), ...c);
  const now = () => { const job = M.jobs?.now, road = ui.road?.full; return sheet(where(), M.inside?.now?.name || road || 'Off the road', facts([['Paisa', rupees(M.money?.have)], M.money?.debt > 0 && ['Udhaar', rupees(M.money.debt)], ['Samay', ctx.clock.text()], ['Sawaari', P.mode === 'walk' ? 'Paidal' : sawaari(M.bike?.vehicle)], M.save?.sum && ['Ab tak', `${M.save.sum.km.toFixed(1)} km`], job && ['Kaam', job.title ?? job.what ?? job.kind ?? 'chal raha hai']])); };
  const out = fn => { api.close(); fn?.(); };
  const items = () => [
    { id: 'resume', label: 'Resume', pane: now, run: () => out() },
    { id: 'map', label: 'Map', pane: () => sheet('Naksha', 'Poora Panipat. Jagah chuno, raasta lag jaega.'), run: () => out(() => ui.map?.open()) },
    { id: 'phone', label: 'Phone', pane: () => sheet('Kaam dhandha', 'Sawaari, saamaan, race aur Panipat Darshan.'), run: () => out(() => M.phone?.toggle?.(true)) },
    { id: 'settings', label: 'Settings', dive: true, wide: true, pane: full => full ? ui.settings.mount(sheet('Settings', null)) : sheet('Settings', 'Tasveer, awaaz, gaadi, buttons: sab apne hisaab se.', ui.settings.short()), key: e => ui.settings.tabKey(e), left: () => ui.settings.unmount() },
    M.save?.on && { id: 'save', label: 'Save', pane: () => { const p = h('p', null, 'Khel apne aap bhi save hota hai.'); return h('div', { class: 'sheet' }, h('h2', null, 'Save karo'), p); }, run: async () => { const ok = await M.save.now(), p = big.pane.querySelector('p'); if (p) text(p, ok ? 'Save ho gaya: ' + where() : 'Abhi nahi ho paya. Ek pal ruk ke dobara.'); sfx.play(ok ? 'tab' : 'deny'); } },
    M.intro?.menu && { id: 'main', label: 'Main menu', pane: () => sheet('Main menu', 'Jagah badlo, kahani dekho, ya khel band karo.'), run: async () => { await M.save?.now?.(); out(() => M.intro.menu()); } },
  ];
  const api = {
    get on() { return !!layer; },
    open() { if (layer || ctx.cinema || !window.__ready) return; ui.hud?.endHint(); born = performance.now(); layer = ui.push({ el: big.el, close: () => { if (performance.now() - born < 250) return; /* some browsers send the Esc that freed the mouse as a key as well */ if (!big.back()) { sfx.play('shut'); api.close(); } }, key: e => big.key(e) }); ctx.hold = 1; M.tune?.pause?.(true); M.audio?.ac?.suspend?.().catch?.(() => {}); try { speechSynthesis?.pause(); } catch { /* none */ } big.head.replaceChildren(LOGO()); big.foot.replaceChildren(h('div', { class: 'keys2' }, hints([[['↑', '↓'], 'chuno'], ['Enter', 'theek hai'], ['Esc', 'wapas khel mein']]))); document.documentElement.classList.add('paused'); big.open(items(), 0); sfx.play('open'); },
    close() { if (!layer) return; ui.settings?.unmount?.(); big.close(); ui.pop(layer); layer = null; ctx.hold = 0; M.tune?.pause?.(false); freed = performance.now(); M.audio?.ac?.resume?.().catch?.(() => {}); try { speechSynthesis?.resume(); } catch { /* none */ } document.documentElement.classList.remove('paused'); },
    toggle() { layer ? api.close() : api.open(); },
  };
  // on foot the mouse is held by the game: the first Esc is taken by the browser to let it go, and only this event tells
  let held = false; document.addEventListener('pointerlockchange', () => { const h2 = !!document.pointerLockElement; if (held && !h2 && !ctx.uiFocus && !ui.layers.length && !ui.edit?.on && !ui.tape?.on && document.hasFocus() && !document.hidden && performance.now() - freed > 400) api.open(); held = h2; });
  return api;
}
