// Whose turn it is. In a street full of people one hears ONE voice at a time, every word of it: whoever wants to say something asks here first. He may begin, he waits until the other one is through, he takes the word (something has happened
// to him) or he stays silent. Two who talk with each other keep the word between their turns, so nobody breaks in on their conversation.
//   createFloor(S) -> { ask(u) = 'now' | 'wait' | 'no', take(u), over(u), patience(u) = seconds he waits, kept(rank, scene) = the word belongs to somebody else, busy, now, S (numbers for tests) }
//     u = {rank 1..5 (talk.js), scene (anything that is the same for those who talk with each other), d (metres), o (the person)}
/** how long somebody waits for his turn, by rank: the city by itself does not wait at all (the next remark comes soon enough), what the player needs to know is always said */
export const WAIT = [0, 0, 1.4, 2.4, 4.5, 8];
/** silence between two voices, seconds: inside a conversation, between strangers, before the city chatters on by itself */
export const GAP = { scene: 0.12, other: 0.45, chatter: 1.7 };
const KEEP = 1.5; // so long a conversation keeps the word after a turn
export function createFloor(S) {
  let now = null, end = -99, last = null; const N = { began: 0, waited: 0, silent: 0, cut: 0 };
  const same = (u, v) => !!v && (u.o === v.o || u.scene !== undefined && u.scene === v.scene), alive = q => typeof q !== 'object' || !q || !('turns' in q) || !q.off && S.plays.includes(q);
  const api = { N, get now() { return now; }, get busy() { return !!now; },
    kept(rank, scene) { return !!last && last.scene !== undefined && last.scene !== scene && rank <= last.rank && S.t - end < KEEP && alive(last.scene); },
    patience: u => u.scene !== undefined && u.rank > 1 ? Math.max(WAIT[u.rank] ?? 2, 5) : u.scene !== undefined ? 3 : WAIT[u.rank] ?? 2,
    /** does u take the word from the one who has it? Only what matters more, never within one conversation */
    beats(u, v) { if (same(u, v)) return false; return u.rank === 5 && v.rank <= 2; /* a sentence is said to its end: only who talks with the player himself does not wait for a passer-by */ },
    ask(u) {
      if (now && !now.done) { u.since ??= S.t; if (api.beats(u, now) && (u.rank >= 4 || S.t - u.since > 1.1 /* a remark lets the other one come to an end first */)) return 'now'; return api.patience(u) > 0 ? 'wait' : 'no'; }
      const quiet = S.t - end, need = same(u, last) ? GAP.scene : u.rank >= 4 ? 0.2 : u.rank === 1 ? GAP.chatter : GAP.other; if (quiet >= need && !api.kept(u.rank, u.scene)) return 'now'; return api.patience(u) > 0 ? 'wait' : 'no';
    },
    /** u speaks from now on -> the one he has interrupted, or null */
    take(u) { const old = now && !now.done && now !== u ? now : null; if (old) N.cut++; now = last = u; N.began++; return old; },
    /** his voice has ended (his bubble may stay a little longer) */
    over(u) { if (now !== u) return; now = null; end = S.t; }, clear() { now = last = null; end = -99; } };
  return api;
}
