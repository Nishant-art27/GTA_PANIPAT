// Street furniture of the traffic: signals with lamps that follow the timetable of traffic/signals.js (the same one the drivers and the people obey), and road signs (street_signs.js).
import * as THREE from 'three'; import { Geo, S, Pool, steelMaterial, hash } from './infra-kit.js'; import { Leds, LAMP, TIMER, STAND, WALK } from './street_led.js'; import { GREEN, AMBER, RED } from '../traffic/signals.js'; import { createSigns } from './street_signs.js';
const { sin, cos, hypot, PI } = Math, D = PI / 180, FAR = 480, K = '#141517', GREY = '#8d9296', YEL = '#d8a51c';
const bands = (g, r, h, n) => { for (let i = 0; i < n; i++) g.cyl([0, 0.12 + h * i / n, 0], [0, 0.12 + h * (i + 1) / n, 0], r, r, 10, i % 2 ? YEL : K, S.paint, false); return g; };
// everything looks north (-z). Lamps: y of their centres relative to the middle of the head
const LY = [0.345, 0, -0.345];
function headGeo(board) {
  const g = new Geo(); if (board) { g.box(0, 0, 0.085, 0.66, 1.36, 0.015, '#d9d8d2', S.paint); g.box(0, 0, 0.07, 0.58, 1.28, 0.02, K, S.paint); } g.box(0, 0, 0, 0.36, 1.08, 0.16, K, S.plastic);
  for (const y of LY) { g.box(0, y + 0.155, -0.17, 0.3, 0.012, 0.2, K, S.plastic); for (const x of [-0.147, 0.147]) g.box(x, y + 0.07, -0.15, 0.012, 0.17, 0.15, K, S.plastic); } return g;
}
const postGeo = () => bands(new Geo().box(0, 0.06, 0, 0.34, 0.12, 0.34, '#8f897c', S.concrete), 0.075, 1.75, 5).cyl([0, 1.8, 0], [0, 4.25, 0], 0.062, 0.055, 10, GREY, S.galva); // like the two at Gohana Mod
const mastGeo = () => bands(new Geo().box(0, 0.07, 0, 0.6, 0.14, 0.6, '#8f897c', S.concrete), 0.125, 1.5, 6).cyl([0, 1.6, 0], [0, 6.15, 0], 0.11, 0.085, 12, GREY, S.galva).box(0, 1.35, 0.16, 0.3, 0.5, 0.14, '#77807f', S.paint);
const armGeo = () => { const g = new Geo(); g.cyl([0, 5.72, 0], [1, 5.98, 0], 0.062, 0.045, 8, GREY, S.galva); return g; }; // 1 m long, stretched
const manGeo = () => new Geo().box(0, 0, 0, 0.32, 0.64, 0.14, K, S.plastic).box(0, 0.335, -0.12, 0.34, 0.012, 0.14, K, S.plastic).box(0, 0.0, 0.1, 0.05, 0.2, 0.12, GREY, S.galva);
const timerGeo = () => new Geo().box(0, 0, 0, 0.62, 0.46, 0.12, K, S.plastic).box(0, 0.24, -0.09, 0.64, 0.012, 0.16, K, S.plastic);
const COL = [[0.0, 1.0, 0.30], [1.0, 0.36, 0.0], [1.0, 0.008, 0.004]];
export async function create(ctx) {
  const group = new THREE.Group(); group.name = 'street'; group.matrixAutoUpdate = false; ctx.scene.add(group); const steel = steelMaterial(ctx), sig = () => ctx.modules.traffic?.graph?.sig, P = {};
  const high = g => { for (let i = 1; i < g.u.length; i += 2) g.u[i] += 4; return g; }; // these hang high up: no splashes from the road
  const lowGeo = () => { const g = new Geo().box(0, 0.05, 0, 0.3, 0.1, 0.3, '#8f897c', S.concrete).cyl([0, 0.1, 0], [0, 2.95, 0], 0.055, 0.055, 10, YEL, S.paint); return g; }, eyeGeo = () => { const g = new Geo(); for (const y of LY) { g.cyl([0, y, 0.05], [0, y, -0.05], 0.155, 0.155, 12, K, S.plastic); g.box(0, y + 0.15, -0.14, 0.27, 0.012, 0.2, K, S.plastic); for (const x of [-0.135, 0.135]) g.box(x, y + 0.06, -0.12, 0.012, 0.16, 0.14, K, S.plastic); } return g; }; // the one in front of the secretariat: a yellow post with three single lamps, low down
  for (const [n, g, shadow] of [['low', lowGeo(), true], ['eyes', eyeGeo(), true], ['post', postGeo(), true], ['mast', mastGeo(), true], ['arm', armGeo(), true], ['head', high(headGeo(false)), true], ['board', high(headGeo(true)), true], ['man', high(manGeo()), false], ['timer', high(timerGeo()), false]]) P[n] = new Pool(group, g.build(), steel, { shadow, name: 'signal ' + n });
  const signs = await createSigns(ctx, group, steel).catch(e => { console.warn('signs:', e.message); return null; }), leds = new Leds(ctx, group, 640); let heads = [], men = [], at = new THREE.Vector3(1e9, 0, 0), walled = false, wait = 0;
  // one lamp head: middle of the housing, direction it looks to
  const head = (o, x, y, z, h, big) => { const s = sin(h), c = cos(h), p = P[big ? 'board' : 'head']; p.put(x, y, z, h); const l = LY.map(d => leds.add(x + s * 0.087, y + d, z - c * 0.087, h, 0.25, 0.25, LAMP)); heads.push({ j: o.j, a: { j: o.j, ph: o.ph }, l, t: -1 }); return heads.at(-1); };
  function place(pos) {
    for (const k in P) P[k].begin(); leds.n = 0; heads = []; men = []; const T = sig(); if (T) for (const j of T.list) {
      if (hypot(j.x - pos.x, j.z - pos.z) > FAR) continue; for (const q of j.poles) {
        const h = q.h * D, s = sin(h), c = cos(h), o = { j, ph: q.ph }; if (j.low) { P.low.put(q.x, 0, q.z, h); const y = 2.05, x = q.x + s * 0.11, z = q.z - c * 0.11; P.eyes.put(x, y, z, h); heads.push({ j, a: { j, ph: q.ph }, l: LY.map(d => leds.add(x + s * 0.056, y + d, z - c * 0.056, h, 0.25, 0.25, LAMP)), t: -1 }); continue; } if (q.arm > 0) {
          P.mast.put(q.x, 0, q.z, h); const i = P.arm.put(q.x, 0, q.z, q.side > 0 ? h + PI : h), M = P.arm.M; M[16 * i] *= q.arm; M[16 * i + 1] *= q.arm; M[16 * i + 2] *= q.arm; const ax = -c * q.side, az = -s * q.side, e = q.arm - 0.3; // towards the middle of the road
          const u = head(o, q.x + ax * e + s * 0.1, 5.62, q.z + az * e - c * 0.1, h, true), f = q.arm - 1.15, tx = q.x + ax * f + s * 0.1, tz = q.z + az * f - c * 0.1; P.timer.put(tx, 5.66, tz, h); u.t = leds.add(tx + s * 0.068, 5.66, tz - c * 0.068, h, 0.54, 0.38, TIMER); head(o, q.x + s * 0.2, 3.35, q.z - c * 0.2, h, false);
        } else { P.post.put(q.x, 0, q.z, h, q.tall ? q.tall / 4.25 : 1); const m = P.head; void m; head(o, q.x + s * 0.15, q.src ? 3.68 : 3.55, q.z - c * 0.15, h, false); }
        if (q.man) { const m = h - q.side * PI / 2, ms = sin(m), mc = cos(m), x = q.x + ms * 0.17, z = q.z - mc * 0.17, y = 2.42; P.man.put(x, y, z, m); men.push({ j, r: leds.add(x + ms * 0.076, y + 0.15, z - mc * 0.076, m, 0.26, 0.28, STAND), g: leds.add(x + ms * 0.076, y - 0.15, z - mc * 0.076, m, 0.26, 0.28, WALK) }); }
      } }
    for (const k in P) P[k].end(); leds.placed(); at.copy(pos);
  }
  /** the lamps of the poles near the rider, from the timetable */
  function light(t, n) {
    const T = sig(); if (!T) return; const on = 1.45 - 0.35 * n, off = 0.035 * (1 - 0.8 * n), blink = (t * 2) % 1 < 0.55; for (const h of heads) {
      if (!h.j.lamps) { for (let i = 0; i < 3; i++) { const c = COL[i === 0 ? RED : i === 1 ? AMBER : GREEN]; leds.set(h.l[i], c[0] * off, c[1] * off, c[2] * off); } if (h.t >= 0) leds.set(h.t, 0, 0, 0, -1); continue; } // dark
      const s = T.light(h.a, t), left = T.left; [RED, AMBER, GREEN].forEach((k, i) => { const c = COL[k], b = k === s ? on : off; leds.set(h.l[i], c[0] * b, c[1] * b, c[2] * b); }); if (h.t >= 0) { const c = COL[s], v = s === AMBER || left > 99 ? -1 : Math.ceil(left); leds.set(h.t, c[0] * on * 0.8, c[1] * on * 0.8, c[2] * on * 0.8, v); }
    }
    for (const m of men) { const w = m.j.lamps ? T.walk(m.j, t) : 0, go = w > 0 && (w > 3 || blink), r = COL[RED], g = COL[GREEN], a = w > 0 || !m.j.lamps ? off : on * 0.85, b = go ? on * 0.85 : off; leds.set(m.r, r[0] * a, r[1] * a, r[2] * a); leds.set(m.g, g[0] * b, g[1] * b, g[2] * b); } leds.lit();
  }
  function walls() { const T = sig(); if (!T || !ctx.collision) return; for (const j of T.list) ctx.collision.setWalls('signal:' + j.id, j.poles.flatMap(q => { const r = q.arm > 0 && !j.low ? 0.13 : 0.08; return [q.x - r, q.z, q.x + r, q.z, 0, 4.2, q.x, q.z - r, q.x, q.z + r, 0, 4.2]; })); walled = true; }
  return { group, place, signs, update(dt) { if (signs) { signs.place(ctx.camera.position); signs.update(dt); } if (!sig()) return; if (!walled) walls(); const pos = ctx.camera.position; if (hypot(pos.x - at.x, pos.z - at.z) > 14) { place(pos); wait = 0; } if ((wait -= dt) <= 0) { wait = 0.1; light(ctx.modules.traffic.sim.t, ctx.night); } } };
}
void hash;
