// ================================================================ LIGHTING GUIDE ================================================================
// The picture is linear HDR with a filmic tone curve (ACES) at the end. In the sun a white wall is about 1.3, dry concrete 0.6, asphalt 0.15.
// At night everything is exposed 1.8 x and faint light is lifted further (adapted eyes), so 0.02 is still visible and 1.0 is already bright.
//  * ctx.mat.patch(material) on EVERY material you create (after your own onBeforeCompile). Lit ones get: lamp light at night, less sky light in narrow
//    streets, sun shadows. MeshStandardMaterial, MeshLambertMaterial and MeshPhongMaterial all work, also instanced, batched and skinned.
//  * ALBEDO (color / map, sRGB hex): asphalt #4b4a49, old concrete #8f8a82, dusty ground #a08a69, white paint #dcd8ce, brick #96563d, leaves #4f6030.
//    Nothing above #e8e6e0 and nothing below #1c1c1c: the real world has no pure white or black and both look like plastic.
//  * ROUGHNESS: asphalt / plaster 0.9-1, painted metal 0.4-0.6, car paint 0.25-0.4, glass 0.05-0.15. metalness 0 unless it is bare metal.
//  * EMISSIVE, only at night (multiply by uNight / ctx.night): lit window 0.25-0.9 (curtained low, tube light high), shop interior 0.8-1.8, back-lit sign
//    1.2-2.5, LED letters 3-6, tail light 4, brake light 10, indicator 8, headlight glass 25, lamp head 20-40. From about 1.5 on it blooms.
//    Daytime: tail / brake / headlights the same numbers x 1.5, signs 0. Emissive never lights the surroundings: add a light to ctx.lightmap for that.
//  * ctx.lightmap.set(key, [x,y,z, r,g,b, radius]*) / clear(key): light pools at night. Linear rgb; 1.0 = right under a normal street lamp of 7-9 m,
//    radius 15-22 m (a tenth is left there, nothing at 1.3 x radius). LED street lamp [1.0,0.93,0.80], sodium [1.0,0.55,0.20]; shop front 0.5-1.0, y = 2.6 m, 1.5 m in front of the wall, radius 6-9;
//    glowing sign 0.2-0.4 in its colour, radius 4-6. y = height of the light above datum: a lamp on a flyover deck lights the deck, not the street below.
//    Houses block it, decks do not. Thousands are fine (constant cost per pixel); call set() per tile, not per frame.
//  * Glow sprites and other additive things: ctx.mat.glow(material), then haze only dims them and never draws the square of the sprite.
//  * No THREE lights of your own. Two exist: ctx.sun (shadows) and the headlight of the bike.
//  * Normals must be true: a face seen from below needs a normal that points down (DoubleSide does that), or the lamps above will light it. Close to
//    houses and under flyovers the sky light is reduced for you: do not bake it in a second time. Contact shadows come from the post chain as well.
//  * Depth is reversed (near = 1, far = 0): polygonOffset works as usual, but gl_Position.z tricks need #ifdef USE_REVERSED_DEPTH_BUFFER and other sign.
//  * Alpha: prefer alphaTest or alphaToCoverage (the picture is 4x multisampled) to transparent.
//  * Rain (game/weather.js): every lit standard material that looks up gets darker and smoother by itself, uCityWet = wet, pool, rain. A material that is always under a roof: defines CITY_DRY.
//  * Power cuts (city/power.js) put out everything emissive and all light of the lamps in a circle by themselves. What has its own power (vehicles, temples): defines CITY_OWN_POWER, or cityOwn = 1.0 in the fragment.
//  * In your own GLSL after patch(): vec3 vCityWorld = world position of the fragment, float uNight = 0 day .. 1 night, float uTime = seconds.
// ================================================================================================================================================
// How it works: three's shader chunks are patched once, before anything compiles. So every material gets the same haze, and the ones marked USE_CITY
// also get city light, sky occlusion and the shadow cascades, whatever else has been done to them.
import * as THREE from 'three';
import { HAZE, LUMA } from '../sky/sky_glsl.js';
import { CityLight, CITY_PARS } from '../sky/sky_citylight.js';
import { CityHeight, SKYVIS_PARS } from '../sky/sky_cityheight.js';
import { WET_PARS, WET_SURFACE } from '../game/weather_glsl.js';
const C = THREE.ShaderChunk;
const swap = (chunk, from, to) => { if (C[chunk].includes(from)) C[chunk] = C[chunk].replace(from, () => to); else console.warn('material kit: three has changed, not found in', chunk, ':', from.slice(0, 60)); };
const RAY = `
	#ifndef CITY_RAY
		#define CITY_RAY
		varying vec3 vCityRay;		// from the camera to this point, world axes
	#endif`;
