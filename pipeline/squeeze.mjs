// The big files of the game, made small for the line. node pipeline/squeeze.mjs          -> writes what is missing or older than its source, and web/js/core/files.js (version and size of every big file)
//                                                    node pipeline/squeeze.mjs --check  -> writes nothing, says whether everything fits together ("problems 0")
// Nothing is lost: each result is read back with web/js/core/pack.js and compared bit by bit. The sources stay, the pipeline reads and writes only those.
import fs from 'node:fs'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import path from 'node:path'; import { parsePack, whole } from '../web/js/core/pack.js'; import { fileURLToPath, pathToFileURL } from 'node:url';
const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../web'), LIST = path.join(WEB, 'js/core/files.js');
const PACKS = { 'data/buildings.pack.gz': 'data/buildings.pack', 'data/nature.pack.gz': 'data/nature.pack', 'data/lights.pack.gz': 'data/lights.pack' }, PLAIN = { 'data/roads.json.gz': 'data/roads.json', 'assets/buildings/facade.bin.gz': 'assets/buildings/facade.bin' };
const PARTS = { 'assets/bike/bike.pack.gz': 'assets/bike/bike.bin.gz', 'assets/bike/hero.pack.gz': 'assets/bike/hero.bin.gz' }, GRID = 'data/nature_grid.gz', CUT = 4; // the ground of the whole city: CUT x CUT pieces, so that the start only waits for those around the rider
const MADE = ['assets/traffic/models.pack.gz']; // comes from its own tool (js/traffic/bake/merge.mjs), it only gets a version
const T = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, i8: Int8Array }, WORD = { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array }, BITS = { 1: Int8Array, 2: Int16Array, 4: Int32Array };
const nameOf = a => Object.keys(T).find(k => a instanceof T[k]), raw = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), exact = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), sha = b => crypto.createHash('sha1').update(b).digest('hex').slice(0, 10);
const rows = (b, p) => { const o = new Uint8Array(b.length); let i = 0; for (let k = 0; k < p; k++) for (let j = k; j < b.length; j += p) o[i++] = b[j]; return o; };
const zig = (d, W) => { const s = new BITS[W.BYTES_PER_ELEMENT](d.buffer), o = new W(d.length); for (let i = 0; i < o.length; i++) o[i] = (s[i] << 1) ^ (s[i] >> 31); return o; };
const divisor = a => { for (const q of [1, 10, 100, 1000]) { let ok = true; for (let i = 0; i < a.length && ok; i++) { const v = Math.round(a[i] * q); ok = Math.abs(v) < 2 ** 31 && Object.is(Math.fround(v / q), a[i]); } if (ok) return q; } return 0; };
/** how an array looks with the wish e -> bytes */
function lay(a, e) {
  if (!e.p) return raw(a); if (!e.d && !e.h) return rows(raw(e.q ? Int32Array.from(a, v => Math.round(v * e.q)) : a), e.p);
  const W = WORD[a.BYTES_PER_ELEMENT], b = e.q ? Int32Array.from(a, v => Math.round(v * e.q)) : a, u = new W(b.buffer, b.byteOffset, b.length), d = new W(u.length);
  if (e.d) for (let i = 0; i < u.length; i++) d[i] = i < e.d ? u[i] : u[i] - u[i - e.d]; else for (let s = 0; s < e.h.length; s++) for (let i = e.h[s], z = e.h[s + 1] ?? u.length, top = 0; i < z; i++) { d[i] = top - u[i]; if (u[i] >= top) top = u[i] + 1; }
  return rows(raw(zig(d, W)), e.p);
}
/** the smallest of the ways, tried on three pieces */
function choose(a, starts, record) {
  const w = a.BYTES_PER_ELEMENT, N = 1 << 17, cut = a.length < 4 * N ? [a] : [0, 0.45, 0.85].map(f => { const i = Math.floor(a.length * f / 12) * 12; return a.slice(i, i + N * 1.2); }), q = a instanceof Float32Array ? divisor(a) : 0;
  const ways = [{}, ...(record ? [{ p: record }] : w > 1 ? [{ p: w }] : [])]; if (!record) for (const d of [1, 2, 3, 4, 8]) { ways.push({ p: w, d }); if (q) ways.push({ p: w, d, q }); } if (q) ways.push({ p: w, q });
  let best = null, least = Infinity; for (const e of ways) { let s = 0; for (const c of cut) s += zlib.deflateSync(lay(c, e), { level: 6 }).length; if (s < least * (e.p ? 0.985 : 1)) { least = s; best = e; } } if (starts) { const e = { p: w, h: starts }, z = x => zlib.deflateSync(lay(a, x), { level: 6 }).length; if (z(e) < z(best)) best = e; } return best;
}
/** meta and arrays -> the .pack.gz. record: { name: bytes that belong together } */
export function squeeze(meta, arrays, parse, record = {}) {
  const head = { meta, arrays: {} }, blobs = []; let off = 0; const starts = meta?.models ? [...new Set(meta.models.flatMap(m => m.lods.map(l => l[0])))].sort((a, b) => a - b) : null;
  for (const k in arrays) { const a = arrays[k], e = choose(a, k === 'idx' ? starts : null, record[k]), b = lay(a, e), pad = (8 - b.length % 8) % 8; head.arrays[k] = { t: nameOf(a), o: off, n: a.length, e }; blobs.push(b, Buffer.alloc(pad)); off += b.length + pad; }
  let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((8 - (8 + h.length) % 8) % 8, 32)]); const n = Buffer.alloc(4); n.writeUInt32LE(h.length); const all = Buffer.concat([Buffer.from('PKR1'), n, h, ...blobs]), back = parse(exact(all));
  for (const k in arrays) if (nameOf(back[k]) !== nameOf(arrays[k]) || Buffer.compare(raw(back[k]), raw(arrays[k]))) throw new Error(`squeeze: ${k} does not come back the same`); return zlib.gzipSync(all, { level: 9 });
}
/** bike and rider: their files are a head with places and numbers of many kinds. Every kind is packed by itself, what the head does not name goes along as bytes; whole() in core/pack.js puts the file together again */
function parts(b, parse) {
  const n = 8 + b.readUInt32LE(4), H = JSON.parse(b.subarray(8, n)), all = exact(b), seg = [[Uint8Array, 0, n]], add = (C, o, len) => { if (o !== undefined && len) seg.push([C, n + o, len]); };
  for (const e of H.parts) { if (e.strands) { add(Int16Array, e.q, e.strands * 16); continue; } add(Uint16Array, e.p, e.n * 3); add(Int16Array, e.o, e.n * 2); add(Uint8Array, e.a, e.n); add(Float32Array, e.k, e.n); for (const k of ['sk', 'sw', 'c', 'm', 'x']) add(Uint8Array, e[k], e.n * 4); add(Float32Array, e.t, e.n * 2); if (!e.wide) add(Uint16Array, e.i, e.tris * 3); }
  if (H.detail) add(Uint8Array, H.detail.o, H.detail.size ** 2 * 4 * H.detail.layers); seg.sort((x, y) => x[1] - y[1]); const A = {}, at = {}, record = {}; let o = 0, k = 0; const put = (C, from, len) => { const w = C.BYTES_PER_ELEMENT; A['s' + k] = new C(all.slice(from, from + len * w)); at['s' + k++] = from; o = from + len * w; };
  for (const [C, from, len] of seg) { if (from < o || from + len * C.BYTES_PER_ELEMENT > b.length) continue; if (from > o) put(Uint8Array, o, from - o); put(C, from, len); } if (o < b.length) put(Uint8Array, o, b.length - o); for (const s in A) if (A[s] instanceof Uint8Array && A[s].length % 4 === 0 && A[s].length > 5e4) record[s] = 4;
  const z = squeeze({ size: b.length, at }, A, parse, record); if (Buffer.compare(Buffer.from(whole(exact(zlib.gunzipSync(z)))), b)) throw new Error('squeeze: a file in parts does not come back the same'); return z;
}
const write = (f, b) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', b); fs.renameSync(f + '.tmp', f); };
async function main(check) {
  const at = f => path.join(WEB, f), { FILES: had } = fs.existsSync(LIST) ? await import(pathToFileURL(LIST)) : { FILES: {} }, now = {}, bad = []; let made = 0;
  const of = b => { const { meta, ...arrays } = parsePack(exact(b)); return [meta, arrays]; };
  for (const [out, src] of Object.entries({ ...PACKS, ...PLAIN, ...PARTS })) {
    const b = fs.readFileSync(at(src)), s = sha(b), h = had[out], same = h && h[2] === s && fs.existsSync(at(out)) && fs.statSync(at(out)).size === h[1] && sha(fs.readFileSync(at(out))) === h[0]; if (same) { now[out] = h; continue; }
    if (check) { bad.push(`${out} is not made from ${src} as it is now`); continue; }
    const z = PLAIN[out] ? zlib.gzipSync(b, { level: 9 }) : PARTS[out] ? parts(zlib.gunzipSync(b), parsePack) : squeeze(...of(b), parsePack); write(at(out), z); now[out] = [sha(z), z.length, s]; made++; console.log(`${out}: ${(b.length / 1e6).toFixed(1)} -> ${(z.length / 1e6).toFixed(1)} MB`);
  }
  { const b = fs.readFileSync(at(GRID)), s = sha(b), names = Array.from({ length: CUT * CUT }, (_, i) => `data/grid/${i}.pack.gz`), whole = names.every(f => had[f]?.[2] === s && fs.existsSync(at(f)) && sha(fs.readFileSync(at(f))) === had[f][0]);
    if (whole) for (const f of names) now[f] = had[f]; else if (check) bad.push(`data/grid is not made from ${GRID} as it is now`); else {
      const [{ w, h, landcover: g }] = of(fs.readFileSync(at('data/nature.pack'))), W = w ?? g.w, H = h ?? g.h, d = new Uint32Array(exact(zlib.gunzipSync(b))), tw = Math.ceil(W / CUT), th = Math.ceil(H / CUT); if (d.length !== W * H) throw new Error('nature_grid.gz and nature.pack have different sizes');
      names.forEach((f, i) => { const x = i % CUT * tw, y = Math.floor(i / CUT) * th, pw = Math.min(tw, W - x), ph = Math.min(th, H - y), o = new Uint32Array(pw * ph); for (let r = 0; r < ph; r++) o.set(d.subarray((y + r) * W + x, (y + r) * W + x + pw), r * pw); const z = squeeze({ x, y, w: pw, h: ph }, { rgba: new Uint8Array(o.buffer) }, parsePack, { rgba: 4 }); write(at(f), z); now[f] = [sha(z), z.length, s]; }); made += names.length; console.log(`data/grid: ${(b.length / 1e6).toFixed(1)} -> ${(names.reduce((q, f) => q + now[f][1], 0) / 1e6).toFixed(1)} MB in ${names.length} pieces`);
    } }
  { const f = MADE[0], b = zlib.gunzipSync(fs.readFileSync(at(f))), H = JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))); if (!H.arrays.idx.e) { if (check) bad.push(`${f} is not squeezed`); else { write(at(f), squeeze(...of(b), parsePack)); made++; console.log(f, 'squeezed'); } } } // baked with an older tool
  for (const f of MADE) if (fs.existsSync(at(f))) { const b = fs.readFileSync(at(f)); now[f] = [sha(b), b.length]; if (check && had[f]?.[0] !== now[f][0]) bad.push(`${f}: core/files.js names another version`); }
  const text = `// Written by pipeline/squeeze.mjs, never by hand: the big files the game waits for, [version, bytes, version of the source]\nexport const FILES = {\n${Object.entries(now).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n};\n`;
  if (!check && (!fs.existsSync(LIST) || fs.readFileSync(LIST, 'utf8') !== text)) write(LIST, text); for (const l of bad) console.log('LOOK', l); console.log(`${Object.keys(now).length} big files, ${(Object.values(now).reduce((s, f) => s + f[1], 0) / 1e6).toFixed(1)} MB${check ? '' : `, ${made} made anew`}, problems ${bad.length}`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main(process.argv.includes('--check'));
