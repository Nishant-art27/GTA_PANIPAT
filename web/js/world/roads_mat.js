// Materials of roads and flyovers. Both read the same two texture arrays (web/assets/roads, made by pipeline/build_roadtex.py).
import * as THREE from 'three';
const DIR = 'assets/roads/';
async function pixels(url) { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, b.width, b.height); b.close(); return d; }
export async function loadRoadTextures(renderer) {
  const J = await (await fetch(DIR + 'road.json')).json(), n = J.layers.length, an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const [mask, ...im] = await Promise.all([pixels(DIR + 'mask.webp'), ...J.layers.flatMap((_, k) => [pixels(`${DIR}c${k}.webp`), pixels(`${DIR}d${k}.webp`)])]), N = im[0].width;
  const arr = (off, srgb) => { const D = new Uint8Array(N * N * 4 * n); for (let k = 0; k < n; k++) D.set(im[2 * k + off].data, k * N * N * 4); const t = new THREE.DataArrayTexture(D, N, N, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = an; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const m = new THREE.DataTexture(new Uint8Array(mask.data.buffer), mask.width, mask.height, THREE.RGBAFormat); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.minFilter = THREE.LinearMipmapLinearFilter; m.magFilter = THREE.LinearFilter; m.generateMipmaps = true; m.anisotropy = an; m.needsUpdate = true;
  return { alb: arr(0, true), det: arr(1, false), mask: m, layers: J.layers };
}
const COMMON = NL => /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tRA, tRD; uniform sampler2D tRM, tRC; uniform vec4 uRG; uniform vec3 uRMean[${NL}]; uniform float uRSize[${NL}];
float sq(float x){ return x * x; }
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// colour / mean and (normal.xy, roughness); two shifted copies mixed by noise, so the picture never repeats
void rTex(int k, vec2 p, vec2 dx, vec2 dy, float ix, out vec3 c, out vec3 d){ float s = 1. / uRSize[k]; vec2 uv = p * s; dx *= s; dy *= s; float l = ix * 6., i = floor(l), f = smoothstep(.3, .7, l - i); vec2 oa = fract(vec2(.37, .73) * i + .11), ob = fract(vec2(.37, .73) * (i + 1.) + .11);
  if (f < .5 && f < .02) { c = textureGrad(tRA, vec3(uv + oa, k), dx, dy).rgb; d = textureGrad(tRD, vec3(uv + oa, k), dx, dy).rgb; } else if (f > .98) { c = textureGrad(tRA, vec3(uv + ob, k), dx, dy).rgb; d = textureGrad(tRD, vec3(uv + ob, k), dx, dy).rgb; }
  else { c = mix(textureGrad(tRA, vec3(uv + oa, k), dx, dy).rgb, textureGrad(tRA, vec3(uv + ob, k), dx, dy).rgb, f); d = mix(textureGrad(tRD, vec3(uv + oa, k), dx, dy).rgb, textureGrad(tRD, vec3(uv + ob, k), dx, dy).rgb, f); } c /= uRMean[k]; }
// cracks: two copies of the picture, each region turned and shifted its own way, so that no crack is ever seen twice
vec2 turn(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
float crackAt(vec2 p, vec2 dx, vec2 dy, float ix, float size){ float l = ix * 6., i = floor(l), f = smoothstep(.40, .60, l - i), a = i * 2.4 + .3, b = a + 2.4, z = 1. / size, r = 0.;
  if (f < .99) r = textureGrad(tRM, turn(p, a) * z + fract(vec2(.37, .73) * i), turn(dx, a) * z, turn(dy, a) * z).r * (1. - f); if (f > .01) r += textureGrad(tRM, turn(p, b) * z + fract(vec2(.37, .73) * (i + 1.)), turn(dx, b) * z, turn(dy, b) * z).r * f; return r; }
// share of a pixel of width f covered by a line of half width w / by a dash pattern
float line(float x, float f, float w){ return clamp(min(x + f * .5, w) - max(x - f * .5, -w), 0., f) / f; }
float dash(float v, float f, float per, float on){ f = max(f, 1e-4); vec2 q = vec2(v - f * .5, v + f * .5) / per, i = floor(q) * on + min(fract(q) * per, on); return clamp((i.y - i.x) / f, 0., 1.); }
vec3 dustAt(vec2 p){ vec3 m = uRG.z > 0. ? texture(tRC, (p - uRG.xy) / uRG.zw).rgb : vec3(.27, .21, .145); float l = dot(m, vec3(.3, .6, .1)); return mix(max(m, vec3(.02)) * clamp(.215 / max(l, .02), .75, 1.7), vec3(.30, .235, .160), .45); }
`;
const SURF = /* glsl */`
varying vec3 vRW; varying vec4 vRR, vRS, vRT; vec3 rCol, rNor; float rRough, rAo;
void roadSurface(){
  vec2 p = vRW.xz, dx = dFdx(p), dy = dFdy(p); float u = vRR.x, v = vRR.y, h = vRR.z, d = vRR.w, dist = length(vRW - cameraPosition), seed = vRT.y * 255., tone = vRS.z / 255.; int lay = int(vRS.x + .5), mk = int(vRS.y + .5), fl = int(vRT.z * 255. + .5), code = int(vRT.w * 255. + .5); float on = vRT.x;
  float fu = length(vec2(dFdx(u), dFdy(u))) + 1e-4, fv = length(vec2(dFdx(v), dFdy(v))) + 1e-4; bool deck = (fl & 1) > 0, big = (fl & 2) > 0, gali = (fl & 8) > 0;
  vec3 nA = texture(tRM, p / 47.).rgb, nB = texture(tRM, p / 13.3 + .37).rgb, nC = texture(tRM, p / 2.7 + .71).rgb; float n1 = nA.b, n2 = nB.b, n3 = nC.b; vec3 dust = dustAt(p); rNor = vec3(0., 1., 0.); rAo = 1.; vec2 tn = vec2(0.); vec2 ax = vec2(1., 0.); // ax = world direction of tangent x
  if (lay == 12) { // open drain beside a lane, looked into with one ray: no geometry needed below the ground
    float o = u, H = .34, W = h; vec2 a = dFdx(p), b = dFdy(p); float oa = dFdx(o), ob = dFdy(o), D = a.x * b.y - a.y * b.x; vec2 g = normalize(vec2(oa * b.y - ob * a.y, ob * a.x - oa * b.x) / (abs(D) > 1e-9 ? D : 1e-9)); vec3 V = normalize(vRW - cameraPosition); float da = dot(V.xz, g), dn = max(-V.y, .02);
    float cell = floor(v / 1.15), cov = step(h21(vec2(cell, seed)), .42); vec3 cc, cd; rTex(2, p, dx, dy, n1, cc, cd); vec3 conc = cc * vec3(.23, .205, .17) * (.75 + .5 * n2); rRough = .95; tn = cd.xy * 2. - 1.;
    if (cov > .5) { float j = line(fract(v / 1.15) * 1.15 - .012, fv, .014); rCol = conc * (1. - .8 * j); }
    else if (o < .055 || o > W - .055) rCol = conc;
    else { float tb = H * (.8 + .2 * n2) / dn, ob2 = o + da * tb; bool wall = ob2 < .055 || ob2 > W - .055; float tw = wall ? ((da > 0. ? W - .055 : .055) - o) / (abs(da) > 1e-4 ? da : 1e-4) : tb, dep = clamp(dn * tw / H, 0., 1.); rCol = wall ? conc * mix(.75, .16, dep) : mix(vec3(.020, .021, .017), dust * .22, smoothstep(.45, .75, n3)); rRough = wall ? .95 : .25; rAo = mix(.7, .3, dep); if (!wall) tn = vec2(0.); }
    rCol = mix(rCol, dust * .8, smoothstep(.55, .85, n3 * .6 + n2 * .5) * .5); rNor = normalize(vec3(tn.x * .6, 1., -tn.y * .6)); return; }
  if (lay == 15) { vec3 cc, cd; rTex(2, p, dx, dy, n1, cc, cd); float j = line(mod(v + .5, 1.) - .5, fv, .008); rCol = cc * vec3(.30, .272, .225) * (.75 + .5 * n2) * (1. - .7 * j); rCol = mix(rCol, dust * .85, smoothstep(.45, .85, n3 * .6 + n2 * .5) * .6); rRough = .95; rNor = normalize(vec3(cd.x * 2. - 1., 1.4, 1. - cd.y * 2.)); return; } // concrete edge strip
  if (lay == 14) { float r = length(vec2(u, v)), t = atan(v, u); if (r > .46) discard; vec3 cc, cd; rTex(2, p, dx, dy, n1, cc, cd); float lid = smoothstep(.302, .296, r), gap = line(r - .31, fwidth(r), .012); vec3 iron = vec3(.075, .066, .058) * (.7 + .6 * n3); vec2 q = vec2(u, v) * 22.; float stud = smoothstep(.2, .32, min(abs(fract(q.x + q.y) - .5), abs(fract(q.x - q.y) - .5))); rCol = seed < 90. ? cc * vec3(.2, .18, .15) * (.8 + .2 * stud) : mix(cc * vec3(.24, .215, .18), iron * (.75 + .5 * stud), lid); rCol = mix(rCol, vec3(.02), gap * .85); rCol = mix(rCol, dust * .8, smoothstep(.5, .9, n3 + (r - .3)) * .55); rRough = mix(.95, .6, lid); return; }
  if (lay == 13) { // speed breaker: v runs across the hump
    vec3 cc, cd; rTex(0, p, dx, dy, n1, cc, cd); float sl = -cos(clamp(v / .62, -1., 1.) * 1.5708) * sin(clamp(v / .62, -1., 1.) * 1.5708) * .43; vec2 g = normalize(vec2(dFdx(v) * dy.y - dFdy(v) * dx.y, dFdy(v) * dx.x - dFdx(v) * dy.x) / max(abs(dx.x * dy.y - dx.y * dy.x), 1e-9) * sign(dx.x * dy.y - dx.y * dy.x) + 1e-6); vec3 bk = cc * vec3(.075, .072, .066); float st = dash(u + v * .0, fu, .8, .4), wear = smoothstep(.25, .7, n3 * .7 + n2 * .4 + (1. - on) * .5 - .15); rCol = seed > 190. ? bk : mix(bk, mix(vec3(.50, .34, .05), vec3(.55, .52, .46), step(120., seed)), st * (1. - wear * .85)); rCol = mix(rCol, dust * .8, smoothstep(.45, .62, abs(v) + (n3 - .5) * .2) * .8); rNor = normalize(vec3(-g.x * sl, 1., -g.y * sl)); rRough = .92; return; }
  // ---- base material
  // every street has its own age: fresh and black, or grey, cracked, patched and dusty
  vec3 c, t; float dirt = 0., pol = 0., slab = 1., old = fract(seed * .1371 + tone * 1.7); bool asph = lay < 2; if (asph) old = clamp(tone * .8 + old * .2, 0., 1.) * (big ? .62 : 1.);
  if (lay == 3) { // pavers follow the road
    int pk = seed > 251. || tone < .52 ? 3 : tone < .80 ? 7 : 8; /* zigzag, rectangular, hexagon: one kind per street */ float ps = uRSize[pk]; vec2 q = vec2(v, u), qx = vec2(dFdx(v), dFdx(u)), qy = vec2(dFdy(v), dFdy(u)); c = textureGrad(tRA, vec3(q / ps, pk), qx / ps, qy / ps).rgb / uRMean[pk]; t = textureGrad(tRD, vec3(q / ps, pk), qx / ps, qy / ps).rgb; vec2 a = dFdx(p), b = dFdy(p); float D = a.x * b.y - a.y * b.x; ax = normalize(vec2(qx.x * b.y - qy.x * a.y, qy.x * a.x - qx.x * b.x) / (abs(D) > 1e-9 ? D : 1e-9) + 1e-6);
    vec3 grey = vec3(.225, .205, .175), red = vec3(.235, .115, .082), yel = vec3(.30, .225, .105); float band = h > 1.6 ? line(abs(u) - h * .55, fu, .3) : 0.; vec3 base = seed < 80. ? mix(red, grey, band) : seed < 130. ? mix(grey, red, band) : seed < 160. ? mix(grey, yel, band) : grey; if (seed > 251.) base = mix(vec3(.285, .232, .165), vec3(.195, .155, .108), smoothstep(.45, .7, n2 * .6 + n3 * .45)); c *= base * (.80 + .34 * old) * (.88 + .24 * n2); dirt = seed > 251. ? 2.1 : .16 + .34 * old; }
  else if (lay == 4) { rTex(4, p, dx, dy, n1, c, t); vec3 c2, t2; rTex(5, p * .83, dx * .83, dy * .83, n2, c2, t2); float m = smoothstep(.42, .6, n2 * .6 + n3 * .4); c = mix(c, c2, m) * dust * vec3(.98, .95, .92); t = mix(t, t2, m); float tr = exp(-sq((abs(u) - min(.8, h * .5)) / .28)); c *= 1. + .16 * tr; }
  else if (lay == 2) { // concrete, poured slab by slab: each has its own grey, one in fourteen is new, and only some are cracked. A crack ends at the joint
    float per = 3.4 + 1.4 * tone, j = line(mod(v + per * .5, per) - per * .5, fv, .010); bool two = h > 2.3; if (two) j = max(j, line(u, fu, .009)); float cell = floor((v + per * .5) / per) + (two && u > 0. ? 57. : 0.), s1 = h21(vec2(cell, seed + 31.)), s2 = h21(vec2(cell, seed + 32.)); bool broken = s2 < .10 + .40 * old;
    slab = broken ? .45 + .55 * s1 : .05; rTex(broken ? 2 : 0, p, dx, dy, n1, c, t); c = broken ? mix(vec3(dot(c, vec3(.333))), c, .4) : mix(vec3(1.), vec3(dot(c, vec3(.333))), .5) * (.94 + .12 * texture(tRM, vec2(u * .11 + s1, v * 2.6)).b); // whole slabs: fine stones, and the marks of the broom across the lane
    c *= mix(vec3(.180, .172, .158), vec3(.208, .193, .169), tone) * (1.10 - .28 * old) * (.82 + .36 * n2) * (s2 > .93 ? 1.25 : .82 + .32 * s1); c *= 1. - .72 * j; dirt = .16 + .36 * old; }
  else { rTex(lay, p, dx, dy, n1, c, t); vec3 base = lay == 1 ? vec3(.108, .100, .088) : mix(vec3(.088, .083, .075), vec3(.140, .130, .114), tone); if (lay == 1) c = mix(vec3(dot(c, vec3(.333))), c, .5); c = mix(vec3(1.), c, lay == 1 ? 1. : .85) * base * (.84 + .32 * n2) * (.93 + .14 * n1); dirt = big ? .06 : .12 + .30 * old; }
  if (lay < 3) {
    // repairs: rectangles and trenches, darker or lighter than the old surface
    float L = big ? 23. : 11., ce = floor(v / L), r1 = h21(vec2(ce, seed + 1.)), wob = (n3 - .5) * .10; if (r1 < (deck ? .10 : big ? .22 : lay == 2 ? .30 : .52) * (.35 + 1.1 * old)) { float r2 = h21(vec2(ce, seed + 2.)), r3 = h21(vec2(ce, seed + 3.)), r4 = h21(vec2(ce, seed + 4.)); vec2 hs = r4 < .30 && !big ? vec2(h + 1., .28 + .2 * r2) : vec2(.5 + 1.1 * r2, big ? 2. + 5. * r3 : .6 + 2. * r3), ct = vec2((r2 * 2. - 1.) * max(h - hs.x, 0.), (ce + .3 + .4 * r3) * L); vec2 q = abs(vec2(u, v) - ct) - hs; float sd = max(q.x, q.y) + wob, f = max(max(fu, fv), .02), m = smoothstep(f, -f, sd), rim = m * smoothstep(-.12 - f, -.02, sd); vec3 pc = c * (lay == 2 ? r3 < .45 ? .74 : 1.24 : r3 < .62 ? .66 : 1.22); c = mix(c, pc, m * .9); c *= 1. - .38 * rim * (1. - smoothstep(30., 90., dist)); t = mix(t, vec3(.5, .5, .8), m * .3); } }
  // cracks, oil, wheel tracks
  float lanes = float(mk & 7), lw = lanes > .5 ? 2. * h / lanes : h * 2., ul = lanes > .5 ? mod(u + h, lw) - lw * .5 : u; 
  if (lay != 3 && lay != 4) {
    float cr = crackAt(p, dx, dy, n2, lay == 2 ? 15. : 9.7) * (lay == 1 ? .30 : lay == 2 ? slab : .95) * (.25 + .95 * old) * (lay == 2 ? 1. : smoothstep(.25, .6, n1 + .15 + .2 * old));
    if (old > .5 && lay == 0 && !deck) { float net = smoothstep(.60, .70, n2 * .62 + n1 * .38 + (old - .5) * .16); if (net > .01) cr = max(cr, net * .8 * crackAt(p.yx, dx.yx, dy.yx, n1, 3.6)); } /* old asphalt breaks up in nets */
    c *= 1. - .62 * cr; rAo *= 1. - .3 * cr;
    // potholes of old asphalt: a shallow bowl of broken edge, stones and sand
    if (old > .46 && lay == 0 && !deck && dist < 140.) { float ce = floor(v / 8.5), k1 = h21(vec2(ce, seed + 21.)); if (k1 < (old - .40) * .75) { float k2 = h21(vec2(ce, seed + 22.)), k3 = h21(vec2(ce, seed + 23.)), R = .20 + .34 * k2 * k2 + .10 * k3; vec2 q = vec2(u - (k3 * 1.7 - .85) * max(h - .7, 0.), v - (ce + .2 + .6 * k2) * 8.5); q.y *= .72; float r = length(q), e = R * (1. + (n3 - .5) * 1.1 + (nC.r - .1) * .3) - r, f = max(max(fu, fv), .012), m = smoothstep(-f, f, e), deep = smoothstep(0., .12, e);
      if (m > .001) { vec3 sc, st; rTex(5, p * 1.3, dx * 1.3, dy * 1.3, n2, sc, st); c = mix(c, mix(c * .42, sc * dust * .60, deep), m); t = mix(t, st, m * deep); rAo *= 1. - m * .55 * (1. - smoothstep(.0, .22, e)); } } }
    // water by the drain: washed steps, a leaking tap
    if (h < 3.4 && !big && !deck) { float wet = smoothstep(.70, .76, n2 * .62 + n3 * .28 + n1 * .10 + .05 * old) * smoothstep(2.2, .2, d); if (wet > .01) { c *= 1. - .48 * wet; t.b = mix(t.b, .12, wet); dirt *= 1. - wet; } } }
  if (asph) { float tw = h > 2.2 ? .88 : h * .4, tr = exp(-sq((abs(ul) - tw) / .36)); pol = tr * (big ? .9 : .5); c *= 1. + pol * (lay == 1 ? .10 : .14); float oil = exp(-sq(ul / .42)) * (big ? .20 : .08) + nC.g * .30 * exp(-sq(ul / .8)) * (.4 + n2); c *= 1. - clamp(oil, 0., .55); } else if (lay == 2) { c *= 1. - .35 * nB.g * nC.b; if (h > 1.4) c *= 1. - (.05 + .09 * old) * exp(-sq((abs(ul) - min(.88, h * .45)) / .34)) * (.6 + .8 * n2); } // wheels leave two darker tracks
  // paint
  if (mk > 0 && on > .02 || code > 0) { float wn = smoothstep(.15, .85, n3 * .55 + n2 * .45 + pol * .25 - (max(on, code > 0 ? .62 : 0.) - .5) * .75), a = 0.; vec3 pc = vec3(.62, .60, .54); int ds = mk >> 4 & 3; float per = ds == 1 ? 4.5 : ds == 2 ? 7.5 : 9., len = ds == 1 ? 1.5 : 3.;
    if (lanes > 1.5) { float x = mod(u + h, lw); x = min(x, lw - x); if (h - abs(u) > lw * .5) a = line(x, fu, .075) * dash(v, fv, per, len); } if ((mk & 8) > 0 && d < 1.0) a = max(a, line(abs(u) - h + .26, fu, .075)); a *= step(.02, on);
    if (code == 1) a = dash(u + h, fu, 1., .5) * step(abs(u), h - .15); else if (code == 8 || code == 9) { float q = code == 8 ? -u : u; a = dash(u + h, fu, 1., .5) * step(1.15, q) * step(q, h - .15); } else if (code == 2) a = step(.12, -u) * step(-u, h - .2); else if (code == 5) a = step(.12, u) * step(u, h - .2); else if (code == 6) a = step(abs(u), h - .2); else if (code == 7) { a = max(line(u - h + .12, fu, .075) * dash(v, fv, 4.5, 1.5), d < 1. && u < 0. ? line(-u - h + .26, fu, .075) : 0.); wn *= .8; } else if (code == 3) a = step(abs(u), h - .15); else if (code == 4) { a = dash(v, fv, .93, .45) * step(abs(u), h - .1); pc = vec3(.46, .315, .055); wn *= .55; }
    a *= clamp(1. - wn * (code > 0 ? .75 : 1.05), 0., 1.); c = mix(c, pc * (.72 + .4 * n3) * mix(vec3(1.), min(c * 9., vec3(1.15)), .35), a); t.b = mix(t.b, .55, a * .6); }
  if ((fl & 16) > 0) dirt = .52;
  // sand: thick at the border, thin film elsewhere, blown off the wheel tracks
  float drift = d < 2.9 ? smoothstep(1.15, -.05, d + (n2 - .5) * 1.3 + (n3 - .5) * .7) : 0., film = dirt * .6 * smoothstep(.35, .8, n2 * .6 + n3 * .55) * (1. - pol * .6); if (deck) drift *= .55; if (lay == 4) { drift *= .8; film = 0.; }
  float s = clamp(max(drift, film), 0., 1.); s = clamp(s + (dot(c, vec3(.333)) < .1 ? 0. : -.05), 0., 1.); if (s > .01) { vec3 sc, st; if (dist < 90.) rTex(5, p, dx, dy, n2, sc, st); else { sc = vec3(1.); st = vec3(.5, .5, .95); } c = mix(c, sc * dust, s); t = mix(t, st, s); }
  if (!deck && d < .02 + (n3 - .5) * .50 + (n2 - .5) * .25 - .02) { if (d < -.01 || true) { if (d < (n3 - .5) * .6 - .05) discard; c = mix(c, dust * .95, .75); } }
  float far = smoothstep(12., 90., dist); tn = (t.xy * 2. - 1.) * (1. - far) * 1.05; vec2 ay = vec2(-ax.y, ax.x); vec2 w = ax * tn.x - ay * tn.y; rNor = normalize(vec3(w.x, 1., w.y)); rRough = clamp(mix(t.b, .93, .35) - pol * .10 * (1. - s), .35, 1.); rCol = max(c, vec3(.006));
  if ((fl & 32) > 0) { // an old road without a drain: mud on the slabs, a wet border and water standing in the hollows, most of it along the edges
    float ed = (fl & 16) > 0 ? 2.8 - d : d, lo = texture(tRM, p / 41. + .31).b * .50 + texture(tRM, p.yx / 13. + .63).b * .34 + n3 * .16 + .17 * smoothstep(3.1, .4, ed) - .05, mud = smoothstep(.40, .56, lo), damp = smoothstep(.505, .575, lo), wat = smoothstep(.600, .626, lo + (n3 - .5) * .03);
    rCol = mix(rCol, rCol * vec3(.86, .77, .66), mud * .6); rCol *= 1. - .46 * damp; rCol = mix(rCol, vec3(.060, .049, .036) * (.8 + .4 * n2), wat * .86); rRough = mix(mix(rRough, .62, damp * .7), .045, wat); rNor = normalize(mix(rNor, vec3(0., 1., 0.), wat)); rAo = mix(rAo, 1., wat); }
}
`;
/** ground = ctx.modules.ground (for the satellite colours), may be missing */
export function roadUniforms(tex, ground) {
  const g = ground?.uniforms, G = g?.uG?.value, S = g?.uGS?.value;
  return { tRA: { value: tex.alb }, tRD: { value: tex.det }, tRM: { value: tex.mask }, tRC: g?.tCol ?? { value: null }, uRG: { value: G && S ? new THREE.Vector4(G.x, G.y, G.z * S.x, G.z * S.y) : new THREE.Vector4() }, uRMean: { value: tex.layers.map(l => new THREE.Vector3(...l.mean)) }, uRSize: { value: tex.layers.map(l => l.size) } };
}
export function surfaceMaterial(ctx, U, NL) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR, aS, aT; varying vec3 vRW; varying vec4 vRR, vRS, vRT;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);').replace('#include <project_vertex>', '#include <project_vertex>\nvRW = (modelMatrix * vec4(transformed, 1.)).xyz; vRR = aR; vRS = aS; vRT = aT; \n#ifdef USE_REVERSED_DEPTH_BUFFER\n gl_Position.z += aS.w * 2.e-7 * gl_Position.w / max(abs(cameraPosition.y - vRW.y), 1.5); /* as if every rank lay higher by 1.3 mm per kilometre of distance, like the rounding of the rasteriser. It has to be linear over the whole triangle (w is, 1 / w is not): else a long piece that runs under the eye bends, and a lower road shows through in front of the wheels */\n#else\n gl_Position.z -= aS.w * 1.1e-7 * gl_Position.w;\n#endif\n');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON(NL) + SURF).replace('#include <map_fragment>', 'roadSurface(); diffuseColor.rgb = rCol;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rRough;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(rNor, 0.)).xyz);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= rAo; reflectedLight.indirectSpecular *= rAo;'); };
  m.customProgramCacheKey = () => 'road-surface-14'; return ctx.mat.patch(m);
}
export { COMMON };
