// The example of data/work/flow/ROOMS_API.md: a hall with stairs, two escalators and two floors above, with people who walk, sit down, work. No house of the city has it; pipeline/check_rooms.mjs and the tests walk through it.
import { WALL } from './rooms.js';
export function demo(P, K) {
  const { W, D } = P, F = WALL; K.look(P, 'marble granite', [[0xefe7d6, 0xefe7d6]], { top: 'pop' }); P.light('panel');
  // up: stairs along the left wall, escalators in the middle
  const a = P.flight('stairs', 0.62, F + 2.0, 2, 1.1, { wall: 'l' }), b = P.flight('escalator', W * 0.5 - 0.6, D - 1.6, 0, 1.0), c = P.flight('escalator', W * 0.5 + 0.6, D - 1.6, 0, 1.0, { down: true });
  P.put('reception', W - 2.2, D - 1.3, 0, 2.2, 0.7, 1.1, { must: true }); P.person('office', W - 2.2, D - 0.65, 0, { who: 'receptionist' });
  const chair = P.put('chair', W - 0.5, F + 2.5, 3, 0.5, 0.5, 0.85); // a chair somebody really sits down on
  P.person('man2', W - 1.6, F + 2.2, 0, { who: 'guest', job: [['sit', W - 0.5, F + 2.5, 3, 0.45], ['do', 'phone', 6], ['go', W - 1.8, D - 2.2, 2], ['do', 'talk', 5], ['go', W - 1.6, F + 1.6, 0], ['wait', 3]] }); void chair;
  P.person('worker', W * 0.5, F + 1.7, 1, { who: 'worker', job: [['do', 'sweep', 5], ['roam', 1]] }); P.use('lamp', W - 0.1, F + 1.0, 'Lights'); P.use('fan', W - 0.1, F + 1.5, 'Fan'); P.fans(2);
  const upper = (Q, k) => { K.look(Q, 'white', [[0xe6eef4, 0x3f7fb8]]); Q.light('panel'); if (k < 2 && a) Q.flight('stairs', a.u, a.d, a.t, a.w, { over: a, wall: 'l' }); Q.row(0, 'bench3', 1.6, W - 1.6, 1.6, 0.55, 0.8); Q.person('saree', W - 1.2, D * 0.4, 3, { who: 'guest', job: [['roam', 3]] }); if (k < 2) Q.storey(R => upper(R, k + 1)); };
  if (a || b || c) P.storey(Q => upper(Q, 1));
}
