// One room in the scene: takes the arrays of room_worker.js, puts them behind their door and works out the light of this moment (lamps, daylight through the openings, sun, street at night).
// One room is shown at a time, but it can have several storeys (v.up): three sets of numbers take turns, so that through the hole of a staircase one sees the floor above and the one below in their own light.
import * as THREE from 'three';
import { createRoomMaterial, LAMPS, OPENINGS } from './room_mat.js';
import { SUN_DIR } from '../sky/sky_glsl.js';
const { max, min, cos, sin, sqrt, abs } = Math, lerp = (a, b, t) => a + (b - a) * t, lin = c => { const f = s => { const v = (c >> s & 255) / 255; return v * (v * (v * 0.305306011 + 0.682171111) + 0.012522878); }; return [f(16), f(8), f(0)]; };
const ATTR = [['position', 'pos', 3, false], ['normal', 'nor', 4, true], ['uv', 'uv', 2, false], ['tint', 'tint', 4, true], ['aux', 'aux', 4, false], ['room', 'room', 4, false]];
export class RoomView {
  constructor(ctx) {
    this.ctx = ctx; this.now = null; const sh = ctx.modules.shops, probe = { uniforms: {}, vertexShader: '', fragmentShader: '' }; let goods = null; try { sh?.material?.onBeforeCompile?.(probe, ctx.renderer); goods = probe.uniforms.uRooms ?? null; } catch { /* without the shops there are no pictures of vegetables */ }
    this.mat = createRoomMaterial(ctx, goods?.value ? goods : null); this.u = this.mat.uniforms;
    this.sets = [this.mat, createRoomMaterial(ctx, goods?.value ? goods : null), createRoomMaterial(ctx, goods?.value ? goods : null)]; this.on = []; /* the storeys to be seen now */ this.sw = { lamp: 1, fan: 1, tv: 1 };
    // a few triangles far below the city: with them both shaders are compiled while the loading screen is still there (sky.js looks round once and draws what is hidden)
    const g = new THREE.BufferGeometry(); for (const [n, , k] of ATTR) g.setAttribute(n, new THREE.BufferAttribute(n === 'aux' || n === 'room' || n === 'tint' ? new Uint8Array(3 * k) : new Float32Array(3 * k), k, n === 'tint')); this.warm = [this.mat.main, this.mat.glass].map(m => { const o = new THREE.Mesh(g, m); o.position.y = -500; o.frustumCulled = false; o.visible = false; ctx.scene.add(o); return o; });
  }
  /** arrays -> meshes, not yet to be seen. at = { x, z: left end of the front seen from the street, y: floor, nx, nz: out of the wall } */
  build(msg, at, room = msg.room) {
    const set = this.sets[(room.level ?? 0) % 3]; at = { ...at, y: at.y + (room.base ?? 0) };
    const mesh = (a, mat, order) => { const g = new THREE.BufferGeometry(); for (const [n, k, c, norm] of ATTR) { const b = new THREE.BufferAttribute(a[k], c, norm); b.onUpload(function () { this.array = null; }); g.setAttribute(n, b); } g.setIndex(new THREE.BufferAttribute(a.idx, 1)); g.boundingBox = new THREE.Box3(new THREE.Vector3(a.bb[0], a.bb[1], a.bb[2]), new THREE.Vector3(a.bb[3], a.bb[4], a.bb[5])); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.matrixAutoUpdate = false; m.count = a.m; return m; };
    const group = new THREE.Group(), main = mesh(msg.main, set.main, -10); group.add(main); if (msg.glass) group.add(mesh(msg.glass, set.glass, 8)); group.matrixAutoUpdate = false; group.matrix.set(at.nz, 0, at.nx, at.x, 0, 1, 0, at.y, -at.nx, 0, at.nz, at.z, 0, 0, 0, 1); group.visible = false; const v = { group, at, room, set, up: [], sw: { lamp: 1, fan: 1, tv: 1 }, sun: 0, look: 0, clear: 0, tris: msg.main.m / 3, uploaded: false }; v.lamps = this.#lamps(room); this.ctx.scene.add(group); group.updateMatrixWorld(true); return v;
  }
  /** sends the arrays to the graphics card in this frame, behind the walls of the house, so that nothing stops when somebody walks in */
  upload(v) { if (v.uploaded) return; v.uploaded = true; const L = v.group.children; for (const m of L) { m.frustumCulled = false; m.geometry.setDrawRange(0, 3); } v.group.visible = true; const last = L.at(-1); last.onAfterRender = () => { last.onAfterRender = () => {}; for (const m of L) { m.frustumCulled = true; m.geometry.setDrawRange(0, Infinity); } if (!this.on.includes(v)) v.group.visible = false; }; }
  /** strength of each lamp, so that a table in the middle of any room gets the same light, few lamps or many */
  #lamps(R) { let sum = 0, n = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const x = R.W * (i + 0.5) / 5, z = -(0.28 + (R.D - 0.28) * (j + 0.5) / 5); for (const L of R.lamps) { const dx = L.u - x, dy = L.y - 0.8, dz = -L.d - z, d = dx * dx + dy * dy + dz * dz; if (R.near && d > 20) continue; /* many rooms on one floor: each has its own lamp, the others are behind walls */ sum += max(0, dy / sqrt(d)) / (d + 0.25); } n++; } return n / max(sum, 1e-3); }
  show(v) {
    this.now = v; if (!v) { this.storey(null, 0); this.#people(null, 0); return; } this.storey(v, 0);
  }
  /** he is on this floor of the house v now: it is drawn, and the ones next to it */
  storey(v, k) {
    const L = v ? [v, ...v.up].filter(w => w && abs(w.room.level - k) < 2) : []; for (const w of this.on) if (!L.includes(w)) w.group.visible = false; const old = this.on; this.on = L; this.at = L.find(w => w.room.level === k) ?? v; for (const w of L) if (!old.includes(w)) { w.group.visible = true; for (const m of w.group.children) { m.frustumCulled = true; m.geometry.setDrawRange(0, Infinity); } this.#numbers(w); } if (v) this.light(0);
  }
  #numbers(v) {
    const u = v.set.uniforms, R = v.room, L = R.look, C = [lin(L.wall.c), lin(L.wall.c2), lin(L.ceil.c), lin(L.floor.c)], h = (L.wall.h || 0) / R.H, wall = C[0].map((c, i) => lerp(c, C[1][i], h)); u.uBox.value.set(R.W, R.H, R.D); u.uWallC.value.set(...wall); u.uCeilC.value.set(...C[2]); u.uFloorC.value.set(...C[3]);
    u.uTop.value.set(...[0, 1, 2].map(i => 0.55 * C[2][i] + 0.45 * wall[i])).multiplyScalar(0.62); u.uLow.value.set(...[0, 1, 2].map(i => 0.55 * C[3][i] + 0.45 * wall[i])).multiplyScalar(0.50); // light that floor, walls and ceiling give back
    R.lamps.slice(0, LAMPS).forEach((l, i) => { u.uL.value[i].set(l.u, l.kind === 'bulb' ? l.y : R.H - 0.05, -l.d, l.kind === 'bulb' ? 0.02 : l.len / 2); u.uM.value[i].set(l.t % 2 ? 0 : 1, l.t % 2 ? 1 : 0, (l.kind === 'panel' ? 2 : 0) + min(1, l.warm ?? 0) * 0.8, v.lamps); }); u.uLn.value = min(LAMPS, R.lamps.length);
    R.open.slice(0, OPENINGS).forEach(([a, b, y1, y0 = 0], i) => u.uO.value[i].set(a, b, y0, y1)); u.uOn.value = min(OPENINGS, R.open.length); v.sun = v.look = 0;
  }
  /** the lamps shine on the people too: they are drawn with the materials of the city (core/materials.js, uCityRoom) */
  #people(v, light) { const q = this.ctx.mat?.uniforms?.uCityRoom?.value; if (!q) return; if (v) { q[0].set(v.at.x, v.at.z, v.at.nx, v.at.nz); q[1].set(v.room.W, v.room.D, v.at.y, light); } else q[1].w = 0; }
  /** every frame while somebody is inside */
  light(dt) { if (this.now) for (const v of this.on) this.#light(v, dt); }
  #light(v, dt) {
    const { ctx } = this, u = v.set.uniforms, n = ctx.night, W = ctx.weather, dim = W ? min(1, (W.cloud ?? 0) * 0.55 + (W.dim ?? 0) * 0.25) : 0, a = v.at, day = (1 - n) * (1 - 0.55 * dim); const e = ctx.camera.position, dx = e.x - a.x, dz = e.z - a.z; u.uEye.value.set(dx * a.nz - dz * a.nx, e.y - a.y, dx * a.nx + dz * a.nz);
    const on = v.sw.lamp; u.uFan.value = v.room.fan * 7 * v.sw.fan; u.uTv.value = v.sw.tv; u.uGain.value.set(lerp(0.50, 0.80, n) * on, lerp(0.50, 0.72, n) * (0.12 + 0.88 * on) * (on ? 1 : 1 + 2 * (1 - n)), lerp(3.4, 5.5, n) * (0.02 + 0.98 * on)); u.uDay.value.set(0.92, 1.0, 1.10).multiplyScalar(1.2 * day + 0.10 * n); u.uOut.value.set(0.86, 0.98, 1.12).multiplyScalar(0.95 * day + 0.02); u.uOutLow.value.set(0.52, 0.48, 0.41).multiplyScalar(0.9 * day + 0.05 * n); u.uHour.value = ctx.clock?.h ?? 12;
    if (v === this.at) this.#people(v, (lerp(v.room.near || v.room.level ? 1.15 : 0.6, 2.3, n) + 0.5 * dim * (1 - n)) * (0.15 + 0.85 * on));
    // does the sun reach the door? The houses across the street, a flyover and the roof of a passage stand in its way
    const sx = SUN_DIR.x * a.nz - SUN_DIR.z * a.nx, sz = SUN_DIR.x * a.nx + SUN_DIR.z * a.nz; u.uSun.value.set(sx, SUN_DIR.y, sz); v.look -= dt; if (v.look <= 0) { v.look = 0.5; v.clear = !v.room.level && sz > 0.05 && SUN_DIR.y > 0.03 && day > 0.05 ? this.#sunny(v) : 0; } v.sun += (v.clear * day * (1 - dim) - v.sun) * (dt ? 1 - Math.exp(-dt * 3) : 1); const s = ctx.sun?.color, k = 2.6 * v.sun * (ctx.sun?.intensity ?? 1); u.uSunC.value.set((s?.r ?? 1) * k, (s?.g ?? 0.9) * k, (s?.b ?? 0.75) * k);
  }
  #sunny(v) { const { ctx } = this, [u0, u1] = v.room.door, m = (u0 + u1) / 2, a = v.at, c = ctx.collision; let free = 0; if (!c?.raycast) return 1; for (const [o, h] of [[m, 1.9], [m, 1.0], [u0 + 0.1, 1.5], [u1 - 0.1, 1.5]]) { const x = a.x + a.nz * o + a.nx * 0.5, z = a.z - a.nx * o + a.nz * 0.5, L = min(60, 26 / max(SUN_DIR.y, 0.05)), q = c.raycast(x, a.y + h, z, x + SUN_DIR.x * L, a.y + h + SUN_DIR.y * L, z + SUN_DIR.z * L, 0.6); if (q >= 1) free += 0.25; } return free; }
  drop(v) { if (!v) return; if (this.now === v) this.show(null); for (const w of [v, ...v.up]) if (w) { this.ctx.scene.remove(w.group); for (const m of w.group.children) m.geometry.dispose(); } v.gone = true; }
}
void cos; void sin;
