// Height of the drivable surface. Knows flyovers: pass the current height and you stay on the level you are on.
const CELL = 25, K = (a, b) => a * 100003 + b;
// ---- speed breakers of colony streets. One place decides where they are: world/roads_geo.js draws them, Ground.at() below lets wheels and feet feel them.
export const PRI = { motorway: 9, trunk: 9, primary: 7, secondary: 6, tertiary: 5, unclassified: 4, residential: 3, living_street: 2, service: 2, pedestrian: 2, construction: 1, track: 1 };
export const hash = n => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
export const BREAK_L = 0.62, BREAK_H = 0.085, SIDE = 0.25; // half length along the road, height, run-out at the sides (m)
/** height w metres before or behind the crest and u metres from the centre of a breaker that is h metres wide on each side */
export const breakerShape = (w, u, h) => { w = Math.abs(w); u = h - Math.abs(u); if (w >= BREAK_L || u <= 0) return 0; const c = Math.cos(w / BREAK_L * 1.570796), e = u < SIDE ? u / SIDE : 1; return BREAK_H * c * c * e * e * (3 - 2 * e); };
/** the breaker of edge i -> {x, z, dx, dz, h, r} or null. A rule (colony streets, not mapped), never on a deck or ramp. */
export function breakerOf(e, i) {
  const c = e.cls.replace('_link', ''), pri = (PRI[c] ?? 0) - (c === e.cls ? 0 : 1); if (pri < 2 || pri > 4 || e.slip || e.elev || e.bridge || e.surface === 'dirt' || e.w < 3.2) return null; const r = hash((e.osm | 0) + i * 31); if (r >= 0.55) return null;
  const p = e.pts; let L = 0; for (let k = 0; k + 5 < p.length; k += 3) L += Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]); if (L <= 60) return null;
  let s = L * (0.3 + 0.4 * hash(i + 5)); for (let k = 0; k + 5 < p.length; k += 3) { const dx = p[k + 3] - p[k], dz = p[k + 5] - p[k + 2], l = Math.hypot(dx, dz); if (s > l || !l) { s -= l; continue; } return { x: p[k] + dx * s / l, z: p[k + 2] + dz * s / l, dx: dx / l, dz: dz / l, h: e.w / 2 - 0.12, r }; }
  return null;
}
export class Ground {
  constructor(roads) {
    this.edges = roads.edges; this.segE = []; this.segK = []; this.seg = []; this.cells = new Map(); this.first = new Int32Array(roads.edges.length);
    roads.edges.forEach((e, i) => { this.first[i] = this.segE.length; this.#index(e, i, true); }); this.breakers = roads.edges.map(breakerOf);
  }
  #index(e, i, fresh) {
    const p = e.pts, m = e.w / 2 + 2; let s = fresh ? this.segE.length : this.first[i];
    for (let k = 0; k + 5 < p.length; k += 3, s++) {
      if (fresh) { this.segE.push(i); this.segK.push(k); this.seg.push([i, k]); } const ax = p[k], az = p[k + 2], bx = p[k + 3], bz = p[k + 5], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 50)); // long slanted segments: walk along, do not fill the whole box
      for (let q = 0; q < n; q++) { const x0 = ax + (bx - ax) * q / n, x1 = ax + (bx - ax) * (q + 1) / n, z0 = az + (bz - az) * q / n, z1 = az + (bz - az) * (q + 1) / n;
        for (let cx = Math.floor((Math.min(x0, x1) - m) / CELL), ex = Math.floor((Math.max(x0, x1) + m) / CELL); cx <= ex; cx++) for (let cz = Math.floor((Math.min(z0, z1) - m) / CELL), ez = Math.floor((Math.max(z0, z1) + m) / CELL); cz <= ez; cz++) { const c = K(cx, cz); let l = this.cells.get(c); if (!l) this.cells.set(c, l = []); if (l[l.length - 1] !== s && (fresh || !l.includes(s))) l.push(s); } }
    }
  }
  /** the width of an edge has changed (owner's measurement) */
  refresh(i) { this.#index(this.edges[i], i, false); this.breakers[i] = breakerOf(this.edges[i], i); }
  /** All road surfaces under (x,z): calls fn(edgeIndex, y, distFromCentre, t01, segStartOffset, beyond = metres past the end of the segment). Decks reach 1.4 m past the carriageway, up to the barrier. */
  each(x, z, fn, margin = 0) {
    const l = this.cells.get(K(Math.floor(x / CELL), Math.floor(z / CELL))); if (!l) return;
    for (let q = 0; q < l.length; q++) {
      const s = l[q], i = this.segE[s], k = this.segK[s], e = this.edges[i], p = e.pts, ax = p[k], az = p[k + 2], dx = p[k + 3] - ax, dz = p[k + 5] - az;
      const L2 = dx * dx + dz * dz || 1, r = ((x - ax) * dx + (z - az) * dz) / L2, t = r < 0 ? 0 : r > 1 ? 1 : r, d = Math.hypot(ax + dx * t - x, az + dz * t - z), y = p[k + 1] + (p[k + 4] - p[k + 1]) * t;
      if (d <= e.w / 2 + margin + (y > 0.3 ? 1.4 : 0)) fn(i, y, d, t, k, r === t ? 0 : Math.abs(r - t) * Math.sqrt(L2));
    }
  }
  /** canals, drains and ponds: world/groundmesh.js hands over the triangles of their slopes and their water, and the slabs of the crossings [ax, az, bx, bz, half width, depth, edge] */
  dig({ bv, bi, wv, wi, decks }) {
    const T = this.trench = new Map(); this.slabs = decks;
    for (const [V, I] of [[bv, bi], [wv, wi]]) for (let i = 0; i < I.length; i += 3) {
      const a = 3 * I[i], b = 3 * I[i + 1], c = 3 * I[i + 2], q = [V, a, b, c], x0 = Math.min(V[a], V[b], V[c]), x1 = Math.max(V[a], V[b], V[c]), z0 = Math.min(V[a + 2], V[b + 2], V[c + 2]), z1 = Math.max(V[a + 2], V[b + 2], V[c + 2]);
      for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) { const k = K(cx, cz), l = T.get(k); if (l) l.push(q); else T.set(k, [q]); }
    }
  }
  /** Is there no ground at this place, but the slope or the water of a canal, a drain or a pond? The slab of a crossing is ground, and so is the strip beside a road. For everybody who puts something beside a road */
  pit(x, z) {
    const l = this.trench?.get(K(Math.floor(x / CELL), Math.floor(z / CELL))); if (!l) return false; let deep = false;
    for (const [V, a, b, c] of l) { const ex = x - V[c], ez = z - V[c + 2], px = V[a] - V[c], pz = V[a + 2] - V[c + 2], qx = V[b] - V[c], qz = V[b + 2] - V[c + 2], d = px * qz - pz * qx, u = (ex * qz - ez * qx) / d, v = (px * ez - pz * ex) / d; if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001 && u * V[a + 1] + v * V[b + 1] + (1 - u - v) * V[c + 1] < -0.12) { deep = true; break; } } if (!deep) return false;
    const D = this.slabs; let over = -1; for (let i = 0; i < D.length; i += 7) { const dx = D[i + 2] - D[i], dz = D[i + 3] - D[i + 1], L = Math.hypot(dx, dz) || 1, ex = x - D[i], ez = z - D[i + 1], t = (ex * dx + ez * dz) / L, s = Math.abs(ez * dx - ex * dz) / L - D[i + 4]; if (t < 0 || t > L || s > 4) continue; if (s < 0.16) return false; over = D[i + 6]; } // beside a slab: the strip of its road ends at the parapet
    let on = false; this.each(x, z, (i, y, d) => { const e = this.edges[i]; if (y < 0.6 && i !== over && d < e.w / 2 + (e.elev || e.bridge ? 0.1 : PRI[e.cls] >= 5 ? 1.5 : 0.65)) on = true; }, 1.5); return !on;
  }
  /** -> {y, surface, edge, onRoad}. You are on the topmost surface you can roll onto (up to 0.2 m above yRef); if there is none, on the lowest one within `step`. */
  at(x, z, yRef = 0, step = 1.0) {
    // On a slope the round end of the neighbouring segment would lift us, so a segment that lies behind or ahead only counts if nothing else is here.
    let y = 0, edge = -1, rank = 9, r = 0;
    this.each(x, z, (i, sy, d, t, k, beyond) => {
      if (sy > yRef + step) return; const far = sy > yRef + Math.min(step, 0.2), q = (beyond > 0.5 ? 1 : 0) + (far ? 2 : 0), c = d / this.edges[i].w; if (q > rank) return;
      if (q < rank || (far ? sy < y - 0.05 : sy > y + 0.05) || (Math.abs(sy - y) <= 0.05 && c < r)) { rank = q; y = sy; edge = i; r = c; }
    });
    const b = edge >= 0 ? this.breakers[edge] : null; if (b) { const ex = x - b.x, ez = z - b.z, w = ex * b.dx + ez * b.dz; if (w < BREAK_L && w > -BREAK_L) y += breakerShape(w, ez * b.dx - ex * b.dz, b.h); }
    return { y, edge, onRoad: edge >= 0, surface: edge >= 0 ? this.edges[edge].surface : 'dirt' };
  }
  /** Closest road centreline within r metres -> {edge, d, x, y, z, dx, dz} (dx,dz = unit direction a->b) or null */
  nearest(x, z, r = 60, yRef = null, filter = null) {
    let best = null, bd = r; const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL), d0 = Math.floor((z - r) / CELL), d1 = Math.floor((z + r) / CELL);
    for (let cx = c0; cx <= c1; cx++) for (let cz = d0; cz <= d1; cz++) { const l = this.cells.get(K(cx, cz)); if (!l) continue; for (let q = 0; q < l.length; q++) {
      const s = l[q], i = this.segE[s], k = this.segK[s], e = this.edges[i]; if (filter && !filter(e, i)) continue;
      const p = e.pts, ax = p[k], az = p[k + 2], dx = p[k + 3] - ax, dz = p[k + 5] - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      const px = ax + dx * t, pz = az + dz * t, py = p[k + 1] + (p[k + 4] - p[k + 1]) * t; if (yRef !== null && Math.abs(py - yRef) > 2.5) continue;
      const d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; const L = Math.sqrt(L2); best = { edge: i, d, x: px, y: py, z: pz, dx: dx / L, dz: dz / L }; }
    } }
    return best;
  }
}
