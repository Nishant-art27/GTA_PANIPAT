// The facade material: one texture array for everything, paint colour and weather per vertex, windows that light up at night.
import * as THREE from 'three';
const VP = /* glsl */`
attribute vec2 aUv; attribute vec4 aCol; attribute vec4 aInf; attribute vec4 aExt;
varying vec2 vFu; varying vec4 vFc; varying vec4 vFi; varying vec4 vFe; varying vec3 vFn; varying vec3 vFp;`;
/** Draws a hair nearer, by n steps: of two faces in one plane the one with more steps wins. A step is worth 0.25 mm at fifty metres, measured across the face, so nothing that stands in front is covered.
 *  w and the distance of the eye from the plane make it linear over the whole triangle, only so two faces with different corners never change their order */
export const nearer = n => `#include <project_vertex>
#ifdef USE_REVERSED_DEPTH_BUFFER
	gl_Position.z += ${n} * ( 2.0e-6 + 7.5e-7 * gl_Position.w / max( abs( dot( normalize( transformedNormal ), mvPosition.xyz ) ), 0.05 ) );
#else
	gl_Position.z -= ${n} * 1.1e-7 * gl_Position.w;
#endif`;
const VM = /* glsl */`
vFu = aUv / 512.0; vFc = vec4( pow( aCol.rgb, vec3( 2.2 ) ), aCol.a ); vFc.rgb = clamp( mix( vec3( dot( vFc.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), vFc.rgb, 1.12 ), 0.0, 1.0 ); vFi = aInf; vFe = aExt; vFn = normal; vFp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`;
const FP = /* glsl */`
uniform highp sampler2DArray uFacA; uniform highp sampler2DArray uFacB; uniform sampler2D uFacN;
uniform float uNight; uniform float uTime; uniform float uAwake; /* part of the lit rooms where nobody has gone to bed yet */
varying vec2 vFu; varying vec4 vFc; varying vec4 vFi; varying vec4 vFe; varying vec3 vFn; varying vec3 vFp;
vec3 facN; float facRough; vec3 facGlow; float facAO; float facGlass;
float fh( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1130 ) + 0.07 ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 7.13 ); }
vec3 lampCol( float h ) { return h < 0.46 ? vec3( 1.0, 0.56, 0.22 ) : h < 0.90 ? vec3( 0.72, 0.89, 1.0 ) : h < 0.96 ? vec3( 0.75, 1.0, 0.80 ) : vec3( 1.0, 0.55, 0.60 ); }
// a plain room behind the glass: walls, floor, ceiling with a tube light
vec3 room( vec2 q, vec3 d, float h, vec3 lc ) {
	vec3 s = vec3( 1.0 ) / max( abs( d ), vec3( 1e-4 ) ), hi = vec3( 1.55 + h, 1.75, 2.6 + h ), lo = vec3( - 1.1 - h * 0.6, - 1.0, 0.0 );
	vec3 t = ( mix( lo, hi, step( 0.0, d ) ) - vec3( q, 0.0 ) ) * sign( d ) * s; float k = min( t.x, min( t.y, t.z ) ); vec3 p = vec3( q, 0.0 ) + d * k;
	vec3 c = k == t.y ? ( d.y > 0.0 ? vec3( 0.80 ) : vec3( 0.16, 0.13, 0.11 ) ) : mix( vec3( 0.62, 0.55, 0.42 ), vec3( 0.45, 0.60, 0.60 ), h );
	vec3 l = vec3( mix( lo.x, hi.x, 0.5 ), 1.55, hi.z * 0.62 ) - p; float g = 1.0 / ( 0.35 + dot( l, l ) ); if ( k == t.z && abs( p.y - 1.35 ) < 0.035 && abs( p.x - 0.3 ) < 0.55 ) return lc * 5.0;
	return c * lc * ( 0.10 + 1.15 * g );
}
void facade( inout vec4 dc ) {
	float layer = floor( vFi.x + 0.5 ), seed = floor( vFi.y + 0.5 ), age = vFi.z / 255.0, light = floor( vFi.w + 0.5 ), lod; facAO = vFc.a; int flags = int( vFe.w + 0.5 );
	vec2 uv = vec2( vFu.x, - vFu.y ); vec4 a = texture( uFacA, vec3( uv, layer ) ), b = texture( uFacB, vec3( uv, layer ) );
	vec3 N = normalize( vFn );
#ifdef FAC_CUT
	if ( ! gl_FrontFacing ) N = - N;
	vec2 g = max( abs( dFdx( vFu ) ), abs( dFdy( vFu ) ) ) * 512.0; lod = log2( max( max( g.x, g.y ), 1.0 ) );
	float al = clamp( ( a.a - 0.5 ) / max( fwidth( a.a ), 1e-3 ) + 0.5, 0.0, 1.0 ); al = mix( al, clamp( a.a * 1.15, 0.0, 1.0 ), smoothstep( 0.3, 2.0, lod ) ); if ( al < 0.03 ) discard; dc.a = al; facGlass = 0.0;
#else
	facGlass = a.a;
#endif
	bool wall = abs( N.y ) < 0.5; vec3 T = abs( N.y ) < 0.99 ? normalize( cross( vec3( 0.0, 1.0, 0.0 ), N ) ) : vec3( 1.0, 0.0, 0.0 ), Bt = cross( N, T );
	vec2 wp = wall ? vec2( dot( vFp.xz, T.xz ), vFp.y ) : vFp.xz; vec4 n1 = texture( uFacN, wp * 0.093 + seed * 0.0371 );
#ifdef FAC_TWICE
	// plain plaster: a second, mirrored and larger copy takes over in patches, so the eye finds no repeat
	vec2 q2 = vec2( - wp.x, - wp.y ) * 0.29 + seed * vec2( 0.37, 0.71 ), gx = dFdx( q2 ), gy = dFdy( q2 );
	if ( layer < 6.5 ) { float m = smoothstep( 0.38, 0.62, n1.r * 0.6 + n1.b * 0.4 ); vec4 b2 = textureGrad( uFacB, vec3( q2, layer ), gx, gy ); b2.r = 1.0 - b2.r; a.rgb = mix( a.rgb, textureGrad( uFacA, vec3( q2, layer ), gx, gy ).rgb, m ); b = mix( b, b2, m ); }
#endif
	vec3 col = a.rgb * mix( vec3( 1.0 ), vFc.rgb, b.a ); float near = 1.0 - smoothstep( 4.0, 15.0, distance( vFp, cameraPosition ) );
	if ( vFe.y > 2.0 && wall ) {		// plaster that has come off: grey undercoat first, bricks in the middle. More of it near the wet foot of the wall
		vec2 q3 = wp / 1.4, hx = dFdx( q3 ), hy = dFdy( q3 ); float k = n1.b * 0.72 + n1.r * 0.28 + 0.30 * exp( - max( vFp.y, 0.0 ) * 1.1 ) + ( texture( uFacN, wp * 0.61 ).b - 0.5 ) * 0.16, t = 1.10 - 0.42 * vFe.y / 255.0;
		float c1 = smoothstep( t, t + 0.015, k ), c2 = smoothstep( t + 0.045, t + 0.06, k );
		if ( c1 > 0.0 ) { vec3 un = vec3( 0.30, 0.275, 0.235 ) * ( 0.8 + 0.4 * n1.a ); col = mix( col, un, c1 ); b = mix( b, vec4( 0.5, 0.5, 0.95, 1.0 ), c1 * 0.7 ); if ( c2 > 0.0 ) { col = mix( col, textureGrad( uFacA, vec3( q3.x, - q3.y, 7.0 ), hx * vec2( 1.0, - 1.0 ), hy * vec2( 1.0, - 1.0 ) ).rgb, c2 ); b = mix( b, textureGrad( uFacB, vec3( q3.x, - q3.y, 7.0 ), hx * vec2( 1.0, - 1.0 ), hy * vec2( 1.0, - 1.0 ) ), c2 ); } col *= 1.0 - 0.35 * c1 * ( 1.0 - smoothstep( t + 0.015, t + 0.03, k ) ); }
	}
	facRough = b.b; facGlow = vec3( 0.0 );
	if ( ( flags & 2 ) == 0 ) {
		float amt = 0.45 + 0.55 * age; col *= 1.0 + ( n1.r - 0.5 ) * 0.20 * amt;
		if ( wall ) {
			float td = vFe.x * 0.1, y = vFp.y, st = texture( uFacN, vec2( wp.x * 0.31 + seed * 0.13, wp.y * 0.022 + seed * 0.07 ) ).g;
			float run = smoothstep( 0.42, 0.95, st ) * exp( - td * 0.62 ) * smoothstep( - 0.05, 0.5, td ), damp = smoothstep( 0.30, 0.95, exp( - y * ( 2.3 - 1.3 * age ) ) * ( 0.55 + n1.b ) );
			col = mix( col, col * vec3( 0.20, 0.19, 0.17 ), run * age * 0.40 * ( 1.0 - facGlass ) ); col = mix( col, col * vec3( 0.60, 0.55, 0.47 ), damp * ( 0.12 + 0.42 * age ) );
			float yy = max( y, 0.0 ), splash = exp( - yy * ( 3.6 - 1.2 * age ) ) * ( 0.25 + 0.75 * texture( uFacN, vec2( wp.x * 0.47, seed * 0.11 ) ).r );
			col = mix( col, vec3( 0.27, 0.215, 0.155 ), min( 0.55, splash * ( 0.24 + 0.40 * age ) + 0.34 * exp( - yy * 13.0 ) ) ); facAO *= 1.0 - 0.45 * exp( - yy * 9.0 );
		}
	}
	if ( ( flags & 1 ) != 0 ) {		// rows of windows drawn by the shader on far shells
		vec2 c = vec2( wp.x / 2.9, ( wp.y - 0.25 ) / 3.1 ), id = floor( c ), f = c - id, w = max( fwidth( c ), vec2( 1e-4 ) ); float h = fh( id + light * 3.7 + seed );
		vec2 e = smoothstep( vec2( 0.31, 0.29 ) - w, vec2( 0.31, 0.29 ) + w, f ) * ( 1.0 - smoothstep( vec2( 0.69, 0.68 ) - w, vec2( 0.69, 0.68 ) + w, f ) );
		float m = mix( e.x * e.y * step( 0.24, h ), 0.115, smoothstep( 0.35, 1.0, max( w.x, w.y ) ) ) * step( 0.0, id.y ) * step( 0.9, vFe.x * 0.1 );
		col = mix( col, vec3( 0.045, 0.05, 0.055 ), m * 0.85 ); float h2 = fh( id * 1.7 + light + 11.0 ); facGlow = lampCol( fract( h2 * 7.0 ) ) * m * step( h2, 0.40 * uAwake ) * 1.1 * uNight;
	} else if ( light > 0.5 && ( flags & 8 ) != 0 ) facGlow = vec3( 1.0, 0.86, 0.62 ) * 2.6 * uNight;
	else if ( ( flags & 16 ) != 0 && light > 0.5 && facGlass < 0.32 ) {	// lit window of a mill. How much of the pixel is dusty glass (0.25 in the mask), how much a missing or open pane (black in the picture), the rest is steel, dark against the light; boards (brown) stay dark too
		float h = fract( light * 0.6180340 + seed * 0.0137 ), who = fract( h * 23.0 ), on = smoothstep( who * 0.7, who * 0.7 + 0.25, uNight ) * ( 0.35 + 0.65 * fract( h * 13.0 ) );
		float g = min( facGlass * 4.0, 1.0 ), hole = clamp( 1.0 - g - ( a.g - 0.22 * g ) * 1.7, 0.0, 1.0 ) * ( 1.0 - smoothstep( 0.02, 0.07, a.r - a.b ) ); facGlow = a.rgb * g * 1.35 * ( 0.70 + 0.55 * texture( uFacN, wp * 0.23 + seed * 0.17 ).r );
		if ( hole > 0.02 && on > 0.0 ) {		// through the hole one sees the hall: ceiling with rows of tubes, floor, a dim far wall. These panes were black holes in a bright window
			vec3 V = normalize( vFp - cameraPosition ); vec3 d = vec3( dot( V, T ), V.y, max( - dot( V, N ), 0.05 ) ); float up = step( 0.0, d.y ), t = min( ( up > 0.5 ? 1.9 : 2.2 ) / max( abs( d.y ), 1e-3 ), 11.0 / d.z ), z = t * d.z, x = dot( vFp.xz, T.xz ) + t * d.x, far = smoothstep( 9.0, 11.0, z ), tube = up * ( 1.0 - far ) * smoothstep( 0.10, 0.05, abs( fract( z / 2.6 ) - 0.5 ) ) * step( 0.25, fract( x / 1.9 ) );
			facGlow += hole * ( mix( mix( 0.26, 0.40, up ), 0.33, far ) * ( 1.0 - 0.02 * z ) + 1.6 * tube );
		}
		facGlow *= lampCol( fract( h * 5.3 ) ) * on;
	}
	else if ( facGlass > 0.12 ) {
		float h = fract( light * 0.6180340 + seed * 0.0137 ), who = fract( h * 23.0 ), on = light > 0.5 && ( who < uAwake || ( flags & 16 ) != 0 ) ? smoothstep( who * 0.7, who * 0.7 + 0.25, uNight ) * ( 0.35 + 0.65 * fract( h * 13.0 ) ) : 0.0; /* one after the other in the evening; a mill has a night shift */ vec3 lc = lampCol( fract( h * 5.3 ) );
		vec3 V = normalize( vFp - cameraPosition ); vec3 d = vec3( dot( V, T ), V.y, - dot( V, N ) );
		if ( facGlass > 0.75 ) { if ( on > 0.0 ) facGlow = room( ( vFu - 0.5 ) * vec2( 1.5, 1.35 ), d, fract( h * 3.1 ), lc ) * on * 1.9; else facGlow = vec3( 0.0 ); }
		else facGlow = a.rgb * mix( vec3( 1.0 ), 0.35 + 0.9 * vec3( fract( h * 17.0 ), fract( h * 29.0 ), fract( h * 41.0 ) ), 0.55 * smoothstep( 0.32, 0.42, facGlass ) ) * lc * on * mix( 1.7, 2.9, smoothstep( 0.32, 0.42, facGlass ) );	// a lit room is several times brighter than a wall under a street lamp
		if ( facGlass < 0.75 ) col *= mix( vec3( 1.0 ), 0.45 + 0.85 * vec3( fract( h * 17.0 ), fract( h * 29.0 ), fract( h * 41.0 ) ), 0.6 * smoothstep( 0.32, 0.42, facGlass ) );		// curtains have all colours, the dusty glass of a mill (0.25) has none
	}
#ifdef FAC_TWICE
	if ( near > 0.0 && facGlass < 0.1 ) { vec4 g1 = texture( uFacN, wp * 5.1 ), g2 = texture( uFacN, wp.yx * 11.3 ); float g = ( g1.a + g2.a * 0.6 - 0.8 ) * near; col *= 1.0 + 0.12 * g; facRough = clamp( facRough + 0.12 * ( g1.r - 0.5 ) * near, 0.0, 1.0 ); b.rg += vec2( g1.a - 0.5, g2.a - 0.5 ) * 0.07 * near * smoothstep( 0.35, 0.8, facRough ); }
#endif
	vec3 tn = vec3( b.rg * 2.0 - 1.0, 0.0 ); tn.z = sqrt( max( 1.0 - dot( tn.xy, tn.xy ), 0.04 ) ); facN = normalize( T * tn.x + Bt * tn.y + N * tn.z );
	vec3 ndx = dFdx( facN ), ndy = dFdy( facN ); facRough = sqrt( min( facRough * facRough + min( 0.9 * ( dot( ndx, ndx ) + dot( ndy, ndy ) ), 0.45 ), 1.0 ) );		// no sparkle on the bevels of gates and doors
	dc.rgb = col * mix( 1.0, facAO, 0.45 );
}`;
/** ESTIMATE: how many of the rooms that are lit in the evening are still (or already) lit at this hour */
const AWAKE = [[0, .16], [1, .09], [4.4, .09], [5.5, .32], [6.6, .6], [9, .5], [16, .6], [18.4, 1], [21.3, 1], [22.2, .72], [23.2, .34], [24, .16]];
export const awake = h => { let i = 1; while (i < AWAKE.length - 1 && AWAKE[i][0] < h) i++; const [a, p] = AWAKE[i - 1], [b, q] = AWAKE[i]; return p + (q - p) * Math.min(1, Math.max(0, (h - a) / (b - a))); };
export function facadeMaterials(ctx, tex) {
  const u = { uFacA: { value: tex.A }, uFacB: { value: tex.B }, uFacN: { value: tex.N }, uAwake: { value: 1 } };
  const make = cut => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: cut ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.FrontSide, alphaToCoverage: !!cut }); m.defines = cut ? { FAC_CUT: '' } : ctx.settings.quality === 'low' ? {} : { FAC_TWICE: '' }; m.defines.STANDARD = '';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u, ctx.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VP).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VM).replace('#include <project_vertex>', nearer('0.4 * mod( aInf.y, 8.0 )')); // neighbours share walls, yards and roofs in one plane: the number of the house decides who is in front
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FP)
        .replace('#include <map_fragment>', 'facade( diffuseColor );').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( facRough, 0.05, 1.0 );')
        .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( facN, 0.0 ) ).xyz );').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = facGlow; cityOwn = 0.8 * step( 0.86, fract( floor( vFi.y + 0.5 ) * 0.5698403 ) );')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= facAO * ( 1.0 + 0.35 * ( 1.0 - uNight ) * ( 1.0 - abs( facN.y ) ) ); reflectedLight.indirectSpecular *= facAO * facAO;');
    };
    m.name = cut ? 'facade-cut' : 'facade'; return ctx.mat.patch(m);
  };
  return { solid: make(false), cut: make(true), uniforms: u };
}
