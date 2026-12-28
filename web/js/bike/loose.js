// Light things that stood in the street and were hit: the cart of a fruit seller, a sign board, a stool, a cooler. In the picture and for the walls they belong to others (traffic/life.js, world/shops-street.js);
// the moment a vehicle touches one it is taken out there and becomes a body of its own here: slides, turns, tips over the edge that digs in, stays where it stops. bike/vehicles.js loosen() decides what it is, bike/physics.js pushes it.
//   the same handles as a vehicle that is hit: m, I, x, z, vx, vz, w, push(jx, jz, x, z), shift(dx, dz), tick(h)
import { G } from '../core/physics.js';
const { sin, cos, abs, min, max, hypot, atan2, PI, sign } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - 2 * PI * Math.round(a / (2 * PI));
export class Loose {
  /** o: { name, x, y, z, h, hl, hw, tall, kg, roll (its wheels run along: 0..1), draw(this), id } */
  constructor(ctx, o) {
    this.ctx = ctx; Object.assign(this, { vx: 0, vz: 0, w: 0, tip: 0, tipV: 0, ax: 0, az: 1, edge: o.hw, calm: 0, ahead: 0, rest: 0, over: false, ...o }); this.long = o.hl >= o.hw; /* it rolls the long way */ this.m = o.kg; this.I = o.kg * (o.hl * o.hl + o.hw * o.hw) / 3 * 1.25;
    /** as the traffic sees it: something solid that belongs to nobody (traffic.js guests) */
    this.g = { T: { name: o.name, len: 2 * o.hl, hw: o.hw, h: o.tall, kg: o.kg, tail: o.hl, cn: 2, rr: [o.hw, o.hw] }, type: o.name, id: o.id, x: o.x, y: o.y, z: o.z, heading: o.h, lean: 0, empty: true, hidden: true, driven: false, v: 0, body: this }; this.gy = o.y;
  }
  /** impulse in kg m/s at the point (x, z) */
  push(jx, jz, x, z) {
    this.calm = 0; const m = this.m, dv = hypot(jx, jz) / m; this.vx += jx / m; this.vz += jz / m; this.w = clamp(this.w + ((x - this.x) * jz - (z - this.z) * jx) / this.I, -7, 7); if (dv < 0.25) return;
    if (!this.over && !this.flat) { const s = sin(this.h), c = -cos(this.h), al = (jx * s + jz * c) / (dv * m), si = (-jx * c + jz * s) / (dv * m), side = abs(si) * this.hl > abs(al) * this.hw; /* it goes over its long side or over its end, whichever is pushed */ this.ax = side ? 0 : sign(al) || 1; this.az = side ? sign(si) || 1 : 0; this.edge = side ? this.hw : this.hl; const hi = this.tall * 0.55, need = Math.sqrt(2 * G * (hypot(this.edge, hi) - hi)) * 1.25; /* speed over the ground at which it falls over when its foot catches */ if (dv > need * 0.8) { this.over = true; this.tipV = clamp(0.62 * dv / hypot(this.edge, hi), 1.2, 7); } }
    this.ctx.events.emit('sfx', { name: 'clatter', x: this.x, y: this.y + 0.5, z: this.z, gain: min(1, 0.25 + dv * 0.12) }); this.onhit?.(dv);
  }
  shift(dx, dz) { this.x += dx; this.z += dz; this.g.x = this.x; this.g.z = this.z; }
  tick(h) {
    if (this.calm > 0.5) return; const v = hypot(this.vx, this.vz), s = sin(this.h), c = -cos(this.h); if (this.over && this.tip < PI / 2) { this.tipV += (this.tip > 0.25 ? 9 * sin(this.tip) : 2) * h; this.tip += this.tipV * h; if (this.tip >= PI / 2) { this.tip = PI / 2; if (this.tipV > 1) this.ctx.events.emit('sfx', { name: 'crash', x: this.x, y: this.y, z: this.z, gain: min(0.8, 0.2 + this.tipV * 0.1) }); this.tipV = 0; this.onfall?.(); } }
    if (v > 1e-3 || abs(this.w) > 1e-3) {
      // on its wheels it runs along easily and hardly sideways; once it lies it scrapes
      const flat = this.tip > 0.6, along = this.vx * s + this.vz * c, side = -this.vx * c + this.vz * s, easy = (flat ? 0.55 : 0.55 - 0.47 * (this.roll ?? 0)) * G * h, firm = (flat ? 0.55 : 0.62) * G * h, ma = this.long ? easy : firm, mb = this.long ? firm : easy, a1 = sign(along) * max(0, abs(along) - ma * (v > 0.05 ? abs(along) / v + 0.15 : 1)), b1 = sign(side) * max(0, abs(side) - mb * (v > 0.05 ? abs(side) / v + 0.1 : 1)); this.vx = a1 * s - b1 * c; this.vz = a1 * c + b1 * s; this.w -= sign(this.w) * min(abs(this.w), (1.2 + 0.9 * abs(this.w)) * h * (flat ? 1.6 : 1.2));
      this.x += this.vx * h; this.z += this.vz * h; this.h = wrap(this.h + this.w * h); const q = this.q ??= { x: 0, y: 0, z: 0 }; q.x = this.x; q.y = this.y; q.z = this.z; const r = this.ctx.collision.resolve(q, max(0.22, min(this.hw, this.hl) * 0.9), this.y + 0.1); if (r.hit) { this.x = q.x; this.z = q.z; const vn = this.vx * r.nx + this.vz * r.nz; if (vn < 0) { this.vx -= 1.25 * vn * r.nx; this.vz -= 1.25 * vn * r.nz; this.w *= 0.7; } }
      const g = this.ctx.ground.at(this.x, this.z, this.y, 0.4).y; this.y += (g - this.y) * min(1, h * 18); if (g < this.y - 0.3) this.y = max(g, this.y - 5 * h); }
    this.calm = hypot(this.vx, this.vz) < 0.03 && abs(this.w) < 0.03 && (!this.over || this.tip >= PI / 2) ? this.calm + h : 0; const g = this.g; g.x = this.x; g.y = this.y; g.z = this.z; g.heading = this.h; g.fx = sin(this.h); g.fz = -cos(this.h);
  }
  settle(dt) { const t = max(0, dt - this.ahead); this.ahead = 0; for (let k = Math.ceil(t * 120), i = 0; i < k; i++) this.tick(t / k); }
  /** pose for the picture: it turns over the lower edge, so nothing sinks into the road -> { x, y, z, h, pitch (front end down), lean (to the right) } (one object) */
  pose(o = this.out ??= {}) { const a = this.tip, e = this.edge, k = e * (1 - cos(a)), s = sin(this.h), c = -cos(this.h), dx = (s * this.ax - c * this.az) * k, dz = (c * this.ax + s * this.az) * k; o.x = this.x + dx; o.z = this.z + dz; o.y = this.y + e * sin(a); o.h = this.h; o.pitch = this.ax * a; o.lean = this.az * a; return o; }
}
