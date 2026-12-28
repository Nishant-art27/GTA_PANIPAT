// Doors that open and what is behind them. The cars of the fleet are closed shells with painted glass: fleet.js cuts the driver's door out of the body (flag 8) and draws it a second time on its own, turned
// round the hinge (flag 16). Everything one sees through the gap (inner side of the door, seats, dashboard, wheel, floor, roof) is built here from the measurements of the car, once per type, and only drawn when it can be seen.
import * as THREE from 'three';
import { CARS } from '../traffic/carspec.js';
import { SEATS } from './vehicles.js';
const { sin, cos, abs, min, max, hypot, PI } = Math, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const COL = Object.fromEntries(Object.entries({ trim: 0x45433f, dark: 0x18191b, seat: 0x6a6154, seat2: 0x7c7263, roof: 0x9d988d, floor: 0x211f1d, dash: 0x26272a, metal: 0x8d9092, dial: 0x0c1113 }).map(([k, v]) => { const c = new THREE.Color(v); return [k, [c.r, c.g, c.b]]; }));

/** little mesh writer: everything in metres in the frame of the vehicle, colours per corner, flat faces */
class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, k) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n) || 1; if (l < 1e-9) return; for (const q of [a, b, c]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...COL[k]); } }
  quad(a, b, c, d, k) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
  /** box round (x, y, z), leaning back by tilt round x; the corners of the top are drawn in by t */
  box(x, y, z, sx, sy, sz, k, tilt = 0, t = 0) { const s = sin(tilt), c = cos(tilt), P = (i, j, l) => { const f = j > 0 ? 1 - t : 1, a = i * sx / 2 * f, b = j * sy / 2, d = l * sz / 2 * f; return [x + a, y + b * c - d * s, z + b * s + d * c]; }; const v = [P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)]; for (const [a, b, d, e] of [[4, 7, 6, 5], [0, 1, 2, 3], [0, 4, 5, 1], [2, 6, 7, 3], [1, 5, 6, 2], [3, 7, 4, 0]]) this.quad(v[a], v[b], v[d], v[e], k); }
  /** beam with a square section between two points */
  bar(a, b, w, k) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1, f = d.map(q => q / l), u = abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], m = hypot(...r), R = r.map(q => q / m * w / 2), U = [R[1] * f[2] - R[2] * f[1], R[2] * f[0] - R[0] * f[2], R[0] * f[1] - R[1] * f[0]], P = (o, i, j) => [o[0] + R[0] * i + U[0] * j, o[1] + R[1] * i + U[1] * j, o[2] + R[2] * i + U[2] * j], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const [p, q] = [C[i], C[(i + 1) % 4]]; this.quad(P(a, ...p), P(a, ...q), P(b, ...q), P(b, ...p), k); } }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g; }
}
/** outermost x of the right side of a model at (y, z), from its triangles. most: things further out are mirrors */
function skinOf(fleet, name, most) {
  const { pack } = fleet, m = fleet.models[fleet.id.get(name)]; if (!m) return () => null; const [a, n, b] = m.lods[1] ?? m.lods[0], P = pack.pos, T = []; for (let i = a; i < a + n; i += 3) { const o = [0, 1, 2].map(k => (pack.idx[i + k] + b) * 4); if (min(P[o[0]], P[o[1]], P[o[2]]) < 700) continue; T.push(o); }
  return (y, z) => { let best = null; const Y = y * 2000, Z = z * 2000; for (const [A, B, C] of T) { const bz = P[B + 2] - P[A + 2], by = P[B + 1] - P[A + 1], cz = P[C + 2] - P[A + 2], cy = P[C + 1] - P[A + 1], d = bz * cy - cz * by; if (abs(d) < 1) continue; const u = ((Z - P[A + 2]) * cy - cz * (Y - P[A + 1])) / d, v = (bz * (Y - P[A + 1]) - (Z - P[A + 2]) * by) / d; if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue; const x = (P[A] + u * (P[B] - P[A]) + v * (P[C] - P[A])) / 2000; if (x < most && (best === null || x > best)) best = x; } return best; };
}
/** outline of the front door [z, y] : front bottom, front at the belt, top front, top back, back bottom */
function outline(type) {
  const c = CARS[type], S = SEATS[type]; if (!c) { const [a, b] = S.door; return [[S.low ?? a, S.sill], [a, S.belt], [a + S.rake, S.top], [b, S.top], [b, S.sill]]; }
  const Z = -c.L / 2, [f, r] = c.doors, W = c.win, y0 = c.sill + (S.low ?? 0.09), dz = W[1][0] - W[0][0], dy = W[1][1] - W[0][1], l = hypot(dz, dy), out = 0.045, zb = (c.pil[0][0] + c.pil[0][1]) / 2, i = max(1, W.findIndex((p, k) => k > 1 && p[0] >= zb) - 1), p = W[i], q = W[i + 1], yt = lerp(p[1], q[1], clamp((zb - p[0]) / ((q[0] - p[0]) || 1), 0, 1)) + out;
  return [[f[0] + Z, y0], [f[1] + Z, c.belt], [W[1][0] - dy / l * out + Z + 0.01, W[1][1] + out * 0.9], [zb + Z, yt], [r[0] + Z, y0]];
}
/** half planes of a convex outline, inside > 0: [nz, ny, d] */
const planes = O => { const mz = O.reduce((s, p) => s + p[0], 0) / O.length, my = O.reduce((s, p) => s + p[1], 0) / O.length; return O.map((a, i) => { const b = O[(i + 1) % O.length]; let nz = -(b[1] - a[1]), ny = b[0] - a[0]; const l = hypot(nz, ny); nz /= l; ny /= l; if (nz * (mz - a[0]) + ny * (my - a[1]) < 0) { nz = -nz; ny = -ny; } return new THREE.Vector3(nz, ny, nz * a[0] + ny * a[1]); }); };

