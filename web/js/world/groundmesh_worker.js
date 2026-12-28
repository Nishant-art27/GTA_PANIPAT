// Decodes images off the main thread. {id, kind:'ground', layers:[{c,d}], size, dsize} -> two texture-array buffers | {id, kind:'atlas', c, a?} -> RGBA mip chain with preserved alpha coverage
import { parsePack } from '../core/pack.js';
const px = async (url, w, h, flip = false) => {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), W = w || b.width, H = h || b.height, c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
  if (flip) { g.translate(0, H); g.scale(1, -1); } g.drawImage(b, 0, 0, W, H); b.close(); return { w: W, h: H, d: g.getImageData(0, 0, W, H).data };
};
async function ground({ layers, size, dsize }) {
  const n = layers.length, A = new Uint8Array(size * size * 4 * n), D = new Uint8Array(dsize * dsize * 4 * n);
  await Promise.all(layers.map(async (L, k) => {
    const [c, m] = await Promise.all([px(L.c, size, size), px(L.d, dsize * 2, dsize * 2)]), o = k * size * size * 4, q = k * dsize * dsize * 4, s = dsize * 2;
    A.set(c.d, o);
    for (let y = 0; y < dsize; y++) for (let x = 0; x < dsize; x++) { const i = q + (y * dsize + x) * 4; D[i] = m.d[(y * s + x) * 4]; D[i + 1] = m.d[(y * s + x + dsize) * 4]; D[i + 2] = m.d[((y + dsize) * s + x) * 4]; D[i + 3] = m.d[((y + dsize) * s + x + dsize) * 4]; }
    const f = dsize / size; for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) A[o + (y * size + x) * 4 + 3] = m.d[((((y * f) | 0) + dsize) * s + ((x * f) | 0)) * 4]; // height goes to alpha
  }));
  return { A, D };
}
/** Colour bleeds into the transparent pixels and every mip keeps the share of opaque pixels (Castano), otherwise far leaves melt away. */
function mips(src, w, h, cut, cells) {
  const out = [{ data: src, width: w, height: h }], cov = (d, W, x0, y0, cw, ch, s) => { let n = 0; for (let y = y0; y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) if (d[(y * W + x) * 4 + 3] * s >= cut) n++; return n / (cw * ch); };
  const cw = w / cells[0], ch = h / cells[1], ref = []; for (let j = 0; j < cells[1]; j++) for (let i = 0; i < cells[0]; i++) ref.push(cov(src, w, i * cw, j * ch, cw, ch, 1));
  let p = src, W = w, H = h;
  while (W > 1 || H > 1) {
    const nw = Math.max(1, W >> 1), nh = Math.max(1, H >> 1), d = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { let r = 0, g = 0, b = 0, a = 0, k = 0, R = 0, G = 0, B = 0; for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) { const i = (Math.min(H - 1, y * 2 + v) * W + Math.min(W - 1, x * 2 + u)) * 4, al = p[i + 3]; r += p[i] * al; g += p[i + 1] * al; b += p[i + 2] * al; a += al; R += p[i]; G += p[i + 1]; B += p[i + 2]; k++; } const o = (y * nw + x) * 4; if (a > 0) { d[o] = r / a; d[o + 1] = g / a; d[o + 2] = b / a; } else { d[o] = R / k; d[o + 1] = G / k; d[o + 2] = B / k; } d[o + 3] = a / k; }
    const e = d.slice(); // the unscaled one feeds the next level
    const kw = nw / cells[0], kh = nh / cells[1]; if (kw >= 4 && kh >= 4) for (let j = 0; j < cells[1]; j++) for (let i = 0; i < cells[0]; i++) { const t = ref[j * cells[0] + i]; if (t <= 0) continue; let lo = 0.5, hi = 6; for (let q = 0; q < 9; q++) { const s = (lo + hi) / 2; cov(d, nw, i * kw, j * kh, kw, kh, s) < t ? lo = s : hi = s; } const s = (lo + hi) / 2; for (let y = j * kh; y < (j + 1) * kh; y++) for (let x = i * kw; x < (i + 1) * kw; x++) { const o = (y * nw + x) * 4 + 3; e[o] = Math.min(255, d[o] * s); } }
    else for (let i = 3; i < e.length; i += 4) e[i] = Math.min(255, d[i] * 1.6);
    out.push({ data: e, width: nw, height: nh }); p = d; W = nw; H = nh;
  }
  return out;
}
function bleed(d, w, h, n = 10) { // push leaf colour outwards so that filtering never picks up black
  const a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 24 ? 1 : 0;
  for (let k = 0; k < n; k++) { const add = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (a[i]) continue; let r = 0, g = 0, b = 0, c = 0; for (const j of [i - 1, i + 1, i - w, i + w]) if (a[j]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; c++; } if (c) add.push(i, r / c, g / c, b / c); } for (let q = 0; q < add.length; q += 4) { const i = add[q]; a[i] = 1; d[i * 4] = add[q + 1]; d[i * 4 + 1] = add[q + 2]; d[i * 4 + 2] = add[q + 3]; } }
}
async function atlas({ c, a, cut = 128, cells = [1, 1] }) { const C = await px(c), d = new Uint8Array(C.d.buffer); if (a) { const M = await px(a, C.w, C.h); for (let i = 3; i < d.length; i += 4) d[i] = M.d[i - 3]; bleed(d, C.w, C.h); } return { mips: mips(d, C.w, C.h, cut, cells) }; }
async function plain({ url }) { const p = await px(url); return { w: p.w, h: p.h, d: new Uint8Array(p.d.buffer) }; }
/** normal atlas: x in the upper half, y in the lower half of the picture -> RG */
async function normals({ url }) { const p = await px(url), h = p.h / 2, d = new Uint8Array(p.w * h * 4); for (let i = 0, n = p.w * h; i < n; i++) { d[4 * i] = p.d[4 * i]; d[4 * i + 1] = p.d[4 * (i + n)]; d[4 * i + 2] = 255; d[4 * i + 3] = 255; } return { w: p.w, h, d }; }
const grid = ({ buf }) => { const { meta, rgba } = parsePack(buf); return { ...meta, d: rgba }; };
onmessage = async e => { const m = e.data; try { const r = await ({ ground, atlas, plain, grid, normals })[m.kind](m), T = r.mips ? r.mips.map(x => x.data.buffer) : Object.values(r).filter(v => v.buffer).map(v => v.buffer); postMessage({ id: m.id, r }, T); } catch (x) { postMessage({ id: m.id, err: String(x.message || x) }); } };
