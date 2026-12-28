// The marks both maps share: where the way ends, the next turn, where the own vehicles stand, which crossings have traffic signals. Positions come straight from the things themselves, nothing is kept here.
// On the small map a goal or a vehicle that is out of sight waits at the rim and points to where it is.
import { s } from './dom.js';
const RIM = 35.5, ME = 12; // units of the dial, half its width is 50; the rider sits 12 below the middle (ui/hud.js, ui/map.js)

/** -> [{kind: 'signal' | 'mine' | 'turn' | 'goal', x, z, name, ...}], the most important last */
export function marksOf(ctx, ui) {
  const L = [], B = ctx.modules.bike, G = ui.gps;
  for (const j of ctx.modules.traffic?.signals?.list ?? []) L.push({ kind: 'signal', x: j.x, z: j.z, name: j.name, state: j.state });
  for (const v of B?.cars?.mine ?? []) if (v !== B.vehicle && (v.own || v.phys === B.phys)) L.push({ kind: 'mine', x: v.x, z: v.z, name: v.own ? 'Your motorbike' : 'The ' + v.name });
  const K = ctx.modules.kahani?.spot; if (K) L.push({ kind: 'kahani', x: K.x, z: K.z, name: K.name }); // the story: where it goes on
  ctx.modules.gang?.marks?.(L); for (const u of ctx.modules.wanted?.stars ? ctx.modules.wanted.units : []) if (u.state !== 'rest' && u.chase.V) L.push({ kind: 'thana', x: u.chase.V.x, z: u.chase.V.z, name: 'Police' }); // the yards of the gangs, the police that is after him
  if (G?.next) L.push({ kind: 'turn', x: G.next.x, z: G.next.z, name: '' }); if (G?.goal) L.push({ kind: 'goal', x: G.goal.x, z: G.goal.z, name: G.goal.name }); return L;
}

const DRAW = {
  goal: () => [s('g', { class: 'spot' }, s('path', { d: 'M0 0C-3.4-4.6-4.7-6.6-4.7-9A4.7 4.7 0 0 1 4.7-9C4.7-6.6 3.4-4.6 0 0z' }), s('circle', { class: 'eye', cy: -9, r: 1.7 })), s('g', { class: 'rim' }, s('circle', { r: 3.9 }), s('circle', { class: 'eye', r: 1.4 }))],
  mine: () => [s('rect', { class: 'sign', x: -4.3, y: -4.3, width: 8.6, height: 8.6, rx: 1.7 }), s('text', { class: 'p', y: 2.75 }, 'P')],
  kahani: () => [s('circle', { class: 'kbg', r: 4.9 }), s('text', { class: 'p', y: 2.75 }, 'B')],
  adda: () => [s('circle', { class: 'abg', r: 4.6 }), s('path', { class: 'af', d: 'M-1.7 2.9V-2.9L2.6-1.2-1.7.5' })],
  thana: () => [s('circle', { class: 'tr', r: 2.7 }), s('circle', { class: 'tb', r: 2.7 })],
  turn: () => [s('circle', { class: 'turn', r: 2.5 })],
  signal: () => [s('rect', { class: 'box', x: -2.1, y: -4.6, width: 4.2, height: 9.2, rx: 1.4 }), ...['r', 'a', 'g'].map((c, i) => s('circle', { class: c, r: 1.05, cy: (i - 1) * 2.75 }))],
};
/** The marks over the map dial: a handful of small svg groups that only move */
export function createDialMarks(dial) {
  const svg = s('svg', { viewBox: '-50 -50 100 100', class: 'marks', 'aria-hidden': 'true' }), pool = {}; dial.querySelector('svg').before(svg); // under the arrow of the rider
  const take = (kind, i) => { const l = pool[kind] ??= []; if (l[i]) return l[i]; const tip = s('path', { class: 'tip', d: 'M0-8.4L3.1-4.2H-3.1z' }), g = s('g', { class: kind }, kind === 'goal' || kind === 'mine' || kind === 'kahani' ? tip : null, DRAW[kind]()); g.style.display = 'none'; const layer = ['signal', 'adda', 'thana', 'turn', 'mine', 'kahani', 'goal'].indexOf(kind); [...svg.children].find(e => +e.dataset.layer > layer)?.before(g) ?? svg.append(g); g.dataset.layer = layer; return l[i] = { g, tip, on: false, far: null, u: 1e9, v: 1e9, a: 1e9 }; };
  return {
    /** view: {x, z, rot (heading at the top), k (dial units per metre)} */
    update(list, view) {
      const c = Math.cos(view.rot), q = Math.sin(view.rot), n = {};
      for (const m of list) {
        const dx = m.x - view.x, dz = m.z - view.z; let u = (dx * c + dz * q) * view.k, v = (dz * c - dx * q) * view.k; const far = Math.hypot(u, v + ME) > RIM + 1, a = Math.atan2(u, -v); if (far && m.kind !== 'goal' && m.kind !== 'mine' && m.kind !== 'kahani') continue;
        if (far) { const l = Math.hypot(u, v) || 1, ux = u / l, uy = v / l, b = uy * ME, t = -b + Math.sqrt(b * b + RIM * RIM - ME * ME); u = ux * t; v = uy * t; } v += ME;
        const e = take(m.kind, n[m.kind] = (n[m.kind] ?? -1) + 1); if (!e.on) { e.on = true; e.g.style.display = ''; } if (m.own !== undefined && e.own !== m.own) { e.own = m.own; e.g.classList.toggle('ours', m.own === 'balli'); } if (e.far !== far) { e.far = far; e.g.classList.toggle('away', far); } if (Math.hypot(u - e.u, v - e.v) > 0.12) { e.u = u; e.v = v; e.g.setAttribute('transform', `translate(${u.toFixed(2)} ${v.toFixed(2)})`); } if (far && Math.abs(a - e.a) > 0.02) { e.a = a; e.tip.setAttribute('transform', `rotate(${(a * 57.29578).toFixed(1)})`); }
      }
      for (const kind in pool) for (let i = (n[kind] ?? -1) + 1; i < pool[kind].length; i++) { const e = pool[kind][i]; if (e.on) { e.on = false; e.g.style.display = 'none'; } }
    },
  };
}

