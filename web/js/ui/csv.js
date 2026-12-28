// Reads a pasted or loaded list of shops. Pure code. Accepts commas, semicolons or tabs (a copy from Excel or Google Sheets), quotes, a title row or none, metres or feet,
// latitude and longitude or the app's own x and z. Everything in it is text: nothing is ever run or turned into markup.
import { plain, fold } from './searchindex.js';
import { GROUPS } from './names.js';
import { parseLen } from './sizes.js';

/** Text -> rows of cells (RFC 4180 with a guessed separator) */
export function parseTable(src) {
  const s = String(src).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), count = c => { let n = 0, q = false; for (const x of s.slice(0, 4000)) { if (x === '"') q = !q; else if (x === c && !q) n++; } return n; }, tab = count('\t'), semi = count(';'), comma = count(','), sep = tab ? '\t' : semi > comma ? ';' : ',';
  const rows = []; let row = [], cell = '', q = false, start = true, no = 1, from = 1;
  const end = () => { row.push(cell.trim()); cell = ''; start = true; }, close = () => { end(); if (row.some(c => c)) rows.push({ no: from, c: row }); row = []; from = no + 1; };
  for (let i = 0; i < s.length; i++) { const x = s[i]; if (q) { if (x === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else { if (x === '\n') no++; cell += x; } } else if (x === '"' && start && s.indexOf('"', i + 1) > 0) { q = true; start = false; } else if (x === sep) end(); else if (x === '\n') { close(); no++; from = no; } else { if (x !== ' ') start = false; cell += x; } }
  if (cell || row.length) close(); return rows;
}
const HEAD = [['name', /^(shop ?name|name|shop|naam|title|dukaan)$/], ['grp', /^(category|cat|kind|type|group|grp)$/], ['pos', /^(position|location|coordinates?|gps|lat ?(long?|lng)|x ?z|latitude ?longitude)$/], ['lat', /^(lat|latitude)$/], ['lng', /^(lng|lon|long|longitude)$/], ['x', /^x$/], ['z', /^z$/], ['wd', /^(width|front|frontage|front width|wd|breadth|w)( (m|mtr|metres?|meters?|ft|feet|foot))?$/], ['dp', /^(depth|length|dp|deep|d|l)( (m|mtr|metres?|meters?|ft|feet|foot))?$/], ['floor', /^(floor|level)$/]];
const WORDS = Object.entries(GROUPS).map(([g, v]) => ({ g, label: plain(v[0]), all: new Set([g, ...plain(v[0]).split(' '), ...plain(v[3]).split(' ')]) }));
/** "Grocery", "मेडिकल", "kirana store" -> group key, or null when nobody knows */
export function groupFrom(t) {
  const p = plain(t); if (!p) return null; const w = p.split(' '); for (const o of WORDS) if (o.g === p || o.label === p) return o.g; let best = null, bs = 0;
  for (const o of WORDS) { if (o.g === 'shop') continue; let n = 0; for (const a of w) { if (a.length < 3 || /^(shop|store|and|the)$/.test(a)) continue; const f = fold(a); for (const b of o.all) if (b === a || fold(b) === f || (a.length > 3 && b.startsWith(a)) || (b.length > 3 && a.startsWith(b))) { n += b === a ? 1.2 : 1; break; } } if (n > bs) { bs = n; best = o.g; } }
  return best || (/^(shop|store|dukaan|dukan|other)$/.test(p) ? 'shop' : null);
}
const nums = s => (String(s).match(/-?\d+(?:\.\d+)?/g) || []).map(Number), isNum = s => /^-?\d+(\.\d+)?$/.test(s);
/** meta = data/meta.json origin {lat, lng, mLat, mLon}. -> {rows: [{line, name, grp, kindText, x, z, wd, dp, floor, bad, note}], title: had a title row} */
export function readShops(src, geo) {
  const T = parseTable(src); if (!T.length) return { rows: [], title: false }; const heads = T[0].c.map(c => { const p = plain(c); return HEAD.find(h => h[1].test(p))?.[0]; }), title = heads.filter(Boolean).length >= 2 && !T[0].c.some(isNum) && heads.includes('name'), units = {}; let col = null;
  if (title) { col = {}; heads.forEach((k, i) => { if (k && col[k] === undefined) { col[k] = i; units[k] = /\b(ft|feet|foot)\b/.test(plain(T[0].c[i])) ? 'ft' : 'm'; } }); T.shift(); }
  const xz = (a, b) => { const geoPair = (la, ln) => la > 28 && la < 31 && ln > 75.5 && ln < 78.5 ? [(ln - geo.lng) * geo.mLon, -(la - geo.lat) * geo.mLat] : null; return geoPair(a, b) || geoPair(b, a) || (Math.abs(a) < 20000 && Math.abs(b) < 20000 && Number.isFinite(a) && Number.isFinite(b) ? [a, b] : null); };
  const rows = T.map(({ no, c }) => {
    const r = { line: no, name: '', kindText: '', grp: 'shop', x: null, z: null, wd: 0, dp: 0, floor: 0, bad: '', note: [] }; let p = null, w = '', d = '';
    if (col) { const g = k => col[k] === undefined ? '' : c[col[k]] || ''; r.name = g('name'); r.kindText = g('grp'); if (g('pos')) { const n = nums(g('pos')); if (n.length >= 2) p = xz(n[0], n[1]); } else if (g('lat') && g('lng')) p = xz(nums(g('lat'))[0], nums(g('lng'))[0]); else if (g('x') && g('z')) p = xz(nums(g('x'))[0], nums(g('z'))[0]); w = g('wd'); d = g('dp'); r.floor = Math.max(0, Math.min(60, nums(g('floor'))[0] | 0)); }
    else { r.name = c[0] || ''; const rest = c.slice(1); if (rest.length && !nums(rest[0]).length) r.kindText = rest.shift(); else if (rest.length && !isNum(rest[0]) && nums(rest[0]).length < 2) r.kindText = rest.shift(); if (rest.length && !isNum(rest[0]) && nums(rest[0]).length >= 2) { const n = nums(rest.shift()); p = xz(n[0], n[1]); } else if (isNum(rest[0] || '') && isNum(rest[1] || '')) { p = xz(+rest[0], +rest[1]); rest.splice(0, 2); } w = rest[0] || ''; d = rest[1] || ''; }
    r.name = r.name.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim().slice(0, 90); r.kindText = r.kindText.slice(0, 60); if (!/[\p{L}\p{N}]/u.test(r.name)) r.bad = 'No name'; else if (!p) r.bad = 'No position'; else [r.x, r.z] = p;
    const g = groupFrom(r.kindText); if (g) r.grp = g; else if (r.kindText) r.note.push(`kind "${r.kindText}" is not known, saved as Shop`); for (const [k, v, n] of [['wd', w, 'width'], ['dp', d, 'depth']]) { if (!v) continue; const m = parseLen(v, units[k] || 'm'); if (m >= 0.3 && m <= 200) r[k] = m; else r.note.push(`${n} "${v.slice(0, 16)}" could not be read`); } return r;
  });
  return { rows, title };
}
