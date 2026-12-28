// Electric poles of the colonies and main roads: concrete and steel poles, 11 kV arms, transformers, meter boxes, cable coils, and all the wires.
// Which street has poles, where the lamps burn and who is connected to whom comes from web/data/lights.pack (pipeline/build_lights.py). Positions are rule based.
import * as THREE from 'three';
import { Geo, S, Pool, WireSet, steelMaterial, wireMaterial, hash } from './infra-kit.js';
import { TILE } from '../core/chunks.js';
export const FIT = { steel: 1, meter: 4, jbox: 8, coil: 16, tx: 32, ht: 64, stay: 128 }, SPAN = { town: 1, ht: 2, tie: 4, bare: 8 };
const v = (x, y, z) => new THREE.Vector3(x, y, z), lower = (a, x) => { let l = 0, h = a.length; while (l < h) { const m = (l + h) >> 1; if (a[m] < x) l = m + 1; else h = m; } return l; };
const DP = 1.25;                                      // half distance of the two poles of a transformer
// ------------------------------------------------------------------------------------------------------------------ models (metres, the line runs along x)
const CONC = '#a8a094', STEEL = '#8b908c', IRON = '#6f6a62', PORC = '#5b3324', WHITE = '#cfcabd', BLACK = '#1d1e20', TANK = '#6f7a78';
function taper(g, x, z, y0, y1, ax, az, bx, bz, hex, s) { // rectangular tapered post
  const r = (y, hx, hz) => [v(x - hx, y, z - hz), v(x + hx, y, z - hz), v(x + hx, y, z + hz), v(x - hx, y, z + hz)], lo = r(y0, ax, az), hi = r(y1, bx, bz);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.quad(lo[j], lo[i], hi[i], hi[j], hex, s); } return g.quad(hi[3], hi[2], hi[1], hi[0], hex, s);
}
const pcc = () => taper(new Geo(), 0, 0, -0.4, 8, 0.07, 0.125, 0.048, 0.08, CONC, S.concrete);
const steel = () => new Geo().cyl([0, -0.2, 0], [0, 0.26, 0], 0.17, 0.15, 8, CONC, S.concrete).cyl([0, 0, 0], [0, 4.4, 0], 0.07, 0.07, 8, STEEL, S.paint).cyl([0, 4.36, 0], [0, 6.3, 0], 0.057, 0.057, 8, STEEL, S.paint).cyl([0, 6.26, 0], [0, 8, 0], 0.045, 0.045, 8, STEEL, S.paint);
const steelFar = () => new Geo().cyl([0, -0.2, 0], [0, 8, 0], 0.075, 0.048, 4, STEEL, S.paint, false);
const PIN = [[0.012, 0], [0.012, 0.09], [0.045, 0.1], [0.07, 0.125], [0.05, 0.15], [0.062, 0.175], [0.04, 0.2], [0.03, 0.235], [0.012, 0.25]];
function htArm(far) { // origin = pole top; conductors at z +-0.53 / y -0.05 and z 0 / y +0.36
  const g = new Geo(); if (far) { g.box(0, -0.32, 0, 0.06, 0.07, 1.14, IRON, S.rust); for (const z of [-0.53, 0.53]) g.box(0, -0.18, z, 0.09, 0.24, 0.09, PORC, S.glaze); return g.box(0, 0.2, 0, 0.08, 0.4, 0.08, PORC, S.glaze); }
  g.bar([0.07, -0.32, -0.57], [0.07, -0.32, 0.57], 0.05, 0.075, IRON, S.rust); for (const q of [-1, 1]) { g.bar([0.075, -0.75, 0], [0.075, -0.35, 0.42 * q], 0.035, 0.035, IRON, S.rust); g.lathe(0.07, -0.29, 0.53 * q, PIN, 8, PORC, S.glaze); }
  return g.box(0.07, -0.05, 0, 0.05, 0.5, 0.06, IRON, S.rust).lathe(0.05, 0.12, 0, PIN, 8, PORC, S.glaze);
}
function ltArm() { // four bare wires on shackles; origin on the pole axis at the height of the wires
  const g = new Geo().bar([0.07, -0.02, -0.5], [0.07, -0.02, 0.5], 0.04, 0.05, IRON, S.rust);
  for (const z of [-0.42, -0.15, 0.15, 0.42]) g.cyl([0.07, 0.0, z], [0.07, 0.09, z], 0.035, 0.028, 6, WHITE, S.glaze); return g;
}
const clamp = () => new Geo().box(0, 0, 0, 0.2, 0.05, 0.2, IRON, S.rust).bar([0, 0, 0.1], [0, 0.03, 0.2], 0.02, 0.03, IRON, S.galva).box(0, -0.02, 0.2, 0.12, 0.1, 0.05, BLACK, S.plastic);
function meterBox() { // Haryana hangs the meters outside, on the pole; front = -z
  const g = new Geo(), z = -0.25, c = '#8f938c'; g.box(0, 1.72, z, 0.56, 0.78, 0.22, c, S.paint).box(0, 2.13, z - 0.02, 0.62, 0.03, 0.3, c, S.paint).box(0, 1.72, z - 0.112, 0.5, 0.72, 0.012, '#9aa098', S.paint);
  for (const x of [-0.125, 0.125]) for (const y of [1.52, 1.86]) g.box(x, y, z - 0.121, 0.15, 0.19, 0.01, '#23292b', S.glaze).box(x, y + 0.02, z - 0.127, 0.09, 0.05, 0.006, '#9aa79a', S.plastic);
  g.box(0, 1.45, -0.13, 0.3, 0.04, 0.1, IRON, S.rust).box(0, 1.95, -0.13, 0.3, 0.04, 0.1, IRON, S.rust);
  for (let i = 0; i < 5; i++) g.pipe([[-0.2 + i * 0.1, 2.1, z], [-0.16 + i * 0.07, 2.5 + i * 0.05, -0.17], [-0.05 + i * 0.02, 3.1 + i * 0.12, -0.1]], 0.012, 3, BLACK, S.rubber); return g;
}
const jbox = () => new Geo().box(0, 0, -0.2, 0.3, 0.4, 0.15, '#bdbbb0', S.plastic).box(0, 0.21, -0.2, 0.34, 0.02, 0.19, '#a9a79c', S.plastic).box(0, 0, -0.278, 0.24, 0.32, 0.01, '#c9c7bd', S.plastic).pipe([[-0.08, -0.2, -0.2], [-0.12, -0.42, -0.16], [-0.02, -0.5, -0.1], [0.05, 0.3, -0.1]], 0.009, 3, BLACK, S.rubber).pipe([[0.06, -0.2, -0.2], [0.12, -0.36, -0.2], [0.17, 0.1, -0.14], [0.04, 0.6, -0.1]], 0.008, 3, BLACK, S.rubber);
function coil() { // spare fibre / TV cable tied up in loops
  const g = new Geo(); for (let k = 0; k < 5; k++) { const r = 0.2 + 0.022 * k, dz = -0.13 - 0.018 * k, ox = 0.02 * Math.sin(k * 2.1), n = 14, p = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; p.push([ox + Math.sin(a) * r * (0.92 + 0.03 * k), Math.cos(a) * r * 1.12 - r * 0.3 - 0.02 * k, dz + 0.02 * Math.sin(a * 2 + k)]); } g.pipe(p, 0.0085, 3, k === 3 ? '#4a4c50' : BLACK, S.rubber); }
  return g.box(0, 0.16, -0.15, 0.05, 0.03, 0.12, '#c9c7bd', S.plastic);
}
function transformer(far) { // two poles at x +-DP, tank on channels between them
  const g = new Geo(), H = 9.2; for (const x of [-DP, DP]) taper(g, x, 0, -0.4, H, 0.07, 0.125, 0.05, 0.085, CONC, S.concrete);
  if (far) return g.box(0, 3.75, 0, 1.05, 0.95, 0.75, TANK, S.paint).box(0, 3.2, 0, 2.7, 0.12, 0.6, IRON, S.rust).box(-0.1, 4.5, 0.2, 0.7, 0.24, 0.24, TANK, S.paint).box(0, 6.3, 0, 3, 0.1, 0.1, IRON, S.rust).box(0, 8.85, 0, 0.08, 0.08, 1.2, IRON, S.rust).box(DP, 1.6, -0.3, 0.6, 0.85, 0.3, '#8f938c', S.paint);
  for (const z of [-0.2, 0.2]) { g.bar([-DP - 0.2, 3.2, z], [DP + 0.2, 3.2, z], 0.06, 0.12, IRON, S.rust).bar([-DP - 0.1, 2.75, z * 0.7], [-0.75, 3.15, z], 0.04, 0.05, IRON, S.rust).bar([DP + 0.1, 2.75, z * 0.7], [0.75, 3.15, z], 0.04, 0.05, IRON, S.rust); }
  g.box(0, 3.78, 0, 0.98, 0.9, 0.52, TANK, S.paint).box(0, 4.25, 0, 1.06, 0.05, 0.6, TANK, S.paint).box(0, 3.3, 0, 0.9, 0.06, 0.6, IRON, S.rust);
  for (let i = 0; i < 9; i++) for (const z of [-0.36, 0.36]) g.box(-0.4 + i * 0.1, 3.76, z, 0.018, 0.68, 0.2, TANK, S.paint); // cooling fins
  g.cyl([-0.5, 4.62, 0.18], [0.28, 4.62, 0.18], 0.125, 0.125, 10, TANK, S.paint).cyl([-0.5, 4.62, 0.18], [-0.52, 4.62, 0.18], 0.125, 0.12, 10, TANK, S.paint).bar([-0.35, 4.27, 0.18], [-0.35, 4.52, 0.18], 0.05, 0.05, TANK, S.paint).bar([0.12, 4.27, 0.18], [0.12, 4.52, 0.18], 0.05, 0.05, TANK, S.paint);
  const BUSH = [[0.03, 0], [0.07, 0.03], [0.045, 0.07], [0.07, 0.1], [0.045, 0.14], [0.065, 0.17], [0.04, 0.21], [0.05, 0.24], [0.02, 0.3], [0.012, 0.34]];
  for (const x of [-0.3, 0, 0.3]) g.lathe(x, 4.27, -0.12, BUSH, 8, PORC, S.glaze); for (let i = 0; i < 4; i++) g.cyl([0.28 - i * 0.11, 4.27, 0.0 - 0.02], [0.28 - i * 0.11, 4.4, -0.02], 0.028, 0.02, 6, WHITE, S.glaze);
  g.box(DP, 1.6, -0.32, 0.62, 0.86, 0.3, '#8f938c', S.paint).box(DP, 1.6, -0.475, 0.28, 0.76, 0.012, '#7d817a', S.paint).box(DP, 2.05, -0.32, 0.68, 0.03, 0.38, '#8f938c', S.paint); // LT box with a bent open door
  for (let i = 0; i < 4; i++) g.pipe([[0.28 - i * 0.11, 4.4, -0.02], [0.5 + i * 0.05, 4.62 - i * 0.03, -0.2], [DP - 0.16 + i * 0.03, 3.9, -0.2], [DP - 0.18 + i * 0.08, 2.05, -0.3]], 0.017, 4, BLACK, S.rubber);
  g.bar([-DP - 0.15, 6.3, 0.1], [DP + 0.15, 6.3, 0.1], 0.05, 0.1, IRON, S.rust).bar([-DP - 0.15, 5.5, 0.1], [DP + 0.15, 5.5, 0.1], 0.05, 0.1, IRON, S.rust).bar([-DP - 0.1, 7.6, -0.1], [DP + 0.1, 7.6, -0.1], 0.05, 0.1, IRON, S.rust);
  for (const x of [-0.6, 0, 0.6]) { // fuses, arresters, jumpers
    g.lathe(x, 6.36, -0.02, PIN, 7, PORC, S.glaze).bar([x, 6.62, -0.05], [x, 6.12, -0.26], 0.03, 0.03, '#b9a98c', S.plastic).bar([x, 6.6, 0], [x, 6.63, -0.12], 0.03, 0.03, IRON, S.galva).bar([x, 6.14, 0.06], [x, 6.1, -0.26], 0.03, 0.03, IRON, S.galva);
    g.cyl([x + 0.18, 5.56, 0.02], [x + 0.18, 5.86, 0.02], 0.05, 0.04, 6, '#7a2f24', S.glaze); const X = x * 0.5; g.pipe([[x, 6.12, -0.26], [x + 0.03, 5.7, -0.22], [X, 5.0, -0.16], [X, 4.6, -0.12]], 0.007, 3, '#9a9c9a', S.alu).pipe([[x, 6.62, -0.06], [x - 0.05, 7.1, -0.14], [x * 0.7, 7.7, -0.12], [x * 0.88 * 0, 8.95, x * 0.88]], 0.007, 3, '#9a9c9a', S.alu); g.lathe(x, 7.66, -0.1, PIN, 7, PORC, S.glaze);
  }
  for (const x of [-DP, DP]) g.bar([x, 8.85, -0.6], [x, 8.85, 0.6], 0.05, 0.08, IRON, S.rust); for (const x of [-DP, DP]) for (const z of [-0.53, 0.53]) g.lathe(x, 8.9, z, PIN, 7, PORC, S.glaze);
  for (const x of [-DP, DP]) g.lathe(x, H, 0, PIN, 7, PORC, S.glaze); g.box(-DP, 2.55, -0.15, 0.24, 0.3, 0.01, '#c8a92c', S.paint).box(-DP, 2.62, -0.157, 0.17, 0.1, 0.006, '#a12a20', S.paint); // danger plate
  for (const x of [-DP, DP]) for (const y of [2.2, 2.3, 2.4]) { const p = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI * 2; p.push([x + Math.cos(a) * 0.19, y + 0.03 * Math.sin(a * 3 + y * 9), Math.sin(a) * 0.22]); } g.pipe(p, 0.005, 3, IRON, S.rust); }
  return g;
}
const band = () => { const g = new Geo(); for (let i = 0; i < 4; i++) taper(g, 0, 0, 0.12 + i * 0.3, 0.12 + (i + 1) * 0.3, 0.0745, 0.1295, 0.0735, 0.1285, i % 2 ? '#d8d3c4' : '#26251f', S.paint); return g; };
// ------------------------------------------------------------------------------------------------------------------ poles
export class Poles {
  constructor(ctx, L) {
    this.ctx = ctx; this.L = L; const n = this.n = L.x.length, st = this.style = new Uint8Array(n), nb = this.nb = new Int32Array(n).fill(-1);
    for (let k = 0; k < L.sa.length; k++) { const a = L.sa[k], b = L.sb[k]; st[a] |= L.sk[k]; st[b] |= L.sk[k]; nb[a] = b; nb[b] = a; }
    this.tiles = new Map(); for (let q = 0; q < L.tiles.length; q += 4) this.tiles.set(L.tiles[q] + ',' + L.tiles[q + 1], [L.tiles[q + 2], L.tiles[q + 3]]);
    this.extra = [];                                  // poles the rider has added together with a lamp: {x, z, y, h, wd}
    this.group = new THREE.Group(); this.group.name = 'infra:poles'; this.group.matrixAutoUpdate = false; ctx.scene.add(this.group); const mat = this.mat = steelMaterial(ctx), P = (geo, o) => new Pool(this.group, geo.build(), mat, o);
    this.p = { pcc: P(pcc(), { shadow: true, tint: true, name: 'pole concrete' }), pccF: P(pcc(), { tint: true, name: 'pole concrete far' }), /* the same pole, but beyond the reach of the shadow maps */ steel: P(steel(), { shadow: true, tint: true, name: 'pole steel' }), steelF: P(steelFar(), { tint: true, name: 'pole steel far' }), ht: P(htArm(false), { shadow: true, name: '11 kV arm' }), htF: P(htArm(true), { name: '11 kV arm far' }), lt: P(ltArm(), { name: 'LT arm' }), clamp: P(clamp(), { name: 'cable clamp' }),
      meter: P(meterBox(), { shadow: true, tint: true, name: 'meter box' }), jbox: P(jbox(), { tint: true, name: 'junction box' }), coil: P(coil(), { name: 'cable coil' }), tx: P(transformer(false), { shadow: true, name: 'transformer' }), txF: P(transformer(true), { name: 'transformer far' }), band: P(band(), { name: 'painted foot' }) };
    this.at = v(1e9, 0, 0); this.dirty = true; this.wires();
  }
  /** how far pole i leans: metres sideways per metre of height */
  leanX(i) { return (hash(i * 3 + 1) - 0.5) * this.#k(i); }
  leanZ(i) { return (hash(i * 3 + 2) - 0.5) * this.#k(i); }
  #k(i) { return (hash(i * 3 + 5) > 0.95 ? 0.095 : 0.036) * (this.L.fit[i] & (FIT.tx | FIT.ht) ? 0.4 : 1) * (this.L.fit[i] & FIT.tx ? 0 : 1); }
  /** how busy the street at (x,z) is: 0 = hardly a shop, 1 = dense bazaar, from the shop walls in the building data. There the poles carry far more cable (how much is a guess) */
  busy(x, z) {
    const B = this.ctx.data.buildings, C = 40; if (!B?.edge) return 0; if (!this.shops) { this.shops = new Map(); this.bt = new Map(); this.seenTiles = new Set(); for (let i = 0; i < B.tiles.length; i += 4) this.bt.set(B.tiles[i] + ',' + B.tiles[i + 1], [B.tiles[i + 2], B.tiles[i + 3]]); }
    for (const tx of [Math.floor((x - 60) / TILE), Math.floor((x + 60) / TILE)]) for (const tz of [Math.floor((z - 60) / TILE), Math.floor((z + 60) / TILE)]) { const k = tx + ',' + tz; if (this.seenTiles.has(k)) continue; this.seenTiles.add(k); const t = this.bt.get(k); if (t) for (let e = B.start[t[0]], n = B.start[t[0] + t[1]]; e < n; e++) if (B.edge[e] & 4) { const q = Math.floor(B.xy[2 * e] / C) * 100003 + Math.floor(B.xy[2 * e + 1] / C); this.shops.set(q, (this.shops.get(q) ?? 0) + 1); } }
    let s = 0; const a = Math.floor(x / C), b = Math.floor(z / C); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) s += this.shops.get((a + i) * 100003 + b + j) ?? 0; return Math.min(1, Math.max(0, (s - 7) / 36));
  }
  /** height of the low-voltage cables on pole i */
  lt(i) { const f = this.L.fit[i]; return f & FIT.ht ? 7.3 : this.L.h[i] - 0.42; }
  refill(cx, cz) {
    const { L, p, style } = this, q = this.ctx.settings.quality, R = q === 'low' ? 420 : q === 'medium' ? 620 : 820, cast = this.high ? 1e9 : 360; for (const k in p) p[k].begin(); // the widest shadow map ends some 320 m ahead (sky_shadow.js), from the air much further
    for (let tx = Math.floor((cx - R) / TILE); tx <= Math.floor((cx + R) / TILE); tx++) for (let tz = Math.floor((cz - R) / TILE); tz <= Math.floor((cz + R) / TILE); tz++) {
      const t = this.tiles.get(tx + ',' + tz); if (!t) continue;
      for (let i = t[0], e = t[0] + t[1]; i < e; i++) {
        const ty = L.type[i]; if (ty !== 5 && ty !== 2) continue; const x = L.x[i], z = L.z[i], d = Math.hypot(x - cx, z - cz); if (d > R) continue;
        const f = L.fit[i], y = L.y[i], h = L.h[i], a = L.wd[i] - Math.PI / 2, tone = 0.82 + 0.36 * hash(i * 7 + 3);
        if (f & FIT.tx) { (d < 130 ? p.tx : p.txF).put(x, y, z, a + (Math.cos(a) * Math.cos(L.dir[i]) + Math.sin(a) * Math.sin(L.dir[i]) > 0 ? 0 : Math.PI)); continue; }
        const lx = this.leanX(i), lz = this.leanZ(i), sy = h / 8, st = f & FIT.steel;
        if (st) (d < 110 ? p.steel : p.steelF).put(x, y, z, a, sy, lx, lz, tone); else (d < cast ? p.pcc : p.pccF).put(x, y, z, a, sy, lx, lz, tone);
        if (f & FIT.ht && d < 420) (d < 95 ? p.ht : p.htF).put(x + lx * h, y + h, z + lz * h, a);
        if (d > 120) continue; const H = this.lt(i); if (style[i] & SPAN.town) (style[i] & SPAN.bare ? p.lt : p.clamp).put(x + lx * H, y + H, z + lz * H, a); if (d > 95) continue;
        const D = L.dir[i]; if (f & FIT.meter) p.meter.put(x + lx * 1.7, y, z + lz * 1.7, D + (hash(i + 71) > 0.8 ? Math.PI / 2 : 0), 0.96 + 0.1 * hash(i + 9), 0, 0, 0.75 + 0.4 * hash(i + 33), 0.8 + 0.35 * hash(i + 11));
        if (f & FIT.jbox) { const j = 2.7 + 0.9 * hash(i + 21); p.jbox.put(x + lx * j, y + j, z + lz * j, D + (hash(i + 22) - 0.5) * 2.6, 1, 0, 0, 0.6 + 0.5 * hash(i + 23), 0.85 + 0.35 * hash(i + 24)); }
        if (f & FIT.coil) { const j = 4.3 + 0.9 * hash(i + 41); p.coil.put(x + lx * j, y + j, z + lz * j, D + (hash(i + 42) - 0.5) * 3, 1, 0, 0, 1, 0.85 + 0.5 * hash(i + 43)); }
        if (!st && f & FIT.ht && style[i] & SPAN.town && hash(i + 51) > 0.45) p.band.put(x, y, z, a);
        const q = style[i] & SPAN.town ? this.busy(x, z) : 0; if (q > 0.12) { // bazaar: splitter boxes and rings of spare cable one above the other
          for (let n = 0, m = Math.floor(q * (1.2 + 2.6 * hash(i + 61))); n < m; n++) { const j = 2.5 + 0.62 * n + 0.4 * hash(i * 5 + n), g = hash(i * 9 + n); p.jbox.put(x + lx * j, y + j, z + lz * j, D + (g - 0.5) * 5, 0.7 + 0.6 * hash(i * 3 + n), 0, 0, 0.55 + 0.6 * g, 0.7 + 0.5 * hash(i * 7 + n)); }
          for (let n = 0, m = Math.floor(q * (0.9 + 2.4 * hash(i + 63))); n < m; n++) { const j = 4.4 + 0.5 * n + 0.5 * hash(i * 11 + n); p.coil.put(x + lx * j, y + j, z + lz * j, D + (hash(i * 13 + n) - 0.5) * 6, 1, 0, 0, 1, 0.8 + 0.8 * hash(i * 15 + n)); } }
      }
    }
    for (const o of this.extra) p.steel.put(o.x, o.y, o.z, o.dir, o.h / 8, 0, 0, 1); for (const k in p) p[k].end();
  }
  update(pos) { const dx = pos.x - this.at.x, dz = pos.z - this.at.z; const high = this.ctx.camera?.position.y > 14; if (!this.dirty && high === this.high && dx * dx + dz * dz < 64) return; this.dirty = false; this.high = high; this.at.copy(pos); this.refill(pos.x, pos.z); }
  // -------------------------------------------------------------------------------------------------------------- wires, one mesh per tile
  wires() {
    const { ctx, L } = this, mat = this.wireMat = wireMaterial(ctx), size = () => { mat.userData.uViewH.value = ctx.renderer.getDrawingBufferSize(new THREE.Vector2()).y; }; size(); ctx.events.on('resize', size); ctx.events.on('quality', size); const low = ctx.settings.quality === 'low';
    this.wireLayer = ctx.chunks.add({ name: 'wires', radius: low ? 260 : 440, lods: low ? [110, 260] : [150, 440], parallel: 1, build: (t, lod) => { const o = this.wireTile(t.key, lod); if (lod === 0) this.walls(t.key); else ctx.collision?.clearWalls('poles:' + t.key); return o; }, dispose: (o, t) => { o.traverse(m => m.geometry?.dispose()); if (!t.obj || t.obj === o) ctx.collision?.clearWalls('poles:' + t.tx + ',' + t.tz); } });
    this.L = L;
  }
  walls(key) {
    const { L } = this, t = this.tiles.get(key), w = []; if (!t || !this.ctx.collision) return;
    for (let i = t[0]; i < t[0] + t[1]; i++) {
      if (L.type[i] === 1 && L.y[i] > 2) continue; const x = L.x[i], z = L.z[i], y = L.y[i], a = L.wd[i], c = Math.sin(a), s = -Math.cos(a), n = L.type[i] === 3 ? 0.4 : 0.09, k = L.fit[i] & FIT.tx ? [-DP, DP] : [0];
      for (const o of k) w.push(x + c * o - s * n, z + s * o + c * n, x + c * o + s * n, z + s * o - c * n, y - 0.5, y + L.h[i]);
    }
    this.ctx.collision.setWalls('poles:' + key, w);
  }
  /** point on pole i for a wire that leaves in direction (dx,dz): height y, s metres to the right of the line */
  #hook(i, y, s, dx, dz, o) {
    const { L } = this, w = L.wd[i], ax = Math.sin(w), az = -Math.cos(w), g = ax * dx + az * dz >= 0 ? 1 : -1; let x = L.x[i] - az * g * s, z = L.z[i] + ax * g * s; if (L.fit[i] & FIT.tx) { x += ax * g * DP; z += az * g * DP; } o[0] = x + this.leanX(i) * y; o[1] = L.y[i] + y; o[2] = z + this.leanZ(i) * y; return o;
  }
  wireTile(key, lod) {
    const t = this.tiles.get(key); if (!t) return null; const { L } = this, W = new WireSet(), A = [0, 0, 0], B = [0, 0, 0], i0 = t[0], i1 = t[0] + t[1], near = lod === 0, ground = this.ctx.ground;
    for (let k = lower(L.sa, i0), e = lower(L.sa, i1); k < e; k++) {
      const a = L.sa[k], b = L.sb[k], f = L.sk[k], ex = L.x[b] - L.x[a], ez = L.z[b] - L.z[a], len = Math.hypot(ex, ez) || 1, dx = ex / len, dz = ez / len, L2 = len * len, r = n => hash(k * 17 + n);
      const wire = (ya, yb, sa, sb, sag, w, c, s) => { this.#hook(a, ya, sa, dx, dz, A); this.#hook(b, yb, sb, -dx, -dz, B); W.add(A[0], A[1], A[2], B[0], B[1], B[2], sag, w, c, c, c * 1.03, s); };
      if (f & SPAN.ht) for (let n = 0; n < 3; n++) { const s = (n - 1) * 0.53, y = n === 1 ? 0.36 : -0.05; wire(L.h[a] + y, L.h[b] + y, s, -s, L2 * 0.00036 * (0.9 + 0.2 * r(n)), 0.013, 0.17, r(n)); }
      const ya = this.lt(a), yb = this.lt(b);
      if (f & SPAN.town || f & SPAN.tie || !(f & SPAN.ht)) {
        if (f & SPAN.tie) wire(ya, yb, 0.1, -0.1, 0.25 + L2 * 0.0006, 0.026, 0.016, r(4));
        else if (f & SPAN.bare) { if (near) for (let n = 0; n < 4; n++) { const s = [-0.42, -0.15, 0.15, 0.42][n]; wire(ya + 0.05, yb + 0.05, s, -s, L2 * (0.0005 + 0.0005 * r(5 + n)), 0.0105, 0.15, r(5 + n)); } else wire(ya, yb, -0.28, 0.28, L2 * 0.0007, 0.012, 0.15, r(5)), wire(ya, yb, 0.28, -0.28, L2 * 0.0007, 0.012, 0.15, r(6)); }
        else wire(ya - 0.02, yb - 0.02, 0.2, -0.2, L2 * (0.0006 + 0.0003 * r(7)), 0.045, 0.014, r(7));
      }
      if (near && f & SPAN.town) for (let n = 0, m = f & SPAN.tie ? 1 : 1 + Math.floor(r(9) * 4.3); n < m; n++) { // TV and fibre cables, tied up as it comes
        const p = 5.35 + 0.9 * r(20 + n), q = 5.35 + 0.9 * r(30 + n), s = (r(40 + n) - 0.5) * 0.24, sag = Math.min(0.15 + L2 * (0.0004 + 0.0012 * r(50 + n)), Math.min(p, q) - 4.35), c = r(60 + n) > 0.85 ? 0.10 : 0.013; wire(p, q, s, -s, sag, 0.009 + 0.009 * r(70 + n), c, r(80 + n));
      }
      if (near && f & SPAN.town) { const Q = this.busy((L.x[a] + L.x[b]) / 2, (L.z[a] + L.z[b]) / 2); for (let n = 0, m = Math.floor(Q * (4 + 8 * r(18))); n < m; n++) { // bazaar: many more, slack and at all heights
        const g = k => r(200 + n * 11 + k), p = 4.95 + 1.9 * g(1), q = 4.95 + 1.9 * g(2), s = (g(3) - 0.5) * 0.3, sag = Math.max(0.1, Math.min(0.2 + L2 * (0.0005 + 0.0016 * g(4)), Math.min(p, q) - 4.3)), c = g(5) > 0.86 ? 0.09 : 0.012; wire(p, q, s, -s, sag, 0.008 + 0.012 * g(6), c, g(7)); } }
    }
    if (near) {
      for (let k = lower(L.dp, i0), e = lower(L.dp, i1); k < e; k++) { // to the houses
        const i = L.dp[k], x = L.dq[k * 3], y = L.dq[k * 3 + 1], z = L.dq[k * 3 + 2], ex = x - L.x[i], ez = z - L.z[i], len = Math.hypot(ex, ez) || 1, r = n => hash(k * 23 + 7 + n); this.#hook(i, this.lt(i) - 0.05 - 0.35 * r(1), (r(2) - 0.5) * 0.2, ex / len, ez / len, A);
        W.add(A[0], A[1], A[2], x, y, z, 0.08 + len * (0.02 + 0.05 * r(3)), 0.0085 + 0.004 * r(4), ...(r(5) > 0.88 ? [0.2, 0.19, 0.17] : [0.014, 0.014, 0.015]), r(6)); W.add(x, y, z, x + (r(7) - 0.5) * 0.6, y - 0.5 - 0.9 * r(8), z, 0.1, 0.0085, 0.014, 0.014, 0.015, r(9));
        if (r(10) > 0.72) W.add(A[0], A[1] - 0.25, A[2], x + (r(11) - 0.5) * 0.5, y - 0.2 * r(12), z + (r(13) - 0.5) * 0.5, 0.2 + len * 0.09 * r(14), 0.007, 0.03, 0.03, 0.032, r(15)); // a second one, slack
      }
      // bazaar: connections that cross the street, from the house fronts above to other poles close by. Only where nothing stands between
      const col = this.ctx.collision, poles = []; for (let i = i0; i < i1; i++) if ((L.type[i] === 5 || L.type[i] === 2) && this.style[i] & SPAN.town) poles.push(i);
      for (let k = lower(L.dp, i0), e = lower(L.dp, i1); k < e; k++) {
        const x = L.dq[k * 3], z = L.dq[k * 3 + 2], Q = this.busy(x, z), r = n => hash(k * 41 + n); let left = Math.floor(Q * (0.6 + 3.2 * r(1))); if (!left) continue;
        const o = L.dp[k], ux = x - L.x[o], uz = z - L.z[o], ul = Math.hypot(ux, uz) || 1, h = col?.buildingAt(x + ux / ul * 0.6, z + uz / ul * 0.6) ?? -1, y = h < 0 ? 0 : Math.min(this.ctx.data.buildings.h[h] - 0.4, 4.9 + 1.3 * r(2)); if (y < 4.7) continue; // they end at the first floor; low houses get none
        for (const j of poles) { if (j === L.dp[k]) continue; const ex = x - L.x[j], ez = z - L.z[j], d = Math.hypot(ex, ez); if (d < 5 || d > 27 || hash(k * 7 + j) < 0.35) continue; let free = true; for (const t of [0.15, 0.4, 0.65, 0.88]) if (col?.buildingAt(L.x[j] + ex * t, L.z[j] + ez * t) >= 0) { free = false; break; } if (!free) continue;
          this.#hook(j, this.lt(j) - 0.1 - 0.9 * r(j % 97), (r(3) - 0.5) * 0.2, ex / d, ez / d, A); const ye = y - 0.25 * r(7 + left); W.add(A[0], A[1], A[2], x + (r(4 + left) - 0.5) * 0.7, ye, z + (r(10 + left) - 0.5) * 0.7, Math.max(0.08, Math.min(0.15 + d * (0.02 + 0.045 * r(13 + left)), Math.min(A[1], ye) - 4.35)), 0.008 + 0.005 * r(16 + left), ...(r(19 + left) > 0.85 ? [0.17, 0.17, 0.16] : [0.013, 0.013, 0.014]), r(22 + left)); if (!--left) break; } }
      for (let i = i0; i < i1; i++) {
        const f = L.fit[i], ty = L.type[i]; if (ty !== 5 && ty !== 2) continue; const r = n => hash(i * 29 + n), lx = this.leanX(i), lz = this.leanZ(i), X = L.x[i], Y = L.y[i], Z = L.z[i], H = this.lt(i); if (!(this.style[i] & SPAN.town)) continue;
        if (!(f & FIT.tx)) for (let n = 0, m = Math.floor(r(1) * 3.4); n < m; n++) { const y = 5.3 + 1.2 * r(2 + n), g = r(5 + n) * 6.28, o = 0.1 + 0.2 * r(8 + n); W.add(X + lx * y + Math.cos(g) * 0.09, Y + y, Z + lz * y + Math.sin(g) * 0.09, X + lx * y + Math.cos(g + 0.9) * o, Y + y - 0.15 - 0.35 * r(11 + n), Z + lz * y + Math.sin(g + 0.9) * o, 0.18 + 0.4 * r(14 + n), 0.0095, 0.014, 0.014, 0.015, r(17 + n)); }
        const Q = f & FIT.tx ? 0 : this.busy(X, Z); for (let n = 0, m = Math.floor(Q * (5 + 11 * r(40))); n < m; n++) { // the knot at the pole: loops of every size, some hang along the line
          const g = v => hash(i * 53 + n * 13 + v), y = 4.8 + 2 * g(1), a = g(2) > 0.45 ? L.wd[i] - Math.PI / 2 + (g(3) > 0.5 ? Math.PI : 0) + (g(4) - 0.5) * 0.5 : g(3) * 6.28, o = g(2) > 0.45 ? 0.5 + 1.5 * g(5) : 0.12 + 0.3 * g(5); W.add(X + lx * y, Y + y, Z + lz * y, X + lx * y + Math.cos(a) * o, Y + y - 0.1 + 0.3 * (g(6) - 0.5), Z + lz * y + Math.sin(a) * o, 0.2 + 0.65 * g(7), 0.009 + 0.004 * g(8), 0.013, 0.013, 0.014, g(9)); }
        if (f & FIT.meter && !(f & FIT.tx)) { const c = Math.sin(L.dir[i]) * 0.12, s = -Math.cos(L.dir[i]) * 0.12; W.add(X + lx * H + c, Y + H - 0.05, Z + lz * H + s, X + lx * 3.1 + c, Y + 3.1, Z + lz * 3.1 + s, 0.0, 0.034, 0.014, 0.014, 0.015, 0); }
        if (f & FIT.stay && this.nb[i] >= 0) { const j = this.nb[i]; let ex = X - L.x[j], ez = Z - L.z[j]; const l = Math.hypot(ex, ez) || 1; ex /= l; ez /= l; const gx = X + ex * 2.7, gz = Z + ez * 2.7; if (!ground?.at(gx, gz, Y).onRoad && this.ctx.collision?.buildingAt(gx, gz) < 0) { const y = L.h[i] * 0.88; W.add(X + lx * y, Y + y, Z + lz * y, gx, Y + 0.05, gz, 0.02, 0.011, 0.13, 0.12, 0.11, 0); } }
      }
    }
    return W.mesh(this.wireMat, near ? 8 : 5, 'wires ' + key);
  }
}
