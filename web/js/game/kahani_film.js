// The short films of the story: two to four people beside the road, the camera cuts to whoever speaks, over the shoulder of the one he talks to. Everything is worked out on the spot in the living city: where they can stand and from where nothing is in the way.
//   createFilm(ctx, cast) -> { play(id, {spot, spy, where, keep}) = {done, actors}, on, skip(), update(dt), leave(list), stage(spot, n) }        Space or a touch = next line, Esc = the whole film
// The frame (black slabs, words, card) has the look of the opening film: css/intro.css (.cinema). ctx.cinema is true meanwhile: nothing is saved, the instruments are hidden.
import * as THREE from 'three';
import { h, text, show } from '../ui/dom.js';
import { locate } from '../ui/route.js';
import { FILMS } from './kahani_text.js'; import { SUN_DIR } from '../sky/sky_glsl.js';
import { PEOPLE } from './kahani_plan.js';
const { sin, cos, atan2, hypot, min, max, abs } = Math, soft = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const HAND = { angry: 'angry', laugh: 'laugh', scared: 'plead', sad: 'folded' };
export function createFilm(ctx, cast) {
  const P = ctx.player, M = ctx.modules, B = M.bike, ui = M.ui, E = ctx.data.roads.edges, cam = ctx.camera;
  const words = h('p', { class: 'words ktalk', role: 'log' }, h('b'), h('span')), card = h('div', { class: 'where' }, h('b'), h('span')), hint = h('div', { class: 'cue on' }, h('kbd', null, 'Space'), h('span', null, 'aage')), black = h('div', { class: 'black' }), el = h('div', { class: 'cinema kfilm', hidden: true }, black, h('div', { class: 'slab top' }), h('div', { class: 'slab low' }), card, words, hint); document.body.append(el);
  let F = null, layer = null; const D = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  // ---------------------------------------------------------------------------------------------------------------- where
  const high = (x, z, y) => { const q = ctx.ground.at(x, z, y, 0.6); return Number.isFinite(q?.y) ? q.y : y; }, free = (x, z, y) => !B.cars.stand(x, z, y, null) && !B.cars.parkedAt(x, z, y, 0.35) && abs(high(x, z, y) - y) < 0.5;
  const ray = (a, b, ya, yb) => ctx.collision.raycast(a.x, a.y + ya, a.z, b.x, b.y + yb, b.z) ?? 1;
  /** places for n people and him near a spot on the road {x, z, y, edge, h}: he on one side, the others opposite, and room for a picture of all of them. -> {me, L: [..], ways: how many views are free} or null */
  function stage(at, n, spy = 0, to = null) {
    const e = E[at.edge], L = locate(e, at.x, at.z), s = sin(at.h), c = -cos(at.h), rx = -c, rz = s, y = at.y, all = [], day = (ctx.night ?? 0) < 0.4, sun = SUN_DIR; /* faces in the light rather than in the shade */
    const mine = to && (to.x - L.x) * rx + (to.z - L.z) * rz < 0 ? -1 : 1; /* the side where the house is */ for (const side of [mine, -mine]) for (const o of [1.3, 2, 0.8, 2.8, 3.8, 0.3]) for (const a of [0, 3, -3, 6, -6, 9.5, -9.5, 13, -13]) for (const turn of [1, -1]) {
      const px = L.x + rx * side * (e.w / 2 + o) + s * a, pz = L.z + rz * side * (e.w / 2 + o) + c * a, dx = s * turn, dz = c * turn, nx = rx * side, nz = rz * side, put = (u, v) => ({ x: px + dx * u + nx * v, z: pz + dz * u + nz * v, y });
      const L1 = [put(0.72, 0), put(0.98, -0.9), put(0.92, 0.95), put(1.9, 0.1)].slice(0, n), me = spy ? put(-spy, 0) : put(-0.78, 0); if (![me, ...L1].every(q => free(q.x, q.z, y))) continue;
      me.y = high(me.x, me.z, y); for (const q of L1) q.y = high(q.x, q.z, y); const g = { me, L: L1, dx, dz, nx, nz }, v = views(g, L1[0], me).length + views(g, me, L1[0]).length, lit = day ? [me, ...L1].filter(q => ray(q, { x: q.x + sun.x * 30, z: q.z + sun.z * 30, y: q.y }, 1.6, 1.6 + sun.y * 30) > 0.98).length / (n + 1) : 0, q = min(v, 12) * 1.5 + lit * 3 - abs(a) * 0.16 - o * 0.5 + (side === mine ? 2.5 : 0); all.push([q, { ...g, ways: v }]); if (n < 3 && v >= 4 && abs(a) < 4 && (!day || lit > 0.9) && (spy || wide(g, to))) return all.at(-1)[1];
    } all.sort((a, b) => b[0] - a[0]); /* rather a little further on than so cramped that all of them never fit into one picture */ return (spy ? null : all.slice(0, 24).find(q => wide(q[1], to))?.[1]) ?? all[0]?.[1] ?? null;
  }
  /** cameras for whoever speaks (a), as b sees him: [close over the shoulder, from the other side, wider] as far as nothing is in between */
  function views(g, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, l = hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, O = []; const far = l > 4;
    for (const [d, w, up, fov] of far ? [[2.3, 0.5, 1.62, 36], [2.3, -0.5, 1.62, 36], [2.6, 1.3, 1.7, 38], [2.6, -1.3, 1.7, 38]] : [[l + 0.50, 0.50, 1.64, 23], [l + 0.50, -0.50, 1.64, 23], [1.35, 0.80, 1.6, 27], [1.35, -0.80, 1.6, 27], [2.3, 1.9, 1.62, 25], [2.3, -1.9, 1.62, 25], [1.05, 0.35, 1.6, 40], [1.05, -0.35, 1.6, 40]]) {
      const x = a.x + ux * d - uz * w, z = a.z + uz * d + ux * w, q = { x, z, y: a.y, up, fov, w }; if (ray(q, a, up, 1.55) < 0.98 || ray(a, q, 1.3, up) < 0.98 || B.cars.parkedAt(x, z, a.y, 0.3) || B.cars.stand(x, z, a.y, null)) continue; O.push(q);
    } return O;
  }
  /** all of them in one picture, for the beginning: everybody beside the others and none in front of another, faces rather than backs. The best of all places from which nothing is in the way */
  function wide(g, to = null) {
    const A = [g.me, ...g.L], n = A.length, m = { x: 0, z: 0, y: g.me.y }; for (const o of A) { m.x += o.x / n; m.z += o.z / n; } let best = null, top = 0.62;
    for (const [r, up, fov] of n > 2 ? [[4.4, 2.3, 44], [5.4, 2.5, 38], [3.6, 2.1, 50]] : [[4.6, 1.9, 40], [3.6, 1.8, 44], [2.9, 1.7, 50]]) for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12, x = m.x + sin(a) * r, z = m.z - cos(a) * r, q = { x, z, y: m.y, up, fov, w: 0 }; let sep = 9, face = 0, ok = true; const W = A.map(o => ({ o, d: hypot(o.x - x, o.z - z), a: atan2(o.x - x, -(o.z - z)) }));
      for (let k = 0; k < n && ok; k++) { if (W[k].d < 1.6) ok = false; const to = k ? g.me : g.L[0], f = atan2(to.x - A[k].x, -(to.z - A[k].z)); face += cos(f - (W[k].a + Math.PI)) / n; for (let l = 0; l < k; l++) { const e = abs(atan2(sin(W[k].a - W[l].a), cos(W[k].a - W[l].a))); sep = min(sep, e * min(W[k].d, W[l].d) / 0.62); } }
      if (!ok || sep < 0.62) continue; const s = min(1, sep) + 0.35 * face - 0.03 * abs(r - 4.4) + (to ? 0.3 * cos(atan2(to.x - x, -(to.z - z)) - atan2(m.x - x, -(m.z - z))) : 0) /* the house they talk about stands behind them */; if (s <= top || B.cars.parkedAt(x, z, m.y, 0.4) || B.cars.stand(x, z, m.y, null) || !A.every(o => ray(q, o, up, 1.5) > 0.98 && ray(q, o, up, 0.7) > 0.98) || ray(q, g.me, 0.9, 1) < 0.98) continue; top = s; best = { ...q, m };
    } return best;
  }
  // ---------------------------------------------------------------------------------------------------------------- the frame
  /** [rough words] as the settings want them */
  const mute = t => { const m = M.talk?.get?.('street'); return m === 'clean' ? t.replace(/\s*\[[^\]]*\]/g, '') : m === 'beep' ? t.replace(/\[[^\]]*\]/g, '***') : t.replace(/[[\]]/g, ''); };
  function open() {
    ctx.cinema = true; el.hidden = false; void el.offsetWidth; el.dataset.on = 'film'; document.documentElement.classList.add('filming');
    layer = ui.push({ el, blocks: true, close: () => skip(), key(e) { if (e.metaKey || e.ctrlKey || e.altKey) return false; if (e.code === 'Escape') return false; if (!e.repeat) next(); return true; } });
  }
  function shut() { ctx.cinema = false; ctx.debugCam = null; B.camera.snap = true; el.dataset.on = ''; document.documentElement.classList.remove('filming'); if (layer) ui.pop(layer); layer = null; for (const q of [words, card]) show(q, false); setTimeout(() => { if (!F) el.hidden = true; }, 800); }
  el.addEventListener('pointerdown', () => next());
  function next() { if (F && F.t > 0.7 && F.since > 0.35) { F.now?.u && M.talk?.S?.finish?.(F.now.u); F.now = null; F.gap = 0.05; F.since = 0; } }
  function skip() { if (F && F.t > 0.3) { F.now?.u && M.talk?.S?.finish?.(F.now.u); F.i = 99; F.now = null; F.gap = 0; } }
  // ---------------------------------------------------------------------------------------------------------------- a film
  /** spot: from Plan.stop(); there = people who stand there already {NAME: actor}. spy: he watches them from so many metres */
  function play(id, { spot, spy = 0, where = null, there = {}, to = null } = {}) {
    if (F) { const f = F; F = null; calm(f); for (const n in f.actors) cast.drop(f.actors[n]); f.done = true; if (layer) ui.pop(layer); layer = null; } /* never two films at once */ M.khel?.madad?.drop?.(); /* nobody comes up to him now to ask for a favour */
    const lines = FILMS[id], who = [...new Set(lines.map(l => l[0]))].filter(n => n !== 'BALLI'), g = stage(spot, max(1, who.length), spy, to) ?? { me: { x: P.pos.x, y: P.pos.y, z: P.pos.z }, L: who.map((n, i) => ({ x: P.pos.x + sin(P.heading + i * 0.6) * 1.5, z: P.pos.z - cos(P.heading + i * 0.6) * 1.5, y: P.pos.y })), dx: sin(P.heading), dz: -cos(P.heading), nx: cos(P.heading), nz: sin(P.heading), ways: 0 };
    F = { id, lines, g, actors: {}, i: -1, t: 0, since: 0, gap: 0.9, now: null, cam: null, last: null, done: false, where, spy, over: 0, wide: null };
    open(); show(black, true); const me = F; M.talk?.S?.rec?.warm?.(F.lines.filter(l => l[0] !== 'BALLI').map(([n, , d]) => [mute(d), n]));
    setTimeout(() => {
      if (F !== me) return; if (B.vehicle) B.phys.place(P.pos.x, P.pos.z, P.heading, P.pos.y); const m = g.me, l = g.L[0], hd = atan2(l.x - m.x, -(l.z - m.z)); B.onFoot(m.x, m.z, m.y, hd); B.script = { walk: { mx: 0, mz: 0, pace: 1, run: false, jump: false, look: { yaw: 0, pitch: 0 } }, yaw: hd }; if (M.sar) M.sar.film = false;
      { const l = M.traffic?.life, W = l?.walk ?? []; for (let i = W.length - 1; i >= 0; i--) if (W[i] && [m, ...g.L].some(q => hypot(W[i].x - q.x, W[i].z - q.z) < 2.6)) l.walkers.drop(i); }
      who.forEach((n, i) => { const q = g.L[i], p = PEOPLE[n], a = there[n] ?? cast.add({ ...p }); if (!a) return; for (const o of cast.list.slice()) if (o !== a && o.name === p.name && !o.fighter /* his four men are hidden while a film runs, gang.js */) cast.drop(o); /* nobody is there twice */ Object.assign(a, { x: q.x, y: q.y, z: q.z, h: atan2(m.x - q.x, -(m.z - q.z)), way: null, seat: null, hidden: false, fade: 1, name: p.name, solid: false, habit: null }); a.look = a.h; if (spy) { const o = g.L[(i + 1) % who.length] ?? m; a.h = a.look = atan2(o.x - q.x, -(o.z - q.z)); } F.actors[n] = a; });
      F.set = true; F.wide = spy ? null : wide(g, to); cut(F.wide ?? views(g, l, spy ? g.L[1] ?? m : m)[0] ?? null, F.wide ? { ...F.wide.m } : l); show(black, false); if (where) { text(card.firstChild, where[0]); text(card.lastChild, where[1]); setTimeout(() => F === me && show(card, true), 350); setTimeout(() => show(card, false), 4200); }
    }, 380);
    return F;
  }
  function cut(v, a) { if (!v) return; F.cam = { v, a, t: 0 }; M.nazar?.check?.(Object.values(F.actors), F.id + ' ' + F.i); /* are they all there? traffic/nazar.js */ }
  function speak() {
    const [n, r, d, mood] = F.lines[F.i], you = n === 'BALLI', T = M.talk?.S, a = you ? null : F.actors[n], l = { r: mute(r), d: mute(d) }, spot = you ? F.g.me : a ?? F.g.L[0];
    const other = you ? F.actors[F.last] ?? F.g.L[0] : F.spy ? F.g.L[(Object.keys(F.actors).indexOf(n) + 1) % F.g.L.length] ?? F.g.me : F.g.me; if (!you) F.last = n;
    for (const k in F.actors) { const q = F.actors[k]; if (k === n) { if (!F.spy) cast.face(q, F.g.me.x, F.g.me.z); } else if (spot !== q && !F.spy) cast.face(q, you ? F.g.me.x : (spot.x + F.g.me.x) / 2, you ? F.g.me.z : (spot.z + F.g.me.z) / 2); }
    if (you && B.script) B.script.yaw = P.heading = atan2(other.x - P.pos.x, -(other.z - P.pos.z)); else if (a && !F.spy && B.script) B.script.yaw = P.heading = atan2(a.x - P.pos.x, -(a.z - P.pos.z));
    const V = views(F.g, spot, other), same = F.cam?.v; let v = V.find(q => q.w === F.side) ?? V[0]; if (!v || F.i > 0 && F.i % 7 === 4 && F.wide) v = F.wide ?? v; v ??= F.cam?.v; if (v) { if (v.w) F.side = v.w; if (v !== same || F.cam.a !== spot) cut(v, v === F.wide ? { ...F.wide.m } : spot); }
    const shows = () => { if (F?.now !== q0) return; text(words.firstChild, you ? 'Balli' : PEOPLE[n].name); text(words.lastChild, l.r); show(words, true); q0.shown = true; }, q0 = {}; show(words, false); if (a) { cast.act(a, HAND[mood] ?? 'talk', 3.2); a.say = { angry: 2, laugh: 3, scared: 4 }[mood] ?? 1; }
    let u = null; /* Balli is not heard in the story, one reads what he says (wish of the owner, 28 Dec) */ if (you) { F.now = q0; shows(); } else try { F.now = q0; u = T?.speak?.(you ? T.YOU : a, 'kahani', { rank: 5, began: shows, feel: mood, text: { r: l.r, d: l.d }, mood: mood === 'sad' ? undefined : mood || undefined, film: true, part: n, far: 60, scene: F.id, ...(you ? {} : { act: HAND[mood] ?? 'talk' }) }) ?? null; } catch (e) { console.info('kahani:', e.message); }
    Object.assign(q0, { u, a, n, you, other, shows, t: 0, read: you ? 1.5 + 0.058 * l.r.length : 1 + 0.052 * l.r.length }); F.since = 0; const faces = T?.faces, speaker = you ? T?.YOU : a; if (faces) for (const m of ['BALLI', ...Object.keys(F.actors)]) if (m !== n) faces.listen(m === 'BALLI' ? F.spy ? null : T.YOU : F.actors[m], speaker, mood); // the others look at him and show what they think of it
    F.beat = 0;
  }
  /** passers-by go round the people of the film, and not through the picture */
  function keepOff() { const G = [F.g.me, ...F.g.L]; for (const w of M.traffic?.life?.walk ?? []) { if (w.down || abs(w.y - G[0].y) > 2) continue; for (const q of [...G, F.cam?.v]) { if (!q) continue; const dx = w.x - q.x, dz = w.z - q.z, d = hypot(dx, dz); if (d < 2.1) { w.dx = dx / (d || 1) * 1.7; w.dz = dz / (d || 1) * 1.7; w.dt = 0.15; w.dq = 1.3; break; } } } }
  // ---------------------------------------------------------------------------------------------------------------- bodies: Balli's head, eyes and hands, the heads of the others
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }, dir = (a, b) => atan2(b.x - a.x, -(b.z - a.z)), hand = [new THREE.Vector3(), new THREE.Vector3()], pole = new THREE.Vector3(0.55, -0.8, 0.15); let lift = 0, second = 0, beat = 0;
  /** walk.js calls this after its own pose: he speaks with his hands, on the words that carry weight */
  function carry(f, dt) {
    if (!F) return; const c = M.sar?.hero?.face, s = c?.stress ?? 0, q = F.now, on = q?.you && q.shown && !F.spy ? 1 : 0, t = ctx.uniforms.uTime.value; lift += ((on ? 0.78 + 0.22 * sin(F.i * 2.1) : 0) - lift) * min(1, dt * 4.5); second += ((on && F.i % 3 !== 1 ? 0.7 : 0) - second) * min(1, dt * 3.5); beat += (s - beat) * min(1, dt * 11); if (lift < 0.01 && second < 0.01) return;
    hand[1].set(0.20 + 0.05 * sin(t * 1.7 + F.i), 1.02 + 0.13 * beat + 0.03 * sin(t * 2.3), -0.31 - 0.07 * beat); hand[0].set(-0.19 - 0.03 * sin(t * 1.4 + F.i), 0.98 + 0.08 * beat, -0.27 - 0.04 * beat);
    for (const i of [0, 1]) { const k = i ? lift : second * 0.8, A = f.P.arms[i]; if (k < 0.01) continue; const e = k * k * (3 - 2 * k); A.wrist.lerp(hand[i], e); pole.x = i ? 0.55 : -0.55; A.pole.lerp(pole, e * 0.9).normalize(); }
  }
  function bodies(dt) {
    const H = M.sar?.hero, c = H?.face, q = F.now, me = F.g.me, L = F.actors; if (H && M.sar.bare !== false) { B.rider?.walk?.headless?.(false); H.show(B.rider.walk, { hands: true }); } /* close to a wall the usual camera would take his head away */ if (B.walker && !B.walker.carry) B.walker.carry = carry;
    if (B.script && !F.spy) { const to = q?.you ? q.other : q?.a ?? F.g.L[0], mid = { x: 0, z: 0 }; let n = 0; for (const k in L) { mid.x += L[k].x; mid.z += L[k].z; n++; } if (n) { mid.x /= n; mid.z /= n; const body = dir(me, mid) + (c?.twist ?? 0) * 0.6; P.heading = wrap(P.heading + wrap(body - P.heading) * min(1, dt * 3)); } const want = dir(me, to ?? F.g.L[0]); B.script.yaw = want + (c?.yaw ?? 0) * 1.2; B.script.walk.look.pitch = -(c?.nod ?? 0) * 2.1 - 0.02; if (H) { const g = wrap(want - P.heading); H.gaze = [clampA(g * 0.10, 0.08), -0.01]; } }
    for (const k in L) { const a = L[k]; if (a.seat) continue; const to = q && k !== q.n ? q.you ? me : q.a : F.spy ? F.g.L[(Object.keys(L).indexOf(k) + 1) % F.g.L.length] : q?.other ?? me; if (!to || to === a) continue; const w = clampA(wrap(dir(a, to) - a.h), 0.85); a.gz = (a.gz ?? 0) + (w - (a.gz ?? 0)) * min(1, dt * 6); a.turn = a.gz; }
  }
  const clampA = (v, m) => max(-m, min(m, v));
  function aim(dt) {
    const c = F.cam; if (!c) return; c.t += dt; const v = c.v, a = c.a, u = soft(c.t / 9), y = v === F.wide ? 1.25 : (F.now?.you ? 1.60 : 1.555 * (F.now?.a?.k0 ?? 1)) - 0.045, m = hypot(a.x - v.x, a.z - v.z) || 1, k = 0.12 * u, s = ctx.uniforms.uTime.value; // a slow push towards whoever speaks
    D.pos.set(v.x + (a.x - v.x) / m * k, v.y + v.up + 0.004 * sin(s * 1.3), v.z + (a.z - v.z) / m * k); D.look.set(a.x + 0.006 * sin(s * 1.1), a.y + y, a.z + 0.006 * sin(s * 0.9 + 1)); ctx.debugCam = D; cam.position.copy(D.pos); cam.lookAt(D.look); if (abs(cam.fov - v.fov) > 0.01) { cam.fov = v.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
  function update(dt) {
    if (!F) return; F.t += dt; F.since += dt; if (!F.set) return; M.audio?.duck?.(3, 4); if (M.jhagda?.on) M.jhagda.stop(); aim(dt); keepOff(); bodies(dt); if (F.now && !F.now.shown && F.now.t > 0.5) F.now.shows?.(); /* a voice that is late: one may read already */ if (F.t < 1.1 && !F.now) return;
    const q = F.now; if (q) { q.t += dt; const u = q.u, over = u ? u.done || !u.wait && !u.voiced && q.t > (u.t < 0.4 ? q.read : min(q.read, u.t)) && q.t > 0.8 : q.t > q.read; if (!over && q.t < 14) return; if (q.a) q.a.say = 0; if (u && !u.done) M.talk?.S?.finish?.(u); F.now = null; F.gap = 0.22; return; }
    if ((F.gap -= dt) > 0) return; if (++F.i < F.lines.length) return speak(); if (F.over === 0) { F.over = 0.001; show(words, false); show(black, true); } if ((F.over += dt) < 0.36) return; const f = F; F = null; calm(f); f.done = true; shut(); show(black, false); for (const n in f.actors) { const a = f.actors[n]; a.say = 0; a.solid = true; }
  }
  /** everybody has his face, his head and his hands back */
  function calm(f) { B.script = null; if (B.walker?.carry === carry) B.walker.carry = null; lift = second = 0; if (M.sar) { M.sar.film = null; if (M.sar.hero) { M.sar.hero.gaze = null; M.sar.hero.face = null; } } M.talk?.S?.faces?.clear?.(); for (const n in f.actors) { f.actors[n].bol = null; f.actors[n].gz = 0; } }
  /** they walk away along the road and fade */
  function leave(L) { L.forEach((a, i) => { if (!a || !cast.list.includes(a)) return; const n = ctx.ground.nearest(a.x, a.z, 25, a.y), k = i % 2 ? -1 : 1; a.solid = false; cast.go(a, a.x + (n ? n.dx : 1) * 12 * k, a.z + (n ? n.dz : 0) * 12 * k, { fade: true, v: 1.3 }); a.way.limit = 13; }); }
  /** black, for a change of place */
  const dark = on => { if (on) { el.hidden = false; void el.offsetWidth; } show(black, on); };
  return { play, dark, stage, views, leave, skip, next, mute, update, get on() { return !!F; }, get film() { return F; }, /** over at once, for a mission that breaks off */ stop() { if (!F) return; const f = F; F = null; calm(f); show(black, false); shut(); f.done = true; leave(Object.values(f.actors)); /* they do not stay behind in the street */ } };
}
