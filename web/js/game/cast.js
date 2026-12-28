// The people and things the jobs bring into the street: customers who wait at their gate, passengers in the rickshaw, the policeman who comes over, the box behind the rider, the runaway buffalo.
// They are drawn with the models and in the same call as everybody else (traffic/life.js), are solid like everybody else, and whoever is hit falls and gets up as a normal walker.
// life.js knows nothing of this: its draw(), hit(), dots() and signs() are wrapped here once. Without traffic there is simply nobody.
import * as THREE from 'three';
import { GESTURE } from '../traffic/limbs.js';
import { act as gesture, flow, pose, shade, stride } from '../traffic/gestures.js';
const { sin, cos, atan2, hypot, min, max, abs, PI } = Math, wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
const SKIRT = /^(saree|saree2|salwar|salwar2|girl)$/, WOMAN = /^(sal|sar|col|pon|car|dad|girl|sitwoman)/;
/** where somebody sits in the vehicles that have an open back: [right, up, back] for the model that sits low (sitwoman) and the one on a chair (sitman) */
const SEAT = { erick: { low: [0.17, 0.385, 0.90], chair: [0.17, 0.19, 0.93], bench: [0.17, 0.165, 0.955] }, auto: { low: [0.2, 0.475, 0.74], chair: [0.2, 0.28, 0.77], bench: [0.2, 0.255, 0.795] } };
/** who wears a waistcoat, a jacket or a cardigan is given the model of the bench people (traffic/bake/adda.mjs) that wears one too */
const SITS = { office: 'benchman', chacha: 'benchman', jacket: 'benchlad', cardigan: 'benchwoman' }, part = v => v - Math.floor(v);
/** the colours a seed gives (clothOf() in traffic/looks.js): shirt, trousers, first and second colour of the women, wool. The whole number is the place in the list there */
const TINT = { shirt: s => part(s * 17.13) * 11.99, trou: s => part(s * 23.71) * 6.99, d1: s => part(s * 31.7) * 13.99, d2: s => part(s * 47.3 + 0.37) * 13.99, wool: s => part(s * 37.9 + 0.11) * 8.99 };
/** what a sitting model has to look like when it is to be the same person: Dadi's scarf and trousers are off-white (8), white kurtas become a white shirt (10); salwar2 has its two colours the other way round */
const SAME = { dadi: s => ({ d1: TINT.d2(s), d2: 8 }), salwar2: s => ({ d1: TINT.d2(s), d2: TINT.d1(s) }), kurta: () => ({ shirt: 10, trou: 2 }), chacha: s => ({ shirt: 10, trou: 2, wool: TINT.wool(s) }) };
/** the seed for the seat: the colours of SAME, the skin as near as possible, plain cloth where the kurta was plain. Looked for once, when he sits down (one millisecond) */
function dress(kind, s) {
  const want = SAME[kind] && Object.entries(SAME[kind](s)); if (!want) return s; let best = s, far = 9; const plain = kind !== 'salwar2', print = part(s * 57.31);
  for (let i = 1; i < 24000; i++) { const q = 8 * part(s / 8 + i * 0.6180339887); /* below 1 not every pair of colours exists */ if (!want.every(([k, v]) => { const x = TINT[k](q); return Math.floor(x) === Math.floor(v) && abs(part(x) - 0.5) < 0.45; })) continue; const w = part(q * 57.31), d = abs(part(q * 7.3) - part(s * 7.3)) + (plain ? w > 0.76 ? 0 : 1 : abs(w - print)); if (d < far) { far = d; best = q; } }
  return best;
}
export function castOf(ctx) { return ctx.cast ??= make(ctx); }
function make(ctx) {
  const L = [], life = () => ctx.modules.traffic?.life, P = ctx.player; let hooked = null, clock = 0, owner = null; const extra = new Set(), soon = [];
  function hook() {
    const f = life(); if (!f?.draw || hooked === f) return !!f; hooked = f; const draw = f.draw, hit = f.hit, dots = f.dots;
    f.draw = function () { draw.call(this); try { paint(this); } catch (e) { if (!hook.said) { hook.said = true; console.error('cast:', e); } } };
    f.hit = function (x, z, r, y, test) { hit.call(this, x, z, r, y, test); for (const a of L) if (!a.seat && a.solid !== false && abs(a.y - y) < 1.5 && abs(a.x - x) < r + 2 && abs(a.z - z) < r + 2) { if (a.beast) test({ ...a, cow: 1 }, a.x, a.z, sin(a.h), -cos(a.h), 1.1, 0.36, x, z, r); else if (test(a, a.x, a.z, 0, -1, 0.16, 0.16, x, z, r)) a.struck = true; } };
    f.dots = function (D) { dots.call(this, D); for (const a of L) if (!a.seat && a.solid !== false) D.push({ x: a.x, y: a.y, z: a.z, r: 0.32, vx: 0, vz: 0, m: 0.3 }); }; return true;
  }
  function paint(f) {
    const F = f.fleet, cam = F.cam, t = f.t;
    for (const a of L) {
      if (a.m < 0 || a.hidden) continue; if (a.seat) { const V = a.seat, q = SEAT[V.type]?.[a.pose ?? 'chair']; if (!q) continue; const h = V.heading, s = sin(h), c = cos(h), g = V.g ?? {}, side = a.side ?? 1; a.x = V.x + c * q[0] * side - s * q[2]; a.z = V.z + s * q[0] * side + c * q[2]; a.y = V.y + q[1] + (g.hev || 0) - (g.pitch || 0) * q[2]; a.h = h; const far = F.far; if (V === ctx.modules.bike?.vehicle) F.far = 0; /* what is between the camera and him is dissolved, but not his own passenger */ F.add(a.m, a.x, a.y, a.z, h, -(g.pitch || 0), g.rol ? -g.rol : 0, a.seed * 6, 0, t + a.seed * 60, 0, a.col, a.col2, a.cloth ?? a.seed, 1, 0, 0, 0, 1, 1); /* no turn: it would tilt the trunk of a sitting model */ F.far = far; continue; }
      if (a.beast) { F.add(a.m, a.x, a.y, a.z, a.h, 0, 0, a.ph, a.amp, t + a.seed * 60, 0, a.col, a.col2, a.seed, a.fade, 0.18 * sin(t * 0.4 + a.seed * 30), 0, 0, 0, a.k0); F.contact(a.x, a.y, a.z, a.h, 0.47, 1.25, 0, 0.55); continue; }
      const g = flow(a, a.habit ? GESTURE[a.habit] : 0, t); if (pose(F, F.add(a.m, a.x, a.y, a.z, a.h, 0, 0, a.ph, a.amp, t + a.seed * 60, g, a.col, a.col2, a.seed, a.fade, a.turn, 0.03 * a.amp, 0, 1 + (a.say ?? 0) /* the mouth of whoever speaks */, a.k0, true), a, t) >= 0 && !shade(F, a) && hypot(a.x - cam.x, a.z - cam.z) < 60) F.contact(a.x, a.y, a.z, a.h, 0.27, 0.26, 0, 0.5 * a.fade);
    }
    for (const fn of extra) fn(F, t);
  }
  const id = n => life()?.id(n) ?? -1;
  /** The people who sit in the street bring their own plastic chair or stool, all in one model. In a rickshaw there is a bench: the same models once more without the triangles of the chair (they are put in front of the others in the list, the new model begins after them) */
  function benched(n) {
    const F = ctx.modules.traffic?.fleet, i = F?.id.get(n), k = F?.id.get(n + '0'); if (k !== undefined) return k; if (i === undefined) return -1; const p = F.pack, x = F.mesh?.geometry?.index, own = n === 'sitwoman' ? v => p.col[v] === 155 && p.mat[v] === 230 : v => p.mat[v] === 128 && p.mat[v + 2] === 1; if (!x?.array || !p?.mat || !p.col) return i;
    const m = F.models[i], lods = m.lods.map(([a, c, b]) => { const off = [], on = []; for (let t = a; t < a + c; t += 3) (own(4 * x.array[t]) ? off : on).push(x.array[t], x.array[t + 1], x.array[t + 2]); x.array.set(off, a); x.array.set(on, a + off.length); x.addUpdateRange(a, c); return [a + off.length, on.length, b]; }); x.needsUpdate = true; F.id.set(n + '0', F.models.length); F.models.push({ ...m, name: n + '0', lods }); return F.models.length - 1;
  }
  const api = {
    list: L, SEAT, woman: o => WOMAN.test(o?.kind ?? ''), /** somebody else draws in the same picture: fn(fleet, time) */ also(fn) { extra.add(fn); hook(); return () => extra.delete(fn); },
    /** o: {kind (a walking model), x, y, z, h, seed, col, col2, k0, habit (gesture he keeps doing), name}. m = number of the model */
    add(o) { if (!hook()) return null; const a = { cast: true, seed: Math.random(), k0: 1, col: 0, col2: 0, y: 0, h: 0, ph: 0, amp: 0, turn: 0, fade: 1, st: null, ...o }; a.m = o.m ?? id(o.kind); if (a.m < 0) return null; if (o.fresh) a.fade = 0; L.push(a); return a; },
    drop(a) { const i = L.indexOf(a); if (i >= 0) L.splice(i, 1); return null; },
    /** a movement of the arms for s seconds: talk angry wave hand namaste point what phone call folded */
    act(a, name, s = 3) { if (a && life()) gesture(a, name, s, life().t); },
    /** walks to (x, z) in a straight line at v m/s, then calls then(a). fade: is gone when he gets there, pass: goes on from there, so he does not slow down */
    go(a, x, z, { v = 1.35, then = null, fade = false, pass = false } = {}) { if (a) a.way = { x, z, v, then, fade, pass, t: 0 }; return a; },
    face(a, x, z) { if (a) a.look = atan2(x - a.x, -(z - a.z)); },
    /** takes a seat in vehicle V (bike/vehicles.js). Only the rickshaws are open enough to see him; elsewhere he is just inside */
    sit(a, V, side = 1) { a.way = null; const w = WOMAN.test(a.kind), b = SITS[a.kind] ? id(SITS[a.kind]) : -1; a.walks ??= a.m; a.pose = b >= 0 ? 'bench' : w ? 'low' : 'chair'; a.cloth = dress(a.kind, a.seed); a.m = SEAT[V?.type] ? b >= 0 ? b : benched(w ? 'sitwoman' : /elder|tau/.test(a.kind) ? 'sitelder' : 'sitman') : -1; a.seat = V; a.side = side; if (!SEAT[V?.type]) a.hidden = true; return a; },
    /** out again beside V: side 1 = right, -1 = left */
    stand(a, x, y, z, h) { a.seat = null; a.hidden = false; a.m = a.walks ?? id(a.kind); a.x = x; a.y = y; a.z = z; a.h = h; return a; },
    /** somebody of the street becomes one of ours: w = a walker or a customer who stands about */
    take(w) { const f = life(); if (!f) return null; const i = f.walk.indexOf(w), a = api.add({ kind: w.kind, m: w.m, x: w.x, y: w.y, z: w.z, h: w.h, seed: w.seed, k0: w.k0 ?? w.k ?? 1, col: w.col, col2: w.col2, ph: w.ph ?? 0, amp: w.amp ?? 0 }); if (!a) return null; if (i >= 0) f.walkers.drop(i); else { w.gone = true; const n = f.near.indexOf(w), s = f.solid.indexOf(w); if (n >= 0) f.near.splice(n, 1); if (s >= 0) f.solid.splice(s, 1); } return a; },
    clear() { L.length = 0; soon.length = 0; }, /** fn() after s seconds of the game */ after(s, fn) { soon.push({ at: clock + s, fn }); },
    /** called by jobs.js and police.js: the first one moves everybody */
    update(dt, who) {
      owner ??= who; if (who !== owner) return; clock += dt; for (let i = soon.length - 1; i >= 0; i--) if (soon[i].at <= clock) soon.splice(i, 1)[0].fn(); if (!L.length || !hook()) return; const f = life(), v0 = hypot(P.vel.x, P.vel.z);
      for (let i = L.length - 1; i >= 0; i--) {
        const a = L[i]; if (a.seat) { a.struck = false; continue; } if (a.struck) { a.struck = false; if (v0 > 2.2 && P.mode !== 'walk') { const side = Math.sign(-(a.x - P.pos.x) * P.vel.z + (a.z - P.pos.z) * P.vel.x) || 1, w = f.walkers.join({ m: a.m, kind: a.kind ?? 'man1', x: a.x, y: a.y, z: a.z, h: a.h, seed: a.seed, k0: a.k0, col: a.col, col2: a.col2, sk: SKIRT.test(a.kind) }, P.vel.x, P.vel.z, side); L.splice(i, 1); a.fallen = w; a.onhit?.(w); continue; } }
        let v = 0; const w = a.way; if (w) { const dx = w.x - a.x, dz = w.z - a.z, d = hypot(dx, dz); w.t += dt; a.look = atan2(dx, -dz); if (d < (w.pass ? 0.3 : 0.12) || w.t > w.limit || w.t > 40) { a.way = null; if (w.fade) { L.splice(i, 1); w.then?.(a); continue; } w.then?.(a); } else { v = min(w.v, w.pass ? 99 : d * 3 + 0.2) * (abs(wrap(a.look - a.h)) > 1.2 ? 0.25 : 1); a.x += dx / d * v * dt; a.z += dz / d * v * dt; if (w.fade && d < 3) a.fade = max(0, d / 3); } }
        if (a.fade < 1 && !(w?.fade)) a.fade = min(1, a.fade + dt * 2.2); if (a.look !== undefined) { const q = wrap(a.look - a.h); a.h = wrap(a.h + max(-5 * dt, min(5 * dt, q))); a.turn += ((abs(q) > 0.4 ? Math.sign(q) * 0.5 : 0) - a.turn) * min(1, dt * 5); }
        const sk = SKIRT.test(a.kind); if (a.beast) { a.ph += v * dt * 3.1; a.amp += (min(1, v / 0.8) - a.amp) * min(1, dt * 5); } else { stride(a, a.pace ?? v, dt, sk); }
      }
    },
  };
  return api;
}

