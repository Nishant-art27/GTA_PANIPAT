// Both maps in one: the canvas sits in the map dial while riding and grows to the full window when the big map opens. Data comes from mapworker.js, drawing is mapgl.js, names are maplabels.js.
import { h, s as svg, icon, badge, stone, clear, calm, coarse, key, text } from './dom.js';
import { marksOf, createDialMarks, paintMark, SIGNAL } from './mapmarks.js';
import { createMapGL } from './mapgl.js';
import { createLabels } from './maplabels.js';
import { triangulate, srcTone } from './mapdata.js';
import { FAMILY, groupOf, kindLabel, roadInfo, dist, tidy, MAJOR } from './names.js';
import { laneSize, buildingSize, shopSize } from './sizes.js';
import { sizeLines } from './sizeview.js';
import { keyPos, buildingKey } from '../core/edits.js';

const INK = ['#23282c', '#e4e9ed'], SOFT = ['#50585d', '#aab4bd'], GREEN = ['#2d6b34', '#83c48c'], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => 1 - (1 - t) ** 3;
export const KIND_NAME = ['House', 'Shop with house above', 'Commercial building', 'Mall', 'Factory or godown', 'School or college', 'Hospital', 'Mandir', 'Masjid', 'Gurudwara', 'Office', 'Apartment tower', 'Hotel', 'Petrol pump', 'Shed', 'Building', 'Under construction'];

