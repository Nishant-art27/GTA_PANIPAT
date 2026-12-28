// One small WebGL2 renderer for both maps. Everything is drawn from flat buffers in metres, so zoom and rotation stay smooth and sharp at any size; a frame costs a few dozen draw calls.
// view: {x, z (world point at the centre), s (device px per metre), rot (radians, heading that points up), w, h (device px), ox, oy (centre offset in px)}
import { CELL, LAYERS, STRIDE } from './mapdata.js';
import { PLACE } from './icons.js';
import { FAMILY, GRP_LIST } from './names.js';

// [day, night]. Road colours repeat the milestone caps: yellow national, green state, white city, orange village.
const C = { land: ['#e9ebe6', '#0e1318'], grass: ['#d3e4c0', '#14211a'], crop: ['#e2e9c2', '#181f16'], trees: ['#b6d5a2', '#15291c'], water: ['#97c9e3', '#123a57'], park: ['#c4e0ae', '#173322'],
  b0: ['#d2d1cc', '#28303a'], b1: ['#e2ccaa', '#3b3426'], b2: ['#c9d0d8', '#212b3a'], b3: ['#cfcbe0', '#302b40'], b4: ['#eec6a0', '#4a3320'], wall: ['#9b9a95', '#080b0e'],
  lane: ['#ffffff', '#4a5562'], laneE: ['#b2b7b8', '#0a0d11'], city: ['#ffffff', '#8b97a4'], cityE: ['#72797d', '#0a0d11'], sh: ['#27a159', '#22944f'], shE: ['#0d6730', '#07140c'], nh: ['#ffc400', '#e6ae00'], nhE: ['#8f6a00', '#1b1500'],
  village: ['#f0a45f', '#a9672c'], villageE: ['#b06a2b', '#150d06'], foot: ['#b9a88c', '#3c372e'], works: ['#c3c8cb', '#343b43'], route: ['#df0f78', '#ff4aa2'], routeE: ['#ffffff', '#23020f'], shadow: ['#000000', '#000000'], pinE: ['#ffffff', '#0a0d11'], glyph: ['#ffffff', '#0a0d11'],
  q0: ['#4a86b8', '#3f7fb5'], q1: ['#9dc3e0', '#2b567c'], q2: ['#ee7a1f', '#f28a35'], q3: ['#8a63b0', '#9a74c2'], w0: ['#ffffff', '#c3ccd5'], w1: ['#f7c08f', '#8d5626'] }; // q, w: the view "mapped or estimated", orange always means estimated
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), PAIR = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, v.map(rgb)])), FAM = Object.values(FAMILY).map(v => v.map(rgb)), FAM_KEYS = Object.keys(FAMILY);
const mix = (p, t) => [p[0][0] + (p[1][0] - p[0][0]) * t, p[0][1] + (p[1][1] - p[0][1]) * t, p[0][2] + (p[1][2] - p[0][2]) * t];
const FILL = ['foot', 'village', 'lane', 'lane', 'lane', 'city', 'city', 'sh', 'nh', 'nh', 'works', 'route'], EDGE = ['foot', 'villageE', 'laneE', 'laneE', 'laneE', 'cityE', 'cityE', 'shE', 'nhE', 'nhE', 'laneE', 'routeE'];
const MIN = [0.35, 0.45, 0.45, 0.55, 0.75, 1.15, 1.35, 1.6, 1.75, 1.95, 0.7, 2.6]; // half width in px that a class never goes below
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const HEAD = `#version 300 es
precision highp float; uniform vec4 uC; uniform vec4 uV; uniform vec2 uO;
vec2 toPx(vec2 p){ p -= uC.xy; return vec2(p.x * uC.z + p.y * uC.w, -p.x * uC.w + p.y * uC.z) * uV.x + uO; }
vec4 toClip(vec2 px){ return vec4(px.x / uV.y, -px.y / uV.z, 0.0, 1.0); }`;
const LINE_V = HEAD + `
layout(location=0) in vec2 q; layout(location=1) in vec4 seg; layout(location=2) in vec4 att;
uniform float uMin[12]; uniform float uSrc; uniform vec3 uWs[2]; uniform vec4 uF[12]; uniform vec4 uCap[4]; uniform vec2 uGrow; uniform vec2 uShift; uniform float uWide;
out vec2 vP; out float vL; out float vH; flat out vec4 vC;
void main(){
  int c = int(att.x + 0.5), cap = int(att.y + 0.5) & 3; vec2 a = toPx(seg.xy), b = toPx(seg.zw), d = b - a; float L = length(d); vec2 t = L > 1e-4 ? d / L : vec2(1.0, 0.0), n = vec2(-t.y, t.x);
  float hw = max(att.z * 0.125 * uV.x * uWide, uMin[c]) + uGrow.x; vec2 e = q * (hw + 1.5); vec2 p = (q.x < 0.0 ? a : b) + t * e.x + n * e.y + uShift;
  vP = vec2(q.x < 0.0 ? e.x : L + e.x, e.y); vL = L; vH = hw; vC = c >= 5 && c < 10 && cap > 0 ? vec4(uCap[cap].rgb, uF[c].a) : uF[c]; if (uSrc > 0.5) vC.rgb = uWs[int(att.w + 0.5) & 1]; gl_Position = vC.a <= 0.003 ? vec4(2.0, 2.0, 0.0, 1.0) : toClip(p);
}`, LINE_F = `#version 300 es
precision highp float; in vec2 vP; in float vL; in float vH; flat in vec4 vC; out vec4 o;
void main(){ float d = length(vec2(vP.x - clamp(vP.x, 0.0, vL), vP.y)), a = clamp(vH - d + 0.5, 0.0, 1.0) * vC.a; if (a <= 0.0) discard; o = vec4(vC.rgb * a, a); }`;
const BLD_V = HEAD + `
layout(location=0) in vec2 p; layout(location=1) in vec4 att; uniform vec4 uT[5]; uniform float uSrc; uniform float uLift; out vec4 vC;
void main(){ vec2 px = toPx(p); px.y -= att.x * 0.25 * uLift; vec4 c = uT[int((uSrc > 0.5 ? att.w : att.y) + 0.5)]; vC = vec4(c.rgb * (0.955 + att.z * 0.00035), 1.0) * c.a; gl_Position = toClip(px); }`;
const FLAT_F = `#version 300 es
precision highp float; in vec4 vC; out vec4 o; void main(){ o = vC; }`;
const LAND_V = HEAD + ` out vec2 vPx; void main(){ vec2 q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vPx = vec2(q.x * uV.y, -q.y * uV.z); gl_Position = vec4(q, 0.0, 1.0); }`;
const LAND_F = `#version 300 es
precision highp float; uniform vec4 uC; uniform vec4 uV; uniform vec2 uO; uniform vec4 uBox; uniform sampler2D uLand; uniform vec3 uG[5]; in vec2 vPx; out vec4 o;
void main(){ vec2 r = (vPx - uO) / uV.x, w = uC.xy + vec2(r.x * uC.z - r.y * uC.w, r.x * uC.w + r.y * uC.z), t = (w - uBox.xy) / uBox.zw; vec3 c = uG[0];
  if (uBox.z > 0.0 && t.x > 0.0 && t.y > 0.0 && t.x < 1.0 && t.y < 1.0) { vec4 k = smoothstep(0.25, 0.75, texture(uLand, t)); c = mix(c, uG[2], k.g); c = mix(c, uG[1], k.r); c = mix(c, uG[3], k.b); c = mix(c, uG[4], k.a); } o = vec4(c, 1.0); }`;
