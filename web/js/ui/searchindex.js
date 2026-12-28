// Fast forgiving search over names. Pure code. People type "vikaas nagar", "wikas ngr", "modeltown", "मॉडल टाउन" or just "petrol", and mean the same places.
// Every word of every name is stored once; a query word is compared with those (~9,000) words, then the hits are added up per place.
const CONS = 'कkखkhगgघghङnचchछchhजjझjhञnटtठthडdढdhणnतtथthदdधdhनnपpफphबbभbhमmयyरrलlवvशshषshसsहhळlक़qख़khग़gज़zड़rढ़rhफ़f', VOW = 'अaआaaइiईeeउuऊooऋriएeऐaiओoऔauऑoऍe', SIGN = 'ाaaिiीeeुuूooृriेeैaiोoौauॉoॅeंnँnः';
const table = s => { const m = new Map(), a = [...s.normalize('NFC')]; let k = ''; for (let i = 0; i < a.length; i++) { if (/[\u0900-\u097f]/.test(a[i])) { k = a[i]; if (a[i + 1] === '\u093c') k += a[++i]; m.set(k, ''); } else m.set(k, m.get(k) + a[i]); } return m; }, C = table(CONS), V = table(VOW), S = table(SIGN);
/** Devanagari -> plain Latin the way people type it: विकास नगर -> vikaas nagar */
export function latin(s) {
  if (!/[\u0900-\u097f]/.test(s)) return s; const a = [...s.normalize('NFC')]; let out = '';
  for (let i = 0; i < a.length; i++) { let c = a[i]; if (a[i + 1] === '\u093c') { if (C.has(c + '\u093c')) c += '\u093c'; i++; } if (C.has(c)) { out += C.get(c); const n = a[i + 1]; if (n === '\u094d') { i++; continue; } if (!S.has(n) || /[ंँः]/.test(n)) { if (n && /[\u0900-\u0963]/.test(n)) out += 'a'; } } else if (V.has(c)) out += V.get(c); else if (S.has(c)) out += S.get(c); else if (c >= '०' && c <= '९') out += c.charCodeAt(0) - 0x966; else if (/[।॥]/.test(c)) out += ' '; else if (!/[\u0900-\u097f]/.test(c)) out += c; }
  return out;
}
/** lower case a-z 0-9 and single spaces */
export const plain = s => latin(String(s || '').normalize('NFKC')).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’‘`]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const RULES = [[/tion/g, 'san'], [/ph/g, 'f'], [/ow(?=[^aeiou]|$)/g, 'o'], [/w/g, 'v'], [/q|ck/g, 'k'], [/c(?=[eiy])/g, 's'], [/c(?!h)/g, 'k'], [/x/g, 'ks'], [/z/g, 'j'], [/([scktdpbgjr])h+/g, '$1'], [/aa+/g, 'a'], [/ee+|ii+|ie|ea/g, 'i'], [/oo+|uu+|ou/g, 'u'], [/au/g, 'o'], [/a[iy]|e[iy]/g, 'e'], [/y$/g, 'i'], [/(.)\1+/g, '$1']];
/** One word by its sound */
export const fold = w => { if (/^\d/.test(w)) return w; for (const [a, b] of RULES) w = w.replace(a, b); return w; };
/** Edit distance with swaps, stops above lim */
function edits(a, b, lim) {
  const n = a.length, m = b.length; if (Math.abs(n - m) > lim) return 9; let p2 = null, p = new Uint8Array(m + 1).map((_, i) => i);
  for (let i = 1; i <= n; i++) { const c = new Uint8Array(m + 1); c[0] = i; let low = i; for (let j = 1; j <= m; j++) { let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); c[j] = v; if (v < low) low = v; } if (low > lim) return 9; p2 = p; p = c; }
  return p[m];
}
const IDLE = new Set(['near', 'paas', 'pass', 'ke', 'ka', 'ki', 'the', 'in', 'me', 'mein', 'wala', 'wali', 'and', 'of', 'shop', 'dukaan', 'dukan', 'panipat']);

export class Index {
  /** items: {name, words (category words), area, x, z, rank 0..12, ...} */
  constructor(items, later = false) { // later: add(it, i) is called from outside, in small bites
    this.items = items; const ids = new Map(); this.w = []; this.f = []; this.post = []; const n = items.length; this.count = new Uint8Array(n);
    const put = (w, code) => { let k = ids.get(w); if (k === undefined) { ids.set(w, k = this.w.length); this.w.push(w); this.f.push(fold(w)); this.post.push([]); } const l = this.post[k]; if (l[l.length - 1] !== code) l.push(code); };
    this.add = (it, i) => { const a = plain(it.name).split(' ').filter(Boolean); this.count[i] = Math.min(250, a.length); a.forEach((w, j) => { put(w, i * 8 + (j ? 1 : 0)); if (j && w.length > 1 && a[j - 1].length > 1) put(a[j - 1] + w, i * 8 + 2); }); if (a.length > 2) { const short = a.map(w => w[0]).join(''); if (short.length <= 5) put(short, i * 8 + 4); } for (const w of new Set(plain(it.words).split(' '))) if (w) put(w, i * 8 + 3); for (const w of new Set(plain(it.area).split(' '))) if (w && !a.includes(w)) put(w, i * 8 + 5); }; if (!later) items.forEach(this.add);
    this.best = new Float32Array(n); this.sum = new Float32Array(n); this.hits = new Uint8Array(n); this.first = new Uint8Array(n);
  }
  static WEIGHT = [1, 0.96, 0.9, 0.66, 0.7, 0.5]; // first word of the name, other word, two words joined, category, initials, colony it is in
  /** -> [{item, score, d}] best first. at = {x, z} of the rider */
  find(q, at, max = 40) {
    let words = plain(q).split(' ').filter(Boolean); const real = words.filter(w => !IDLE.has(w)); if (real.length) words = real; if (!words.length) return []; words = words.slice(0, 6); const { items, w, f, post, best, sum, hits, first } = this, W = Index.WEIGHT; sum.fill(0); hits.fill(0); first.fill(0);
    for (let qi = 0; qi < words.length; qi++) {
      const a = words[qi], b = fold(a), last = qi === words.length - 1, lim = b.length >= 7 ? 2 : b.length >= 4 ? 1 : 0, bare = a.length > 2 && !/[aeiou0-9]/.test(a); best.fill(0); // bare: "ngr", "chwk"
      for (let k = 0; k < w.length; k++) {
        const t = w[k], u = f[k]; let m = 0; if (t === a) m = 1; else if (t.startsWith(a)) m = 0.93 - 0.12 * (1 - a.length / t.length); else if (u === b) m = 0.92; else if (b.length > 1 && u.startsWith(b)) m = 0.84 - 0.12 * (1 - b.length / u.length); else if (a.length > 2 && t.includes(a)) m = 0.56; else if (bare && t.replace(/[aeiou]/g, '') === a) m = 0.78;
        else if (lim && u[0] === b[0]) { let d = edits(b, u, lim); if (d > lim && last && u.length > b.length) d = edits(b, u.slice(0, b.length), lim) + 0.4; if (d <= lim + 0.4) m = 0.8 - 0.13 * d; }
        if (!m) continue; for (const code of post[k]) { const i = code >> 3, c = code & 7; if (c > 2 && m < 0.7 && c !== 5) continue; const v = m * W[c]; if (v > best[i]) best[i] = v; if (!qi && c === 0 && m > 0.7) first[i] = 1; }
      }
      for (let i = 0; i < best.length; i++) if (best[i]) { sum[i] += best[i]; hits[i]++; }
    }
    const need = words.length > 2 ? words.length - 1 : words.length, out = [];
    for (let i = 0; i < items.length; i++) { if (hits[i] < need) continue; const it = items[i], d = Math.hypot(it.x - at.x, it.z - at.z); out.push({ item: it, d, score: 10 * sum[i] / words.length + (first[i] ? 1.1 : 0) + 1.7 * Math.min(1, hits[i] / (this.count[i] || 1)) + (it.rank || 0) * 0.16 - 0.55 * Math.log2(1 + d / 400) }); }
    out.sort((p, r) => r.score - p.score); const seen = new Map(), res = []; for (const r of out) { const k = plain(r.item.name), l = seen.get(k); if (l?.some(o => Math.hypot(o.x - r.item.x, o.z - r.item.z) < 70)) continue; if (l) l.push(r.item); else seen.set(k, [r.item]); res.push(r); if (res.length >= max) break; } return res;
  }
}
/** Parts of the name that were typed: [[text, hit]..] */
export function marked(name, q) {
  const low = name.toLowerCase(), on = new Uint8Array(name.length); if (low.length !== name.length) return [[name, false]]; for (const w of String(q).toLowerCase().split(/\s+/)) { if (!w) continue; let i = -1; while ((i = low.indexOf(w, i + 1)) >= 0) if (!i || !/[\p{L}\p{N}]/u.test(low[i - 1])) { on.fill(1, i, i + w.length); break; } }
  const out = []; let s = 0; for (let i = 1; i <= name.length; i++) if (i === name.length || on[i] !== on[s]) { out.push([name.slice(s, i), !!on[s]]); s = i; } return out;
}
