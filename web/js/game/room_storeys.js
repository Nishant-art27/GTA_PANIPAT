// More than one floor behind a door: flights of stairs, escalators, the hole they come up through, the storey above. Mixed into Plan (rooms.js). Numbers only, no three.js.
// A flight belongs to the storey it starts on. (u, d) = middle of its foot, t = the way up as a quarter turn (0 to the street, 1 right, 2 into the house, 3 left). See data/work/flow/ROOMS_API.md.
export const SLAB = 0.18, HEAD = 2.05, DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const { max, min, ceil } = Math;
export const STOREYS = {
  /** height from this floor to the next one */
  get rise() { return this.H + SLAB; },
  /** kind: 'stairs' | 'escalator'. o: { L length on the ground, down: an escalator that runs down, over: the flight of the storey below it lies on, wall: 'l' | 'r' | 'lr' sides without a railing }. -> the flight, or null when it does not fit */
  flight(kind, u, d, t, w = 1.0, o = {}) {
    const esc = kind === 'escalator', rise = this.rise, L = o.L ?? rise * (esc ? 1.75 : 1.22), [a, b] = DIR[t & 3], f = this.foot(u + a * L / 2, d + b * L / 2, w, L, t), s0 = max(0.02, (this.H - HEAD) / rise * L), part = (p, q) => this.foot(u + a * (p + q) / 2, d + b * (p + q) / 2, w, q - p, t), low = part(-0.95, 0), top = part(L, L + 1.05);
    if (!this.within(f) || !this.within(part(-0.85, L + 0.9)) || (this.q.max ?? this.q.floors ?? 1) <= this.level + 1) return null; const under = o.over?.solid, S = this.solids.filter(s => s !== under); if (this.hits(f, S, -0.005) || this.hits(low, S, -0.02) || this.hits(f, this.keep)) return null;
    const it = { n: esc ? 'escalator' : 'stairs', u: (f[0] + f[1]) / 2, d: (f[2] + f[3]) / 2, t, w, l: L, h: rise, o: { must: true, down: !!o.down, wall: o.wall ?? '', seed: 3, c: o.c }, f }, F = { kind, u, d, t, w, L, rise, f, s0, hole: part(s0, L), move: esc ? (o.down ? -1 : 1) : 0, stack: !!o.over, n: ceil(rise / 0.19), foot: [u - a * 0.5, d - b * 0.5], top: [u + a * (L + 0.55), d + b * (L + 0.55)], low, land: top };
    this.items.push(it); this.solids.push([...f, rise, it, 'flight']); this.keep.push(low); if (!o.down || !esc) (this.goals ??= []).push([F.foot, ...[-0.2, 0, 0.2].map(k => [F.foot[0] + b * k, F.foot[1] + a * k])]); this.flights.push(F); return F;
  },
  /** the floor above, furnished by fn(Q, KIT) like any room. Call it after the flights that lead up. o: { H, open }. -> Q */
  storey(fn, o = {}) {
    if (!this.flights.length || this.next) return null; const k = this.level + 1, q = { ...this.q, H: o.H ?? this.q.H2 ?? this.H, seed: this.q.seed + k * 7919 | 0, open: o.open ?? [], cnt: null, front: 'up', door: [-9, -8.4], from: this }; this.next = new this.constructor(q); this.next.kind = this.kind; fn(this.next, this.kit); return this.next;
  },
  /** what a storey above the ground starts with, instead of the door */
  arrive() {
    const { from } = this.q; this.level = from.level + 1; this.base = from.base + from.rise; this.kit = from.kit; this.holes = []; this.side = from.side; this.hinge = 1; this.shallow = true; this.need = 0.2; this.open = 1; const up = from.flights.find(f => f.move >= 0) ?? from.flights[0]; this.spawn = [...up.top];
    for (const f of from.flights) { this.holes.push(f.hole); const it = { n: 'holerail', u: (f.hole[0] + f.hole[1]) / 2, d: (f.hole[2] + f.hole[3]) / 2, t: f.t, w: f.w, l: f.L - f.s0, h: 1.0, o: { free: true, must: true, wall: f.wall } }; f.solid = [...f.hole, 1.0, it, 'hole']; this.items.push(it); this.solids.push(f.solid); this.keep.push(f.land); }
  },
  /** nothing hangs in the air over a hole in the ceiling */
  clear() { const H = this.flights.map(f => f.hole), over = (u, d, m) => H.some(h => u > h[0] - m && u < h[1] + m && d > h[2] - m && d < h[3] + m); if (!H.length) return; this.items = this.items.filter(i => !(i.y === this.H && over(i.u, i.d, 0.65))); const L = this.lamps.filter(l => !over(l.u, l.d, 0.1)); if (L.length) this.lamps = L; if (this.extra) this.extra = this.extra.filter(l => !over(l.u, l.d, 0.1)); },
  /** the flights go again, when the floor above came to nothing */
  flat() { this.next = null; const its = this.solids.filter(s => s[6] === 'flight').map(s => s[5]); this.items = this.items.filter(i => !its.includes(i)); this.solids = this.solids.filter(s => s[6] !== 'flight'); this.flights = []; },
  /** something one can use there with E: act = name of what happens (inside.js acts), prompt = what the line says, r = how near. o goes along to whoever handles it */
  use(act, u, d, prompt, o = {}) { this.uses.push({ act, u, d, prompt, r: 1.15, ...o }); },
  /** somebody who really sits on a chair, a bench or a bed that stands there (seat = its height). He can get up and walk */
  seated(m, u, d, t, o = {}) { const p = { m, u, d, t, seat: 0.45, ...o }; if (u < 0.1 || d < 0.1 || u > this.W - 0.1 || d > this.D - 0.1) return null; this.people.push(p); return p; },
  /** can one stand within r of this place? Looks at the cells of the way (10 cm), from the inside out along the rows */
  touch(u, d, r) { const { grid: g, nu, nd } = this.way, C = 0.1, e = r * r; for (let j = max(0, Math.floor((d - r) / C)), J = min(nd - 1, Math.floor((d + r) / C)); j <= J; j++) { const y = (j + 0.5) * C - d, k = e - y * y; if (k <= 0) continue; const x = Math.sqrt(k); for (let i = max(0, ceil((u - x) / C - 0.5)), I = min(nu - 1, Math.floor((u + x) / C - 0.5)); i <= I; i++) if (g[j * nu + i] === 2) return true; } return false; },
  /** a lamp exactly there: for halls with many rooms, where every room needs its own. At most twelve count for the light of one storey */
  lampAt(kind, u, d, o = {}) { this.lamps.push({ kind, u, d, y: this.H - (o.drop ?? 0.06), len: kind === 'tube' ? 1.15 : 0.5, t: 0, ...o }); this.near = true; },
};
/** rectangle minus holes -> rectangles [u0, u1, d0, d1] */
export function cut(r, holes) { let L = [r]; for (const h of holes) { const o = []; for (const [a, b, c, e] of L) { const u0 = max(a, h[0]), u1 = min(b, h[1]), d0 = max(c, h[2]), d1 = min(e, h[3]); if (u1 <= u0 || d1 <= d0) { o.push([a, b, c, e]); continue; } if (d0 > c) o.push([a, b, c, d0]); if (e > d1) o.push([a, b, d1, e]); if (u0 > a) o.push([a, u0, d0, d1]); if (b > u1) o.push([u1, b, d0, d1]); } L = o; } return L; }
/** height above the foot of a flight at s metres along it */
export const climb = (f, s) => f.move ? min(f.rise, max(0, s) / f.L * f.rise) : min(f.rise, (Math.floor(max(0, s) / f.L * f.n) + 1) * f.rise / f.n);
/** how far along the flight and how far beside its middle a place is */
export const onFlight = (f, u, d) => { const [a, b] = DIR[f.t & 3], x = u - f.u, y = d - f.d; return [x * a + y * b, Math.abs(x * b - y * a)]; };
