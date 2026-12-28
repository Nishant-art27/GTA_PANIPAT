// Which line is said: chosen from talk_lines.js with a memory, so that nobody sounds like a tape. Pure code without the page, tested by data/work/team/talk/test_lines.mjs.
//   new Picker(data)   line(['near.e', 'near.m'], {veh, place, ..}) -> {r, d, key} | null      scene(['chat.mm']) -> {turns: [{r, d}, ..], key} | null
// r = Roman for the bubble, d = Devanagari for the voice. HORN in a text = a truck horn covers this word.
export const HORN = '\u0001', AGAIN = 10; // no line comes back within ten lines of its kind
/** seven natures: whoever has one keeps it (talk.js). Places and hours: a list with one of these at its end is said only there or then */
export const NATURES = ['desi', 'mazaakiya', 'garam', 'shareef', 'jawan', 'purana', 'driver'], PLACES = ['bazaar', 'mandi', 'station', 'school', 'dhaba', 'highway', 'gali'], HOURS = ['subah', 'shaam', 'raat'];
const SPEAKER = /\.(m|e|w|c|p|s|d|t|a|b|angry|laugh|scared|desi|mazaakiya|garam|shareef|jawan|purana|driver|bazaar|mandi|station|school|dhaba|highway|gali|subah|shaam|raat)$/, PART = /\{([a-z0-9]+)\}/g, OWN = new Set(['gaali', 'gaalin', 'kadak', 'bhai', 'ji', 'veh', 'horn']); // parts that need nothing from outside
/** lines that are only true under some skies or at some hours; their words say so. k = {h, rain, fog, cloud} */
const WHEN = [[/\bdhoop (khatam|chali)/i, k => k.h > 14.5 && k.h < 20 && k.rain < 0.05], [/\bdhoop\b/i, k => k.h > 7.2 && k.h < 17.8 && k.rain < 0.05 && k.fog < 0.35 && k.cloud < 0.75], [/\bmausam badhiya/i, k => k.rain < 0.05 && k.fog < 0.35], [/\bbaarish aavegi/i, k => k.rain < 0.05], [/\bfog hai\b/i, k => k.fog > 0.12 || k.h < 10 || k.h > 21], [/\bshaam tak\b/i, k => k.h > 4 && k.h < 17.5], [/\bsubah te\b/i, k => k.h > 9], [/\bdopahar te\b/i, k => k.h > 14]];
const whenOf = s => WHEN.find(([re]) => re.test(s))?.[1] ?? null;
export const kindOf = key => { let k = key, q; while ((q = k.replace(SPEAKER, '')) !== k) k = q; return k; };
const cap = s => s.replace(/^(\s*)([a-z])/, (_, a, b) => a + b.toUpperCase()), after = s => s.replace(/([.!?]\s+)([a-z])/g, (_, a, b) => a + b.toUpperCase());
export class Picker {
  /** data = the module talk_lines.js, rnd = 0..1 */
  constructor(data, rnd = Math.random) { this.data = data; this.rnd = rnd; this.mode = 'full'; this.info = new Map(); this.last = new Map(); this.was = new Map(); this.n = 0; /** () -> what the sky does now, or null: every line may be said */ this.sky = null; /** entry -> 'Roman|Devanagari' as it was recorded (talk_rec.js), or null: the exchangeable words are then those of the recording */ this.recorded = null; }
  has(key) { return !!this.data.L[key]; }
  /** what a list needs: how often each line was used, whether it is rough, which parts have to come from outside */
  #look(key, list) { let I = this.info.get(key); if (!I) { I = { uses: new Uint16Array(list.length), at: new Float64Array(list.length).fill(-1e9), rough: [], needs: [], when: [] }; for (const e of list) { const s = Array.isArray(e) ? e.join(' ') : e, need = []; let n = 0; for (const m of s.matchAll(PART)) if (!OWN.has(m[1]) && !need.includes(m[1])) need.push(m[1]); if (/\[|\{horn\}/.test(s)) n = 1; I.rough.push(n); I.needs.push(need); I.when.push(whenOf(s)); } this.info.set(key, I); } return I; }
  #choose(book, keys, vars, fresh = false, fits = null) {
    if (!keys?.length) return null; const sky = this.sky?.(), kind = kindOf(keys[0]); let last = this.last.get(kind); if (!last) this.last.set(kind, last = []); let oldest = null, oa = Infinity;
    for (const key of keys) {
      const list = book[key]; if (!list) continue; const I = this.#look(key, list); let least = 1e9, n = 0, got = -1;
      for (let i = 0; i < list.length; i++) { if (this.mode === 'clean' && I.rough[i] || I.needs[i].some(q => !vars[q]) || sky && I.when[i] && !I.when[i](sky)) continue; if (I.at[i] < oa && (!fits || fits(list[i]))) { oa = I.at[i]; oldest = [key, i]; } if (last.includes(key + i) || i === I.newest && list.length > 1 || fits && !fits(list[i])) continue; if (I.uses[i] < least) { least = I.uses[i]; n = 0; } if (I.uses[i] === least && this.rnd() * ++n < 1) got = i; } // among those used least, each with the same chance
      if (got >= 0) return this.#take(kind, last, key, got, I);
    }
    if (fresh) return null; return oldest && this.#take(kind, last, oldest[0], oldest[1], this.info.get(oldest[0])); // a short list: the one that was heard longest ago
  }
  #take(kind, last, key, i, I) { I.uses[i]++; I.newest = i; I.at[i] = this.n++; last.push(key + i); if (last.length > AGAIN) last.shift(); return [key, i]; }
  /** one of a part, never the same twice in a row */
  #part(name, vars) {
    if (vars[name]) return vars[name]; const P = this.data.PARTS, key = name === 'gaali' || name === 'gaalin' || name === 'kadak' ? `${name}.${this.mode === 'clean' ? 'clean' : 'rough'}` : name === 'ji' ? 'ji.' + (vars.sex ?? 'm') : name === 'veh' ? 'veh.bike' : name, L = P[key]; if (!L) return ' | '; let v = L[Math.floor(this.rnd() * L.length)]; if (L.length > 1 && v === this.was.get(name)) v = L[(L.indexOf(v) + 1 + Math.floor(this.rnd() * (L.length - 1))) % L.length]; this.was.set(name, v); return v;
  }
  /** 'Roman|Devanagari' with {parts} and [rough words] -> what is shown and what is spoken */
  fill(entry, vars = {}) {
    const clear = this.mode === 'full' || !/\[|\{(gaali|gaalin|kadak|horn)\}/.test(entry), rec = clear ? this.recorded?.(entry) : null; if (rec) { const n = rec.indexOf('|'); return { r: after(cap(rec.slice(0, n))), d: rec.slice(n + 1), raw: entry }; }
    const cut = entry.indexOf('|'), got = {}, put = k => (_, name) => { if (name === 'horn') return HORN; const v = got[name] ??= this.#part(name, vars).split('|'); return v[k] ?? v[0]; }; let r = entry.slice(0, cut).replace(PART, put(0)), d = entry.slice(cut + 1).replace(PART, put(1));
    if (this.mode === 'beep') { r = r.replace(/\[[^\]]*\]/g, HORN); d = d.replace(/\[[^\]]*\]/g, HORN); } else { r = r.replace(/[[\]]/g, ''); d = d.replace(/[[\]]/g, ''); } return { r: after(cap(r)), d, raw: clear ? entry : undefined }; // raw: what the recorded voice is looked up by
  }
  /** keys: lists in the order they fit, the next one is asked when the first has nothing new */
  /** fresh: rather nothing than something that was said a moment ago */
  line(keys, vars = {}, fresh = false, fits = null) { const c = this.#choose(this.data.L, typeof keys === 'string' ? [keys] : keys, vars, fresh, fits); if (!c) return null; const o = this.fill(this.data.L[c[0]][c[1]], vars); o.key = c[0]; o.i = c[1]; return o; }
  /** first a scene of which every word was recorded (this.spoken, talk.js) */
  scene(keys, vars = {}) { const l = typeof keys === 'string' ? [keys] : keys, f = this.spoken, c = f && (this.#choose(this.data.D, l, vars, true, f) || this.#choose(this.data.D, l, vars, false, f)) || this.#choose(this.data.D, l, vars); return c && { key: c[0], i: c[1], turns: this.data.D[c[0]][c[1]].map(t => this.fill(t, vars)) }; }
}
