// Tree materials. One lighting model for all levels of detail, so a tree keeps its colour from 2 km to 2 m.
import * as THREE from 'three';
export const AZ = 8, EL = [0, 0.5236, 1.0472], COLS = 16; // baked views: 8 directions x 3 elevations per species
const FADE = `float ditherNoise(){ uvec2 q = uvec2(gl_FragCoord.xy) * uvec2(1597334673u, 3812015801u); return float((q.x ^ q.y) * 1597334673u) / 4294967295.; }
uniform vec4 uSee; /** too near the camera, or in front of the player (uSee, bike/camera.js). A twig card goes as a whole, each at a distance of its own (x.w; at = how far away it grows), not dot by dot. Wood: x.w = radius of the limb in metres; thin limbs stay, cut in the middle their ends would hang in the air */
bool hides(vec3 v, float n, vec4 x, float at){ float d = - v.z, q = length(v.xy / d - uSee.xy) / uSee.z; bool front = d < uSee.w;
  if (x.x > .06) return n >= smoothstep(.30, .42, d) || front && x.w > .075 && n >= smoothstep(.90, 1.04, q);
  return x.w * .96 >= smoothstep(1.3, 3.4, at) || n >= smoothstep(.40, .60, d) || front && mix(x.w, n, .1) >= smoothstep(.55, 1.12, q); }`;
// ---- near + middle ---------------------------------------------------------------------------------------------------------------
export const TREE_VERT = `
attribute vec3 aCen; attribute vec4 aX; attribute vec4 iA; attribute vec4 iB; uniform float uTime; uniform vec2 uWind;
varying vec2 vTUv; varying vec4 vTX; varying vec3 vTin; varying float vTD, vTN;
mat2 treeRot(){ float c = cos(iB.x), s = sin(iB.x); return mat2(c, -s, s, c); }
vec3 treePoint(){ // iA = x, z, height scale, width scale   iB = turn, leaf card scale, tint, phase
  bool wood = aX.x > .06; vec3 cen = aCen * vec3(iA.w, iA.z, iA.w), p = cen + position * (wood ? .5 * (iA.z + iA.w) : iB.y); p.xz = treeRot() * p.xz; vTN = wood ? 0. : distance(cameraPosition, vec3(treeRot() * cen.xz + iA.xy, cen.y).xzy);
  float t = uTime, ph = iB.w * 6.283 + iA.x * .021 + iA.y * .017, gust = .55 + .45 * sin(t * .37 + iA.x * .011 - iA.y * .013), hh = cen.y * .1;
  p.xz += uWind * gust * (sin(t * 1.05 + ph) * .6 + sin(t * 2.3 + ph * 2.1) * .4) * hh * hh * .16 * (.35 + aX.z);
  if (!wood) p += vec3(sin(t * 2.9 + aX.w * 43. + ph), sin(t * 3.7 + aX.w * 71.) * .8, sin(t * 3.3 + aX.w * 57. + ph)) * .022 * gust * (.3 + aX.z);
  return p + vec3(iA.x, 0., iA.y); }`;
