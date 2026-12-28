// The posts of the traffic signs (data/signs.json) as things that stand in the way: of people, parked vehicles, stalls and the bike. Drawn by world/street_signs.js. No three.js in here.
const { sin, cos } = Math, D = Math.PI / 180;
/** [kind, x, z, degrees, more] -> {k, x, z, h (the way the sign looks, radians), w = width of a board on two posts, ...} */
export const readSigns = data => data.signs.map(([k, x, z, h, o]) => ({ k: data.kinds[k], x, z, h: h * D, ...(o ?? {}) }));
const legs = s => { const e = s.w * (s.w > 2 ? 0.38 : 0.36), c = cos(s.h) * e, q = sin(s.h) * e; return [[s.x + c, s.z + q], [s.x - c, s.z - q]]; };
/** what people walk round: [x, z, radius] */
export function posts(s) {
  if (s.k === 'shelter') { const o = [], c = cos(s.h), q = sin(s.h); for (const a of [-1.8, -0.6, 0.6, 1.8]) for (const b of [0.55, 0.05]) o.push([s.x + c * a - q * b, s.z + q * a + c * b, 0.5]); o.push([s.x + c * 2.6 + q, s.z + q * 2.6 - c, 0.2]); return o; }
  if (s.k === 'stone') return [[s.x, s.z, 0.35]]; if (s.w) return legs(s).map(([x, z]) => [x, z, 0.2]); return [[s.x, s.z, 0.2]];
}
/** segments for core/collision.js: x0, z0, x1, z1, from height, to height */
export function walls(s) {
  const W = [], c = cos(s.h), q = sin(s.h), dot = (x, z, r, y) => W.push(x - r, z, x + r, z, 0, y, x, z - r, x, z + r, 0, y), B = (a, b) => [s.x + c * a - q * b, s.z + q * a + c * b];
  if (s.k === 'shelter') { W.push(...B(-2.05, 0.7), ...B(2.05, 0.7), 0, 2.5, ...B(-1.8, 0.2), ...B(1.8, 0.2), 0, 0.6); for (const [a, b] of [[-2.05, -0.55], [2.05, -0.55], [2.6, -1]]) dot(...B(a, b), 0.05, 2.5); }
  else if (s.k === 'stone') W.push(...B(-0.27, 0), ...B(0.27, 0), 0, 0.95, ...B(0, -0.11), ...B(0, 0.11), 0, 0.95); else if (s.w) for (const [x, z] of legs(s)) dot(x, z, 0.045, 2.2); else dot(s.x, s.z, 0.045, 2.6); return W;
}