/** The same marks on the canvas of the big map. at = [x, y] in px, k = size */
export function paintMark(c, m, [x, y], k, night) {
  c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = 'round';
  if (m.kind === 'mine') { c.fillStyle = '#1f63b5'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.roundRect(-10, -10, 20, 20, 4); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.font = '800 15px Anek, sans-serif'; c.textAlign = 'center'; c.fillText('P', 0, 5.4); }
  else if (m.kind === 'signal') { c.fillStyle = '#15191d'; c.strokeStyle = night ? '#aab4bd' : '#fff'; c.lineWidth = 1.6; c.beginPath(); c.roundRect(-4.6, -10, 9.2, 20, 3); c.fill(); c.stroke(); const on = m.state === 'works'; ['#ff4d43', '#ffbf1f', '#35d07a'].forEach((f, i) => { c.fillStyle = on ? f : '#59636c'; c.beginPath(); c.arc(0, (i - 1) * 5.9, 2.2, 0, 7); c.fill(); }); }
  else if (m.kind === 'kahani') { c.fillStyle = '#ffd21f'; c.strokeStyle = '#15191d'; c.lineWidth = 2.4; c.beginPath(); c.arc(0, 0, 11.5, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#15191d'; c.font = '800 16px Anek, sans-serif'; c.textAlign = 'center'; c.fillText('B', 0, 5.8); }
  else if (m.kind === 'adda') { c.fillStyle = m.own === 'balli' ? '#1f8f4e' : '#b3261c'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 11, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-4, 7); c.lineTo(-4, -7); c.lineTo(6.5, -2.8); c.lineTo(-4, 1.2); c.lineTo(-2.6, 1.2); c.lineTo(-2.6, 7); c.fill(); }
  else if (m.kind === 'thana') { c.fillStyle = '#1f63d8'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.fill(); c.stroke(); }
  else if (m.kind === 'turn') { c.fillStyle = '#fff'; c.strokeStyle = '#df0f78'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); c.stroke(); }
  c.restore();
}
export const SIGNAL = { works: 'Traffic signal, works', off: 'Traffic signal, dark at the moment', police: 'Traffic signal, the police direct the traffic' };