export function createMap(ui) {
  const { ctx } = ui, P = ctx.player, B = ctx.data.buildings, roads = ctx.data.roads, bounds = ctx.data.meta.bounds, canvas = h('canvas', { id: 'mapgl' }); let gl = null;
  try { gl = createMapGL(canvas); } catch (e) { console.error('map:', e); } const api = { on: false, get busy() { return !!anim; } }; if (!gl) { api.open = () => ui.toast('This browser cannot draw the map.', { icon: 'warn' }); api.toggle = api.open; return api; }
  const dial = ui.hud.map; dial.prepend(canvas);
  // ---- data ----
  let version = 0, names = [], pins = []; const wait = new Map(); let seq = 0; const graph = {}, dialMarks = createDialMarks(dial); const work = api.worker = new Worker(new URL('./mapworker.js', import.meta.url), { type: 'module' });
  work.onmessage = ({ data: m }) => { switch (m.type) { case 'roads': gl.setRoads(m); canvas.classList.add('on'); break; case 'names': names = m.list; labels.dirty = true; break; case 'buildings': gl.setBuildings(m); for (const [k, r] of ctx.edits.all('building')) if (r.hidden) for (const i of ctx.edits.indices(k)) gl.hideBuilding(i, true); break; case 'land': gl.setLand(m); break; case 'places': if (m.tag === pinTag) { pins.forEach((p, i) => { p.min = m.min[i]; }); gl.setPins(pins); labels.dirty = true; } break;
    case 'graph': graph[m.mode] = m.edges === roads.edges.length ? m.flag : null; if (!graph[m.mode]) console.warn('map: roads changed since the page was opened'); for (const f of graphWait[m.mode]?.splice(0) ?? []) f(graph[m.mode]); break; case 'route': wait.get(m.id)?.(m.route); wait.delete(m.id); break; case 'fail': console.error('map data:', m.what, m.why); break; } version++; };
  { const N = ctx.data.nature, { xy, start, h, kind, seed, src, hsrc, tiles } = B; work.postMessage({ type: 'city', houses: { xy, start, h, kind, seed, src, hsrc, tiles }, land: N && { lc: N.lc, meta: { landcover: N.meta.landcover, x0: N.meta.x0, z0: N.meta.z0, res: N.meta.res, w: N.meta.w, h: N.meta.h } } }); } // the page has them already
  work.onerror = e => console.error('map worker:', e.message); const graphWait = {};
  /** 1 = reachable, 2 = can leave, 4 = on foot only without another way, per road edge; null when the worker has other data than the page. mode: 'ride' | 'walk' */
  api.graph = (mode = 'ride') => mode in graph ? Promise.resolve(graph[mode]) : new Promise(ok => { if (!graphWait[mode]) { graphWait[mode] = []; if (mode !== 'ride') work.postMessage({ type: 'graph', mode }); } graphWait[mode].push(ok); });
  api.route = q => new Promise(ok => { const id = ++seq; wait.set(id, ok); work.postMessage({ type: 'route', id, ...q }); });
  { // parks as soft green areas
    const xy = [], ix = []; for (const a of ui.areas.polys) if (/park|garden|recreation|grass|cemetery|pitch/.test(a.kind)) { const s = xy.length / 2; xy.push(...(a.poly[0] === a.poly[a.poly.length - 2] && a.poly[1] === a.poly[a.poly.length - 1] ? a.poly.slice(0, -2) : a.poly)); triangulate(xy, s, xy.length / 2, ix, ix.length); } gl.setParks(new Float32Array(xy), new Uint32Array(ix)); }
  let pinTag = 0; const rank = p => groupOf(p.grp)[2] * 10 + Math.min(1, p.conf ?? 1) * 8 - (p.name.length > 40 ? 3 : 0);
  /** All shops and places: from the data (without the ones taken away) plus the boards the rider added */
  api.refreshPins = () => {
    pins = []; for (const p of ctx.data.places) if (!p.hidden && (!p.est || p.orig) && Number.isFinite(p.x) && p.name) pins.push({ x: p.x, z: p.z, grp: p.grp, fam: groupOf(p.grp)[1], rank: rank(p), name: p.name, min: 9, place: p });
    for (const [k, r] of ctx.edits.all('sign')) if (r.name) pins.push({ x: r.x, z: r.z, grp: r.grp || 'shop', fam: groupOf(r.grp)[1], rank: 60 + groupOf(r.grp)[2], name: r.name, min: 9, place: { ...r, grp: r.grp || 'shop', id: 'sign:' + k, own: true, dsrc: r.wd || r.dp ? 'owner' : undefined } });
    const xzr = new Float32Array(pins.length * 3); pins.forEach((p, i) => { xzr[3 * i] = p.x; xzr[3 * i + 1] = p.z; xzr[3 * i + 2] = p.rank; }); work.postMessage({ type: 'places', xzr, gap: 27, tag: ++pinTag }, [xzr.buffer]); api.pins = pins; ui.search?.stale?.();
  };
  let later = 0; ctx.events.on('edit', e => { if (e.kind === 'building') { const hid = !!e.now?.hidden; if (hid !== !!e.old?.hidden) for (const i of ctx.edits.indices(e.key)) gl.hideBuilding(i, hid); labels.dirty = true; version++; } if (e.kind === 'road' && e.edge >= 0) { work.postMessage({ type: 'width', edge: e.edge, w: roads.edges[e.edge].w }); } if (e.kind === 'sign' || e.kind === 'place') { clearTimeout(later); later = setTimeout(api.refreshPins, 250); } });

  // ---- big map: DOM ----
  const over = h('canvas', { class: 'names' }), hold = h('div', { class: 'sheet' }, over), card = h('section', { class: 'card plate', 'aria-live': 'polite' }), bar = h('i'), barText = h('span'), scale = h('div', { class: 'scale' }, bar, barText);
  const B1 = (ic, label, fn) => h('button', { type: 'button', 'aria-label': label, title: label, onclick: fn }, icon(ic));
  const legend = h('ul', { class: 'legend' }, ...[['nh', 'National highway'], ['sh', 'State highway'], ['city', 'City road']].map(([c, t]) => h('li', null, h('i', { class: c }), t)), h('li', null, h('i', { class: 'fly' }), 'Flyover'));
  // "what is mapped, what is estimated": the same map coloured by where each house and each road width comes from. Orange is always an estimate.
  let origin = false; const TONE = [['#4a86b8', 'Mapped outline'], ['#9dc3e0', 'Mapped block, houses divided by estimate'], ['#ee7a1f', 'Estimated house'], ['#8a63b0', 'Traced or modelled by hand']];
  const proof = h('ul', { class: 'legend plate', hidden: true, style: { padding: '.45rem .85rem', borderRadius: '.6rem', flexWrap: 'wrap', gap: '.3rem 1.1rem', maxWidth: 'calc(100vw - 15rem)' } }); const showProof = on => {
    origin = on; dirty = labels.dirty = true; if (on && !proof.childElementCount) { const n = B.start.length - 1, c = [0, 0, 0, 0]; for (let i = 0; i < n; i++) c[srcTone(B, i)]++; const pc = v => { const p = v / n * 100; return (p < 10 ? p.toFixed(1) : Math.round(p)) + '%'; }; clear(proof, ...TONE.map(([k, t], i) => h('li', null, h('i', { style: { background: k } }), `${t}, ${pc(c[i])}`)), h('li', null, h('i', { style: { background: '#f7c08f' } }), 'Road mapped, width estimated')); }
    legend.hidden = on; proof.hidden = !on; legend.style.display = on ? 'none' : ''; proof.style.display = on ? '' : 'none'; proofBtn.style.background = on ? 'var(--ink)' : ''; proofBtn.style.color = on ? 'var(--solid)' : ''; proofBtn.setAttribute('aria-pressed', String(on));
  }; proof.style.display = 'none'; const proofBtn = B1('layers', 'What is mapped, what is estimated', () => showProof(!origin)); proofBtn.setAttribute('aria-pressed', 'false'); api.origin = showProof;
  const find = h('button', { class: 'find plate', type: 'button', onclick: () => ui.search?.open() }, icon('search'), h('span', null, 'Search shops, roads and colonies'), key('/')), shut = h('button', { class: 'shut plate', type: 'button', onclick: () => api.close() }, icon('close'), h('span', null, 'Close map'), key('Esc'));
  const wayText = h('span'), wayBox = h('div', { class: 'wayrest plate', hidden: true }, icon('flag'), wayText, h('button', { class: 'x', type: 'button', 'aria-label': 'Stop showing the way (G)', title: 'Stop showing the way (G)', onclick: () => { ui.gps?.clear(true); pick(null); } }, icon('close')));
  const box = h('div', { class: 'bigmap', role: 'dialog', 'aria-label': 'Map of Panipat', hidden: true }, hold, h('div', { class: 'maptop' }, shut, find, wayBox), h('div', { class: 'zoom plate' }, B1('plus', 'Zoom in (+)', () => zoomBy(1.8)), B1('minus', 'Zoom out (-)', () => zoomBy(1 / 1.8)), B1('tape', 'Measuring tape (T)', () => ui.tape?.toggle()), B1('locate', 'Where am I (Home)', () => fly(P.pos.x, P.pos.z, Math.max(T.s, 0.7))), proofBtn), h('div', { class: 'mapfoot' }, scale, legend, proof), card);
  ui.root.prepend(box); const labels = createLabels(over);

  // ---- views ---- scale is css px per metre; the renderer gets device px
  let dpr = 1, W = 1, H = 1, dialW = 1; const V = { x: P.pos.x, z: P.pos.z, s: 0.6, rot: 0, oy: 0 }, T = { s: 0.6 }, vel = { x: 0, z: 0 }; let anchor = null, dirty = true, anim = null, flight = null, picked = null, saved = null;
  const measure = () => { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; dialW = dial.offsetWidth; dirty = true; if (api.on) ownBoxes(); mini.x = 1e9; }; const mini = { x: 1e9, z: 0, rot: 0, s: 0.7, t: 0, v: -1, n: -1 };
  const px = (x, z) => { const dx = x - V.x, dz = z - V.z, c = Math.cos(V.rot), q = Math.sin(V.rot); return [W / 2 + (dx * c + dz * q) * V.s, H / 2 + V.oy + (dz * c - dx * q) * V.s]; }, world = (x, y) => [V.x + (x - W / 2) / V.s, V.z + (y - H / 2) / V.s];
  const sMin = () => Math.min(W / (bounds[2] - bounds[0] + 1500), H / (bounds[3] - bounds[1] + 1500)) * 0.95, limit = () => { V.x = clamp(V.x, bounds[0] - 800, bounds[2] + 800); V.z = clamp(V.z, bounds[1] - 800, bounds[3] + 800); };
  const zoomBy = (k, x = W / 2, y = H / 2) => { flight = null; T.s = clamp(T.s * k, sMin(), 7); const [wx, wz] = world(x, y); anchor = { x, y, wx, wz }; dirty = true; };
  /** Glide to a point */
  function fly(x, z, s = V.s) { vel.x = vel.z = 0; anchor = null; s = clamp(s, sMin(), 7); if (calm()) { V.x = x; V.z = z; V.s = T.s = s; dirty = true; return; } flight = { x0: V.x, z0: V.z, s0: V.s, x, z, s, t: 0, d: clamp(0.35 + Math.hypot(x - V.x, z - V.z) * V.s / 2600, 0.35, 0.9) }; T.s = s; }
  const miniScale = () => dialW * 0.42 / (100 + 95 * clamp(Math.abs(P.speed) * 3.6 / 75, 0, 1));
  const circle = r => { const b = dial.getBoundingClientRect(); return `circle(${r}px at ${b.left + b.width / 2}px ${b.top + b.height / 2}px)`; };

  api.open = (o = {}) => {
    if (api.on) { if (o.x !== undefined) fly(o.x, o.z, o.s || Math.max(V.s, 1.2)); return; } measure(); api.on = true; ui.layers.length && ui.search?.close?.(); layer = ui.push({ el: box, close: api.close, key: keys }); ui.root.classList.add('mapping'); ui.buttons.map?.setAttribute('aria-pressed', 'true'); ui.hud.endHint();
    const m = miniScale(), R = ui.gps?.route, far = o.x === undefined && R ? fit(R.pts) : { x: o.x ?? P.pos.x, z: o.z ?? P.pos.z, s: o.s || clamp(saved?.s || 0.55, 0.25, 3) }; box.hidden = false; hold.prepend(canvas); labels.clear(); pick(null); legendFor(); const b = dial.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height * 0.62;
    const from = { x: P.pos.x, z: P.pos.z, s: m, rot: ((P.heading % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI, ox: cx - W / 2, oy: cy - H / 2 }; anim = { t: 0, d: calm() ? 0.01 : 0.42, from, to: { ...far, rot: 0, ox: 0, oy: 0 }, r0: b.width * 0.42, r1: Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 20, open: true }; V.ox = from.ox; box.style.clipPath = circle(anim.r0); if (o.pick) after(() => pick(o.pick));
  };
  let layer = null, todo = []; const after = f => { if (anim) todo.push(f); else f(); };
  api.close = () => {
    if (!api.on || (anim && !anim.open)) return; ui.pop(layer); unrender(); saved = { s: T.s }; labels.clear(); over.style.opacity = 0; pick(null); ui.buttons.map?.removeAttribute('aria-pressed'); ui.root.classList.remove('mapping'); const b = dial.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height * 0.62;
    anim = { t: 0, d: calm() ? 0.01 : 0.3, from: { x: V.x, z: V.z, s: V.s, rot: V.rot, ox: V.ox || 0, oy: V.oy }, to: { x: P.pos.x, z: P.pos.z, s: miniScale(), rot: ((P.heading % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI, ox: cx - W / 2, oy: cy - H / 2 }, r0: Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 20, r1: b.width * 0.42, open: false };
  };
  api.toggle = () => api.on ? api.close() : api.open();
  const fit = pts => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < pts.length; i += 3) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]); } return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, s: clamp(Math.min(W / (x1 - x0 + 1), H / (z1 - z0 + 1)) * 0.72, sMin(), 2.5) }; };
  // while the map covers the whole window the 3D view behind it is not painted: the map gets all of the graphics time
  let real = null; const nothing = () => {}; const norender = () => { if (!real) { real = ctx.render; ctx.render = nothing; } }, unrender = () => { if (real) { if (ctx.render === nothing) ctx.render = real; real = null; } };

  // ---- pointer, wheel, keys ----
  const touch = new Map(); let down = null, pinch = null; const at = e => [e.clientX, e.clientY];
  over.addEventListener('pointerdown', e => { if (anim) return; try { over.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } touch.set(e.pointerId, at(e)); flight = anchor = null; T.s = V.s; vel.x = vel.z = 0; if (touch.size === 1) down = { x: e.clientX, y: e.clientY, moved: 0, t: e.timeStamp }; else { down = null; const [a, b] = [...touch.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: V.s }; } });
  over.addEventListener('pointermove', e => {
    if (!touch.has(e.pointerId)) { hover(e); return; } const [x, y] = touch.get(e.pointerId); touch.set(e.pointerId, at(e));
    if (touch.size === 2 && pinch) { const [a, b] = [...touch.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, [wx, wz] = world(mx - (e.clientX - x) / 2, my - (e.clientY - y) / 2); V.s = T.s = clamp(pinch.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, sMin(), 7); V.x = wx - (mx - W / 2) / V.s; V.z = wz - (my - H / 2) / V.s; limit(); dirty = true; return; }
    const dx = e.clientX - x, dy = e.clientY - y; if (down) down.moved += Math.abs(dx) + Math.abs(dy); if (down && down.moved < 4) return; V.x -= dx / V.s; V.z -= dy / V.s; limit(); const dt = Math.max(4, e.timeStamp - (down?.last || e.timeStamp - 16)); if (down) down.last = e.timeStamp; vel.x = vel.x * 0.6 + -dx / dt * 400; vel.z = vel.z * 0.6 + -dy / dt * 400; dirty = true; over.classList.add('drag');
  });
  const lift = e => { if (!touch.delete(e.pointerId)) return; over.classList.remove('drag'); if (touch.size < 2) pinch = null; if (e.type === 'pointerup' && down && down.moved < 5) click(e.clientX, e.clientY); else if (down && e.timeStamp - (down.last || 0) > 60) vel.x = vel.z = 0; if (!touch.size) down = null; }; over.addEventListener('pointerup', lift); over.addEventListener('pointercancel', lift);
  over.addEventListener('wheel', e => { e.preventDefault(); if (!anim) zoomBy(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 24 : 1), -240, 240) * (e.ctrlKey ? 0.011 : 0.0032)), e.clientX, e.clientY); }, { passive: false }); over.addEventListener('dblclick', e => zoomBy(2.2, e.clientX, e.clientY));
  function keys(e, write) { if (write) return false; const step = 130 / V.s, c = e.code; if (c === 'KeyM') { api.close(); return true; } const mv = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[c]; if (mv && !e.metaKey && !e.ctrlKey) { const o = flight || V; fly((o.x ?? V.x) + mv[0] * step, (o.z ?? V.z) + mv[1] * step, T.s); return true; } if (e.key === '+' || e.key === '=') { zoomBy(1.6); return true; } if (e.key === '-') { zoomBy(1 / 1.6); return true; } if (e.key === 'Home') { fly(P.pos.x, P.pos.z, Math.max(T.s, 0.7)); return true; } if (c === 'Slash') { ui.search?.open(); return true; } if (c === 'KeyN') { ui.night(); return true; } if (c === 'KeyG') { ui.gps?.clear(true); return true; } if (c === 'KeyT') { ui.tape?.toggle(); return true; } return false; }

  // ---- what is under the finger ----
  const seen = p => !origin && V.s / p.min - 1 > 0.05; const pinAt = (x, y, r = 15) => { let best = null, bd = r; for (const p of pins) { if (!seen(p)) continue; const [sx, sy] = px(p.x, p.z), d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = p; } } return best; };
  let hot = 0; const hover = e => { if (e.timeStamp - hot < 40 || anim) return; hot = e.timeStamp; if (ui.tape?.on) { over.classList.add('over'); return ui.tape.mapMove(...world(e.clientX, e.clientY)); } over.classList.toggle('over', !!pinAt(e.clientX, e.clientY)); };
  const markAt = (x, y) => marksOf(ctx, ui).filter(m => m.kind === 'mine' || (m.kind === 'signal' && V.s > 0.1)).map(m => { const [a, b] = px(m.x, m.z); return [Math.hypot(a - x, b - y), m]; }).sort((a, b) => a[0] - b[0]).find(([d]) => d < (coarse() ? 26 : 17))?.[1];
  api.ofMark = m => ({ x: m.x, z: m.z, name: m.name, kind: m.kind === 'signal' ? SIGNAL[m.state] ?? 'Traffic signal' : 'Stands here', icon: m.kind === 'signal' ? 'signal' : 'park', area: ui.areas.at(m.x, m.z).name });
  function click(x, y) { if (ui.tape?.on) return ui.tape.mapClick(...world(x, y)); const mark = markAt(x, y); if (mark) return pick(api.ofMark(mark)); const p = pinAt(x, y, coarse() ? 24 : 15); if (p) return pick(api.ofPlace(p.place)); const [wx, wz] = world(x, y); pick(api.ofPoint(wx, wz, 16 / V.s)); }
  /** Things a card can show: {x, z, name, kind, grp, area, size: [[label, value, source]..], shield} */
  api.ofPlace = p => { const a = ui.areas.at(p.x, p.z).name; return { x: p.x, z: p.z, name: p.name, grp: p.grp || 'shop', kind: kindLabel(p), area: a, addr: p.addr, place: p, size: sizeLines.shop(shopSize(B, p), p.b >= 0 ? buildingSize(B, p.b) : null) }; };
  api.ofRoad = (i, x, z) => { const r = roadInfo(roads.edges[i]); return { x, z, name: r.full, kind: r.full === r.kind ? '' : r.kind, shield: r.shield, cap: r.cap, icon: 'lane', area: ui.areas.at(x, z).name, edge: i, up: !!roads.edges[i].elev, size: sizeLines.lane(laneSize(roads, i)) }; };
  api.ofPoint = (x, z, reach = 12) => {
    const b = ctx.collision.buildingAt(x, z), a = ui.areas.at(x, z).name, own = b >= 0 && ctx.edits.get('building', buildingKey(B, b))?.name; if (b >= 0 && !ctx.collision.disabled?.has(b) && V.s > 0.4) { const inside = pins.filter(p => p.place.b === b); if (inside.length === 1 && !own) return api.ofPlace(inside[0].place); return { x, z, name: own || (inside.length ? `Building with ${inside.length} shops` : KIND_NAME[B.kind[b]] || 'Building'), kind: own ? KIND_NAME[B.kind[b]] : inside.slice(0, 3).map(p => p.name).join(', '), icon: B.kind[b] ? 'p:building' : 'p:house', area: a, building: b, size: sizeLines.building(buildingSize(B, b)) }; }
    const n = ctx.ground.nearest(x, z, Math.max(14, reach)); if (n) return api.ofRoad(n.edge, n.x, n.z);
    return { x, z, name: a, kind: 'Open ground', icon: 'pin', area: '' };
  };
  const ll = o => { const O = ctx.data.meta.origin; return `${(O.lat - o.z / O.mLat).toFixed(5)}, ${(O.lon + o.x / O.mLon).toFixed(5)}`; };
  function pick(o) {
    picked = o; dirty = true; labels.dirty = true; card.classList.toggle('on', !!o); if (!o) return ownBoxes(); const d = Math.hypot(o.x - P.pos.x, o.z - P.pos.z), away = d < 25 ? 'You are here' : dist(d) + ' away';
    clear(card, h('header', null, o.shield ? stone(o.shield, o.cap) : o.grp ? badge(o.grp, groupOf(o.grp)[1]) : h('span', { class: 'badge plain' }, icon(o.icon || 'pin')), h('div', null, h('h2', null, o.name), h('p', null, [o.kind, o.area].filter(Boolean).filter((t, i, l) => l.indexOf(t) === i && t !== o.name).join(', '))), h('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: () => pick(null) }, icon('close'))),
      o.addr && h('p', { class: 'addr' }, o.addr), o.size, h('p', { class: 'away' }, away, ' ', h('button', { class: 'll', type: 'button', title: 'Copy this position', onclick: () => navigator.clipboard?.writeText(ll(o)).then(() => ui.toast('Position copied.', { icon: 'check', ms: 1800 }), () => {}) }, ll(o))), h('div', { class: 'acts' }, isGoal(o) ? h('button', { class: 'go', type: 'button', onclick: () => { ui.gps.clear(true); pick(null); } }, icon('close'), 'Stop the way') : h('button', { class: 'go', type: 'button', onclick: () => { api.close(); ui.gps?.to({ x: o.x, z: o.z, name: o.name, up: o.up }); } }, icon('straight'), 'Show the way'), h('button', { class: 'alt', type: 'button', onclick: () => { api.close(); ui.jump(o.x, o.z, { label: o.name, up: o.up }); } }, icon('jump'), 'Go there')));
    ownBoxes(); after(() => { const [sx, sy] = px(o.x, o.z), r = card.getBoundingClientRect(); if (sx < 40 || sy < 90 || sx > W - 60 || sy > H - 40 || (sx < r.right + 24 && sy > r.top - 30)) fly(o.x, o.z, Math.max(V.s, 1)); });
  }
  api.pick = pick; function isGoal(o) { const g = ui.gps?.goal; return !!g && Math.hypot(g.x - o.x, g.z - o.z) < 3; }

  // ---- names on the map ----
  function names2(v) {
    const L = [], S = v.s / dpr, m = 60 / S, x0 = V.x - W / 2 / S - m, x1 = V.x + W / 2 / S + m, z0 = V.z - H / 2 / S - m, z1 = V.z + H / 2 / S + m, seenIn = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
    for (const a of ui.areas.polys) { if (!seenIn(a.x, a.z) || a.minor) continue; const size = Math.sqrt(a.area) * S, park = a.kind === 'park'; if (size < (park ? 46 : 30) || size > 1700) continue; L.push({ id: 'a' + a.name + a.x, x: a.x, z: a.z, text: a.name, rank: 74 + Math.min(12, size / 40) - (park ? 26 : 0), size: park ? 12 : clamp(11.5 + size / 90, 12, 16), weight: park ? 500 : 700, stretch: 'semi-expanded', wrap: 104, rows: 3, color: park ? GREEN : INK }); }
    for (const a of ui.areas.points) { if (!seenIn(a.x, a.z)) continue; const city = /city|town/.test(a.kind); if (city ? S > 0.11 : S < 0.028 || S > 2.4) continue; L.push({ id: 'p' + a.name + a.x, x: a.x, z: a.z, text: a.name, rank: city ? 99 : 70, size: city ? 21 : 13, weight: 700, stretch: 'semi-expanded', color: city ? INK : SOFT }); }
    for (const n of names) { if (!seenIn(n.x, n.z)) continue; const big = n.cap === 1 || n.cap === 2; if (n.num && S > 0.035) L.push({ id: 's' + n.num + n.x + n.z, group: 's' + n.num, apart: 230, x: n.x, z: n.z, stone: { code: n.code, num: n.num, cap: n.cap }, rank: 88 }); if (n.name && S > (big ? 0.2 : 0.42)) L.push({ id: 'r' + n.name + n.x + n.z, group: 'r' + n.name, apart: 330, x: n.x, z: n.z, a: n.a, text: n.name, rank: big ? 80 : 68 + n.c, size: 12, weight: 600, color: INK }); }
    if (S > 0.3 && !origin) for (const p of pins) { if (p.min * 1.32 > S || !seenIn(p.x, p.z)) continue; L.push({ id: 'n' + (p.place.id ?? p.name) + p.x, x: p.x, z: p.z, dy: 9 + 2 * clamp(S, 0, 1.6), under: true, text: p.name, rank: 20 + p.rank * 0.5, size: 12, weight: 600, stretch: 'semi-condensed', wrap: 112, color: FAMILY[p.fam] }); }
    if (S > 0.4) for (const [k, r] of ctx.edits.all('building')) { if (!r.name || r.hidden) continue; const p = keyPos(k); if (p && seenIn(p[0], p[1])) L.push({ id: 'e' + k, x: p[0], z: p[1], text: r.name, rank: 90, size: 13, weight: 700, wrap: 120, color: INK }); }
    return L;
  }
  let own = []; const ownBoxes = () => { own = [...box.querySelectorAll('.maptop>button,.wayrest,.zoom,.mapfoot,.card.on'), ui.hud.tools, ui.hud.daynight].map(e => e.getBoundingClientRect()).filter(q => q.width).map(q => [q.left - 4, q.top - 4, q.right + 4, q.bottom + 4]); }, iconBoxes = () => { const out = [...own], r = 9; for (const p of pins) { if (!seen(p)) continue; const [x, y] = px(p.x, p.z); if (x > -20 && y > -20 && x < W + 20 && y < H + 20) out.push([x - r, y - r, x + r, y + r]); if (out.length > 900) break; } return out; };
  function marks(c) { // me, destination, chosen point
    c.setTransform(dpr, 0, 0, dpr, 0, 0); const k = clamp(H / 720, 1, 1.7), drop = (x, z, col, filled) => { const [sx, sy] = px(x, z); c.save(); c.translate(sx, sy); c.scale(k, k); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-9, -11, -11, -15, -11, -20); c.arc(0, -20, 11, Math.PI, 0); c.bezierCurveTo(11, -15, 9, -11, 0, 0); c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = 2; c.fill(); c.stroke(); c.beginPath(); c.arc(0, -20, 4, 0, 7); c.fillStyle = '#fff'; c.fill(); c.restore(); };
    const night = ctx.night > 0.5; for (const m of marksOf(ctx, ui)) if (m.kind !== 'goal' && (m.kind !== 'signal' || V.s > 0.1)) paintMark(c, m, px(m.x, m.z), k * (m.kind === 'mine' ? 1 : clamp(0.6 + V.s * 0.5, 0.6, 1)), night);
    const [x, y] = px(P.pos.x, P.pos.z), a = P.heading - V.rot, d = ui.gps?.goal; c.save(); c.translate(x, y); c.scale(k, k); c.beginPath(); c.arc(0, 0, 15, 0, 7); c.fillStyle = 'rgba(0,0,0,.16)'; c.fill(); c.rotate(a); c.beginPath(); c.moveTo(0, -12); c.lineTo(8.5, 9); c.lineTo(0, 4.6); c.lineTo(-8.5, 9); c.closePath(); c.fillStyle = '#000'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); c.fill(); c.restore(); const M = ui.tape?.line; if (M) { const [ax, ay] = px(M.a.x, M.a.z), [bx, by] = M.b ? px(M.b.x, M.b.z) : [ax, ay]; for (const [w, col] of [[7, '#000'], [3.4, '#fff']]) { c.strokeStyle = c.fillStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); for (const [qx, qy] of [[ax, ay], [bx, by]]) { c.beginPath(); c.arc(qx, qy, w * 0.9 + 1.5, 0, 7); c.fill(); } } if (M.text && Math.hypot(bx - ax, by - ay) > 8) { c.font = `700 ${15 * k}px Anek, sans-serif`; c.textAlign = 'center'; const w = c.measureText(M.text).width + 16 * k, mx = (ax + bx) / 2, my = (ay + by) / 2 - 20 * k; c.fillStyle = '#000'; c.beginPath(); c.roundRect(mx - w / 2, my - 12 * k, w, 24 * k, 5 * k); c.fill(); c.fillStyle = '#fff'; c.fillText(M.text, mx, my + 5.4 * k); } }
    if (d) drop(d.x, d.z, '#df0f78'); if (picked && !(d && Math.hypot(d.x - picked.x, d.z - picked.z) < 3)) drop(picked.x, picked.z, '#000');
  }
  const legendFor = () => { const n = [50, 100, 200, 500, 1000, 2000, 5000].find(v => v * V.s > 62) || 5000; bar.style.width = n * V.s + 'px'; barText.textContent = n < 1000 ? n + ' m' : n / 1000 + ' km'; };

  // ---- frames ----
  let shown = '', half = 0;
  api.update = dt => {
    if (!dialW || dialW < 2) measure(); const night = ctx.night;
    if (!api.on) { // the dial: about 30 pictures a second, none while standing still
      half += dt; if (half < 0.03 || !gl.ready()) return; const want = miniScale(); mini.s += (want - mini.s) * (1 - Math.exp(-half * 1.6)); half = 0; dialMarks.update(marksOf(ctx, ui), { x: P.pos.x, z: P.pos.z, rot: P.heading, k: mini.s / dialW * 100 }); const moved = Math.hypot(P.pos.x - mini.x, P.pos.z - mini.z) * mini.s * dpr > 0.35 || Math.abs(P.heading - mini.rot) > 0.0035 || Math.abs(mini.s / (mini.sd || 1) - 1) > 0.004 || version !== mini.v || Math.abs(night - mini.n) > 0.01; if (!moved) return;
      mini.x = P.pos.x; mini.z = P.pos.z; mini.rot = P.heading; mini.v = version; mini.n = night; mini.sd = mini.s; const w = Math.round(dialW * 0.84 * dpr); gl.draw({ x: mini.x, z: mini.z, s: mini.s * dpr, rot: mini.rot, w, h: w, oy: dialW * 0.12 * dpr }, { night, dpr, mini: true }); return;
    }
    if (anim) {
      anim.t += Math.min(dt, 0.034); const q = Math.min(1, anim.t / anim.d), e = ease(q), f = anim.from, t = anim.to; V.s = f.s * (t.s / f.s) ** e; V.x = f.x + (t.x - f.x) * e; V.z = f.z + (t.z - f.z) * e; V.rot = f.rot + (t.rot - f.rot) * e; V.oy = f.oy + (t.oy - f.oy) * e; V.ox = f.ox + (t.ox - f.ox) * e; box.style.clipPath = q < 1 ? circle(anim.r0 + (anim.r1 - anim.r0) * (anim.open ? e * e : e)) : 'none'; dirty = true;
      if (q >= 1) { const open = anim.open; anim = null; V.rot = V.ox = V.oy = 0; T.s = V.s; if (open) { norender(); ownBoxes(); over.style.opacity = 1; labels.dirty = true; for (const f2 of todo.splice(0)) f2(); } else { api.on = false; box.hidden = true; box.style.clipPath = ''; dial.prepend(canvas); measure(); todo = []; half = 1; return api.update(0.04); } }
    } else {
      if (flight) { flight.t += dt; const q = Math.min(1, flight.t / flight.d), e = q < 0.5 ? 2 * q * q : 1 - (2 - 2 * q) ** 2 / 2; V.x = flight.x0 + (flight.x - flight.x0) * e; V.z = flight.z0 + (flight.z - flight.z0) * e; V.s = flight.s0 * (flight.s / flight.s0) ** e; if (q >= 1) flight = null; dirty = true; }
      else { if (Math.abs(T.s / V.s - 1) > 0.0015) { V.s *= (T.s / V.s) ** (1 - Math.exp(-dt * 15)); if (anchor) { V.x = anchor.wx - (anchor.x - W / 2) / V.s; V.z = anchor.wz - (anchor.y - H / 2) / V.s; } limit(); dirty = true; } else if (anchor) { V.s = T.s; anchor = null; dirty = true; } if (!touch.size && Math.hypot(vel.x, vel.z) > 6) { V.x += vel.x * dt * 2.2 / V.s; V.z += vel.z * dt * 2.2 / V.s; const f = Math.exp(-dt * 5.5); vel.x *= f; vel.z *= f; limit(); dirty = true; } }
    }
    const rest = ui.gps?.rest ?? ''; if (wayBox.hidden !== !rest) { wayBox.hidden = !rest; ownBoxes(); dirty = labels.dirty = true; } if (rest) text(wayText, rest);
    const me = `${P.pos.x.toFixed(1)}|${P.pos.z.toFixed(1)}|${P.heading.toFixed(2)}|${version}|${night.toFixed(2)}`; if (me !== shown) { shown = me; dirty = true; } if (!dirty && !labels.dirty) return; dirty = false;
    const view = { x: V.x, z: V.z, s: V.s * dpr, rot: V.rot, w: Math.round(W * dpr), h: Math.round(H * dpr), ox: (V.ox || 0) * dpr, oy: V.oy * dpr }; gl.draw(view, { night, dpr, src: origin, noPins: origin }); if (!anim) { if (labels.draw(view, { dt, dpr, night: night > 0.5, px, calm: calm() }, names2, iconBoxes())) dirty = true; marks(labels.c); legendFor(); }
  };
  api.taping = v => { if (v) pick(null); dirty = true; };
  api.changed = () => { version++; }; api.setRoute = pts => { gl.setRoute(pts); version++; }; api.show = o => { if (api.on) { fly(o.x, o.z, Math.max(V.s, 1.4)); pick(o); } else api.open({ x: o.x, z: o.z, s: 1.4, pick: o }); };
  addEventListener('resize', measure); ctx.events.on('resize', measure); requestAnimationFrame(measure); api.refreshPins(); document.fonts?.ready.then(() => labels.forget()); void svg;
  return api;
}
