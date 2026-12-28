// Recorded sounds (assets/sound, made with ElevenLabs while building, tools/audio/make_sounds.mjs; the game itself needs no key and no internet). Loaded when they are first wanted; until then, and when a file is missing, the sounds made in code are heard as before.
//   get(name, ac) -> AudioBuffer (one of several by chance) or null and it is being loaded     has(name)     want([names], ac) -> promise     loud(buffer) = its loudest third of a second (rms)
const box = { index: null, asked: null, bufs: new Map(), busy: new Map() }, DIR = 'assets/sound/', { min, max, sqrt, floor, random } = Math;
box.asked = fetch(DIR + 'index.json').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => box.index = j);
/** a loop without a seam: the encoder leaves a little silence at both ends, so they are cut off and the end fades into the beginning */
function seamless(b, ac) { const sr = b.sampleRate, d = b.getChannelData(0), c = floor(0.06 * sr), x = floor(0.22 * sr), n = d.length - 2 * c - x; if (n < sr) return b; const o = ac.createBuffer(1, n, sr), q = o.getChannelData(0); for (let i = 0; i < n; i++) q[i] = d[c + i]; for (let i = 0; i < x; i++) { const t = i / x; q[i] = d[c + i] * sqrt(t) + d[c + n + i] * sqrt(1 - t); } return o; }
export function loud(b) { if (!b) return 0; const d = b.getChannelData(0), W = min(d.length, floor(b.sampleRate / 3)); let s = 0, best = 0; for (let i = 0; i < d.length; i++) { s += d[i] * d[i]; if (i >= W) s -= d[i - W] ** 2; if (i >= W - 1 && s > best) best = s; } return sqrt(max(0, best) / (W || 1)); }
/** as loud as the one it takes the place of, never over 0.95 */
export function match(b, old) { const k = loud(old) / (loud(b) || 1), d = b.getChannelData(0); let p = 0; for (const v of d) p = max(p, v < 0 ? -v : v); const g = min(k, 0.95 / (p || 1)); for (let i = 0; i < d.length; i++) d[i] *= g; return b; }
async function load(name, ac) { if (!box.index) await box.asked; const o = box.index[name]; if (!o) { box.bufs.set(name, []); return []; } const L = (await Promise.all(o.f.map(f => fetch(DIR + f).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(f))).then(a => ac.decodeAudioData(a)).then(b => o.loop ? seamless(b, ac) : b).catch(e => { console.info('sound:', e.message); return null; })))).filter(Boolean); box.bufs.set(name, L); return L; }
/** all of one name that are loaded */
export const all = name => box.bufs.get(name) ?? [];
export const has = name => !!box.index?.[name];
export function want(names, ac) { return Promise.all(names.map(n => box.bufs.get(n) ?? box.busy.get(n) ?? (box.busy.set(n, load(n, ac).finally(() => box.busy.delete(n))), box.busy.get(n)))); }
export function get(name, ac) { const L = box.bufs.get(name); if (L) return L.length ? L[floor(random() * L.length)] : null; if (has(name) && ac) want([name], ac); return null; }
