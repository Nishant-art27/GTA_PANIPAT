// Where the line of the traffic has to keep clear of what is built: dividers and their noses, kerbs, grills, walls of bridges. pipeline/check_lanes.mjs --build drove every turn of the city with every kind of vehicle
// and wrote data/lanes.json; without --build it does the same again and looks whether anything is touched.
const key = (d, q) => d * 65536 + q, G = [0, 1, 2, 3]; // d, q: directed edges as in graph.js
export class Lanes {
  /** j: {edges, side: [road, metres free left of its middle line, right of it, ...], turn: [d, q, group, lo, hi, ...], shut: [d, q, group, ...], skip: [a, d, q, group, ...], paint: [road, number of painted lanes, ...]}, numbers for metres and shares x 100 */
  constructor(j) { this.turns = G.map(() => new Map()); this.closed = G.map(() => new Set()); this.over = G.map(() => new Map()); this.j = j; if (!j) return; for (let k = 0; k < j.turn.length; k += 5) this.set(j.turn[k], j.turn[k + 1], j.turn[k + 2], j.turn[k + 3] / 100, j.turn[k + 4] / 100); for (let k = 0; k < j.shut.length; k += 3) this.closed[j.shut[k + 2]].add(key(j.shut[k], j.shut[k + 1])); for (let k = 0; k < (j.skip?.length ?? 0); k += 4) this.skip(j.skip[k], j.skip[k + 1], j.skip[k + 2], j.skip[k + 3]); }
  set(d, q, g, lo, hi) { this.turns[g].set(key(d, q), [lo, hi]); }
  /** [lo, hi]: where across its lane, 0 = right .. 1 = left, a vehicle of group g has to be between road d and road q. undefined = anywhere */
  at(d, q, g) { return d < 0 || q < 0 ? undefined : this.turns[g].get(key(d, q)); }
  /** The middle of the painted lane that is nearest to lat metres left of the middle of road i, between b and a. NaN = no lanes painted there, or none is free. w: width of the road, side: only lanes left (1) or right (-1) of lat */
  middle(i, w, lat, b, a, side = 0) { const n = this.paint?.[i] ?? 0; let best = NaN, far = 1e9; for (let k = 0; k < n; k++) { const x = w / 2 - (k + 0.5) * w / n, d = Math.abs(x - lat); if (x > b - 0.1 && x < a + 0.1 && d < far && (x - lat) * side > -0.35) { far = d; best = x; } } return best; }
  /** no way from d into q for this group (from: the road before d) */
  no(d, q, g, from = -1) { return this.closed[g].has(key(d, q)) || from >= 0 && !!this.over[g].get(key(from, d))?.includes(q); }
  /** whoever comes from road a over the short road d does not go on into q: a turn too tight for a vehicle of group g */
  skip(a, d, q, g) { const m = this.over[g], k = key(a, d); (m.get(k) ?? m.set(k, []).get(k)).push(q); }
  skips(g) { return [...this.over[g]].flatMap(([k, l]) => l.flatMap(q => [Math.floor(k / 65536), k % 65536, q, g])); }
  /** from now on the traffic of graph g knows it. Which roads are open is asked before they get narrower: a kerb that reaches in at one point does not close a road */
  join(g) { const j = this.j; if (!j || j.edges !== g.n) return this; g.lanes = this; this.paint = new Uint8Array(g.n); for (let k = 0; k < (j.paint?.length ?? 0); k += 2) this.paint[j.paint[k]] = j.paint[k + 1]; g.alive = G.map(c => g.prune(c)); for (let k = 0; k < j.side.length; k += 3) { const i = j.side[k]; g.sl[i] = Math.min(g.sl[i], j.side[k + 1] / 100); g.sr[i] = Math.min(g.sr[i], j.side[k + 2] / 100); } return this; }
}
/** without the file everybody drives as before */
export const lanes = () => fetch('data/lanes.json').then(async r => new Lanes(r.ok ? await r.json() : null)).catch(() => new Lanes(null));
