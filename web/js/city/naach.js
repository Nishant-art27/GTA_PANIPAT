// The player dances, key Y on foot: Bhangra, Naagin, Patang, Thumka, Balle balle (bike/dance.js). Y again = the next step, walking off ends it. The view swings round to his face; the mouse takes it back at any time.
// Music: the wedding band when one is close, the radio when it is on, otherwise a song out of his own phone, thin and tinny. The feet follow the beat of whatever plays.
// People come from all sides and stand round him (bheed.js), film him with their phones, join in, and somebody gives him a little money. In a wedding procession the party stays with him, throws notes over him and gives a shagun (11, 21, 51, 101). Drivers he holds up and policemen have their own opinion.
//   ctx.modules.naach { on, move, key(), stop(), crowd, S (for tests) }        event moment { kind: 'naach', n } when it has become a feast
import { createDance, MOVES } from '../bike/dance.js'; import { createBheed } from './bheed.js'; import { typing } from '../ui/dom.js';
const { min, max, abs, hypot, random, floor, round, PI } = Math, any = a => a[floor(random() * a.length)], rnd = (a, b) => a + (b - a) * random(), wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
const BPS = [95 / 60, 101 / 60, 86 / 60, 74 / 60], BAND = 108 / 60, BAR = [4 / BPS[0], 4 / BPS[1]]; // beats a second of the radio's songs and of the wedding tune
const SHAGUN = [11, 21, 51, 101], TIP = [5, 10, 10, 20];
export async function create(ctx) {
  const P = ctx.player, M = ctx.modules, B = M.bike, W = B?.walker; if (!W) return {};
  const D = W.dance = createDance(), C = B.controls, cam = B.camera, crowd = createBheed(ctx, { most: 13 }), toast = s => ctx.events.emit('toast', s);
  let t = 0, first = true, step = 0, next = 0, seen = [], eyes = false, swung = false, phone = null, song = 0, good = 0, paid = 0, purse = { x: 1e9, z: 0, n: 0 }, wed = { M: null, n: 0 }, feast = -999, clock = 0, cops = 0, rain = 0; const S = { said: [], paid: [], get seen() { return seen; }, get phone() { return phone; }, D };
  // ---------------------------------------------------------------------------------------------------------------- what plays
  const wedding = () => { const w = M.moments?.parts?.baraat, p = w?.party; if (!p || p.halt > 0) return null; let d = 1e9; for (const o of p.men) if (o.role === 'dance') d = min(d, hypot(o.x - P.pos.x, o.z - P.pos.z)); return { w, p, d }; };
  function hush(secs = 0.25) { if (!phone) return; const c = phone.c; try { phone.g.gain.setTargetAtTime(0, c.currentTime, secs / 3); phone.src.stop(c.currentTime + secs * 2); } catch { /* already over */ } phone = null; }
  function ring() { const c = M.audio?.ac; if (phone || c?.state !== 'running' || !M.audio.bus) return; const b = M.radio?.tune?.(song); if (!b) return; const f = (type, hz) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = hz; n.Q.value = 0.8; return n; }, src = c.createBufferSource(), g = c.createGain(), from = 2 * BAR[song]; src.buffer = b; src.loop = true; src.loopStart = from; src.loopEnd = 30 * BAR[song]; g.gain.value = 0; g.gain.setTargetAtTime(M.inside?.now ? 0.30 : 0.42, c.currentTime, 0.08); src.connect(f('highpass', 380)).connect(f('lowpass', 4600)).connect(g).connect(M.audio.bus); src.start(0, from); phone = { c, src, g, at: c.currentTime }; }
  function music() { const w = wedding(); if (w && w.d < 40) { hush(0.6); D.bps = BAND; return w; } if (M.radio?.on && M.radio.song >= 0) { hush(0.4); D.bps = BPS[M.radio.song]; return w; } ring(); D.bps = BPS[song]; return w; }
  // ---------------------------------------------------------------------------------------------------------------- on and off
  const api = { S, crowd, get on() { return D.on; }, get move() { return D.on ? MOVES[D.move] : ''; }, stop,
    key() { if (D.on) { toast(D.next(true)); return; } if (P.mode !== 'walk') { toast('Naachna hai to pehle utro: E'); return; } if (B.act || !W.ground || (M.police?.state ?? 'free') !== 'free') return; t = good = 0; next = 1.4; cops = 2.6; step = 0; song = first ? 0 : floor(random() * 2); D.start(first ? 0 : floor(random() * MOVES.length)); D.beat = 0; seek = 0; eyes = cam.name() === 'eyes'; if (eyes) { cam.glide(0.6); cam.set('third'); cam.snap = false; cam.arm = 99; } swung = false; M.inside?.around?.(P.pos.x, P.pos.z, 20, () => {}); /* the doors are looked up by a worker: asked now, known when the first ones come out */ toast(first ? `${D.name()}! ${matchMedia('(pointer: coarse)').matches ? 'Wahi button' : 'Y'}: agla step, chal pado to band` : D.name()); first = false; } };
  /** the side from which one sees him dance: his face, if a wall is there the next best with room for the camera (else it hangs over his head and looks past him) */
  const SIDES = [PI - 0.42, PI + 0.42, PI - 0.95, PI + 0.95, PI - 1.5, PI + 1.5, 1.0, -1.0, 0]; let side = SIDES[0], seek = 0; const room = s => { const a = P.heading + s, sn = Math.sin(a), cs = Math.cos(a), y = P.pos.y + 1.5; return ctx.collision.raycast(P.pos.x, y, P.pos.z, P.pos.x - sn * 2.8, y + 1.05, P.pos.z + cs * 2.8, 0.6) >= 1; }, open = () => t < 1.4 || !room(side) ? SIDES.find(room) ?? 0 : side;
  function stop() { if (!D.on) return; D.stop(); hush(0.5); crowd.go(); const K = M.traffic?.life?.walkers; for (const o of seen) if (K && !o.w.on && !o.w.after) o.w.gaze = min(o.w.gaze ?? 0, K.clock + rnd(0.3, 1.4)); seen = []; if (P.mode !== 'walk') return; if (swung || eyes) cam.glide(0.55); if (swung) { cam.yaw = P.heading; C.look.pitch = 0; } if (eyes) { cam.set('eyes'); cam.snap = false; } }
  addEventListener('keydown', e => { if (e.code !== 'KeyY' || e.repeat || ctx.uiFocus || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return; api.key(); });
  ctx.events.on?.('teleport', stop);
  // ---------------------------------------------------------------------------------------------------------------- the street
  const say = (o, what, x = {}) => { const r = M.talk?.say?.(o, what, { rank: 2, far: 40, hear: 22, ...x }); if (r) S.said.push([what, r.r ?? r.text?.r ?? '']); return r; };
  const near = (o, r) => hypot(o.x - P.pos.x, o.z - P.pos.z) < r && abs(o.y - P.pos.y) < 2.2;
  /** a policeman, or a driver who cannot get past */
  const cop = r => { let b = null, d = r; for (const o of M.traffic?.life?.near ?? []) if (o.police && !o.gone) { const e = hypot(o.x - P.pos.x, o.z - P.pos.z); if (e < d) { d = e; b = o; } } return b; };
  const held = () => { let b = null, d = 15; for (const v of M.traffic?.sim?.list ?? []) { if (v.v > 0.8 || v.red || v.empty) continue; const ux = P.pos.x - v.x, uz = P.pos.z - v.z, a = ux * v.fx + uz * v.fz, s = abs(-ux * v.fz + uz * v.fx); if (a > 0 && a < d && s < 2.2 && abs(v.y - P.pos.y) < 2) { d = a; b = v; } } return b; };
  function people(d, w) {
    const T = M.traffic, L = T?.life, K = L?.walkers; if (!K) return; const x = P.pos.x, y = P.pos.y, z = P.pos.z, party = w && w.d < 8 ? w : null;
    if (t > 2.5 && !party && !w?.p) crowd.call(d, x, y, z, cam.yaw); seen = seen.filter(o => { const ok = !o.w.down && !o.w.on && !o.w.after && K.list.includes(o.w) && t < o.till && !crowd.has(o.w); if (!ok && !crowd.has(o.w) && !o.w.on && !o.w.after) o.w.gaze = min(o.w.gaze ?? 0, K.clock + 0.4); return ok; });
    for (const u of K.list) { if (seen.length >= 6) break; if (!u.st || u.dog || u.down || u.on || u.after || u.sk || crowd.has(u) || seen.some(o => o.w === u) || !near(u, 15) || random() > 0.09) continue; const r = random(); seen.push({ w: u, till: t + rnd(7, 18), act: u.carry ? '' : r < 0.42 ? 'phone' : r < 0.6 ? 'point' : r < 0.72 ? 'hips' : r < 0.82 ? 'folded' : '', at: 0 }); }
    for (const o of seen) { o.w.gaze = K.clock + 1.2; o.w.gx = x; o.w.gz = z; if (o.act && L.t > o.at) { o.at = L.t + 3; L.act(o.w, o.act, 3.6); } }
    const n = seen.length + crowd.here + (party ? 12 : 0); good = n >= 2 ? good + d : max(0, good - d);
    if (party) { if (wed.M !== party.p) wed = { M: party.p, n: 0 }; party.w.stay?.(6); if ((rain -= d) <= 0) { rain = rnd(4, 7); party.w.toss?.(x, y, z); } }
    // ---- what they say
    if ((next -= d) <= 0) {
      const road = held(), all = [...seen.map(o => o.w), ...crowd.list.filter(o => o.here).map(o => o.w)], man = party ? any(party.p.men.filter(o => /^(dance|notes|walk)$/.test(o.role) && near(o, 11))) : null, r = random();
      const done = man ? say(man, 'naachbaraat', { act: 'wave' }) : road && r < 0.55 ? say(road, 'naachroad', { rank: 3, mood: 'angry' }) : all.length ? say(any(all), 'naachsee') : road ? say(road, 'naachroad', { rank: 3 }) : null; next = done ? rnd(3.4, 6.5) : 0.8;
    }
    if ((cops -= d) <= 0) { cops = 1.5; const c = cop(24); if (c && (M.police?.state ?? 'free') === 'free') { if (say(c, 'naachpolice', { rank: 4, act: 'what', face: true })) cops = rnd(13, 20); } }
    // ---- and what they give
    if (hypot(purse.x - x, purse.z - z) > 60 || clock - purse.at > 300) purse = { x, z, n: 0, at: clock }; const most = party ? SHAGUN.length : 3, had = party ? wed.n : purse.n;
    if (good > (had ? 17 : 9) && had < most && M.money && (M.police?.state ?? 'free') === 'free') { const who = party ? any(party.p.men.filter(o => /^(notes|walk)$/.test(o.role) && near(o, 16))) : any([...seen, ...crowd.list.filter(o => o.here)].map(o => o.w).filter(u => !/^(boy|girl)/.test(T.fleet.models[u.m]?.name ?? ''))); if (who) { const sum = party ? SHAGUN[had] : any(TIP); good = 0; if (party) wed.n++; else purse.n++; M.money.add(sum, party ? 'Shagun' : 'Inaam'); S.paid.push(sum); say(who, 'naachgood', { rank: 4, act: 'hand', face: true }); if (party) party.w.toss?.(x, y, z); } }
    if (t > 16 && n >= 7 && clock - feast > 240) { feast = clock; M.radio?.news?.('dance', 3, 3); ctx.events.emit('moment', { kind: 'naach', x, z, n }); toast(party ? 'Baraat ki jaan ho tum!' : 'Sadak par mehfil jam gayi!'); }
  }
  // ---------------------------------------------------------------------------------------------------------------- the frame
  api.update = dt => {
    clock += dt; if (!D.on) { if (crowd.n) { crowd.beat(dt, D.bps); crowd.idle(dt); } return; } t += dt;
    if (P.mode !== 'walk' || B.act || abs(C.mx) + abs(C.mz) > 0.15 || (M.police?.state ?? 'free') !== 'free') { stop(); return; }
    crowd.beat(dt, D.bps); if (phone) { const want = (phone.c.currentTime - phone.at) * D.bps, e = want - D.beat, o = e - 2 * round(e / 2); D.beat += o * min(1, dt * 3); }
    // the view swings round to his face as long as nobody touches the mouse
    if (!ctx.debugCam && t > 0.5 && C.look.idle > 1.1) { if ((seek -= dt) <= 0) { seek = 0.8; side = open(); } const o = wrap(P.heading + side - cam.yaw), v = min(0.95, (t - 0.5) * 0.9); if (abs(o) > 0.02) { cam.yaw = wrap(cam.yaw + Math.sign(o) * min(abs(o) * 1.6, v) * dt); swung = true; } C.look.pitch += (0.24 - C.look.pitch) * min(1, 0.9 * dt); } // and a little higher, over the heads
    if ((step += dt) < 0.1) return; const d = step; step = 0; const w = music(); if (!M.inside?.now) people(d, w);
  };
  return api;
}
