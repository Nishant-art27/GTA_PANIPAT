// Measuring tape (key T). Point at a lane, a shop or a building and read its size; click two points and read the distance. Works in the 3D view and on the big map.
// Every number says where it comes from: naapa hua (aapne) / satellite se naapa / building data se / andaaza.
import { h, icon, clear, text, show, coarse } from './dom.js';
import { createPicker, createInk, boxOf, onWall, laneBox, facing } from './pick.js';
import { metres, feet, laneSize, buildingSize, shopSize } from './sizes.js';
import { sizeLines, sourceTag } from './sizeview.js';
import { roadInfo, groupOf, kindLabel } from './names.js';
import { KIND_NAME } from './map.js';
import { buildingKey } from '../core/edits.js';

export function createTape(ui) {
  const { ctx, root } = ui, B = ctx.data.buildings, R = ctx.data.roads, X = ctx.edits, canvas = ctx.canvas, pick = ui.pick ??= createPicker(ui), ink = createInk(ui, pick); ink.root.classList.add('tapeink');
  let on = false, A = null, Z = null, cur = null, about = null, aboutId = '', idle = 0; const mouse = { x: 0, y: 0, in: false, new: false, t: 0 };
  const big = h('b'), small = h('span'), src = h('div'), note = h('p', { class: 'note' }), result = h('div', { class: 'result', role: 'status' }, h('p', null, big, small), src, note), what = h('div', { class: 'what' }), tip = h('p', { class: 'tip' });
  const panel = h('section', { class: 'tape plate', role: 'region', 'aria-label': 'Measuring tape', hidden: true }, h('header', null, h('h2', null, 'Measuring tape'), h('button', { class: 'x', type: 'button', 'aria-label': 'Close (T)', title: 'Close (T)', onclick: () => api.toggle(false) }, icon('close'))), result, tip, what); root.append(panel);
  const tags = [0, 1, 2].map(() => h('span', { class: 'tag' })); ink.root.after(...tags); const tag = (i, p, t, lift = 50) => { const e = tags[i], s = p && pick.project(...p); show(e, !!s); if (s) { text(e, t); e.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-${lift}%)`; } };
  // ---- where the pointer is ---- corners of buildings attract it, so a front is measured from corner to corner
  function point(x, y) {
    const a = pick.aim(x, y); if (!a) return null;
    const p = { x: a.x, y: a.y, z: a.z, src: a.b >= 0 ? B.flags[a.b] & 1 ? 'infill' : 'footprint' : 'map', aim: a }; let best = 13; for (const b of a.b >= 0 ? [a.b] : pick.near(a.x, a.z, 4)) { const s = B.start[b], n = B.start[b + 1] - s; for (let k = 0; k < n; k++) { const cx = B.xy[2 * (s + k)], cz = B.xy[2 * (s + k) + 1], cy = a.type === 'ground' ? 0 : a.y, q = pick.project(cx, cy, cz); if (!q) continue; const d = Math.hypot(q[0] - x, q[1] - y); if (d < best) { best = d; p.x = cx; p.z = cz; p.y = a.type === 'wall' && a.y < 0.6 ? 0 : cy; p.corner = true; p.src = B.flags[b] & 1 ? 'infill' : 'footprint'; } } } return p;
  }
  /** What a person means when pointing there: a shop front, a building or a lane */
  function thing(a) {
    if (!a) return null; if (a.b >= 0) { const S = ctx.data.placesByBuilding.get(a.b) || [], f = Math.max(0, Math.floor((a.y - 0.25) / 3.1)); if (a.type === 'wall') { const p = S.find(p => p.e === a.e && !p.hidden && a.t >= p.t0 && a.t <= p.t1 && (p.floor | 0) === Math.min(f, 9)) || X.all('sign').map(([k, r]) => ({ ...r, id: k, own: true, dsrc: r.wd || r.dp ? 'owner' : undefined })).find(r => r.b === a.b && r.e === a.e && a.t >= r.t0 && a.t <= r.t1 && (r.floor | 0) === f); if (p) return { id: 's' + p.id, kind: 'shop', p, b: a.b }; } return { id: 'b' + a.b, kind: 'building', b: a.b, e: a.type === 'wall' ? a.e : -1 }; }
    const i = pick.roadNear(a, 3); return i >= 0 ? { id: 'r' + i, kind: 'lane', edge: i, x: a.x, z: a.z, y: a.y } : null;
  }
  const NOTES = { row: 'This building is shared by several shops, so the split is a guess.', class: 'Nobody has measured this lane yet. E lets you write the real width.', infill: 'Seen from above, but its outline is not mapped.' };
  function tell(t) {
    const id = t ? t.id + X.count : ''; if (id === aboutId) return; aboutId = id; if (!t) return clear(what);
    if (t.kind === 'lane') { const s = laneSize(R, t.edge), r = roadInfo(R.edges[t.edge]); clear(what, h('h3', null, r.full), sizeLines.lane(s), NOTES[s.wsrc] && h('p', { class: 'note' }, NOTES[s.wsrc])); }
    else if (t.kind === 'shop') { const s = shopSize(B, t.p); clear(what, h('h3', null, t.p.name), h('p', { class: 'sub' }, kindLabel({ ...t.p, grp: t.p.grp || 'shop' })), sizeLines.shop(s, buildingSize(B, t.b)), s && NOTES[s.src] && h('p', { class: 'note' }, NOTES[s.src])); void groupOf; }
    else { const s = buildingSize(B, t.b), r = X.get('building', buildingKey(B, t.b)); clear(what, h('h3', null, r?.name || KIND_NAME[B.kind[t.b]] || 'Building'), sizeLines.building(s), NOTES[s.src] && h('p', { class: 'note' }, NOTES[s.src])); }
  }
  const between = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), label = d => `${metres(d, true)}, ${feet(d, true)}`;
  function readout() {
    const b = Z || cur; show(result, !!(A && b)); text(tip, !A ? coarse() ? 'Tap two points to measure between them, or tap a lane or a shop.' : 'Click two points to measure between them. Or just point at a lane, a shop or a house.' : Z ? coarse() ? 'Tap for a new measurement.' : 'Click for a new measurement.' : coarse() ? 'Tap the second point.' : 'Click the second point.'); if (!A || !b) return;
    const d = between(A, b), up = Math.abs(A.y - b.y), flat = Math.hypot(A.x - b.x, A.z - b.z), s = [A.src, b.src].includes('infill') ? 'infill' : A.src === 'footprint' && b.src === 'footprint' ? 'footprint' : 'map'; text(big, metres(d, true)); text(small, feet(d, true)); if (src.dataset.s !== s) { src.dataset.s = s; clear(src, sourceTag(s)); } text(note, up > 0.6 && flat > 0.6 ? `${metres(flat, true)} across, ${metres(up, true)} up. Measured on this 3D map.` : 'Measured on this 3D map. On the real street it can differ by a metre or two.');
  }
  function put(p) { if (!p) return; if (!A || Z) { A = p; Z = null; cur = null; } else Z = p; readout(); ui.map?.changed?.(); }
  const api = {
    get on() { return on; }, get line() { const b = Z || cur; return on && A ? { a: A, b, text: b ? label(between(A, b)) : '' } : null; },
    toggle(v) {
      v ??= !on; if (v === on) return; if (v && ui.edit?.on) ui.edit.toggle(false); on = v; if (v && document.pointerLockElement) document.exitPointerLock?.(); panel.hidden = !v; if (v) { void panel.offsetWidth; ui.hud.endHint(); } show(panel, v); root.classList.toggle('editing', v); canvas.classList.toggle('aim', v); if (v) ui.buttons.tape?.setAttribute('aria-pressed', 'true'); else ui.buttons.tape?.removeAttribute('aria-pressed'); A = Z = cur = null; aboutId = '-'; tell(null); readout(); ink.clear(); tags.forEach((e, i) => tag(i)); about = null; ui.map?.changed?.(); ui.map?.taping?.(v); if (v && !ui.map?.on) lane();
    },
    /** First Esc takes the measurement away, the second one closes */
    back() { if (!on || !A) return false; A = Z = cur = null; readout(); ui.map?.changed?.(); return true; },
    mapClick(x, z) { put({ x, y: 0, z, src: ctx.collision.buildingAt(x, z) >= 0 ? 'footprint' : 'map' }); }, mapMove(x, z) { if (A && !Z) { cur = { x, y: 0, z, src: 'map' }; readout(); ui.map?.changed?.(); } }, put, measure: between,
  };
  /** Straight after opening: the lane the rider stands on */
  function lane() { const P = ctx.player, i = P.edge >= 0 ? P.edge : ctx.ground.nearest(P.pos.x, P.pos.z, 14, P.pos.y)?.edge; if (i >= 0) { about = { id: 'r' + i, kind: 'lane', edge: i, x: P.pos.x + Math.sin(P.heading) * 5, z: P.pos.z - Math.cos(P.heading) * 5, y: P.pos.y }; tell(about); } }
  let down = null; const here = e => e.target === canvas;
  addEventListener('pointermove', e => { if (!on) return; mouse.in = here(e) && e.pointerType !== 'touch'; mouse.x = e.clientX; mouse.y = e.clientY; mouse.new = true; if (down) { down.far += Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y); down.x = e.clientX; down.y = e.clientY; } }, true);
  addEventListener('pointerdown', e => { if (on && here(e) && !e.button) down = { x: e.clientX, y: e.clientY, far: 0 }; }, true);
  addEventListener('pointerup', e => { if (!on || !down) return; const d = down; down = null; ctx.uiFocus = true; setTimeout(ui.focus, 0); if (d.far >= 6) return; const p = point(e.clientX, e.clientY); if (!p) return; about = thing(p.aim); tell(about); put(p); }, true);

  /** Lines and little labels on the thing itself */
  function draw() {
    const L = [], F = [], t = about; let n = 0; const put3 = (p, s, l) => tag(n++, p, s, l);
    if (t?.kind === 'lane') { const e = R.edges[t.edge]; L.push(...laneBox(e)); const q = ctx.ground.nearest(t.x, t.z, 30, null, (_, i) => i === t.edge); if (q) { const w = e.w / 2, a = [q.x - q.dz * w, q.y + 0.08, q.z + q.dx * w], b = [q.x + q.dz * w, q.y + 0.08, q.z - q.dx * w]; F.push([a, b]); if (!A) put3([q.x, q.y + 0.1, q.z], metres(e.w), 135); } }
    else if (t) { const s = t.kind === 'shop' ? { ...shopSize(B, t.p) } : buildingSize(B, t.b, t.e), H = B.h[t.b]; if (t.kind === 'shop') { const p = t.p, f = p.floor | 0, y0 = f ? f * 3.1 + 0.3 : 0.06, q = onWall(B, t.b, p.e, p.t0, p.t1, y0, Math.min(H, f * 3.1 + 3.2)); L.push([...q, q[0]]); if (!A && s.wd) put3([(q[2][0] + q[3][0]) / 2, q[2][1], (q[2][2] + q[3][2]) / 2], metres(s.wd)); }
      else { L.push(...boxOf(B, t.b, ctx.camera.position)); if (!A) { const st = B.start[t.b], n2 = B.start[t.b + 1] - st, at = k => [B.xy[2 * (st + k % n2)], B.xy[2 * (st + k % n2) + 1]], [ax, az] = at(s.e), [bx, bz] = at(s.e + 1), y = Math.min(H, 0.9); put3([(ax + bx) / 2, y, (az + bz) / 2], metres(Math.hypot(bx - ax, bz - az))); const cam = ctx.camera.position, near = (ax - cam.x) ** 2 + (az - cam.z) ** 2 < (bx - cam.x) ** 2 + (bz - cam.z) ** 2, [cx, cz] = near ? [ax, az] : [bx, bz], [dx, dz] = near ? at(s.e + n2 - 1) : at(s.e + 2); put3([cx, H * 0.62, cz], metres(H)); if (facing(B, t.b, near ? s.e + n2 - 1 : s.e + 1, cam.x, cam.z)) put3([(cx + dx) / 2, H, (cz + dz) / 2], metres(Math.hypot(dx - cx, dz - cz))); } } }
    ink.line('hot', L); ink.line('width', F); const b = Z || cur; ink.line('rule', A && b ? [[[A.x, A.y + 0.03, A.z], [b.x, b.y + 0.03, b.z]]] : []); const dot = p => { const r = 0.06 + 0.004 * Math.hypot(p.x - ctx.camera.position.x, p.z - ctx.camera.position.z); return [[p.x - r, p.y, p.z], [p.x + r, p.y, p.z]].concat([]); }; ink.line('ends', [A, b].filter(Boolean).flatMap(p => { const [q, r] = dot(p), s = r[0] - p.x; return [[q, r], [[p.x, p.y - s, p.z], [p.x, p.y + s, p.z]], [[p.x, p.y, p.z - s], [p.x, p.y, p.z + s]]]; }));
    if (A && b) put3([(A.x + b.x) / 2, (A.y + b.y) / 2 + 0.05, (A.z + b.z) / 2], label(between(A, b)), 145); while (n < 3) tag(n++);
  }
  let mat = '';
  api.update = dt => {
    if (!on || ui.map?.on) { if (on && !idle) { idle = 1; ink.clear(); tags.forEach((e, i) => tag(i)); } return; } idle = 0; mouse.t -= dt; const m = ctx.camera.matrixWorldInverse.elements, id = m[0].toFixed(4) + m[2].toFixed(4) + m[6].toFixed(4) + m[12].toFixed(2) + m[13].toFixed(2) + m[14].toFixed(2), moved = id !== mat; mat = id;
    if (mouse.in && !down && (mouse.new || moved) && mouse.t <= 0) { mouse.t = 0.045; mouse.new = false; const p = point(mouse.x, mouse.y); if (!A || Z) { about = p && thing(p.aim); tell(about); } else { cur = p; about = null; readout(); } }
    draw();
  };
  return api;
}
