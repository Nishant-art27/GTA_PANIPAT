// A crowd gathers. Whoever walks nearby and sees something worth seeing comes over, stands in a half circle, films it with the phone, joins in, and goes on his way when it is over. The more stand there, the more come.
// Out of the doors of houses and open shops come some as well (game/inside.js knows the doors).
// Made for the dancing player (naach.js); anybody can use it: const B = createBheed(ctx, { most, from, does }) (does = what they do there, by kind, like DOES); ten times a second B.call(d, x, y, z, yaw, dance) with yaw = the direction the player looks in (the half circle is open towards him), B.beat(dt, bps) every frame, B.go() at the end.
// People belong to traffic/walkers.js: while somebody is here, w.after moves him, afterwards walkers.again(w) brings him back to his pavement.
const { min, max, abs, hypot, sin, cos, asin, atan2, PI, random, floor } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; }, rnd = (a, b) => a + (b - a) * random(), any = a => a[floor(random() * a.length)];
const KID = /^(boy|girl)/, LAD = /^(lad|college|pony|jacket|man2)/, OLD = /^(elder|tau|dadi|chacha|gwala|kurta)/, LADY = /^(sal|sar|cardigan)/;
/** what they do there, by kind */
const DOES = { kid: ['dance', 'dance', 'dance', 'wave', 'dance'], lad: ['phone', 'dance', 'phone', 'dance', 'point', 'phone'], old: ['folded', 'back', 'hips', 'dance', 'folded'], lady: ['phone', 'folded', '', 'dance', 'phone', 'hips'], man: ['phone', 'dance', 'folded', 'hips', 'phone', 'point'] }, PACE = { kid: 3.4, lad: 2.7, old: 1.25, lady: 1.9, man: 2.1 };
const AT_HOME = ['boy', 'girl', 'boy2', 'girl2', 'boy', 'salwar', 'salwar2', 'cardigan', 'saree2', 'dadi', 'lad', 'sweater', 'chacha', 'tau'], AT_WORK = ['man1', 'man2', 'man3', 'office', 'sweater', 'jacket', 'worker', 'lad', 'sikh'];
export function createBheed(ctx, { most = 12, from = 45, does = DOES } = {}) {
  const M = ctx.modules, col = ctx.collision, c0 = { x: 0, y: 0, z: 0 }; let list = [], next = 1.2, out = 0, X = 0, Y = 0, Z = 0, lively = true;
  const T = () => M.traffic, W = () => T()?.life?.walkers, name = w => T().fleet.models[w.m]?.name ?? '', sort = n => KID.test(n) ? 'kid' : LAD.test(n) ? 'lad' : OLD.test(n) ? 'old' : LADY.test(n) ? 'lady' : 'man';
  /** a free place in the half circle, or null */
  function spot(yaw, kid) {
    const mine = ctx.player.bike?.pos; for (let k = 0; k < 14; k++) {
      const a = yaw + rnd(-1.85, 1.85), r = kid ? rnd(2.5, 3.6) : rnd(3.2, 6.2), x = X + sin(a) * r, z = Z - cos(a) * r; if (list.some(o => hypot(o.x - x, o.z - z) < 0.8) || mine && hypot(mine.x - x, mine.z - z) < 1.35) continue; c0.x = x; c0.y = Y; c0.z = z; if (col.resolve(c0, 0.34, Y + 0.45).hit) continue;
      const g = ctx.ground.at(x, z, Y, 0.45)?.y; if (!(abs(g - Y) < 0.35) || T().hitTest?.(x, z, 0.35, Y)?.hit || col.raycast(x, Y + 1.3, z, X, Y + 1.3, Z) < 1) continue; return [x, z];
    } return null;
  }
  /** somebody comes out of a door close by to see what is going on -> a walker, or null */
  function emerge() {
    const I = M.inside, K = W(), L = T().life, h = ctx.clock?.h ?? 12; if (!I?.around || typeof K.bring !== 'function' || out >= 7) return null; const D = []; I.around(X, Z, 20, d => { if (d.type === 'place' || (d.type === 'home' ? h < 6.5 || h > 22.5 : h < 9 || h > 20.5)) return; const q = hypot(d.x - X, d.z - Z); if (q > 3.5 && q < 26) D.push(d); });
    for (let k = 0; k < 5 && D.length; k++) { const d = D.splice(floor(random() * D.length), 1)[0], x = d.x + d.nx * 0.5, z = d.z + d.nz * 0.5; if (col.raycast(d.x + d.nx * 0.9, Y + 1.4, d.z + d.nz * 0.9, X, Y + 1.4, Z) < 1) continue; const g = ctx.ground.at(x, z, Y, 0.45)?.y; if (!(abs(g - Y) < 0.6)) continue; const kind = any(d.type === 'home' ? AT_HOME : AT_WORK), m = L.id(kind); if (!(m >= 0)) continue; out++; const kid = KID.test(kind);
      return K.bring({ kind, m, sk: /saree|girl/.test(kind), dog: false, top: 1.2, k0: kid ? rnd(0.72, 0.92) : rnd(0.94, 1.06), col: 0, col2: 0, umb: 0, x, y: g, z, h: atan2(d.nx, -d.nz), seed: random(), fade: 0 }); }
    return null;
  }
  /** the way to the place leads round him in the middle and round his motorbike, not through them */
  function round(w, to, D) {
    const b = ctx.player.bike?.pos; for (const [x, z, r] of [[X, Z, 1.5], b ? [b.x, b.z, 1.35] : [1e9, 0, 1]]) { const px = x - w.x, pz = z - w.z, d = hypot(px, pz); if (d > D + 0.5 || d > 9) continue; const at = atan2(px, -pz), off = wrap(to - at), need = d < r ? PI / 2 + min(0.9, 2 * (r - d)) : asin(r / d); if (abs(off) < need) to = wrap(at + (off >= 0 ? need : -need)); } return to;
  }
  function drop(o, back = true) { o.off = true; const w = o.w; w.lift = 0; if (w.after === step) { w.after = null; if (back && !w.down) W()?.again?.(w); } }
  /** walkers.js calls this instead of its own step */
  function step(w, dt) {
    const o = list.find(q => q.w === w); if (!o || o.off) { w.after = null; return false; } o.t += dt; const L = T().life, going = o.leave > 0 && (o.leave -= dt) <= 0; if (going) { drop(o); return true; }
    const dx = o.x - w.x, dz = o.z - w.z, D = hypot(dx, dz); if (!o.here && D < 0.22) { o.here = true; o.t = 0; } if (o.here && D > 0.9) o.here = false; if (!o.here && (o.jam > 1.6 || o.t > 40)) { if (hypot(w.x - X, w.z - Z) < 9) { o.x = w.x; o.z = w.z; o.here = true; } else { drop(o); return true; } }
    const want = o.here ? atan2(X - w.x, -(Z - w.z)) + (o.act === 'dance' && lively ? o.swing : 0) : round(w, atan2(dx, -dz), D), dh = wrap(want - w.h); w.h = wrap(w.h + clamp(dh, -5 * dt, 5 * dt)); const top = o.here ? 0 : o.sp * clamp(D * 1.3, 0.3, 1); w.v += (top * (abs(dh) > 1.2 ? 0.25 : 1) - w.v) * min(1, dt * 5); const x0 = w.x, z0 = w.z; if (!o.here) { w.x += sin(w.h) * w.v * dt; w.z -= cos(w.h) * w.v * dt; }
    if (!o.here && ++o.n % 2 === 0) {
      c0.x = w.x; c0.y = w.y; c0.z = w.z; const q = col.resolve(c0, 0.24, w.y + 0.45); if (q.hit) { if (q.stuck) { w.x = x0; w.z = z0; } else { w.x = c0.x; w.z = c0.z; } }
      for (const v of T().sim.list) { const ux = w.x - v.x, uz = w.z - v.z; if (abs(ux) > 7 || abs(uz) > 7 || abs(v.y - w.y) > 2) continue; const a = ux * v.fx + uz * v.fz, b = -ux * v.fz + uz * v.fx, HW = v.T.hw + 0.3; if (abs(b) < HW && a < v.T.len / 2 + 0.3 && a > -(v.T.tail ?? v.T.len / 2) - 0.3) { const k = (HW - abs(b)) * (b < 0 ? -1 : 1); w.x += -v.fz * k; w.z += v.fx * k; } }
      const g = ctx.ground.at(w.x, w.z, w.y, 0.45)?.y; if (Number.isFinite(g) && abs(g - w.y) < 0.6) w.y += (g - w.y) * 0.4;
    }
    const m = o.here ? 0 : hypot(w.x - x0, w.z - z0) / (dt || 1); o.jam = top > 0.8 && m < 0.35 ? o.jam + dt : max(0, o.jam - dt); w.vx = (w.x - x0) / (dt || 1); w.vz = (w.z - z0) / (dt || 1); w.ph += min(m, 4.5) * dt * (w.sk ? 6.4 : m > 2 ? 3.3 : 4.65) / w.k0; w.amp += (min(1.25, m / 1.6) * (w.sk ? 0.55 : 1) - w.amp) * min(1, dt * 7); w.fade = min(1, w.fade + 1.8 * dt); w.sx = w.sz = 0; w.alarm = 0; w.hold = false; w.gaze = 0;
    if (o.here && o.act && L.t > o.at) { o.at = L.t + 2.4; L.act?.(w, lively || o.act !== 'dance' ? o.act : 'wave', 3); } return true;
  }
  const api = {
    get list() { return list; }, get n() { return list.length; }, /** how many are there already */ get here() { let n = 0; for (const o of list) if (o.here && !o.leave) n++; return n; }, has: w => list.some(o => o.w === w),
    call(d, x, y, z, yaw) {
      X = x; Y = y; Z = z; lively = true; const K = W(); if (!K || typeof K.again !== 'function') return; for (const o of list) if (!o.off && (o.w.down || !K.list.includes(o.w) || o.w.after !== step || abs(o.w.y - Y) > 2 || hypot(o.w.x - X, o.w.z - Z) > from + 15)) drop(o); list = list.filter(o => !o.off);
      if ((next -= d) > 0 || list.length >= most) return; next = rnd(0.5, 1.3) / (1 + list.length * 0.22); let best = null, b = from;
      for (const w of K.list) { if (!w.st || w.dog || w.cow || w.down || w.on || w.after || w.carry || w.run || abs(w.y - Y) > 1.5) continue; const D = hypot(w.x - X, w.z - Z) * (KID.test(name(w)) ? 0.5 : 1) * rnd(0.6, 1.4); if (D < b && col.raycast(w.x, w.y + 1.4, w.z, X, Y + 1.4, Z) >= 1) { b = D; best = w; } }
      if ((!best || b > 17) && random() < 0.8) best = emerge() ?? best; if (!best) return; const s = sort(name(best)), p = spot(yaw, s === 'kid'); if (!p) return; if (best.lead) best.lead = null; for (const u of K.list) if (u.lead === best) u.lead = null; list.push({ w: best, x: p[0], z: p[1], act: any(does[s]), sort: s, sp: PACE[s] * rnd(0.88, 1.15), t: 0, n: 0, jam: 0, at: 0, here: false, leave: 0, swing: 0, s: best.seed * 9 }); best.gaze = 0; best.after = step;
    },
    /** the dancers go up and down on the beat */
    beat(dt, bps) { if (!list.length) return; const t = T().life.t; for (const o of list) { if (!o.here || o.act !== 'dance' || !lively) { if (o.w.lift && !o.w.down) o.w.lift = max(0, o.w.lift - dt * 0.3); continue; } const e = min(1, o.t / 0.8); o.w.lift = e * 0.055 * abs(sin(PI * bps * t + o.s)); o.w.turn = e * 0.30 * sin(PI * bps * 0.5 * t + o.s); o.swing = 0.7 * sin(PI * bps * 0.25 * t + o.s); } },
    /** it is over: they wave, look a moment longer and go, one after the other. now = at once */
    go(now) { lively = false; out = 0; for (const o of list) if (now) drop(o); else if (!o.leave) o.leave = rnd(1.2, 6); if (now) list = []; },
    /** somebody of them, best one who stands there already */
    one(ok = () => true) { const a = list.filter(o => !o.leave && ok(o)), h = a.filter(o => o.here); return h.length ? any(h) : a.length ? any(a) : null; }, idle(dt) { if (list.some(o => o.off)) list = list.filter(o => !o.off); void dt; }
  };
  return api;
}
