// Shops and signboards of the whole city, from ctx.data.places (real names, real positions, true width and depth) and the owner's own boards (edits 'sign').
// Workers: layout, geometry, painting (shops-worker.js). This file: streaming, materials, night light, edits. ctx.modules.shops = {update, at(x,z,r)}
import * as THREE from 'three';
import { SignCache } from './shops-signs.js';
import { shopMaterial, shopShadow } from './shops-mat.js';
import { isShut } from './shops-hours.js';
import { createRooms } from './shops-rooms.js';
import { Street } from './shops-street.js';
import { toHindi } from './shops-data.js';
import { known } from './shops-open.js';
import { parking } from '../traffic/parking.js';
const RADIUS = 600, LODS = [105, 350, 600];
class Pool { // identical workers, the least busy one gets the job; urgent ones jump the queue
  constructor(n) { this.id = 0; this.wait = new Map(); this.q = []; this.w = Array.from({ length: n }, () => { const w = new Worker(new URL('./shops-worker.js', import.meta.url), { type: 'module' }); w.load = 0; w.onmessage = e => { const { job, r, error } = e.data, p = this.wait.get(job); this.wait.delete(job); w.load--; if (error) { console.error('shops worker:', error); p?.(null); } else p?.(r); this.#next(); }; w.onerror = e => console.error('shops worker failed:', e.message, e.filename, e.lineno); return w; }); }
  all(msg) { return Promise.all(this.w.map(w => this.#send(w, msg))); }
  run(msg, pri = 1) { return new Promise(ok => { this.q.push({ msg, pri, ok }); this.#next(); }); }
  #next() { while (this.q.length) { const w = this.w.reduce((a, b) => b.load < a.load ? b : a); if (w.load >= 2) return; let k = 0; for (let i = 1; i < this.q.length; i++) if (this.q[i].pri > this.q[k].pri) k = i; const j = this.q.splice(k, 1)[0]; this.#send(w, j.msg).then(j.ok); } }
  #send(w, msg, tr = []) { const job = ++this.id; w.load++; return new Promise(ok => { this.wait.set(job, ok); w.postMessage({ ...msg, job }, tr); }); }
}
let early = null;
/** main.js calls this before any module is created: the worker reads the city and the painters draw rooms and goods while the other modules start */
export function prepare(ctx) { return early = open(ctx); }
async function open(ctx) { // neither the scene nor another module is needed here
  const { buildings: B, roads, places } = ctx.data, cores = navigator.hardwareConcurrency || 4, pool = new Pool(1), painters = new Pool(cores >= 6 ? 2 : 1); // one worker knows the city, the others only paint
  // roads as plain numbers: ax az bx bz halfwidth y0 y1
  let n = 0; for (const e of roads.edges) if (!/construction|proposed/.test(e.cls)) n += e.pts.length / 3 - 1; const segs = new Float32Array(n * 7); let o = 0;
  for (const e of roads.edges) { if (/construction|proposed/.test(e.cls)) continue; const p = e.pts, hw = e.w / 2; for (let k = 0; k + 5 < p.length; k += 3) { segs[o++] = p[k]; segs[o++] = p[k + 2]; segs[o++] = p[k + 3]; segs[o++] = p[k + 5]; segs[o++] = hw; segs[o++] = p[k + 1]; segs[o++] = p[k + 4]; } }
  const FALLBACK = { 4: 'factory', 5: 'school', 6: 'hospital', 7: 'temple', 8: 'mosque', 9: 'gurudwara', 10: 'office', 12: 'hotel' };
  const extras = () => { // the owner's boards, and buildings the owner gave a name
    const L = ctx.edits.all('sign').map(([k, s]) => ({ id: 'edit:' + k, edit: true, cat: '', conf: 1, addr: '', brand: '', floor: 0, e: -1, b: -1, t0: undefined, t1: undefined, grp: 'shop', ...s }));
    for (const [k, r] of ctx.edits.all('building')) if (r.name && !r.hidden) for (const i of ctx.edits.indices?.(k) ?? []) { const e = B.front[i] === 255 ? 0 : B.front[i], a = B.start[i], c = B.start[i + 1] - a, v = a + e, w = a + (e + 1) % c, x0 = B.xy[2 * v], z0 = B.xy[2 * v + 1], l = Math.hypot(B.xy[2 * w] - x0, B.xy[2 * w + 1] - z0), W = Math.min(l, 6); L.push({ id: 'house:' + k, edit: true, name: r.name, grp: FALLBACK[B.kind[i]] ?? 'landmark', cat: '', conf: 1, addr: '', brand: '', floor: 0, b: i, e, t0: (l - W) / 2, t1: (l + W) / 2, x: (x0 + B.xy[2 * w]) / 2, z: (z0 + B.xy[2 * w + 1]) / 2 }); }
    return L; };
  const norm = t => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ''), areas = new Set((ctx.data.areas?.areas ?? ctx.data.areas ?? []).flatMap?.(a => a.name ? [norm(a.name), norm(toHindi(a.name) || a.name)] : []) ?? []); // 'Vikas Nagar' on the map is a place name, not a shop
  const own = await import('./landmarks_list.js').then(m => m.OWN, () => []); // no boards of mine on the ground of the landmarks
  const slim = places.map(p => ({ id: p.id, area: areas.has(norm(p.name)) && !/store|shop|restaurant|hotel|school|salon|clinic|bank/.test(p.cat), name: p.name, cat: p.cat, grp: p.grp, conf: p.conf, x: p.x, z: p.z, b: p.b, e: p.e, t0: p.t0, t1: p.t1, floor: p.floor, addr: p.addr, brand: p.brand, wd: p.wd, dp: p.dp, hidden: p.hidden }));
  const K = await known(ctx), rows = () => ctx.params.has('norows') ? null : { taken: K.list(), max: ctx.settings.quality === 'low' ? 260 : 700 };
  const [[info], rooms, { props }] = await Promise.all([pool.all({ t: 'init', own, places: slim, extra: extras(), rows: rows(), lanes: K.lanes, segs, b: { xy: B.xy, start: B.start, h: B.h, floors: B.floors, kind: B.kind, front: B.front, edge: B.edge, flags: B.flags, seed: B.seed } }), createRooms(ctx, painters), painters.run({ t: 'props' }, 6)]);
  return { pool, painters, extras, rows, info, rooms, props };
}
export async function create(ctx) {
  const { buildings: B, places } = ctx.data, { pool, painters, extras, rows, info, rooms, props } = await (early ?? open(ctx)), has = new Map(info?.tiles ?? []); early = null;
  const signs = new SignCache(ctx, painters, info?.shared), uniforms = { ...signs.uniforms, uRooms: { value: rooms.texture }, uPx: { value: .001 }, uLampDay: { value: .7 }, uHour: { value: 14.5 } }, mat = shopMaterial(ctx, uniforms), shade = shopShadow(uniforms), live = new Map(), street = new Street(ctx, props, mat); let edited = false, serial = 0;
  const attr = (a, k, norm) => new THREE.BufferAttribute(a, k, norm);
  // near tiles come in pieces of 62.5 m, each in a full and a simple version: full within NEAR metres. The wide shadow map gets only the large parts (awnings, cloths over the lanes, pump roofs, boards on posts): the first g.first corners
  const NEAR = 92, WIDE = 60, sparse = function (r, o, cam, sun) { if (sun.right > WIDE) this.geometry.drawRange.count = this.userData.first; }, whole = function () { this.geometry.drawRange.count = Infinity; };
  const mesh = (g, x0, z0, lod) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', attr(g.pos, 3)); q.setAttribute('normal', attr(g.nor, 4, true)); q.setAttribute('uv', attr(g.uv, 2)); q.setAttribute('tint', attr(g.tint, 4, true)); q.setAttribute('aux', attr(g.aux, 4)); q.setAttribute('room', attr(g.room, 4)); q.setIndex(attr(g.idx, 1)); q.boundingBox = new THREE.Box3(new THREE.Vector3(...g.bb.slice(0, 3)), new THREE.Vector3(...g.bb.slice(3))); q.boundingSphere = q.boundingBox.getBoundingSphere(new THREE.Sphere()); for (const n in q.attributes) q.attributes[n].onUpload(function () { this.array = null; }); const m = new THREE.Mesh(q, mat); m.position.set(x0, 0, z0); m.castShadow = lod === 0; if (lod === 0) m.customDepthMaterial = shade; m.receiveShadow = lod < 2; m.matrixAutoUpdate = false; m.updateMatrix(); m.renderOrder = -1; /* first: hides the house wall behind it before that gets shaded */ return m; };
  ctx.warm?.(mesh({ pos: new Float32Array(9), nor: new Int8Array(12), uv: new Float32Array(6), tint: new Uint8Array(12), aux: new Uint8Array(12), room: new Uint8Array(12), idx: new Uint16Array(3), bb: [0, 0, 0, 0, 0, 0] }, 0, 0, 0)); // a front without size: its shadow has a shader of its own, and a ride may start where no shop is near
  const gone = key => { street.clear(key); ctx.mat.height?.cover('shops:' + key, null); ctx.collision.clearWalls('shops:' + key); ctx.collision.clearWalls('shops-day:' + key); };
  // Every shop has its own hours (shops-hours.js). Goods that are taken in take their collision walls with them; nothing comes back where the rider stands
  const dayWalls = u => { const w = [], a = u.walls, p = ctx.player.pos, h = street.hour(), it = []; u.late = false; for (const o of street.items.get(u.key) ?? []) it[o.i] = o; for (let i = u.fixed, j = 0; i < a.length; i += 6, j += 2) { const n = u.dayOf[j + 1]; if (n < 0 ? isShut(u.dayOf[j], h) : !it[n] || it[n].out) continue; const dx = a[i + 2] - a[i], dz = a[i + 3] - a[i + 1], t = Math.max(0, Math.min(1, ((p.x - a[i]) * dx + (p.z - a[i + 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(a[i] + dx * t - p.x, a[i + 1] + dz * t - p.z) > .9) w.push(...a.slice(i, i + 6)); else u.late = true; } ctx.collision.setWalls('shops-day:' + u.key, w); };
  street.changed = key => { const u = live.get(key); if (u) dayWalls(u); };
  // the light a shop throws on the street goes out with it. By day all are in the list, one does not see them
  const lights = u => { const h = street.hour(), all = ctx.night < .01, L = []; let sum = 7; for (let i = 0; i < u.lit.length; i++) if (all || !isShut(u.lit[i], h)) { sum = (sum * 31 + i) | 0; for (let q = i * 7; q < i * 7 + 7; q++) L.push(u.lights[q]); } if (sum === u.sum) return; u.sum = sum; L.length ? ctx.lightmap.set('shops:' + u.key, L) : ctx.lightmap.clear('shops:' + u.key); };
  let look = 0, tick = 0; const hours = dt => { if (ctx.clock?.run || (look -= dt) > 0) return; look = .5; const h = street.hour(), lamps = tick++ % 6 === 0;
    for (const u of live.values()) { let sum = 7; for (let j = 0; j < u.dayOf.length; j += 2) if (u.dayOf[j + 1] < 0 && !isShut(u.dayOf[j], h)) sum = (sum * 31 + j) | 0; if (sum !== u.out || u.late) { u.out = sum; dayWalls(u); } if (lamps) lights(u); } };
  const close = (u, was) => { const p = ctx.debugCam ? ctx.debugCam.pos : ctx.player.pos; return Math.hypot(Math.max(u.x - p.x, 0, p.x - u.x - 62.5), Math.max(u.z - p.z, 0, p.z - u.z - 62.5)) < NEAR + (was ? 14 : 0); };
  const layer = ctx.chunks.add({ name: 'shops', radius: RADIUS, lods: LODS, parallel: 3,
    // every build has its own tag: the old version of a tile must not take the pictures of the new one with it
    async build({ key, x0, z0 }, lod) { if (!has.has(key) && !edited) return null; const r = await pool.run({ t: 'tile', key, lod }, 3 - lod); if (!r || r.empty || !(r.g?.m || r.cells?.length)) return null; if (r.props?.length) (await parking()).tidy(r); /* no scooter on a zebra */ const tag = key + '#' + ++serial; await signs.add(r.signs, tag, r.specs); let m; if (r.g) m = mesh(r.g, x0, z0, lod); else { m = new THREE.Group(); m.matrixAutoUpdate = false; const add = near => ([k, g]) => { const o = mesh(g, x0, z0, near ? 0 : 1); o.userData = { near, first: g.first, x: x0 + (k % 4) * 62.5, z: z0 + (k >> 2) * 62.5 }; o.castShadow = near || g.first > 0; o.onBeforeShadow = sparse; o.onAfterShadow = whole; o.visible = near === close(o.userData); m.add(o); }; r.cells.forEach(add(true)); r.mid.forEach(add(false)); }
      m.userData = { signs: r.signs, lights: r.lights, lit: r.lit, roofs: r.roofs, props: r.props, walls: r.walls, fixed: r.fixed, dayOf: r.dayOf, lod, key, tag }; return m; },
    swap(m, t) { const u = m.userData, old = live.get(u.key); live.set(u.key, u); ctx.mat.height?.cover('shops:' + u.key, u.roofs); u.props.length ? street.set(u.key, u.props) : street.clear(u.key); ctx.collision.setWalls('shops:' + u.key, u.walls.slice(0, u.fixed)); dayWalls(u); if (old) signs.remove(old.signs, old.tag); u.sum = undefined; lights(u); void t; },
    dispose(m, t) { m.traverse(o => o.geometry?.dispose()); const u = m.userData; if (t.obj === m || !t.obj) { signs.remove(u.signs, u.tag); if (live.get(u.key) === u) live.delete(u.key); ctx.lightmap.clear('shops:' + u.key); gone(u.key); } } });
  ctx.events.on('edit', e => { if (!/^(sign|building|place)$/.test(e.kind)) return; edited = true; const p = e.kind === 'place' && places.find(q => q.id === e.key); pool.all({ t: 'edit', extra: extras(), rows: rows(), ...(p && { place: { id: p.id, name: p.name, grp: p.grp, hidden: p.hidden } }), ...(e.kind === 'building' && { h: B.h, floors: B.floors, kind: B.kind }) }); grid = null; });
  // places near a point, nearest first
  let grid = null; const at = (x, z, r = 30) => { if (!grid) { grid = new Map(); for (const p of [...places.filter(q => !q.hidden), ...ctx.edits.all('sign').map(([k, s]) => ({ id: 'edit:' + k, cat: '', addr: '', brand: '', grp: 'shop', edit: true, ...s }))]) { const k = Math.floor(p.x / 50) * 100003 + Math.floor(p.z / 50); (grid.get(k) ?? grid.set(k, []).get(k)).push(p); } } const out = []; for (let a = Math.floor((x - r) / 50); a <= Math.floor((x + r) / 50); a++) for (let b = Math.floor((z - r) / 50); b <= Math.floor((z + r) / 50); b++) for (const p of grid.get(a * 100003 + b) ?? []) { const d = Math.hypot(p.x - x, p.z - z); if (d <= r) out.push([d, p]); } return out.sort((a, b) => a[0] - b[0]).map(a => a[1]); };
  // which pieces of the near tiles are shown in full
  let wait = 0; const pieces = dt => { if ((wait -= dt) > 0) return; wait = .15; for (const g of layer.group.children) for (const o of g.children) o.visible = o.userData.near === close(o.userData, o.visible === o.userData.near); };
  let ready = false; ctx.events.on('ready', () => { ready = true; }); const size = new THREE.Vector2();
  return { at, pool, signs, street, info, material: mat, live,
    update(dt) { uniforms.uHour.value = street.hour(); pieces(dt); hours(dt); ctx.renderer.getDrawingBufferSize(size); uniforms.uPx.value = 2 * Math.tan(ctx.camera.fov * Math.PI / 360) / Math.max(size.y, 1); street.update(dt, ctx.camera.position); signs.update(dt, ctx.camera, ctx.debugCam ? { x: 0, z: 0 } : ctx.player.vel, !ready); } };
}
