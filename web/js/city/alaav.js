// The small fires at the roadside on winter evenings and early mornings. Wood, ash and the men around them are placed by traffic/life.js; here are the flames, the sparks, the light that flickers on the ground, the light on the walls (light map) and the crackling.
// All fires are one draw call: three flames, a glow on the ground and a few sparks each, moved by the graphics card.
import * as THREE from 'three'; import { act } from '../traffic/gestures.js';
const { sin, cos, min, max, hypot, random, floor, exp } = Math, MAX = 9, PER = 14, RATE = 24000;
export function create(ctx, all) {
  const P = ctx.player, q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); const at = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * PER * 4), 4); g.setAttribute(n, a); return a; }, A = at('iA'), B = at('iB'); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: { value: 0 }, uPx: { value: 700 } }, vertexShader: /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 iA, iB; uniform float uT, uPx; varying vec2 vQ; varying vec4 vF; // iA = place, seed; iB = 0 flame 1 ground 2 spark, size, number, strength
void main() { vec2 p = position.xy; vec3 W; vQ = p; vF = vec4( iB.x, iA.w, iB.z, iB.w ); vec4 mvPosition;
	if ( iB.x < 0.5 ) { vec2 d = normalize( cameraPosition.xz - iA.xz ), r = vec2( d.y, - d.x ); float o = iB.z - 1.0; W = iA.xyz + vec3( r.x * ( o * 0.17 + p.x * 0.30 ) + d.x * 0.06 * o, 0.05 + ( p.y * 0.5 + 0.5 ) * ( 0.95 - 0.18 * abs( o ) ), r.y * ( o * 0.17 + p.x * 0.30 ) + d.y * 0.06 * o ) * vec3( iB.y, iB.y, iB.y ); mvPosition = viewMatrix * vec4( W, 1.0 ); }
	else if ( iB.x < 1.5 ) { W = iA.xyz + vec3( p.x * iB.y, 0.035, p.y * iB.y ); mvPosition = viewMatrix * vec4( W, 1.0 ); }
	else { float T = 1.0 + 1.4 * fract( iA.w * 7.31 + iB.z * 0.37 ), n = uT / T + iB.z * 0.618 + iA.w, u = fract( n ), b = floor( n ), r1 = fract( sin( b * 12.99 + iA.w * 78.2 + iB.z ) * 43758.5 ), r2 = fract( sin( b * 39.35 + iA.w * 11.1 + iB.z * 3.0 ) * 43758.5 );
		W = iA.xyz + vec3( ( r1 - 0.5 ) * ( 0.25 + 0.9 * u ) + 0.07 * sin( u * 9.0 + r1 * 40.0 ), 0.35 + 1.9 * u * ( 0.5 + 0.7 * r2 ), ( r2 - 0.5 ) * ( 0.25 + 0.9 * u ) + 0.07 * cos( u * 8.0 + r2 * 40.0 ) ); mvPosition = viewMatrix * vec4( W, 1.0 ); mvPosition.xy += p * max( 0.008, 1.3 * - mvPosition.z / uPx ); vF.w *= ( 1.0 - u ) * step( r1, 0.55 ) * min( 1.0, 9.0 / - mvPosition.z ); }
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`, fragmentShader: /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform float uT; varying vec2 vQ; varying vec4 vF; float h2( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() { vec3 c; float k = vF.w * ( 0.86 + 0.14 * sin( uT * 11.0 + vF.y * 50.0 ) * sin( uT * 7.3 + vF.y * 20.0 ) );
	if ( vF.x < 0.5 ) { float y = vQ.y * 0.5 + 0.5, s = vF.y * 37.0 + vF.z * 9.0, n = 0.6 * n2( vec2( vQ.x * 1.9 + s, y * 2.1 - uT * 2.2 ) ) + 0.4 * n2( vec2( vQ.x * 4.6 - s, y * 4.8 - uT * 4.1 ) ), w = 0.74 * ( 1.0 - 0.80 * y ) * smoothstep( - 0.02, 0.12, y ), x = abs( vQ.x + ( n - 0.5 ) * 0.95 * y ), d = smoothstep( w, w * 0.12, x ) * ( 1.0 - smoothstep( 0.30, 0.92, y + ( n - 0.45 ) * 0.95 ) ); c = mix( vec3( 1.0, 0.16, 0.015 ), vec3( 1.0, 0.62, 0.20 ), smoothstep( 0.15, 0.85, d ) ) * d * 1.9; }
	else if ( vF.x < 1.5 ) { float r = length( vQ ); c = vec3( 1.0, 0.36, 0.09 ) * exp( - r * r * 5.5 ) * ( 1.0 - r * r ) * step( r, 1.0 ) * 0.30; }
	else { float r = length( vQ ); c = vec3( 1.0, 0.45, 0.12 ) * smoothstep( 1.0, 0.1, r ) * 2.4; }
	gl_FragColor = vec4( c * k, 1.0 );
	#include <fog_fragment>
}` });
  ctx.mat.glow(m); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'alaav'; mesh.renderOrder = 11; mesh.visible = false; ctx.scene.add(mesh);
  let t = 0, look = 0, list = [], key = '', buf = null, warm = 0, told = -1e9; const flare = new Map();
  /** wood that burns: a low rustle and dry cracks */
  function crackle(ac) { const n = RATE * 5, d = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = random() * 2 - 1; a += (w - a) * 0.06; b += (a - b) * 0.02; d[i] = (a - b) * 0.35 * (0.7 + 0.3 * sin(i / RATE * 2.51327)); } for (let k = 0; k < 46; k++) { const i0 = floor(random() * n), s = 0.15 + 0.75 * random() ** 3, f = 0.25 + 0.6 * random(); let y = 0; for (let j = 0; j < 900; j++) { y += ((random() * 2 - 1) - y) * f; d[(i0 + j) % n] += y * s * exp(-j / (70 + 160 * f)); } } let p = 0; for (const v of d) p = max(p, Math.abs(v)); for (let i = 0; i < n; i++) d[i] *= 0.7 / p; const o = ac.createBuffer(1, n, RATE); o.copyToChannel(d, 0); return o; }
  function survey() {
    const L = ctx.modules.traffic?.life; list = (L?.near ?? []).filter(o => o.n === 'alaav' && hypot(o.x - P.pos.x, o.z - P.pos.z) < 175).sort((a, b) => hypot(a.x - P.pos.x, a.z - P.pos.z) - hypot(b.x - P.pos.x, b.z - P.pos.z)).slice(0, MAX); let n = 0;
    for (const o of list) { const big = o.big ??= 0.85 + 0.45 * ((o.seed * 7.7) % 1); for (let k = 0; k < PER; k++, n++) { A.array.set([o.x, o.y, o.z, o.seed], 4 * n); B.array.set(k < 3 ? [0, big, k, 1] : k === 3 ? [1, 3.4 * big, 0, 1] : [2, 1, k, 1], 4 * n); } } g.instanceCount = n; mesh.visible = n > 0; A.needsUpdate = B.needsUpdate = true;
    const K = list.map(o => (o.x | 0) + ',' + (o.z | 0)).sort().join(' '); if (K !== key) { key = K; if (list.length) ctx.lightmap.set('alaav', list.flatMap(o => [o.x, o.y + 0.55, o.z, 1.15, 0.50, 0.15, 6.5])); else ctx.lightmap.clear('alaav'); }
  }
  return { get fires() { return list; }, update(dt) {
    t += dt; m.uniforms.uT.value = t % 3600; if ((look -= dt) <= 0) { look = 0.5; m.uniforms.uPx.value = ctx.renderer.domElement.height * ctx.camera.projectionMatrix.elements[5] / 2; survey(); } const mix = ctx.settings?.mute ? null : ctx.modules.sound?.mix, near = list[0]; if (mix?.ac && (near || mix.loops.has('alaav'))) { buf ??= crackle(mix.ac); const d = near ? hypot(near.x - P.pos.x, near.z - P.pos.z) : 99; mix.loop('alaav', buf, near?.x ?? 0, 0.5, near?.z ?? 0, near ? 0.5 * max(0, 1 - d / 28) : 0, 7000); }
    if (!near) return; const d = hypot(near.x - P.pos.x, near.z - P.pos.z), sp = hypot(P.vel.x, P.vel.z), L = ctx.modules.traffic.life; // stand by it and get warm; ride through it and hear about it
    if (P.mode === 'walk' && d < 2.3 && sp < 0.4) { if ((warm += dt) > 2 && t - told > 400) { told = t; ctx.events.emit('toast', 'Haath sek lo. Thand ghani hai aaj'); ctx.events.emit('moment', { kind: 'alaav', x: near.x, z: near.z }); } } else warm = 0;
    if (P.mode !== 'walk' && d < 0.75 && sp > 2 && t - (near.hitT ?? -9) > 6) { near.hitT = t; ctx.events.emit('sfx', { name: 'clatter', x: near.x, y: 0.3, z: near.z, gain: 0.5 }); ctx.events.emit('moment', { kind: 'alaav hit', x: near.x, z: near.z }); ctx.events.emit('toast', 'Alaav ke upar se bike nikal di!'); for (const o of L.near) if (o.kind && o.fire === 1 && hypot(o.x - near.x, o.z - near.z) < 3) act(o, 'angry', 4, L.t); }
  } }; void flare; void cos; void min; void all;
}
