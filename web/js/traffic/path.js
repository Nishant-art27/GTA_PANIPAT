// The line a vehicle (or a walker) follows: road centre lines shifted sideways, corners and kinks smoothed by a sliding average. Pure maths.
// First a raw line is collected (straight pieces that meet in corners), then it is averaged over +-h metres, which can not produce loops or cusps.
export const ST = 11; // numbers per point: x y z s | tx tz (unit direction) | vmax | room to the left, to the right, and to the right when borrowing the other side | directed edge
const hyp = Math.hypot, RS = 14; // raw: x y z s | integrals of x y z up to here | widest window allowed at this corner | v L R W d of the piece that starts here | 1 = turning at a crossing
export class Path {
  constructor(cap = 160) { this.a = new Float64Array(cap * ST); this.r = new Float64Array(40 * RS); this.cross = []; this.clear(); }
  clear() { this.n = 0; this.m = 0; this.on = false; this.cross.length = 0; this.marks = []; this.es = 0; this.rj = 0; this.h = 3; this.side = 2.5; }
  get end() { return this.n ? this.a[(this.n - 1) * ST + 3] : 0; }
  // ---- raw line ----------------------------------------------------------------------------------------------------------------------
  #raw(x, y, z, hc, q, turn) {
    if ((this.m + 1) * RS > this.r.length) { const b = new Float64Array(this.r.length * 2); b.set(this.r); this.r = b; }
    const r = this.r; let i = this.m * RS, s = 0, ix = 0, iy = 0, iz = 0; if (this.m) { const p = i - RS, D = hyp(x - r[p], z - r[p + 2]); if (D < 0.01) { r[p + 7] = Math.min(r[p + 7], hc); this.#attr(p, q); r[p + 13] = Math.max(r[p + 13], turn); return; } s = r[p + 3] + D; ix = r[p + 4] + D * (x + r[p]) / 2; iy = r[p + 5] + D * (y + r[p + 1]) / 2; iz = r[p + 6] + D * (z + r[p + 2]) / 2; }
    r[i] = x; r[i + 1] = y; r[i + 2] = z; r[i + 3] = s; r[i + 4] = ix; r[i + 5] = iy; r[i + 6] = iz; r[i + 7] = hc; r[i + 13] = turn; this.#attr(i, q); this.m++;
  }
  #attr(i, q) { const r = this.r; r[i + 8] = q.v; r[i + 9] = q.L; r[i + 10] = q.R; r[i + 11] = q.W; r[i + 12] = q.d; }
  get rend() { return this.m ? this.r[(this.m - 1) * RS + 3] : 0; }
  /** Append a straight piece.
   *  q: {v, L, R (room), W, d, rad (turning radius), side (cornering m/s2), le, ri (from this line to the left / right edge of the road), hw (half width), node: >= 0 when it starts at a crossing, in, out: reach of the crossing, from} */
  line(x0, y0, z0, x1, y1, z1, q) {
    const len = hyp(x1 - x0, z1 - z0), o = this; if (len < 1e-3) return; const ux = (x1 - x0) / len, uz = (z1 - z0) / len; this.h = q.rad * 1.4; this.side = q.side;
    if (!o.on) { this.#raw(x0, y0, z0, 1e9, q, 0); this.#open(x0, y0, z0, ux, uz, len, y1, q); return; }
    const sx = o.ux, sz = o.uz, L = o.L, ex = o.x + sx * L, ez = o.z + sz * L, cr = sx * uz - sz * ux, th = Math.atan2(cr, sx * ux + sz * uz), at = Math.abs(th), gap = hyp(x0 - ex, z0 - ez), ym = (o.ey + y0) / 2, turn = q.node >= 0 && at > 0.3 ? 1 : 0;
    let hc = 1e9; if (th < -0.12 || (th > 0.12 && q.node < 0)) { const c = (th < 0 ? Math.min(o.le, q.le) : Math.min(o.ri, q.ri)) / Math.cos(Math.min(at, 2.3) / 2) - q.hw; hc = Math.max(q.rad * 0.6, 2 * c / Math.sin(Math.min(at, 2.6) / 2)); } // left turns must not cut across the corner plot, and in the bends of a road nobody may leave his side by much
    if (at < 0.17 || at > 2.5) { // nearly straight on (or straight back): slide over from one line to the other
      if (gap < 0.03) this.#raw(ex, ym, ez, hc, q, turn);
      else { const f = at > 2.5 ? 0 : Math.min(1, gap * 1.6), a = Math.min(f * 3, L * 0.9), b = Math.min(f * 3, len * 0.45); if (a < L - 0.02 || L < 0.02) this.#raw(ex - sx * a, o.ey + (o.y - o.ey) * (L > 0 ? a / L : 0), ez - sz * a, hc, q, turn); if (q.node >= 0) this.#mark(q, th); this.#raw(x0 + ux * b, y0 + (y1 - y0) * b / len, z0 + uz * b, hc, q, turn); this.#open(x0 + ux * b, y0 + (y1 - y0) * b / len, z0 + uz * b, ux, uz, len - b, y1, q); return; }
      if (q.node >= 0) this.#mark(q, th); this.#open(ex, ym, ez, ux, uz, hyp(x1 - ex, z1 - ez), y1, q); return;
    }
    const t1 = ((x0 - ex) * uz - (z0 - ez) * ux) / cr, t2 = ((x0 - ex) * sz - (z0 - ez) * sx) / cr;
    if (t2 > len - 0.05) { if (q.node >= 0) this.#mark(q, th); return; } // the whole new piece lies inside the corner: leave it out
    if (L + t1 < 0.02) { if (q.node >= 0) this.#mark(q, th); this.#raw(x0 + ux * Math.max(0, t2), y0, z0 + uz * Math.max(0, t2), hc, q, turn); const b = Math.max(0, t2); this.#open(x0 + ux * b, y0, z0 + uz * b, ux, uz, len - b, y1, q); return; } // the open piece is used up
    if (t1 > 14 || t2 < -14) { this.#raw(ex, o.ey, ez, hc, q, turn); if (q.node >= 0) this.#mark(q, th); this.#raw(x0, y0, z0, hc, q, turn); this.#open(x0, y0, z0, ux, uz, len, y1, q); return; }
    const mx = ex + sx * t1, mz = ez + sz * t1; this.#raw(mx, ym, mz, hc, q, turn); if (q.node >= 0) this.#mark(q, th); this.#open(mx, ym, mz, ux, uz, len - t2, y1, q);
  }
  #open(x, y, z, ux, uz, L, ey, q) { this.on = true; this.x = x; this.y = y; this.z = z; this.ux = ux; this.uz = uz; this.L = L; this.ey = ey; this.le = q.le; this.ri = q.ri; this.q = q; }
  #mark(q, turn) { this.marks.push({ node: q.node, rs: this.rend, in: q.in, out: q.out, turn, from: q.from, to: q.to, sg: q.sg }); }
  /** End of the trip: use up the open piece. */
  finish() { if (this.on && this.L > 0.02) this.#raw(this.x + this.ux * this.L, this.ey, this.z + this.uz * this.L, 1e9, this.q, 0); this.on = false; this.flush(true); }
  // ---- smoothing ---------------------------------------------------------------------------------------------------------------------
  /** integral of the raw line up to s -> I0 I1 I2, and the index of its piece */
  #sum(s, j) { const r = this.r, m = this.m - 2; if (j > m) j = m; while (j < m && r[(j + 1) * RS + 3] <= s) j++; while (j > 0 && r[j * RS + 3] > s) j--; const p = j * RS, q = p + RS, l = r[q + 3] - r[p + 3], t = s - r[p + 3], f = t * t / (2 * l); I0 = r[p + 4] + t * r[p] + f * (r[q] - r[p]); I1 = r[p + 5] + t * r[p + 1] + f * (r[q + 1] - r[p + 1]); I2 = r[p + 6] + t * r[p + 2] + f * (r[q + 2] - r[p + 2]); return j; }
  /** Turn as much of the raw line as is certain into path points. */
  flush(all = false) {
    const r = this.r, H = this.h, last = this.rend, stop = all ? last : last - H; if (this.m < 2) return;
    while (this.es <= stop + 1e-9) {
      const s = this.es; let h = Math.min(H, s - r[3], last - s), j = this.rj; while (j < this.m - 2 && r[(j + 1) * RS + 3] <= s) j++; this.rj = j;
      let bend = 1e9, near = false, turn = 0; // corners inside the window
      for (let k = j; k > 0; k--) { const d = s - r[k * RS + 3]; if (d > H) break; if (k < this.m - 1) { near = true; h = Math.min(h, r[k * RS + 7] + d * 0.5); if (r[k * RS + 13]) turn = 1; } }
      for (let k = j + 1; k < this.m; k++) { const d = r[k * RS + 3] - s; if (d >= H) { bend = r[k * RS + 3]; break; } if (k < this.m - 1) { near = true; h = Math.min(h, r[k * RS + 7] + d * 0.5); if (r[k * RS + 13]) turn = 1; } }
      const p = j * RS, q = p + RS; let x, y, z; if (h < 0.05 || !near) { const l = r[q + 3] - r[p + 3], t = l > 0 ? (s - r[p + 3]) / l : 0; x = r[p] + (r[q] - r[p]) * t; y = r[p + 1] + (r[q + 1] - r[p + 1]) * t; z = r[p + 2] + (r[q + 2] - r[p + 2]) * t; }
      else { this.#sum(s + h, j); const a = I0, b = I1, c = I2; this.#sum(s - h, j); const w = 0.5 / h; x = (a - I0) * w; y = (b - I1) * w; z = (c - I2) * w; }
      const lim = turn ? 0.25 : 1e9; this.#put(x, y, z, r[p + 8], Math.min(lim, r[p + 9]), Math.min(lim, r[p + 10]), Math.min(lim, r[p + 11]), r[p + 12]);
      while (this.marks.length && this.marks[0].rs <= s + 1e-6) { const k = this.marks.shift(), at = this.end; this.cross.push({ node: k.node, s: at, in: at - k.in, out: at + k.out, turn: k.turn, from: k.from, to: k.to ?? -1, sg0: k.sg ?? null, get sg() { return this.sg0?.j.on ? this.sg0 : null; }, ok: false, t: 0 }); }
      if (s >= stop - 1e-9 && s >= last - 1e-9) { this.es = last + 1; break; }
      let step = near ? Math.max(0.5, Math.min(1.5, H / 5)) : Math.max(0.5, Math.min(60, bend - H - s)); let nx = s + step; if (this.marks.length && nx > this.marks[0].rs && s < this.marks[0].rs - 0.05) nx = this.marks[0].rs; if (nx > stop) { if (s > stop - 1e-6) break; nx = stop; } this.es = nx;
    }
    if (this.rj > 24) { let k = this.rj; const s0 = this.es - H - 2; while (k > 0 && r[k * RS + 3] > s0) k--; if (k > 8) { r.copyWithin(0, k * RS, this.m * RS); this.m -= k; this.rj -= k; } }
  }
  #put(x, y, z, v, l, rr, w, d) {
    if ((this.n + 2) * ST > this.a.length) { const b = new Float64Array(this.a.length * 2); b.set(this.a); this.a = b; }
    const a = this.a; let i = this.n * ST, s = 0, tx = 0, tz = -1;
    if (this.n) {
      const p = i - ST, ex = x - a[p], ez = z - a[p + 2], D = hyp(ex, ez); if (D < 0.05) return; s = a[p + 3] + D; tx = ex / D; tz = ez / D;
      if (this.n > 1) { // now the point before knows both its neighbours: direction and how sharp the bend is there
        const o = p - ST, gx = a[p] - a[o], gz = a[p + 2] - a[o + 2], G = hyp(gx, gz), th = Math.abs(Math.atan2(gx * tz - gz * tx, gx * tx + gz * tz)), mx = gx / G / G + tx / D, mz = gz / G / G + tz / D, M = hyp(mx, mz) || 1; a[p + 4] = mx / M; a[p + 5] = mz / M;
        if (th > 0.01) { const R = (G + D) / 2 / th, vm = Math.max(1.6, Math.sqrt(this.side * R)); if (vm < a[p + 6]) a[p + 6] = vm; if (vm < a[o + 6]) a[o + 6] = vm; if (vm < v) v = Math.max(vm, 1.6); const c = R * 0.45; for (const b of [o, p]) { a[b + 7] = Math.min(a[b + 7], c); a[b + 8] = Math.min(a[b + 8], c); a[b + 9] = Math.min(a[b + 9], c); } }
      } else { a[p + 4] = tx; a[p + 5] = tz; }
    }
    a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = s; a[i + 4] = tx; a[i + 5] = tz; a[i + 6] = v; a[i + 7] = l; a[i + 8] = rr; a[i + 9] = w; a[i + 10] = d; this.n++;
  }
  // ---- using it ------------------------------------------------------------------------------------------------------------------------
  /** index j with s_j <= s < s_j+1, starting the search from j */
  seek(s, j) { const a = this.a, m = this.n - 2; if (j > m) j = m; if (j < 0) j = 0; while (j < m && a[(j + 1) * ST + 3] <= s) j++; while (j > 0 && a[j * ST + 3] > s) j--; return j; }
  /** Position at s, moved sideways by off (left +) -> out {x,y,z,tx,tz} */
  at(s, j, off, out) {
    const a = this.a; j = this.seek(s, j); const p = j * ST, q = p + ST, d = a[q + 3] - a[p + 3], t = d > 0 ? (s - a[p + 3]) / d : 0; // t may leave 0..1 at the two ends: straight on
    const u = t < 0 ? 0 : t > 1 ? 1 : t; let tx = a[p + 4] + (a[q + 4] - a[p + 4]) * u, tz = a[p + 5] + (a[q + 5] - a[p + 5]) * u; const l = hyp(tx, tz) || 1; tx /= l; tz /= l;
    out.x = a[p] + (a[q] - a[p]) * t + tz * off; out.z = a[p + 2] + (a[q + 2] - a[p + 2]) * t - tx * off; out.y = a[p + 1] + (a[q + 1] - a[p + 1]) * u; out.tx = tx; out.tz = tz; out.j = j; return out;
  }
  /** Forget points far behind. Returns how many were dropped so callers can fix their indices. */
  trim(j) { if (j < 40) return 0; this.a.copyWithin(0, j * ST, this.n * ST); this.n -= j; return j; }
}
let I0 = 0, I1 = 0, I2 = 0;
/** Points of a road in driving order, without the bends that are too small to matter (they would only make kinks) -> [x,y,z]* */
export function polyline(e, rev, out, tol = 0.2) {
  const p = e.pts, n = p.length / 3, keep = KEEP.length < n ? (KEEP = new Uint8Array(n * 2)) : KEEP; keep.fill(0, 0, n); keep[0] = keep[n - 1] = 1; STACK.length = 0; if (n > 2) STACK.push(0, n - 1);
  while (STACK.length) {
    const b = STACK.pop(), a = STACK.pop(), ax = p[3 * a], ay = p[3 * a + 1], az = p[3 * a + 2], dx = p[3 * b] - ax, dy = p[3 * b + 1] - ay, dz = p[3 * b + 2] - az, L2 = dx * dx + dz * dz || 1e-9; let w = tol, at = -1;
    for (let k = a + 1; k < b; k++) { const ex = p[3 * k] - ax, ez = p[3 * k + 2] - az, t = Math.max(0, Math.min(1, (ex * dx + ez * dz) / L2)), d = Math.max(hyp(ex - dx * t, ez - dz * t), Math.abs(p[3 * k + 1] - ay - dy * t) * 6); if (d > w) { w = d; at = k; } }
    if (at > 0) { keep[at] = 1; STACK.push(a, at, at, b); }
  }
  out.length = 0; for (let k = 0; k < n; k++) { const i = rev ? n - 1 - k : k; if (keep[i]) out.push(p[3 * i], p[3 * i + 1], p[3 * i + 2]); }
  return out;
}
let KEEP = new Uint8Array(256); const STACK = [];
