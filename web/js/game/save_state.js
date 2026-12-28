// What a saved game looks like, and what of it can be trusted. No browser needed: pipeline/check_save.mjs feeds it with broken files.
// file   { v, t, auto: game | null, slots: [game | null x 3], prefs: { settings of this browser } }
// game   { v, t (ms), area, road, km, min, me, own, cars, gone, taken, hour, weather, goal, inside, more, sum }
//   me      { x, y, z, h (compass radians), how: 'drive' | 'walk', at: 'own' | index in cars, look, light, view: [on foot 0 | 1, name of the driving view] }
//   own     { x, y, z, h, lies: -1 | 0 | 1 }      cars  the same with type, seed, color, lean
//   gone, taken   parked vehicles that are not at their old place any more   inside, weather, more   plain objects of the modules, each one checks its own
export const VERSION = 1, SLOTS = 3, FAR = 26000; // the last mapped road ends 16 km from the middle
const num = v => typeof v === 'number' && Number.isFinite(v), str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null, r = (v, n = 2) => +(+v).toFixed(n);
/** Fingerprint of a text (FNV-1a), to notice a file that was only half written or changed by hand */
export function sumOf(o) { const { sum, ...rest } = o; const s = JSON.stringify(rest); let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }
export const seal = o => ({ ...o, sum: sumOf(o) });
const place = p => { if (!obj(p) || ![p.x, p.z, p.h].every(num) || Math.abs(p.x) > FAR || Math.abs(p.z) > FAR) return null; const y = num(p.y) ? p.y : 0; return { x: r(p.x), y: y > -4 && y < 60 ? r(y) : 0, z: r(p.z), h: r(Math.atan2(Math.sin(p.h), Math.cos(p.h)), 4) }; };
const refs = l => Array.isArray(l) ? l.filter(s => typeof s === 'string' && s.length < 40).slice(-300) : [];
/** A saved game -> { game } with everything odd left out, or { why } when it can not be used. known(type): is there such a vehicle? */
export function check(g, known = () => true) {
  if (!obj(g)) return { why: 'nothing saved' }; if (!num(g.v) || g.v < 1) return { why: 'no version' }; if (g.v > VERSION) return { why: 'newer' };
  if (g.sum !== undefined && g.sum !== sumOf(g)) return { why: 'damaged' };
  const me = place(g.me); if (!me) return { why: 'no place' }; me.how = g.me.how === 'walk' ? 'walk' : 'drive'; me.look = num(g.me.look) ? r(g.me.look, 3) : me.h; me.light = !!g.me.light; me.view = [obj(g.me) && g.me.view?.[0] === 1 ? 1 : 0, str(g.me.view?.[1], 12)];
  const cars = [], index = new Map(); (Array.isArray(g.cars) ? g.cars.slice(0, 14) : []).forEach((c, i) => { const p = place(c); if (!p || typeof c.type !== 'string' || c.type === 'own' || !known(c.type)) return; index.set(i, cars.length); cars.push({ ...p, type: c.type, seed: num(c.seed) ? Math.abs(c.seed) % 1 : 0.5, color: num(c.color) ? c.color & 0xffffff : 0x6d7276, lies: Math.sign(c.lies) || 0, lean: num(c.lean) && Math.abs(c.lean) < 0.4 ? c.lean : 0.12 }); });
  me.at = me.how === 'drive' && index.has(g.me.at) ? index.get(g.me.at) : 'own'; const own = place(g.own) ?? { x: me.x, y: me.y, z: me.z, h: me.h }; own.lies = Math.sign(g.own?.lies) || 0;
  const goal = obj(g.goal) && num(g.goal.x) && num(g.goal.z) && Math.abs(g.goal.x) < FAR && Math.abs(g.goal.z) < FAR ? { x: r(g.goal.x, 1), z: r(g.goal.z, 1), name: str(g.goal.name, 80), up: !!g.goal.up } : null;
  return { game: { v: VERSION, t: num(g.t) ? g.t : 0, area: str(g.area, 60), road: str(g.road, 80), km: num(g.km) && g.km >= 0 ? r(g.km) : 0, min: num(g.min) && g.min >= 0 ? r(g.min, 1) : 0, me, own, cars, gone: refs(g.gone), taken: refs(g.taken), hour: num(g.hour) ? r((((g.hour % 24) + 24) % 24) % 23.9999, 3) : null, weather: obj(g.weather), goal, inside: obj(g.inside), more: obj(g.more) ?? {} } };
}
/** The whole file, whatever is in it */
export function read(f, known) {
  const o = obj(f) ?? {}, auto = check(o.auto, known), slots = Array.from({ length: SLOTS }, (_, i) => check(o.slots?.[i], known)), prefs = {}; for (const [k, v] of Object.entries(obj(o.prefs) ?? {})) if (/^panipat-[a-z0-9-]{2,24}$/.test(k) && !/^panipat-(save|edits|lost|took)/.test(k) && typeof v === 'string' && v.length < 4000) prefs[k] = v;
  return { t: num(o.t) ? o.t : 0, auto: auto.game ?? null, why: auto.why, slots: slots.map(s => s.game ?? null), lost: slots.map(s => s.why), prefs, keep: [o.auto, ...(Array.isArray(o.slots) ? o.slots : []), ...(Array.isArray(o.newer) ? o.newer : [])].filter(g => obj(g) && g.v > VERSION).slice(0, 6) }; // keep: written by a newer version, never thrown away
}
