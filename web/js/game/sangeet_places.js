// Which music belongs to which place. Real: the places (landmarks_list.js, places.json, bazaars.json), made up: that music plays there.
//   createPlaces(ctx) -> { at(x, z, foot) -> { tune, key, big } | null (the most special place he is in), stays(x, z, zone) -> still there, room(now) -> [tune, loudness] for the room he is in, list }      big: he hears it as soon as he comes in on foot; at small ones he has to stop
import { LIST } from '../world/landmarks_list.js';
const { min, max, hypot } = Math;
/** key of the landmark -> [tune, reach in metres, x, z when the middle is another one] */
const MARKS = { station: ['station', 105, -573, -57], bus: ['station', 45], newbus: ['station', 105], mosque: ['itihaas', 60], lodi: ['itihaas', 42], cannon: ['itihaas', 28], kalaamb: ['itihaas', 95], hemu: ['itihaas', 48], museum: ['itihaas', 40], kosminar1: ['itihaas', 28], kosminar2: ['itihaas', 32], dargah: ['aastha', 55], devi: ['aastha', 75], gurudwara: ['aastha', 34], pehli: ['aastha', 34], mittal: ['mall', 72], funcity: ['mall', 58], angel: ['mall', 45], agro: ['mall', 38], vishal: ['mall', 40], gold: ['dhaba', 28], hotels: ['dhaba', 32], mandi: ['galiyan', 110], sabzi: ['galiyan', 80], mandi2: ['galiyan', 60], halipark: ['savera', 150] };
const CATS = [[/place_of_worship|^religious/, 'aastha', 26], [/^(movie_theater|shopping_mall)$/, 'mall', 34], [/restaurant|^cafe$|bakery|dessert|coffee|^food|^(hotel|lodging|resort)$/, 'dhaba', 13], [/^(textile_manufacturer|manufacturer|industrial_company)$/, 'karkhana', 38], [/^(park|botanical_garden)$/, 'savera', 36]];
/** in rooms: kind -> [tune, how loud]. Not named = as in a shop; null = silent: lessons, prayers of others, somebody is ill */
const ROOMS = [[/^(school|college|coaching|play|library|court)/, null], [/restaurant|dhaba|dining|cafe|food|sweet|bakery|hotel|gold|lobby|liquor|juice|chai/, ['dhaba', 0.8]], [/mall|cinema|mittal|angel|agro|vishal|funcity|supermarket|electronics|mobile|computer/, ['mall', 0.8]], [/temple|gurudwara|dargah|devi|mosque|church|prayer/, ['aastha', 0.75]], [/^home$/, ['ghar', 0.75]], [/^(station|bus|newbus|booking|waiting)$/, ['station', 0.7]], [/museum/, ['itihaas', 0.8]], [/loom|carpet|godown|workshop|textile|yarn/, ['karkhana', 0.6]], [/clinic|dental|medical|hospital|bank|office|atm|secretariat|institute/, ['ghar', 0.4]]];
export function createPlaces(ctx) {
  const list = [], add = (key, tune, x, z, r, big, rank) => { if (Number.isFinite(x + z)) list.push({ key, tune, x, z, r, big, rank }); };
  for (const o of LIST) { const m = MARKS[o.key] ?? (/^nfl_/.test(o.key) ? ['karkhana', min(o.r ?? 60, 120)] : null); if (m) add(o.key, m[0], m[2] ?? o.x, m[3] ?? o.z, m[1], true, 3); }
  add('handloom', 'karkhana', 421, 172, 42, true, 3); const s = ctx.data.meta?.spawn; if (s) add('ghar', 'ghar', s.x, s.z, 24, false, 4);
  for (const q of ctx.data.places ?? []) for (const [re, tune, r] of CATS) if (re.test(q.cat ?? '')) { add('p' + q.id, tune, q.x, q.z, r, false, tune === 'karkhana' ? 0.5 : 2); break; }
  const roads = []; for (const b of ctx.data.bazaars ?? []) for (const l of b.lines ?? []) for (let i = 0; i + 3 < l.length; i += 2) roads.push([l[i], l[i + 1], l[i + 2], l[i + 3], b.name]);
  const off = (q, x, z) => { const dx = q[2] - q[0], dz = q[3] - q[1], t = max(0, min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / (dx * dx + dz * dz || 1))); return hypot(q[0] + dx * t - x, q[1] + dz * t - z); }, near = (x, z) => { let d = 1e9, n = ''; for (const q of roads) { const e = off(q, x, z); if (e < d) { d = e; n = q[4]; } } return [d, n]; };
  return {
    list, roads, at(x, z) { let best = null, v = 0; for (const o of list) { const d = hypot(o.x - x, o.z - z); if (d > o.r) continue; const w = o.rank + 0.9 * (1 - d / o.r); if (w > v) { v = w; best = o; } } if (v < 2) { const [d, n] = near(x, z); if (d < 13) return { key: 'b' + n, tune: 'galiyan', big: true, road: true }; } return best; },
    stays(x, z, o) { return o.road ? near(x, z)[0] < 32 : hypot(o.x - x, o.z - z) < o.r * 1.25 + 12; }, room(now) { const k = String(now?.kind ?? ''); for (const [re, v] of ROOMS) if (re.test(k)) return v; return ['galiyan', 0.45]; },
  };
}
