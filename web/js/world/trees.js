// Every tree of the city at its real place, height and crown width (1 m canopy height map, see pipeline/build_nature.py). Species are an estimate from height, shape and place.
// near: grown geometry with leaf cards | middle: the same tree with fewer, larger cards | far: one quad per tree with a baked picture of the same model, lit by the same shader
import * as THREE from 'three';
import { SUN_DIR } from '../sky/sky_glsl.js';
import { SPECIES, grow } from './trees-gen.js';
import { leafMaterial, leafPre, farMaterial, farDepth, bake } from './trees-mat.js';
import { atlasTexture, normalTexture, stackTexture, sendNow } from './groundmesh_tex.js';
const T = 250, BLOCK = 1000, CELL = 64, RANGE = { low: [16, 55, 1300], medium: [22, 75, 1900], high: [28, 100, 2600], ultra: [40, 140, 3500] };
const hash = i => { let v = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d); v = Math.imul(v ^ v >>> 15, 0x85ebca6b); return ((v ^ v >>> 13) >>> 0); };
const A = 'assets/nature/', load = ctx => Promise.all([atlasTexture(A + 'leaves_c.webp', A + 'leaves_a.webp', [4, 4], true, 4, 107), normalTexture(A + 'leaves_n.webp'), stackTexture(A + 'bark_c.webp', true), stackTexture(A + 'bark_n.webp', false)].map(p => sendNow(ctx, p))); let early = null;
/** main.js calls this before any module is created: the pictures are decoded while the other modules start */
export function prepare(ctx) { if (ctx.data.nature) return early = load(ctx); }
export async function create(ctx) {
  const N = ctx.data.nature; if (!N) throw new Error('nature.pack missing'); const q = ctx.settings.quality, [r0, r1, r2] = RANGE[q] || RANGE.high;
  const [leaf, leafN, bark, barkN] = await (early ?? load(ctx)); early = null;
  const tex = { tLeaf: { value: leaf }, tLeafN: { value: leafN }, tBark: { value: bark }, tBarkN: { value: barkN } }, wind = { value: new THREE.Vector2(0.8, 0.6) };
  // ---- the trees: iA = x, z, height scale, width scale
  const added = ctx.edits?.all('tree').map(e => e[1]).filter(e => !e.removed && e.x !== undefined) || [], n0 = N.x.length, cap = n0 + 4000; let n = n0; const iA = new Float32Array(cap * 4), sp = new Uint8Array(cap), seed = new Uint8Array(cap);
  const put = (i, x, z, h, r, s) => { const S = SPECIES[s] ?? SPECIES[0], hs = h / S.H, ws = Math.min(Math.max(r / S.R, hs * 0.62), hs * 1.5); iA.set([x, z, hs, ws], 4 * i); sp[i] = SPECIES[s] ? s : 0; seed[i] = hash(Math.round(x * 7) * 31 + Math.round(z * 7)) & 255; };
  for (let i = 0; i < n0; i++) put(i, N.x[i], N.z[i], N.h[i], N.r[i], N.sp[i]);
  const tiles = new Map(); for (let i = 0; i < N.tiles.length; i += 4) tiles.set(N.tiles[i] + ',' + N.tiles[i + 1], [N.tiles[i + 2], N.tiles[i + 3]]);
  const eachNear = (x, z, r, fn) => { for (let tx = Math.floor((x - r) / T); tx <= Math.floor((x + r) / T); tx++) for (let tz = Math.floor((z - r) / T); tz <= Math.floor((z + r) / T); tz++) { const t = tiles.get(tx + ',' + tz); if (t) for (let i = t[0], e = t[0] + t[1]; i < e; i++) { const dx = iA[4 * i] - x, dz = iA[4 * i + 1] - z, d = dx * dx + dz * dz; if (d < r * r && iA[4 * i + 2] > 0) fn(i, d); } } for (let i = n0; i < n; i++) { const dx = iA[4 * i] - x, dz = iA[4 * i + 1] - z, d = dx * dx + dz * dz; if (d < r * r && iA[4 * i + 2] > 0) fn(i, d); } };
  const find = (x, z, r) => { let b = -1, bd = r * r; eachNear(x, z, r, (i, d) => { if (d < bd) { bd = d; b = i; } }); return b; };
  const DEF = { neem: 3, peepal: 5 }, addTree = e => { const S = SPECIES[e.sp] ?? SPECIES[0]; if (n < cap) put(n++, e.x, e.z, e.h || S.H, (e.h || S.H) / S.H * S.R, e.sp ?? 0); };
  for (const [k, e] of ctx.edits?.all('tree') || []) if (e.removed) { const m = k.match(/^(-?\d+)_(-?\d+)/), i = m ? find(+m[1], +m[2], 1.6) : -1; if (i >= 0) iA[4 * i + 2] = 0; } added.forEach(addTree);
  // ---- models (L.big = largest leaf card scale: near trees keep the size of their leaves, in the middle distance single leaves cannot be seen and the cards fill the crown)
  const VAR = SPECIES.map(S => ['palm', 'shrub', 'bougainvillea'].includes(S.n) ? 1 : 2), models = [], size = []; const group = new THREE.Group(); group.name = 'trees'; group.matrixAutoUpdate = false; ctx.scene.add(group);
  const matNear = leafMaterial(ctx, tex, wind, [0, 0, r0 - 3, r0]), matMid = leafMaterial(ctx, tex, wind, [r0 - 3, r0, r1 - 5, r1]), pre = [leafPre(ctx, tex, wind, [0, 0, r0 - 3, r0]), leafPre(ctx, tex, wind, [r0 - 3, r0, r1 - 5, r1])];
  for (let s = 0; s < SPECIES.length; s++) for (let v = 0; v < VAR[s]; v++) {
    const m = { s, v, lod: [] }; for (let l = 0; l < 2; l++) {
      const g0 = grow(s, v, l), g = new THREE.InstancedBufferGeometry(); g.index = g0.index; for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); const CAP = l ? 1400 : 220, a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage), b = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', a); g.setAttribute('iB', b); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, l ? matMid : matNear); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.visible = false; mesh.name = `tree ${SPECIES[s].n} ${v} ${l}`; mesh.renderOrder = 1 + l * 0.1; group.add(mesh); const first = new THREE.Mesh(g, pre[l]); first.frustumCulled = false; first.matrixAutoUpdate = false; first.visible = false; first.renderOrder = 0.9 + l * 0.01; first.name = 'tree depth'; group.add(first);
      const L = { g, a, b, mesh, first, CAP, n: 0, big: l ? 2.6 : SPECIES[s].big || 1.4 }; m.lod.push(L); if (!l && !v) size[s] = (() => { const c = g0.attributes.aCen, p = g0.attributes.position; let h = 0, w = 0; for (let i = 0; i < c.count; i++) { h = Math.max(h, c.getY(i) + p.getY(i)); w = Math.max(w, Math.hypot(c.getX(i) + p.getX(i), c.getZ(i) + p.getZ(i))); } return new THREE.Vector4(h, w, 0, 0); })();
    } models.push(m);
  }
  const modelAt = SPECIES.map((_, s) => models.filter(m => m.s === s)), imp = bake(ctx, SPECIES.map((_, s) => modelAt[s][0].lod[0].g), size, tex), farTex = { tImp: imp.tImp, tImpN: imp.tImpN };
  // ---- far: static buffers per square kilometre
  const matFar = farMaterial(ctx, farTex, size, [r1 - 5, r1, r2 - 300, r2]), depFar = farDepth(ctx, farTex, size, SUN_DIR), quad = new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3), quadN = new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3), blocks = new Map(), where = new Int32Array(cap).fill(-1);
  const makeBlock = (key, list, room = 0) => { const c = list.length + room, a = new Float32Array(c * 4), b = new Uint8Array(c * 4), g = new THREE.InstancedBufferGeometry(); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; list.forEach((i, k) => { a.set(iA.subarray(4 * i, 4 * i + 4), 4 * k); b.set([sp[i], seed[i], seed[i] * 37 & 255, 0], 4 * k); where[i] = k; x0 = Math.min(x0, a[4 * k]); x1 = Math.max(x1, a[4 * k]); z0 = Math.min(z0, a[4 * k + 1]); z1 = Math.max(z1, a[4 * k + 1]); });
    g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('position', quad); g.setAttribute('normal', quadN); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(b, 4, true)); g.instanceCount = list.length; g.boundingSphere = room ? new THREE.Sphere(new THREE.Vector3(), 1e6) : new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 8, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0) / 2 + 14);
    const m = new THREE.Mesh(g, matFar); m.matrixAutoUpdate = false; m.receiveShadow = false; m.castShadow = true; m.customDepthMaterial = depFar; m.name = 'trees far'; m.renderOrder = 1.2; group.add(m); blocks.set(key, m); return m; };
  { const L = new Map(); for (let i = 0; i < n0; i++) { const k = Math.floor(iA[4 * i] / BLOCK) + ',' + Math.floor(iA[4 * i + 1] / BLOCK); (L.get(k) ?? L.set(k, []).get(k)).push(i); } for (const [k, l] of L) makeBlock(k, l); makeBlock('added', Array.from({ length: n - n0 }, (_, k) => n0 + k), 4000 - (n - n0)); }
  // ---- choose near and middle trees again whenever the viewer has moved a few metres
  const at = new THREE.Vector3(1e9, 0, 0), seen = new THREE.Vector3(); let dirty = true;
  // Sorted by distance, so what stands behind is rejected by the depth test. All shadows are thrown by the baked quads: their texels are as wide as the soft edge the real sun gives at crown height.
  const gather = p => {
    at.copy(p); for (const m of models) for (const l of m.lod) l.n = 0; const cand = [], h2 = p.y * p.y, a0 = (r0 + 4) ** 2, a1 = (r0 - 8) ** 2, a2 = (r1 + 4) ** 2;
    const write = (L, i) => { const k = L.n; if (k >= L.CAP) return; L.n++; const a = L.a.array, b = L.b.array, j = 4 * k; a[j] = iA[4 * i]; a[j + 1] = iA[4 * i + 1]; const hs = a[j + 2] = iA[4 * i + 2], ws = a[j + 3] = iA[4 * i + 3]; const s = seed[i]; b[j] = s / 255 * 6.2831853; b[j + 1] = Math.min(L.big, Math.max(0.42, 0.25 + 0.75 * (hs + 2 * ws) / 3)); b[j + 2] = (s * 37 & 255) / 255; b[j + 3] = (s * 91 & 255) / 255; };
    eachNear(p.x, p.z, r1 + 4, (i, d) => cand.push(d, i)); const ord = new Float64Array(cand.length / 2); for (let k = 0; k < ord.length; k++) ord[k] = Math.round(cand[2 * k]) * 4194304 + cand[2 * k + 1]; ord.sort();
    for (const o of ord) { const i = o % 4194304, g = Math.floor(o / 4194304), d = g + h2; if (d > a2) break; const M = modelAt[sp[i]], m = M[seed[i] % M.length]; if (d < a0) write(m.lod[0], i); if (d > a1) write(m.lod[1], i); }
    for (const m of models) m.lod.forEach(L => { L.g.instanceCount = L.n; L.mesh.visible = L.first.visible = L.n > 0; if (L.n) for (const t of [L.a, L.b]) { t.clearUpdateRanges(); t.addUpdateRange(0, L.n * 4); t.needsUpdate = true; } });
  };
  // ---- trunks stop the bike
  const cells = new Set(); let cell = null;
  const walls = p => { const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL), k = cx + ',' + cz; if (k === cell) return; cell = k; const want = new Set(); for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) want.add(x + ',' + z); for (const c of cells) if (!want.has(c)) { ctx.collision.clearWalls('trees:' + c); cells.delete(c); }
    const fresh = [...want].filter(c => !cells.has(c)); if (!fresh.length) return; const W = new Map(fresh.map(c => [c, []])); eachNear(p.x, p.z, CELL * 2.2, i => { const x = iA[4 * i], z = iA[4 * i + 1], l = W.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)), S = SPECIES[sp[i]]; if (!l || S.H < 4) return; const r = S.tr * (iA[4 * i + 2] + iA[4 * i + 3]) * 0.5 * 1.1, h = S.H * iA[4 * i + 2]; l.push(x - r, z, x + r, z, 0, h, x, z - r, x, z + r, 0, h); }); for (const [c, l] of W) { ctx.collision.setWalls('trees:' + c, l); cells.add(c); } };
  ctx.events.on('edit', e => { if (e.kind !== 'tree') return; if (e.now && !e.now.removed && e.now.x !== undefined) { const i = find(e.now.x, e.now.z, 0.8); if (i >= n0) kill(i); addTree(e.now); const m = blocks.get('added'), k = n - 1 - n0; m.geometry.attributes.iA.array.set(iA.subarray(4 * (n - 1), 4 * n), 4 * k); m.geometry.attributes.iQ.array.set([sp[n - 1], seed[n - 1], seed[n - 1] * 37 & 255, 0], 4 * k); m.geometry.attributes.iA.needsUpdate = m.geometry.attributes.iQ.needsUpdate = true; m.geometry.instanceCount = k + 1; where[n - 1] = k; } else { const [x, z] = e.key.split('_').map(Number), i = find(x, z, 1.6); if (e.now?.removed || !e.now) { if (i >= 0 && (e.now?.removed || i >= n0)) kill(i); else if (!e.now) revive(x, z); } } dirty = true; cell = null; for (const c of cells) ctx.collision.clearWalls('trees:' + c); cells.clear(); ctx.modules.ground?.local?.invalidate(); });
  const setH = (i, h) => { iA[4 * i + 2] = h; const m = i >= n0 ? blocks.get('added') : blocks.get(Math.floor(iA[4 * i] / BLOCK) + ',' + Math.floor(iA[4 * i + 1] / BLOCK)); m.geometry.attributes.iA.array[4 * where[i] + 2] = h; m.geometry.attributes.iA.needsUpdate = true; }, kill = i => setH(i, 0);
  const revive = (x, z) => { const t = tiles.get(Math.floor(x / T) + ',' + Math.floor(z / T)); if (t) for (let i = t[0]; i < t[0] + t[1]; i++) if (iA[4 * i + 2] <= 0 && Math.hypot(iA[4 * i] - x, iA[4 * i + 1] - z) < 1.6) setH(i, N.h[i] / SPECIES[sp[i]].H); };
  gather(ctx.player.pos);
  return { wind /* direction and strength, a uniform */,
    species: SPECIES.map(S => S.n), group, tex, imp, count: n0, get near() { return models.reduce((a, m) => [a[0] + m.lod[0].n, a[1] + m.lod[1].n], [0, 0]); },
    /** the tree closest to a point, e.g. for the editor */
    nearest(x, z, r = 4) { const i = find(x, z, r); return i < 0 ? null : { x: iA[4 * i], z: iA[4 * i + 1], h: iA[4 * i + 2] * SPECIES[sp[i]].H, r: iA[4 * i + 3] * SPECIES[sp[i]].R, sp: sp[i], name: SPECIES[sp[i]].n, key: Math.round(iA[4 * i]) + '_' + Math.round(iA[4 * i + 1]) }; },
    update() { const p = seen.copy(ctx.camera.position); if (dirty || Math.abs(p.x - at.x) + Math.abs(p.z - at.z) > 3.2 || Math.abs(p.y - at.y) > 3) { dirty = false; gather(p); } walls(ctx.player.pos); },
  };
}
