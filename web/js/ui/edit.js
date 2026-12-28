// Edit mode (key B): the owner lives here and knows what the open data does not. Click a building, a shop front, a lane, a lamp or a tree and correct it.
// Every change goes through ctx.edits (core/edits.js), shows at once in the city, is saved to web/data/edits.json and can be undone.
import { h, icon, clear, text, show, badge, coarse } from './dom.js';
import { createPicker, createInk, boxOf, onWall, wallLen, wallPoint, laneBox, LAMP_H } from './pick.js';
import { field, stepper, select, line, length, row, btn, download, readFile } from './forms.js';
import { buildingSize, shopSize, laneSize, wholeLane, metres, feet } from './sizes.js';
import { sizeLines } from './sizeview.js';
import { GROUPS, groupOf, roadInfo, kindLabel, dist } from './names.js';
import { KIND_NAME } from './map.js';
import { buildingKey, posKey, keyPos, edgeMid, cleanAll } from '../core/edits.js';
import { ownServer } from '../core/host.js';

export const floorHeight = f => f * 3.1 + 0.25; // same rule as the map data
const COLOURS = [['#f2efe6', 'White'], ['#efe2bd', 'Cream'], ['#f0d27a', 'Yellow'], ['#f0b98a', 'Peach'], ['#e8a3a0', 'Pink'], ['#c9573f', 'Brick red'], ['#a9764f', 'Brown'], ['#a8cfe2', 'Sky blue'], ['#5b8fb8', 'Blue'], ['#a9d3ae', 'Mint'], ['#6fa36c', 'Green'], ['#c5b3d9', 'Lilac'], ['#c4c3be', 'Cement'], ['#8b8c8c', 'Dark grey']];
const LAMPS = ['Highway light, one arm', 'Highway light, two arms', 'LED on electric pole', 'High mast', 'Park light'], TREES = { neem: 'Neem', peepal: 'Peepal', eucalyptus: 'Safeda', shisham: 'Shisham', ashoka: 'Ashoka', jamun: 'Jamun', palm: 'Palm', keekar: 'Keekar', shrub: 'Bush', bougainvillea: 'Bougainvillea' };
const TOOLS = [['building', 'p:building', 'Building'], ['shop', 'sign', 'Shop'], ['lane', 'lane', 'Lane'], ['light', 'p:lamp', 'Light'], ['tree', 'p:tree', 'Tree'], ['list', 'list', 'Changes']];
const kinds = Object.keys(GROUPS).map(g => [g, GROUPS[g][0]]).sort((a, b) => a[1].localeCompare(b[1]));

