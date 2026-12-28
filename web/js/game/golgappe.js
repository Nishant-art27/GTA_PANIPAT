// "Golgappe challenge": the seller puts one golgappa after the other into the bowl, faster and faster and hotter and hotter. E while the mark is in the green part = eaten; too early or too late = it lies on the road. Three on the road and it is over.
// Rules (no page needed, data/work/team/khana/tests/rules.mjs plays them ten thousand times) and the little board on the screen. Who holds what in which hand: khana.js. The game is invented, the prizes are too.
import { h, text, show } from '../ui/dom.js';
const { max, min, floor, sin, PI } = Math;
export const LIVES = 3, END = 50; /** golgappe -> rupees the people around have bet; each one only once in a game that is kept */ export const PRIZE = [[10, 20], [20, 50], [30, 100], [END, 500]];
/** how hot is number k (from 0)? 0 .. 5 */
export const heat = k => min(5, floor(k / 4));
/** number k: secs = time the mark needs from left to right, green = how long it is green (seconds) */
export const pace = k => ({ secs: max(0.92, 2.15 * 0.945 ** k), green: max(0.23, 0.74 * 0.957 ** k) });
/** one round. phase: 'rest' (the seller fills the next one), 'run' (the mark moves), 'over' */
export class Round {
  constructor(rnd = Math.random) { Object.assign(this, { rnd, n: 0, lost: 0, phase: 'rest', t: 0.9, u: 0, a: 0, b: 1, secs: 2, hot: 0, wob: 0, won: false }); }
  /** the next one is in the bowl */
  #serve() { const p = pace(this.n), w = p.green / p.secs; this.secs = p.secs; this.hot = heat(this.n); this.a = 0.42 + this.rnd() * (0.90 - w - 0.42); this.b = this.a + w; this.u = 0; this.t = 0; this.wob = this.hot > 1 ? 0.012 * this.hot : 0; this.phase = 'run'; }
  /** -> 'serve' | 'late' | null */
  step(dt) {
    if (this.phase === 'rest') { if ((this.t -= dt) > 0) return null; this.#serve(); return 'serve'; } if (this.phase !== 'run') return null;
    this.t += dt; const v = this.t / this.secs; this.u = v + this.wob * sin(v * 4 * PI); /* chilli: the hand is not steady any more */ return this.u > this.b + 0.02 ? this.#miss('late') : null;
  }
  /** E. -> 'hit' | 'early' | 'late' | null (nothing in the bowl) */
  press() { if (this.phase !== 'run') return null; if (this.u < this.a) return this.#miss('early'); if (this.u > this.b + 0.02) return this.#miss('late'); this.n++; this.phase = this.n >= END ? 'over' : 'rest'; this.won = this.n >= END; this.t = max(0.30, 0.62 - 0.012 * this.n); return 'hit'; }
  #miss(how) { this.lost++; this.phase = this.lost >= LIVES ? 'over' : 'rest'; this.t = 1.0; return how; }
}
/** the board: how many, the record, the way of the mark, chillies, what is left */
export function createBoard(root) {
  const n = h('b'), rec = h('span', { class: 'rec' }), zone = h('i', { class: 'zone' }), mark = h('i', { class: 'mark' }), track = h('div', { class: 'track' }, zone, mark), hot = h('span', { class: 'hot', title: 'Teekhapan' }, Array.from({ length: 5 }, () => h('i'))), left = h('span', { class: 'left' }, Array.from({ length: LIVES }, () => h('i')));
  const el = h('section', { class: 'gol plate', 'aria-label': 'Golgappe challenge' }, h('header', null, n, h('span', { class: 'w' }, 'golgappe'), rec), track, h('footer', null, hot, left)), tint = h('div', { class: 'golhot', 'aria-hidden': 'true' }); root.append(tint, el); let was = '', red = 0, flash = 0;
  return {
    el, open(record) { text(n, '0'); text(rec, record ? `Record ${record}` : ''); was = ''; el.classList.remove('hit', 'miss'); mark.style.transform = 'translateX(0)'; zone.style.cssText = 'left:0;width:0'; root.classList.add('golon'); show(el, true); }, close() { root.classList.remove('golon'); show(el, false); red = 0; tint.style.opacity = 0; },
    /** 'hit' or 'miss' lights up for a moment */ blink(k) { el.classList.remove('hit', 'miss'); void el.offsetWidth; el.classList.add(k); flash = 0.3; },
    draw(r, dt) {
      if (flash > 0 && (flash -= dt) <= 0) el.classList.remove('hit', 'miss'); const k = `${r.n} ${r.lost} ${r.phase} ${r.a}`; if (k !== was) { was = k; text(n, String(r.n)); [...hot.children].forEach((e, i) => e.classList.toggle('on', i < r.hot)); [...left.children].forEach((e, i) => e.classList.toggle('gone', i < r.lost)); if (r.phase === 'run') zone.style.cssText = `left:${(100 * r.a).toFixed(1)}%;width:${(100 * (r.b - r.a)).toFixed(1)}%`; track.classList.toggle('on', r.phase === 'run'); }
      if (r.phase === 'run') mark.style.transform = `translateX(${(min(1, max(0, r.u)) * track.clientWidth).toFixed(1)}px)`; const want = r.hot > 1 ? 0.13 * (r.hot - 1) : 0; if (red !== want) { red = want; tint.style.opacity = red; }
    },
  };
}
