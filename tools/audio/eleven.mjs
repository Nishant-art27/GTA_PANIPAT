// Small client for ElevenLabs, only for BUILDING the game (the game never calls it). Key: tools/audio/key.sh run node ...   Only dialogue text and sound descriptions go out.
// Everything is kept in data/work/team/awaaz/cache/<hash of text, voice, model, settings>.mp3: nothing is paid twice. ledger.jsonl = one line per paid call (credits from the answer, else estimated).
//   const E = client({ limit: 8000, dry: false });  await E.speech({ text, voice, settings, seed })  await E.sound({ text, seconds, loop, influence })  -> { file, cost, cached } or { error }
// limit: credits this run may spend at most, estimated before every call, never crossed. dry: only counts. E.left() = credits left of the account or null (the key needs the permission user_read for that)
// Prices, 28 Dec 2026: speech 1 credit a character (eleven_v4), sounds 200 each, or 40 a second when the length is given. The header character-cost of the 31 calls of the sample said less, about 0.5 a character and 12.2 a second: that is what is estimated and noted here; what the account really loses can only be seen there.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/work/team/awaaz'), CACHE = HOME + '/cache', LEDGER = HOME + '/ledger.jsonl', API = 'https://api.elevenlabs.io', sleep = ms => new Promise(r => setTimeout(r, ms));
export const SPEECH = 'eleven_v4', SOUND = 'eleven_text_to_sound_v3', FORMAT = 'mp3_44100_128';
export const spentEver = () => fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).reduce((a, l) => a + JSON.parse(l).cost, 0) : 0;
export function client({ limit = 1000, dry = false, lanes = 3 } = {}) {
  const key = process.env.ELEVENLABS_API_KEY; if (!key && !dry) throw new Error('no key: tools/audio/key.sh run node ...'); fs.mkdirSync(CACHE, { recursive: true });
  const S = { spent: 0, held: 0, calls: 0, cached: 0, failed: 0, stop: '' }, flying = new Map(); let busy = 0; const wait = [];
  const lane = async f => { while (busy >= lanes) await new Promise(r => wait.push(r)); busy++; try { return await f(); } finally { busy--; wait.shift()?.(); } };
  async function get(kind, body, url, est) {
    const hash = crypto.createHash('sha256').update(JSON.stringify([kind, url, body])).digest('hex').slice(0, 24), file = `${CACHE}/${hash}.mp3`;
    if (fs.existsSync(file)) { S.cached++; return { file, hash, cost: 0, cached: true }; }
    if (flying.has(hash)) return flying.get(hash);
    const job = lane(async () => {
      if (S.stop) return { error: S.stop, hash }; if (S.spent + S.held + est > limit) { S.failed++; return { error: `limit of ${limit} credits for this run`, hash }; }
      if (dry) { S.spent += est; S.calls++; return { hash, cost: est, dry: true }; }
      S.held += est; try {
        for (let n = 0; ; n++) {
          let r; try { r = await fetch(API + url, { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) }); } catch (e) { S.failed++; return { error: 'net: ' + e.message, hash }; } // not repeated: it may have been paid
          if (r.ok) { const data = Buffer.from(await r.arrayBuffer()); if (data.length < 500) { S.failed++; return { error: 'empty answer', hash }; } const h = Number(r.headers.get('character-cost')), cost = h > 0 ? h : est; fs.writeFileSync(file + '.tmp', data); fs.renameSync(file + '.tmp', file); fs.appendFileSync(LEDGER, JSON.stringify({ t: new Date().toISOString(), kind, hash, cost, told: h > 0, voice: url.split('/')[3]?.split('?')[0], text: body.text }) + '\n'); S.spent += cost; S.calls++; return { file, hash, cost }; }
          const why = (await r.text()).slice(0, 400); if ((r.status === 429 || r.status >= 500 || r.status === 409 && /already_running/.test(why)) /* 409: a voice is used for the first time by several calls at once */ && !/quota/i.test(why) && n < 4) { await sleep(1500 * 2 ** n); continue; }
          S.failed++; if (r.status === 401 || /quota_exceeded|missing_permissions/.test(why)) S.stop = `${r.status} ${why}`; return { error: `${r.status} ${why}`, hash };
        }
      } finally { S.held -= est; }
    }); flying.set(hash, job); try { return await job; } finally { flying.delete(hash); }
  }
  return { S,
    speech: ({ text, voice, settings = {}, seed = 1526, model = SPEECH, lang = 'hi' }) => get('speech', { text, model_id: model, language_code: lang, voice_settings: settings, seed }, `/v1/text-to-speech/${voice}?output_format=${FORMAT}`, Math.ceil([...text].length * 0.55)),
    sound: ({ text, seconds = null, loop = false, influence = 0.4 }) => get('sound', { text, model_id: SOUND, duration_seconds: seconds, loop, prompt_influence: influence }, `/v1/sound-generation?output_format=${FORMAT}`, seconds ? Math.ceil(seconds * 13) : 200),
    async left() { if (!key) return null; const r = await fetch(API + '/v1/user/subscription', { headers: { 'xi-api-key': key } }).catch(() => null); if (!r?.ok) return null; const s = await r.json(); return s.character_limit - s.character_count; } };
}
