// Builds the geometry of one landmark away from the main thread and decodes the surface textures.
import { Kit } from './landmarks_geo.js';
const files = { station: './landmarks_station.js', malls: './landmarks_malls.js', heritage: './landmarks_heritage.js', public: './landmarks_public.js', gt: './landmarks_gt.js', civic: './landmarks_civic.js', newbus: './landmarks_newbus.js', sights: './landmarks_sights.js', underpass: './landmarks_underpass.js', mandi: './landmarks_mandi.js', mandiroad: './landmarks_mandiroad.js', nfl: './landmarks_nfl.js', adda: './landmarks_adda.js' };
async function textures(url) {
  const bmp = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none' }), N = bmp.width, n = Math.round(bmp.height / N), cv = new OffscreenCanvas(N, bmp.height), c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(bmp, 0, 0);
  const out = new Uint8Array(N * N * n * 4); // r brightness, g roughness, b a = slope of the height field
  for (let l = 0; l < n; l++) { const s = c.getImageData(0, l * N, N, N).data, o = l * N * N * 4; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, h = (X, Y) => s[(((Y + N) % N) * N + (X + N) % N) * 4 + 2]; out[o + i] = s[i]; out[o + i + 1] = s[i + 1]; out[o + i + 2] = 128 + Math.max(-127, Math.min(127, (h(x - 1, y) - h(x + 1, y)) * 0.8)); out[o + i + 3] = 128 + Math.max(-127, Math.min(127, (h(x, y - 1) - h(x, y + 1)) * 0.8)); } }
  return { data: out, N, n };
}
onmessage = async ({ data: q }) => {
  try {
    if (q.op === 'tex') { const t = await textures(q.url); postMessage({ id: q.id, ...t }, [t.data.buffer]); return; }
    const mod = await import(files[q.file]), kit = new Kit(q.cell ?? 0), t0 = performance.now(); await mod[q.fn](kit, q.data); const r = await kit.out(); r.ms = performance.now() - t0; r.id = q.id;
    const move = []; for (const a of [...r.big, ...r.det, r.sign]) if (a) move.push(a.pos.buffer, a.nor.buffer, a.uv.buffer, a.col.buffer, a.srf.buffer, a.idx.buffer); if (r.bmp) move.push(r.bmp); move.push(r.walls.buffer, r.lamps.buffer); if (r.roof) move.push(r.roof.buffer); postMessage(r, move);
  } catch (e) { postMessage({ id: q.id, error: String(e.stack || e) }); }
};
