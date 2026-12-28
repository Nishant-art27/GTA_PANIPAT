// The way of those who go slowly through the lanes: a herd, a cart that is pushed, boys at play. Points every two metres along the streets, how much room there is across, and how to get round what stands there.
const { min, max, abs, hypot, atan2, floor, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v; export const STEP = 2;
export function lanes(ctx) {
  const col = ctx.collision, q = {}, E1 = {}, NIX = [];
  /** the way: along the streets that go on straightest, up to `long` metres, never up to traffic lights. lo, hi = from where to where across the street somebody 0.6 m wide may walk (metres right of the middle), rt = the same on the far side, L, R = metres to the walls */
  function way(g, d, s, long) {
    const W = []; let n = 0; const lights = ctx.modules.traffic.graph.sig?.list ?? []; out: while (n < long) {
      const e = g.E[d >> 1], row = g.parking?.row(d >> 1, !(d & 1)) ?? 0; for (; s < e.len; s += STEP, n += STEP) { g.point(d, s, q); if (lights.some(j => hypot(j.x - q.x, j.z - q.z) < 42)) break out; let L = 9; if (W.length % 3 === 0) L = 9 * (col.raycast?.(q.x, 0.9, q.z, q.x + q.dz * 9, 0.9, q.z - q.dx * 9) ?? 1); else L = W[W.length - 1].L; const lo = -max(0.6, min(e.w / 2 - row - 0.62, L - 0.6)), hi = clamp(lo + 3.8, min(0, lo + 1.2), max(0.35, e.w / 2 - 3.1)); const R = W.length % 3 ? W[W.length - 1].R : 9 * (col.raycast?.(q.x, 0.9, q.z, q.x - q.dz * 9, 0.9, q.z + q.dx * 9) ?? 1); W.push({ x: q.x, y: q.y, z: q.z, dx: q.dx, dz: q.dz, lo, hi: max(hi, lo + 0.9), L, R, rt: max(lo + 1.2, min(e.w / 2 - (g.parking?.row(d >> 1, !!(d & 1)) ?? 0) - 0.55, R - 0.6)) }); if (n > long) break out; }
      const node = g.head(d); let best = -1, bt = 1.9; for (let k = g.at[node]; k < g.at[node + 1]; k++) { const o = g.leave[k], r = g.rank[o >> 1], E = g.E[o >> 1]; if (o === (d ^ 1) || r < 1 || r > 5 || E.elev || E.bridge || E.tunnel || E.w < 5 || E.w > 15 || E.oneway && o & 1) continue; const a = abs(g.turn(d, o)) + (E.w < 5.6 ? 0.25 : 0); if (a < bt) { bt = a; best = o; } } if (best < 0) break; s -= e.len; d = best;
    }
    const C = W.map(o => [o.x, o.y, o.z]); for (let i = 1; i < W.length - 1; i++) { const m = min(3, i, W.length - 1 - i); let x = 0, y = 0, z = 0; for (let k = -m; k <= m; k++) { x += C[i + k][0]; y += C[i + k][1]; z += C[i + k][2]; } const n = 2 * m + 1; W[i].x = x / n; W[i].y = y / n; W[i].z = z / n; } for (let i = 0; i < W.length; i++) { const a = W[max(0, i - 1)], b = W[min(W.length - 1, i + 1)], l = hypot(b.x - a.x, b.z - a.z) || 1; W[i].dx = (b.x - a.x) / l; W[i].dz = (b.z - a.z) / l; } // round the corners
    for (let i = 1; i < W.length; i++) { const a = W[i - 1], b = W[i]; b.lo = clamp(b.lo, a.lo - 0.25, a.lo + 0.5); b.hi = max(b.lo + 0.9, clamp(b.hi, a.hi - 0.5, a.hi + 0.25)); } return W;
  }
  /** the same place in metres right of the middle */
  const band = (W, s, k) => { const i = clamp(s / STEP, 0, W.length - 1.001), j = floor(i), u = i - j; return W[j][k] + (W[j + 1][k] - W[j][k]) * u; };
  /** place at s metres of the way, f = 0 left .. 1 right in the band; with o.metres f is in metres right of the middle */
  const at = (W, s, f, o = q) => { const i = clamp(s / STEP, 0, W.length - 1.001), k = floor(i), u = i - k, a = W[k], b = W[k + 1], m = (p, r) => p + (r - p) * u, dx = m(a.dx, b.dx), dz = m(a.dz, b.dz), l = hypot(dx, dz) || 1, c = o.metres ? f : m(a.lo, b.lo) + (m(a.hi, b.hi) - m(a.lo, b.lo)) * f; o.dx = dx / l; o.dz = dz / l; o.x = m(a.x, b.x) - o.dz * c; o.z = m(a.z, b.z) + o.dx * c; o.y = m(a.y, b.y); o.h = atan2(o.dx, -o.dz); return o; };
  /** what stands on the ground near a point: parked things, people who sit there (once a second is enough) */
  const stands = (x, z, r) => (ctx.modules.traffic?.life?.things?.(x - r, z - r, x + r, z + r) ?? NIX).filter(o => (o.hl ?? o.r) > 0.2);
  /** where across the street somebody (half as wide as `wide`) wants to be, round everything that stands or drives in the way (metres right of the middle); null = no gap. o = { s, c, x, y, z, h }, cars = vehicles near, still = stands() */
  function gapFor(W, o, want, cars, { wide = 0.52, still = NIX, ahead = 6.5, back = 1.3 } = {}) {
    const P = ctx.player, lo = band(W, o.s, 'lo') - 0.25, hi = band(W, o.s, 'rt'), I = [], see = (x, z, r, y, k) => { if (abs(y - o.y) > 1.5) return; const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > 64) return; const m = at(W, o.s, 0.5, E1), a = dx * m.dx + dz * m.dz; if (a < -back || a > ahead + k) return; const n = at(W, o.s + a, 0.5, E1), c = (x - n.x) * -n.dz + (z - n.z) * n.dx + (band(W, o.s + a, 'lo') + band(W, o.s + a, 'hi')) / 2; I.push([c - r - wide, c + r + wide]); };
    see(P.pos.x, P.pos.z, P.mode === 'walk' ? 0.25 : 0.4 + (P.hw ?? 0.3) * 0.5, P.pos.y, 0); for (const v of cars ?? NIX) for (let k = 0; k < v.cn; k++) see(v.cx[k], v.cz[k], v.T.rr[k], v.y, max(0, -(v.fx * Math.sin(o.h) - v.fz * Math.cos(o.h)) * v.v));
    for (const t of still) { if (t === o.not) continue; if (!t.hl) { see(t.x, t.z, t.r, t.y ?? o.y, 0); continue; } const n = max(1, Math.round(t.hl / max(0.25, t.hw))), e = max(0, t.hl - t.hw), sx = Math.sin(t.h ?? 0), sz = -Math.cos(t.h ?? 0); for (let k = 0; k < n; k++) { const l = n > 1 ? -e + 2 * e * k / (n - 1) : 0; see(t.x + sx * l, t.z + sz * l, t.hw, t.y ?? o.y, 0); } }
    if (!I.length) return want; let best = null, bd = 1e9; const free = c => c >= lo - 1e-6 && c <= hi + 1e-6 && !I.some(i => c > i[0] + 1e-3 && c < i[1] - 1e-3);
    for (const c of [want, ...I.flat()]) if (free(c)) { const d = abs(c - want) + 0.8 * abs(c - o.c); if (d < bd) { bd = d; best = c; } } return best;
  }
  /** a stretch of street where nobody sees how they get there: { d, s, W } or null. near, far = metres from the player; min, long = metres of the way; w = [least, most] width of the street */
  function find({ near, far, least, long, w = [5.8, 14], unseen = 12, ranks = [1, 5], like = 0.4 }) {
    const T = ctx.modules.traffic, g = T?.graph, P = ctx.player, px = P.pos.x, pz = P.pos.z, L = []; if (!g) return null;
    for (const i of g.near(px, pz, far, [])) { const e = g.E[i], r = g.rank[i]; if (r < ranks[0] || r > ranks[1] || e.len < 40 || e.w < w[0] || e.w > w[1] || e.elev || e.bridge || e.tunnel) continue; for (const d of e.oneway ? [2 * i] : [2 * i, 2 * i + 1]) { g.point(d, 16, q); const D = hypot(q.x - px, q.z - pz), to = ((px - q.x) * q.dx + (pz - q.z) * q.dz) / (D || 1); if (D < near || D > far || abs(q.y - P.pos.y) > 2 || unseen && D < 150 && T.sim.canSee(q.x, 1.4, q.z, unseen)) continue; L.push([like * D - 45 * to + 60 * Math.random(), d]); } }
    L.sort((a, b) => a[0] - b[0]); for (const [, d] of L.slice(0, 6)) { const W = way(g, d, 2, long); if (W.length * STEP >= least) return { d, s: 2, W }; } return null;
  }
  return { way, band, at, stands, gapFor, find };
}
/** turn the difference of two directions into -PI .. PI */
export const wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
/** somebody on foot goes to (gx, gz), at most `top` m/s, and looks to `face` when there. Keeps o.v, ph, amp, h, vx, vz. -> metres left */
export function walkTo(o, gx, gz, face, top, dt) {
  const dx = gx - o.x, dz = gz - o.z, D = hypot(dx, dz), want = min(top, D * 1.8); o.v = (o.v ?? 0) + clamp(want - (o.v ?? 0), -6 * dt, 3.5 * dt); const m = D > 1e-3 ? min(D, o.v * dt) : 0, l = D || 1; o.x += dx / l * m; o.z += dz / l * m; o.vx = dt > 0 ? dx / l * m / dt : 0; o.vz = dt > 0 ? dz / l * m / dt : 0; const h = face !== null && D < 0.5 ? face : D > 0.12 && m > 1e-4 ? atan2(dx, -dz) : o.h; o.h += clamp(wrap(h - o.h), -5 * dt, 5 * dt); const v = dt > 0 ? m / dt : 0; o.ph += m * 4.65 / (o.k0 ?? 1) * (v > 2 ? 0.8 : 1); o.amp += (min(1.25, v / 0.9) - o.amp) * min(1, 7 * dt); o.lean = v > 1.8 ? 0.10 : 0; return D;
}
