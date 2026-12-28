// What one sees of the rain: falling drops, splashes on the road, lightning, the mirror image of the street in wet asphalt, and the beam of the own headlight in fog and rain.
// Everything is made once when the game starts. Afterwards only numbers change: the drops move in the vertex shader, no object, material or light is created while it rains.
import * as THREE from 'three';
import { HAZE } from '../sky/sky_glsl.js';
import { CITY_PARS } from '../sky/sky_citylight.js';
import { SKYVIS_PARS } from '../sky/sky_cityheight.js';
import { WET_PARS } from './weather_glsl.js';
const BOX = [40, 20, 40], MOST = 11000, SPLASH = 760, RING = 27, FALL = [8.6, 6.4]; // metres round the eye, drops, splashes, square of the splashes, speed of big and small drops in m/s
const mod1 = v => v - Math.floor(v), v = x => ({ value: x });
// height of the roof or of the deck above a spot, from the height field round the camera (sky/sky_cityheight.js): lower half houses, upper half flyovers
const ROOF = /* glsl */`
	uniform sampler2D uHgt; uniform vec4 uCityNearC;
	vec2 roofAt( vec2 xz ) { vec2 q = ( xz - uCityNearC.xy ) * uCityNearC.z; if ( uCityNearC.w < 0.5 || max( abs( q.x ), abs( q.y ) ) > 0.49 ) return vec2( 0.0 ); q = ( q + 0.5 ) * 0.5; return vec2( textureLod( uHgt, q, 0.0 ).r, textureLod( uHgt, q + vec2( 0.0, 0.5 ), 0.0 ).r ); }
`;
// light of the own headlight at a point (seen by drops and by the haze): a cone that is brightest in the middle, nothing above the low beam
const BEAM = /* glsl */`
	uniform vec4 uLampP; uniform vec3 uLampD;	// place and strength, direction
	float beamAt( vec3 w ) { if ( uLampP.w <= 0.0 ) return 0.0; vec3 l = w - uLampP.xyz; float d2 = dot( l, l ) + 0.6, c = dot( l, uLampD ) * inversesqrt( d2 ); return uLampP.w * smoothstep( 0.80, 0.995, c ) * ( 1.0 - 0.85 * smoothstep( 0.0, 0.10, l.y * inversesqrt( d2 ) ) ) / d2; }
`;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const seeds = (n, s = 11) => { const a = new Float32Array(n * 4); let q = s; const r = () => { q = (q + 0x6D2B79F5) | 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; for (let i = 0; i < a.length; i++) a[i] = r(); return new THREE.InstancedBufferAttribute(a, 4); };
export class RainView {
  constructor(ctx) {
    this.ctx = ctx; this.drift = [new THREE.Vector3(), new THREE.Vector3()]; this.eye = new THREE.Vector3(1e9, 0, 0); this.vel = new THREE.Vector3(); this.flash = 0; this.bolt = 0; this.amount = 1; const K = ctx.mat.uniforms;
    this.u = { uBox: v(new THREE.Vector3(...BOX)), uLow: v(new THREE.Vector3()), uOff: v([new THREE.Vector3(), new THREE.Vector3()]), uVel: v([new THREE.Vector3(), new THREE.Vector3()]), uPx: v(0.002), uK: v(0), uRain: v(0), uFlash: v(0), uHgt: v(null), uLampP: v(new THREE.Vector4()), uLampD: v(new THREE.Vector3(0, 0, -1)), uCityWet: K.uCityWet, uCityNearC: K.uCityNearC, uCityFarC: K.uCityFarC, uCityVis: K.uCityVis, uCityA: K.uCityA, uCityB: K.uCityB, uCityNear: K.uCityNear, uCityFar: K.uCityFar, uCitySun: ctx.uniforms.uCitySun, uNight: ctx.uniforms.uNight, uTime: ctx.uniforms.uTime };
    this.#drops(); this.#splashes(); this.#bolts();
  }
  #light() { return /* glsl */`
		${HAZE}
		${CITY_PARS}
		${ROOF}
		${BEAM}
		uniform float uK, uFlash, uNight;
		vec3 wetLight( vec3 w ) { vec3 L, e = uNight > 0.02 ? cityLight( w, vec3( 0.0, 1.0, 0.0 ), L ) : vec3( 0.0 ); return cityDusk( cityGrey( uK ), vec3( 0.0105, 0.0100, 0.0105 ) + e * 0.42 + vec3( 1.0, 0.945, 0.83 ) * beamAt( w ), uNight ) + vec3( 0.62, 0.74, 1.0 ) * uFlash; }`; }
  #drops() {
    const g = quad(); g.setAttribute('aS', seeds(MOST)); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ name: 'rain', transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: /* glsl */`
		attribute vec4 aS; uniform vec3 uBox, uLow, uOff[ 2 ], uVel[ 2 ]; uniform float uPx, uRain; varying vec4 vC; varying vec2 vQ;
		${this.#light()}
		void main() {
			int k = aS.w < 0.6 ? 0 : 1; vec3 p = fract( aS.xyz + uOff[ k ] ) * uBox + uLow, w = cameraPosition + p; float d = length( p ); vQ = position.xy; vC = vec4( 0.0 ); gl_Position = vec4( 0.0, 0.0, -2.0, 1.0 );
			vec2 h = roofAt( w.xz ); if ( w.y < max( h.x, h.y ) + 0.05 || w.y < 0.02 || d < 0.45 ) return;
			vec3 rel = uVel[ k ]; float sp = max( length( rel ), 0.1 ); vec3 dir = rel / sp, side = normalize( cross( dir, p ) ); float real = k == 0 ? 0.0052 : 0.0034, wide = max( real, d * uPx * 0.62 ), len = min( sp * 0.021, 0.85 );
			vC = vec4( wetLight( w ) * mix( 2.1, 1.35, uNight ), ( k == 0 ? 0.78 : 0.60 ) * real / wide * smoothstep( 0.45, 1.5, d ) * ( 1.0 - smoothstep( 16.0, 28.0, d ) ) );
			gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * ( p + dir * ( len * 0.5 * position.y ) + side * ( wide * position.x ) ), 1.0 );
		}`, fragmentShader: 'varying vec4 vC; varying vec2 vQ; void main() { float a = vC.a * ( 1.0 - vQ.x * vQ.x ) * ( 1.0 - 0.8 * vQ.y * vQ.y ); if ( a < 0.003 ) discard; gl_FragColor = vec4( vC.rgb, a ); }' });
    const o = this.drops = new THREE.Mesh(g, m); o.name = 'weather:rain'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 6; o.visible = false; this.ctx.scene.add(o);
  }
  #splashes() {
    const g = quad(); g.setAttribute('aS', seeds(SPLASH, 77)); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ name: 'splash', transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: /* glsl */`
		attribute vec4 aS; uniform vec3 uLow; uniform float uTime, uRain; varying vec4 vC; varying vec3 vQ;
		${this.#light()}
		${WET_PARS.replace('uniform vec4 uCityWet;', 'uniform vec4 uCityWet;').replace(/float cityShelter[\s\S]*?\n\}\n/, '')}
		void main() {
			float c = uTime * ( 2.7 + 1.3 * aS.w ) + aS.w * 37.0, i = floor( c ), a = c - i; bool up = aS.z > 0.45; vQ = vec3( position.xy, up ? 1.0 + a : a ); vC = vec4( 0.0 ); gl_Position = vec4( 0.0, 0.0, -2.0, 1.0 );
			vec2 s = fract( aS.xy + vec2( wetHash( vec2( mod( i, 971.0 ), aS.z * 91.0 ) ), wetHash( vec2( aS.z * 57.0, mod( i, 883.0 ) ) ) ) ) * ${RING.toFixed(1)}, low = uLow.xz + ${((BOX[0] - RING) / 2).toFixed(1)}, p = fract( ( s - cameraPosition.xz - low ) / ${RING.toFixed(1)} ) * ${RING.toFixed(1)} + low, w = cameraPosition.xz + p;	// a new place for every drop, which then stays where it is
			vec2 h = roofAt( w ); if ( h.x > 1.8 ) return; float y = 0.035; if ( h.y > 2.6 ) { if ( cameraPosition.y < h.y - 0.6 ) return; y = h.y + 0.05; }
			vec3 q = vec3( p.x, y - cameraPosition.y, p.y ); float d = length( q ), r = up ? 0.016 + 0.014 * a : 0.016 + 0.080 * a; r = max( r, d * 0.0016 ); vec3 rt = normalize( vec3( - q.z, 0.0, q.x ) );
			q += up ? rt * r * position.x * 0.8 + vec3( 0.0, r * ( position.y + 1.0 ) + 0.035 * a * ( 1.0 - a ) * 4.0 * fract( aS.w * 7.0 ), 0.0 ) : vec3( position.x, 0.0, position.y ) * r;
			vC = vec4( wetLight( vec3( w.x, y, w.y ) ) * mix( 2.0, 1.4, uNight ), ( up ? 0.55 : 0.40 ) * ( 1.0 - a ) * ( 1.0 - smoothstep( 9.0, 15.0, d ) ) ); gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * q, 1.0 );
		}`, fragmentShader: /* glsl */`
		varying vec4 vC; varying vec3 vQ;
		void main() {
			float a = vC.a; if ( vQ.z < 1.0 ) { float r = length( vQ.xy ); a *= smoothstep( 0.62, 0.84, r ) * ( 1.0 - smoothstep( 0.84, 1.0, r ) ); }	// a ring that grows
			else a *= exp( - dot( vQ.xy, vQ.xy ) * 2.6 );		// drops that jump up again
			if ( a < 0.004 ) discard; gl_FragColor = vec4( vC.rgb, a );
		}` });
    const o = this.splash = new THREE.Mesh(g, m); o.name = 'weather:splash'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 5; o.visible = false; this.ctx.scene.add(o);
  }
  // ---- lightning: a crooked line from the cloud to the ground with two or three branches, drawn new for every strike into the same buffer
  #bolts() {
    const N = 96, g = new THREE.BufferGeometry(); this.bp = new Float32Array(N * 4 * 3); const at = this.ba = new THREE.BufferAttribute(this.bp, 3).setUsage(THREE.DynamicDrawUsage), side = new Float32Array(N * 4), idx = []; for (let i = 0; i < N; i++) { side.set([-1, 1, -1, 1], i * 4); idx.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 2, 4 * i + 1, 4 * i + 3); } g.setAttribute('position', at); g.setAttribute('aE', new THREE.BufferAttribute(side, 1)); g.setIndex(idx); this.bn = N;
    const m = new THREE.ShaderMaterial({ name: 'lightning', transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uI: v(0) }, vertexShader: 'attribute float aE; varying float vE; void main() { vE = aE; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying float vE; uniform float uI; void main() { float c = exp( - vE * vE * 26.0 ), h = exp( - vE * vE * 3.6 ) * 0.09; gl_FragColor = vec4( ( vec3( 1.0 ) * c + vec3( 0.55, 0.66, 1.0 ) * h ) * uI, 1.0 ); }' });
    const o = this.boltMesh = new THREE.Mesh(g, m); o.name = 'weather:lightning'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 4; o.visible = false; this.ctx.scene.add(o);
  }
  /** a strike at (x, z) as seen from the camera */
  strike(x, z, strength = 1) {
    const e = this.ctx.camera.position, D = Math.hypot(x - e.x, z - e.z), nx = -(z - e.z) / D, nz = (x - e.x) / D, P = this.bp; let n = 0; P.fill(0);
    const seg = (a, b, w) => { if (n >= this.bn) return; for (const [k, q, s] of [[0, a, -1], [1, a, 1], [2, b, -1], [3, b, 1]]) { P[(n * 4 + k) * 3] = q[0] + nx * w * s; P[(n * 4 + k) * 3 + 1] = q[1]; P[(n * 4 + k) * 3 + 2] = q[2] + nz * w * s; } n++; }, w0 = Math.max(3.2, D * 0.0042);
    const way = (a, b, steps, wide, rough, branches) => { let p = a; for (let i = 1; i <= steps; i++) { const t = i / steps, j = i < steps ? rough : 0, s = (Math.random() - 0.5) * 2 * j, q = [a[0] + (b[0] - a[0]) * t + nx * s, a[1] + (b[1] - a[1]) * t + (Math.random() - 0.5) * j * 0.5, a[2] + (b[2] - a[2]) * t + nz * s]; seg(p, q, wide * (1 - 0.35 * t)); if (branches > 0 && i > 3 && Math.random() < 0.17) { branches--; const L = (90 + Math.random() * 260) * (Math.random() < 0.5 ? -1 : 1); way(q, [q[0] + nx * L, Math.max(q[1] - 130 - Math.random() * 230, 20), q[2] + nz * L], 9, wide * 0.42, rough * 0.6, 0); } p = q; } };
    const top = 820 + Math.random() * 260, lean = (Math.random() - 0.5) * 420; way([x + nx * lean, top, z + nz * lean], [x, 0, z], 30, w0, 34, 3); this.ba.needsUpdate = true; this.bolt = 1; this.power = strength;
  }
  /** dt, st: { rain, wind, k, flash, still } once per frame after the camera has moved */
  update(dt, st) {
    const { camera } = this.ctx, U = this.u, e = camera.position, on = st.rain > 0.004 && this.amount > 0; this.drops.visible = this.splash.visible = on;
    if (this.eye.distanceToSquared(e) < 3600 && dt > 0) this.vel.lerp(_a.copy(e).sub(this.eye).divideScalar(dt), 1 - Math.exp(-dt * 9)); else this.vel.set(0, 0, 0); this.eye.copy(e);
    if (on) {
      const f = _f.setFromMatrixColumn(camera.matrixWorld, 2).negate(), low = U.uLow.value; low.set(f.x * 13 - BOX[0] / 2, Math.min(-3.4, f.y * 9 - 6), f.z * 13 - BOX[2] / 2); U.uHgt.value = this.ctx.mat.height.texture ?? null; if (!U.uHgt.value) { this.drops.visible = this.splash.visible = false; return; }
      for (let k = 0; k < 2; k++) { const d = this.drift[k], w = (k ? 1.25 : 1) * st.wind * 5.2, x = w * 0.83, y = -FALL[k] * (0.86 + 0.14 * st.rain), z = w * 0.55; d.x = (d.x + x * dt) % BOX[0]; d.y = (d.y + y * dt) % BOX[1]; d.z = (d.z + z * dt) % BOX[2]; U.uOff.value[k].set(mod1((d.x - e.x - low.x) / BOX[0]), mod1((d.y - e.y - low.y) / BOX[1]), mod1((d.z - e.z - low.z) / BOX[2])); U.uVel.value[k].set(x, y, z).sub(this.vel); }
      this.drops.geometry.instanceCount = Math.round(MOST * this.amount * Math.min(1, 0.10 + 0.90 * st.rain) * Math.min(1, st.rain * 6)); this.splash.geometry.instanceCount = Math.round(SPLASH * this.amount * Math.min(1, st.rain * 1.1)); U.uRain.value = st.rain; U.uPx.value = 2 / (camera.projectionMatrix.elements[5] * (this.ctx.modules.sky?.post?.h || innerHeight));
    }
    U.uK.value = st.k; U.uFlash.value = st.flash * 0.5; if (this.bolt > 0) { this.bolt = Math.max(0, this.bolt - dt * 3.1); this.boltMesh.visible = this.bolt > 0; this.boltMesh.material.uniforms.uI.value = this.power * 26 * (this.bolt > 0.86 || (this.bolt < 0.66 && this.bolt > 0.52) ? 1 : 0.22 * this.bolt); }
  }
}
const _a = new THREE.Vector3(), _f = new THREE.Vector3();
// ================================================================ the mirror image of the street in wet asphalt
const VS = 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.5, 1.0 ); }';
const MIRROR = /* glsl */`
	in vec2 vUv; layout( location = 0 ) out vec4 oC;
	uniform sampler2D tMain; uniform highp sampler2D tDepth; uniform samplerCube tEnv; uniform mat3 uEnvTurn; uniform mat4 uCam; uniform vec2 uZ, uTan, uSize; uniform vec3 uEye; uniform float uTime, uAir, uEnvI, uMirror, uMist, uDark; uniform sampler2D tGlow, tShade;
	${SKYVIS_PARS}
	${WET_PARS}
	${BEAM}
	float zOf( float d ) {
		#ifndef REVERSED
			d = 1.0 - d;
		#endif
		return uZ.x / ( d + uZ.y );
	}
	float zAt( vec2 uv ) { return zOf( textureLod( tDepth, uv, 0.0 ).r ); }
	vec3 at( vec2 uv ) { float z = zAt( uv ); return vec3( ( uv * 2.0 - 1.0 ) * uTan * z, - z ); }
	void main() {
		vec2 f = floor( gl_FragCoord.xy ); vec3 p = at( vUv ); float z = - p.z, j = fract( 52.9829189 * fract( dot( f, vec2( 0.06711056, 0.00583715 ) ) ) ), len = length( p ); mat3 M = mat3( uCam ); vec3 V = M * ( p / len ), W = uEye + V * len, c = vec3( 0.0 ); float rough = 0.0;
		if ( uMirror > 0.0 && uCityWet.x > 0.02 && z < 150.0 && V.y < - 0.006 ) {
			float top = 0.0; if ( uCityFarC.w > 1.5 && W.y > 1.0 ) { vec2 q = ( W.xz - uCityNearC.xy ) * uCityNearC.z; if ( max( abs( q.x ), abs( q.y ) ) < 0.485 ) top = textureLod( uCityVis, ( q + 0.5 ) * 0.5 + vec2( 0.0, 0.5 ), 0.0 ).g * 24.0; }
			if ( abs( W.y ) < 0.40 || ( top > 2.0 && abs( W.y - top ) < 1.1 ) ) {	// level ground or the road on the flyover
				vec2 px = 1.0 / uSize; vec3 l = at( vUv - vec2( px.x, 0.0 ) ), r = at( vUv + vec2( px.x, 0.0 ) ), b = at( vUv - vec2( 0.0, px.y ) ), t = at( vUv + vec2( 0.0, px.y ) );
				vec3 dx = abs( l.z - p.z ) < abs( r.z - p.z ) ? p - l : r - p, dy = abs( b.z - p.z ) < abs( t.z - p.z ) ? p - b : t - p; float up = smoothstep( 0.80, 0.95, abs( ( M * normalize( cross( dx, dy ) ) ).y ) );
				float soak = uCityWet.x * ( 1.0 - cityShelter( W ) ) * up; if ( soak > 0.02 ) {
					float pool = cityPool( W, uCityWet.y ), g = 1.0 + V.y, F = ( 0.02 + 0.98 * g * g * g * g * g ) * soak * mix( 0.62, 1.0, pool ); rough = 1.0 - pool;
					if ( F > 0.008 ) {
						vec3 N = vec3( 0.0, 1.0, 0.0 ); if ( uCityWet.z > 0.02 && len < 34.0 ) N.xz += cityRings( W.xz, uTime ) * uCityWet.z * 0.10 * pool * ( 1.0 - smoothstep( 14.0, 34.0, len ) );
						vec3 R = reflect( V, normalize( N ) ); R.y = max( R.y, 0.012 ); vec3 d = R * M; float last = 0.0, hit = - 1.0; vec2 uv = vUv;		// R * M: back into the frame of the eye
						for ( int i = 1; i <= 18; i ++ ) {
							float s = ( float( i ) - j ) / 18.0, k = 0.12 + s * s * 58.0; vec3 q = p + d * k; if ( q.z > - 0.3 ) break; uv = q.xy / ( - q.z ) / uTan * 0.5 + 0.5; if ( uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) break;
							float gap = - q.z - zAt( uv ); if ( gap > 0.02 && gap < 0.5 + ( k - last ) * 1.3 ) { hit = k; break; } last = k;
						}
						if ( hit > 0.0 ) {
							float a = last, e = hit; for ( int i = 0; i < 4; i ++ ) { float k = 0.5 * ( a + e ); vec3 q = p + d * k; uv = q.xy / ( - q.z ) / uTan * 0.5 + 0.5; if ( - q.z - zAt( uv ) > 0.02 ) e = k; else a = k; }
							vec3 h = textureLod( tMain, uv, 0.0 ).rgb; h = h.r + h.g + h.b >= 0.0 ? min( h, vec3( 9.0 ) ) : vec3( 0.0 ); vec2 q = smoothstep( vec2( 0.0 ), vec2( 0.10, 0.04 ), uv ) * smoothstep( vec2( 0.0 ), vec2( 0.10, 0.07 ), 1.0 - uv );
							float ao = textureLod( tShade, vUv, 0.0 ).a; vec4 own = textureLod( tMain, vUv, 0.0 );
							vec3 env = textureLod( tEnv, uEnvTurn * R, rough * 4.0 ).rgb * uEnvI * 0.8 * ao * mix( 0.35, 1.0, clamp( citySkyShare( W, vec3( 0.0, 1.0, 0.0 ) ) * 1.5 - 0.5 + R.y, 0.0, 1.0 ) );	// what the surface already shows there: the sky, less of it beside a wall (core/materials.js) and in a corner. It is replaced, not added to
							c = max( ( h - env ) * F * q.x * q.y * uMirror * exp( - uAir * len ), - 0.6 * max( own.rgb, 0.0 ) * ( 1.0 - ( 1.0 - clamp( own.a, 0.0, 1.0 ) ) * ( 1.0 - ao ) ) );	// never more than the spot shows: the puddle would turn black or blue
						}
						if ( uDark * rough > 0.03 ) {	// at night rough wet asphalt draws every lamp out to a long stripe: the bright parts of the last picture above (street lamps, windows) and just below the horizon (vehicles), on the line on which they would be mirrored
							float a = asin( - V.y ), wide = 0.075 + 0.10 * a, w = 0.0; vec2 h = normalize( V.xz ); vec3 s = vec3( 0.0 );
							for ( int i = 0; i < 12; i ++ ) { float t = ( float( i ) + j ) / 6.0 - 1.0, e = 0.60 * a + t * 2.1 * wide, g = exp( - t * t * 2.2 ); if ( e < - 0.2 * a ) continue; vec3 q = vec3( h.x * cos( e ), sin( e ), h.y * cos( e ) ) * M; vec2 uv = q.xy / max( - q.z, 0.05 ) / uTan * 0.5 + 0.5; w += g; if ( uv.y < 1.0 && uv.x > 0.0 && uv.x < 1.0 ) s += min( textureLod( tGlow, uv, 0.0 ).rgb, vec3( 6.0 ) ) * g; }
							vec3 v = vec3( 0.0 ); for ( int i = 0; i < 5; i ++ ) { float t = ( float( i ) + j ) / 2.5 - 1.0, e = - 0.46 * a + t * 0.30 * a, g = 1.0 - 0.7 * t * t; vec3 q = vec3( h.x * cos( e ), sin( e ), h.y * cos( e ) ) * M; vec2 uv = q.xy / max( - q.z, 0.05 ) / uTan * 0.5 + 0.5; if ( uv.x > 0.0 && uv.x < 1.0 ) v += min( textureLod( tGlow, uv, 0.0 ).rgb, vec3( 6.0 ) ) * g * 0.23; }
							c += ( s / max( w, 0.01 ) * 6.0 + v * 2.4 ) * ( 0.03 + F ) * rough * uDark * uMirror * exp( - uAir * len );
						}
					}
				}
			}
		}
		if ( uLampP.w > 0.0 && uMist > 0.0 ) {	// the own headlight in the haze
			float far = min( len, 42.0 ), s = 0.0; for ( int i = 0; i < 9; i ++ ) { float k = ( float( i ) + j ) / 9.0, t = far * k * k + 0.05; s += beamAt( uEye + V * t ) * k * exp( - uMist * t ); } c += vec3( 1.0, 0.945, 0.83 ) * s * far * 2.0 / 9.0 * uMist;
		}
		oC = vec4( c, rough );
	}
`;
// asphalt is not a mirror: the image is drawn out towards the eye, puddles stay sharp. Added to the half size result of the post chain
const SMEAR = /* glsl */`
	in vec2 vUv; layout( location = 0 ) out vec4 oC; uniform sampler2D tS; uniform vec2 uSize;
	void main() {
		vec4 c = textureLod( tS, vUv, 0.0 ); vec3 s = c.rgb; float w = 1.0, r = 0.6 + c.a * uSize.y * 0.020; vec2 px = 1.0 / uSize;
		for ( int i = - 3; i <= 3; i ++ ) for ( int k = - 1; k <= 1; k ++ ) { if ( i == 0 && k == 0 ) continue; vec2 o = vec2( float( k ) * ( 0.5 + 0.6 * c.a ), float( i ) * r / 3.0 ); vec4 q = textureLod( tS, vUv + o * px, 0.0 ); float g = exp( - float( i * i ) * 0.16 - float( k * k ) * 0.6 ); s += q.rgb * g; w += g; }
		oC = vec4( s / w, 0.0 );
	}
`;
export class Mirror {
  constructor(ctx, view) {
    this.ctx = ctx; this.view = view; const post = this.post = ctx.modules.sky.post, K = ctx.mat.uniforms, base = { glslVersion: THREE.GLSL3, vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false, fog: false };
    this.look = new THREE.ShaderMaterial({ ...base, name: 'wet mirror', fragmentShader: MIRROR, blending: THREE.NoBlending, defines: post.rev ? { REVERSED: '' } : {}, uniforms: { ...post.d, tMain: v(null), tEnv: v(null), uEnvTurn: v(new THREE.Matrix3()), uCam: v(new THREE.Matrix4()), uSize: v(new THREE.Vector2(1, 1)), uEye: v(new THREE.Vector3()), uTime: ctx.uniforms.uTime, uDark: ctx.uniforms.uNight, tGlow: v(null), tShade: v(null), uAir: v(0), uEnvI: v(1), uMirror: v(1), uMist: v(0), uCityWet: K.uCityWet, uCityVis: K.uCityVis, uCityNearC: K.uCityNearC, uCityFarC: K.uCityFarC, uLampP: view.u.uLampP, uLampD: view.u.uLampD } });
    this.smear = new THREE.ShaderMaterial({ ...base, name: 'wet smear', fragmentShader: SMEAR, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { tS: v(null), uSize: v(new THREE.Vector2(1, 1)) } });
    this.on = true; this.mist = 0; post.after = p => this.draw(p);
  }
  draw(post, force = false) {
    const wet = this.on && this.ctx.mat.uniforms.uCityWet.value.x > 0.02, beam = this.mist > 0 && this.view.u.uLampP.value.w > 0; if (!force && !wet && !beam) return; const { renderer, scene, camera } = this.ctx, B = post.fxB, w = B.width, h = B.height;
    if (!this.rt) this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); else if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const U = this.look.uniforms; U.tMain.value = post.main.texture; U.tShade.value = B.texture; U.tEnv.value = scene.environment; U.uEnvTurn.value.setFromMatrix4(_m.makeRotationFromEuler(scene.environmentRotation).transpose()); U.uCam.value.copy(camera.matrixWorld); U.uEye.value.setFromMatrixPosition(camera.matrixWorld); U.uSize.value.set(w, h); U.uAir.value = scene.fog?.near ?? 0; U.uEnvI.value = scene.environmentIntensity; U.uMirror.value = wet || force ? 1 : 0; U.uMist.value = this.mist; U.tGlow.value = (post.downs[2] ?? post.downs.at(-1) ?? post.main).texture;
    post.run(this.look, this.rt); this.smear.uniforms.tS.value = this.rt.texture; this.smear.uniforms.uSize.value.set(w, h); const auto = renderer.autoClear; renderer.autoClear = false; post.run(this.smear, B); renderer.autoClear = auto;
  }
  /** compile both programs while the loading screen is still there */
  warm() { if (this.post.fxB) try { this.draw(this.post, true); } catch (e) { console.warn('weather: mirror not ready', e.message); } }
}
const _m = new THREE.Matrix4();
