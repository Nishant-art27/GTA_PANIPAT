// He is thrown off his two-wheeler: a body of his own that keeps the speed he had. 13 points (hips, shoulders, head, elbows, wrists, knees, ankles) held by bones of fixed length and the limits of the joints
// (Verlet with positions, 120 steps a second and more), on the ground, against walls and vehicles. Muscles: limp in the first moment, then arms before the face and knees up, limp again when he strikes the ground.
// When he lies still he gets up like a person does: from the back over sitting, from the front over all fours, then one knee, then he stands and dusts himself off. bike/walk.js place() and stand() take over from there.
import * as THREE from 'three';
import { G } from '../core/physics.js';
import { newPose, copyPose, mixPose, movePose, euler } from './rider.js';
const { sin, cos, abs, min, max, hypot, atan2, sqrt, PI } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => v < a ? a : v > b ? b : v, soft = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const HL = 0, HR = 1, SL = 2, SR = 3, HEAD = 4, EL = 5, ER = 6, WL = 7, WR = 8, KL = 9, KR = 10, AL = 11, AR = 12, N = 13;
/** how thick the body is there, how light the point is (1 / share of the mass) */
const RAD = [0.105, 0.105, 0.085, 0.085, 0.105, 0.045, 0.045, 0.04, 0.04, 0.06, 0.06, 0.055, 0.055], LIGHT = [0.45, 0.45, 0.45, 0.45, 1, 2, 2, 3, 3, 1, 1, 1.6, 1.6];
const a1 = V(), a2 = V(), a3 = V(), R = V(), U = V(), F = V(), S = V(), mid = V(), top = V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), YY = V(0, 1, 0), DOWN = V(0, -1, 0);
/** turn of a body part whose right side is r and whose upper end is at u */
const turned = (out, r, u) => { a3.copy(u).normalize(); a1.copy(r).addScaledVector(a3, -r.dot(a3)); if (a1.lengthSq() < 1e-8) a1.set(1, 0, 0); a1.normalize(); return out.setFromRotationMatrix(m1.makeBasis(a1, a3, a2.crossVectors(a1, a3))); };
/** the shortest way down from the roof of a box */
const side0 = (b, u, w) => b.hw - abs(w) < b.hl - abs(u) ? [b.c * (w < 0 ? -1 : 1), b.s * (w < 0 ? -1 : 1)] : [b.s * (u < 0 ? -1 : 1), -b.c * (u < 0 ? -1 : 1)];
export class Fall {
  constructor(ctx, rider, walker) {
    this.ctx = ctx; this.rider = rider; this.walker = walker; this.fig = rider.walk; this.x = Array.from({ length: N }, () => V()); this.o = Array.from({ length: N }, () => V()); this.O = V(); this.on = false; this.eye = V(); this.P = newPose(); this.at = V(); this.from = newPose(); this.keys = []; this.boxes = [];
    const J = this.fig.J, [L, T] = this.fig.side, B = this.bind = [L.hip, T.hip, L.shoulder, T.shoulder, V(J.head.x, J.head.y + 0.09, J.head.z), L.elbow, T.elbow, L.wrist, T.wrist, L.knee, T.knee, L.ankle, T.ankle], d = (a, b) => B[a].distanceTo(B[b]); this.mh = B[HL].clone().add(B[HR]).multiplyScalar(0.5); this.ms = B[SL].clone().add(B[SR]).multiplyScalar(0.5);
    // [a, b, shortest, longest]: bones, then what a spine, a neck, an elbow and a knee allow
    const rod = (a, b, lo = 1, hi = 1) => [a, b, d(a, b) * lo, d(a, b) * hi]; this.rods = [rod(HL, HR), rod(SL, SR), rod(HL, SL, 0.86, 1.03), rod(HR, SR, 0.86, 1.03), rod(HL, SR, 0.86, 1.04), rod(HR, SL, 0.86, 1.04), rod(HEAD, SL, 0.93, 1.06), rod(HEAD, SR, 0.93, 1.06), [HEAD, HL, d(HEAD, HL) * 0.88, 9], [HEAD, HR, d(HEAD, HR) * 0.88, 9],
      rod(SL, EL), rod(SR, ER), rod(EL, WL), rod(ER, WR), rod(HL, KL), rod(HR, KR), rod(KL, AL), rod(KR, AR), [SL, WL, 0.17, 9], [SR, WR, 0.17, 9], [HL, AL, 0.30, 9], [HR, AR, 0.30, 9], [KL, KR, 0.11, 0.85], [AL, AR, 0.10, 1.25], [HEAD, WL, 0.15, 9], [HEAD, WR, 0.15, 9]];
    this.q0 = turned(new THREE.Quaternion(), B[HR].clone().sub(B[HL]), this.ms.clone().sub(this.mh)).invert(); this.q1 = turned(new THREE.Quaternion(), B[SR].clone().sub(B[SL]), this.ms.clone().sub(this.mh)).invert(); this.q2 = turned(new THREE.Quaternion(), B[SR].clone().sub(B[SL]), B[HEAD].clone().sub(this.ms)).invert();
  }
  /** He leaves the vehicle V in the pose he sits in. t: { vx, vz his speed before the hit, nx, nz direction of the push, hit, jolt } (bike/physics.js threw) */
  begin(V0, t) {
    const { rider, fig, x, o, O, ctx } = this, M = rider.sit.group.parent; M.updateWorldMatrix(true, false); const p = ctx.player; O.set(p.pos.x, p.pos.y, p.pos.z); const P = rider.asWalker(newPose()); M.matrixWorld.decompose(a2, q1, a3); movePose(P, q1, a2.sub(O)); copyPose(fig.P, P); fig.group.position.copy(O); fig.group.rotation.set(0, 0, 0); fig.group.updateMatrixWorld(true); fig.solve();
    const bone = [10, 13, 4, 7, 3, 5, 8, 6, 9, 11, 14, 12, 15]; for (let i = 0; i < N; i++) x[i].copy(this.bind[i]).applyMatrix4(fig.bones[bone[i]].matrixWorld);
    // his own momentum. Straight into something the bars and the tank take a fifth of it, from the side he gets a good half of the push that the machine gets
    const v = hypot(t.vx, t.vz), into = v > 0.5 ? -(t.vx * t.nx + t.vz * t.nz) / v : 0, k = into > 0.5 ? 0.18 : 0.5, rnd = a => (Math.random() - 0.5) * a; let vx = t.vx + t.nx * t.jolt * k + rnd(0.8), vz = t.vz + t.nz * t.jolt * k + rnd(0.8); const w = hypot(vx, vz) || 1, dx = vx / w, dz = vz / w, up = min(2.9, 0.7 + 0.13 * w), spin = min(4.2, 0.8 + 0.22 * w) * (into > 0.5 ? 1 : 0.5), roll = rnd(2.4) + (into > 0.5 ? 0 : 1.2 * Math.sign(rnd(1)));
    this.#centre(); const wx = dz * spin + dx * roll, wz = -dx * spin + dz * roll, wy = rnd(1.6); this.h = 1 / 120; for (let i = 0; i < N; i++) { const rx = x[i].x - mid.x, ry = x[i].y - mid.y - 0.2, rz = x[i].z - mid.z; o[i].set(x[i].x - (vx + wy * rz - wz * ry) * this.h, x[i].y - (up + wz * rx - wx * rz) * this.h, x[i].z - (vz + wx * ry - wy * rx) * this.h); }
    this.on = true; this.phase = 'air'; this.t = 0; this.acc = 0; this.still = 0; this.touch = 0; this.down = 0; this.over = new Map(); this.vWas = undefined; this.limp = 0.16; this.hard = 0; this.V = V0; this.speed = w; this.base = p.pos.y; this.thud = 0; this.good = [p.pos.x, p.pos.y, p.pos.z]; p.down = true; this.#follow(0);
  }
  end() { this.on = false; this.ctx.player.down = false; this.V = null; }
  #centre() { const x = this.x; mid.set(0, 0, 0); for (let i = 0; i < 4; i++) mid.add(x[i]); return mid.multiplyScalar(0.25); }
  /** the frame of the trunk: R right, U up along the spine, F where the chest looks, S middle of the shoulders, mid middle of the hips */
  #frame() { const x = this.x; mid.copy(x[HL]).add(x[HR]).multiplyScalar(0.5); S.copy(x[SL]).add(x[SR]).multiplyScalar(0.5); U.copy(S).sub(mid).normalize(); R.copy(x[HR]).sub(x[HL]).add(x[SR]).sub(x[SL]); R.addScaledVector(U, -R.dot(U)).normalize(); F.crossVectors(U, R); }
  #y(x, z, y) { return this.ctx.ground.at(x, z, y, 0.6).y; }
  #step(h) {
    const { x, o, O, ctx } = this, k = h / this.h, col = ctx.collision; this.h = h; this.t += h; this.limp -= h; const drag = this.touch > 0 ? 0.9985 : 0.9998, most = 34 * h;
    for (let i = 0; i < N; i++) { const p = x[i], q = o[i]; let dx = (p.x - q.x) * k * drag, dy = (p.y - q.y) * k * drag - G * h * h, dz = (p.z - q.z) * k * drag; const d = hypot(dx, dy, dz); if (d > most) { dx *= most / d; dy *= most / d; dz *= most / d; } q.copy(p); p.x += dx; p.y += dy; p.z += dz; }
    // flesh and joints swallow what makes the parts of a body go against each other: on the ground much, in the air little. The way of the whole body stays as it is
    { let cx = 0, cy = 0, cz = 0, M = 0; for (let i = 0; i < N; i++) { const w = 1 / LIGHT[i]; cx += (x[i].x - o[i].x) * w; cy += (x[i].y - o[i].y) * w; cz += (x[i].z - o[i].z) * w; M += w; } cx /= M; cy /= M; cz /= M;
      // nobody becomes faster by a hit: more than gravity gives in this step the whole body can not gain (only a vehicle that moves may push him), and no limb whirls round faster than 11 m/s
      const v = hypot(cx, cy, cz) / h, lim = (this.vWas ?? v) + 10.5 * h + (this.boxes.some(b => hypot(b.vx, b.vz) > 1) ? 40 * h : 0), sh = v > lim ? 1 - lim / v : 0; this.vWas = min(v, lim); if (sh) { for (let i = 0; i < N; i++) { o[i].x += cx * sh; o[i].y += cy * sh; o[i].z += cz * sh; } cx *= 1 - sh; cy *= 1 - sh; cz *= 1 - sh; }
      for (let i = 0; i < N; i++) { const ax = x[i].x - o[i].x - cx, ay = x[i].y - o[i].y - cy, az = x[i].z - o[i].z - cz, w = hypot(ax, ay, az), k = w > 11 * h ? 1 - 11 * h / w : 0; if (k) { o[i].x += ax * k; o[i].y += ay * k; o[i].z += az * k; } }
      const g = 1 - Math.exp(-(this.touch > 0 ? 5 : 0.4) * h), lift = this.touch > 0 && cy > 0 ? cy * (1 - Math.exp(-5 * h)) : 0; for (let i = 0; i < N; i++) { o[i].x += (x[i].x - o[i].x - cx) * g; o[i].y += (x[i].y - o[i].y - cy) * g + lift; o[i].z += (x[i].z - o[i].z - cz) * g; } this.slow = hypot(cx, cz) / h; }
    // muscles: hands before the face, knees and elbows bent. What they pull the limbs forward they pull the trunk back
    this.#frame(); const rate = this.limp > 0 || this.down > 1.2 ? 0 : this.touch > 0 ? 2.5 : 8, m = 1 - Math.exp(-rate * h); if (m) for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; for (const [n, a, b, c, w, e] of [[WL + i, 0.11, 0.17, 0.26, 1, S], [EL + i, 0.24, -0.12, 0.17, 0.5, S], [KL + i, 0.12, -0.25, 0.30, 0.6, mid], [AL + i, 0.12, -0.52, 0.06, 0.4, mid]]) { a1.copy(e).addScaledVector(R, a * s).addScaledVector(U, b).addScaledVector(F, c).sub(x[n]).multiplyScalar(m * w); x[n].add(a1); o[n].add(a1); /* moved, not pushed: a muscle inside the body can not drive it along the road */ a1.multiplyScalar(-0.25 * LIGHT[SL] / LIGHT[n]); for (let j = 0; j < 4; j++) { x[j].add(a1); o[j].add(a1); } } }
    if (this.touch > 0) this.down += h;
    this.touch = max(0, this.touch - h * 4); const deck = this.base > 1.5, hold = this.down > 0.5 && this.slow < 1.2 && mid.y + O.y - this.base > 0.20 ? 0.12 : 0.58; /* he does not stay on his knees: they give way */ let hit = 0;
    for (let it = 0; it < 9; it++) {
      for (const [a, b, lo, hi] of this.rods) { const p = x[a], q = x[b], dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, to = d < lo ? lo : d > hi ? hi : d; if (to === d) continue; const e = (d - to) / d / (LIGHT[a] + LIGHT[b]), i = e * LIGHT[a], j = e * LIGHT[b]; p.x += dx * i; p.y += dy * i; p.z += dz * i; q.x -= dx * j; q.y -= dy * j; q.z -= dz * j; }
      if (it % 3 === 0) { this.#frame(); this.#joints(); }
      if (it === 8 || it === 4) hit = max(hit, this.#chest(deck));
      for (let i = 0; i < N; i++) { const p = x[i], q = o[i], r = RAD[i], g = this.gy[i] - O.y + r; // ground: it holds what presses on it (Coulomb: the friction is a share of how far it is pushed back)
        if (p.y < g) { const d = g - p.y; if (it === 0 && d > hit) hit = d; p.y = g; this.touch = 1; const tx = p.x - q.x, tz = p.z - q.z, t = hypot(tx, tz), f = min(1, hold * d / (t || 1)); p.x -= tx * f; p.z -= tz * f; }
        if (it === 8 || it === 3) { for (const b of this.boxes) this.#box(b, p, q, r, O.x + p.x, O.z + p.z); if (it === 8) { a1.set(O.x + p.x, 0, O.z + p.z); const Y = O.y + p.y, c = col.resolve(a1, r, deck ? min(Y, this.base + 0.3) : Y); if (c.hit) { const nx = a1.x - O.x - p.x, nz = a1.z - O.z - p.z, d = hypot(nx, nz); if (d > 1e-6) hit = max(hit, this.#out(p, q, nx / d, nz / d, d, 0, 0.22)); }
          if (deck && this.#y(O.x + p.x, O.z + p.z, this.base + 0.5) < this.base - 0.8) { p.x = q.x; p.z = q.z; } /* nobody falls off a flyover: the edge of the deck is as high as the sky */ } } }
    }
    // a wall thinner than his step: the middle of the body may not get to the other side
    this.#centre(); const c = this.c ??= mid.clone(), far = hypot(mid.x - c.x, mid.z - c.z); if (this.t > 2 * h && far > 0.05 && far < 1) { const Y = deck ? this.base + 0.3 : O.y + max(mid.y, 0.15), f = col.raycast(O.x + c.x, Y, O.z + c.z, O.x + mid.x, Y, O.z + mid.z); if (f < 1) { const bx = (mid.x - c.x) * (1 - f) + (mid.x - c.x) / far * 0.12, bz = (mid.z - c.z) * (1 - f) + (mid.z - c.z) / far * 0.12; for (let i = 0; i < N; i++) { x[i].x -= bx; x[i].z -= bz; } this.#centre(); hit = max(hit, far); } } this.c.copy(mid);
    hit /= h; if (hit > 2 && this.thud <= 0) { this.thud = 0.25; this.limp = min(0.7, 0.12 + hit * 0.05); this.hard = max(this.hard, hit); ctx.events.emit('sfx', { name: 'thud', x: O.x + mid.x, y: O.y + mid.y, z: O.z + mid.z, gain: min(1, 0.25 + hit * 0.1) }); } this.thud -= h;
  }
  /** what joints do not do: knees and elbows that bend the wrong way, thighs far behind or across, limbs inside the trunk */
  #joints() {
    const x = this.x; for (let i = 0; i < 2; i++) { const s = i ? 1 : -1;
      for (const [a, b, c, way, w] of [[HL + i, KL + i, AL + i, 1, 0.8], [SL + i, EL + i, WL + i, -1, 0.35]]) { a1.copy(x[c]).sub(x[a]); const L = a1.length(); if (L < 0.05) continue; a1.divideScalar(L); a2.crossVectors(R, a1).multiplyScalar(way); const e = a2.length(); if (e < 0.25) continue; a2.divideScalar(e); a3.copy(x[b]).sub(x[a]); const d = a3.dot(a2) - 0.012; if (d < 0) { a2.multiplyScalar(-d * w); x[b].add(a2); a2.multiplyScalar(-0.45); x[a].add(a2); x[c].add(a2); } }
      a1.copy(x[KL + i]).sub(x[HL + i]); const L = a1.length() || 1, f = a1.dot(F) / L, u = a1.dot(U) / L, r = a1.dot(R) * s / L, fix = (v, d) => { x[KL + i].addScaledVector(v, d * L * 0.5); x[AL + i].addScaledVector(v, d * L * 0.3); x[HL + i].addScaledVector(v, -d * L * 0.2); }; if (f < -0.40) fix(F, -0.40 - f); if (u > 0.50) fix(U, 0.50 - u); if (r > 0.78) fix(R, (0.78 - r) * s); if (r < -0.35) fix(R, (-0.35 - r) * s);
      a1.copy(x[EL + i]).sub(x[SL + i]); const l = a1.length() || 1, b = a1.dot(F) / l; if (b < -0.80) x[EL + i].addScaledVector(F, (-0.80 - b) * l * 0.5);
      for (const n of [EL + i, WL + i, KL + i, AL + i]) { a1.copy(x[n]).sub(mid); const t = clamp(a1.dot(U), 0.05, 0.50); a1.addScaledVector(U, -t); const d = a1.length(), need = (n === KL + i ? 0.09 : 0.125) + RAD[n]; if (t > 0.05 && d < need && d > 1e-4) x[n].addScaledVector(a1, (need - d) / d * 0.5); }
    }
  }
  /** a vehicle as a box: he lands on its bonnet or its roof, or beside it */
  #box(b, p, q, r, X, Z) {
    const dx = X - b.x, dz = Z - b.z, u = dx * b.s - dz * b.c, w = dx * b.c + dz * b.s, eu = b.hl + r - abs(u), ew = b.hw + r - abs(w); if (eu <= 0 || ew <= 0) return; const edge = u > b.hl * 0.42 ? b.low : b.top, y = this.O.y + p.y; if (y > edge + 0.75) return;
    // over it or not? His hips say so in the moment he strikes: above the edge he goes over bonnet and roof, below it he drops down in front of it (the shoulders do not stay hanging on the edge)
    let over = this.over.get(b.v); if (over === undefined) { if (edge + r - y <= 0) return; this.over.set(b.v, over = this.O.y + mid.y > edge - 0.12); } const ey = edge + (over || edge - this.base < 0.9 ? 0 : 0.70) + r - y; if (ey <= 0 || b.mine && ey > 0.18) return; /* his own machine carries him when he falls on it; when he lies beside it, it does not push him about */ const h = this.h;
    if ((b.mine || over || edge - this.base < 0.9) && (ey < min(eu, ew) || ey < 0.10 || b.mine)) { const vn = p.y - q.y, e = min(ey, max(0, -vn) + 1.5 * h); p.y += e; const up = p.y - q.y; if (up > 0) q.y += up; this.touch = 1; const k = 0.012; q.x += (p.x - q.x - b.vx * h) * k; q.z += (p.z - q.z - b.vz * h) * k; if (this.hang && !b.mine) { const n = side0(b, u, w); p.x += n[0] * h * h * 5; p.z += n[1] * h * h * 5; } return; } // on the bonnet or the roof he slides: sheet metal is smooth
    const side = ew < eu, g = Math.sign(side ? w : u) || 1, nx = side ? b.c * g : b.s * g, nz = side ? b.s * g : -b.c * g; this.#out(p, q, nx, nz, side ? ew : eu, (b.vx * nx + b.vz * nz) * h, 0.12);
  }
  /** p is d deep in something upright that itself moves v along its normal n in this step. It is stopped, not thrown back: what it came in with is taken away, the rest of the depth it leaves slowly (1.2 m/s). Friction mu is a share of the push (Coulomb), so it never holds him up. -> how hard it was (m in this step) */
  #out(p, q, nx, nz, d, v, mu) {
    const vn = (p.x - q.x) * nx + (p.z - q.z) * nz - v, e = min(d, max(0, -vn) + 1.2 * this.h); p.x += nx * e; p.z += nz * e; const back = vn + e; if (back > 0) { q.x += nx * back; q.z += nz * back; }
    const tx = p.x - q.x, ty = p.y - q.y, tz = p.z - q.z, t = hypot(tx - ((tx * nx + tz * nz) * nx), ty, tz - ((tx * nx + tz * nz) * nz)); if (t > 1e-6) { const f = min(1, mu * max(0, -vn) / t), n = tx * nx + tz * nz; q.x += (tx - n * nx) * f; q.y += ty * f; q.z += (tz - n * nz) * f; } return max(0, -vn);
  }
  /** chest, belly and loins against something thin (a pole, the corner of a wall): it must not get in between his shoulders */
  #chest(deck) {
    const { x, o, O } = this; let hard = 0; for (const t of [0.05, 0.5, 0.95]) {
      let X = 0, Y = 0, Z = 0, vx = 0, vy = 0, vz = 0; for (let i = 0; i < 4; i++) { const k = (i < 2 ? 1 - t : t) / 2; X += x[i].x * k; Y += x[i].y * k; Z += x[i].z * k; vx += (x[i].x - o[i].x) * k; vy += (x[i].y - o[i].y) * k; vz += (x[i].z - o[i].z) * k; }
      a1.set(O.x + X, 0, O.z + Z); const c = this.ctx.collision.resolve(a1, 0.125, deck ? min(O.y + Y, this.base + 0.3) : O.y + Y); if (!c.hit) continue; let nx = a1.x - O.x - X, nz = a1.z - O.z - Z; const d = hypot(nx, nz); if (d < 1e-6) continue; nx /= d; nz /= d; const vn = vx * nx + vz * nz, e = min(d, max(0, -vn) + 1.2 * this.h), back = max(0, vn + e), f = min(1, 0.15 * max(0, -vn) / (hypot(vx - vn * nx, vy, vz - vn * nz) || 1)); hard = max(hard, -vn);
      for (let i = 0; i < 4; i++) { const k = 2 * (i < 2 ? 1 - t : t); x[i].x += nx * e * min(1, k); x[i].z += nz * e * min(1, k); o[i].x += nx * back * min(1, k) + (vx - vn * nx) * f; o[i].z += nz * back * min(1, k) + (vz - vn * nz) * f; o[i].y += vy * f; } }
    return hard;
  }
  #around() {
    const T = this.ctx.modules.traffic, L = this.boxes; L.length = 0; if (!T) return; this.#centre(); const X = this.O.x + mid.x, Z = this.O.z + mid.z, Y = this.O.y; for (const l of [T.sim.list, T.guests]) for (const v of l) { const t = v.T; if (!t || v.driven || abs((v.y ?? 0) - Y) > 2.5 || hypot(v.x - X, v.z - Z) > 5 + (v.rad ?? 3)) continue; const mine = this.V && v === this.V.g; if (mine && this.t < 0.7) continue; const two = t.two, lies = v.body?.phys?.down; const V1 = v.body; L.push({ v, mine, vx: V1 ? V1.vx : (v.fx ?? 0) * (v.v ?? 0), vz: V1 ? V1.vz : (v.fz ?? 0) * (v.v ?? 0), x: v.x, z: v.z, s: sin(v.heading), c: cos(v.heading), hl: t.len / 2, hw: two ? (lies ? 0.42 : 0.18) : t.hw, top: v.y + (lies ? 0.42 : t.h ?? 1), low: v.y + (t.car ? min(1.0, t.h * 0.60) : lies ? 0.42 : t.h ?? 1) }); }
  }
  /** particles -> pose of the figure, in the frame of the group at O */
  #pose(P) {
    const x = this.x, J = this.fig.J; this.#frame(); a2.copy(x[HR]).sub(x[HL]); turned(P.qp, a2.clone(), U).multiply(this.q0); P.qc.copy(turned(q1, x[SR].clone().sub(x[SL]), U)).multiply(this.q1); P.qs.slerpQuaternions(P.qp, P.qc, 0.5); turned(P.qh, x[SR].clone().sub(x[SL]), x[HEAD].clone().sub(S)).multiply(this.q2); P.pelvis.copy(J.pelvis).sub(this.mh).applyQuaternion(P.qp).add(mid);
    for (let i = 0; i < 2; i++) { const s = this.fig.side[i], a = P.arms[i], l = P.legs[i]; a.wrist.copy(x[WL + i]); a.pole.copy(x[EL + i]).sub(a1.copy(x[SL + i]).add(x[WL + i]).multiplyScalar(0.5)).addScaledVector(F, -0.012); a1.set(s.s * 0.110, -0.977, -0.183).applyQuaternion(P.qc); a.q.copy(q1.setFromUnitVectors(a1.normalize(), a2.copy(x[WL + i]).sub(x[EL + i]).normalize())).multiply(P.qc);
      l.ankle.copy(x[AL + i]); l.pole.copy(x[KL + i]).sub(a1.copy(x[HL + i]).add(x[AL + i]).multiplyScalar(0.5)).addScaledVector(F, 0.015); a1.copy(DOWN).applyQuaternion(P.qp); l.q.copy(q1.setFromUnitVectors(a1, a2.copy(x[AL + i]).sub(x[KL + i]).normalize())).multiply(P.qp).multiply(euler(q1, -0.30, 0, 0)); }
    return P;
  }
  #follow(dt) { // where the game thinks he is: under his hips, on the ground
    const p = this.ctx.player, O = this.O; this.#frame(); const X = O.x + mid.x, Z = O.z + mid.z, y = this.#y(X, Z, this.base + 0.4); if (abs(y - this.base) < 1.2) this.base = y; const v = this.v ??= V(), h = max(this.h, 1e-4); v.set(0, 0, 0); for (let i = 0; i < 4; i++) v.add(this.x[i]).sub(this.o[i]); v.multiplyScalar(0.25 / h); p.pos.set(X, this.base, Z); p.vel.set(v.x, 0, v.z); p.speed = hypot(v.x, v.z); p.lean = p.pitch = p.steer = p.throttle = p.brake = 0; this.walker.visY = this.base; void dt;
  }
  #ground() { const x = this.x, O = this.O, g = this.gy ??= new Float64Array(N); for (let i = 0; i < N; i++) g[i] = this.#y(O.x + x[i].x, O.z + x[i].z, max(this.base, O.y + min(x[i].y, 0.6))); }
  /** -> true while he is not yet back on his feet. want: the player pushes the keys to walk */
  update(dt, want) {
    if (!this.on) return false; const fig = this.fig, asar = this.ctx.modules.asar; if (this.phase === 'up') return this.#rise(dt, want);
    this.acc = min(this.acc + dt, 0.1); this.#around(); const v0 = this.ctx.player.speed, H = v0 > 9 || this.t < 0.4 ? 1 / 240 : 1 / 120; while (this.acc > H - 1e-9) { this.acc -= H; this.#ground(); this.#step(H); }
    let e = 0; for (let i = 0; i < N; i++) e += this.x[i].distanceTo(this.o[i]); e /= N * this.h; if (!Number.isFinite(e)) { this.walker.place(...this.good.slice(0, 1), this.good[2], this.good[1], this.ctx.player.heading); this.end(); return false; } // never seen so far: then he stands where he was
    this.#follow(dt); const high = this.O.y + mid.y - this.base; this.hang = high > 0.62 && this.t > 0.7; /* he may not stay up on a roof or over a wall */ this.still = e < (this.down > 2 ? 0.9 : 0.45) && this.touch > 0 && (!this.hang || this.t > 3.5) ? this.still + dt : 0; if (this.phase === 'air' && (this.still > 0.25 || this.t > 6.5)) { this.phase = 'lie'; this.lay = 0; } if (this.phase === 'lie') { this.lay += dt; if (!asar?.out && this.lay > 0.35 + min(1.1, this.hard * 0.07)) { this.#stand(); } }
    if (this.phase !== 'up') { fig.group.position.copy(this.O); fig.group.rotation.set(0, 0, 0); fig.group.updateMatrixWorld(true); this.#pose(fig.P); fig.solve(); this.eye.copy(this.x[HEAD]).add(this.O); } return true;
  }
  /** plans the way back to his feet */
  #stand() {
    const { walker, ctx, O, fig } = this; this.#pose(this.from); this.#frame(); const back = F.y > 0; let hx = U.x, hz = U.z; if (hypot(hx, hz) < 0.2) { hx = back ? -F.x : F.x; hz = back ? -F.z : F.z; } if (back) { hx = -hx; hz = -hz; } const h = atan2(hx, -hz), s = sin(h), c = -cos(h), X = O.x + mid.x, Z = O.z + mid.z; let to = null; const d0 = back ? 0.38 : 0.30; // on his back he comes up over his feet, on his face over his hands
    for (let r = 0; r < 2.2 && !to; r += 0.25) for (let k = 0; k < (r ? 10 : 1) && !to; k++) { const a = k * 0.628, x = X + s * d0 + sin(a) * r, z = Z + c * d0 - cos(a) * r, y = this.#y(x, z, this.base); if (walker.free(x, z, y) && ctx.collision.raycast(X, this.base + 0.3, Z, x, y + 0.3, z) >= 1 /* never to the other side of a wall */) to = [x, z, y]; } to ??= [X, Z, this.base];
    this.to = to; this.head = h; walker.place(to[0], to[1], to[2], h); const end = copyPose(newPose(), walker.stand()); q1.setFromAxisAngle(YY, h); const q = q1.clone(); movePose(this.from, q, a1.set(O.x - to[0], O.y - to[2], O.z - to[1]).applyQuaternion(q).clone());
    const hurt = ctx.modules.asar?.hurt ?? 0, slow = 1 + 0.5 * hurt, J = fig.J, K = (o) => { const P = newPose(); P.pelvis.set(o.hip[0], o.hip[1], o.hip[2]); euler(P.qp, o.lean * (o.tuck ?? 0.8), 0, o.roll ?? 0); euler(P.qs, o.lean * 0.95, 0, (o.roll ?? 0) * 0.6); euler(P.qc, o.lean * 1.05, o.turn ?? 0, 0); euler(P.qh, o.look ?? 0, 0, 0); for (let i = 0; i < 2; i++) { const g = i ? 1 : -1, a = P.arms[i], l = P.legs[i], w = o.hand[i], f = o.foot[i]; a.wrist.set(w[0] * g, w[1], w[2]); a.pole.set(g * 0.5, w[3] ?? -0.2, 0.8); euler(a.q, w[4] ?? 0.8, 0, 0); l.ankle.set(f[0] * g, f[1], f[2]); euler(l.q, f[3] ?? 0, 0, 0); l.pole.set(g * 0.12, f[4] ?? 0, -1); } return P; }; void J;
    const kneel = K({ hip: [0.01, 0.50, 0.20], lean: -0.50, look: -0.15, hand: [[0.13, 0.56, -0.20, 0.2, 1.3], [0.24, 0.30, -0.18, 0.2, 0.6]], foot: [[0.11, 0.09, -0.24, 0, 0.6], [0.11, 0.13, 0.52, -1.15, -0.5]] }), half = K({ hip: [0, 0.74, 0.08], lean: -0.62, look: -0.10, hand: [[0.13, 0.60, -0.19, 0.3, 1.0], [0.14, 0.62, -0.10, 0.3, 1.0]], foot: [[0.11, 0.09, -0.16, 0, 0.2], [0.11, 0.09, 0.12, -0.12, 0.2]] });
    const sitUp = K({ hip: [0, 0.13, 0.44], lean: 0.42, tuck: 1, look: -0.05, hand: [[0.30, 0.07, 0.74, 0.4, -0.7], [0.30, 0.07, 0.74, 0.4, -0.7]], foot: [[0.12, 0.09, -0.16, 0.1, 1.5], [0.13, 0.09, -0.05, 0.1, 1.5]] }), fours = K({ hip: [0, 0.47, 0.42], lean: -1.28, tuck: 0.95, look: -0.75, hand: [[0.19, 0.07, -0.16, 0.2, 1.3], [0.19, 0.07, -0.10, 0.2, 1.3]], foot: [[0.11, 0.09, 0.82, -1.3, -1], [0.11, 0.09, 0.80, -1.3, -1]] });
    // brushes the dust off his trousers: bent a little, hands down along the thighs, twice
    const dust = (u, z) => { const P = copyPose(newPose(), end); euler(P.qs, -0.16, 0, 0); euler(P.qc, -0.30, u * 0.12, 0); euler(P.qh, -0.45, 0, 0); for (let i = 0; i < 2; i++) { const g = i ? 1 : -1, low = (i ? u : -u) > 0; P.arms[i].wrist.set(g * 0.15, low ? 0.66 : 0.88, z - (low ? 0.10 : 0.12)); P.arms[i].pole.set(g * 0.8, 0.1, 0.6); euler(P.arms[i].q, 0.35, 0, 0); } return P; };
    this.keys = [[(back ? 0.85 : 0.75) * slow, back ? sitUp : fours], [0.75 * slow, kneel], [0.55 * slow, half], [0.50 * slow, end], [0.35, dust(1, -0.02)], [0.22, dust(-1, -0.02)], [0.22, dust(1, -0.02)], [0.22, dust(-1, -0.02)], [0.38, end]]; this.k = 0; this.u = 0; this.phase = 'up'; this.back = back; copyPose(this.P, this.from); this.up = 4;
  }
  #rise(dt, want) {
    const { fig, walker, to, head } = this; this.t += dt; let key = this.keys[this.k]; if (want && this.k >= 4) { this.k = this.keys.length; key = null; } if (key) { this.u += dt / key[0]; while (key && this.u >= 1) { copyPose(this.from, key[1]); this.u = (this.u - 1) * key[0]; key = this.keys[++this.k]; if (key) this.u /= key[0]; } }
    if (!key) { walker.place(to[0], to[1], to[2], head); walker.stand(); this.eye.copy(walker.eye); this.end(); return false; }
    const e = soft(this.u), P = mixPose(fig.P, this.from, key[1], e); for (let i = 0; i < 2; i++) { const A = this.from.legs[i].ankle, B = key[1].legs[i].ankle, d = hypot(B.x - A.x, B.z - A.z); if (d > 0.08) P.legs[i].ankle.y += sin(PI * e) * min(0.10, d * 0.22); } // a foot that is set somewhere else is lifted
    fig.group.position.set(to[0], to[2], to[1]); fig.group.rotation.set(0, -head, 0); fig.group.updateMatrixWorld(true); fig.solve(); this.eye.copy(fig.at.head).applyMatrix4(fig.group.matrixWorld); const p = this.ctx.player; p.pos.set(to[0], to[2], to[1]); p.heading = head; p.vel.set(0, 0, 0); p.speed = 0; walker.visY = to[2]; return true;
  }
}