function patchChunks() {
  C.common += `
#ifdef USE_CITY
	${RAY}
	#define vCityWorld ( cameraPosition + vCityRay )
	uniform vec4 uCityCut;		// a power cut: centre x, z, radius, how much
	float cityOwn = 0.0;		// a material sets it to 1 where somebody has an inverter
	float cityPower( vec2 p ) { return uCityCut.w < 0.001 ? 1.0 : 1.0 - uCityCut.w * ( 1.0 - smoothstep( uCityCut.z - 14.0, uCityCut.z, distance( p, uCityCut.xy ) ) ); }
#endif
`;
  C.project_vertex += `
#ifdef USE_CITY
	vCityRay = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif
`;
  // ---- haze: scene.fog is a THREE.Fog whose near = density at ground level, far = 0 day .. 1 night, colour = direction to the sun (CITY_SUN)
  C.fog_pars_vertex = `
#ifdef USE_FOG
	${RAY}
#endif
`;
  C.fog_vertex = `
#ifdef USE_FOG
	vCityRay = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif
`;
  C.fog_pars_fragment = `
#ifdef USE_FOG
	uniform vec3 fogColor;
	uniform float fogNear;
	uniform float fogFar;
	${RAY}
	#define vFogDepth length( vCityRay )
	${HAZE}
#endif
`;
  C.fog_fragment = `
#ifdef USE_FOG
	float cityFogD = length( vCityRay ); vec3 cityFogV = vCityRay / max( cityFogD, 1e-4 );
	float cityFogT = exp( - cityHazeTau( cameraPosition.y, cityFogV.y, cityFogD, fogNear ) );
	gl_FragColor.rgb *= cityFogT;
	#ifndef CITY_GLOW
		#ifdef CITY_AO
			cityAO *= dot( gl_FragColor.rgb, ${LUMA} );
		#endif
		gl_FragColor.rgb += cityHaze( cityFogV, fogFar ) * ( 1.0 - cityFogT );
		#ifdef CITY_AO
			cityAO /= max( dot( gl_FragColor.rgb, ${LUMA} ), 1e-5 );
		#endif
	#endif
#endif
#ifdef CITY_AO
	gl_FragColor.a = 1.0 - clamp( cityAO, 0.0, 1.0 );		// tells the post chain which part of the light ambient occlusion may darken
#endif
`;
  C.opaque_fragment += `
#if defined( CITY_AO_OUT ) && defined( OPAQUE )
	#define CITY_AO
	#ifdef CITY_LIT
		float cityAO = dot( reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, ${LUMA} ) / max( dot( outgoingLight, ${LUMA} ), 1e-5 );
	#else
		float cityAO = 0.0;
	#endif
#endif
`;
  // ---- lights
  C.lights_pars_begin += `
#ifdef USE_CITY
	uniform vec4 uCityRoom[ 2 ];	// the room one stands in: [ left corner at the street x, z, direction to the street x, z ], [ width, depth, floor, light ]. Light 0: not in a room (game/room_view.js)
	${CITY_PARS}
	${SKYVIS_PARS}
	${WET_PARS}
#endif
`;
  swap('lights_pars_begin', 'light.color = sunLight.color;\n\t\tlight.direction = sunLight.direction;\n\t\tlight.visible = true;', 'light.color = sunLight.color;\n\t\tlight.direction = sunLight.direction;\n\t\tlight.visible = sunLight.color.r > 1e-4;');
  C.lights_physical_fragment = WET_SURFACE + C.lights_physical_fragment; // rain: darker, smoother, puddles (game/weather_glsl.js)
  // specular antialiasing: where the normal turns a lot from pixel to pixel (edges, railings, relief) the highlight gets wider instead of sparkling (Tokuyoshi & Kaplanyan 2019)
  C.lights_physical_fragment += `
#ifdef USE_CITY
	{ vec3 nx = dFdx( normal ), ny = dFdy( normal ); float a = pow4( material.roughness ) + min( 0.5 * ( dot( nx, nx ) + dot( ny, ny ) ), 0.20 ); material.roughness = min( sqrt( sqrt( a ) ), 1.0 ); }
#endif
`;
  C.lights_fragment_begin = C.lights_fragment_begin.replaceAll('RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,');
  C.lights_fragment_end = `
#ifdef USE_CITY
	vec3 cityN = inverseTransformDirection( geometryNormal, viewMatrix );
	#if defined( RE_IndirectDiffuse )
		float cityOpen = citySkyShare( vCityWorld, cityN );
		irradiance *= mix( vec3( 0.40, 0.36, 0.31 ), vec3( 1.0 ), cityOpen );		// what is not sky is a house wall that is dimmer and warmer
		if ( uCityRoom[ 1 ].w > 0.0 ) {		// people in a room: the light of its lamps, more from above
			vec2 cityR = vCityWorld.xz - uCityRoom[ 0 ].xy, cityQ = vec2( cityR.x * uCityRoom[ 0 ].w - cityR.y * uCityRoom[ 0 ].z, - dot( cityR, uCityRoom[ 0 ].zw ) );
			if ( min( cityQ.x, cityQ.y ) > 0.0 && cityQ.x < uCityRoom[ 1 ].x && cityQ.y < uCityRoom[ 1 ].y && abs( vCityWorld.y - uCityRoom[ 1 ].z - 1.5 ) < 2.0 ) irradiance += vec3( 1.0, 0.95, 0.87 ) * uCityRoom[ 1 ].w * ( 0.66 + 0.34 * cityN.y );
		}
	#endif
	#if defined( RE_IndirectSpecular )
		float cityUp = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ).y;
		radiance *= mix( 0.35, 1.0, clamp( cityOpen * 1.5 - 0.5 + cityUp, 0.0, 1.0 ) );
	#endif
#endif
${C.lights_fragment_end}
#ifdef USE_CITY
	#define CITY_LIT
	#if defined( RE_IndirectDiffuse )
	if ( uCityNear.w > 0.002 ) {
		vec3 cityL, cityE = cityLight( vCityWorld, cityN, cityL ) * cityPower( vCityWorld.xz );
		#ifdef STANDARD
			reflectedLight.indirectDiffuse += cityE * BRDF_Lambert( material.diffuseContribution );
			float cityLL = dot( cityL, cityL );
			if ( cityLL > 1e-9 ) {	// highlight of the lamp. Bounded: at the rim of a shape the normal is only a guess and the exact formula explodes there
				vec3 l = normalize( ( viewMatrix * vec4( cityL, 0.0 ) ).xyz ), h = normalize( l + geometryViewDir ); float al = max( material.roughness * material.roughness, 0.03 ), nv = saturate( dot( geometryNormal, geometryViewDir ) ), nl = saturate( dot( geometryNormal, l ) );
				float D = D_GGX( al, saturate( dot( geometryNormal, h ) ) ), V = 0.25 / ( 0.12 + nv * nl );
				reflectedLight.directSpecular += cityE * F_Schlick( material.specularColorBlended, material.specularF90, saturate( dot( geometryViewDir, h ) ) ) * min( D * V, 5.0 ) * smoothstep( 0.0, 0.22, nv );
			}
		#else
			reflectedLight.indirectDiffuse += cityE * BRDF_Lambert( material.diffuseColor );
		#endif
	}
	#endif
	#ifndef CITY_OWN_POWER
		totalEmissiveRadiance *= mix( cityPower( vCityWorld.xz ), 1.0, cityOwn );
	#endif
#endif
`;
  // ---- sun shadows: three cascades side by side in one map. sunShadowCascade = ( metres per texel, depth bias, -, - )
  swap('shadowmap_pars_fragment', '#define SUN_LIGHT_CASCADES 2', '#define SUN_LIGHT_CASCADES 3');
  const s = C.shadowmap_pars_fragment, a = s.indexOf('float getSunShadow('), b = s.indexOf('#endif\n\t#if NUM_POINT_LIGHT_SHADOWS > 0', a);
  if (a < 0 || b < 0) console.warn('material kit: getSunShadow not found'); else C.shadowmap_pars_fragment = s.slice(0, a) + SUN_SHADOW + s.slice(b);
}
const SUN_SHADOW = /* glsl */`
		#if defined( SHADOWMAP_TYPE_PCF )
		#define CITY_TAP( ox, oy ) texture( map, vec3( base + vec2( ox, oy ) * px, z ) )
		// wide tent filter out of few bilinear comparisons (Castano, "Shadow mapping summary")
		float citySoft( sampler2DShadow map, vec2 uv, float z, vec2 size, float wide ) {
			vec2 px = 1.0 / size, t = uv * size, base = floor( t + 0.5 ); float s = t.x + 0.5 - base.x, q = t.y + 0.5 - base.y; base = ( base - 0.5 ) * px;
			if ( wide < 0.5 ) {
				float u0 = 3.0 - 2.0 * s, u1 = 1.0 + 2.0 * s, v0 = 3.0 - 2.0 * q, v1 = 1.0 + 2.0 * q;
				float a0 = ( 2.0 - s ) / u0 - 1.0, a1 = s / u1 + 1.0, b0 = ( 2.0 - q ) / v0 - 1.0, b1 = q / v1 + 1.0;
				return ( u0 * v0 * CITY_TAP( a0, b0 ) + u1 * v0 * CITY_TAP( a1, b0 ) + u0 * v1 * CITY_TAP( a0, b1 ) + u1 * v1 * CITY_TAP( a1, b1 ) ) / 16.0;
			}
			float u0 = 4.0 - 3.0 * s, u2 = 1.0 + 3.0 * s, v0 = 4.0 - 3.0 * q, v2 = 1.0 + 3.0 * q;
			float a0 = ( 3.0 - 2.0 * s ) / u0 - 2.0, a1 = ( 3.0 + s ) / 7.0, a2 = s / u2 + 2.0, b0 = ( 3.0 - 2.0 * q ) / v0 - 2.0, b1 = ( 3.0 + q ) / 7.0, b2 = q / v2 + 2.0;
			return ( u0 * v0 * CITY_TAP( a0, b0 ) + 7.0 * v0 * CITY_TAP( a1, b0 ) + u2 * v0 * CITY_TAP( a2, b0 )
				+ u0 * 7.0 * CITY_TAP( a0, b1 ) + 49.0 * CITY_TAP( a1, b1 ) + u2 * 7.0 * CITY_TAP( a2, b1 )
				+ u0 * v2 * CITY_TAP( a0, b2 ) + 7.0 * v2 * CITY_TAP( a1, b2 ) + u2 * v2 * CITY_TAP( a2, b2 ) ) / 144.0;
		}
		float getSunShadow( sampler2DShadow shadowMap, SunLightShadow sunLightShadow, int shadowIndex ) {
			float left = 1.0, sum = 0.0;
			vec3 n = normalize( vSunShadowWorldNormal );
			for ( int i = 0; i < SUN_LIGHT_CASCADES; i ++ ) {
				vec4 cas = sunShadowCascade[ shadowIndex * SUN_LIGHT_CASCADES + i ];
				vec3 c = ( sunShadowMatrix[ shadowIndex * SUN_LIGHT_CASCADES + i ] * vec4( vSunShadowWorldPosition.xyz + n * cas.x * 2.0, 1.0 ) ).xyz;
				vec2 q = abs( vec2( c.x * float( SUN_LIGHT_CASCADES ) - float( i ), c.y ) - 0.5 );
				float edge = max( q.x, q.y ), w = left * ( 1.0 - smoothstep( i == SUN_LIGHT_CASCADES - 1 ? 0.40 : 0.455, 0.492, edge ) );
				if ( w > 0.0 ) {
					#ifdef USE_REVERSED_DEPTH_BUFFER
						float z = min( c.z + cas.y, 1.0 );
					#else
						float z = max( c.z - cas.y, 0.0 );
					#endif
					sum += w * citySoft( shadowMap, c.xy, z, sunLightShadow.shadowMapSize, i < 2 ? 1.0 : 0.0 ); left -= w;
				}
				if ( left <= 0.003 ) break;
			}
			return mix( 1.0, sum + left, sunLightShadow.shadowIntensity );
		}
		#else
		float getSunShadow( sampler2D shadowMap, SunLightShadow sunLightShadow, int shadowIndex ) { return 1.0; }
		#endif
	`;
