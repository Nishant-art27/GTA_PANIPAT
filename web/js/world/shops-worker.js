// Two kinds of shop workers run this file. The "city" worker (one) owns footprints, roads and places and makes tiles of shop fronts.
// The "paint" workers own nothing but a canvas: they get the text and the look of a board and give back pixels.
import { City, layout, signSpec, TILE } from './shops-layout.js';
import { Rows } from './shops-open.js';
import { buildFronts, ROOMS } from './shops-geom.js';
import { buildProps } from './shops-props.js';
import { paintSign, mips, to5551 } from './shops-paint.js';
import { paintRoom } from './shops-interiors.js';
import { codeOf } from './shops-hours.js';
let city = null, L = null, places = null, extra = [], rows = null; // rows = {taken, max}: walls that carry a known shop, number of boards for the unnamed ones
const TIERS = { a: [1024, 256, 7], b: [512, 128, 6], c: [128, 32, 5] };
const relay = () => { L = layout(city, places, extra, rows); };
const jobs = {
  init(m) { city = new City(m); city.rows = new Rows(city.b, m.lanes); city.lanes = city.rows.lanes; places = m.places; extra = m.extra; rows = m.rows; relay(); return { n: L.fronts.length, dropped: L.dropped, shared: [L.first * 2, (L.first + L.shared) * 2], tiles: [...L.tiles].map(([k, l]) => [k, l.length]) }; },
  edit(m) { extra = m.extra; if (m.rows) rows = m.rows; if (m.place) { const p = places.find(q => q.id === m.place.id); if (p) Object.assign(p, m.place); } if (m.h) { city.b.h = m.h; city.b.floors = m.floors; city.b.kind = m.kind; } relay(); return {}; },
  tile(m) { const [tx, tz] = m.key.split(',').map(Number), list = L.tiles.get(m.key); if (!list) return { empty: true }; const near = m.lod === 0, r = buildFronts(city, list, m.lod, tx * TILE, tz * TILE, near), buf = g => [g.pos.buffer, g.nor.buffer, g.uv.buffer, g.tint.buffer, g.aux.buffer, g.room.buffer, g.idx.buffer]; if (near) r.mid = buildFronts(city, list, 1, tx * TILE, tz * TILE, true).cells; // a near tile brings both versions of its 16 pieces
     const told = new Set(); r.specs = []; for (let i = 0; i < r.signs.length; i += 8) { const id = r.signs[i]; r.specs.push(told.has(id) ? null : signSpec(L.byId.get(id >> 1), id & 1)); told.add(id); } return [r, [...(near ? [...r.cells, ...r.mid].flatMap(([, g]) => buf(g)) : buf(r.g)), r.signs.buffer]]; },
  paint(m) { const [w, h, n] = TIERS[m.tier], half = m.half; let buf = null, len = 0; m.specs.forEach((s, i) => { const px = mips(paintSign(s, w, h), w, h, n), o = half ? to5551(px, w, h, n) : px; if (!buf) { len = o.length; buf = new o.constructor(len * m.specs.length); } buf.set(o, i * len); }); return [{ buf, len }, [buf.buffer]]; },
  room(m) { const px = to5551(mips(paintRoom(m.name), 512, 512, 9), 512, 512, 9); return [{ px }, [px.buffer]]; },
  props() { return { props: buildProps(ROOMS.indexOf('goods')) }; },
  fronts(m) { return { list: (L.tiles.get(m.key) ?? []).map(f => ({ id: f.p.id, name: f.p.name, trade: f.trade, arch: f.arch, type: f.type, W: f.W, dp: f.dp, floor: f.floor, x: f.cx, z: f.cz, nx: f.nx, nz: f.nz, clear: f.clear, idx: f.index, b: f.b, day: f.day, code: codeOf(f.hr), oh: f.oh, step: f.step /* undefined far away */, warm: !!f.T.warm, counter: f.T.counter, int: f.T.int, seed: f.rs, out: f.stepW ?? f.rim, row: !!f.row, title: f.name.title, veranda: !!f.veranda, sw: f.sw, cnt: f.cnt && Object.values(f.cnt), door: f.door, H: f.H, floors: f.floors })) }; },
};
onmessage = e => { const m = e.data; let r, tr = []; try { r = jobs[m.t](m); if (Array.isArray(r)) [r, tr] = r; postMessage({ job: m.job, r }, tr); } catch (err) { postMessage({ job: m.job, error: String(err?.stack || err) }); } };
