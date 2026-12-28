// Circle-vs-wall collision against every building footprint, plus walls that modules register (flyover parapets, boundary walls, poles).
// Buildings live in one flat grid (typed arrays, ~4 MB for the whole city), registered walls in a small hash grid that follows the streamed tiles.
const CELL = 16, M = 1, K = (cx, cz) => cx * 100003 + cz, isKerb = (key, w, i) => w[i + 5] - w[i + 4] < 1.3 && key.startsWith('roads:');
// ---- a vehicle seen from above: a box with round corners. B holds the one that is being tested, seg() tests it against one wall, everything in the frame of the vehicle (forward, right)
const B = { x: 0, z: 0, s: 0, c: 1, il: 0, iw: 0, r: 0, list: null, n: 0, lo: 0, hi: 1, from: null }, MOST = 24;
/** a contact: n points away from the wall, (x, z) is where they touch, graze > 0: only touched at the side, by so many metres. The objects are used again and again, nobody may keep one */
export const contact = (list, n) => { const k = list[n] ??= { nx: 0, nz: 0, depth: 0, x: 0, z: 0, kind: 'wall', id: -1, vx: 0, vz: 0, mass: Infinity, graze: 0, from: null, body: null, sim: null }; k.graze = 0; k.from = k.body = k.sim = null; return k; };
function touch(f, g, depth, wf, wr) { if (B.n >= MOST || !(depth > 0)) return; const { s, c } = B, k = contact(B.list, B.n++); k.nx = f * s + g * c; k.nz = g * s - f * c; k.depth = depth; k.x = B.x + wf * s + wr * c; k.z = B.z - wf * c + wr * s; k.kind = 'wall'; k.id = -1; k.vx = k.vz = 0; k.mass = Infinity; k.from = B.from; } // from: the registered wall it is (key, w, i), null for a house
/** The end of a wall, or the corner of something, at a round corner of the vehicle. If it reaches in from the side by a few centimetres only, it pushes aside by just these: a bumper scrapes past. With the true direction of the round corner a touch of 3 cm at 60 km/h would throw a car across the road */
function end(f, g, depth, wf, wr) {
  const q = B.iw + B.r - Math.abs(wr); if (q >= 0.14 || q <= 0) { touch(f, g, depth, wf, wr); return; } const u = Math.max(0, (q - 0.05) / 0.09), w = u * u * (3 - 2 * u), a = f * w, n = B.n; touch(a, (g < 0 ? -1 : 1) * Math.sqrt(1 - a * a), depth * w + q * (1 - w), wf, wr); if (B.n > n) B.list[n].graze = q * (1 - w);
}
/** which part of p + t * d (t 0..1) lies between -max and max? narrows B.lo .. B.hi, false = nothing left */
function slab(p, d, max) { if (Math.abs(d) < 1e-9) return Math.abs(p) <= max; let a = (-max - p) / d, b = (max - p) / d; if (a > b) { const t = a; a = b; b = t; } if (a > B.lo) B.lo = a; if (b < B.hi) B.hi = b; return B.lo <= B.hi; }
/** solid: the wall belongs to a closed outline and (dz, -dx) points outside. Other walls are thin and push to the side on which the middle of the vehicle is */
function seg(ax, az, bx, bz, solid) {
  const { s, c, il, iw, r } = B, px = ax - B.x, pz = az - B.z, qx = bx - B.x, qz = bz - B.z, a = px * s - pz * c, b = px * c + pz * s, d = qx * s - qz * c, e = qx * c + qz * s, F = il + r, R = iw + r;
  if (a > F && d > F || a < -F && d < -F || b > R && e > R || b < -R && e < -R) return; const df = d - a, dr = e - b, L = Math.hypot(df, dr); if (L < 1e-6) return;
  let nf = dr / L, nr = -df / L, off = -(a * nf + b * nr), behind = false; if (off < 0) { if (solid) behind = true; else { nf = -nf; nr = -nr; off = -off; } }
  B.lo = 0; B.hi = 1; if (slab(a, df, il) && slab(b, dr, iw)) { // the wall cuts the inner box: the shortest way out is along its normal or along one of the axes of the vehicle
    let best = behind ? 1e9 : il * Math.abs(nf) + iw * Math.abs(nr) + r - off, f = nf, g = nr, k; if ((k = F - Math.min(a, d)) < best) { best = k; f = -1; g = 0; } if ((k = F + Math.max(a, d)) < best) { best = k; f = 1; g = 0; } if ((k = R - Math.min(b, e)) < best) { best = k; f = 0; g = -1; } if ((k = R + Math.max(b, e)) < best) { best = k; f = 0; g = 1; }
    const t = (B.lo + B.hi) / 2; touch(f, g, best, a + df * t, b + dr * t); return;
  }
  if (behind) return;
  for (let i = -1; i < 2; i += 2) for (let j = iw > 0 ? -1 : 1; j < 2; j += 2) { const cf = i * il, cr = j * iw, t = Math.max(0, Math.min(1, ((cf - a) * df + (cr - b) * dr) / (L * L))), wf = a + df * t, wr = b + dr * t, x = cf - wf, y = cr - wr, m = Math.hypot(x, y); if (m < r && m > 1e-9) (t > 0 && t < 1 ? touch : end)(x / m, y / m, r - m, wf, wr); } // corners of the box at the wall
  for (let i = 0; i < 2; i++) { const wf = i ? d : a, wr = i ? e : b; if (Math.abs(wf) >= il && Math.abs(wr) >= iw) continue; const x = Math.max(-il, Math.min(il, wf)) - wf, y = Math.max(-iw, Math.min(iw, wr)) - wr, m = Math.hypot(x, y); if (m < r && m > 1e-9) touch(x / m, y / m, r - m, wf, wr); } // ends of the wall at the sides of the box
}
export class Collision {
  constructor(b) {
    this.b = b; const { xy, start } = b, n = start.length - 1, box = this.box = new Float32Array(n * 4);
    let X0 = 1e9, Z0 = 1e9, X1 = -1e9, Z1 = -1e9;
    for (let i = 0; i < n; i++) {
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (let v = start[i]; v < start[i + 1]; v++) { const x = xy[2 * v], z = xy[2 * v + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      box[4 * i] = x0; box[4 * i + 1] = z0; box[4 * i + 2] = x1; box[4 * i + 3] = z1;
      if (x0 < X0) X0 = x0; if (z0 < Z0) Z0 = z0; if (x1 > X1) X1 = x1; if (z1 > Z1) Z1 = z1;
    }
    if (n === 0) { X0 = Z0 = X1 = Z1 = 0; }
    // grid: cell -> buildings whose box (grown by M) touches it. Two passes: count, then fill.
    const gx = this.gx = Math.floor(X0 / CELL) - 1, gz = this.gz = Math.floor(Z0 / CELL) - 1, W = this.gw = Math.floor(X1 / CELL) + 2 - gx, H = this.gh = Math.floor(Z1 / CELL) + 2 - gz;
    const at = this.cellAt = new Uint32Array(W * H + 1);
    const each = (i, fn) => { for (let cz = Math.floor((box[4 * i + 1] - M) / CELL) - gz, ez = Math.floor((box[4 * i + 3] + M) / CELL) - gz; cz <= ez; cz++) for (let cx = Math.floor((box[4 * i] - M) / CELL) - gx, ex = Math.floor((box[4 * i + 2] + M) / CELL) - gx; cx <= ex; cx++) fn(cz * W + cx); };
    for (let i = 0; i < n; i++) if (box[4 * i] <= box[4 * i + 2]) each(i, c => { at[c + 1]++; });
    for (let c = 0; c < W * H; c++) at[c + 1] += at[c];
    const items = this.items = new Uint32Array(at[W * H]), fill = at.slice(0, W * H);
    for (let i = 0; i < n; i++) if (box[4 * i] <= box[4 * i + 2]) each(i, c => { items[fill[c]++] = i; });
    this.extra = new Map(); this.keys = new Map(); this.disabled = new Set(); this.q = { x: 0, z: 0, d: 0, inside: false, nx: 0, nz: 0 };
  }
  // ---- walls registered by other modules --------------------------------------------------------------------------------------
  /** walls: Float32Array|array of [ax,az,bx,bz,y0,y1]*. Same key replaces. */
  setWalls(key, walls) {
    this.clearWalls(key); if (this.cuts.size && walls?.length) walls = this.#uncutOnly(walls); if (!walls?.length) return; const cs = new Set();
    for (let i = 0; i + 5 < walls.length; i += 6) {
      const ax = walls[i], az = walls[i + 1], bx = walls[i + 2], bz = walls[i + 3], e = { key, w: walls, i, t: 0 };
      // every cell that comes within M of the wall, row by row (exact: resolve() only looks into the cell of the circle, so a missed corner would be a hole)
      const seen = new Set(), dx = bx - ax, dz = bz - az, x0 = Math.min(ax, bx), x1 = Math.max(ax, bx);
      for (let cz = Math.floor((Math.min(az, bz) - M) / CELL), end = Math.floor((Math.max(az, bz) + M) / CELL); cz <= end; cz++) {
        let lo = x0, hi = x1; if (Math.abs(dz) > 1e-9) { const p = ax + dx * (cz * CELL - M - az) / dz, q = ax + dx * ((cz + 1) * CELL + M - az) / dz; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); }
        for (let cx = Math.floor((lo - M) / CELL), last = Math.floor((hi + M) / CELL); cx <= last; cx++) seen.add(K(cx, cz));
      }
      for (const c of seen) { (this.extra.get(c) ?? this.extra.set(c, []).get(c)).push(e); cs.add(c); }
    }
    this.keys.set(key, cs);
  }
  clearWalls(key) {
    const cs = this.keys.get(key); if (!cs) return;
    for (const c of cs) { const a = this.extra.get(c)?.filter(e => e.key !== key); a?.length ? this.extra.set(c, a) : this.extra.delete(c); }
    this.keys.delete(key);
  }
  /** A vehicle that stood somewhere was driven away: the low walls round it go for good, whoever registered them, also when their tile is built again. box: {x, z, heading, hl, hw}.
   *  Only walls that lie completely inside the box go, so the garden wall behind a parked car stays. */
  cut(id, { x, z, heading, hl, hw }) {
    this.cuts.set(id, [x, z, Math.sin(heading), Math.cos(heading), hl + 0.15, hw + 0.15]); const r = Math.hypot(hl, hw) + 0.3, out = new Set();
    for (let cz = Math.floor((z - r) / CELL), ez = Math.floor((z + r) / CELL); cz <= ez; cz++) for (let cx = Math.floor((x - r) / CELL), ex = Math.floor((x + r) / CELL); cx <= ex; cx++) for (const e of this.extra.get(K(cx, cz)) ?? []) if (this.#isCut(e.w, e.i)) out.add(e);
    for (const e of out) for (const c of this.keys.get(e.key) ?? []) { const a = this.extra.get(c); if (!a?.includes(e)) continue; const b = a.filter(q => q !== e); b.length ? this.extra.set(c, b) : this.extra.delete(c); }
    return out.size;
  }
  /** Kerbs of medians and dividers close to (x, z): the walls that roads_struct.js registers from 0.6 m below to 0.42 m above the carriageway. A wheel stops there, a person steps over them. fn(ax, az, bx, bz, top) for every one whose top is above lo and not above hi */
  kerbs(x, z, lo, hi, fn) { for (const { key, w, i } of this.extra.get(K(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) if (w[i + 5] > lo && w[i + 5] <= hi && isKerb(key, w, i)) fn(w[i], w[i + 1], w[i + 2], w[i + 3], w[i + 5]); }
  /** forget a cut: the walls come back the next time their module registers them */
  /** Does a wall run through this box {x, z, h, hl, hw}? For things that were put down before the walls around them were known. own: beginning of the keys that do not count; low: walls below this height do not count either (m) */
  crossed({ x, z, h, hl, hw }, own, low = 0.12) {
    const s = Math.sin(h), c = Math.cos(h), X = Math.abs(s) * hl + Math.abs(c) * hw, Z = Math.abs(c) * hl + Math.abs(s) * hw;
    for (let cz = Math.floor((z - Z) / CELL), ez = Math.floor((z + Z) / CELL); cz <= ez; cz++) for (let cx = Math.floor((x - X) / CELL), ex = Math.floor((x + X) / CELL); cx <= ex; cx++) for (const { key, w, i } of this.extra.get(K(cx, cz)) ?? []) {
      if (w[i + 4] > 1.2 || w[i + 5] < low || key.startsWith(own)) continue; const px = w[i] - x, pz = w[i + 1] - z, dx = w[i + 2] - w[i], dz = w[i + 3] - w[i + 1]; B.lo = 0; B.hi = 1; if (slab(px * s - pz * c, dx * s - dz * c, hl) && slab(px * c + pz * s, dx * c + dz * s, hw)) return true;
    } return false;
  }
  uncut(id) { this.cuts.delete(id); }
  cuts = new Map();
  #isCut(w, i) { if (w[i + 5] > 3.6) return false; for (const [x, z, s, c, hl, hw] of this.cuts.values()) { const a = (w[i] - x) * s - (w[i + 1] - z) * c, b = (w[i] - x) * c + (w[i + 1] - z) * s; if (Math.abs(a) > hl || Math.abs(b) > hw) continue; const d = (w[i + 2] - x) * s - (w[i + 3] - z) * c, e = (w[i + 2] - x) * c + (w[i + 3] - z) * s; if (Math.abs(d) <= hl && Math.abs(e) <= hw) return true; } return false; }
  #uncutOnly(w) { let o = null; for (let i = 0; i + 5 < w.length; i += 6) { const no = this.#isCut(w, i); if (no && !o) o = Array.from(w.slice(0, i)); if (o && !no) o.push(w[i], w[i + 1], w[i + 2], w[i + 3], w[i + 4], w[i + 5]); } return o ?? w; }
  // ---- queries ------------------------------------------------------------------------------------------------------------------
  /** Nearest point of a footprint outline to (x,z) -> this.q {x,z,d,inside,nx,nz(outward normal of that wall)} */
  #outline(o, x, z) {
    const { xy, start, edge } = this.b, s = start[o], e = start[o + 1], q = this.q; let best = Infinity, inside = false, bv = s, bw = s;
    for (let v = s, u = e - 1; v < e; u = v++) { const zi = xy[2 * v + 1], zj = xy[2 * u + 1]; if ((zi > z) !== (zj > z) && x < (xy[2 * u] - xy[2 * v]) * (z - zi) / (zj - zi) + xy[2 * v]) inside = !inside; }
    for (let v = s; v < e; v++) {
      const w = v + 1 < e ? v + 1 : s, ax = xy[2 * v], az = xy[2 * v + 1], dx = xy[2 * w] - ax, dz = xy[2 * w + 1] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + dx * t, pz = az + dz * t;
      let d = Math.hypot(px - x, pz - z); if (inside && edge && edge[v] & 1) d += 4; // from inside never leave through a wall shared with the neighbour
      if (d < best) { best = d; q.x = px; q.z = pz; bv = v; bw = w; }
    }
    const dx = xy[2 * bw] - xy[2 * bv], dz = xy[2 * bw + 1] - xy[2 * bv + 1], L = Math.hypot(dx, dz) || 1;
    q.nx = dz / L; q.nz = -dx / L; q.d = Math.hypot(q.x - x, q.z - z); q.inside = inside; return q;
  }
  /** Push a circle out of walls. pos {x,z} is modified. y = height of the wheels. -> {hit, nx, nz, depth, stuck}
   *  n = direction we were pushed. stuck = the circle does not fit here (gap between two houses): the caller should go back to where it was. kerb: on foot, kerbs of medians that end below this height do not count, see kerbs() */
  resolve(pos, r, y = 0, kerb = -1e9) {
    let hit = false, nx = 0, nz = 0, deep = 0, stuck = false; const h = this.b.h, box = this.box, m = Math.max(0, r - M);
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      const push = (ex, ez, by) => { if (pass === 3) { if (by > 0.02) stuck = true; return; } pos.x += ex * by; pos.z += ez * by; nx += ex * by; nz += ez * by; if (by > deep) deep = by; if (by > 1e-4) hit = moved = true; };
      for (let cz = Math.floor((pos.z - m) / CELL), ez = Math.floor((pos.z + m) / CELL); cz <= ez; cz++) for (let cx = Math.floor((pos.x - m) / CELL), ex = Math.floor((pos.x + m) / CELL); cx <= ex; cx++) {
        const i = cx - this.gx, j = cz - this.gz;
        if (i >= 0 && j >= 0 && i < this.gw && j < this.gh) for (let k = this.cellAt[j * this.gw + i], e = this.cellAt[j * this.gw + i + 1]; k < e; k++) {
          const o = this.items[k], B = 4 * o; if (pos.x < box[B] - r || pos.x > box[B + 2] + r || pos.z < box[B + 1] - r || pos.z > box[B + 3] + r) continue;
          if (h[o] < y + 0.3 || this.disabled.has(o)) continue;
          const q = this.#outline(o, pos.x, pos.z);
          if (q.inside) { if (q.d < 1e-4) push(q.nx, q.nz, r); else push((q.x - pos.x) / q.d, (q.z - pos.z) / q.d, q.d + r); }
          else if (q.d < r) { if (q.d < 1e-4) push(q.nx, q.nz, r); else push((pos.x - q.x) / q.d, (pos.z - q.z) / q.d, r - q.d); }
        }
        const list = this.extra.get(K(cx, cz)); if (list) for (const { key, w, i: a } of list) {
          if (y >= w[a + 5] || y + 1.2 <= w[a + 4] || kerb >= w[a + 5] && isKerb(key, w, a)) continue;
          const ax = w[a], az = w[a + 1], dx = w[a + 2] - ax, dz = w[a + 3] - az, t = Math.max(0, Math.min(1, ((pos.x - ax) * dx + (pos.z - az) * dz) / (dx * dx + dz * dz || 1)));
          const px = pos.x - ax - dx * t, pz = pos.z - az - dz * t, d = Math.hypot(px, pz); if (d >= r) continue;
          if (d < 1e-4) { const L = Math.hypot(dx, dz) || 1; push(dz / L, -dx / L, r); } else push(px / d, pz / d, r - d);
        }
      }
      if (!moved) break;
    }
    const L = Math.hypot(nx, nz) || 1; return { hit, nx: nx / L, nz: nz / L, depth: deep, stuck };
  }
  /** First wall between two 3D points -> 0..1 along the way (1 = nothing in between). Used by the cameras. thin: registered walls shorter than this do not count (poles, trunks). only: just the walls whose key starts with this, no houses */
  raycast(ax, ay, az, bx, by, bz, thin = 0, only = '') {
    let best = 1; const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dz); if (L < 1e-4) return 1;
    const { xy, start, h } = this.b, n = Math.ceil(L / (CELL * 0.45)); let last = null;
    const seg = (px, pz, qx, qz, y0, y1) => { const ex = qx - px, ez = qz - pz, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return; const fx = px - ax, fz = pz - az, t = (fx * ez - fz * ex) / den, s = (fx * dz - fz * dx) / den; if (t < 0 || t >= best || s < 0 || s > 1) return; const y = ay + dy * t; if (y >= y0 && y <= y1) best = t; };
    for (let k = 0; k <= n; k++) {
      const cx = Math.floor((ax + dx * k / n) / CELL), cz = Math.floor((az + dz * k / n) / CELL), key = K(cx, cz); if (key === last) continue; last = key;
      const i = cx - this.gx, j = cz - this.gz;
      if (!only && i >= 0 && j >= 0 && i < this.gw && j < this.gh) for (let c = this.cellAt[j * this.gw + i], e = this.cellAt[j * this.gw + i + 1]; c < e; c++) {
        const o = this.items[c]; if (this.disabled.has(o)) continue;
        for (let v = start[o], u = start[o + 1] - 1; v < start[o + 1]; u = v++) seg(xy[2 * u], xy[2 * u + 1], xy[2 * v], xy[2 * v + 1], -1, h[o]);
      }
      for (const { key: from, w, i: a } of this.extra.get(key) ?? []) if (only && !from.startsWith(only)) continue; else if (!thin || (w[a + 2] - w[a]) ** 2 + (w[a + 3] - w[a + 1]) ** 2 > thin * thin) seg(w[a], w[a + 1], w[a + 2], w[a + 3], w[a + 4], w[a + 5]);
    }
    return best;
  }
  /** houses whose box comes within r metres of a place -> [index] */
  around(x, z, r) { const out = [], { box, items, cellAt, gx, gz, gw, gh } = this; for (let j = Math.max(0, Math.floor((z - r) / CELL) - gz), ej = Math.min(gh - 1, Math.floor((z + r) / CELL) - gz); j <= ej; j++) for (let i = Math.max(0, Math.floor((x - r) / CELL) - gx), ei = Math.min(gw - 1, Math.floor((x + r) / CELL) - gx); i <= ei; i++) for (let k = cellAt[j * gw + i], e = cellAt[j * gw + i + 1]; k < e; k++) { const o = items[k]; if (box[4 * o] < x + r && box[4 * o + 2] > x - r && box[4 * o + 1] < z + r && box[4 * o + 3] > z - r && !out.includes(o)) out.push(o); } return out; }
  /** Building index containing the point, or -1 */
  buildingAt(x, z) {
    const i = Math.floor(x / CELL) - this.gx, j = Math.floor(z / CELL) - this.gz; if (i < 0 || j < 0 || i >= this.gw || j >= this.gh) return -1;
    for (let k = this.cellAt[j * this.gw + i], e = this.cellAt[j * this.gw + i + 1]; k < e; k++) if (this.inside(this.items[k], x, z)) return this.items[k];
    return -1;
  }
  inside(o, x, z) { const { xy, start } = this.b; let c = false; for (let i = start[o], j = start[o + 1] - 1; i < start[o + 1]; j = i++) { const xi = xy[2 * i], zi = xy[2 * i + 1], xj = xy[2 * j], zj = xy[2 * j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
  // ---- vehicles ----------------------------------------------------------------------------------------------------------------
  tick = 0; seen = null;
  /** Everything a vehicle touches with its middle at (x, z). il, iw = half length and width of its inner box, r = radius round it, y = height of the road under it, tall = its height.
   *  Adds contacts {nx, nz, depth, x, z} to list, starting at n -> new number of contacts. */
  boxHits(x, z, heading, il, iw, r, y, tall, list, n = 0) {
    const s = B.s = Math.sin(heading), c = B.c = Math.cos(heading), X = Math.abs(s) * il + Math.abs(c) * iw + r, Z = Math.abs(c) * il + Math.abs(s) * iw + r, { xy, start, h } = this.b, box = this.box, tick = ++this.tick; B.x = x; B.z = z; B.il = il; B.iw = iw; B.r = r; B.list = list; B.n = n; const seen = this.seen ??= new Uint32Array(start.length);
    for (let cz = Math.floor((z - Z) / CELL), ez = Math.floor((z + Z) / CELL); cz <= ez; cz++) for (let cx = Math.floor((x - X) / CELL), ex = Math.floor((x + X) / CELL); cx <= ex; cx++) {
      const i = cx - this.gx, j = cz - this.gz;
      if (i >= 0 && j >= 0 && i < this.gw && j < this.gh) for (let k = this.cellAt[j * this.gw + i], e = this.cellAt[j * this.gw + i + 1]; k < e; k++) {
        const o = this.items[k], q = 4 * o; if (seen[o] === tick) continue; seen[o] = tick; if (x + X < box[q] || x - X > box[q + 2] || z + Z < box[q + 1] || z - Z > box[q + 3] || h[o] < y + 0.3 || this.disabled.has(o)) continue;
        if (this.inside(o, x, z)) { const w = this.#outline(o, x, z), f = w.nx * s - w.nz * c, g = w.nx * c + w.nz * s; touch(f, g, w.d + il * Math.abs(f) + iw * Math.abs(g) + r, (w.x - x) * s - (w.z - z) * c, (w.x - x) * c + (w.z - z) * s); continue; } // only after a jump into a house
        for (let v = start[o], end = start[o + 1], u = end - 1; v < end; u = v++) seg(xy[2 * u], xy[2 * u + 1], xy[2 * v], xy[2 * v + 1], true);
      }
      const l = this.extra.get(K(cx, cz)); if (l) for (const e of l) { if (e.t === tick) continue; e.t = tick; const w = e.w, a = e.i; if (y >= w[a + 5] || y + tall <= w[a + 4]) continue; B.from = e; seg(w[a], w[a + 1], w[a + 2], w[a + 3], false); B.from = null; }
    }
    return B.n;
  }
  /** The same vehicle (x, z, heading ... r as above) against one other box: middle (ox, oz), forward (fx, fz), half length hl, half width hw */
  static boxBox(x, z, heading, il, iw, r, ox, oz, fx, fz, hl, hw, list, n = 0) {
    const s = B.s = Math.sin(heading), c = B.c = Math.cos(heading); B.x = x; B.z = z; B.il = il; B.iw = iw; B.r = r; B.list = list; B.n = n; const dx = x - ox, dz = z - oz, a = dx * fx + dz * fz, b = dz * fx - dx * fz; // our middle seen from the other one
    if (Math.abs(a) < hl && Math.abs(b) < hw) { const long = hl - Math.abs(a) < hw - Math.abs(b), q = Math.sign(long ? a : b) || 1, nx = long ? fx * q : -fz * q, nz = long ? fz * q : fx * q, f = nx * s - nz * c, g = nx * c + nz * s; touch(f, g, (long ? hl - Math.abs(a) : hw - Math.abs(b)) + il * Math.abs(f) + iw * Math.abs(g) + r, 0, 0); return B.n; }
    const Fx = fx * hl, Fz = fz * hl, Rx = -fz * hw, Rz = fx * hw, x0 = ox + Fx - Rx, z0 = oz + Fz - Rz, x1 = ox + Fx + Rx, z1 = oz + Fz + Rz, x2 = ox - Fx + Rx, z2 = oz - Fz + Rz, x3 = ox - Fx - Rx, z3 = oz - Fz - Rz; seg(x0, z0, x1, z1, true); seg(x1, z1, x2, z2, true); seg(x2, z2, x3, z3, true); seg(x3, z3, x0, z0, true); return B.n;
  }
}
