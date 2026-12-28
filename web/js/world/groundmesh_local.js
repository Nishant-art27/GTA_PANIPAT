// A 512 m window around the rider at 0.5 m per pixel, drawn on the GPU from the real footprints, roads and trees. The ground shader reads it for everything fine grained.
// R nearness to a house wall (1 at the wall, 0 at 6 m) | G nearness to the road (1 on it, 0 at 8 m from its edge) | B crown shade | A 1 = park path, forecourt; up to 0.45 = paved apron in front of houses and shops, paved strip along a road
// A second, finer window (256 m at 0.25 m per pixel) says whose front this is: every house paves the ground before its door by itself. R which house (over .5: with shops) | G direction of its wall | B metres to the nearer end of its front (below .5: the end where the direction starts) | A 1 = a front
import * as THREE from 'three';
import { pavedStrips } from './roads_geo.js';
const PLOT = 256, SIZE = 512, PX = 1024, T = 250, CAP = 90000;
// Which forecourt a house number gets (the same formula as frontKind() in groundmesh.js). By mapped land use: industry has concrete or bare earth, commerce concrete or pavers, no chequered tiles
const kindOf = n => { const k = ((1 + n) / 255 * 37.31 + .13) % 1; return k < .33 ? 0 : k < .60 ? 1 : k < .70 ? 2 : k < .77 ? 3 : 4; }, only = (...k) => Array.from({ length: 125 }, (_, n) => n).filter(n => k.includes(kindOf(n))), YARD = { 2: only(0, 1), 3: only(0, 4) }, yard = (n, zone) => { const l = YARD[zone]; return l ? l[n % l.length] : n; };
export class LocalMap {
  constructor(ctx, trees) {
    this.ctx = ctx; this.trees = trees; this.cache = new Map(); this.extra = new Map(); this.centre = new THREE.Vector2(1e9, 1e9); this.uniform = { value: new THREE.Vector4(0, 0, 1 / SIZE, 0) };
    const o = { depthBuffer: false, stencilBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.rt = [new THREE.WebGLRenderTarget(PX, PX, o), new THREE.WebGLRenderTarget(PX, PX, o)]; this.tex = { value: this.rt[0].texture }; this.front = 0;
    this.a = new Float32Array(CAP * 4); this.b = new Float32Array(CAP * 2); const g = this.geo = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(this.b, 2).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    this.uC = { value: new THREE.Vector2() };
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uC: this.uC },
      vertexShader: `attribute vec4 iA; attribute vec2 iB; uniform vec2 uC; varying vec2 vP; varying vec4 vA; varying vec2 vB;
        void main(){ vec2 d = iA.zw - iA.xy; float l = max(length(d), 1e-3); d /= l; float r = iB.x + (iB.y < .5 ? 6. : iB.y < 1.5 ? 8. : iB.y > 3.5 ? 0. : .5); vec2 n = vec2(-d.y, d.x), p = mix(iA.xy - d * r, iA.zw + d * r, position.x * .5 + .5) + n * r * position.y; vP = p; vA = iA; vB = iB; gl_Position = vec4((p - uC) / ${(SIZE / 2).toFixed(1)}, 0., 1.); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vA; varying vec2 vB; void main(){ vec2 e = vA.zw - vA.xy, q = vP - vA.xy; float d = length(q - e * clamp(dot(q, e) / max(dot(e, e), 1e-4), 0., 1.));
        gl_FragColor = vB.y < .5 ? vec4(1. - d / 6., 0., 0., 0.) : vB.y < 1.5 ? vec4(0., clamp(1. - (d - vB.x) / 8., 0., 1.), 0., vB.y > 1.01 ? .45 * smoothstep(.4, -.1, d - vB.x - (vB.y - 1.) * 10.) : 0.) : vB.y < 2.5 ? vec4(0., 0., smoothstep(vB.x * 1.1, vB.x * .35, d), 0.) : vB.y < 3.5 ? vec4(0., 0., 0., smoothstep(vB.x + .25, vB.x - .25, d)) : vec4(0., 0., 0., .45 * smoothstep(vB.x, vB.x - 1.6, d)); }` });
    this.scene = new THREE.Scene(); const q = new THREE.Mesh(g, m); q.frustumCulled = false; this.scene.add(q); this.cam = new THREE.OrthographicCamera(); this.job = null;
    this.prt = new THREE.WebGLRenderTarget(PX, PX, { ...o, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.plotTex = { value: this.prt.texture }; this.plotUniform = { value: new THREE.Vector4(0, 0, 1 / PLOT, 0) }; this.plotAt = new THREE.Vector2(1e9, 1e9); this.uP = { value: new THREE.Vector2() };
    const near = ctx.renderer.state.buffers.depth.getReversed() ? '1. - d / 16.' : 'd / 16.', pm = new THREE.ShaderMaterial({ blending: THREE.NoBlending, uniforms: { uC: this.uP }, // the nearest wall wins, so the border between two fronts runs square from the wall
      vertexShader: `attribute vec4 iA; attribute vec2 iB; uniform vec2 uC; varying vec2 vP; varying vec4 vA; varying vec2 vB;
        void main(){ vec2 d = iA.zw - iA.xy; float l = max(length(d), 1e-3); d /= l; float r = 8.; vec2 n = vec2(-d.y, d.x), p = mix(iA.xy - d * r, iA.zw + d * r, position.x * .5 + .5) + n * r * position.y; vP = p; vA = iA; vB = iB; gl_Position = iB.y > .001 && iB.y < .5 ? vec4((p - uC) / ${(PLOT / 2).toFixed(1)}, .5, 1.) : vec4(3., 3., .5, 1.); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vA; varying vec2 vB; void main(){ vec2 e = vA.zw - vA.xy, q = vP - vA.xy; float d = length(q - e * clamp(dot(q, e) / max(dot(e, e), 1e-4), 0., 1.)); if (d > 8.) discard; gl_FragDepth = ${near}; float an = atan(e.y, e.x), L = length(e), u = dot(q, e) / max(L, 1e-3); if (an < 0. || an > 3.1415) u = L - u; float g = u < L - u ? -u : L - u; gl_FragColor = vec4(vB.y / .49, fract(an / 3.14159265 + 1.), u < -.2 || u > L + .2 ? 0. : clamp(.5 + g / 16., 0., 1.), 1.); }` });
    this.plotScene = new THREE.Scene(); const pq = new THREE.Mesh(g, pm); pq.frustumCulled = false; this.plotScene.add(pq);
    const R = ctx.data.roads.edges, paved = pavedStrips(R), by = this.roadsBy = new Map(); R.forEach((e, i) => { const p = e.pts; for (let k = 0; k + 5 < p.length; k += 3) { if (Math.min(p[k + 1], p[k + 4]) > 1.5) continue; /* the foot of a ramp counts as well: grass is up to a metre high and came through its asphalt */ const x0 = Math.floor((Math.min(p[k], p[k + 3]) - 12) / T), x1 = Math.floor((Math.max(p[k], p[k + 3]) + 12) / T), z0 = Math.floor((Math.min(p[k + 2], p[k + 5]) - 12) / T), z1 = Math.floor((Math.max(p[k + 2], p[k + 5]) + 12) / T); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const key = x + ',' + z; (by.get(key) ?? by.set(key, []).get(key)).push(p[k], p[k + 2], p[k + 3], p[k + 5], e.w / 2, 1 + paved[i] / 10); } } }); // type 1.26 = road with a paved strip of 2.6 m on both sides
    const B = ctx.data.buildings, bt = this.bTiles = new Map(); for (let i = 0; i < B.tiles.length; i += 4) bt.set(B.tiles[i] + ',' + B.tiles[i + 1], [B.tiles[i + 2], B.tiles[i + 3]]);
  }
  /** more shapes: key -> flat [ax,az,bx,bz,halfWidth,type]  type 3 = path/paving */
  set(key, arr) { this.extra.set(key, arr); this.centre.x = 1e9; }
  tile(key) {
    let c = this.cache.get(key); if (c) return c; const B = this.ctx.data.buildings, v = [], t = this.bTiles.get(key);
    if (t) for (let i = t[0]; i < t[0] + t[1]; i++) { const s = B.start[i], e = B.start[i + 1]; for (let a = s, b = e - 1; a < e; b = a++) { const f = B.edge[b], x0 = B.xy[2 * b], z0 = B.xy[2 * b + 1], x1 = B.xy[2 * a], z1 = B.xy[2 * a + 1], l = Math.hypot(x1 - x0, z1 - z0), n = f & 1 || B.kind[i] > 1 || l < 10.5 ? 1 : Math.round(l / 7); // a long wall is a row of houses (as in buildings_gen.js), each with its own front
        for (let k = 0; k < n; k++) v.push(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n, x0 + (x1 - x0) * (k + 1) / n, z0 + (z1 - z0) * (k + 1) / n, 0, f & 1 ? 0 : 0.49 * ((1 + yard(((B.seed[i] >>> 3) + k * 47) % 125, B.zone?.[i])) / 255 + (f & 4 ? 0.5 : 0)));
        if (f & 14 && B.h[i] > 2) v.push(B.xy[2 * b], B.xy[2 * b + 1], B.xy[2 * a], B.xy[2 * a + 1], (f & 4 ? 8.5 : f & 2 ? 6 : 3) + (B.flags[i] & 4 ? 2.5 : 0), 4); } }
    const r = this.roadsBy.get(key); if (r) for (const x of r) v.push(x); this.trees?.(key, v);
    if (this.cache.size > 60) this.cache.delete(this.cache.keys().next().value); this.cache.set(key, c = Float32Array.from(v)); return c;
  }
  invalidate(key) { key ? this.cache.delete(key) : this.cache.clear(); this.centre.x = 1e9; }
  #draw(target, scene, depth) {
    const r = this.ctx.renderer, old = r.getRenderTarget(), sh = r.shadowMap.autoUpdate, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), ac = r.autoClear; r.shadowMap.autoUpdate = false; r.setRenderTarget(target); r.setClearColor(0, 0); r.clear(true, depth, false); r.autoClear = false; r.render(scene, this.cam); r.autoClear = ac; r.setRenderTarget(old); r.setClearColor(cc, ca); r.shadowMap.autoUpdate = sh;
  }
  /** whose front is where: only one draw, from the shapes that are already on the graphics card */
  plots(pos, force) {
    if (this.uniform.value.w < 1 || !force && Math.max(Math.abs(pos.x - this.plotAt.x), Math.abs(pos.z - this.plotAt.y)) < 32) return; const cx = Math.round(pos.x / 8) * 8, cz = Math.round(pos.z / 8) * 8;
    this.uP.value.set(cx, cz); this.#draw(this.prt, this.plotScene, true); this.plotUniform.value.set(cx - PLOT / 2, cz - PLOT / 2, 1 / PLOT, 1); this.plotAt.set(cx, cz);
  }
  update(pos) {
    if (!this.job) { this.plots(pos); if (Math.max(Math.abs(pos.x - this.centre.x), Math.abs(pos.z - this.centre.y)) < 88) return;
      const cx = Math.round(pos.x / 16) * 16, cz = Math.round(pos.z / 16) * 16, L = [], h = SIZE / 2 + 8; for (let x = Math.floor((cx - h) / T); x <= Math.floor((cx + h) / T); x++) for (let z = Math.floor((cz - h) / T); z <= Math.floor((cz + h) / T); z++) L.push(x + ',' + z); this.job = { cx, cz, L, n: 0, first: this.uniform.value.w === 0 }; }
    const j = this.job, t0 = performance.now(), h = SIZE / 2 + 8;
    while (j.L.length) { const c = this.tile(j.L.pop()); for (let i = 0; i < c.length && j.n < CAP; i += 6) { const r = c[i + 4] + 8; if (Math.max(c[i], c[i + 2]) + r < j.cx - h || Math.min(c[i], c[i + 2]) - r > j.cx + h || Math.max(c[i + 1], c[i + 3]) + r < j.cz - h || Math.min(c[i + 1], c[i + 3]) - r > j.cz + h) continue; const n = j.n++; this.a[4 * n] = c[i]; this.a[4 * n + 1] = c[i + 1]; this.a[4 * n + 2] = c[i + 2]; this.a[4 * n + 3] = c[i + 3]; this.b[2 * n] = c[i + 4]; this.b[2 * n + 1] = c[i + 5]; } if (!j.first && performance.now() - t0 > 1.2) return; }
    for (const c of this.extra.values()) for (let i = 0; i < c.length && j.n < CAP; i += 6) { if (Math.abs(c[i] - j.cx) > h + 60 || Math.abs(c[i + 1] - j.cz) > h + 60) continue; const n = j.n++; this.a.set([c[i], c[i + 1], c[i + 2], c[i + 3]], 4 * n); this.b[2 * n] = c[i + 4]; this.b[2 * n + 1] = c[i + 5]; }
    const g = this.geo, A = g.attributes.iA, Bb = g.attributes.iB; A.clearUpdateRanges(); Bb.clearUpdateRanges(); A.addUpdateRange(0, j.n * 4); Bb.addUpdateRange(0, j.n * 2); A.needsUpdate = Bb.needsUpdate = true; g.instanceCount = j.n; this.uC.value.set(j.cx, j.cz);
    const k = this.front ^= 1; this.#draw(this.rt[k], this.scene, false);
    this.tex.value = this.rt[k].texture; this.uniform.value.set(j.cx - SIZE / 2, j.cz - SIZE / 2, 1 / SIZE, 1); this.centre.set(j.cx, j.cz); this.job = null; this.plots(pos, true);
  }
}
