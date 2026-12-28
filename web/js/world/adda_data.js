// The yards of the gangs. INVENTED, all six: they stand on open ground (no house within 26 m, no place of worship, school or hospital within 120 m; searched with data/work/team/main/tests/adda_spots.js) and stand for no firm and nobody there. No three.js: used by the builder (landmarks_adda.js, a worker) and by the game (game/gang.js).
// Local frame of a yard: z points to the road, x to the right of whoever looks from the road into the yard is -x .. so: world = (x + u cos a + v sin a, z - u sin a + v cos a) with u, v = local x, z. The gate is at v = 18.
export const HALF = 18, YARDS = [
  { id: 'kabaad', x: 581, z: 4512, rx: 610, rz: 4513, gang: 'jagga', name: 'Kabaad Adda', hi: 'कबाड़ अड्डा', kind: 'junk', men: 5, pay: 2500, seed: 11 },
  { id: 'gitti', x: 866, z: -3470, rx: 866, rz: -3500, gang: 'bijli', name: 'Gitti Plant', hi: 'गिट्टी प्लांट', kind: 'gravel', men: 6, pay: 3500, seed: 23 },
  { id: 'bhatta', x: 2440, z: 3035, rx: 2429, rz: 3062, gang: 'jagga', name: 'Purana Bhatta', hi: 'पुराना भट्ठा', kind: 'kiln', men: 6, pay: 3500, seed: 37 },
  { id: 'tubewell', x: -353, z: 6193, rx: -340, rz: 6219, gang: 'bijli', name: 'Tubewell Adda', hi: 'ट्यूबवेल अड्डा', kind: 'well', men: 7, pay: 4500, seed: 41 },
  { id: 'truck', x: 3526, z: -1362, rx: 3545, rz: -1339, gang: 'jagga', name: 'Truck Yard', hi: 'ट्रक यार्ड', kind: 'truck', men: 8, pay: 5500, seed: 59 },
  { id: 'kothi', x: -4516, z: 1723, rx: -4526, rz: 1695, gang: 'bijli', name: 'Bijli ki Kothi', hi: 'बिजली की कोठी', kind: 'last', men: 9, pay: 9000, seed: 71 },
]; for (const y of YARDS) y.a = Math.atan2(y.rx - y.x, y.rz - y.z);
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const toWorld = (y, u, v) => [y.x + u * Math.cos(y.a) + v * Math.sin(y.a), y.z - u * Math.sin(y.a) + v * Math.cos(y.a)];
/** what stands in the yard: [kind, u, v, turn, half width, half depth, height]. One can crouch behind everything of 0.9 m and more */
export function things(y) {
  const R = rng(y.seed), L = [], SETS = { junk: ['wreck', 'drums', 'tyres', 'wreck', 'scrap', 'drums'], gravel: ['heap', 'pipe', 'bags', 'heap', 'drums', 'bags'], kiln: ['bricks', 'bricks', 'bags', 'bricks', 'wreck', 'bricks'], well: ['pipe', 'bags', 'drums', 'crates', 'bricks', 'pipe'], truck: ['crates', 'tyres', 'wreck', 'crates', 'drums', 'tyres'], last: ['bags', 'crates', 'wreck', 'bags', 'bricks', 'drums'] }[y.kind], SIZE = { wreck: [0.85, 1.9, 1.35], drums: [0.95, 0.62, 0.92], tyres: [0.9, 0.55, 1.05], scrap: [1.5, 1.1, 1.3], heap: [1.9, 1.7, 1.5], pipe: [1.6, 0.6, 1.2], bags: [1.5, 0.45, 1.05], bricks: [1.3, 0.6, 1.15], crates: [1.0, 0.7, 1.25] };
  // three rows from the gate to the shed, so that one can work one's way forward
  for (const [v, us] of [[11, [-11, -3.5, 5, 12.5]], [4, [-13, -6.5, 1.5, 9]], [-3.5, [-10, -2, 6, 13]]]) for (const u of us) { const k = SETS[Math.floor(R() * SETS.length)], s = SIZE[k], turn = k === 'wreck' ? R() * 3.14 : (R() - 0.5) * 0.9; L.push([k, u + (R() - 0.5) * 2, v + (R() - 0.5) * 2.4, turn, ...s]); } return L;
}
/** where the men stand when nothing happens: [u, v, look (local angle), habit] */
export const POSTS = [[-4.4, 15.2, 0, 'folded'], [4.6, 14.8, 0.2, 'hips'], [-12, 7.5, 0.9, 'phone'], [10.5, 6.8, -0.8, ''], [-3, -7, 0.2, 'talk'], [0.6, -7.6, -0.4, ''], [8, -7, 0, 'back'], [-9, -8.5, 0.4, ''], [3.4, -10.5, 0, 'folded'], [13.5, 0.5, -1.2, 'call']];
export const yardAt = (x, z, r = 0) => YARDS.find(y => Math.hypot(y.x - x, y.z - z) < HALF * 1.42 + r) ?? null;
