// Traffic signals: the timetable. No three.js in here. One controller per crossing: one side after the other gets green (that is how it works in Indian cities), then everybody waits and people walk.
// The owner can say for each crossing whether its signal works, is dark or whether the police direct the traffic (setState). Dark: right of way by gaps, as at any other crossing. Police: a man in
// the middle gives the sides their turn, by day only.
// Nothing is stored per frame: the state follows from the time, so a signal shows the same thing to drivers, to people and on its lamps. Data: web/data/signals.json (pipeline/build_signals.mjs)
export const GREEN = 0, AMBER = 1, RED = 2, STATES = ['works', 'off', 'police'];
export class Signals {
  constructor(data, graph) {
    this.list = []; this.duty = true; this.version = 0; this.by = new Map(); this.zebra = new Map(); this.bad = 0; this.stops = new Map(); for (let k = 0; k + 1 < (data?.stops?.length ?? 0); k += 2) this.stops.set(data.stops[k], data.stops[k + 1]); /* crossings without a signal: directed edge -> metres its drivers have to wait further back, so that a turning bus gets past them */ if (!data?.junctions) return; const E = graph.E; this.amber = data.amber; this.red = data.red; this.clear = data.clear;
    for (const j of data.junctions) {
      // the road network has changed since signals.json was made: leave this crossing without a signal rather than stopping traffic in the wrong place
      if (j.app.some(a => { const e = E[a.d >> 1]; return !e || Math.abs(e.w - a.w) > 6 || !j.nodes.includes(graph.head(a.d)) || a.stop > e.len; })) { this.bad++; continue; }
      let s = 0; const ph = j.phases.map(p => { const at = s; s += p.g + data.amber + data.red; return { at, g: p.g, side: p.side }; }); const o = { ...j, ph, walkAt: s, C: s + j.walk + data.clear + data.red, i: this.list.length, state: j.state ?? 'works' }; this.list.push(o); this.#use(o);
      for (const a of j.app) this.by.set(a.d, { j: o, ph: a.ph, stop: a.stop }); for (const z of j.zebra) this.#zebra(graph, z.d, z.s0, z.s1, o);
    }
    for (const [i, a, b] of data.zebras ?? []) if (E[i]) { const m = (a + b) / 2, near = m < E[i].len / 2; this.#zebra(graph, 2 * i + (near ? 0 : 1), near ? a : E[i].len - b, near ? b : E[i].len - a, null); }
  }
  /** on: somebody or something gives the sides their turn now. lamps: they burn. man: a policeman stands there */
  #use(o) { o.on = o.state === 'works' || (o.state === 'police' && this.duty); o.lamps = o.state === 'works'; o.man = this.duty && (o.state === 'police' || !!o.men); this.version++; }
  /** state: works | off | police */
  setState(id, state) { const o = this.list.find(o => o.id === id); if (o && o.state !== state && STATES.includes(state)) { o.state = state; this.#use(o); } return !!o; }
  /** are the traffic police at work at this hour? */
  setDuty(on) { if (on !== this.duty) { this.duty = on; for (const o of this.list) this.#use(o); } }
  /** d = directed edge that leaves the crossing, s0..s1 = metres from the node */
  #zebra(g, d, s0, s1, j) { if (!(s1 > s0) || s1 > g.E[d >> 1].len) return; this.zebra.set(d, { d, s: (s0 + s1) / 2, half: (s1 - s0) / 2, j }); }
  phase(j, t) { const s = (t + j.t0) % j.C; return s < 0 ? s + j.C : s; }
  /** what a driver with entry a = this.by.get(directed edge) sees -> GREEN, AMBER or RED; this.left = seconds until it changes */
  light(a, t) { const j = a.j, p = j.ph[a.ph], s = this.phase(j, t) - p.at; if (s >= 0 && s < p.g) { this.left = p.g - s; return GREEN; } if (s >= p.g && s < p.g + this.amber) { this.left = p.g + this.amber - s; return AMBER; } this.left = s < 0 ? -s : j.C - s; return RED; }
  /** may people walk? -> seconds of green man left (> 0), 0 = finish crossing, -n = n seconds until the green man */
  walk(j, t) { const s = this.phase(j, t) - j.walkAt; if (s >= 0 && s < j.walk) return j.walk - s; if (s >= j.walk && s < j.walk + this.clear) return 0; return -(s < 0 ? -s : j.C - s); }
}
