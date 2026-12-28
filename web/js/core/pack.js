// Reader for the .pack files written by pipeline/pack.py, and the way every big file comes into the page.
// pipeline/squeeze.mjs makes a small .gz of each big file: numbers are stored as differences, byte by byte in rows, so that gzip finds more. Nothing is rounded: thaw() gives back the same bits.
import { FILES } from './files.js';
const T = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, i8: Int8Array }, WORD = { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array };
/** e: p = bytes of one record, they lie in rows (all first bytes, all second bytes ...); d = every number is the difference to the one d places before; h = starts of the triangle lists: a corner is stored as the distance to the highest one so far; q = the numbers are whole, divide by q */
function thaw(buf, at, { t, n, e }) {
  const C = T[t], w = C.BYTES_PER_ELEMENT, size = n * w; if (!e.p) return new C(buf.slice(at, at + size)); // a copy of its own, so that the big buffer can go
  const b = new Uint8Array(buf, at, size), o = new Uint8Array(size), m = size / e.p; for (let k = 0, i = 0; k < e.p; k++) for (let j = k; j < size; j += e.p) o[j] = b[i++];
  if (e.d || e.h) {
    const u = new WORD[w](o.buffer), d = e.d, un = v => (v >>> 1) ^ -(v & 1);
    if (d) { for (let i = 0; i < d && i < n; i++) u[i] = un(u[i]); for (let i = d; i < n; i++) u[i] = un(u[i]) + u[i - d]; } else for (let s = 0; s < e.h.length; s++) for (let i = e.h[s], z = e.h[s + 1] ?? n, top = 0; i < z; i++) { const v = u[i] = top - un(u[i]); if (v >= top) top = v + 1; }
  }
  if (!e.q) return new C(o.buffer); const i32 = new Int32Array(o.buffer), f = new C(o.buffer); for (let i = 0; i < n; i++) f[i] = i32[i] / e.q; return f;
}
export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x504b5231) throw new Error('not a pack file');
  const n = dv.getUint32(4, true), base = 8 + n;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const out = { meta: head.meta };
  for (const [k, a] of Object.entries(head.arrays)) out[k] = a.e ? thaw(buf, base + a.o, a) : new T[a.t](buf, base + a.o, a.n);
  return out;
}
/** a file that was packed in parts (the bike, the rider) -> as it was */
export function whole(buf) { const { meta, ...A } = parsePack(buf), o = new Uint8Array(meta.size); for (const k in A) o.set(new Uint8Array(A[k].buffer, A[k].byteOffset, A[k].byteLength), meta.at[k]); return o.buffer; }
/** how far the big files are, for the loading screen (bytes over the line) */
export const progress = { got: 0, all: Object.entries(FILES).reduce((s, [k, f]) => s + (/^data\/grid/.test(k) ? 0 : f[1]), 0) }; let quiet; /** resolved once everything the start waits for is here: now something else may use the line */ export const loaded = new Promise(ok => { quiet = ok; });
const ROOT = new URL('../../', import.meta.url), nap = ms => new Promise(ok => setTimeout(ok, ms));
/** A file as one buffer, unpacked if it is a .gz. The address carries the version of the file (core/files.js): a browser may keep it for ever, and a new version of the game never meets an old one. A line that breaks off gets two more tries */
export async function bytes(path) {
  const f = FILES[path], url = new URL(f ? `${path}?v=${f[0]}` : path, ROOT);
  for (let go = 1; ; go++) {
    let got = 0; const count = f && !/^data\/grid/.test(path), more = v => { if (count) { got += v.length; progress.got += v.length; if (progress.got >= progress.all) quiet(); } return v; };
    try {
      const r = await fetch(url); if (!r.ok) throw Object.assign(new Error(`${path}: HTTP ${r.status}`), { final: r.status < 500 }); const unzip = (s, a) => new Response(a[0] === 0x1f && a[1] === 0x8b ? s.pipeThrough(new DecompressionStream('gzip')) : s).arrayBuffer(); // looks at the bytes, some servers unpack a .gz themselves
      if (!r.body?.getReader) { const b = await r.arrayBuffer(), a = more(new Uint8Array(b)); return a[0] === 0x1f && a[1] === 0x8b ? await unzip(new Blob([b]).stream(), a) : b; }
      const rd = r.body.getReader(), a = await rd.read(); if (a.done) return new ArrayBuffer(0);
      const s = new ReadableStream({ start(c) { c.enqueue(more(a.value)); }, async pull(c) { const q = await rd.read(); if (q.done) c.close(); else c.enqueue(more(q.value)); } });
      return await unzip(s, a.value);
    } catch (e) { progress.got -= got; if (e.final || go > 2) throw e; await nap(700 * go); }
  }
}
export const loadPack = async path => parsePack(await bytes(path));
export const loadJson = async path => new Response(await bytes(path)).json();
