// What people and their work sound like round the player: the hum of the people who are really there (more people = louder, on the side where they stand), a song out of the loudspeaker of a shop, hammer and grinder of a garage,
// a tailor's machine, the plate of a tikki stall, the bells of the cane press, a printing press, a school yard at break, and late at night the watchman: his whistle, his stick on the road. The sounds are made in crowd_sound.js, the places are the doors (game/inside.js), stalls (traffic/life.js) and schools of the game.
// MADE UP: which shop has a radio and which song, who hammers and when, the hours of the school break. Used by city/sound.js: createNear(ctx, S) -> { update(dt, mix, hour), on: what plays now }
import { samples, RATE } from './crowd_sound.js';
import { isShut } from '../world/shops-hours.js';
const { min, max, abs, hypot, exp, sin, cos, floor, random, PI } = Math, hash = (x, z, k) => { const v = sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - floor(v); };
/** trade -> [sound, share of these shops that make it] */
const WORK = { garage: [['hammer', 0.62], ['grinder', 0.24]], steel: [['grinder', 0.55], ['hammer', 0.3]], tyre: [['hammer', 0.3]], cycle: [['hammer', 0.3]], tailor: [['sewing', 0.9]], uniform: [['sewing', 0.35]], fabric: [['sewing', 0.10]], printing: [['press', 0.7]], fastfood: [['tawa', 0.5]], dhaba: [['tawa', 0.55]], restaurant: [['tawa', 0.2]] };
const RADIO = { music: 0.9, barber: 0.6, electronics: 0.5, mobile: 0.4, dhaba: 0.35, garage: 0.28, salon: 0.25, electrical: 0.2, fastfood: 0.2, photo: 0.2, sweet: 0.16, kirana: 0.13, lights: 0.12, gifts: 0.12, shoes: 0.1, clothes: 0.07, mens: 0.07 };
/** how loud: [gain, metres up to which it can be heard, tone cut in Hz]. Measured in dB(A) against the bed of the bazaar: data/work/team/main/tests/sound_rec.js */
export const LOUD = { hum: [1.5, 30, 5200], song: [0.20, 34, 3300], hammer: [0.42, 46, 6500], grinder: [0.13, 46, 4200], sewing: [0.26, 14, 6000], tawa: [0.40, 26, 7000], bells: [0.34, 28, 9000], press: [0.26, 20, 3600], yard: [1.6, 95, 2600] };
const SITS = /^(sit|charpai|taash|bench|taap|mahila|cart|cloths|basket)/, BREAK = [[7.7, 8.15], [10.5, 11.1], [13.75, 14.35]];
export function createNear(ctx, S) {
  const P = ctx.player, M = ctx.modules, api = { on: {}, heads: 0 }, bufs = {}, mine = new Map(); let asked = false, t = 0, scan = 0, watch = 12 + 30 * random(), round = 0, found = {}, axis = 0;
  const schools = (ctx.data.places ?? []).filter(p => p.grp === 'school' && p.conf > 0.5 && !/coaching|classes|institute|academy|tuition|computer/i.test(p.name));
  const get = ac => { asked = true; samples().then(o => { for (const k in o) { const b = ac.createBuffer(1, o[k].length, RATE); b.copyToChannel(o[k], 0); bufs[k] = b; } }).catch(e => console.warn(e.message)); };
  /** works in spells: somebody hammers for half a minute, then he has tea */
  const busy = (x, z, k) => { const c = 38 + 50 * hash(x, z, k + 5); return (t / c + hash(x, z, k + 9)) % 1 < 0.62; };
  /** nearest source of every sound */
  function look(h) {
    const x = P.pos.x, z = P.pos.z, F = {}, put = (k, X, Z, y, id, more) => { const d = hypot(X - x, Z - z); if (d < LOUD[k][1] && (!F[k] || d < F[k].d)) F[k] = { x: X, z: Z, y, d, id: k + ':' + id, ...more }; }; if (abs(P.pos.y) > 3) return F;
    if (abs(P.speed) < 14 && M.inside?.around) M.inside.around(x, z, 46, d => { if (d.type !== 'shop' || d.dark || (d.ground ?? 0) > 2 || d.up || isShut(d.code, h)) return; const q = Math.round(d.x), w = Math.round(d.z), id = q + '_' + w; let r = hash(q, w, 1); for (const [k, share] of WORK[d.trade] ?? []) { if (r < share) { if (busy(q, w, 2)) put(k, d.x + d.nx * 0.4, d.z + d.nz * 0.4, 1.2, id); break; } r -= share; } if (hash(q, w, 3) < (RADIO[d.trade] ?? 0)) put('song', d.x + d.nx * 0.3, d.z + d.nz * 0.3, 2.3, id, { k: floor(4 * hash(q, w, 4)) }); });
    if ((ctx.weather?.rain ?? 0) < 0.35) for (const o of M.traffic?.life?.near ?? []) if (o.stall && !o.gone) { const n = o.n ?? ''; if (/juice/.test(n) && h > 8.5 && h < 21) { if (busy(floor(o.x), floor(o.z), 7)) put('bells', o.x, o.z, 1.2, floor(o.x) + '_' + floor(o.z)); } else if (/chaat/.test(n) && h > 10.5 && h < 22.6) { if (busy(floor(o.x), floor(o.z), 8)) put('tawa', o.x, o.z, 1.1, floor(o.x) + '_' + floor(o.z)); } }
    if (BREAK.some(([a, b]) => h > a && h < b)) for (const p of schools) if (abs(p.x - x) < 95 && abs(p.z - z) < 95) put('yard', p.x, p.z, 2, p.id); return F;
  }
  /** the people within 30 m, in two halves of the world left and right of the way the player goes: [weight, x, z] each */
  function people() {
    const x = P.pos.x, z = P.pos.z, L = M.traffic?.life, H = [[0, 0, 0], [0, 0, 0]]; if (!L) return H; const turn = P.heading - axis; if (abs(Math.atan2(sin(turn), cos(turn))) > 1.05) axis = P.heading; const c = cos(axis), s = sin(axis);
    for (const list of [L.walkers?.list ?? [], L.actors ?? [], L.near ?? []]) for (const o of list) { const dx = (o.mx ?? o.x) - x, dz = (o.mz ?? o.z) - z; if (abs(dx) > 30 || abs(dz) > 30 || o.thing || o.dog || o.gone || o.hidden || o.hl || o.down || o.cow) continue; if (list === L.near && !(o.stand || o.person || o.police || o.sits || o.stall || SITS.test(o.n ?? ''))) continue; const w = (abs((o.y ?? 0) - P.pos.y) > 3 ? 0.3 : 1) / (1 + (dx * dx + dz * dz) / 60), q = H[dx * c + dz * s > 0 ? 1 : 0]; q[0] += w; q[1] += w * dx; q[2] += w * dz; }
    return H;
  }
  api.update = (dt, mix, h) => {
    t += dt; if (!asked) { get(mix.ac); return; } if (!bufs.hum0) return; const x = P.pos.x, z = P.pos.z, y = P.pos.y, now = new Set(), play = (name, b, X, Y, Z, g, cut) => { if (!b || g < 0.004) return; now.add(name); mine.set(name, [b, X, Y, Z, cut]); mix.loop(name, b, X, Y, Z, g, cut); };
    if (t - scan > 1.4 || hypot(x - (found.x ?? 1e9), z - (found.z ?? 1e9)) > 14) { scan = t; found = look(h); found.x = x; found.z = z; }
    if ((h > 22.8 || h < 4.7) && !M.inside?.now && abs(y) < 2 && (watch -= dt * (abs(P.speed) < 9 ? 1 : 0.2)) < 0) { // he goes his round: every time from another corner, not far from the last one
      watch = 34 + 50 * random(); round += (random() - 0.5) * 1.6; const D = 20 + 22 * random(), X = x + sin(round) * D, Z = z - cos(round) * D, w = S.B?.whistle?.[1]; if (w) mix.shot(w, { x: X, y: 1.7, z: Z, gain: 0.42, ref: 8, cut: 5200, rate: 0.80 + 0.06 * random() }); api.watchman = { x: X, z: Z, y, at: t + 1.5 }; }
    const g = api.watchman; if (g && t >= g.at) { g.at = 1e9; if (bufs.lathi) mix.shot(bufs.lathi, { x: g.x, y: g.y + 0.3, z: g.z, gain: 1.6, ref: 12, cut: 4200, rate: 0.94 + 0.1 * random() }); }
    const H = people(), calm = (1 - 0.4 * min(1, ctx.weather?.rain ?? 0)) * (mix.loops.has('dangal2') || mix.loops.has('rally3') ? 0.35 : 1); /* those crowds have a voice of their own */ api.heads = H[0][0] + H[1][0]; H.forEach(([w, a, b], i) => { if (w <= 0) return; const d = hypot(a / w, b / w) || 1, k = max(1, 3.2 / d); play('hum' + i, bufs['hum' + i], x + a / w * k, y + 1.5, z + b / w * k, LOUD.hum[0] * calm * (1 - exp(-max(0, w - 0.5) / 6)), LOUD.hum[2]); });
    for (const k in found) { const q = found[k]; if (!q?.id) continue; const d = hypot(q.x - x, q.z - z), [g, r, cut] = LOUD[k], near = max(0, 1 - d / r) ** 0.6; if (k === 'song') { const own = M.radio?.on ? 0.25 : 1, b = M.radio?.tune?.(q.k); if (b) play(q.id + q.k, b, q.x, y + q.y, q.z, g * near * own, cut); } else if (k === 'yard') { const u = min(1, 18 / (d || 1)); play(q.id, bufs[k], x + (q.x - x) * u, y + q.y, z + (q.z - z) * u, min(0.8, g * near), cut); } /* a hundred children are heard over the roofs: put nearer, faded here */ else play(q.id, bufs[k], q.x, y + q.y, q.z, g * near, cut); }
    for (const [name, [b, X, Y, Z, cut]] of mine) if (!now.has(name)) { mix.loop(name, b, X, Y, Z, 0, cut); if (!mix.loops.has(name)) mine.delete(name); }
    api.on = Object.fromEntries([...now].map(n => [n, +(mix.loops.get(n)?.g.gain.value ?? 0).toFixed(3)]));
  };
  return api;
}
