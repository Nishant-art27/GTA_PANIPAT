// High-voltage lines: lattice towers exactly where OpenStreetMap has them (power=tower), conductors hanging between them.
// Heights are typical for the voltage (132 / 220 / 400 kV); the map does not say more. Near towers are real lattice, far ones cards drawn from the same bars.
import * as THREE from 'three';
import { Geo, S, Pool, WireSet, steelMaterial, wireMaterial, hash } from './infra-kit.js';
const CELL = 1000;                                    // conductors are merged per square kilometre: few draw calls
const GALV = '#959b9b', PORC = '#6a4030', NEAR = 240;
// H height, b half width at the foot, w at the waist (height hw), t at the top, str insulator string, arms [height, reach, sides -1 | 1 | 0 both]
const KIND = {
  0: { H: 24, b: 1.9, hw: 14.5, w: 0.62, t: 0.42, str: 1.5, arms: [[15.2, 3.2, -1], [17.6, 3.2, 1], [20, 2.9, -1]] },
  1: { H: 29, b: 2.5, hw: 15.5, w: 0.9, t: 0.5, str: 1.5, arms: [[16.4, 3.7, 0], [20.2, 3.6, 0], [24, 3.4, 0]] },
  2: { H: 31, b: 2.8, hw: 18, w: 0.9, t: 0.55, str: 2.3, arms: [[19, 4.6, -1], [22.4, 4.6, 1], [25.8, 4.2, -1]] },
  3: { H: 36, b: 3.4, hw: 19, w: 1.2, t: 0.65, str: 2.3, arms: [[20, 5.4, 0], [25, 5.2, 0], [30, 5, 0]] },
  4: { H: 38, b: 4.4, hw: 25, w: 1.5, t: 1.2, str: 3.7, arms: [[31.5, 11, 0]], delta: true },
  5: { H: 47, b: 4.8, hw: 25, w: 1.7, t: 0.9, str: 3.7, arms: [[26.5, 8, 0], [33.5, 7.8, 0], [40.5, 7.4, 0]] },
};
/** -> {bars:[a,b,size]*, hang:[x,y]*, top:[x,y]} in metres: x across the line, z along it */
function tower(k) {
  const q = KIND[k], bars = [], hang = [], P = (x, y, z) => [x, y, z], wid = y => y < q.hw ? q.b + (q.w - q.b) * y / q.hw : q.w + (q.t - q.w) * (y - q.hw) / (q.H - q.hw); let y = 0; const lv = [0], big = k > 2 ? 0.17 : 0.13, thin = k > 2 ? 0.09 : 0.075;
  const body = q.H - (q.arms.length > 1 ? (k > 2 ? 3.4 : 2.6) : 0); while (y < body - 0.6) { y = Math.min(body, y + Math.max(1.35, wid(y) * 1.75)); if (body - y < 0.8) y = body; lv.push(y); }
  for (let i = 0; i + 1 < lv.length; i++) {
    const a = lv[i], b = lv[i + 1], A = wid(a), B = wid(b); for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bars.push([P(sx * A, a, sz * A), P(sx * B, b, sz * B), big]);
    for (const s of [-1, 1]) bars.push([P(-A, a, s * A), P(B, b, s * B), thin], [P(A, a, s * A), P(-B, b, s * B), thin], [P(s * A, a, -A), P(s * B, b, B), thin], [P(s * A, a, A), P(s * B, b, -B), thin], [P(-B, b, s * B), P(B, b, s * B), thin], [P(s * B, b, -B), P(s * B, b, B), thin]);
  }
  if (q.arms.length > 1) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bars.push([P(sx * wid(body), body, sz * wid(body)), P(0, q.H, 0), big]);
  const drop = (x, y) => { hang.push([x, y - q.str]); };
  for (const [h, r, side] of q.arms) for (const s of side ? [side] : [-1, 1]) {
    const w = wid(h), up = q.delta ? 1.5 : Math.min(1.9, q.str * 0.35 + 0.9), u = wid(h + up), n = 4, tip = P(s * r, h, 0);
    for (const z of [-1, 1]) { bars.push([P(s * w, h, z * w), tip, big * 0.8], [P(s * u, h + up, z * u), tip, big * 0.8]); let c = P(s * w, h, z * w); for (let i = 1; i < n * 2; i++) { const f = Math.ceil(i / 2) / (n + 0.4), top = i % 2; const e = top ? P(s * (u + (r - u) * f), h + up * (1 - f), z * u * (1 - f)) : P(s * (w + (r - w) * f), h, z * w * (1 - f)); bars.push([c, e, thin * 0.8]); c = e; } }
    for (let i = 1; i < n; i++) { const f = i / n; bars.push([P(s * (w + (r - w) * f), h, -w * (1 - f)), P(s * (w + (r - w) * f), h, w * (1 - f)), thin * 0.8]); }
    drop(s * r, h);
  }
  if (q.delta) { hang.push([0, q.arms[0][0] - q.str]); for (const s of [-1, 1]) bars.push([P(s * 6.5, 32.2, 0), P(s * 6.5, q.H, 0), big], [P(s * 4.2, 32.4, 0), P(s * 6.5, q.H, 0), thin], [P(s * 8.8, 32, 0), P(s * 6.5, q.H, 0), thin]); }
  if (q.arms.length === 3 && !q.arms[0][2]) hang.sort((a, b) => a[0] - b[0] || a[1] - b[1]); // one circuit per side
  return { q, bars, hang, top: q.delta ? [[-6.5, q.H], [6.5, q.H]] : [[0, q.H]] };
}
function gantry() { // end of a line in a substation
  const bars = [], hang = [], H = 15; for (const x of [-6, 6]) { const w = 0.5; for (let i = 0; i < 10; i++) { const a = i * 1.5, b = a + 1.5; for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bars.push([[x + sx * w, a, sz * w], [x + sx * w, b, sz * w], 0.11]); for (const s of [-1, 1]) bars.push([[x - w * (i % 2 ? 1 : -1), a, s * w], [x + w * (i % 2 ? 1 : -1), b, s * w], 0.07], [[x + s * w, a, -w * (i % 2 ? 1 : -1)], [x + s * w, b, w * (i % 2 ? 1 : -1)], 0.07]); } }
  for (const [y, z] of [[13.6, -0.45], [13.6, 0.45], [14.6, 0]]) bars.push([[-6, y, z], [6, y, z], 0.11]); for (let i = 0; i < 12; i++) for (const z of [-0.45, 0.45]) bars.push([[-6 + i, i % 2 ? 14.6 : 13.6, i % 2 ? 0 : z], [-5 + i, i % 2 ? 13.6 : 14.6, i % 2 ? z : 0], 0.06]);
  for (const x of [-3.6, 0, 3.6]) hang.push([x, 13.4]); return { q: { H, str: 0, b: 6.5 }, bars, hang, top: [[-6, H]] };
}
function towerGeo(t) {
  const g = new Geo(); for (const [a, b, w] of t.bars) g.angle(a, b, w, GALV, S.galva, true); const n = t.q.str; if (n) for (const [x, y] of t.hang) { const p = []; const m = Math.round(n / 0.3); for (let i = 0; i < m; i++) { const u = i * n / m; p.push([0.03, u], [0.13, u + 0.08], [0.04, u + 0.15]); } g.lathe(x, y, 0, p, 6, PORC, S.glaze); }
  if (t.q.b < 6) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(sx * t.q.b, 0.15, sz * t.q.b, 0.7, 0.5, 0.7, '#a8a094', S.concrete); return g;
}
/** the same bars painted into an atlas: 7 kinds x (seen along the line, seen from the side) */
const CW = 256, CH = 512, IDX = [0, 1, 2, 3, 4, 5, 9];
function cards(T) {
  const c = document.createElement('canvas'); c.width = CW * 7; c.height = CH * 2; const g = c.getContext('2d'); g.lineCap = 'round'; const size = [];
  IDX.forEach((k, i) => { const t = T[k], half = Math.max(t.q.b, ...t.hang.map(h => Math.abs(h[0]))) + 0.6, H = t.q.H + 0.6; size[k] = [half, H]; const sx = (CW - 8) / (2 * half), sy = (CH - 8) / H;
    for (const v of [0, 1]) { const X = q => i * CW + CW / 2 + q * sx, Y = q => v * CH + CH - 2 - q * sy; g.save(); g.beginPath(); g.rect(i * CW + 1, v * CH + 1, CW - 2, CH - 2); g.clip(); // line width in texels: mean of both scales, real width of the angle
      for (const [a, b, w] of t.bars) { const u = v ? 2 : 0; g.strokeStyle = `rgba(255,255,255,${v ? 0.75 : 0.85})`; g.lineWidth = Math.max(0.7, w * 1.25 * (sx * 0.6 + sy * 0.4)); g.beginPath(); g.moveTo(X(a[u]), Y(a[1])); g.lineTo(X(b[u]), Y(b[1])); g.stroke(); }
      if (t.q.str) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 0.22 * sx; for (const [x, y] of t.hang) { g.beginPath(); g.moveTo(X(v ? 0 : x), Y(y)); g.lineTo(X(v ? 0 : x), Y(y + t.q.str)); g.stroke(); } } g.restore(); } });
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4; tex.colorSpace = THREE.NoColorSpace; return { tex, size };
}
export class HighVoltage {
  constructor(ctx, L) {
    this.ctx = ctx; this.L = L; const n = this.n = L.hv_t.length / 4; if (!n) return; const T = this.T = {}; for (const k of [0, 1, 2, 3, 4, 5]) T[k] = tower(k); T[9] = gantry(); this.group = new THREE.Group(); this.group.name = 'infra:hv'; this.group.matrixAutoUpdate = false; ctx.scene.add(this.group);
    const mat = steelMaterial(ctx); this.p = {}; for (const k in T) { const g = towerGeo(T[k]); this.p[k] = new Pool(this.group, g.build(), mat, { shadow: true, name: 'tower ' + k }); } this.at = new THREE.Vector3(1e9, 0, 0); this.far(); this.wires(); this.walls();
  }
  far() {
    const { L, n, T } = this, { tex, size } = cards(T), pos = [], uv = [], nor = [], ix = []; // two crossed quads: v 0 across the line, 1 along it
    for (const v of [0, 1]) { const b = pos.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(v ? 0 : x, y, v ? x : 0); uv.push((x + 1) / 2, y / 2 + (v ? 0 : 0.5)); nor.push(v ? 0.6 : 0, 0.55, v ? 0 : 0.6); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3)); g.setIndex(ix); g.instanceCount = n;
    const A = new Float32Array(n * 4), B = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = L.hv_k[i], h = L.hv_t[i * 4 + 2]; A.set([L.hv_t[i * 4], L.hv_t[i * 4 + 1], Math.cos(h), Math.sin(h)], i * 4); B.set([size[k][0], size[k][1], IDX.indexOf(k)], i * 3); } g.setAttribute('aT', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(B, 3));
    const m = new THREE.MeshLambertMaterial({ map: tex, color: '#8d9393', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; attribute vec3 aK;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2( ( uv.x + aK.z ) / 7.0, uv.y );').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( normal.x * aT.z - normal.z * aT.w, normal.y, normal.x * aT.w + normal.z * aT.z );')
        .replace('#include <begin_vertex>', `vec2 tq = position.xz * aK.x; vec3 transformed = vec3( aT.x + tq.x * aT.z - tq.y * aT.w, position.y * aK.y, aT.y + tq.x * aT.w + tq.y * aT.z ); if ( distance( cameraPosition.xz, aT.xy ) < ${NEAR.toFixed(1)} ) transformed = vec3( 0.0, -50.0, 0.0 );`);
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= min( texture2D( map, vMapUv ).a * 1.15, 1.0 ); if ( diffuseColor.a < 0.01 ) discard;');
    };
    m.customProgramCacheKey = () => 'infraTowerCard'; const o = this.cards = new THREE.Mesh(g, this.ctx.mat.patch(m)); o.name = 'towers far'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 2; this.group.add(o);
  }
  walls() { const { L, n, T } = this, w = []; for (let i = 0; i < n; i++) { const k = L.hv_k[i], b = T[k].q.b, h = L.hv_t[i * 4 + 2], c = Math.cos(h), s = Math.sin(h), x = L.hv_t[i * 4], z = L.hv_t[i * 4 + 1]; for (const [u, v] of k === 9 ? [[-6, 0], [6, 0]] : [[-b, -b], [b, -b], [b, b], [-b, b]]) { const px = x + u * c - v * s, pz = z + u * s + v * c; w.push(px - 0.3, pz, px + 0.3, pz, 0, 30); } } this.ctx.collision?.setWalls('hv', w); }
  wires() {
    const { ctx, L, T } = this, by = this.by = new Map(), mat = wireMaterial(ctx), size = () => { mat.userData.uViewH.value = ctx.renderer.getDrawingBufferSize(new THREE.Vector2()).y; }; size(); ctx.events.on('resize', size); ctx.events.on('quality', size);
    for (let i = 0; i < L.hv_sk.length; i++) { const a = L.hv_s[i * 2] * 4, b = L.hv_s[i * 2 + 1] * 4, k = Math.floor((L.hv_t[a] + L.hv_t[b]) / 2 / CELL) + ',' + Math.floor((L.hv_t[a + 1] + L.hv_t[b + 1]) / 2 / CELL); (by.get(k) ?? by.set(k, []).get(k)).push(i); }
    this.R = ctx.settings.quality === 'low' ? 900 : 1700; this.cells = [];
    for (const [key, l] of by) { const W = new WireSet();
      for (const i of l) {
        const a = L.hv_s[i * 2], b = L.hv_s[i * 2 + 1], ax = L.hv_t[a * 4], az = L.hv_t[a * 4 + 1], bx = L.hv_t[b * 4], bz = L.hv_t[b * 4 + 1], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1, dbl = L.hv_sk[i] & 1, big = L.hv_sk[i] >= 4;
        const end = (e, ex, ez, p) => { const h = L.hv_t[e * 4 + 2], c = Math.cos(h), s = Math.sin(h), g = (s * dx - c * dz) >= 0 ? 1 : -1; return [ex + c * p[0] * g, p[1], ez + s * p[0] * g]; }; // the arm points along (cos h, sin h), the line along (sin h, -cos h)
        const TA = T[L.hv_k[a]], TB = T[L.hv_k[b]], m = dbl ? 6 : 3, pick = (t, j) => t.hang[j] ?? t.hang[j % t.hang.length];
        for (let j = 0; j < m; j++) { const p = end(a, ax, az, pick(TA, j)), q = end(b, bx, bz, pick(TB, j)), sag = Math.max(0.3, Math.min(len * len * 7.2e-5, (p[1] + q[1]) / 2 - 7.2)); W.add(...p, ...q, sag, big ? 0.06 : 0.03, 0.2, 0.2, 0.205, hash(i * 7 + j)); }
        for (let j = 0; j < Math.min(TA.top.length, TB.top.length); j++) W.add(...end(a, ax, az, TA.top[j]), ...end(b, bx, bz, TB.top[j]), len * len * 5e-5, 0.014, 0.16, 0.16, 0.165, 0.5);
      }
      const m = W.mesh(mat, 14, 'hv wires ' + key); m.visible = false; this.group.add(m); this.cells.push(m);
    }
  }
  update(p) { if (!this.p) return; const dx = p.x - this.at.x, dz = p.z - this.at.z; if (dx * dx + dz * dz < 100) return; this.at.copy(p); const { L } = this; for (const m of this.cells) { const b = m.geometry.boundingSphere; m.visible = Math.hypot(b.center.x - p.x, b.center.z - p.z) < this.R + b.radius * 0.6; } for (const k in this.p) this.p[k].begin(); for (let i = 0; i < this.n; i++) { const x = L.hv_t[i * 4], z = L.hv_t[i * 4 + 1]; if (Math.abs(x - p.x) < NEAR + 12 && Math.abs(z - p.z) < NEAR + 12 && Math.hypot(x - p.x, z - p.z) < NEAR + 12) this.p[L.hv_k[i]].put(x, 0, z, L.hv_t[i * 4 + 2]); } for (const k in this.p) this.p[k].end(); }
}
