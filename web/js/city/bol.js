// What a mouth does while a sentence is spoken. The shapes come from the words (Devanagari is written as it is spoken: lips closed for p b m, wide open for aa, round for oo, broad for ee), the time comes from the voice that is really heard:
//   a recording: its loudness, measured once (when it is loud, how loud, where it pauses); the voice of the Mac: it reports every word it begins; nobody speaks aloud: the pace of the reader.
//   score(d) -> { L: [{ at, w, open, wide, shut, gap }], words: [{ c, at, d }], sum }        createBol() -> { begin(d) -> b }        b: { heard(buffers, wait), word(c, t), end(), step(dt) -> { open 0..1, wide -1 round .. 1 broad, on, stress 0..1, word, new, gap, left } }
// No three.js, no page: tests/bol.mjs runs it against the real recordings.
const { min, max, abs, exp } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** vowel -> [how far open, broad (+) or round (-), how long]. The first of a pair stands alone, the second hangs on a consonant */
const V = { 'अ': [0.46, 0, 0.8], 'आा': [0.96, 0.05, 1.35], 'इि': [0.26, 0.70, 0.75], 'ईी': [0.28, 0.95, 1.2], 'उु': [0.24, -0.80, 0.75], 'ऊू': [0.26, -1, 1.2], 'एे': [0.44, 0.62, 1.15], 'ऐै': [0.62, 0.45, 1.25], 'ओो': [0.50, -0.75, 1.2], 'औौ': [0.64, -0.50, 1.25], 'ऑॉ': [0.66, -0.45, 1.2], 'ऋृ': [0.26, 0.25, 0.8] }, VOW = new Map(), SIGN = new Map(); for (const k in V) { VOW.set(k[0], V[k]); if (k[1]) SIGN.set(k[1], V[k]); }
/** consonants: lips closed, lip on teeth, teeth together and broad, tongue at the back */
const LIPS = /[\u092a\u092b\u092c\u092d\u092e]/, LIP2 = /\u0935/, BROAD = /[\u0936-\u0938\u091a-\u091d\u092f\u095b]/, BACK = /[\u0915-\u0919\u0939\u0958-\u095a]/, CONS = /[\u0915-\u0939\u0958-\u095f]/, NASAL = /[\u0901\u0902]/, HALANT = '\u094d', NUKTA = '\u093c';
const onset = c => LIPS.test(c) ? [0, 0, 0.55, 1] : LIP2.test(c) ? [0.10, -0.15, 0.45, 0.5] : BROAD.test(c) ? [0.15, 0.55, 0.55, 0] : BACK.test(c) ? [0.24, 0, 0.45, 0] : [0.17, 0.15, 0.42, 0];
/** a sentence as a row of shapes. at, w: where and how long in units of about a tenth of a second */
export function score(d) {
  const L = [], words = []; let at = 0, w0 = null; const put = (s, gap = 0) => { L.push({ at, w: s[2], open: s[0], wide: s[1], shut: s[3] ?? 0, gap }); at += s[2]; }, end = i => { if (w0) { w0.d = at - w0.at; w0.text = d.slice(w0.c, i); w0 = null; } };
  for (let i = 0; i < d.length; i++) {
    const c = d[i]; if (/[\s-]/.test(c)) { end(i); if (L.length && !L[L.length - 1].gap) put([0.10, 0, 0.14, 0]); continue; } if (/[।.?!…]/.test(c)) { end(i); const l = L[L.length - 1]; if (l?.gap) continue; put([0, 0, 3.4, 0], 2); continue; } if (/[,;:]/.test(c)) { end(i); put([0.03, 0, 2.0, 0], 1); continue; }
    const con = CONS.test(c), vow = VOW.get(c); if (!con && !vow) { if (NASAL.test(c)) put([0.14, 0, 0.3, 0]); continue; } if (!w0) words.push(w0 = { c: i, at, d: 0, text: '' }); if (vow) { put(vow); continue; }
    let k = i + 1; const soft = d[k] === NUKTA; if (soft) k++; put(c === 'फ' && soft ? [0.09, 0, 0.5, 0.5] : onset(c)); const n = d[k], s = SIGN.get(n); if (s) { put(s); i = k; } else if (n === HALANT) i = k; else { i = k - 1; if (n !== undefined && !/[\s।.,?!;:…-]/.test(n)) put(VOW.get('अ')); /* the short a at the end of a word is not spoken */ }
  } end(d.length); while (L.length && L[L.length - 1].gap) { at -= L.pop().w; } return { L, words, sum: at, d };
}
/** loudness of a recording in steps of 10 ms: { a: how loud (0..1, against the loud parts around it), on: is somebody speaking, sum: seconds of speech up to here, n } */
const known = new WeakMap(), STEP = 0.01;
export function hearing(buf) {
  let h = known.get(buf); if (h) return h; const x = buf.getChannelData(0), m = Math.round(buf.sampleRate * STEP), n = Math.floor(x.length / m), r = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = i * m; k < (i + 1) * m; k += 2) s += x[k] * x[k]; r[i] = Math.sqrt(2 * s / m); } let top = 0; for (const v of r) top = max(top, v);
  const s = r.slice(); for (let i = 1; i < n; i++) s[i] = max(r[i], s[i - 1] * 0.80); /* the ear holds on for a moment */ const loud = new Float32Array(n); let p = top * 0.5; for (let i = 0; i < n; i++) loud[i] = p = max(s[i], p * 0.9935); p = top * 0.5; for (let i = n - 1; i >= 0; i--) loud[i] = max(loud[i], p = max(s[i], p * 0.9935));
  const a = new Float32Array(n), on = new Uint8Array(n), sum = new Float32Array(n + 1); for (let i = 0; i < n; i++) { on[i] = s[i] > top * 0.055 ? 1 : 0; a[i] = clamp(s[i] / (loud[i] || 1), 0, 1); } const quiet = []; for (let i = 0, k = -1; i <= n; i++) { if (i < n && !on[i]) { if (k < 0) k = i; } else if (k >= 0) { if (i - k >= 9) quiet.push([k, i]); else for (let j = k; j < i; j++) on[j] = 1; k = -1; } }
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + on[i] * STEP; h = { a, on, sum, n, quiet, secs: buf.duration }; known.set(buf, h); return h;
}
/** where in the words (units) is the voice at each step of the recording? Pauses of the sentence are laid on the longest pauses of the voice, between them the time is shared out by how long the sounds are */
export function lay(S, h) {
  const n = h.n, pos = new Float32Array(n + 1), first = h.on.indexOf(1), last = h.on.lastIndexOf(1); if (first < 0) return pos; const G = S.L.filter(l => l.gap), inner = h.quiet.filter(q => q[0] > first && q[1] < last), Q = inner.slice().sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, G.length).sort((a, b) => a[0] - b[0]), cuts = [[first, 0]];
  if (Q.length === G.length) G.forEach((g, i) => cuts.push([Q[i][0], g.at], [Q[i][1], g.at + g.w])); cuts.push([last + 1, S.sum]);
  for (let c = 0; c + 1 < cuts.length; c++) { const [i0, u0] = cuts[c], [i1, u1] = cuts[c + 1], s0 = h.sum[i0], s1 = h.sum[i1], pause = Q.length === G.length && c % 2 === 1; for (let i = i0; i <= min(i1, n); i++) pos[i] = u0 + (u1 - u0) * (pause || s1 - s0 < 0.02 ? (i - i0) / max(1, i1 - i0) : (h.sum[i] - s0) / (s1 - s0)); } for (let i = last + 1; i <= n; i++) pos[i] = S.sum; return pos;
}
export function createBol() {
  const api = { /** seconds for one unit of the voice of the Mac, learned from every sentence it has finished */ unit: 0.122,
    begin(d) {
      const S = score(d), o = { open: 0, wide: 0, on: true, stress: 0, word: null, fresh: false, gap: 0, left: 1, loud: 1 }; let t = 0, u = 0, run = false, wait = 0, H = null, part = 0, base = 0, k = 0, w = 0, hold = Infinity, t0 = 0, over = false, open = 0, wide = 0, was = -1;
      const b = { S, o, /** a recording begins in `late` seconds (several pieces one after the other: parts of one sentence) */ heard(B, late = 0) { H = B.map(q => ({ h: hearing(q), s: null })); const all = S.sum, secs = H.reduce((a, q) => a + q.h.sum[q.h.n], 0) || 1; if (H.length === 1) H[0].pos = lay(S, H[0].h); else { let at = 0; for (const q of H) { const m = q.h.sum[q.h.n] / secs * all; q.pos = Float32Array.from({ length: q.h.n + 1 }, (_, i) => at + m * q.h.sum[i] / (q.h.sum[q.h.n] || 1)); at += m; } } run = true; t = -late; part = 0; base = 0; },
        /** the voice of the Mac has begun, or nobody speaks aloud: from now on by the pace; it says which word it begins (its place in the text) */ go() { if (!run) { run = true; t = 0; t0 = 0; hold = Infinity; } },
        word(c) { if (H) return; let i = 0; while (i + 1 < S.words.length && S.words[i + 1].c <= c) i++; const q = S.words[i]; if (!q) return; b.go(); const real = u; u = q.at; if (abs(real - u) > 3) o.jump = (o.jump ?? 0) + 1; hold = i + 1 < S.words.length ? S.words[i + 1].at + 1.2 : Infinity; },
        end() { if (!over && run && !H && t > 0.4 && S.sum > 6) api.unit += (clamp(t / S.sum, 0.05, 0.19) - api.unit) * 0.25; over = true; },
        step(dt) {
          let loud = 1; if (run && !over) { t += dt; if (H) { let q = H[part]; while (part + 1 < H.length && t - base > q.h.secs + 0.09) { base += q.h.secs + 0.09; q = H[++part]; } const x = (t - base + 0.045 /* lips are ahead of the sound */) / STEP, i = clamp(Math.floor(x), 0, q.h.n - 1); u = t < 0 ? 0 : q.pos[min(i + 1, q.h.n)]; loud = t < -0.05 || x > q.h.n ? 0 : q.h.on[i] ? 0.35 + 0.65 * Math.sqrt(q.h.a[i]) : 0; if (part === H.length - 1 && t - base > q.h.secs) over = true; } else u = min(u + dt / api.unit, S.sum, hold); }
          const L = S.L; while (k + 1 < L.length && L[k + 1].at <= u) k++; while (k > 0 && L[k].at > u) k--; const l = L[k], n = L[k + 1], quiet = !run || over || !l || u >= S.sum - 1e-3 && !H, f = l ? clamp((u - l.at) / l.w, 0, 1) : 0, e = f > 0.55 && n ? (f - 0.55) / 0.9 : 0; let a = 0, c = 0, shut = 0; if (!quiet) { a = l.open + ((n?.open ?? 0) - l.open) * e; c = l.wide + ((n?.wide ?? 0) - l.wide) * e; shut = l.shut; a *= loud; if (l.gap && !H) a = 0; }
          open += (a - open) * (1 - exp(-dt * (a < open ? shut ? 48 : 30 : 34))); wide += (c - wide) * (1 - exp(-dt * 20)); w = -1; for (let i = max(0, was); i < S.words.length && S.words[i].at <= u + 1e-6; i++) w = i; if (w < 0) w = was; o.fresh = run && !over && w !== was && w >= 0; was = w;
          o.open = clamp(open, 0, 1); o.wide = clamp(wide, -1, 1); o.on = !over; o.live = run && !over; o.word = w >= 0 ? S.words[w] : null; o.gap = quiet ? 0 : l.gap; o.left = S.sum ? 1 - u / S.sum : 0; o.loud = loud; o.u = u; return o;
        } }; return b;
    } }; return api;
}