/** builds the parts of one type for one side (1 = right) */
function build(fleet, type, side) {
  const S = SEATS[type], c = CARS[type], O = outline(type), big = !c, skin = skinOf(fleet, type, (S.skin ?? 0.9) + 0.04), [A0, A1, A2, T1, B0] = O, h = S.hip, belt = S.belt ?? A1[1], X = (y, z) => { for (const d of [0, 0.03, 0.08, 0.15, 0.25]) { const x = skin(y, min(z + d, B0[0] + 0.02)); if (x && x > 0.42) return x; } return S.skin ?? 0.8; };
  const xs = X(A0[1] + 0.12, (A0[0] + B0[0]) / 2), xb = X(belt - 0.03, (A1[0] + B0[0]) / 2), xt = X(T1[1] - 0.05, T1[0] - 0.06), at = y => y < belt ? lerp(xs, xb, (y - A0[1]) / (belt - A0[1])) : lerp(xb, xt, (y - belt) / (T1[1] - belt)), wall = big ? 0.055 : 0.075, inX = y => at(y) - wall, m = (x, y, z) => [x * side, y, z];
  const floor = S.floor ?? min(S.sill + 0.03, h[1] - 0.36), back = S.back ?? min(c.L / 2 - 0.55, B0[0] + 1.35), front = A1[0] - 0.12, well = floor > S.sill + 0.25;
  /** a place just inside the shell at this height and length: no pillar and no roof may show outside. Lower when the roof is already below y */
  const lining = (y, z, w, need = 0) => { let far = null; for (let q = y; q > belt; q -= 0.02) { const a = skin(q + w * 0.6, z), b = skin(q, z), e = skin(q + w * 0.6, z - w * 0.6); if (!(a && b && e)) continue; const x = min(a, b, e) - w * 0.6 - 0.02; if (x >= need) return [x, q, z]; if (!far || x > far[0] + 0.02) far = [x, q, z]; } return far ?? [at(y) - wall, belt, z]; }; // need: at least so far out. The roof is round in front, its highest place there is narrow and the pillar would stand before the driver's eyes
  /** four corners seen from the front of the face when side = 1 */
  const face = (s, a, b, d, k, e) => { if (side > 0) s.quad(a, e, d, b, k); else s.quad(a, b, d, e, k); };
  // ---- the door: inner panel up to the window, frame round the glass, edge all round
  const D = new Shape(), pt = (p, x) => m(x, p[1], p[0]), P = O, n = P.length, Bz = lerp(B0[0], T1[0], (belt - B0[1]) / (T1[1] - B0[1])), Q = [P[0], P[1], [Bz, belt], P[4]];
  face(D, pt(Q[0], inX(Q[0][1])), pt(Q[1], inX(belt)), pt(Q[2], inX(belt)), 'trim', pt(Q[3], inX(Q[3][1])));
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; face(D, pt(a, at(a[1]) - 0.008), pt(b, at(b[1]) - 0.008), pt(b, inX(b[1])), 'dark', pt(a, inX(a[1]))); }
  { const f = 0.05, R = [P[1], P[2], P[3], [Bz, belt]], cz = R.reduce((s, p) => s + p[0], 0) / 4, cy = R.reduce((s, p) => s + p[1], 0) / 4, inner = R.map(([z, y]) => { const l = hypot(z - cz, y - cy); return [z + (cz - z) * f * 1.35 / l, y + (cy - y) * f * 1.35 / l]; }); for (let i = 0; i < 3; i++) { const j = i + 1; face(D, pt(R[i], inX(R[i][1])), pt(R[j], inX(R[j][1])), pt(inner[j], inX(inner[j][1])), 'dark', pt(inner[i], inX(inner[i][1]))); } }
  const ax = inX(belt - 0.25) - 0.035, zA = max(A0[0], A1[0]), len = B0[0] - A1[0], wide = B0[0] - zA; D.box(ax * side, belt - 0.24, zA + wide * 0.60, 0.07, 0.05, wide * 0.46, 'seat2'); D.box((ax + 0.01) * side, belt - 0.115, zA + wide * 0.34, 0.03, 0.03, 0.12, 'metal'); D.box((ax + 0.015) * side, A0[1] + 0.13, zA + wide * 0.45, 0.06, 0.15, wide * 0.6, 'dark');
  // ---- the room behind it. s = -1 far side, 1 the side of this door; a wall, a pillar or a window line on both sides
  const C = new Shape(), w = y => inX(y), zD = h[2] - 0.40, W0 = w(belt), y3 = [[2.9, A2[0]], [T1[1] + 0.05, T1[0]], [2.9, back - 0.05]].map(([y, z], i) => { const o = k => lining(min(y, T1[1] + (big ? 0.12 : 0.05)), z, 0.06, (xt - wall) * k); return i ? o(0) : [0.93, 0.86, 0.79, 0.72].map(o).find(q => q[1] > h[1] + 0.67 + 0.17) ?? o(0.79); }); // y3: edge of the roof in front, over the door and at the back
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; face(C, pt(b, at(b[1]) - 0.004), pt(a, at(a[1]) - 0.004), pt(a, inX(a[1]) - 0.02), i === 4 || i === 0 ? 'trim' : 'dark', pt(b, inX(b[1]) - 0.02)); } // thickness of the body round the opening
  const deck = (x0, x1, y, a, b, k = 'floor') => C.quad([min(x0, x1), y, a], [min(x0, x1), y, b], [max(x0, x1), y, b], [max(x0, x1), y, a], k); if (well) { const u = (W0 - 0.34) * side, v = W0 * side, g = S.climb.y; deck(-v, u, floor, front, back); deck(u, v, floor, front, A0[0]); deck(u, v, floor, B0[0], back); deck(u, v, g, A0[0], B0[0], 'dark'); face(C, [u, floor, A0[0]], [u, g, A0[0]], [u, g, B0[0]], 'dash', [u, floor, B0[0]]); } else deck(-W0, W0, floor, front, back);
  for (let i = 0; i < 2; i++) { const [a, y, z] = y3[i], [b, Y, z2] = y3[i + 1]; C.quad([-a, y, z], [a, y, z], [b, Y, z2], [-b, Y, z2], 'roof'); }
  const side2 = (s, a, b) => { const f = w(floor), g = w(belt); s > 0 ? C.quad([s * f, floor, a], [s * f, floor, b], [s * g, belt, b], [s * g, belt, a], 'trim') : C.quad([s * f, floor, b], [s * f, floor, a], [s * g, belt, a], [s * g, belt, b], 'trim'); }; side2(-side, front, back); side2(side, B0[0], back); side2(side, front, max(front + 0.02, min(A0[0], A1[0])));
  { const a = lining(belt - 0.02, A1[0] + 0.02, 0.07), b = lining(belt - 0.02, Bz + 0.05, 0.08), e = lining(belt - 0.02, back, 0.12), low = [a, b, e], wd = [0.042, 0.075, 0.12]; for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) C.bar([s * low[i][0], belt - 0.03, low[i][2]], [s * y3[i][0], y3[i][1], y3[i][2] + (i === 1 ? 0.05 : 0)], wd[i], 'trim'); for (let i = 0; i < 2; i++) C.bar([s * y3[i][0], y3[i][1], y3[i][2]], [s * y3[i + 1][0], y3[i + 1][1], y3[i + 1][2]], 0.05, 'trim'); } C.bar([-y3[0][0], y3[0][1], y3[0][2]], [y3[0][0], y3[0][1], y3[0][2]], 0.05, 'trim'); }
  const hx = abs(h[0]), top = S.wheelY ? S.wheelY + 0.02 : min(belt + 0.035, h[1] + 0.50), fz = zD - 0.42; C.quad([-W0, floor, zD - 0.36], [W0, floor, zD - 0.36], [W0, top, zD - 0.10], [-W0, top, zD - 0.10], 'dark'); C.box(0, top - 0.10, zD - 0.27, W0 * 1.94, 0.20, 0.36, 'dash', 0, 0.02); if (big) deck(-W0 + 0.02, W0 - 0.02, top - 0.03, fz - 0.45, fz + 0.05, 'dash'); C.box(hx, top + 0.045, zD - 0.20, 0.30, 0.09, 0.14, 'dark', 0, 0.15); C.box(0, top - 0.07, zD - 0.085, 0.20, 0.11, 0.012, 'dial');
  if (!big) C.box(0, floor + 0.16, h[2] - 0.18, 0.16, 0.24, 0.62, 'dash');
  const seat = (x, z, y, wd, tall, k = 'seat') => { C.box(x, y - 0.075, z - 0.12, wd, 0.15, 0.52, k, -0.10, 0.06); C.box(x, y + tall / 2 - 0.02, z + 0.215, wd * 0.96, tall, 0.13, k, 0.24, 0.08); C.box(x, y + tall + 0.09, z + 0.315, wd * 0.5, 0.17, 0.09, 'seat2', 0.2, 0.1); if (y - 0.15 > floor + 0.12) C.box(x, (floor + y - 0.15) / 2, z - 0.10, wd * 0.7, y - 0.15 - floor, 0.36, 'dark'); }; const sy = h[1] - 0.105, room = back - h[2]; for (const s of type === 'bus' ? [1] : [1, -1]) seat(s * hx * (type === 'bus' ? side : 1), min(h[2], back - 0.36), sy, 0.48, min(0.58, y3[1][1] - sy - 0.30));
  if (!big && room > 1.0) { const z = min(h[2] + 0.88, back - 0.42); C.box(0, sy - 0.03, z, W0 * 1.86, 0.17, 0.50, 'seat', -0.08, 0.03); C.box(0, sy + 0.27, z + 0.33, W0 * 1.86, 0.56, 0.12, 'seat', 0.26, 0.03); } else C.quad([-W0, floor, back], [-W0, belt + 0.1, back], [W0, belt + 0.1, back], [W0, floor, back], 'trim');
  // steering wheel, own mesh: turns
  const V = new Shape(), rw = big ? 0.225 : 0.185, N = 26, tilt = big ? 0.95 : 0.42; for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, b = (i + 1) / N * 2 * PI; V.bar([cos(a) * rw, sin(a) * rw, 0], [cos(b) * rw, sin(b) * rw, 0], 0.028, 'dark'); } for (const a of [0, PI, -PI / 2]) V.bar([0, 0, 0.0], [cos(a) * rw, sin(a) * rw, 0], 0.03, 'dark'); V.box(0, 0, -0.01, 0.12, 0.10, 0.045, 'dash', 0, 0.2);
  return { door: D.geometry(), room: C.geometry(), wheel: V.geometry(), wheelAt: [abs(h[0]) * side, S.wheelY ?? min(belt - 0.005, h[1] + 0.40), h[2] - 0.47], tilt, hinge: [(at(belt * 0.6) - 0.03) * side, A1[0] + 0.015], planes: planes(O), at, inX, outline: O, len };
}

