// Map worker: gets the houses and the land from the page (they are loaded once), reads the roads on its own, hands GPU-ready arrays to the page and answers route questions, so the ride never waits for any of it.
import { loadJson } from '../core/pack.js';
import { roadArrays, buildingArrays, declutter, roadLabels, landTexture } from './mapdata.js';
import { tidy, shield } from './names.js';
import { Router } from './route.js';
const send = (type, o, move = []) => postMessage({ type, ...o }, move);
let router = null, roads = null, town; const city = new Promise(ok => { town = ok; }); const early = [], routers = {}, routerOf = mode => routers[mode] ??= new Router(roads, mode); // the one for walking is made when somebody walks for the first time
const graph = mode => { const flag = routerOf(mode).reach(); send('graph', { mode, flag, edges: roads.edges.length }, [flag.buffer]); };
async function main() {
  roads = await loadJson('data/roads.json.gz'); { const r = roadArrays(roads.edges); send('roads', r, [r.data, r.start.buffer]); } send('names', { list: roadLabels(roads.edges, tidy, shield) });
  router = routerOf('ride'); graph('ride'); for (const m of early.splice(0)) onmessage({ data: m });
  try { const b = buildingArrays((await city).houses); send('buildings', b, [b.xy.buffer, b.att.buffer, b.index.buffer, b.first.buffer, b.tiles.buffer]); } catch (e) { send('fail', { what: 'buildings', why: e.message }); }
  try { const N = (await city).land, m = N.meta || {}, g = m.landcover || m, lc = N.lc; if (lc && g.w && g.h && g.res) { const t = landTexture(lc, g.w, g.h); send('land', { ...t, x0: g.x0, z0: g.z0, res: g.res * t.step }, [t.data.buffer]); } } catch { /* no land cover yet: the map stays plain there */ }
  send('done', {});
}
onmessage = ({ data: m }) => {
  if (m.type === 'city') return town(m);
  if (m.type === 'places') { const s = declutter(m.xzr, m.gap); return send('places', { min: s, tag: m.tag }, [s.buffer]); }
  if (!router) { early.push(m); return; }
  if (m.type === 'graph') return graph(m.mode);
  if (m.type === 'width') { const e = router.E[m.edge]; if (e) e.w = m.w; return; }
  if (m.type === 'route') { const router = routerOf(m.mode || 'ride'); let r = null, best = null; for (const f of m.from) for (const t of m.to) { r = router.find(f, t, m.heading, m); if (r && (!best || r.time + (t.d || 0) / 3 < best.time + (best.off || 0) / 3)) { best = r; best.off = t.d || 0; } if (best && !m.all) break; } send('route', { id: m.id, route: best }); }
};
main().catch(e => send('fail', { what: 'map', why: e.message }));