// ---- things: the box of the delivery boy, bales on the pickup. Plain boxes with a painted face, one draw call each
const cache = new Map();
function face(kind) {
  if (cache.has(kind)) return cache.get(kind); const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), R = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  if (kind === 'food') { g.fillStyle = '#c4421c'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#b23a17'; for (let i = 0; i < 600; i++) g.fillRect(R() * 256, R() * 256, 2, 1); g.fillStyle = '#f6e7cf'; g.font = '800 46px Anek Latin, sans-serif'; g.textAlign = 'center'; g.fillText('GARAM', 128, 118); g.fillText('KHANA', 128, 166); g.strokeStyle = '#f6e7cf'; g.lineWidth = 5; g.strokeRect(16, 16, 224, 224); for (const x of [98, 128, 158]) { g.beginPath(); g.moveTo(x, 72); g.bezierCurveTo(x - 14, 60, x + 14, 50, x, 36); g.stroke(); } }
  else if (kind === 'sweet') { g.fillStyle = '#b3122f'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#e8c15a'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(x * 32 + 16, y * 32 + 16, 3.2, 0, 7); g.fill(); } g.fillStyle = '#b3122f'; g.fillRect(24, 88, 208, 80); g.fillStyle = '#f3d98a'; g.font = '800 44px Anek Latin, sans-serif'; g.textAlign = 'center'; g.fillText('MITHAI', 128, 143); }
  else { const [a, b, t] = { blanket: ['#7c2f3a', '#a9505a', 'KAMBAL'], durrie: ['#2f5f7a', '#d9c7a0', 'DARI'], yarn: ['#d8cfbd', '#c4b89f', 'DHAAGA'] }[kind] ?? ['#9b8a6a', '#8a7a5c', '']; g.fillStyle = a; g.fillRect(0, 0, 256, 256); g.fillStyle = b; for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 256, 12); g.strokeStyle = '#3a2f22'; g.lineWidth = 4; for (const x of [70, 186]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } g.fillStyle = '#f2ead8'; g.fillRect(58, 100, 140, 56); g.fillStyle = '#2a231b'; g.font = '800 36px Anek Latin, sans-serif'; g.textAlign = 'center'; g.fillText(t, 128, 141); }
  const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: T, roughness: 0.82, metalness: 0 }); m.name = 'job ' + kind; cache.set(kind, m); return m;
}
/** the load of a job as a group in the frame of a vehicle (x right, y up, -z forward), or null when there is no place where one would see it. type: own bike scooter pickup .. */
const REAR = { own: [0, 0.85, 0.78, 0.36], bike: [0, 0.86, 0.66, 0.36], bike2: [0, 0.86, 0.66, 0.36], scooter: [0, 0.84, 0.66, 0.34], scooter2: [0, 0.84, 0.66, 0.34], cycle: [0, 0.76, 0.58, 0.28] };
export function loadOf(kind, type) {
  const g = new THREE.Group(), add = (x, y, z, w, h, l) => { const m = new THREE.Mesh(BOX, face(kind)); m.position.set(x, y + h / 2, z); m.scale.set(w, h, l); m.castShadow = m.receiveShadow = true; g.add(m); }; g.name = 'load';
  if (REAR[type]) { const [x, y, z, s] = REAR[type]; add(x, y, z, s * 1.08, s, s * 1.08); return g; } if (type === 'pickup') { for (const [x, z, y] of [[-0.4, 0.45, 0], [0.4, 0.45, 0], [-0.4, 1.25, 0], [0.4, 1.25, 0], [0, 0.85, 1]]) add(x, 0.86 + y * 0.46, z, 0.76, 0.45, 0.72); return g; } return null;
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
