// Builds road tiles off the main thread. init loads its own copy of roads.json, so nothing big is copied between threads.
import { loadJson } from '../core/pack.js';
import { RoadNet } from './roads_geo.js';
import { Structures } from './roads_struct.js';
import { paintSignals } from './street_paint.js';
let net = null, struct = null, extra = null;
const pack = B => { const n = B.p.length / 3; if (!B.i.length) return null; let r = 0, y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const p = B.p; for (let i = 0; i < p.length; i += 3) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1]; if (p[i + 2] < z0) z0 = p[i + 2]; if (p[i + 2] > z1) z1 = p[i + 2]; } r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2;
  const o = { n, sphere: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, r], pos: Float32Array.from(p), index: n < 65536 ? Uint16Array.from(B.i) : Uint32Array.from(B.i) }; if (B.r) { o.aR = Float32Array.from(B.r); o.aS = Uint8Array.from(B.s); o.aT = Uint8Array.from(B.t); } if (B.n) { o.nor = Int8Array.from(B.n, v => Math.round(v * 127)); o.uv = Float32Array.from(B.uv); o.aK = Uint8Array.from(B.k); } return o; };
const bufs = o => o ? Object.values(o).filter(v => v?.buffer).map(v => v.buffer) : [];
onmessage = async e => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      const j = u => fetch(new URL(u, m.base)).then(r => r.ok ? r.json() : null); const [roads, st] = await Promise.all([loadJson('data/roads.json.gz'), j('data/roadstruct.json')]); struct = st; net = new RoadNet(roads, struct); for (const [i, w] of m.widths) net.setWidth(i, w); if (struct) extra = new Structures(net, struct); paintSignals(net, await j('data/signals.json').catch(() => null));
      postMessage({ id: m.id, r: { extra: !!extra } }); return;
    }
    if (m.type === 'width') { net.setWidth(m.i, m.w); extra?.reset?.(); postMessage({ id: m.id, r: 1 }); return; }
    if (m.type === 'surface') { const s = pack(net.tile(m.tx, m.tz, m.lod)), k = extra && m.lod < 2 ? pack(extra.kerbs(m.tx, m.tz, m.lod)) : null; postMessage({ id: m.id, r: { s, k } }, [...bufs(s), ...bufs(k)]); return; }
    if (m.type === 'struct') { const q = extra ? extra.tile(m.tx, m.tz, m.lod) : null, s = q ? pack(q.B) : null, w = q ? Float32Array.from(q.walls) : null, b = q?.B.bars ? pack(q.B.bars) : null; postMessage({ id: m.id, r: { s, w, b } }, [...bufs(s), ...bufs(b), ...(w ? [w.buffer] : [])]); }
  } catch (x) { postMessage({ id: m.id, err: String(x.stack || x) }); }
};
