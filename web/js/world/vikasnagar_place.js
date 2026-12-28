// Streams what vikasnagar_worker.js builds: plot walls, gates, heaps (cells of 125 m, to 260 m) and the NFL township's quarters, buses, tower, gateway (to 650 m); plus the two-wheelers and small things parked in the galis.
// Uses the houses' material, so it needs ctx.modules.buildings. Positions come from assets/vikas/scene.json (pipeline/vikas_place.py): outlines measured on the picture, wall heights, gates and heaps are a typical design.
import * as THREE from 'three';
import { Street } from './shops-street.js';
import { parking } from '../traffic/parking.js';
const C = 125, SETS = { plots: { R: 260, near: 78 }, big: { R: 650, near: 110 } };
export async function create(ctx) {
  const B = ctx.modules.buildings; if (!B?.mat) return {}; const scene = await (await fetch(new URL('../../assets/vikas/scene.json', import.meta.url))).json();
  const w = new Worker(new URL('./vikasnagar_worker.js', import.meta.url), { type: 'module' }), jobs = new Map(); let id = 0; w.onerror = e => console.error('vikas worker:', e.message, e.lineno);
  const info = await new Promise((ok, no) => { w.onmessage = e => ok(e.data); setTimeout(() => no(new Error('vikas worker did not start')), 15000); w.postMessage({ op: 'init', scene, names: B.tex.layers.map(l => l.name), sizes: B.tex.layers.map(l => l.size) }); }); if (info.error) throw new Error(info.error);
  w.onmessage = ({ data: d }) => { const j = jobs.get(d.id); jobs.delete(d.id); if (d.error) console.error('vikas worker:', d.error); j?.(d.error ? null : d); };
  const ask = m => new Promise(ok => { m.id = ++id; jobs.set(m.id, ok); w.postMessage(m); }), group = new THREE.Group(); group.name = 'vikas:place'; group.matrixAutoUpdate = false; ctx.scene.add(group);
  const drop = function () { this.array = null; };
  function mesh(d, mat, ox, oz, cast) {
    const g = new THREE.BufferGeometry(), at = (n, a, s, norm) => { const b = new THREE.BufferAttribute(a, s, norm); b.onUpload(drop); g.setAttribute(n, b); }; at('position', d.pos, 3); at('normal', d.nrm, 4, true); at('aUv', d.uv, 2); at('aCol', d.col, 4, true); at('aInf', d.inf, 4); at('aExt', d.ext, 4); const ix = new THREE.BufferAttribute(d.idx, 1); ix.onUpload(drop); g.setIndex(ix);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...d.bb.slice(0, 3)), new THREE.Vector3(...d.bb.slice(3))); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.position.set(ox, 0, oz); m.updateMatrix(); m.matrixAutoUpdate = false; m.updateMatrixWorld(true); m.castShadow = cast; m.receiveShadow = true; return m;
  }
  const cells = []; for (const op in SETS) for (const key of info[op]) { const [cx, cz] = key.split(',').map(Number); cells.push({ op, key, cx, cz, lod: -1, want: -1, obj: null, busy: false }); }
  let running = 0; const free = c => { if (c.obj) { group.remove(c.obj); c.obj.traverse(m => m.geometry?.dispose()); c.obj = null; } ctx.collision.clearWalls('vk:' + c.op + c.key); c.lod = -1; };
  async function build(c, near) {
    c.busy = true; running++; const r = await ask({ op: c.op, key: c.key, near }); running--; c.busy = false; if (!r) { c.dead = true; return; } const g = new THREE.Group(); g.matrixAutoUpdate = false;
    r.parts.forEach((d, k) => { if (d) g.add(mesh(d, k ? B.mat.cut : B.mat.solid, c.cx * C, c.cz * C, !k && (near || c.op === 'big'))); }); free(c); c.obj = g; c.lod = near ? 0 : 1; group.add(g); if (r.walls?.length) ctx.collision.setWalls('vk:' + c.op + c.key, r.walls); clock = 0;
  }
  const dist = (c, p) => Math.hypot(Math.max(c.cx * C - p.x, 0, p.x - (c.cx + 1) * C), Math.max(c.cz * C - p.z, 0, p.z - (c.cz + 1) * C)); let clock = 0;
  function step(p) {
    let best = null; for (const c of cells) { const q = SETS[c.op], d = dist(c, p); if (d > q.R + 40) { if (c.obj && !c.busy) free(c); continue; } if (c.busy || c.dead || d > q.R) continue; const want = d < q.near + (c.lod === 0 ? 25 : 0) ? 0 : 1; if (want === c.lod) continue; const pri = d + (c.lod >= 0 ? 60 : 0); if (!best || pri < best.pri) best = { c, want, pri }; }
    if (best && running < 2) { build(best.c, !best.want); return true; } return false;
  }
  // the gateway carries the only name board drawn here (name from places.json: NFL Township-Panipat)
  board(ctx, group, scene.gateway);
  // small things in the galis: same models as in front of the shops, own list and own draw call
  let street = null; const near = new Map(), sh = ctx.modules.shops;
  if (sh?.pool && sh.material) sh.pool.run({ t: 'props' }, 0).then(r => { if (!r?.props) return; const P = {}; for (const k of new Set(scene.props.map(p => p[0]))) if (r.props[k]) P[k] = r.props[k]; street = new Street(ctx, P, sh.material); street.mesh.name = 'vikas:props'; clock = 0; }).catch(e => console.error('vikas props:', e));
  const PC = 60, tint = { scooter: [0x2b63b8, 0xb3282a, 0xd9d9d4, 0x3a3d42, 0x8a8f93, 0x7a2430], bike: [0x1f2022, 0x7a1f22, 0x24375c, 0x2b2b2d], cycle: [0x1f3a5c, 0x7a1f22, 0x2b5a3c], chair: [0xe9e7e0, 0x1f4f96, 0xa3222a], buckets: [0xffffff], planters: [0xffffff] }, pc = new Map(), kept = await parking(); for (const p of scene.props) { if (!kept.free(p[1], p[2])) continue; const k = Math.floor(p[1] / PC) + ',' + Math.floor(p[2] / PC); (pc.get(k) ?? pc.set(k, []).get(k)).push(p); }
  let pk = ''; function props(p) {
    if (!street) return; const cx = Math.floor(p.x / PC), cz = Math.floor(p.z / PC), k = cx + ',' + cz; if (k === pk) return; pk = k; const want = new Set(); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) want.add(`${cx + a},${cz + b}`);
    for (const q of near.keys()) if (!want.has(q)) { street.clear(q); ctx.collision.clearWalls('vkp:' + q); near.delete(q); } for (const q of want) if (!near.has(q)) { const l = pc.get(q); near.set(q, 1); if (!l) continue; const L = [], W = []; for (const [n, x, z, rot, s] of l) { const t = tint[n] ?? [0xffffff]; L.push(n, x, 0, z, rot, 1, t[s % t.length], s % 4); if (/scooter|bike|charpai|cement/.test(n)) { const two = /scooter|bike/.test(n), c = (two ? Math.sin(rot) : Math.cos(rot)) * 0.85, d = (two ? Math.cos(rot) : -Math.sin(rot)) * 0.85; W.push(x - c, z - d, x + c, z + d, 0, 1); } } street.set(q, L); if (W.length) ctx.collision.setWalls('vkp:' + q, W); }
  }
  const focus = () => ctx.debugCam ? ctx.debugCam.pos : ctx.player.pos, t0 = performance.now(); while (performance.now() - t0 < 2500) { if (!step(focus()) && !running) break; await new Promise(r => setTimeout(r, 6)); }
  return { cells, group, get street() { return street; }, update(dt) { const p = focus(); clock -= dt; if (clock <= 0) { clock = step(p) ? 0.03 : 0.25; props(p); } street?.update(dt, ctx.camera.position); } };
}
function board(ctx, group, [x, z, h]) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#efe6d3'; g.fillRect(0, 0, 1024, 96); g.fillStyle = '#1d3f7a'; g.font = 'bold 66px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NFL TOWNSHIP  PANIPAT', 512, 50); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = ctx.mat.patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 })), a = new THREE.Mesh(new THREE.PlaneGeometry(13, 1.2), m); m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; const b = a.clone(), o = new THREE.Group(); a.position.z = 1.54; b.position.z = -1.54; b.rotation.y = Math.PI; o.add(a, b); o.position.set(x, 6.4, z); o.rotation.y = -h; o.updateMatrixWorld(true); group.add(o);
}
