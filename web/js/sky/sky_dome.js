// The sky you see (dome, sun disc, moon, stars) and the light that comes from it (one environment cube, blended between four heights of the sun and night).
// Day: CC0 photograph, stored as smooth HDR base + detail, seen through the same haze layer as the city. It turns with the sun and is warped so that its bright
// part stays round the sun, whatever the hour; low sun colours it. Night: gradient, city glow, real stars that turn round the pole.
import * as THREE from 'three';
import { AIR, HAZE, SUN_AZ, SUN_DIR, SUN_EL, dirOf } from './sky_glsl.js';
/** heights of the sun for which the light of the sky is prepared */
const HIGH = [SUN_EL, 17, 7, 1];
const SKY = /* glsl */`
	uniform sampler2D tBase; uniform sampler2D tDetail;
	vec3 skyPhoto( vec3 v ) {
		float at = clamp( asin( clamp( CITY_SUN.y, 0.0, 1.0 ) ) * 0.63661977, 0.13, 0.55 );		// the sun of the photograph is 37.84 degrees high
		vec2 uv = vec2( 0.5 + ( atan( v.z, v.x ) - atan( CITY_SUN.z, CITY_SUN.x ) ) * 0.15915494, pow( asin( clamp( v.y, 0.0, 1.0 ) ) * 0.63661977, ${Math.log(SUN_EL / 90).toFixed(5)} / log( at ) ) );
		vec3 b = textureLod( tBase, vec2( uv.x, clamp( uv.y, 0.008, 0.992 ) ), 0.0 ).rgb; float w = 1.0 - smoothstep( 0.03, 0.50, CITY_SUN.y ), dusk = 1.0 - smoothstep( - 0.06, 0.16, CITY_SUN.y );
		b *= mix( 1.0, min( 1.0, mix( 2.4, 1.05, min( w * 1.25, 1.0 ) ) / max( dot( b, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.01 ) ), min( w * 1.6, 1.0 ) );	// the photograph's own bright spot cannot sink with the sun, so it goes out
		vec2 e = vec2( ( uv.x - 0.5 ) * 3.2, uv.y - 0.4204 ); vec3 D = min( textureLod( tDetail, uv, 0.0 ).rgb, vec3( mix( 1.0, 0.505, min( w * 1.6, 1.0 ) * ( 1.0 - smoothstep( 0.05, 0.17, length( e ) ) ) ) ) );
		vec3 c = b * exp2( ( D - 0.5 ) * 4.0 );
		float a = 0.5 + 0.5 * dot( v, CITY_SUN ), q = a * a * a * ( 1.0 - 0.5 * v.y ) * mix( 1.0, exp( - 2.6 * max( v.y, 0.0 ) ), dusk );	// low sun: gold round the sun, deeper blue on the other side, after sunset only near the horizon
		return c * citySkyLight() * mix( vec3( 1.0 ), mix( vec3( 0.84, 0.90, 1.08 ), vec3( 2.10, 1.12, 0.46 ), q ), w );
	}
	vec3 sunTint() { return citySunLight() / vec3( 6.0, 5.4, 4.5 ); }
	vec3 skyNight( vec3 v ) { float e = max( v.y, 0.0 ); return mix( vec3( 0.0130, 0.0140, 0.0195 ), vec3( 0.0046, 0.0066, 0.0125 ), sqrt( e ) ); }
	float skyAir( float h, float y0, float density ) { return exp( - min( density * ${AIR.height.toFixed(1)} * exp( - max( y0, 0.0 ) / ${AIR.height.toFixed(1)} ) / max( h, 1e-3 ), 40.0 ) ); }
	float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
	float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
`;
// right ascension h, declination deg, magnitude, colour | ... : the brighter stars above Panipat on a February night
const STARS = `14.261 19.18 -.05 y|13.42 -11.16 .98 b|16.49 -26.43 1.06 r|18.616 38.78 .03 b|19.846 8.87 .76|20.69 45.28 1.25|17.56 -37.1 1.62 b|17.622 -43 1.86|16.005 -22.62 2.29 b|16.091 -19.8 2.6|16.836 -34.29 2.29 y|16.353 -25.59 2.88|12.263 -17.54 2.58 b|12.573 -23.4 2.65|12.498 -16.52 2.94|12.169 -22.62 3|13.036 10.96 2.85|12.694 -1.45 2.74|14.75 27.07 2.35 y|13.911 18.4 2.68|15.578 26.71 2.22|15.283 -9.38 2.61|14.848 -16.04 2.75|16.503 21.49 2.78|17.582 12.56 2.07|17.173 -15.72 2.43|18.403 -34.38 1.85|18.921 -26.3 2.05|5.919 7.41 .5 r|5.242 -8.2 .13 b|5.419 6.35 1.64 b|5.533 -.3 2.23 b|5.604 -1.2 1.69 b|5.679 -1.94 1.77 b|5.796 -9.67 2.09 b|5.585 9.93 3.4|5.591 -5.91 2.77|4.831 6.96 3.2|6.752 -16.72 -1.46 b|6.977 -28.97 1.5 b|7.14 -26.39 1.84|6.378 -17.96 1.98 b|7.402 -29.3 2.45|6.338 -30.06 3.02|7.655 5.22 .34|7.453 8.29 2.9|6.399 -52.7 -.74|4.599 16.51 .85 r|5.438 28.61 1.65 b|5.627 21.14 3|3.791 24.11 2.87 b|3.819 24.05 3.6 b|3.748 24.11 3.7 b|3.763 24.37 3.87 b|3.772 23.95 4.2 b|3.754 24.47 4.3 b|4.478 15.87 3.4|4.33 15.63 3.65|4.477 19.18 3.5|4.382 17.54 3.76|4.011 12.49 3.4|5.278 46 .08 y|5.992 44.95 1.9|5.995 37.21 2.6|4.95 33.17 2.7 r|5.033 43.82 3|7.577 31.89 1.58|7.755 28.03 1.14 y|6.629 16.4 1.9|6.732 25.13 3|6.383 22.51 2.9 r|6.248 22.51 3.3 r|7.335 21.98 3.5|3.405 49.86 1.8|3.136 40.96 2.1|3.902 31.88 2.85|3.964 40.01 2.9|3.08 53.51 2.9|3.715 47.79 3|.675 56.54 2.24 y|.153 59.15 2.28|.945 60.72 2.15 b|1.43 60.24 2.68|1.907 63.67 3.35|.14 29.09 2.07|1.162 35.62 2.07 r|2.065 42.33 2.1 y|2.12 23.46 2 y|1.911 20.81 2.64|.727 -17.99 2.04|3.038 4.09 2.54 r|5.131 -5.09 2.79|3.967 -13.51 2.97|5.545 -17.82 2.58|5.471 -20.76 2.84|5.661 -34.07 2.65|5.849 -35.77 3.1|8.06 -40 2.25|7.286 -37.1 2.7|8.126 -24.3 2.8|8.159 -47.34 1.8|10.139 11.97 1.36 b|10.333 19.84 2.2 y|9.764 23.77 2.98|11.818 14.57 2.1|11.235 20.52 2.56|10.122 16.76 3.5|10.278 23.42 3.4|9.46 -8.66 1.98 r|11.062 61.75 1.8 y|11.031 56.38 2.37|11.897 53.69 2.44|12.257 57.03 3.3|12.9 55.96 1.77|13.399 54.93 2.04|13.792 49.31 1.86|2.53 89.26 1.98|14.845 74.16 2.08 r|15.345 71.83 3|2.159 34.99 3|.22 15.18 2.83`;
function starField() {
  const pos = [], dat = [], LAT = 29.39 * Math.PI / 180, LST = 5.4, put = (alt, az, m, c) => { pos.push(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)); dat.push(m, c, Math.random()); };
  for (const s of STARS.split('|')) { const [ra, de, m, c] = s.split(' '), H = (LST - +ra) * Math.PI / 12, d = +de * Math.PI / 180; put(Math.asin(Math.sin(LAT) * Math.sin(d) + Math.cos(LAT) * Math.cos(d) * Math.cos(H)), Math.atan2(-Math.cos(d) * Math.sin(H), Math.sin(d) * Math.cos(LAT) - Math.cos(d) * Math.cos(H) * Math.sin(LAT)), +m, c === 'r' ? 1 : c === 'b' ? -1 : c === 'y' ? 0.5 : 0); }
  let q = 12345; const rnd = () => { q = (q + 0x6D2B79F5) | 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; for (let i = 0; i < 840; i++) put(Math.asin(rnd() * 2 - 1), rnd() * 6.2832, 3.5 + 1.6 * Math.sqrt(rnd()), rnd() * 1.4 - 0.7); // the many faint ones: only their number is real
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aStar', new THREE.Float32BufferAttribute(dat, 3)); return g;
}
export class SkyDome {
  constructor(ctx) { this.ctx = ctx; this.n = this.y = -9; this.lod = 0; this.cloud = 0; this.k = 0; /* cloud: set by game/weather.js, k: what the light was last made for */ this.spin = new THREE.Matrix3(); }
  async load() {
    const base = new URL('../../assets/sky/', import.meta.url), [bin, img] = await Promise.all([fetch(new URL('day_base.bin', base)).then(r => { if (!r.ok) throw new Error('day_base.bin ' + r.status); return r.arrayBuffer(); }), new THREE.TextureLoader().loadAsync(new URL('day_detail.webp', base).href)]);
    const b = this.base = new THREE.DataTexture(new Uint16Array(bin), 256, 64, THREE.RGBAFormat, THREE.HalfFloatType); b.minFilter = b.magFilter = THREE.LinearFilter; b.wrapS = THREE.RepeatWrapping; b.needsUpdate = true;
    this.detail = img; img.colorSpace = THREE.NoColorSpace; img.generateMipmaps = false; img.minFilter = img.magFilter = THREE.LinearFilter; img.wrapS = THREE.RepeatWrapping;
    this.#dome(); this.#stars(); this.#env();
  }
  #dome() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.u = { uCitySun: { value: SUN_DIR }, tBase: { value: this.base }, tDetail: { value: this.detail }, uN: { value: 0 }, uAir: { value: new THREE.Vector2(AIR.dayDensity, AIR.nightDensity) }, uSunDisc: { value: 1 }, uCloud: { value: new THREE.Vector4() }, uFlash: { value: new THREE.Vector4(0, 1, 0, 0) }, tCloud: { value: null } }; // uCloud: how much, drift x, drift z, -; uFlash: direction and strength of the lightning (game/weather.js)
    const m = this.mat = new THREE.ShaderMaterial({ name: 'sky', uniforms: this.u, depthWrite: false, fog: false, vertexShader: /* glsl */`
        varying vec3 vRay;
        void main() {
          vec3 e = vec3( ( position.xy + vec2( projectionMatrix[ 2 ][ 0 ], projectionMatrix[ 2 ][ 1 ] ) ) / vec2( projectionMatrix[ 0 ][ 0 ], projectionMatrix[ 1 ][ 1 ] ), - 1.0 );
          vRay = ( vec4( e, 0.0 ) * viewMatrix ).xyz;
          #ifdef USE_REVERSED_DEPTH_BUFFER
            gl_Position = vec4( position.xy, 0.0, 1.0 );
          #else
            gl_Position = vec4( position.xy, 1.0, 1.0 );
          #endif
        }`, fragmentShader: /* glsl */`
        varying vec3 vRay; uniform float uN, uSunDisc; uniform vec2 uAir; uniform vec4 uCloud, uFlash; uniform sampler2D tCloud;
        ${HAZE}
        ${SKY}
        // one layer of cloud, flat above the city. -> how much of the sky it hides, its thickness, both 0 .. 1
        vec2 clouds( vec3 v ) {
          vec2 p = v.xz / ( v.y + 0.12 ); float l = log2( 1.0 + 0.55 / ( v.y + 0.06 ) );
          float f = textureLod( tCloud, p * 0.042 + uCloud.yz, l ).r * 0.68 + textureLod( tCloud, p * 0.150 + uCloud.yz * 2.6, l + 0.5 ).g * 0.32, s = smoothstep( 0.0, 0.70, uCloud.x ), low = mix( 0.80, - 0.02, s );
          return vec2( smoothstep( low, low + mix( 0.12, 0.24, s ), f ), smoothstep( 0.30, 0.72, f ) );
        }
        vec3 moon( vec3 v ) {
          vec3 M = CITY_MOON, R = normalize( vec3( M.z, 0.0, - M.x ) ), U = cross( M, R );
          float c = dot( v, M ); vec2 p = vec2( dot( v, R ), dot( v, U ) ) / 0.0105; float px = fwidth( p.x ) + fwidth( p.y ); if ( c < 0.5 ) return vec3( 0.0 );
          float r = dot( p, p ), a = acos( min( c, 1.0 ) );
          vec3 glow = vec3( 0.95, 0.97, 1.0 ) * ( 0.0060 * exp( - a * 26.0 ) + 0.0030 * exp( - a * 7.0 ) );
          float disc = 1.0 - smoothstep( 1.0 - px, 1.0 + px, sqrt( r ) ); if ( disc <= 0.0 ) return glow;
          vec3 n = vec3( p, sqrt( max( 1.0 - r, 0.0 ) ) ); float lit = smoothstep( - 0.12, 0.35, dot( n, normalize( vec3( - 0.62, - 0.18, 0.76 ) ) ) );
          float sea = smoothstep( 0.45, 0.72, noise( p * 1.7 + 3.1 ) * 0.65 + noise( p * 4.3 + 9.0 ) * 0.35 ), ray = noise( p * 11.0 );
          return glow + disc * lit * vec3( 1.0, 0.965, 0.90 ) * ( 1.05 - 0.46 * sea + 0.14 * ray );
        }
        void main() {
          vec3 v = normalize( vRay ); float y0 = cameraPosition.y, h = max( v.y, 0.0 );
          vec3 day = vec3( 0.0 ), night = vec3( 0.0 ); float k = uCloud.x; vec2 cl = k > 0.0 && v.y > 0.0 ? clouds( v ) : vec2( 0.0 );
          if ( uN < 1.0 ) {
            float T = v.y <= 0.0 ? 0.0 : skyAir( h, y0, uAir.x ); vec3 hz = cityHazeDay( v ); if ( k > 0.0 ) hz = mix( hz, cityGrey( k ), min( k * 3.0, 1.0 ) ); day = hz * ( 1.0 - T );
            if ( T > 0.0 ) {
              float a = acos( clamp( dot( v, CITY_SUN ), - 1.0, 1.0 ) );
              vec3 ph = skyPhoto( v ); ph = max( mix( vec3( dot( ph, vec3( 0.2126, 0.7152, 0.0722 ) ) ), ph, 1.45 ), 0.0 ) * vec3( 0.90, 0.97, 1.06 );
              vec3 s = ph + sunTint() * vec3( 1.0, 0.95, 0.86 ) * ( 90.0 * ( 1.0 - smoothstep( 0.0048, 0.0075, a ) ) + 3.4 * exp( - a * 60.0 ) + 0.75 * exp( - a * 14.0 ) + ( 1.0 - smoothstep( 0.0, 0.26, CITY_SUN.y ) ) * 1.35 * exp( - a * 5.5 ) ) * uSunDisc;
              if ( cl.x > 0.0 ) {	// lit from above: thin parts are bright, thick ones dark, and round the sun the light comes through while the layer is not too thick
                vec3 c = cityGrey( k ) * mix( 1.0, mix( 1.42, 0.52, cl.y ), 0.55 + 0.45 * k ) * ( 0.92 + 0.22 * v.y ) + sunTint() * vec3( 1.0, 0.95, 0.88 ) * ( 1.0 - k ) * ( 1.2 - cl.y ) * 0.55 * pow( max( dot( v, CITY_SUN ), 0.0 ), 9.0 );
                s = mix( s, c, cl.x );
              }
              day += s * T;
            }
          }
          if ( uN > 0.0 ) {
            float T = v.y <= 0.0 ? 0.0 : skyAir( h, y0, uAir.y ); vec3 up = skyNight( v ) + moon( v );
            if ( cl.x > 0.0 ) up = mix( up, vec3( 0.0310, 0.0245, 0.0195 ) * ( 1.18 - 0.55 * cl.y ) * ( 1.0 - 0.30 * v.y ) + vec3( 0.0062, 0.0080, 0.0120 ) * 1.6 * ( 1.0 - k ) * ( 1.2 - cl.y ) * pow( max( dot( v, CITY_MOON ), 0.0 ), 24.0 ), cl.x );	// the city lights them from below
            night = cityHazeNight( v ) * ( 1.0 + 0.45 * k ) * ( 1.0 - T ) + up * T;
          }
          gl_FragColor = vec4( cityDusk( day, night, uN, cityClear( k ) ), 1.0 );
          if ( uFlash.w > 0.0 ) gl_FragColor.rgb += vec3( 0.66, 0.76, 1.0 ) * uFlash.w * ( 0.10 + 0.95 * pow( max( dot( v, uFlash.xyz ), 0.0 ), 7.0 ) ) * ( 1.25 - cl.y );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const mesh = this.mesh = new THREE.Mesh(g, m); mesh.name = 'sky'; mesh.frustumCulled = false; mesh.renderOrder = 1000; mesh.matrixAutoUpdate = false; this.ctx.scene.add(mesh);
  }
  #stars() {
    this.su = { uShow: { value: 0 }, uPx: { value: 1 }, uTime: this.ctx.uniforms.uTime, uAir: { value: AIR.nightDensity }, uSpin: { value: this.spin } };
    const m = new THREE.ShaderMaterial({ name: 'stars', uniforms: this.su, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, vertexShader: /* glsl */`
        attribute vec3 aStar; uniform float uShow, uPx, uTime, uAir; uniform mat3 uSpin; varying vec3 vC;
        void main() {
          vec3 at = uSpin * position; vec4 p = projectionMatrix * vec4( ( viewMatrix * vec4( at, 0.0 ) ).xyz, 1.0 );
          float f = exp2( - 0.92 * aStar.x ) * 0.95, low = 1.0 - smoothstep( 0.1, 0.9, at.y ), tw = 1.0 + ( 0.12 + 0.5 * low ) * sin( uTime * ( 5.0 + 6.0 * aStar.z ) + aStar.z * 60.0 ) * sin( uTime * 3.1 + aStar.z * 17.0 );
          float T = exp( - uAir * ${AIR.height.toFixed(1)} / max( at.y, 0.02 ) * 1.6 );
          vC = mix( vec3( 1.0 ), aStar.y > 0.0 ? vec3( 1.25, 0.88, 0.62 ) : vec3( 0.80, 0.92, 1.22 ), abs( aStar.y ) * 0.8 ) * f * tw * T * uShow;
          gl_PointSize = uPx * clamp( 3.4 - 0.45 * aStar.x, 1.7, 4.0 );
          #ifdef USE_REVERSED_DEPTH_BUFFER
            gl_Position = vec4( p.xy, 0.0, p.w );
          #else
            gl_Position = vec4( p.xy, p.w, p.w );
          #endif
        }`, fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; gl_FragColor = vec4( vC * exp( - dot( q, q ) * 3.2 ), 1.0 ); }' });
    const p = this.stars = new THREE.Points(starField(), m); p.frustumCulled = false; p.renderOrder = -1000; p.matrixAutoUpdate = false; p.visible = false; this.ctx.scene.add(p);
  }
  // light from the sky as a prefiltered cube. Made once: one cube for each height of the sun in HIGH and one for the night, the sun always at SUN_AZ. The live
  // one is blended from them while the light changes, one size per frame; scene.environmentRotation turns it to where the sun is.
  #env() {
    const { renderer } = this.ctx, pm = new THREE.PMREMGenerator(renderer), scene = new THREE.Scene(), night = { value: 0 }, at = { value: dirOf(SUN_AZ, SUN_EL) };
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uCitySun: at, tBase: this.u.tBase, tDetail: this.u.tDetail, uNightEnv: night }, vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: /* glsl */`
      varying vec3 vDir; uniform float uNightEnv;
      ${HAZE}
      ${SKY}
      void main() {
        vec3 v = normalize( vDir ), c; float az = atan( v.z, v.x ), el = asin( v.y );
        // skyline all round: roofs at 3-7 degrees. Facades opposite the sun are lit, those in front of it are in shadow.
        float line = 0.055 + 0.06 * noise( vec2( az * 9.0, 1.0 ) ) + 0.035 * noise( vec2( az * 31.0, 7.0 ) ), wall = 1.0 - smoothstep( line - 0.012, line + 0.012, el ), lit = 0.5 - 0.5 * dot( normalize( v.xz ), normalize( CITY_SUN.xz ) );
        if ( uNightEnv < 0.5 ) {
          float T = skyAir( max( v.y, 0.0 ), 2.0, ${AIR.dayDensity} ), a = acos( clamp( dot( v, CITY_SUN ), - 1.0, 1.0 ) );
          vec3 sky = cityHazeDay( v ) * ( 1.0 - T ) + ( skyPhoto( v ) + sunTint() * vec3( 1.0, 0.95, 0.86 ) * ( 2.0 * exp( - a * 30.0 ) + 0.75 * exp( - a * 14.0 ) ) ) * T;
          float up = CITY_SUN.y, B = citySkyLight(); vec3 L = sunTint();	// what the sun does to walls and ground when it is lower
          vec3 house = mix( vec3( 0.16, 0.16, 0.165 ) * B, vec3( 0.66, 0.57, 0.45 ) * mix( vec3( B ), L, 0.8 ), lit * lit ) * ( 0.75 + 0.5 * noise( vec2( az * 40.0, 3.0 ) ) ), ground = vec3( 0.31, 0.26, 0.20 ) * ( vec3( 3.68, 3.31, 2.76 ) * L * up / ${Math.sin(SUN_EL * Math.PI / 180).toFixed(4)} + vec3( 1.3, 1.5, 1.9 ) * B ) / vec3( 4.98, 4.81, 4.66 );
          c = mix( sky, mix( house, cityHazeDay( v ), 0.25 ), wall ); c = mix( c, ground, smoothstep( 0.0, 0.03, - el ) );
        } else {
          float T = skyAir( max( v.y, 0.0 ), 2.0, ${AIR.nightDensity} ), m = max( dot( v, CITY_MOON ), 0.0 );
          vec3 sky = cityHazeNight( v ) * ( 1.0 - T ) + skyNight( v ) * T + vec3( 0.80, 0.92, 1.14 ) * 0.24 * pow( m, 60.0 );	// the moon, spread out: gives houses a brighter side
          vec3 house = vec3( 0.020, 0.0165, 0.0125 ) * ( 0.3 + 1.5 * step( 0.62, noise( vec2( az * 70.0, floor( el * 60.0 ) ) ) ) ), ground = vec3( 0.0085, 0.0072, 0.0060 );
          c = mix( sky, house, wall ); c = mix( c, ground, smoothstep( 0.0, 0.03, - el ) );
        }
        gl_FragColor = vec4( uNightEnv < 0.5 ? c : c * 2.6, 1.0 );	// night: eyes adapt, so unlit streets stay readable
      }` });
    const box = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat); box.frustumCulled = false; scene.add(box); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    const days = this.days = HIGH.map(el => { at.value = dirOf(SUN_AZ, el); return pm.fromScene(scene, 0, 0.1, 50).texture; }); night.value = 1; at.value = dirOf(SUN_AZ, -33); const nt = pm.fromScene(scene, 0, 0.1, 50), live = this.live = pm.fromScene(scene, 0, 0.1, 50); pm.dispose(); mat.dispose(); renderer.toneMapping = tm;
    this.mix = new THREE.ShaderMaterial({ side: THREE.BackSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uCitySun: at, tDay: { value: days[0] }, tLow: { value: days[1] }, tNight: { value: nt.texture }, uLod: { value: 0 }, uN: { value: 0 }, uF: { value: 0 }, uK: { value: 0 } }, vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec3 vDir; uniform samplerCube tDay, tLow, tNight; uniform float uLod, uN, uF, uK; ${HAZE} void main() {
        vec3 day = mix( textureLod( tDay, vDir, uLod ).rgb, textureLod( tLow, vDir, uLod ).rgb, uF );
        if ( uK > 0.0 ) {	// clouds: no sun, no blue, the same brightness from all sides. The skyline stays
          const vec3 L = vec3( 0.2126, 0.7152, 0.0722 ); float a = dot( day, L ), b = dot( mix( textureLod( tDay, vDir, 5.0 ).rgb, textureLod( tLow, vDir, 5.0 ).rgb, uF ), L );
          day = mix( day, vec3( 0.955, 1.0, 1.045 ) * min( a, b * 1.15 ) * ( 0.36 + 0.64 * cityCloudLight( uK ) ) * mix( 0.55, 1.0, smoothstep( - 0.25, 0.30, normalize( vDir ).y ) ), min( uK * 2.4, 1.0 ) );
        }
        gl_FragColor = vec4( cityDusk( day, textureLod( tNight, vDir, uLod ).rgb, uN ), 1.0 );
      }` });
    this.mixBox = new THREE.Mesh(box.geometry, this.mix); this.mixBox.frustumCulled = false; this.cube = new THREE.CubeCamera(0.1, 50, live); this.ctx.scene.environment = live.texture;
  }
  /** redraw the live cube: its sizes from lod a up to b */
  #blend(n, y, a, b) {
    const { renderer } = this.ctx, live = this.live, old = renderer.getRenderTarget(), tm = renderer.toneMapping, auto = renderer.autoClear, u = this.mix.uniforms; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false;
    const el = Math.asin(y) * 180 / Math.PI; let k = 0; while (k < HIGH.length - 2 && el < HIGH[k + 1]) k++; u.tDay.value = this.days[k]; u.tLow.value = this.days[k + 1]; u.uF.value = THREE.MathUtils.clamp((HIGH[k] - el) / (HIGH[k] - HIGH[k + 1]), 0, 1); u.uN.value = n; u.uK.value = this.cloud;
    for (let lod = a; lod < b; lod++) { const s = live.width >> lod; live.viewport.set(0, 0, s, s); this.mix.uniforms.uLod.value = lod; this.cube.activeMipmapLevel = lod; this.cube.update(renderer, this.mixBox); }
    live.viewport.set(0, 0, live.width, live.height); renderer.toneMapping = tm; renderer.autoClear = auto; renderer.setRenderTarget(old);
  }
  /** n = ctx.night, h = the hour, air = density of the haze by day. now: do not spread the work over several frames */
  update(n, h = 14.56, air = AIR.dayDensity, now = false) {
    if (!this.mat) return; this.u.uN.value = n; this.u.uAir.value.x = air; const y = SUN_DIR.y; this.ctx.scene.environmentRotation.y = SUN_AZ * Math.PI / 180 - Math.atan2(SUN_DIR.x, -SUN_DIR.z); const show = THREE.MathUtils.smoothstep(n, 0.72, 1); this.stars.visible = show > 0; this.su.uShow.value = show; this.su.uPx.value = Math.max(1, this.ctx.renderer.getPixelRatio() * innerHeight / 1000);
    if (show > 0) this.spin.setFromMatrix4(_m.makeRotationAxis(POLE, -((h < 12 ? h + 24 : h) - 20.41) * 15.041 * Math.PI / 180)); // a star day is four minutes shorter
    const N = this.live.texture.mipmaps.length, far = Math.abs(n - this.n) > 0.03 || (n < 1 && Math.abs(y - this.y) > 0.012) || (n !== this.n && (n === 0 || n === 1)) || Math.abs(this.cloud - this.k) > 0.02 || (this.cloud !== this.k && this.cloud === 0); if (now && (far || this.lod)) { this.n = n; this.y = y; this.k = this.cloud; this.lod = 0; this.#blend(n, y, 0, N); return; }
    if (this.lod) { this.#blend(n, y, N - this.lod, N - this.lod + 1); this.lod--; } else if (far) { this.n = n; this.y = y; this.k = this.cloud; this.lod = N; } // one size per frame
  }
}
const _m = new THREE.Matrix4(), POLE = new THREE.Vector3(0, Math.sin(29.39 * Math.PI / 180), -Math.cos(29.39 * Math.PI / 180));
