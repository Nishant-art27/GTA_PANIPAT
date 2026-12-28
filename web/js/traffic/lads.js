// Lads who ride on the rear wheel: now and then one of the young men without a helmet (model bikelad) lifts his front wheel on a free piece of road, for the people at the roadside. He shouts, they answer (lines 'lad' and 'ladsee', talk).
// Only a picture: v.wh = angle of the wheelie, drawn by traffic.js; how he drives stays as it is. As soon as he has to brake or somebody is close in front of him the wheel comes down.
const { min, abs, hypot, sin, random } = Math;
export class Lads {
  /** isLad(v): is a lad of this kind on it? */
  constructor(ctx, sim, isLad) { this.ctx = ctx; this.sim = sim; this.isLad = isLad; this.wait = 8 + 10 * random(); this.now = null; this.often = 1; }
  #free(v, more = 0) { return v.v > 3.6 + 0.6 * more && !v.red && !(v.hold > 0) && !(v.back > 0) && v.brake < 0.12 && abs(v.yaw) < 0.16 && !(v.lead && v.gap < 7 + 5 * more) && !v.out; }
  update(dt) {
    const o = this.now, P = this.ctx.player.pos; if (o) {
      const v = o.v; o.t += dt; if (v.out || v.path === null) { v.wh = 0; this.now = null; return; } if (o.t > o.T || !this.#free(v)) o.down = true;
      const to = o.down ? 0 : 0.42 + 0.03 * sin(o.t * 2.3) + 0.02 * sin(o.t * 5.1); o.w += ((to - (v.wh || 0)) * (o.down ? 34 : 22) - o.w * (o.down ? 5.5 : 8.5)) * dt; v.wh = min(0.7, (v.wh || 0) + o.w * dt); if (o.down && v.wh <= 0) { v.wh = 0; this.now = null; this.wait = (16 + 30 * random()) / this.often; }
      if (!o.said && o.t > 0.5) { o.said = true; const T = this.ctx.modules.talk; T?.say?.(v, 'lad', { rank: 2, mood: 'happy' }); } if (!o.seen && o.t > 1.7) { o.seen = true; this.#answer(v); } return;
    }
    if ((this.wait -= dt) > 0) return; this.wait = 0.5; if (!this.ctx.modules.traffic?.life) return; let best = null, b = 1e9; for (const v of this.sim.list) { if (v.T.name !== 'bike' || !this.#free(v, 1) || !this.isLad(v)) continue; const d = hypot(v.x - P.x, v.z - P.z); if (d > 75 || d < 6 || abs(v.y - P.y) > 3 || !this.sim.canSee(v.x, 1, v.z, 1)) continue; if (d < b) { b = d; best = v; } }
    if (best) { this.now = { v: best, t: 0, T: 2.6 + 3.2 * random(), w: 0 }; this.sim.onHonk?.(best); this.ctx.events.emit('moment', { kind: 'lad', x: best.x, z: best.z }); }
  }
  /** somebody at the roadside has something to say about it */
  #answer(v) { const L = this.ctx.modules.traffic?.life?.walk ?? [], say = this.ctx.modules.talk?.say; if (!say) return; let best = null, b = 22; for (const w of L) { if (w.down || w.dog) continue; const d = hypot(w.x - v.x, w.z - v.z); if (d < b) { b = d; best = w; } } if (best) say(best, 'ladsee', { rank: 2, face: true, act: random() < 0.5 ? 'wave' : undefined }); }
}
