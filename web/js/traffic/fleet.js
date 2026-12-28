// Draws everything that moves on the street with one multi-draw call per pass: vehicles, people, animals, parked things. All models and levels of detail share one vertex
// list (assets/traffic/models.pack); position and state of every instance live in two small textures; wheels, steering, springs and limbs move in the vertex shader.
import * as THREE from 'three'; import { LIMBS } from './limbs.js'; import { Held } from './held.js'; import { COLOURS, LOOKS, LOOKC, LOOKN } from './looks.js';
const { min, max, abs, hypot, sin, cos } = Math, _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere(), _v = new THREE.Vector3();
export const LOD = { near: 38, mid: 115, shadow: 72 };
class Batch extends THREE.BatchedMesh {
  constructor(cap, material, fleet) { super(cap, 3, 3, material); this.fleet = fleet; this.frustumCulled = false; this.perObjectFrustumCulled = false; this.sortObjects = false; this.raycast = () => {}; }
  onBeforeRender(r, scene, camera) { this.fleet.list(this, camera, false); }
  onBeforeShadow(r, o, camera, shadowCamera) { this.fleet.list(this, shadowCamera, true); }
}
const RIG = /* glsl */`
attribute vec4 aCol, aMat, aRig; attribute vec2 aUv; attribute float aPi; uniform highp sampler2D uInst, uPiv;
#define FPOS ( position * 0.0005 )
vec3 unoct( vec2 e ) { vec3 v = vec3( e, 1.0 - abs( e.x ) - abs( e.y ) ); if ( v.z < 0.0 ) v.xy = ( 1.0 - abs( v.yx ) ) * vec2( v.x >= 0.0 ? 1.0 : - 1.0, v.y >= 0.0 ? 1.0 : - 1.0 ); return normalize( v ); }
varying vec4 vCol, vMat, vLight; varying vec3 vTint, vLoc; varying vec2 vAUv; varying vec2 vMisc; varying vec4 vWheel;
vec4 instData( int k ) { int i = int( getIndirectIndex( gl_DrawID ) + 0.5 ); return texelFetch( uInst, ivec2( ( i % 64 ) * 4 + k, i / 64 ), 0 ); }
#define STEER( a ) ( ( a ) - 8.0 * floor( ( ( a ) + 4.0 ) / 8.0 ) )
void turn( inout vec2 v, float a ) { float s = sin( a ), c = cos( a ); v = vec2( c * v.x - s * v.y, s * v.x + c * v.y ); }
vec3 unpackRGB( float f ) { vec3 c = vec3( floor( f / 65536.0 ), floor( mod( f, 65536.0 ) / 256.0 ), mod( f, 256.0 ) ) / 255.0; return pow( c, vec3( 2.2 ) ); }
vec3 coatOf( vec3 a, vec3 b, vec3 p, float s ) { p.x = abs( p.x ) * ( s > 0.5 ? 1.0 : 0.6 ) + 0.4 * p.x * s; float n = sin( p.z * 4.7 + s * 41.0 + 1.3 * sin( p.y * 5.0 + s * 17.0 ) ) + sin( p.y * 6.1 - s * 29.0 + p.z * 2.2 ) * 0.8 + sin( p.x * 7.0 + p.z * 3.1 + s * 71.0 ) * 0.6; return mix( a, b, smoothstep( - 0.10, 0.10, n - 0.35 + 0.7 * fract( s * 7.7 ) ) ); } // cattle: big patches
vec3 dogOf( vec3 a, vec3 b, vec3 p, float s, bool lies ) { float t = fract( s * 5.3 ), n = sin( p.z * 13.0 + s * 41.0 + 1.5 * sin( p.y * 14.0 + s * 17.0 ) ) + 0.8 * sin( p.y * 17.0 - s * 29.0 + p.z * 6.0 ) + 0.6 * sin( p.x * 19.0 + s * 71.0 ), w = t > 0.62 ? smoothstep( - 0.12, 0.12, n - 0.25 ) : 0.0, h = 0.09 + 0.13 * fract( s * 11.7 ); if ( ! lies ) { w = max( w, smoothstep( h + 0.02, h - 0.02, p.y + 0.012 * sin( p.z * 70.0 + s * 9.0 ) ) ); w = max( w, step( 0.25, t ) * smoothstep( - 0.17, - 0.22, p.z ) * smoothstep( 0.47, 0.42, p.y ) ); w = max( w, step( 0.3, fract( s * 3.1 ) ) * smoothstep( - 0.455, - 0.495, p.z ) * step( 0.46, p.y ) ); w = max( w, smoothstep( 0.63, 0.65, p.y ) * step( 0.30, p.z ) ); } return mix( a, b, w ); } // street dogs: white socks, chest, muzzle, tip of the tail, a third has patches
//PEOPLE
//CLOTH
void fleet( inout vec3 P, inout vec3 N ) {
	vec4 A = instData( 0 ), C = instData( 2 ), piv = texelFetch( uPiv, ivec2( int( aPi + 0.5 ) % 64, int( aPi + 0.5 ) / 64 ), 0 ); int k = int( aRig.x * 255.0 + 0.5 );
	if ( k == 1 || k == 2 ) { float a = - A.x / max( piv.x, 0.05 ); P.yz -= piv.xy; turn( P.yz, a ); P.yz += piv.xy; turn( N.yz, a ); }
	if ( k == 2 || k == 3 ) { vec2 q = P.xz - piv.zw; float st = STEER( A.y ); turn( q, st ); P.xz = q + piv.zw; turn( N.xz, st ); }
	if ( k == 0 || k == 3 && C.w < 0.5 ) { P.y -= 0.35; turn( P.yz, - C.x ); turn( P.xy, - C.y ); P.y += 0.35 + C.z; turn( N.yz, - C.x ); turn( N.xy, - C.y ); }
	if ( k >= 10 ) limbs( P, N, k, A, C, piv, instData( 3 ), instData( 1 ).z );
	if ( C.w > 15.5 && ( k == 1 || k == 2 ) ) P = vec3( 0.0 ); // only the door: no wheels
}
`;
const VMAIN = /* glsl */`
	{ vec4 A = instData( 0 ), B = instData( 1 ); vCol = vec4( pow( aCol.rgb, vec3( 2.2 ) ), aCol.a ); float kind = aMat.w * 255.0, zone = aMat.z * 255.0; vMat = vec4( aMat.x, aMat.y, zone, kind ); vLoc = FPOS; vAUv = aUv; vMisc = vec2( B.w, B.z ); { int wk = int( aRig.x * 255.0 + 0.5 ); vWheel = vec4( 0.0 ); if ( wk == 1 || wk == 2 ) { vec4 pv = texelFetch( uPiv, ivec2( int( aPi + 0.5 ) % 64, int( aPi + 0.5 ) / 64 ), 0 ); vWheel = vec4( FPOS.yz - pv.xy, floor( ( A.y + 4.0 ) / 8.0 ) / 8.0, 1.0 ); } else if ( wk >= 10 && wk <= 19 ) { float cw = instData( 2 ).w; vWheel = vec4( floor( cw ) - 1.0, A.z, floor( instData( 3 ).z * 0.5 + 0.001 ) /* what his mouth and brows do: city/chehra.js */, cw > 0.5 && cw < 7.5 ? 0.25 : 0.0 ); } else { float dw = instData( 2 ).w; if ( dw > 7.5 ) vWheel.w = dw > 15.5 ? - 2.0 : - 1.0; if ( B.y == 65793.0 ) vWheel.z = - 1.0; /* second colour 0x010101: washed and polished */ } } // where on the wheel, how blurred, is a wheel
		vTint = zone < 0.5 ? vec3( 1.0 ) : zone < 1.5 ? unpackRGB( B.x ) : zone < 2.5 ? unpackRGB( B.y ) : zone > 13.5 ? dogOf( unpackRGB( B.x ), unpackRGB( B.y ), FPOS, B.z, zone > 14.5 ) : zone > 12.5 ? coatOf( unpackRGB( B.x ), unpackRGB( B.y ), FPOS, B.z ) : zone < 3.5 ? ( fract( B.z * 7.3 ) < 0.45 ? mix( vec3( 0.235, 0.112, 0.060 ), vec3( 0.42, 0.222, 0.124 ), fract( B.z * 7.3 ) / 0.45 ) : mix( vec3( 0.42, 0.222, 0.124 ), vec3( 0.55, 0.335, 0.215 ), ( fract( B.z * 7.3 ) - 0.45 ) / 0.55 ) ) : zone < 4.5 ? mix( vec3( 0.014, 0.011, 0.010 ), vec3( 0.085, 0.080, 0.078 ), step( 0.95, fract( B.z * 13.7 ) ) ) : clothOf( zone, B.z );
		if ( kind > 1.5 && kind < 2.5 ) { float p = floor( fract( B.z * 91.7 ) * 31.99 ); vAUv += vec2( mod( p, 8.0 ) * uPlate.x, floor( p / 8.0 ) * uPlate.y ); }
		// lamps: on = driving lights by day (1) or beams at night (2), brake 0..1, indicator 1 left 2 right 3 both
		float ind = mod( A.w, 4.0 ), on = floor( A.w / 4.0 ), blink = step( 0.5, fract( uTime * 1.35 + B.z ) ), side = position.x > 0.0 ? 2.0 : 1.0; vLight = vec4( on, A.z, blink * ( ind > 2.5 || abs( ind - side ) < 0.5 ? 1.0 : 0.0 ), aRig.w * 255.0 ); }`;
