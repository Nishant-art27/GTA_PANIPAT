// Real sizes of lanes, shops and buildings, always together with where the number comes from. Pure functions, no DOM.
// Fields that the data may not have yet (gap, wsrc, wd, dp, dsrc) are simply treated as "not known".
export const FT = 0.3048, GAJ = 0.83612736; // metres per foot, square metres per gaj (square yard)
/** source -> [words in the owner's own language, plain English, how sure: 3 measured .. 0 guess] */
export const SOURCE = {
  owner: ['naapa hua (aapne)', 'measured by you', 3], image: ['satellite se naapa', 'measured on the satellite picture', 2], footprint: ['building data se', 'from the mapped buildings', 2],
  parts: ['andaaza', 'the outline of the whole block is mapped, the division into houses is an estimate', 1], model: ['map aur photo se', 'built after the map and photos', 2], raster: ['satellite se naapa', 'measured from space in 2023, about 1 to 2 m exact', 2],
  row: ['andaaza', 'estimate: this row is shared between several shops', 0], class: ['andaaza', 'estimate: usual width for this kind of road', 0], map: ['map data se', 'from the mapped road line', 2], infill: ['andaaza', 'estimate: building seen from above, outline not mapped', 0], floors: ['andaaza', 'estimate from the number of floors', 0],
};
export const source = k => SOURCE[k] || SOURCE.class;
const trim = (v, d) => v.toFixed(d).replace(/\.0+$/, '');
/** 4.572 -> "4.6 m". fine = two decimals for small values (tape) */
export const metres = (v, fine) => fine && v < 10 ? `${v.toFixed(2)}\u00a0m` : v < 100 ? `${trim(v, 1)}\u00a0m` : `${Math.round(v)}\u00a0m`;
/** 4.572 -> "15 ft", under 20 ft with inches when fine: 14 ft 7 in */
export const feet = (v, fine) => { const f = v / FT; if (fine && f < 40) { let a = Math.floor(f), i = Math.round((f - a) * 12); if (i === 12) { a++; i = 0; } return i ? `${a} ft ${i} in` : `${a} ft`; } return f < 20 ? `${trim(f, 1)}\u00a0ft` : `${Math.round(f).toLocaleString('en-IN')}\u00a0ft`; };
export const both = (v, fine) => `${metres(v, fine)} (${feet(v, fine)})`;
export const gaj = m2 => { const g = m2 / GAJ; return `${g < 100 ? Math.round(g) : (Math.round(g / 5) * 5).toLocaleString('en-IN')}\u00a0gaj`; };
/** "4.5", "4.5 m", "15 ft", "15'", "15' 6\"", "15 ft 6 in" -> metres, or null. bare numbers use `unit` ('m' | 'ft') */
export function parseLen(s, unit = 'm') {
  s = String(s ?? '').trim().toLowerCase().replace(/,/g, '.').replace(/[′’]/g, "'").replace(/[″”]/g, '"'); if (!s) return null; let m = /^(\d+(?:\.\d+)?)\s*(?:'|ft|feet|foot|fut|phut)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)?)?$/.exec(s); if (m) return (+m[1] + (m[2] ? +m[2] / 12 : 0)) * FT;
  m = /^(\d+(?:\.\d+)?)\s*(m|mt|mtr|meter|metre|meters|metres|cm|"|in|inch)?$/.exec(s); if (!m) return null; const v = +m[1]; return m[2] === 'cm' ? v / 100 : /^("|in|inch)$/.test(m[2] || '') ? v / 12 * FT : m[2] ? v : unit === 'ft' ? v * FT : v;
}

/** Length along the centre line of one edge */
export const edgeLen = e => { let L = 0; const p = e.pts; for (let k = 0; k + 5 < p.length; k += 3) L += Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]); return L; };
const dirAt = (e, end) => { const p = e.pts, n = p.length; return end ? [p[n - 6] - p[n - 3], p[n - 4] - p[n - 1]] : [p[3] - p[0], p[5] - p[2]]; }; // pointing away from that end, into the edge
let nodeEdges = null, nodesOf = null;
function links(roads) { if (nodesOf !== roads) { nodesOf = roads; nodeEdges = new Map(); roads.edges.forEach((e, i) => { for (const n of [e.a, e.b]) (nodeEdges.get(n) ?? nodeEdges.set(n, []).get(n)).push(i); }); } return nodeEdges; }
/** The lane a person means: from this stretch straight on across the corners (same kind of road, bend under 32 degrees). -> {edges, len} */
export function wholeLane(roads, i) {
  const E = roads.edges, at = links(roads), used = new Set([i]), path = [i], kind = e => (e.name || '') + '|' + (e.ref || '') + '|' + e.cls; let len = edgeLen(E[i]);
  for (const end of [0, 1]) { let cur = i, node = end ? E[i].b : E[i].a, side = end; for (let guard = 0; guard < 400; guard++) { const [ax, az] = dirAt(E[cur], side), La = Math.hypot(ax, az) || 1; let best = 0.85, next = -1, ns = 0; for (const j of at.get(node) || []) { if (used.has(j) || kind(E[j]) !== kind(E[i]) || !!E[j].elev !== !!E[i].elev) continue; const s = E[j].a === node ? 0 : 1, [bx, bz] = dirAt(E[j], s), c = -(ax * bx + az * bz) / La / (Math.hypot(bx, bz) || 1); if (c > best) { best = c; next = j; ns = s; } } if (next < 0) break; used.add(next); path.push(next); len += edgeLen(E[next]); cur = next; side = ns ? 0 : 1; node = side ? E[next].b : E[next].a; } }
  return { edges: path, len };
}
/** Everything the app can say about a lane's size */
export function laneSize(roads, i) { const e = roads.edges[i]; if (!e) return null; const all = wholeLane(roads, i); return { len: edgeLen(e), whole: all.len, parts: all.edges.length, w: e.w, wsrc: e.wsrc || 'class', gap: e.gap > 0 ? e.gap : 0, dirs: e.oneway ? 1 : 2, edge: i }; }

