// The way on foot through yards, lanes and between parked cars, for men who fight: a net of cells one metre wide round the middle of the fight. A cell is only looked at when somebody asks for it, and again after some seconds (cars drive off).
//   createNav(ctx) -> { centre(x, z), ok(x, z, y) = one can stand there, path(ax, az, bx, bz, y) -> [x, z, x, z, ..] (straightened) or null, cover(o) -> a place behind something, stats }
const { floor, min, max, abs, hypot, sqrt } = Math, N = 88, S = 1, TTL = 5;
export function createNav(ctx, ray) {
  const col = ctx.collision, G = ctx.ground, M = ctx.modules, state = new Uint8Array(N * N), at = new Float32Array(N * N), high = new Float32Array(N * N), g = new Float32Array(N * N), from = new Int16Array(N * N), mark = new Uint16Array(N * N), heap = new Int32Array(4096), cost = new Float32Array(4096), p = { x: 0, y: 0, z: 0 }; let ox = 1e9, oz = 1e9, t = 0, turn = 0, n = 0, y0 = 0; const stats = { looked: 0, paths: 0, failed: 0 };
  const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  function centre(x, z, y = 0) { if (hypot(x - ox - N / 2, z - oz - N / 2) < 16) return; ox = floor(x - N / 2); oz = floor(z - N / 2); y0 = y; state.fill(0); }
  /** 1 = free, 2 = not */
  function look(i) {
    if (state[i] && t - at[i] < TTL) return state[i]; stats.looked++; const cx = ox + (i % N) + 0.5, cz = oz + floor(i / N) + 0.5, gy = G.at(cx, cz, y0 + 0.5, 0.6).y; high[i] = gy; at[i] = t; if (abs(gy - y0) > 2.6) return state[i] = 2;
    p.x = cx; p.y = gy; p.z = cz; const q = col.resolve(p, 0.3, gy + 0.45); if (q.hit && (q.stuck || hypot(p.x - cx, p.z - cz) > 0.16)) return state[i] = 2; if (ctx.water?.in?.(cx, cz)) return state[i] = 2;
    const T = M.traffic; for (const l of [T?.sim?.list, T?.sim?.still, T?.guests]) for (const v of l ?? []) { const dx = cx - v.x, dz = cz - v.z; if (abs(dx) > 6 || abs(dz) > 6 || abs((v.y ?? 0) - gy) > 2 || v.gone) continue; const s = v.fx ?? Math.sin(v.heading), c = v.fz === undefined ? Math.cos(v.heading) : -v.fz; if (abs(dx * s - dz * c) < v.T.len / 2 + 0.3 && abs(dx * c + dz * s) < v.T.hw + 0.3) return state[i] = 2; } return state[i] = 1;
  }
  const cell = (x, z) => { const i = floor(x - ox), j = floor(z - oz); return i < 1 || j < 1 || i >= N - 1 || j >= N - 1 ? -1 : j * N + i; }, X = i => ox + (i % N) + 0.5, Z = i => oz + floor(i / N) + 0.5, ok = (x, z) => { const i = cell(x, z); return i >= 0 && look(i) === 1; };
  function push(i, c) { if (n >= 4095) return; let k = n++; while (k > 0) { const u = (k - 1) >> 1; if (cost[u] <= c) break; heap[k] = heap[u]; cost[k] = cost[u]; k = u; } heap[k] = i; cost[k] = c; }
  function pop() { const r = heap[0], i = heap[--n], c = cost[n]; let k = 0; for (;;) { let q = 2 * k + 1; if (q >= n) break; if (q + 1 < n && cost[q + 1] < cost[q]) q++; if (cost[q] >= c) break; heap[k] = heap[q]; cost[k] = cost[q]; k = q; } heap[k] = i; cost[k] = c; return r; }
  /** the nearest free cell */
  function snap(x, z) { const i = cell(x, z); if (i < 0) return -1; if (look(i) === 1) return i; for (let r = 1; r < 5; r++) { let b = -1, bd = 1e9; for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { if (max(abs(a), abs(c)) !== r) continue; const k = cell(x + a, z + c); if (k < 0 || look(k) !== 1) continue; const d = hypot(a, c); if (d < bd) { bd = d; b = k; } } if (b >= 0) return b; } return -1; }
  const straight = (ax, az, bx, bz) => { const d = hypot(bx - ax, bz - az), m = max(1, Math.ceil(d / 0.5)); for (let i = 1; i < m; i++) { const u = i / m, k = cell(ax + (bx - ax) * u, az + (bz - az) * u); if (k < 0 || look(k) !== 1) return false; } return true; };
  function path(ax, az, bx, bz, most = 1500) {
    stats.paths++; const a = snap(ax, az); /* outside the net: to its edge in that direction */ let ex = bx, ez = bz; if (cell(bx, bz) < 0) { const d = hypot(bx - ax, bz - az), k = min(1, 30 / d); ex = min(ox + N - 3, max(ox + 3, ax + (bx - ax) * k)); ez = min(oz + N - 3, max(oz + 3, az + (bz - az) * k)); } const b = snap(ex, ez); if (a < 0 || b < 0) { stats.failed++; return null; }
    if (straight(ax, az, ex, ez)) return [ex, ez]; const T = ++turn & 0xffff || (mark.fill(0), turn = 1), tx = b % N, tz = floor(b / N), H = i => { const u = abs(i % N - tx), v = abs(floor(i / N) - tz); return max(u, v) + 0.414 * min(u, v); }; n = 0; mark[a] = T; g[a] = 0; from[a] = -1; push(a, H(a)); let best = a, bh = H(a), seen = 0;
    while (n && seen++ < most) { const i = pop(), h = H(i); if (h < bh) { bh = h; best = i; } if (i === b) break; for (const [u, v, w] of D8) { const k = i + u + v * N; if (k % N < 1 || k < N || k >= N * N - N || look(k) !== 1) continue; if (u && v && (look(i + u) !== 1 || look(i + v * N) !== 1)) continue; const c = g[i] + w; if (mark[k] === T && g[k] <= c) continue; mark[k] = T; g[k] = c; from[k] = i; push(k, c + H(k) * 1.02); } }
    if (best === a) { stats.failed++; return null; } const L = []; for (let i = best; i >= 0; i = from[i]) L.push(i); L.reverse(); const out = []; let x = ax, z = az, k = 0; while (k < L.length - 1) { let m = L.length - 1; while (m > k + 1 && !straight(x, z, X(L[m]), Z(L[m]))) m = k + ((m - k) >> 1) || k + 1; k = max(k + 1, m); x = X(L[k]); z = Z(L[k]); out.push(x, z); } if (best === b) { out[out.length - 2] = ok(ex, ez) ? ex : X(b); out[out.length - 1] = ok(ex, ez) ? ez : Z(b); } return out.length ? out : null;
  }
  /** a place behind something. o = {x, z, y, tx, ty, tz (from there one shoots at him), far = how far he goes at most, ideal = distance to the other one, taken(x, z) -> somebody has it, hold: [x, z, r] stay near}
      -> { x, z, low: true = he has to crouch, px, pz = where he steps to shoot } or null */
  function cover(o) {
    let best = null, bs = 1e9, tries = 0; const far = o.far ?? 13; for (let r = 0; r <= far && tries < 34; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) {
      if (max(abs(a), abs(c)) !== r || (a * 7 + c * 13 + r) % (r > 6 ? 3 : 1)) continue; const i = cell(o.x + a, o.z + c); if (i < 0 || look(i) !== 1) continue; let edge = false; for (let q = 0; q < 4 && !edge; q++) edge = look(i + D8[q][0] + D8[q][1] * N) === 2; if (!edge) continue; const x = X(i), z = Z(i), D = hypot(x - o.tx, z - o.tz); if (D < 5) continue; const s = hypot(a, c) + abs(D - (o.ideal ?? 14)) * 0.55 + (o.hold ? max(0, hypot(x - o.hold[0], z - o.hold[1]) - o.hold[2]) * 1.5 : 0) + (o.taken?.(x, z) ? 30 : 0); if (s >= bs) continue; if (++tries > 34) break;
      const y = high[i]; if (ray.free(o.tx, o.ty, o.tz, x, y + 0.75, z)) continue; if (ray.free(o.tx, o.ty, o.tz, x, y + 1.5, z)) { best = { x, z, low: true, px: x, pz: z }; bs = s; continue; }
      for (let q = 0; q < 8; q++) { const k = i + D8[q][0] + D8[q][1] * N; if (look(k) === 1 && ray.free(o.tx, o.ty, o.tz, X(k), y + 1.45, Z(k))) { best = { x, z, low: false, px: X(k), pz: Z(k) }; bs = s; break; } }
    } return best;
  }
  /** somebody could not get through here after all */
  const block = (x, z) => { const i = cell(x, z); if (i >= 0) { state[i] = 2; at[i] = t + 12; } };
  return { centre, block, ok, path, cover, straight, stats, tick(dt) { t += dt; } };
}
