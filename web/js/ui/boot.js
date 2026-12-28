// Loading screen: pictures of the city taken in the game itself (assets/intro), its name, and a thin line that shows the real progress.
// main.js writes #bootmsg, sends 'boot' {msg, frac} and finally puts .done on #boot; this file only turns that into a picture. The title and the film come afterwards (game/intro.js).
import { store } from './store.js';
import { progress } from '../core/pack.js';
const ride = window.__ride, root = document.getElementById('boot'), bar = document.getElementById('bootbar'), line = document.getElementById('bootline'), art = root.querySelector('.art'), raw = document.getElementById('bootmsg'), mb = document.getElementById('bootmb'), born = performance.now();
const WORDS = { sky: 'Subah ho rahi hai', ground: 'Zameen bichh rahi hai', roads: 'Sadkein ban rahi hain', buildings: 'Ghar khade ho rahe hain', shops: 'Dukaanon ke board lag rahe hain', trees: 'Pedon ko paani mil raha hai', infra: 'Bijli ke taar khinch rahe hain', landmarks: 'Kila, station aur mandir', vikas: 'Vikas Nagar, gali by gali', lights: 'Street light lag rahi hain', bike: 'Bike ko kick lag rahi hai', traffic: 'Traffic chhod rahe hain', audio: 'Horn OK Please', ui: 'Meter saaf ho raha hai' };
const PICTURES = 5, HOLD = 3200;
let want = 0.04, shown = 0, over = false, tail = 0, last = performance.now(), base = 0, turn = 0, timer = 0;
const say = t => { if (line.textContent !== t) line.textContent = t; };
if (ride) {
  store.apply(ride); // saved quality, volume, camera: before any module is created
  ride.events.on('boot', ({ msg, frac }) => { want = Math.max(want, Math.min(0.9, frac || 0)); const m = /^Preparing (\w+)/.exec(msg || ''); if (m) say(WORDS[m[1]] || 'Bas ho gaya'); else if (/^Could not start/.test(msg || '')) fail(msg); else if (/^Building/.test(msg || '')) say('Sheher ka naksha khul raha hai'); if (m?.[1] === 'ui') base = 1; });
  ride.events.on('ready', done);
} else setTimeout(() => { if (!window.__ride) fail('The 3D view did not start.'); }, 1500);
addEventListener('error', e => { if (!window.__ready && !window.__ride) fail(e.message || ''); });
/** the next picture, only when it has arrived: a slow disk keeps the one before */
function next() { if (over) return; const i = turn = (turn + 1) % PICTURES, pic = new Image(); pic.src = `assets/intro/${i + 1}.jpg`; pic.decode().then(() => { if (over) return; const d = document.createElement('div'); d.style.backgroundImage = `url(${pic.src})`; art.append(d); void d.offsetWidth; const old = art.querySelectorAll('.on'); d.classList.add('on'); setTimeout(() => old.forEach(o => o.remove()), 1300); }).catch(() => {}).finally(() => { timer = setTimeout(next, HOLD); }); }
timer = setTimeout(next, HOLD - 600);
function fail(why) {
  over = true; clearTimeout(timer); root.classList.add('failed'); const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
  say(gl ? 'Game shuru nahi hua. Ye tab band karo, start.command dobara double-click karo aur page khulne do.' : 'Is browser mein 3D graphics band hai. Chrome mein kholo, ya browser settings mein "Use graphics acceleration" chalu karo.'); if (why) { raw.hidden = false; raw.textContent = String(why).replace(/^Could not start: /, ''); }
}
/** After the last module the streets around the rider are still being built. Count what is left. */
function streets() {
  const P = ride?.chunks?.providers; if (!base || !P) return; let left = 0; for (const p of P) left += (p.waiting || 0) + (p.running || 0); tail = Math.max(tail, left); if (tail) { want = Math.max(want, 0.9 + 0.1 * (1 - left / tail)); say('Aas paas ki galiyan ban rahi hain'); }
}
/** a first visit over a slow line: how much of the city is here. Nothing is shown when the files come from this computer or out of the browser's memory */
function amount(now) {
  const { got, all } = progress, f = all ? got / all : 1; if (f < 1) want = Math.max(want, 0.04 + 0.5 * f); const on = f < 1 && now - born > 1500; if (mb.hidden === on) mb.hidden = !on; if (on) { const t = `${Math.round(got / 1e6)} / ${Math.round(all / 1e6)} MB`; if (mb.textContent !== t) mb.textContent = t; }
}
function frame(now) { if (over) return; amount(now); const dt = Math.min(0.1, (now - last) / 1000); last = now; streets(); shown += (want - shown) * (1 - Math.exp(-dt * 7)); bar.style.transform = `scaleX(${Math.max(0.03, shown).toFixed(4)})`; requestAnimationFrame(frame); }
function done() { over = true; clearTimeout(timer); bar.style.transform = 'scaleX(1)'; root.setAttribute('aria-hidden', 'true'); setTimeout(() => root.remove(), 1700); }
requestAnimationFrame(frame);