const POLY_V = HEAD + ` layout(location=0) in vec2 p; uniform vec4 uCol; out vec4 vC; void main(){ vC = vec4(uCol.rgb * uCol.a, uCol.a); gl_Position = toClip(toPx(p)); }`;
const PIN_V = HEAD + `
layout(location=0) in vec2 p; layout(location=1) in vec4 att; layout(location=2) in float mn; uniform float uSize; uniform float uS; uniform vec3 uFam[9]; flat out vec3 vC; flat out vec2 vI; flat out float vA; flat out float vR;
void main(){ float near = clamp((uS / mn - 1.0) * 6.0, 0.0, 1.0); vA = near; vC = uFam[int(att.y + 0.5)]; float i = att.x; vI = vec2(mod(i, 8.0), floor(i / 8.0)); float sz = uSize * mix(0.7, 1.0, near); vR = sz; gl_PointSize = sz + 2.0; gl_Position = near <= 0.0 || att.w > 0.5 ? vec4(2.0, 2.0, 0.0, 1.0) : toClip(toPx(p)); }`;
const PIN_F = `#version 300 es
precision highp float; uniform sampler2D uIcons; uniform vec3 uEdge; uniform vec3 uGlyph; flat in vec3 vC; flat in vec2 vI; flat in float vA; flat in float vR; out vec4 o;
void main(){ vec2 q = gl_PointCoord - 0.5; float px = vR + 2.0, d = length(q) * px, R = vR * 0.5, a = clamp(R - d + 0.5, 0.0, 1.0), b = clamp(R - 1.2 - d + 0.5, 0.0, 1.0); if (a <= 0.0) discard; vec2 g = q * px / (R * 1.42) + 0.5; float k = 0.0; if (g.x > 0.0 && g.x < 1.0 && g.y > 0.0 && g.y < 1.0) k = texture(uIcons, (vI + g) / 8.0).r;
  vec3 c = mix(uEdge, mix(vC, uGlyph, k), b); a *= vA; o = vec4(c * a, a); }`;

