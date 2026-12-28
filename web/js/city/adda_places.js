// Who stands, sits and walks where at the railway station, at the two bus stands and at the court: places and ways, nothing that moves. The numbers of the buildings come from world/landmarks_lines.js. The ways were tried out with the walls of the game (data/work/team/main/tests/adda_ways.js).
// place(kind, seats, parked) -> { spots: [{ x, y, z, h, p = how likely, role, kind, lug, two }], flows: () => [way there, way back], calls }. A way = [[x, z, exact], ..]: exact = to be hit on the spot (doors, stairs), otherwise somebody may pass beside it.
import { PY, P1W, P2W, P2E, HALL, OLD, xAt, c1, c2 } from '../world/landmarks_lines.js';
const { sin, cos, min, max, abs, floor, PI } = Math, W = -PI / 2, E = PI / 2;
/** always the same number 0..1 for the same two numbers */
export const hash = (a, b = 0) => { const v = sin(a * 12.9898 + b * 78.233 + 3.7) * 43758.5453; return v - floor(v); };
// ---------------------------------------------------------------------------------------------------------------- the station
const half = z => (xAt(P2E, z) - xAt(P2W, z)) / 2, east1 = z => c1(z) + 2.45, west1 = z => xAt(P1W, z) + 1.3, isle = (z, s) => c2(z) + s * min(3.1, half(z) - 0.9);
/** from the arches of the forecourt through the entrance and up the ramp to platform 1 */
const ENTER = [[-484.5, -50.3], [-492.4, -50.3, 1], [-499, -51.6], [-508, -53.2], [-520, -55.2], [-534, -56.0], [-547, -53.4], [-556.6, -52.9, 1], [-562.8, -52.65, 1], [-564.7, -52.65, 1], [-567.5, -53.2], [-577.2, -53.2], [-580.2, -53.6]];
/** over the foot bridge to the island platform */
const OVER = [[-580.3, -58.2], [-576.6, -60.4], [-576.3, -62.8, 1], [-576.3, -73.3, 1], [-576.5, -75.4, 1], [-588, -75.8], [-601.6, -75.4, 1], [-601.8, -73.3, 1], [-601.8, -61.7, 1], [-601.8, -59.8]];
const span = (f, a, b, step = 22) => { const n = max(1, Math.ceil(abs(b - a) / step)), o = []; for (let i = 0; i <= n; i++) { const z = a + (b - a) * i / n; o.push([f(z), z]); } return o; };
/** to somewhere on platform 1: behind the benches as far as the building goes, then along the edge */
const to1 = z => z < -4 ? [...ENTER, ...span(east1, -50, z), [xAt(P1W, z) + 1.6, z]] : [...ENTER, ...span(east1, -50, -5.4), [west1(-5.4), -5.4], ...span(west1, 0, z)];
const to2 = (z, s) => [...ENTER, ...OVER, ...span(q => isle(q, s), -56, z)];
export const over = (z, s) => [...span(q => isle(q, s), -56, z)].reverse().concat([...OVER].reverse(), [...ENTER].reverse());
function station(seats, parked, R) {
  const spots = [], crowd = (z, m, w) => Math.exp(-(((z - m) / w) ** 2)), at = (x, y, z, h, o) => spots.push({ x, y, z, h, p: 1, role: 'stand', ...o });
  // platform 1: between the benches near the edge, looking to the rails or along them; the island on both sides
  for (let k = -9; k < 21; k++) { const z = k < 9 ? -70 + 7.6 * (k + 0.5) : -1 + 7.6 * (k - 8.6), b = seats.some(q => abs(q.z - z) < 1.3 && abs(q.x - c1(z)) < 2); if (z < -145 || z > 150 || abs(z + 76) < 7 || abs(z + 55) < 3) continue; at(xAt(P1W, z) + 1.65 + 0.3 * hash(k, 1), PY, z + (b ? 1.6 : 0), W + 0.9 * (hash(k, 2) - 0.5), { p: 0.35 + 0.6 * crowd(z, -35, 55), lug: 0.4, two: hash(k, 3) < 0.45 }); }
  for (let k = 0; k < 40; k++) for (const s of [-1, 1]) { const z = -58 + 8.3 * k + 3 * s; if (z > 262 || abs(z + 66) < 8) continue; at(c2(z) + s * (half(z) - 1.7 - 0.4 * hash(k, 4 + s)), PY, z, s * PI / 2 + 0.9 * (hash(k, 6 + s) - 0.5), { p: 0.26 + 0.5 * crowd(z, -10, 65), lug: 0.4, two: hash(k, 9 + s) < 0.4 }); }
  // those who wait for the night train on a sheet; sleepers under a blanket, most of them at night
  for (const [x, z, h] of [[c1(-57) + 2.3, -58.6, 1.4], [c1(16) + 2.6, 15.6, -1.2], [c1(52) + 1.6, 51, 2.7], [c2(14), 14, 1.6], [c2(112), 111, -0.4]]) at(x, PY, z, h, { p: 0.6, role: 'family', kind: 'parivar', still: true });
  for (const [x, z, h, d] of [[east1(-31.8) + 0.9, -31.8, 0.05, 0.35], [east1(-24) + 0.9, -24.4, 3.1, 0.1], [east1(-16.6) + 0.9, -16.6, 0, 0.2], [c1(33) + 2.2, 33, 0.1, 0.3], [c1(47) + 2.4, 46, 3.2, 0.1], [c1(75) + 1.0, 75.4, 0.1, 0.1], [c2(-14), -13.6, 0.05, 0.2], [c2(1), 1, 3.1, 0.1], [c2(70), 70, 0, 0.3], [c2(86), 86.4, 3.2, 0.1], [-574.15, -66.5, 0, 0.1], [c1(-108) + 1.9, -108, 0.1, 0.2]]) at(x, PY, z, h, { p: d, night: 0.85, role: 'sleep', kind: hash(x, z) < 0.5 ? 'sota' : 'sota2', still: true });
  // porters where the passage comes out and before the door, the ticket examiner, two who sell tea, a man of the railway police
  for (const [x, y, z, h] of [[-580.8, PY, -47.4, 2.2], [-581.5, PY, -46.2, 0.8], [-558.3, 0.07, -50.6, 1.7]]) at(x, y, z, h, { role: 'kuli', kind: 'kuli', p: 0.95 });
  at(east1(-40), PY, -40, PI, { role: 'tt', kind: 'tt', walk: span(east1, -57, -8, 12), name: 'TT' }); at(east1(-12), PY, -12, PI, { role: 'chai', kind: 'worker', walk: [...span(east1, -55, -5.4, 12), [west1(-5.4) + 0.5, -5.4], ...span(west1, 0, 88, 14)], name: 'Chai wala' }); at(isle(30, 1), PY, 30, 0, { role: 'chai', kind: 'man3', walk: span(q => isle(q, 1), -52, 150, 14), name: 'Chai wala' }); at(-566.5, 0.02, -46.4, E, { role: 'guard', kind: 'sipahi', p: 0.9, name: 'Sipahi' }); at(isle(10, -1), PY, 10, 0, { role: 'guard', kind: 'sipahi', walk: span(q => isle(q, -1), -50, 110, 16), name: 'Sipahi', p: 0.9 });
  // on the forecourt, along the wall that is painted like a coach, along the south wing and before the arch
  for (let k = 0; k < 7; k++) { const z = -31.5 - 2.3 * k, u = -21 + 3.6 * k; at(-561.6 + 1.4 * hash(k, 21), 0.02, z, E + 1.6 * (hash(k, 22) - 0.5), { p: 0.6, lug: 0.5, two: hash(k, 23) < 0.5 }); at(-561.9 + 1.6 * hash(k, 24), 0.02, u, E + 1.8 * (hash(k, 25) - 0.5), { p: 0.4, lug: 0.3, two: hash(k, 26) < 0.5 }); at(-552 + 5.5 * hash(k, 27), 0.02, -47.6 + 2.1 * (k % 3) - 9.5 * (k % 2), 6.28 * hash(k, 28), { p: 0.55, lug: 0.35, two: hash(k, 29) < 0.6 }); }
  for (const v of parked) if (/^(auto|erick)$/.test(v.type)) at(...beside(v, 1, 0.5, 0.2), { p: 0.75, role: 'auto', name: 'Auto wala' });
  const goal = () => { const a = R(); if (a < 0.45) return to1(R() < 0.6 ? -70 + 7.6 * (3.5 + floor(R() * 6)) : 10 + 90 * R()); return to2(-50 + 130 * R() * R(), R() < 0.5 ? 1 : -1); };
  return { spots, wait: 'addawait', way: goal, gap: [3.5, 8], most: 13, porters: true, ear: { x: -583.9, y: PY + 3.3, z: -38 } };
}
/** the ground beside a parked vehicle: side 1 = to its right, k = that far from it, f = metres in front of the middle; he looks away from the vehicle */
const SIZE = { auto: [2.66, 1.32], erick: [2.8, 1.02], crick: [2.46, 1.1], bus: [10.7, 2.52] };
function beside(v, side, k, f) { const s = sin(v.heading), c = -cos(v.heading), u = side * ((SIZE[v.type]?.[1] ?? 1.7) / 2 + k); return [v.x + s * f - c * u, v.y ?? 0, v.z + c * f + s * u, v.heading + side * E]; }
// ---------------------------------------------------------------------------------------------------------------- the bus stands
const frame = H => { const c = cos(H.a), s = sin(H.a); return (x, z) => [H.x + x * c + z * s, H.z - x * s + z * c]; };
function newbus(seats, parked, R) {
  const spots = [], P = frame(HALL), F = HALL.f, at = (x, z, h, o) => { const [X, Z] = P(x, z); spots.push({ x: X, y: F, z: Z, h, p: 1, role: 'stand', ...o }); }, bay = i => -43.85 + 4.878 * i + 2.44, full = [0, 1, 8, 10, 12, 15];
  for (const i of full) { // the conductor calls beside the door of his bus (left side, in front), those who want to get in stand in a row before him
    const z = bay(i); at(HALL.w + 0.9, z + 1.85, W, { role: 'bus', kind: 'kandaktar', y: 0, name: 'Conductor' }); spots[spots.length - 1].y = 0; for (let k = 0; k < 5; k++) at(HALL.w - 1.2 - 0.72 * k, z + 1.75 + 0.22 * (hash(i, k) - 0.5), E + 0.4 * (hash(k, i) - 0.5), { p: 0.75 - 0.1 * k, lug: 0.2 }); }
  for (let i = 0; i < 18; i++) if (!full.includes(i)) { at(9.0 + 1.6 * hash(i, 1), bay(i) + 1.5 * (hash(i, 2) - 0.5), E + 2.2 * (hash(i, 3) - 0.5), { p: 0.4, lug: 0.5, two: hash(i, 4) < 0.4 }); at(-2.6, bay(i) + 0.8, E + 2 * (hash(i, 5) - 0.5), { p: 0.25, lug: 0.3 }); }
  for (const [x, z, h] of [[8.8, bay(3), 0.6], [5.0, bay(13), 2.4]]) at(x, z, h, { p: 0.7, role: 'family', kind: 'parivar', still: true }); for (const [x, z] of [[-3.2, bay(5)], [-3.2, bay(11)], [5.2, bay(16)], [1.9, bay(17)]]) at(x, z, 0.02, { p: 0.06, night: 0.8, role: 'sleep', kind: 'sota', still: true });
  { const lane = [-40, -28, -16, -4, 8, 20, 32, 40].map(z => P(1.85, z)); at(1.85, -10, 0, { role: 'chai', kind: 'worker', walk: lane, name: 'Chai wala' }); } for (const [x, z, h] of [[-23.6, 0.9, -1.4], [-24.4, 3.0, -1.8], [-23.3, 5.6, -1.2]]) { at(x, z, h, { role: 'auto', kind: 'man2', p: 0.9, name: 'Auto wala' }); spots[spots.length - 1].y = 0; }
  for (let k = 0; k < 9; k++) { at(-14.6 - 5.2 * hash(k, 31), 0.6 + 6.2 * hash(k, 32), W + 2 * (hash(k, 33) - 0.5), { p: 0.55, lug: 0.5, two: hash(k, 34) < 0.45 }); spots[spots.length - 1].y = 0; }
  const IN = [P(-31, 3.2), P(-21, 3.3), P(-13.5, 3.3), P(-8, 3.3), P(-2.4, 3.2), P(1.85, 3.2)], way = () => { const i = R() < 0.7 ? full[floor(R() * full.length)] : floor(R() * 18), z = bay(i), door = full.includes(i); return [...IN, P(1.85, z + 1.7), P(6, z + 1.75), P(HALL.w - 0.8, z + 1.75), ...(door ? [P(HALL.w + 1.55, z + 1.62)] : [])]; };
  return { spots, wait: 'addabaith', way, gap: [3, 7], most: 11 };
}
function oldbus(seats, parked, R) {
  const spots = [], P = frame(OLD), at = (x, z, h, o) => { const [X, Z] = P(x, z); spots.push({ x: X, y: OLD.f, z: Z, h: h + 0.068, p: 1, role: 'stand', ...o }); };
  for (let k = 0; k < 9; k++) for (const s of [-1, 1]) at(-25 + 6.1 * k, s * (11.7 - hash(k, s)), s > 0 ? PI + hash(k, 3) - 0.5 : hash(k, 4) - 0.5, { p: 0.22, lug: 0.2, two: hash(k, 5 + s) < 0.5 });
  for (const [x, z, d] of [[-13, 7.4, 0.5], [2, 7.3, 0.2], [14, -7.4, 0.4], [-7, -7.3, 0.1]]) at(x, z, E, { p: d, night: 0.9, role: 'sleep', kind: hash(x, z) < 0.5 ? 'sota' : 'sota2', still: true }); at(22, 7.6, 2.6, { p: 0.8, role: 'family', kind: 'parivar', still: true });
  at(0, 8.0, E, { role: 'chai', kind: 'chacha', walk: [-24, -12, 0, 12, 24].map(x => P(x, 8.0)), name: 'Chai wala' }); const way = () => { const s = R() < 0.6 ? 1 : -1; return [...(s > 0 ? [[-31, 11.25], [-20, 11.25]] : [[-24, -17.5], [-23.8, -13.6], [-21, -11.25]]), ...[-8, 4, 16, 30].map(x => [x, s * 11.25])].map(q => P(...q)); }; // on the north side round the cars that are parked before the west end
  return { spots, wait: 'addabaith', way, gap: [9, 20], most: 4 };
}
// ---------------------------------------------------------------------------------------------------------------- the court: advocates in black coats and those they defend, in front of the east side. Only while it sits
function court(seats, parked, R) {
  const spots = []; for (let k = 0; k < 26; k++) { const z = -1452 + 5.2 * (k % 15) + 1.5 * hash(k, 1), x = (k < 15 ? -219.6 : -213.2) - 1.8 * hash(k, 2); spots.push({ x, y: 0.02, z, h: 6.28 * hash(k, 3), p: 0.7, role: k % 3 === 1 ? 'client' : 'vakeel', kind: k % 3 === 1 ? undefined : 'tt', name: k % 3 === 1 ? undefined : 'Vakeel sahab', two: k % 3 !== 1 && hash(k, 4) < 0.75, client: true }); }
  const way = () => { const z = -1440 + 40 * R(); return [[-206, -1476 + 5 * R()], [-213.6, -1466], [-218.4, z], [-219, -1392], [-226, -1373.5], [-244, -1372.8], [-250.7, -1374.5], [-250.7, -1384.6, 1]]; };
  return { spots, wait: 'addacourt', way, gap: [6, 14], most: 6, coats: 0.45 };
}
export const PLACES = { station, newbus, bus: oldbus, court };
/** the three places on a bench. A person sits with his back to the backrest */
export const seatOf = (q, k) => ({ x: q.x + (k - 1) * 0.60 * cos(q.a), y: q.y, z: q.z - (k - 1) * 0.60 * sin(q.a), h: PI - q.a });
