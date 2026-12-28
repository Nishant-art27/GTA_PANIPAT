// Tree models, grown at start: a branch skeleton (every leaf clump joins the nearest limb, thickness follows the number of tips it carries) and leafy twig cards.
// Vertex layout shared by all levels of detail: aCen (vec3) anchor | position (vec3) offset from it | normal (rounded crown normal) | uv | aX = (bark layer + 1) / 8 or 0 for leaves, light that gets there, sway, phase
import * as THREE from 'three';
const rng = s => { let v = s >>> 0; const f = () => { v = v + 0x6D2B79F5 | 0; let t = Math.imul(v ^ v >>> 15, 1 | v); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.r = (a, b) => a + (b - a) * f(); f.n = () => { let u = 0; for (let i = 0; i < 4; i++) u += f(); return (u - 2) * 0.87; }; return f; };
const V = (x, y, z) => [x, y, z], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// H, R = size the model is drawn for. base = where the crown begins (share of H), env(t) = crown outline from its base (0) to its top (1), lead = how far the trunk runs up into the crown
const dome = t => Math.sqrt(Math.max(0, 1 - ((t - 0.42) / (t < 0.42 ? 0.62 : 0.6)) ** 2));
export const SPECIES = [
  { n: 'neem', H: 9, R: 3.7, base: 0.27, tr: 0.21, lead: 0.35, lean: 0.08, clumps: 19, rc: 0.36, cards: 25, card: 1.28, rise: 0.35, droop: 0.12, env: dome, cells: [0, 1], bark: 0, gap: 0.12 },
  { n: 'peepal', H: 12, R: 5.2, base: 0.22, tr: 0.36, lead: 0.4, lean: 0.06, clumps: 24, rc: 0.33, cards: 27, card: 1.45, rise: 0.3, droop: 0.2, env: t => dome(t) * (0.9 + 0.1 * Math.cos(t * 9)), cells: [2, 3], bark: 1, barkDark: 0.75, gap: 0.12 },
  { n: 'eucalyptus', H: 17, R: 2.9, base: 0.36, tr: 0.19, lead: 0.93, lean: 0.05, clumps: 30, rc: 0.33, cards: 19, card: 1.4, rise: 0.75, droop: 0.75, env: t => 0.38 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.86)), cells: [4, 5], bark: 1, gap: 0.3 },
  { n: 'shisham', H: 10, R: 3.6, base: 0.3, tr: 0.19, lead: 0.5, lean: 0.2, clumps: 18, rc: 0.33, cards: 20, card: 1.3, rise: 0.4, droop: 0.3, env: t => 0.55 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)), cells: [6, 7], bark: 0, gap: 0.24 },
  { n: 'ashoka', H: 8, R: 1.05, base: 0.04, tr: 0.1, lead: 0.97, lean: 0.01, clumps: 36, rc: 0.56, cards: 14, card: 0.86, big: 1.8, rise: -0.6, droop: 1.1, env: t => 0.66 * (1 - 0.82 * t ** 2.4) + 0.2 * Math.min(1, t * 6), cells: [8, 9], bark: 3, gap: 0 },
  { n: 'jamun', H: 10, R: 3.7, base: 0.2, tr: 0.22, lead: 0.6, lean: 0.05, clumps: 21, rc: 0.37, cards: 27, card: 1.3, rise: 0.35, droop: 0.15, env: t => dome(t * 0.94 + 0.03), cells: [10, 11], bark: 3, gap: 0.05 },
  { n: 'palm', H: 9, R: 2.6, palm: true, tr: 0.19, cells: [15, 15], bark: 2 },
  { n: 'keekar', H: 6.5, R: 3.3, base: 0.3, tr: 0.13, lead: 0.35, lean: 0.25, clumps: 17, rc: 0.3, cards: 21, card: 1.25, rise: 0.55, droop: 0, env: t => 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 0.68 + 0.06)), cells: [12, 12], bark: 3, gap: 0.26 },
  { n: 'shrub', H: 2.2, R: 1.25, big: 1.7, base: -0.05, tr: 0.045, lead: 0.4, lean: 0.1, clumps: 9, rc: 0.5, cards: 13, card: 0.78, rise: 0.5, droop: 0, env: dome, cells: [13, 13], bark: 3, gap: 0 },
  { n: 'bougainvillea', H: 2.8, R: 1.6, base: -0.05, tr: 0.05, lead: 0.4, lean: 0.15, clumps: 10, rc: 0.46, cards: 13, card: 0.95, rise: 0.6, droop: 0.4, env: dome, cells: [14, 13], bark: 3, gap: 0.05 },
];
class Mesh {
  constructor() { this.c = []; this.p = []; this.n = []; this.u = []; this.x = []; this.i = []; }
  get v() { return this.c.length / 3; }
  put(c, p, n, u, v, x) { this.c.push(...c); this.p.push(...p); this.n.push(...n); this.u.push(u, v); this.x.push(...x); return this.v - 1; }
  geometry() {
    const g = new THREE.BufferGeometry(), n8 = new Int8Array(this.v * 4), x8 = new Uint8Array(this.v * 4);
    for (let i = 0; i < this.v; i++) { const l = Math.hypot(this.n[3 * i], this.n[3 * i + 1], this.n[3 * i + 2]) || 1; for (let k = 0; k < 3; k++) n8[4 * i + k] = this.n[3 * i + k] / l * 127; for (let k = 0; k < 4; k++) x8[4 * i + k] = Math.max(0, Math.min(1, this.x[4 * i + k])) * 255; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aCen', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n8, 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aX', new THREE.BufferAttribute(x8, 4, true)); g.setIndex(this.i); return g;
  }
}
/** tube along points P with radii; anchor = centre line, so trees can be scaled without making the trunk fat */
function tube(M, P, rad, sides, bark, H, thick, light = () => 0.75, reach = 1) { // thick: radius of the whole limb where it begins, 1 = 25 cm (aX.w of wood: thin limbs stay when the camera looks through a tree)
  let t = nrm(sub(P[1], P[0])), a = nrm(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), L = 0, first = -1; const rep = Math.max(1, Math.round(rad[0] * 6.28 / 0.55));
  for (let k = 0; k < P.length; k++) {
    if (k) L += len(sub(P[k], P[k - 1])); t = nrm(sub(P[Math.min(P.length - 1, k + 1)], P[Math.max(0, k - 1)])); a = nrm(sub(a, [t[0] * dot(a, t), t[1] * dot(a, t), t[2] * dot(a, t)])); const b = cross(t, a), s0 = M.v;
    for (let j = 0; j <= sides; j++) { const w = j / sides * 6.28318, d = add([a[0] * Math.cos(w), a[1] * Math.cos(w), a[2] * Math.cos(w)], b, Math.sin(w)); M.put(P[k], [d[0] * rad[k], d[1] * rad[k], d[2] * rad[k]], d, j / sides * rep, L / 0.9, [(bark + 1) / 8, light(P[k]), Math.min(1, Math.hypot(P[k][0], P[k][2]) / 5) * 0.5 * reach, thick]); }
    if (k) for (let j = 0; j < sides; j++) { const p = first + j, q = s0 + j; M.i.push(p, q, p + 1, p + 1, q, q + 1); } first = s0;
  }
}
const CELLS = 4, cellUV = (cell, u, t) => { const c = cell % CELLS, r = Math.floor(cell / CELLS), e = 0.006; return [(c + e + u * (1 - 2 * e)) / CELLS, (r + 1 - e - t * (1 - 2 * e)) / CELLS]; };
/** one twig card: base b, growing along a, facing n; bends over its length */
function card(M, b, a, n, w, l, cell, normalAt, light, sway, phase, rows, bend) {
  const s = nrm(cross(a, n)), base = M.v; let p = [0, 0, 0], d = a;
  for (let k = 0; k <= rows; k++) {
    const t = k / rows; if (k) { d = nrm(add(d, [0, -1, 0], bend / rows)); p = add(p, d, l / rows); }
    for (const e of [-0.5, 0.5]) { const o = add(p, s, e * w), q = add(b, o), uv = cellUV(cell, e + 0.5, t); M.put(b, o, normalAt(q, n), uv[0], uv[1], [0, light(q), sway * (0.6 + 0.4 * t), phase]); }
    if (k) { const i = base + 2 * k; M.i.push(i - 2, i - 1, i, i, i - 1, i + 1); }
  }
}
function palm(S, r, lod) {
  const M = new Mesh(), top = S.H - 1.5, lean = r.r(-0.25, 0.25), P = [], R = [], n = lod ? 4 : 9; for (let k = 0; k <= n; k++) { const t = k / n; P.push([lean * t * t, top * t, 0]); R.push(S.tr * (1 - 0.25 * t) * (1 + 0.5 * Math.exp(-t * top / 0.3)) * (t > 0.86 ? 1.12 : 1)); }
  tube(M, P, R, lod ? 5 : 10, S.bark, S.H, 1, () => 0.8, 0.3);
  const N = lod ? 13 : 26, seg = lod ? 3 : 5, c = P[n]; let phi = r.r(0, 6);
  for (let k = 0; k < N; k++) {
    const f = (k + 0.5) / N; phi += 2.39996; const el = 1.32 - 1.75 * f + r.n() * 0.12, L = S.R * r.r(0.98, 1.14) * (0.72 + 0.33 * Math.sin(Math.PI * Math.min(1, f + 0.2))), W = L * 0.42; let d = [Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)], p = [0, 0, 0]; const s = [-Math.sin(phi), 0, Math.cos(phi)], base = M.v, dry = f > 0.88 ? 0.5 : 1;
    for (let q = 0; q <= seg; q++) {
      const t = q / seg; if (q) { d = nrm(add(d, [0, -1, 0], (0.75 + f * 0.45) / seg)); p = add(p, d, L / seg); } const up = nrm(cross(s, d)), u2 = up[1] < 0 ? [-up[0], -up[1], -up[2]] : up;
      for (const e of [-0.5, 0, 0.5]) { const o = add(add(p, s, e * W), u2, -Math.abs(e) * W * 0.42), uv = cellUV(S.cells[0], e + 0.5, t); M.put([c[0], c[1] + 0.05, c[2]], o, add(u2, s, e * 1.1), uv[0], uv[1], [0, (0.55 + 0.45 * t) * dry, 0.35 + 0.65 * t, k / N]); }
      if (q) { const i = base + 3 * q; M.i.push(i - 3, i - 2, i, i, i - 2, i + 1, i - 2, i - 1, i + 1, i + 1, i - 1, i + 2); }
    }
  }
  return M.geometry();
}
/** lod 0 = near (about 2500 triangles), 1 = middle distance (about 400) */
export function grow(sp, variant, lod) {
  const S = SPECIES[sp], r = rng(sp * 977 + variant * 131 + 7); if (S.palm) return palm(S, r, lod);
  const { H, R } = S, y0 = S.base * H, hc = H - y0, big = H > 4, mid = [0, y0 + hc * 0.45, 0];
  // trunk: gentle S curve
  const N = [], node = (p, par) => { N.push({ p, par, w: 0, kids: 0 }); return N.length - 1; }, la = r.r(0, 6.28), lx = Math.cos(la) * S.lean, lz = Math.sin(la) * S.lean, topY = y0 + hc * S.lead, wob = r.r(0, 6), TN = big ? 9 : 4; let prev = -1;
  for (let k = 0; k <= TN; k++) { const y = topY * k / TN, t = y / H; prev = node([lx * y * (0.6 + t) + Math.sin(t * 5 + wob) * 0.045 * H * S.lean * 4 * t, y, lz * y * (0.6 + t) + Math.cos(t * 4.2 + wob) * 0.045 * H * S.lean * 4 * t], prev); }
  const axis = y => { const k = Math.min(TN - 1e-6, Math.max(0, y / topY * TN)), i = Math.floor(k); return mix(N[i].p, N[i + 1].p, k - i); };
  // where the leaves are: clumps spread evenly over the crown outline, with gaps
  const C = [], sq = R * S.rc; let phi = r.r(0, 6.28);
  for (let k = 0; k < S.clumps; k++) {
    let best = null, bd = -1; phi += 2.39996;
    for (let q = 0; q < 14; q++) { const t = Math.min(0.97, Math.max(0.03, (k + r()) / S.clumps * 0.92 + 0.06 + r.n() * 0.06)), a = phi + r.n() * 0.6, e = S.env(t), top = t > 0.86, f = (top ? r.r(0, 0.6) : r.r(0.5, 0.86)) * e * R, y = y0 + t * hc, ax = axis(Math.min(y, topY)), p = [ax[0] + Math.cos(a) * Math.max(0, f - sq * 0.25), Math.min(y, H - sq * 0.55), ax[2] + Math.sin(a) * Math.max(0, f - sq * 0.25)]; let d = 9e9; for (const c of C) d = Math.min(d, len(sub(c.p, p)) / (c.r + sq)); if (d > bd) { bd = d; best = p; } }
    if (big && r() < S.gap * 0.6) continue; C.push({ p: best, r: sq * r.r(0.78, 1.22) });
  }
  // limbs: nearest clump first, each grows out of the closest point of what is already there
  const order = C.map((c, i) => i).sort((a, b) => Math.hypot(C[a].p[0], C[a].p[2]) + Math.abs(C[a].p[1] - topY) * 0.3 - Math.hypot(C[b].p[0], C[b].p[2]) - Math.abs(C[b].p[1] - topY) * 0.3);
  for (const i of order) {
    const c = C[i]; let b = 0, bs = 1e9; N.forEach((q, k) => { const d = sub(c.p, q.p), l = len(d), steep = d[1] / (l + 1e-6); if (q.p[1] < y0 * 0.55 && big) return; const s = l * (steep < -0.35 ? 4.5 : steep < 0 ? 2.6 : steep < 0.3 ? 1.35 : 1) + (k <= TN && q.p[1] < y0 * 0.8 ? 1 : 0); if (s < bs) { bs = s; b = k; } });
    const a = N[b].p, l = len(sub(c.p, a)), n = l < 0.6 ? 1 : l < 1.8 ? 3 : 5; let par = b; const off = [r.n() * 0.12 * l, 0, r.n() * 0.12 * l];
    for (let k = 1; k <= n; k++) { const t = k / n, p = add(mix(a, c.p, t), [off[0] * Math.sin(t * 3.14), (S.rise > 0.5 ? -0.10 : 0.10) * l * Math.sin(t * 3.14), off[2] * Math.sin(t * 3.14)]); par = node(p, par); } c.node = par;
  }
  for (const c of C) for (let k = c.node; k >= 0; k = N[k].par) N[k].w++;
  const rad = N.map(q => S.tr * Math.pow(Math.max(q.w, 0.35) / Math.max(1, N[0].w), 0.46)), M = new Mesh(), env = p => { const t = Math.min(1, Math.max(0, (p[1] - y0) / hc)); return S.env(t) * R + 0.05; };
  const depthLight = p => { const ax = axis(Math.min(Math.max(p[1], 0), topY)), f = Math.min(1.1, Math.hypot(p[0] - ax[0], p[2] - ax[2]) / env(p)), t = Math.min(1, Math.max(0, (p[1] - y0) / hc)); return Math.min(1, 0.26 + 0.5 * f * f + 0.42 * t * t + 0.08 * t); };
  // wood
  const barkLight = p => p[1] < y0 ? 0.9 : Math.max(0.3, depthLight(p) * 0.8), done = new Set(), kids = N.map(() => []); N.forEach((q, i) => { if (q.par >= 0) kids[q.par].push(i); });
  const strand = i => { const L = [N[i].par >= 0 ? N[i].par : i]; let k = i; while (true) { if (k !== L[0]) L.push(k); done.add(k); const n = kids[k].filter(q => !done.has(q)).sort((a, b) => rad[b] - rad[a])[0]; if (n === undefined) break; k = n; } return L; };
  for (let i = 0; i < N.length; i++) { if (done.has(i)) continue; const L = strand(i); if (L.length < 2) continue; const root = L[0] === 0, r0 = root ? rad[0] : Math.min(rad[L[1]] * 1.12, rad[L[0]]); if (lod && r0 < S.tr * 0.3 && !root) continue; let P = L.map(k => N[k].p), Q = L.map((k, j) => j ? rad[k] : r0); { const e = L.length - 1; if (N[L[e]].w <= 1) { Q[e] *= 0.25; if (e > 1) Q[e - 1] *= 0.7; } } if (root) { Q = Q.map((q, j) => q * (1 + 0.55 * Math.exp(-P[j][1] / (S.tr * 1.8)))); const y1 = S.tr * 1.4; if (P[1][1] > y1 * 1.5) { P.splice(1, 0, mix(P[0], P[1], y1 / P[1][1])); Q.splice(1, 0, rad[0] * 1.14); } P[0] = [P[0][0], -0.12, P[0][2]]; } if (lod && P.length > 5) { const keep = P.map((_, j) => j === 0 || j === P.length - 1 || j % 3 === 0); P = P.filter((_, j) => keep[j]); Q = Q.filter((_, j) => keep[j]); } tube(M, P, Q, lod ? (root ? 5 : 3) : root ? (big ? 10 : 5) : r0 > S.tr * 0.4 ? 7 : 4, S.bark, H, root ? 1 : r0 / 0.25, barkLight); }
  // leaves
  C.forEach((c, ci) => {
    const n = lod ? (S.clumps > 32 ? 8 : S.cards > 14 ? 13 : 8) : Math.round(S.cards * r.r(0.85, 1.15)), ph = r.r(0, 6.28), rr = c.r, out = nrm(sub(c.p, [axis(Math.min(c.p[1], topY))[0], c.p[1] - 0.5 * rr, axis(Math.min(c.p[1], topY))[2]]));
    const normalAt = (q, nn) => add(add(add(nrm(sub(q, [c.p[0], c.p[1] - 0.25 * rr, c.p[2]])), nrm(sub(q, mid)), 0.75), nn, 0.3), [0, 1, 0], 0.2), light = q => Math.min(1, depthLight(q) * (0.62 + 0.42 * Math.min(1.15, len(sub(q, c.p)) / rr)) * (0.82 + 0.18 * Math.max(-1, (q[1] - c.p[1]) / rr)));
    for (let k = 0; k < n; k++) {
      const z = 1 - 2 * (k + 0.5) / n, a = ph + k * 2.39996 + r.n() * 0.4, h = Math.sqrt(1 - z * z); let d = [Math.cos(a) * h, z * 0.85, Math.sin(a) * h]; const l = (lod ? rr * (S.clumps > 32 ? 1.7 : 1.42) : S.card) * r.r(0.82, 1.18);
      const b = add(c.p, d, rr * (lod ? r.r(-0.3, 0.4) : r.r(0.05, 0.62) - (l > rr * 1.4 ? 0.25 : 0))), gd = nrm(add(add(add(d, out, 0.45), [r.n(), r.n(), r.n()], 0.35), [0, 1, 0], S.rise * 0.7 - S.droop * 0.9)); let nn = nrm(add(add(d, [0, 1, 0], 0.55), [r.n(), r.n(), r.n()], 0.55)); nn = nrm(sub(nn, [gd[0] * dot(nn, gd), gd[1] * dot(nn, gd), gd[2] * dot(nn, gd)]));
      card(M, b, gd, nn, l * (r() < 0.5 ? 1 : -1), l, S.cells[(k + variant + ci) % 2], normalAt, light, 0.4 + 0.6 * Math.min(1, b[1] / H), r(), lod ? 1 : 2, S.droop > 0.5 ? 0.9 : 0.35);
    }
  });
  return M.geometry();
}
