// Turns the city data into flat arrays the map shaders can draw directly. Pure code without DOM or three.js: runs in the map worker, testable with node.
import { capOf } from './names.js';
export const CLS = ['foot', 'track', 'service', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway', 'building', 'route'];
const CLS_OF = { footway: 0, path: 0, steps: 0, pedestrian: 0, cycleway: 0, track: 1, service: 2, residential: 3, living_street: 3, road: 3, unclassified: 4, tertiary: 5, secondary: 6, primary: 7, trunk: 8, motorway: 9, construction: 10 };
export const clsIndex = c => CLS_OF[(c || '').replace('_link', '')] ?? 3;
const CAP = { city: 0, sh: 1, nh: 2, village: 3 };
/** drawing order, bottom to top: 0 paths and tracks, 1 lanes, 2 city main roads, 3 highways, 4 anything on a flyover */
const layerOf = (e, c) => e.elev || (e.bridge && c >= 7) ? 4 : c <= 1 || c === 10 ? 0 : c <= 4 ? 1 : c <= 6 ? 2 : 3;
export const LAYERS = 5, CELL = 500, STRIDE = 20;

/** Road centre lines as instances of 20 bytes: f32 ax az bx bz, u8 class, u8 cap | link << 2 | oneway << 3, u8 half width * 8, u8 1 = width not measured (usual width of this kind of road). Sorted by layer, then by 500 m cell. */
export function roadArrays(edges) {
  let n = 0; const PIECE = 240; for (const e of edges) for (let k = 0, p = e.pts; k + 5 < p.length; k += 3) n += Math.max(1, Math.ceil(Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]) / PIECE));
  const buf = new ArrayBuffer(n * STRIDE), f = new Float32Array(buf), b = new Uint8Array(buf), lay = new Uint8Array(n); let i = 0, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const e of edges) {
    const c = clsIndex(e.cls), L = layerOf(e, c), cap = CAP[capOf(e)] | (/_link$/.test(e.cls) ? 4 : 0) | (e.oneway ? 8 : 0), hw = Math.min(255, Math.max(4, Math.round((e.w || 4) * 4))), p = e.pts;
    for (let k = 0; k + 5 < p.length; k += 3) {
      const ax = p[k], az = p[k + 2], dx = p[k + 3] - ax, dz = p[k + 5] - az, m = Math.max(1, Math.ceil(Math.hypot(dx, dz) / PIECE));
      for (let q = 0; q < m; q++, i++) { const o = i * 5; f[o] = ax + dx * q / m; f[o + 1] = az + dz * q / m; f[o + 2] = ax + dx * (q + 1) / m; f[o + 3] = az + dz * (q + 1) / m; b[i * STRIDE + 16] = c; b[i * STRIDE + 17] = cap; b[i * STRIDE + 18] = hw; b[i * STRIDE + 19] = !e.wsrc || e.wsrc === 'class' ? 1 : 0; lay[i] = L; const mx = (f[o] + f[o + 2]) / 2, mz = (f[o + 1] + f[o + 3]) / 2; if (mx < x0) x0 = mx; if (mx > x1) x1 = mx; if (mz < z0) z0 = mz; if (mz > z1) z1 = mz; }
    }
  }
  const cx = Math.floor(x0 / CELL), cz = Math.floor(z0 / CELL), cols = Math.floor(x1 / CELL) - cx + 1, rows = Math.floor(z1 / CELL) - cz + 1, start = new Uint32Array(LAYERS * rows * cols + 1), at = new Uint32Array(n);
  for (let k = 0; k < n; k++) { const o = k * 5, c = lay[k] * rows * cols + (Math.floor((f[o + 1] + f[o + 3]) / 2 / CELL) - cz) * cols + Math.floor((f[o] + f[o + 2]) / 2 / CELL) - cx; at[k] = c; start[c + 1]++; }
  for (let c = 0; c < start.length - 1; c++) start[c + 1] += start[c]; const fill = start.slice(), out = new ArrayBuffer(n * STRIDE), src = new Uint32Array(buf), dst = new Uint32Array(out);
  for (let k = 0; k < n; k++) { const t = fill[at[k]]++ * 5, o = k * 5; dst[t] = src[o]; dst[t + 1] = src[o + 1]; dst[t + 2] = src[o + 2]; dst[t + 3] = src[o + 3]; dst[t + 4] = src[o + 4]; }
  return { data: out, start, cx, cz, cols, rows, n };
}

