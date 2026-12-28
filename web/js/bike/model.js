// Loads the baked bike (web/assets/bike/bike.pack.gz, which pipeline/squeeze.mjs makes from bike.bin.gz) and assembles it: groups for everything that moves, one material, reflections, dial and plates.
import * as THREE from 'three';
import { bytes, whole } from '../core/pack.js';
import { createBikeMaterial } from './material.js';
import { drawAtlas } from './atlas.js';
import { createReflections } from './reflections.js';
export async function loadAssets(url = 'assets/bike/bike.pack.gz') {
  const buf = whole(await bytes(url));
  const n = new DataView(buf).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base = 8 + n, parts = {};
  for (const e of head.parts) {
    const g = new THREE.BufferGeometry(), P = new Uint16Array(buf, base + e.p, e.n * 3), O = new Int16Array(buf, base + e.o, e.n * 2), p = new Float32Array(e.n * 3), N = new Int16Array(e.n * 4);
    for (let v = 0; v < e.n; v++) {
      for (let a = 0; a < 3; a++) p[3 * v + a] = e.lo[a] + P[3 * v + a] / 65535 * (e.hi[a] - e.lo[a]);
      let x = O[2 * v] / 32767, y = O[2 * v + 1] / 32767, z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const u = (1 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = u; } const l = 32767 / Math.hypot(x, y, z); N[4 * v] = x * l; N[4 * v + 1] = y * l; N[4 * v + 2] = z * l;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, base + e.t, e.n * 2), 2));
    g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(buf, base + e.c, e.n * 4), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(buf, base + e.m, e.n * 4), 4, true)); g.setAttribute('aX', new THREE.BufferAttribute(new Uint8Array(buf, base + e.x, e.n * 4), 4));
    if (e.sk != null) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, base + e.sk, e.n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, base + e.sw, e.n * 4), 4, true)); }
    g.setIndex(new THREE.BufferAttribute(e.wide ? new Uint32Array(buf, base + e.i, e.tris * 3) : new Uint16Array(buf, base + e.i, e.tris * 3), 1)); g.computeBoundingSphere(); g.userData.shared = true; parts[e.name] = g;
  }
  return { head, parts, detail: { ...head.detail, data: new Uint8Array(buf, base + head.detail.o, head.detail.size ** 2 * 4 * head.detail.layers) } };
}
const v3 = a => new THREE.Vector3(...a);
export async function createModel(ctx) {
  const A = await loadAssets(), K = A.head.key, atlas = drawAtlas(ctx), M = createBikeMaterial(ctx, A.detail, A.head.scale, atlas), env = createReflections(ctx, M), mat = M.make(), root = new THREE.Group(); root.name = 'bike'; root.rotation.order = 'YXZ'; env.apply(mat);
  const mesh = (name, m = mat) => { const o = new THREE.Mesh(A.parts[name], m); o.name = 'bike:' + name; o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; return o; };
  // sprung part (frame, engine, tank) > steering > fork; wheels stay on the road
  const pivot = (parent, at, ...children) => { const o = new THREE.Group(), i = new THREE.Group(); o.position.copy(at); i.position.copy(at).negate(); o.add(i); i.add(...children); parent.add(o); return o; };
  const sprung = new THREE.Group(); root.add(sprung); sprung.add(mesh('body'));
  const dial = v3(K.dial), dn = v3(K.dialN), needle = pivot(new THREE.Group(), dial, mesh('needle')), bars = pivot(sprung, v3(K.steer), mesh('bars')), steerG = bars.children[0]; steerG.add(needle);
  // glass only adds what it mirrors; the headlight lens is fluted
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, clearcoat: 0 });
  glassMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKP = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vKP;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif ( vKP.z < - 0.55 ) { float k = vKP.x * 190.0; normal = normalize( normal + ( viewMatrix * vec4( sin( k ) * 0.35, 0.06 * sin( vKP.y * 90.0 ), 0.0, 0.0 ) ).xyz ); }').replace('#include <opaque_fragment>', 'if ( vKP.z > - 0.55 ) outgoingLight *= 0.28; // the glass over the dial is coated: numbers stay readable\n#include <opaque_fragment>'); }; glassMat.customProgramCacheKey = () => 'bikeglass'; ctx.mat.patch(glassMat); ctx.mat.glow?.(glassMat); env.apply(glassMat); const glass = new THREE.Mesh(A.parts.glass, glassMat); glass.frustumCulled = false; glass.renderOrder = 3; steerG.add(glass);
  const fork = new THREE.Group(); steerG.add(fork); fork.add(mesh('fork')); const FA = v3(K.FA), RA = v3(K.RA), wheelF = pivot(fork, FA, mesh('wheelF'), mesh('spokeF'));
  const arm = pivot(sprung, v3(K.pivot), mesh('arm')), wheelR = pivot(arm.children[0], RA, mesh('wheelR'), mesh('spokeR'));
  const shockA = v3(K.shockBot), shockB = v3(K.shockTop); shockA.x = shockB.x = 0; const spring = pivot(sprung, shockB, mesh('spring')), stand = pivot(sprung, v3(K.stand), mesh('stand'));
  const axis = v3(K.steerDir).normalize(), restDir = shockA.clone().sub(shockB).normalize(), restLen = shockA.distanceTo(shockB), q = new THREE.Quaternion(), standAxis = new THREE.Vector3(0.93, 0, -0.36).normalize(), a = new THREE.Vector3(), b = new THREE.Vector3(), armLen = Math.hypot(RA.z - K.pivot[2], RA.y - K.pivot[1]);
  const S = { root, sprung, bars, fork, wheelF, wheelR, arm, material: M, mat, env, assets: A, key: K, glass, needle, dial, axis };
  /** pose: {steer, wheelF, wheelR, xf, xr (compression in m), kmh, stand 0..1} */
  S.pose = o => {
    const L = RA.z - FA.z; sprung.position.y = -(o.xf + o.xr) / 2; sprung.rotation.x = -(o.xf - o.xr) / L;
    bars.quaternion.setFromAxisAngle(axis, -o.steer); fork.position.copy(axis).multiplyScalar(o.xf / axis.y); wheelF.rotation.x = -o.wheelF; wheelR.rotation.x = -o.wheelR;
    const lift = Math.asin(Math.max(-0.3, Math.min(0.3, o.xr / armLen))); arm.rotation.x = -lift; a.copy(shockA); a.y -= K.pivot[1]; a.z -= K.pivot[2]; a.applyAxisAngle(b.set(1, 0, 0), -lift); a.y += K.pivot[1]; a.z += K.pivot[2]; a.sub(shockB); const len = a.length(); spring.quaternion.setFromUnitVectors(restDir, a.divideScalar(len)); S.springScale = len / restLen; spring.scale.setScalar(1);
    needle.quaternion.setFromAxisAngle(dn, 2.3562 - Math.min(1.01, Math.abs(o.kmh) / 220) * 4.7124); stand.quaternion.setFromAxisAngle(standAxis, (o.stand || 0) * 1.32);
  };
  S.pose({ steer: 0, wheelF: 0, wheelR: 0, xf: 0, xr: 0, kmh: 0, stand: 0 });
  // cheap copy that only draws into the shadow map
  const sh = new THREE.Mesh(A.parts.shadow, new THREE.MeshBasicMaterial()); sh.name = 'bike:shadow'; sh.castShadow = true; sh.frustumCulled = false; const all = A.parts.shadow.index.count; sh.onBeforeShadow = () => { sh.geometry.drawRange.start = 0; }; sh.onAfterShadow = () => { sh.geometry.drawRange.start = 1e9; }; sh.geometry.setDrawRange(1e9, all); sprung.add(sh); S.shadow = sh;
  return S;
}
