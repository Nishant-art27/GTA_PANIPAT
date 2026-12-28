// The voices of the street: the speech of the browser, only with voices that are on this computer (localService), never with one that sends the text away. One mouth at a time, quieter with distance.
// No Hindi voice here = no sound at all, only the bubbles. HORN in a text: the voice stops, a truck horn covers the word, the voice goes on.
import { HORN } from './talk_pick.js';
const MALE = /aman|rishi|hemant|madhur|ravi|prabhat|kunal|male(?!.*female)/i, FEMALE = /lekha|tara|kalpana|swara|neerja|heera|isha|female/i, READS = /^(aman|tara)\b/i; // Aman and Tara are Indian English voices of the Mac that read Devanagari as well (measured: they need as long for a Hindi sentence as Lekha)
/** who speaks -> [voice of a man?, pitch, speed]: man, driver, auto driver, seller, lorry driver, policeman, elder, woman, old woman, child. Without a man's voice the woman's voice is lowered (measured: from 223 to 195 Hz at most, it stays a woman's) */
/* speed: a speech recogniser understood 93 % of the letters at the natural speed of the voice and 66 % at the 1.12 to 1.27 used before (tools/audio, 28 Dec), so nobody is hurried any more; pitch stays near what the voice can do well */
const SOUND = { m: [1, 0.94, 0.96], d: [1, 0.90, 0.98], a: [1, 1.0, 0.98], s: [1, 0.98, 0.96], t: [1, 0.82, 0.94], p: [1, 0.86, 0.94], e: [1, 0.84, 0.88], w: [0, 1.02, 0.96], g: [0, 0.90, 0.88], c: [0, 1.32, 0.96], /* RJ Babli on the radio (city/radio.js) */ r: [0, 1.06, 1.0] };
export function createVoice(ctx) {
  const S = globalThis.speechSynthesis, U = globalThis.SpeechSynthesisUtterance; let men = [], women = [], read = false, now = null, t = 0;
  function voices() {
    const all = S?.getVoices?.() ?? []; if (!all.length) return; read = true; const L = all.filter(v => v.localService === true && (/^hi([-_]|$)/i.test(v.lang) || /[-_]IN$/i.test(v.lang) && READS.test(v.name))); men = L.filter(v => MALE.test(v.name) && !FEMALE.test(v.name)); women = L.filter(v => !men.includes(v)); women.sort((a, b) => /^hi/i.test(b.lang) - /^hi/i.test(a.lang));
  }
  const api = {
    /** the switch in the settings */ on: true,
    /** is there a voice on this computer that can read Hindi? */ get able() { if (!read) voices(); return men.length + women.length > 0; }, get names() { return [...men, ...women].map(v => v.name); },
    /** the one who speaks now, or null */ get who() { return now?.who ?? null; }, get busy() { return !!now; }, spoken: 0,
    start() { voices(); S?.addEventListener?.('voiceschanged', voices); },
    /** d = Devanagari, o: {who (anything, to recognise him), kind, seed, dist, mood, rank, x, y, z, end()} -> true when it is spoken. A louder matter (rank) interrupts a quieter one */
    say(d, o) {
      if (!api.on || !S || ctx.settings.mute || document.hidden || !api.able) return false; const loud = Math.min(1, Math.max(0, 1.5 - o.dist / 24)) * (ctx.settings.volume ?? 0.8); if (loud < 0.06) return false; if (now) { if ((o.rank ?? 1) <= now.rank && now.who !== o.who) return false; api.stop(); }
      const [man, pitch, rate] = SOUND[o.kind] ?? SOUND.m, own = man ? men : women, v = own.length ? own[Math.floor((o.seed ?? 0) * 97.7) % own.length] : (men.length ? men : women)[0], low = man && !men.length ? 0.72 : 1, wob = 0.95 + 0.1 * ((o.seed ?? 0.5) * 13.7 % 1), hot = 1, me = now = { who: o.who, rank: o.rank ?? 1, parts: d.split(HORN), k: 0, end: o.end, go: o.go, word: o.word, till: t + 3 + d.length * 0.12 };
      const next = () => {
        if (now !== me) return; const k = me.k++; if (k >= me.parts.length) { now = null; me.end?.(); return; } if (k > 0) ctx.events.emit('sfx', { name: 'horn_truck', x: o.x, y: o.y ?? 1.5, z: o.z, gain: 0.8 }); const text = me.parts[k].replace(/^[\s!?,।.]+$/, '').trim(); if (!text) { setTimeout(next, k > 0 ? 520 : 0); return; }
        const u = new U(text); u.voice = v; u.lang = v.lang; u.pitch = Math.min(2, Math.max(0.1, pitch * low * wob * (o.mood === 'scared' ? 1.2 : hot))); u.rate = rate; u.volume = loud; u.onend = u.onerror = () => next(); me.u = u; const from = d.indexOf(text, me.from ?? 0); me.from = from + text.length; u.onstart = () => { if (now === me) me.go?.(); }; u.onboundary = e => { if (now === me && e.name !== 'sentence' && from >= 0) me.word?.(from + e.charIndex); }; /* the lips follow the words it really says: city/bol.js */ setTimeout(() => { if (now === me) S.speak(u); }, k > 0 ? 480 : 0); // the object is kept in me.u: Chrome forgets the end of a sentence whose object is gone
      };
      api.spoken++; next(); return true;
    },
    /** stop(who): only when he is the one who speaks */
    stop(who) { if (!now || who !== undefined && now.who !== who) return; now = null; S?.cancel(); },
    update(dt) { t += dt; if (now && (t > now.till || document.hidden || ctx.settings.mute || !api.on)) api.stop(); }, // a sentence whose end never came
  };
  return api;
}