export function createCabin(ctx) {
  const parts = new Map(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }); mat.name = 'cabin'; ctx.mat.patch(mat); const mesh = n => { const o = new THREE.Mesh(new THREE.BufferGeometry(), mat); o.name = 'cabin ' + n; o.receiveShadow = true; o.castShadow = false; o.frustumCulled = false; return o; }, room = mesh('room'), door = mesh('door'), wheel = mesh('wheel'), hinge = new THREE.Group(), column = new THREE.Group(), all = new THREE.Group(); all.name = 'cabin'; hinge.add(door); column.add(wheel); all.add(room, hinge, column); all.visible = false;
  // the fleet draws the door once more, alone and turned (flag 16). The rest of the car leaves it out (flag 8)
  const leaf = { empty: true, driven: true, hidden: true, id: -13, part: 16, x: 0, y: 0, z: 0, heading: 0, fade: 1, seed: 0.5 }, M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), T = new THREE.Vector3(); let cur = null, key = '';
  const fleet = () => ctx.modules.traffic?.fleet, get = (type, side) => { const k = type + side; let p = parts.get(k); if (!p) parts.set(k, p = build(fleet(), type, side)); return p; };
  const R = {
    group: all, leaf, angle: 0,
    /** has this kind of vehicle a door that can be shown? */
    fits: V => V.S.how === 'door' && !!fleet()?.u.uDoor,
    ready(V, side = 1) { if (R.fits(V)) get(V.type, side); },
    /** V with the door of this side open by angle (rad). steer: how far the wheel is turned. inside: the room is wanted although the door is shut (view from the seat) */
    show(V, side, angle, steer = 0, inside = false) {
      if (V && CARS[V.type]?.own) { R.hide(); if (angle > 0.001) ctx.modules.ghadi?.byHand(V, side, angle); return; } /* the SUV has doors and a room of its own: game/ghadi.js */ if (!V || !R.fits(V) || angle <= 0.001 && !inside) { R.hide(); return; } const p = get(V.type, side), k = V.type + side, G = ctx.modules.traffic.guests, U = fleet().u; if (key !== k || cur !== V) { if (cur && cur !== V) cur.g.part = 0; room.geometry = p.room; door.geometry = p.door; wheel.geometry = p.wheel; key = k; cur = V; hinge.position.set(p.hinge[0], 0, p.hinge[1]); door.position.set(-p.hinge[0], 0, -p.hinge[1]); column.position.set(p.wheelAt[0] * side, p.wheelAt[1], p.wheelAt[2]); /* the wheel stays on the right, whichever door is open */ column.rotation.set(-p.tilt, 0, 0); for (let i = 0; i < 5; i++) U.uDoor.value[i].copy(p.planes[i]); U.uDoorX.value = side; V.node.add(all); }
      const open = angle > 0.001; R.angle = angle; all.visible = true; hinge.rotation.y = side * angle; wheel.rotation.z = -steer; V.g.part = open ? 8 : 0; leaf.hidden = !open; if (!open) { const i = G.indexOf(leaf); if (i >= 0) G.splice(i, 1); return; }
      V.node.updateWorldMatrix(true, false); M.copy(V.node.matrixWorld).multiply(_t.makeTranslation(p.hinge[0], 0, p.hinge[1])).multiply(_r.makeRotationY(side * angle)).multiply(_t.makeTranslation(-p.hinge[0], 0, -p.hinge[1])); M.decompose(T, Q, SC); E.setFromQuaternion(Q, 'YXZ'); Object.assign(leaf, { T: V.g.T, type: V.g.type, color: V.g.color, seed: V.g.seed, x: T.x, y: T.y, z: T.z, heading: -E.y, pitch: E.x, lean: -E.z, dist: V.g.dist, steer: 0, brake: 0, v: 0 }); if (!G.includes(leaf)) G.push(leaf);
    },
    hide() { if (!cur) return; cur.g.part = 0; cur = null; key = ''; all.visible = false; all.removeFromParent(); const G = ctx.modules.traffic?.guests, i = G?.indexOf(leaf) ?? -1; if (i >= 0) G.splice(i, 1); },
    /** a point on the door in the frame of the vehicle: d = metres from the hinge, y, out = metres outside the skin (negative: inside) */
    point(V, side, angle, d, y, out, o) { const p = get(V.type, side), x = p.at(y) + out - abs(p.hinge[0]), s = sin(angle), c = cos(angle); return o.set(side * (abs(p.hinge[0]) + x * c + d * s), y, p.hinge[1] - x * s + d * c); },
    spec: (V, side = 1) => get(V.type, side),
  };
  return R;
}
const _t = new THREE.Matrix4(), _r = new THREE.Matrix4(); void max;
