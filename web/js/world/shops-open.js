// Market rows. The data marks 9,000 walls as shop fronts because the street is a bazaar, but it knows the name of only every fifth shop there.
// This file cuts the free length of such a wall into shops. Two workers run it with the same input and get the same result: the buildings leave the wall open,
// the shops module puts a shop there. AN ESTIMATE: that there are shops is in the data, how wide each one is and what it sells is not (see shops-trades.js).
// The owner's own quarter (Vikas Nagar, flag 2) is left alone: its market is in the data.
// In the owner's bazaars (shops-lanes.js) nearly every shop is open, and some have a second board on the floors above.
import { Lanes } from './shops-lanes.js';
const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const CELL = 45, MARKET = 4, NONE = { rows: [], lone: 0 }, K = (a, b) => a * 100003 + b;
export class Rows {
  /** b = footprints {xy, start, h, floors, kind, front, edge, flags, seed}, lanes = list of the bazaars */
  constructor(b, lanes) {
    this.lanes = new Lanes(lanes); this.b = b; this.grid = new Map(); const { xy, start, h, kind, edge } = b;
    for (let i = 0; i + 1 < start.length; i++) { if (h[i] < 2 || kind[i] < 1 || kind[i] > 2) continue; for (let v = start[i], end = start[i + 1]; v < end; v++) { if ((edge[v] & 5) !== 4) continue; const w = v + 1 < end ? v + 1 : start[i], x = (xy[2 * v] + xy[2 * w]) / 2, z = (xy[2 * v + 1] + xy[2 * w + 1]) / 2, k = K(Math.floor(x / CELL), Math.floor(z / CELL)), l = this.grid.get(k); l ? l.push(x, z) : this.grid.set(k, [x, z]); } }
  }
  /** number of shop walls within 45 m, itself included. One or two are single shops in a lane, not a market */
  around(x, z) { let n = 0; const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) { const l = this.grid.get(K(cx + a, cz + c)); if (l) for (let i = 0; i < l.length; i += 2) if ((l[i] - x) ** 2 + (l[i + 1] - z) ** 2 < CELL * CELL) n++; } return n; }
  /** shops without a name on building i. spots = the known ones [{e, t0, t1, floor}] or undefined.
   *  -> rows [{e, t0, t1, seed, open}] in metres along the wall, lone = bit per wall that is no market: one known shop in a house, the rest of the wall is that house */
  of(i, spots) {
    const { xy, start, h, floors, kind, front, edge, flags, seed } = this.b; if (h[i] < 2.6 || kind[i] < 1 || kind[i] > 2 || flags[i] & 2) return NONE;
    const s = start[i], n = start[i + 1] - s; let any = false; for (let e = 0; e < n; e++) if ((edge[s + e] & 5) === 4) { any = true; break; } if (!any) return NONE;
    const rows = []; let lone = 0;
    for (let e = 0; e < n; e++) {
      if ((edge[s + e] & 5) !== 4) continue; const v = s + e, w = s + (e + 1) % n, L = Math.hypot(xy[2 * w] - xy[2 * v], xy[2 * w + 1] - xy[2 * v + 1]); if (L < 2.3) continue;
      if (this.around((xy[2 * v] + xy[2 * w]) / 2, (xy[2 * v + 1] + xy[2 * w + 1]) / 2) < MARKET) { if (e < 31) lone |= 1 << e; continue; }
      // what is taken: known shops on this wall, also those the data has on a shared wall (they move to the front)
      const taken = []; let mess = false; for (const p of spots || []) { if (p.floor > 0) continue; const pe = edge[s + p.e] & 1 && front[i] !== 255 ? front[i] : p.e; if (pe === e) taken.push([Math.max(0, Math.min(p.t0, p.t1)), Math.min(L, Math.max(p.t0, p.t1))]); }
      taken.sort((a, b) => a[0] - b[0]); for (let k = 1; k < taken.length; k++) if (taken[k][0] < taken[k - 1][1] - .35) mess = true; if (mess) continue; // crowded data: the shops module shares this wall out itself
      const lane = this.lanes.at((xy[2 * v] + xy[2 * w]) / 2, (xy[2 * v + 1] + xy[2 * w + 1]) / 2, (xy[2 * w + 1] - xy[2 * v + 1]) / L, (xy[2 * v] - xy[2 * w]) / L)[0]?.b, busy = lane && lane.sure !== 'weak', from = rows.length;
      const r = rng(seed[i] ^ Math.imul(e + 1, 0x2545f491)); let t = 0; taken.push([L, L]);
      for (const [a, b] of taken) {
        const u0 = t + (t > 0 ? .06 : .04), u1 = a - (a < L ? .06 : .04), W = u1 - u0; t = Math.max(t, b); if (W < 2.15) continue;
        // a narrow gap with the door to the stairs, the way flats over shops are reached
        const stair = W > 5.6 && r() < .5 ? 1.08 + r() * .2 : 0, unit = 2.75 + r() * 1.05, m = Math.max(1, Math.round((W - stair) / unit)), g = stair ? Math.floor(r() * (m + 1)) : -1, ws = Array.from({ length: m }, () => .84 + .32 * r()), sum = ws.reduce((p, q) => p + q, 0); let x = u0;
        for (let k = 0; k < m; k++) { if (k === g) x += stair; const q = ws[k] / sum * (W - stair), c = r(); if (q >= 1.9 && c < (busy ? .985 : .91)) rows.push({ e, t0: x, t1: x + q, floor: 0, seed: (r() * 4294967295) >>> 0, open: c < (busy ? .94 : .81) }); else r(); x += q; } // every eleventh shop keeps the plain shutter of the building
      }
      if (busy && floors?.[i] > 1) for (const q of rows.slice(from)) for (let fl = 1; fl < Math.min(floors[i], 4); fl++) if (r() < (lane.floors ? .52 : .15) / (fl * .5 + .5) && !(spots || []).some(p => p.floor === fl && p.e === e && Math.min(p.t0, p.t1) < q.t1 && Math.max(p.t0, p.t1) > q.t0)) rows.push({ e, t0: q.t0, t1: q.t1, floor: fl, seed: (q.seed ^ Math.imul(fl, 0x5bd1e995)) >>> 0, open: true });
    }
    return { rows, lone };
  }
}
/** Which walls carry a shop that has its own board: places that are drawn, and the owner's signs. Shared by buildings.js and shops.js, computed once. */
const cache = new WeakMap();
export function known(ctx) {
  let c = cache.get(ctx); if (!c) cache.set(ctx, c = (async () => {
    const B = ctx.data.buildings; let drawn = p => !p.hidden; try { const d = await import('./shops-data.js'), seen = new WeakMap(), real = p => { let v = seen.get(p); if (v === undefined) { const t = d.tradeOf(p); seen.set(p, v = d.isPhysical(p, t) && d.TRADES[t]?.front !== 'none'); } return v; }; drawn = p => !p.hidden && (!!p.edit || real(p)); } catch { /* no shops: treat every place as drawn */ }
    const spots = i => { const a = []; for (const p of ctx.data.placesByBuilding.get(i) || []) if (p.e >= 0 && drawn(p)) a.push({ e: p.e, t0: p.t0, t1: p.t1, floor: p.floor | 0 }); for (const [, s] of ctx.edits.all('sign')) if (s.b === i && s.e >= 0) a.push({ e: s.e, t0: s.t0, t1: s.t1, floor: s.floor | 0 }); return a.length ? a : null; };
    let lanes = null; try { const q = await fetch('data/bazaars.json'); if (q.ok) lanes = (await q.json()).bazaars; } catch { /* without the file the market rows stay as they are */ } ctx.data.bazaars = lanes;
    return { spots, lanes, list() { const l = []; for (const i of new Set([...ctx.data.placesByBuilding.keys(), ...ctx.edits.all('sign').map(e => e[1].b)])) { const s = i >= 0 && i < B.h.length ? spots(i) : null; if (s) l.push([i, s]); } return l; } };
  })()); return c;
}
