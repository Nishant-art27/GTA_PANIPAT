// The rim of the map. Where a bigger mapped road ends stand a board and barricades (seema() in world/landmarks_sights.js); here is the friendly word to who wants to go on, and to who has got lost in the fields. Nothing holds anybody back.
import { ENDS } from '../world/landmarks_list.js';
const { sin, cos, abs, hypot } = Math;
export function create(ctx, all) {
  const P = ctx.player, [x0, z0, x1, z1] = ctx.data.meta.bounds, home = ctx.data.meta.spawn; let look = 1, wait = 0, far = 0;
  const say = text => { wait = 50; ctx.events.emit('toast', { text, ms: 9000, icon: 'uturn', action: ['Wapas chalo', () => ctx.modules.ui?.go?.(home.x, home.z, 'Panipat')] }); };
  /** the closed end the rider is heading for: at most 60 m before it or 80 m behind it */
  const end = () => ENDS.find(([x, z, a, w]) => { const dx = P.pos.x - x, dz = P.pos.z - z; if (abs(dx) > 100 || abs(dz) > 100) return false; const v = dx * sin(a) + dz * cos(a); return v > -60 && v < 80 && abs(dx * cos(a) - dz * sin(a)) < w / 2 + 25 && P.vel.x * sin(a) + P.vel.z * cos(a) > 1; });
  return { say, update(dt) {
    wait -= dt; if ((look -= dt) > 0) return; look = 0.5; if (wait > 0) return; const foot = P.mode === 'walk', x = P.pos.x, z = P.pos.z, back = foot ? 'Wapas mud lo.' : 'Gaadi ghuma lo.';
    if (end()) return say('Panipat ki seema yahin tak hai. ' + back);
    // out in the fields: outside of the town, going away from it, no road within 300 m (looked up every five seconds)
    if (x > x0 && x < x1 && z > z0 && z < z1 || (far += 0.5) < 5) return; far = 0; if (hypot(P.vel.x, P.vel.z) < 1 || P.vel.x * x + P.vel.z * z < 0 || ctx.ground.nearest(x, z, 300)) return; say('Aage sirf khet hain, Panipat peeche reh gaya. ' + back);
  } };
}
