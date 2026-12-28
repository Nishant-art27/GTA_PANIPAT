// Shooting out of a vehicle: one hand on the bars or the wheel, the right arm with the weapon out to the side. Part of game/hathiyar.js.
// Two-wheelers, rickshaws, tractor: his seated body is seen anyway, bike/rider.js calls R.carry right before the bones are put. Cars: the shells are closed, so the standing body is put on the seat and only what sticks out of the right window shows; to the left he shoots through the other window and only the flash is seen.
import * as THREE from 'three';
const { sin, cos, PI, min, max, abs, atan2, asin, hypot } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, soft = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }, wrap = a => a - 2 * PI * Math.round(a / (2 * PI));
export function createRide(ctx, H, { gun, muzzle, HAND, GR, GRI }) {
  const B = ctx.modules.bike, P = ctx.player, R = B.rider, sit = R.sit, walk = R.walk, S = H.S, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), rot = (q, x, y, z = 0) => q.setFromEuler(eu.set(x, y, z, 'YXZ'));
  const inv = Q(), qv = Q(), D = Q(), q1 = Q(), qt = Q(), d = V3(), G = V3(), w = V3(), t = V3(), s0 = V3(), sc = V3(), pole = V3(), mtx = new THREE.Matrix4(), ONE = V3(1, 1, 1), AX = V3(1, 0, 0), AY = V3(0, 1, 0), back = R.gripTurn[1].clone().invert(); let way = null, rel = 0, side = '', ours = false;
  const closed = () => B.vehicle?.S?.how === 'door';
  /** the direction he aims at (world) seen from the vehicle: rel = compass angle from its nose */
  const local = m => { m.decompose(s0, qv, sc); inv.copy(qv).invert(); d.copy(way).applyQuaternion(inv); rel = atan2(d.x, -d.z); return rot(D, asin(clamp(d.y, -1, 1)) + 0.08 * S.kick, -rel); };
  /** his seated body, called by bike/rider.js */
  function carry(f) {
    if (!way || S.a <= 0 || closed()) return; const p = f.P, a = soft(S.a), arm = p.arms[1]; local(f.group.matrixWorld); qt.setFromAxisAngle(AY, -clamp(rel, -1.1, 1.5) * 0.42 * a); p.qc.premultiply(qt); qt.setFromAxisAngle(AY, -clamp(rel, -1.1, 1.5) * 0.18 * a); p.qs.premultiply(qt); qt.setFromAxisAngle(AY, -clamp(rel, -1.2, 1.2) * 0.8); q1.copy(p.qh); p.qh.slerp(qt, a * 0.9);
    // shoulder of the turned trunk + the arm nearly stretched
    G.copy(f.side[1].shoulder).sub(f.J.chest).applyQuaternion(p.qc).add(f.at.chest); G.addScaledVector(d, 0.50 - 0.03 * S.kick); G.y += 0.03; q1.copy(D).multiply(GR); w.copy(HAND[1]).applyQuaternion(q1).multiplyScalar(-1).add(G); q1.multiply(back); arm.wrist.lerp(w, a); arm.q.slerp(q1, a); arm.pole.normalize().lerp(pole.set(0.45, -0.85, 0.15).normalize(), a);
  }
  /** in a closed car: the standing body on the seat, trunk a little out to the right */
  function driver() {
    const Ve = B.vehicle, W = Ve.S, f = walk, p = f.P, J = f.J, a = soft(S.a); Ve.node.updateMatrixWorld?.(true); local(Ve.node.matrixWorld); f.group.position.copy(s0); f.group.quaternion.copy(qv); const hx = W.hip[0], hy = W.hip[1], hz = W.hip[2]; p.pelvis.set(hx + 0.04 * a, hy + 0.02, hz); rot(p.qp, 0.10, 0); rot(p.qs, 0.12, -0.25 * a, -0.05 * a); rot(p.qc, 0.08, -0.55 * a, -0.10 * a); rot(p.qh, 0, -clamp(rel, 0, 1.5) * 0.8 * a);
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, l = p.legs[i], b = p.arms[i]; l.ankle.set(hx + s * 0.12, max(0.22, hy - 0.40), hz - 0.62); l.q.identity(); l.pole.set(s * 0.1, 1, -0.4); b.wrist.set(hx + s * 0.17, hy + 0.36, hz - 0.42); b.q.setFromAxisAngle(AX, 1.2); b.pole.set(s * 0.6, -0.6, 0.2); }
    const skin = W.skin ?? 0.85, belt = W.belt ?? 1.0; G.set(skin + 0.10 + 0.16 * a, belt + 0.15, hz - 0.20).addScaledVector(d, 0.14 - 0.03 * S.kick); q1.copy(D).multiply(GR); w.copy(HAND[1]).applyQuaternion(q1).multiplyScalar(-1).add(G); const arm = p.arms[1]; arm.wrist.lerp(w, a); arm.q.slerp(q1, a); arm.pole.set(0.30, -0.80, 0.45); f.solve(); f.group.updateMatrixWorld(true); q1.copy(arm.q); return arm.wrist;
  }
  const hide = () => { if (ours) { ours = false; if (B.vehicle) walk.group.visible = false; } };
  return {
    carry, get rel() { return rel; }, get side() { return side; },
    /** may he shoot that way? On two wheels not straight back over the left shoulder */ get free() { return side !== ''; },
    /** after the vehicle and its rider are drawn: puts the weapon there. dir = where he aims (world). -> the weapon is to be seen or the shot leaves by the left window */
    place(dir) {
      way = dir; const Ve = B.vehicle; if (!Ve || S.a <= 0.02) { hide(); side = ''; R.carry = Ve && S.up > 0 ? carry : null; return false; } R.carry = carry; const m = gun.userData.m;
      if (closed()) {
        local(Ve.node.matrixWorld); const W = Ve.S, left = rel < -0.22 && rel > -2.95; if (left) { hide(); side = 'left'; muzzle.set(-(W.skin ?? 0.85) - 0.05, (W.belt ?? 1) + 0.16, W.hip[2] - 0.12).applyMatrix4(Ve.node.matrixWorld); return null; }
        side = 'right'; w.copy(driver()); if (!ours) { ours = true; walk.group.visible = true; } t.copy(HAND[1]).applyQuaternion(q1).add(w); qt.copy(q1).multiply(GRI); gun.matrixWorld.multiplyMatrices(walk.group.matrixWorld, mtx.compose(t, qt, ONE)); }
      else { hide(); local(sit.group.matrixWorld); side = rel > -1.75 && rel < 2.85 ? 'right' : ''; const arm = sit.P.arms[1]; q1.copy(arm.q).multiply(R.gripTurn[1]); t.copy(HAND[1]).applyQuaternion(q1).add(arm.wrist); qt.copy(q1).multiply(GRI); gun.matrixWorld.multiplyMatrices(sit.group.matrixWorld, mtx.compose(t, qt, ONE)); }
      muzzle.set(...m.muzzle).applyMatrix4(gun.matrixWorld); return S.a > 0.3;
    },
    stop() { hide(); way = null; side = ''; if (R.carry === carry) R.carry = null; },
  };
}
