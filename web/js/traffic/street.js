// The street somebody is in. The people and vehicles of a quarter spread over all its lanes, and nearly all of them are behind the houses: who rode through a lane met two vehicles per kilometre.
// So the lane he is in, with what goes straight on from it, gets more of them, the lanes beside it a few more; the total hardly grows. Bigger roads stay as they are.
// In a bazaar the same for the people: the crowd belongs into the street he rides through, and into the next one before he turns into it. No three.js: the tests use it in node.
const { abs, min } = Math, FAR = 280, CARS = 6, NEXT = 2, PEOPLE = 3.8, CROWD = 4.5, BEHIND = 0.25, SOON = 95;
export class Street {
  constructor(graph) { this.g = graph; this.own = new Set(); this.shops = new Set(); /* the street of a bazaar he is in */ this.lane = this.baz = false; this.i = -1; }
  /** he is on road i now; -1 = beside every road: then the last one counts */
  at(i) {
    if (!(i >= 0) || i === this.i) return; const g = this.g; this.i = i; this.own.clear(); this.shops.clear(); this.lane = this.small(i); this.baz = !this.lane && !!g.bazaar?.of(i); if (!this.lane && !this.baz) return; const O = this.baz ? this.shops : this.own; O.add(i);
    for (let d of [2 * i, 2 * i + 1]) for (let l = 0, k = 0; l < FAR && k < 40; k++) { d = this.on(d); if (d < 0 || O.has(d >> 1)) break; O.add(d >> 1); l += g.E[d >> 1].len; }
  }
  small(i) { const g = this.g, r = g.rank[i], e = g.E[i]; return r >= 0 && r <= 2 && !e.elev && !e.bridge && !g.bazaar?.of(i); }
  /** the lane that goes straight on after d, -1 = none */
  on(d) { const g = this.g, n = g.head(d); let best = 0.7, out = -1; for (let k = g.at[n]; k < g.at[n + 1]; k++) { const q = g.leave[k]; if (q === (d ^ 1) || !(this.baz ? g.bazaar.of(q >> 1) : this.small(q >> 1))) continue; const t = abs(g.turn(d, q)); if (t < best) { best = t; out = q; } } return out; }
  /** how many times the usual number of vehicles on road i. In narrow lanes two can not pass each other: no more there */
  cars(i) { if (!this.lane || !this.small(i)) return 1; const room = min(1, (this.g.E[i].w - 4.2) / 1.6); return room > 0 ? 1 + room * ((this.own.has(i) ? CARS : NEXT) - 1) : 1; }
  /** and of people on foot; far = metres from him to that part of the road */
  people(i, far = 0) { if (this.g.bazaar?.of(i)) return this.shops.has(i) ? CROWD : this.baz ? BEHIND : far < SOON ? CROWD : 1; return this.lane && this.own.has(i) ? PEOPLE : 1; }
}
