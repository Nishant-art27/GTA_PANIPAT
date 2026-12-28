// The sounds of the interface, made here in code: a stick on wood when the pointer comes over something, a dhol when it is chosen, sheet metal when the number plate is stamped, a deep hit for the title.
// A sound system of its own, so that the menu still sounds while the city is held (ui/pause.js). Volume and mute are the ones of the settings.
//   sfx.play('tick' | 'pick' | 'stamp' | 'back' | 'open' | 'shut' | 'tab' | 'slide' | 'boom' | 'deny', pitch = 1)      sfx.listen(root) = every button in it sounds by itself; data-sfx="stamp" chooses another one, "" none
let ac = null, out = null, noise = null, ctx = null, last = 0;
const { exp, random, max } = Math, near = () => 0.97 + 0.06 * random();
function start() {
  if (ac) return ac.state === 'running' ? ac : (ac.resume?.().catch(() => {}), ac); if (!navigator.userActivation?.hasBeenActive && navigator.userActivation) return null;
  try { ac = new AudioContext({ latencyHint: 'interactive' }); } catch { return null; } out = ac.createGain(); const c = ac.createDynamicsCompressor(); c.threshold.value = -12; c.ratio.value = 6; out.connect(c).connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1; return ac;
}
const env = (t, g, a, d) => { const n = ac.createGain(); n.gain.setValueAtTime(0.0001, t); n.gain.exponentialRampToValueAtTime(g, t + a); n.gain.exponentialRampToValueAtTime(0.0001, t + a + d); n.connect(out); return n; };
/** a tone that falls or rises */
function tone(t, f0, f1, len, g, type = 'sine', a = 0.002) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.7); o.connect(env(t, g, a, len)); o.start(t); o.stop(t + len + a + 0.05); }
/** noise through a band that moves */
function hiss(t, f0, f1, len, g, q = 1, a = 0.002, type = 'bandpass') { const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len); s.connect(b).connect(env(t, g, a, len)); s.start(t, random() * 0.8); s.stop(t + len + a + 0.05); }
const dhol = (t, k, g) => { tone(t, 168 * k, 62 * k, 0.17, g); hiss(t, 1900 * k, 900 * k, 0.028, g * 0.55, 0.8); }, metal = (t, k, g) => { for (const [f, l] of [[1243, 0.20], [1871, 0.15], [2687, 0.10], [3910, 0.06]]) tone(t, f * k, f * k * 0.996, l, g, 'triangle', 0.001); };
const S = {
  tick: (t, k) => { hiss(t, 2600 * k, 2100 * k, 0.022, 0.40, 2); tone(t, 1150 * k, 920 * k, 0.030, 0.10, 'triangle'); },
  pick: (t, k) => dhol(t, k, 0.42), tab: (t, k) => { dhol(t, 1.7 * k, 0.17); tone(t, 587 * k, 583 * k, 0.12, 0.05, 'triangle'); }, slide: (t, k) => tone(t, 520 * k, 500 * k, 0.03, 0.045, 'triangle'),
  stamp: (t, k) => { dhol(t, 0.86 * k, 0.60); metal(t + 0.012, k, 0.055); hiss(t, 5200, 2400, 0.05, 0.16, 0.7); }, back: (t, k) => { tone(t, 128 * k, 84 * k, 0.10, 0.26); hiss(t, 900, 1500, 0.05, 0.07, 1.5); },
  open: (t, k) => { hiss(t, 380 * k, 2600 * k, 0.20, 0.13, 0.9, 0.05); dhol(t + 0.04, 1.2 * k, 0.20); }, shut: (t, k) => { hiss(t, 2200 * k, 420 * k, 0.16, 0.11, 0.9, 0.02); tone(t + 0.05, 110 * k, 70 * k, 0.12, 0.2); }, deny: t => { tone(t, 150, 140, 0.07, 0.2, 'square'); tone(t + 0.09, 118, 110, 0.10, 0.2, 'square'); },
  /** the title lands: sub, skin, dust, and the rattle of a shutter behind it */
  boom: t => { tone(t, 104, 29, 1.5, 0.95, 'sine', 0.003); tone(t, 210, 48, 0.22, 0.5); hiss(t, 5200, 240, 0.9, 0.34, 0.5, 0.002, 'lowpass'); metal(t + 0.01, 0.52, 0.05); for (let i = 0; i < 7; i++) hiss(t + 0.08 + i * 0.055, 3100, 2300, 0.03, 0.10 * exp(-i * 0.35), 2.5); hiss(t + 0.1, 700, 120, 1.4, 0.14, 0.6, 0.05, 'lowpass'); },
  /** a shop shutter comes down */
  shutter: t => { for (let i = 0; i < 11; i++) { hiss(t + i * 0.024, 2300 + 130 * i, 1500, 0.022, 0.13, 2.2); } dhol(t + 0.27, 0.62, 0.7); metal(t + 0.275, 0.7, 0.05); },
};
export const sfx = {
  init(c) { ctx = c; }, /** the sound system of the buttons, awake also while the city is held (null before the first key) */ get ac() { return start(); }, play(name, pitch = 1) { if (ctx?.settings?.mute || document.hidden) return; const A = start(); if (!A || !S[name]) return; const v = (ctx?.settings?.volume ?? 0.8) * 0.62; if (!(v > 0)) return; out.gain.value = v; const now = performance.now(); if (name === 'tick' && now - last < 28) return; if (name === 'tick') last = now; S[name](max(A.currentTime, 0) + 0.004, pitch * near()); },
  listen(root) {
    let over = null; const of = e => e.target.closest?.('button:not(:disabled),label.tick,summary');
    root.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const b = of(e); if (b === over) return; over = b; if (b && b.dataset.sfx !== '') sfx.play('tick', b.classList.contains('x') ? 0.8 : 1); }); root.addEventListener('pointerleave', () => { over = null; });
    root.addEventListener('click', e => { const b = of(e); if (!b || b.dataset.sfx === '') return; const n = b.dataset.sfx ?? (b.classList.contains('x') ? 'back' : b.closest('.seg,.tabs,.kinds,.stabs') || b.tagName === 'LABEL' ? 'tab' : 'pick'); sfx.play(n, n === 'tab' && b.parentElement ? 0.9 + 0.09 * [...b.parentElement.children].indexOf(b) : 1); }, true);
    let v0 = -1; root.addEventListener('input', e => { const r = e.target; if (r.type !== 'range') return; const v = Math.round((r.value - r.min) / ((r.max - r.min) || 1) * 24); if (v !== v0) { v0 = v; sfx.play('slide', 0.8 + v / 40); } });
  },
};