const FPARS = /* glsl */`
uniform sampler2D uAtlas, uProps; varying vec4 vCol, vMat, vLight; varying vec3 vTint, vLoc; varying vec2 vAUv; varying vec2 vMisc; varying vec4 vWheel; vec4 fP; uniform vec3 uDoor[ 5 ]; uniform float uDoorX;
float fhash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float fnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( fhash( i ), fhash( i + vec2( 1, 0 ) ), f.x ), mix( fhash( i + vec2( 0, 1 ) ), fhash( i + vec2( 1, 1 ) ), f.x ), f.y ); }`;
const FCOL = /* glsl */`
	if ( vMisc.x < 0.99 && fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ) > vMisc.x ) discard;
	if ( vWheel.w < - 0.5 ) { bool dr = vLoc.x * uDoorX > 0.42; for ( int i = 0; i < 5; i ++ ) dr = dr && dot( uDoor[ i ].xy, vLoc.zy ) > uDoor[ i ].z; if ( dr != ( vWheel.w < - 1.5 ) ) discard; }
	vec3 lampCol; float lampE;
	{ vec4 t = texture2D( uAtlas, vAUv ); fP = texture2D( uProps, vAUv ); bool tx = vMat.w > 0.5;
		// a fast wheel is a smear, not a set of spokes: average round the hub (without it spokes seem to turn backwards at 60 pictures a second)
		vec2 gx = dFdx( vAUv ), gy = dFdy( vAUv ), hx = dFdx( vWheel.xy ), hy = dFdy( vWheel.xy ); float hd = hx.x * hy.y - hx.y * hy.x;
		if ( tx && vWheel.w > 0.5 && vWheel.z > 0.01 && abs( hd ) > 1e-12 ) { mat2 J = mat2( gx, gy ) * ( mat2( hy.y, - hx.y, - hy.x, hx.x ) / hd ); vec4 st = vec4( 0.0 ), sp = vec4( 0.0 );
			for ( int i = 0; i < 24; i ++ ) { float a = float( i ) * 0.2617994, s = sin( a ), k = cos( a ); vec2 q = vec2( k * vWheel.x - s * vWheel.y, s * vWheel.x + k * vWheel.y ), uv = vAUv + J * ( q - vWheel.xy ); st += textureGrad( uAtlas, uv, gx, gy ); sp += textureGrad( uProps, uv, gx, gy ); }
			t = mix( t, st / 24.0, vWheel.z ); fP = mix( fP, sp / 24.0, vWheel.z ); }
		if ( ! tx ) { if ( vMat.z > 2.5 || vWheel.w > 0.2 && vWheel.w < 0.3 ) t = vec4( 1.0 ); /* cloth has its own coordinates, no place in the picture */ fP = vec4( vMat.z > 0.5 ? 1.0 : 0.0, vMat.x, vMat.y * 0.5, 1.0 ); }
		vec3 c = t.rgb * vCol.rgb; if ( vWheel.w > 0.5 && ! tx ) c *= 0.55; /* rubber is nearly black */ lampCol = c / max( max( c.r, max( c.g, c.b ) ), 0.02 ); lampE = tx ? smoothstep( 0.52, 1.0, fP.b ) * step( fP.r, 0.4 ) : ( vLight.w > 0.5 ? 1.0 : 0.0 ); if ( tx ) fP.r = clamp( fP.r * 3.2, 0.0, 1.0 ); if ( tx && vLight.x < - 0.5 && fP.r < 0.1 && fP.b < 0.2 && fP.g < 0.068 ) c = mix( c, vec3( 0.0075, 0.0095, 0.0115 ), smoothstep( 0.052, 0.057, fP.g ) ); // nobody sits in a parked car
		fP.b = tx ? ( fP.b < 0.5 ? fP.b * 2.0 : max( 0.0, 2.0 - fP.b * 4.0 ) ) : fP.b * 2.0;
		c *= mix( vec3( 1.0 ), vTint, fP.r );
		// dust: thick low down, thin on what faces up, streaky
		float dirt = 0.25 + 0.75 * fract( vMisc.y * 5.1 ), n = fnoise( vLoc.zy * vec2( 5.0, 9.0 ) + vMisc.y * 40.0 ) * 0.6 + fnoise( vLoc.xz * 17.0 + vMisc.y * 9.0 ) * 0.4, low = smoothstep( 0.95, 0.22, vLoc.y );
		float dust = vMat.w > 2.5 || vMat.z > 1.5 ? 0.0 : clamp( dirt * ( low * 0.46 + 0.05 ) * ( 0.35 + 0.9 * n ) * ( fP.r > 0.5 ? 1.0 : 0.22 ), 0.0, 0.7 ) * ( vWheel.w > 0.5 ? 0.35 : 1.0 ); dust *= vWheel.z < - 0.5 ? 0.10 : 1.0; diffuseColor.rgb = mix( c, vec3( 0.36, 0.27, 0.175 ), dust ); fP.g = mix( fP.g, 0.85, min( 1.0, dust * 1.5 ) ); fP.b *= 1.0 - dust * 0.8; }`;
