// The picture: scene -> HDR target (4x multisampled, float depth) -> ambient occlusion + light in the haze (half size) -> bloom -> tone curve and grading.
// Ambient occlusion is ground truth AO after Jimenez et al. 2016, written after Intel's XeGTAO (MIT licence).
import * as THREE from 'three';
import { AIR, LUMA } from './sky_glsl.js';
import { CITY_PARS } from './sky_citylight.js';
const VS = 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.5, 1.0 ); }';
const DEPTH = /* glsl */`
	uniform highp sampler2D tDepth; uniform vec2 uZ; uniform vec2 uTan;
	float zOf( float d ) {
		#ifndef REVERSED
			d = 1.0 - d;
		#endif
		return uZ.x / ( d + uZ.y );
	}
`;
const FX = /* glsl */`
	in vec2 vUv; layout( location = 0 ) out vec4 oC; layout( location = 1 ) out vec4 oZ;
	uniform mat4 uCam; uniform vec2 uSize; uniform float uN, uScale, uGlow, uAirN; uniform vec3 uEye;
	${DEPTH}
	${CITY_PARS}
	float zAt( vec2 uv ) { return zOf( textureLod( tDepth, uv, 0.0 ).r ); }
	vec3 at( vec2 uv ) { float z = zAt( uv ); return vec3( ( uv * 2.0 - 1.0 ) * uTan * z, - z ); }
	float acosF( float x ) { float a = abs( x ), r = ( - 0.156583 * a + 1.5707963 ) * sqrt( max( 1.0 - a, 0.0 ) ); return x >= 0.0 ? r : 3.1415927 - r; }
	#if SLICES > 0
	float occlusion( vec3 p, vec2 uv, float turn, float push ) {
		vec2 px = 1.0 / uSize; vec3 l = at( uv - vec2( px.x, 0.0 ) ), r = at( uv + vec2( px.x, 0.0 ) ), b = at( uv - vec2( 0.0, px.y ) ), t = at( uv + vec2( 0.0, px.y ) );
		vec3 dx = abs( l.z - p.z ) < abs( r.z - p.z ) ? p - l : r - p, dy = abs( b.z - p.z ) < abs( t.z - p.z ) ? p - b : t - p, n = normalize( cross( dx, dy ) ), v = normalize( - p );
		p *= 0.9985;
		float R = 1.5 - 0.022 * p.z, rad = clamp( R * uScale / - p.z, 0.0, 0.17 ), sum = 0.0; if ( rad * uSize.y < 1.3 ) return 1.0;
		for ( int s = 0; s < SLICES; s ++ ) {
			float phi = ( float( s ) + turn ) * 3.1415927 / float( SLICES ); vec2 w = vec2( cos( phi ), sin( phi ) ); vec3 d = vec3( w, 0.0 ), o = d - dot( d, v ) * v, ax = normalize( cross( o, v ) ), pn = n - ax * dot( n, ax );
			float len = length( pn ), cn = clamp( dot( pn, v ) / max( len, 1e-4 ), 0.0, 1.0 ), g = sign( dot( o, pn ) ) * acosF( cn ), sg = sin( g ), low0 = - sg, low1 = sg, h0 = low0, h1 = low1;
			w.x *= uSize.y / uSize.x;
			for ( int i = 0; i < STEPS; i ++ ) {
				float q = ( float( i ) + push ) / float( STEPS ); q = q * q * rad + 1.4 / uSize.y; vec2 off = w * q;
				vec3 a = at( uv + off ) - p, c = at( uv - off ) - p; float la = length( a ), lc = length( c );
				h0 = max( h0, mix( low0, dot( a, v ) / la, clamp( 1.6 - 1.6 * la / R, 0.0, 1.0 ) ) ); h1 = max( h1, mix( low1, dot( c, v ) / lc, clamp( 1.6 - 1.6 * lc / R, 0.0, 1.0 ) ) );
			}
			len = mix( len, 1.0, 0.05 ); float a0 = - acosF( h1 ), a1 = acosF( h0 );
			sum += len * ( cn + 2.0 * a0 * sg - cos( 2.0 * a0 - g ) + cn + 2.0 * a1 * sg - cos( 2.0 * a1 - g ) ) * 0.25;
		}
		return mix( clamp( sum / float( SLICES ), 0.03, 1.0 ), 1.0, smoothstep( 120.0, 380.0, - p.z ) );
	}
	#endif
	// light that lamps throw into the haze: march along the view ray through the light map
	vec3 airLayer( vec2 uv, vec3 w, float upper ) {
		vec4 a = textureLod( uCityA, uv, 0.0 ); float k = dot( a.rgb, ${LUMA} ); if ( k < 1e-3 ) return vec3( 0.0 );
		vec4 b = textureLod( uCityB, uv, 0.0 ) / k; float base = a.a / k, y1 = b.w - w.y, y0 = max( b.w - base, 1.0 ), r0 = b.z * b.z + y0 * y0; if ( upper > 0.5 && w.y < base - 0.5 ) return vec3( 0.0 );
		return a.rgb * min( r0 * sqrt( r0 ) / ( y0 * ( b.z * b.z + y1 * y1 + 1.2 ) ), 14.0 ) * smoothstep( - 0.9, 0.6 + 0.45 * b.z, y1 );	// the light ends in the cone of the lamp, not in a flat lid at its height: that one showed as an arch over the toll plaza
	}
	uniform vec4 uCityCut;
	vec3 air( vec3 w ) {
		vec2 qn = ( w.xz - uCityNear.xy ) * uCityNear.z, qf = ( w.xz - uCityFar.xy ) * uCityFar.z, uv; float e = 1.0;
		if ( max( abs( qn.x ), abs( qn.y ) ) < 0.47 ) uv = ( qn + 0.5 ) * 0.5; else { uv = ( qf + 0.5 ) * 0.5 + vec2( 0.0, 0.5 ); e = 1.0 - smoothstep( 0.40, 0.49, max( abs( qf.x ), abs( qf.y ) ) ); if ( e <= 0.0 ) return vec3( 0.0 ); }
		vec3 c = airLayer( uv, w, 0.0 ); if ( uCityFar.w > 0.5 ) c += airLayer( uv + vec2( 0.5, 0.0 ), w, 1.0 ); return c * e * ( uCityCut.w < 0.001 ? 1.0 : 1.0 - uCityCut.w * ( 1.0 - smoothstep( uCityCut.z - 14.0, uCityCut.z, distance( w.xz, uCityCut.xy ) ) ) );
	}
	void main() {
		vec2 f = floor( gl_FragCoord.xy ); float z = zAt( vUv ); vec3 p = vec3( ( vUv * 2.0 - 1.0 ) * uTan * z, - z );
		ivec2 q = ivec2( f ) & 3; float turn = float( ( ( q.x + q.y ) & 3 ) * 4 + ( ( q.x * 2 + q.y * 3 ) & 3 ) ) / 16.0, push = fract( float( ( q.y - q.x ) & 3 ) * 0.25 + 0.125 + turn );	// 4 x 4 pattern, removed by the 4 x 4 blur
		float ao = 1.0; vec3 s = vec3( 0.0 );
		#if SLICES > 0
			if ( z < 380.0 ) ao = occlusion( p, vUv, turn, push );
		#endif
		#ifdef GLOW
		if ( uCityNear.w > 0.002 ) {
			float len = length( p ), far = min( len, 170.0 ); vec3 v = mat3( uCam ) * ( p / len );
			for ( int i = 0; i < 9; i ++ ) { float k = ( float( i ) + turn ) / 9.0, t = far * k * k + 0.3; vec3 w = uEye + v * t; if ( w.y < 40.0 ) s += air( w ) * ( exp( - t * uAirN ) * k * smoothstep( 4.0, 70.0, t ) ); }
			s *= far * 2.0 / 9.0 * uGlow * uCityNear.w; s /= 1.0 + dot( s, ${LUMA} ) * 9.0;
		}
		#endif
		oC = vec4( min( s, 4.0 ), ao ); oZ = vec4( z, 0.0, 0.0, 1.0 );
	}
`;
const BLUR = /* glsl */`
	in vec2 vUv; layout( location = 0 ) out vec4 oC; uniform sampler2D tFx; uniform highp sampler2D tZ;
	void main() {
		ivec2 c = ivec2( gl_FragCoord.xy ), top = textureSize( tFx, 0 ) - 1; float z = texelFetch( tZ, c, 0 ).r, ws = 0.0, k = 1.0 / ( 0.02 * z + 0.04 ); vec4 s = vec4( 0.0 );
		for ( int y = - 2; y < 2; y ++ ) for ( int x = - 2; x < 2; x ++ ) { ivec2 q = clamp( c + ivec2( x, y ), ivec2( 0 ), top ); float w = max( 1.0 - abs( texelFetch( tZ, q, 0 ).r - z ) * k, 0.0 ) + 1e-4; s += texelFetch( tFx, q, 0 ) * w; ws += w; }
		oC = s / ws;
	}
`;
const DOWN = /* glsl */`
	in vec2 vUv; layout( location = 0 ) out vec4 oC; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uKnee;
	vec3 s( float x, float y ) { vec3 c = textureLod( tSrc, vUv + vec2( x, y ) * uPx, 0.0 ).rgb; return c.r + c.g + c.b >= 0.0 ? min( c, vec3( 60.0 ) ) : vec3( 0.0 ); }	// a broken pixel (NaN) must not spread
	vec4 k( vec3 c ) { float w = 1.0 / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); return vec4( c * w, w ); }
	void main() {
		vec3 a = s( - 2.0, 2.0 ), b = s( 0.0, 2.0 ), c = s( 2.0, 2.0 ), d = s( - 2.0, 0.0 ), e = s( 0.0, 0.0 ), f = s( 2.0, 0.0 ), g = s( - 2.0, - 2.0 ), h = s( 0.0, - 2.0 ), i = s( 2.0, - 2.0 ), j = s( - 1.0, 1.0 ), l = s( 1.0, 1.0 ), m = s( - 1.0, - 1.0 ), n = s( 1.0, - 1.0 );
		#ifdef FIRST	// weights that keep single glittering pixels from flashing
			vec4 t = k( ( a + b + d + e ) * 0.25 ) * 0.125 + k( ( b + c + e + f ) * 0.25 ) * 0.125 + k( ( d + e + g + h ) * 0.25 ) * 0.125 + k( ( e + f + h + i ) * 0.25 ) * 0.125 + k( ( j + l + m + n ) * 0.25 ) * 0.5;
			vec3 o = t.rgb / t.a; float y = max( o.r, max( o.g, o.b ) ); oC = vec4( o * smoothstep( uKnee * 0.35, uKnee, y ), 1.0 );
		#else
			oC = vec4( e * 0.125 + ( a + c + g + i ) * 0.03125 + ( b + d + f + h ) * 0.0625 + ( j + l + m + n ) * 0.125, 1.0 );
		#endif
	}
`;
const UP = /* glsl */`
	in vec2 vUv; layout( location = 0 ) out vec4 oC; uniform sampler2D tSrc; uniform sampler2D tBase; uniform vec2 uPx; uniform float uMix;
	void main() {
		vec3 s = vec3( 0.0 ); for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) s += textureLod( tSrc, vUv + vec2( x, y ) * uPx, 0.0 ).rgb * float( ( 2 - abs( x ) ) * ( 2 - abs( y ) ) );
		oC = vec4( mix( textureLod( tBase, vUv, 0.0 ).rgb, s / 16.0, uMix ), 1.0 );
	}
`;
// eyes: one pixel that follows the brightness of the picture. Markets get a little darker, unlit streets a little lighter, never a full correction.
const EYE = /* glsl */`
	in vec2 vUv; layout( location = 0 ) out vec4 oC; uniform sampler2D tMain; uniform sampler2D tOld; uniform float uN, uBlend;
	void main() {
		float s = 0.0, w = 0.0; for ( int y = 0; y < 9; y ++ ) for ( int x = 0; x < 16; x ++ ) { vec2 p = ( vec2( x, y ) + 0.5 ) / vec2( 16.0, 9.0 ); float l = dot( textureLod( tMain, p, 0.0 ).rgb, ${LUMA} ), k = 1.0 - 0.7 * smoothstep( 0.45, 0.75, p.y ); if ( l >= 0.0 ) { s += k * log2( clamp( l, 0.004, 1.6 ) ); w += k; } }
		float avg = exp2( s / max( w, 1.0 ) ), e = mix( clamp( pow( 0.34 / avg, 0.22 ), 0.92, 1.22 ), clamp( pow( 0.062 / avg, 0.40 ), 0.55, 1.15 ), uN );
		oC = vec4( mix( textureLod( tOld, vec2( 0.5 ), 0.0 ).r, e, uBlend ), avg, 0.0, 1.0 );
	}
`;
const FINAL = /* glsl */`
	in vec2 vUv; layout( location = 0 ) out vec4 oC;
	uniform sampler2D tMain; uniform sampler2D tFx; uniform highp sampler2D tFxZ; uniform sampler2D tBloom; uniform sampler2D tEye; uniform vec2 uSize, uFx; uniform float uN, uBloom, uExposure, uVignette, uAo, uLift, uSharp, uVivid; uniform vec3 uSpeed;	// focus x, y (in uv), strength
	${DEPTH}
	vec3 agx( vec3 c, float power, float sat ) {	// AgX (Troy Sobotka), polynomial fit by Benjamin Wrensch, with a "look" in the middle
		c = mat3( 0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104 ) * max( c, 0.0 );
		c = clamp( ( log2( max( c, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 ); vec3 x2 = c * c, x4 = x2 * x2;
		c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
		c = pow( max( c, 0.0 ), vec3( power ) ); float l = dot( c, ${LUMA} ); c = l + sat * ( c - l );
		c = mat3( 1.19687900512017, - 0.0528968517574562, - 0.0529716355144438, - 0.0980208811401368, 1.15190312990417, - 0.0980434501171241, - 0.0990297440797205, - 0.0989611768448433, 1.15107367264116 ) * c;
		return pow( max( c, 0.0 ), vec3( 2.2 ) );
	}
	vec3 aces( vec3 c ) {	// ACES fit by Stephen Hill
		c = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ) * ( c / 0.6 );
		c = ( c * ( c + 0.0245786 ) - 0.000090537 ) / ( c * ( 0.983729 * c + 0.4329510 ) + 0.238081 );
		return clamp( mat3( 1.60475, - 0.10208, - 0.00327, - 0.53108, 1.10813, - 0.07276, - 0.07367, - 0.00605, 1.07602 ) * c, 0.0, 1.0 );
	}
	vec3 curve( vec3 c ) {
		#if TONE == 0
			return agx( c, mix( 1.22, 1.16, uN ), mix( 1.26, 1.22, uN ) );
		#else
			return aces( c );
		#endif
	}
	float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
	void main() {
		vec4 m = textureLod( tMain, vUv, 0.0 ); vec3 c = m.r + m.g + m.b >= 0.0 ? min( m.rgb, vec3( 500.0 ) ) : vec3( 0.0 );
		if ( uSharp > 0.0 ) {	// a little crispness, more when the inner resolution is lowered
			vec2 px = 1.0 / uSize; float l = dot( c, vec3( 0.25, 0.5, 0.25 ) ), n = 0.0; for ( int i = 0; i < 4; i ++ ) { vec2 o = i < 2 ? vec2( float( i * 2 - 1 ), 0.0 ) : vec2( 0.0, float( i * 2 - 5 ) ); n += min( dot( textureLod( tMain, vUv + o * px, 0.0 ).rgb, vec3( 0.25, 0.5, 0.25 ) ), 8.0 ); }
			n *= 0.25; if ( n > 0.0 && l < 8.0 ) c *= 1.0 + uSharp * clamp( ( l - n ) / ( max( l, n ) + 0.004 ), - 0.4, 0.4 );
		}
		#ifdef RUSH	// fast riding: only the border of the picture streaks a little, away from the point we ride to. Never the bike (it is close to the eye).
			if ( uSpeed.z > 0.01 ) {
				vec2 r = vUv - uSpeed.xy; float q = dot( r, r ), a = uSpeed.z * smoothstep( 0.05, 0.42, q ) * smoothstep( 5.5, 8.0, zOf( textureLod( tDepth, vUv, 0.0 ).r ) );
				if ( a > 0.01 ) { float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); vec3 t = c; for ( int i = 1; i <= 5; i ++ ) t += min( textureLod( tMain, vUv - r * ( a * 0.022 * ( float( i ) - j ) / 5.0 ), 0.0 ).rgb, vec3( 60.0 ) ); c = t / 6.0; }
			}
		#endif
		#ifdef FX	// half size result, taken from the neighbours at the same depth
			float z = zOf( textureLod( tDepth, vUv, 0.0 ).r ), ws = 0.0; vec2 g = vUv * uFx - 0.5, f = fract( g ); ivec2 b = ivec2( floor( g ) ), top = ivec2( uFx ) - 1; vec4 s = vec4( 0.0 );
			for ( int i = 0; i < 4; i ++ ) { ivec2 o = ivec2( i & 1, i >> 1 ), q = clamp( b + o, ivec2( 0 ), top ); vec2 t = mix( 1.0 - f, f, vec2( o ) ); float w = ( t.x * t.y + 0.01 ) / ( 0.004 + abs( texelFetch( tFxZ, q, 0 ).r - z ) / z ); s += texelFetch( tFx, q, 0 ) * w; ws += w; }
			s /= ws; c *= 1.0 - ( 1.0 - clamp( m.a, 0.0, 1.0 ) ) * ( 1.0 - s.a ) * uAo; c += s.rgb;
		#endif
		c = mix( c, textureLod( tBloom, vUv, 0.0 ).rgb, uBloom ) * uExposure * textureLod( tEye, vec2( 0.5 ), 0.0 ).r;
		vec2 e = ( vUv - 0.5 ) * vec2( 1.0, 0.75 ); c *= 1.0 - uVignette * smoothstep( 0.12, 0.78, length( e ) );
		float dk = dot( c, vec3( 0.10, 0.50, 0.40 ) ); c = mix( c, vec3( 0.86, 0.98, 1.16 ) * dk, uN * 0.45 / ( 1.0 + dk * 60.0 ) ) * ( 1.0 + uLift * uN / ( 1.0 + dk * 28.0 ) );	// eyes adapted to the dark: faint light is lifted and loses its colour
		c = curve( c );
		float vv = uVivid * ( 1.0 - uN ); if ( vv > 0.0 ) {	// full colours by day (owner's wish of 24 Dec: solid, not faded). Pale colours gain more than strong ones, greys stay grey
			float hi = max( c.r, max( c.g, c.b ) ), sa = ( hi - min( c.r, min( c.g, c.b ) ) ) / max( hi, 1e-3 ); c = clamp( mix( vec3( dot( c, ${LUMA} ) ), c, 1.0 + vv * max( 0.46 - 0.52 * sa, 0.0 ) * smoothstep( 0.06, 0.26, sa ) ), 0.0, 1.0 ); }
		float l = dot( c, ${LUMA} );	// split toning: cool shadows, warm lights
		c *= mix( mix( vec3( 0.965, 0.995, 1.05 ), vec3( 1.018, 1.0, 0.968 ), smoothstep( 0.02, 0.5, l ) ), mix( vec3( 0.95, 1.0, 1.06 ), vec3( 1.02, 1.0, 0.965 ), smoothstep( 0.004, 0.16, l ) ), uN );
		c = mix( c * 12.92, 1.055 * pow( max( c, 0.0 ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
		c = clamp( c, 0.0, 1.0 ); c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.32 * vv );	// deeper darks, clean lights
		oC = vec4( c + ( hash( gl_FragCoord.xy ) - 0.5 ) / 255.0, 1.0 );
	}
`;
export const QUALITY = {
  low: { samples: 2, slices: 0, steps: 0, glow: false, fx: 0.5, levels: 4, shadow: 1024 },
  medium: { samples: 4, slices: 2, steps: 3, glow: true, fx: 0.5, levels: 5, shadow: 1536 },
  high: { samples: 4, slices: 2, steps: 4, glow: true, fx: 0.5, levels: 6, shadow: 2048 },
  ultra: { samples: 4, slices: 4, steps: 5, glow: true, fx: 1, levels: 6, shadow: 3072 },
};
export class Post {
  constructor(ctx, light) {
    this.ctx = ctx; this.scale = 1; this.maxSamples = 4; this.k = { ao: 1, bloomDay: 0.022, bloomNight: 0.075, kneeDay: 1.2, kneeNight: 0.5, exposureDay: 1.0, exposureNight: 1.8, vignette: 0.32, glow: 0.26, lift: 0.9, rush: 1, sharp: 0.2, vivid: 1 }; const { renderer } = ctx;
    this.cam = new THREE.OrthographicCamera(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.mesh = new THREE.Mesh(g); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    const rev = this.rev = renderer.state.buffers.depth.getReversed(), v = x => ({ value: x }), D = { tDepth: v(null), uZ: v(new THREE.Vector2()), uTan: v(new THREE.Vector2()) }, mk = (name, fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ name, glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader, uniforms, defines: { ...defines, ...(rev && { REVERSED: '' }) }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fog: false });
    this.d = D; this.fx = mk('post fx', FX, { ...D, ...light.uniforms, uCityCut: ctx.uniforms.uCityCut, uCam: v(new THREE.Matrix4()), uSize: v(new THREE.Vector2()), uN: v(0), uScale: v(1), uGlow: v(0), uAirN: v(AIR.nightDensity), /* game/weather.js: thicker in fog, so that far lamps do not shine through it */ uEye: v(new THREE.Vector3()) }, { SLICES: 3, STEPS: 4, GLOW: '' });
    this.blur = mk('post blur', BLUR, { tFx: v(null), tZ: v(null) }); this.first = mk('bloom first', DOWN, { tSrc: v(null), uPx: v(new THREE.Vector2()), uKnee: v(1) }, { FIRST: '' }); this.down = mk('bloom down', DOWN, { tSrc: v(null), uPx: v(new THREE.Vector2()), uKnee: v(1) });
    this.up = mk('bloom up', UP, { tSrc: v(null), tBase: v(null), uPx: v(new THREE.Vector2()), uMix: v(0.6) });
    this.final = mk('post final', FINAL, { ...D, tMain: v(null), tFx: v(null), tFxZ: v(null), tBloom: v(null), tEye: v(null), uSize: v(new THREE.Vector2()), uFx: v(new THREE.Vector2()), uN: v(0), uBloom: v(0), uExposure: v(1), uVignette: v(0), uAo: v(1), uLift: v(0), uSharp: v(0), uVivid: v(1), uSpeed: v(new THREE.Vector3(0.5, 0.5, 0)) }, { TONE: +(ctx.params.get('tone') || 1) });
    this.eye = mk('post eye', EYE, { tMain: v(null), tOld: v(null), uN: v(0), uBlend: v(1) }); this.eyes = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.snap = 8; ctx.events.on('teleport', () => { this.snap = 20; });
    this.setQuality(ctx.settings.quality);
  }
  setQuality(q) {
    this.level = q; const Q = this.q = QUALITY[q] || QUALITY.high, set = (m, d) => { for (const [k, v] of Object.entries(d)) if (v === null) delete m.defines[k]; else m.defines[k] = v; m.needsUpdate = true; };
    this.useFx = Q.slices > 0 || Q.glow; set(this.fx, { SLICES: Q.slices, STEPS: Q.steps, GLOW: Q.glow ? '' : null }); set(this.final, { FX: this.useFx ? '' : null, RUSH: q === 'low' ? null : '' }); this.resize(true);
  }
  resize(force = false) {
    const s = this.ctx.renderer.getDrawingBufferSize(_v), w = Math.max(64, Math.round(s.x * this.scale)), h = Math.max(64, Math.round(s.y * this.scale)); if (!force && w === this.w && h === this.h) return; this.w = w; this.h = h; this.free();
    const Q = this.q, half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, RT = (a, b, o) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(a)), Math.max(1, Math.round(b)), { ...half, ...o });
    const m = this.main = RT(w, h, { depthBuffer: true, samples: Math.min(Q.samples, this.maxSamples) }), d = m.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; d.compareFunction = null; m.texture.name = 'scene';
    if (this.useFx) { this.fxT = RT(w * Q.fx, h * Q.fx, { count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.fxT.textures[1].format = THREE.RedFormat; this.fxT.textures[1].type = THREE.FloatType; this.fxB = RT(w * Q.fx, h * Q.fx); }
    this.downs = []; this.ups = []; for (let i = 1; i <= Q.levels; i++) { const o = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type }; this.downs.push(RT(w / 2 ** i, h / 2 ** i, o)); if (i < Q.levels) this.ups.push(RT(w / 2 ** i, h / 2 ** i, o)); }
  }
  free() { for (const t of [this.main, this.fxT, this.fxB, ...(this.downs || []), ...(this.ups || [])]) { t?.depthTexture?.dispose(); t?.dispose(); } this.main = this.fxT = this.fxB = null; }
  #rush(out) {
    const { player: p, camera, debugCam } = this.ctx, v = Math.hypot(p.vel.x, p.vel.z), want = debugCam || p.mode !== 'bike' ? 0 : THREE.MathUtils.smoothstep(v, 12, 28) * this.k.rush; out.z += (want - out.z) * 0.1; if (out.z < 0.01) { out.z = 0; return; }
    _w.copy(p.vel).normalize().multiplyScalar(200).add(camera.position).project(camera); if (Math.abs(_w.x) < 1.4 && Math.abs(_w.y) < 1.4) { out.x += (_w.x * 0.5 + 0.5 - out.x) * 0.2; out.y += (_w.y * 0.5 + 0.5 - out.y) * 0.2; }
  }
  run(m, target) { this.mesh.material = m; const { renderer } = this.ctx; renderer.setRenderTarget(target); renderer.render(this.mesh, this.cam); }
  render(dt = 0) {
    const { renderer, scene, camera } = this.ctx, n = this.ctx.night, k = this.k, u = this.final.uniforms, mix = (a, b) => a + (b - a) * n; renderer.info.reset();
    renderer.setRenderTarget(this.main); renderer.render(scene, camera);
    const e = camera.projectionMatrix.elements, D = this.d; D.tDepth.value = this.main.depthTexture; D.uTan.value.set(1 / e[0], 1 / e[5]); D.uZ.value.set(camera.near * camera.far / (camera.far - camera.near), camera.near / (camera.far - camera.near));
    if (this.useFx) {
      const f = this.fx.uniforms, t = this.fxT; f.uCam.value.copy(camera.matrixWorld); f.uEye.value.setFromMatrixPosition(camera.matrixWorld); f.uSize.value.set(t.width, t.height); f.uScale.value = e[5] * 0.5; f.uGlow.value = AIR.nightDensity * 0.0796 * 5 * k.glow; this.run(this.fx, t);
      this.blur.uniforms.tFx.value = t.textures[0]; this.blur.uniforms.tZ.value = t.textures[1]; this.run(this.blur, this.fxB); this.after?.(this); u.tFx.value = this.fxB.texture; u.tFxZ.value = t.textures[1]; u.uFx.value.set(t.width, t.height); u.uAo.value = k.ao;
    }
    const d = this.downs, L = d.length; let src = this.main; for (let i = 0; i < L; i++) { const m = i ? this.down : this.first; m.uniforms.tSrc.value = src.texture; m.uniforms.uPx.value.set(1 / src.width, 1 / src.height); m.uniforms.uKnee.value = mix(k.kneeDay, k.kneeNight); this.run(m, d[i]); src = d[i]; }
    for (let i = L - 2; i >= 0; i--) { const m = this.up.uniforms; m.tSrc.value = src.texture; m.tBase.value = d[i].texture; m.uPx.value.set(1 / src.width, 1 / src.height); m.uMix.value = 0.62; this.run(this.up, this.ups[i]); src = this.ups[i]; }
    this.eyes.reverse(); const y = this.eye.uniforms; y.tMain.value = this.main.texture; y.tOld.value = this.eyes[1].texture; y.uN.value = n; y.uBlend.value = this.snap > 0 ? (this.snap--, 1) : 1 - Math.exp(-dt * 1.6); this.run(this.eye, this.eyes[0]); u.tEye.value = this.eyes[0].texture;
    u.tMain.value = this.main.texture; u.tBloom.value = src.texture; u.uSize.value.set(this.w, this.h); u.uN.value = n; u.uBloom.value = mix(k.bloomDay, k.bloomNight); u.uExposure.value = mix(k.exposureDay, k.exposureNight); u.uVignette.value = k.vignette; u.uLift.value = k.lift; u.uVivid.value = k.vivid; u.uSharp.value = k.sharp + (1 - this.scale) * 0.45; this.#rush(u.uSpeed.value); this.run(this.final, null);
  }
}
const _v = new THREE.Vector2(), _w = new THREE.Vector3();
