// Saved games. The ride goes on by itself where it stopped; three more places can be kept by hand (settings, or K for "save now").
// Where: a file on this computer through the own server (api/save, written beside and renamed, the state before stays as .old) and a copy in the browser. The newer one that is whole counts. On a website (core/host.js) there is only the browser.
// When: a copy in the browser every 8 s while something changes, the file at most every 45 s, right after getting in or out, and when the page is closed or hidden. Nobody who only looks at a place (?at=, ?cam=, a test) reads or writes anything; tests that want it say ?save=1.
//   early(ctx)   before the city is built: the saved game, so that the right streets are loaded first      ctx.modules.save  { now(), keep(i), load(i), drop(i), fresh(), slots, last, on }
import { SEATS } from '../bike/vehicles.js';
import { ownServer } from '../core/host.js';
import { VERSION, SLOTS, check, read, seal } from './save_state.js';
const KEY = 'panipat-save', URL_ = 'api/save', known = t => !!SEATS[t], { hypot, round } = Math, r2 = v => round(v * 100) / 100;
export const wanted = P => P.has('save') ? P.get('save') !== '0' : !P.has('at') && !P.has('cam') && !P.has('skip') && !P.has('traffic') && !navigator.webdriver;
const local = v => { try { if (v === undefined) return JSON.parse(localStorage.getItem(KEY) || 'null'); if (v === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return null; } };
const mine = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^panipat-(?!save|edits|lost|took)/.test(k)) o[k] = localStorage.getItem(k); } } catch { /* private window */ } return o; };
let file = null;
/** -> the saved game to go on with, or null. Never throws, never waits longer than two seconds */
export async function early(ctx) {
  if (!wanted(ctx.params)) return null; let far = null; if (ownServer) try { const q = await fetch(URL_, { signal: AbortSignal.timeout(2000) }); if (q.ok) far = await q.json(); } catch { /* no server for saved games: the copy in the browser is enough */ }
  const A = read(far, known), B = read(local(), known); file = B.t > A.t && (B.auto || !A.auto) ? B : A; for (const [i, g] of (file === A ? B : A).slots.entries()) if (!file.slots[i] && file.t === 0) file.slots[i] = g; if (!file.auto && (file === A ? B : A).auto) file.auto = (file === A ? B : A).auto;
  // a browser that knows nothing yet takes over the settings of the file, once
  try { if (Object.keys(A.prefs).length && localStorage.getItem('panipat-settings') === null && !sessionStorage.getItem('panipat-took')) { sessionStorage.setItem('panipat-took', '1'); let n = 0; for (const [k, v] of Object.entries(A.prefs)) if (localStorage.getItem(k) === null) { localStorage.setItem(k, v); n++; } if (n && A.prefs['panipat-settings']) { location.reload(); await new Promise(() => {}); } } } catch { /* private window */ }
  if (ctx.params.has('new')) { file.auto = null; history.replaceState(null, '', location.pathname); } return file.auto;
}
export async function create(ctx) {
  const P = ctx.player, M = ctx.modules, B = M.bike, ui = M.ui, on = wanted(ctx.params) && !!B; file ??= read(null, known); const was = on ? ctx.saved : null, sum = { km: was?.km ?? 0, min: was?.min ?? 0 }; let dirty = false, quick = 9, slow = 0, tick = 0, sent = '', last = was?.t ?? 0, fault = false, lx = P.pos.x, lz = P.pos.z, mode = P.mode + P.type, ready = false;
  // ---------------------------------------------------------------------------------------------------------------- what there is to keep
  const spot = v => ({ x: r2(v.x), y: r2(v.y), z: r2(v.z), h: round(v.heading * 1e4) / 1e4, lies: v.lies });
  function game() {
    const cars = B.cars.mine.filter(v => !v.own), sits = B.act === 'off' ? null : B.vehicle, e = ctx.data.roads.edges[P.edge]; const g = { v: VERSION, t: Date.now(), area: ui?.areas?.at(P.pos.x, P.pos.z)?.name ?? '', road: e?.name ?? '', km: r2(sum.km), min: round(sum.min * 10) / 10,
      me: { x: r2(P.pos.x), y: r2(P.pos.y), z: r2(P.pos.z), h: round(P.heading * 1e4) / 1e4, how: sits ? 'drive' : 'walk', at: !sits || sits.own ? 'own' : cars.indexOf(sits), look: r2(B.camera.yaw), light: !!P.headlight, view: [B.camera.walk, B.camera.drive.name()] },
      own: spot(B.own), cars: cars.map(v => ({ ...spot(v), type: v.type, seed: r2(v.g.seed ?? 0.5), color: v.g.color ?? 0x6d7276, lean: v.lie })), gone: [...B.cars.gone].slice(-300), taken: [...(M.traffic?.life?.taken ?? [])].slice(-300), hour: ctx.clock.fixed ? null : r2(ctx.clock.h), weather: ctx.weather?.save?.() ?? null, goal: ui?.gps?.goal ?? null, inside: null, more: {} };
    for (const n in M) if (n !== 'save' && n !== 'inside' && typeof M[n]?.save === 'function' && typeof M[n]?.load === 'function') try { const o = M[n].save(); if (o) g.more[n] = o; } catch (err) { console.info('save', n, err.message); }
    try { g.inside = M.inside?.save?.() ?? null; } catch (err) { console.info('save inside', err.message); } return seal(g);
  }
  const pack = () => ({ v: VERSION, t: Date.now(), auto: file.auto, slots: file.slots, prefs: mine(), ...(file.keep?.length ? { newer: file.keep } : {}) });
  /** hard: also into the file. Nothing is written while somebody is on the way in or out of a vehicle, unless the page is closing */
  function write(hard, closing = false) {
    if (!on || !ready || ctx.cinema) return false; /* cinema: the film at the beginning takes him through the city, that is nothing to keep */ if (!closing && (B.act || P.air)) { slow = Math.max(slow, 43); return false; } file.auto = game(); last = file.auto.t; dirty = false; quick = 0; const o = pack(), a = local(o), text = JSON.stringify(o); if (!hard) return !!a; slow = 0; if (!ownServer) { if (!a && !fault && !closing) ui?.toast('The game could not be saved here.', { icon: 'warn', bad: true }); fault = !a; return !!a; } if (text === sent) return true; sent = text;
    return fetch(URL_, { method: 'POST', keepalive: text.length < 6e4, headers: { 'Content-Type': 'application/json' }, body: text }).then(q => { if (!q.ok) throw new Error(q.status); fault = false; return true; }).catch(err => { sent = ''; if (!a && !fault && !closing) ui?.toast('The game could not be saved here.', { icon: 'warn', bad: true }); fault = true; console.info('save:', err.message); return !!a; });
  }
  // ---------------------------------------------------------------------------------------------------------------- and back again
  function put(v, c) { v.phys.place(c.x, c.z, c.h, c.y); v.stand = 1; v.calm = 9; v.sync(); }
  const lay = (v, side) => { if (side && v.two) { v.phys.tip(side, 0, 0); v.phys.fell = false; v.stand = 0; v.calm = 0; } };
  function restore(g) {
    const L = M.traffic?.life; for (const k of g.gone) B.cars.gone.add(k); if (L) for (const k of g.taken) if (!L.takeParked(k)) L.taken.add(k);
    const V = g.cars.map(c => B.cars.make(c.type, { x: c.x, y: c.y, z: c.z, heading: c.h, seed: c.seed, color: c.color, lean: c.lean })), me = g.me; put(B.own, g.own);
    if (me.how === 'walk') { B.onFoot(me.x, me.z, me.y, me.h); lay(B.own, g.own.lies); } else if (me.at !== 'own') { B.enter(V[me.at]); lay(B.own, g.own.lies); } else { B.own.phys.place(me.x, me.z, me.h, me.y); B.own.stand = 0; } V.forEach((v, i) => { if (v !== B.vehicle) lay(v, g.cars[i].lies); });
    B.camera.walk = me.view[0]; if (me.view[1]) B.camera.drive.set(me.view[1]); B.camera.yaw = me.look; B.camera.snap = true; P.headlight = me.light; if (g.weather && !ctx.params.has('weather')) try { ctx.weather?.load?.(g.weather); } catch (err) { console.info('weather:', err.message); }
    for (const n in g.more) try { M[n]?.load?.(g.more[n]); } catch (err) { console.info('load', n, err.message); }
  }
  /** the walls of the streets are there now: is there room for him where he stood? The city may have been built anew since */
  async function settle(g) {
    if (g.inside && M.inside?.load) try { if (await M.inside.load(g.inside)) return; } catch (err) { console.info('load inside', err.message); }
    if (P.mode !== 'walk') { const f = B.phys; if (!f.fits(P.pos.x, P.pos.z, P.heading, P.pos.y)) ctx.events.emit('teleport', { x: P.pos.x, z: P.pos.z, y: P.pos.y, heading: P.heading }); return; }
    const ok = (x, z) => !B.cars.stand(x, z, P.pos.y, null), door = g.inside; if (door) for (const q of [1.2, 2, 3]) { const x = door.x + door.nx * q, z = door.z + door.nz * q; if (hypot(x - P.pos.x, z - P.pos.z) < 30 && ok(x, z)) { B.onFoot(x, z, P.pos.y, Math.atan2(door.nx, -door.nz)); return; } } if (ok(P.pos.x, P.pos.z)) return; for (let q = 0.6; q < 9; q += 0.6) for (let a = 0; a < 6.2; a += 0.5) { const x = P.pos.x + Math.cos(a) * q, z = P.pos.z + Math.sin(a) * q; if (ok(x, z)) { B.onFoot(x, z, P.pos.y, P.heading); return; } } B.toRoad();
  }
  if (was) try { restore(was); } catch (err) { console.error('saved game:', err); B.toRoad(); }
  ctx.events.on('ready', async () => {
    if (was) try { await settle(was); } catch (err) { console.info('saved game:', err.message); }
    ready = true; lx = P.pos.x; lz = P.pos.z; mode = P.mode + P.type; if (!on) return;
    if (was) { if (was.goal) setTimeout(() => ui?.gps?.to(was.goal), 900); ui?.toast(`Going on where you stopped${was.area ? ': ' + was.area : ''}`, { icon: 'flag', ms: 6500, action: ['New game', () => ui.toast('Leave this ride? Money and Panipat Darshan start from zero.', { icon: 'warn', ms: 9000, action: ['Start again', () => api.fresh()] })] }); } // one careless tap must not cost everything he has earned
    else if (file.why === 'damaged' || file.why === 'newer') ui?.toast(file.why === 'newer' ? 'The saved game was written by a newer version. It is kept, a new one starts.' : 'The saved game was damaged, so a new one starts.', { icon: 'warn', ms: 7000 });
  });
  if (on) { const leave = () => { if (ready) write(true, true); }; addEventListener('pagehide', leave); document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); }); for (const e of ['goal', 'weather', 'settings', 'money', 'job']) ctx.events.on(e, () => { dirty = true; }); }
  const wait = ms => new Promise(ok => setTimeout(ok, ms)), again = async () => { try { sessionStorage.removeItem('panipat-lost'); } catch { /* private window */ } ready = false; await wait(60); location.href = location.pathname + (ctx.params.has('save') ? '?save=1' : ''); };
  const send = async () => { const o = pack(), a = local(o); sent = ''; if (!ownServer) return !!a; return fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }).then(q => q.ok).catch(() => !!local()); };
  const api = {
    on, get last() { return last; }, get slots() { return file.slots; }, get auto() { return file.auto; }, game, check: g => check(g, known), sum,
    /** K: everything as it is now */
    async now() { if (!on) return false; if (B.act || P.air) { ui?.toast('One moment, then save again.', { ms: 1800 }); return false; } const ok = await write(true); if (ok) ui?.toast('Saved: ' + (file.auto.area || 'here'), { icon: 'flag', ms: 2200 }); return ok; },
    async keep(i) { if (!on || !(i >= 0 && i < SLOTS)) return false; file.slots[i] = game(); return send(); }, async drop(i) { file.slots[i] = null; return send(); },
    /** goes on with a kept game: the page starts again, that is the only way to be sure that nothing of the present one is left over */
    async load(i) { const g = file.slots[i]; if (!on || !g) return false; file.auto = seal({ ...g, t: Date.now() }); await send(); await again(); return true; },
    async fresh() { file.auto = null; await send(); await again(); return true; },
    update(dt) {
      if (!on || !ready) return; sum.min += dt / 60; if (P.mode !== 'walk') sum.km += Math.abs(P.speed) * dt / 1000; quick += dt; slow += dt; tick += dt; if (tick < 0.5) return; tick = 0;
      if (hypot(P.pos.x - lx, P.pos.z - lz) > 2) { lx = P.pos.x; lz = P.pos.z; dirty = true; } const m = P.mode + P.type; if (m !== mode && !B.act) { mode = m; dirty = true; slow = 99; } if (dirty && slow > 45) write(true); else if (dirty && quick > 8) write(false);
    },
  };
  return api;
}
