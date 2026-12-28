// Triangulates every building footprint once (seen from above) for the height field that blocks lamp light and sky light.
import { ShapeUtils } from '../../vendor/three/build/three.core.js';
self.onmessage = ({ data: { xy, start, h, kind, tiles } }) => {
  const n = h.length, pos = new Float32Array(xy.length / 2 * 3), idx = [], first = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) {
    first[i] = idx.length; const s = start[i], e = start[i + 1], ring = [];
    for (let v = s; v < e; v++) { pos[3 * v] = xy[2 * v]; pos[3 * v + 1] = h[i]; pos[3 * v + 2] = xy[2 * v + 1]; ring.push({ x: xy[2 * v], y: xy[2 * v + 1], equals(o) { return o.x === this.x && o.y === this.y; } }); }
    if (kind[i] === 13 || ring.length < 3) continue;             // a petrol pump canopy is open underneath
    try { for (const [a, b, c] of ShapeUtils.triangulateShape(ring, [])) idx.push(s + a, s + b, s + c); } catch { /* broken ring: no shadow from it */ }
  }
  first[n] = idx.length;
  const ranges = []; for (let t = 0; t + 3 < tiles.length; t += 4) { const a = first[tiles[t + 2]], b = first[tiles[t + 2] + tiles[t + 3]]; if (b > a) ranges.push(tiles[t], tiles[t + 1], a, b - a); }
  const index = new Uint32Array(idx), rg = new Int32Array(ranges); self.postMessage({ pos, index, ranges: rg }, [pos.buffer, index.buffer, rg.buffer]);
};
