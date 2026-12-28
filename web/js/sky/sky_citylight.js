// The city night-light map. Thousands of static lamps are splatted into a top-down light texture round the camera; every patched material reads it
// back at constant cost. One atlas (2 attachments), four squares: near / far  x  street level / flyover level.
//   attachment A: rgb = light arriving on level ground, a = weight * height of the surface the lamp belongs to
//   attachment B: weight * (vector to the lamp x, z, its length, height of the lamp)          weight = luminance of A.rgb
// From that a wall, a car or the deck of a flyover can work out direction and distance to the lamp. Houses block the light (height field of the
// footprints), so a lamp does not shine through a row of houses into the next street.
import * as THREE from 'three';
import { LUMA } from './sky_glsl.js';
const N = 512, NEAR = 256, FAR = 1024;               // texels per square, metres covered
const STRIDE = 7;
export const CITY_PARS = /* glsl */`
#ifndef CITY_LIGHT_PARS
#define CITY_LIGHT_PARS
uniform sampler2D uCityA;
uniform sampler2D uCityB;
uniform vec4 uCityNear;		// centre x, z, 1 / size, strength (0 by day)
uniform vec4 uCityFar;		// centre x, z, 1 / size, 1 if there are lamps on a flyover nearby
// w = world position, n = world normal, L = direction to the light (not normalised, for highlights)
vec3 cityLayer( vec2 uv, vec3 w, vec3 n, float upper, inout vec3 L ) {
	vec4 a = textureLod( uCityA, uv, 0.0 );
	float k = dot( a.rgb, ${LUMA} );
	if ( k < 2e-4 ) return vec3( 0.0 );
	vec4 b = textureLod( uCityB, uv, 0.0 ) / k;
	float base = a.a / k, gate = upper > 0.5 ? smoothstep( base - 1.6, base - 0.6, w.y ) : 1.0;
	if ( gate <= 0.0 ) return vec3( 0.0 );
	float d = max( b.z, 0.3 ), y1 = b.w - w.y, y0 = max( b.w - base, 1.0 );	// horizontal distance, height of the lamp above this point / above its street
	vec2 u = b.xy / d;							// unit vector to the lamp; shorter when lamps on several sides share the work
	float r0 = d * d + y0 * y0, r1 = d * d + y1 * y1 + 0.4;
	float direct = max( ( n.y * y1 + dot( n.xz, u ) * d ) * inversesqrt( r1 ), 0.0 ) + 0.3 * ( 1.0 - min( dot( u, u ), 1.0 ) ) * length( n.xz ) * d * inversesqrt( r1 );
	float gain = min( direct * sqrt( r0 ) / y0 * min( r0 / r1, 4.0 ), 3.2 ) * smoothstep( - 1.6, 0.5, y1 );	// street lamps throw nothing upwards
	// a street lamp sends its light down and out, and next to nothing towards the horizon: upper floors stay dark, their lit windows stand out
	gain *= mix( 1.0, ( 0.10 + 0.90 * smoothstep( 0.0, 0.50, y1 * inversesqrt( r1 ) ) ) / ( 0.10 + 0.90 * smoothstep( 0.0, 0.50, y0 * inversesqrt( r0 ) ) ), smoothstep( 3.6, 6.0, y0 ) );	// not the small bulbs over doors and boards
	L += vec3( u.x * d, y1, u.y * d ) * k * gate;
	return a.rgb * gate * ( gain + 0.055 * ( 1.3 - n.y ) );			// + a little light bounced off the lit ground
}
vec3 cityLight( vec3 w, vec3 n, out vec3 L ) {
	L = vec3( 0.0 );
	vec3 E = vec3( 0.0 );
	vec2 p = w.xz + n.xz * 0.55;							// a wall reads the light just in front of it, not inside the house
	vec2 qn = ( p - uCityNear.xy ) * uCityNear.z, qf = ( p - uCityFar.xy ) * uCityFar.z;
	float t = smoothstep( 0.40, 0.49, max( abs( qn.x ), abs( qn.y ) ) ), f = 1.0 - smoothstep( 0.40, 0.49, max( abs( qf.x ), abs( qf.y ) ) );
	if ( t < 1.0 ) {
		vec2 uv = clamp( qn + 0.5, 0.002, 0.998 ) * 0.5; vec3 e = cityLayer( uv, w, n, 0.0, L );
		if ( uCityFar.w > 0.5 ) e += cityLayer( uv + vec2( 0.5, 0.0 ), w, n, 1.0, L );
		E += e * ( 1.0 - t );
	}
	if ( t > 0.0 && f > 0.0 ) {
		vec2 uv = clamp( qf + 0.5, 0.002, 0.998 ) * 0.5 + vec2( 0.0, 0.5 ); vec3 e = cityLayer( uv, w, n, 0.0, L );
		if ( uCityFar.w > 0.5 ) e += cityLayer( uv + vec2( 0.5, 0.0 ), w, n, 1.0, L );
		E += e * t * f;
	}
	float sum = dot( E, ${LUMA} ) / 1.25; return E * ( uCityNear.w * inversesqrt( 1.0 + sum * sum ) );	// many lamps together saturate: a market is bright, but it stays night
}
#endif
`;
const quad = () => new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
class LampBatch {                                    // growable instanced quads
  constructor(material) { this.geo = new THREE.InstancedBufferGeometry(); this.geo.setAttribute('position', quad()); this.mesh = new THREE.Mesh(this.geo, material); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.cap = 0; this.n = 0; }
  begin() { this.n = 0; }
  push(d, i) {
    if (this.n === this.cap) { const c = Math.max(256, this.cap * 2), a = new Float32Array(c * 4), b = new Float32Array(c * 4); if (this.cap) { a.set(this.a); b.set(this.b); } this.a = a; this.b = b; this.cap = c; this.fresh = true; }
    const k = this.n++ * 4, a = this.a, b = this.b; a[k] = d[i]; a[k + 1] = d[i + 1]; a[k + 2] = d[i + 2]; a[k + 3] = d[i + 6]; b[k] = d[i + 3]; b[k + 1] = d[i + 4]; b[k + 2] = d[i + 5]; b[k + 3] = d[i + 7];
  }
  end() {
    if (!this.cap) { this.geo.instanceCount = 0; return; }
    if (this.fresh) { this.fresh = false; this.geo.dispose(); for (const [n, a] of [['aPos', this.a], ['aCol', this.b]]) this.geo.setAttribute(n, new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)); }
    for (const n of ['aPos', 'aCol']) { const at = this.geo.attributes[n]; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * 4); at.needsUpdate = true; }
    this.geo.instanceCount = this.n;
  }
}
export class CityLight {
  constructor(ctx) {
    this.ctx = ctx; this.sets = new Map(); this.dirtyNear = this.dirtyFar = true; this.count = 0; this.stats = { rebuilds: 0, near: 0, far: 0, ms: 0 };
    this.uniforms = { uCityA: { value: null }, uCityB: { value: null }, uCityNear: { value: new THREE.Vector4(1e9, 1e9, 1 / NEAR, 0) }, uCityFar: { value: new THREE.Vector4(1e9, 1e9, 1 / FAR, 0) } };
    this.near = { x: 1e9, z: 1e9, half: NEAR / 2, version: -1 }; this.far = { x: 1e9, z: 1e9, half: FAR / 2, version: -1 };
  }
  /** lights: [x,y,z, r,g,b, radius]* (linear rgb, 1.0 = right under a normal street lamp; at `radius` a tenth of it is left). Same key replaces. */
  set(key, lights) {
    const old = this.sets.get(key), n = Math.floor((lights?.length || 0) / STRIDE); if (!n) return this.clear(key);
    const d = new Float32Array(n * 8); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, m = 0;
    for (let i = 0; i < n; i++) {
      const s = i * STRIDE, x = lights[s], y = lights[s + 1], z = lights[s + 2], r = Math.min(Math.max(lights[s + 6], 0.5), 60) * 1.3; if (!Number.isFinite(x + y + z + r + lights[s + 3] + lights[s + 4] + lights[s + 5])) continue;
      const k = m++ * 8; d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = lights[s + 3]; d[k + 4] = lights[s + 4]; d[k + 5] = lights[s + 5]; d[k + 6] = r; d[k + 7] = this.#deck(x, y, z);
      x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r);
    }
    const s = { d: d.subarray(0, m * 8), x0, x1, z0, z1 }; this.sets.set(key, s); this.count += m - (old ? old.d.length / 8 : 0); this.#touch(s); if (old) this.#touch(old);
  }
  clear(key) { const s = this.sets.get(key); if (!s) return; this.sets.delete(key); this.count -= s.d.length / 8; this.#touch(s); }
  #hit(s, c) { return s.x0 < c.x + c.half && s.x1 > c.x - c.half && s.z0 < c.z + c.half && s.z1 > c.z - c.half; }
  #touch(s) { if (this.#hit(s, this.near)) this.dirtyNear = true; if (this.#hit(s, this.far)) this.dirtyFar = true; }
  /** height of the flyover deck this lamp stands on, 0 for a lamp on the street */
  #deck(x, y, z) { let b = 0; if (y > 4.5) try { this.ctx.ground?.each(x, z, (i, sy) => { if (sy > b && sy > 1.2 && y - sy > 3.4) b = sy; }, 2); } catch { /* ground not ready */ } return b; }
  #init() {
    const o = { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    this.rt = new THREE.WebGLRenderTarget(2 * N, 2 * N, o); this.rt.scissorTest = true; this.uniforms.uCityA.value = this.rt.textures[0]; this.uniforms.uCityB.value = this.rt.textures[1];
    this.cam = new THREE.OrthographicCamera(); this.flat = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.flat.needsUpdate = true;
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false, fog: false,
      uniforms: { uRect: { value: new THREE.Vector4() }, uHgt: { value: null }, uH: { value: new THREE.Vector4() }, uStep: { value: 0.75 } },
      vertexShader: /* glsl */`
        in vec4 aPos; in vec4 aCol; uniform vec4 uRect; uniform sampler2D uHgt; uniform vec4 uH;
        out vec2 vW; flat out vec4 vP; flat out vec4 vC; flat out float vOpen;
        void main() {
          vec2 w = aPos.xz + position.xy * aPos.w; vW = w; vP = aPos; vC = aCol;
          vec2 h = ( aPos.xz - uH.xy ) * uH.z + 0.5;	// a lamp whose own position is inside a (roughly estimated) house must not be swallowed by it
          vOpen = all( greaterThan( h, vec2( 0.0 ) ) ) && all( lessThan( h, vec2( 1.0 ) ) ) && textureLod( uHgt, vec2( h.x + uH.w, h.y ) * 0.5, 0.0 ).r > aPos.y - 0.4 ? 1.0 : 0.0;
          gl_Position = vec4( ( w - uRect.xy ) * uRect.z, 0.5, 1.0 );
        }`,
      fragmentShader: /* glsl */`
        in vec2 vW; flat in vec4 vP; flat in vec4 vC; flat in float vOpen; uniform sampler2D uHgt; uniform vec4 uH; uniform float uStep;
        layout( location = 0 ) out vec4 oA; layout( location = 1 ) out vec4 oB;
        float hAt( vec2 w ) { vec2 h = clamp( ( w - uH.xy ) * uH.z + 0.5, 0.0, 1.0 ); return textureLod( uHgt, vec2( h.x + uH.w, h.y ) * 0.5, 0.0 ).r; }
        void main() {
          vec2 o = vP.xz - vW; float d = length( o ), R = vP.w; if ( d >= R ) discard;
          float q = d / R, q2 = q * q, fall = ( 1.0 - q2 ) * ( 1.0 - q2 ) / ( 1.0 + 1.2 * q2 );
          float here = max( hAt( vW ), vC.a ), see = 1.0;	// roofs receive light too, if they are lower than the lamp
          see = smoothstep( 0.0, 1.0, vP.y - here );
          if ( see > 0.0 && vOpen < 0.5 ) {
            float reach = d - 0.9; int n = int( clamp( ceil( reach / uStep ), 0.0, 22.0 ) );
            for ( int i = 1; i <= n; i ++ ) { float t = float( i ) / float( n + 1 ) * reach / d; see = min( see, 1.0 - smoothstep( - 0.2, 0.5, hAt( vW + o * t ) - mix( here, vP.y, t ) ) ); if ( see <= 0.0 ) break; }
          }
          vec3 c = vC.rgb * fall * see; float k = dot( c, ${LUMA} );
          oA = vec4( c, k * vC.a ); oB = k * vec4( o, d, vP.y );
        }` });
    this.batches = { nl: new LampBatch(this.mat), nu: new LampBatch(this.mat), fl: new LampBatch(this.mat), fu: new LampBatch(this.mat) };
  }
  /** compile the splat shader ahead of the first evening: a real draw, because the program depends on the target it draws into */
  warm() { this.set('warm', [0, 6, 0, 1, 1, 1, 10]); this.update({ x: 0, z: 0 }, 1, null); this.update({ x: 0, z: 0 }, 1, null); this.clear('warm'); this.near.version = this.far.version = -2; this.near.x = this.far.x = 1e9; this.uniforms.uCityNear.value.w = 0; }
  #gather(c, low, up) {
    low.begin(); up.begin();
    for (const s of this.sets.values()) { if (!this.#hit(s, c)) continue; const d = s.d; for (let i = 0; i < d.length; i += 8) { const r = d[i + 6]; if (Math.abs(d[i] - c.x) < c.half + r && Math.abs(d[i + 2] - c.z) < c.half + r) (d[i + 7] > 1.2 ? up : low).push(d, i); } }
    low.end(); up.end();
  }
  #draw(c, far, low, up) {
    const { renderer } = this.ctx, u = this.mat.uniforms, y = far ? N : 0, H = this.height;
    u.uRect.value.set(c.x, c.z, 1 / c.half, 0); u.uStep.value = far ? 1.9 : 0.7; u.uHgt.value = H ? H.texture : this.flat; u.uH.value.set(c.x, c.z, 0.5 / c.half, far ? 1 : 0);
    for (const [b, x] of [[low, 0], [up, N]]) {
      this.rt.viewport.set(x, y, N, N); this.rt.scissor.set(x, y, N, N); renderer.setRenderTarget(this.rt); renderer.clear(true, false, false);
      if (b.n) renderer.render(b.mesh, this.cam);
    }
  }
  /** Called once per frame by the sky module, before the scene is drawn. strength: 0 day .. 1 night. height = CityHeight (may still be loading) */
  update(cam, strength, height) {
    const U = this.uniforms; U.uCityNear.value.w = strength; if (strength <= 0.001) return;
    if (!this.rt) this.#init(); const H = height?.ready ? height : null; this.height = H;
    const n = this.near, f = this.far, stale = (c, hc, lim) => H ? hc.version !== c.version : Math.max(Math.abs(cam.x - c.x), Math.abs(cam.z - c.z)) > lim;
    const doNear = this.dirtyNear || stale(n, H?.near, 22), doFar = (!doNear || f.x > 1e8) && (this.dirtyFar || stale(f, H?.far, 90));
    if (!doNear && !doFar) return;
    const { renderer } = this.ctx, t0 = performance.now(), old = renderer.getRenderTarget(), auto = renderer.autoClear, col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.autoClear = false;
    const B = this.batches, place = (c, hc) => { if (H) { c.x = hc.x; c.z = hc.z; c.version = hc.version; } else { c.x = Math.round(cam.x / 4) * 4; c.z = Math.round(cam.z / 4) * 4; c.version = -1; } };
    if (doNear) { place(n, H?.near); this.dirtyNear = false; this.#gather(n, B.nl, B.nu); this.#draw(n, false, B.nl, B.nu); this.stats.near = B.nl.n + B.nu.n; U.uCityNear.value.x = n.x; U.uCityNear.value.y = n.z; }
    if (doFar) { place(f, H?.far); this.dirtyFar = false; this.#gather(f, B.fl, B.fu); this.#draw(f, true, B.fl, B.fu); this.stats.far = B.fl.n + B.fu.n; U.uCityFar.value.x = f.x; U.uCityFar.value.y = f.z; }
    U.uCityFar.value.w = B.nu.n + B.fu.n > 0 ? 1 : 0;
    renderer.setRenderTarget(old); renderer.setClearColor(col, al); renderer.autoClear = auto; this.stats.rebuilds++; this.stats.ms = performance.now() - t0;
  }
}
