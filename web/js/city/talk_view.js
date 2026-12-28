// How the talk reaches the eye: a bubble above whoever speaks, a line at the lower left with an arrow when he is not to be seen, and the small list of what the player can say (Q, then 1 to 4).
// Three texts at most. A bubble never lies on the rider or on the road right in front of him, and two bubbles never lie on each other. Per frame only transforms are written.
import * as THREE from 'three';
import { h, key, clear } from '../ui/dom.js';
import { HORN } from './talk_pick.js';
const { min, max, abs, atan2 } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, V = new THREE.Vector3(), RIDE = [0.395, 0.605, 0.36]; // the part of the picture that belongs to the ride: from, to, below
const words = s => s.split(HORN).flatMap((p, i) => i ? [h('b', { class: 'peep' }, 'ponnn'), p] : [p]);
export function createView(ctx) {
  const root = document.getElementById('hud'), P = ctx.player, cam = ctx.camera, air = h('div', { class: 'talks', 'aria-hidden': 'true' }), side = h('div', { class: 'heard', role: 'log', 'aria-live': 'off' }), menu = h('div', { class: 'ask plate', role: 'group', 'aria-label': 'What to say', hidden: true }), hint = h('button', { class: 'canask plate', type: 'button', 'aria-label': 'Talk (Q)' }, key('Q')); root.append(air, side, hint); side.append(menu);
  const slots = Array.from({ length: 3 }, () => { const text = h('p'), tail = h('i'), el = h('div', { class: 'bubble plate' }, text, tail); air.append(el); return { el, text, tail, u: null, w: 0, h: 0, x: 0, y: 0, tx: 0, k: 1, fresh: false, on: false }; }), lines = [0, 1].map(() => { const arrow = h('i', { class: 'dir' }), name = h('b'), text = h('span'), el = h('p', { class: 'line plate' }, arrow, name, text); side.prepend(el); return { el, arrow, name, text, u: null, a: 1e9 }; });
  let W = innerWidth, H = innerHeight, unit = 16, ride = true, hintFor = null, hw = 0, roof = 0, wall = 0; const range = document.createRange(), measure = () => { W = innerWidth; H = innerHeight; unit = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; }; measure(); ctx.events.on('resize', () => { measure(); for (const s of slots) if (s.u) fit(s); });
  /** as narrow as its lines: the balanced text leaves room at the end of the box */
  function fit(s) { s.el.style.width = ''; range.selectNodeContents(s.text); let a = 1e9, b = -1e9; for (const r of range.getClientRects()) { a = min(a, r.left); b = max(b, r.right); } if (b > a) s.el.style.width = Math.ceil((b - a) / s.k + 1.64 * unit) + 'px'; /* s.k: the scale of the last time is still on it */ s.w = s.el.offsetWidth; s.h = s.el.offsetHeight; }
  const screen = (x, y, z) => { V.set(x, y, z).project(cam); return V.z < 1 && V.z > -1; };
  function free(s) { if (!s.u) return; s.u.slot = null; s.u = null; if (s.on) { s.on = false; s.el.classList.remove('on'); } }
  function unline(l) { if (!l.u) return; l.u.line = null; l.u = null; l.el.classList.remove('on'); }
  const api = {
    air, side, slots, lines, menu, get ride() { return RIDE; },
    /** u: {r, name, you, x, y, z (above the head), d (metres), seen, rank}; shows it where it belongs, moves it when the speaker goes out of sight */
    put(u) {
      const bubble = u.seen && !u.you && u.d < 30; if (bubble) { if (u.line) unline(u.line); if (u.slot) return true; let s = slots.find(s => !s.u); if (!s) { s = slots.reduce((a, b) => b.u.rank < a.u.rank || b.u.rank === a.u.rank && b.u.d > a.u.d ? b : a); if (s.u.rank > u.rank) return false; s.u.gone = true; free(s); } clear(s.text, words(u.r)); s.el.classList.toggle('wide', u.r.length > 74); s.el.classList.toggle('loud', u.mood === 'angry'); s.u = u; u.slot = s; fit(s); s.fresh = true; return true; }
      if (u.slot) free(u.slot); if (u.line) return true; if (u.rank < 1.5 && !u.you && u.d > u.hear) return false; /* the talk of others only when it is close by */ let l = lines.find(l => !l.u); if (!l) { l = lines.reduce((a, b) => b.u.rank < a.u.rank ? b : a); if (l.u.rank > u.rank) return false; l.u.gone = !l.u.slot; unline(l); } clear(l.name, u.you ? 'You' : u.name); clear(l.text, words(u.r)); l.arrow.hidden = !!u.you; l.a = 1e9; l.el.classList.toggle('you', !!u.you); l.u = u; u.line = l; l.el.classList.add('on'); return true;
    },
    drop(u) { if (u.slot) free(u.slot); if (u.line) unline(u.line); },
    /** is this point in the picture? */
    inside(x, y, z) { return screen(x, y, z) && abs(V.x) < 0.97 && V.y > -0.95 && V.y < 0.98; },
    /** ten times a second: the arrows of the lines, and where the card of a question ends on a touch screen: a flat one at the bottom, a tall one on the right */
    slow(yaw) { const q = document.querySelector('#hud.touch .quiz.on'); const r = q?.getBoundingClientRect(), t = q?.classList.contains('tall'); roof = r && !t ? r.bottom + 6 : 0; wall = r && t ? r.right + 6 : 0; for (const l of lines) if (l.u && !l.u.you) { const a = Math.round((atan2(l.u.x - P.pos.x, -(l.u.z - P.pos.z)) - yaw) * 57.3 / 5) * 5; if (a !== l.a) { l.a = a; l.arrow.style.transform = `rotate(${a}deg)`; } } },
    /** every frame while something is shown */
    frame(dt) {
      let any = false; for (const s of slots) if (s.u) any = true; if (!any && !hintFor) return; cam.updateMatrixWorld(); const near = P.mode === 'walk' ? 0.03 : 0;
      for (let i = 0; i < 3; i++) {
        const s = slots[i], u = s.u; if (!u) continue; const ok = screen(u.x, u.y, u.z), k = clamp(1.04 - u.d * 0.0075, 0.86, 1), w = s.w * k, hh = s.h * k, px = (V.x * 0.5 + 0.5) * W, py = (0.5 - V.y * 0.5) * H - 9; if (!ok) continue; const from = min(max(0.8 * unit, wall), W - w - 0.8 * unit); let x = clamp(px - w / 2, from, W - w - 0.8 * unit), y = py - hh;
        const top = max(4.7 * unit, roof), a = (RIDE[0] + near) * W, b = (RIDE[1] - near) * W, low = RIDE[2] * H; if (ride && y + hh > low && x + w > a && x < b) { const l = a - w - 6, r = b + 6, left = px < W / 2, q = left ? l : r; if (abs(q - x) < 0.26 * W && q > from && q + w < W - 0.8 * unit) x = q; else y = low - hh; } // beside the rider, or above him
        y = max(y, top); for (let j = 0; j < 3; j++) { const o = slots[j]; if (j === i || !o.u || !o.on && j > i || (o.u.rank < u.rank || o.u.rank === u.rank && j > i)) continue; const ow = o.w * o.k, oh = o.h * o.k; if (x < o.gx + ow + 5 && x + w + 5 > o.gx && y < o.gy + oh + 5 && y + hh + 5 > o.gy) { const upper = o.gy - hh - 7; y = upper >= top ? upper : o.gy + oh + 7; } }
        s.gx = x; s.gy = y; s.k = k; const f = s.fresh ? 1 : min(1, dt * 16); s.x += (x - s.x) * f; s.y += (y - s.y) * f; s.fresh = false; s.el.style.transform = `translate3d(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px,0) scale(${k.toFixed(3)})`; const t = Math.round(clamp((px - s.x) / k, 1.1 * unit, s.w - 1.1 * unit)); if (abs(t - s.tx) > 1) { s.tx = t; s.tail.style.transform = `translateX(${t}px) rotate(45deg)`; } if (!s.on) { s.on = true; s.el.classList.add('on'); }
      }
      if (hintFor) { const ok = screen(hintFor.x, hintFor.y, hintFor.z) && abs(V.x) < 0.95 && abs(V.y) < 0.95; hint.classList.toggle('on', ok); if (ok) { const x = (V.x * 0.5 + 0.5) * W - hw / 2; let y = (0.5 - V.y * 0.5) * H - hw; for (const o of slots) if (o.on && x < o.x + o.w * o.k + 4 && x + hw + 4 > o.x && y < o.y + o.h * o.k + 9 && y + hw + 4 > o.y) y = o.y - hw - 5 > 4.7 * unit ? o.y - hw - 5 : o.y + o.h * o.k + 11; hint.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; } }
    },
    /** the first times: a small Q above whoever can be talked to. p = {x, y, z} or null */
    hint(p) { if (!p === !hintFor) { if (p) { hintFor.x = p.x; hintFor.y = p.y; hintFor.z = p.z; } return; } hintFor = p && { x: p.x, y: p.y, z: p.z }; if (p) hw ||= hint.offsetWidth; else hint.classList.remove('on'); }, onhint(fn) { hint.onclick = fn; },
    /** the list. title: whom he talks to; opts: up to four [text, fn], null = nothing there */
    ask(title, opts) { root.querySelector('.hint.on')?.classList.remove('on'); /* the keys of the first ride have been read, the list needs the place */ clear(menu, h('h3', null, title), h('ol', null, opts.map((o, i) => o && h('li', null, h('button', { type: 'button', onclick: () => o[1]() }, key(i + 1), h('span', null, o[0])))))); menu.hidden = false; void menu.offsetWidth; menu.classList.add('on'); }, unask() { menu.classList.remove('on'); menu.hidden = true; },
    clear() { for (const s of slots) free(s); for (const l of lines) unline(l); }, set riding(v) { ride = v; },
  };
  return api;
}
