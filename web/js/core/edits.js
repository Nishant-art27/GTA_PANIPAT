// The rider's own corrections (they live in the city, the open data does not know everything). Saved by the local server to web/data/edits.json; on a website (core/host.js) they stay in the browser of whoever made them.
// One record per key. A key starts with the rounded position "x_z" in metres, so it survives data rebuilds and tells you the tile: keyPos(key) -> [x, z].
//   building  key = buildingKey(B, i)       {floors, h (m), tint (0x1000000 | 0xRRGGBB, as in buildings.pack), kind, hidden, name}  only the changed fields
//   light     key = posKey(pole x, pole z)  new lamp {x, z, type, dir (arm heading), on}     lamp of the data: {removed:true} or {on:false}
//   sign      key = posKey(x, z)[_2..]      {name, grp, x, z, b, e, t0, t1, floor, wd, dp}   a shop on wall e of building b, t0..t1 metres along it; wd x dp = its real frontage and depth in metres, if measured
//   road      key = posKey(edge midpoint)   {x, z, w, gap, name}                             measured lane: w = carriageway, gap = wall to wall (metres). Written into ctx.data.roads.edges here (wsrc = 'owner')
//   tree      key = posKey(x, z)            new tree {x, z, h, sp}                           tree of the data: {removed:true}
//   place     key = id in places.json       {removed:true} or {name, grp, wd, dp}            already applied to ctx.data.places / placesByBuilding here
// Building records are ALSO written into the arrays of ctx.data.buildings (floors, h, tint, kind; hidden = kind 15 + h 0), before the modules start and on
// every change. So code that reads those arrays when it builds a tile needs nothing extra; code that keeps its own copy must listen to 'edit'.
// Event 'edit' {kind, key, val (as passed, null = deleted), now (record after the change | null), old, x, z, b (building index | -1), edge (road index, kind 'road' only)}; the tiles touched are invalidated for all chunk providers right after it.
import { ownServer } from './host.js';
export const buildingKey = (b, i) => { let x = 0, z = 0; const s = b.start[i], e = b.start[i + 1]; for (let v = s; v < e; v++) { x += b.xy[2 * v]; z += b.xy[2 * v + 1]; } return Math.round(x / (e - s)) + '_' + Math.round(z / (e - s)); };
export const posKey = (x, z) => Math.round(x) + '_' + Math.round(z);
export const keyPos = key => { const m = /^(-?\d+)_(-?\d+)/.exec(key); return m ? [+m[1], +m[2]] : null; };
/** Point halfway along a road edge; its rounded form is the key of a 'road' record */
export function edgeMid(e) { const p = e.pts; let L = 0; for (let k = 0; k + 5 < p.length; k += 3) L += Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]); let r = L / 2; for (let k = 0; k + 5 < p.length; k += 3) { const l = Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]); if (r <= l && l) return [p[k] + (p[k + 3] - p[k]) * r / l, p[k + 2] + (p[k + 5] - p[k + 2]) * r / l]; r -= l; } return [p[0], p[2]]; }
const KINDS = ['building', 'light', 'sign', 'tree', 'place', 'road'], STORE = 'panipat-edits', DIRTY = 'panipat-edits-unsaved';
const num = (v, a, b, whole) => { v = typeof v === 'string' && v.trim() ? +v : v; if (typeof v !== 'number' || !Number.isFinite(v)) return undefined; v = Math.min(b, Math.max(a, v)); return whole ? Math.round(v) : v; };
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').trim().slice(0, n) : undefined;
const FIELD = {
  floors: v => num(v, 0, 60, true), h: v => num(v, 0, 250), kind: v => num(v, 0, 255, true), x: v => num(v, -60000, 60000), z: v => num(v, -60000, 60000), type: v => num(v, 0, 255, true), dir: v => num(v, -7, 7),
  w: v => num(v, 0.4, 80), gap: v => num(v, 0.4, 300), wd: v => num(v, 0.3, 600), dp: v => num(v, 0.3, 600), b: v => num(v, -1, 1e8, true), e: v => num(v, -1, 1e5, true), t0: v => num(v, -5, 5000), t1: v => num(v, -5, 5000), floor: v => num(v, 0, 60, true), sp: v => num(v, 0, 255, true),
  tint: v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? 0x1000000 | parseInt(v.slice(1), 16) : num(v, 0, 0x1ffffff, true), name: v => str(v, 90), grp: v => typeof v === 'string' && /^[a-z]{2,20}$/.test(v) ? v : undefined,
};
for (const k of ['hidden', 'on', 'removed']) FIELD[k] = v => typeof v === 'boolean' ? v : undefined;
/** A record from a file is untrusted: keep only what makes sense. -> clean record or null */
export function cleanRecord(kind, key, r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  if (!(kind === 'place' ? /^[\w.:-]{1,80}$/ : /^-?\d{1,6}_-?\d{1,6}(_\d{1,4})?$/).test(key)) return null;
  const o = {}; for (const f in FIELD) if (Object.hasOwn(r, f)) { const v = FIELD[f](r[f]); if (v !== undefined) o[f] = v; }
  if (kind === 'sign' && (!o.name || o.x === undefined || o.z === undefined)) return null;
  if ((kind === 'light' || kind === 'tree') && !o.removed && o.x === undefined && o.on === undefined) return null;
  if (kind === 'road' && (o.x === undefined || o.z === undefined || (o.w === undefined && o.gap === undefined && !o.name))) return null;
  return Object.keys(o).length ? o : null;
}
/** Whole file -> {building:{}, light:{}, ...} with clean records only, plus how many were dropped */
export function cleanAll(j) {
  const d = {}; let bad = 0; for (const k of KINDS) { d[k] = Object.create(null); for (const [key, r] of Object.entries(j && typeof j[k] === 'object' && j[k] || {})) { const c = cleanRecord(k, key, r); if (c) d[k][key] = c; else bad++; } }
  return { d, bad };
}
const app = () => globalThis.__ride; // the context main.js creates; its data is loaded before load() runs
export class Edits {
  constructor(events) { this.events = events; this.d = cleanAll({}).d; this.state = 'saved'; this.orig = new Map(); this.byKey = null; this.origRoad = new Map(); this.roadKey = null; }
  async load() {
    let server = null, local = null, dirty = false;
    try { local = JSON.parse(localStorage.getItem(STORE) || 'null'); dirty = localStorage.getItem(DIRTY) === '1'; } catch { /* private window */ }
    if (ownServer) try { const r = await fetch('api/edits'); if (r.ok) server = await r.json(); } catch { /* opened without the server */ }
    this.d = cleanAll(server && !(dirty && local) ? server : local || {}).d; // `dirty`: the last change never reached the server, so the browser's copy is the newer one
    if (dirty && local && server) this.save();
    try { const data = app()?.data; if (data?.buildings) { this.#fixSigns(data.buildings); this.#fixBuildings(); for (const [k, r] of this.all('building')) this.#patchBuilding(k, r); for (const [k, r] of this.all('place')) this.#patchPlace(k, r); for (const [k, r] of this.all('road')) this.#patchRoad(k, r, r); } } catch (e) { console.error('edits: could not apply', e); }
  }
  get(kind, key) { return this.d[kind]?.[key]; }
  all(kind) { return Object.entries(this.d[kind] || {}); }
  get count() { let n = 0; for (const k of KINDS) n += Object.keys(this.d[k]).length; return n; }
  /** Merge val into the record, null removes the record */
  set(kind, key, val) { this.#commit(kind, key, val == null ? null : { ...this.d[kind][key], ...val }, val); }
  /** Replace the whole record (undo, import), null removes it */
  put(kind, key, rec) { this.#commit(kind, key, rec, rec); }
  #commit(kind, key, now, val) {
    const old = this.d[kind][key] ?? null, a = app(); now = now && cleanRecord(kind, key, now); if (now) this.d[kind][key] = now; else delete this.d[kind][key];
    let b = -1, edge, p = keyPos(key), extra = null;
    if (a?.data?.buildings) { if (kind === 'building') b = this.#patchBuilding(key, now); else if (kind === 'place') { const pl = this.#patchPlace(key, now); if (pl) { p = [pl.x, pl.z]; b = pl.b; } } else if (kind === 'sign') { const s = now || old; if (s) { p = [s.x, s.z]; b = s.b ?? -1; } } else if (kind === 'road') edge = this.#patchRoad(key, now, now || old); }
    this.events.emit('edit', { kind, key, val: val ?? null, now, old, x: p?.[0], z: p?.[1], b, edge });
    if (edge >= 0 && a?.chunks) { const q = a.data.roads.edges[edge].pts, seen = new Set(); for (let k = 0; k + 5 < q.length; k += 3) for (let t = 0; t <= 1; t += 0.25) { const c = [Math.floor((q[k] + (q[k + 3] - q[k]) * t) / 250), Math.floor((q[k + 2] + (q[k + 5] - q[k + 2]) * t) / 250)]; if (!seen.has(c + '')) { seen.add(c + ''); a.chunks.invalidate(c[0], c[1]); } } }
    if (a?.chunks) { if (b >= 0) extra = tileOfBuilding(a.data.buildings, b); if (extra) a.chunks.invalidate(extra[0], extra[1]); if (p && !(extra && Math.floor(p[0] / 250) === extra[0] && Math.floor(p[1] / 250) === extra[1])) a.chunks.invalidate(Math.floor(p[0] / 250), Math.floor(p[1] / 250)); }
    try { localStorage.setItem(STORE, JSON.stringify(this.d)); localStorage.setItem(DIRTY, '1'); } catch { /* private window */ }
    this.state = 'waiting'; clearTimeout(this.t); this.t = setTimeout(() => this.save(), 400);
  }
  async save() {
    clearTimeout(this.t); if (this.busy) { this.again = true; return; } this.busy = true; this.state = 'saving'; let ok = false;
    if (!ownServer) try { ok = localStorage.getItem(STORE) === JSON.stringify(this.d); } catch { /* private window */ } else try { const r = await fetch('api/edits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.d) }); ok = r.ok; } catch { /* server closed */ }
    this.busy = false; this.state = ok ? 'saved' : 'failed'; if (ok && !this.again) try { localStorage.removeItem(DIRTY); } catch { /* private window */ }
    this.events.emit('edits-saved', ok); if (this.again) { this.again = false; return this.save(); } if (!ok) this.t = setTimeout(() => this.save(), 8000);
  }
  /** The tab is closing: send what the 400 ms timer still holds back */
  flush() { if (ownServer && this.state === 'waiting') try { fetch('api/edits', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.d) }).then(r => { if (r.ok) localStorage.removeItem(DIRTY); }).catch(() => {}); } catch { /* the browser's copy stays marked as unsaved */ } }
  /** Building indices with this key (normally one) */
  indices(key) { const B = app().data.buildings; if (!this.byKey) { this.byKey = new Map(); for (let i = 0; i + 1 < B.start.length; i++) { const k = buildingKey(B, i), l = this.byKey.get(k); if (l) l.push(i); else this.byKey.set(k, [i]); } } return this.byKey.get(key) || []; }
  /** What the open data said before the rider changed it */
  original(i) { const B = app().data.buildings; return this.orig.get(i) || { floors: B.floors[i], h: B.h[i], tint: B.tint[i], kind: B.kind[i] }; }
  #patchBuilding(key, r) {
    const a = app(), B = a.data.buildings, L = this.indices(key);
    for (const i of L) {
      const o = this.original(i); this.orig.set(i, o); const hid = !!r?.hidden; B.floors[i] = hid ? 0 : r?.floors ?? o.floors; B.h[i] = hid ? 0 : r?.h ?? o.h; B.kind[i] = hid ? 15 : r?.kind ?? o.kind; B.tint[i] = r?.tint ?? o.tint;
      a.collision?.disabled?.[hid ? 'add' : 'delete'](i); if (!r) this.orig.delete(i);
    }
    return L[0] ?? -1;
  }
  #patchPlace(id, r) {
    const { places, placesByBuilding: by } = app().data, p = places.find(q => q.id === id); if (!p) return null; p.orig ??= { name: p.name, grp: p.grp, wd: p.wd, dp: p.dp, dsrc: p.dsrc };
    p.name = r?.name || p.orig.name; p.grp = r?.grp || p.orig.grp; p.wd = r?.wd ?? p.orig.wd; p.dp = r?.dp ?? p.orig.dp; p.dsrc = r?.wd || r?.dp ? 'owner' : p.orig.dsrc; p.hidden = !!r?.removed; if (p.b >= 0) { const l = by.get(p.b) || by.set(p.b, []).get(p.b), k = l.indexOf(p); if (p.hidden && k >= 0) l.splice(k, 1); else if (!p.hidden && k < 0) l.push(p); }
    return p;
  }
  /** Road edge a 'road' record belongs to: same midpoint, else (the data was cut differently since) the closest line within 4 m. -1 = none */
  roadIndex(key, x, z) {
    const E = app().data.roads.edges; if (!this.roadKey) { this.roadKey = new Map(); E.forEach((e, i) => { const k = posKey(...edgeMid(e)); if (!this.roadKey.has(k)) this.roadKey.set(k, i); }); }
    const i = this.roadKey.get(key); if (i !== undefined) return i; let best = 4, bi = -1; if (x === undefined) [x, z] = keyPos(key);
    for (let j = 0; j < E.length; j++) { const p = E[j].pts; for (let k = 0; k + 5 < p.length; k += 3) { if (Math.min(p[k], p[k + 3]) > x + 4 || Math.max(p[k], p[k + 3]) < x - 4 || Math.min(p[k + 2], p[k + 5]) > z + 4 || Math.max(p[k + 2], p[k + 5]) < z - 4) continue; const dx = p[k + 3] - p[k], dz = p[k + 5] - p[k + 2], t = Math.max(0, Math.min(1, ((x - p[k]) * dx + (z - p[k + 2]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(p[k] + dx * t - x, p[k + 2] + dz * t - z); if (d < best) { best = d; bi = j; } } }
    return bi;
  }
  #patchRoad(key, r, where) {
    const i = this.roadIndex(key, where?.x, where?.z), e = app().data.roads.edges[i]; if (!e) return -1; if (!this.origRoad.has(i)) this.origRoad.set(i, { w: e.w, gap: e.gap, wsrc: e.wsrc, name: e.name }); const o = this.origRoad.get(i);
    e.w = r?.w ?? (r?.gap ? Math.min(o.w, r.gap) : o.w); e.gap = r?.gap ?? o.gap; e.name = r?.name || o.name; e.wsrc = r?.w || r?.gap ? 'owner' : o.wsrc; return i;
  }
  /** Outlines change too when the map data is rebuilt: a corrected house whose middle has moved is the nearest one within 6 m, its record gets the new key */
  #fixBuildings() {
    const lost = this.all('building').filter(([k]) => !this.indices(k).length); if (!lost.length) return; const P = [...this.byKey.keys()].map(k => [k, ...keyPos(k)]);
    for (const [k, r] of lost) { const [x, z] = keyPos(k); let best = 6, to = null; for (const [q, a, b] of P) { const d = Math.hypot(a - x, b - z); if (d < best && !this.d.building[q]) { best = d; to = q; } } if (to) { this.d.building[to] = r; delete this.d.building[k]; } }
  }
  /** Building numbers change when the map data is rebuilt: find each sign's wall again from its position */
  #fixSigns(B) {
    for (const [, s] of this.all('sign')) {
      const wall = (i, e) => { const a = B.start[i], n = B.start[i + 1] - a; if (!(e >= 0 && e < n)) return 1e9; const v = a + e, w = a + (e + 1) % n, ax = B.xy[2 * v], az = B.xy[2 * v + 1], dx = B.xy[2 * w] - ax, dz = B.xy[2 * w + 1] - az, t = Math.max(0, Math.min(1, ((s.x - ax) * dx + (s.z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * t - s.x, az + dz * t - s.z); };
      if (s.b >= 0 && s.b + 1 < B.start.length && wall(s.b, s.e) < 1.5) continue;
      let best = 4, bi = -1, be = -1; const tx = Math.floor(s.x / 250), tz = Math.floor(s.z / 250);
      for (let q = 0; q < B.tiles.length; q += 4) if (Math.abs(B.tiles[q] - tx) <= 1 && Math.abs(B.tiles[q + 1] - tz) <= 1) for (let i = B.tiles[q + 2]; i < B.tiles[q + 2] + B.tiles[q + 3]; i++) for (let e = 0; e < B.start[i + 1] - B.start[i]; e++) { const d = wall(i, e); if (d < best) { best = d; bi = i; be = e; } }
      s.b = bi; s.e = be;
    }
  }
}
/** [tx, tz] of the tile that draws building i */
export function tileOfBuilding(B, i) { for (let q = 0; q < B.tiles.length; q += 4) if (i >= B.tiles[q + 2] && i < B.tiles[q + 2] + B.tiles[q + 3]) return [B.tiles[q], B.tiles[q + 1]]; return null; }
if (typeof addEventListener === 'function') addEventListener('pagehide', () => app()?.edits?.flush?.());
