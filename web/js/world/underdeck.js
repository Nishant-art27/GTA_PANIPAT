// The car park under the elevated highway (owner's video of 24 Dec 2026, opposite SD College): cars stand close together between the two fences, round the piers.
// The stretch round the college is full as in the video, and so are the four bays north of Gohana Mod (owner's pictures, white vans among the cars). How far the car park goes on is not known: elsewhere only some bays are used, and more loosely (assumed).
// The vehicles go into the list landmarks.parked, so the traffic module draws them together with everything else in the same draw call.
import { PLAZA, CHOWK } from './gohana.js';
import { parking } from '../traffic/parking.js';
const FULL = [[5470, 5905], [4941, 5066]], PAVED = 13.3, R = 185, OUT = 215, BAY = 31.03, CARS = ['swift', 'dzire', 'bolero', 'alto', 'scorpio', 'wagonr', 'brezza', 'innova', 'i20', 'creta', 'baleno', 'ertiga', 'venue', 'alto', 'swift', 'wagonr', 'seltos', 'nexon'];
const SIZE = { bike: [2, 0.7], scooter: [1.86, 0.7], auto: [2.66, 1.32], erick: [2.8, 1.02], pickup: [4.7, 1.7] }, LONG = { innova: 4.74, scorpio: 4.5, ertiga: 4.4, seltos: 4.4, creta: 4.3 };
const rnd = n => { let h = Math.imul(n | 0, 374761393) + 668265263 | 0; h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 15, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export async function create(ctx) {
  const list = ctx.modules.landmarks?.parked; if (!list) return {}; const kept = await parking(); /* knows the bays where a kerb, a pole or a wall is in the way */ const st = await (await fetch('data/roadstruct.json')).json(), h = st.nh, n = h.x.length, S = new Float64Array(n); for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(h.x[i] - h.x[i - 1], h.z[i] - h.z[i - 1]);
  const zone = h.open.find(o => o[4] === 'viaduct'); if (!zone) return {};
  const at = s => { let a = 0, b = n - 2; while (a < b) { const m = a + b + 1 >> 1; if (S[m] <= s) a = m; else b = m - 1; } const dx = h.x[a + 1] - h.x[a], dz = h.z[a + 1] - h.z[a], l = Math.hypot(dx, dz) || 1, t = s - S[a]; return { x: h.x[a] + dx / l * t, z: h.z[a] + dz / l * t, dx: dx / l, dz: dz / l, y: h.y[a] }; };
  const near = (x, z) => { let b = 1e12, k = 0; for (let i = 0; i < n; i += 4) { const d = (h.x[i] - x) ** 2 + (h.z[i] - z) ** 2; if (d < b) { b = d; k = i; } } const q = at(S[k]); return { s: S[k] + (x - q.x) * q.dx + (z - q.z) * q.dz, o: (z - q.z) * q.dx - (x - q.x) * q.dz }; };
  // roads that pass below the deck stay free
  const free = [[PLAZA.p0 - 1, PLAZA.zebra[1] + 1], [CHOWK.s0 - 1, CHOWK.s1 + 1]]; for (const e of ctx.data.roads.edges) { if (e.elev) continue; const p = e.pts; for (let i = 0; i + 5 < p.length; i += 3) { if (Math.abs(p[i] - 100) > 1500) continue; const a = near(p[i], p[i + 2]); if (Math.abs(a.o) > 45) continue; const b = near(p[i + 3], p[i + 5]); if (a.s < zone[0] - 50 || a.s > zone[1] + 50 || a.o * b.o > 0 && Math.min(Math.abs(a.o), Math.abs(b.o)) > 13.9) continue; free.push([Math.min(a.s, b.s) - e.w / 2 - 4, Math.max(a.s, b.s) + e.w / 2 + 4]); } }
  const piers = h.piers, bays = new Map();
  function fill(k) {
    let vans = false; const s0 = piers[k], s1 = piers[k + 1] ?? s0 + BAY, mid = (s0 + s1) / 2, full = FULL.some(f => mid > f[0] && mid < f[1]), lot = full ? 0.9 : rnd(k * 97 + 5) < 0.34 ? 0.5 : 0, cars = [], W = []; vans = mid < 5066; if (!lot || at(mid).y < 5) return { cars, W };
    const put = (type, s, o, turn, seed) => { if (free.some(f => s > f[0] && s < f[1])) return; const [l, w] = SIZE[type] ?? [LONG[type] ?? 3.9, 1.74], lim = PAVED - (l * Math.abs(Math.sin(turn)) + w * Math.abs(Math.cos(turn))) / 2; o = Math.max(-lim, Math.min(lim, o)); /* all wheels on the paving, nobody through the fence */ const q = at(s), x = q.x - q.dz * o, z = q.z + q.dx * o, a = Math.atan2(q.dx, -q.dz) + turn; if (!kept.free(x, z)) return; cars.push({ type, x, y: 0, z, heading: a, seed, color: 0, ...(vans && type === 'innova' ? { color: 0xeeede8 } : {}), detail: SIZE[type] ? 0.36 : 0.5, shade: Math.abs(o) > 9 });
      const f = [Math.sin(a) * l / 2, -Math.cos(a) * l / 2], r = [Math.cos(a) * w / 2, Math.sin(a) * w / 2], C = [[x + f[0] + r[0], z + f[1] + r[1]], [x + f[0] - r[0], z + f[1] - r[1]], [x - f[0] - r[0], z - f[1] - r[1]], [x - f[0] + r[0], z - f[1] + r[1]]]; C.forEach((c, i) => W.push(c[0], c[1], C[(i + 1) % 4][0], C[(i + 1) % 4][1], 0, 1.3)); };
    // two rows with the nose to the fences, one double row in the middle; the lanes between them hold the piers
    for (const [row, o] of [[0, -11.1], [1, 11.1], [2, -2.35], [3, 2.35]]) for (let i = 0; i < 12; i++) {
      const id = k * 64 + row * 13 + i, r = rnd(id), slot = s0 + 1.3 + i * (s1 - s0 - 1.4) / 12, s = slot + (rnd(id + 7001) - 0.5) * 0.25; if (r > (row > 1 ? lot * 0.8 : lot)) continue; const seed = rnd(id + 311), turn = Math.PI / 2 * (rnd(id + 91) < 0.72 === o < 0 ? -1 : 1) + (rnd(id + 53) - 0.5) * 0.10, kind = rnd(id + 1207);
      if (kind < 0.07) for (const d of [-0.84, 0, 0.84]) put(rnd(id + d * 40) < 0.6 ? 'bike' : 'scooter', slot + d, o + Math.sign(o) * 0.8, turn, rnd(id + d * 77)); else put(vans && row === 1 && seed < 0.5 ? 'innova' : kind < 0.10 ? 'auto' : kind < 0.125 ? 'erick' : CARS[Math.floor(seed * CARS.length)], s, o + (rnd(id + 17) - 0.5) * 0.5, turn, seed);
    }
    // the two-wheelers on the west side, where the video was taken from, stand in data/parking.pack now: beside the service road, not in it
    return { cars, W };
  }
  let wait = 0; const drop = k => { const b = bays.get(k), gone = new Set(b.cars); bays.delete(k); if (gone.size) for (let i = list.length - 1; i >= 0; i--) if (gone.has(list[i])) list.splice(i, 1); ctx.collision.clearWalls('deckpark' + k); };
  function step() {
    const p = ctx.debugCam?.pos ?? ctx.player.pos; if (Math.abs(p.x - 100) > 1700 || p.y > 6.6) { // far away, or up on the deck where nothing of this can be seen
      for (const k of [...bays.keys()]) drop(k); return; } const q = near(p.x, p.z), side = Math.abs(q.o), r = Math.sqrt(Math.max(0, R * R - side * side)), o = Math.sqrt(Math.max(0, OUT * OUT - side * side));
    for (const k of [...bays.keys()]) if (Math.abs(piers[k] + BAY / 2 - q.s) > o || !o) drop(k); if (!r) return; let made = 0;
    for (let k = 1; k < piers.length - 1 && made < 4; k++) if (!bays.has(k) && Math.abs(piers[k] + BAY / 2 - q.s) < r) { const b = fill(k); bays.set(k, b); list.push(...b.cars); if (b.W.length) ctx.collision.setWalls('deckpark' + k, b.W); made++; }
  }
  for (let i = 0; i < 5; i++) step();
  return { bays, update(dt) { wait -= dt; if (wait > 0) return; wait = 0.3; step(); } };
}
