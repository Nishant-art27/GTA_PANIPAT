// Constants and GLSL shared by the sky dome, the fog of every material and the post-processing chain.
// The haze is one formula used everywhere, so a far building fades into exactly the sky that is behind it.
import * as THREE from 'three';
export const dirOf = (azDeg, elDeg) => { const a = azDeg * Math.PI / 180, e = elDeg * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
/** Where the sun is in the sky photograph and when the app starts: a mid-February afternoon in Panipat, about half past two. */
export const SUN_AZ = 217, SUN_EL = 37.84;
/** Direction TOWARDS the sun. city/clock.js moves it: keep the object, never a copy of its numbers. */
export const SUN_DIR = dirOf(SUN_AZ, SUN_EL);
/** The nearly full moon stands opposite the sun: it rises when the sun sets. */
export const MOON_DIR = SUN_DIR.clone().negate();
export const v3 = v => `vec3(${v.toArray().map(x => x.toFixed(5)).join(', ')})`;
/** sunlight on a surface that faces the sun at half past two (the sky itself gives about 1.3, 1.5, 1.9 on level ground) */
export const SUN_LIGHT = [6.0, 5.4, 4.5];
// the longer the way through the air, the less light arrives, blue first: gold in the late afternoon, orange at the horizon. AIRWAY = way at 37.84 degrees
const LOSS = [0.11, 0.17, 0.30], AIRWAY = 1 / (Math.sin(SUN_EL * Math.PI / 180) + 0.045 * Math.exp(-9 * Math.sin(SUN_EL * Math.PI / 180)));
export function sunColor(y, out) { const s = Math.max(y, 0), m = 1 / (s + 0.045 * Math.exp(-9 * s)) - AIRWAY; return out.setRGB(...SUN_LIGHT.map((v, i) => v * Math.exp(-LOSS[i] * m)), THREE.LinearSRGBColorSpace); }
export const LUMA = 'vec3(0.2126, 0.7152, 0.0722)';
/** Tunables of the air. density = extinction per metre at ground level (visibility = 3.9 / density). */
export const AIR = { height: 135, dayDensity: 0.00046, nightDensity: 0.00125 };
export const HAZE = /* glsl */`
#ifndef CITY_HAZE
#define CITY_HAZE
#ifdef USE_FOG
	#define CITY_SUN fogColor		// scene.fog.color carries the direction to the sun (sky.js), so every material has it without a uniform of its own
#else
	uniform vec3 uCitySun;
	#define CITY_SUN uCitySun
#endif
#define CITY_MOON ( - CITY_SUN )
// optical depth of the ground haze along a ray: start height y0, slope dy, length d
float cityHazeTau( float y0, float dy, float d, float density ) {
	float k = dy * ${(1 / AIR.height).toFixed(6)}, t = k * d;
	float len = abs( t ) < 2e-3 ? d : ( 1.0 - exp( - t ) ) / k;
	return density * exp( - max( y0, 0.0 ) * ${(1 / AIR.height).toFixed(6)} ) * len;
}
float cityHG( float g2p1, float g2, float num, float c ) { float x = g2p1 - g2 * c; return num / ( x * sqrt( x ) ); }
// the light of the sun and of the blue sky, by the height of the sun. Both are what they always were at half past two
vec3 citySunLight() { float s = max( CITY_SUN.y, 0.0 ); return vec3( 6.0, 5.4, 4.5 ) * exp( vec3( ${LOSS.map(x => (-x).toFixed(3)).join(', ')} ) * ( 1.0 / ( s + 0.045 * exp( - 9.0 * s ) ) - ${AIRWAY.toFixed(5)} ) ); }
float citySkyLight() { return mix( 0.36, 1.0, smoothstep( - 0.02, 0.42, CITY_SUN.y ) ); }
// light scattered towards the eye by thick haze: sunlight with a forward peak + skylight. Dust eats a little blue.
vec3 cityHazeDay( vec3 v ) {
	float c = dot( v, CITY_SUN );
	float ph = cityHG( 1.4225, 1.3, 0.04596, c ) + 0.0022 * c * c;
	return vec3( 0.80, 0.86, 0.94 ) * ( citySunLight() * ph + vec3( 0.385, 0.445, 0.515 ) * citySkyLight() );
}
// the glow of the city itself: strongest low down
vec3 cityHazeNight( vec3 v ) {
	float up = max( v.y, 0.0 );
	return vec3( 0.0480, 0.0360, 0.0265 ) * ( 0.30 + 0.70 * exp( - up * 6.0 ) ) + vec3( 0.0062, 0.0080, 0.0120 ) * ( 1.0 + 1.5 * pow( max( dot( v, CITY_MOON ), 0.0 ), 6.0 ) );
}
// n: 0 day .. 1 night. In between the light falls exponentially (as at dusk) and turns warm for a moment.
vec3 cityDusk( vec3 day, vec3 night, float n, float clear ) {		// clear = 0: under clouds or in fog there is no warm moment, the light only fades
	if ( n <= 0.0 ) return day;
	if ( n >= 1.0 ) return night;
	vec3 c = exp2( mix( log2( max( day, 1e-5 ) ), log2( max( night, 1e-5 ) ), n ) );
	float w = 4.0 * n * ( 1.0 - n ) * clear;
	return c * mix( vec3( 1.0 ), vec3( 1.22, 0.97, 0.86 ), w );
}
vec3 cityDusk( vec3 day, vec3 night, float n ) { return cityDusk( day, night, n, 1.0 ); }
float cityClear( float k ) { return 1.0 - 0.85 * min( k * 3.0, 1.0 ); }
// ---- under clouds (game/weather.js). k = 0 blue sky .. 1 black thundercloud. The light below them, compared with a bright grey day
float cityCloudLight( float k ) { return 1.50 - k * ( 0.25 + 0.85 * k ); }
vec3 cityGrey( float k ) { return vec3( 0.246, 0.262, 0.278 ) * citySkyLight() * cityCloudLight( k ); }		// darker than the light it gives: a camera set for the street would show it white
// f = far end of scene.fog: night 0 .. 1, plus 2 for every 64th of cloud. So the haze needs no uniform of its own
vec3 cityHaze( vec3 v, float f ) {
	float k = floor( f * 0.5 ), n = f - 2.0 * k; vec3 day = n < 1.0 ? cityHazeDay( v ) : vec3( 0.0 ), night = n > 0.0 ? cityHazeNight( v ) : vec3( 0.0 );
	if ( k > 0.0 ) { k *= 0.015625; day = mix( day, cityGrey( k ), min( k * 3.0, 1.0 ) ); night *= 1.0 + 0.45 * k; }
	return cityDusk( day, night, n, cityClear( k ) );
}
#endif
`;