/** Ear clipping of one ring -> pushes vertex numbers. Rings come from the pipeline, have no holes and always give n - 2 triangles (thin rests become empty triangles). */
export function triangulate(xy, s, e, out, o) {
  const n = e - s; if (n < 3) return o; if (n === 3) { out[o++] = s; out[o++] = s + 1; out[o++] = s + 2; return o; }
  const ring = []; for (let i = s; i < e; i++) ring.push(i); let A = 0; for (let i = s, j = e - 1; i < e; j = i++) A += xy[2 * j] * xy[2 * i + 1] - xy[2 * i] * xy[2 * j + 1]; const sg = A >= 0 ? 1 : -1;
  const area = (a, b, c) => sg * ((xy[2 * b] - xy[2 * a]) * (xy[2 * c + 1] - xy[2 * a + 1]) - (xy[2 * b + 1] - xy[2 * a + 1]) * (xy[2 * c] - xy[2 * a]));
  let i = 0, miss = 0; while (ring.length > 3) {
    const m = ring.length, a = ring[(i + m - 1) % m], b = ring[i % m], c = ring[(i + 1) % m]; let ear = area(a, b, c) > 1e-9;
    if (ear) for (const p of ring) { if (p === a || p === b || p === c) continue; if (area(a, b, p) >= 0 && area(b, c, p) >= 0 && area(c, a, p) >= 0) { ear = false; break; } }
    if (ear || miss > m) { out[o++] = a; out[o++] = b; out[o++] = c; ring.splice(i % m, 1); miss = 0; if (i >= ring.length) i = 0; } else { i = (i + 1) % m; miss++; }
  }
  out[o++] = ring[0]; out[o++] = ring[1]; out[o++] = ring[2]; return o;
}
/** kind (buildings.pack) -> 0 house 1 shop or commercial 2 factory or shed 3 public 4 place of worship */
export const KIND_TONE = [0, 1, 1, 1, 2, 3, 3, 4, 4, 4, 3, 0, 1, 1, 2, 3, 0];
/** where a house comes from -> 0 outline from satellite data or OpenStreetMap, 1 such an outline divided into several houses, 2 estimated (a roof is seen there, nobody mapped it), 3 traced by hand or modelled */
export const srcTone = (B, i) => { const q = B.src ? B.src[i] : B.flags[i] & 1 ? 0 : 1, s = q & 15; return !s ? 2 : s > 3 ? 3 : q & 128 ? 1 : 0; };
export function buildingArrays(B) {
  const n = B.start.length - 1, nv = B.xy.length / 2, att = new Uint8Array(nv * 4), first = new Uint32Array(n + 1); for (let i = 0; i < n; i++) first[i + 1] = first[i] + 3 * Math.max(0, B.start[i + 1] - B.start[i] - 2);
  const index = new Uint32Array(first[n]);
  for (let i = 0; i < n; i++) { triangulate(B.xy, B.start[i], B.start[i + 1], index, first[i]); const h = Math.min(255, Math.round(B.h[i] * 4)), t = KIND_TONE[B.kind[i]] ?? 0, r = B.seed ? B.seed[i] & 255 : 0, q = srcTone(B, i); for (let v = B.start[i]; v < B.start[i + 1]; v++) { att[4 * v] = h; att[4 * v + 1] = t; att[4 * v + 2] = r; att[4 * v + 3] = q; } }
  return { xy: B.xy.slice(), att, index, first, tiles: Int32Array.from(B.tiles) };
}

