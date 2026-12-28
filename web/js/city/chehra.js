// Faces of a conversation: whoever speaks moves lips, brows, head and trunk with his own sentence (city/bol.js), whoever listens looks at him, nods in his pauses and shows what he thinks of it.
//   createFaces(ctx, S) -> { speak(u) = u of talk.js begins, listen(o, of, mood) = o listens to `of` from now on (null = no longer), step(dt), of(o), on }
// What comes out is o.bol = { n, nod, yaw, twist, lean }: n is a number with everything that is painted (bits below), written into the row of this person by traffic/gestures.js talks(), read by limbs.js (jaw) and looks.js (lips, teeth, brows, lids). Balli has a head of his own: bike/hero.js H.face.
import { createBol } from './bol.js';
const { min, max, sin, exp, abs, round, random, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** 1 = this number is meant | how far open 32 | broad or round 0..6 | brows 0..6 (0 drawn together, 6 up) | lids 0..3 | corners: 0 as they are, 1 a smile, 2 laughs, 3 down */
export const pack = f => 1 + 2 * (clamp(round(f.open * 31), 0, 31) + 32 * (clamp(round(f.wide * 3 + 3), 0, 6) + 8 * (clamp(round(f.brow * 3 + 3), 0, 6) + 8 * (clamp(round(f.lid * 3), 0, 3) + 4 * f.smile))));
/** what somebody feels, in the face: brows, lids, corners, how much he moves, how he leans */
const MOOD = { '': { brow: 0, lid: 0, smile: 0, go: 1, lean: 0 }, happy: { brow: 0.2, lid: 0.1, smile: 1, go: 1.1, lean: 0 }, laugh: { brow: 0.3, lid: 0.45, smile: 2, go: 1.3, lean: -0.02 }, angry: { brow: -1, lid: 0.15, smile: 3, go: 1.5, lean: 0.05 }, scared: { brow: 1, lid: 0, smile: 3, go: 0.8, lean: -0.03 }, sad: { brow: 0.65, lid: 0.5, smile: 3, go: 0.5, lean: 0.03 } };
/** the same words heard by the other one */
const HEARS = { angry: { brow: 0.45, lid: 0, smile: 3, lean: -0.03 }, laugh: { brow: 0.2, lid: 0.3, smile: 1, lean: 0 }, happy: { brow: 0.1, lid: 0.1, smile: 1, lean: 0 }, scared: { brow: 0.6, lid: 0, smile: 0, lean: 0.03 }, sad: { brow: 0.5, lid: 0.3, smile: 3, lean: 0.03 }, '': { brow: 0.12, lid: 0, smile: 0, lean: 0.01 } };
const NO = /^(नहीं|नही|ना|कोनी|मत|कभी)$/, YES = /^(हाँ|हां|ठीक|सही|मंज़ूर|राम|बस|चल|आओ|शुक्रिया)$/, ASK = /^(के|क्या|कौन|कहाँ|कैसे|कितने|कितना|कब|क्यों|किस|कौनसी)$/;
export function createFaces(ctx, S) {
  const all = new Map(), bol = createBol(); let t = 0; const hero = () => ctx.modules.sar?.hero;
  const state = o => { let f = all.get(o); if (!f) all.set(o, f = { o, open: 0, wide: 0, brow: 0, lid: 0, smile: 0, nod: 0, nv: 0, yaw: 0, yv: 0, twist: 0, lean: 0, b: null, u: null, of: null, mood: '', next: 1 + random(), shake: 0, up: 0, seed: (o.seed ?? 0.4) * 40, still: 0 }); f.still = 0; return f; };
  const api = {
    bol, get on() { return all.size; }, of: o => all.get(o) ?? null,
    /** a sentence begins (talk.js begin()). -> what the voice tells while it is heard: { heard(buffers, wait), go(), word(place in the text), end() } */
    speak(u) { const f = state(u.o); f.b = u.b = bol.begin(u.l.d.replace(/[[\]\x01-\x1f]/g, '')); f.u = u; f.mood = u.q.feel ?? u.mood ?? ''; f.asks = /[?]\s*$/.test(u.l.d); return u.b; },
    listen(o, of, mood = '') { if (!o) return; if (!of) { const f = all.get(o); if (f) f.of = null; return; } const f = state(o); if (f.of !== of) f.next = 0.5 + 0.9 * random(); f.of = of; f.hears = mood; },
    step(dt) {
      t += dt; for (const [o, f] of all) {
        const talks = f.u && !f.u.done && f.b.o.on, s = f.b ? f.b.step(dt) : null, live = talks && s.live, m = MOOD[f.mood] ?? MOOD[''], h = HEARS[f.hears] ?? HEARS['']; let brow = 0, lid = 0, smile = 0, lean = 0, tw = 0;
        if (talks) {
          brow = m.brow; lid = m.lid; smile = m.smile; lean = m.lean; tw = 0.05 * m.go * sin(t * 1.1 + f.seed);
          if (s.fresh && s.word) { const w = s.word, long = w.d > 2.6, go = m.go; if (NO.test(w.text)) { f.shake = 0.75; f.nod *= 0.5; } else if (YES.test(w.text)) f.nv += 1.5; else if (ASK.test(w.text)) { f.up = 0.6; f.nv -= 0.55 * go; } else if (long && random() < 0.75) { f.nv += (0.75 + 0.5 * random()) * go; if (random() < 0.45) f.up = 0.35; } else if (random() < 0.22) f.nv += 0.4 * go; } // weight on the words that carry it
          if (s.gap) f.nv += (0.02 - f.nod) * 2 * dt; if (f.asks && s.left < 0.4) { brow = max(brow, 0.7 * (brow < 0 ? 0 : 1)); f.nv -= 0.25 * dt; }
        } else if (f.of) { // he listens
          const g = all.get(f.of), v = g?.b?.o, speaks = g?.u && !g.u.done; brow = h.brow; lid = h.lid; smile = h.smile; lean = h.lean; tw = 0.02 * sin(t * 0.7 + f.seed); if ((f.next -= dt * (v?.gap ? 5 : 1)) <= 0 && speaks) { f.next = 1.7 + 2.4 * random(); if (f.hears === 'angry' && random() < 0.4) { f.up = 0.4; f.nv -= 0.5; } else { f.nv += 0.7 + 0.5 * random(); if (random() < 0.5) f.again = 0.28; if (random() < 0.4) f.up = 0.3; } } if (f.again && (f.again -= dt) <= 0) { f.again = 0; f.nv += 0.6; }
        }
        if (f.up > 0) { f.up -= dt; brow = min(1, brow + 0.55); } if (f.shake > 0) { f.shake -= dt; f.yv += (0.17 * sin((0.75 - f.shake) * 17) * min(1, f.shake * 4) - f.yaw) * 160 * dt; }
        f.nv += (-150 * f.nod - 16 * f.nv) * dt; f.nod = clamp(f.nod + f.nv * dt, -0.09, 0.11); f.yv += (-80 * f.yaw - 14 * f.yv) * dt; f.yaw = clamp(f.yaw + f.yv * dt, -0.25, 0.25); const k = 1 - exp(-dt * 7);
        f.open = live ? s.open : f.open * exp(-dt * 26); f.wide = live ? s.wide : f.wide * exp(-dt * 12); if (f.mood === 'laugh' && live) f.wide = max(f.wide, 0.25); f.brow += (brow - f.brow) * (1 - exp(-dt * 11)); f.lid += (lid - f.lid) * k; f.lean += (lean - f.lean) * k * 0.6; f.twist += (tw - f.twist) * k * 0.5; f.smile = smile;
        if (!talks && !f.of && (f.still += dt) > 0.8 && f.open < 0.02 && abs(f.nod) < 0.01) { all.delete(o); if (o.you) { const H = hero(); if (H) H.face = null; } else o.bol = null; continue; }
        if (o.you) { const H = hero(); if (H) { const c = H.face ??= {}; c.open = f.open; c.wide = f.wide; c.brow = f.brow; c.lid = f.lid; c.smile = smile === 1 ? 0.45 : smile === 2 ? 1 : smile === 3 ? -0.5 : 0; c.nod = f.nod; c.yaw = f.yaw; c.twist = f.twist; c.lean = f.lean; c.stress = s && live ? s.open : 0; } }
        else { const b = o.bol ??= {}; b.n = pack(f); b.nod = f.nod; b.yaw = f.yaw; b.twist = f.twist; b.lean = f.lean; b.open = f.open; }
      }
    },
    clear() { for (const [o] of all) if (!o.you) o.bol = null; const H = hero(); if (H) H.face = null; all.clear(); },
  }; return api;
}
