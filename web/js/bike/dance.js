// The player dances on foot: five steps everybody knows from a wedding procession. walk.js calls pose() after its own pose and before the bones are set; k = how much of the dance is in the body, so it comes and goes softly.
// The feet stay on the road (ankle targets), the hands are targets as well, so nothing slides. Beats are counted, not seconds: whoever knows the music sets bps.
//   walker.dance = createDance(); .on, .move (0..4), .bps, .next(), .start(move), .stop(), .k
import { euler, newPose, mixPose } from './rider.js';
const { sin, cos, abs, max, min, floor, PI } = Math, soft = t => t * t * (3 - 2 * t), clamp = (v, a, b) => v < a ? a : v > b ? b : v, frac = v => v - floor(v);
export const MOVES = ['Bhangra', 'Naagin dance', 'Patang', 'Thumka', 'Balle balle'], EACH = 16; // beats until the next step comes by itself
/** pelvis x y z, turns of pelvis, spine, chest, head [x, y, z]; arms and legs come after it */
const trunk = (o, p, qp, qs, qc, qh) => { o.pelvis.set(p[0], 0.95 + p[1], 0.005 + p[2]); euler(o.qp, ...qp); euler(o.qs, ...qs); euler(o.qc, ...qc); euler(o.qh, ...qh); };
const arm = (o, i, x, y, z, px, py, pz, rx = 0, ry = 0, rz = 0) => { const a = o.arms[i]; a.wrist.set(x, y, z); a.pole.set(px, py, pz); euler(a.q, rx, ry, rz); };
const leg = (o, i, x, y, z, rx = 0, ry = 0, out = 0.25) => { const s = i ? 1 : -1, l = o.legs[i]; l.ankle.set(s * 0.105 + x, 0.09 + y, 0.03 + z); l.pole.set(s * out, 0, -1); euler(l.q, rx, s * -ry, 0); };
const hop = b => abs(sin(PI * b)), side = b => sin(PI * b); // one bounce for each beat; from left to right in two
const STEPS = [
  // Bhangra: both arms up, hands screwing in light bulbs, one knee after the other, shoulders going
  (o, b) => { const h = hop(b), w = side(b), foot = floor(b) & 1, up = sin(PI * frac(b)), sh = sin(2 * PI * b) * 0.10; trunk(o, [0.035 * w, -0.045 + 0.075 * h, 0], [-0.05, 0.10 * w, -0.05 * w], [-0.03, 0.04 * w, 0.03 * w], [0.05, -0.12 * w, sh], [-0.08 + 0.10 * h, 0.10 * w, -0.07 * w]);
    for (const i of [0, 1]) { const s = i ? 1 : -1, tw = sin(4 * PI * b + i) * 0.9; arm(o, i, s * (0.33 + 0.05 * cos(2 * PI * b)), 1.80 + 0.07 * h, -0.10, s, -0.35, 0.10, PI * 0.97, tw, s * 0.12); leg(o, i, s * 0.05, i === foot ? 0.05 * h + 0.24 * up : 0.05 * h, i === foot ? -0.17 * up : 0.02, i === foot ? -0.35 * up : 0, 0.22, 0.55); } },
  // Naagin: both hands make the hood of the cobra over the head, the whole body sways and goes down and up again
  (o, b) => { const w = sin(PI * b * 0.5), v = sin(PI * b * 0.5 - 0.7), low = 0.13 + 0.10 * sin(PI * b * 0.25), nod = sin(PI * b); trunk(o, [0.10 * w, -low, 0.03], [0.05, 0.25 * w, 0.10 * w], [-0.10, 0.12 * v, -0.18 * w], [-0.10, 0.18 * v, -0.20 * v], [0.10 + 0.14 * nod, 0.35 * v, 0.16 * v]);
    const x = -0.13 * v + 0.08 * w, y = 1.88 - low + 0.03 * nod, z = -0.17 - 0.05 * nod; for (const i of [0, 1]) { const s = i ? 1 : -1; arm(o, i, x + s * 0.042, y, z, s, -0.1, 0.15, PI * 0.74 + 0.28 * nod, s * 0.35, -s * 0.10); leg(o, i, s * 0.10, 0, i ? -0.05 : 0.07, 0, 0.35, 0.75); } },
  // Patang: one hand lets the kite go up, the other one pulls the string in, eyes in the sky
  (o, b) => { const h = hop(b), w = sin(PI * b * 0.5), pull = soft(0.5 - 0.5 * cos(PI * b)); trunk(o, [0.03 * w, -0.04 + 0.045 * h, 0], [0.05, 0.16 * w, 0.03 * w], [0.06, 0.08, 0], [0.10, -0.18 + 0.22 * pull, 0.05 * w], [0.42, -0.10 + 0.12 * w, 0.05 * w]);
    arm(o, 1, 0.24, 1.86 + 0.05 * h, -0.30, 1, -0.3, 0.1, PI * 0.92, 0.4 * w, 0.1); arm(o, 0, -0.16 - 0.05 * pull, 1.62 - 0.52 * pull, -0.36 + 0.14 * pull, -1, -0.5, 0.2, PI * (0.80 - 0.32 * pull), -0.5, -0.1); for (const i of [0, 1]) { const up = i === (floor(b) & 1) ? sin(PI * frac(b)) : 0; leg(o, i, (i ? 1 : -1) * 0.05, 0.04 * h + 0.09 * up, -0.05 * up, -0.2 * up, 0.25, 0.4); } },
  // Thumka: one hand behind the head, the other on the hip, and the hip goes
  (o, b) => { const w = side(b), h = hop(b), q = floor(b / 8) & 1, d = q ? -1 : 1; trunk(o, [0.085 * w, -0.05 - 0.02 * h, 0.01], [0.02, 0.10 * w * d, -0.17 * w], [0.02, -0.06 * w, 0.17 * w], [0.05, -0.10 * w, 0.06 * w], [-0.03, 0.22 * w, -0.14 * w]);
    const up = q ? 0 : 1, su = up ? 1 : -1; arm(o, up, su * 0.17 + 0.03 * w, 1.63 + 0.02 * h, 0.06, su, 0.25, -0.15, PI * 0.88, su * 0.2, -su * 0.85); arm(o, 1 - up, -su * 0.225 + 0.075 * w, 1.03, -0.04, -su, 0.05, 0.75, 0.55, 0, su * 0.95); for (const i of [0, 1]) { const s = i ? 1 : -1, r = max(0, -s * w); leg(o, i, s * 0.03, 0.035 * r, -0.03 * r, -0.30 * r, 0.20, 0.5); } },
  // Balle balle: one finger to the sky, then the other one, on one leg, shoulders up and down
  (o, b) => { const h = hop(b), n = floor(b / 2) & 1, t = frac(b / 2), to = soft(clamp(t * 4, 0, 1)), a = n ? to : 1 - to, w = 2 * a - 1; trunk(o, [0.055 * w, -0.03 + 0.09 * h, 0], [-0.04, 0.22 * w, -0.06 * w], [0, 0.06 * w, 0.07 * w], [0.03, -0.10 * w, 0.10 * sin(2 * PI * b)], [0.10, -0.16 * w, 0.10 * w]);
    for (const i of [0, 1]) { const s = i ? 1 : -1, u = i ? a : 1 - a, lift = u; arm(o, i, s * (0.46 - 0.24 * u), 1.18 + 0.74 * u + 0.05 * h, -0.20 + 0.10 * u, s, -0.35, 0.25, PI * (0.55 + 0.42 * u), 0.5 * sin(4 * PI * b), s * 0.15); leg(o, i, s * 0.04, 0.07 * h + 0.20 * (1 - lift), -0.13 * (1 - lift), -0.25 * (1 - lift), 0.25, 0.55); } }];
export function createDance() {
  const A = newPose(), B = newPose(); let was = -1, mix = 1, since = 0;
  const S = { on: false, move: 0, k: 0, beat: 0, bps: 1.65, turn: 0, auto: true, name: () => MOVES[S.move],
    start(m = 0) { S.on = true; S.move = m; S.auto = true; was = -1; mix = 1; since = 0; S.beat = floor(S.beat) + frac(S.beat); },
    /** the next step. byHand: he chose it, so it stays longer */
    next(byHand) { was = S.move; mix = 0; S.move = (S.move + 1) % MOVES.length; since = byHand ? -EACH : 0; return S.name(); }, stop() { S.on = false; },
    pose(P, dt, free) { // free 0..1: he stands on the ground and does not walk
      S.k = clamp(S.k + (S.on ? 2.6 : -4) * dt, 0, 1); if (!S.k) return; const db = S.bps * dt; S.beat += db; since += db; if (S.on && since > EACH) S.next(false); mix = min(1, mix + dt * 2.2); STEPS[S.move](A, S.beat); if (mix < 1 && was >= 0) { STEPS[was](B, S.beat); mixPose(A, B, A, soft(mix)); } mixPose(P, P, A, soft(S.k) * free);
    } };
  return S;
}
