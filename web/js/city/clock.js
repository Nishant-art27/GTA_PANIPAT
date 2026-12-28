// The time of day: one clock for the whole city. Sun, moon, stars, lamps, traffic, people and sounds follow it.
// Place and season are fixed: Panipat in the middle of February (the season of the sky photograph), sunrise 7:09, sunset 18:03.
//   ctx.clock.h        the hour, 0 .. 24
//   ctx.clock.speed    hours that pass in one real hour: 30 = a whole day in 48 minutes, 1 = real time, 0 = the clock stands still
//   ctx.clock.go(h)    turns the clock forward to this hour within some seconds, so that one sees the sun move. set(h): at once
//   ctx.clock.busy     how busy the streets are at this hour, 0.1 (three at night) .. 1 (evening)
//   ctx.night          0 by day .. 1 at night, follows the height of the sun. ctx.nightTarget: 0 or 1, what it is or is about to be. Event 'night' (true | false)
import { MOON_DIR, SUN_DIR } from '../sky/sky_glsl.js';
const D = Math.PI / 180, LAT = 29.39 * D, DEC = -14.38736 * D, NOON = 12.6, { sin, cos, asin, min, max, abs, floor } = Math, mod = h => ((h % 24) + 24) % 24;
/** half past two is the hour of the photograph; at 10:38 the sun is just as high on the other side */
export const DAY = NOON + 1.9589206, MORNING = NOON - 1.9589206, EVENING = 20.5;
/** direction to the sun at this hour. x = east, y = up, z = south */
export function sunAt(h, out) { const a = (h - NOON) * 15 * D; return out.set(-cos(DEC) * sin(a), sin(LAT) * sin(DEC) + cos(LAT) * cos(DEC) * cos(a), sin(LAT) * cos(DEC) * cos(a) - cos(LAT) * sin(DEC)); }
/** 0 while the sun is well up .. 1 when it is eight degrees below the horizon, 40 minutes after sunset. The street lamps come on at sunset (about 0.3) */
export const nightOf = y => { const x = min(1, max(0, (4 - asin(y) / D) / 12)); return 0.5 * x + 0.5 * x * x * (3 - 2 * x); };
// traffic and people through the day, hour by hour
const BUSY = [0.14, 0.10, 0.08, 0.08, 0.12, 0.22, 0.42, 0.68, 0.92, 1, 1, 0.98, 0.95, 0.92, 0.95, 0.98, 1, 1, 1, 1, 0.95, 0.76, 0.48, 0.26];
const parse = s => { const m = /^(\d{1,2})(?:[:.h](\d{1,2}))?$/.exec(s ?? ''); return m ? mod(+m[1] + (m[2] ? (s.includes('.') ? +('0.' + m[2]) : +m[2] / 60) : 0)) : null; };
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private window */ } return null; };
class Clock {
  constructor(ctx) {
    this.ctx = ctx; const P = ctx.params, t = P.get('time'), at = parse(t), was = parseFloat(store('panipat-clock')); this.fixed = t !== null; this.run = null; this.hour = -1;
    this.speed = P.has('clock') ? max(0, +P.get('clock') || 0) : this.fixed ? 0 : was >= 0 && was <= 720 ? was : 30; // ?time=day | night | 18:10 stops the clock (for pictures), &clock=30 lets it run
    ctx.uniforms.uCitySun = { value: SUN_DIR }; ctx.setNight = (on, instant = false) => this.night(on, instant); ctx.toggleNight = () => this.night(ctx.nightTarget < 0.5, false);
    this.put(at ?? ((t || (store('panipat-night') === '1' ? 'night' : 'day')) === 'night' ? EVENING : DAY)); ctx.nightTarget = ctx.night > 0.4 ? 1 : 0; ctx.events.emit('night', ctx.nightTarget === 1);
    ctx.events.on('night', on => { if (!this.fixed) store('panipat-night', on ? '1' : '0'); });
  }
  /** the hands only: sun, moon and ctx.night, no events */
  put(h) { this.h = mod(h); sunAt(this.h, SUN_DIR); MOON_DIR.copy(SUN_DIR).negate(); this.ctx.night = nightOf(SUN_DIR.y); this.ctx.uniforms.uNight.value = this.ctx.night; const i = floor(this.h), f = this.h - i; this.busy = BUSY[i] + (BUSY[(i + 1) % 24] - BUSY[i]) * f; }
  set(h) { this.run = null; this.put(h); this.#tell(this.ctx.night > 0.4); }
  go(h) { const way = mod(h - this.h); if (way < 0.02) return; this.run = { from: this.h, way, t: 0, T: 1.6 + way * 0.11 }; const y = SUN_DIR.y; sunAt(h, SUN_DIR); const n = nightOf(SUN_DIR.y); sunAt(this.h, SUN_DIR); this.#tell(n > 0.4); return y; }
  /** N: from day to evening, from night to the next morning */
  night(on, instant) { if (this.ctx.nightTarget === (on ? 1 : 0) && (this.run || (this.ctx.night > 0.4) === !!on)) return; if (instant) this.set(on ? EVENING : DAY); else this.go(on ? EVENING : MORNING); }
  #tell(on) { const v = on ? 1 : 0; if (v === this.ctx.nightTarget) return; this.ctx.nightTarget = v; this.ctx.events.emit('night', on); }
  step(dt) {
    const r = this.run; if (r) { r.t += dt; const u = min(1, r.t / r.T); this.put(r.from + r.way * u * u * (3 - 2 * u)); if (u >= 1) this.run = null; }
    else if (this.speed > 0) { this.put(this.h + dt * this.speed / 3600); const n = this.ctx.night; if (n > 0.42) this.#tell(true); else if (n < 0.34) this.#tell(false); } // the lamps of the vehicles, the colours of the plates
    const i = floor(this.h); if (i !== this.hour) { this.hour = i; this.ctx.events.emit('hour', i); }
  }
  setSpeed(v) { this.speed = v; store('panipat-clock', String(v)); }
  /** 2:34 pm */
  text(h = this.h) { const m = floor(h * 60 + 0.02) % 1440, a = floor(m / 60); return `${a % 12 || 12}:${String(m % 60).padStart(2, '0')} ${a < 12 ? 'am' : 'pm'}`; }
}
export const createClock = ctx => (ctx.clock = new Clock(ctx));
