// Eating and drinking at the stalls of the street, on foot. In front of a cart with its seller the prompt says what there is and what it costs; E orders, he pays, takes it off the table, drinks or eats in several goes and gets rid of the rest.
//   ctx.modules.khana  { prompt, use() -> true when E was meant for a stall, busy, S (for tests), save(), load(o), update(dt) }
//   E: bike.js asks here first, then the doors (inside.js), then the vehicles. prompt and use() read the same decision (`cand`), so the plate always says what the key does.
//   His arms: walk.js calls walker.carry(figure, dt) right before the bones are put; only while he has something in his hands. The things and their sounds: khana_things.js. The golgappa seller's game: golgappe.js.
//   He wears a full-face helmet: before the first bite he pushes it up on his forehead (half of a face is under it), some seconds after the last one, or when he goes to a vehicle, he pulls it down again.
// Real: where the carts stand and that their sellers keep hours (traffic/life.js). ESTIMATED: the prices, what one usually paid at a handcart in a small town of Haryana in 2025. Invented: sellers, words, prizes.
import * as THREE from 'three';
import { createThings, createSounds } from './khana_things.js';
import { Round, createBoard, PRIZE, END } from './golgappe.js';
import { title, style } from './khitab.js';
import { rs } from './money.js';
const { sin, cos, PI, min, max, abs, hypot, random, floor, atan2, exp } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - 2 * PI * Math.round(a / (2 * PI)), FLAT = 0.034, /* m: the road is drawn up to this much above its height in the data (world/roads_geo.js) */ ease = (r, dt) => 1 - exp(-r * dt), soft = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }, lerp = (a, b, t) => a + (b - a) * t;
/** cart -> what it sells: [thing, words in the prompt, rupees] */
const MENU = { cartchai: [['kulhad', 'Chai', 10]], cartjuice: [['glass', 'Ganne ka ras', 20]], cartfruit: [['amrood', 'Amrood, masala maar ke', 10], ['seb', 'Seb', 20]], cartveg: [['gajar', 'Gajar', 5], ['mooli', 'Mooli', 5]], cartchaat: [['gol', 'Golgappe challenge', 20]], cartice: [['kulfi', 'Kulfi, kesar pista', 20]] };
/** n mouthfuls, pause between them (from, to), seconds up to the mouth, seconds there, tilt; make = seconds the seller needs; hand = middle of the hand seen from the wrist (arm hanging, right hand); say = his words */
const EAT = {
  kulhad: { n: 6, rest: [1.5, 2.7], up: 0.62, at: 0.95, cup: true, make: 2.1, hand: [-0.052, -0.088, -0.012], say: 'khanachai', high: 0.036, spill: 'clay' }, glass: { n: 6, rest: [0.9, 1.7], up: 0.55, at: 1.15, cup: true, make: 2.5, hand: [-0.047, -0.088, -0.012], say: 'khanaras', high: 0.060, back: true },
  amrood: { n: 4, rest: [1.2, 2.0], up: 0.45, at: 0.40, make: 1.45, hand: [-0.050, -0.098, -0.012], say: 'khanaphal', high: 0.035, rate: 1.0 }, seb: { n: 4, rest: [1.2, 2.0], up: 0.45, at: 0.40, make: 1.45, hand: [-0.050, -0.098, -0.012], say: 'khanaphal', high: 0.036, rate: 0.92 },
  gajar: { n: 4, rest: [1.1, 1.9], up: 0.42, at: 0.34, tilt: 1.12, root: 0.165, make: 1.4, hand: [-0.030, -0.082, -0.012], say: 'khanasabzi', high: 0.125, rate: 0.74 }, mooli: { n: 4, rest: [1.1, 1.9], up: 0.42, at: 0.34, tilt: 1.12, root: 0.185, make: 1.4, hand: [-0.030, -0.082, -0.012], say: 'khanasabzi', high: 0.125, rate: 0.70 },
  kulfi: { n: 4, rest: [1.5, 2.6], up: 0.46, at: 0.62, tilt: 1.12, root: 0.140, make: 1.6, hand: [-0.030, -0.082, -0.012], say: 'khanakulfi', high: 0.022, soft: true },
  samosa: { n: 4, rest: [1.2, 2.0], up: 0.45, at: 0.40, tilt: 1.0, root: 0.066, step: 0.013, hand: [-0.040, -0.090, -0.012], high: 0.03, rate: 1.15 }, roll: { n: 4, rest: [1.2, 2.2], up: 0.45, at: 0.42, tilt: 1.12, root: 0.120, step: 0.026, hand: [-0.032, -0.084, -0.012], high: 0.03, soft: true }, burger: { n: 4, rest: [1.3, 2.3], up: 0.46, at: 0.45, hand: [-0.054, -0.098, -0.012], high: 0.035, soft: true },
  laddoo: { n: 3, rest: [1.0, 1.8], up: 0.42, at: 0.40, hand: [-0.044, -0.104, -0.012], high: 0.026, soft: true }, jalebi: { n: 4, rest: [1.0, 1.8], up: 0.42, at: 0.40, hand: [-0.040, -0.112, -0.012], high: 0.01, rate: 1.3 }, packet: { n: 4, rest: [1.3, 2.4], up: 0.46, at: 0.42, hand: [-0.042, -0.092, -0.012], high: 0.06, rate: 1.25 },
  paani: { n: 5, rest: [0.9, 1.7], up: 0.55, at: 1.0, cup: true, hand: [-0.047, -0.088, -0.012], high: 0.075 }, thanda: { n: 5, rest: [0.9, 1.7], up: 0.55, at: 1.0, cup: true, hand: [-0.047, -0.088, -0.012], high: 0.075 }, lassi: { n: 6, rest: [0.9, 1.7], up: 0.55, at: 1.15, cup: true, hand: [-0.047, -0.088, -0.012], high: 0.060 }, // out of the jhola: no seller, so no words of his and no time to make it
  kaur: { n: 7, rest: [0.9, 1.6], up: 0.44, at: 0.40, hand: [-0.040, -0.102, -0.012], high: 0.02, soft: true, gone: true }, // a piece of roti with something on it, out of the plate (dukaan_mez.js)
  gol: { left: true, make: 1.5, hand: [-0.024, -0.158, -0.014], say: 'khanagol', high: 0.0 },
};
/** goods of game/jhola_goods.js -> what he has in his hand */
const FOOD = { biscuit: 'packet', namkeen: 'packet', chips: 'packet', paani: 'paani', thanda: 'thanda', soda: 'paani', gurdali: 'laddoo', gachak: 'laddoo', laddoo: 'laddoo', jalebi: 'jalebi', gajar: 'gajar', mooli: 'mooli', seb: 'seb', amrood: 'amrood', lassi: 'lassi', chhaachh: 'lassi', kulfi: 'kulfi', icecream: 'kulfi', samosa: 'samosa', pattice: 'samosa', burger: 'burger', roll: 'roll', parantha: 'roll', thali: 'kaur', chai: 'kulhad' };
export async function create(ctx) {
  const P = ctx.player, M = ctx.modules, B = M.bike, root = M.ui?.root ?? document.getElementById('hud'); if (!B?.walker || !root) return {}; style();
  const walker = B.walker, fig = walker.fig, things = createThings(ctx), snd = createSounds(ctx), board = createBoard(root), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QU = () => new THREE.Quaternion();
  const S = { mode: '', t: 0, id: '', o: null, price: 0, left: 0, fill: 1, stage: 0, ph: 0, wait: 0, bit: false, lift: 0, dip: 0, reach: 0, wr: 0, wl: 0, eyes: 0, held: false, mix: 1, turn: 0, far: false, called: false, /* kept: */ udhaar: 0, record: 0, prize: 0 };
  let roofed = false, cand = null, look = 0, G = null, over = 0, hit = 0, hitT = 0.4, bowl = false, quiet = 0; const spot = V3(), fall = { on: false, id: '', p: V3(), v: V3(), q: QU(), w: V3(), t: 0, r: 0 }, ball = { on: false, p: V3(), v: V3(), t: 0 }, shards = { t: 0 }, helm = { u: 0, from: 0, goal: 0, t: -1, rest: 0 }; // helm: u = 0 on his head .. 1 on his forehead, t = seconds since the hand went for it, -1 = it does not
  // ---------------------------------------------------------------------------------------------------------------- which stall
  const there = o => !!o && o.here !== false && !o.gone && !o.skip && (!o.man || there(o.man)); // man: the seller of a cart that belongs to a shop (traffic/carts.js)
  /** the stall he stands at and looks at, unless a vehicle or a door is what he looks at */
  function find() {
    const life = M.traffic?.life; if (!life || P.mode !== 'walk' || B.act || M.naach?.on || M.inside?.now || M.inside?.busy || ctx.uiFocus) return null; const { x, y, z } = P.pos, F = [[sin(B.camera.yaw), -cos(B.camera.yaw)], [sin(P.heading), -cos(P.heading)]], face = (dx, dz) => { const l = hypot(dx, dz) || 1; return max(F[0][0] * dx + F[0][1] * dz, F[1][0] * dx + F[1][1] * dz) / l; }; let best = null, top = 1e9;
    for (const o of life.near) {
      const menu = MENU[o.n]; if (!menu || !there(o)) continue; const X = o.mx ?? o.x, Z = o.mz ?? o.z, dx = x - X, dz = z - Z; if (abs(dx) > 3 || abs(dz) > 3 || abs((o.y ?? 0) - y) > 0.8) continue;
      const s = sin(o.h), c = cos(o.h), lx = dx * c + dz * s, lz = -dx * s + dz * c, gap = hypot(max(0, abs(lx) - 0.49), max(0, abs(lz) - 0.875)); if (gap > 1.4 || lx > 0.5) continue; // the seller stands at +x, nobody buys from behind his back
      const ux = o.man ? min(0.42, o.hw - 0.13) : 0.42, uz = o.man ? min(0.74, o.hl - 0.16) : 0.74, tx = clamp(lx, -ux, 0.2), tz = clamp(lz, -uz, uz), ex = tx - lx, ez = tz - lz, wx = c * ex - s * ez, wz = s * ex + c * ez, f = face(wx, wz) + (cand?.o === o ? 0.1 : 0); if (f < 0.4) continue; const q = gap + (1 - f) * 0.8; if (q < top) { top = q; best = { o, gap, face: f, x: x + wx, z: z + wz, y: (o.y ?? 0) + (o.top ?? 0.832), it: menu[(S.turn + floor((o.seed ?? 0) * 7)) % menu.length] }; }
    }
    if (!best) return null; const c = B.cars?.best, d = M.inside?.door; if (c) { const f = face(c.x - x, c.z - z); if (f > best.face + 0.08 || f > best.face - 0.1 && (c.gap ?? 1) < best.gap - 0.6) return null; } if (d && d.face > best.face + 0.08) return null; return best;
  }
  // ---------------------------------------------------------------------------------------------------------------- words
  const say = (o, what, q) => { o = o?.man ?? o; try { return o && M.talk?.say?.(o, what, { rank: 4, hear: 14, ...q }) || null; } catch (e) { console.info('khana:', e.message); return null; } };
  /** somebody who stands around has seen it */
  const crowd = (what, q) => { const E = M.talk?.S?.eyes, w = E?.one?.(what, 10, { view: true, not: S.o?.man ?? S.o }); return w ? say(w, what, { rank: 3, face: true, ...q }) : null; }, me = what => say(M.talk?.S?.YOU, what, { rank: 3 }), later = (secs, fn) => M.talk?.S?.later?.(secs, fn), sound = (n, gain, rate = 0.96 + 0.08 * random()) => snd.play(n, P.pos.x + 0.3 * sin(P.heading), P.pos.y + 1.4, P.pos.z - 0.3 * cos(P.heading), gain, rate);
  // ---------------------------------------------------------------------------------------------------------------- ordering
  const owes = id => id === 'kulhad' ? S.udhaar : 0, words = it => `${it[1]}, ${rs(it[2])}${owes(it[0]) ? ` + ${rs(S.udhaar)} udhaar` : ''}`;
  function order(c) {
    const [id, name, price] = c.it, m = M.money, owe = owes(id); quiet = 0.35; if (m && m.have < price + owe) {
      if (id !== 'kulhad' || owe) { say(c.o, owe ? 'khanapurana' : 'khanakadka', { act: owe ? 'angry' : 'what' }); ctx.events.emit('toast', owe ? `Pehle ka udhaar: ${rs(owe)}. Jeb mein ${rs(m.have)}.` : `Jeb mein sirf ${rs(m.have)}.`); return; }
      S.udhaar = price; say(c.o, 'khanaudhaar'); ctx.events.emit('toast', `Udhaar likh liya: ${rs(price)}`); start(c, 0); return; // one chai on credit, the next one only when it is paid
    }
    if (m && !m.pay(price + owe, owe ? `${name} aur purana udhaar` : name)) return; S.udhaar -= owe; say(c.o, EAT[id].say); start(c, price);
  }
  function start(c, price) {
    if (S.mode) finish(); const id = c.it[0], T = things[id]; Object.assign(S, { own: false, seat: false, end: null, mode: 'serve', t: 0, id, o: c.o, price, left: EAT[id].n ?? 0, fill: 0, stage: 0, ph: 0, lift: 0, dip: 0, reach: 0, held: false, mix: 0, far: false, called: false, turn: S.turn + 1 }); if (fall.on && fall.id === id) fall.on = false; if (T.steps) T.a.geometry = T.steps[0]; 
    spot.set(c.x, c.y + EAT[id].high, c.z); cand = null; bowl = false; if (c.o.man) M.traffic?.life?.act?.(c.o.man, 'hand', EAT[id].make + 0.5); push(1); aside();
  }
  /** both hands empty at once (he gets into something, jumps on the map ..) */
  function finish() { S.end = null; if (G) { G = null; board.close(); } S.mode = ''; S.lift = S.dip = S.reach = 0; S.held = false; hit = 0; for (const k in things) if (k !== 'shards' && k !== 'face' && !(fall.on && fall.id === k)) { things[k].a.visible = false; if (things[k].b) things[k].b.visible = false; } things.gol2.a.visible = ball.on; }
  /** seen from behind nobody sees him drink: the view swings to the side where there is more room, slowly, until the player moves it himself */
  const view = { to: 0, t: 0 }; function aside() { view.t = 0; if (B.camera.name() !== 'third') return; const h = atan2(spot.x - P.pos.x, -(spot.z - P.pos.z)), y = P.pos.y + 1.6; let best = 0, top = -1; for (const d of [1.9, -1.9, 1.5, -1.5, 1.1, -1.1]) { const a = h + d, far = min(1, ctx.collision.raycast(P.pos.x, y, P.pos.z, P.pos.x - sin(a) * 3, y + 0.3, P.pos.z + cos(a) * 3, 0.6)) - 0.12 * abs(abs(d) - 1.9) + 0.10 * cos(wrap(a - B.camera.yaw)); if (far > top) { top = far; best = d; } } view.to = h + best; view.t = 2.6; }
  const swing = dt => { const c = B.camera; if (c.name() !== 'third' || !still() || view.t < 2.4 && (B.controls?.look?.idle ?? 9) < 0.2) { view.t = 0; return; } view.t -= dt; c.yaw = wrap(c.yaw + wrap(view.to - c.yaw) * ease(2.6 * soft((2.6 - view.t) / 0.5), dt)); };
  /** the helmet up (1) or down (0) again */
  const push = goal => { walker.carry = carry; if (helm.goal === goal || goal && M.sar?.bare) return; /* no helmet on his head: game/dukaan_sar.js */ helm.goal = goal; helm.from = helm.u; helm.t = 0; helm.rest = 0; };
  // ---------------------------------------------------------------------------------------------------------------- arms
  const REST = [1, -1].map(p => new THREE.Matrix4().makeBasis(V3(0, -1, 0), V3(p, 0, 0), V3(0, 0, p)).transpose()), mb = new THREE.Matrix4(), va = V3(), vb = V3(), vc = V3(), ID = QU(), AX = V3(1, 0, 0);
  /** how the hand has to be turned so that its fingers point along d and its palm to n; side 0 left, 1 right */
  const hand = (side, d, n) => { va.set(...d).normalize(); vb.set(...n); vb.addScaledVector(va, -vb.dot(va)).normalize(); vc.crossVectors(va, vb); return QU().setFromRotationMatrix(mb.makeBasis(va, vb, vc).multiply(REST[side])); };
  const H = { hold: hand(1, [-0.42, -0.05, -0.90], [-0.90, 0, 0.42]), mouth: hand(1, [-0.80, 0.10, -0.55], [-0.55, 0, 0.83]), reach: hand(1, [-0.12, -0.30, -0.95], [-0.96, 0, 0.12]), bite: hand(1, [-0.74, 0.34, 0.50], [0.52, -0.10, 0.84]), pick: hand(1, [-0.70, -0.55, -0.45], [-0.10, -0.60, 0.78]), chin: hand(1, [-0.42, 0.78, 0.46], [0.05, -0.50, 0.86]), bowl: hand(0, [0.30, 0.02, -0.95], [0.0, 1, 0.05]), bowlReach: hand(0, [0.10, -0.15, -0.97], [0.1, 0.98, -0.1]) };
  const MOUTH = V3(0, -0.049, -0.083), HOLD = [V3(0.115, 1.17, -0.300), V3(0.150, 1.385, -0.500)], BOWL = [V3(-0.055, 1.135, -0.300), V3(-0.095, 1.385, -0.520)], POLE = [V3(-0.45, -0.86, 0.22), V3(0.42, -0.88, 0.20), V3(0.34, -0.92, -0.20)], pole = V3(), BGRIP = V3(0.030, -0.092, -0.004), CARRY = V3();
  const mouth = V3(), at = V3(), to = V3(), wrist = V3(), lip = V3(), grip = V3(), q = QU(), q2 = QU(), tilt = QU(), tq = QU(), bq = QU();
  /** a place of the world seen from the figure */
  const local = (o, p) => { const g = fig.group.position, s = sin(P.heading), c = cos(P.heading), dx = p.x - g.x, dz = p.z - g.z; return o.set(dx * c + dz * s, p.y - g.y, -dx * s + dz * c); };
  const arm = (a, side, w, up = 0) => { a.wrist.lerp(wrist, w); a.q.slerp(q, w); pole.copy(POLE[side]).lerp(POLE[2], up); a.pole.normalize().lerp(pole, w); }; // up: the hand is at the mouth, the elbow comes forward
  /** called by walk.js for every picture while something is in his hands: changes the pose that was worked out for walking */
  function carry(f, dt) {
    const p = f.P, J = f.J, E = EAT[S.id]; if (!E) return; const e = S.eyes += ((B.camera.name() === 'eyes' ? 1 : 0) - S.eyes) * ease(9, dt), ox = p.pelvis.x - J.pelvis.x, oy = p.pelvis.y - J.pelvis.y, L = soft(S.lift), R = soft(S.reach), game = S.id === 'gol';
    if (L > 0) { p.qh.slerp(ID, 0.8 * L * S.wr); tilt.setFromAxisAngle(AX, (E.cup ? 0.10 + 0.22 * (1 - S.fill) : -0.10) * L * S.wr * (1 - e)); p.qh.multiply(tilt); } if (R > 0) { tilt.setFromAxisAngle(AX, -0.17 * R); p.qc.premultiply(tilt); p.qs.premultiply(tilt); tilt.setFromAxisAngle(AX, 0.16 * R); p.qh.premultiply(tilt); }
    mouth.copy(MOUTH); if (M.sar?.bare) mouth.z -= 0.016; /* the lips of his real face stand further out than the one under the helmet */ mouth.applyQuaternion(p.qh).add(f.at.head); if (!E.left || !S.wl) { // right hand: cup, fruit, root
      at.lerpVectors(HOLD[0], HOLD[1], e); at.x += ox; at.y += oy; q.copy(H.hold).slerp(H.mouth, L); const T = things[S.id], a = (E.cup ? 0.42 + 0.72 * (1 - S.fill) : E.tilt ?? 0.18) * soft((S.lift - (E.cup ? 0.62 : 0.2)) / (E.cup ? 0.38 : 0.8)); tilt.setFromAxisAngle(AX, a); q.premultiply(tilt); tq.copy(tilt);
      if (E.root) lip.set(0, E.root - (E.step ?? 0.030) * S.stage + 0.004, 0); else lip.set(...(T.lip ?? [0, 0, 0])); if (E.left) lip.set(0, 0, 0); to.copy(lip).applyQuaternion(tq).multiplyScalar(-1).add(mouth); at.lerp(to, L); if (R > 0) { local(to, spot); at.lerp(to, R); q.slerp(H.reach, R); } grip.set(...E.hand); if (S.id !== 'gol') { wrist.copy(grip).applyQuaternion(q).multiplyScalar(-1).add(at); arm(p.arms[1], 1, S.wr, L); }
    }
    if (game) { // the bowl in the left hand, thumb and fingers of the right one go from it to the mouth
      at.lerpVectors(BOWL[0], BOWL[1], e); at.x += ox; at.y += oy; CARRY.copy(at); q.copy(H.bowl); if (R > 0) { local(to, spot); at.lerp(to, R); q.slerp(H.bowlReach, R); } wrist.copy(BGRIP).applyQuaternion(q).multiplyScalar(-1).add(at); arm(p.arms[0], 0, S.wl);
      if (S.wr > 0) { grip.set(...E.hand); at.copy(CARRY); at.x += 0.035 + 0.085 * (1 - S.dip); at.y += 0.050 + 0.015 * (1 - S.dip); at.z += 0.012; at.lerp(mouth, L); at.y += 0.02 * sin(PI * L); q.copy(H.pick).slerp(H.bite, L); wrist.copy(grip).applyQuaternion(q).multiplyScalar(-1).add(at); arm(p.arms[1], 1, S.wr, L); }
    }
    if (helm.t >= 0 && e < 0.9) { const w = soft(helm.t / 0.32) * soft((1.08 - helm.t) / 0.32) * (1 - e); at.set(0.034, -0.092, -0.158); raise(helm.u, pa, tilt); at.applyQuaternion(tilt).add(pa).applyQuaternion(p.qh).add(f.at.head); q.copy(H.chin); wrist.set(-0.020, -0.120, -0.012).applyQuaternion(q).multiplyScalar(-1).add(at); arm(p.arms[1], 1, w, 1); }
  }
  /** how the helmet sits on the head when it is pushed up by u: v = moved, r = turned, seen from the joint of the head */
  const raise = (u, v, r) => { r.setFromAxisAngle(AX, 0.64 * u); return v.set(0, 0.066 * u, 0.026 * u); };
  /** after the bones are put: the helmet is part of the head, so its bone gets the push on top */
  function helmet(dt) {
    const free = P.mode === 'walk' && !B.act && !M.naach?.on, F = things.face.a; if (helm.t >= 0) { helm.t += dt; helm.u = lerp(helm.from, helm.goal, soft((helm.t - 0.32) / 0.42)); if (helm.t > 1.08) { helm.t = -1; helm.u = helm.goal; } }
    if (!free && helm.u) { helm.t = -1; helm.goal = 0; helm.u = P.mode === 'walk' ? max(0, helm.u - dt / 0.28) : 0; } if (helm.u && free && !S.mode && !S.wr && helm.t < 0) { helm.rest += dt * (P.speed > 3 ? 4 : 1); if (helm.rest > 6) push(0); } else helm.rest = 0;
    F.visible = helm.u > 0.03 && !fig.noHead && fig.group.visible; if (!helm.u) return; const p = fig.P, J = fig.J, b = fig.bones[3].matrixWorld, G4 = fig.group.matrixWorld; pa.copy(J.neck).applyQuaternion(p.qh); pb.copy(fig.at.neck).sub(pa); b.compose(pb, p.qh, ONE);
    m1.compose(fig.at.head, p.qh, ONE); raise(helm.u, pa, qa); m2.compose(pa, qa, ONE).premultiply(m1); F.matrixWorld.multiplyMatrices(G4, m1); b.premultiply(m1.invert()).premultiply(m2);
  }
  // ---------------------------------------------------------------------------------------------------------------- where the things are drawn
  const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), ONE = V3(1, 1, 1), LIE = QU().setFromAxisAngle(AX, PI / 2), YA = V3(0, 1, 0);
  const put = (T, m, on = true) => { T.a.visible = on; if (T.b) T.b.visible = on && S.fill > 0.03; if (!on) return; T.a.matrixWorld.copy(m); if (T.b) { T.fill(m2, S.fill); T.b.matrixWorld.multiplyMatrices(m, m2); } };
  /** in the hand: from where the wrist really is now */
  const inHand = (side, h, turn) => { const a = fig.P.arms[side]; grip.set(...h).applyQuaternion(a.q).add(a.wrist); return m1.compose(grip, turn, ONE).premultiply(fig.group.matrixWorld); };
  const table = () => { const E = EAT[S.id]; q2.setFromAxisAngle(YA, -P.heading); if (E.root) q2.multiply(LIE); return m1.compose(spot, q2, ONE); };
  function draw() {
    const E = EAT[S.id], T = S.id === 'gol' ? things.dona : things[S.id]; if (!S.mode) return; const soon = S.mode === 'serve' && S.t < E.make * 0.32; if (!S.held) { put(T, table(), !soon); if (S.id === 'gol') { put(things.gol, m1.setPosition(spot.x, spot.y + 0.034, spot.z), !soon); } return; }
    if (S.id === 'gol') { const m = inHand(0, [BGRIP.x, BGRIP.y, BGRIP.z], ID); if (S.mix < 1) blend(m); put(T, m); const g = things.gol; if (hit > 0 && S.dip >= 1 && !S.bit) { put(g, inHand(1, E.hand, ID)); } else if (bowl || hit > 0 && !S.bit) { m1.copy(T.a.matrixWorld); m1.multiply(m2.makeTranslation(0.004, 0.034, 0.002)); put(g, m1); } else g.a.visible = false; return; }
    const m = inHand(1, E.hand, tq); if (S.mix < 1) blend(m); put(T, m);
  }
  const pa = V3(), pb = V3(), qa = QU(), qb = QU(), sa = V3(); /** the short moment between the table and the hand */
  const blend = m => { m.decompose(pa, qa, sa); table().decompose(pb, qb, sa); const k = soft(S.mix); m.compose(pb.lerp(pa, k), qb.slerp(qa, k), ONE); return m; };
  // ---------------------------------------------------------------------------------------------------------------- what is thrown away
  function toss() {
    const id = S.id === 'gol' ? 'dona' : S.id, T = things[id], s = sin(P.heading), c = cos(P.heading), k = S.id === 'gol' ? -1 : 1; T.a.matrixWorld.decompose(fall.p, fall.q, sa); if (T.b) T.b.visible = false; const wall = ctx.collision.raycast(fall.p.x, 0.6, fall.p.z, fall.p.x + c * 1.5 * k, 0.6, fall.p.z + s * 1.5 * k, 0.2) < 1, v = wall ? 0.15 : 1.25;
    fall.v.set((c * v * k + s * 0.35) + P.vel.x * 0.6, 1.1, (s * v * k - c * 0.35) + P.vel.z * 0.6); fall.w.set(5 + 4 * random(), 2 * random(), 4 * random() - 2); fall.r = FLAT + (EAT[S.id].root ? 0.016 : id === 'dona' ? 0.004 : S.id === 'glass' ? 0.034 : 0.026); fall.on = true; fall.lie = false; fall.o = null; fall.id = id; fall.t = 0; S.mode = ''; S.held = false; S.lift = 0;
  }
  function falling(dt) {
    const T = things[fall.id]; fall.t += dt; if (!fall.lie) {
      fall.v.y -= 9.8 * dt; fall.p.addScaledVector(fall.v, dt); q2.set(fall.w.x * dt / 2, fall.w.y * dt / 2, fall.w.z * dt / 2, 1).normalize(); fall.q.premultiply(q2); const g = max(ctx.ground.at(fall.p.x, fall.p.z, fall.p.y, 0.3).y, 0, M.inside?.now ? M.inside.floor(fall.p.x, fall.p.z) : 0) + fall.r;
      if (fall.p.y <= g) { fall.p.y = g; fall.lie = true; fall.t = 0; const say2 = random(); if (fall.id === 'kulhad') { T.a.visible = false; fall.on = false; shards.t = 60; things.shards.a.matrixWorld.makeRotationY(random() * 6).setPosition(fall.p.x, g - fall.r + FLAT, fall.p.z); things.shards.a.visible = true; snd.play('clay', fall.p.x, g, fall.p.z, 0.55, 0.92 + 0.16 * random()); if (say2 < 0.35) crowd('khanakulhad'); return; } if (fall.id === 'dona') fall.q.identity(); else if (EAT[fall.id]?.root) fall.q.copy(LIE); snd.play('splat', fall.p.x, g, fall.p.z, 0.18, 1.3); if (say2 < 0.5) crowd('khanakachra'); }
    } else if (fall.t > 40 || fall.o && !there(fall.o)) { /* a given back glass goes with the cart it stands on */ fall.on = false; T.a.visible = false; return; }
    T.a.visible = true; T.a.matrixWorld.compose(fall.p, fall.q, ONE);
  }
  // ---------------------------------------------------------------------------------------------------------------- the challenge
  /** something is done that has to be kept */ const kept = () => ctx.events.emit('settings', { khana: true });
  function drop() { const T = things.dona.a.matrixWorld; ball.p.setFromMatrixPosition(T); ball.p.y += 0.03; ball.v.set(sin(P.heading) * 0.5 + 0.6 * (random() - 0.5), 0.7, -cos(P.heading) * 0.5 + 0.6 * (random() - 0.5)); ball.on = true; ball.t = 0; bowl = false; board.blink('miss'); if (G.phase !== 'over') say(S.o, 'khanagolmiss', { rank: 4 }); else gameOver(); }
  function press() {
    if (over > 0) return; const r = G.press(); if (!r) return; if (r !== 'hit') { drop(); return; } board.blink('hit'); S.bit = false; hit = hitT = clamp(0.56 - 0.012 * G.n, 0.36, 0.56); bowl = false; const n = G.n; if (G.phase === 'over') { gameOver(); return; }
    if (n % 5 === 0 || n === 3) { if (n === S.record + 1 && n > 5 || random() < 0.4) crowd('khanagolbheed'); else say(S.o, G.hot > 2 ? 'khanagolteekha' : 'khanagolserve', { rank: 3 }); } else if (S.record >= 5 && n === S.record + 1) crowd('khanagolbheed'); if (G.hot >= 2 && random() < 0.35) later(0.5, () => sound('hot', 0.16 + 0.03 * (G?.hot ?? 2)));
  }
  function gameOver() {
    const n = G.n, best = n > S.record, won = G.won; over = 3.2; for (let i = S.prize; i < PRIZE.length && n >= PRIZE[i][0]; i++) { S.prize = i + 1; M.money?.add?.(PRIZE[i][1], `Shart jeeti: ${PRIZE[i][0]} golgappe`); } if (best) S.record = n; kept();
    if (won) { title(ctx, 'गोलगप्पा सम्राट', 'Golgappa Samrat', `${END} golgappe, thela khaali!`); say(S.o, 'khanagolwin', { act: 'folded' }); later(2.6, () => crowd('khanagolbheed')); } else { ctx.events.emit('toast', { text: n < 5 ? `${n} golgappe. Itne to bachche kha jaate hain!` : best ? `${n} golgappe, naya record!` : `${n} golgappe. Record ${S.record}`, icon: 'p:food', ms: 5200 }); say(S.o, best && n >= 8 ? 'khanagolrecord' : 'khanagolend'); later(2.4, () => { if (random() < 0.6) me('khanasookha'); else crowd('khanagolbheed'); }); }
    if (best && n >= 8) { M.radio?.news?.('golgappe', 9, 3); ctx.events.emit('moment', { kind: 'golgappe', x: P.pos.x, z: P.pos.z, n }); }
  }
  // ---------------------------------------------------------------------------------------------------------------- the frame
  const still = () => hypot(P.vel.x, P.vel.z) < 0.35, away = () => hypot(P.pos.x - spot.x, P.pos.z - spot.z), turnTo = dt => { if (S.eyes < 0.5 && still()) P.heading = wrap(P.heading + wrap(atan2(spot.x - P.pos.x, -(spot.z - P.pos.z)) - P.heading) * ease(8, dt)); };
  function bite() {
    const E = EAT[S.id]; S.left--; if (E.cup) { sound('slurp', S.id === 'kulhad' ? 0.30 : 0.14, S.id === 'kulhad' ? 1 : 1.25); later(0.55, () => sound('gulp', 0.22)); } else { S.stage++; const T = things[S.id]; T.a.geometry = T.steps[min(S.stage, T.steps.length - 1)]; if (E.soft) sound('slurp', 0.16, 1.45); else sound('crunch', 0.34, E.rate); }
    if (S.left === (E.n >> 1) && (E.soft || random() < 0.75)) { if (E.soft && random() < 0.8) crowd('khanakulfithand'); /* in this cold! */ else if (random() < 0.55) crowd('khanadekha'); else me(S.id === 'kulhad' ? 'khanamaichai' : 'khanamai'); }
  }
  function live(dt) {
    const E = EAT[S.id]; S.t += dt; if (view.t > 0) swing(dt); if (P.mode !== 'walk' || !S.own && (M.inside?.now || M.inside?.busy)) { finish(); return; } const go = B.act === 'go' || !!M.naach?.on; // he walks to a vehicle or starts to dance: both hands free
    if (S.mode === 'serve') {
      turnTo(dt); if (away() > 2.4 || !there(S.o) || go) { if (S.price) M.money?.add?.(S.price, 'Wapas'); else S.udhaar = 0; say(S.o, 'khanaruk'); finish(); return; } const a = E.make * 0.32, b = E.make * 0.88; if (E.cup) { if (!S.bit && S.t > a) { S.bit = true; snd.play('pour', spot.x, spot.y, spot.z, 0.34, 1.25 / (b - a)); } S.fill = clamp((S.t - a) / (b - a), 0, 1); } else S.fill = 1; if (S.t > E.make) { S.mode = 'take'; S.t = 0; S.bit = false; S.fill = 1; if (E.left) bowl = true; }
    } else if (S.mode === 'take') { turnTo(dt); S.reach = S.t < 0.42 ? S.t / 0.42 : max(0, 1 - (S.t - 0.50) / 0.46); if (S.t >= 0.42 && !S.held) { S.held = true; S.mix = 0; if (S.id === 'glass') M.sound?.mix?.small?.('glass', M.sound.B.glasses[1], spot.x, spot.y, spot.z, 1.1, 0.5); } if (S.t > 0.98) { S.reach = 0; S.t = 0; S.ph = 0; S.wait = 0.5; if (E.left) { S.mode = 'game'; G = new Round(); over = 0; bowl = true; board.open(S.record); say(S.o, 'khanagolstart'); } else S.mode = 'have'; }
    } else if (S.mode === 'have') {
      if (go) { S.lift *= 0.5; toss(); return; } if (S.ph === 0) { if (S.t > S.wait) { if (S.left <= 0) { if (S.seat || E.gone || S.own && (M.inside?.now /* nobody throws a cup on the floor of a room */ || !E.cup && S.id !== 'packet')) { const e = S.end; finish(); e?.(); return; } if (E.back && there(S.o) && away() < 1.75) { S.mode = 'back'; S.t = 0; S.fill = 0; } else { toss(); if (S.o && !E.back && random() < 0.5) later(0.8, () => say(S.o, 'khanaaur', { rank: 2 })); } return; } S.ph = 1; S.t = 0; S.bit = false; } }
      else { const a = E.up, b = a + E.at, c = b + E.up * 0.9; S.lift = S.t < a ? S.t / a : S.t < b ? 1 : max(0, 1 - (S.t - b) / (c - b)); if (!S.bit && S.t > a * 0.96) { S.bit = true; bite(); } if (E.cup && S.t > a && S.t < b) S.fill = max(0, S.fill - dt / E.at / E.n); if (S.t > c) { S.lift = 0; S.ph = 0; S.t = 0; S.wait = S.left ? lerp(...E.rest, random()) : 0.45; } }
      if (E.back && !S.called && away() > 7 && there(S.o)) { S.called = true; say(S.o, 'khanagilaas', { rank: 4, act: 'call', far: 60, hear: 40 }); }
    } else if (S.mode === 'back') { turnTo(dt); if (away() > 2.2 || go) { toss(); return; } S.reach = S.t < 0.45 ? S.t / 0.45 : 1; if (S.t >= 0.45) { M.sound?.mix?.small?.('glass', M.sound.B.glasses[2], spot.x, spot.y, spot.z, 1, 0.7); fall.on = fall.lie = true; fall.o = S.o; fall.id = S.id; fall.t = 25; fall.p.copy(spot); fall.q.identity(); S.mode = 'down'; S.held = false; S.t = 0; } }
    else if (S.mode === 'down') { S.reach = max(0, 1 - S.t / 0.4); if (S.t > 0.4) { S.reach = 0; S.mode = ''; if (random() < 0.5) say(S.o, 'khanaaur', { rank: 2 }); } }
    else if (S.mode === 'game') {
      turnTo(dt); if (!over && !ctx.uiFocus) { const ev = G.step(dt); if (ev === 'serve') bowl = true; else if (ev) drop(); if (!over && (away() > 2.3 || go || !there(S.o))) { G.phase = 'over'; gameOver(); } } board.draw(G, dt);
      if (hit > 0) { hit = max(0, hit - dt); const u = 1 - hit / hitT; S.dip = u < 0.16 ? u / 0.16 : u < 0.60 ? 1 : 1 - (u - 0.60) / 0.40; S.lift = u < 0.16 ? 0 : u < 0.46 ? (u - 0.16) / 0.30 : u < 0.60 ? 1 : 1 - (u - 0.60) / 0.40; if (!S.bit && u >= 0.46) { S.bit = true; sound('crunch', 0.42, 1.2); } if (!hit) S.lift = S.dip = 0; } if (over > 0 && (over -= dt) <= 0 || over && go) { over = 0; G = null; board.close(); bowl = false; things.gol.a.visible = false; toss(); }
    }
  }
  /** something out of the jhola: no stall, no waiting. false: his hands are busy */
  /** o.seat: at a table, nothing is thrown away. o.end(): called when it is finished */
  function eat(good, o = {}) {
    const id = FOOD[good]; if (!id || S.mode || P.mode !== 'walk' || B.act || M.naach?.on) return false; const T = things[id], s = sin(P.heading), c = cos(P.heading); Object.assign(S, { own: true, seat: !!o.seat, end: o.end ?? null, mode: 'have', t: 0, id, o: null, price: 0, left: EAT[id].n, fill: 1, stage: 0, ph: 0, wait: 1.1, bit: false, lift: 0, dip: 0, reach: 0, held: true, mix: 1, far: false, called: false }); if (fall.on && fall.id === id) fall.on = false; if (T.steps) T.a.geometry = T.steps[0];
    spot.set(P.pos.x + s * 0.6, P.pos.y + 1, P.pos.z - c * 0.6); cand = null; bowl = false; push(1); aside(); return true;
  }
  for (const [kind, label] of [['eat', 'Kha lo'], ['drink', 'Pi lo']]) M.jhola?.on(kind, { label: () => label, can: () => !S.mode && P.mode === 'walk' && !B.act, run: g => eat(g.id) });
  const api = { S, find, things, snd, eat, FOOD, get cand() { return cand; }, get game() { return G; }, get busy() { return !!S.mode; }, MENU, EAT, /** for tests */ carry, H, HOLD, BOWL, MOUTH, POLE,
    /** the words of the plate at the lower edge, '' when E is for somebody else */
    get prompt() { if (S.mode === 'game') return over ? 'Bas!' : G?.phase === 'run' ? 'Khao!' : 'Ruko…'; if (S.mode === 'serve' || S.mode === 'take') return 'Ruko…'; return S.mode || !cand ? '' : words(cand.it); },
    /** E: true when it was meant for a stall */
    use() { if (S.mode === 'game') { if (!over) press(); else if (over < 2.1) { over = 1e-6; quiet = 0.5; } /* puts the board away; the first second not, he may still be hammering on the key */ return true; } if (S.mode === 'serve' || S.mode === 'take' || quiet > 0) return true; if (S.mode || !cand || !there(cand.o)) return false; order(cand); return true; },
    save: () => ({ udhaar: S.udhaar, record: S.record, prize: S.prize }), load(o) { const n = (v, m) => Number.isFinite(v) && v >= 0 ? min(m, floor(v)) : 0; S.udhaar = n(o?.udhaar, 100); S.record = n(o?.record, END); S.prize = n(o?.prize, PRIZE.length); },
    update(dt) {
      if (roofed !== !!M.inside?.now) { roofed = !roofed; for (const k in things) for (const o of [things[k].a, things[k].b]) if (o) o.receiveShadow = !roofed; } /* the shadow of the sun turns them black in a room */ snd.update(dt); if (quiet > 0) quiet -= dt; if ((look -= dt) <= 0) { look = 0.11; cand = S.mode ? null : find(); } if (S.mode && dt > 0) live(dt); const E = EAT[S.id], r = E && S.mode && (S.mode === 'game' ? 1 : S.mode === 'serve' || E.left ? 0 : 1), l = E?.left && (S.mode === 'take' || S.mode === 'game') ? 1 : 0;
      if (S.wr || r) { S.wr = r ? min(1, S.wr + dt / 0.22) : max(0, S.wr - dt / 0.34); } if (S.wl || l) S.wl = l ? min(1, S.wl + dt / 0.22) : max(0, S.wl - dt / 0.34); if (S.held && S.mix < 1) S.mix = min(1, S.mix + dt / 0.16);
      if (S.mode) draw(); else if (!S.wr && !S.wl && helm.t < 0 && walker.carry) walker.carry = null; if (helm.u || helm.t >= 0) helmet(dt); if (fall.on) falling(dt); if (shards.t > 0 && (shards.t -= dt) <= 0) things.shards.a.visible = false;
      if (ball.on) { ball.t += dt; ball.v.y -= 9.8 * dt; ball.p.addScaledVector(ball.v, dt); const g = P.pos.y + FLAT, a = things.gol2.a; if (ball.p.y < g) { ball.p.y = g; if (ball.v.y < -0.5) snd.play('splat', ball.p.x, g, ball.p.z, 0.3); ball.v.set(0, 0, 0); } a.visible = ball.t < 6; a.matrixWorld.makeScale(1, ball.v.y ? 1 : 0.45, 1).setPosition(ball.p); if (!a.visible) ball.on = false; }
    } };
  ctx.events.on('teleport', () => { if (S.mode === 'serve' && S.price) M.money?.add?.(S.price, 'Wapas'); if (S.mode) finish(); fall.on = ball.on = false; shards.t = 0; for (const k in things) { things[k].a.visible = false; if (things[k].b) things[k].b.visible = false; } helm.u = helm.goal = 0; helm.t = -1; cand = null; }); return api;
}