export function createMapGL(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) return null;
  const program = (v, f) => { const p = gl.createProgram(); for (const [t, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const sh = gl.createShader(t); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('map shader: ' + gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('map program: ' + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, n); } return { p, u }; };
  const lines = program(LINE_V, LINE_F), blocks = program(BLD_V, FLAT_F), land = program(LAND_V, LAND_F), poly = program(POLY_V, FLAT_F), pins = program(PIN_V, PIN_F);
  const buffer = (data, target = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, use); return b; };
  const quad = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), empty = gl.createVertexArray(); const D = { roads: null, bld: null, land: null, parks: null, pins: null, route: null };

  // icon sheet: white glyphs, 8 x 8 cells
  const sheet = document.createElement('canvas'); sheet.width = sheet.height = 512; { const c = sheet.getContext('2d'); c.fillStyle = '#fff'; GRP_LIST.forEach((g, i) => { const [u, d] = PLACE[g] || PLACE.shop; c.save(); c.translate((i % 8) * 64 + 4, Math.floor(i / 8) * 64 + 4); c.scale(56 / u, 56 / u); c.fill(new Path2D(d)); c.restore(); }); }
  const icons = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, icons); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  const lineVao = buf => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (const [i, n, t, o] of [[1, 4, gl.FLOAT, 0], [2, 4, gl.UNSIGNED_BYTE, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, false, STRIDE, o); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return v; };
  const M = {
    gl, canvas,
    setRoads(m) { const buf = buffer(m.data); D.roads = { buf, vao: lineVao(buf), ...m, data: null }; },
    setBuildings(m) { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(m.xy); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buffer(m.att); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, false, 0, 0); const ib = buffer(m.index, gl.ELEMENT_ARRAY_BUFFER, gl.DYNAMIC_DRAW); gl.bindVertexArray(null); D.bld = { vao, ib, first: m.first, tiles: m.tiles, n: m.index.length, keep: m.index }; },
    /** Take a building off the map (or put it back) */
    hideBuilding(i, hide) { const b = D.bld; if (!b || !(i >= 0 && i + 1 < b.first.length)) return; const a = b.first[i], e = b.first[i + 1]; gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ib); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, a * 4, hide ? new Uint32Array(e - a) : b.keep.subarray(a, e)); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); },
    setLand(m) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, m.w, m.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, m.data); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); D.land = { t, box: [m.x0, m.z0, m.w * m.res, m.h * m.res] }; },
    setParks(xy, index) { if (!index.length) return; const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(xy); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buffer(index, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); D.parks = { vao, n: index.length }; },
    /** list: [{x, z, grp, fam, min, off}] */
    setPins(list) {
      const n = list.length, f = new Float32Array(n * 4), b = new Uint8Array(f.buffer); list.forEach((p, i) => { f[4 * i] = p.x; f[4 * i + 1] = p.z; b[16 * i + 8] = Math.max(0, GRP_LIST.indexOf(p.grp)); b[16 * i + 9] = Math.max(0, FAM_KEYS.indexOf(p.fam)); b[16 * i + 11] = p.off ? 1 : 0; f[4 * i + 3] = p.min; });
      D.pins ??= { vao: gl.createVertexArray(), buf: gl.createBuffer() }; gl.bindVertexArray(D.pins.vao); gl.bindBuffer(gl.ARRAY_BUFFER, D.pins.buf); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, false, 16, 8); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 16, 12); gl.bindVertexArray(null); D.pins.n = n;
    },
    /** pts [x,y,z]* or null */
    setRoute(pts) { if (!pts) { D.route = null; return; } const n = pts.length / 3 - 1, b = new ArrayBuffer(n * STRIDE), f = new Float32Array(b), u = new Uint8Array(b); for (let i = 0; i < n; i++) { f[5 * i] = pts[3 * i]; f[5 * i + 1] = pts[3 * i + 2]; f[5 * i + 2] = pts[3 * i + 3]; f[5 * i + 3] = pts[3 * i + 5]; u[20 * i + 16] = 11; u[20 * i + 18] = 14; } const buf = M.rb ??= gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, b, gl.DYNAMIC_DRAW); D.route = { vao: M.rv ??= lineVao(buf), n }; },
    ready: () => !!D.roads,
    /** o: {night 0..1, dpr, mini, src (colours by where the data comes from)} */
    draw(v, o) {
      if (canvas.width !== v.w || canvas.height !== v.h) { canvas.width = v.w; canvas.height = v.h; } const t = o.night, k = o.dpr, s = v.s / k, cos = Math.cos(v.rot || 0), sin = Math.sin(v.rot || 0), ox = v.ox || 0, oy = v.oy || 0; gl.viewport(0, 0, v.w, v.h); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const use = P => { gl.useProgram(P.p); gl.uniform4f(P.u.uC, v.x, v.z, cos, sin); gl.uniform4f(P.u.uV, v.s, v.w / 2, v.h / 2, 0); gl.uniform2f(P.u.uO, ox, oy); return P.u; };
      // world box that is in view
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = (a * v.w / 2 - ox) / v.s, py = (b * v.h / 2 - oy) / v.s, x = v.x + px * cos - py * sin, z = v.z + px * sin + py * cos; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      // ground
      let u = use(land); gl.bindVertexArray(empty); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, D.land?.t || icons); gl.uniform1i(u.uLand, 0); gl.uniform4f(u.uBox, ...(D.land?.box || [0, 0, 0, 0])); gl.uniform3fv(u.uG, ['land', 'grass', 'crop', 'trees', 'water'].flatMap(n => mix(PAIR[n], t))); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (D.parks) { u = use(poly); gl.uniform4f(u.uCol, ...mix(PAIR.park, t), 0.9); gl.bindVertexArray(D.parks.vao); gl.drawElements(gl.TRIANGLES, D.parks.n, gl.UNSIGNED_INT, 0); }
      const L = D.roads, R = L && { r0: Math.max(0, Math.floor((z0 - 130) / CELL) - L.cz), r1: Math.min(L.rows - 1, Math.floor((z1 + 130) / CELL) - L.cz), c0: Math.max(0, Math.floor((x0 - 130) / CELL) - L.cx), c1: Math.min(L.cols - 1, Math.floor((x1 + 130) / CELL) - L.cx) };
      const small = smooth(0.03, 0.16, s), min = MIN.map((m, i) => m * k * (o.mini ? (i <= 4 ? 2.2 : 1.55) : 0.8 + 0.45 * smooth(0.05, 0.5, s))), alpha = [smooth(0.35, 0.8, s), 0.25 + 0.75 * small, smooth(0.08, 0.3, s), 0.3 + 0.7 * small, 0.5 + 0.5 * small, 1, 1, 1, 1, 1, 0.9, 1], wide = o.mini ? 1.25 : 1;
      const range = (lay, fn) => { const N = L.cols, a = lay * L.rows * N; if (R.r1 < R.r0 || R.c1 < R.c0) return; if (R.r1 - R.r0 > 14) { const i = L.start[a + R.r0 * N], j = L.start[a + (R.r1 + 1) * N]; if (j > i) fn(i, j - i); return; } for (let r = R.r0; r <= R.r1; r++) { const i = L.start[a + r * N + R.c0], j = L.start[a + r * N + R.c1 + 1]; if (j > i) fn(i, j - i); } };
      const pass = (lay, names, caps, grow, al = 1, dy = 0) => { u = lines.u; gl.uniform4fv(u.uF, names.flatMap((n, i) => [...mix(PAIR[n], t), alpha[i] * al])); gl.uniform4fv(u.uCap, caps.flatMap(n => [...mix(PAIR[n], t), 1])); gl.uniform2f(u.uGrow, grow * k, 0); gl.uniform2f(u.uShift, 0, dy * k); gl.uniform1f(u.uSrc, o.src && names === FILL ? 1 : 0); if (o.src) gl.uniform3fv(u.uWs, ['w0', 'w1'].flatMap(n => mix(PAIR[n], t))); range(lay, (i, n) => { gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE, i * STRIDE); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, STRIDE, i * STRIDE + 16); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }); };
      const roads = () => { u = use(lines); gl.uniform1fv(u.uMin, min); gl.uniform1f(u.uWide, wide); gl.bindVertexArray(L.vao); gl.bindBuffer(gl.ARRAY_BUFFER, L.buf); }, FC = ['city', 'sh', 'nh', 'village'], EC = ['cityE', 'shE', 'nhE', 'villageE'];
      if (L) { roads(); pass(0, FILL, FC, 0); }
      const near = o.mini || o.src, b = smooth(near ? 0.05 : 0.2, near ? 0.1 : 0.42, s); if (D.bld && b > 0.01) {
        u = use(blocks); gl.bindVertexArray(D.bld.vao); const lift = o.src ? 0 : Math.min(0.22 * v.s, 0.5 * k), T = D.bld.tiles, runs = []; let a = -1, e = -1; for (let q = 0; q < T.length; q += 4) { if (T[q] * 250 > x1 + 40 || T[q] * 250 + 250 < x0 - 40 || T[q + 1] * 250 > z1 + 40 || T[q + 1] * 250 + 250 < z0 - 40) continue; if (T[q + 2] !== e) { if (a >= 0) runs.push(a, e); a = T[q + 2]; } e = T[q + 2] + T[q + 3]; } if (a >= 0) runs.push(a, e);
        const go = () => { for (let i = 0; i < runs.length; i += 2) { const p = D.bld.first[runs[i]], q = D.bld.first[runs[i + 1]]; if (q > p) gl.drawElements(gl.TRIANGLES, q - p, gl.UNSIGNED_INT, p * 4); } };
        if (s > 0.35) { gl.uniform1f(u.uLift, 0); gl.uniform4fv(u.uT, [0, 1, 2, 3, 4].flatMap(() => [...mix(PAIR.wall, t), b])); go(); } gl.uniform1f(u.uLift, lift * smooth(0.35, 0.7, s)); gl.uniform1f(u.uSrc, o.src ? 1 : 0); gl.uniform4fv(u.uT, (o.src ? ['q0', 'q1', 'q2', 'q3', 'b0'] : ['b0', 'b1', 'b2', 'b3', 'b4']).flatMap(n => [...mix(PAIR[n], t), b])); go();
      }
      if (L) { roads(); const e = o.mini ? 1 : 0.9; if (s > 0.12) pass(1, EDGE, EC, e * smooth(0.12, 0.4, s)); pass(1, FILL, FC, 0); pass(2, EDGE, EC, e); pass(2, FILL, FC, 0); pass(3, EDGE, EC, e); pass(3, FILL, FC, 0);
        if (s > 0.1) pass(4, Array(12).fill('shadow'), Array(4).fill('shadow'), 2.6, 0.28 * smooth(0.1, 0.4, s), 1.6); pass(4, EDGE, EC, 1.5); pass(4, FILL, FC, 0); }
      if (D.route) { u = use(lines); gl.uniform1f(u.uSrc, 0); gl.uniform1fv(u.uMin, min); gl.uniform1f(u.uWide, 1); gl.bindVertexArray(D.route.vao); for (const [n, g] of [[EDGE, 1.6], [FILL, 0]]) { gl.uniform4fv(u.uF, n.flatMap(q => [...mix(PAIR[q], t), 1])); gl.uniform2f(u.uGrow, g * k, 0); gl.uniform2f(u.uShift, 0, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, D.route.n); } }
      if (D.pins?.n && !o.noPins) { u = use(pins); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, icons); gl.uniform1i(u.uIcons, 0); gl.uniform1f(u.uSize, (o.mini ? 13 : 15 + 7 * smooth(0.15, 1.6, s)) * k); gl.uniform1f(u.uS, s * (o.mini ? 0.62 : 1)); gl.uniform3fv(u.uFam, FAM.flatMap(p => mix(p, t))); gl.uniform3f(u.uEdge, ...mix(PAIR.pinE, t)); gl.uniform3f(u.uGlyph, ...mix(PAIR.glyph, t)); gl.bindVertexArray(D.pins.vao); gl.drawArrays(gl.POINTS, 0, D.pins.n); }
      gl.bindVertexArray(null);
    },
  };
  return M;
}
