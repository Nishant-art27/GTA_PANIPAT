// Dust, water and crumbs of earth for the moments of the city (khudai, dangal): small pictures that face the camera, one draw call, a few hundred at most, moved on the processor.
import * as THREE from 'three';
const { min, max, random } = Math; export const DUST = 0, WATER = 1, CLOD = 2, MIST = 3;
export function spray(ctx, name, MAX = 520) {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.setAttribute('position', b.attributes.position); const at = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }, A = at('iP'), C = at('iC'), V = at('iV'); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uL: { value: 1 } }, vertexShader: /* glsl */`
attribute vec4 iP, iC, iV; varying vec2 vU; varying vec4 vC; varying float vK; // iP = place, size; iC = colour, strength; iV = speed, kind
void main() { vU = position.xy * 2.0; vC = iC; vK = iV.w; vec4 m = modelViewMatrix * vec4( iP.xyz, 1.0 ); vec2 p = position.xy * iP.w; if ( vK > 0.5 && vK < 1.5 ) { vec2 d = ( modelViewMatrix * vec4( iV.xyz, 0.0 ) ).xy; float l = length( d ); d = l > 0.01 ? d / l : vec2( 0.0, 1.0 ); p = d * position.y * ( iP.w + 0.045 * l ) + vec2( d.y, - d.x ) * position.x * iP.w; } m.xy += p; gl_Position = projectionMatrix * m; }`, fragmentShader: /* glsl */`
varying vec2 vU; varying vec4 vC; varying float vK; uniform float uL;
void main() { float r = length( vU ), a = vC.a; if ( vK > 0.5 && vK < 1.5 ) a *= smoothstep( 1.0, 0.2, r ); else if ( vK > 1.5 && vK < 2.5 ) a *= smoothstep( 0.95, 0.75, r ); else a *= smoothstep( 1.0, 0.1, r ) * ( 0.75 + 0.25 * sin( vU.x * 5.0 + vC.a * 40.0 ) * sin( vU.y * 4.0 + 1.0 ) ); if ( a < 0.004 ) discard; gl_FragColor = vec4( vC.rgb * uL * ( vK > 1.5 && vK < 2.5 ? 0.75 + 0.35 * vU.y : 1.0 ), a ); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4; mesh.name = name; ctx.scene.add(mesh); { const s = new THREE.Mesh(g.clone(), m); s.geometry.instanceCount = 1; ctx.warm?.(s); } const list = [];
  return { mesh, get n() { return list.length; },
    /** one more: kind, place, speed, size, strength 0..1, seconds, colour [r, g, b] (linear), grows by m/s */
    add(k, x, y, z, vx, vy, vz, s, a, life, c, grow = 0) { if (list.length >= MAX) list.shift(); list.push({ k, x, y, z, vx, vy, vz, s, a, life, c, grow, t: 0 }); },
    clear() { list.length = 0; },
    update(dt, floor = 0) {
      let n = 0; const o = mesh.position; for (let i = list.length - 1; i >= 0; i--) { const d = list[i]; if ((d.t += dt) > d.life) { list[i] = list[list.length - 1]; list.pop(); continue; } if (d.k === WATER || d.k === CLOD) { d.vy -= 9.8 * dt; if (d.y < floor + 0.03 && d.vy < 0) { if (d.k === WATER) { d.t = d.life; continue; } d.vx = d.vy = d.vz = 0; d.y = floor + 0.03; } } else { const f = max(0, 1 - 1.6 * dt); d.vx *= f; d.vz *= f; d.vy *= max(0, 1 - 1.1 * dt); } d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.s += d.grow * dt; }
      if (list.length) { o.set(list[0].x, 0, list[0].z); for (const d of list) { const f = d.t / d.life, a = d.k === WATER ? d.a * min(1, f * 12) : d.k === CLOD ? min(1, (1 - f) * 5) : d.a * min(1, f * 7) * (1 - f) ** 1.3; A.array[4 * n] = d.x - o.x; A.array[4 * n + 1] = d.y; A.array[4 * n + 2] = d.z - o.z; A.array[4 * n + 3] = d.s; C.array[4 * n] = d.c[0]; C.array[4 * n + 1] = d.c[1]; C.array[4 * n + 2] = d.c[2]; C.array[4 * n + 3] = a; V.array[4 * n] = d.vx; V.array[4 * n + 1] = d.vy; V.array[4 * n + 2] = d.vz; V.array[4 * n + 3] = d.k; n++; } for (const a of [A, C, V]) { a.clearUpdateRanges(); a.addUpdateRange(0, 4 * n); a.needsUpdate = true; } m.uniforms.uL.value = 0.75 * (1 - (ctx.night ?? 0)) + 0.045; }
      mesh.visible = n > 0; g.instanceCount = n;
    } };
}
/** colours of the dust and of the water, linear */
export const EARTH = [0.50, 0.38, 0.25], DROP = [0.72, 0.80, 0.86], SOILC = [0.16, 0.10, 0.055]; export const rnd = (a, b) => a + (b - a) * random();
