// Root of the interface. Owns the keys N M / B T G P O K and Esc (closes what is open, otherwise the pause menu, ui/pause.js), the stack of open panels (ctx.uiFocus) and the jump to another place.
// Each part lives in its own file and is started on its own, so one broken panel never takes the dials away.
//   ctx.modules.ui: toast(text, {icon, bad, ms, action:[label, fn]})   jump(x, z, {label, up})   go(x, z, label) = GPS route   route = current route or null
import { h, typing, coarse } from './dom.js';
import { Areas } from './names.js';
import { store } from './store.js';
import { createHud } from './hud.js';
import { sfx } from './sfx.js';

const RIDEABLE = e => !/^(footway|path|steps|pedestrian|cycleway|construction|proposed)$/.test(e.cls);

export async function create(ctx) {
  const root = document.getElementById('hud'), html = document.documentElement; root.textContent = '';
  const ui = { ctx, root, store, layers: [], areas: new Areas(ctx.data.areas), buttons: {}, area: null, road: null };
  if (ctx.settings.volume === undefined) store.apply(ctx); // boot.js normally did this already
  const lights = on => { if (on) html.dataset.night = ''; else delete html.dataset.night; }; lights(ctx.nightTarget > 0.5); ctx.events.on('night', lights); sfx.init(ctx); sfx.listen(root);

  // --- panels: the newest one gets the keys first; while one is open the bike does not listen ---
  /** layer {el?, close(), key?(e) -> true when used, blocks (default true)} */
  ui.push = layer => { if (!ui.layers.includes(layer)) ui.layers.push(layer); ui.focus(); return layer; };
  ui.pop = layer => { const i = ui.layers.indexOf(layer); if (i >= 0) ui.layers.splice(i, 1); ui.focus(); };
  ui.focus = () => { ctx.uiFocus = ui.layers.some(l => l.blocks !== false) || typing(document.activeElement); };
  addEventListener('focusin', ui.focus); addEventListener('focusout', () => queueMicrotask(ui.focus));
  // a button pressed with the mouse must not keep the focus, or Space (brake) would press it again
  root.addEventListener('click', e => { const b = e.target.closest?.('button'); if (b && e.detail > 0) b.blur(); });

  const GLOBAL = { KeyN: () => ui.night(), KeyM: () => ui.map?.toggle(), KeyB: () => ui.edit?.toggle(), KeyT: () => ui.tape?.toggle(), KeyG: () => ui.gps?.clear(true), KeyP: () => ui.photo?.toggle(), KeyO: () => ui.settings?.toggle(), KeyJ: () => ctx.modules.phone?.toggle?.(), KeyK: () => ctx.modules.save?.now?.(), Slash: () => ui.search?.open() };
  addEventListener('keydown', e => {
    const use = () => { e.preventDefault(); e.stopImmediatePropagation(); }, write = typing(e), top = ui.layers[ui.layers.length - 1];
    if (e.isComposing) return;
    if (e.key === 'Escape') { if (top && ui.tape?.on && top.el?.classList.contains('bigmap') && ui.tape.back()) use(); else if (top) { use(); top.close(); } else if (write) { use(); document.activeElement.blur(); } else if (ui.photo?.on) { use(); ui.photo.toggle(); } else { const m = [ui.tape, ui.edit].find(q => q?.on); if (m) { use(); if (!m.back()) m.toggle(false); } else if (window.__ready && ui.pause) { use(); ui.pause.open(); } } return; }
    for (let i = ui.layers.length - 1; i >= 0; i--) { if (ui.layers[i].key?.(e, write) === true) return use(); if (ui.layers[i].blocks !== false) break; }
    if (!write && ui.edit?.on && !ui.layers.length && ui.edit.key?.(e) === true) return use();
    if (write || e.ctrlKey || e.metaKey || e.altKey || !document.getElementById('boot')?.classList.contains('done') && !window.__ready) return;
    const fn = GLOBAL[e.code] ?? (e.key === '/' ? GLOBAL.Slash : null); if (fn) { use(); if (!e.repeat) fn(); }
  }, true);
  // letters typed into a box stay in the box
  for (const t of ['keydown', 'keypress']) root.addEventListener(t, e => { if (typing(e)) e.stopPropagation(); });

  // --- day and night: the one switch the owner asked for by name ---
  ui.night = () => { ctx.toggleNight(); const on = ctx.nightTarget > 0.5; if (on && !ui.told && !coarse()) { ui.told = true; ui.toast('Use dipper at night. L is the headlight.', { ms: 3200 }); } };

  // --- jump to another place: a short veil hides the streets while they are being built ---
  const veilName = h('b'), veilSub = h('span'), veil = h('div', { class: 'veil', 'aria-hidden': 'true' }, veilName, veilSub); root.append(veil);
  /** Nearest rideable point {x, y, z, heading, edge}; stands on the left half of the road with the target on the left hand side when possible */
  ui.roadAt = (x, z, up = false) => {
    const near = (r, f) => ctx.ground.nearest(x, z, r, null, f), n = (up ? near(400, e => e.elev) : near(160, e => RIDEABLE(e) && !e.elev && e.cls !== 'track')) || near(700, e => RIDEABLE(e) && !e.elev) || near(2500, RIDEABLE); if (!n) return null;
    const e = ctx.data.roads.edges[n.edge]; let dx = n.dx, dz = n.dz; if (!e.oneway && (x - n.x) * -dz + (z - n.z) * dx > 0) { dx = -dx; dz = -dz; } // right of (dx,dz) is (-dz,dx)
    const off = Math.max(0, e.oneway ? 0 : Math.min(e.w / 4, e.w / 2 - 0.9)); return { x: n.x + dz * off, z: n.z - dx * off, y: n.y, heading: Math.atan2(dx, -dz), edge: n.edge, d: n.d };
  };
  let jumping = 0;
  ui.jump = async (x, z, o = {}) => {
    const r = ui.roadAt(x, z, o.up); if (!r) { ui.toast('No road near that point.', { icon: 'warn' }); return false; }
    const far = Math.hypot(r.x - ctx.player.pos.x, r.z - ctx.player.pos.z) > 260, me = ++jumping, wait = ms => new Promise(ok => setTimeout(ok, ms));
    if (far) { veilName.textContent = o.label || ui.areas.at(r.x, r.z).name; veilSub.textContent = o.label ? ui.areas.at(r.x, r.z).name : ''; if (veilSub.textContent === veilName.textContent) veilSub.textContent = ''; veil.classList.add('on'); await wait(200); }
    ctx.teleport(r.x, r.z, o.heading ?? r.heading, r.y); ui.hud?.refresh(); ui.gps?.moved?.();
    if (far) { await wait(450); const t0 = performance.now(); while (me === jumping && !ctx.chunks.idle && performance.now() - t0 < 5000) await wait(80); if (me === jumping) veil.classList.remove('on'); }
    return true;
  };

  // --- the parts ---
  ui.hud = createHud(ui); ui.toast = ui.hud.toast; ctx.events.on('toast', t => { const o = typeof t === 'object' && t ? t : { text: t }; if (o.text) ui.toast(o.text, o); });
  const parts = [];
  for (const [name, file, make] of [['map', './map.js', 'createMap'], ['gps', './gps.js', 'createGps'], ['search', './search.js', 'createSearch'], ['edit', './edit.js', 'createEdit'], ['tape', './measure.js', 'createTape'], ['settings', './settings.js', 'createSettings'], ['photo', './photo.js', 'createPhoto'], ['pause', './pause.js', 'createPause']]) {
    try { const p = ui[name] = (await import(file))[make](ui); if (p?.update) parts.push([name, p]); } catch (e) { console.error(`ui ${name}:`, e); }
  }
  ctx.events.on('ready', () => { root.classList.add('on'); root.classList.toggle('touch', coarse()); if (!store.flag('seen2')) { store.flag('seen2', '1'); /* 2: the keys changed on 24 Dec, shown once more */ setTimeout(() => ui.hud.firstHint(), 900); } });
  if (window.__ready) root.classList.add('on');
  const run = (name, p, dt) => { try { p.update(dt); } catch (e) { if (!p.said) { p.said = true; console.error(`ui ${name}:`, e); } } };
  return Object.assign(ui, { update(dt) { ui.hud.update(dt); for (const [n, p] of parts) run(n, p, dt); }, go: (x, z, label) => ui.gps?.to({ x, z, name: label }) });
}
