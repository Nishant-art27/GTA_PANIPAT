// Tile streaming. Providers build one Object3D per 250 m tile; the manager decides when: first what the rider reaches next, finished tiles come into the picture a few per frame, what lies far behind goes.
import * as THREE from 'three';
export const TILE = 250;
const names = new Map(); // one text per tile for good, instead of thousands of new ones every second
export const tkey = (tx, tz) => { const n = tx * 4096 + tz; let s = names.get(n); if (s === undefined) names.set(n, s = tx + ',' + tz); return s; };
export const tileOf = v => Math.floor(v / TILE);
export function disposeTree(o) {
  o.traverse(m => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); if (m.isInstancedMesh || m.isBatchedMesh) m.dispose(); });
}
// LEAD: seconds of the way ahead for which tiles are asked now (at 200 km/h 78 m, on foot nothing). KEEP: a tile goes when it is this far behind the radius; more than the way ahead, so nothing is built and dropped in turns.
// BYTES, MS: what may enter the picture in one frame (at least one tile does). HELD: finished tiles of one layer that may wait for that. OWN: ms per frame for tiles that the page builds itself
const LEAD = 1.4, KEEP = 90, BYTES = 2.5e6, MS = 1.5, HELD = 4, OWN = 2;
const weigh = o => { let n = 0; o.traverse(m => { const g = m.geometry; if (!g) return; for (const k in g.attributes) { const a = g.attributes[k]; n += (a.array ?? a.data?.array)?.byteLength ?? 0; } n += g.index?.array?.byteLength ?? 0; }); return n; };
export class Chunks {
  constructor(ctx) { this.ctx = ctx; this.providers = []; this.focus = new THREE.Vector3(1e9, 0, 0); this.was = new THREE.Vector3(1e9, 0, 0); this.vx = this.vz = 0; this.busy = 0; this.own = 0; this.cooldown = 0; this.done = []; this.fresh = []; this.shot = -1; this.hurry = 0; this.stats = { built: 0, dropped: 0, failed: 0 }; this.started = !ctx.events; ctx.events?.on('ready', () => { this.started = true; }); }
  /** p = {name, radius, lods?:[r0,r1..] ascending (last == radius), parallel?:2, build({tx,tz,x0,z0,size,key},lod)->Object3D|null|Promise, dispose?(obj,tile), swap?(obj,tile)} */
  add(p) {
    p.lods ??= [p.radius]; p.parallel ??= 2; p.tiles = new Map(); p.want = []; p.running = 0; p.held = 0; p.due = true;
    p.group = new THREE.Group(); p.group.name = 'chunks:' + p.name; p.group.matrixAutoUpdate = false; this.ctx.scene.add(p.group);
    this.providers.push(p); return p;
  }
  invalidate(tx, tz, name) { for (const p of this.providers) if (!name || p.name === name) { const t = p.tiles.get(tkey(tx, tz)); if (t) t.stale = true; } this.cooldown = 0; }
  #dist(tx, tz, x = this.focus.x, z = this.focus.z) { const x0 = tx * TILE, z0 = tz * TILE, a = Math.max(x0 - x, 0, x - x0 - TILE), b = Math.max(z0 - z, 0, z - z0 - TILE); return Math.sqrt(a * a + b * b); }
  /** once per frame. only = names of the layers that may work already, during the start */
  update(pos, dt, only) {
    const dx = pos.x - this.was.x, dz = pos.z - this.was.z, d2 = dx * dx + dz * dz; this.was.copy(pos);
    if (d2 > 40000) { this.vx = this.vz = 0; this.hurry = performance.now() + 8000; } // a jump to another place
    else if (dt > 0) { const k = Math.min(1, dt * 4), m = Math.min(1, 60 * dt / (Math.sqrt(d2) || 1)); this.vx += (dx * m / dt - this.vx) * k; this.vz += (dz * m / dt - this.vz) * k; }
    this.own = 0; if (this.fresh.length) this.#cooled(); if (this.done.length) this.#enter();
    this.cooldown -= dt; const all = this.cooldown <= 0 || this.focus.distanceToSquared(pos) >= 64; if (all) { this.cooldown = 0.15; this.focus.copy(pos); }
    for (const p of this.providers) if ((all || p.due) && !(only && !only.has(p.name))) { p.due = false; this.#step(p); }
    if (this.hurry && this.idle) this.hurry = 0;
  }
  /** behind the loading screen and for at most 8 s after a jump (a veil hides the streets) everything enters as fast as it comes */
  get rush() { return !this.started || this.hurry > performance.now(); }
  #step(p) {
    const R = p.radius, x = this.focus.x, z = this.focus.z, ax = x + this.vx * LEAD, az = z + this.vz * LEAD, moves = Math.abs(ax - x) + Math.abs(az - z) > 6, want = [];
    for (let tx = tileOf(Math.min(x, ax) - R), x1 = tileOf(Math.max(x, ax) + R); tx <= x1; tx++) for (let tz = tileOf(Math.min(z, az) - R), z1 = tileOf(Math.max(z, az) + R); tz <= z1; tz++) {
      let d = this.#dist(tx, tz); if (moves) d = Math.min(d, this.#dist(tx, tz, ax, az), this.#dist(tx, tz, (x + ax) / 2, (z + az) / 2)); if (d > R) continue; // the nearest the rider comes to it within the next second and a half
      let lod = 0; while (lod < p.lods.length - 1 && d > p.lods[lod]) lod++;
      const t = p.tiles.get(tkey(tx, tz));
      if (t) { // hysteresis so tiles near a LOD border do not flip back and forth
        if (t.pending) continue;
        if (!t.stale && (lod === t.lod || (lod > t.lod && d < p.lods[t.lod] + 60))) continue;
      }
      want.push({ tx, tz, lod, pri: t && t.lod >= 0 ? d : d * 0.4 }); // a hole in the city is worse than a tile that could show more
    }
    if (want.length > 1) want.sort((a, b) => a.pri - b.pri);
    p.want = want; this.#start(p);
    for (const [k, t] of p.tiles) if (!t.pending && this.#dist(t.tx, t.tz) > R + KEEP) { this.#drop(p, t); p.tiles.delete(k); }
  }
  /** the next jobs of a layer. Tiles that the page builds itself (wires, rails) share OWN ms per frame, tiles of workers follow each other without waiting for a frame */
  #start(p) {
    while (p.want.length && p.running < p.parallel && (this.rush || p.held < HELD && this.own < OWN)) this.#build(p, p.want.shift());
    p.waiting = p.want.length;
  }
  #build(p, { tx, tz, lod }) {
    const k = tkey(tx, tz); let t = p.tiles.get(k); if (!t) p.tiles.set(k, t = { tx, tz, obj: null, lod: -1 });
    t.pending = true; t.stale = false; p.running++; this.busy++; const t0 = performance.now(), bad = e => { this.stats.failed++; console.error(`chunk ${p.name} ${k}:`, e); return null; };
    let r = null; try { r = p.build({ tx, tz, x0: tx * TILE, z0: tz * TILE, size: TILE, key: k }, lod); } catch (e) { bad(e); }
    if (r?.then) r.then(o => o, bad).then(o => { this.#built(p, t, o, lod); this.#start(p); }); else { this.own += performance.now() - t0; this.#built(p, t, r, lod); }
  }
  #built(p, t, obj, lod) {
    p.running--; p.due = true; this.stats.built++;
    if (obj) { p.held++; this.done.push({ p, t, obj, lod, n: weigh(obj) }); } else this.#show(p, t, null, lod);
  }
  /** finished tiles, the nearest first */
  #enter() {
    const q = this.done, t0 = performance.now(), rush = this.rush; let n = 0; if (q.length > 1) q.sort((a, b) => this.#dist(a.t.tx, a.t.tz) - this.#dist(b.t.tx, b.t.tz));
    while (q.length && (!n || rush || n + q[0].n <= BYTES && performance.now() - t0 < MS)) { const e = q.shift(); n += e.n || 1; e.p.held--; this.#show(e.p, e.t, e.obj, e.lod); }
  }
  #show(p, t, obj, lod) {
    const old = t.obj; t.obj = obj; t.lod = lod; t.pending = false; this.busy--; p.due = true;
    if (obj) { obj.updateMatrixWorld(true); this.#warm(obj); p.group.add(obj); p.swap?.(obj, t); }
    if (old) { p.group.remove(old); (p.dispose ?? disposeTree)(old, t); }
  }
  /** a new tile is drawn once even when it is out of view: its data goes to the graphics card now, not together with twenty others when the rider turns round */
  #warm(obj) { obj.traverse(m => { m.matrixAutoUpdate = false; /* a tile stands still: its place is worked out once, not in every frame */ if (m.isMesh && m.frustumCulled && m.visible) { m.frustumCulled = false; this.fresh.push(m); } }); this.shot = this.ctx.renderer?.info.render.frame ?? -1; }
  #cooled() { if (this.ctx.renderer?.info.render.frame === this.shot) return; for (const m of this.fresh) m.frustumCulled = true; this.fresh.length = 0; } // a picture has been drawn since then
  #drop(p, t) { this.stats.dropped++; if (t.obj) { p.group.remove(t.obj); (p.dispose ?? disposeTree)(t.obj, t); t.obj = null; } }
  get idle() { return this.busy === 0 && this.providers.every(p => !p.waiting); }
}