const FEMI = /* glsl */`
	if ( lampE > 0.01 ) { // which lamp is it: red, amber or white (light bar 0.75 / beam 1.0)
		float red = step( lampCol.g, 0.2 ) , amber = ( 1.0 - red ) * step( lampCol.b, 0.45 ), e; float id = vLight.w, night = uNight;
		if ( red > 0.5 ) e = max( night * 3.2 * step( 0.5, vLight.x ), vLight.y * mix( 9.0, 8.0, night ) );
		else if ( amber > 0.5 ) e = vLight.z * mix( 9.0, 7.0, night );
		else e = lampE > 0.85 ? step( 1.5, vLight.x ) * 22.0 * lampE : lampE * step( 0.5, vLight.x ) * mix( 2.2, 5.0, night );
		totalEmissiveRadiance += lampCol * e * ( red > 0.5 || amber > 0.5 ? lampE : 1.0 ); }`;
export class Fleet {
  constructor(ctx, pack, images) {
    this.ctx = ctx; this.pack = pack; this.models = pack.meta.models; this.id = new Map(this.models.map((m, i) => [m.name, i])); const cap = this.cap = 1024, G = new THREE.BufferGeometry(), at = (k, n, norm) => new THREE.BufferAttribute(pack[k], n, norm);
    const ib = new THREE.InterleavedBuffer(pack.pos, 4), pivN = pack.piv.length / 4, pivT = new Float32Array(64 * Math.ceil(pivN / 64) * 4); pivT.set(pack.piv); const pivTex = new THREE.DataTexture(pivT, 64, Math.ceil(pivN / 64), THREE.RGBAFormat, THREE.FloatType); pivTex.needsUpdate = true; const idx = new Uint32Array(pack.idx.length); for (const m of this.models) for (const [a, n, b] of m.lods) for (let i = a; i < a + n; i++) idx[i] = pack.idx[i] + b; // positions in half millimetres, w = which pivot
    G.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0, false)); G.setAttribute('aPi', new THREE.InterleavedBufferAttribute(ib, 1, 3, false)); G.setAttribute('normal', at('nor', 2, true)); G.setAttribute('aUv', at('uv', 2, true)); G.setAttribute('aCol', at('col', 4, true)); G.setAttribute('aMat', at('mat', 4, true)); G.setAttribute('aRig', at('rig', 4, true)); G.setIndex(new THREE.BufferAttribute(idx, 1)); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); G.boundingBox = new THREE.Box3(new THREE.Vector3(-1e5, -1e3, -1e5), new THREE.Vector3(1e5, 1e3, 1e5)); G.userData.shared = true;
    const tex = (img, srgb) => { const t = new THREE.Texture(img); t.flipY = false; t.premultiplyAlpha = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    this.data = new Float32Array(256 * 16 * 4); this.inst = new THREE.DataTexture(this.data, 256, 16, THREE.RGBAFormat, THREE.FloatType); this.inst.needsUpdate = true;
    const U = this.u = { uInst: { value: this.inst }, uPiv: { value: pivTex }, uAtlas: { value: tex(images.color, true) }, uProps: { value: tex(images.props, false) }, uPlate: { value: new THREE.Vector2(images.plate[0], images.plate[1]) }, uDoor: { value: Array.from({ length: 5 }, () => new THREE.Vector3(0, 0, 1e6)) }, uDoorX: { value: 1 } };
    const pars = 'uniform vec2 uPlate; uniform float uTime;\n' + RIG.replace('//PEOPLE', LIMBS).replace('//CLOTH', COLOURS);
    const mat = this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); mat.name = 'traffic'; mat.defines = { ...mat.defines, CITY_OWN_POWER: '' };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>\n' + pars).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = unoct( normal.xy ), fleetP = FPOS; fleet( fleetP, objectNormal );' + VMAIN).replace('#include <begin_vertex>', 'vec3 transformed = fleetP;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS + COLOURS + LOOKS).replace('#include <color_fragment>', FCOL + LOOKC).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + LOOKN).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fP.g;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fP.b;').replace('#include <emissivemap_fragment>', FEMI)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n\treflectedLight.indirectDiffuse *= vCol.a; reflectedLight.indirectSpecular *= vCol.a * vCol.a; reflectedLight.directDiffuse *= 0.35 + 0.65 * smoothstep( 0.0, 0.45, vCol.a );');
    };
    ctx.mat.patch(mat); const dep = new THREE.MeshDepthMaterial(); dep.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uTime: ctx.uniforms.uTime }); s.vertexShader = s.vertexShader.replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>\n' + pars).replace('#include <begin_vertex>', 'vec3 transformed = FPOS, fleetN = unoct( normal.xy ); fleet( transformed, fleetN );'); };
    const M = this.mesh = new Batch(cap, mat, this); M.geometry.dispose(); M.geometry = G; M._geometryInitialized = true; M.customDepthMaterial = dep; M.castShadow = M.receiveShadow = true; M.name = 'traffic'; M.matrixAutoUpdate = false; this.group = new THREE.Group(); this.group.name = 'traffic'; this.group.add(M); ctx.scene.add(this.group);
    this.mtx = M._matricesTexture; this.ids = M._indirectTexture; this.n = 0; const f = n => new Float32Array(n); this.X = f(cap); this.Y = f(cap); this.Z = f(cap); this.R = f(cap); this.D = f(cap); this.mod = new Uint16Array(cap); this.lod = new Uint8Array(cap); this.shade = new Uint8Array(cap);
    this.#extras(); this.held = new Held(ctx, this);
  }
  /** The same cart without the seller who is baked into it, for one that is knocked over (bike/vehicles.js): his triangles are the last ones of the model, so the new one is just shorter. -> id */
  bare(id) {
    const M = this.models[id], name = M.name + '-bare', P = this.pack, had = this.id.get(name); if (had !== undefined) return had; const low = M.name === 'basket', at = (i, b, k) => (P.pos[4 * (P.idx[i] + b) + k] + P.pos[4 * (P.idx[i + 1] + b) + k] + P.pos[4 * (P.idx[i + 2] + b) + k]) / 6000;
    const lods = M.lods.map(([a, n, b]) => { let i = a; while (i < a + n && !(P.mat[4 * (P.idx[i] + b) + 2] === 3)) i += 3; /* the first piece of skin */ if (i >= a + n) return [a, n, b]; while (i > a && (low ? at(i - 3, b, 2) > -0.25 : at(i - 3, b, 0) > 0.42 && at(i - 3, b, 1) < 1.92)) i -= 3; return [a, i - a, b]; });
    this.models.push({ ...M, name, lods, lamps: [] }); this.id.set(name, this.models.length - 1); return this.models.length - 1;
  }
  begin() { this.n = 0; this.held?.begin(); this.bn = 0; this.gn = 0; this.pn = 0; const c = this.ctx.camera; c.updateMatrixWorld(); _m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.cam = c.getWorldPosition(this.camV ??= new THREE.Vector3()); (this.vf ??= new THREE.Frustum()).setFromProjectionMatrix(_m); const p = this.ctx.player.pos; this.px = p.x; this.pz = p.z; const V = this.ctx.veil; this.far = V?.on ? hypot(V.x - this.cam.x, V.y - this.cam.y, V.z - this.cam.z) : 0; /* m from the camera to the player, 0 = nothing is dissolved */ }
  /** How much of a thing may be seen so that it does not hide the player: 0 = it stands in the line from the camera to him, 1 = the line passes a third of a metre beside it, and the camera itself is at least 0.7 m away. What he sits in, or stands in, does not count. The shadow stays */
  #veil(M, x, y, z, ch, sh, s) {
    const V = this.ctx.veil, b = M.box, C = this.cam, w = (b[3] - b[0]) / 2 * s, h = (b[4] - b[1]) / 2 * s, l = (b[5] - b[2]) / 2 * s, mx = (b[0] + b[3]) / 2 * s, my = (b[1] + b[4]) / 2 * s, mz = (b[2] + b[5]) / 2 * s; if (C.y > y + b[4] * s + 0.15 && b[5] - b[2] > 1.5) return 1; /* the camera looks over its roof: a car beside him stays where it is (it used to vanish when he looked around, only its shadow was left; bike/camera.js keeps out of vehicles) */ let X = V.x - x, Z = V.z - z; const pu = X * ch + Z * sh - mx, pv = V.y - y - my, pb = Z * ch - X * sh - mz; if (abs(pu) < w + 0.25 && abs(pb) < l + 0.25 && abs(pv) < h + 0.7) return 1;
    X = C.x - x; Z = C.z - z; const cu = X * ch + Z * sh - mx, cv = C.y - y - my, cb = Z * ch - X * sh - mz; let gap = 9, near = 1; for (let i = 0; i < 11; i++) { const t = i * 0.082, u = max(0, abs(cu + (pu - cu) * t) - w), v = max(0, abs(cv + (pv - cv) * t) - h), q = max(0, abs(cb + (pb - cb) * t) - l), d = u * u + v * v + q * q; if (!i) near = max(0, Math.sqrt(d) - 0.15) / 0.55; if (d < gap) { gap = d; if (!d) return 0; } } return min(1, near, max(0, Math.sqrt(gap) - 0.06) / 0.26);
  }
  /** One instance. a: [dist or phase, steer, brake, lights], t1 t2 packed colours, seed, fade, c: [dive, roll, heave, rigid]. -> index or -1 when it can not be seen */
  add(model, x, y, z, h, pitch, lean, a0, a1, a2, a3, t1, t2, seed, fade, c0 = 0, c1 = 0, c2 = 0, c3 = 0, scale = 1, shadow = true, detail = 1) { this.shown = fade; /* how much of it is to be seen, for its lamps */ if (!Number.isFinite(x + y + z + h)) return -1; /* one place that is not a number would turn the whole picture white */ // detail < 1: simpler models start nearer (crowded car parks)
    const M = this.models[model], dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); _s.center.set(x, y + M.c[1], z); _s.radius = M.r + 0.6; const near = shadow && d < LOD.shadow * shadow + M.r; /* shadow: true, or how far its shadow counts, 0..1 */ if (this.n >= this.cap || !near && !this.vf.intersectsSphere(_s)) return -1;
    const i = this.n++, T = this.mtx.image.data, o = i * 16, ch = cos(h), sh = sin(h), cp = cos(pitch), sp = sin(pitch), cl = cos(lean), sl = sin(lean); // columns of Ry(-h) Rx(-pitch) Rz(-lean): pitch > 0 = nose down
    const ax = ch * cl - sh * sp * sl, ay = -cp * sl, az = sh * cl + ch * sp * sl, bx = ch * sl + sh * sp * cl, by = cp * cl, bz = sh * sl - ch * sp * cl; const s = scale;
    T[o] = ax * s; T[o + 1] = ay * s; T[o + 2] = az * s; T[o + 3] = 0; T[o + 4] = bx * s; T[o + 5] = by * s; T[o + 6] = bz * s; T[o + 7] = 0; T[o + 8] = -sh * cp * s; T[o + 9] = sp * s; T[o + 10] = ch * cp * s; T[o + 11] = 0; T[o + 12] = x; T[o + 13] = y; T[o + 14] = z; T[o + 15] = 1;
    if (this.far && d < M.r + this.far) { const k = this.#veil(M, x, y, z, ch, sh, s); if (k < fade) this.shown = fade = k; } const D = this.data; D[o] = a0; D[o + 1] = a1; D[o + 2] = a2; D[o + 3] = a3; D[o + 4] = t1; D[o + 5] = t2; D[o + 6] = seed; D[o + 7] = fade; D[o + 8] = c0; D[o + 9] = c1; D[o + 10] = c2; D[o + 11] = c3; D[o + 12] = D[o + 13] = D[o + 14] = D[o + 15] = 0; /* weapon, crouching, falling: pose() in gestures.js */
    this.X[i] = x; this.Y[i] = y + M.c[1] * s; this.Z[i] = z; this.R[i] = (M.r + 0.35) * s; this.D[i] = d; this.mod[i] = model; const k = this.zoom * detail, far = M.far ?? 1; this.lod[i] = d < LOD.near * far * k ? 0 : d < LOD.mid * far * k ? 1 : 2; this.shade[i] = near ? 1 : 0; return i;
  }
  /** fills the draw list for one camera (main picture or one shadow map) */
  list(mesh, camera, shadow) {
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _f.setFromProjectionMatrix(_m, camera.coordinateSystem, camera.reversedDepth); const S = mesh._multiDrawStarts, C = mesh._multiDrawCounts, I = this.ids.image.data; let n = 0;
    for (let q = shadow ? 1 : 0; q < 3; q++) for (let i = 0; i < this.n; i++) { let l = this.lod[i]; if (shadow) { if (!this.shade[i]) continue; l = this.D[i] < 16 ? max(l, 1) : 2; } if (l !== q) continue; _s.center.set(this.X[i], this.Y[i], this.Z[i]); _s.radius = this.R[i]; if (!_f.intersectsSphere(_s)) continue; const L = this.models[this.mod[i]].lods[l]; S[n] = L[0] * 4; C[n] = L[1]; I[n++] = i; }
    mesh._multiDrawCount = n; this.ids.needsUpdate = true;
  }
  end() { this.held?.end(); this.mtx.needsUpdate = true; this.inst.needsUpdate = true; this.mesh.visible = this.n > 0; this.#endExtras(); }
  get zoom() { return this.ctx.settings.quality === 'low' ? 0.6 : this.ctx.settings.quality === 'medium' ? 0.8 : 1; }
  // ---- flat things: soft contact shadow, glow of the lamps, light of the beams on the road ------------------------------------------------------
  #extras() {
    const quad = (cap, attrs) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); for (const k of attrs) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g; };
    const add = (g, m, name, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.name = 'traffic ' + name; o.renderOrder = order; o.raycast = () => {}; o.matrixAutoUpdate = false; this.group.add(o); return o; };
    const fog = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
    const blob = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: fog(), vertexShader: /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aP, aQ; varying vec2 vQ; varying float vA;
