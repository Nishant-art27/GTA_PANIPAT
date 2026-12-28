// Where a room lies: from a door that is drawn on a house to the rectangle behind it. Numbers only, shared by the game (inside.js) and by pipeline/check_rooms.mjs.
// The rectangle always stays inside the outline of its own house and clear of the houses beside it. Frame of a front: origin = its left end seen from the street, u to the right, d into the house.
import { rng, hasRoom } from './rooms.js';
import { EXTENT } from './room_extent.js';
const { min, max, abs, round, floor, log2 } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** what a door is known by, also in a saved game: its place, never the number of its house */
export const keyOf = (x, z, nx, nz) => `${round(x * 10)}_${round(z * 10)}_${round(Math.atan2(nx, -nz) * 10)}`;
const hash = (x, z) => { let h = Math.imul(round(x * 20) ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(round(z * 20) + 77, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0xc2b2ae35); return (h ^ h >>> 13) >>> 0; };
/** the walls round a door in its own frame: [u0, d0, u1, d1, own]* */
function walls(B, C, house, x, z, nx, nz, r) {
  const E = [], add = (i, own) => { for (let a = B.start[i], e = B.start[i + 1], v = a; v < e; v++) { const w = v + 1 < e ? v + 1 : a, p = B.xy[2 * v] - x, q = B.xy[2 * v + 1] - z, s = B.xy[2 * w] - x, t = B.xy[2 * w + 1] - z; E.push([p * nz - q * nx, -(p * nx + q * nz), s * nz - t * nx, -(s * nx + t * nz), own]); } };
  add(house, 1); for (const i of C.around(x - nx * r / 2, z - nz * r / 2, r)) if (i !== house && B.h[i] > 0.5) add(i, 0); return E;
}
/** how deep the strip a..b goes before a wall crosses it. t: thickness of the own walls */
function depth(E, a, b, t) {
  let D = 1e9; for (const [u0, d0, u1, d1, own] of E) { const lo = own ? a - t + 0.02 : a + 0.05, hi = own ? b + t - 0.02 : b - 0.05; let p = u0, q = d0, s = u1, w = d1; if (p > s) { p = u1; q = d1; s = u0; w = d0; } if (s <= lo || p >= hi) continue; const k = s - p > 1e-6 ? (w - q) / (s - p) : 0; const e0 = p < lo ? q + k * (lo - p) : q, e1 = s > hi ? q + k * (hi - p) : w, top = max(e0, e1), low = min(e0, e1); if (top < 0.3) continue; D = min(D, max(0, low) - (own ? t : 0.02)); }
  return D;
}
/** the best rectangle behind the opening [u0, u1]: o = { lo, hi: how far to the left and right at most, w: widest, d: deepest, t: thickness of the walls }. -> { a, b, D } or null */
export function fit(E, u0, u1, o) {
  const t = o.t ?? 0.12, pad = o.pad ?? 0.12, lo = max(o.lo, u1 + pad - o.w), hi = min(o.hi, u0 - pad + o.w); E = E.filter(e => max(e[0], e[2]) > lo - 0.3 && min(e[0], e[2]) < hi + 0.3 && max(e[1], e[3]) > 0.3 && min(e[1], e[3]) < o.d + 0.3); // only walls that can matter
  const L = new Set([lo]), R = new Set([hi]), put = (S, v) => S.add(round(v * 20) / 20); for (let u = u0 - pad; u > lo; u -= 0.6) put(L, u); for (let u = u1 + pad; u < hi; u += 0.6) put(R, u); for (const e of E) for (const u of [e[0], e[2]]) { const k = e[4] ? t : 0.03; if (u + k < u0 - pad && u + k > lo) L.add(u + k); if (u - k > u1 + pad && u - k < hi) R.add(u - k); }
  let best = null; for (const a0 of L) { const a = max(a0, o.lo); if (a > u0 - pad + 0.03 && a > u0 - 0.04) continue; for (const b0 of R) { const b = min(b0, o.hi), w = b - a; if (b < u1 + pad - 0.03 && b < u1 + 0.04 || w > o.w + 0.01 || w < 1.5 || best && w * o.d < best.s) continue; const D = min(o.d, depth(E, a, b, t)); if (D < 1.9) continue; const s = w * D * (1 - 0.16 * min(3, abs(log2(D / w / 1.35)))); if (!best || s > best.s + 1e-6) best = { a, b, D, s }; } } return best;
}
const big = /^(supermarket|mall|banquet|cinema|hospital|hotel|autodealer|furniture|gurudwara|temple|mosque|church|factory|college)$/;
/** the openings of a front as shops-geom.js draws them, in metres from the left end of the front: [u0, u1, top, bottom]*, the one to go through and what stands in it. f = one entry of the job 'fronts' */
export function openings(f) {
  const W = f.W, p = f.step ?? 0.15, h = f.oh - p; if (f.arch === 'atm') { const u = (W - f.sw) / 2; return { front: 'atm', open: [[u + 0.16, u + f.sw - 0.16, h]], door: [u + 0.16, u + f.sw - 0.16], lo: u, hi: u + f.sw }; }
  if (f.arch === 'gate') { const g = clamp(W * 0.42, 1.8, 4.4), u = (W - g) / 2, c = W / 2, glass = /hospital|hotel|banquet|mall|cinema|college/.test(f.trade), w = min(g, glass ? 1.7 : 2.2) / 2; return { front: glass ? 'glass' : 'gate', open: glass ? [...(g > 2.2 ? [[u, c - w, h + 0.05, 0]] : []), [c - w, c + w, h + 0.05], ...(g > 2.2 ? [[c + w, u + g, h + 0.05, 0]] : [])] : [[u, u + g, h + 0.05]], door: [c - w, c + w] }; }
  if (f.arch === 'glass') { const pw = clamp(W * 0.055, 0.1, 0.32), n = max(1, round((W - 2 * pw) / 1.25)), bw = (W - 2 * pw) / n, [d0, d1, sill] = f.door ?? [pw, pw + bw, 0.3], open = []; for (let i = 0; i < n; i++) { const a = pw + i * bw, own = abs(a - d0) < 0.05; open.push(own ? [a, a + bw, h] : [a, a + bw, h, max(0, sill)]); } const merged = []; for (const o of open) { const l = merged.at(-1); if (o.length > 3 && l?.length > 3) l[1] = o[1]; else merged.push([...o]); } return { front: 'glass', open: merged, door: [d0, d1] }; }
  const garage = f.arch === 'garage', n = max(1, round(W / (garage ? 4.2 : 3.3))), pw = clamp(W * 0.045, 0.09, 0.22), bay = (W - pw) / n, open = []; let best = null; for (let i = 0; i < n; i++) { const a = i * bay + pw, b = (i + 1) * bay, c = f.cnt?.find(q => q[0] < b && q[1] > a); open.push([a, b, h]); for (const [s, e] of c ? [[a, c[0]], [c[1], b]] : [[a, b]]) if (e - s > 0.55) { const v = min(e - s, 2.4) - abs((s + e) / 2 - W / 2) * 0.05; if (!best || v > best.v) best = { v, a: s, b: e }; } }
  const flap = !best; if (flap) { const o = open[floor(n / 2)]; best = { a: o[0], b: o[1] }; } return { front: garage ? 'garage' : 'shutter', open, door: [best.a, best.b], flap };
}
/** What a place of prayer is, by its own name: the lists of places call a dargah or a Jain mandir "church", and a satsang hall "temple". A room of the wrong faith would be worse than none.
 *  -> trade for the room, '' = no room (a cremation ground), 'prayer' = a plain hall without any sign */
export function faith(trade, name) {
  const n = ' ' + name.toLowerCase() + ' '; if (/shamshan|श्मशान|cremat|crematori|kabristan|graveyard|cemetery/.test(n)) return ''; if (/fashion/.test(n)) return 'clothes'; if (/gurud?wara|gurdwara|gurudware|singh sabha/.test(n)) return 'gurudwara'; if (/dargah|mazar|दरगाह/.test(n)) return 'dargah'; if (/ peer | pir |\bchowk\b/.test(n)) return 'prayer'; if (/masjid|mosque|मस्जिद/.test(n)) return 'mosque'; if (/church|christ|methodist|believer|chapel|\bst\.? mary/.test(n)) return 'church'; if (/dharamshala|dharmshala/.test(n)) return 'dharamshala';
  if (/satsang|nirankari|radha ?swami|arya samaj|sthanak|gayatri|jagrati|ashram|sharnam|trust|parivar|kutiya|समिति|samiti|paranormal/.test(n)) return 'prayer'; if (/mandir|temple|derasar|मंदिर|dham|shivalay|\bmata\b|iskc?on/.test(n)) return 'temple'; return trade === 'church' ? 'prayer' : trade;
}
/** a shop front (job 'fronts' of shops-worker.js) -> door, or null when nobody can go in there */
export function shopDoor(f) {
  const name = f.row ? '' : f.title || f.name || '', trade = /^(temple|church|mosque|gurudwara)$/.test(f.trade) ? faith(f.trade, name) : f.trade; if (f.floor > 0 || !trade || !hasRoom(trade) || !/^(shutter|open|garage|glass|gate|atm)$/.test(f.arch) || f.b < 0 || f.step === undefined || !(f.oh > 1.9) || f.W < 1.7) return null; const o = openings(f), back = f.veranda && f.arch === 'gate' ? 1.9 : 0, [d0, d1] = o.door, m = (d0 + d1) / 2 - f.W / 2, x = f.x + f.nz * m, z = f.z - f.nx * m;
  return { key: keyOf(x, z, f.nx, f.nz), type: 'shop', trade, name, b: f.b, x, z, nx: f.nx, nz: f.nz, w: d1 - d0, y: f.step, out: f.out ?? 0.5, code: f.day ? f.code : 9, dark: !f.day, seed: f.seed >>> 0, back, f, o };
}
/** a door of a home (buildings.doors). kind 0: door, 1: gate in the wall, 2: gate of the yard, then to = the door of the house behind it */
export function houseDoor(b, x, z, nx, nz, w, kind, to = null) { const d = to ?? { x, z, nx, nz, w, kind }; return { key: keyOf(x, z, nx, nz), type: 'home', trade: 'home', name: '', b, x, z, nx, nz, w, y: d.kind ? 0.10 : 0.23, out: kind === 2 ? 0.25 : 0.55, code: 0, seed: hash(x, z), kind, to }; }
/** storeys above each other: how many fit under the roof when the ground floor is H high, and how high the upper ones are. -> { max, H2 } */
const stack = (B, i, FH, y, H, most) => { const H2 = clamp(FH - 0.18, 2.4, 4.2); return { H2, max: clamp(1 + floor((B.h[i] - 0.05 - y - H) / (H2 + 0.18)), 1, min(most, max(1, B.floors[i]))) }; };
/** -> { at: { x, z, y, nx, nz } left end of the room on the front line and the direction out of the house, q: what plan() needs } or null when there is no room behind this door */
export function site(B, C, door) {
  if (door.site) return door.site(); const d = door.to ?? door, { nx, nz } = d, r = rng(door.seed ^ 0x2f6b), FH = (B.h[door.b] - 0.25) / max(1, B.floors[door.b]);
  if (door.type === 'shop') {
    const { f, o, back } = door, W = f.W, ox = f.x - nz * W / 2 - nx * back, oz = f.z + nx * W / 2 - nz * back, E = walls(B, C, door.b, ox, oz, nx, nz, 26), X = EXTENT[f.trade], wide = big.test(f.trade), tall = wide || f.arch === 'gate', [u0, u1] = o.door;
    const room = t => fit(E, u0, u1, { lo: X ? -X[0] : max(o.lo ?? 0, 0), hi: X ? W + X[0] : min(o.hi ?? W, W), w: X ? X[0] : wide ? 15 : 11, d: X ? X[1] - back : min(f.arch === 'atm' ? 2.2 : max(f.dp, f.arch === 'gate' ? 6.5 : 0), wide ? 17 : 13) - back, t, pad: f.arch === 'gate' ? 0.3 : 0.05 }), clear = X ? room(0.3) : null, R = clear && (clear.b - clear.a) * clear.D > 40 ? clear : room(0) /* a large room keeps 0.3 m away from the outline, so that plinths and pipes of the house next door do not stick into it */; if (!R || R.b - R.a < 1.6 || R.D < 2.1) return null;
    const open = o.open.map(([a, b, y1, y0]) => [max(a, R.a + 0.06) - R.a, min(b, R.b - 0.06) - R.a, y1, ...(y0 === undefined ? [] : [y0])]).filter(q => q[1] - q[0] > 0.25), door1 = [max(u0, R.a + 0.06) - R.a, min(u1, R.b - 0.06) - R.a], roof = B.floors[door.b] < 2 ? B.h[door.b] - door.y - 0.12 : FH + 0.25 - door.y - 0.15, H = clamp(roof, max(2.45, f.oh - door.y + 0.12), f.arch === 'atm' ? 2.7 : tall ? 4.4 : /factory|timber|garage|tyre|building/.test(f.trade) ? 4.2 : 3.5);
    const at = { x: ox + nz * R.a, z: oz - nx * R.a, y: door.y, nx, nz }; if (!within(B, door.b, at, R)) return null;
    return { at, q: { trade: door.trade, W: R.b - R.a, D: R.D, H, ...(X?.[2] > 1 ? stack(B, door.b, FH, door.y, H, X[2]) : {}), seed: door.seed, door: door1, open, front: o.front, cnt: f.arch === 'gate' ? null : f.cnt?.map(([a, b, h, w]) => [a - R.a, b - R.a, h, w]).filter(c => c[1] > 0 && c[0] < R.b - R.a) ?? null } };
  }
  const w = d.w, E = walls(B, C, door.b, d.x, d.z, nx, nz, 16), gate = d.kind === 1, cap = r() < 0.35 ? 5.2 : 8.4, R = fit(E, -w / 2, w / 2, { lo: -9, hi: 9, w: max(cap, w + 0.8), d: cap < 6 ? 7.5 : 11.5, t: 0.14, pad: 0.16 }); if (!R || R.b - R.a < 1.9 || R.D < 2.4) return null;
  const y = gate ? 0.10 : 0.23, H = clamp(FH + 0.25 - y - 0.18, 2.45, 3.3), top = gate ? min(2.35, FH - 0.55) : 2.1, a = -w / 2 - R.a, at = { x: d.x + nz * R.a, z: d.z - nx * R.a, y, nx, nz }; if (!within(B, door.b, at, R)) return null; return { at, q: { trade: 'home', W: R.b - R.a, D: R.D, H: max(H, top + 0.12), seed: door.seed, door: [a, a + w], open: [[a, a + w, top]], front: gate ? 'gate' : 'door', floors: B.floors[door.b], ...stack(B, door.b, FH, y, max(H, top + 0.12), 3), land: area(B, door.b) } };
}
/** some outlines cross themselves: is the ground behind this door really inside the house? */
function within(B, i, at, R) { const W = R.b - R.a; for (const [u, d] of [[W / 2, R.D / 2], [0.12, R.D - 0.12], [W - 0.12, R.D - 0.12], [0.12, 0.4], [W - 0.12, 0.4]]) { const [x, z] = toWorld(at, u, d); let c = false; for (let a = B.start[i], e = B.start[i + 1], v = a, w = e - 1; v < e; w = v++) { const x0 = B.xy[2 * v], z0 = B.xy[2 * v + 1], x1 = B.xy[2 * w], z1 = B.xy[2 * w + 1]; if ((z0 > z) !== (z1 > z) && x < (x1 - x0) * (z - z0) / (z1 - z0) + x0) c = !c; } if (!c) return false; } return true; }
function area(B, i) { let a = 0; for (let s = B.start[i], e = B.start[i + 1], v = s; v < e; v++) { const w = v + 1 < e ? v + 1 : s; a += B.xy[2 * v] * B.xy[2 * w + 1] - B.xy[2 * w] * B.xy[2 * v + 1]; } return abs(a / 2); }
/** corners of the room on the map, the front wall left out: for tests and for the walls of the collision */
export const toWorld = (at, u, d) => [at.x + at.nz * u - at.nx * d, at.z - at.nx * u - at.nz * d];
export const toRoom = (at, x, z) => { const p = x - at.x, q = z - at.z; return [p * at.nz - q * at.nx, -(p * at.nx + q * at.nz)]; };
