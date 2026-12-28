// The rider at runtime: 16 bones, solved from targets (hands on the turning bars, feet on pegs or ground), so nothing slides or floats.
// Two baked bodies share this solver: one sitting on whatever is driven, one standing for walking and for getting on and off.
import * as THREE from 'three';
const V = (a, b, c) => Array.isArray(a) ? new THREE.Vector3(...a) : new THREE.Vector3(a, b, c), Q = () => new THREE.Quaternion(), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, ease = (r, dt) => 1 - Math.exp(-r * dt);
const tg = V(0, 0, 0), th = V(0, 0, 0), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), t1 = V(0, 0, 0), t2 = V(0, 0, 0), t3 = V(0, 0, 0), t4 = V(0, 0, 0), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), one = V(1, 1, 1), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), q1 = Q(), q2 = Q();
export const euler = (q, x, y, z) => q.setFromEuler(e1.set(x, y, z, 'YXZ'));
/** rotation that carries (direction a, pole p) to (direction b, pole r) */
function basisQ(out, a, p, b, r) { const mk = (m, d, h) => { t3.copy(d).normalize(); t4.copy(h).addScaledVector(t3, -h.dot(t3)); if (t4.lengthSq() < 1e-9) t4.set(1, 0, 0); t4.normalize(); return m.makeBasis(t3, t4, t1.crossVectors(t3, t4)); }; mk(m1, a, p); mk(m2, b, r); return out.setFromRotationMatrix(m2.multiply(m1.transpose())); }
// ---- poses: what Figure.solve() reads. Positions and turns in the frame of the group the figure hangs in
export const newPose = () => ({ pelvis: V(0, 0, 0), qp: Q(), qs: Q(), qc: Q(), qh: Q(), arms: [0, 1].map(() => ({ wrist: V(0, 0, 0), q: Q(), pole: V(0, 0, 0) })), legs: [0, 1].map(() => ({ ankle: V(0, 0, 0), q: Q(), pole: V(0, 0, 0) })) });
const TRUNK = ['qp', 'qs', 'qc', 'qh'], LIMB = [['arms', 'wrist'], ['legs', 'ankle']];
export function copyPose(o, a) { o.pelvis.copy(a.pelvis); for (const k of TRUNK) o[k].copy(a[k]); for (const [l, e] of LIMB) for (let i = 0; i < 2; i++) { o[l][i][e].copy(a[l][i][e]); o[l][i].q.copy(a[l][i].q); o[l][i].pole.copy(a[l][i].pole); } return o; }
/** o = a + (b - a) * t */
export function mixPose(o, a, b, t) { o.pelvis.lerpVectors(a.pelvis, b.pelvis, t); for (const k of TRUNK) o[k].slerpQuaternions(a[k], b[k], t); for (const [l, e] of LIMB) for (let i = 0; i < 2; i++) { const u = o[l][i], v = a[l][i], w = b[l][i]; u[e].lerpVectors(v[e], w[e], t); u.q.slerpQuaternions(v.q, w.q, t); u.pole.copy(v.pole).normalize().lerp(t1.copy(w.pole).normalize(), t); } return o; }
/** the same pose seen from another frame: point p -> q p + v */
export function movePose(o, q, v) { o.pelvis.applyQuaternion(q).add(v); for (const k of TRUNK) o[k].premultiply(q); for (const [l, e] of LIMB) for (let i = 0; i < 2; i++) { o[l][i][e].applyQuaternion(q).add(v); o[l][i].q.premultiply(q); o[l][i].pole.applyQuaternion(q); } return o; }
const Z0 = V(0, 0, -1);
class Figure {
  constructor(J, parts, names, mat, hang) {
    this.J = { pelvis: V(J.pelvis), waist: V(J.waist), chest: V(J.chest), neck: V(J.neck), head: V(J.head) }; this.side = [this.#side(J.L, -1), this.#side(J.R, 1)]; if (hang) for (const s of this.side) s.hand0 = basisQ(Q(), s.fa, Z0, V(s.s * hang[0], hang[1], hang[2]), Z0).clone(); // the turns of the hands are counted from a hanging hand, the body is modelled with the arms away from it
    this.bones = Array.from({ length: 16 }, () => new THREE.Bone()); for (const b of this.bones) { b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; } this.skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4())); this.group = new THREE.Group(); this.q = Array.from({ length: 16 }, Q);
    this.meshes = names.map(n => { const m = new THREE.SkinnedMesh(parts[n], mat); m.name = 'rider:' + n; m.bindMode = THREE.DetachedBindMode; m.bind(this.skeleton, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); return m; });
    // the head can leave the picture (first person) but keep its shadow
    const h = this.meshes[1], all = h.geometry.index.count; h.onBeforeShadow = () => { h.geometry.drawRange.start = 0; h.geometry.drawRange.count = all; }; h.onAfterShadow = () => this.headless(this.noHead); this.noHead = false;
    this.P = newPose(); this.eye = V(0, 0, 0); this.at = { waist: V(0, 0, 0), chest: V(0, 0, 0), neck: V(0, 0, 0), head: V(0, 0, 0) };
  }
  headless(on) { this.noHead = on; const g = this.meshes[1].geometry; g.drawRange.start = on ? 1e9 : 0; g.drawRange.count = g.index.count; }
  #side(S, s) { const o = { s }; for (const k of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) o[k] = V(S[k]); const pole = (a, b, c) => b.clone().sub(a.clone().add(c).multiplyScalar(0.5)); o.armPole = pole(o.shoulder, o.elbow, o.wrist); o.legPole = pole(o.hip, o.knee, o.ankle); for (const [n, a, b] of [['ua', 'shoulder', 'elbow'], ['fa', 'elbow', 'wrist'], ['th', 'hip', 'knee'], ['sh', 'knee', 'ankle']]) { o[n] = o[b].clone().sub(o[a]); o[n + 'L'] = o[n].length(); } o.S = V(0, 0, 0); o.E = V(0, 0, 0); return o; }
  #put(i, now, q, bind) { t2.copy(bind).applyQuaternion(q); this.bones[i].matrixWorld.compose(t1.copy(now).sub(t2), q, one); }
  /** put every bone where this.P says */
  solve() {
    const { J, P, at } = this, wx = V.w ??= new THREE.Vector3(); this.#put(0, P.pelvis, P.qp, J.pelvis); const go = (out, from, q, a, b) => out.copy(b).sub(a).applyQuaternion(q).add(from);
    go(at.waist, P.pelvis, P.qp, J.pelvis, J.waist); this.#put(1, at.waist, P.qs, J.waist); go(at.chest, at.waist, P.qs, J.waist, J.chest); this.#put(2, at.chest, P.qc, J.chest); go(at.neck, at.chest, P.qc, J.chest, J.neck); this.#put(3, at.neck, P.qh, J.neck); go(at.head, at.neck, P.qh, J.neck, J.head);
    for (let k = 0; k < 2; k++) {
      const s = this.side[k], a = P.arms[k], l = P.legs[k], i = 4 + 3 * k, j = 10 + 3 * k; go(s.S, at.chest, P.qc, J.chest, s.shoulder); this.#chain(s.S, a.wrist, a.pole, s.uaL, s.faL, s.E);
      basisQ(this.q[i], s.ua, s.armPole, t2.copy(s.E).sub(s.S), wx.copy(this.pn)); this.#put(i, s.S, this.q[i], s.shoulder); basisQ(this.q[i + 1], s.fa, s.armPole, t2.copy(a.wrist).sub(s.E), wx); this.#put(i + 1, s.E, this.q[i + 1], s.elbow); this.#put(i + 2, a.wrist, s.hand0 ? q2.copy(a.q).multiply(s.hand0) : a.q, s.wrist);
      go(s.S, P.pelvis, P.qp, J.pelvis, s.hip); this.#chain(s.S, l.ankle, l.pole, s.thL, s.shL, s.E); basisQ(this.q[j], s.th, s.legPole, t2.copy(s.E).sub(s.S), wx.copy(this.pn)); this.#put(j, s.S, this.q[j], s.hip); basisQ(this.q[j + 1], s.sh, s.legPole, t2.copy(l.ankle).sub(s.E), wx); this.#put(j + 1, s.E, this.q[j + 1], s.knee); this.#put(j + 2, l.ankle, l.q, s.ankle);
    }
  }
  pn = new THREE.Vector3();
  /** middle joint of a two-bone chain; the end is pulled in when it is out of reach */
  #chain(a, c, pole, l1, l2, out) { const d = t2.copy(c).sub(a), max = (l1 + l2) * 0.997; let D = d.length(); if (D > max) { c.copy(a).addScaledVector(d, max / D); D = max; } d.normalize(); const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); this.pn.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return out.copy(a).addScaledVector(d, x).addScaledVector(this.pn, h); }
}
export function createRider(ctx, model) {
  const meta = model.assets.head.rider, mat = model.env.apply(model.material.make({}, true)), K = model.key, sit = new Figure(meta.ride, model.assets.parts, ['rideBody', 'rideHead'], mat), walk = new Figure(meta.walk, model.assets.parts, ['walkBody', 'walkHead'], mat, [0.110, -0.977, -0.183]); model.sprung.add(sit.group); walk.group.rotation.order = 'YXZ'; walk.group.visible = false; ctx.scene.add(walk.group);
  const ownGrip = V(K.grip), gripDir = V(K.gripDir).normalize(), eye = V(meta.eye), R = { sit, walk, foot: 1, t: 0, look: 0, lookP: 0, body: 0, yaw: 0, crouch: 0, sway: 0, push: 0, bob: 0, paddle: 0, pedal: 0 };
  /** where the rider sits: hip (middle of the pelvis), back = how much more upright than on the own bike (rad), grip of the right hand, steer and axis of the handlebar, foot = right ankle on its rest,
   *  down = right ankle on the road when standing, crank = pedals [y, z, radius] */
  const seat = o => ({ two: true, back: 0, twist: true, foot: [0.232, 0.41, 0.075], ...o, hip: V(o.hip), grip: V(o.grip), steer: V(o.steer), axis: V(o.axis ?? [0, 1, 0]).normalize(), down: V(o.down ?? [0.305, 0.092, o.hip[2] - 0.135]) });
  R.own = seat({ hip: meta.ride.pelvis, grip: K.grip, steer: K.steer, axis: K.steerDir, down: [0.305, 0.092, 0.17] }); R.seat = R.own;
  /** sit on something else. node: what the body hangs on (its frame is the frame of the vehicle) */
  R.sitOn = (node, o) => { R.seat = o ? seat(o) : R.own; node.add(sit.group); };
  /** o: {bar, lean, speed, accel, yaw (rad/s), foot 0..1, gas, brake, xf, xr, look, lookPitch, night, reverse, air, bounce, pedal (turns of the crank)} */
  R.ride = (dt, o) => {
    R.t += dt; const J = sit.J, P = sit.P, W = R.seat, v = Math.abs(o.speed), f = Math.min(1, v / 27.8); R.foot = o.foot; const k = R.foot * R.foot * (3 - 2 * R.foot);
    R.look += (clamp(o.yaw * 0.55 + o.bar * 0.5 * (1 - f), -0.75, 0.75) + clamp(o.look, -1.1, 1.1) * 0.85 - R.look) * ease(6, dt); R.lookP += (clamp(o.lookPitch, -0.5, 0.6) - R.lookP) * ease(6, dt); R.crouch += (sstep(9, 28, v) * 0.16 + (o.air ? 0.10 : 0) - R.crouch) * ease(2.2, dt); R.push += (clamp(o.accel / 9, -1, 1) - R.push) * ease(5, dt); R.sway += (o.lean - R.sway) * ease(5, dt); R.bob += (clamp(o.bounce, -0.05, 0.05) - R.bob) * ease(16, dt);
    const breathe = Math.sin(R.t * 1.7) * 0.006 * (1 - f), bar = o.bar, roll = -R.sway * 0.13 + k * 0.05, pitch = -R.crouch * (W === R.own ? 1 : 0.5) + W.back + R.push * 0.055 - Math.abs(bar) * 0.20; // + leans back
    P.pelvis.copy(W.hip); P.pelvis.x += R.sway * 0.035 - k * 0.030; P.pelvis.y += R.bob * 0.5 - k * 0.006 + (o.air ? 0.03 : 0); P.pelvis.z += -R.push * 0.012; euler(P.qp, pitch * 0.25, -bar * 0.08, roll * 0.5); euler(P.qs, pitch * 0.65 + breathe, -bar * 0.22, roll * 0.9); euler(P.qc, pitch + breathe * 1.6 - R.bob * 0.6, -bar * 0.42, roll); euler(P.qh, R.crouch * 0.55 - R.lookP * 0.7 - R.push * 0.02, -R.look, clamp(o.lean * 0.62, -0.42, 0.42) - k * 0.03);
    // hands stay on the grips; the right one twists the throttle
    q1.setFromAxisAngle(W.axis, -bar); for (let i = 0; i < 2; i++) { const s = sit.side[i], a = P.arms[i], g = tg.set(s.s * W.grip.x, W.grip.y, W.grip.z), h = th.set(s.s * ownGrip.x, ownGrip.y, ownGrip.z); a.q.identity(); if (i === 1 && W.twist) a.q.setFromAxisAngle(gripDir, 0.10 - o.gas * 0.34); a.wrist.copy(s.wrist).sub(h).applyQuaternion(a.q).add(g).sub(W.steer).applyQuaternion(q1).add(W.steer); a.q.premultiply(q1); a.pole.copy(s.armPole).applyQuaternion(P.qc); }
    // feet: on the pegs, the left one on the road when standing
    for (let i = 0; i < 2; i++) { const s = sit.side[i], l = P.legs[i]; let d = !W.two ? 0 : i === 0 ? k : o.reverse ? k : 0; const step = o.reverse ? Math.sin(R.paddle + i * Math.PI) : 0; if (W === R.own) l.ankle.copy(s.ankle); else l.ankle.set(s.s * W.foot[0], W.foot[1], W.foot[2]); l.q.identity(); l.pole.copy(s.legPole);
      if (W.crank) { const a = (o.pedal + (i ? 0.5 : 0)) * Math.PI * 2, [cy, cz, r] = W.crank; l.ankle.set(s.s * W.foot[0], cy + 0.105 + Math.cos(a) * r, cz + 0.02 - Math.sin(a) * r); euler(l.q, -0.18 - 0.16 * Math.sin(a), 0, 0); l.pole.set(s.s * 0.12, 0.35, -1); }
      if (d > 0) { const gy = W.down.y - o.drop + (o.reverse ? Math.max(0, -step) * 0.05 : 0); t1.set(s.s * (W.down.x + 0.05 * Math.sin(d * Math.PI)), gy - s.s * o.tilt * W.down.x, W.down.z - (o.reverse ? step * 0.10 : 0)); l.ankle.lerp(t1, d); l.ankle.y += Math.sin(d * Math.PI) * 0.03; euler(l.q, -0.04 * d, -s.s * 0.16 * d, -o.tilt * d); t1.set(s.s * 0.30, 0.1, -1); l.pole.normalize().lerp(t1, d); } }
    if (o.reverse) R.paddle += dt * 5; if (o.brake > 0.05) { euler(q2, 0.10 * o.brake, 0, 0); P.legs[1].q.premultiply(q2); }
    R.carry?.(sit); /* a weapon in his hand: game/hathiyar_gaadi.js */ sit.solve(); sit.eye.copy(eye).applyQuaternion(P.qh).add(sit.at.head); return R;
  };
  R.show = mode => { sit.group.visible = mode === 'bike'; walk.group.visible = mode === 'walk'; };
  // ---- the standing body in the pose of the seated one. Both have their own resting shape, so every joint gets the turn that brings it to the same place
  const turn = (a, b) => Q().setFromUnitVectors(a.clone().normalize(), b.clone().normalize()), bone = (F, a, b) => F.J[b].clone().sub(F.J[a]), AP = turn(bone(walk, 'pelvis', 'waist'), bone(sit, 'pelvis', 'waist')), AS = turn(bone(walk, 'waist', 'chest'), bone(sit, 'waist', 'chest')), AC = turn(bone(walk, 'chest', 'neck'), bone(sit, 'chest', 'neck')), AN = turn(bone(walk, 'neck', 'head'), bone(sit, 'neck', 'head'));
  const AH = [0, 1].map(i => { const s = i ? 1 : -1, f = ownGrip.clone().multiply(t1.set(s, 1, 1)).sub(sit.side[i].wrist), g = gripDir.clone().multiply(t1.set(s, 1, 1)).negate(); return basisQ(Q(), V(s * 0.1, -0.98, -0.18), V(0, 0, -1), f, g).clone(); }); // hanging hand -> hand round a grip
  R.gripTurn = AH;
  /** o = pose for the standing body that looks like P of the seated one */
  R.asWalker = (o, P = sit.P) => { copyPose(o, P); o.qp.multiply(AP); o.qs.multiply(AS); o.qc.multiply(AC); o.qh.multiply(q2.identity().slerp(AN, 0.35)); for (let i = 0; i < 2; i++) { o.arms[i].q.multiply(AH[i]); o.legs[i].pole.normalize(); o.arms[i].pole.normalize(); } return o; };
  return R;
}
