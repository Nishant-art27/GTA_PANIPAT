// Plans of my own for some trades (rooms.js takes them over its own ones): places to eat where one can sit down (dukaan_mez.js), and a hotel with rooms upstairs. What a room is made of: rooms.js; storeys: data/work/flow/ROOMS_API.md. All of it imagined.
import { EXTENT } from './room_extent.js';
const F = 0.28, { max, floor } = Math; // F = thickness of the front wall (WALL in rooms.js)
/** every free chair at a table and every stool at a board can be sat on: use = { u, d: the seat, t: where he looks, tu, td, th: the place of the plate } */
export function seats(P) {
  const R = P.reach(), way = (u, d) => { for (const q of [0.45, 0.65, 0.85]) for (let a = 0; a < 12; a++) if (R.at(u + q * Math.cos(a * 0.5236), d + q * Math.sin(a * 0.5236))) return true; return false; }; if (!R.n) return; let n = 0; // only seats one gets to, twelve at most
  for (const it of [...P.items]) if (n > 11 || !/^(chair|stool)$/.test(it.n) || !way(it.u, it.d)) continue; else if (it.n === 'chair' && it.o.of) { n++; const T = it.o.of, s = it.t === 2 ? -1 : 1; P.use('mez', it.u, it.d, 'Baitho', { r: 1.25, t: it.t, tu: it.u, td: T.d + s * 0.19, th: 0.76, seat: 0.45 }); } else if (it.n === 'stool') { n++; const l = it.u < P.W / 2; P.use('mez', it.u, it.d, 'Baitho', { r: 1.1, t: l ? 3 : 1, tu: l ? 0.24 : P.W - 0.24, td: it.d, th: 0.96, seat: 0.45 }); }
}
const eat = o => (P, K) => { K.dining(P, o); seats(P); };
/** lobby below, two or three rooms on every floor above: stairs on the left, a corridor beside them, beds one can sleep in with the key of the reception (dukaan_mez.js) */
function hotel(P, K) {
  const a = P.W > 5.2 && P.D > 7 ? P.flight('stairs', 0.62, F + 1.9, 2, 1.1, { wall: 'l' }) : null; K.lobby(P); if (!a) return;
  const floorOf = (Q, k) => {
    const { W, D } = Q, c = 2.45, m = max(1, floor((D - F) / 3.4)), L = (D - F) / m; K.look(Q, 'tile beige', [[0xefe4cf, 0x9a6b42]]); Q.lampAt('bulb', 1.5, D / 2); Q.person('worker', 1.85, D * 0.62, 0, { who: 'waiter', job: [['do', 'sweep', 6], ['roam', 2]] }); if (k < 2) Q.flight('stairs', a.u, a.d, a.t, a.w, { over: a, wall: 'l' });
    const doors = []; for (let i = 0; i < m; i++) doors.push([F + L * i + 0.35, F + L * i + 1.25]); Q.part('d', c, F, D, doors); for (let i = 1; i < m; i++) Q.part('u', F + L * i, c, W);
    for (let i = 0; i < m; i++) { const d0 = F + L * i, u = W - 1.08, b = Q.put('bed', u, d0 + L - 0.95, 3, 1.6, 2.0, 0.95, { must: !i }); Q.lampAt('bulb', (c + W) / 2, d0 + L / 2); if (!b) continue; Q.use('bistar', u - 1.0, d0 + L - 0.95, 'So jao', { r: 1.5, no: k * 100 + i + 1 }); (Q.goals ??= []).push([[u - 1.4, d0 + L - 0.95], [u - 1.4, d0 + L - 1.2], [u - 1.5, d0 + 1.0]]); Q.put('chair', c + 0.35, d0 + L * 0.5, 1, 0.5, 0.5, 0.85); Q.back(3, 'tvunit', d0 + 0.85, 1.1, 0.42, 1.2); if (W - c > 3) Q.put('almirah', c + 0.75, d0 + L - 0.34, 0, 0.95, 0.55, 1.95); }
    if (k < 2) Q.storey(R => floorOf(R, k + 1));
  };
  P.storey(Q => floorOf(Q, 1));
}
/** the room of a small doctor: a narrow desk at one wall, the couch with its curtain at the other, in front of them the cupboard with medicine and a bench with somebody who waits. Larger ones keep the plan of rooms.js */
const cure = (P, K) => {
  const { W, D, r } = P; if (W < 2.35 || W > 3.4 || D < 3.4 || D > 6.4) { K.clinic(P, {}); return; } const [d0, d1] = P.q.door, s = (d0 + d1) / 2 > W / 2 ? 1 : 3, U = q => s === 1 ? q : W - q, near = (n, side, l, w, h, from, to, x) => { for (let d = from; d <= to; d += 0.15) { const it = P.put(n, side === 1 ? w / 2 + 0.03 : W - w / 2 - 0.03, d, side, l, w, h, x); if (it) return it; } return null; };
  K.look(P, 'white tile', [[0xe9efec, 0x2f9a8a], [0xe6eef4, 0x3f7fb8], [0xeef0e4, 0x5a9a4a]], { tile: r() < 0.4 ? 20 : 0 }); P.light('panel'); const w = Math.min(1.3, W - 1.4); K.office(P, U(w / 2 + 0.05), D - 1.3, 0, { must: true, w, guests: false, who: 1, role: 'doctor' }); P.put('hospbed', U(W - 0.44), D - 1.05, 0, 0.8, 1.95, 0.8, { curtain: true });
  near('cabinet', 4 - s, 0.9, 0.4, 1.95, F + 0.55, D - 2.55, { glass: true }) ?? near('cabinet', s, 0.9, 0.4, 1.95, F + 0.55, D - 2.3, { glass: true }); const b = near('bench3', s, 1.1, 0.5, 0.8, F + 0.65, D - 2.3, {}); if (b) P.seated(K.pick(r, ['man2', 'salwar', 'chacha', 'saree', 'sweater']), b.u, b.d, b.t, { seat: 0.45, who: 'patient' }); else P.person(K.pick(r, ['man2', 'salwar', 'chacha']), U(w / 2 + 0.2), D - 2.15, 2, { who: 'patient' });
  P.hang(0, 'board', U(w / 2 + 0.1), 1.42, Math.min(0.9, w), 0.7, { kind: 'health' }); for (const [q, n] of [[s, D * 0.42], [4 - s, D * 0.3]]) if (K.bare(P, q, n, 0.35, 1.45)) { P.hang(q, 'poster', n, 1.4, 0.5, 0.72, { seed: floor(r() * 90) }); break; } P.fans(); K.trifles(P, { many: 2, faith: false, ac: 0.5 });
};
EXTENT.hotel ??= [12, 14, 3];
export const ROOMS = { restaurant: eat({}), dhaba: eat({ dhaba: true, floor: 'redtile cement chips red' }), fastfood: eat({ top: 'white', floor: 'white tile granite', ac: 0.6 }), cafe: eat({ top: 'white', floor: 'white tile granite', ac: 0.6 }), hotel, clinic: cure, lab: cure };
