// GLSL of the weather that more than one shader needs: where water stands, what a flyover keeps dry, and what rain does to a surface (core/materials.js puts WET_SURFACE into every
// lit standard material; game/weather_view.js reads the same functions for the mirror image on the street, so both agree on every puddle).
//   uCityWet = ( wet, pool, rain, light of a lightning ), the first three 0 .. 1. With wet = 0 nothing below is computed.
//   A material that is under a roof everywhere sets the define CITY_DRY.
export const WET_PARS = /* glsl */`
#ifndef CITY_WET_PARS
#define CITY_WET_PARS
uniform vec4 uCityWet;
float wetHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float wetNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( wetHash( i ), wetHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( wetHash( i + vec2( 0.0, 1.0 ) ), wetHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
// share of the rain that something above keeps away. The deck squares of the height field: r = share of the sky a flyover hides, g = its height / 24 m, b = share of roof close above, a = its height / 24 m
float cityShelter( vec3 w ) {
	if ( uCityNearC.w < 0.5 ) return 0.0;
	vec2 q = ( w.xz - uCityNearC.xy ) * uCityNearC.z; bool far = max( abs( q.x ), abs( q.y ) ) > 0.485; if ( far ) { q = ( w.xz - uCityFarC.xy ) * uCityFarC.z; if ( max( abs( q.x ), abs( q.y ) ) > 0.485 ) return 0.0; }
	vec4 d = textureLod( uCityVis, ( q + 0.5 ) * 0.5 + vec2( far ? 0.5 : 0.0, 0.5 ), 0.0 ); if ( max( d.r, d.b ) < 0.4 ) return 0.0;
	return max( smoothstep( 0.48, 0.74, d.r ) * ( 1.0 - smoothstep( d.g * 24.0 - 1.5, d.g * 24.0 - 0.3, w.y ) ), smoothstep( 0.62, 0.95, d.b ) * ( 1.0 - smoothstep( d.a * 24.0 - 1.5, d.a * 24.0 - 0.3, w.y ) ) );
}
// how far a spot lies below the waterline, 0 dry .. 1 in the puddle. Raised roads drain well
float cityPool( vec3 w, float pool ) {
	if ( pool < 0.02 ) return 0.0; float low = mix( 0.80, 0.635, pool ) + 0.10 * smoothstep( 1.5, 4.0, w.y );
	float n = wetNoise( w.xz * 0.23 ) * 0.60 + wetNoise( w.xz * 0.87 + 7.3 ) * 0.27 + wetNoise( w.xz * 3.3 + 1.7 ) * 0.13; return smoothstep( low, low + 0.045, n );
}
// slope of the water where drops fall: rings that grow and fade
vec2 cityRings( vec2 p, float t ) {
	vec2 s = vec2( 0.0 );
	for ( int k = 0; k < 2; k ++ ) { float g = k == 0 ? 2.7 : 4.6; vec2 q = p * g + float( k ) * 17.31, i = floor( q ), f = fract( q ) - 0.5; float h = wetHash( i ), a = fract( t * ( 1.15 + 0.6 * h ) + h * 9.7 ); vec2 o = f - ( vec2( wetHash( i + 3.1 ), wetHash( i + 8.7 ) ) - 0.5 ) * 0.42; float r = length( o ), e = r - a * 0.40; s += o / max( r, 1e-3 ) * sin( e * 55.0 ) * exp( - e * e * 300.0 ) * ( 1.0 - a ) * ( 1.0 - a ); }
	return s;
}
#endif
`;
/** goes in front of lights_physical_fragment: colour, roughness and normal of the surface are known, no light has been added yet */
export const WET_SURFACE = /* glsl */`
#if defined( USE_CITY ) && ! defined( CITY_DRY )
	if ( uCityWet.x > 0.0 ) {
		vec3 wetG = cross( dFdx( vCityRay ), dFdy( vCityRay ) ); bool wetFlat = abs( wetG.y ) > 0.94 * length( wetG );	// level as it is built, whatever its normal says: leaves and bark have normals of their own
		vec3 wetW = vCityWorld, wetN = inverseTransformDirection( normal, viewMatrix ); float wetUp = smoothstep( 0.35, 0.88, wetN.y ), wetS = uCityWet.x * ( 1.0 - cityShelter( wetW ) ) * mix( 0.30, 1.0, wetUp );
		if ( uCityWet.w > 0.0 ) totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.80, 0.90, 1.08 ) * uCityWet.w * ( 0.42 + 0.58 * max( wetN.y, 0.0 ) + 0.35 * max( dot( wetN, normalize( vec3( 0.5, 0.35, - 0.6 ) ) ), 0.0 ) ) * ( 1.0 - 0.75 * cityShelter( wetW ) );	// a lightning: one more light for a tenth of a second, without a light of three.js
		if ( wetS > 0.004 ) {
			float wetP = smoothstep( 0.42, 0.80, roughnessFactor ) * ( 1.0 - metalnessFactor );		// what drinks water gets darker: asphalt, plaster, earth. Paint of a car, glass and steel do not
			diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.60, 0.615, 0.635 ), wetS * wetP );
			roughnessFactor = mix( roughnessFactor, max( roughnessFactor * 0.40, 0.045 ), wetS * wetUp * ( wetFlat ? 1.0 : smoothstep( 0.0, 0.5, dot( normal, normalize( vViewPosition ) ) ) ) );	// a leaf that is turned away from the eye would mirror the whole sky and look like snow
			if ( wetFlat && wetN.y > 0.90 ) {	// the hollows of level ground
				float wetQ = cityPool( wetW, uCityWet.y ) * wetS, wetD = length( vCityRay );
				if ( wetQ > 0.0 ) {
					diffuseColor.rgb *= mix( 1.0, 0.62, wetQ ); roughnessFactor = mix( roughnessFactor, 0.05, wetQ ); vec3 wetM = vec3( 0.0, 1.0, 0.0 );
					if ( uCityWet.z > 0.02 && wetD < 34.0 ) { vec2 wetR = cityRings( wetW.xz, uTime ) * uCityWet.z * 0.16 * ( 1.0 - smoothstep( 14.0, 34.0, wetD ) ); wetM.xz += wetR; }
					normal = normalize( mix( normal, ( viewMatrix * vec4( normalize( wetM ), 0.0 ) ).xyz, wetQ ) );
				}
			}
		}
	}
#endif
`;
