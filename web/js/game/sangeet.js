// The music of the game. Every place that matters has its own tune (sangeet_places.js), and so has every situation: chase and race, a challan or a quarrel, the road, money that was earned; elsewhere a piece by the hour, at once when he stands still, otherwise with pauses in which one hears the city.
// All pieces are our own, composed as numbers and worked out by tools/audio/music (bake.mjs) into assets/music/*.m4a; most of them go round without a seam. Nothing starts or ends hard: it comes in, crosses over and goes; whoever comes back within three minutes hears the tune go on where he left it.
// It steps back while somebody speaks, goes away for the radio, a wedding or another vehicle with loud music, and is silent in the film. The main menu has the theme (intro.js asks for it with load('balli')), the pause menu the same one from far away.
//   ctx.modules.tune { load(name) -> Promise<AudioBuffer with .from .to .start in seconds>, play('shabash') = once, scene(name | null) = a story wants this piece until it says null, stop(secs), pause(on), level = 0 | 0.5 | 1 (settings), lines(kit) = row for the settings, busy, S (for tests) }
import { sfx } from '../ui/sfx.js';
import { createPlaces } from './sangeet_places.js';
const { min, max, abs, hypot, random } = Math, KEY = 'panipat-tune', LEVEL = { full: 1, soft: 0.5, off: 0 };
/** how loud before the mixer: on foot, beside an engine, fast (measured, data/work/team/main/tests/tune_*.js) */
const FOOT = 0.78, RIDE = 1.0, FAST = 1.18, TALK = 0.09; /* TALK: while somebody speaks */
const ROUNDS = 3, HOURS = h => h >= 4.5 && h < 9.5 ? ['savera', 'sheher'] : h < 16.5 && h >= 9.5 ? ['sheher', 'savera'] : h >= 16.5 && h < 20.5 ? ['shaam', 'sheher'] : ['raat', 'shaam'];
/** money that was earned or won, not lent, returned or taken from the bank */ const EARNED = /^(Khana|Maal|Shaadi|Dadi|Bhoola|Bhaagi|Sawari|Mithai|Doodh|Ration|Dawai|Race|Sadak|Cricket|Taash|Shart|Madad|Darshan|Poora|Public|Ghar ka)/;
export async function create(ctx) {
  const M = ctx.modules, P = ctx.player, A = M.audio; if (!A) return {}; let pref = 'full'; try { const v = localStorage.getItem(KEY); if (v in LEVEL) pref = v; } catch { /* private window */ }
  const index = await fetch('assets/music/index.json').then(r => r.json()).catch(() => ({})), Z = createPlaces(ctx), made = new Map(), asked = new Map(), left = new Map(); // left: where a piece was when it went
  let G = null, cur = null, rest = 5, last = '', step = 0, road = 0, still = 0, far = null, won = 0, cheered = -9, story = null, here = null, cand = null, since = 0, away = 0, tired = '', clock = 0;
  const ac = () => A.ac?.state === 'running' && A.sound?.scoop ? A.ac : null, level = () => LEVEL[pref];
  /** into the mixer behind the part that steps back for voices as a whole: there the music would jump with every sentence. It makes room by itself, slower; the cut where the words are (scoop), volume and mute are the common ones */
  function graph(c) { if (!G) { G = c.createGain(); G.gain.value = 0; G.connect(A.sound.scoop); } return G; }
  /** a piece, decoded at a low rate (a third of the memory). The last three stay, and the theme */
  function load(name) {
    const b = made.get(name); if (b) { made.delete(name); made.set(name, b); return Promise.resolve(b); } if (asked.has(name)) return asked.get(name); if (!index[name]) return Promise.resolve(null); const [len, start, round] = index[name];
    const p = fetch(`assets/music/${name}.m4a`).then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.arrayBuffer(); }).then(x => new OfflineAudioContext(2, 1, name === 'balli' ? 32000 : 24000).decodeAudioData(x)).then(b => { b.round = !!round; b.from = round ? 1 : 0; b.to = b.from + len; b.start0 = start; made.set(name, b); for (const k of made.keys()) { if (made.size <= 5) break; if (k !== name && k !== cur?.name && k !== 'shabash' && k !== 'balli') made.delete(k); } return b; }).catch(e => { console.info('music:', e.message); return null; }).finally(() => asked.delete(name)); asked.set(name, p); return p;
  }
  const pause = () => 14 + 18 * random();
  /** o: why (place, free, scene, once), fade in and out in seconds, rounds */
  function start(name, { why = 'free', fade = 1.2, out = 2.5, rounds = 1 } = {}) {
    const c = ac(), b = made.get(name); if (!c || !b) { if (c) load(name); return false; } stop(out); const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime, w = left.get(name), len = b.to - b.from, back = b.round && w && clock - w.t < 180 && why !== 'once' ? w.at : 0; s.buffer = b; s.loop = b.round; s.loopStart = b.from; s.loopEnd = b.to; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + max(0.02, fade)); s.connect(g).connect(graph(c)); s.start(t, b.from + back);
    const me = cur = { name, why, s, g, b, len, back, t0: t, till: b.round ? t + len * rounds - back : t + len }; s.onended = () => { g.disconnect(); if (cur === me) { cur = null; rest = why === 'once' ? 1.2 : pause(); } }; if (why !== 'once') last = name; return true;
  }
  function stop(secs = 2.5) { if (!cur) return; const { s, g, name, b, back, len, t0 } = cur, t = A.ac.currentTime; if (b.round) left.set(name, { at: (back + t - t0) % len, t: clock }); cur = null; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, secs / 3); try { s.stop(t + secs * 1.6); } catch { /* over */ } }
  /** what fits where nothing special is: on the road its tune, unless it was just there */
  function fits() { const L = HOURS(ctx.clock?.h ?? 12), free = L.filter(n => n !== last && n !== tired); if (road > 6 && last !== 'safar') return 'safar'; return !free.length ? L[0] : free[0] === L[0] || random() < 0.5 ? free[0] : free[free.length - 1]; }
  const hunted = () => M.police?.state === 'chase' || (M.wanted?.stars ?? 0) > 0 || /^(count|race)$/.test(M.race?.state ?? ''), tense = () => /^(stop|talk)$/.test(M.police?.state ?? '') || !!M.jhagda?.on || !!M.gang?.yard && !!M.gang.there && !M.gang.fighting, war = () => !!M.ladai?.on, /** all four sit in the car with him */ swag = () => riding4() && !M.radio?.on, riding4 = () => (M.gang?.men?.length ?? 0) > 3 && P.mode !== 'walk' && M.gang.men.every(f => f.V), film = () => ctx.cinema || M.intro?.sounds;
  /** 1 = nothing else plays; other vehicles with music and the wedding are louder than this */
  function room() { let k = M.sound?.mix?.loops?.has('baraat') ? 0 : 1; for (const o of M.radio?.S?.near ?? []) k = min(k, 0.15 + 0.85 * min(1, max(0, hypot(o.v.x - P.pos.x, o.v.z - P.pos.z) - 12) / 30)); return k; }
  const cheer = () => { const t = performance.now() / 1000; if (t - cheered < 8) return; cheered = t; won = 1; load('shabash'); }; ctx.events.on('money', e => { if (e?.change >= 15 && EARNED.test(e.why ?? '')) cheer(); }); ctx.events.on('race', e => { if (e?.what === 'won') cheer(); });
  /** the place he is in: [key, tune, loudness] or null. On foot a large one counts after a moment, a small one when he stops; in a vehicle he has to stop at either */
  const soon = () => { if (!film()) rest = min(rest, 1); }; function look(d, foot, v) {
    const I = M.inside?.now; if (I) { const r = Z.room(I), key = 'room ' + I.kind + I.name; if (here?.key !== key) { here = { key, tune: r?.[0] ?? '', loud: r?.[1] ?? 0, room: true }; soon(); } away = 0; return; } if (here?.room) { here = null; cand = null; }
    if (here) { if (Z.stays(P.pos.x, P.pos.z, here.zone) && (foot || v < 9)) away = 0; else if ((away += d) > 2.5) here = null; }
    const z = Z.at(P.pos.x, P.pos.z); if (!z || z.key === here?.key) { cand = null; since = 0; return; } if (z.key !== cand) { cand = z.key; since = 0; } const ok = foot ? z.big || v < 0.4 : v < 1.2; since = ok ? since + d : 0; if (since > (foot ? z.big ? 1.2 : 1.8 : 2.2) && (!here || !z.road || here.zone.road)) { here = { key: z.key, tune: z.tune, loud: 1, zone: z }; away = 0; soon(); }
  }
  const S = { get what() { return cur?.name ?? ''; }, get why() { return cur?.why ?? ''; }, get here() { return here; }, get rest() { return rest; }, set rest(v) { rest = v; }, get gain() { return G?.gain.value ?? 0; }, get far() { return !!far; }, get node() { return G; }, get cur() { return cur; }, made, left, index, Z, fits, room, get road() { return road; } };
  const api = {
    S, load, get busy() { return !!cur; }, get level() { return level(); }, play(name) { return level() ? made.has(name) ? start(name, { why: 'once', fade: 0.02, out: 0.8 }) : (load(name).then(b => b && start(name, { why: 'once', fade: 0.02, out: 0.8 })), true) : false; }, scene(name) { story = name || null; if (story) load(story); }, stop,
    /** the pause menu: the city is silent then and its sound system asleep, so this uses the one of the buttons */
    pause(on) {
      if (far) { const { s, g, c } = far, t = c.currentTime; far = null; g.gain.setTargetAtTime(0, t, 0.12); try { s.stop(t + 0.8); } catch { /* over */ } } if (!on || !level() || ctx.settings.mute) return; const c = sfx.ac, me = far = {}; if (!c) { far = null; return; }
      load('balli').then(b => { if (far !== me || !b) { if (far === me) far = null; return; } const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = b; s.loop = true; s.loopStart = b.from; s.loopEnd = b.to; f.type = 'lowpass'; f.frequency.value = 1500; g.gain.value = 0; g.gain.setTargetAtTime((ctx.settings.volume ?? 0.8) * 0.36 * (0.4 + 0.6 * level()), t, 0.5); s.connect(f).connect(g).connect(c.destination); s.start(t, b.from + 10); far = { s, g, c }; });
    },
    lines: ({ line, seg }) => [line('Music', seg([['full', 'Full'], ['soft', 'Soft'], ['off', 'Off']], () => pref, v => { pref = v; try { localStorage.setItem(KEY, v); } catch { /* private window */ } if (v === 'off') { stop(0.6); api.pause(false); } }))],
    update(dt) {
      const riding = P.mode !== 'walk', v = abs(P.speed); clock += dt; road = riding && v > 6 ? min(20, road + dt) : max(0, road - dt * (riding ? 0.35 : 3)); still = v < 0.35 ? still + dt : 0; if ((step += dt) < 0.1) return; const d = step; step = 0; const c = ac(); if (!c || !level()) return; look(d, !riding, v);
      if (film() || M.radio?.on) { if (cur) stop(film() ? 1.2 : 1.6); rest = max(rest, film() ? 6 : 10); won = 0; return; }
      const k = room(), run = hunted(), T = c.currentTime; if (won) { if (run) won = 0; else if (made.has('shabash')) { won = 0; if (cur?.name !== 'shabash') { start('shabash', { why: 'once', fade: 0.01, out: 0.8 }); } } }
      // the most urgent first: a story, a chase, a quarrel, the place, the hour
      const must = story ?? (war() ? 'jung' : run ? 'daud' : tense() ? 'tanaav' : swag() ? 'gangster' : null), once = cur?.why === 'once';
      if (must) { const fast = must === 'jung' || must === 'daud'; if (cur?.name !== must && !(once && !fast)) start(must, { why: 'scene', fade: fast ? 0.25 : 1.5, out: fast ? 0.8 : 2.2, rounds: 99 }); }
      else { if (cur?.why === 'scene') { stop(3); rest = here?.tune ? 1.5 : 7; }
        if (here && here.tune !== tired && !once) { if (here.tune ? cur?.name !== here.tune : !!cur) { if (!here.tune) stop(2); else if (k > 0.5 && (!cur || cur.why !== 'place' || cur.key !== here.key)) { if ((cur || (rest -= d) <= 0) && start(here.tune, { why: 'place', fade: 2, out: 3, rounds: ROUNDS })) cur.key = here.key; } } else if (cur) { cur.why = 'place'; cur.key = here.key; } }
        else if (!here && cur?.why === 'place') { stop(4.5); rest = pause() * 0.6; }
        if (!here) tired = '';
        // nothing special here, or its tune was there three times: a piece by the hour
        if (!cur && !(here && here.tune !== tired)) { if (still > 3 || here) rest = min(rest, 1.2); rest -= k > 0.5 ? d : 0; const n = rest < 7 ? next ??= fits() : null; if (n) load(n); if (rest <= 0 && k > 0.5) { if (road > 6 && next !== 'safar' && last !== 'safar') next = 'safar'; if (start(next, { fade: 1.5 })) next = null; } }
        // a piece ends softly after its rounds; who still stands there hears it go on
        if (cur && cur.b.round && T > cur.till - 3) { if (cur.why === 'free' && (still > 3 || road > 6 && cur.name === 'safar') && (cur.more = (cur.more ?? 0) + 1) < ROUNDS) cur.till += cur.len; else { if (cur.why === 'place') { tired = cur.name; rest = 6; } else { tired = ''; rest = still > 3 ? 4 : pause(); } stop(5); left.clear(); } } }
      const talk = (A.sound.ducked ?? 1) < 1, own = !riding ? FOOT : v > 12 ? FAST : RIDE, what = cur?.name === 'daud' || cur?.name === 'jung' ? 1.15 : cur?.name === 'shabash' ? 1.2 : 1, loud = cur?.why === 'once' ? 1 : k * (M.inside?.now ? here?.room ? here.loud || 0.5 : 0.5 : 1); graph(c).gain.setTargetAtTime(level() * own * what * loud * (talk ? TALK : 1), T, talk ? 0.07 : 0.7);
    },
  }; let next = null; if (M.intro?.on) load('balli'); return api;
}