// uNight and uTime are declared here once, however the material's own code declares them (or not)
const declare = (src, name) => `uniform float ${name};\n` + src.replace(/\buniform\s+((?:highp|mediump|lowp)\s+)?float\s+([^;]+);/g, (all, prec, list) => {
  const L = list.split(',').map(s => s.trim()); if (!L.includes(name)) return all; const rest = L.filter(s => s !== name); return rest.length ? `uniform ${prec || ''}float ${rest.join(', ')};` : '';
});
export function createMaterialKit(ctx) {
  patchChunks();
  const light = new CityLight(ctx), height = new CityHeight(ctx), done = new WeakSet(), none = THREE.Material.prototype.onBeforeCompile;
  const kit = { version: 1, glsl: CITY_PARS, light, height, uniforms: { ...light.uniforms, ...height.uniforms, uCityWet: { value: new THREE.Vector4() }, uCityRoom: { value: [new THREE.Vector4(), new THREE.Vector4()] } } };
  ctx.lightmap = { set: (key, lights) => light.set(key, lights), clear: key => light.clear(key) };
  kit.patch = mat => {
    if (!mat || done.has(mat)) return mat; done.add(mat);
    const prev = mat.onBeforeCompile, src = prev === none ? '' : prev.toString(), key = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
    mat.defines = { ...mat.defines, USE_CITY: '' }; if (mat.blending === THREE.AdditiveBlending) mat.defines.CITY_GLOW = '';
    mat.onBeforeCompile = function (s, r) {
      prev.call(this, s, r); Object.assign(s.uniforms, ctx.uniforms, kit.uniforms);
      s.fragmentShader = declare(declare(s.fragmentShader, 'uNight'), 'uTime');
    };
    mat.customProgramCacheKey = function () { return `city${kit.version}|${key ? key.call(this) : ''}|${src}`; };
    return mat;
  };
  /** for additive sprites, halos, beams: haze dims them but adds nothing of its own */
  kit.glow = mat => { if (mat) { mat.defines = { ...mat.defines, CITY_GLOW: '' }; mat.needsUpdate = true; } return mat; };
  /** called by the post chain: from now on alpha of opaque materials carries (1 - share of ambient light) */
  kit.enableAO = () => { if (!C.common.includes('CITY_AO_OUT')) C.common = '#define CITY_AO_OUT\n' + C.common; };
  return kit;
}
