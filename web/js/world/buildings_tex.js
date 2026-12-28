// Worker: unpacks assets/buildings/facade.bin (made by assets/buildings/src/make_textures.py; the page loads it and hands it over) into two RGBA texture arrays.
//   A: rgb albedo (sRGB), a = glass mask (opaque parts) or coverage (cut-outs)      B: normal x, normal y, roughness, a = where the paint colour goes
onmessage = async ({ data: { buf, size, sizeB } }) => {
  try {
    const n = new DataView(buf).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base = 8 + n, S = size || head.size, T = sizeB || S, N = head.layers.length, P = S * S * 4, Q = T * T * 4;
    const A = new Uint8Array(P * N), B = new Uint8Array(Q * N), opt = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }, img = ([o, l]) => l ? createImageBitmap(new Blob([new Uint8Array(buf, base + o, l)], { type: 'image/jpeg' }), opt) : null;
    const cv = new OffscreenCanvas(S, S * 2), g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    const read = (b, h, s) => { g.drawImage(b, 0, 0, s, s * h); return g.getImageData(0, 0, s, s * h).data; };
    const jobs = head.layers.map(l => Promise.all([img(l.c), img(l.n), img(l.m)]));
    for (let i = 0; i < N; i++) {
      const [c, nr, m] = await jobs[i]; const o = i * P, q = i * Q; A.set(read(c, 1, S), o); B.set(read(nr, 1, T), q); c.close(); nr.close(); jobs[i] = null;
      if (m) { let d = read(m, 2, S); for (let k = 0; k < P; k += 4) A[o + k + 3] = d[k]; if (T !== S) d = read(m, 2, T); for (let k = 0; k < Q; k += 4) B[q + k + 3] = d[Q + k]; m.close(); } else { for (let k = 3; k < P; k += 4) A[o + k] = 0; for (let k = 3; k < Q; k += 4) B[q + k] = 255; }
    }
    postMessage({ A, B, noise: noise(256), size: S, sizeB: T, layers: head.layers.map(({ name, size, cut, rep, mean, cov }) => ({ name, size, cut, rep, mean, cov })) }, [A.buffer, B.buffer]);
  } catch (e) { postMessage({ error: String(e.stack || e) }); }
};
// tileable noise: r soft clouds, g thin vertical streaks, b patches with edges, a grain
function noise(N) {
  let q = 1234567; const rnd = () => { q = (q * 1103515245 + 12345) & 0x7fffffff; return q / 0x7fffffff; }, out = new Uint8Array(N * N * 4);
  const layer = (fx, fy, oct, gain) => { const r = new Float32Array(N * N); let a = 1; for (let o = 0; o < oct; o++, a *= gain) { const X = Math.min(N, fx << o), Y = Math.min(N, fy << o), g = Float32Array.from({ length: X * Y }, rnd); for (let y = 0; y < N; y++) { const v = y / N * Y, j = v | 0; let t = v - j; t = t * t * (3 - 2 * t); for (let x = 0; x < N; x++) { const u = x / N * X, i = u | 0; let s = u - i; s = s * s * (3 - 2 * s); const A = g[j * X + i], B = g[j * X + (i + 1) % X], C = g[(j + 1) % Y * X + i], D = g[(j + 1) % Y * X + (i + 1) % X]; r[y * N + x] += a * ((A + (B - A) * s) * (1 - t) + (C + (D - C) * s) * t); } } } const e = Float32Array.from(r).sort(), lo = e[e.length * 0.02 | 0], hi = e[e.length * 0.98 | 0]; return r.map(v => Math.min(1, Math.max(0, (v - lo) / (hi - lo)))); };
  const c = [layer(3, 3, 5, 0.55), layer(40, 2, 3, 0.6), layer(5, 5, 4, 0.5), layer(48, 48, 2, 0.6)]; for (let i = 0; i < N * N; i++) for (let k = 0; k < 4; k++) out[4 * i + k] = c[k][i] * 255; return out;
}
