// Roads and flyovers. roads_geo.js (ribbons, junctions, worker) roads_struct.js (kerbs, decks, piers, walls, worker) roads_mat.js (shaders) core/ground.js (heights)
import * as THREE from 'three';
import { loadRoadTextures, roadUniforms, surfaceMaterial } from './roads_mat.js';
import { solidMaterial, barsMaterial } from './roads_solid.js';
let early = null;
/** main.js calls this before any module is created: the worker reads the road map and the pictures are decoded while the other modules start */
export function prepare(ctx) { early = open(ctx); return early.ready; }
function open(ctx) {
  const roads = ctx.data.roads, worker = new Worker(new URL('./roads_worker.js', import.meta.url), { type: 'module' }), jobs = new Map(); let id = 0;
  worker.onmessage = e => { const j = jobs.get(e.data.id); jobs.delete(e.data.id); if (!j) return; e.data.err ? j[1](new Error(e.data.err)) : j[0](e.data.r); }; worker.onerror = e => { console.error('roads worker:', e.message); for (const j of jobs.values()) j[1](new Error('roads worker died')); jobs.clear(); };
  const ask = m => new Promise((ok, no) => { m.id = ++id; jobs.set(m.id, [ok, no]); worker.postMessage(m); });
  const widths = []; roads.edges.forEach((e, i) => { if (e.wsrc === 'owner') widths.push([i, e.w]); }); // core/edits.js has already put the rider's own measurements into the edges
  return { worker, ask, ready: Promise.all([loadRoadTextures(ctx.renderer).then(t => { for (const q of [t.alb, t.det, t.mask]) { ctx.renderer.initTexture(q); q.image.data = null; } /* on the graphics card now, the page does not need the 80 MB again */ return t; }), ask({ type: 'init', base: document.baseURI, widths })]) };
}
export async function create(ctx) {
  const roads = ctx.data.roads, { worker, ask, ready } = early ?? open(ctx), [tex] = await ready; early = null;
  const U = roadUniforms(tex, ctx.modules.ground), mat = surfaceMaterial(ctx, U, tex.layers.length);
  const drop = function () { this.array = null; }; // once it is on the graphics card the page does not need the copy
  const geom = g => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); b.setIndex(new THREE.BufferAttribute(g.index, 1)); if (g.aR) { b.setAttribute('aR', new THREE.BufferAttribute(g.aR, 4)); b.setAttribute('aS', new THREE.BufferAttribute(g.aS, 4)); b.setAttribute('aT', new THREE.BufferAttribute(g.aT, 4, true)); const n = new Int8Array(g.n * 4); for (let i = 1; i < n.length; i += 4) n[i] = 127; b.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); } /* a lit mesh without normals comes out as NaN = black */ if (g.nor) { b.setAttribute('normal', new THREE.BufferAttribute(g.nor, 4, true)); b.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2)); b.setAttribute('aK', new THREE.BufferAttribute(g.aK, 4)); } const s = g.sphere; b.boundingSphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]); for (const a of [...Object.values(b.attributes), b.index]) a.onUpload(drop); return b; };
  const solid = solidMaterial(ctx, U, tex.layers.length), bars = barsMaterial(ctx), fence = g => { const b = new THREE.Mesh(geom(g), bars); b.name = 'fence bars'; b.castShadow = b.receiveShadow = true; b.customDepthMaterial = bars.userData.depth; b.renderOrder = -1; return b; };
  ctx.warm?.(fence({ pos: new Float32Array(9), index: new Uint16Array(3), nor: new Int8Array(12), uv: new Float32Array(6), aK: new Float32Array(12), sphere: [0, 0, 0, 1] })); // a panel without size: its two shaders are ready before the first fence comes near
  const place = (m, t) => { m.position.set(t.x0, 0, t.z0); m.receiveShadow = true; return m; };
  ctx.chunks.add({ name: 'roads', radius: 1500, lods: [260, 700, 1500], parallel: 4, async build(t, lod) {
    const r = await ask({ type: 'surface', tx: t.tx, tz: t.tz, lod }); if (!r.s) return null; const g = new THREE.Group(), m = place(new THREE.Mesh(geom(r.s), mat), t); m.name = 'road'; m.renderOrder = 1; g.add(m); if (r.k && solid) { const k = place(new THREE.Mesh(geom(r.k), solid), t); k.name = 'kerbs'; g.add(k); } return g; } });
  if (solid) ctx.chunks.add({ name: 'flyover', radius: 2300, lods: [380, 1000, 2300], parallel: 3, async build(t, lod) {
    const r = await ask({ type: 'struct', tx: t.tx, tz: t.tz, lod }); r.w?.length ? ctx.collision.setWalls('roads:' + t.key, r.w) : ctx.collision.clearWalls('roads:' + t.key); if (!r.s) return null; const m = place(new THREE.Mesh(geom(r.s), solid), t); m.name = 'flyover'; m.castShadow = true; if (r.b) m.add(fence(r.b)); return m; },
    dispose(o, t) { o.traverse(m => m.geometry?.dispose()); if (!t.obj) ctx.collision.clearWalls('roads:' + t.tx + ',' + t.tz); } });
  ctx.events.on('edit', e => { if (e.kind !== 'road' || !(e.edge >= 0)) return; ask({ type: 'width', i: e.edge, w: roads.edges[e.edge].w }); ctx.ground.refresh?.(e.edge); }); // the tiles are invalidated by core/edits.js right after this event; the worker handles messages in order, so they are built with the new width
  return { mat, solid, uniforms: U, worker };
}
