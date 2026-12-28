// "Add many shops from a list": paste or load a CSV, see for every line where it will land, then add them as one step that can be undone.
import { h, clear, text, icon, badge } from './dom.js';
import { btn, row, readFile } from './forms.js';
import { readShops } from './csv.js';
import { plain } from './searchindex.js';
import { GROUPS, groupOf } from './names.js';
import { metres } from './sizes.js';
import { wallLen, wallPoint } from './pick.js';
import { posKey } from '../core/edits.js';

/** Wall a shop at (x, z) most likely has its front on: near, and rather one that faces a street than the back of a house */
export function wallFor(ctx, x, z, reach = 30) {
  const B = ctx.data.buildings, C = ctx.collision, near = new Set(), S = 16; for (let cx = Math.floor((x - reach) / S); cx <= Math.floor((x + reach) / S); cx++) for (let cz = Math.floor((z - reach) / S); cz <= Math.floor((z + reach) / S); cz++) { const i = cx - C.gx, j = cz - C.gz; if (i < 0 || j < 0 || i >= C.gw || j >= C.gh) continue; for (let k = C.cellAt[j * C.gw + i]; k < C.cellAt[j * C.gw + i + 1]; k++) near.add(C.items[k]); }
  let best = null, bc = reach + 1; for (const b of near) { if (C.disabled.has(b) || !(B.h[b] > 0)) continue; const s = B.start[b], n = B.start[b + 1] - s; for (let e = 0; e < n; e++) { const v = s + e, w = s + (e + 1) % n, ax = B.xy[2 * v], az = B.xy[2 * v + 1], dx = B.xy[2 * w] - ax, dz = B.xy[2 * w + 1] - az, L = Math.hypot(dx, dz); if (L < 1) continue; const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (L * L))), d = Math.hypot(ax + dx * u - x, az + dz * u - z), f = B.edge?.[v] ?? 2, cost = d + (f & 1 ? 9 : f & 6 ? 0 : f & 8 ? 1.5 : 3.5); if (cost < bc) { bc = cost; best = { b, e, t: u * L, len: L, d }; } } } return best;
}
export function openShopList(ui, edit) {
  const { ctx, root } = ui, B = ctx.data.buildings, O = ctx.data.meta.origin, geo = { lat: O.lat, lng: O.lon ?? O.lng, mLat: O.mLat, mLon: O.mLon }; let rows = [], raf = 0;
  const area = h('textarea', { rows: 5, spellcheck: 'false', 'aria-label': 'List of shops', placeholder: 'Name of the shop, kirana, 29.35557, 76.97050, 3.6, 9\nNext shop, medical, 29.35561, 76.97081, 12 ft, 20 ft', oninput: () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(read); } }), out = h('div', { class: 'preview' }), sum = h('p', { class: 'note', role: 'status' }), add = btn('Add shops', save, { main: true, icon: 'check' }); add.disabled = true;
  const box = h('section', { class: 'dialog plate', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Add shops from a list' }, h('header', null, h('h2', null, 'Add shops from a list'), h('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: close }, icon('close'))),
    h('div', { class: 'body' }, h('p', { class: 'tip' }, 'One shop per line: name, kind, latitude, longitude, front width, depth. Width and depth can stay empty; they count as metres unless you write ft. Rows copied from Excel or Google Sheets work too.'), area, row(btn('Open a file', () => readFile('.csv,.tsv,.txt,text/csv,text/plain', (t, n) => { if (t === null) return ui.toast('This file is too big.', { bad: true }); area.value = t; read(); void n; }), { icon: 'upload' }), btn('Copy the kinds', () => { navigator.clipboard?.writeText(Object.keys(GROUPS).join(', ')).then(() => ui.toast('List of kinds copied.', { icon: 'check' }), () => {}); }, { title: Object.keys(GROUPS).join(', ') })), out), h('footer', null, sum, add));
  const back = h('div', { class: 'shade dark' }); root.append(back, box); void box.offsetWidth; box.classList.add('on'); const layer = ui.push({ el: box, close }); area.focus();
  function close() { ui.pop(layer); box.remove(); back.remove(); ui.focus(); }
  function read() {
    rows = readShops(area.value, geo).rows.slice(0, 3000); const used = new Map(), known = [...ctx.data.places.filter(p => !p.hidden), ...ctx.edits.all('sign').map(e => e[1])].map(p => [plain(p.name), p.x, p.z]), byName = new Map(); for (const k of known) (byName.get(k[0]) ?? byName.set(k[0], []).get(k[0])).push(k);
    for (const r of rows) {
      r.on = false; if (r.bad) continue; const w = wallFor(ctx, r.x, r.z); if (!w) { r.bad = 'No building within 30 m'; continue; } r.w = w; const n = plain(r.name), same = (byName.get(n) || []).some(k => Math.hypot(k[1] - r.x, k[2] - r.z) < 30) || (used.get(n) || []).some(k => Math.hypot(k.x - r.x, k.z - r.z) < 6); (used.get(n) ?? used.set(n, []).get(n)).push(r);
      if (same) r.note.unshift('already there'); else r.on = true; if (w.d > 8) r.note.push(`moved ${Math.round(w.d)} m to the nearest wall`); if (r.wd > w.len + 0.5) r.note.push(`the wall is only ${metres(w.len)} long`);
    }
    clear(out, rows.length > 0 && h('table', null, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'Shop'), h('th', null, 'Kind'), h('th', null, 'Front x depth'), h('th', null, 'Where'))), h('tbody', null, rows.slice(0, 500).map(r => { const t = h('input', { type: 'checkbox', 'aria-label': `Add ${r.name}`, checked: r.on ? true : null, disabled: r.bad ? true : null, onchange: () => { r.on = t.checked; total(); } }); return h('tr', { class: r.bad ? 'bad' : r.note.length ? 'warn' : '' }, h('td', null, t), h('td', null, h('b', null, r.name || `Line ${r.line}`)), h('td', null, h('span', { class: 'kind' }, badge(r.grp, groupOf(r.grp)[1]), groupOf(r.grp)[0])), h('td', null, [r.wd && metres(r.wd), r.dp && metres(r.dp)].filter(Boolean).join(' x ') || 'not given'), h('td', null, r.bad || [ui.areas.at(r.x, r.z).name, ...r.note].join(', '))); })))); total();
  }
  function total() { const n = rows.filter(r => r.on).length, bad = rows.filter(r => r.bad).length; add.disabled = !n; clear(add, icon('check'), n ? `Add ${n} ${n === 1 ? 'shop' : 'shops'}` : 'Add shops'); text(sum, rows.length ? [`${rows.length} ${rows.length === 1 ? 'line' : 'lines'} read`, bad && `${bad} cannot be used`, rows.length > 500 && 'the first 500 are shown'].filter(Boolean).join(', ') : ''); }
  async function save() {
    const L = [], taken = new Set(ctx.edits.all('sign').map(e => e[0])); for (const r of rows) if (r.on && r.w) { const len = wallLen(B, r.w.b, r.w.e), wide = Math.min(len, r.wd || 3.5), m = Math.max(wide / 2, Math.min(len - wide / 2, r.w.t)), [x, z] = wallPoint(B, r.w.b, r.w.e, m); let key = posKey(x, z), q = 2; while (taken.has(key)) key = posKey(x, z) + '_' + q++; taken.add(key); L.push(['sign', key, { name: r.name, grp: r.grp, x, z, b: r.w.b, e: r.w.e, t0: m - wide / 2, t1: m + wide / 2, floor: Math.min(r.floor, Math.max(0, B.floors[r.w.b] - 1)), ...(r.wd && { wd: r.wd }), ...(r.dp && { dp: r.dp }) }]); }
    if (!L.length) return; add.disabled = true; text(sum, 'Adding the shops'); await edit.many(L); close(); edit.use('list'); ui.toast(`${L.length} ${L.length === 1 ? 'shop' : 'shops'} added.`, { icon: 'check', ms: 6000, action: ['Undo', () => edit.undo()] });
  }
  return { read, area, get rows() { return rows; } };
}