const LIGHT = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(/float dotNL[\s\S]*?BRDF_Lambert\( material\.diffuseColor \);\n\}/, `
	float q = dot( geometryNormal, directLight.direction ), dotNL = vLeafy > .5 ? saturate( q * .78 + .22 ) : saturate( q );
	reflectedLight.directDiffuse += dotNL * directLight.color * BRDF_Lambert( material.diffuseColor );
	if ( vLeafy > .5 ) { // light that comes through the leaves, and their shine (the light leaves pass on to each other in the shade is added to the sky light further down)
		float thru = saturate( .25 - q ) * .42 + pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 5.0 ) * .50; vec3 h = normalize( directLight.direction + geometryViewDir );
		reflectedLight.directDiffuse += directLight.color * ( BRDF_Lambert( material.diffuseColor * vec3( 1.10, 1.28, .46 ) ) * thru + .0105 * pow( saturate( dot( geometryNormal, h ) ), 14.0 ) );
	}
}`);
if (!LIGHT.includes('vLeafy')) console.warn('trees: Lambert chunk has changed');
// dusty olive to deep green, as in the owner's pictures; only few trees are fresh green
const TINT = `vec3 treeTint(float a, float b){ return vec3(.68 + .22 * a * a, .84 + .13 * a, .60 + .28 * b); }`;
const FRAG = `
precision highp sampler2DArray; uniform sampler2D tLeaf, tLeafN; uniform sampler2DArray tBark, tBarkN; uniform vec4 uBand; varying vec2 vTUv; varying vec4 vTX; varying vec3 vTin; varying float vTD, vTN; float vLeafy = 1.;
${FADE}`;
const DUST = `vec3(.235, .195, .145)`;
export function leafMaterial(ctx, tex, wind, band) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true, depthWrite: false }); m.userData.band = { value: new THREE.Vector4(...band) }; if (!band[1]) m.defines = { ...m.defines, TREE_NEAR: '' };
  const U = { ...tex, uWind: wind, uBand: m.userData.band, uSee: ctx.uniforms.uSee };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uBand;' + TREE_VERT + TINT).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; objectNormal.xz = treeRot() * objectNormal.xz;').replace('#include <begin_vertex>', `vec3 transformed = treePoint();
      vTUv = uv; vTX = aX; if (aX.x > .06) vTX.w *= .125 * (iA.z + iA.w); vTin = aX.x > .06 ? vec3(.8 + .4 * iB.z) : treeTint(iB.z, fract(iB.z * 7.3)); vTD = distance(cameraPosition, vec3(iA.x, 0., iA.y)); if (vTD < uBand.x || vTD > uBand.w) transformed = vec3(0., -1e4, 0.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <lights_lambert_pars_fragment>', LIGHT)
      .replace('#include <map_fragment>', `{ float n = ditherNoise(); if (n < smoothstep(uBand.z, uBand.w, vTD) || (uBand.y > 0. && n >= smoothstep(uBand.x, uBand.y, vTD))) discard; if (hides(- vViewPosition, n, vTX, vTN)) discard; }
      vLeafy = vTX.x > .06 ? 0. : 1.; vec2 tdx = dFdx(vTUv), tdy = dFdy(vTUv); int bl = int(vTX.x * 8. + .5) - 1; vec4 tx = texture(tLeaf, vTUv); if (vLeafy < .5) tx = vec4(textureGrad(tBark, vec3(vTUv, bl), tdx, tdy).rgb, 1.);
      diffuseColor = vec4(mix(tx.rgb * vTin, ${DUST}, vLeafy > .5 ? .05 + .06 * vTX.y : .12), tx.a);`)
      .replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal);
#ifdef TREE_NEAR
{ vec3 e1 = dFdx(- vViewPosition), e2 = dFdy(- vViewPosition); vec3 T = e1 * tdy.y - e2 * tdx.y, B = e2 * tdx.x - e1 * tdy.x; T = normalize(T + 1e-9) * sign(tdx.x * tdy.y - tdx.y * tdy.x + 1e-20); B = normalize(B + 1e-9) * sign(tdx.x * tdy.y - tdx.y * tdy.x + 1e-20);
      vec2 nm = (vLeafy > .5 ? textureGrad(tLeafN, vTUv, tdx, tdy).xy : textureGrad(tBarkN, vec3(vTUv, bl), tdx, tdy).xy) * 2. - 1.; float nk = (vLeafy > .5 ? .75 : 1.1) * smoothstep(110., 25., vTD); normal = normalize(normal + (T * nm.x + (vLeafy > .5 ? -B : B) * nm.y) * nk); }
#endif
vec3 nonPerturbedNormal = normal;`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.46, 1., vTX.y) * (vLeafy > .5 ? vec3(1.42, 1.55, 1.12) : vec3(1.)); reflectedLight.directDiffuse *= mix(.55, 1., vTX.y);'); };
  return ctx.mat.patch(m);
}
/** depth first: leaves overlap ten times over, with this pass every pixel is lit only once */
export function leafPre(ctx, tex, wind, band) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 2, uniforms: { ...tex, uWind: wind, uTime: ctx.uniforms.uTime, uSee: ctx.uniforms.uSee, uBand: { value: new THREE.Vector4(...band) } },
    vertexShader: 'uniform vec4 uBand; varying vec3 vSee;' + TREE_VERT + 'void main(){ vTUv = uv; vTX = aX; if (aX.x > .06) vTX.w *= .125 * (iA.z + iA.w); vTD = distance(cameraPosition, vec3(iA.x, 0., iA.y)); vec3 p = treePoint(); if (vTD < uBand.x || vTD > uBand.w) p = vec3(0., -1e4, 0.); vec4 mv = modelViewMatrix * vec4(p, 1.); vSee = mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform sampler2D tLeaf; uniform vec4 uBand; varying vec2 vTUv; varying vec4 vTX; varying float vTD, vTN; varying vec3 vSee; ${FADE}
      void main(){ float n = ditherNoise(); if (n < smoothstep(uBand.z, uBand.w, vTD) || (uBand.y > 0. && n >= smoothstep(uBand.x, uBand.y, vTD))) discard; if (hides(vSee, n, vTX, vTN)) discard; float a = vTX.x > .06 ? 1. : texture2D(tLeaf, vTUv).a; a = smoothstep(.42, .42 + fwidth(a), a); if (a == 0.) discard; gl_FragColor = vec4(1., 1., 1., a); }` });
}
// ---- far: one quad per tree ------------------------------------------------------------------------------------------------------
const FAR_PARS = `
attribute vec4 iA; attribute vec4 iQ; uniform vec4 uSp[NS]; varying vec4 vFUv; varying vec4 vFx; varying vec3 vFt;
const float EL[3] = float[3](0., .5236, 1.0472);
vec2 farCell(int sp, int row, int az, vec2 q){ int k = sp * ${AZ * EL.length} + row * ${AZ} + az; return (vec2(float(k % ${COLS}), float(k / ${COLS})) + q) / vec2(${COLS}., ${COLS}.); }
vec3 farPoint(vec3 dv, out vec3 fn, bool two){ // dv = direction from the tree to who looks at it
  int sp = int(iQ.x * 255. + .5); vec4 S = uSp[sp]; float rot = iQ.y * 6.2831853, hs = iA.z, ws = iA.w, e0 = asin(clamp(dv.y, -1., 1.)) + (iQ.z - .5) * .1; int row = e0 < .26 ? 0 : e0 < .78 ? 1 : 2; float e = EL[row], ce = cos(e), se = sin(e);
  vec2 h = normalize(dv.xz + 1e-5); vec3 R = vec3(h.y, 0., -h.x), U = vec3(-h.x * se, ce, -h.y * se); float f = (atan(h.x, h.y) - rot) / 6.2831853 * ${AZ}.; f = mod(f + (two ? 0. : .5), ${AZ}.); int i0 = int(floor(f)) % ${AZ}; vec2 q = position.xy * .5 + .5;
  vFUv = vec4(farCell(sp, row, i0, q), farCell(sp, row, (i0 + 1) % ${AZ}, q)); vFx = vec4(cos(rot), sin(rot), smoothstep(.25, .75, fract(f)), 0.); fn = vec3(h.x, 0., h.y);
  float vh = S.x * .5 * ce, vr = S.y * se; return vec3(iA.x, S.x * .5 * hs, iA.y) - (two ? vec3(0.) : dv * S.y * ws * .55) + R * position.x * S.y * ws * 1.02 + U * position.y * (vh * hs + vr * ws) * 1.02; }`;
export function farMaterial(ctx, tex, sp, band) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.36, alphaToCoverage: true }), U = { ...tex, uSp: { value: sp }, uBand: { value: new THREE.Vector4(...band) } }, NS = sp.length; m.userData.band = U.uBand;
  const pars = FAR_PARS.replace('NS', NS);
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uBand; varying float vFw;' + pars + TINT).replace('#include <beginnormal_vertex>', `vec3 fc = vec3(iA.x, 0., iA.y), dv = cameraPosition - fc; float fd = length(dv); vec3 objectNormal; vec3 transformed = farPoint(normalize(dv - vec3(0., uSp[int(iQ.x * 255. + .5)].x * .5 * iA.z, 0.)), objectNormal, true);
      vFx.w = fd; if (fd < uBand.x || fd > uBand.w || iA.z <= 0.) transformed = vec3(0., -1e4, 0.); vFt = treeTint(iQ.z, fract(iQ.z * 7.3)); vFw = iQ.z;`).replace('#include <begin_vertex>', '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tImp, tImpN; uniform vec4 uBand; varying vec4 vFUv; varying vec4 vFx; varying vec3 vFt; varying float vFw; float vLeafy = 1.; ${FADE}`).replace('#include <lights_lambert_pars_fragment>', LIGHT)
      .replace('#include <map_fragment>', `{ float n = ditherNoise(); if (n >= smoothstep(uBand.x, uBand.y, vFx.w) || n < smoothstep(uBand.z, uBand.w, vFx.w)) discard; } vec4 fa = mix(texture2D(tImp, vFUv.xy), texture2D(tImp, vFUv.zw), vFx.z); if (fa.a < .06) discard; vec4 fn = mix(texture2D(tImpN, vFUv.xy), texture2D(tImpN, vFUv.zw), vFx.z) / fa.a; vec3 fc = fa.rgb / fa.a; vLeafy = fc.g > fc.r * 1.04 ? 1. : 0.; diffuseColor = vec4(mix(fc * (vLeafy > .5 ? vFt : vec3(.8 + .4 * vFw)), ${DUST}, .09), fa.a);`)
      .replace('#include <normal_fragment_begin>', 'vec3 fo = fn.xyz * 2. - 1.; fo.xz = mat2(vFx.x, -vFx.y, vFx.y, vFx.x) * fo.xz; vec3 normal = normalize((viewMatrix * vec4(fo, 0.)).xyz), nonPerturbedNormal = normal;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.46, 1., fn.a) * (vLeafy > .5 ? vec3(1.42, 1.55, 1.12) : vec3(1.)); reflectedLight.directDiffuse *= mix(.55, 1., fn.a);'); };
  return ctx.mat.patch(m);
}
export function farDepth(ctx, tex, sp, sun) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...tex, uSp: { value: sp }, uSunDir: { value: sun } }, vertexShader: FAR_PARS.replace('NS', sp.length) + 'uniform vec3 uSunDir; void main(){ vec3 n; vec3 p = farPoint(uSunDir, n, false); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (iA.z <= 0.) gl_Position = vec4(2., 2., 2., 1.); }',
    fragmentShader: 'uniform sampler2D tImp; varying vec4 vFUv; void main(){ if (texture2D(tImp, vFUv.xy).a < .4) discard; gl_FragColor = vec4(1.); }' });
}
/** photographs every species from all sides into one atlas, in a single pass (each view is an instance). geos: near geometry per species, size: Vector4(height, half width) per species */
export function bake(ctx, geos, size, tex, px = 128) {
  const r = ctx.renderer, N = COLS * px, rt = new THREE.WebGLRenderTarget(N, N, { count: 2, samples: 4, depthBuffer: true, stencilBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }); rt.textures[0].colorSpace = THREE.SRGBColorSpace;
  const rev = r.state.buffers.depth.getReversed() ? 1 : -1, mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...tex }, vertexShader: `in vec3 aCen; in vec4 aX; in vec4 iV; in vec3 iS; out vec2 vU; out vec4 vX; out vec3 vN;
      void main(){ vU = uv; vX = aX; vN = normal; float a = iV.x, e = iV.y; vec3 p = aCen + position - vec3(0., iS.x * .5, 0.), D = vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e)), R = vec3(cos(a), 0., -sin(a)), U = vec3(-sin(a) * sin(e), cos(e), -cos(a) * sin(e));
        vec2 q = vec2(dot(p, R) / (iS.y * 1.02), dot(p, U) / ((iS.x * .5 * cos(e) + iS.y * sin(e)) * 1.02)); gl_Position = vec4((iV.zw + clamp(q, -.999, .999) * .5 + .5) / ${COLS / 2}. - 1., .5 + ${rev.toFixed(1)} * dot(p, D) / 100., 1.); }`,
    fragmentShader: `precision highp sampler2DArray; uniform sampler2D tLeaf; uniform sampler2DArray tBark; in vec2 vU; in vec4 vX; in vec3 vN; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
      void main(){ vec4 c = vX.x > .06 ? vec4(texture(tBark, vec3(vU, int(vX.x * 8. + .5) - 1)).rgb, 1.) : texture(tLeaf, vU, -.5); if (c.a < .42) discard; o0 = vec4(c.rgb, 1.); o1 = vec4(normalize(vN) * .5 + .5, vX.y); }` });
  const scene = new THREE.Scene(), V = AZ * EL.length, own = geos.map((g, sp) => { const b = new THREE.InstancedBufferGeometry(); b.index = g.index; for (const k of ['position', 'normal', 'uv', 'aCen', 'aX']) b.setAttribute(k, g.attributes[k]); const v = [], s = []; for (let row = 0; row < EL.length; row++) for (let a = 0; a < AZ; a++) { const k = sp * V + row * AZ + a; v.push(a / AZ * Math.PI * 2, EL[row], k % COLS, Math.floor(k / COLS)); s.push(size[sp].x, size[sp].y, 0); }
    b.setAttribute('iV', new THREE.InstancedBufferAttribute(new Float32Array(v), 4)); b.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(s), 3)); b.instanceCount = V; const m = new THREE.Mesh(b, mat); m.frustumCulled = false; scene.add(m); return b; });
  const old = r.getRenderTarget(), ac = r.autoClear, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), sh = r.shadowMap.enabled; r.shadowMap.enabled = false; r.setRenderTarget(rt); r.setClearColor(0, 0); r.autoClear = true; r.render(scene, new THREE.OrthographicCamera());
  r.setRenderTarget(old); r.autoClear = ac; r.setClearColor(cc, ca); r.shadowMap.enabled = sh; mat.dispose(); own.forEach(b => { b.deleteAttribute('iV'); b.deleteAttribute('iS'); });
  // the pictures are finished and sit in the two textures: the multisample buffers behind them (218 MB on the graphics card) are never needed again
  const gl = r.getContext(), h = r.properties.get(rt); if (h.__webglMultisampledFramebuffer) gl.deleteFramebuffer(h.__webglMultisampledFramebuffer); for (const b of [...(h.__webglColorRenderbuffer ?? []), h.__webglDepthRenderbuffer, h.__webglDepthbuffer]) if (b) gl.deleteRenderbuffer(b); h.__webglMultisampledFramebuffer = h.__webglColorRenderbuffer = h.__webglDepthRenderbuffer = h.__webglDepthbuffer = undefined;
  return { tImp: { value: rt.textures[0] }, tImpN: { value: rt.textures[1] }, rt };
}
