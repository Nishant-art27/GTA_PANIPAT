// node pipeline/mandi_road.mjs        After underpass.mjs: the Anaj Mandi Road and the divided road of the New Grain Market as in the owner's video (Street View of June 2023) and on the satellite picture of 13 Feb 2025.
// Both are old concrete: grey slabs, broken, without paint, with water standing in the hollows. `aged` = 1 gives an edge this look: puddles (roads_mat.js) and a low worn median with earth and grass instead of the black and white kerb
// (roads_struct.js). `gaps` = openings of that median in metres along the edge, MEASURED: beside the southern half of the market (z 2434 to 2456) and before the gate in the southern wall (x -330 to -318).
// MEASURED too: behind the market the road runs straight on to z 2722, the open map has it 13 m further east there. The number of edges stays the same. Afterwards: build_parking.mjs, then check_lanes.mjs --build. Running it twice changes nothing.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const WEB = process.env.RIDE_WEB || path.join(path.dirname(fileURLToPath(import.meta.url)), '../web'), F = path.join(WEB, 'data/roads.json'), R = JSON.parse(fs.readFileSync(F)), E = R.edges, N = R.nodes, r2 = v => Math.round(v * 100) / 100;
const len = p => { let l = 0; for (let k = 3; k < p.length; k += 3) l += Math.hypot(p[k] - p[k - 3], p[k + 2] - p[k - 1]); return r2(l); }, ends = e => [e.pts[0], e.pts[2], e.pts.at(-3), e.pts.at(-1)], P = l => l.flatMap(([x, z]) => [x, 0, z]);
/** metres along e of the point nearest to x, z */
const along = (e, x, z) => { let s = 0, b = 0, m = 1e9; const p = e.pts; for (let k = 3; k < p.length; k += 3) { const dx = p[k] - p[k - 3], dz = p[k + 2] - p[k - 1], l = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - p[k - 3]) * dx + (z - p[k - 1]) * dz) / l / l)), d = Math.hypot(p[k - 3] + dx * t - x, p[k - 1] + dz * t - z); if (d < m) { m = d; b = s + t * l; } s += l; } return b; };
const OPEN = [[-460, 2434, -460, 2456], [-330, 2481, -318, 2481]]; let n = 0, cut = 0;
E.forEach(e => {
  const [a, b, c, d] = ends(e), ns = e.name === 'Anaj Mandi Road' && !e.under && b > 2262 && d > 2262 && b < 2486 && d < 2486, ew = e.cls === 'tertiary' && !e.name && !e.under && Math.min(b, d) > 2473 && Math.max(b, d) < 2486.5 && Math.min(a, c) > -464 && Math.max(a, c) < -30; if (!ns && !ew) return;
  e.surface = 'concrete'; e.aged = 1; n++; delete e.gaps; for (const [x0, z0, x1, z1] of OPEN) { const s = [along(e, x0, z0), along(e, x1, z1)].sort((p, q) => p - q); if (s[1] - s[0] > 8) { e.gaps = [s.map(r2)]; cut++; } }
});
// the road behind the market
const J = N.findIndex(([x, , z]) => Math.hypot(x + 444, z - 2721) < 1.5);
if (J >= 0) {
  const at = E.map((e, i) => i).filter(i => E[i].a === J || E[i].b === J); if (at.length !== 3) throw new Error('three roads expected at that node, found ' + at); N[J] = [-456.6, 0, 2723.4];
  for (const i of at) { const e = E[i], o = e.a === J ? e.b : e.a, [x, , z] = N[o]; const q = z < 2600 ? [...e.pts.reduce((l, v, k) => { if (k % 3 === 0 && e.pts[k + 2] < 2640) l.push([v, e.pts[k + 2]]); return l; }, []).sort((u, v) => u[1] - v[1]), [-457.3, 2652], [-457.2, 2690], [-456.6, 2723.4]] : x < -455 ? [[-456.6, 2723.4], [x, z]] : [[-456.6, 2723.4], [-450, 2722.6], [x, z]]; if (z < 2600) e.aged = 1; e.pts = P(e.a === J === (z < 2600) ? q.reverse() : q); e.len = len(e.pts); console.log('moved', i, JSON.stringify(e.pts), e.len); }
}
E.forEach(e => { if (e.name === '' && e.cls === 'residential' && e.pts[0] < -440 && e.pts[0] > -470 && Math.min(e.pts[2], e.pts.at(-1)) > 2480 && Math.max(e.pts[2], e.pts.at(-1)) < 2735 && Math.max(e.pts[0], e.pts.at(-3)) < -440) { e.surface = 'concrete'; e.aged = 1; } });
E.forEach((e, i) => { for (const [k, q] of [[e.a, 0], [e.b, e.pts.length - 3]]) if (Math.hypot(N[k][0] + 450, N[k][2] - 2600) < 300 && Math.hypot(N[k][0] - e.pts[q], N[k][2] - e.pts[q + 2]) > 0.05) console.log('END OFF', i, N[k], e.pts.slice(q, q + 3)); });
// the road along the wall of National Fertilizers, from the small underpass to the main gate (owner's second video of 28 Dec 2026 and the satellite picture): smooth dark asphalt with a white line at both borders and nothing in the middle
let lined = 0; E.forEach(e => { if (e.osm === 259342297 && Math.max(e.pts[0], e.pts.at(-3)) < -440) { e.surface = 'asphalt'; e.lined = 1; lined += e.len; } }); console.log('asphalt with border lines', Math.round(lined), 'm');
// the two lanes into the market are concrete as well (second 104 of the video)
E.forEach(e => { const [a, b, c, d] = ends(e); if (e.cls === 'residential' && e.oneway && Math.min(a, c) > -384 && Math.max(a, c) < -372 && Math.min(b, d) > 2476 && Math.max(b, d) < 2725) e.surface = 'concrete'; });
// no zebra crossings here, so no boards for them either
const G = path.join(WEB, 'data/signs.json'), Q = JSON.parse(fs.readFileSync(G)), m0 = Q.signs.length; Q.signs = Q.signs.filter(s => !(Q.kinds[s[0]] === 'ped' && s[1] > -475 && s[1] < -60 && s[2] > 2255 && s[2] < 2500)); if (Q.signs.length !== m0) fs.writeFileSync(G, JSON.stringify(Q)); console.log('boards of zebra crossings taken away', m0 - Q.signs.length);
fs.writeFileSync(F, JSON.stringify(R)); console.log('aged edges', E.filter(e => e.aged).length, 'openings', cut, 'edges', E.length, E.map((e, i) => e.aged ? i : -1).filter(i => i >= 0).join(' '));