/** Which icon may appear from which zoom on, so that icons never pile up: walk from far to near, best rank first, one icon per free spot. xzr = [x, z, rank]* -> smallest map scale (px per metre) */
export function declutter(xzr, gapPx = 30) {
  const n = xzr.length / 3, out = new Float32Array(n).fill(1e9), order = Array.from({ length: n }, (_, i) => i).sort((a, b) => xzr[3 * b + 2] - xzr[3 * a + 2]);
  for (let s = 0.05; s < 9; s *= Math.SQRT2) {
    const R = gapPx / s, grid = new Map(), key = (a, b) => a * 65536 + b, put = i => { const k = key(Math.floor(xzr[3 * i] / R) + 30000, Math.floor(xzr[3 * i + 1] / R) + 30000), l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); };
    for (let i = 0; i < n; i++) if (out[i] < 1e8) put(i);
    for (const i of order) { if (out[i] < 1e8 || xzr[3 * i + 2] < minRank(s)) continue; const x = xzr[3 * i], z = xzr[3 * i + 1], a = Math.floor(x / R) + 30000, b = Math.floor(z / R) + 30000; let free = true; for (let p = -1; p <= 1 && free; p++) for (let q = -1; q <= 1 && free; q++) for (const j of grid.get(key(a + p, b + q)) || []) if (Math.hypot(xzr[3 * j] - x, xzr[3 * j + 1] - z) < R) { free = false; break; } if (free) { out[i] = s; put(i); } }
  }
  for (let i = 0; i < n; i++) if (out[i] > 1e8) out[i] = 9; return out;
}
const minRank = s => s < 0.07 ? 88 : s < 0.12 ? 78 : s < 0.24 ? 62 : s < 0.5 ? 46 : s < 0.9 ? 30 : 0;

/** Where road names and highway numbers may stand: [{x, z, a (angle on the map, always readable from the left), name, code, num, cap, c}] about every 130 m per name */
export function roadLabels(edges, tidy, shield) {
  const by = new Map(), out = [];
  for (const e of edges) {
    const sh = shield(e.ref); if (!e.name && !sh) continue; const p = e.pts; let L = 0; for (let k = 0; k + 5 < p.length; k += 3) L += Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]); const m = Math.max(1, Math.round(L / 260)); let run = 0, q = 0;
    for (let k = 0; k + 5 < p.length && q < m; k += 3) { const dx = p[k + 3] - p[k], dz = p[k + 5] - p[k + 2], l = Math.hypot(dx, dz); while (q < m && run + l >= (q + 0.5) * L / m && l) { const t = ((q + 0.5) * L / m - run) / l; let a = Math.atan2(dz, dx); if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; const o = { x: p[k] + dx * t, z: p[k + 2] + dz * t, a, name: tidy(e.name), code: sh?.code || '', num: sh?.num || '', cap: CAP[capOf(e)], c: clsIndex(e.cls), up: e.elev ? 1 : 0 }, id = o.name + '|' + o.num, l2 = by.get(id) || by.set(id, []).get(id); if (!l2.some(w => Math.hypot(w.x - o.x, w.z - o.z) < 130)) { l2.push(o); out.push(o); } q++; } run += l; }
  }
  return out;
}

/** Land cover grid (0 packed earth 1 grass 2 crop 3 trees 4 water 5 bare 6 paved) -> soft RGBA weights: grass, crop, trees, water */
export function landTexture(lc, w, h) {
  let W = w, H = h, step = 1; while (W * H > 4.2e6) { step *= 2; W = Math.floor(w / step); H = Math.floor(h / step); } const out = new Uint8Array(W * H * 4), ch = [-1, 0, 1, 2, 3, -1, -1];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = ch[lc[y * step * w + x * step]] ?? -1; if (c >= 0) out[4 * (y * W + x) + c] = 255; }
  return { data: out, w: W, h: H, step };
}
