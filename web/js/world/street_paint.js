// Stop lines and zebra crossings of the traffic signals, handed to the road painter (roads_worker.js, no three.js in here). Data: web/data/signals.json, made by pipeline/build_signals.mjs
/** net = RoadNet, after Structures has added its own strips. Each strip is [from, to, code] along the edge: 1 zebra, 2 / 5 stop line on the left / right half, 6 full width */
export function paintSignals(net, data) {
  if (!data?.junctions) return 0; const own = new Map(), E = net.E; let n = 0; const bars = i => own.get(i) ?? own.set(i, [...net.codesOf(i)]).get(i);
  for (const j of data.junctions) {
    if (j.app.some(a => { const e = E[a.d >> 1]; return !e || Math.abs(e.w - a.w) > 6 || !j.nodes.includes(a.d & 1 ? e.a : e.b); })) continue; n++; // the roads have changed: same test as in traffic/signals.js
    const put = (d, s0, s1, code) => { const L = E[d >> 1].L; bars(d >> 1).push(d & 1 ? [L - s1, L - s0, code] : [s0, s1, code]); }; // d leaves the crossing, s = metres from it
    for (const z of j.zebra) {
      const b = bars(z.d >> 1), L = E[z.d >> 1].L; for (let k = b.length - 1; k >= 0; k--) { const [p, q, c] = b[k], m = (p + q) / 2, s = z.d & 1 ? L - m : m; if ((c === 2 || c === 5 || c === 6 || (c === 1 && !z.old)) && s < Math.min(45, L / 2)) b.splice(k, 1); } // what the general rule painted at this end
      if (!z.old) put(z.d, z.s0, z.s1, 1);
    }
    for (const a of j.app) put(a.d ^ 1, a.stop - 0.78, a.stop - 0.42, E[a.d >> 1].oneway ? 6 : a.d & 1 ? 5 : 2); // drivers stop with their bumper at a.stop
  }
  for (const [i, b] of own) { if (!b.some(c => c[2] === 1)) b.push([0, 0, 1]); E[i].bars = b; E[i].codes = null; net.sta.delete(i); } // a strip of no width keeps the general rule away
  return n;
}
