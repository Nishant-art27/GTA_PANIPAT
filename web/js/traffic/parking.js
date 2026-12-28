// Vehicles at the side of the street: where each one stands was worked out beforehand for the whole city by pipeline/build_parking.mjs, against roads, kerbs, dividers, crossings, walls, houses and shops
// (the rules: pipeline/parking_rules.mjs; pipeline/check_parking.mjs looks at the result). life.js puts them there, graph.js keeps the traffic clear of the rows at the kerb.
import { parsePack } from '../core/pack.js';
const NONE = [], KEEP = 0.15; // KEEP: metres between the row and the lane beside it
export class Parking {
  constructor(p) {
    this.p = p; this.at = new Map(); this.rows = new Map(); this.shut = new Set(); if (!p) return; const { tiles, side, reach, gone } = p; for (let k = 0; k + 3 < tiles.length; k += 4) this.at.set(tiles[k] + ',' + tiles[k + 1], [tiles[k + 2], tiles[k + 3]]);
    for (let k = 0; k < side.length; k++) this.rows.set(side[k], reach[k] / 50 + KEEP); for (let k = 0; k + 1 < gone.length; k += 2) this.shut.add(gone[k] + '_' + gone[k + 1]);
  }
  /** what stands in one tile -> [{n: name of the model, for cars also of the type, x, z, h}] */
  of(tx, tz) { const q = this.at.get(tx + ',' + tz), p = this.p, o = []; if (!q) return NONE; for (let k = q[0]; k < q[0] + q[1]; k++) o.push({ n: p.meta.types[p.t[k]], x: tx * 250 + p.x[k] / 100, z: tz * 250 + p.z[k] / 100, h: p.h[k] / 1e4 }); return o; }
  /** Share of tractors among the wide cars that stand in this tile: many where little is parked all round, in the villages between the fields, hardly any in the city. Estimated */
  farm(tx, tz) { const k = tx + ',' + tz, m = this.farms ??= new Map(); let f = m.get(k); if (f === undefined) { let n = 0; for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) n += this.at.get((tx + a) + ',' + (tz + b))?.[1] ?? 0; m.set(k, f = n < 150 ? 0.45 : n < 300 ? 0.25 : n < 600 ? 0.12 : n < 1700 ? 0.03 : 0.004); } return f; }
  /** metres of its carriageway that a row at the kerb of road i takes, seen a -> b */
  row(i, left) { return this.rows.get(2 * i + (left ? 0 : 1)) ?? 0; }
  /** From now on the traffic knows the rows. Lorries and buses (group 3) stay out of lanes where they leave too little */
  join(g) { if (!this.rows.size || this.p.meta.edges !== g.n) return this; g.parking = this; let n = 0; for (const [k, w] of this.rows) { const i = k >> 1, e = g.E[i]; if (e.oneway ? e.w - w >= 3.5 : e.div || e.w / 2 - w >= 2.7) continue; g.blocked[2 * i] |= 8; g.blocked[2 * i + 1] |= 8; n++; } if (n) g.alive[3] = g.prune(3); return this; }
  /** may the two-wheeler or cart stand that somebody else wants to put here? No = on a crossing, in a road, in something else */
  free(x, z) { return !this.shut.has(Math.round(x * 10) + '_' + Math.round(z * 10)); }
  /** the things a shop tile puts out (shops-place.js: props of 8, walls of 6 numbers) without those that are not free, and without their walls */
  tidy({ props: L, walls: W }) { if (this.shut.size) for (let k = 0; k < L.length; k += 8) { const x = L[k + 1], z = L[k + 3]; if (this.free(x, z)) continue; L[k] = ''; for (let i = 0; i < W.length; i += 6) if (Math.abs(W[i] + W[i + 2] - 2 * x) < 0.02 && Math.abs(W[i + 1] + W[i + 3] - 2 * z) < 0.02) W[i + 4] = W[i + 5] = -9; } }
}
let all = null;
/** the same for everybody who asks; without the file nobody parks anywhere */
export const parking = () => all ??= fetch('data/parking.pack').then(async r => new Parking(r.ok ? parsePack(await r.arrayBuffer()) : null)).catch(() => new Parking(null));
