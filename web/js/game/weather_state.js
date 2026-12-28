// The weather as numbers: which kind it is, how one kind turns into the next, how wet the streets are. Nothing about pictures or sound in here, so it runs in node (data/work/systems/tests/weather_state_test.mjs).
//   cloud  0 blue sky .. 1 black thundercloud       rain  0 .. 1 cloudburst       fog   extra haze: extinction per metre at the ground (visibility = 3.9 / (haze + fog))
//   wind   0 still .. 1 storm                       storm 0 .. 1 lightning        wet   0 dry .. 1 the asphalt shines     pool  0 .. 1 water stands in the hollows
const { min, max, pow } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ss = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
/** ESTIMATE: how thick the fog and how strong the rain is. Dense winter fog in Haryana leaves 50 to 200 m of view (India Meteorological Department: "dense" below 200 m), a cloudburst about 1.5 km */
export const KINDS = {
  clear: { label: 'Clear', cloud: 0, rain: 0, fog: 0, wind: 0.22, storm: 0 },
  cloudy: { label: 'Cloudy', cloud: 0.55, rain: 0, fog: 0.00016, wind: 0.36, storm: 0 },
  light: { label: 'Light rain', cloud: 0.72, rain: 0.34, fog: 0.0007, wind: 0.36, storm: 0 },
  heavy: { label: 'Heavy rain', cloud: 0.90, rain: 1, fog: 0.0021, wind: 0.68, storm: 0 },
  storm: { label: 'Storm', cloud: 1, rain: 0.92, fog: 0.0017, wind: 1, storm: 1 },
  fog: { label: 'Fog', cloud: 0.44, rain: 0, fog: 0.0225, wind: 0.05, storm: 0 },
};
/** only the names above, not what every object inherits: the name may come out of a saved file */
export const isKind = k => typeof k === 'string' && Object.hasOwn(KINDS, k);
export const PART = ['cloud', 'rain', 'fog', 'wind', 'storm'];
// when does each part move during a change, as shares of the whole time: clouds come before the rain, and the rain stops before they part
const UP = { cloud: [0, 0.62], rain: [0.45, 1], fog: [0.15, 1], wind: [0, 0.7], storm: [0.55, 1] }, DOWN = { cloud: [0.30, 1], rain: [0, 0.60], fog: [0, 0.85], wind: [0.2, 1], storm: [0, 0.35] };
// what follows what when the weather changes by itself, and how long a spell lasts (seconds of play)
const NEXT = { clear: [['cloudy', 6], ['clear', 3]], cloudy: [['clear', 5], ['light', 3.2], ['heavy', 1.2], ['storm', 0.7]], light: [['cloudy', 5], ['heavy', 2.2], ['clear', 1.2]], heavy: [['light', 5], ['storm', 1.6], ['cloudy', 2]], storm: [['heavy', 4], ['light', 3]], fog: [['clear', 5], ['cloudy', 2]] };
const LAST = { clear: [420, 900], cloudy: [200, 420], light: [150, 330], heavy: [120, 240], storm: [110, 210], fog: [240, 480] };
/** hours at which fog can stand here in winter: it forms at night, is thickest round sunrise and the sun lifts it before noon */
export const fogHour = h => (h >= 2.5 && h < 9.5);
export class WeatherState {
  constructor(rnd = Math.random) { this.rnd = rnd; this.auto = false; this.kind = 'clear'; this.now = { ...KINDS.clear }; delete this.now.label; this.from = { ...this.now }; this.u = 1; this.T = 1; this.wet = 0; this.pool = 0; this.left = this.#spell('clear'); }
  #spell(k) { const [a, b] = LAST[k]; return a + (b - a) * this.rnd(); }
  /** turn into another kind of weather within T seconds. T = 0: at once, streets as wet as after a quarter of an hour of it */
  go(kind, T = 34) {
    if (!isKind(kind)) return false; this.kind = kind; this.left = this.#spell(kind); for (const p of PART) this.from[p] = this.now[p]; this.u = 0; this.T = T;
    if (T <= 0) { for (const p of PART) this.now[p] = KINDS[kind][p]; this.u = 1; const r = this.now.rain; this.wet = r > 0 ? this.#most(r) : 0; this.pool = r > 0 ? this.#deep(r) : 0; }
    return true;
  }
  #most(r) { return min(1, 0.62 + 0.5 * r); }         // light rain wets the road through, but it does not run
  #deep(r) { return min(1, 0.12 + 0.95 * pow(r, 1.4)); }
  /** 'auto' or a kind */
  choose(v, T) { this.auto = v === 'auto'; if (this.auto) return true; return this.go(v, T); }
  /** the next weather, by chance; fog only in the hours in which it stands here */
  pick(hour) {
    const L = NEXT[this.kind].map(([k, w]) => [k, w]); if (fogHour(hour) && this.kind !== 'fog' && this.now.rain < 0.05) L.push(['fog', 5]); let s = 0; for (const [, w] of L) s += w; let q = this.rnd() * s; for (const [k, w] of L) { q -= w; if (q <= 0) return k; } return L[0][0];
  }
  /** hour = the hour of the city's clock. -> true when something moved */
  step(dt, hour = 14.5) {
    let moved = false; const n = this.now, K = KINDS[this.kind];
    if (this.auto) { this.left -= dt; if (this.kind === 'fog' && !fogHour(hour) && this.left > 40) this.left = 40; if (this.left <= 0) { const k = this.pick(hour); if (k === this.kind) this.left = this.#spell(k); else this.go(k, 30 + 25 * this.rnd()); } }
    if (this.u < 1) { this.u = min(1, this.u + dt / max(this.T, 1e-3)); for (const p of PART) { const a = this.from[p], b = K[p], w = b > a ? UP[p] : DOWN[p]; n[p] = this.u >= 1 ? b : a + (b - a) * ss((this.u - w[0]) / (w[1] - w[0])); } moved = true; }
    // the street: wet within a minute, dry after some minutes; puddles are slower both ways, and the sun helps
    const r = n.rain, w0 = this.wet, p0 = this.pool, dry = (n.cloud < 0.3 && hour > 8 && hour < 17 ? 1 / 170 : 1 / 330);
    if (r > 0.02) { const top = this.#most(r), deep = this.#deep(r); this.wet = this.wet < top ? min(top, this.wet + dt * (0.018 + 0.075 * r)) : max(top, this.wet - dt * dry); this.pool = this.pool < deep ? min(deep, this.pool + dt * (0.004 + 0.022 * r)) : max(deep, this.pool - dt * dry); }
    else { this.wet = max(0, this.wet - dt * dry * (this.pool > 0.3 ? 0.5 : 1)); this.pool = max(0, this.pool - dt * dry * 0.8); }
    return moved || this.wet !== w0 || this.pool !== p0;
  }
  /** how much darker than a clear hour it feels, 0 .. 1: drivers switch their lights on from about 0.35 */
  get dim() { const n = this.now; return clamp(max((n.cloud - 0.62) * 1.5, n.fog / 0.02 * 0.75, n.rain * 0.55), 0, 1); }
  /** visibility in metres at the ground, base = haze of the day */
  view(base = 0.00046) { return 3.9 / (base + this.now.fog); }
  save() { const n = {}; for (const p of PART) n[p] = +this.now[p].toFixed(5); return { kind: this.kind, auto: this.auto, wet: +this.wet.toFixed(3), pool: +this.pool.toFixed(3), left: Math.round(this.left), now: n }; }
  /** a saved state. Anything odd in it is ignored piece by piece -> true when it could be used */
  load(o) {
    if (!o || typeof o !== 'object' || !isKind(o.kind)) return false; this.go(o.kind, 0); this.auto = o.auto === true; const ok = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
    if (ok(o.wet, 0, 1)) this.wet = o.wet; if (ok(o.pool, 0, 1)) this.pool = o.pool; if (ok(o.left, 0, 3600)) this.left = o.left; return true;
  }
}
