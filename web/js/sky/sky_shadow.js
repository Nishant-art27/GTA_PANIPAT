// Sun shadows: three cascades side by side in one depth map (radius 12 / 45 / 150 m, centred ahead of the camera).
// Uses three's own SunLight path, so every material gets them; the sampling function is in core/materials.js.
// Only the cascades that are due are drawn, each in its own tile. At night nothing is drawn for the sun.
// The sun moves (city/clock.js): the axes of the light follow SUN_DIR in every frame. The grid of the map hangs on a point near the camera, so edges glide instead of flickering.
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SUN_DIR } from './sky_glsl.js';
const R = [12, 45, 150], AHEAD = [0.62, 0.60, 0.55], EVERY = [1, 1, 3], FLAT = [0.16, 0.2, 0.3]; // FLAT: lower than this (tangent) the boxes do not get longer, a setting sun would draw half the city
class TileFrustum extends THREE.Frustum { min = 0; intersectsSphere(s) { return s.radius >= this.min && super.intersectsSphere(s); } } // far cascades skip small things
class Tile extends THREE.LightShadow { // what three's shadow renderer sees: one light per cascade
  constructor(i) { super(new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); this.i = i; this._frustum = new TileFrustum(); this._frustum.min = [0, 0.35, 1.6][i]; this._frameExtents.set(3, 1); this.view = new THREE.Vector4(i, 0, 1, 1); this.at = new THREE.Vector3(1e9, 0, 0); }
  updateMatrices() {}
  getViewport() { return this.view; }
  // three reads this right before it binds and clears the map; the map's own scissor then keeps the clear inside this tile
  get autoUpdate() { const s = this.mapSize; this.map?.scissor.set(this.i * s.x, 0, s.x, s.y); return true; }
  set autoUpdate(_) {}
}
class CascadeShadow extends THREE.LightShadow { // what the materials see
  constructor() { super(new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); this.isSunLightShadow = true; this._frameExtents.set(3, 1); this._viewportCount = 3; this._cascadeData = R.map(() => new THREE.Vector4()); this._matrices = R.map(() => new THREE.Matrix4()); }
  getMatrix(i = 0) { return this._matrices[i]; }
  updateMatrices() {}
}
export class SunShadow {
  constructor(ctx, size = 2048) {
    this.ctx = ctx; this.frame = 0; const sun = this.sun = new SunLight(0xffffff, 1); sun.name = 'sun'; sun.castShadow = true; sun.target = new THREE.Object3D(); // target: only so that code written for a DirectionalLight does not trip
    const old = sun.shadow; sun.shadow = new CascadeShadow(); old.dispose?.(); ctx.scene.add(sun); ctx.sun = sun;
    this.tiles = R.map((_, i) => new Tile(i)); this.proxies = this.tiles.map(shadow => ({ isLight: true, isSunLight: true, name: 'sun' + shadow.i, shadow }));
    this.dir = new THREE.Vector3(); this.basis = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.quat = new THREE.Quaternion(); this.turn();
    this.setSize(size); this.drawn = 0;
    const map = ctx.renderer.shadowMap, render = map.render, self = this; map.type = THREE.PCFShadowMap;
    map.render = function (lights, scene, camera) { // shared by every renderer.render(): draws the due cascades and any other light that is switched on
      const list = []; for (const l of lights) { if (l === sun) list.push(...self.#due(camera)); else if (l.intensity > 0 && l.visible) list.push(l); }
      if (list.length) render.call(this, list, scene, camera);
    };
  }
  /** the axes of the light, after the sun has moved */
  turn() { if (this.dir.equals(SUN_DIR)) return; this.dir.copy(SUN_DIR); this.sun.position.copy(SUN_DIR); this.basis.lookAt(_o, _g.copy(SUN_DIR).negate(), _up); this.inv.copy(this.basis).transpose(); this.quat.setFromRotationMatrix(this.basis); }
  setSize(size) {
    if (this.size === size) return; this.size = size; const { renderer } = this.ctx, rev = renderer.state.buffers.depth.getReversed(); this.map?.depthTexture?.dispose(); this.map?.dispose();
    const m = this.map = new THREE.WebGLRenderTarget(size * 3, size, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), d = m.depthTexture = new THREE.DepthTexture(size * 3, size, THREE.UnsignedIntType);
    d.format = THREE.DepthFormat; d.compareFunction = rev ? THREE.GreaterEqualCompare : THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; m.scissorTest = true; m.texture.name = 'sunShadow';
    for (const s of [this.sun.shadow, ...this.tiles]) { s.map = m; s.mapSize.set(size, size); } for (const t of this.tiles) t.at.x = 1e9;
    renderer.initRenderTarget(m);                   // at night nothing is drawn into it, but the shaders still need a valid depth texture
  }
  #due(camera) {
    const sh = this.sun.shadow; if ((this.sun.intensity <= 0 && !(this.warm > 0 && this.warm--)) || !this.enabled || camera !== this.ctx.camera) return []; this.frame++; const out = [], tan = SUN_DIR.y / Math.hypot(SUN_DIR.x, SUN_DIR.z), turns = tan < 0.55 && (this.frame + 2) % EVERY[2] === 0; // low sun: long boxes with much in them, so the 45 m map pauses while the 150 m map is drawn
    const p = _p.setFromMatrixPosition(camera.matrixWorld), f = _f.setFromMatrixColumn(camera.matrixWorld, 2).negate(); const high = Math.max(p.y - 6, 0), steep = Math.hypot(f.x, f.z); f.y = 0; f.normalize();
    for (let i = 0; i < 3; i++) {
      const t = this.tiles[i], r = R[i] * (1 + Math.min(high / 60, 3) * (i === 2 ? 1 : 0.6)), g = _g.copy(p).addScaledVector(f, r * AHEAD[i] * steep + (steep < 0.99 ? Math.min(high * 1.2, 400) * steep : 0)); g.y = Math.min(p.y * 0.5, 4); _a.set(Math.round(p.x / 200) * 200, 0, Math.round(p.z / 200) * 200); // from the air the cascades grow and move on
      const far = g.distanceTo(t.at) > r * 0.25; if (!far && ((this.frame + i) % EVERY[i] !== 0 || (i === 1 && turns))) continue; t.at.copy(g);
      const texel = 2 * r / this.size, flat = Math.max(tan, FLAT[i]), back = r / flat * 1.05 + 110, front = r / flat * 1.05 + 25; g.sub(_a).applyMatrix4(this.inv); g.x = Math.round(g.x / texel) * texel; g.y = Math.round(g.y / texel) * texel; g.z = Math.round(g.z / 4) * 4; g.applyMatrix4(this.basis).add(_a);
      const c = t.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 0; c.far = back + front; c.quaternion.copy(this.quat); c.position.copy(g).addScaledVector(SUN_DIR, back); c._reversedDepth = this.ctx.renderer.state.buffers.depth.getReversed(); c.updateProjectionMatrix(); c.updateMatrixWorld();
      t._updateMatrix(c, sh._matrices[i], t._frustum, t.view); sh._cascadeData[i].set(texel, 0.35 * texel / c.far + 2e-5, 0, 0); out.push(this.proxies[i]); this.drawn++;
    }
    return out;
  }
  enabled = true; warm = 0; // warm: frames in which the map is drawn although it is night, to have the programs ready for the morning
}
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _g = new THREE.Vector3(), _a = new THREE.Vector3(), _o = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
