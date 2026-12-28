// Geometry worker. Holds its own copy of the city's footprints and turns tiles (or 1/16 tiles near the rider) into vertex buffers.
import { Out, buffersOf, setSizes, inside } from './buildings_geom.js';
import { setLayers } from './buildings_facade.js';
import { building } from './buildings_gen.js';
import { shell } from './buildings_shell.js';
import { Rows } from './shops-open.js';
const TILE = 250, SUB = 4, CS = TILE / SUB; let B = null, tiles = new Map(), places = new Map(), zones = [], roads = null, walls = null, cen = null, rows = null;
const O = new Out(60000), C = new Out(6000);
onmessage = ({ data: m }) => { try { HANDLE[m.op](m); } catch (e) { postMessage({ id: m.id, error: String(e.stack || e) }); } };
const HANDLE = {
  init({ data, places: pl, zones: z, roads: r, names, sizes, rows: open, lanes }) {
    B = data; rows = open ? new Rows(B, lanes) : null; setLayers(names); setSizes(sizes); zones = z; places = new Map(pl); roads = new RoadsNear(r); const n = B.start.length - 1; for (let i = 0; i < B.tiles.length; i += 4) tiles.set(B.tiles[i] + ',' + B.tiles[i + 1], [B.tiles[i + 2], B.tiles[i + 3]]);
    cen = new Float32Array(n * 2); for (let i = 0; i < n; i++) { let x = 0, z = 0; const s = B.start[i], e = B.start[i + 1]; for (let v = s; v < e; v++) { x += B.xy[2 * v]; z += B.xy[2 * v + 1]; } cen[2 * i] = x / (e - s); cen[2 * i + 1] = z / (e - s); }
    walls = new WallsNear(); postMessage({ op: 'ready' });
  },
  patch({ i, floors, h, tint, kind, place }) { if (h != null) { B.floors[i] = floors; B.h[i] = h; B.tint[i] = tint; B.kind[i] = kind; } if (place !== undefined) place ? places.set(i, place) : places.delete(i); },
  /** near: one 62.5 m cell in full detail */
  near({ id, tx, tz, cx, cz }) {
    const t = tiles.get(tx + ',' + tz), x0 = tx * TILE + cx * CS, z0 = tz * TILE + cz * CS; O.reset(); C.reset(); const X = { o: O, c: C, near: true, lamps: [], walls: [], doors: [], sits: [] }; let top = 0, count = 0;
    if (t) for (let i = t[0]; i < t[0] + t[1]; i++) { if (cellOf(i, tx, tz) !== cz * SUB + cx) continue; make(X, i, x0, z0); top = Math.max(top, B.h[i]); count++; }
    reply(id, { parts: [O.done(.09), C.done()], top, count, lamps: X.lamps, walls: X.walls, doors: X.doors, sits: X.sits });
  },
  /** far: a whole tile, simple walls with windows. split = 16 separate meshes */
  far({ id, tx, tz, split }) {
    const t = tiles.get(tx + ',' + tz), x0 = tx * TILE, z0 = tz * TILE, parts = [], tops = []; if (t) for (let k = 0; k < (split ? SUB * SUB : 1); k++) { O.reset(); C.reset(); const X = { o: O, c: C, near: false, lite: !split }; let top = 0; for (let i = t[0]; i < t[0] + t[1]; i++) if (!split || cellOf(i, tx, tz) === k) { make(X, i, x0, z0); top = Math.max(top, B.h[i]); } parts.push(O.done()); tops.push(top); }
    reply(id, { parts, tops });
  },
  /** shell: walls and roofs only, for the skyline */
  shell({ id, tx, tz }) { const t = tiles.get(tx + ',' + tz); O.reset(); let top = 0; if (t) for (let i = t[0]; i < t[0] + t[1]; i++) { shell(O, view(i, tx * TILE, tz * TILE)); top = Math.max(top, B.h[i]); } reply(id, { parts: [O.done()], tops: [top] }); },
};
function reply(id, r) { postMessage({ id, ...r }, r.parts.flatMap(buffersOf)); }
function cellOf(i, tx, tz) { const x = Math.min(SUB - 1, Math.max(0, Math.floor((cen[2 * i] - tx * TILE) / CS))), z = Math.min(SUB - 1, Math.max(0, Math.floor((cen[2 * i + 1] - tz * TILE) / CS))); return z * SUB + x; }
function view(i, ox, oz) {
  const s = B.start[i], e = B.start[i + 1], ring = [], edge = []; for (let v = s; v < e; v++) { ring.push(B.xy[2 * v] - ox, B.xy[2 * v + 1] - oz); edge.push(B.edge[v]); }
  let at = places.get(i); if (rows) { const q = rows.of(i, at); if (q.rows.length) at = at ? [...at, ...q.rows] : q.rows; if (q.lone) for (let k = 0; k < edge.length && k < 31; k++) if (q.lone >> k & 1) edge[k] &= ~4; } // market rows are open, a single shop does not make the whole house a row of shutters
  // mapped land use (OpenStreetMap). Industrial: most "houses" are workshops, looms and godowns, not homes. Commercial: every second front has shutters. How many and which is an ESTIMATE; the works township (nfl) are homes
  let kind = B.kind[i], zone = zoneOf(i); const use = B.zone?.[i], dice = (B.seed[i] >>> 7) % 100; if (use === 3 && zone !== 'nfl' && zone !== 'col') { zone = 'ind'; if (kind <= 1 && !at) { const a = areaOf(ring); if (dice < (a > 85 ? 84 : a > 40 ? 52 : 0)) kind = 4; } }
  else if (use === 2 && (zone === 'std' || zone === 'ind')) { const mixed = zone === 'ind'; /* Sector 25: works and trade side by side */ if (!mixed) zone = 'com'; if (mixed && kind === 0 && !at && dice > 64 && areaOf(ring) > 85) kind = 4; else if (kind === 0 && !at && dice < 50) for (let k = 0; k < edge.length; k++) if (!(edge[k] & 1) && (edge[k] & 2 || k === B.front[i])) edge[k] |= 4; }
  else if (zone === 'std' && !use && (dice * 37 % 100) / 100 < (280 - around(i)) / 240) zone = 'rural'; // no land use mapped and few houses around: the edge of the city, more bare brick and cement
  return { i, ox, oz, ring, edge, h: B.h[i], floors: B.floors[i], kind, front: B.front[i], roof: B.roof[i], flags: B.flags[i], tint: B.tint[i] ? B.tint[i] & 0xffffff : 0, roofTint: B.roofTint[i] ? B.roofTint[i] & 0xffffff : 0, seed: B.seed[i], places: at, zone, free: freeRay, kerb: kerbDist };
}
/** houses in 375 x 375 m around a house */
let crowd = null; function around(i) { const K = (a, c) => (a + 512) * 1024 + c + 512, D = 125; if (!crowd) { crowd = new Uint16Array(1 << 20); for (let k = 0; k < cen.length / 2; k++) crowd[K(Math.floor(cen[2 * k] / D), Math.floor(cen[2 * k + 1] / D))]++; } const x = Math.floor(cen[2 * i] / D), z = Math.floor(cen[2 * i + 1] / D); let n = 0; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) n += crowd[K(x + a, z + c)]; return n; }
const areaOf = r => { let a = 0; for (let k = 0, n = r.length; k < n; k += 2) { const j = (k + 2) % n; a += r[k] * r[j + 1] - r[j] * r[k + 1]; } return Math.abs(a / 2); };
function make(X, i, ox, oz) { const n = X.o.n, m = X.o.m, a = X.c.n, c = X.c.m; try { building(X, view(i, ox, oz)); } catch (e) { X.o.n = n; X.o.m = m; X.c.n = a; X.c.m = c; if (!make.told) { make.told = 1; postMessage({ warn: `building ${i} kind ${B.kind[i]}: ${e.stack || e}` }); } } }
function zoneOf(i) { if (B.flags[i] & 2) return 'col'; const x = cen[2 * i], z = cen[2 * i + 1]; for (const q of zones) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && inside(q.poly, x, z)) return q.type; return 'std'; }
// ---- what is around a house: other houses, the road. The index is made block by block (256 m) when a house there asks for the first time, and the blocks left behind are dropped:
// a list for the whole city was 60 MB of small arrays in each worker and half a second at the start
class Blocks { // key -> {at: where each small cell begins, list}: number of cells per block side N, made by `fill(put)`, which is called twice: to count and to write
  constructor(N, keep) { this.N = N; this.keep = keep; this.m = new Map(); }
  get(cx, cz) { const N = this.N, bx = Math.floor(cx / N), bz = Math.floor(cz / N), k = bx * 100003 + bz; let b = this.m.get(k); if (!b) { b = this.make(bx, bz); if (this.m.size >= this.keep) this.m.delete(this.m.keys().next().value); this.m.set(k, b); } return b; }
  /** where the entries of a cell are: at[c] to at[c + 1] */
  cell(cx, cz) { const N = this.N; return (cx - Math.floor(cx / N) * N) * N + cz - Math.floor(cz / N) * N; }
  make(bx, bz) {
    const N = this.N, x0 = bx * N, z0 = bz * N, at = new Uint32Array(N * N + 1), W = this.wide; let list = null; const next = new Uint32Array(N * N);
    const put = (ax, az, ex, ez, a, b, c) => { for (let x = Math.max(ax, x0); x <= ex && x < x0 + N; x++) for (let z = Math.max(az, z0); z <= ez && z < z0 + N; z++) { const q = (x - x0) * N + z - z0; if (!list) { at[q + 1]++; continue; } const o = next[q]; next[q] += W; list[o] = a; if (W > 1) { list[o + 1] = b; list[o + 2] = c; } } };
    this.fill(bx, bz, put); for (let q = 0; q < N * N; q++) at[q + 1] = at[q] + at[q + 1] * W; next.set(at.subarray(0, N * N)); list = new Uint32Array(at[N * N]); this.fill(bx, bz, put); return { at, list };
  }
}
const GC = 16; class WallsNear extends Blocks { // walls as [first corner, second corner, house]
  constructor() {
    super(16, 64); this.wide = 3; const T = B.tiles, box = this.box = new Float32Array(T.length); let far = 0; // the houses of a tile can stand out over its edge: how far each tile really reaches
    for (let q = 0; q < T.length; q += 4) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let v = B.start[T[q + 2]], e = B.start[T[q + 2] + T[q + 3]]; v < e; v++) { const x = B.xy[2 * v], z = B.xy[2 * v + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } box[q] = x0; box[q + 1] = z0; box[q + 2] = x1; box[q + 3] = z1; if (x1 >= x0) far = Math.max(far, T[q] * TILE - x0, T[q + 1] * TILE - z0, x1 - (T[q] + 1) * TILE, z1 - (T[q + 1] + 1) * TILE); }
    this.far = far; this.at = new Map(); for (let q = 0; q < T.length; q += 4) this.at.set(T[q] * 100003 + T[q + 1], q);
  }
  fill(bx, bz, put) {
    const S = this.N * GC, x0 = bx * S, z0 = bz * S, f = this.far, T = B.tiles, b = this.box; for (let tx = Math.floor((x0 - f) / TILE); tx <= Math.floor((x0 + S + f) / TILE); tx++) for (let tz = Math.floor((z0 - f) / TILE); tz <= Math.floor((z0 + S + f) / TILE); tz++) {
      const q = this.at.get(tx * 100003 + tz); if (q === undefined || b[q] > x0 + S || b[q + 2] < x0 || b[q + 1] > z0 + S || b[q + 3] < z0) continue;
      for (let i = T[q + 2], n = i + T[q + 3]; i < n; i++) { const s = B.start[i], e = B.start[i + 1]; for (let v = s; v < e; v++) { const w = v + 1 < e ? v + 1 : s, ax = B.xy[2 * v], az = B.xy[2 * v + 1], ex = B.xy[2 * w], ez = B.xy[2 * w + 1]; put(Math.floor(Math.min(ax, ex) / GC), Math.floor(Math.min(az, ez) / GC), Math.floor(Math.max(ax, ex) / GC), Math.floor(Math.max(az, ez) / GC), v, w, i); } }
    }
  }
}
class RoadsNear extends Blocks { // r = [ax, az, bx, bz, half width] per piece of road; the list holds where a piece begins in r
  constructor(r) {
    super(8, 64); this.wide = 1; this.r = r; const S = this.S = 8 * 32; let n = 0; const each = f => { for (let i = 0; i < r.length; i += 5) { const p = r[i + 4] + 16; for (let x = Math.floor((Math.min(r[i], r[i + 2]) - p) / S); x <= Math.floor((Math.max(r[i], r[i + 2]) + p) / S); x++) for (let z = Math.floor((Math.min(r[i + 1], r[i + 3]) - p) / S); z <= Math.floor((Math.max(r[i + 1], r[i + 3]) + p) / S); z++) f(x * 100003 + z, i); } };
    const m = this.by = new Map(); each(k => { m.set(k, (m.get(k) ?? 0) + 1); n++; }); let o = 0; for (const [k, c] of m) { m.set(k, [o, o]); o += c; } const L = this.ids = new Uint32Array(n); each((k, i) => { L[m.get(k)[1]++] = i; });
  }
  fill(bx, bz, put) { const q = this.by.get(bx * 100003 + bz), r = this.r; if (q) for (let j = q[0]; j < q[1]; j++) { const i = this.ids[j], p = r[i + 4] + 16; put(Math.floor((Math.min(r[i], r[i + 2]) - p) / 32), Math.floor((Math.min(r[i + 1], r[i + 3]) - p) / 32), Math.floor((Math.max(r[i], r[i + 2]) + p) / 32), Math.floor((Math.max(r[i + 1], r[i + 3]) + p) / 32), i); } }
}
/** metres from the wall (at s) straight out to the next house, at most max */
function freeRay(w, s, max) {
  const x = w.x(s, 0.05) + this.ox, z = w.z(s, 0.05) + this.oz, dx = w.nx * max, dz = w.nz * max; let best = 1, lx = NaN, lz = NaN; const n = Math.ceil(max / (GC / 2));
  for (let q = 0; q <= n; q++) { const cx = Math.floor((x + dx * q / n) / GC), cz = Math.floor((z + dz * q / n) / GC); if (cx === lx && cz === lz) continue; lx = cx; lz = cz; const g = walls.get(cx, cz), c = walls.cell(cx, cz), a = g.list;
    for (let i = g.at[c], e = g.at[c + 1]; i < e; i += 3) { if (a[i + 2] === this.i || B.h[a[i + 2]] < 2) continue; const px = B.xy[2 * a[i]], pz = B.xy[2 * a[i] + 1], ex = B.xy[2 * a[i + 1]] - px, ez = B.xy[2 * a[i + 1] + 1] - pz, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const fx = px - x, fz = pz - z, t = (fx * ez - fz * ex) / den, u = (fx * dz - fz * dx) / den; if (t >= 0 && t < best && u >= 0 && u <= 1) best = t; } }
  return best * max;
}
/** metres from the wall to the edge of the nearest carriageway (99 = none within ~16 m) */
function kerbDist(w, s) { const x = w.x(s, 0) + this.ox, z = w.z(s, 0) + this.oz, cx = Math.floor(x / 32), cz = Math.floor(z / 32), g = roads.get(cx, cz), c = roads.cell(cx, cz), r = roads.r; let best = 99; for (let j = g.at[c]; j < g.at[c + 1]; j++) { const i = g.list[j], dx = r[i + 2] - r[i], dz = r[i + 3] - r[i + 1], t = Math.max(0, Math.min(1, ((x - r[i]) * dx + (z - r[i + 1]) * dz) / (dx * dx + dz * dz || 1))), px = r[i] + dx * t - x, pz = r[i + 1] + dz * t - z; if (px * w.nx + pz * w.nz < -0.5) continue; best = Math.min(best, Math.hypot(px, pz) - r[i + 4]); } return best; }
