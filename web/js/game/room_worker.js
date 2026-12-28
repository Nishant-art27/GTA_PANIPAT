// Plans and builds one room after the other, so that the picture never waits. In: { id, q } (see plan() in rooms.js). Out: the arrays for the graphics card and what the game has to know about the room.
import { plan } from './rooms.js';
import { buildRoom } from './room_mesh.js';
import { setGoodsLayer, ROOMS } from './room_things.js';
setGoodsLayer(Math.max(0, ROOMS.indexOf('goods')));
const buf = g => g ? [g.pos.buffer, g.nor.buffer, g.uv.buffer, g.tint.buffer, g.aux.buffer, g.room.buffer, g.idx.buffer] : [], one = o => ({ ...o, of: undefined, o: undefined });
/** way = where one gets on foot from the door, in cells of 10 cm (2 = yes); steps = low platforms one walks up on; the boxes one cannot walk through: [u0, u1, d0, d1, height, number of the person or -1] */
const info = P => ({ W: P.W, D: P.D, H: P.H, base: P.base, level: P.level, kind: P.kind, calm: !!P.calm, spawn: P.spawn, solids: P.solids.filter(s => !s[6] || s[6] === 'leaf').map(s => [...s.slice(0, 5), s[5]?.m ? P.people.indexOf(s[5]) : -1]), steps: P.items.filter(i => i.n === 'platform').map(i => [...i.f, i.h]), holes: P.holes, flights: P.flights.map(f => ({ ...f, solid: undefined })),
  uses: P.uses.map(one), zones: (P.rooms ?? []).map(z => ({ ...z, person: P.people.indexOf(z.person), teacher: P.people.indexOf(z.teacher) })), people: P.people.map(one), cars: P.cars.map(one), look: P.look, lamps: P.lamps, near: !!P.near, open: P.q.open, door: P.q.door, fan: P.fan ?? 0, area: P.way.area, way: { n: P.way.nu, g: P.way.grid }, gaze: P.gazeAt ?? 0, more: P.more });
onmessage = ({ data: { id, q } }) => {
  try {
    const t = performance.now(), P = plan(q); if (!P.ok) { postMessage({ id, bad: 'no way in' }); return; } const L = []; for (let Q = P; Q; Q = Q.next) L.push(Q); const R = L.map(info);
    // the ground floor first, with the numbers of all storeys, so that one can go in; the pictures of the storeys above follow one by one
    L.forEach((Q, k) => { const m = buildRoom(Q); postMessage({ id, storey: k, of: L.length, ms: performance.now() - t, main: m.main, glass: m.glass, ...(k ? {} : { q, room: { ...R[0], up: R.slice(1) } }) }, [...buf(m.main), ...buf(m.glass)]); });
  } catch (e) { postMessage({ id, error: String(e?.stack || e) }); }
};
