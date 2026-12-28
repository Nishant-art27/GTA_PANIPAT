// The recorded voices of the street (assets/voice, made while building: tools/audio/record.mjs and local.py; the game needs no key and no internet). A line that was recorded is said in the voice it was recorded in; whoever has once spoken keeps his voice and
// is given lines of that voice first. One voice at a time (talk_floor.js decides whose turn it is), played as it was recorded: no change of pitch or speed. Where he stands is heard as left or right, but he stays in both loudspeakers, and distance takes little from him: one has to understand every word. What was not recorded is only read, not heard.
//   createRec(ctx) -> { ready, find(raw) = [file, from, length, voice] | null, fixed(raw) = 'Roman|Devanagari' | null, fits(i, raw), names(i, raw, vars), any(i, raw, old), plan(i, line), can(i, line, metres), say(i, line, o) -> true, stop(who), update(dt) }       raw = the line as it stands in talk_lines.js, i = the person (talk.js info), line = {raw, d, parts}
const { min, max, hypot } = Math, DIR = 'assets/voice/', FADE = 0.11, /* s, for somebody who is interrupted */ KEEP = 40, /* s: so long everybody remembers his voice */ BREATH = 0.2, /* s, between two sentences */ SIDE = 0.42 /* how far to one side at most, 1 = one loudspeaker only */;
/** how loud at d metres: as recorded up to 6 m, 3 dB less at 13, 6 dB less at 25 */
export const near = d => (6 / max(6, d)) ** 0.46;
export const hash = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) + c | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
/** kind of voice (talk.js info().v) -> group of voices; old women speak with the voices of the aunties when there is no line in their own */
const GROUP = { m: 'aadmi', d: 'aadmi', a: 'aadmi', t: 'aadmi', e: 'tau', w: 'aunty', g: 'dadi', c: 'bachcha', s: 'dukaandar', p: 'police' };
export function createRec(ctx) {
  let I = null; const keys = new Map(), files = new Map(), bufs = new Map(), now = []; let t = 0, asked = false, heard = null;
  const key = raw => { let k = keys.get(raw); if (!k) keys.set(raw, k = hash(raw)); return k; }, ac = () => ctx.modules.audio?.ac, bus = () => ctx.modules.audio?.voice ?? ctx.modules.audio?.bus;
  const file = n => { let f = files.get(n); if (!f) { files.set(n, f = { at: t, p: fetch(DIR + I.files[n]).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(I.files[n]))) }); f.p.catch(e => { console.info('voices:', e.message); files.delete(n); }); if (files.size > 26) { let old = null; for (const [k, q] of files) if (k !== n && (!old || q.at < old[1].at)) old = [k, q]; files.delete(old[0]); } } f.at = t; return f.p; };
  const free = o => { const i = now.indexOf(o); if (i >= 0) now.splice(i, 1); const A = ac(); if (!o.s || !A) return; const T = A.currentTime; o.g.gain.cancelScheduledValues(T); o.g.gain.setTargetAtTime(0, T, FADE / 3); for (const s of o.s) try { s.stop(T + FADE); } catch { /* over already */ } const P = o.P; setTimeout(() => P.disconnect(), FADE * 1000 + 60); };
  /** left or right of the camera and how loud, for where he is now */
  const place = (q, T = 0) => { const u = q.at, c = ctx.camera; if (!u || q.you || !q.P) return; const e = c.matrixWorld.elements, x = u.x - c.position.x, y = u.y - c.position.y, z = u.z - c.position.z, d = hypot(x, y, z) || 1, s = (x * e[0] + y * e[1] + z * e[2]) / d * SIDE * min(1, d / 2.5), t0 = ac().currentTime; if (T) { q.P.pan.setTargetAtTime(s, t0, T); q.g.gain.setTargetAtTime(near(d), t0, T); } else { q.P.pan.value = s; q.g.gain.value = near(d); } };
  /** a sentence without the marks at its end: this is what a line with a name in it is found by, together with the voice */
  const final = (d, v) => { let s = like.get(d); if (s === undefined) { s = d.replace(/[[\]]/g, '').replace(/[\s।.,!?…]+$/, '').trim(); for (const [re, x] of I.like ?? []) if ((RE.get(re) ?? RE.set(re, new RegExp(re)).get(re)).test(s)) { s = x; break; } if (like.size > 400) like.clear(); like.set(d, s); } return '=' + s + '#' + I.voices[v]; }, /* sentences with any amount or address in them: tools/audio/extras.mjs */ like = new Map(), RE = new Map(), whole = (raw, W) => { const d = raw.slice(raw.indexOf('|') + 1).replace(/\{(\w+)\}/g, (a, n) => W?.[n]?.split('|')[1] ?? a); return /[{[]/.test(d) ? null : d; };
  const own = i => { if (i.you && i.voice === undefined) i.voice = I.you; return i; }; // the player has one voice from his first word on
  const group = i => I.who[i.v === 'r' ? 'rj' : GROUP[i.v] ?? 'aadmi'] ?? [], kins = {}, kin = i => i.v === 'r' ? group(i) : kins[i.v] ??= (/[wg]/.test(i.v) ? ['aunty', 'dadi'] : i.v === 'c' ? ['bachcha'] : [GROUP[i.v] ?? 'aadmi', 'aadmi', 'dukaandar', 'police', 'tau']).flatMap(g => I.who[g] ?? []).filter((v, k, l) => l.indexOf(v) === k), keeps = i => own(i).voice !== undefined && (i.you || t - (i.spoke ?? -99) < KEEP), /* who has just spoken cannot have another voice now: rather no sound than a second man out of the same mouth */ order = i => keeps(i) ? [i.voice] : [...new Set([...(i.voice === undefined ? [] : [i.voice]), ...kin(i), ...(I.cast ?? []) /* the people of the story */])];
  const load = raw => { const k = key(raw), L = api.find(raw), b = bufs.get(k); return b ? Promise.resolve(b) : file(L[0]).then(a => ac().decodeAudioData(a.slice(L[1], L[1] + L[2]))).then(b => { bufs.set(k, b); if (bufs.size > 60) bufs.delete(bufs.keys().next().value); return b; }); };
  const api = { on: true, spoken: 0, get ready() { return !!I; }, get now() { return now; }, get index() { return I; },
    start() { if (asked) return; asked = true; fetch(DIR + 'index.json').then(r => r.ok ? r.json() : null).then(j => { I = j?.lines ? j : null; }).catch(() => { /* none: the voice of the computer */ }); },
    find: raw => I?.lines[key(raw)] ?? null, fixed: raw => I?.fixed[key(raw)] ?? null,
    /** can person i say this line in his voice? Who has none yet takes the one of the line, when it is a voice of his kind */
    fits(i, raw) { const L = api.find(raw); if (L) own(i); return !!L && !L[4] /* an older take, too shrill: only when there is nothing else */ && (i.voice !== undefined ? i.voice === L[3] : group(i).includes(L[3]) && (L[3] !== heard?.v || group(i).length < 2)); /* not the voice one has just heard from somebody else */ },
    /** the same with names in it (W = {place, d, at, road, ..}): recorded for the names people really say, in the voices of index.json `named` */
    names(i, raw, W) { const d = whole(raw, W); return !!d && !!I && order(i).some(v => api.find(final(d, v))); },
    /** any voice of a man for a man, of a woman for a woman: better than the one of the computer */
    any(i, raw, old = false) { const L = api.find(raw); return !!L && (old || !L[4]) && (keeps(i) ? i.voice === L[3] : kin(i).includes(L[3])); },
    /** l = {raw, d, parts} -> {k: [what is played, one after the other], v: voice} or null when it was not recorded */
    plan(i, l) {
      if (!I || !l) return null; own(i); const L = l.raw ? api.find(l.raw) : null; if (L && (keeps(i) || i.voice !== undefined ? i.voice === L[3] : kin(i).includes(L[3]))) return { k: [l.raw], v: L[3] };
      const P = l.parts ?? (l.d ? [l.d] : []); if (P.length) for (const v of order(i)) if (P.every(d => api.find(final(d, v)))) return { k: P.map(d => final(d, v)), v }; return L && !keeps(i) && kin(i).includes(L[3]) ? { k: [l.raw], v: L[3] } : null;
    },
    /** the people of the story have a voice of their own from the first film to the last: n = 'DADI' .. */ role(i, n) { const v = I?.roles?.[n]; if (v !== undefined && !i.you) { i.voice = v; i.spoke = t; } },
    /** sentences that will be said in a moment: [[Devanagari, 'DADI'], ..] are fetched now, so that no voice begins late */ warm(list) { if (!I || !ac()) return; for (const [d, n] of list) { const k = final(d, I.roles?.[n] ?? 0); if (api.find(k)) load(k).catch(() => {}); } },
    /** would he be heard? */ can: (i, l, d) => api.on && !!ac() && ac().state === 'running' && d <= 34 && !!api.plan(i, l),
    /** o as in talk_voice.js, i = the person, l = the line. false: not possible now, the other voice may */
    say(i, l, o) {
      const A = ac(), Q = api.can(i, l, o.dist) && !ctx.settings.mute && !document.hidden ? api.plan(i, l) : null; if (!Q) return false; for (const q of now.slice()) { free(q); if (q.who !== o.who) q.end?.(); }
      i.voice = Q.v; i.spoke = t; const me = { who: o.who, v: Q.v, k: Q.k, rank: o.rank ?? 1, dist: o.dist, at: o.at ?? o, you: o.dist < 0.1, end: o.end, till: t + 14, s: null, g: null, P: null }; now.push(me); heard = me; api.spoken++;
      const go = B => { if (!now.includes(me)) return; const g = me.g = A.createGain(), P = me.P = A.createStereoPanner(); g.connect(P); P.connect(bus()); place(me); let T = A.currentTime + 0.005, long = 0; me.s = B.map(b => { const S = A.createBufferSource(); S.buffer = b; S.connect(g); S.start(T + long); long += b.duration + BREATH; return S; }); o.heard?.(B, T - A.currentTime); me.till = t + long + 0.6; me.s.at(-1).onended = () => { if (!now.includes(me)) return; now.splice(now.indexOf(me), 1); P.disconnect(); me.end?.(); }; };
      const have = Q.k.map(k => bufs.get(key(k))); if (have.every(Boolean)) go(have); else Promise.all(Q.k.map(load)).then(go).catch(() => { if (now.includes(me)) { free(me); me.end?.(); } }); return true;
    },
    stop(who) { for (const q of now.slice()) if (who === undefined || q.who === who) free(q); }, speaks: who => now.some(q => q.who === who),
    update(dt) { t += dt; for (const q of now) if (q.s) place(q, 0.06); for (const q of now.slice()) if (t > q.till || document.hidden || ctx.settings.mute || !api.on) { free(q); q.end?.(); } } };
  return api;
}
