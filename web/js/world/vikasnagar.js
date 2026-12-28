// Vikas Nagar + NFL, the place where the ride starts. Two independent parts, each in its own file; a broken part never takes the others down.
//   vikasnagar_nfl.js    National Fertilizers Limited plant (skyline, visible from 3 km)
//   vikasnagar_place.js  walls and gates of open plots, NFL boundary wall, township quarters, gateway, buses, water tower, what stands in the galis (geometry: vikasnagar_worker.js)
// Houses, schools and temples are ordinary buildings: pipeline/custom/vikas.json, traced by pipeline/vikas_*.py.
const PARTS = [['nfl', './vikasnagar_nfl.js'], ['place', './vikasnagar_place.js']];
export async function create(ctx) {
  const parts = {}, off = new Set((ctx.params.get('vskip') || '').split(','));   // ?vskip=nfl,place for tests
  await Promise.all(PARTS.map(async ([n, f]) => {
    if (off.has(n)) return;
    try { parts[n] = await (await import(f)).create(ctx) || {}; }
    catch (e) { (/Failed to fetch dynamically imported/i.test(e.message) ? console.info : console.error)(`vikas ${n}:`, e.message, e.stack); }
  }));
  return { parts, update(dt) { for (const n in parts) { const p = parts[n]; if (!p.update || p.dead) continue; try { p.update(dt); } catch (e) { p.dead = true; console.error(`vikas ${n} update:`, e); } } } };
}
