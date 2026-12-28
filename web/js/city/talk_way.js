// Explaining the way as people do: places everybody knows, left and right, a rough distance. The places come from the map data, the way from the router of the map (ui/route.js); here it is only put into words.
// Pure code without the page, tested by data/work/team/talk/test_way.mjs. Every text is "Roman|Devanagari".
const { hypot, abs, atan2, PI } = Math, wrap = a => { while (a > PI) a -= 2 * PI; while (a <= -PI) a += 2 * PI; return a; };
/** metres -> 'dedh sau meter|डेढ़ सौ मीटर' */
export function dist(DIST, m) { let best = DIST[0]; for (const e of DIST) if (abs(Math.log(e[0] / m)) < abs(Math.log(best[0] / m))) best = e; return best[1]; }
/** an area of the map: a point, or an outline whose middle counts */
function middle(a) { if (!a || Number.isFinite(a.x)) return a; const L = a.poly ?? a.pts ?? a.ring ?? a.outline, p = Array.isArray(L?.[0]) ? L.flat(2) : L; if (!p?.length) return null; let x = 0, z = 0; for (let i = 0; i + 1 < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return { x: 2 * x / p.length, z: 2 * z / p.length }; }
export class Places {
  /** D = talk_lines.js; data = ctx.data; signals = list of crossings; bazaars = list of bazaars.json */
  constructor(D, data, signals = [], bazaars = []) {
    this.D = D; this.list = []; this.roads = new Map(); const low = s => (s ?? '').toLowerCase(), E = data.roads.edges, want = new Map(); // roads people name: name in the data -> its edges
    for (const [i, e] of E.entries()) if (e.name && D.ROADS[e.name] && !e.elev) (want.get(low(e.name)) ?? want.set(low(e.name), []).get(low(e.name))).push(i); this.E = E;
    for (const [name, where] of D.PLACES) {
      const [kind, q] = where.split(':'); let p = null; const o = { name, kind, x: 0, z: 0 };
      if (kind === 'sig') p = signals.find(j => low(j.name).includes(q) || low(j.aka).includes(q));
      else if (kind === 'spot') { let d = 1e9; for (const s of data.places) if (low(s.name).includes(q) && hypot(s.x, s.z) < d && !/insurance|agent|kendra|panipat railway/.test(low(s.name))) { d = hypot(s.x, s.z); p = s; } }
      else if (kind === 'area') p = middle(data.areas.find(a => low(a.name) === q) ?? data.areas.find(a => low(a.name).startsWith(q)));
      else if (kind === 'bazaar') { const b = bazaars.find(b => low(b.name).includes(q)); let L = null; for (const l of b?.lines ?? []) if (!L || l.length > L.length) L = l; if (L) { const k = 2 * Math.floor(L.length / 4); p = { x: L[k], z: L[k + 1] }; } }
      else if (kind === 'road') { const l = want.get(q); if (l) { o.edges = l; p = { x: 0, z: 0 }; } }
      if (p) { o.x = p.x; o.z = p.z; this.list.push(o); } // a place that is not in the data is not named either
    }
  }
  /** point of a place as seen from (x, z): a road is where it is nearest, everything else has one point */
  spot(o, x, z) { if (!o.edges) return o; let d = 1e9; for (const i of o.edges) { const p = this.E[i].pts, k = 3 * Math.floor(p.length / 6), q = hypot(p[k] - x, p[k + 2] - z); if (q < d) { d = q; o.x = p[k]; o.z = p[k + 2]; } } return o; }
  /** the place everybody knows within r metres, or null */
  near(x, z, r) { let best = null; for (const o of this.list) { if (o.edges || o.kind === 'area') continue; const d = hypot(o.x - x, o.z - z); if (d < r) { r = d; best = o; } } return best; }
  /** places in front of somebody who drives with heading h: for the calls of the auto drivers */
  ahead(x, z, h, rnd, not = null) { let got = null, n = 0; for (const o of this.list) { this.spot(o, x, z); const dx = o.x - x, dz = o.z - z, d = hypot(dx, dz); if (o === not || d < 350 || d > 6500 || abs(wrap(atan2(dx, -dz) - h)) > 1.05) continue; if (rnd() * ++n < 1) got = o; } return got; }
  /** four places to ask for: two that are near, two that are farther away, nearest first */
  four(x, z, rnd) { const L = this.list.map(o => ({ o, d: hypot(this.spot(o, x, z).x - x, o.z - z) })).filter(q => q.d > 260).sort((a, b) => a.d - b.d), out = []; for (const [a, b] of [[0, 3], [3, 7], [7, 14], [14, L.length]]) { const S = L.slice(a, b); if (S.length) out.push(S[Math.floor(rnd() * S.length)].o); } return out; }
  /** towns of the bus drivers by the side the bus goes to */
  far(h, rnd) { const a = wrap(h), L = this.D.FAR[abs(a) < PI / 4 ? 'n' : abs(a) > 3 * PI / 4 ? 's' : a > 0 ? 'e' : 'w']; return L[Math.floor(rnd() * L.length)]; }
  road(name) { return this.D.ROADS[name] ?? null; }
}
const two = s => s.split('|'), glue = (...p) => p.map(two).reduce((a, [r, d]) => [a[0] + r, a[1] + (d ?? r)], ['', '']).join('|'), up = s => s.replace(/^./, c => c.toUpperCase()), STOP = '.|।';
/** R = route of the map {pts, len, edges, turns: [{s, type, edge, x, z}]}, heading = where the one who asks looks, place = 'Lal Batti|लाल बत्ती', say(keys, vars) -> {r, d}, who: m e w p
 *  -> texts to say one after the other. It names three turns at most, then it says honestly: ask again there */
export function explain(P, R, { heading, place, say, who = 'm', edges }) {
  const DIST = P.D.DIST, whole = k => { const o = say([`way.${k}.${who}`, `way.${k}.m`]); return o.r + '|' + o.d; }, bit = (k, v = {}) => { const o = say(`way.${k}.m`, v); return (/^\{(at|place|road)\}/.test(P.D.L[o.key]?.[o.i]) ? o.r : o.r[0].toLowerCase() + o.r.slice(1)) + '|' + o.d; }; // inside a sentence only names keep their capital
  if (R.len < 130) return [bit('near', { d: dist(DIST, R.len) })].map(up); /* one sentence: found as it is */
  let i = 0; while (i + 5 < R.pts.length && hypot(R.pts[i + 3] - R.pts[0], R.pts[i + 5] - R.pts[2]) < 12) i += 3; const a = wrap(atan2(R.pts[i + 3] - R.pts[0], -(R.pts[i + 5] - R.pts[2])) - heading), bits = [bit('first.' + (abs(a) < 0.8 ? 'ahead' : abs(a) > 2.35 ? 'back' : a > 0 ? 'right' : 'left'))];
  const START = whole('start'); let at = 0, road = edges[R.edges[0] >> 1]?.name, more = false, seen = null; for (const t of R.turns) {
    const side = /left/.test(t.type) ? 'left' : 'right', name = edges[t.edge]?.name, onto = name && name !== road ? P.road(name) : null, here = P.near(t.x, t.z, 60)?.name, by = here === seen || here === place ? null : here, d = dist(DIST, Math.max(40, t.s - at)); if (/^slight/.test(t.type) && !onto) continue; if (bits.length === 4) { more = true; break; }
    bits.push(t.type === 'uturn' ? bit('back', { d }) : t.type === 'up' || t.type === 'under' ? bit(t.type) : bit(side + (by && onto ? '.both' : by ? '.at' : onto ? '.road' : ''), { d, at: by, road: onto })); at = t.s; road = name ?? road; seen = here ?? seen;
  }
  const end = bit(more ? 'more' : 'last', { place }), chain = l => l.reduce((x, b, k) => k ? glue(x, ', ', /baad |aage /.test(b) ? 'fir|फिर' : bit('join'), ' ', b) : b);
  /* the same, piece by piece: each was recorded by itself (talk_rec.js) */ const tot = bit('total', { d: dist(DIST, R.len) }), fin = whole('end'), T = [glue(START, ' ', chain(bits.slice(0, 2)), STOP), up(bits.length > 2 ? glue(chain(bits.slice(2)), ', ', end) : end), glue(up(tot), ' ', fin)], deva = l => l.map(b => two(b)[1]); T.parts = [deva([START, ...bits.slice(0, 2)]), deva([...bits.slice(2), end]), deva([tot, fin])]; return T;
}
