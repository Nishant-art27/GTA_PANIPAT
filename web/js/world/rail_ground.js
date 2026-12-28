// The track bed as ground: wheels, feet and hooves stand on ballast, sleepers and rails instead of sinking into them (ballast and rails of infra-rail.js are only a picture).
// Same cross-section as Railway.tile() draws, for ctx.ground.at. At a level crossing the road lies higher, below a bridge or above an underpass `yRef` decides as everywhere.
const CELL = 12, W = 1.72, SLEEPER = 1.375, BED = 0.205, TIE = 0.17, HALF = 0.874, HEAD = 0.036, TYRE = 0.13, K = (a, b) => a * 100003 + b; // half width of the ballast's top, of a sleeper; how far their tops lie below the rail; rail; half a tyre: how far beside a rail it begins to lift a wheel
/** height of the bed o metres from the axis of a track whose rail top lies at y */
export function bedAt(o, y) {
  o = Math.abs(o); if (o > W) return y - BED - (o - W) / Math.max(0.1, (y - 0.135) * 1.45) * (y - BED + 0.07); // the shoulder ends 7 cm in the soil
  const r = Math.abs(o - HALF) - HEAD, flat = o < SLEEPER ? TIE : BED; return y - (r <= 0 ? 0 : r < TYRE ? flat * r / TYRE : flat);
}
export function trackGround(ctx, tracks, P) {
  const cells = new Map(), S = []; // per piece: x, z, y, dx, dz (unit), dy per metre, length, how far the bed reaches
  for (const t of tracks) for (let i = 0; i + 1 < t.n; i++) {
    const a = 3 * (t.a + i), x = P[a], z = P[a + 2], ex = P[a + 3] - x, ez = P[a + 5] - z, l = Math.hypot(ex, ez); if (l < 0.01) continue;
    const y = P[a + 1] + t.dy, y1 = P[a + 4] + t.dy, w = W + Math.max(0.1, (Math.max(y, y1) - 0.135) * 1.45), id = S.push([x, z, y, ex / l, ez / l, (y1 - y) / l, l, w]) - 1, n = Math.ceil(l / CELL);
    for (let q = 0; q < n; q++) { const x0 = x + ex * q / n, x1 = x + ex * (q + 1) / n, z0 = z + ez * q / n, z1 = z + ez * (q + 1) / n;
      for (let cx = Math.floor((Math.min(x0, x1) - w) / CELL), mx = Math.floor((Math.max(x0, x1) + w) / CELL); cx <= mx; cx++) for (let cz = Math.floor((Math.min(z0, z1) - w) / CELL), mz = Math.floor((Math.max(z0, z1) + w) / CELL); cz <= mz; cz++) { const k = K(cx, cz), c = cells.get(k); if (!c) cells.set(k, [id]); else if (c[c.length - 1] !== id) c.push(id); } }
  }
  const base = ctx.ground.at;
  ctx.ground.at = function (x, z, yRef = 0, step = 1) {
    const g = base.call(this, x, z, yRef, step), c = cells.get(K(Math.floor(x / CELL), Math.floor(z / CELL))); if (!c) return g; let top = -1e9;
    for (let q = 0; q < c.length; q++) { const s = S[c[q]], ex = x - s[0], ez = z - s[1], t = ex * s[3] + ez * s[4]; if (t < -0.05 || t > s[6] + 0.05) continue; const o = ez * s[3] - ex * s[4]; if (o > s[7] || o < -s[7]) continue; const y = bedAt(o, s[2] + s[5] * t); if (y > top) top = y; }
    if (top <= g.y + 0.002 || top > yRef + step || g.edge >= 0 && top < g.y + 0.25) return g; // on the planks of a level crossing the road carries
    g.y = top; g.edge = -1; g.onRoad = false; g.surface = 'dirt'; return g;
  };
}