/** where the outline of a house comes from: buildings.pack src (0 estimate, 1 Google, 2 Microsoft, 3 OpenStreetMap, 4 traced on the satellite picture, 5 modelled, +128 a mapped outline divided into several houses) */
export const outlineSource = (B, i) => { if (!B.src) return B.flags[i] & 1 ? 'infill' : 'footprint'; const q = B.src[i], s = q & 15; return !s ? 'infill' : s === 4 ? 'image' : s === 5 ? 'model' : q & 128 ? 'parts' : 'footprint'; };
/** Frontage x depth of a footprint: along the front wall (or the longest one) and square to it. -> {wd, dp, area, h, floors, src, e} */
export function buildingSize(B, i, wall = -1) {
  const s = B.start[i], n = B.start[i + 1] - s; let e = wall >= 0 && wall < n ? wall : B.front[i] < n ? B.front[i] : -1, L = 0; const at = k => [B.xy[2 * (s + k % n)], B.xy[2 * (s + k % n) + 1]];
  if (e < 0) for (let k = 0; k < n; k++) { const [ax, az] = at(k), [bx, bz] = at(k + 1), l = Math.hypot(bx - ax, bz - az); if (l > L) { L = l; e = k; } } const [ax, az] = at(e), [bx, bz] = at(e + 1); L = Math.hypot(bx - ax, bz - az) || 1; const ux = (bx - ax) / L, uz = (bz - az) / L; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, A = 0;
  for (let k = 0; k < n; k++) { const [x, z] = at(k), [X, Z] = at(k + 1), u = x * ux + z * uz, v = -x * uz + z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); A += x * Z - X * z; }
  return { wd: u1 - u0, dp: v1 - v0, area: Math.abs(A / 2), h: B.h[i], floors: B.floors[i], src: outlineSource(B, i), hsrc: B.hsrc?.[i] === 1 ? 'raster' : B.hsrc?.[i] === 2 ? 'model' : 'floors', e, wall: L };
}
/** Size of one shop: its own measured numbers if there are any, else the share of the building it sits in */
export function shopSize(B, p) {
  if (p.wd > 0 || p.dp > 0) return { wd: p.wd || 0, dp: p.dp || 0, src: p.dsrc || 'row' }; if (!(p.b >= 0)) return null; const b = buildingSize(B, p.b, p.e), w = p.t1 > p.t0 ? p.t1 - p.t0 : 0; return { wd: w || b.wall, dp: b.dp, src: b.src === 'infill' ? 'infill' : 'row' };
}
