// Buildings of the whole city. Three rings: near (0-120 m, full 3D facades, cells of 62.5 m), far (tiles with simple walls and windows), shell (skyline).
// All geometry is made in workers (buildings_worker.js), one material draws everything (buildings_shader.js).
import * as THREE from 'three';
import { bytes } from '../core/pack.js';
import { awake, facadeMaterials } from './buildings_shader.js';
import { known } from './shops-open.js';
const TILE = 250, SUB = 4, CS = TILE / SUB;
const RING = { high: { near: 125, split: 190, far: 330, shell: 1500, tex: 512, relief: 256 }, medium: { near: 95, split: 160, far: 270, shell: 1200, tex: 512, relief: 256 }, low: { near: 60, split: 125, far: 190, shell: 850, tex: 256, relief: 256 } };
const POSH = /model town|sector (6|7|9|10|11|12|18)\b|sushant|tdi city|yamuna enclave|vrinda/i, OLD = /pachranga|insar|subhash baz|amar bhawan|sethi chowk|chadau|khatik/i, IND = /industrial|sector 25|sector 29|sugar mill|fertili/i;
class Pool { // geometry workers, nearest work first
  constructor(n, init) { this.q = []; this.id = 0; this.wait = new Map(); this.w = Array.from({ length: n }, () => { const w = new Worker(new URL('./buildings_worker.js', import.meta.url), { type: 'module' }); w.busy = true; w.onmessage = e => this.#got(w, e.data); w.onerror = e => console.error('buildings worker:', e.message, e.filename, e.lineno); w.postMessage(init); return w; }); }
  #got(w, m) { if (m.warn) return console.warn('buildings:', m.warn); if (m.op === 'ready') { w.busy = false; return this.#next(); } w.busy = false; const p = this.wait.get(m.id); this.wait.delete(m.id); this.#next(); if (p) m.error ? p.no(new Error(m.error)) : p.ok(m); else if (m.error) console.error('buildings worker:', m.error); }
  #next() { for (const w of this.w) { if (w.busy || !this.q.length) continue; let b = 0; for (let i = 1; i < this.q.length; i++) if (this.q[i].pri < this.q[b].pri) b = i; const j = this.q.splice(b, 1)[0]; w.busy = true; w.postMessage(j.msg); } }
  run(msg, pri) { return new Promise((ok, no) => { const id = ++this.id; this.wait.set(id, { ok, no }); this.q.push({ msg: { ...msg, id }, pri }); this.#next(); }); }
  all(msg) { for (const w of this.w) w.postMessage(msg); }
}
async function loadTextures(ctx, size, sizeB) {
  const buf = await bytes('assets/buildings/facade.bin.gz'); return new Promise((ok, no) => {
    const w = new Worker(new URL('./buildings_tex.js', import.meta.url), { type: 'module' }); w.onerror = e => no(new Error(e.message)); w.postMessage({ buf, size, sizeB }, [buf]);
    w.onmessage = ({ data: d }) => { w.terminate(); if (d.error) return no(new Error(d.error)); const n = d.layers.length, an = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
      const mk = (a, srgb, s) => { const t = new THREE.DataArrayTexture(a, s, s, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = an; t.needsUpdate = true; ctx.renderer.initTexture(t); t.image.data = null; return t; };
      const N = new THREE.DataTexture(d.noise, 256, 256); N.wrapS = N.wrapT = THREE.RepeatWrapping; N.magFilter = THREE.LinearFilter; N.minFilter = THREE.LinearMipmapLinearFilter; N.generateMipmaps = true; N.needsUpdate = true; ok({ A: mk(d.A, true, d.size), B: mk(d.B, false, d.sizeB), N, layers: d.layers }); };
  });
}
let early = null; const pictures = ctx => loadTextures(ctx, (RING[ctx.settings.quality] || RING.high).tex, +ctx.params.get('relief') || (RING[ctx.settings.quality] || RING.high).relief);
/** main.js calls this before any module is created: the facade pictures are unpacked while the other modules start */
export function prepare(ctx) { return early = pictures(ctx); }
export async function create(ctx) {
  const T0 = performance.now();
  const B = ctx.data.buildings, R = { ...(RING[ctx.settings.quality] || RING.high) }, by = new Map(); for (let i = 0; i < B.tiles.length; i += 4) by.set(B.tiles[i] + ',' + B.tiles[i + 1], B.tiles[i + 3]);
  const tex = await (early ?? pictures(ctx)), mat = facadeMaterials(ctx, tex), texMs = performance.now() - T0;
  // what the workers need to know
  const roads = []; for (const e of ctx.data.roads.edges) { const p = e.pts; if (/foot|path|steps|construction/.test(e.cls)) continue; for (let k = 0; k + 5 < p.length; k += 3) if (p[k + 1] < 2.5) roads.push(p[k], p[k + 2], p[k + 3], p[k + 5], e.w / 2); }
  const zones = []; for (const a of ctx.data.areas) { const type = /fertili|thermal|refiner/i.test(a.name) ? 'nfl' : POSH.test(a.name) ? 'posh' : OLD.test(a.name) ? 'old' : IND.test(a.name) && a.kind !== 'residential' ? 'ind' : a.kind === 'village' ? 'rural' : null; if (!type) continue; const poly = a.poly || [a.x - 450, a.z - 450, a.x + 450, a.z - 450, a.x + 450, a.z + 450, a.x - 450, a.z + 450]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); z0 = Math.min(z0, poly[i + 1]); z1 = Math.max(z1, poly[i + 1]); } zones.push({ type, poly, x0, x1, z0, z1 }); }
  const shops = await known(ctx), spots = shops.spots, pl = shops.list(); // where the shops module puts a shop the wall stays open
  const { xy, start, h, floors, kind, front, roof, flags, tint, roofTint, seed, edge, tiles, zone } = B; const pool = new Pool(ctx.settings.quality === 'low' ? 1 : 2, { op: 'init', data: { xy, start, h, floors, kind, front, roof, flags, tint, roofTint, seed, edge, tiles, zone }, places: pl, rows: !ctx.params.has('norows') && !ctx.params.get('skip')?.split(',').includes('shops'), lanes: shops.lanes, zones, roads: Float32Array.from(roads), names: tex.layers.map(l => l.name), sizes: tex.layers.map(l => l.size) });
  // ---- meshes
  const box = new THREE.Box3(), group = new THREE.Group(); group.name = 'buildings:near'; group.matrixAutoUpdate = false; ctx.scene.add(group);
  // first frame: draw even if out of view, so the upload happens now and not in the middle of a bend
  const warm = function () { this.frustumCulled = true; this.onAfterRender = THREE.Object3D.prototype.onAfterRender; };
  // Shadows: the closest cascade uses the detailed cells, the 45 m one leaves out what is narrower than 9 cm (two of its pixels, half of all triangles), the wide one (every wall within 150 m) takes the simple version of the same cell. `hush` = draw nothing in this pass
  const hush = o => { o.geometry.drawRange.count = 0; }, loud = o => { o.geometry.drawRange.count = Infinity; }, WIDE = 60, CLOSE = 20;
  const nearShadow = function (r, o, cam, shadowCam) { if (shadowCam.right > WIDE && split.get(this.userData.near)) hush(this); else if (shadowCam.right > CLOSE) this.geometry.drawRange.count = this.userData.big; }, splitShadow = function (r, o, cam, shadowCam) { if (this.userData.hidden && shadowCam.right <= WIDE) hush(this); }, after = function () { loud(this); };
  const splitDraw = function () { if (this.userData.hidden) hush(this); }, splitDrawn = function () { this.frustumCulled = true; loud(this); };
  function mesh(d, m, ox, oz, cast) {
    const g = new THREE.BufferGeometry(), at = (n, a, s, norm) => { const b = new THREE.BufferAttribute(a, s, norm); b.onUpload(drop); g.setAttribute(n, b); }; at('position', d.pos, 3); at('normal', d.nrm, 4, true); at('aUv', d.uv, 2); at('aCol', d.col, 4, true); at('aInf', d.inf, 4); at('aExt', d.ext, 4); const ix = new THREE.BufferAttribute(d.idx, 1); ix.onUpload(drop); g.setIndex(ix);
    box.min.fromArray(d.bb, 0); box.max.fromArray(d.bb, 3); g.boundingBox = box.clone(); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); const o = new THREE.Mesh(g, m); o.position.set(ox, 0, oz); o.updateMatrix(); o.matrixAutoUpdate = false; o.updateMatrixWorld(true); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; o.onAfterRender = warm; return o;
  }
  const drop = function () { this.array = null; };
  // ---- near cells
  const near = new Map(), split = new Map(), stats = { near: 0, tris: 0 }; let running = 0, last = new THREE.Vector3(1e9, 0, 0), cool = 0;
  const nkey = (tx, tz, k) => tx + ',' + tz + ',' + k;
  function showFar(k) { const s = split.get(k); if (s) s.userData.hidden = !!near.get(k)?.obj; }
  async function buildNear(c) {
    c.pending = true; c.stale = false; running++; let r = null; try { r = await pool.run({ op: 'near', tx: c.tx, tz: c.tz, cx: c.k % SUB, cz: c.k / SUB | 0 }, c.d); } catch (e) { console.error('buildings near cell:', e); }
    running--; c.pending = false; cool = 0; if (!r || c.dead) return; const old = c.obj, ox = c.tx * TILE + (c.k % SUB) * CS, oz = c.tz * TILE + (c.k / SUB | 0) * CS, g = new THREE.Group(); g.matrixAutoUpdate = false; if (r.parts[0]) { const m = mesh(r.parts[0], mat.solid, ox, oz, true); m.userData.near = c.key; m.userData.big = r.parts[0].big; m.onBeforeShadow = nearShadow; m.onAfterShadow = after; g.add(m); } if (r.parts[1]) g.add(mesh(r.parts[1], mat.cut, ox, oz, false)); c.obj = g; c.empty = !g.children.length; group.add(g); if (old) free(old);
    c.doors = r.doors; c.sits = r.sits; if (r.lamps?.length) ctx.lightmap.set('bld:' + c.key, r.lamps); else ctx.lightmap.clear('bld:' + c.key); if (r.walls?.length) ctx.collision.setWalls('bld:' + c.key, r.walls); else ctx.collision.clearWalls('bld:' + c.key); showFar(c.key);
  }
  function free(g) { group.remove(g); g.traverse(m => m.geometry?.dispose()); }
  function nearStep(p) {
    const want = [], x0 = Math.floor((p.x - R.near) / CS), x1 = Math.floor((p.x + R.near) / CS), z0 = Math.floor((p.z - R.near) / CS), z1 = Math.floor((p.z + R.near) / CS), dist = (x, z) => Math.hypot(Math.max(x * CS - p.x, 0, p.x - (x + 1) * CS), Math.max(z * CS - p.z, 0, p.z - (z + 1) * CS));
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const d = dist(x, z); if (d > R.near) continue; const tx = Math.floor(x / SUB), tz = Math.floor(z / SUB); if (!by.has(tx + ',' + tz)) continue; const k = (z - tz * SUB) * SUB + x - tx * SUB, key = nkey(tx, tz, k); let c = near.get(key); if (!c) near.set(key, c = { key, tx, tz, k, x, z, obj: null }); c.d = d; if (!c.pending && (!c.obj || c.stale)) want.push(c); }
    want.sort((a, b) => a.d - b.d); for (const c of want) { if (running >= 3) break; buildNear(c); } for (const [key, c] of near) if (dist(c.x, c.z) > R.near + 28) { near.delete(key); c.dead = true; if (c.obj) { free(c.obj); c.obj = null; } ctx.lightmap.clear('bld:' + key); ctx.collision.clearWalls('bld:' + key); showFar(key); } return want.length;
  }
  // ---- tiles further away
  ctx.chunks.add({ name: 'buildings', radius: R.shell, lods: [R.split, R.far, R.shell], parallel: 3,
    async build({ tx, tz, x0, z0, key }, lod) {
      if (!by.has(key)) return null; const p = ctx.debugCam ? ctx.debugCam.pos : ctx.player.pos, pri = 40 + Math.hypot(x0 + 125 - p.x, z0 + 125 - p.z), r = await pool.run(lod === 2 ? { op: 'shell', tx, tz } : { op: 'far', tx, tz, split: lod === 0 }, pri), g = new THREE.Group(); g.matrixAutoUpdate = false; g.userData.lod = lod;
      r.parts.forEach((d, k) => { if (!d) return; const m = mesh(d, mat.solid, x0, z0, lod === 0); if (lod === 0) { m.userData.cell = nkey(tx, tz, k); m.onBeforeShadow = splitShadow; m.onAfterShadow = after; m.onBeforeRender = splitDraw; m.onAfterRender = splitDrawn; } g.add(m); }); return g;
    },
    swap(g) { for (const m of g.children) if (m.userData.cell) { split.set(m.userData.cell, m); showFar(m.userData.cell); } },
    dispose(g) { for (const m of g.children) { if (m.userData.cell && split.get(m.userData.cell) === m) split.delete(m.userData.cell); m.geometry.dispose(); } } });
  // ---- the rider's own corrections
  const hide = i => { if (B.kind[i] === 15 && B.h[i] === 0) ctx.collision.disabled.add(i); }; for (const [, r] of ctx.edits.all('building')) if (r.hidden) for (let i = 0; i < B.h.length; i++) hide(i);
  ctx.events.on('edit', e => { if (e.b == null || e.b < 0) return; const i = e.b; if (e.kind === 'building') { pool.all({ op: 'patch', i, floors: B.floors[i], h: B.h[i], tint: B.tint[i], kind: B.kind[i] }); ctx.collision.disabled.delete(i); hide(i); } else if (e.kind === 'place' || e.kind === 'sign') pool.all({ op: 'patch', i, place: spots(i) }); else return; for (const c of near.values()) { const t = [Math.floor(B.xy[2 * B.start[i]] / TILE), Math.floor(B.xy[2 * B.start[i] + 1] / TILE)]; if (Math.abs(c.tx - t[0]) < 2 && Math.abs(c.tz - t[1]) < 2) c.stale = true; } cool = 0; });
  const focus = () => ctx.debugCam ? ctx.debugCam.pos : ctx.player.pos;
  // build the street around the rider while the next modules start; main.js keeps the loading screen until idle() says that it is there
  stats.texMs = Math.round(texMs); const t0 = performance.now(); (async () => { while (performance.now() - t0 < 6000) { const left = nearStep(focus()); if (!left && !running) break; await new Promise(r => setTimeout(r, 8)); } stats.readyMs = Math.round(performance.now() - T0); })();
  return { R, near, mat, tex, pool, stats, heightAt: i => B.h[i], /** doors within r metres: fn(house, x, z, nx, nz, width, kind 0 door, 1 gate in the wall, 2 gate of the yard) */ doors(x, z, r, fn) { for (const c of near.values()) { const d = c.doors; if (d) for (let i = 0; i < d.length; i += 7) if (Math.abs(d[i + 1] - x) < r && Math.abs(d[i + 2] - z) < r) fn(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6]); } }, /** railings and edges of roofs within r metres where somebody can stand: fn(house, x, floor, z, nx, nz, half the free stretch, room behind, kind 0 balcony, 1 sit-out, 2 roof, height of the railing) */ sits(x, z, r, fn) { for (const c of near.values()) { const d = c.sits; if (d) for (let i = 0; i < d.length; i += 10) if (Math.abs(d[i + 1] - x) < r && Math.abs(d[i + 3] - z) < r) fn(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6], d[i + 7], d[i + 8], d[i + 9]); } }, idle: () => !running && ![...near.values()].some(c => !c.obj && !c.empty), update(dt) { if (ctx.clock) mat.uniforms.uAwake.value = awake(ctx.clock.h); const p = focus(); cool -= dt; if (cool > 0 && last.distanceToSquared(p) < 16) return; cool = 0.2; last.copy(p); nearStep(p); } };
}
