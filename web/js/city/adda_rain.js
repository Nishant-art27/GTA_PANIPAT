// Rain where people wait (adda.js). Whoever has to stay under the open sky puts up an umbrella or holds a hand over the head; the others run for the next roof and look out from there, those on the benches get up as well.
// Where it is dry: game/weather.js covered(). MADE UP: who has an umbrella with him, and its colour.
import { GESTURE as G } from '../traffic/limbs.js';
const { sin, cos, min, max, abs, hypot, atan2, floor, random, ceil, PI } = Math, frac = v => v - floor(v), START = 0.12, RUN = 0.22; // rain 0..1: from here on umbrellas, from here on they run
const UMB = [0x17181b, 0x17181b, 0x17181b, 0x17181b, 0x17181b, 0x5a1a20, 0x1d2a4a, 0x1f4a35, 0x7a2a52, 0x8a6a1e], SLOW = /^(elder|tau|dadi|chacha|saree|saree2)$/, STAYS = /^(bus|auto|guard|tt|chai)$/; // black most often, as in traffic/life.js
/** the colour of the umbrella somebody has with him, 0 = none: nobody with both hands under the shawl and no child */
export const umbrella = (kind, seed, sure) => /^(tau|dadi|boy2?|girl2?)$/.test(kind) || !sure && frac(seed * 71.3) > 0.5 ? 0 : UMB[floor(frac(seed * 317.7) * UMB.length)];
export function createRain(ctx, { B, say, clear, roomy, floorY, leave, gone, hidden }) {
  let t = 0, said = -99; const rain = () => ctx.weather?.rain ?? 0, dry = (x, y, z) => ctx.weather?.covered?.(x, y, z) ?? true, S = { ran: 0, off: 0 };
  /** does somebody get wet here? */
  const open = (x, y, z) => rain() > START && !dry(x, y, z);
  const brolly = function (F) { const o = this, m = B.L.id('chhata'); if (m >= 0 && o.gk === G.umbrella && o.ga > 0.4) F.add(m, o.x, o.y + (o.lift ?? 0) + 0.018 * o.amp * cos(2 * o.ph), o.z, o.h, 0, 0, 0, 0, 0, 0, o.umb, 0x222222, o.seed, (o.fade ?? 1) * min(1, (o.ga - 0.4) * 3), 0, 0, 0, 0, o.k0); };
  function give(o, sure) { o.umb = umbrella(o.kind, o.seed, sure); if (o.umb && !o.extra) o.extra = brolly; }
  /** the nearest dry place somebody can run to in a straight line: no wall, no step and no edge of a platform on the way, and dry a step further on too */
  function roof(o) {
    const turn = 6.28 * o.seed; for (const r of [2.5, 4.5, 7, 10, 14, 19, 25, 32, 40, 48]) for (let i = 0, m = r > 20 ? 32 : 16; i < m; i++) {
      const a = turn + 2 * PI / m * i, sx = sin(a), sz = -cos(a), x = o.x + r * sx, z = o.z + r * sz; if (!dry(x, o.y, z) || !dry(x + 0.9 * sx, o.y, z + 0.9 * sz) || ctx.collision.buildingAt(x, z) >= 0 || !clear(x, o.y, z) || !roomy(o.site, x, o.y, z, 0.6, o) || ctx.collision.raycast(o.x, o.y + 0.9, o.z, x, o.y + 0.9, z) < 1) continue;
      let flat = true; for (let k = 1, n = ceil(r / 0.7); k <= n && flat; k++) flat = abs(floorY(o.x + r * sx * k / n, o.z + r * sz * k / n, o.y) - o.y) < 0.2; if (flat) return [x, z];
    } return null;
  }
  /** up from the bench: another model, one step forward */
  function rise(o) { if (!o.sit) return; o.sit = false; o.kind = o.up ?? 'man1'; o.m = B.L.id(o.kind); o.x += 0.5 * sin(o.h); o.z -= 0.5 * cos(o.h); for (const k of ['limbs', 'raw', 'cw', 'cl', 'up']) delete o[k]; o.amp = 0; }
  function run(o) {
    const q = roof(o); if (!q) { away(o); return; }
    if (o.spot) { o.spot.o = null; o.spot.rest = t + 90 + 60 * random(); o.spot = null; } if (o.bag) { const f = o.site?.folk, i = f ? f.indexOf(o.bag) : -1; if (i >= 0) f.splice(i, 1); B.drop(o.bag); o.bag = null; } const w = o.mate; if (w) { w.mate = null; w.second = false; o.mate = null; o.second = false; w.flee = min(w.flee ?? 1e9, t + 0.4); }
    rise(o); o.way = [[o.x, o.z], q]; o.wi = 1; o.lane = o.side = 0; o.pace = SLOW.test(o.kind) ? 1.7 : 2.7 + 0.9 * o.seed; o.stay = { h: atan2(o.x - q[0], -(o.z - q[1])) }; S.ran++;
    if (t - said > 5 && hypot(o.x - ctx.player.pos.x, o.z - ctx.player.pos.z) < 30 && say(o, 'addabhaago', { rank: 2, far: 34, hear: 18 })) said = t;
  }
  /** no roof about, as on a bench in the park: he goes away and is a walker from now on (traffic/walkers.js) */
  function away(o) { rise(o); const W = B.L.walkers, w = W.bring({ kind: o.kind, m: o.m, x: o.x, y: o.y, z: o.z, h: o.h, seed: o.seed, k0: o.k0, ph: o.ph, amp: 0, col: o.col, col2: o.col2, umb: umbrella(o.kind, o.seed) }); if (!w.lost) { if (o.spot) { o.spot.o = null; o.spot.rest = t + 120; o.spot = null; } o.out = true; gone(o); S.off++; return; } const i = W.list.indexOf(w); if (i >= 0) W.list.splice(i, 1); o.flee = 1e9; }
  return Object.assign(S, { open, give, umbrella,
    tick(dt) { t += dt; },
    /** before somebody does what he does: is he getting wet, and does he run? */
    look(o, dt) {
      if (rain() <= START) { if (o.open !== undefined) { if (o.dash) o.pace = o.dash; if (!o.load && (o.way || o.beat)) o.g = 0; o.open = o.dash = o.flee = undefined; } return; }
      if ((o.skyT = (o.skyT ?? 0.6 * o.seed) - dt) <= 0) { o.skyT = o.way || o.beat ? 0.3 : 1 + o.seed; o.open = !dry(o.x, o.y, o.z); if (o.until) o.until = max(o.until, t + 25); } // nobody leaves the roof while it rains
      if (!o.open || o.asking || o.load) return; if (o.umb === undefined && !o.sit) give(o, STAYS.test(o.role));
      if (o.way) { if (!o.umb && !o.dash && !o.stay) { o.dash = o.pace; o.pace *= SLOW.test(o.kind) ? 1.2 : 1.7; } return; } if (o.beat || o.umb && !(o.mate && o.mate.umb === 0) || STAYS.test(o.role)) return;
      if (o.spot && (o.spot.still || o.sit || o.flee === 1e9) && hidden(o)) { const q = o.spot; leave(q); q.rest = t + 60 + 60 * random(); return; } if (o.lie || o.role === 'family' || rain() < RUN) return; o.flee ??= t + 0.3 + 4.5 * frac(o.seed * 7.1); if (t > o.flee) run(o);
    },
    /** after it is clear what the hands do: the umbrella comes first */
    hold(o) { if (o.load || o.sit) return; if (o.open) { if (o.umb) o.g = G.umbrella; else if (rain() > 0.3 && frac(o.seed * 13.3) < 0.7 && !/^(tau|dadi)$/.test(o.kind)) o.g = G.cover; } else if (o.open === false && (o.way || o.beat) && o.g) o.g = 0; },
    /** may somebody come to this place now? Benches, sheets and beds under the open sky stay empty while it rains, one in four stands there with an umbrella */
    no: (q, r) => open(q.x, q.y, q.z) && (q.role === 'sit' || q.still || !q.walk && !STAYS.test(q.role) && r > 0.25) });
}
