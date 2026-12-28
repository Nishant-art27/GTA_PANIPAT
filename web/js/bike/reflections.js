// What chrome, paint and visor reflect. Two small prefiltered surroundings (a Panipat street by day and by night), cross-faded with ctx.night.
import * as THREE from 'three';
const FRAG = `varying vec3 vD; uniform float uN; 
float h1( float n ) { return fract( sin( n * 91.17 ) * 43758.5453 ); } float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
void main() {
	vec3 d = normalize( vD ); float el = asin( clamp( d.y, - 1.0, 1.0 ) ), az = atan( d.x, - d.z ); vec3 sun = normalize( vec3( 0.55, 0.62, 0.52 ) ); vec3 c;
	// sky
	float t = pow( max( d.y, 0.0 ), 0.55 ); vec3 day = mix( vec3( 0.80, 0.80, 0.78 ), vec3( 0.20, 0.33, 0.58 ), t ) * 0.92; float s = max( dot( d, sun ), 0.0 ); day += vec3( 1.0, 0.86, 0.66 ) * ( pow( s, 6.0 ) * 0.35 + pow( s, 60.0 ) * 1.3 );
	float cl = smoothstep( 0.45, 0.8, sin( az * 3.0 + el * 9.0 ) * 0.5 + 0.5 ) * smoothstep( 0.15, 0.5, el ) * ( 1.0 - smoothstep( 0.9, 1.3, el ) ); day += vec3( 0.18 ) * cl;
	vec3 night = mix( vec3( 0.055, 0.042, 0.034 ), vec3( 0.006, 0.008, 0.015 ), t ); c = mix( day, night, uN );
	// two rows of houses left and right of the road (the road runs along the bike)
	float side = abs( d.x ), run = d.z / max( side, 0.05 ), rise = d.y / max( side, 0.05 ); float cell = floor( run * 1.6 + ( d.x > 0.0 ? 40.0 : 0.0 ) ), H = 0.42 + 0.62 * h1( cell ); float wall = smoothstep( 0.0, 0.02, H - rise ) * smoothstep( - 0.17, - 0.15, rise ) * smoothstep( 0.05, 0.16, side );
	vec3 paint = mix( vec3( 0.62, 0.53, 0.42 ), vec3( 0.42, 0.33, 0.27 ), h1( cell + 7.0 ) ); paint = mix( paint, vec3( 0.55, 0.62, 0.62 ), step( 0.72, h1( cell + 3.0 ) ) ); vec2 w = vec2( fract( run * 6.4 ), fract( rise * 5.5 + 0.2 ) ); float win = step( 0.28, w.x ) * step( w.x, 0.72 ) * step( 0.25, w.y ) * step( w.y, 0.75 );
	float lit = d.x * sun.x > 0.0 ? 0.32 : 0.95; vec3 hd = paint * lit * mix( 1.0, 0.25, win ); vec3 hn = paint * 0.05 + win * step( 0.62, h2( vec2( floor( run * 6.4 ), floor( rise * 5.5 + 0.2 ) + cell ) ) ) * vec3( 1.0, 0.72, 0.42 ) * 0.9 + smoothstep( 0.12, 0.0, abs( rise + 0.03 ) ) * vec3( 0.9, 0.75, 0.55 ) * 0.5 * h1( cell + 11.0 ); c = mix( c, mix( hd, hn, uN ), wall );
	// road and ground
	float g = smoothstep( 0.0, - 0.05, d.y ); vec3 road = mix( vec3( 0.30, 0.25, 0.19 ), vec3( 0.115, 0.11, 0.105 ), smoothstep( 1.1, 0.7, abs( d.x ) / max( - d.y, 0.02 ) * 0.35 ) ); road = mix( road * 0.95, road * 0.16, uN ); road *= mix( 1.0, 0.45, smoothstep( - 0.55, - 1.0, d.y ) ); c = mix( c, road, g );
	// lamps overhead at night
	for ( int i = 0; i < 6; i ++ ) { float k = float( i ); vec3 L = normalize( vec3( ( i % 2 == 0 ? 1.0 : - 1.0 ) * 0.62, 0.95, ( k - 2.5 ) * 1.05 ) ); c += uN * pow( max( dot( d, L ), 0.0 ), 900.0 ) * vec3( 1.0, 0.86, 0.64 ) * 26.0; }
	gl_FragColor = vec4( c, 1.0 );
}`;
export function createReflections(ctx, M) {
  const gen = new THREE.PMREMGenerator(ctx.renderer), sc = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uN: { value: 0 } }, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: FRAG }); sc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m));
  const shot = n => { m.uniforms.uN.value = n; return gen.fromScene(sc, 0, 0.1, 50, { size: 256 }).texture; }, day = shot(0), night = shot(1); gen.dispose(); M.u.uEnvN.value = night;
  const R = { day, night, rot: new THREE.Euler() };
  /** use on a material that should mirror the street. The surroundings turn with the bike, so the houses stay left and right */
  R.apply = mat => { mat.envMap = day; mat.envMapIntensity = 1; const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey; mat.envMapRotation = R.rot; mat.onBeforeCompile = (s, r) => { prev.call(mat, s, r); s.uniforms.uEnvN = M.u.uEnvN; s.uniforms.uEnvMix = M.u.uEnvMix; let f = THREE.ShaderChunk.envmap_physical_pars_fragment; f = f.replaceAll(/textureLod\( envMap, ([^;]+?), (ENVMAP_MAX_LOD|roughnessToMip\( roughness \)) \)/g, 'mix( textureLod( envMap, $1, $2 ), textureLod( uEnvN, $1, $2 ), uEnvMix )'); s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', `uniform samplerCube uEnvN; ${s.fragmentShader.includes('uEnvMix') ? '' : 'uniform float uEnvMix;'}\n${f}`); }; mat.customProgramCacheKey = () => 'env' + key.call(mat); return mat; };
  R.update = (heading) => { M.u.uEnvMix.value = ctx.night; R.rot.y = -heading; };
  return R;
}
