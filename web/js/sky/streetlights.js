// Street lamps: highway and median poles, LED heads clamped to electric poles, high masts, park lamps. Their glow, the light they throw (ctx.lightmap) and the
// evening start-up flicker. Which street is lit was measured from orbit (pipeline/build_lights.py); the rider's corrections (ctx.edits, kind 'light') win over that.
import * as THREE from 'three';
import { Geo, S, Pool, steelMaterial, hash, LAMP_GLSL } from '../world/infra-kit.js';
import { TILE } from '../core/chunks.js';
const GALV = '#9da3a3', HEAD = '#7f8587', CONC = '#a39c90', IRON = '#6f6a62', LENS = '#d9d6cc';
export const CCT = [[1, 0.50, 0.16], [1, 0.76, 0.48], [1, 0.92, 0.78], [0.87, 0.95, 1]];              // old sodium, warm, neutral, cool (linear)
//               height, reach of the arm, radius on the street, strength, size of the glow
export const SPEC = [{ h: 9, arm: 1.81, r: 23, k: 1.1, glow: 0.95 }, { h: 10, arm: 2.035, r: 27, k: 1.35, glow: 1.0 }, { h: 5.8, arm: 0.79, r: 15.5, k: 0.85, glow: 0.62 }, { h: 20, arm: 0.9, r: 57, k: 1.7, glow: 1.7 }, { h: 4.2, arm: 0, r: 11, k: 0.5, glow: 0.5 }];
// ------------------------------------------------------------------------------------------------------------------ models: -z = towards the road
function ledHead(g, x, y, z, k, tilt, dir = -1, near = true) { // flat die-cast LED luminaire, lens below
  const w = 0.3 * k, l = 0.62 * k, t = 0.075 * k, c = z + dir * l * 0.5, up = Math.sin(tilt) * l * 0.5; g.box(x, y + up, c, w, t, l, HEAD, S.paint, 0, -dir * tilt);
  if (near) { for (let i = -3; i <= 3; i++) g.box(x + i * 0.036 * k, y + up + t * 0.75, c + dir * 0.04 * k, 0.008 * k, t * 0.7, l * 0.6, HEAD, S.paint, 0, -dir * tilt); g.box(x, y, z + dir * 0.02, 0.1 * k, 0.09 * k, 0.16 * k, HEAD, S.paint); }
  const a = tilt * dir, q = (sx, sz) => new THREE.Vector3(x + sx * w * 0.42, y + up - t * 0.53 + sz * l * 0.44 * Math.sin(tilt) , c + dir * sz * l * 0.44); // lens, faces down
  const p = [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)]; dir < 0 ? g.quad(p[3], p[2], p[1], p[0], LENS, S.lens) : g.quad(p[0], p[1], p[2], p[3], LENS, S.lens); return a;
}
function arm(g, h, reach, dir, seg) { const z = q => dir * q * reach; return g.pipe([[0, h - 0.12, 0], [0, h + 0.18, z(0.16)], [0, h + 0.34, z(0.42)], [0, h + 0.4, z(0.72)], [0, h + 0.42, z(1)]], 0.03, seg, GALV, S.galva); }
function mast(g, h, r0, r1, seg, near) { g.cyl([0, 0, 0], [0, h, 0], r0, r1, seg, GALV, S.galva); if (!near) return g; g.box(0, 0.02, 0, 0.6, 0.36, 0.6, CONC, S.concrete).box(0, 0.215, 0, 0.36, 0.03, 0.36, GALV, S.galva); for (const x of [-0.14, 0.14]) for (const z of [-0.14, 0.14]) g.cyl([x, 0.22, z], [x, 0.3, z], 0.016, 0.016, 5, IRON, S.rust); return g.box(0, 1.05, r0 * 0.93, 0.1, 0.42, 0.03, GALV, S.galva); }
const single = near => { const g = mast(new Geo(), 9, near ? 0.085 : 0.095, 0.045, near ? 8 : 4, near); if (near) arm(g, 9, 1.55, -1, 6); else g.bar([0, 9.0, 0], [0, 9.4, -1.55], 0.06, 0.06, GALV, S.galva); ledHead(g, 0, 9.42, -1.5, 1, 0.09, -1, near); return g; };
const double = near => { const g = mast(new Geo(), 10, near ? 0.095 : 0.105, 0.05, near ? 8 : 4, near); for (const d of [-1, 1]) { if (near) arm(g, 10, 1.75, d, 6); else g.bar([0, 10, 0], [0, 10.4, 1.75 * d], 0.065, 0.065, GALV, S.galva); ledHead(g, 0, 10.42, 1.7 * d, 1.08, 0.09, d, near); } return near ? g.lathe(0, 10, 0, [[0.05, 0], [0.06, 0.08], [0.03, 0.2], [0.005, 0.3]], 8, GALV, S.galva) : g; };
const slimPole = (far = false) => far ? new Geo().cyl([0, 0, 0], [0, 9.3, 0], 0.1, 0.055, 4, GALV, S.galva, false).bar([0, 9.2, 0], [0, 9.45, -1.9], 0.09, 0.07, GALV, S.galva) : null;
const slimDouble = () => new Geo().cyl([0, 0, 0], [0, 10.3, 0], 0.11, 0.06, 4, GALV, S.galva, false).bar([0, 10.42, -2.1], [0, 10.42, 2.1], 0.09, 0.07, GALV, S.galva);
function gali(near) { // origin on the pole axis at the clamp
  const g = new Geo(); if (near) { g.box(0, 0, -0.01, 0.135, 0.04, 0.215, '#4b4844', S.galva).box(0, 0.14, -0.01, 0.13, 0.04, 0.21, '#4b4844', S.galva).pipe([[0, 0.0, -0.12], [0, 0.12, -0.2], [0, 0.27, -0.62]], 0.021, 6, GALV, S.rust).pipe([[0.03, 0.27, -0.6], [0.05, 0.1, -0.35], [0.06, 0.35, -0.08], [0.02, 0.8, -0.05]], 0.006, 3, '#1d1e20', S.rubber); } else g.bar([0, 0.05, 0], [0, 0.27, -0.62], 0.05, 0.05, GALV, S.rust);
  ledHead(g, 0, 0.28, -0.58, 0.68, 0.16, -1, near); return g;
}
function sodium(near) { // the older kind: a cast head with a glass bowl
  const g = new Geo(); if (near) g.box(0, 0, -0.01, 0.135, 0.04, 0.215, '#4b4844', S.galva).pipe([[0, 0, -0.12], [0, 0.18, -0.3], [0, 0.26, -0.62]], 0.022, 6, GALV, S.rust); else g.bar([0, 0.05, 0], [0, 0.26, -0.62], 0.05, 0.05, GALV, S.rust);
  g.box(0, 0.3, -0.82, 0.2, 0.13, 0.42, '#8a8d88', S.paint).box(0, 0.38, -0.8, 0.13, 0.06, 0.34, '#8a8d88', S.paint); const n = near ? 8 : 4; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, P = (t, r, y) => new THREE.Vector3(Math.cos(t) * 0.085 * r, y, -0.86 + Math.sin(t) * 0.14 * r); g.quad(P(a, 1, 0.235), P(b, 1, 0.235), P(b, 0.55, 0.15), P(a, 0.55, 0.15), LENS, S.lens); g.quad(P(a, 0.55, 0.15), P(b, 0.55, 0.15), P(b, 0, 0.13), P(a, 0, 0.13), LENS, S.lens); } return g;
}
function highMast(near) {
  const n = near ? 12 : 5, g = new Geo().cyl([0, 0, 0], [0, 7, 0], 0.27, 0.21, n, GALV, S.galva, false).cyl([0, 6.9, 0], [0, 13.6, 0], 0.2, 0.15, n, GALV, S.galva, false).cyl([0, 13.5, 0], [0, 20, 0], 0.145, 0.09, n, GALV, S.galva);
  if (near) { g.box(0, 0.05, 0, 1.5, 0.5, 1.5, CONC, S.concrete).box(0, 0.32, 0, 0.8, 0.04, 0.8, GALV, S.galva).box(0, 1.3, 0.27, 0.28, 0.9, 0.05, GALV, S.galva).cyl([0, 20, 0], [0, 21.2, 0], 0.012, 0.004, 5, GALV, S.galva); const p = []; for (let i = 0; i <= 14; i++) p.push([Math.cos(i / 14 * 6.2832) * 0.72, 19.5, Math.sin(i / 14 * 6.2832) * 0.72]); g.pipe(p, 0.035, 5, GALV, S.galva); g.lathe(0, 19.75, 0, [[0.2, 0], [0.28, 0.06], [0.1, 0.32], [0.01, 0.4]], 10, GALV, S.galva); }
  const m = near ? 8 : 4; for (let i = 0; i < m; i++) { const a = i / m * 6.2832, c = Math.cos(a), s = Math.sin(a), k = near ? 1 : 1.5; if (near) g.bar([c * 0.1, 19.5, s * 0.1], [c * 0.72, 19.5, s * 0.72], 0.05, 0.05, GALV, S.galva);
    const t = new THREE.Vector3(-s, 0, c).multiplyScalar(0.24 * k), out = new THREE.Vector3(c, 0, s), nrm = out.clone().multiplyScalar(0.62).add(new THREE.Vector3(0, -0.785, 0)), up = out.clone().multiplyScalar(0.785).add(new THREE.Vector3(0, 0.62, 0)).multiplyScalar(0.18 * k), o = out.clone().multiplyScalar(0.98).add(new THREE.Vector3(0, 19.38, 0));
    g.obox(o, t, up, nrm.clone().multiplyScalar(0.06), HEAD, S.paint); const f = o.clone().addScaledVector(nrm, 0.064), A = t.clone().multiplyScalar(0.88), U = up.clone().multiplyScalar(0.86); g.quad(f.clone().add(A).sub(U), f.clone().sub(A).sub(U), f.clone().sub(A).add(U), f.clone().add(A).add(U), LENS, S.lens); }
  return g;
}
function park(near) { const n = near ? 8 : 4, g = new Geo().cyl([0, -0.1, 0], [0, 3.9, 0], 0.05, 0.036, n, '#3c4a42', S.paint); if (near) g.cyl([0, -0.1, 0], [0, 0.5, 0], 0.09, 0.07, 8, '#3c4a42', S.paint).lathe(0, 3.8, 0, [[0.036, 0], [0.09, 0.06], [0.1, 0.1]], 8, '#3c4a42', S.paint); return g.lathe(0, 3.9, 0, [[0.09, 0], [0.17, 0.2], [0.18, 0.24]], n, LENS, S.lens).lathe(0, 4.13, 0, [[0.27, 0], [0.24, 0.05], [0.06, 0.13], [0, 0.14]], n, '#3c4a42', S.paint); }
// ------------------------------------------------------------------------------------------------------------------ glow: one quad per lamp for the whole city
function glowMaterial(ctx) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uViewH: { value: 720 } }]),
    vertexShader: /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aG; attribute vec4 aLamp; uniform float uViewH, uNight, uTime, fogNear; uniform vec4 uCityCut; varying vec2 vQ; varying vec3 vC; varying float vCore, vMist, vGrow;
