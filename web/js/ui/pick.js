// What is under the pointer in the 3D view, and thin lines drawn over it. Shared by edit mode and the measuring tape.
//   aim(px, py)   -> {type:'wall', b, e, t (metres along the wall), len, x, y, z, d} | {type:'roof', b, ..} | {type:'ground', x, y, z, d, edge} | null
//   thing(px, py) -> {type:'light'|'tree', i (index in the data) | key (own addition), x, z, h, d} | null
import { s as svg } from './dom.js';
import { posKey } from '../core/edits.js';

export function createPicker(ui) {
  const { ctx } = ui, T = ctx.THREE, cam = ctx.camera, B = ctx.data.buildings, C = ctx.collision, G = ctx.ground, v = new T.Vector3(), CELL = 16, cell = (x, z) => { const i = Math.floor(x / CELL) - C.gx, j = Math.floor(z / CELL) - C.gz; return i < 0 || j < 0 || i >= C.gw || j >= C.gh ? -1 : j * C.gw + i; };
  function ray(px, py) { v.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, 0.5).unproject(cam).sub(cam.position).normalize(); return { ox: cam.position.x, oy: cam.position.y, oz: cam.position.z, dx: v.x, dy: v.y, dz: v.z }; }
  function aim(px, py, reach = 240) {
    const { ox, oy, oz, dx, dy, dz } = ray(px, py); let best = reach, hit = null; const flat = Math.hypot(dx, dz);
    // road level, including decks above the ground: walk along the ray until it passes below a surface
    if (dy < 0) { const t0 = -oy / dy; if (t0 < best) { best = t0; hit = { type: 'ground', y: 0, edge: -1 }; } }
    { let was = false; const end = Math.min(best, 170), top = 14; for (let t = 0.5; t <= end; t += 0.8 + t * 0.012) { const y = oy + dy * t; if (y > top && dy >= 0) break; if (y > top) continue; let sy = -9, id = -1; G.each(ox + dx * t, oz + dz * t, (i, h) => { if (h > 0.4 && h > sy && h >= y - 0.02 - Math.abs(dy) * 2) { sy = h; id = i; } }); const under = sy > -9 && y <= sy; if (under && !was && dy < 0 && t > 0.6) { const tt = (sy - oy) / dy; if (tt > 0 && tt < best) { best = tt; hit = { type: 'ground', y: sy, edge: id }; } break; } was = under; } }
    const n = Math.ceil(best * flat / (CELL * 0.45)) + 1; let last = -2; const { xy, start, h } = B;
    for (let k = 0; k <= n; k++) {
      const tk = k * CELL * 0.45 / (flat || 1); if (tk > best + CELL / (flat || 1)) break; const c = cell(ox + dx * tk, oz + dz * tk); if (c < 0 || c === last) continue; last = c;
      for (let q = C.cellAt[c]; q < C.cellAt[c + 1]; q++) {
        const o = C.items[q]; if (C.disabled.has(o) || h[o] <= 0) continue; const a = start[o], m = start[o + 1] - a;
        for (let e = 0; e < m; e++) { const p = a + e, r = a + (e + 1) % m, ax = xy[2 * p], az = xy[2 * p + 1], ex = xy[2 * r] - ax, ez = xy[2 * r + 1] - az, den = dx * ez - dz * ex; if (den >= -1e-9 && den <= 1e-9) continue; if (dx * ez - dz * ex > 0) continue; /* back of the wall */ const fx = ax - ox, fz = az - oz, t = (fx * ez - fz * ex) / den, u = (fx * dz - fz * dx) / den; if (t < 0.05 || t >= best || u < 0 || u > 1) continue; const y = oy + dy * t; if (y < -0.3 || y > h[o]) continue; const len = Math.hypot(ex, ez); best = t; hit = { type: 'wall', b: o, e, t: u * len, len, y }; }
        if (dy < 0 && oy > h[o]) { const t = (h[o] - oy) / dy; if (t > 0 && t < best && C.inside(o, ox + dx * t, oz + dz * t)) { best = t; hit = { type: 'roof', b: o, y: h[o] }; } }
      }
    }
    if (!hit) return null; hit.x = ox + dx * best; hit.z = oz + dz * best; hit.d = best; if (hit.type === 'ground' && hit.edge < 0) hit.edge = G.at(hit.x, hit.z, hit.y).edge; return hit;
  }
  /** Any road, also when the pointer is a little beside it */
  const roadNear = (h, r = 7) => h && (h.edge >= 0 ? h.edge : G.nearest(h.x, h.z, r, h.y)?.edge ?? -1);
  function project(x, y, z) { v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); const d = -v.z; if (d < 0.1) return null; v.applyMatrix4(cam.projectionMatrix); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, d]; }
  const segDist = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + dx * t - px, a[1] + dy * t - py); };
  /** Lamp posts and trees within 130 m: compared on the screen, with a finger's width of tolerance */
  function thing(kind, px, py, slack = 14) {
    const D = kind === 'light' ? ctx.data.lights : ctx.data.nature, out = { d: 1e9 }, cx = cam.position.x, cz = cam.position.z, gone = ctx.edits.d[kind];
    const test = (x, z, h, r, o) => { const d = Math.hypot(x - cx, z - cz); if (d > 130 || d < 0.6) return; const a = project(x, 0, z), b = project(x, h, z); if (!a || !b) return; let m = segDist(px, py, a, b); if (r) { const c = project(x, Math.max(h * 0.6, h - r), z); if (c) m = Math.min(m, Math.max(0, Math.hypot(c[0] - px, c[1] - py) - r / c[2] * innerHeight * 0.7)); } if (m < slack && m + d * 0.12 < out.d) Object.assign(out, { d: m + d * 0.12, hit: { type: kind, x, z, h, r, ...o, d } }); };
    if (D?.x) { const t = D.tiles; for (let q = 0; q < t.length; q += 4) { const x0 = t[q] * 250, z0 = t[q + 1] * 250; if (x0 > cx + 130 || x0 + 250 < cx - 130 || z0 > cz + 130 || z0 + 250 < cz - 130) continue; for (let i = t[q + 2]; i < t[q + 2] + t[q + 3]; i++) { if (gone[posKey(D.x[i], D.z[i])]?.removed) continue; test(D.x[i], D.z[i], kind === 'light' ? D.h?.[i] || LAMP_H[D.type[i]] || 7 : D.h[i], kind === 'tree' ? D.r[i] : 0, { i }); } } }
    for (const [key, r] of ctx.edits.all(kind)) if (!r.removed && r.x !== undefined) test(r.x, r.z, kind === 'light' ? LAMP_H[r.type] || 7 : r.h || 6, kind === 'tree' ? (r.h || 6) * 0.3 : 0, { key }); return out.hit || null;
  }
  /** Buildings whose box comes within r metres of a point */
  const near = (x, z, r) => { const S = new Set(); for (const dx of [-r, 0, r]) for (const dz of [-r, 0, r]) { const c = cell(x + dx, z + dz); if (c >= 0) for (let k = C.cellAt[c]; k < C.cellAt[c + 1]; k++) if (!C.disabled.has(C.items[k])) S.add(C.items[k]); } return S; };
  return { ray, aim, thing, project, roadNear, near };
}
export const LAMP_H = [9, 9, 7, 16, 4.5, 8];

