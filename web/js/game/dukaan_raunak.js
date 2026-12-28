// Life in shops, offices, kitchens and workshops while the player is inside: customers come through the door, look around, haggle, pay and go; staff works and walks about; now and then somebody says what one says there.
//   ctx.modules.raunak  { mine = the customers it has sent in, update(dt) }
// It only uses the people of the room (inside.crew, data/work/flow/ROOMS_API.md); nobody appears or vanishes while the player looks at the door. How many come depends on the hour and the trade: an estimate, no shop was counted. Words: data/work/team/dukaan/lines.
import { shelf } from './jhola_goods.js';
const { random, floor, hypot, sin, cos, min, abs } = Math, any = a => a[floor(random() * a.length)], HOST = /^(shopkeeper|salesman|owner|cashier)$/, FOOD = /^(restaurant|dhaba|fastfood|cafe)$/, DESK = /^(office|property|travel|finance|insurance|courier|event|transport|govt|post|police|bank|ngo|gasagency|photo)$/, SHOP_FLOOR = /^(factory|garage|tyre|cycle|carwash|timber|printing)$/;
const FOLK = ['man1', 'man2', 'jacket', 'sweater', 'kurta', 'office', 'lad', 'salwar', 'salwar2', 'saree', 'cardigan', 'college', 'pony', 'chacha'], LADIES = ['salwar', 'salwar2', 'saree', 'cardigan', 'college', 'pony'], RARE = /^(jewellery|furniture|watch|optical|music|building|paint|sanitary|steel|lights|computer|agri|battery)$/, BUSY = /^(kirana|supermarket|sweet|medical|dairy|produce|bakery)$/;
/** how full the shops are at this hour, 0..1 */
export const rush = h => h < 8 || h > 22 ? 0.12 : h < 10.5 ? 0.35 : h < 13.5 ? 0.75 : h < 16.5 ? 0.45 : h < 20.5 ? 1 : 0.4;
export async function create(ctx) {
  const M = ctx.modules, P = ctx.player; let life = 0, room = null, kind = '', next = 9, word = 6, mine = []; const I = () => M.inside, hour = () => ctx.clock?.h ?? 14, S = () => M.talk?.S;
  const frame = () => { const v = I().visit, R = v.Ls[0]; return { v, R, N: I().crew.nav(0), door: [(R.door[0] + R.door[1]) / 2, 0.75] }; };
  /** does he look towards the door, or is he close to it? Then nobody appears there */
  const watched = f => { const { at } = f.v, [u, d] = f.door, x = at.x + at.nz * u - at.nx * d - P.pos.x, z = at.z - at.nx * u - at.nz * d - P.pos.z, l = hypot(x, z), a = M.bike.camera.yaw; return l < 2 || (sin(a) * x - cos(a) * z) / (l || 1) > 0.35; };
  const quarter = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1]; return abs(x) > abs(y) ? x > 0 ? 1 : 3 : y > 0 ? 2 : 0; };
  function spot(f, from, near, r0, r1) { for (let k = 0; k < 14; k++) { const a = random() * 6.28, r = r0 + random() * (r1 - r0), u = near[0] + r * cos(a), d = near[1] + r * sin(a); if (u > 0.3 && d > 0.7 && u < f.R.W - 0.3 && d < f.R.D - 0.3 && f.N.free(u, d) && f.N.path(from, [u, d])) return [u, d]; } return null; }
  /** two of them haggle, line by line */
  function scene(name, a, b) { const T = S(), s = T?.pick?.scene?.([name], {}); if (!s) return; T.play(s.turns.map((t, i) => [i % 2 ? b : a, name, { rank: 1, text: { ...t, key: name }, act: 'talk', far: 14, hear: 10 }]), { while: () => !!room && !a.off && !b.off }); }
  const coins = q => M.money && M.sound?.mix?.small?.('glass', M.sound.B?.glasses?.[0], q.x, q.y + 1, q.z, 1.6, 0.25);
  function visit() {
    const c = I().crew, f = frame(), host = c.people.find(p => p.lv === 0 && HOST.test(p.who)); if (!host || watched(f)) return false; const m = any(/ladies|bangles|kids/.test(kind) ? LADIES : FOLK), at = f.N.near(f.door[0], f.door[1], 0.6); if (!at) return false; const mid = [f.R.W / 2, f.R.D * 0.55], a = spot(f, at, mid, 0.4, min(3.2, f.R.D * 0.4)), b = spot(f, at, [host.u, host.d], 0.85, 1.7); if (!b) return false;
    const q = c.add({ m, u: at[0], d: at[1], t: 2, who: 'customer', turn: random() - 0.5 }, 0), buys = random() < 0.7; q.born = life; mine.push(q); const away = () => { if (!room) return; c.do(q, [['go', f.door[0], f.door[1], 0], ['wait', 0.3]], () => { mine = mine.filter(p => p !== q); c.remove(q); }); };
    c.do(q, [...(a ? [['go', a[0], a[1]], ['do', any(['point', 'read', 'raise']), 4], ['wait', 2]] : []), ['go', b[0], b[1]], ['face', quarter(b, [host.u, host.d])]], () => { if (!room) return; if (random() < 0.6) scene('grahakmol', q, host); else say(q, 'grahakdaam'); c.do(q, [['do', 'talk', 7], ...(buys ? [['do', 'give', 0.9]] : [['wait', 1]])], () => { if (buys) coins(q); away(); }); }); return true;
  }
  const say = (o, what) => { try { return M.talk?.say?.(o, what, { rank: 2, hear: 10, act: 'talk' }) ?? null; } catch (e) { console.info('raunak:', e.message); return null; } };
  /** whoever only stands gets something to do */
  function arrive() {
    const c = I().crew, f = frame(), area = f.R.W * f.R.D; mine = []; next = 5 + 8 * random(); word = 5 + 4 * random(); for (const q of c.people) { if (q.job || q.task || q.sits || q.seat || q.want) continue; if (/^(worker|weaver|mechanic)$/.test(q.who)) q.job = [['do', 'work', 9], ['wait', 1.5], ['do', any(['work', 'raise', 'wash']), 6]]; else if (q.who === 'customer' && q.lv === 0 && !q.pair && shelf(kind).length && random() < 0.6) c.do(q, [['wait', 6 + 14 * random()], ['do', 'talk', 4], ['go', f.door[0], f.door[1], 0]], () => { if (room && !watched(frame())) c.remove(q); }); if (q.job) q.at = 0; }
    const h = hour(); if (DESK.test(kind) && area > 16 && h > 8.5 && h < 19.5) { const at = spot(f, f.R.spawn, [f.R.W / 2, f.R.D * 0.6], 0, 2.5); if (at) mine.push(c.add({ m: any(['office', 'sweater', 'cardigan', 'man2']), u: at[0], d: at[1], t: 0, who: 'clerk', job: [['roam', 2], ['do', 'read', 5], ['roam', 3], ['do', 'phone', 6], ['roam', 2], ['do', 'write', 5]] }, 0)); }
    if (kind === 'mall') { const g = c.people.find(p => p.who === 'guard'); if (g) S()?.later?.(1.6, () => say(g, 'mallguard')); }
  }
  /** somebody says what one says here */
  function speak() {
    const c = I().crew, lv = I().level, near = c.people.filter(p => p.lv === lv && !p.off && hypot(p.x - P.pos.x, p.z - P.pos.z) < 8), of = re => any(near.filter(p => re.test(p.who))) ?? null; if (!near.length || M.dukaan?.on || S()?.plays?.length) return;
    if (FOOD.test(kind) || kind === 'mall' && lv > 0) { const cook = random() < 0.3 && of(/^(cook|owner)$/), g = of(/^(customer|guest)$/); if (cook) say(cook, 'khanagaram'); else if (g) say(g, 'khanagrahak'); return; } if (kind === 'mall') { const g = of(/^(visitor|customer)$/); if (g) say(g, 'mallvisitor'); return; }
    if (DESK.test(kind)) { const a = of(/clerk|officer|office worker|cashier/), b = any(near.filter(p => p !== a && /visitor|customer|clerk|office worker/.test(p.who))); if (a && b && random() < 0.4) scene('daftarbaat', b, a); else if (a) say(a, 'daftar'); return; } if (SHOP_FLOOR.test(kind)) { const a = of(/worker|weaver|mechanic/); if (a) say(a, 'kaamgar'); return; }
    if (shelf(kind).length) { const g = of(/^customer$/); if (g) say(g, 'grahakdaam'); }
  }
  return {
    get mine() { return mine; }, visit, speak,
    update(dt) {
      const n = I()?.now ?? null; if (n !== room) { room = n; kind = n?.kind ?? ''; mine = []; if (room && I().visit && I().crew?.nav && !room.calm && kind !== 'home') arrive(); } if (!room || room.calm || I().busy || kind === 'home' || !I().visit) return;
      life += dt; for (const q of mine) if (q.born !== undefined && life - q.born > 70 && !watched(frame())) { mine = mine.filter(p => p !== q); I().crew.remove(q); break; } /* did not get through: gone while nobody looks */
      if ((word -= dt) <= 0) { word = 9 + 9 * random(); speak(); } if ((next -= dt) > 0) return; next = 2.5; const R = I().visit.Ls[0]; if (!shelf(kind).length || FOOD.test(kind) || R.W * R.D < 11 || R.W < 2.1 || M.dukaan?.on || mine.length > (R.W * R.D > 26 ? 2 : 0) || I().crew.people.length > 9) return;
      const k = rush(hour()) * (RARE.test(kind) ? 0.45 : BUSY.test(kind) ? 1.3 : 0.9); if (random() < k * 0.55 && visit()) next = 9 + 14 * random() / k;
    },
  };
}