void main() { vQ = position.xz; float s = sin( aP.w ), c = cos( aP.w ); vec2 q = position.xz * aQ.xy; vec3 w = vec3( aP.x + c * q.x - s * q.y, aP.y - q.y * aQ.z, aP.z + s * q.x + c * q.y ); vA = aQ.w; vec4 mvPosition = viewMatrix * vec4( w, 1.0 ); gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`, fragmentShader: /* glsl */`
#include <common>
#include <fog_pars_fragment>
varying vec2 vQ; varying float vA; void main() { vec2 q = abs( vQ ); float d = length( pow( q, vec2( 2.6 ) ) ), a = vA * pow( 1.0 - smoothstep( 0.18, 1.0, d ), 1.35 ); if ( a < 0.004 ) discard; gl_FragColor = vec4( vec3( 0.0 ), a );
	#include <fog_fragment>
}` });
    this.blobs = add(quad(this.cap, ['aP', 'aQ']), blob, 'contact', 2);
    const glow = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, uniforms: { ...fog(), uViewH: { value: 720 } }, vertexShader: /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aP, aQ; uniform float uViewH, fogNear; varying vec2 vQ; varying vec3 vC; varying float vMist, vGrow, vLow;
void main() { vQ = vec2( position.x, - position.z ); /* the quad lies face up: turned towards the camera without this it shows its back and is never drawn */ vec3 to = cameraPosition - aP.xyz; float d = length( to ), px = 2.0 * d / ( projectionMatrix[1][1] * uViewH ), size = max( aP.w, px * 1.6 ); vC = aQ.rgb / ( 1.0 + 0.4 * max( aQ.r, aQ.b ) ) * min( 1.0, aP.w / size ) * smoothstep( 0.6, 3.0, d ); vMist = smoothstep( 0.003, 0.021, fogNear ); vGrow = 1.0 + vMist * 1.8; size *= vGrow; /* fog: a halo hangs round every lamp */ vec4 mvPosition = viewMatrix * vec4( aP.xyz + to / d * min( 0.35, d * 0.3 ), 1.0 ); mvPosition.xy += vQ * size; vLow = vQ.y * size; gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`, fragmentShader: /* glsl */`
#include <common>
#include <fog_pars_fragment>
varying vec2 vQ; varying vec3 vC; varying float vMist, vGrow, vLow; void main() { float R = length( vQ ), r = min( R * vGrow, 1.0 ); if ( R > 1.0 ) discard; float g = pow( 1.0 - r, 3.0 ) * 0.32 + exp( - r * r * 60.0 ) * 1.5 + vMist * ( 1.0 - R ) * ( 1.0 - R ) * 0.045 / ( R + 0.08 ) * smoothstep( - 0.8, - 0.1, vLow ) /* no hard edge where the halo meets the road */; gl_FragColor = vec4( vC * g, 1.0 );
	#include <fog_fragment>
}` });
    this.ctx.mat.glow(glow); this.glows = add(quad(this.cap, ['aP', 'aQ']), glow, 'glow', 12);
    const pool = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, uniforms: fog(), vertexShader: blob.vertexShader, fragmentShader: /* glsl */`
#include <common>
#include <fog_pars_fragment>
varying vec2 vQ; varying float vA; void main() { float f = 0.5 - 0.5 * vQ.y, w = 0.15 + 0.42 * f, x = abs( vQ.x ) / w, a = exp( - x * x * 1.6 ) * ( 1.0 - smoothstep( 0.72, 1.0, abs( vQ.x ) ) ) * smoothstep( 0.0, 0.30, f ) * ( 1.0 - f ) * ( 1.0 - f ) * 1.6; gl_FragColor = vec4( vec3( 1.0, 0.90, 0.72 ) * a * vA, 1.0 );
	#include <fog_fragment>
}` });
    this.ctx.mat.glow(pool); this.pools = add(quad(256, ['aP', 'aQ']), pool, 'beams', 3); this.bn = this.gn = this.pn = 0;
  }
  #put(g, n, a, b) { const P = g.geometry.attributes.aP.array, Q = g.geometry.attributes.aQ.array, o = n * 4; P[o] = a[0]; P[o + 1] = a[1]; P[o + 2] = a[2]; P[o + 3] = a[3]; Q[o] = b[0]; Q[o + 1] = b[1]; Q[o + 2] = b[2]; Q[o + 3] = b[3]; }
  contact(x, y, z, h, hw, hl, pitch, k = 0.62) { if (this.bn < this.cap) this.#put(this.blobs, this.bn++, [x, y + 0.035, z, h], [hw, hl, Math.tan(pitch), k]); }
  glow(x, y, z, size, r, g, b) { if (this.gn < this.cap) this.#put(this.glows, this.gn++, [x, y, z, size], [r, g, b, 0]); }
  beam(x, y, z, h, hw, hl, pitch, k) { if (this.pn < 256) this.#put(this.pools, this.pn++, [x, y + 0.05, z, h], [hw, hl, Math.tan(pitch), k]); }
  #endExtras() { for (const [o, n] of [[this.blobs, this.bn], [this.glows, this.gn], [this.pools, this.pn]]) { o.geometry.instanceCount = n; o.visible = n > 0; if (n) for (const k of ['aP', 'aQ']) { const a = o.geometry.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } } this.glows.material.uniforms.uViewH.value = this.ctx.renderer.domElement.height; }
}
void max; void abs; void hypot; void _v; void min;