// ---- lines over the picture ----
/** One layer per user. line(name, polylines3D, closed) writes an SVG path; pieces behind the camera are cut off. */
export function createInk(ui, pick) {
  const root = svg('svg', { class: 'ink', 'aria-hidden': 'true' }), paths = {}, cam = ui.ctx.camera, T = ui.ctx.THREE, a = new T.Vector3(); ui.root.prepend(root); void pick;
  const view = p => { a.set(p[0], p[1], p[2]).applyMatrix4(cam.matrixWorldInverse); return [a.x, a.y, -a.z]; }, scr = q => { a.set(q[0], q[1], -q[2]).applyMatrix4(cam.projectionMatrix); return `${((a.x + 1) / 2 * innerWidth).toFixed(1)} ${((1 - a.y) / 2 * innerHeight).toFixed(1)}`; }, NEAR = 0.12, cut = (p, q) => { const t = (NEAR - p[2]) / (q[2] - p[2]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, NEAR]; };
  const set = (name, d) => { const e = paths[name] ??= [svg('path', { class: 'case ' + name }), svg('path', { class: name })]; if (!e[0].parentNode) root.append(...e); if (e.d === d) return; e.d = d; for (const x of e) x.setAttribute('d', d); };
  return {
    root, clear(...n) { for (const k of n.length ? n : Object.keys(paths)) set(k, ''); },
    line(name, lists) { let d = ''; for (const L of lists) { let pen = false, p = L.length ? view(L[0]) : null; for (let i = 1; i < L.length; i++) { const q = view(L[i]); if (p[2] < NEAR && q[2] < NEAR) pen = false; else { const s = p[2] < NEAR ? cut(p, q) : p, e = q[2] < NEAR ? cut(q, p) : q; if (!pen || p[2] < NEAR) d += 'M' + scr(s); d += 'L' + scr(e); pen = q[2] >= NEAR; } p = q; } } set(name, d); },
    /** filled polygon */
    face(name, polys) { let d = ''; for (const P of polys) { const V = P.map(view), out = []; for (let i = 0; i < V.length; i++) { const p = V[i], q = V[(i + 1) % V.length]; if (p[2] >= NEAR) out.push(p); if ((p[2] >= NEAR) !== (q[2] >= NEAR)) out.push(cut(p, q)); } if (out.length > 2) d += 'M' + out.map(scr).join('L') + 'Z'; } set(name, d); },
  };
}
/** Does wall e of building i face this point? */
export const facing = (B, i, e, x, z) => { const s = B.start[i], n = B.start[i + 1] - s, a = s + e % n, b = s + (e + 1) % n, ax = B.xy[2 * a], az = B.xy[2 * a + 1], dx = B.xy[2 * b] - ax, dz = B.xy[2 * b + 1] - az; return (x - ax) * dz - (z - az) * dx > 0; };
/** Edges of a building that can be seen from cam {x,y,z}, as line lists for ink.line */
export function boxOf(B, i, cam) { const s = B.start[i], n = B.start[i + 1] - s, h = B.h[i], P = Array.from({ length: n }, (_, k) => [B.xy[2 * (s + k)], B.xy[2 * (s + k) + 1]]), ring = y => [...P, P[0]].map(p => [p[0], y, p[1]]); if (!cam) return [ring(h), ring(0.05), ...P.map(p => [[p[0], 0.05, p[1]], [p[0], h, p[1]]])]; const out = cam.y > h ? [ring(h)] : []; for (let e = 0; e < n; e++) if (facing(B, i, e, cam.x, cam.z)) { const [a, b] = [P[e], P[(e + 1) % n]]; out.push([[a[0], h, a[1]], [a[0], 0.05, a[1]], [b[0], 0.05, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]]); } return out.length ? out : [ring(h)]; }
/** Rectangle on wall e of building i, from t0 to t1 metres, between two heights, a hand's width in front of the wall */
export function onWall(B, i, e, t0, t1, y0, y1, out = 0.06) { const s = B.start[i], n = B.start[i + 1] - s, a = s + e, b = s + (e + 1) % n, ax = B.xy[2 * a], az = B.xy[2 * a + 1], dx = B.xy[2 * b] - ax, dz = B.xy[2 * b + 1] - az, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, nx = uz * out, nz = -ux * out, at = t => [ax + ux * t + nx, az + uz * t + nz], p = at(t0), q = at(t1); return [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]]; }
export const wallLen = (B, i, e) => { const s = B.start[i], n = B.start[i + 1] - s, a = s + e, b = s + (e + 1) % n; return Math.hypot(B.xy[2 * b] - B.xy[2 * a], B.xy[2 * b + 1] - B.xy[2 * a + 1]); };
export const wallPoint = (B, i, e, t) => { const s = B.start[i], n = B.start[i + 1] - s, a = s + e, b = s + (e + 1) % n, L = wallLen(B, i, e) || 1; return [B.xy[2 * a] + (B.xy[2 * b] - B.xy[2 * a]) * t / L, B.xy[2 * a + 1] + (B.xy[2 * b + 1] - B.xy[2 * a + 1]) * t / L]; };
/** Both edges of a lane as line lists */
export function laneBox(e, w = e.w) { const p = e.pts, L = [], R = [], n = p.length / 3; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = p[3 * b] - p[3 * a], dz = p[3 * b + 2] - p[3 * a + 2], l = Math.hypot(dx, dz) || 1, ox = -dz / l * w / 2, oz = dx / l * w / 2; L.push([p[3 * i] - ox, p[3 * i + 1] + 0.05, p[3 * i + 2] - oz]); R.push([p[3 * i] + ox, p[3 * i + 1] + 0.05, p[3 * i + 2] + oz]); } return [[L[0], R[0]], L, R, [L[n - 1], R[n - 1]]]; }
