// Ground of the whole city: one sheet with holes for canals and ponds, coloured by this month's satellite pictures and textured with real CC0 materials.
// Parts: groundmesh_tex.js (loading) _local.js (fine map round the rider) _water.js _plants.js (grass, crops, litter) _parks.js
import * as THREE from 'three';
import { loadPack } from '../core/pack.js';
import { groundArrays, gridTexture, colourTexture, noiseTexture, sendNow } from './groundmesh_tex.js';
import { LocalMap } from './groundmesh_local.js';
import { holes } from './landmarks_underpass.js';
/** cuts convex pieces [[x, z] ..] out of the flat sheet: every triangle they touch is split along their edges, what lies inside is dropped */
function cut(geo, H) {
  if (!H.length) return; const box = H.map(h => [Math.min(...h.map(p => p[0])), Math.min(...h.map(p => p[1])), Math.max(...h.map(p => p[0])), Math.max(...h.map(p => p[1]))]), all = [0, 1, 2, 3].map(k => (k < 2 ? Math.min : Math.max)(...box.map(b => b[k]))), { gv, gi } = geo, I = [], V = [];
  const split = (P, a, b, s) => { const o = [], n = [], d = p => s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])); for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], u = d(p), v = d(q); (u >= 0 ? n : o).push(p); if (u >= 0 !== v >= 0) { const t = u / (u - v), c = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; o.push(c); n.push(c); } } return [o, n]; };
  for (let i = 0; i < gi.length; i += 3) { const T = [0, 1, 2].map(k => [gv[2 * gi[i + k]], gv[2 * gi[i + k] + 1]]), lo = k => Math.min(T[0][k], T[1][k], T[2][k]), hi = k => Math.max(T[0][k], T[1][k], T[2][k]); if (lo(0) > all[2] || hi(0) < all[0] || lo(1) > all[3] || hi(1) < all[1]) { I.push(gi[i], gi[i + 1], gi[i + 2]); continue; }
    let parts = [T], hit = false; H.forEach((h, j) => { const b = box[j]; if (lo(0) > b[2] || hi(0) < b[0] || lo(1) > b[3] || hi(1) < b[1]) return; const c = h.reduce((s, p, k) => { const q = h[(k + 1) % h.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1; parts = parts.flatMap(P => { const keep = []; let rest = P; for (let k = 0; k < h.length && rest.length > 2; k++) { const [o, n] = split(rest, h[k], h[(k + 1) % h.length], c); if (o.length > 2) keep.push(o); rest = n; } if (rest.length > 2) { hit = true; return keep; } return [P]; }); });
    if (!hit) { I.push(gi[i], gi[i + 1], gi[i + 2]); continue; } for (const P of parts) for (let k = 1; k + 1 < P.length; k++) { const n = gv.length / 2 + V.length / 2; V.push(...P[0], ...P[k], ...P[k + 1]); I.push(n, n + 1, n + 2); } }
  const g = new Float32Array(gv.length + V.length); g.set(gv); g.set(V, gv.length); geo.gv = g; geo.gi = Uint32Array.from(I);
}
/** Shared by the ground shader and the plants: what grows at world position p */
export const GRID_GLSL = `
uniform sampler2D tGrid, tCol, tNoi, tLoc, tPlot; uniform vec4 uG, uPl; uniform vec2 uGS; uniform vec4 uL;
ivec2 gridCell(vec2 q){ ivec2 s = ivec2(uGS), c = ivec2(floor(q)); c = abs(c); c = c % (s * 2); return min(c, s * 2 - 1 - c); }
// field border: x = distance to it (m), yz = direction into the field
vec3 fieldEdge(vec2 gp, float b){ float sd = b * 25.5; if (sd > 6.) return vec3(sd, 0., 0.); vec2 e = vec2(.6, 0.); vec2 g = vec2(texture(tGrid, (gp + e.xy) / uGS).b - texture(tGrid, (gp - e.xy) / uGS).b, texture(tGrid, (gp + e.yx) / uGS).b - texture(tGrid, (gp - e.yx) / uGS).b); return vec3(sd, g / max(length(g), 1e-4)); }
int fieldCode(vec2 gp, vec3 e){ return int(texelFetch(tGrid, gridCell(gp + e.yz * max(0., 4.6 - e.x) / uG.z), 0).a * 255. + .5); }
// Fields are watered strip by strip: low ridges of earth along the rows every 7 to 8 m, now and then one across. That is the usual way here; where each ridge runs is a guess.
// r = (across, along) the rows -> x = metres to the next ridge along (with its side), y = number of the plot 0..1, z = metres to the next ridge across, w = 1 just watered
vec4 strips(vec2 r, int kind){ float s = kind == 5 ? 13. : 7.6, u = (r.x + 1.1 * sin(r.y * .037)) / s, i = floor(u), v = r.y / 46. + fract(sin(i * 12.9898) * 43758.5453), j = floor(v), q = fract(sin(dot(vec2(i, j), vec2(12.9898, 78.233))) * 43758.5453); u = fract(u); v = fract(v); return vec4((u < .5 ? u : u - 1.) * s, q, min(v, 1. - v) * 46., step(.93, fract(q * 17.3))); }
// one plot is a little darker, yellower or bluer than the next; how thick the crop stands
vec3 plotTint(float q){ return (.80 + .42 * q) * mix(vec3(1.14, 1.02, .80), vec3(.88, .98, 1.06), fract(q * 7.3)); }
float fieldFrom(float sd, float nearRoad){ return min(sd, (1. - nearRoad) * 8. - 2.4); } // metres into the crop: it starts behind the border and about 3 m from a road
float growth(float q, float n2g, float n3g){ return (q - .5) * .34 + (n2g - .5) * .6 + (n3g - .5) * .3; }
// the green the satellite saw, without the haze in between
vec3 leafCol(vec3 mac){ return max(mac - vec3(.020, .010, .026), vec3(.006)); }
// open ground in the town: x = weedy plot, y = foot track
vec2 openGround(vec2 p, vec4 n2, vec4 n3, float eg){ float tr = abs(texture(tNoi, p / 390. + .55).r - .5 + (n2.r - .5) * .04), track = smoothstep(.016, .006, tr); return vec2(smoothstep(.54, .62, texture(tNoi, p / 181. + .27).r + eg) * (1. - track), track); }
vec4 localMap(vec2 p){ vec2 u = (p - uL.xy) * uL.z, a = abs(u - .5); float m = max(a.x, a.y); if (m > .498 || uL.w < .5) return vec4(0.); return texture(tLoc, u) * smoothstep(.498, .42, m); }
// whose front: x = house, y = direction of its wall, w = 1 on a front
vec4 plotAt(vec2 p){ vec2 u = (p - uPl.xy) * uPl.z, a = abs(u - .5); return uPl.w < .5 || max(a.x, a.y) > .497 ? vec4(0.) : textureLod(tPlot, u, 0.); }
// the same, exact at the border between two fronts (the map has 0.25 m per pixel): e = metres to the border
vec4 frontAt(vec2 p, out float e){ vec4 P = plotAt(p); float a = P.g * 3.14159265, t = (P.b - .5) * 16.; vec2 al = vec2(cos(a), sin(a)), c = (floor((p - uPl.xy) * 4.) + .5) * .25 + uPl.xy; float o = dot(p - c, al); e = t < 0. ? o - t : t - o; if (P.a > .5 && e < 0.) { vec4 Q = plotAt(p + al * (t < 0. ? -.27 : .27)); if (Q.a > .5) P = Q; e = - e; } return P; }
// how that front is made (a guess, by house): 0 cast concrete, 1 brick pavers, 2 chequered tiles, 3 kota stone, 4 bare earth, 5 old asphalt
int frontKind(float id){ float k = fract(id * 37.31 + .13); return id > .5 ? (k < .40 ? 0 : k < .62 ? 1 : k < .80 ? 2 : k < .89 ? 3 : 5) : (k < .33 ? 0 : k < .60 ? 1 : k < .70 ? 2 : k < .77 ? 3 : 4); }`;
const FRAG = `
precision highp sampler2DArray; uniform sampler2DArray tAlb, tDet; uniform vec4 uLay[NL]; uniform vec3 uMean[NL]; varying vec3 vWp; varying vec3 vNw;
vec3 gCol, gNor; float gRough, gAo;
#define EARTH 0
#define DUST 1
#define HARD 2
#define BRICK 3
#define RUBBLE 4
#define WEEDS 5
#define LAWN 6
#define PLOUGH 7
#define LITTER 8
#define CONC 9
void layer(int k, vec2 p, float ix, vec2 dx, vec2 dy, out vec4 c, out vec4 d){ // two shifted copies, mixed by noise: the tiling disappears
  float s = uLay[k].x; vec2 uv = p * s; dx *= s; dy *= s; float l = ix * 7., i = floor(l), f = smoothstep(.25, .75, l - i); vec2 oa = fract(vec2(.37, .73) * i + .11), ob = fract(vec2(.37, .73) * (i + 1.) + .11);
  if (f < .02) { c = textureGrad(tAlb, vec3(uv + oa, k), dx, dy); d = textureGrad(tDet, vec3(uv + oa, k), dx, dy); } else if (f > .98) { c = textureGrad(tAlb, vec3(uv + ob, k), dx, dy); d = textureGrad(tDet, vec3(uv + ob, k), dx, dy); }
  else { vec4 a = textureGrad(tAlb, vec3(uv + oa, k), dx, dy), b = textureGrad(tAlb, vec3(uv + ob, k), dx, dy); float m = clamp(f + (b.a - a.a) * .9 * (1. - abs(f * 2. - 1.)), 0., 1.); m = smoothstep(.3, .7, m); c = mix(a, b, m); d = mix(textureGrad(tDet, vec3(uv + oa, k), dx, dy), textureGrad(tDet, vec3(uv + ob, k), dx, dy), m); } }
// a line of half width w at distance d; f = metres per pixel across it: thinner than a pixel it fades instead of sparkling
float bar(float d, float w, float f){ return clamp((w - d) / max(f, .10) + .5, 0., 1.) * min(1., 2.5 * w / max(f, 1e-3)); }
void groundSurface(){
  vec2 p = vWp.xz, dx = dFdx(p), dy = dFdy(p), gp = (p - uG.xy) / uG.z, guv = gp / uGS; float dist = length(vWp - cameraPosition), up = vWp.y;
  vec4 n1 = texture(tNoi, p / 113.), n2 = texture(tNoi, p / 27. + .37), n3 = texture(tNoi, p / 6.1 + .71), g = texture(tGrid, guv); vec3 mac = texture(tCol, guv).rgb, e = fieldEdge(gp, g.b); int code = fieldCode(gp, e), kind = code & 7; vec4 L = localMap(p);
  float nn = n2.g * .55 + n3.g * .45, veg = g.r + (n2.r - .5) * .35 + (n3.g - .5) * .45 - L.g * .12, wet = 0., furrow = 0., row = 0.; int A = EARTH, B = DUST; float m = 0., pv = 0.; vec3 ca = mac, cb = mac; const vec3 soil = vec3(.185, .143, .102);
  if (up < -.04) { A = EARTH; B = WEEDS; m = smoothstep(.35, .65, nn + .1 + up * .25) * .9; ca = vec3(.17, .135, .1); cb = vec3(.10, .105, .05); wet = smoothstep(-.55, -1.1, up); }
  else if (kind > 0 && kind < 7) { // fields: soil below, leaves above, mean colour = what the satellite saw this week
    bool ns = (code & 8) > 0; vec2 r = ns ? p.xy : p.yx, fp = abs(dx) + abs(dy); if (!ns) fp = fp.yx; // fp = metres per pixel across and along the rows
    vec4 S = strips(r, kind); float slant = 1. / max(-normalize(vWp - cameraPosition).y, .05), ridge = bar(abs(S.x), .20, fp.x), earth = max(ridge, bar(S.z, .17, fp.y)), cover0 = clamp(g.r * 1.15 + .12, .1, .97), cover = clamp(cover0 + growth(S.y, n2.g, n3.g) * .55, .06, .97), closed = 0.; A = PLOUGH; B = LAWN; ca = soil * (.84 + .32 * fract(S.y * 5.7));
    if (kind == 4) { B = EARTH; cb = soil * 1.08; m = smoothstep(.55, .75, nn) * .6; furrow = sin(r.x * 14.) * .5 * (1. - smoothstep(.08, .26, fp.x)); ca *= (.76 + .50 * S.y) * (1. + furrow * .16); }
    else if (kind == 6) { A = DUST; B = WEEDS; ca = vec3(.25, .2, .125); cb = vec3(.2, .17, .09); m = smoothstep(.45, .7, nn); row = sin(r.x * 28.) * (1. - smoothstep(.04, .13, fp.x)); ca *= (.84 + .30 * S.y) * (1. + row * .12); }
    else { // close by one sees soil between the rows, at a flat angle only leaves
      float sp = kind == 1 ? .225 : .45, aa = kind == 3 ? 1. : smoothstep(sp * .15, sp * .5, fp.x), w = abs(fract(r.x / sp + n3.r * .12) * 2. - 1.), drill = kind == 1 ? bar(abs(fract(r.x / 2.2) - .5) * 2.2, .10, fp.x) : 0.; closed = 1. - pow(1. - cover, clamp(slant * .5, 1., 5.));
      float cr = kind == 1 ? min(cover, .62) : cover; row = smoothstep(cr * 1.25, cr * .55, w); m = clamp(mix(row * .92, closed, aa) + (n3.a - .5) * .4 * (1. - aa), 0., 1.) * (1. - .25 * drill); // drill = the gap between two passes of the seed drill
      cb = max((leafCol(mac) - soil * (1. - cover0) * .7) / max(cover0, .4), vec3(.016, .036, .007)); if (kind != 2) cb = mix(cb, vec3(.044, .092, .016) * (.8 + .4 * n1.g), .45); cb *= plotTint(S.y) * (1. - .30 * drill) * .80;
      if (kind == 2) { float y = smoothstep(.35, .6, n3.a) * .55; cb = mix(cb, vec3(.42, .33, .02), y); } }
    m *= 1. - .9 * earth; ca = mix(ca, mix(soil * 1.30, vec3(.085, .100, .038), smoothstep(.45, .65, n3.g * .6 + n2.b * .4) * .7), earth * .8); furrow += sign(S.x) * ridge * smoothstep(.02, .12, abs(S.x)) * .8; { float w = S.w * (1. - earth); ca *= 1. - .42 * w; if (kind == 4 || kind == 6) cb *= 1. - .42 * w; } // just watered: darker, but no mirror
    float bund = smoothstep(1.15, .45, fieldFrom(e.x, L.g) + (n3.g - .5) * .5); if (bund > .02) { if (bund > .5) { A = WEEDS; ca = vec3(.15, .14, .075); B = EARTH; cb = soil * 1.15; m = smoothstep(.4, .65, nn); } else m *= 1. - bund; } }
  else {
    bool park = kind == 7, bank = kind == 0 && (code & 24) == 24, bare = (code & 8) > 0 && !park && !bank, paved = (code & 16) > 0 && !bank; float tread = park ? 0. : float((int(texelFetch(tGrid, gridCell(gp + (n2.rg - .5) * 2.4), 0).a * 255. + .5) >> 5) & 3); float litter = smoothstep(.34, .72, g.g + (n3.g - .5) * .55 + L.b * .15), town = bare ? 0. : 1.;
    // open town ground changes every few metres: trodden earth, ash and cement, damp hollows, weedy plots, foot tracks
    float eg = (n3.g - .5) * .16 + (n3.a - .5) * .05, s1 = texture(tNoi, p / 211.).r + eg, s2 = texture(tNoi, p / 149. + .41).g + eg, s3 = texture(tNoi, p / 263. + .83).r + eg;
    if (!park && !paved) { vec2 og = openGround(p, n2, n3, eg); float dry = og.x, track = og.y, k; k = smoothstep(.50, .58, s2); ca *= 1. - .30 * k; k = smoothstep(.60, .67, s1) * .8; ca = mix(ca, vec3(.150, .141, .128) * (.8 + .4 * n2.g), k); k = smoothstep(.70, .77, s3); ca *= 1. - .42 * k; wet = k * .18; veg += .44 * dry * (1. - tread * .28) - .3 * track - .12 - .17 * tread; ca *= 1. + .22 * track;
      ca = mix(ca, vec3(.150, .132, .110), smoothstep(.72, .97, L.g + eg * .5) * .65); ca = mix(ca, vec3(.165, .150, .130), smoothstep(.72, .80, L.r + eg * .4) * .6); }
    A = nn + L.g * .22 + (bare ? .12 : 0.) > .55 ? DUST : EARTH; float hard = town * smoothstep(.56, .64, n2.g * .5 + n3.r * .28 + L.g * .24 + smoothstep(.70, .78, L.r + eg * .5) * .22), brick = smoothstep(.70, .76, n1.r * .30 + n2.b * .34 + n3.g * .34 + L.r * .05) * (1. - L.g * .8), weeds = smoothstep(.20, .52, veg + (1. - L.g) * .05), lawn = smoothstep(park ? .18 : .66, park ? .5 : .9, veg + (park ? .3 : 0.));
    if (paved) { hard = max(hard, .9); weeds *= .3; } if (L.a > .6) { A = CONC; ca = vec3(.30, .26, .215); hard = 0.; brick = 0.; weeds *= .15; lawn = 0.; litter *= .5; }
    float best = 0.; B = A; if (hard > best) { best = hard; B = HARD; } if (brick > best) { best = brick; B = n1.g > .5 ? BRICK : RUBBLE; } if (weeds > best) { best = weeds; B = WEEDS; } if (lawn > .3 && lawn >= weeds * .8) { best = max(lawn, best); B = LAWN; } if (litter > best) { best = litter; B = LITTER; } m = best;
    if (B == WEEDS) cb = mix(mac, mix(vec3(.195, .160, .088), vec3(.092, .102, .044), smoothstep(.38, .62, n2.r * .6 + n3.g * .4 + g.r * .5 - .1)), .62); else if (B == LAWN) cb = mix(mac, vec3(.105, .125, .045), park ? .5 : .3); else if (B == LITTER) cb = vec3(.135, .105, .072); if (paved) { B = CONC; cb = vec3(.29, .255, .21); m = max(m, .85); }
    if (A == DUST) ca *= 1.12;
    // ---- paved aprons between road and walls: every house has made its own, square to its wall
    float ap = park ? 0. : max(L.a > .6 ? 0. : L.a / .45, tread * .27 - .18 + (L.r + L.g) * .12); ap = smoothstep(.34, .46, ap + (n3.g - .5) * .30 + (n2.g - .5) * .16);
    float bd = 9.; vec4 P = ap > .02 && dist < 120. ? frontAt(p, bd) : vec4(0.); bool own = P.a > .5; int T = own ? frontKind(P.r) : 0; if (T == 4) { if (L.r > .87) T = 0; else ap = 0.; } // bare earth, with a strip of concrete along the wall
    if (ap > .02) {
      float ny = texture(tNoi, p / 233. + .37).r + (n3.r - .5) * .02, k2 = own ? fract(P.r * 91.73 + .57) : .5, an = own ? P.g * 3.14159265 : 0., wn = smoothstep(.42, .75, n2.g * .55 + n3.g * .45), corner = smoothstep(.62, .95, L.r + (n3.g - .5) * .35), nr = smoothstep(55., 14., dist); vec3 pc; int K = CONC; vec2 al = vec2(cos(an), sin(an)), q = vec2(dot(p, al), dot(p, vec2(-al.y, al.x))); if (!own) T = ny < .50 ? 0 : ny < .60 ? 1 : 5;
      if (T == 0) { float js = own ? mix(1.2, 3.05, k2) : 3.05; pc = vec3(.232, .212, .184) * (.80 + .36 * n2.g) * (.80 + .40 * k2); vec2 j = abs(fract(q / js + .5) - .5) * js; pc *= 1. - .45 * nr * smoothstep(.03, .008, min(j.x, j.y)); }
      else if (T == 1) { vec2 b2 = q / vec2(.215, .108); b2.x += .5 * mod(floor(b2.y), 2.); vec2 f = fract(b2), ce = floor(b2); float id = fract(sin(dot(mod(ce, 512.), vec2(12.99, 78.23))) * 43758.5), j = smoothstep(.002, .011, min(min(f.x, 1. - f.x) * .215, min(f.y, 1. - f.y) * .108)); float kc = own ? k2 : step(.55, texture(tNoi, p / 97. + .6).r) * .6; pc = (kc < .45 ? vec3(.245, .115, .082) : kc < .84 ? vec3(.205, .193, .174) : vec3(.305, .225, .105)) * mix(.93, (.80 + .36 * id) * mix(.42, 1., j), nr); }
      else if (T == 2) { vec2 f = fract(q / .30), ce = floor(q / .30); float id = fract(sin(dot(mod(ce, 512.), vec2(12.99, 78.23))) * 43758.5), j = smoothstep(.002, .010, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)) * .30), ch = mod(ce.x + ce.y, 2.), gr = smoothstep(9., 3., dist) * step(.5, fract(f.x * 6.)) * step(.5, fract(f.y * 6.)); vec3 c1 = k2 < .5 ? vec3(.215, .080, .062) : vec3(.225, .215, .196), c2 = k2 < .5 ? vec3(.335, .290, .215) : vec3(.130, .126, .120); pc = mix(mix(c1, c2, .45), mix(c1, c2, ch) * (.86 + .26 * id) * mix(.5, 1., j) * (1. - .16 * gr), nr); }
      else if (T == 3) { vec2 b2 = q / vec2(.90, .60); b2.x += .5 * mod(floor(b2.y), 2.); vec2 f = fract(b2), ce = floor(b2); float id = fract(sin(dot(mod(ce, 512.), vec2(12.99, 78.23))) * 43758.5), j = smoothstep(.003, .010, min(min(f.x, 1. - f.x) * .90, min(f.y, 1. - f.y) * .60)); pc = mix(vec3(.128, .146, .118), vec3(.168, .172, .146), id) * mix(1., mix(1.35, .92 + .2 * n3.g, j), nr); }
      else { pc = vec3(.112, .106, .098) * (.85 + .4 * n2.g); K = HARD; }
      pc = mix(pc, vec3(.200, .166, .124), clamp(wn * .42 + corner * .34, 0., .62) * (own ? .45 + .8 * fract(P.r * 57.9) : 1.)); pc *= 1. - .42 * smoothstep(.60, .70, n3.b * .55 + n2.r * .45) * (own && P.r > .5 ? 1. : .6); // dust gathers in the corners, oil and water leave dark patches
      if (own && bd < .3) { float se = smoothstep(.03 + .16 * n3.g * n3.g, .0, bd + (n3.b - .5) * .05) * nr; pc = mix(pc, mix(vec3(.105, .086, .060), vec3(.070, .088, .034), smoothstep(.50, .62, n3.a)), se * .75); } // earth and weeds in the joint between two fronts
      float hole = smoothstep(.70, .76, n2.b * .5 + n3.g * .5) * .85; // here and there it is broken down to earth
      if (ap > .5 - hole * .2) { B = m > .5 && hole > .4 ? B : A; cb = B == A ? ca : cb; A = K; ca = pc; pv = .94; m = max(hole, clamp(1. - ap, 0., 1.) * .7) * (1. - .5 * nr * step(hole, .1)); } else m = max(m, ap * .3); wet *= .5; } }
  if (dist > 520.) { gCol = mix(ca, cb, m) * (.84 + .32 * n2.g); gNor = vNw; gRough = .95; gAo = 1.; }
  else {
    vec4 a, b, da, db; float ix = texture(tNoi, p / 41. + .19).r, fl = .8 * smoothstep(14., 90., dist); layer(A, p, ix, dx, dy, a, da); a.rgb = mix(a.rgb, uMean[A], fl); vec3 qa = a.rgb / uMean[A]; qa = mix(vec3(dot(qa, vec3(.3, .55, .15))), qa, uLay[A].z); vec3 xa = mix(a.rgb * (.30 / (uMean[A].r + .04)), qa * ca, max(uLay[A].y, pv));
    if (m > .01 && A != B) { layer(B, p, ix, dx, dy, b, db); b.rgb = mix(b.rgb, uMean[B], fl); vec3 qb = b.rgb / uMean[B]; qb = mix(vec3(dot(qb, vec3(.3, .55, .15))), qb, uLay[B].z); vec3 xb = mix(b.rgb * (.26 / (uMean[B].r + .04)), qb * cb, uLay[B].y); float q = clamp(m + (b.a - a.a) * .55 * (1. - abs(m * 2. - 1.)), 0., 1.); q = mix(smoothstep(.3, .7, q), m, smoothstep(60., 260., dist)); gCol = mix(xa, xb, q); da = mix(da, db, q); a.a = mix(a.a, b.a, q); } else gCol = xa;
    float far = smoothstep(18., 140., dist); gCol *= mix(1., .80 + .40 * n3.g, .55) * (.86 + .28 * n2.g); vec2 t = da.xy * 2. - 1.; float k = 1.15 * (1. - far * .75); gNor = normalize(vNw + vec3(t.x * k + ((code & 8) > 0 ? furrow : 0.) * .5, 0., -t.y * k + ((code & 8) > 0 ? 0. : furrow) * .5)); gAo = mix(.55 + .45 * da.w, 1., .25 + far * .5) * mix(.82, 1.06, a.a); gRough = .93 - .08 * a.a; }
  gAo *= 1. - .5 * smoothstep(.62, 1., L.r) - .30 * L.b; gCol *= 1. - .22 * smoothstep(.80, 1., L.r + (n3.g - .5) * .2); gCol *= mix(vec3(1.), vec3(.42, .43, .42), wet); gRough = mix(gRough, .35, wet); }
`;
let early = null; const load = ctx => Promise.all([sendNow(ctx, groundArrays(Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()))), sendNow(ctx, gridTexture(ctx, ctx.data.nature.meta)), sendNow(ctx, colourTexture()), loadPack('data/nature_geo.pack')]);
/** main.js calls this before any module is created: the pictures are decoded while the other modules start */
export function prepare(ctx) { if (ctx.data.nature) return early = load(ctx); }
export async function create(ctx) {
  const N = ctx.data.nature; if (!N) throw new Error('nature.pack missing'); const M = N.meta; ctx.data.lc = N.lc;
  const [arr, grid, col, geo] = await (early ?? load(ctx)); early = null;
  const byTile = new Map(); for (let i = 0; i < N.tiles.length; i += 4) byTile.set(N.tiles[i] + ',' + N.tiles[i + 1], [N.tiles[i + 2], N.tiles[i + 3]]);
  const local = new LocalMap(ctx, (key, v) => { const t = byTile.get(key); if (t) for (let i = t[0]; i < t[0] + t[1]; i++) v.push(N.x[i], N.z[i], N.x[i] + 0.01, N.z[i], N.r[i], 2); });
  const uniforms = { tGrid: { value: grid }, tCol: { value: col }, tNoi: { value: noiseTexture() }, tLoc: local.tex, uL: local.uniform, tPlot: local.plotTex, uPl: local.plotUniform, uG: { value: new THREE.Vector4(M.x0, M.z0, M.res, 0) }, uGS: { value: new THREE.Vector2(M.w, M.h) } };
  const U = { ...uniforms, tAlb: { value: arr.albedo }, tDet: { value: arr.detail }, uLay: { value: arr.layers.map(l => new THREE.Vector4(1 / l.size, l.tint, l.name === 'weeds' ? 0.22 : l.name === 'lawn' ? 0.5 : 0.85, 0)) }, uMean: { value: arr.layers.map(l => new THREE.Vector3(...l.mean)) } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), frag = GRID_GLSL + FRAG.replaceAll('NL', arr.layers.length);
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vNw;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz; vNw = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + frag).replace('#include <map_fragment>', 'groundSurface(); diffuseColor.rgb = max(gCol, vec3(.004));').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gNor, 0.)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAo; reflectedLight.indirectSpecular *= gAo; reflectedLight.directDiffuse *= mix(1., gAo, .35);'); };
  ctx.mat.patch(mat);
  // ground sheet + banks in one mesh
  const pits = holes(); cut(geo, pits);
  const ng = geo.gv.length / 2, nb = geo.bi.length, pos = new Float32Array((ng + nb) * 3), nor = new Int8Array((ng + nb) * 4), idx = new Uint32Array(geo.gi.length + nb), V = (i, k) => geo.bv[geo.bi[i] * 3 + k];
  for (let i = 0; i < ng; i++) { pos[3 * i] = geo.gv[2 * i]; pos[3 * i + 2] = geo.gv[2 * i + 1]; nor[4 * i + 1] = 127; }
  const up = (I, get, put) => { for (let i = 0; i < I; i += 3) { const [ax, az] = get(i), [bx, bz] = get(i + 1), [cx, cz] = get(i + 2), f = (bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 0; put(i, i); put(i + 1, f ? i + 1 : i + 2); put(i + 2, f ? i + 2 : i + 1); } };
  up(geo.gi.length, i => [geo.gv[2 * geo.gi[i]], geo.gv[2 * geo.gi[i] + 1]], (o, i) => { idx[o] = geo.gi[i]; });
  up(nb, i => [V(i, 0), V(i, 2)], (o, i) => { const q = ng + o; pos[3 * q] = V(i, 0); pos[3 * q + 1] = V(i, 1); pos[3 * q + 2] = V(i, 2); idx[geo.gi.length + o] = q; });
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let q = ng; q < ng + nb; q += 3) { a.fromArray(pos, 3 * q); b.fromArray(pos, 3 * q + 3).sub(a); c.fromArray(pos, 3 * q + 6).sub(a); b.cross(c).normalize(); if (b.y < 0) b.negate(); for (let k = 0; k < 3; k++) { nor[4 * (q + k)] = b.x * 127; nor[4 * (q + k) + 1] = b.y * 127; nor[4 * (q + k) + 2] = b.z * 127; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'ground'; mesh.position.y = -0.02; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = 2; ctx.scene.add(mesh); // drawn late: houses and roads hide most of it, so the costly shader runs only where it shows
  const api = { mesh, mat, uniforms, local, geo, layers: arr.layers, parts: {} }; { const bv = [...geo.bv], bi = [...geo.bi]; for (const h of pits) { const n = bv.length / 3; for (const [x, z] of h) bv.push(x, -1, z); bi.push(n, n + 1, n + 2, n, n + 2, n + 3); } ctx.ground?.dig?.({ ...geo, bv, bi }); } /* the ramps count as a place without ground for everybody who puts something beside a road */
  for (const n of ['water', 'plants', 'parks'].filter(n => !ctx.params.get('nonature')?.includes(n))) { try { api.parts[n] = await (await import(`./groundmesh_${n}.js`)).create(ctx, api) || {}; } catch (e) { (/Failed to fetch dynamically/.test(e.message) ? console.info : console.error)(`ground/${n}:`, e.message, e.stack); } }
  local.update(ctx.player.pos); ctx.events.on('edit', e => { if (e.kind === 'building') local.invalidate(); });
  api.update = dt => { local.update(ctx.debugCam ? ctx.debugCam.pos : ctx.player.pos); for (const n in api.parts) api.parts[n].update?.(dt); };
  return api;
}