export function createEdit(ui) {
  const { ctx, root } = ui, B = ctx.data.buildings, E = ctx.data.roads.edges, X = ctx.edits, P = ctx.player, pick = ui.pick ??= createPicker(ui), ink = createInk(ui, pick), canvas = ctx.canvas;
  let on = false, tool = 'building', sel = null, hot = null, lampType = 2, treeKind = 'neem', treeH = 6, form = null; const mouse = { x: 0, y: 0, in: false, moved: false, t: 0 };
  const api = { get on() { return on; }, get tool() { return tool; }, get selection() { return sel; } };

  // ---- undo ---- one step = list of {kind, key, before, after}
  const log = []; let cur = 0, lastTag = '', lastT = 0;
  function change(list, tag = '') { // list: [[kind, key, record | null]..]
    const step = list.map(([kind, key, now]) => { const before = X.get(kind, key) ? structuredClone(X.get(kind, key)) : null; X.put(kind, key, now); return { kind, key, before, after: X.get(kind, key) ? structuredClone(X.get(kind, key)) : null }; }), t = performance.now();
    if (tag && tag === lastTag && t - lastT < 1500 && cur === log.length && cur) { const L = log[cur - 1]; for (const s of step) { const o = L.find(q => q.kind === s.kind && q.key === s.key); if (o) o.after = s.after; else L.push(s); } } else { log.length = cur; log.push(step); if (log.length > 200) log.shift(); cur = log.length; } lastTag = tag; lastT = t; state();
  }
  api.change = change; const merge = (kind, key, val, tag) => { const r = { ...(X.get(kind, key) || {}), ...val }; for (const k in r) if (r[k] === undefined || r[k] === null) delete r[k]; change([[kind, key, Object.keys(r).length ? r : null]], tag && kind + key + tag); };
  function step(back) { if (back ? !cur : cur >= log.length) return; const L = back ? log[--cur] : log[cur++]; for (const s of back ? [...L].reverse() : L) X.put(s.kind, s.key, back ? s.before : s.after); lastTag = ''; if (sel?.type === 'new') { /* the form of a new shop stays */ } else if (sel && !alive(sel)) sel = null; render(); state(); }
  const alive = s => s.type === 'sign' ? !!X.get('sign', s.key) : s.type === 'thing' ? !s.key || !!X.get(s.kind, s.key) : s.type === 'building' ? !X.get('building', buildingKey(B, s.b))?.hidden : true;

  // ---- panel ----
  const saved = h('p', { class: 'state', role: 'status' }), bUndo = h('button', { class: 'x', type: 'button', 'aria-label': 'Undo (Ctrl Z)', title: 'Undo (Ctrl Z)', onclick: () => step(true) }, icon('undo')), bRedo = h('button', { class: 'x', type: 'button', 'aria-label': 'Redo (Ctrl Y)', title: 'Redo (Ctrl Y)', onclick: () => step(false) }, icon('redo'));
  const tabs = TOOLS.map(([id, ic, label], i) => h('button', { type: 'button', role: 'tab', title: `${label} (${i + 1})`, onclick: () => use(id) }, icon(ic), h('span', null, label))), body = h('div', { class: 'body' });
  const panel = h('section', { class: 'editor plate', role: 'region', 'aria-label': 'Correct the city', hidden: true }, h('header', null, h('div', null, h('h2', null, 'Correct the city'), saved), bUndo, bRedo, h('button', { class: 'x', type: 'button', 'aria-label': 'Close (B)', title: 'Close (B)', onclick: () => api.toggle(false) }, icon('close'))), h('div', { class: 'tabs', role: 'tablist' }, tabs), body); root.append(panel);
  function state(ok) { const s = ok === false ? 'failed' : X.state, n = X.count; saved.classList.toggle('bad', s === 'failed'); text(saved, s === 'failed' ? ownServer ? 'NOT saved to the file. Kept in this browser, trying again.' : 'NOT saved: this browser keeps nothing.' : s === 'saved' ? n ? `${n} ${n === 1 ? 'change' : 'changes'}, ${ownServer ? 'all saved' : 'only for you, in this browser'}` : ownServer ? 'No changes yet' : 'Only you will see your changes, in this browser' : 'Saving'); bUndo.disabled = !cur; bRedo.disabled = cur >= log.length; }
  let told = false; ctx.events.on('edits-saved', ok => { if (on) state(ok); if (!ok && !told) { told = true; ui.toast(ownServer ? 'Your changes could not be saved to the file. They stay in this browser and are saved as soon as the app\'s server answers again.' : 'Your changes could not be kept: this browser does not let the game store anything.', { bad: true, icon: 'warn', ms: 9000 }); } if (ok && told) { told = false; ui.toast('All changes are saved again.', { icon: 'check' }); } });

  const use = id => { tool = id; sel = hot = null; ink.clear(); if (id === 'lane') { const i = P.edge >= 0 ? P.edge : ctx.ground.nearest(P.pos.x, P.pos.z, 14, P.pos.y)?.edge; if (i >= 0) sel = { type: 'lane', edge: i }; } render(); };
  const choose = s => { sel = s; hot = null; mouse.t = 0; ink.clear('hot', 'fill', 'spot'); render(); };
  const tip = (...t) => h('p', { class: 'tip' }, t);
  function render() {
    tabs.forEach((t, i) => t.setAttribute('aria-selected', String(TOOLS[i][0] === tool))); form = null; const tap = coarse() ? 'Tap' : 'Click';
    if (tool === 'list') return clear(body, changes()); if (tool === 'building') return clear(body, sel ? building(sel.b) : tip(`${tap} a building that looks wrong. You can change its floors, colour, kind and name, or hide it.`));
    if (tool === 'shop') return clear(body, sel ? sel.type === 'new' ? newShop(sel) : oldShop(sel) : [tip(`${tap} a wall where a shop is missing, or a shop that is wrong.`), btn('Add many shops from a list', () => shopList(), { icon: 'upload' })]);
    if (tool === 'lane') return clear(body, sel ? lane(sel.edge) : tip(`${tap} a lane, or stand on it and open this again.`));
    if (tool === 'light') return clear(body, sel ? light(sel) : [tip(`${tap} the ground to put a street light there. ${tap} a lamp to switch it off or remove it.`), field('New light', select(LAMPS.map((l, i) => [i, l]), lampType, v => { lampType = +v; }))]);
    if (tool === 'tree') return clear(body, sel ? tree(sel) : [tip(`${tap} the ground to plant a tree. ${tap} a tree to remove it.`), field('New tree', select(species().map(k => [k, TREES[k] || k]), treeKind, v => { treeKind = v; })), field('Height', stepper(treeH, 1, 25, v => { treeH = v; }, v => `${v} m`))]);
  }
  const species = () => Object.keys(ctx.data.nature?.meta?.species || { neem: 0 }), head = (ic, t, sub) => h('div', { class: 'who' }, typeof ic === 'string' ? h('span', { class: 'badge plain' }, icon(ic)) : ic, h('div', null, h('h3', null, t), sub && h('p', null, sub)));

  // ---- building ----
  function building(i) {
    const key = buildingKey(B, i), r = X.get('building', key) || {}, sizes = h('div'), size = () => clear(sizes, sizeLines.building(buildingSize(B, i))), set = (v, tag) => { merge('building', key, v, tag); size(); }; size();
    const tint = B.tint[i], hex = tint ? '#' + (tint & 0xffffff).toString(16).padStart(6, '0') : '', own = h('input', { type: 'color', 'aria-label': 'Other colour', value: hex || '#e0d8c8', oninput: () => paint(own.value) }), sw = [['', 'As it was'], ...COLOURS].map(([c, n]) => h('button', { type: 'button', class: 'dot' + (c ? '' : ' auto'), title: n, 'aria-label': n, 'aria-pressed': String(c === hex), style: { '--c': c || 'transparent' }, onclick: () => paint(c) }));
    const paint = c => { set({ tint: c ? 0x1000000 | parseInt(c.slice(1), 16) : X.original(i).tint ? 0 : null }, 'tint'); sw.forEach((b, k) => b.setAttribute('aria-pressed', String((k ? COLOURS[k - 1][0] : '') === c))); };
    const inside = ctx.data.placesByBuilding.get(i) || [];
    return [head(B.kind[i] ? 'p:building' : 'p:house', r.name || KIND_NAME[B.kind[i]] || 'Building', [ui.areas.at(...keyPos(key)).name, inside.length && `${inside.length} ${inside.length === 1 ? 'shop' : 'shops'}`].filter(Boolean).join(', ')), sizes,
      field('Floors', stepper(Math.max(1, B.floors[i]), 1, 30, v => set({ floors: v, h: floorHeight(v) }, 'floors'))), field('Kind', select(KIND_NAME.map((n, k) => [k, n]).filter(([k]) => k !== 15 || B.kind[i] === 15), B.kind[i], v => set({ kind: +v }))),
      h('div', { class: 'field' }, h('label', null, 'Colour'), h('div', { class: 'dots' }, sw, own)), field('Name', line(r.name, v => set({ name: v || null }), { placeholder: 'For example your house name' })),
      row(btn('Hide building', () => { const o = r; void o; merge('building', key, { hidden: true }); choose(null); ui.toast('Building hidden.', { action: ['Undo', () => step(true)] }); }, { icon: 'hide' }), X.get('building', key) && btn('Back to map data', () => { change([['building', key, null]]); render(); }, { icon: 'undo' }))];
  }

  // ---- shops ----
  /** Shops that already use a wall: [{t0, t1, floor, place | key}] */
  function onThisWall(b, e) { const L = []; for (const p of ctx.data.placesByBuilding.get(b) || []) if (p.e === e && !p.hidden) L.push({ t0: p.t0, t1: p.t1, floor: p.floor | 0, place: p, name: p.name }); for (const [k, r] of X.all('sign')) if (r.b === b && r.e === e) L.push({ t0: r.t0, t1: r.t1, floor: r.floor | 0, key: k, name: r.name }); return L; }
  const floorAt = (b, y) => Math.max(0, Math.min((B.floors[b] || 1) - 1, Math.floor((y - 0.25) / 3.1))), span = (b, e, t, w) => { const L = wallLen(B, b, e); w = Math.min(w, L); const m = Math.max(w / 2, Math.min(L - w / 2, t)); return [m - w / 2, m + w / 2]; };
  /** Free front around t: neighbours limit the width that is offered */
  function free(b, e, t, floor) { let lo = 0, hi = wallLen(B, b, e); for (const s of onThisWall(b, e)) { if (s.floor !== floor) continue; if (s.t1 <= t + 0.01) lo = Math.max(lo, s.t1); else if (s.t0 >= t - 0.01) hi = Math.min(hi, s.t0); } return [lo, hi]; }
  function shopAt(a) { const f = floorAt(a.b, a.y), L = onThisWall(a.b, a.e), s = L.find(q => a.t >= q.t0 && a.t <= q.t1 && q.floor === f) || (f ? null : L.find(q => a.t >= q.t0 && a.t <= q.t1)); return s ? { type: s.place ? 'place' : 'sign', place: s.place, key: s.key, b: a.b, e: a.e } : null; }
  function spotAt(a) { const floor = floorAt(a.b, a.y), [lo, hi] = free(a.b, a.e, a.t, floor), w = Math.min(3.5, Math.max(1, hi - lo)), m = Math.max(lo + w / 2, Math.min(hi - w / 2, a.t)); return { type: 'new', b: a.b, e: a.e, t: m, w, floor, room: hi - lo }; }
  const sizeFields = (wd, dp, set) => [field('Front width', length(wd, v => set({ wd: v }), { placeholder: 'not measured', max: 200 })), field('Depth', length(dp, v => set({ dp: v }), { placeholder: 'not measured', max: 200 }))];
  function newShop(s) {
    const L = wallLen(B, s.b, s.e), name = line('', () => {}, { placeholder: 'As on the board', enter: () => add() }), kind = select(kinds, 'shop', () => {}), wd = length(null, null, { placeholder: 'if you know it', max: 200, live: v => { s.w = v || Math.min(3.5, Math.max(1, s.room)); } }), dp = length(null, null, { placeholder: 'if you know it', max: 200 }), warn = h('p', { class: 'note', role: 'alert' });
    const add = () => {
      const n = name.value.trim(), w = wd.read(), d = dp.read(); if (!n) { text(warn, 'Write the name first.'); name.focus(); return; } if (w === undefined || d === undefined) { text(warn, 'A size could not be read. Write it like 4.5 or 15 ft.'); return; }
      const [t0, t1] = span(s.b, s.e, s.t, w || s.w), [x, z] = wallPoint(B, s.b, s.e, (t0 + t1) / 2); let key = posKey(x, z), q = 2; while (X.get('sign', key)) key = posKey(x, z) + '_' + q++; change([['sign', key, { name: n, grp: kind.value, x, z, b: s.b, e: s.e, t0, t1, floor: s.floor, ...(w && { wd: w }), ...(d && { dp: d }) }]]); choose({ type: 'sign', key, b: s.b, e: s.e }); ui.toast(`${n} added.`, { icon: 'check' });
    }; setTimeout(() => name.isConnected && !coarse() && name.focus({ preventScroll: true }), 30); form = s;
    return [head('sign', 'New shop', `${ui.areas.at(...wallPoint(B, s.b, s.e, s.t)).name}, wall ${metres(L)} long`), field('Name', name), field('Kind', kind), field('Front width', wd), field('Depth', dp), B.floors[s.b] > 1 && field('Floor', stepper(s.floor, 0, B.floors[s.b] - 1, v => { s.floor = v; }, v => v ? `Floor ${v}` : 'Ground')), warn, row(btn('Add shop', add, { main: true, icon: 'check' }), btn('Cancel', () => choose(null)))];
  }
  function oldShop(s) {
    const kind = s.type, id = kind === 'sign' ? s.key : s.place.id, now = () => kind === 'sign' ? X.get('sign', id) : s.place, r = now(); if (!r) return tip('This shop is gone.'); const sizes = h('div'), size = () => clear(sizes, sizeLines.shop(shopSize(B, { ...now(), dsrc: kind === 'sign' && (now().wd || now().dp) ? 'owner' : now().dsrc }), now().b >= 0 ? buildingSize(B, now().b) : null)); size();
    const set = v => { if (kind === 'sign' && v.wd) { const q = now(); if (q.b >= 0) { const [t0, t1] = span(q.b, q.e, (q.t0 + q.t1) / 2, v.wd); v = { ...v, t0, t1 }; } } merge(kind, id, v); size(); }, mine = kind === 'sign' ? r : X.get('place', id) || {};
    return [head(badge(r.grp || 'shop', groupOf(r.grp)[1]), r.name, kind === 'sign' ? 'Added by you' : `${kindLabel(r)}, from the open data`), sizes, field('Name', line(r.name, v => { if (v) { set({ name: v }); } })), field('Kind', select(kinds, r.grp || 'shop', v => { set({ grp: v }); render(); })), ...sizeFields(mine.wd, mine.dp, set),
      row(btn(kind === 'sign' ? 'Delete' : 'This shop is not there', () => { const n = r.name; if (kind === 'sign') change([['sign', id, null]]); else merge('place', id, { removed: true }); choose(null); ui.toast(`${n} removed.`, { action: ['Undo', () => step(true)] }); }, { icon: 'trash' }), kind === 'place' && X.get('place', id) && btn('Back to map data', () => { change([['place', id, null]]); render(); }, { icon: 'undo' }))];
  }
  async function shopList() { try { (await import('./shoplist.js')).openShopList(ui, api); } catch (e) { console.error('shop list:', e); ui.toast('The list could not be opened.', { bad: true }); } }

  // ---- lanes ----
  function lane(i) {
    const e = E[i], r = roadInfo(e), all = wholeLane(ctx.data.roads, i), sizes = h('div'), size = () => clear(sizes, sizeLines.lane(laneSize(ctx.data.roads, i))); size(); let whole = false; const keyOf = j => posKey(...edgeMid(E[j])), rec = X.get('road', keyOf(i)) || {};
    const set = (v, tag) => { change((whole ? all.edges : [i]).map(j => { const [x, z] = edgeMid(E[j]), o = { ...(X.get('road', posKey(x, z)) || {}), x, z, ...v }; for (const k in o) if (o[k] == null) delete o[k]; return ['road', posKey(x, z), o.w || o.gap || o.name ? o : null]; }), tag); size(); };
    return [head('lane', r.full, [r.full !== r.kind && r.kind, ui.areas.at(...edgeMid(e)).name].filter(Boolean).join(', ')), sizes, tip('Measure with a real tape and write it here.'), field('Road width', length(rec.w, v => set({ w: v }), { placeholder: 'edge to edge', min: 0.5, max: 60 }), 'Tar or bricks only, from edge to edge'), field('Wall to wall', length(rec.gap, v => set({ gap: v }), { placeholder: 'house to house', min: 0.5, max: 200 })), field('Name', line(rec.name, v => set({ name: v || null }), { placeholder: r.name || 'For example Gali No. 4' })),
      all.edges.length > 1 && h('label', { class: 'tick' }, h('input', { type: 'checkbox', onchange: ev => { whole = ev.target.checked; } }), h('span', null, `Use it for the whole lane: ${metres(all.len)}, ${all.edges.length} parts`)), X.get('road', keyOf(i)) && row(btn('Back to map data', () => { change((whole ? all.edges : [i]).map(j => ['road', keyOf(j), null])); render(); }, { icon: 'undo' }))];
  }

  // ---- lamps and trees ----
  const thingKey = s => s.key || posKey(s.x, s.z);
  function light(s) { const own = !!s.key, r = X.get('light', thingKey(s)) || {}, type = own ? r.type : ctx.data.lights.type[s.i]; return [head('p:lamp', LAMPS[type] || 'Electric pole', own ? 'Added by you' : ctx.data.lights.src?.[s.i] ? 'From the open data' : 'Placed by a rule, so it can be wrong'), own && field('Kind', select(LAMPS.map((l, i) => [i, l]), r.type ?? 2, v => merge('light', s.key, { type: +v }))), type !== 5 && h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: r.on === false ? null : true, onchange: ev => { const on2 = ev.target.checked; if (own) merge('light', s.key, { on: on2 }); else change([['light', thingKey(s), on2 ? null : { on: false }]]); } }), h('span', null, 'It gives light at night')), row(btn(own ? 'Delete' : 'There is no lamp here', () => { change([['light', thingKey(s), own ? null : { removed: true }]]); choose(null); ui.toast('Street light removed.', { action: ['Undo', () => step(true)] }); }, { icon: 'trash' }))]; }
  function tree(s) { const own = !!s.key, sp = species(), k = own ? X.get('tree', s.key)?.sp : ctx.data.nature.sp[s.i]; return [head('p:tree', TREES[sp[k]] || 'Tree', `${metres(s.h)} (${feet(s.h)}) high${own ? ', added by you' : ', kind is an estimate'}`), row(btn(own ? 'Delete' : 'Remove tree', () => { change([['tree', thingKey(s), own ? null : { removed: true }]]); choose(null); ui.toast('Tree removed.', { action: ['Undo', () => step(true)] }); }, { icon: 'trash' }))]; }
  function plant(a) { const key0 = posKey(a.x, a.z); let key = key0, q = 2; const kind = tool; while (X.get(kind, key)) key = key0 + '_' + q++; if (kind === 'light') { const n = ctx.ground.nearest(a.x, a.z, 30); change([['light', key, { x: a.x, z: a.z, type: lampType, dir: n ? Math.atan2(n.x - a.x, -(n.z - a.z)) : 0, on: true }]]); ui.toast('Street light added.', { action: ['Undo', () => step(true)] }); } else { const sp = ctx.data.nature?.meta?.species?.[treeKind] ?? 0; change([['tree', key, { x: a.x, z: a.z, h: treeH, sp }]]); ui.toast(`${TREES[treeKind] || 'Tree'} planted.`, { action: ['Undo', () => step(true)] }); } }

  // ---- own changes ----
  function describe(kind, key, r) {
    const p = kind === 'place' ? ctx.data.places.find(q => q.id === key) : null, at = p ? [p.x, p.z] : r.x !== undefined ? [r.x, r.z] : keyPos(key) || [0, 0], size = r.wd && r.dp ? `${metres(r.wd)} x ${metres(r.dp)}` : r.wd ? `${metres(r.wd)} wide` : '';
    const o = { building: () => ['p:building', r.name || (r.kind !== undefined ? KIND_NAME[r.kind] : 'Building'), r.hidden ? 'Hidden' : [r.floors && `${r.floors} ${r.floors > 1 ? 'floors' : 'floor'}`, r.tint && 'new colour', r.name && r.kind === undefined && 'named', r.kind !== undefined && r.name && KIND_NAME[r.kind]].filter(Boolean).join(', ') || 'Changed'], sign: () => ['p:' + (r.grp || 'shop'), r.name, ['New shop', size].filter(Boolean).join(', ')], place: () => ['p:' + (p?.grp || 'shop'), r.name || p?.orig?.name || p?.name || key, r.removed ? 'Shop removed' : ['Shop changed', size].filter(Boolean).join(', ')], light: () => ['p:lamp', 'Street light', r.removed ? 'Removed' : r.x === undefined ? r.on === false ? 'Gives no light' : 'Changed' : 'Added'], tree: () => ['p:tree', 'Tree', r.removed ? 'Removed' : 'Added'], road: () => ['lane', r.name || 'Lane', [r.w && `${metres(r.w)} wide`, r.gap && `${metres(r.gap)} wall to wall`, r.name && !r.w && !r.gap && 'named'].filter(Boolean).join(', ')] }[kind]();
    return { icon: o[0], title: o[1], sub: o[2], x: at[0], z: at[1] };
  }
  function changes() {
    const L = []; for (const kind of Object.keys(X.d)) for (const [key, r] of X.all(kind)) { const d = describe(kind, key, r); L.push({ kind, key, ...d, far: Math.hypot(d.x - P.pos.x, d.z - P.pos.z) }); } L.sort((a, b) => a.far - b.far);
    const files = row(L.length > 0 && btn('Save a copy', () => download(`panipat-changes-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(X.d, null, 1)), { icon: 'download', title: 'Download all your changes as a file' }), btn('Load a copy', () => readFile('.json,application/json', load), { icon: 'upload', title: 'Add the changes from such a file' }));
    if (!L.length) return [tip('Nothing changed yet. What you correct is listed here, and you can take back each change.'), files];
    return [h('ul', { class: 'mine' }, L.slice(0, 400).map(c => h('li', null, h('button', { type: 'button', class: 'spot', title: 'Go there', onclick: () => ui.jump(c.x, c.z, { label: c.title }) }, icon(c.icon), h('span', null, h('b', null, c.title), h('span', null, `${c.sub}, ${dist(c.far)}`))), h('button', { type: 'button', class: 'x', title: 'Take back this change', 'aria-label': `Take back: ${c.title}`, onclick: () => { change([[c.kind, c.key, null]]); render(); } }, icon('trash'))))), L.length > 400 && tip(`and ${L.length - 400} more, further away`), files];
  }
  function load(txt, name) {
    let j = null; try { j = JSON.parse(txt); } catch { /* said below */ } const { d, bad } = cleanAll(j || {}), L = []; for (const k in d) for (const [key, r] of Object.entries(d[k])) L.push([k, key, r]); if (!L.length) return ui.toast(`No changes found in ${name || 'this file'}.`, { icon: 'warn', bad: true });
    clear(body, tip(`${name}: ${L.length} ${L.length === 1 ? 'change' : 'changes'}${bad ? `, ${bad} could not be read` : ''}. They are added to yours. Where both changed the same thing, the file wins.`), row(btn('Add them', () => { api.many(L).then(() => { render(); ui.toast(`${L.length} changes added.`, { icon: 'check', action: ['Undo', () => step(true)] }); }); }, { main: true, icon: 'check' }), btn('Cancel', render)));
  }
  /** Many records as one undo step, a few per frame so the picture does not freeze */
  api.many = async list => { const tag = 'many' + performance.now(); for (let i = 0; i < list.length; i += 6) { change(list.slice(i, i + 6), tag); lastT = performance.now(); await new Promise(ok => setTimeout(ok, 12)); } lastTag = ''; };

  // ---- pointer ----
  let down = null; const here = e => e.target === canvas;
  addEventListener('pointermove', e => { if (!on) return; mouse.in = here(e) && e.pointerType !== 'touch'; mouse.x = e.clientX; mouse.y = e.clientY; mouse.moved = true; if (down) down.far += Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y); if (down) { down.x = e.clientX; down.y = e.clientY; } }, true);
  addEventListener('pointerdown', e => { if (!on || ui.tape?.on || !here(e) || e.button) return; document.activeElement?.blur?.(); down = { x: e.clientX, y: e.clientY, far: 0 }; }, true);
  addEventListener('pointerup', e => { if (!on || ui.tape?.on || !down) return; const d = down; down = null; if (!here(e) && e.target !== document.documentElement) return; ctx.uiFocus = true; setTimeout(ui.focus, 0); /* walking: a click must not catch the pointer */ if (d.far < 6) click(e.clientX, e.clientY); }, true);
  function click(x, y) {
    if (tool === 'list') return; if (tool === 'light' || tool === 'tree') { const t = pick.thing(tool, x, y, coarse() ? 26 : 14); if (t) return choose({ type: 'thing', kind: tool, ...t }); const a = pick.aim(x, y, 120); if (sel) return choose(null); if (a?.type === 'ground') plant(a); else ui.toast('Point at the ground.', { ms: 1800 }); return; }
    const a = pick.aim(x, y); if (tool === 'building') return choose(a?.b >= 0 ? { type: 'building', b: a.b } : null); if (tool === 'lane') { const i = a && !(a.b >= 0) ? pick.roadNear(a) : -1; return choose(i >= 0 ? { type: 'lane', edge: i } : null); } if (tool === 'shop') { if (a?.type !== 'wall') return choose(null); choose(shopAt(a) || spotAt(a)); }
  }
  api.toggle = v => {
    v ??= !on; if (v === on) return; if (v && ui.tape?.on) ui.tape.toggle(false); on = v; if (v && document.pointerLockElement) document.exitPointerLock?.(); panel.hidden = !v; if (v) { void panel.offsetWidth; ui.hud.endHint(); } show(panel, v); ui.root.classList.toggle('editing', v); canvas.classList.toggle('aim', v); if (v) ui.buttons.edit?.setAttribute('aria-pressed', 'true'); else ui.buttons.edit?.removeAttribute('aria-pressed'); if (v) { state(); render(); } else { document.activeElement?.blur?.(); sel = hot = null; ink.clear(); } ui.focus();
  };
  api.back = () => { if (!on || !sel) return false; choose(null); return true; }; api.use = use; api.choose = choose; api.undo = () => step(true);
  api.key = e => { const c = e.code, mod = e.ctrlKey || e.metaKey; if (mod && c === 'KeyZ') { step(!e.shiftKey); return true; } if (mod && c === 'KeyY') { step(false); return true; } if (mod || e.altKey) return false; const n = /^Digit([1-6])$/.exec(c); if (n) { use(TOOLS[n[1] - 1][0]); return true; } if ((c === 'Delete' || c === 'Backspace') && sel && sel.type !== 'new' && sel.type !== 'lane') { [...body.querySelectorAll('.btns button')][0]?.click(); return true; } return false; };

  // ---- per frame, only while editing ----
  const ring = (x, z, y = 0.06, r = 0.55) => Array.from({ length: 21 }, (_, i) => [x + Math.cos(i / 20 * 2 * Math.PI) * r, y, z + Math.sin(i / 20 * 2 * Math.PI) * r]); let mat = '';
  const front = (b, e, t0, t1, f) => { const y0 = f ? f * 3.1 + 0.3 : 0.06, top = Math.min(B.h[b] || 3, f * 3.1 + 3.2); return onWall(B, b, e, t0, t1, y0, top); }, closed = p => [...p, p[0]];
  function shape(s) { // -> [lines, faces]
    if (!s) return [[], []]; if (s.type === 'building') return [boxOf(B, s.b, ctx.camera.position), []]; if (s.type === 'lane') return [laneBox(E[s.edge]), []]; if (s.type === 'thing') return [[ring(s.x, s.z), [[s.x, 0, s.z], [s.x, s.h, s.z]]], []]; if (s.type === 'ground') return [[ring(s.x, s.z), [[s.x, 0, s.z], [s.x, tool === 'light' ? LAMP_H[lampType] : treeH, s.z]]], []];
    let q; if (s.type === 'new') { const [t0, t1] = span(s.b, s.e, s.t, s.w); q = front(s.b, s.e, t0, t1, s.floor); } else { const r = s.type === 'sign' ? X.get('sign', s.key) : s.place; if (!r || !(r.b >= 0) || !(r.e >= 0)) return [[], []]; q = front(r.b, r.e, r.t0, r.t1, r.floor | 0); } return [[closed(q)], [q]];
  }
  api.update = dt => {
    if (!on || ui.map?.on) return; mouse.t -= dt; const m = ctx.camera.matrixWorldInverse.elements, id = m[0].toFixed(4) + m[2].toFixed(4) + m[6].toFixed(4) + m[12].toFixed(2) + m[13].toFixed(2) + m[14].toFixed(2), moved = id !== mat; mat = id;
    if ((mouse.moved || moved) && mouse.t <= 0 && !down) { mouse.t = 0.045; mouse.moved = false; hot = null; if (mouse.in && !ui.tape?.on && tool !== 'list' && !(sel?.type === 'new')) { if (tool === 'light' || tool === 'tree') { const t = pick.thing(tool, mouse.x, mouse.y); if (t) hot = { type: 'thing', kind: tool, ...t }; else { const a = pick.aim(mouse.x, mouse.y, 120); if (a?.type === 'ground') hot = a; } } else { const a = pick.aim(mouse.x, mouse.y); if (tool === 'building') hot = a?.b >= 0 ? { type: 'building', b: a.b } : null; else if (tool === 'lane') { const i = a && !(a.b >= 0) ? pick.roadNear(a) : -1; hot = i >= 0 ? { type: 'lane', edge: i } : null; } else if (a?.type === 'wall') hot = shopAt(a) || spotAt(a); } } }
    const [hl, hf] = shape(hot), [sl, sf] = shape(sel); ink.line('hot', hl); ink.face('fill', [...hf, ...sf]); ink.line('sel', sl);
  };
  return api;
}
