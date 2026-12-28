// Pocket money in rupees. A new game starts with 500. What does not fit into the pocket (a challan) becomes a debt, and half of every later pay goes there until it is gone.
//   ctx.modules.money  { have, debt, add(n, why), pay(n, why) -> true when there was enough, fine(n, why) -> {paid, owed}, keep(who, on) = the sum stays on the screen, save(), load(o) }
//   event 'money' {have, debt, change, why}
// The sum shows for some seconds when something changes, and as long as the phone is open or a job runs. Nobody who only rides ever sees it.
import { h, text, show } from '../ui/dom.js';
const { round, max, min, abs, sign } = Math, START = 500, MOST = 1e7, whole = n => Number.isFinite(+n) ? round(+n) : 0;
/** 1250 -> "₹1,250" */
export const rs = n => '₹' + abs(round(n)).toLocaleString('en-IN');
/** the style sheet of money, phone and jobs: linked by whichever of them starts first */
export function style() { if (document.getElementById('css-jobs')) return; const l = document.createElement('link'); l.id = 'css-jobs'; l.rel = 'stylesheet'; l.href = 'css/jobs.css'; document.head.append(l); }
export async function create(ctx) {
  style(); const sum = h('b'), more = h('span', { class: 'chg' }), why = h('span', { class: 'why' }), owes = h('span', { class: 'owes' }), el = h('div', { class: 'purse plate', role: 'status', 'aria-live': 'polite', 'aria-label': 'Money' }, sum, more, why, owes); (ctx.modules.ui?.root ?? document.getElementById('hud'))?.append(el);
  // two coins on a counter: a few tones that die away, made here once
  let coins = null; function ring(rate) { const S = ctx.modules.sound?.mix, p = ctx.player.pos; if (!S?.shot) return; if (!coins) { const R = 24000, d = new Float32Array(R * 0.6); for (const [t0, g] of [[0, 1], [0.085, 0.75], [0.15, 0.4]]) for (const [f, a, k] of [[3140, 0.5, 0.09], [4420, 0.35, 0.06], [6210, 0.2, 0.035], [8330, 0.1, 0.02]]) for (let i = round(t0 * R), j = 0; i < d.length; i++, j++) d[i] += g * a * Math.sin(2 * Math.PI * f * (1 + 0.013 * t0 * 10) * j / R) * Math.exp(-j / R / k) * min(1, j / 14); coins = new AudioBuffer({ length: d.length, sampleRate: R, numberOfChannels: 1 }); coins.copyToChannel(d, 0); } S.shot(coins, { x: p.x, y: p.y + 1.2, z: p.z, gain: 0.3, ref: 6, rate }); }
  let have = START, debt = 0, shown = START, left = 0; const kept = new Set();
  function tell(change, reason) {
    text(more, change ? (change > 0 ? '+ ' : '− ') + rs(change) : ''); more.classList.toggle('minus', change < 0); text(why, reason || ''); text(owes, debt ? `Udhaar ${rs(debt)}` : ''); left = 5.5; show(el, true); if (change) ring(change > 0 ? 1 : 0.8); ctx.events.emit('money', { have, debt, change, why: reason || '' });
  }
  const api = {
    get have() { return have; }, get debt() { return debt; }, rs,
    /** money comes in. Half of it pays the debt, if there is one. Returns what really went into the pocket */
    add(n, reason = '') { n = whole(n); if (n <= 0) { if (n < 0) api.fine(-n, reason); return 0; } const off = min(debt, round(n / 2)); debt -= off; have = min(MOST, have + n - off); tell(n - off, off ? `${reason ? reason + ', ' : ''}${rs(off)} udhaar mein kata` : reason); return n - off; },
    /** -> true when it was paid, false when there is not enough (then nothing happens) */
    pay(n, reason = '') { n = whole(n); if (n <= 0) return true; if (have < n) return false; have -= n; tell(-n, reason); return true; },
    /** has to be paid, whatever is in the pocket */
    fine(n, reason = '') { n = max(0, whole(n)); const paid = min(have, n); have -= paid; debt = min(MOST, debt + n - paid); tell(-paid, reason); return { paid, owed: n - paid }; },
    /** his own money comes back (bank): nothing of it goes to the debt */
    give(n, reason = '') { n = whole(n); if (n <= 0) return false; have = min(MOST, have + n); tell(n, reason); return true; },
    /** a loan: n into the pocket, owe on the list */
    borrow(n, owe, reason = '') { n = whole(n); if (n <= 0) return false; have = min(MOST, have + n); debt = min(MOST, debt + max(n, whole(owe))); tell(n, reason); return true; },
    /** pays the debt off, as much as there is in the pocket. -> what was paid */
    settle(reason = '') { const n = min(have, debt); if (n <= 0) return 0; have -= n; debt -= n; tell(-n, reason); return n; },
    keep(who, on) { if (on) kept.add(who); else kept.delete(who); if (on) { text(owes, debt ? `Udhaar ${rs(debt)}` : ''); show(el, true); } else left = max(left, 1.2); },
    save: () => ({ have, debt }), load(o) { const q = v => Number.isFinite(v) && v >= 0 && v <= MOST ? round(v) : null; have = q(o?.have) ?? START; debt = q(o?.debt) ?? 0; shown = have; text(sum, rs(shown)); },
    update(dt) {
      if (shown !== have) { const d = have - shown; shown = abs(d) < 2 ? have : shown + sign(d) * max(1, round(abs(d) * min(1, dt * 9))); if (abs(have - shown) < 1) shown = have; text(sum, rs(shown)); }
      if (left > 0 && (left -= dt) <= 0) { text(more, ''); text(why, ''); } if (left <= 0 && !kept.size && el.__on) show(el, false);
    },
  };
  text(sum, rs(have)); return api;
}