${LAMP_GLSL}
void main() {
	vec3 to = cameraPosition - aG.xyz; float d = length( to ); vQ = position.xy * 2.0; vC = vec3( 0.0 ); vCore = vMist = 0.0; vGrow = 1.0; vec4 mvPosition = vec4( 0.0, 0.0, 1.0, 1.0 );
	if ( d > 3200.0 || uNight < 0.02 ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; }
	to /= d; float px = 2.0 * d / ( projectionMatrix[1][1] * uViewH ), size = max( aG.w, px * 2.6 ), core = size;
	vMist = smoothstep( 0.003, 0.021, fogNear ) * mix( 0.22, 1.0, smoothstep( 6.0, 32.0, d ) ); size *= vGrow = 1.0 + vMist * max( 0.0, ( 2.4 + 4.2 * sqrt( aG.w ) ) / core - 1.0 );		// in fog the light hangs in the air round the lamp: a wide halo, some 5 to 6 m to each side of a street lamp; less when one stands under it, otherwise it whitens half the picture
	float under = smoothstep( -0.42, 0.30, - to.y );				// an LED head throws its light down: little of it is seen from above
	float on = lampOn( aLamp.a, uNight, uTime ) * ( uCityCut.w < 0.001 ? 1.0 : 1.0 - uCityCut.w * ( 1.0 - smoothstep( uCityCut.z - 14.0, uCityCut.z, distance( aG.xz, uCityCut.xy ) ) ) ), near = smoothstep( 1.0, 5.0, d );
	vCore = clamp( aG.w / core, 0.0, 1.0 ); vC = aLamp.rgb * on * ( 0.12 + 0.88 * under ) * near * mix( 1.7, 1.0, vCore ) * smoothstep( 3200.0, 2300.0, d );
	mvPosition = viewMatrix * vec4( aG.xyz + to * min( size * 0.6 + 0.12, d * 0.5 ), 1.0 ); mvPosition.xy += position.xy * 2.0 * size;
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <fog_pars_fragment>
varying vec2 vQ; varying vec3 vC; varying float vCore, vMist, vGrow;
void main() {
	float R = length( vQ ); if ( R >= 1.0 ) discard; float r = min( R * vGrow, 1.0 );
	float e = 1.0 - r, halo = e * e * ( 1.15 / ( 1.0 + 55.0 * r * r ) + 0.05 ), dot_ = exp( - r * r * 5.0 ) * e;
	float air = vMist * ( 1.0 - R ) * ( 1.0 - R ) * 0.046 / ( R + 0.060 ); gl_FragColor = vec4( vC * ( mix( dot_ * 1.3, halo, vCore ) + air ), 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}` });
  m.uniforms.uNight = ctx.uniforms.uNight; m.uniforms.uTime = ctx.uniforms.uTime; m.uniforms.uCityCut = ctx.uniforms.uCityCut; return ctx.mat.glow(m);
}
// ------------------------------------------------------------------------------------------------------------------
export class StreetLights {
  constructor(ctx, L, poles) {
    this.ctx = ctx; this.L = L; this.poles = poles; this.group = new THREE.Group(); this.group.name = 'lamps'; this.group.matrixAutoUpdate = false; ctx.scene.add(this.group); const mat = steelMaterial(ctx, { lamp: true });
    const P = (g, name, shadow = false) => new Pool(this.group, g.build(), mat, { lamp: true, shadow, name });
    this.p = [[P(single(true), 'lamp single', true), P(single(false), 'lamp single mid', true), P(slimPole(true), 'lamp single far')], [P(double(true), 'lamp double', true), P(double(false), 'lamp double mid', true), P(slimDouble(), 'lamp double far')], [P(gali(true), 'gali LED'), P(gali(false), 'gali LED mid')], [P(highMast(true), 'high mast', true), P(highMast(false), 'high mast far', true)], [P(park(true), 'park lamp', true), P(park(false), 'park lamp far')], [P(sodium(true), 'gali sodium'), P(sodium(false), 'gali sodium mid')]];
    this.at = new THREE.Vector3(1e9, 0, 0); this.setAt = new THREE.Vector3(1e9, 0, 0); this.live = new Set(); this.load();
    ctx.events.on('edit', e => { if (e.kind === 'light') this.load(); }); const size = () => { if (this.gm) this.gm.uniforms.uViewH.value = ctx.renderer.getDrawingBufferSize(new THREE.Vector2()).y; }; this.size = size; ctx.events.on('resize', size); ctx.events.on('quality', size);
  }
  /** all lamps with the rider's corrections -> flat list per tile */
  load() {
    const { L, ctx } = this, n = L.x.length, lum = this.lum = Float32Array.from(L.lum), gone = new Set(), add = [];
    const near = (x, z, r) => { let b = -1, bd = r; for (let tx = Math.floor((x - r) / TILE); tx <= Math.floor((x + r) / TILE); tx++) for (let tz = Math.floor((z - r) / TILE); tz <= Math.floor((z + r) / TILE); tz++) { const t = this.index().get(tx + ',' + tz); if (t) for (let i = t[0]; i < t[0] + t[1]; i++) { if (L.type[i] === 5 || gone.has(i)) continue; const d = Math.hypot(L.x[i] - x, L.z[i] - z); if (d < bd) { bd = d; b = i; } } } return b; };
    if (this.poles) this.poles.extra.length = 0;
    for (const [key, r] of ctx.edits?.all('light') ?? []) {
      const m = /^(-?\d+)_(-?\d+)/.exec(key); if (!m) continue; const i = near(+m[1], +m[2], 3);
      if (r.removed) { if (i >= 0) { gone.add(i); lum[i] = 0; } continue; } if (r.x === undefined) { if (i >= 0) lum[i] = r.on === false ? 0 : lum[i] || 1; continue; }
      const type = r.type >= 0 && r.type <= 4 ? r.type : 2, y = ctx.ground?.at(r.x, r.z, 0).y ?? 0; let dir = r.dir; if (dir === undefined) { const q = ctx.ground?.nearest(r.x, r.z, 30); dir = q ? Math.atan2(q.x - r.x, -(q.z - r.z)) : 0; }
      add.push({ x: r.x, z: r.z, y, type, dir, lum: r.on === false ? 0 : 1 });
    }
    const T = this.byTile = new Map(), put = (o) => { const k = Math.floor(o.x / TILE) + ',' + Math.floor(o.z / TILE); (T.get(k) ?? T.set(k, []).get(k)).push(o); };
    this.all = []; for (let i = 0; i < n; i++) { const t = L.type[i]; if (t === 5 || (gone.has(i))) continue; this.all.push(this.make(L.x[i], L.y[i], L.z[i], L.dir[i], t, L.h[i], lum[i], L.cct[i], i)); }
    for (const [k, a] of add.entries()) { // a new gali lamp goes on the electric pole next to it, else it brings its own pole
      let i = -1; if (a.type === 2) { let bd = 3; const t = this.index().get(Math.floor(a.x / TILE) + ',' + Math.floor(a.z / TILE)); if (t) for (let j = t[0]; j < t[0] + t[1]; j++) { if (L.type[j] !== 5 && L.type[j] !== 2) continue; const d = Math.hypot(L.x[j] - a.x, L.z[j] - a.z); if (d < bd) { bd = d; i = j; } } if (i < 0) this.poles?.extra.push({ x: a.x, y: a.y, z: a.z, h: 6.6, dir: a.dir }); }
      this.all.push(i >= 0 ? this.make(L.x[i], L.y[i], L.z[i], a.dir, 2, L.h[i], a.lum, 3, i) : this.make(a.x, a.y, a.z, a.dir, a.type, a.type === 2 ? 6.6 : SPEC[a.type].h, a.lum, 3, 900000 + k, true));
    }
    for (const o of this.all) put(o); if (this.poles) this.poles.dirty = true; this.dirty = true; this.buildGlow(); for (const k of this.live) this.pool(k);
  }
  index() { if (!this.ix) { this.ix = new Map(); const t = this.L.tiles; for (let q = 0; q < t.length; q += 4) this.ix.set(t[q] + ',' + t[q + 1], [t[q + 2], t[q + 3]]); } return this.ix; }
  /** one lamp: foot, heading, where the head sits, colour x strength, its own seed */
  make(x, y, z, dir, type, h, lum, cct, i, own = false) {
    const s = SPEC[type], c = CCT[cct] ?? CCT[2], k = lum * (0.92 + 0.16 * hash(i + 500)); let bx = x, bz = z, by = y; const o = { x, y, z, dir, type, cct, i, h, seed: 0.0001 + 0.9998 * hash(i * 5 + 77), r: c[0] * k, g: c[1] * k, b: c[2] * k, k };
    if (type === 2) { const P = this.poles, m = o.m = Math.min(5.3 + 0.7 * hash(i + 600), h - 1.05); if (P && !own) { bx += P.leanX(i) * m; bz += P.leanZ(i) * m; } by += m; o.bx = bx; o.by = by; o.bz = bz; o.hy = by + 0.26; } else o.hy = y + (type === 3 ? 19.3 : type === 4 ? 4.0 : h + 0.38);
    const a = type < 2 ? s.arm * h / s.h : type === 2 && cct === 0 ? 0.86 : s.arm; /* the middle of the lens: a shorter pole has a shorter arm, the old sodium head another shape */ o.hx = bx + Math.sin(dir) * a * (type === 3 ? 0 : 1); o.hz = bz - Math.cos(dir) * a * (type === 3 ? 0 : 1); return o;
  }
  refill(cx, cz) {
    const Q = this.ctx.settings.quality, f = Q === 'low' ? 0.6 : Q === 'medium' ? 0.8 : 1, R = 1500 * f, p = this.p; for (const l of p) for (const q of l) q.begin();
    for (let tx = Math.floor((cx - R) / TILE); tx <= Math.floor((cx + R) / TILE); tx++) for (let tz = Math.floor((cz - R) / TILE); tz <= Math.floor((cz + R) / TILE); tz++) {
      const l = this.byTile.get(tx + ',' + tz); if (l) for (const o of l) {
        const d = Math.hypot(o.x - cx, o.z - cz); if (d > R) continue; const t = o.type; let q, i;
        if (t === 2) { if (d > 300 * f) continue; q = p[o.cct === 0 ? 5 : 2][d < 62 ? 0 : 1]; i = q.put(o.bx, o.by, o.bz, o.dir); }
        else if (t === 3) { q = p[3][d < 170 ? 0 : 1]; i = q.put(o.x, o.y, o.z, o.dir); } else if (t === 4) { if (d > 420 * f) continue; q = p[4][d < 70 ? 0 : 1]; i = q.put(o.x, o.y, o.z, o.dir); }
        else { q = p[t][d < 85 ? 0 : d < 400 ? 1 : 2]; i = q.put(o.x, o.y, o.z, o.dir, o.h / (t ? 10 : 9)); }
        q.light(i, o.r, o.g, o.b, o.seed);
      }
    }
    for (const l of p) for (const q of l) q.end();
  }
  /** light pools of one tile */
  pool(key) {
    const a = []; for (const o of this.byTile.get(key) ?? []) { if (o.k < 0.05) continue; const s = SPEC[o.type], c = o.type === 1 ? [o.x, o.z] : [o.hx, o.hz]; a.push(c[0], o.hy - 0.1, c[1], o.r * s.k, o.g * s.k, o.b * s.k, s.r * (0.9 + 0.1 * Math.min(o.k, 1.4))); }
    this.ctx.lightmap.set('lamps:' + key, a);
  }
  pools(cx, cz) {
    const R = 585, want = new Set(); for (let tx = Math.floor((cx - R) / TILE); tx <= Math.floor((cx + R) / TILE); tx++) for (let tz = Math.floor((cz - R) / TILE); tz <= Math.floor((cz + R) / TILE); tz++) { const k = tx + ',' + tz; if (this.byTile.has(k)) want.add(k); }
    for (const k of this.live) if (!want.has(k)) { this.ctx.lightmap.clear('lamps:' + k); this.live.delete(k); } for (const k of want) if (!this.live.has(k)) { this.live.add(k); this.pool(k); }
  }
  buildGlow() {
    const G = [], C = []; for (const o of this.all) { if (o.k < 0.05) continue; const s = SPEC[o.type], n = o.type === 1 ? [[o.hx, o.hz], [2 * o.x - o.hx, 2 * o.z - o.hz]] : [[o.hx, o.hz]]; for (const [x, z] of n) { G.push(x, o.hy + (o.type === 2 && o.cct === 0 ? -0.08 : 0.03), z, s.glow); C.push(o.r * 2.2, o.g * 2.2, o.b * 2.2, o.seed); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aG', new THREE.InstancedBufferAttribute(new Float32Array(G), 4)); g.setAttribute('aLamp', new THREE.InstancedBufferAttribute(new Float32Array(C), 4)); g.instanceCount = G.length / 4;
    if (this.glow) { this.glow.geometry.dispose(); this.glow.geometry = g; return; } this.gm = glowMaterial(this.ctx); this.glow = new THREE.Mesh(g, this.gm); this.glow.name = 'lamp glow'; this.glow.frustumCulled = false; this.glow.matrixAutoUpdate = false; this.glow.renderOrder = 5; this.group.add(this.glow); this.size?.();
  }
  update() {
    const p = this.ctx.debugCam ? this.ctx.debugCam.pos : this.ctx.player.pos, d = (a, r) => { const x = p.x - a.x, z = p.z - a.z; return x * x + z * z > r * r; }; if (this.gm.uniforms.uViewH.value === 720) this.size();
    if (this.dirty || d(this.at, 9)) { this.dirty = false; this.at.copy(p); this.refill(p.x, p.z); } if (d(this.setAt, 45)) { this.setAt.copy(p); this.pools(p.x, p.z); } this.glow.visible = this.ctx.night > 0.02;
  }
  /** lamp nearest to a point, for the "add / remove lamp" tool: {x, z, type, lit, i} or null */
  nearest(x, z, r = 6) { let b = null, bd = r; for (let tx = -1; tx <= 1; tx++) for (let tz = -1; tz <= 1; tz++) for (const o of this.byTile.get((Math.floor(x / TILE) + tx) + ',' + (Math.floor(z / TILE) + tz)) ?? []) { const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; b = { x: o.x, z: o.z, type: o.type, lit: o.k > 0.05, i: o.i }; } } return b; }
}
export async function create(ctx) { const L = ctx.data.lights; if (!L) { console.info('lights: no lights.pack'); return {}; } return new StreetLights(ctx, L, ctx.modules.infra?.poles); }
