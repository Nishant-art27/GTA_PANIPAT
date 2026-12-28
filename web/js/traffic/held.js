// What people hold in the right hand: the weapons. One draw call for every kind of weapon, however many carry it. A weapon is bent into the palm by the same vertex shader that moves the people (kind 31 in limbs.js), so it can never be beside the hand.
// The shape comes from ctx.modules.hathiyar.model(id) -> { geometry, material, grip: [x, y, z], muzzle: [x, y, z] } (muzzle to -z, y up, metres); as long as there is none, a plain one is built here.
import * as THREE from 'three'; import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; import { LIMBS } from './limbs.js'; import { handsOf } from './gestures.js';
const CAP = 64, PARS = /* glsl */`
attribute vec2 aHand; uniform highp sampler2D uInst, uPiv, uMtx; varying float vHeld;
#define aRig vec4( 0.0, 1.0, 1.0, 0.0 )
void turn( inout vec2 v, float a ) { float s = sin( a ), c = cos( a ); v = vec2( c * v.x - s * v.y, s * v.x + c * v.y ); }
${LIMBS}
vec4 heldData( int k ) { int i = int( aHand.x + 0.5 ); return texelFetch( uInst, ivec2( ( i % 64 ) * 4 + k, i / 64 ), 0 ); }
void held( inout vec3 P, inout vec3 N ) {
	int i = int( aHand.x + 0.5 ) * 4, w = textureSize( uMtx, 0 ).x, p = int( aHand.y + 0.5 ); vec4 B = heldData( 1 ); vHeld = B.w; limbs( P, N, 31, heldData( 0 ), heldData( 2 ), texelFetch( uPiv, ivec2( p % 64, p / 64 ), 0 ), heldData( 3 ), B.z );
	mat4 M = mat4( texelFetch( uMtx, ivec2( i % w, i / w ), 0 ), texelFetch( uMtx, ivec2( ( i + 1 ) % w, ( i + 1 ) / w ), 0 ), texelFetch( uMtx, ivec2( ( i + 2 ) % w, ( i + 2 ) / w ), 0 ), texelFetch( uMtx, ivec2( ( i + 3 ) % w, ( i + 3 ) / w ), 0 ) ); P = ( M * vec4( P, 1.0 ) ).xyz; N = normalize( mat3( M ) * N );
}
`;
/** a plain weapon: metal and wood from boxes and tubes */
function plain(id) {
  const parts = [], part = (g, x, y, z, c, rx = 0) => { g = g.index ? g.toNonIndexed() : g; g.rotateX(rx); g.translate(x, y, z); const n = g.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(c); for (let i = 0; i < n; i++) q.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); };
  const box = (x, y, z, w, h, l, c, rx) => part(new THREE.BoxGeometry(w, h, l), x, y, z, c, rx), tube = (x, y, z, r, l, c) => part(new THREE.CylinderGeometry(r, r, l, 10), x, y, z, c, Math.PI / 2), M = 0x1a1c1f, S = 0x4a4d52, W = 0x4a2a14; let far = 0.17;
  if (handsOf(id) === 1) { const r = /revolver/.test(id), k = /katta/.test(id); box(0, -0.030, 0.008, 0.026, 0.100, 0.042, k ? W : M, 0.22); if (r || k) { tube(0, 0.052, -0.085, 0.0095, 0.15, S); if (r) tube(0, 0.046, -0.012, 0.021, 0.040, S); box(0, 0.040, 0.010, 0.020, 0.036, 0.075, S); } else { box(0, 0.050, -0.055, 0.026, 0.032, 0.185, M); box(0, 0.026, -0.055, 0.022, 0.018, 0.13, S); } box(0, 0.012, -0.034, 0.008, 0.005, 0.045, S); }
  else { const smg = /smg/.test(id), gun = /dunali|pump/.test(id); far = smg ? 0.38 : gun ? 0.66 : 0.58; const wood = smg ? M : W; box(0, -0.030, 0.010, 0.028, 0.100, 0.044, wood, 0.30); box(0, 0.040, -0.040, 0.036, 0.060, 0.22, M); box(0, 0.018, 0.190, 0.034, 0.075, smg ? 0.16 : 0.24, wood, -0.10); box(0, 0.026, -0.260, 0.040, 0.042, smg ? 0.12 : 0.22, wood);
    if (/dunali/.test(id)) { tube(-0.012, 0.052, -0.36, 0.0115, 0.60, S); tube(0.012, 0.052, -0.36, 0.0115, 0.60, S); } else { tube(0, 0.052, -far / 2 - 0.05, gun ? 0.012 : 0.0095, far - 0.05, S); if (gun) tube(0, 0.028, -0.36, 0.011, 0.42, S); else box(0, -0.055, -0.100, 0.026, 0.150, 0.055, M, -0.25); } box(0, 0.076, -far + 0.05, 0.004, 0.014, 0.008, M); }
  const geometry = mergeGeometries(parts); return { geometry, material: (plain.mat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 })), grip: [0, 0, 0], muzzle: [0, 0.052, -far] };
}
export class Held {
  constructor(ctx, fleet) { this.ctx = ctx; this.fleet = fleet; this.kinds = new Map(); this.pivots = new Map(); this.group = new THREE.Group(); this.group.name = 'held'; fleet.group.add(this.group); }
  /** the shoulder and elbow of the right arm of model m: number in the list of joints */
  pivot(m) { let p = this.pivots.get(m); if (p !== undefined) return p; const F = this.fleet, G = F.mesh.geometry, x = G.index.array, rig = F.pack.rig, pos = F.pack.pos; p = -1; for (const [a, n] of F.models[m].lods) { for (let i = a; i < a + n && p < 0; i++) { const v = x[i]; if (rig[v * 4] === 30) p = pos[v * 4 + 3]; } if (p >= 0) break; } this.pivots.set(m, p); return p; }
  #kind(id) {
    let K = this.kinds.get(id); const W = this.ctx.modules.hathiyar; let src = null; if (!K || K.plain && W?.model) { try { src = W?.model?.(id); } catch { src = null; } } if (K && !src) return K; if (K) { this.group.remove(K.mesh); K.mesh.geometry.dispose(); }
    const M = src?.geometry ? src : plain(id), g = new THREE.InstancedBufferGeometry(); g.index = M.geometry.index; for (const [n, a] of Object.entries(M.geometry.attributes)) g.setAttribute(n, a); const aHand = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2); aHand.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aHand', aHand); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.userData.shared = true;
    const U = { uInst: this.fleet.u.uInst, uPiv: this.fleet.u.uPiv, uMtx: { value: this.fleet.mtx }, uGrip: { value: new THREE.Vector3(...(M.grip ?? [0, 0, 0])) } }, pars = 'uniform vec3 uGrip; uniform float uTime;\n' + PARS, base = Array.isArray(M.material) ? M.material[0] : M.material, mat = base.clone(); mat.name = 'held ' + id;
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + pars).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, heldP = position - uGrip; held( heldP, objectNormal );').replace('#include <begin_vertex>', 'vec3 transformed = heldP;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHeld;').replace('#include <color_fragment>', '#include <color_fragment>\n\tif ( vHeld < 0.99 && fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ) > vHeld ) discard;'); };
    this.ctx.mat.patch(mat); const dep = new THREE.MeshDepthMaterial(); dep.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uTime: this.ctx.uniforms.uTime }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + pars).replace('#include <begin_vertex>', 'vec3 transformed = position - uGrip, heldN = vec3( 0.0, 1.0, 0.0 ); held( transformed, heldN );'); };
    const mesh = new THREE.Mesh(g, mat); mesh.customDepthMaterial = dep; mesh.name = 'held ' + id; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true; mesh.raycast = () => {}; mesh.visible = false; this.group.add(mesh); K = { mesh, aHand, n: 0, plain: !src?.geometry, grip: M.grip ?? [0, 0, 0], muzzle: M.muzzle ?? [0, 0.05, -0.3] }; this.kinds.set(id, K); return K;
  }
  begin() { for (const K of this.kinds.values()) K.n = 0; const W = this.ctx.modules.hathiyar?.WEAPONS; if (W) handsOf.weapons = W; }
  /** number i of the fleet holds weapon id; m = his model */
  put(i, id, m) { const p = this.pivot(m); if (p < 0) return; const K = this.#kind(id); if (K.n >= CAP) return; K.aHand.array[K.n * 2] = i; K.aHand.array[K.n * 2 + 1] = p; K.n++; }
  /** [metres from the hand forward to the muzzle, metres above the hand] */
  reach(id) { const K = this.#kind(id); return [K.grip[2] - K.muzzle[2], K.muzzle[1] - K.grip[1]]; }
  end() { for (const K of this.kinds.values()) { K.mesh.visible = K.n > 0; K.mesh.geometry.instanceCount = K.n; if (K.n) { K.aHand.clearUpdateRanges(); K.aHand.addUpdateRange(0, K.n * 2); K.aHand.needsUpdate = true; } } }
}
