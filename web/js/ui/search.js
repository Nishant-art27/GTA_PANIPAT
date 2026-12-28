// Search box (key /): shops, colonies, roads and the rider's own names. Enter shows the way, Shift + Enter goes there at once. With the big map open it shows the place on the map.
import { h, icon, key, badge, stone, clear, coarse } from './dom.js';
import { Index, marked } from './searchindex.js';
import { groupOf, kindLabel, roadInfo, tidy, dist } from './names.js';
import { marksOf } from './mapmarks.js';
import { keyPos, edgeMid } from '../core/edits.js';

export const AREA_KIND = { residential: 'Colony', neighbourhood: 'Colony', commercial: 'Market area', industrial: 'Industrial area', park: 'Park', village: 'Village', city: 'City', town: 'Town' };
/** kinds of places one looks for on the road, for the row "nearby" */
const NEARBY = ['fuel', 'food', 'medical', 'hospital', 'atm', 'bank', 'temple', 'gurudwara', 'mosque', 'hotel', 'kirana', 'sweet', 'auto', 'school', 'park', 'landmark', 'cinema', 'mall', 'bus', 'station'];
export function createSearch(ui) {
  const { ctx, root } = ui, P = ctx.player, E = ctx.data.roads.edges; let index = null, old = true, rows = [], at = 0, layer = null, raf = 0, near = '';
  function build() { for (const _ of making()) void _; }
  /** The list in bites of a few milliseconds: made at once it stopped the picture for three frames just after the start */
  let turn = 0; function* making() {
    const now = turn, L = []; for (const a of ui.areas.all) if (!a.minor) L.push({ kind: 'area', name: a.name, words: 'colony mohalla area ' + a.kind, area: '', x: a.x, z: a.z, rank: a.kind === 'park' ? 6 : 11, sub: AREA_KIND[a.kind] || 'Area', a });
    const roads = new Map(); E.forEach((e, i) => { for (const n of new Set([tidy(e.name), roadInfo(e).shield?.text])) { if (!n) continue; const r = roads.get(n); if (r) r.edges.push(i); else roads.set(n, { kind: 'road', name: n, words: 'road sadak', area: '', edges: [i], rank: 7 }); } });
    yield; for (const r of roads.values()) { const s = r.edges.map(i => E[i]).sort((a, b) => b.len - a.len)[0], i = roadInfo(s); r.shield = i.shield; r.cap = i.cap; r.sub = i.shield && i.shield.text !== r.name ? i.shield.text : i.kind; [r.x, r.z] = edgeMid(s); L.push(r); }
    const has = new Set(L.map(i => i.name)); for (const b of ctx.data.bazaars ?? []) { const l = b.at ?? b.lines?.[0], k = l ? 2 * (l.length >> 2) : 0; if (l && !has.has(b.name)) L.push({ kind: 'area', name: b.name, words: 'bazaar bazar market', area: '', x: l[k], z: l[k + 1], rank: 11, sub: 'Market area', a: { kind: 'commercial' } }); } // the owner's bazaars whose street has another name
    yield; let n = 0; for (const p of ctx.data.places) { if (++n % 400 === 0) yield; if (!p.hidden && (!p.est || p.orig) && p.name && Number.isFinite(p.x)) L.push({ kind: 'place', name: p.name, words: kindLabel(p) + ' ' + groupOf(p.grp)[3], area: ui.areas.at(p.x, p.z).name, x: p.x, z: p.z, rank: groupOf(p.grp)[2], place: p }); }
    for (const [k, r] of ctx.edits.all('sign')) if (r.name) L.push({ kind: 'place', name: r.name, words: kindLabel(r) + ' ' + groupOf(r.grp)[3], area: ui.areas.at(r.x, r.z).name, x: r.x, z: r.z, rank: 9, place: { ...r, grp: r.grp || 'shop', id: 'sign:' + k, own: true, dsrc: r.wd || r.dp ? 'owner' : undefined } });
    for (const [k, r] of ctx.edits.all('building')) if (r.name && !r.hidden) { const p = keyPos(k); if (p) L.push({ kind: 'spot', name: r.name, words: 'building makaan ghar', area: ui.areas.at(...p).name, x: p[0], z: p[1], rank: 11 }); }
    yield; const I = new Index(L, true); for (let i = 0; i < L.length; i++) { I.add(L[i], i); if (i % 150 === 149) yield; } index = I; old = now !== turn;
  }
  /** Quick picks: only what the data really has, with its own coordinates */
  function picks() {
    const L = index.items, area = (re, kind) => L.find(i => i.kind === 'area' && re.test(i.name) && (!kind || i.a.kind === kind)), place = re => L.filter(i => i.kind === 'place' && re.test(i.name)).sort((a, b) => (b.place.conf || 0) - (a.place.conf || 0))[0];
    let fly = null; const ups = E.map((e, i) => i).filter(i => E[i].elev && /NH\s*44/.test(E[i].ref || '') && !/_link/.test(E[i].cls)); if (ups.length) { const mz = ups.map(i => E[i].pts[2]).sort((a, b) => a - b)[ups.length >> 1], i = ups.sort((a, b) => Math.abs(E[a].pts[2] - mz) - Math.abs(E[b].pts[2] - mz))[0], [x, z] = edgeMid(E[i]), r = roadInfo(E[i]); fly = { kind: 'road', name: 'Elevated highway', sub: r.name || 'Flyover', shield: r.shield, cap: r.cap, x, z, up: true, edges: ups }; }
    const mine = marksOf(ctx, ui).filter(m => m.kind === 'mine' && Math.hypot(m.x - P.pos.x, m.z - P.pos.z) > 12).map(m => ({ kind: 'mine', name: m.name, sub: 'Stands in ' + ui.areas.at(m.x, m.z).name, x: m.x, z: m.z }));
    return [...mine, area(/^vikas nagar$/i), area(/national fertilizer|\bnfl\b/i, 'residential') || place(/\bNFL\b.*township/i), area(/mega mall/i) || place(/^mittal mega mall$/i), place(/^panipat railway station$/i) || place(/^panipat junction$/i), place(/^panipat.*bus stand/i) || area(/bus (stand|depot)/i), place(/^kabuli bagh mosque/i) || place(/^kabuli bagh/i), fly].filter(Boolean).map(item => ({ item, d: Math.hypot(item.x - P.pos.x, item.z - P.pos.z) }));
  }
  /** the closest places of one kind ('' = of every kind), as the crow flies */
  const nearby = g => index.items.filter(i => i.kind === 'place' && (g === '*' || i.place.grp === g)).map(item => ({ item, d: Math.hypot(item.x - P.pos.x, item.z - P.pos.z) })).sort((a, b) => a.d - b.d).slice(0, 40);
  const kinds = h('div', { class: 'kinds', role: 'group', 'aria-label': 'Places nearby' }); let offered = []; function chips() { const has = new Set(index.items.map(i => i.place?.grp)); offered = ['*', ...NEARBY.filter(g => has.has(g))]; clear(kinds, offered.map(g => h('button', { type: 'button', 'aria-pressed': String(near === g), onclick: () => { near = near === g ? '' : g; input.value = ''; list(); } }, icon(g === '*' ? 'locate' : 'p:' + g), g === '*' ? 'Close by' : groupOf(g)[0]))); }
  const input = h('input', { type: 'text', role: 'combobox', 'aria-label': 'Search', 'aria-expanded': 'true', 'aria-controls': 'found', 'aria-autocomplete': 'list', placeholder: 'Shop, road or colony', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'go', maxlength: 80, oninput: () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(list); } });
  const found = h('ul', { id: 'found', role: 'listbox', 'aria-label': 'Results' }), foot = h('p', { class: 'foot' }), box = h('section', { class: 'search plate', role: 'dialog', 'aria-label': 'Search', hidden: true }, h('div', { class: 'q' }, icon('search'), input, h('button', { class: 'x', type: 'button', 'aria-label': 'Close search', onclick: () => api.close() }, icon('close'))), kinds, found, foot);
  root.append(box); box.addEventListener('pointerdown', e => { if (e.target !== input) e.preventDefault(); }); // the box keeps the focus
  const back = h('div', { class: 'shade hit', hidden: true, onpointerdown: () => api.close() }); root.append(back);
  function list() {
    const q = input.value; if (q.trim()) near = ''; rows = q.trim() ? index.find(q, P.pos, 40) : near ? nearby(near) : picks(); at = 0; [...kinds.children].forEach((b, i) => b.setAttribute('aria-pressed', String(near === offered[i])));
    clear(found, rows.map(({ item: i, d }, n) => {
      const mark = i.shield ? stone(i.shield, i.cap) : i.kind === 'place' ? badge(i.place.grp || 'shop', groupOf(i.place.grp)[1]) : h('span', { class: 'badge plain' }, icon(i.kind === 'road' ? 'lane' : i.kind === 'spot' ? 'p:building' : i.kind === 'mine' ? 'park' : 'pin'));
      const sub = i.kind === 'place' ? [kindLabel(i.place), i.area].filter(Boolean).join(', ') : i.kind === 'spot' ? ['Building', i.area].join(', ') : i.sub;
      return h('li', { role: 'option', id: 'f' + n, 'aria-selected': String(n === 0), onclick: e => choose(n, !!e.target.closest('.jump')), onpointermove: () => { if (at !== n) move(n, false); } }, h('span', { class: 'mark' }, mark), h('span', { class: 'what' }, h('b', null, marked(i.name, q).map(([t, on]) => on ? h('mark', null, t) : t)), h('span', null, sub)), h('span', { class: 'far' }, dist(d)), h('button', { class: 'jump', type: 'button', tabindex: -1, 'aria-label': `Go to ${i.name} at once`, title: 'Go there at once' }, icon('jump')));
    }));
    if (!rows.length) found.append(h('li', { class: 'none' }, h('b', null, 'Not in the map data.'), h('span', null, 'Try fewer letters or a kind of shop, like "petrol" or "mithai". You can add your own shops with B.'))); found.scrollTop = 0; input.setAttribute('aria-activedescendant', rows.length ? 'f0' : '');
  }
  function move(n, scroll = true) { if (!rows.length) return; found.children[at]?.setAttribute('aria-selected', 'false'); at = (n + rows.length) % rows.length; const e = found.children[at]; e.setAttribute('aria-selected', 'true'); input.setAttribute('aria-activedescendant', 'f' + at); if (scroll) e.scrollIntoView({ block: 'nearest' }); }
  /** A road has many pieces: take the point of it that is closest to the rider */
  function target(i) { if (i.kind !== 'road' || !i.edges) return { x: i.x, z: i.z, name: i.name, up: false }; if (i.up) return { x: i.x, z: i.z, name: i.name, up: true, edge: i.edges[0] }; const set = new Set(i.edges), low = i.edges.some(k => !E[k].elev); let best = null; for (const r of [200, 1500, 9000, 30000]) if ((best = ctx.ground.nearest(P.pos.x, P.pos.z, r, null, (e, k) => set.has(k) && (!low || !e.elev)))) break; return best ? { x: best.x, z: best.z, name: i.name, up: !low, edge: best.edge } : { x: i.x, z: i.z, name: i.name, up: false }; }
  function choose(n, jump) {
    const r = rows[n]; if (!r) return; const i = r.item, o = target(i); api.close(); if (jump) { if (ui.map?.on) ui.map.close(); ui.jump(o.x, o.z, { label: o.name, up: o.up }); return; }
    if (ui.map?.on) return ui.map.show(i.place ? ui.map.ofPlace(i.place) : i.kind === 'road' ? { ...ui.map.ofRoad(o.edge ?? i.edges[0], o.x, o.z), name: i.name } : { x: i.x, z: i.z, name: i.name, kind: i.sub || 'Building', area: i.area, icon: i.kind === 'spot' ? 'p:building' : i.kind === 'mine' ? 'park' : 'pin' }); ui.gps?.to(o);
  }
  const keys = e => { const c = e.key; if (c === 'ArrowDown') { move(at + 1); return true; } if (c === 'ArrowUp') { move(at - 1); return true; } if (c === 'PageDown') { move(Math.min(rows.length - 1, at + 6)); return true; } if (c === 'PageUp') { move(Math.max(0, at - 6)); return true; } if (c === 'Enter') { choose(at, e.shiftKey); return true; } return false; };
  const api = {
    get on() { return !!layer; }, stale() { old = true; turn++; }, target,
    open() { if (layer) { input.focus(); return; } if (old || !index) build(); box.hidden = back.hidden = false; void box.offsetWidth; box.classList.add('on'); layer = ui.push({ el: box, close: () => api.close(), key: keys }); ui.hud.endHint(); ui.buttons.search?.setAttribute('aria-expanded', 'true'); input.value = near = ''; chips(); clear(foot, coarse() ? 'Tap a place for the way there, or the arrow to go there at once.' : ui.map?.on ? [key('Enter'), ' shows it on the map ', key('Shift', 'Enter'), ' goes there at once'] : [key('Enter'), ' shows the way ', key('Shift', 'Enter'), ' goes there at once']); list(); input.focus({ preventScroll: true }); },
    close() { if (!layer) return; ui.pop(layer); layer = null; input.blur(); box.classList.remove('on'); box.hidden = back.hidden = true; ui.buttons.search?.removeAttribute('aria-expanded'); ui.focus(); },
  };
  ctx.events.on('ready', () => setTimeout(() => { const later = window.requestIdleCallback || (f => setTimeout(f, 30)), G = making(), bite = d => { if (!old && index) return; do { if (G.next().done) return; } while ((d?.timeRemaining?.() ?? 0) > 5); later(bite); }; later(bite); }, 2500)); return api;
}
