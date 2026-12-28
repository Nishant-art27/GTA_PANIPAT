// Shared tools of the infrastructure modules: a small mesh builder, one weathered material for everything made of concrete / steel / porcelain,
// pools of instances (one draw call per kind of thing and level of detail), and the wire shader (thin ribbons that never shimmer).
import * as THREE from 'three';
const col = new THREE.Color();
const lin = hex => { col.set(hex); return [col.r, col.g, col.b]; };
/** surface = [roughness, metalness, lens]: lens 1 = glows in the colour of the lamp at night */
export const S = { concrete: [0.95, 0, 0], galva: [0.62, 0.55, 0], paint: [0.78, 0, 0], rust: [0.9, 0.2, 0], glaze: [0.18, 0, 0], plastic: [0.6, 0, 0], rubber: [0.8, 0, 0], alu: [0.5, 0.7, 0], lens: [0.25, 0, 1] };
const v = (x, y, z) => new THREE.Vector3(x, y, z), UP = v(0, 1, 0), T1 = v(), T2 = v(), T3 = v();
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.u = []; this.i = []; }
  vert(x, y, z, nx, ny, nz, c, s, u, w) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(c[0], c[1], c[2]); this.s.push(s[0], s[1], s[2]); this.u.push(u, w); return this.p.length / 3 - 1; }
  /** flat quad a b c d, counter-clockwise from outside */
  quad(a, b, c, d, hex, s = S.concrete) {
    const k = Array.isArray(hex) ? hex : lin(hex), n = T1.subVectors(b, a).cross(T2.subVectors(d, a)).normalize(), w = a.distanceTo(b), h = a.distanceTo(d);
    const q = [a, b, c, d].map((p, i) => this.vert(p.x, p.y, p.z, n.x, n.y, n.z, k, s, (i === 1 || i === 2 ? w : 0) + a.x * 0.37 + a.z * 0.61, p.y)); this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]); return this;
  }
  /** box from a frame: centre, half axes as vectors */
  obox(c, ax, ay, az, hex, s) {
    const k = lin(hex), P = (a, b, d) => v(c.x + ax.x * a + ay.x * b + az.x * d, c.y + ax.y * a + ay.y * b + az.y * d, c.z + ax.z * a + ay.z * b + az.z * d);
    const f = [[P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], [P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)], [P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1)], [P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)], [P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)], [P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)]];
    for (const q of f) this.quad(...q, k, s); return this;
  }
  box(x, y, z, sx, sy, sz, hex, s, ry = 0, rx = 0, rz = 0) { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), X = v(), Y = v(), Z = v(); m.extractBasis(X, Y, Z); return this.obox(v(x, y, z), X.multiplyScalar(sx / 2), Y.multiplyScalar(sy / 2), Z.multiplyScalar(sz / 2), hex, s); }
  /** bar between two points with a rectangular section */
  bar(a, b, w, h, hex, s) { const A = v(...a), B = v(...b), d = B.clone().sub(A), L = d.length() || 1; d.divideScalar(L); const x = Math.abs(d.y) > 0.97 ? v(1, 0, 0) : v().crossVectors(d, UP).normalize(), y = v().crossVectors(x, d).normalize(); return this.obox(A.add(B).multiplyScalar(0.5), x.multiplyScalar(w / 2), y.multiplyScalar(h / 2), d.multiplyScalar(L / 2), hex, s); }
  /** L-section steel angle seen from both sides: two crossed thin strips, cheap enough for lattice work */
  angle(a, b, w, hex, s = S.galva, both = true) {
    const A = v(...a), B = v(...b), d = B.clone().sub(A).normalize(), x = Math.abs(d.y) > 0.9 ? v(1, 0, 0).cross(d).normalize() : v().crossVectors(d, UP).normalize(), y = v().crossVectors(x, d), k = lin(hex);
    for (const o of [x, y]) { const h = o.clone().multiplyScalar(w), q = [A.clone(), B.clone(), B.clone().add(h), A.clone().add(h)]; this.quad(q[0], q[1], q[2], q[3], k, s); if (both) this.quad(q[3], q[2], q[1], q[0], k, s); } return this;
  }
  /** round bar / pole between two points, radius r0 -> r1 */
  cyl(a, b, r0, r1, seg, hex, s, cap = true) {
    const A = v(...a), B = v(...b), d = B.clone().sub(A), L = d.length() || 1; d.divideScalar(L); const x = (Math.abs(d.y) > 0.97 ? v(1, 0, 0) : v().crossVectors(d, UP)).normalize(), z = v().crossVectors(x, d).normalize(), k = lin(hex), b0 = this.p.length / 3, slope = (r0 - r1) / L;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, cx = Math.cos(t), cz = Math.sin(t), nx = x.x * cx + z.x * cz, ny = x.y * cx + z.y * cz, nz = x.z * cx + z.z * cz, n = T1.set(nx + d.x * slope, ny + d.y * slope, nz + d.z * slope).normalize();
      this.vert(A.x + nx * r0, A.y + ny * r0, A.z + nz * r0, n.x, n.y, n.z, k, s, t * Math.max(r0, 0.05) + A.x, A.y); this.vert(B.x + nx * r1, B.y + ny * r1, B.z + nz * r1, n.x, n.y, n.z, k, s, t * Math.max(r0, 0.05) + A.x, A.y + L); }
    for (let i = 0; i < seg; i++) { const q = b0 + i * 2; this.i.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    if (cap && r1 > 0.004) { const c = this.vert(B.x, B.y, B.z, d.x, d.y, d.z, k, s, 0, B.y), f = this.p.length / 3; for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, cx = Math.cos(t), cz = Math.sin(t); this.vert(B.x + (x.x * cx + z.x * cz) * r1, B.y + (x.y * cx + z.y * cz) * r1, B.z + (x.z * cx + z.z * cz) * r1, d.x, d.y, d.z, k, s, 0, B.y); } for (let i = 0; i < seg; i++) this.i.push(c, f + i + 1, f + i); }
    return this;
  }
  /** pipe through a list of points */
  pipe(pts, r, seg, hex, s) { for (let i = 0; i + 1 < pts.length; i++) this.cyl(pts[i], pts[i + 1], r, r, seg, hex, s, i === pts.length - 2); return this; }
  /** a turned part: profile [[radius, y]...] round the vertical through (x, y0, z) */
  lathe(x, y0, z, prof, seg, hex, s) {
    const k = lin(hex), b0 = this.p.length / 3, m = prof.length;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), q = Math.sin(t); for (let j = 0; j < m; j++) { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(m - 1, j + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; this.vert(x + c * prof[j][0], y0 + prof[j][1], z + q * prof[j][0], c * dy / l, -dr / l, q * dy / l, k, s, t * 0.2, y0 + prof[j][1]); } }
    for (let i = 0; i < seg; i++) for (let j = 0; j + 1 < m; j++) { const a = b0 + i * m + j, b = a + m; this.i.push(a, a + 1, b + 1, a, b + 1, b); } return this;
  }
  add(g, x = 0, y = 0, z = 0, ry = 0) { const b = this.p.length / 3, c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < g.p.length; i += 3) { const px = g.p[i], pz = g.p[i + 2], nx = g.n[i], nz = g.n[i + 2]; this.p.push(px * c + pz * s + x, g.p[i + 1] + y, -px * s + pz * c + z); this.n.push(nx * c + nz * s, g.n[i + 1], -nx * s + nz * c); } this.c.push(...g.c); this.s.push(...g.s); this.u.push(...g.u); for (const q of g.i) this.i.push(q + b); return this; }
  get tris() { return this.i.length / 3; }
  build() {
    const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('uv', this.u, 2);
    g.setAttribute('aSurf', new THREE.BufferAttribute(new Uint8Array(this.s.map(q => Math.round(q * 255))), 3, true)); g.setIndex(this.p.length / 3 < 65536 ? new THREE.BufferAttribute(new Uint16Array(this.i), 1) : new THREE.BufferAttribute(new Uint32Array(this.i), 1)); return g;
  }
}
let grunge = null;
/** tiling dirt: r = blotches, g = streaks running down */
export function grungeTex() {
  if (grunge) return grunge; const N = 128, d = new Uint8Array(N * N * 4), rnd = mulberry(7), lat = [];
  const noise = (fx, fy) => { const g = Float32Array.from({ length: fx * fy }, () => rnd()); return (x, y) => { const u = x * fx, w = y * fy, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (p, r) => g[(r % fy) * fx + p % fx]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; }; };
  const a = [noise(4, 4), noise(9, 9), noise(23, 23), noise(61, 61)], b = [noise(17, 2), noise(41, 3), noise(64, 9)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, w = y / N, k = (y * N + x) * 4; d[k] = 255 * Math.min(1, a[0](u, w) * 0.3 + a[1](u, w) * 0.28 + a[2](u, w) * 0.24 + a[3](u, w) * 0.18); d[k + 1] = 255 * (b[0](u, w) * 0.45 + b[1](u, w) * 0.35 + b[2](u, w) * 0.2); d[k + 2] = 255 * rnd(); d[k + 3] = 255; }
  grunge = new THREE.DataTexture(d, N, N); grunge.wrapS = grunge.wrapT = THREE.RepeatWrapping; grunge.magFilter = THREE.LinearFilter; grunge.minFilter = THREE.LinearMipmapLinearFilter; grunge.generateMipmaps = true; grunge.anisotropy = 4; grunge.needsUpdate = true; return grunge;
}
export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** 0..1 from an integer, always the same for the same pole */
export const hash = n => { n = Math.imul(n ^ n >>> 16, 0x45d9f3b); n = Math.imul(n ^ n >>> 16, 0x45d9f3b); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
/** GLSL: brightness 0..1 of a lamp while the evening comes (each lamp starts at its own moment and stutters), a few flicker for ever. seed 0..1 */
export const LAMP_GLSL = /* glsl */`
float lampOn( float seed, float n, float t ) {
	float a = clamp( ( n - 0.22 - 0.5 * fract( seed * 7.13 ) ) * 6.0, 0.0, 1.0 );
	if ( a < 1.0 ) a *= step( 0.35, fract( sin( floor( t * 17.0 ) * 12.9898 + seed * 78.233 ) * 43758.5453 ) );		// start-up stutter
	if ( seed > 0.988 ) a *= 0.25 + 0.75 * step( 0.42, fract( sin( floor( t * 11.0 ) * 3.17 + seed * 91.7 ) * 43758.5453 ) );	// a tired tube
	return a;
}`;
/** the one material for poles, brackets, boxes, towers. lamp: instances carry aLamp = rgb of the light, seed */
export function steelMaterial(ctx, { lamp = false, side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side }); const tex = { value: grungeTex() };
  m.onBeforeCompile = s => {
    s.uniforms.uGrunge = tex; Object.assign(s.uniforms, ctx.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aSurf; varying vec3 vSurf; varying vec2 vGr;${lamp ? 'attribute vec4 aLamp; varying vec3 vLampC; uniform float uNight; uniform float uTime;' + LAMP_GLSL : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSurf = aSurf; vGr = uv;${lamp ? 'vLampC = aLamp.rgb * lampOn( aLamp.a, uNight, uTime );' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uGrunge; varying vec3 vSurf; varying vec2 vGr; ${lamp ? 'varying vec3 vLampC;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec2 gr = vec2( texture2D( uGrunge, vGr * vec2( 1.7, 0.9 ) ).r, texture2D( uGrunge, vGr * vec2( 0.9, 0.14 ) ).g ); float gd = 1.0 - vSurf.y * 0.55;
        diffuseColor.rgb *= mix( 1.0, 0.62 + 0.76 * gr.x, gd ) * mix( 1.0, 0.70 + 0.60 * gr.y, gd ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.30, 0.235, 0.155 ), 0.55 * exp( - max( vGr.y, 0.0 ) * 2.6 ) * ( 0.5 + gr.x ) );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vSurf.x + ( gr.x - 0.5 ) * 0.25, 0.08, 1.0 );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${lamp ? 'totalEmissiveRadiance += vLampC * vSurf.z * 26.0;' : ''}`);
  };
  m.customProgramCacheKey = () => 'infra' + (lamp ? 'L' : ''); return ctx.mat.patch(m);
}
/** instances of one mesh, refilled when the rider has moved a few metres. Every pool without lamps has a colour per instance, tinted or not: many share one material, and a change of form in between costs a new look-up of the shader in every frame */
export class Pool {
  constructor(parent, geo, mat, { shadow = false, lamp = false, tint = false, name = '' } = {}) { this.parent = parent; this.geo = geo; this.mat = mat; this.lamp = lamp; this.tint = tint; this.shadow = shadow; this.name = name; this.cap = 0; this.n = 0; geo.userData.shared = true; this.#grow(64); }
  #grow(c) {
    const m = new THREE.InstancedMesh(this.geo, this.mat, c); m.name = this.name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = this.shadow; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const old = this.mesh; if (old) m.customDepthMaterial = old.customDepthMaterial; /* see shadowKinds() in main.js */
    if (this.tint || !this.lamp) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(c * 3).fill(1), 3); if (this.tint) m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    if (this.lamp) { const a = new THREE.InstancedBufferAttribute(new Float32Array(c * 4), 4); a.setUsage(THREE.DynamicDrawUsage); if (this.L) a.array.set(this.L); this.L = a.array; this.la = a; this.geo.setAttribute('aLamp', a); }
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); if (this.tint) m.instanceColor.array.set(old.instanceColor.array); this.parent.remove(old); old.dispose(); }
    this.mesh = m; this.M = m.instanceMatrix.array; this.C = this.tint ? m.instanceColor.array : null; this.cap = c; m.count = 0; this.parent.add(m);
  }
  begin() { this.n = 0; }
  /** heading h (0 = the model's -z points north), sy vertical stretch, lx lz lean (metres per metre of height), t brightness of the paint */
  put(x, y, z, h, sy = 1, lx = 0, lz = 0, t = 1, k = 1) {
    if (this.n === this.cap) this.#grow(this.cap * 2); const i = this.n++, m = this.M, o = i * 16, c = Math.cos(h) * k, s = Math.sin(h) * k;
    m[o] = c; m[o + 1] = 0; m[o + 2] = s; m[o + 3] = 0; m[o + 4] = lx * sy; m[o + 5] = sy; m[o + 6] = lz * sy; m[o + 7] = 0; m[o + 8] = -s; m[o + 9] = 0; m[o + 10] = c; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    if (this.C) { this.C[i * 3] = t; this.C[i * 3 + 1] = t; this.C[i * 3 + 2] = t; } return i;
  }
  light(i, r, g, b, seed) { const o = i * 4, a = this.L; a[o] = r; a[o + 1] = g; a[o + 2] = b; a[o + 3] = seed; }
  end() {
    const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (!this.n) return; const up = (a, k) => { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; };
    up(m.instanceMatrix, 16); if (this.C) up(m.instanceColor, 3); if (this.lamp) up(this.la, 4);
  }
}
// ------------------------------------------------------------------------------------------------------------------------------- wires
/** One material for all wires. Every wire is an instance: aA = start + sag, aB = end + thickness (m), aC = colour + seed. The ribbon turns to the camera; when a wire is
 *  thinner than about a pixel it is drawn one pixel wide and more transparent instead, so it fades with distance and does not sparkle. */
export function wireMaterial(ctx) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true /* otherwise every wire is drawn twice, back and front */ }), H = { value: 720 }; m.userData.uViewH = H;
  m.onBeforeCompile = s => {
    s.uniforms.uViewH = H; Object.assign(s.uniforms, ctx.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; uniform float uViewH; uniform float uTime; varying float vCov; varying vec3 vWc;`)
      .replace('#include <beginnormal_vertex>', `
float t = position.x, bow = 4.0 * aA.w * t * ( 1.0 - t ); vec3 span = aB.xyz - aA.xyz, side0 = normalize( vec3( - span.z, 0.0, span.x ) + 1e-5 );
vec3 wP = aA.xyz + span * t; wP.y -= bow; wP += side0 * bow * 0.035 * sin( uTime * ( 0.9 + aC.a * 0.6 ) + aC.a * 40.0 + aA.x * 0.05 );
vec3 tang = normalize( span + vec3( 0.0, - 4.0 * aA.w * ( 1.0 - 2.0 * t ), 0.0 ) ), eye = cameraPosition - wP; float dist = length( eye ); eye /= max( dist, 1e-3 );
vec3 across = cross( tang, eye ); float la = length( across ); across = la > 1e-4 ? across / la : vec3( 0.0, 1.0, 0.0 );
float px = 2.0 * dist / ( projectionMatrix[1][1] * uViewH ), wide = max( aB.w, px * 1.25 ); vCov = clamp( aB.w / wide, 0.0, 1.0 ); vWc = aC.rgb;
wP += across * wide * position.y;
vec3 objectNormal = normalize( eye * 0.75 + across * position.y * 1.2 + vec3( 0.0, 0.45, 0.0 ) );`)
      .replace('#include <begin_vertex>', 'vec3 transformed = wP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCov; varying vec3 vWc;').replace('#include <color_fragment>', 'diffuseColor = vec4( vWc, smoothstep( 0.0, 1.0, vCov ) * 0.15 + vCov * 0.85 );');
  };
  m.customProgramCacheKey = () => 'infraWire'; return ctx.mat.patch(m);
}
const strips = new Map();
function strip(n) { let g = strips.get(n); if (!g) { const p = [], ix = []; for (let i = 0; i <= n; i++) p.push(i / n, -0.5, 0, i / n, 0.5, 0); for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); strips.set(n, g = { p: new THREE.BufferAttribute(new Float32Array(p), 3), i: new THREE.BufferAttribute(new Uint16Array(ix), 1) }); } return g; }
export class WireSet {
  constructor() { this.a = []; this.b = []; this.c = []; }
  /** straight ends A, B (x,y,z), sag in metres at the middle, thickness, linear colour */
  add(ax, ay, az, bx, by, bz, sag, w, r = 0.02, g = 0.02, b = 0.022, seed = 0) { this.a.push(ax, ay, az, sag); this.b.push(bx, by, bz, w); this.c.push(r, g, b, seed); }
  get n() { return this.a.length / 4; }
  mesh(mat, seg, name = 'wires') {
    if (!this.n) return null; const g = new THREE.InstancedBufferGeometry(), s = strip(seg); g.index = s.i; g.setAttribute('position', s.p); g.instanceCount = this.n;
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(this.a), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(this.b), 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(this.c), 4));
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (const q of [this.a, this.b]) for (let i = 0; i < q.length; i += 4) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); y0 = Math.min(y0, q[i + 1] - 9); y1 = Math.max(y1, q[i + 1]); z0 = Math.min(z0, q[i + 2]); z1 = Math.max(z1, q[i + 2]); }
    g.boundingSphere = new THREE.Sphere(v((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 1); const m = new THREE.Mesh(g, mat); m.name = name; m.matrixAutoUpdate = false; m.renderOrder = 3; return m;
  }
}
