// The owner's bazaars (web/data/bazaars.json): does a wall look at one of these lanes? Which street, how wide and which trade comes from addresses, OpenStreetMap and
// the press (data/work/board/GAME_places.md); `sure` in the file says how certain a street is. No imports: the worker of the houses and the worker of the shops
// both run this file and must get the same answer.
const C = 40, K = (a, b) => a * 100003 + b;
export class Lanes {
  /** list = [{name, lines: [[x, z, x, z, ...], ...], w, sure, trades, cloths, floors}], everything except the lines may be missing */
  constructor(list) {
    this.list = list ?? []; this.grid = new Map();
    for (const b of this.list) for (const l of b.lines ?? []) for (let k = 0; k + 3 < l.length; k += 2) { const s = { x: l[k], z: l[k + 1], dx: l[k + 2] - l[k], dz: l[k + 3] - l[k + 1], b }, x0 = Math.min(s.x, l[k + 2]) - 11, x1 = Math.max(s.x, l[k + 2]) + 11, z0 = Math.min(s.z, l[k + 3]) - 11, z1 = Math.max(s.z, l[k + 3]) + 11; for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let c = Math.floor(z0 / C); c <= Math.floor(z1 / C); c++) { const g = this.grid.get(K(a, c)); g ? g.push(s) : this.grid.set(K(a, c), [s]); } }
  }
  /** the bazaars in front of a wall point with the outward normal n, nearest first; empty = no bazaar */
  at(x, z, nx, nz) {
    const out = []; for (const { x: ax, z: az, dx, dz, b } of this.grid.get(K(Math.floor(x / C), Math.floor(z / C))) ?? []) {
      const L = Math.hypot(dx, dz) || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (L * L))), px = ax + dx * t - x, pz = az + dz * t - z, d = Math.hypot(px, pz); if (d > (b.w ?? 11) / 2 + 3.5 || px * nx + pz * nz < .5 * d || Math.abs(dx * nx + dz * nz) > .75 * L) continue;
      const q = out.find(o => o.b === b); if (!q) out.push({ b, d }); else if (d < q.d) q.d = d; }
    return out.sort((p, q) => p.d - q.d);
  }
  /** trades to choose from: a street whose place is not certain counts for less */
  static trades(at) { const l = at.flatMap(({ b }) => b.sure === 'weak' ? b.trades ?? [] : [...b.trades ?? [], ...b.trades ?? [], ...b.trades ?? []]); return l.length ? l : null; }
}
