// The people at the carts in front of the shops (world/shops-place.js puts the carts there: golgappe, tea, vegetables, fruit, ice cream): a seller behind each, customers before it and at its ends,
// men on the bench and the stools of the tea stall, now and then guests on the chairs in front of an eatery. Called by life.js for one tile as soon as its shops are there. No three.js in here.
// Nobody stands on the carriageway of a bigger road, before a wall, in a tree or in the goods of a shop: whoever finds no room does not come.
// MADE UP like the carts themselves: who they are, how many and at what hour they come. A cart goes home at the hour of its prop (`code`, world/shops-hours.js), and everybody with it.
const { sin, cos, atan2, hypot, floor, min, max, PI } = Math;
/** name of the prop -> the stall it counts as (eating: game/khana.js, sounds: city/sound*.js), what he sells (city/talk.js), height of its counter */
export const CARTS = { rehriV: ['cartveg', 'veg', 'Sabzi wala', 0.87], rehriF: ['cartfruit', 'fruit', 'Phal wala', 0.87], foodcart: ['cartchaat', 'chaat', 'Golgappe wala', 0.80], chai: ['cartchai', 'chai', 'Chai wala', 0.88], icecream: ['cartice', 'any', 'Ice cream wala', 1.05] };
const SELL = ['worker', 'man2', 'sweater', 'chacha', 'man1', 'jacket', 'elder', 'man3'], LADY = ['salwar', 'college', 'salwar2', 'pony', 'cardigan', 'saree', 'saree2'], LAD = ['lad', 'jacket', 'man2', 'man1', 'office', 'sweater', 'lad'], KID = ['boy', 'girl', 'boy', 'girl'];
const SIT = ['benchman', 'benchlad', 'benchelder', 'benchman', 'benchpaper', 'benchlad'], CLOTH = [0x3b5a7a, 0x7a2f35, 0x4a5a3c, 0x8a7346, 0x2c2f36, 0x9a5a2c, 0x5a3a5e, 0x6d6a64], UMB = [0x17181b, 0x17181b, 0x17181b, 0x5a1a20, 0x1d2a4a, 0x1f4a35, 0x7a2a52, 0x8a6a1e];
/** seen from the cart: x along it, z out to the street */
const BEHIND = [[0, -0.92], [0.42, -0.92], [-0.42, -0.92], [0, -0.80], [1.27, -0.22], [-1.27, -0.22], [1.24, 0.5], [-1.24, 0.5]];
/** places of the customers, how likely each is taken, their hours, what they have in the hand, how many are women */
const BUY = {
  foodcart: { at: [[-0.42, 0.97], [0.36, 0.99], [1.33, 0.18], [-1.35, 0.12], [1.02, 1.02], [-1.05, 0.95]], p: [0.9, 0.85, 0.75, 0.7, 0.5, 0.5], open: [15.4, 21.0], cup: 'dona', lady: 0.62 },
  chai: { at: [[-0.36, 0.97], [0.52, 1.0], [1.34, 0.95], [-1.0, 1.0]], p: [0.75, 0.7, 0.55, 0.5], open: [6.6, 11.2, 15.2, 20.8], cup: 'kulhad', lady: 0.08 },
  rehriV: { at: [[-0.40, 0.98], [0.46, 0.98], [1.34, 0.2]], p: [0.6, 0.4, 0.3], open: [9.4, 12.8, 16.4, 20.2], lady: 0.7 }, rehriF: { at: [[-0.44, 0.98], [0.42, 0.98], [-1.34, 0.2]], p: [0.45, 0.35, 0.25], open: [10.4, 13.4, 16.6, 20.6], lady: 0.4 },
  icecream: { at: [[-0.28, 0.80], [0.34, 0.82], [1.00, 0.45]], p: [0.65, 0.5, 0.35], open: [12.8, 19.2], kid: 0.8, lady: 0.5 } };
