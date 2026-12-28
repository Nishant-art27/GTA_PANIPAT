// How far do those who wait at a crossing without a signal have to stand back, so that a turning truck gets past them? Used by build_signals.mjs, the result is "stops" in signals.json.
// Every arm of every crossing with a bigger road: a car and a motorcycle wait there, a motorcycle, a car and a truck drive every way through; the line moves back in steps of half a metre until nobody is touched. Uses the real traffic code (web/js/traffic).
const { hypot, max, min, abs } = Math;
/** -> { list: [[directed edge, metres, node], ...] with 1 m or more, arms, short: arms too short for it } */
export function standBack(g, Sim, Vehicle, TYPES) {
  const sim = new Sim({ graph: g, seed: 1 }), P = {}, by = n => TYPES.find(t => t.name === n), kept = g.sig?.stops; if (g.sig) g.sig.stops = new Map(); // measured without the old result
  const ride = (T, p, q, lp) => { const v = new Vehicle().reset(T, 1, () => 0.5); v.lp = lp; v.nx = q; sim.addEdge(v, p, q, max(0, g.E[p >> 1].len - 60)); v.d = p; v.nx = -1; sim.addEdge(v, q, -1, 0); v.d = q; v.path.finish(); return v; };
  const MOVE = ['bike', 'swift', 'truck'].map(by), WAIT = [['swift', 0.15], ['swift', 0.5], ['swift', 0.9], ['bike', 0.9]].map(([n, lp]) => [by(n), lp]), list = []; let arms = 0, short = 0;
  for (let n = 0; n < g.N.length; n++) {
    if (!g.isJunction(n)) continue; const L = [], M = []; for (let k = g.at[n]; k < g.at[n + 1]; k++) L.push(g.leave[k]); if (max(...L.map(d => g.rank[d >> 1])) < 2) continue;
    for (const T of MOVE) for (const q of L) if (g.alive[T.g][q]) for (const r of L) { // every way through: the middle line of whoever drives it
      const p = r ^ 1; if (p === (q ^ 1) || !g.alive[T.g][p] || abs(g.turn(p, q)) > (T.g < 2 ? 2.95 : 2.5)) continue; const v = ride(T, p, q, T.g === 3 ? 0.6 : 0.5), c = v.path.cross.find(c => c.node === n); if (!c) continue;
      const S = []; for (let s = c.in - 1, j = 0; s < min(v.path.end, c.out + 6); s += 0.5) { v.path.at(s, j, 0, P); j = P.j; S.push(P.x, P.z); } M.push({ T, p, q, S, sg: c.sg }); }
    for (const r of L) {
      const p = r ^ 1; if (!g.alive[0][p]) continue; const mine = M.filter(m => m.p === p); if (!mine.length || mine[0].sg) continue; arms++; let need = 0, tight = false;
      for (const [T, lp] of WAIT) for (const m of mine.filter(m => m.T.name === (T.two ? 'bike' : 'swift')).slice(0, 3)) {
        const v = ride(T, p, m.q, lp), c = v.path.cross.find(c => c.node === n); if (!c) continue;
        const hit = b => { // does somebody drive over the one who waits b metres back? null: the road is too short for that
          const s = c.in - 0.15 - b - T.len / 2; if (s < T.tail) return null; v.s = s; v.idx = 0; v.off = 0; sim.place(v, 0);
          for (const o of M) { if (o.p === p) continue; const R = T.cr + o.T.hw + 0.05; for (let i = 0; i < T.cn; i++) for (let k = 0; k < o.S.length; k += 2) if (hypot(o.S[k] - v.cx[i], o.S[k + 1] - v.cz[i]) < R) return true; } return false; };
        let b = need; for (; b <= 9; b += 0.5) { const h = hit(b); if (h === null) b = -1; if (!h) break; } if (b < 0 || b > 9) tight = true; else need = max(need, b);
      }
      if (tight) short++; if (need >= 1) list.push([p, need, n]);
    }
  }
  if (kept) g.sig.stops = kept; return { list, arms, short };
}
