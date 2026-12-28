// Texture loading for ground, trees and plants. Decoding happens in a worker; only the upload touches the main thread.
import * as THREE from 'three';
import { bytes, loaded } from '../core/pack.js';
const crew = [], wait = new Map(); let seq = 0, rest = 0;
/** up to four decoders side by side, because the start waits for them; they end when there has been nothing to do for a while */
const CREW = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 4));
export function job(m) {
  let w = crew.reduce((a, b) => a && a.load <= b.load ? a : b, null); clearTimeout(rest);
  if (!w || w.load && crew.length < CREW) crew.push(w = Object.assign(new Worker(new URL('./groundmesh_worker.js', import.meta.url), { type: 'module' }), { load: 0, onmessage: e => { const p = wait.get(e.data.id); wait.delete(e.data.id); w.load--; if (!wait.size) rest = setTimeout(() => crew.splice(0).forEach(x => x.terminate()), 8000); e.data.err ? p[1](new Error(e.data.err)) : p[0](e.data.r); } }));
  return new Promise((ok, no) => { m.id = ++seq; wait.set(m.id, [ok, no]); w.load++; w.postMessage(m, m.buf ? [m.buf] : []); });
}
const A = 'assets/nature/', abs = u => new URL(u, location.href).href;
/** the pixels are needed once: when they are on the graphics card, the copy in the page goes (200 MB in all). So never set needsUpdate again on such a texture */
export const once = t => { t.onUpdate = () => { t.onUpdate = null; for (const m of t.mipmaps ?? []) m.data = null; t.image.data = null; }; return t; };
/** to the graphics card as soon as the pixels are there, while the start waits for other things anyway, instead of everything in the first frame */
export const sendNow = (ctx, p) => p.then(r => { for (const t of r.isTexture ? [r] : Object.values(r)) if (t?.isTexture) ctx.renderer.initTexture(t); return r; });
export async function groundArrays(aniso) {
  const L = await (await fetch(A + 'ground.json')).json(), S = 1024, D = 512, n = L.length, part = Math.ceil(n / Math.min(3, CREW)), r = { A: new Uint8Array(S * S * 4 * n), D: new Uint8Array(D * D * 4 * n) }, jobs = [];
  for (let k = 0; k < n; k += part) jobs.push(job({ kind: 'ground', size: S, dsize: D, layers: L.slice(k, k + part).map(l => ({ c: abs(A + `g_${l.name}_c.webp`), d: abs(A + `g_${l.name}_d.webp`) })) }).then(q => { r.A.set(q.A, k * S * S * 4); r.D.set(q.D, k * D * D * 4); })); await Promise.all(jobs);
  const mk = (d, s, srgb) => { const t = new THREE.DataArrayTexture(d, s, s, L.length); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return once(t); };
  return { layers: L, albedo: mk(r.A, S, true), detail: mk(r.D, D, false) };
}
/** What the ground of the city is like, every 5 m, in 4 x 4 pieces of about 3.5 x 4.3 km (pipeline/squeeze.mjs). The start waits for the pieces round the rider; the others follow as soon as nobody waits for the line any more, the nearest first, long before he can get there */
export async function gridTexture(ctx, meta) {
  const { w, h, x0, z0, res } = meta, N = 4, tw = Math.ceil(w / N), th = Math.ceil(h / N), d = new Uint8Array(w * h * 4), eye = () => ctx.debugCam?.pos ?? ctx.player.pos, all = new Uint32Array(d.buffer).fill(0x00ff0000); // not here yet: bare ground, far from any edge
  const far = i => { const p = eye(), x = (p.x - x0) / res, y = (p.z - z0) / res, a = i % N * tw, b = Math.floor(i / N) * th; return res * Math.hypot(Math.max(a - x, 0, x - a - tw), Math.max(b - y, 0, y - b - th)); };
  const piece = async i => job({ kind: 'grid', buf: await bytes(`data/grid/${i}.pack.gz`) }), list = Array.from({ length: N * N }, (_, i) => i), first = list.filter(i => far(i) < 1500), rest = new Set(list.filter(i => !first.includes(i)));
  await Promise.all(first.map(async i => { const p = await piece(i), s = new Uint32Array(p.d.buffer); for (let r = 0; r < p.h; r++) all.set(s.subarray(r * p.w, (r + 1) * p.w), (p.y + r) * w + p.x); }));
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.needsUpdate = true;
  loaded.then(async () => { while (rest.size) { const i = [...rest].reduce((a, b) => far(a) <= far(b) ? a : b); rest.delete(i); try { const p = await piece(i), q = new THREE.DataTexture(p.d, p.w, p.h, THREE.RGBAFormat); q.needsUpdate = true; ctx.renderer.copyTextureToTexture(q, t, null, new THREE.Vector2(p.x, p.y)); q.dispose(); } catch (e) { console.info('ground piece', i, e.message); } } });
  return once(t);
}
export async function colourTexture() {
  const r = await job({ kind: 'plain', url: abs('data/nature_colour.webp') }), t = new THREE.DataTexture(r.d, r.w, r.h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return once(t);
}
export async function atlasTexture(c, a, cells, srgb = true, aniso = 4, cut = 128) {
  const r = await job({ kind: 'atlas', c: abs(c), a: a && abs(a), cells, cut }), m = r.mips, t = new THREE.DataTexture(m[0].data, m[0].width, m[0].height, THREE.RGBAFormat); t.mipmaps = m; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return once(t);
}
export async function normalTexture(url, aniso = 2) { const r = await job({ kind: 'normals', url: abs(url) }), t = new THREE.DataTexture(r.d, r.w, r.h, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return once(t); }
/** square layers stacked top to bottom in one picture -> texture array */
export async function stackTexture(url, srgb, aniso = 4) { const r = await job({ kind: 'plain', url: abs(url) }), t = new THREE.DataArrayTexture(r.d, r.w, r.w, r.h / r.w); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return once(t); }
/** 256² tileable noise: R soft 1 octave, G fractal, B cells (stones, patches), A fine grain */
export function noiseTexture() {
  const N = 256, d = new Uint8Array(N * N * 4), rnd = s => { let v = s >>> 0; return () => ((v = Math.imul(v ^ (v >>> 15), 2246822519) + 0x9e3779b9 >>> 0) ^ (v >>> 13)) / 4294967296 % 1; };
  const val = (cells, seed) => { const r = rnd(seed), g = Float32Array.from({ length: cells * cells }, r), f = N / cells; return (x, y) => { const u = x / f, v = y / f, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (p, w) => g[(w % cells) * cells + p % cells]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; }; };
  const n1 = val(8, 1), oct = [val(8, 3), val(16, 4), val(32, 5), val(64, 6), val(128, 7)], fine = [val(64, 8), val(128, 9)], C = 24, r = rnd(77), pts = Array.from({ length: C * C }, () => [r(), r()]), cs = N / C;
  const out = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; out[0][i] = n1(x, y); let a = 0.5, s = 0; for (const o of oct) { s += a * o(x, y); a *= 0.55; } out[1][i] = s; let m = 9; const cx = Math.floor(x / cs), cy = Math.floor(y / cs); for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const p = pts[((cy + v + C) % C) * C + (cx + u + C) % C]; m = Math.min(m, Math.hypot(cx + u + p[0] - x / cs, cy + v + p[1] - y / cs)); } out[2][i] = m; out[3][i] = fine[0](x, y) * 0.5 + fine[1](x, y) * 0.5; }
  for (let k = 0; k < 4; k++) { let lo = 9, hi = -9; for (const v of out[k]) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < N * N; i++) d[i * 4 + k] = 255 * (out[k][i] - lo) / (hi - lo); }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
