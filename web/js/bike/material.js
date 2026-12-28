// One physically based material for the whole bike and the rider. What each spot is made of (colour, roughness, metal, clear coat, fine structure, lamp)
// is stored in the vertices, so a complete part is a single draw call.
import * as THREE from 'three';
export const LAMPS = { head: 1, tail: 2, brake: 3, left: 4, right: 5, dial: 6, neutral: 7, pilot: 8, high: 9 };
const glow = [[0, 0, 0], [1.0, 0.93, 0.80], [1.0, 0.035, 0.02], [1.0, 0.04, 0.02], [1.0, 0.36, 0.02], [1.0, 0.36, 0.02], [0.55, 0.9, 0.75], [0.1, 1.0, 0.25], [1.0, 0.82, 0.55], [0.12, 0.35, 1.0]];
export function createBikeMaterial(ctx, detail, scale, atlas) {
  const tex = new THREE.DataArrayTexture(detail.data, detail.size, detail.size, detail.layers); tex.format = THREE.RGBAFormat; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  const u = { uDetail: { value: tex }, uAtlas: { value: atlas }, uPaint: { value: new THREE.Color(0x640d16) }, uStripe: { value: new THREE.Color(0xd9a441) }, uLamp: { value: new Float32Array(10) }, uSeated: { value: 1 }, uChain: { value: 0 }, uDust: { value: 0 },
    uEnvN: { value: null }, uEnvMix: { value: 0 } };
  const make = (extra = {}, skinned = false) => {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.035, ...extra });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aC, aM, aX; varying vec4 vKC, vKM; varying vec3 vKP, vKN; varying vec2 vKU; flat varying vec4 vKX;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vKC = aC; vKM = aM; vKX = aX; vKP = position; vKN = normal; vKU = uv;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vKC, vKM; varying vec3 vKP, vKN; varying vec2 vKU; flat varying vec4 vKX;
uniform mediump sampler2DArray uDetail; uniform sampler2D uAtlas; uniform vec3 uPaint, uStripe; uniform float uLamp[ 10 ]; uniform float uSeated, uChain, uEnvMix, uDust;
vec4 kDet = vec4( 0.5, 0.5, 0.5, 1.0 ); vec2 kUV = vec2( 0.0 ); float kStr = 0.0;
const vec3 K_GLOW[ 10 ] = vec3[ 10 ]( ${glow.map(g => `vec3( ${g.map(v => v.toFixed(3)).join(', ')} )`).join(', ')} );
const vec2 K_SCALE[ ${scale.length} ] = vec2[ ${scale.length} ]( ${scale.map(q => `vec2( ${q[0].toFixed(4)}, ${q[1].toFixed(4)} )`).join(', ')} );
vec3 kLin( vec3 c ) { return c * ( c * ( c * 0.305306011 + 0.682171111 ) + 0.012522878 ); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{
	int layer = int( vKX.x + 0.5 ), pt = int( vKX.z + 0.5 ); vec3 base = kLin( vKC.rgb ); kStr = vKX.w / 200.0;
	if ( pt == 1 ) base = uPaint; else if ( pt == 2 ) base = uStripe; else if ( pt == 3 ) base = texture2D( uAtlas, vKU ).rgb;
	if ( layer > 0 ) {
		bool obj = layer == 1 || layer == 2 || layer == 3 || layer == 7 || layer == 8; vec3 an = abs( vKN );
		kUV = obj ? ( an.x > an.y && an.x > an.z ? vKP.zy : an.y > an.z ? vKP.xz : vKP.xy ) : vKU; if ( layer == 9 ) kUV.y += uChain; kUV *= K_SCALE[ layer ];
		vec2 gx = dFdx( obj ? vKP.xy + vKP.yz : vKU ) , gy = dFdy( obj ? vKP.xy + vKP.yz : vKU );
		kDet = textureGrad( uDetail, vec3( kUV, float( layer ) ), gx * K_SCALE[ layer ], gy * K_SCALE[ layer ] ); base *= mix( 1.0, kDet.a, min( kStr, 1.0 ) );
	}
	float up = clamp( vKN.y * 0.6 + 0.4, 0.0, 1.0 ); base = mix( base, vec3( 0.30, 0.25, 0.18 ), uDust * up * ( 1.0 - vKM.y * 0.6 ) );
	diffuseColor.rgb = base;
}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vKM.r + ( kDet.b - 0.5 ) * kStr + uDust * 0.25, 0.02, 1.0 );')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vKM.g;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if ( kStr > 0.0 ) {
	vec3 dpx = dFdx( - vViewPosition ), dpy = dFdy( - vViewPosition ); vec2 dux = dFdx( kUV ), duy = dFdy( kUV ); if ( dot( abs( dux ), vec2( 1.0 ) ) + dot( abs( duy ), vec2( 1.0 ) ) < 0.7 ) {
	vec3 r1 = cross( dpy, normal ), r2 = cross( normal, dpx ); vec3 T = r1 * dux.x + r2 * duy.x, B = r1 * dux.y + r2 * duy.y; float k = max( dot( T, T ), dot( B, B ) );
	if ( k > 0.0 ) { k = inversesqrt( k ); vec2 h = ( kDet.xy * 2.0 - 1.0 ) * kStr * 2.0; float fade = 1.0 - smoothstep( 0.12, 0.5, max( length( dux ), length( duy ) ) ); normal = normalize( normal + ( T * h.x + B * h.y ) * k * fade ); } }
}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ int lamp = int( vKX.y + 0.5 ); if ( lamp > 0 ) totalEmissiveRadiance += K_GLOW[ lamp ] * uLamp[ lamp ] * ( lamp == 6 ? diffuseColor.rgb : vec3( 1.0 ) ); }`)
        .replace('#include <lights_physical_fragment>', `{	// no sparkle: where the normal turns a lot inside one pixel the surface counts as rougher
	vec3 kdx = dFdx( normal ), kdy = dFdy( normal ); roughnessFactor = sqrt( min( roughnessFactor * roughnessFactor + min( 0.9 * ( dot( kdx, kdx ) + dot( kdy, kdy ) ), 0.45 ), 1.0 ) ); }
#include <lights_physical_fragment>
material.clearcoat = vKM.b;
{ vec3 kdx = dFdx( nonPerturbedNormal ), kdy = dFdy( nonPerturbedNormal ); material.clearcoatRoughness = sqrt( min( material.clearcoatRoughness * material.clearcoatRoughness + min( 0.9 * ( dot( kdx, kdx ) + dot( kdy, kdy ) ), 0.45 ), 1.0 ) ); }`)
        .replace('#include <aomap_fragment>', `
{	// baked occlusion
	float ao = mix( vKC.a, vKM.a, uSeated ); if ( int( vKX.z + 0.5 ) == 3 ) ao = max( ao, 0.8 ); reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion( ao, material.diffuseContribution );
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect *= computeSpecularOcclusion( saturate( dot( geometryClearcoatNormal, geometryViewDir ) ), ao, material.clearcoatRoughness );
	#endif
	reflectedLight.indirectSpecular *= computeMultiBounceOcclusion( computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), ao, material.roughness ), material.specularColorBlended );
}`);
    };
    m.customProgramCacheKey = () => 'bike' + (skinned ? 's' : ''); m.defines = { ...m.defines, CITY_OWN_POWER: '' };
    return ctx.mat.patch(m);
  };
  return { u, make, set paint(c) { u.uPaint.value.set(c); } };
}