/** distance of a point from a line a b */
const off = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return hypot(ax + dx * t - x, az + dz * t - z); };
/** -> the people (and one invisible stall per cart for whoever looks for one) as things for the tile T of life.js. S = the shops of the tile, SHOP2 = half length and half width of their carts and two-wheelers */
export function cartPeople(life, S, T, hash, over, SHOP2) {
  const L = S.props ?? [], W = S.walls ?? [], out = [], TWO = [], col = life.ctx.collision, R = (x, z, n) => hash(floor(x * 10) + n * 977, floor(z * 10) - n * 131);
  for (let i = 0; i < L.length; i += 8) { const q = SHOP2[L[i]]; if (q && L[i + 2] < 0.3) TWO.push({ i, x: L[i + 1], z: L[i + 3], h: PI - L[i + 4], hl: q[0], hw: q[1] }); }
  for (let i = 0; i < L.length; i += 8) {
    const K = CARTS[L[i]]; if (!K || L[i + 2] > 0.3) continue; const X = L[i + 1], Z = L[i + 3], a = L[i + 4], code = L[i + 7] || 0, fx = sin(a), fz = cos(a), r = n => R(X, Z, n), P = (x, z) => [X + fz * x + fx * z, Z - fx * x + fz * z], E = life.g.near(X, Z, 40, []).filter(e => life.g.rank[e] >= 0), big = E.filter(e => life.g.rank[e] >= 3), small = E.filter(e => life.g.rank[e] < 3), mine = [];
    /** may somebody stand here? 0 no, 1 yes, 2 yes, at the edge of a lane: drivers have to know */
    const room = (x, z, w = 0.24) => {
      if (life.pit(x, z)) return 0; for (const [p, q] of [[0, 0], [w, 0], [-w, 0], [0, w], [0, -w]]) if (col.buildingAt(x + p, z + q) >= 0) return 0; if (life.roadGap(x, z, big) < 0.12) return 0; const g = life.roadGap(x, z, small); if (g < -0.40) return 0;
      for (let k = 0; k + 5 < W.length; k += 6) if (W[k + 4] < 1 && W[k + 5] > 0.35 && off(x, z, W[k], W[k + 1], W[k + 2], W[k + 3]) < w + 0.03) return 0; for (const q of T.fixed) if (hypot(q.x - x, q.z - z) < q.r + 0.18) return 0;
      const me = { x, z, h: 0, hl: w, hw: w }; for (const o of T.items) if (o.hw > 0 && !o.skip && !o.flock && over(o, me, 0.04)) return 0; for (const o of TWO) if (o.i !== i && over(o, me, 0.04)) return 0; for (const o of out) if (!o.ghost && hypot(o.x - x, o.z - z) < 0.52) return 0; return g < 0.05 ? 2 : 1; };
    const man = (kind, x, z, h, n, more) => { const s = r(n); const o = { n: 'folk', kind, pair: 0, second: 0, m: life.id(kind), x, y: 0, z, h, seed: s, stand: 1, k: 0.95 + 0.1 * r(n + 1), hw: 0.25, hl: 0.25, own: 1, code, ...more }; if (o.m >= 0) { out.push(o); mine.push(o); } return o; };
    // who sells
    let him = null; for (const [x, z] of BEHIND) { const [px, pz] = P(x, z); if (!room(px, pz, 0.21)) continue; him = man(SELL[floor(r(1) * SELL.length)], px, pz, atan2(fx, -fz), 2, { goods: K[1], name: K[2], sells: 1, umb: UMB[floor(r(4) * UMB.length)], cust: 0 }); break; } if (!him) continue;
    out.push({ n: K[0], m: life.id('ball'), ghost: 1, thing: true, stall: 1, own: 1, x: X, y: 0, z: Z, h: atan2(-fz, -fx), hw: SHOP2[L[i]][0], hl: SHOP2[L[i]][1], seed: r(3), top: K[3], man: him, code });
    // who buys
    const B = BUY[L[i]]; B.at.forEach(([x, z], n) => {
      if (r(10 + 5 * n) > B.p[n]) return; const [px, pz] = P(x, z), ok = room(px, pz); if (!ok) return; const kid = B.kid && r(11 + 5 * n) < B.kid, w = r(12 + 5 * n) < B.lady, list = kid ? KID : w ? LADY : LAD, kind = list[floor(r(13 + 5 * n) * list.length)], [tx, tz] = P(x * 0.35, -0.05), u = r(14 + 5 * n), H = B.open, open = H.map((v, k) => v + (k % 2 ? 0.9 : 1.1) * u - (k % 2 ? 0.7 : 0.2));
      const o = man(kind, px, pz, atan2(tx - px, -(tz - pz)) + 0.5 * (u - 0.5), 14 + 5 * n, { open, buys: 1, out: ok === 2 ? 1 : 0, sun: L[i] === 'chai' && u < 0.6 ? 0 : 1, umb: L[i] === 'chai' ? UMB[floor(u * 7.9)] : 0 }); if (kid) o.k = 0.70 + 0.2 * u; else if (B.cup && !(B.cup === 'dona' && u > 0.72)) o.cup = B.cup; him.cust++; });
    // the bench and the stools of the tea stall
    if (L[i] === 'chai') for (let k = 0; k < L.length; k += 8) { const b = L[k]; if (b !== 'bench' && b !== 'stool') continue; const bx = L[k + 1], bz = L[k + 3], D = hypot(bx - X, bz - Z); if (D > 2.4) continue; const c = L[k + 4], s = (X - bx) * sin(c) + (Z - bz) * cos(c) < 0 ? -1 : 1, h = b === 'bench' ? atan2(sin(c) * s, -cos(c) * s) : atan2(X - bx, -(Z - bz)); for (const q of b === 'bench' ? [-0.33, 0.33] : [0]) sit(bx + cos(c) * q, bz - sin(c) * q, h, b === 'bench' ? -0.005 : -0.015, 0.62, [6.8, 11.0, 15.4, 20.6], code, 'kulhad'); }
    for (const o of mine) life.walkers.renew(o.x - 0.6, o.z - 0.6, o.x + 0.6, o.z + 0.6);
  }
  // the chairs in front of an eatery
  for (let i = 0; i < L.length; i += 8) if (L[i] === 'chair' && L[i + 2] < 0.3) sit(L[i + 1], L[i + 3], atan2(sin(L[i + 4]), -cos(L[i + 4])), -0.015, 0.42, [12.2, 15.2, 18.8, 22.0], L[i + 7] || 0);
  /** somebody who sits: x, z = the seat, y = its height against the bench the models were made for */
  function sit(x, z, h, y, p, open, code, cup) { if (R(x, z, 61) > p) return; const kind = SIT[floor(R(x, z, 62) * SIT.length)], m = life.id(kind), u = R(x, z, 63); if (m < 0) return; const o = { n: kind, m, person: 1, own: 1, sun: 1, x, y, z, h: h + 0.24 * (u - 0.5), seed: R(x, z, 64), hw: 0.28, hl: 0.30, k: 0.96 + 0.06 * u, open: open.map((v, k) => v + (k % 2 ? 1 : 0.9) * u - 0.4), code, col: CLOTH[floor(u * 97) % 8], col2: CLOTH[floor(u * 991) % 8] }; if (cup && kind === 'benchman') o.cup = cup; out.push(o); }
  return out;
}
