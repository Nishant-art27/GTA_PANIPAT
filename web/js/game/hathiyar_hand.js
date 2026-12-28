// His bare hands are baked open (bike/build/hero.mjs). Round a grip they have to close: this bends the four fingers at their three joints and lays the thumb over, once per side, and hands back the same mesh with other corners.
// Frame: a hanging hand, origin = wrist, -y down the fingers, -z = side of the thumb, palm towards the body (x negative for the right one). Joints and gaps measured on the mesh (data/work/team/dukaan/tests/hand_plan.js).
import * as THREE from 'three';
const { sin, cos, min, max } = Math, soft = v => { v = max(0, min(1, v)); return v * v * (3 - 2 * v); }, D = Math.PI / 180;
/** gap between two fingers: z at the knuckle and at the tips */ const GAP = [[-0.0390, -0.0470], [-0.0195, -0.0290], [-0.0005, -0.0070]], JOINT = [-0.099, -0.127, -0.148], KNUCKLE = -0.100, TIP = -0.155;
/** degrees at the three joints: index finger (at the trigger), middle, ring, little one */ export const FIST = { trigger: [[26, 50, 24], [66, 72, 40], [68, 72, 40], [66, 68, 38]], round: [[62, 70, 38], [66, 72, 40], [68, 72, 40], [66, 68, 38]] };
const finger = (y, z) => { const t = (y - KNUCKLE) / (TIP - KNUCKLE); for (let i = 0; i < 3; i++) if (z < GAP[i][0] + (GAP[i][1] - GAP[i][0]) * t) return i; return 3; }, thumbAt = (y, z) => y > -0.116 && y < -0.030 && z < -0.048 + (y + 0.060) * 0.3;
/** geometry of the hands of `fig` with the sides in `close` ({ 0: FIST.round, 1: FIST.trigger }) shut */
export function closeHands(mesh, fig, close) {
  const g = mesh.geometry.clone(), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
  for (const k of [0, 1]) {
    if (!close[k]) continue; const S = fig.side[k], back = S.hand0.clone().invert(), way = S.s > 0 ? -1 : 1, mine = [], mid = [0, 1, 2, 3].map(() => JOINT.map(() => [0, 0])); // way: towards the palm
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (Math.sign(v.x) !== S.s) continue; v.sub(S.wrist).applyQuaternion(S.hand0); if (v.y > -0.030) continue; const th = thumbAt(v.y, v.z), f = th ? 4 : v.y < KNUCKLE + 0.022 ? finger(v.y, v.z) : -1; if (f < 0) continue; mine.push(i, f); if (f < 4) JOINT.forEach((y, j) => { if (Math.abs(v.y - y) < 0.004) { mid[f][j][0] += v.x; mid[f][j][1]++; } }); }
    for (let q = 0; q < mine.length; q += 2) {
      const i = mine[q], f = mine[q + 1]; v.fromBufferAttribute(p, i).sub(S.wrist).applyQuaternion(S.hand0); w.fromBufferAttribute(n, i).applyQuaternion(S.hand0); const y0 = v.y, turn = (px, py, a) => { const c = cos(a), s = sin(a), x = v.x - px, y = v.y - py; v.x = px + x * c - y * s; v.y = py + x * s + y * c; const nx = w.x * c - w.y * s; w.y = w.x * s + w.y * c; w.x = nx; };
      if (f === 4) { const a = soft((-0.050 - y0) / 0.040), c = cos(-0.42 * a), s = sin(-0.42 * a); turn(S.s * -0.006, -0.050, way * 0.62 * a); const y = v.y + 0.050, z = v.z + 0.052; v.y = -0.050 + y * c - z * s; v.z = -0.052 + y * s + z * c; const ny = w.y * c - w.z * s; w.z = w.y * s + w.z * c; w.y = ny; } // the thumb goes over to the other side of the grip
      else for (let j = 2; j >= 0; j--) { const m = mid[f][j], a = soft((JOINT[j] + 0.008 - y0) / 0.016); if (a > 0) turn(m[1] ? m[0] / m[1] : 0, JOINT[j], way * close[k][f][j] * D * a); }
      v.applyQuaternion(back).add(S.wrist); w.applyQuaternion(back); p.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i, w.x, w.y, w.z);
    }
  }
  p.needsUpdate = n.needsUpdate = true; return g;
}
