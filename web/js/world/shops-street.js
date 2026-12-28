// Draws everything placed by shops-place.js: one BatchedMesh, one draw call, two levels of detail, culled one by one.
import * as THREE from 'three';
import { PROPS } from './shops-props.js';
import { isShut } from './shops-hours.js';
const DRIVES = new Set(['scooter', 'bike', 'cycle']), MAX = 2600, NEAR = 34, FAR = 135, HANG = 78; // hanging goods are small: they go earlier
export class Street {
  constructor(ctx, props, mat) {
    let v = 0, n = 0; for (const k in props) for (const g of props[k]) { v += g.n; n += g.m; } const mesh = this.mesh = new THREE.BatchedMesh(MAX, v, n, mat); mesh.name = 'shops:street'; mesh.sortObjects = false; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = -1; this.geo = {};
    for (const k in props) this.geo[k] = props[k].map(g => { const q = new THREE.BufferGeometry(); for (const [a, b, s, nm] of [['position', 'pos', 3, false], ['normal', 'nor', 4, true], ['uv', 'uv', 2, false], ['tint', 'tint', 4, true], ['aux', 'aux', 4, false], ['room', 'room', 4, false]]) q.setAttribute(a, new THREE.BufferAttribute(g[b], s, nm)); q.setIndex(new THREE.BufferAttribute(g.idx, 1)); return mesh.addGeometry(q); });
    this.ctx = ctx; this.changed = null; /* (key) => something of this tile has come or gone with the hour */ this.dir = new THREE.Vector3(); this.items = new Map(); this.count = 0; this.clock = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color(); this.v4 = new THREE.Vector4(); ctx.scene.add(mesh);
    const any = Object.values(this.geo)[0]; if (any) { const id = mesh.addInstance(any[0]); mesh.setColorAt(id, this.v4.set(1, 1, 1, 1)); mesh.deleteInstance(id); } // colours from the start: otherwise the batch changes its form with the first goods, and two shaders are compiled in the middle of the ride
  }
  /** 'chai', 'cycle' ... of an item of the list */
  nameOf(o) { const N = this.nameBy ??= new Map(Object.entries(this.geo).map(([k, g]) => [g, k])); return N.get(o.g); }
  hour() { return this.ctx.clock?.h ?? (this.ctx.night > .5 ? 20.5 : 14.5); }
  /** L: [name, x, y, z, turn, size, colour, code]*, code: when it is there (shops-hours.js) */
  set(key, L) {
    this.clear(key); const out = [], h = this.hour(); for (let i = 0; i < L.length && this.count < MAX; i += 8) { const g = this.geo[L[i]]; if (!g) continue; const id = this.mesh.addInstance(g[1]); this.m.compose(this.p.set(L[i + 1], L[i + 2], L[i + 3]), this.q.setFromAxisAngle(this.up, L[i + 4]), this.s.setScalar(L[i + 5])); this.mesh.setMatrixAt(id, this.m); this.c.setHex(L[i + 6]); this.mesh.setColorAt(id, this.v4.set(this.c.r, this.c.g, this.c.b, L[i + 7])); out.push({ id, g, x: L[i + 1], z: L[i + 3], far: PROPS[L[i]]?.hang ? HANG : FAR, lod: 1, on: true, i: i / 8, code: L[i + 7], drives: DRIVES.has(L[i]), out: isShut(L[i + 7], h) }); this.count++; } this.items.set(key, out); this.clock = 0;
  }
  clear(key) { const l = this.items.get(key); if (!l) return; this.items.delete(key); for (const o of l) { this.mesh.deleteInstance(o.id); this.count--; o.dead = true; } }
  /** Goods go in and come out with the shop. A two-wheeler leaves or arrives only while nobody looks */
  update(dt, p) {
    this.clock -= dt; if (this.clock > 0) return; this.clock = .22; const h = this.hour(), look = this.ctx.camera.getWorldDirection(this.dir);
    for (const [key, l] of this.items) { let ch = false; for (const o of l) {
      const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), lod = d < NEAR + (o.lod ? 0 : 4) ? 0 : 1; if (o.code >= 8) { const out = isShut(o.code, h); if (out !== o.out && !(o.drives && d < 70 && dx * look.x + dz * look.z > d * .3)) { o.out = out; ch = true; } }
      const on = d < o.far && !o.out; if (on !== o.on) { o.on = on; this.mesh.setVisibleAt(o.id, on); } if (lod !== o.lod) { o.lod = lod; this.mesh.setGeometryIdAt(o.id, o.g[lod]); } } if (ch) this.changed?.(key); }
  }
}
