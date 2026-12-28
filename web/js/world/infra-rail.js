// Railway: every mapped track (OpenStreetMap railway=rail, broad gauge 1.676 m) with ballast, sleepers, rails, 25 kV overhead line, buffer stops and the
// mapped level crossings with gates. Masts, portals, gate posts stand by rule. Platforms and shelters of Panipat Junction belong to landmarks.js. Trains: infra-train.js.
import { UNDERPASS } from './underpass_data.js';
import { trackGround } from './rail_ground.js';
import * as THREE from 'three';
import { Geo, S, Pool, WireSet, steelMaterial, wireMaterial, mulberry, hash } from './infra-kit.js';
import { Trains } from './infra-train.js';
import { TILE } from '../core/chunks.js';
const HALF = 0.874, STEP = 0.6, GALV = '#969c9b', PORC = '#6a4030', CONC = '#a29b8f', RUST = [0.12, 0.066, 0.042], WIRE_H = 5.55;  // rail centre from the track axis, sleeper spacing, contact wire above the rail
const tk = (x, z) => Math.floor(x / TILE) + ',' + Math.floor(z / TILE);
// ------------------------------------------------------------------------------------------------------------------ ballast
function stones() { // tiling gravel 2 m x 2 m: r brightness, g b normal, a hue
  const N = 256, G = 46, rnd = mulberry(5), px = new Float32Array(G * G * 4), d = new Uint8Array(N * N * 4), h = new Float32Array(N * N); for (let i = 0; i < G * G; i++) { px[i * 4] = rnd(); px[i * 4 + 1] = rnd(); px[i * 4 + 2] = rnd() ** 1.4; px[i * 4 + 3] = rnd(); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * G, v = y / N * G, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, id = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = ((j + q + G) % G) * G + (i + p + G) % G, dx = i + p + px[c * 4] - u, dy = j + q + px[c * 4 + 1] - v, e = dx * dx + dy * dy; if (e < a) { b = a; a = e; id = c; } else if (e < b) b = e; } const edge = Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * 2.6), k = y * N + x; h[k] = edge * (0.45 + 0.55 * px[id * 4 + 2]); d[k * 4] = 255 * Math.min(1, (0.18 + 0.82 * edge) * (0.55 + 0.45 * px[id * 4 + 2])); d[k * 4 + 3] = 255 * px[id * 4 + 3]; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = y * N + x, dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]; d[k * 4 + 1] = 128 - dx * 110; d[k * 4 + 2] = 128 - dy * 110; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function ballastMaterial(ctx) { // sleepers are painted into the shader too, exactly under the real ones, so nothing pops when those end
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }), tex = { value: stones() };
  m.onBeforeCompile = s => {
    s.uniforms.uStone = tex; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aTrk; varying vec2 vTrk; varying vec2 vPl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrk = aTrk; vPl = vec2( aTrk.x * 1.12, aTrk.y );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uStone; varying vec2 vTrk; varying vec2 vPl;')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec4 st = texture2D( uStone, vPl * 0.5 ), st2 = texture2D( uStone, vPl * 0.043 ); float ao = abs( vTrk.x );
diffuseColor.rgb *= ( 0.42 + 0.95 * st.r ) * mix( vec3( 1.10, 0.98, 0.86 ), vec3( 0.90, 0.98, 1.06 ), st.a ) * ( 0.72 + 0.5 * st2.a );
diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.86, 0.66, 0.50 ), 0.55 * smoothstep( 0.35, 0.0, abs( ao - 0.874 ) ) );		// rust and brake dust along the rails
float fw = max( fwidth( vTrk.y ), 1e-4 ), sp = abs( fract( vTrk.y / 0.6 ) - 0.5 ) * 0.6, slab = clamp( ( 0.125 - sp ) / fw + 0.5, 0.0, 1.0 ); slab = mix( slab, 0.4167, clamp( fw / 0.6 - 0.5, 0.0, 1.0 ) ) * smoothstep( 1.40, 1.36, ao );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.29, 0.265, 0.23 ) * ( 0.75 + 0.4 * st2.a ), slab );`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( normal + ( viewMatrix * vec4( st.g - 0.5, 0.0, st.b - 0.5, 0.0 ) ).xyz * 1.7 * ( 1.0 - slab ) );');
  }; m.customProgramCacheKey = () => 'infraBallast'; m.polygonOffset = true; m.polygonOffsetFactor = -0.5; m.polygonOffsetUnits = -1; return ctx.mat.patch(m);
}
// rail profile (60 kg/m), metres from the rail axis / below the top; near: head, web, foot; far: a box
const NEAR = [[-0.075, -0.162, -0.01, -0.145, -0.25, 0.97, 0], [-0.009, -0.145, -0.009, -0.052, -1, 0, 0], [-0.036, -0.042, -0.036, -0.007, -1, 0, 0], [-0.034, -0.002, 0.034, -0.002, 0, 1, 1], [0.036, -0.007, 0.036, -0.042, 1, 0, 0], [0.009, -0.052, 0.009, -0.145, 1, 0, 0], [0.01, -0.145, 0.075, -0.162, 0.25, 0.97, 0]];
const FAR = [[-0.036, -0.17, -0.036, 0, -1, 0, 0], [-0.036, 0, 0.036, 0, 0, 1, 1], [0.036, 0, 0.036, -0.17, 1, 0, 0]];
// ------------------------------------------------------------------------------------------------------------------ parts
const INS = [[0.02, 0], [0.06, 0.03], [0.03, 0.07], [0.06, 0.1], [0.03, 0.14], [0.06, 0.17], [0.03, 0.21], [0.06, 0.24], [0.02, 0.3]];
function insul(g, a, b, seg = 6) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], P = t => [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]; for (let i = 0; i < 5; i++) g.cyl(P(i * 0.2), P(i * 0.2 + 0.13), 0.065, 0.028, seg, PORC, S.glaze, false); return g; }
function mast(near) { // single mast, the track runs 2.9 m away towards -z; heights above the rail (y = 0)
  const g = new Geo(); if (!near) return g.box(0, 3.45, 0, 0.2, 8.1, 0.2, GALV, S.galva).bar([0, 5.6, 0], [0, 6.88, -2.9], 0.06, 0.06, GALV, S.galva).bar([0, 6.95, 0], [0, 6.88, -2.9], 0.05, 0.05, GALV, S.galva);
  g.box(0, 3.45, -0.095, 0.2, 8.1, 0.014, GALV, S.galva).box(0, 3.45, 0.095, 0.2, 8.1, 0.014, GALV, S.galva).box(0, 3.45, 0, 0.012, 8.1, 0.18, GALV, S.galva).box(0, -0.45, 0, 0.75, 0.6, 0.75, CONC, S.concrete);
  insul(g, [0, 5.45, -0.12], [0, 5.62, -0.5]); insul(g, [0, 7.0, -0.12], [0, 6.98, -0.52]);
  g.cyl([0, 5.62, -0.5], [0, 6.9, -2.86], 0.03, 0.03, 6, GALV, S.galva).cyl([0, 6.98, -0.52], [0, 6.93, -2.95], 0.022, 0.022, 5, GALV, S.galva).cyl([0, 5.95, -1.1], [0, 5.86, -3.3], 0.02, 0.02, 5, GALV, S.galva).bar([0, 5.86, -3.3], [0, 5.57, -2.75], 0.02, 0.02, GALV, S.alu).bar([0, 6.9, -2.86], [0, 6.62, -2.9], 0.03, 0.03, GALV, S.galva);
  return g.box(0, 2.0, -0.108, 0.17, 0.22, 0.008, '#d8d3c4', S.paint).box(0, 2.35, -0.108, 0.17, 0.22, 0.008, '#b5291f', S.paint);
}
const HP = 8.7;                                       // height of the portal beam above the rail
function upright(near) { const g = new Geo(), w = 0.22, b = 0.11, n = 10; if (!near) return g.box(0, HP / 2, 0, 0.3, HP + 0.6, 0.3, GALV, S.galva); for (const x of [-w, w]) for (const z of [-w, w]) g.box(x, HP / 2 + 0.2, z, b * 0.6, HP + 0.9, b * 0.6, GALV, S.galva);
  for (let i = 0; i < n; i++) { const y0 = i * HP / n, y1 = (i + 1) * HP / n, s = i % 2 ? 1 : -1; for (const z of [-w, w]) g.bar([-w * s, y0, z], [w * s, y1, z], 0.045, 0.02, GALV, S.galva).bar([z, y0, -w * s], [z, y1, w * s], 0.045, 0.02, GALV, S.galva); } return g.box(0, -0.4, 0, 1.0, 0.6, 1.0, CONC, S.concrete); }
function panel(near) { // 1.5 m of the lattice beam, along x
  const g = new Geo(), z = 0.24, y0 = HP, y1 = HP + 0.75; if (!near) return g.box(0, y0, 0, 1.5, 0.09, 0.5, GALV, S.galva).box(0, y1, 0, 1.5, 0.09, 0.5, GALV, S.galva).bar([-0.75, y0, 0], [0, y1, 0], 0.06, 0.06, GALV, S.galva).bar([0, y1, 0], [0.75, y0, 0], 0.06, 0.06, GALV, S.galva);
  for (const q of [-z, z]) { g.box(0, y0, q, 1.5, 0.07, 0.07, GALV, S.galva).box(0, y1, q, 1.5, 0.07, 0.07, GALV, S.galva).bar([-0.75, y0, q], [0, y1, q], 0.04, 0.04, GALV, S.galva).bar([0, y1, q], [0.75, y0, q], 0.04, 0.04, GALV, S.galva); }
  for (const y of [y0, y1]) g.bar([-0.75, y, -z], [0, y, z], 0.035, 0.035, GALV, S.galva).bar([0, y, z], [0.75, y, -z], 0.035, 0.035, GALV, S.galva); return g;
}
function drop() { const g = new Geo().box(0, 7.4, 0, 0.09, 2.6, 0.09, GALV, S.galva); insul(g, [0.05, 6.15, 0], [0.45, 6.3, 0]); return g.cyl([0.45, 6.3, 0], [1.25, 6.6, 0], 0.022, 0.022, 5, GALV, S.galva).cyl([0.45, 6.28, 0], [1.5, 5.82, 0], 0.02, 0.02, 5, GALV, S.galva).bar([1.5, 5.82, 0], [0.9, 5.57, 0], 0.02, 0.02, GALV, S.alu); } // the wires pass at x = 1.25
const sleeper = near => { const g = new Geo(), c = '#a39b8d'; g.box(0, -0.105, 0, 2.75, 0.21, 0.25, c, S.concrete); if (near) for (const x of [-HALF, HALF]) { g.box(x, 0.008, 0, 0.3, 0.016, 0.17, '#2b2a28', S.rubber); for (const q of [-0.105, 0.105]) g.box(x + q, 0.035, 0, 0.05, 0.035, 0.09, '#5c3f2e', S.rust); } return g; };
function bufferStop() { const g = new Geo(); for (const x of [-HALF, HALF]) g.bar([x, 0, 1.6], [x, 1.15, 0.1], 0.14, 0.14, '#6d4a36', S.rust).bar([x, 0, -0.1], [x, 1.25, 0.05], 0.14, 0.14, '#6d4a36', S.rust); g.box(0, 1.05, -0.05, 2.7, 0.36, 0.2, '#b22a20', S.paint); for (const x of [-0.9, 0, 0.9]) g.box(x, 1.05, -0.155, 0.4, 0.36, 0.01, '#d9d5c8', S.paint); for (const x of [-0.98, 0.98]) g.cyl([x, 1.05, -0.15], [x, 1.05, -0.5], 0.17, 0.17, 10, '#2a2a2a', S.paint); return g; }
function gatePost() { const g = new Geo(); g.box(0, 0.12, 0, 0.9, 0.3, 0.9, CONC, S.concrete).box(0, 0.75, 0, 0.42, 1.05, 0.46, '#c9c4b4', S.paint).box(0, 1.3, 0, 0.48, 0.08, 0.52, '#b22a20', S.paint); g.cyl([0.55, 0, 0.5], [0.55, 3.1, 0.5], 0.045, 0.045, 7, '#d8d3c4', S.paint).box(0.55, 2.72, 0.44, 0.62, 0.62, 0.02, '#b22a20', S.paint, 0, 0, Math.PI / 4).box(0.55, 2.72, 0.425, 0.44, 0.44, 0.02, '#d8d3c4', S.paint, 0, 0, Math.PI / 4).box(0.55, 2.1, 0.44, 0.7, 0.26, 0.02, '#d8d3c4', S.paint); return g; }
function boom() { // unit length along +x, red and white, with the hanging skirt
  const g = new Geo(), n = 10; for (let i = 0; i < n; i++) g.box((i + 0.5) / n, 0, 0, 1 / n, 0.11, 0.09, i % 2 ? '#d9d5c8' : '#b5251c', S.paint); for (let i = 1; i < 24; i++) g.box(i / 24, -0.36, 0, 0.0035, 0.62, 0.02, '#c9c5b8', S.paint); g.box(0.5, -0.66, 0, 1, 0.03, 0.025, '#c9c5b8', S.paint); return g.box(0.5, 0.05, -0.06, 0.05, 0.36, 0.02, '#c01d14', S.paint); }
function lodge() { const g = new Geo(), c = '#d2b98a'; g.box(0, 1.4, 0, 3, 2.8, 3, c, S.concrete).box(0, 2.86, 0, 3.7, 0.12, 3.7, '#9c9488', S.concrete).box(0, 0.35, 0, 3.02, 0.7, 3.02, '#8f3b2c', S.concrete); return g.box(-0.6, 1.05, -1.51, 0.85, 2.05, 0.03, '#40618a', S.paint).box(0.7, 1.6, -1.51, 0.9, 0.9, 0.03, '#252b2e', S.glaze).box(1.51, 1.6, 0, 0.03, 0.9, 0.9, '#252b2e', S.glaze).box(-1.51, 1.6, 0, 0.03, 0.9, 0.9, '#252b2e', S.glaze); }
// ------------------------------------------------------------------------------------------------------------------
const smooth = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
/** Where a road passes below, the open map still has a level crossing: the track dips to the road there and gates stand beside it. It runs on level instead, without gates */
function level(L) {
  for (const u of UNDERPASS) { const near = (x, z) => Math.hypot(x - u.x, z - u.z), R = 125, lift = (A, step, at) => { for (let i = 0; i < A.length; i += step) for (const o of at) { const d = near(A[i + o], A[i + o + 2]); if (d < R) A[i + o + 1] = Math.max(A[i + o + 1], 0.58 - 0.12 * smooth(95, R, d)); } }; lift(L.rl_p, 3, [0]); lift(L.oh_w, 7, [0, 3]); for (let i = 0; i < L.rl_x.length; i += 7) if (near(L.rl_x[i], L.rl_x[i + 1]) < 40) L.rl_x[i + 6] = 0; }
}
export class Railway {
  constructor(ctx, L) {
    level(L);
    this.ctx = ctx; this.L = L; this.group = new THREE.Group(); this.group.name = 'infra:rail'; this.group.matrixAutoUpdate = false; ctx.scene.add(this.group); this.steel = steelMaterial(ctx); this.steelRail = steelMaterial(ctx); /* the rails are plain meshes, all other steel is instanced */ this.ballast = ballastMaterial(ctx); this.tracks = []; this.byTile = new Map(); this.frames = new Map(); this.runs = new Map();
    const { rl_p: P, rl_i: I } = L; for (let k = 0; k < I.length; k += 3) { // unit tangents and running length of each track
      const a = I[k], n = I[k + 1], t = { a, n, flag: I[k + 2], tx: new Float32Array(n), tz: new Float32Array(n), s: new Float32Array(n), dy: (k / 3 % 7) * 0.003 }; for (let i = 0; i < n; i++) { const p = 3 * (a + Math.max(0, i - 1)), q = 3 * (a + Math.min(n - 1, i + 1)), dx = P[q] - P[p], dz = P[q + 2] - P[p + 2], l = Math.hypot(dx, dz) || 1; t.tx[i] = dx / l; t.tz[i] = dz / l; if (i) t.s[i] = t.s[i - 1] + Math.hypot(P[3 * (a + i)] - P[3 * (a + i) - 3], P[3 * (a + i) + 2] - P[3 * (a + i) - 1]); }
      const id = this.tracks.push(t) - 1; for (let i = 0; i + 1 < n; i++) { const c = 3 * (a + i), key = tk((P[c] + P[c + 3]) / 2, (P[c + 2] + P[c + 5]) / 2); (this.byTile.get(key) ?? this.byTile.set(key, []).get(key)).push(id, i); } }
    const mk = (g, o) => new Pool(this.group, g.build(), this.steel, o); this.p = { mast: mk(mast(true), { shadow: true, name: 'mast' }), mastF: mk(mast(false), { name: 'mast far' }), up: mk(upright(true), { shadow: true, name: 'portal post' }), upF: mk(upright(false), { name: 'portal post far' }), beam: mk(panel(true), { shadow: true, name: 'portal beam' }), beamF: mk(panel(false), { name: 'portal beam far' }), drop: mk(drop(), { name: 'drop arm' }), sl: mk(sleeper(true), { tint: true, name: 'sleeper' }), slF: mk(sleeper(false), { tint: true, name: 'sleeper far' }), stop: mk(bufferStop(), { shadow: true, name: 'buffer stop' }), post: mk(gatePost(), { shadow: true, name: 'gate post' }), lodge: mk(lodge(), { shadow: true, name: 'gate lodge' }) };
    this.#overhead(); this.#gates(); this.at = new THREE.Vector3(1e9, 0, 0);
    const R = ctx.settings.quality === 'low' ? 500 : 950; ctx.chunks.add({ name: 'rail', radius: R, lods: [140, R], parallel: 1, build: (t, lod) => this.tile(t.key, lod) });
    ctx.chunks.add({ name: 'railwires', radius: 620, lods: [170, 620], parallel: 1, build: (t, lod) => this.wires(t.key, lod) }); this.trains = new Trains(ctx, L, this);
    trackGround(ctx, this.tracks, L.rl_p); // wheels and feet stand on the bed
  }
  // ---------------------------------------------------------------------------------------------------------------- ballast and rails of one tile
  tile(key, lod) { // number by number, not in small arrays: the tile of the station took 11 ms
    const l = this.byTile.get(key); if (!l) return null; const { L, tracks } = this, P = L.rl_p, n = l.length / 2, prof = lod === 0 ? NEAR : FAR, B = { p: new Float32Array(n * 6 * 4 * 3 / 2), n: new Int8Array(n * 12 * 4), c: new Uint8Array(n * 12 * 4), t: new Float32Array(n * 12 * 2), i: new Uint32Array(n * 18) }, m = prof.length * 2, R = { p: new Float32Array(n * m * 12), n: new Int8Array(n * m * 16), c: new Float32Array(n * m * 12), s: new Uint8Array(n * m * 16), u: new Float32Array(n * m * 8), i: new Uint32Array(n * m * 6) }; let bv = 0, bi = 0, rv = 0, ri = 0;
    const face = (I, o, a) => { I[o] = a; I[o + 1] = a + 1; I[o + 2] = a + 3; I[o + 3] = a; I[o + 4] = a + 3; I[o + 5] = a + 2; }, E0 = {}, E1 = {}, end = (E, t, j) => { const o = 3 * (t.a + j); E.x = P[o]; E.y = P[o + 1] + t.dy; E.z = P[o + 2]; E.nx = -t.tz[j]; E.nz = t.tx[j]; E.s = t.s[j]; }; // n = to the right when looking along the track
    const bed = (E, o, y, no, ny, dust, dark) => { const a = bv * 3, b = bv * 4; B.p[a] = E.x + E.nx * o; B.p[a + 1] = y; B.p[a + 2] = E.z + E.nz * o; B.n[b] = E.nx * no * 127; B.n[b + 1] = ny * 127; B.n[b + 2] = E.nz * no * 127; B.c[b] = dust || dark ? 84 : 76; B.c[b + 1] = dust ? 66 : dark ? 73 : 55; B.c[b + 2] = dust ? 45 : dark ? 61 : 40; B.c[b + 3] = 255; B.t[bv * 2] = o; B.t[bv * 2 + 1] = E.s; bv++; };
    const steel = (E, side, x, y, no, ny, bright) => { const a = rv * 3, b = rv * 4; R.p[a] = E.x + E.nx * (side + x); R.p[a + 1] = E.y + y; R.p[a + 2] = E.z + E.nz * (side + x); R.n[b] = E.nx * no * 127; R.n[b + 1] = ny * 127; R.n[b + 2] = E.nz * no * 127; R.c[a] = bright ? 0.42 : RUST[0]; R.c[a + 1] = bright ? 0.41 : RUST[1]; R.c[a + 2] = bright ? 0.40 : RUST[2]; R.s[b] = bright ? 82 : 225; R.s[b + 1] = bright ? 225 : 40; R.u[rv * 2] = E.s * 0.6; R.u[rv * 2 + 1] = 12 + x * 3; rv++; };
    for (let q = 0; q < l.length; q += 2) {
      const t = tracks[l[q]], dark = t.flag & 2, w = 1.72; end(E0, t, l[q + 1]); end(E1, t, l[q + 1] + 1);
      for (let k = 0; k < 3; k++) { for (let r = 0; r < 2; r++) { const E = r ? E1 : E0, top = E.y - 0.205, out = w + Math.max(0.1, (E.y - 0.135) * 1.45); if (k === 0) { bed(E, -out, -0.07, -0.55, 0.83, 1, dark); bed(E, -w, top, -0.55, 0.83, 0, dark); } else if (k === 1) { bed(E, -w, top, 0, 1, 0, dark); bed(E, w, top, 0, 1, 0, dark); } else { bed(E, w, top, 0.55, 0.83, 0, dark); bed(E, out, -0.07, 0.55, 0.83, 1, dark); } } face(B.i, bi, bv - 4); bi += 6; }
      for (let g = -1; g < 2; g += 2) for (const [x0, y0, x1, y1, no, ny, bright] of prof) { steel(E0, g * HALF, x0, y0, no, ny, bright); steel(E0, g * HALF, x1, y1, no, ny, bright); steel(E1, g * HALF, x0, y0, no, ny, bright); steel(E1, g * HALF, x1, y1, no, ny, bright); face(R.i, ri, rv - 4); ri += 6; }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(B.p.subarray(0, bv * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(B.n, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(B.c, 4, true)); g.setAttribute('aTrk', new THREE.BufferAttribute(B.t, 2)); g.setIndex(new THREE.BufferAttribute(B.i, 1));
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(R.p, 3)); h.setAttribute('normal', new THREE.BufferAttribute(R.n, 4, true)); h.setAttribute('color', new THREE.BufferAttribute(R.c, 3)); h.setAttribute('aSurf', new THREE.BufferAttribute(R.s, 4, true)); h.setAttribute('uv', new THREE.BufferAttribute(R.u, 2)); h.setIndex(new THREE.BufferAttribute(R.i, 1));
    const o = new THREE.Group(); for (const [geo, mat, name] of [[g, this.ballast, 'ballast'], [h, this.steelRail, 'rails']]) { geo.computeBoundingSphere(); const q = new THREE.Mesh(geo, mat); q.name = name + ' ' + key; q.receiveShadow = true; q.matrixAutoUpdate = false; o.add(q); } return o;
  }
  // ---------------------------------------------------------------------------------------------------------------- overhead line
  #overhead() {
    const { oh_f: F, oh_p: H, oh_w: W } = this.L, n = F.length / 5; this.fr = []; for (let i = 0; i < n; i++) { const o = i * 5, ax = F[o], az = F[o + 1], bx = F[o + 2], bz = F[o + 3], w = Math.hypot(bx - ax, bz - az) || 1; this.fr.push({ ax, az, bx, bz, w, ux: (bx - ax) / w, uz: (bz - az) / w, n: F[o + 4], y: 0, tr: [], po: [] }); }
    for (let i = 0; i < H.length; i += 3) (H[i + 2] ? this.fr[H[i]].po : this.fr[H[i]].tr).push(H[i + 1]); for (const f of this.fr) { f.y = this.railY(f.ax + f.ux * (f.tr[0] ?? 2.9), f.az + f.uz * (f.tr[0] ?? 2.9)); const k = tk((f.ax + f.bx) / 2, (f.az + f.bz) / 2); (this.frames.get(k) ?? this.frames.set(k, []).get(k)).push(f); }
    for (let i = 0; i < W.length; i += 7) { const k = tk((W[i] + W[i + 3]) / 2, (W[i + 2] + W[i + 5]) / 2); (this.runs.get(k) ?? this.runs.set(k, []).get(k)).push(i); }
    this.wmat = wireMaterial(this.ctx); const size = () => { this.wmat.userData.uViewH.value = this.ctx.renderer.getDrawingBufferSize(new THREE.Vector2()).y; }; size(); this.ctx.events.on('resize', size); this.ctx.events.on('quality', size);
  }
  /** height of the rail nearest to a point */
  railY(x, z) { const P = this.L.rl_p; let b = 40, y = 0.6; const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE); for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const l = this.byTile.get((tx + q) + ',' + (tz + r)); if (l) for (let k = 0; k < l.length; k += 2) { const o = 3 * (this.tracks[l[k]].a + l[k + 1]), d = Math.hypot(P[o] - x, P[o + 2] - z); if (d < b) { b = d; y = P[o + 1]; } } } return y; }
  wires(key, lod) {
    const l = this.runs.get(key); if (!l) return null; const W = this.L.oh_w, S_ = new WireSet(); for (const i of l) { // contact wire level, catenary above it, droppers between
      const ax = W[i], ay = W[i + 1] + WIRE_H, az = W[i + 2], bx = W[i + 3], by = W[i + 4] + WIRE_H, bz = W[i + 5], low = W[i + 6] > 0, up = low ? 0.42 : 1.35, len = Math.hypot(bx - ax, bz - az), sag = Math.max(0, up - 0.24) * Math.min(1, (len / 54) ** 2); S_.add(ax, ay, az, bx, by, bz, 0.02, 0.014, 0.22, 0.13, 0.08, 0.2); S_.add(ax, ay + up, az, bx, by + up, bz, sag, 0.013, 0.16, 0.12, 0.09, 0.2);
      if (lod === 0) { const n = Math.round(len / 7); for (let k = 1; k < n; k++) { const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t; S_.add(x, y, z, x, y + up - 4 * sag * t * (1 - t), z, 0, 0.006, 0.18, 0.14, 0.1, 0); } }
    } return S_.mesh(this.wmat, lod === 0 ? 8 : 4, 'railwires ' + key);
  }
  // ---------------------------------------------------------------------------------------------------------------- level crossings
  #gates() {
    const X = this.L.rl_x, { ctx } = this; this.gates = []; this.boomGeo = boom().build(); for (let i = 0; i < X.length; i += 7) { if (!X[i + 6]) continue; const g = { x: X[i], z: X[i + 1], dx: X[i + 2], dz: X[i + 3], half: X[i + 4], w: X[i + 5], closed: false, a: 0, walls: false, arms: [], at: 0 }, off = g.half + 4.6, reach = g.w / 2 + 0.75; for (const s of [-1, 1]) { const px = g.x + g.dx * off * s, pz = g.z + g.dz * off * s, lx = s * g.dz, lz = -s * g.dx; g.arms.push({ x: px - lx * reach, z: pz - lz * reach, ux: lx, uz: lz, len: g.w + 1.1, s }); } // post on the left of the traffic that arrives, arm across the whole road
      for (const [s, q] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const d = g.w / 2 + 4.2, o = off + 3.4, x = g.x + g.dx * o * s - g.dz * d * q, z = g.z + g.dz * o * s + g.dx * d * q; if ([[-2.2, -2.2], [2.2, -2.2], [2.2, 2.2], [-2.2, 2.2], [0, 0]].some(([a, b]) => ctx.ground?.at(x + a, z + b, 0).onRoad || (ctx.collision?.buildingAt(x + a, z + b) ?? -1) >= 0)) continue; g.lodge = { x, z, h: Math.atan2(g.dz * q, g.dx * q) }; break; }
      this.gates.push(g); }
    const walls = []; for (const g of this.gates) if (g.lodge) { const { x, z, h } = g.lodge, c = Math.cos(h) * 1.5, s = Math.sin(h) * 1.5, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * c - b * s, z + a * s + b * c]); for (let i = 0; i < 4; i++) walls.push(...q[i], ...q[(i + 1) % 4], 0, 2.9); } ctx.collision?.setWalls('gatelodge', walls);
    const m = this.booms = new THREE.InstancedMesh(this.boomGeo, this.steel, Math.max(1, this.gates.length * 2)); m.name = 'gate booms'; m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.array.fill(1); /* same form as the pools of this material */ m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); this.gates.forEach((g, i) => { g.i = i; this.#pose(g); });
  }
  /** for traffic: the closed level crossing within r metres ahead of (x,z), or null -> {x, z, dx, dz (road direction), w, half} : stop 5 m + half before x,z */
  closedGate(x, z, r = 40) { for (const g of this.gates) if (g.closed && Math.abs(g.x - x) < r && Math.abs(g.z - z) < r && Math.hypot(g.x - x, g.z - z) < r) return g; return null; }
  #pose(g) { const M = this.booms.instanceMatrix.array, t = (1 - g.a) * 1.42, c = Math.cos(t), s = Math.sin(t); g.arms.forEach((r, k) => { const o = (g.i * 2 + k) * 16, L = r.len, x = [r.ux * c * L, s * L, r.uz * c * L], y = [-r.ux * s, c, -r.uz * s], z = [r.uz, 0, -r.ux]; M.set([...x, 0, ...y, 0, ...z, 0, r.x, 1.12, r.z, 1], o); }); this.booms.instanceMatrix.needsUpdate = true; }
  // ----------------------------------------------------------------------------------------------------------------
  refill(cx, cz) {
    const { p, L } = this, P = L.rl_p; for (const k in p) p[k].begin(); const R = 900, tiles = (r, f) => { for (let tx = Math.floor((cx - r) / TILE); tx <= Math.floor((cx + r) / TILE); tx++) for (let tz = Math.floor((cz - r) / TILE); tz <= Math.floor((cz + r) / TILE); tz++) f(tx + ',' + tz); };
    tiles(R, k => { for (const f of this.frames.get(k) ?? []) {
      const d = Math.hypot((f.ax + f.bx) / 2 - cx, (f.az + f.bz) / 2 - cz); if (d > R) continue; const near = d < 150 + f.w / 2, h = Math.atan2(f.ux, -f.uz); // heading from A to B
      if (f.n < 3) { const q = near ? p.mast : p.mastF; q.put(f.ax, f.y, f.az, h); if (f.n === 2) q.put(f.bx, f.y, f.bz, h + Math.PI); continue; }
      const u = near ? p.up : p.upF, m = Math.max(1, Math.round(f.w / 1.5)), kx = f.w / m / 1.5, a = h - Math.PI / 2; u.put(f.ax, f.y, f.az, a); u.put(f.bx, f.y, f.bz, a); for (const t of f.po) u.put(f.ax + f.ux * t, f.y, f.az + f.uz * t, a); for (let i = 0; i < m; i++) { const t = (i + 0.5) * f.w / m; (near ? p.beam : p.beamF).put(f.ax + f.ux * t, f.y, f.az + f.uz * t, a, 1, 0, 0, 1, kx); }
      if (near) for (const t of f.tr) { const e = t - 1.25; p.drop.put(f.ax + f.ux * e, f.y, f.az + f.uz * e, a); }
    } });
    const rs = this.ctx.settings.quality === 'low' ? 50 : 105; tiles(rs, k => { const l = this.byTile.get(k); if (l) for (let q = 0; q < l.length; q += 2) {
      const t = this.tracks[l[q]], i = l[q + 1], o = 3 * (t.a + i), x = P[o], y = P[o + 1], z = P[o + 2], X = P[o + 3], Y = P[o + 4], Z = P[o + 5]; if (Math.min(Math.hypot(x - cx, z - cz), Math.hypot(X - cx, Z - cz)) > rs || (y < 0.12 && Y < 0.12)) continue; const s0 = t.s[i], s1 = t.s[i + 1], h = Math.atan2(X - x, -(Z - z));
      for (let k2 = Math.ceil(s0 / STEP - 0.5); (k2 + 0.5) * STEP < s1; k2++) { const f = ((k2 + 0.5) * STEP - s0) / (s1 - s0), sx = x + (X - x) * f, sz = z + (Z - z) * f, d = Math.hypot(sx - cx, sz - cz); if (d < rs) (d < 34 ? p.sl : p.slF).put(sx, y + (Y - y) * f + t.dy - 0.172, sz, h, 1, 0, 0, 0.82 + 0.34 * hash(k2 * 31 + l[q])); } } });
    const b = L.rl_b; for (let i = 0; i < b.length; i += 5) if (Math.hypot(b[i] - cx, b[i + 2] - cz) < 400) p.stop.put(b[i] - b[i + 3] * 0.7, b[i + 1], b[i + 2] - b[i + 4] * 0.7, Math.atan2(-b[i + 3], b[i + 4]));
    for (const g of this.gates) if (Math.hypot(g.x - cx, g.z - cz) < 700) { for (const r of g.arms) p.post.put(r.x - r.ux * 0.15, 0, r.z - r.uz * 0.15, Math.atan2(g.dx * r.s, -g.dz * r.s)); if (g.lodge) p.lodge.put(g.lodge.x, 0, g.lodge.z, g.lodge.h); }
    for (const k in p) p[k].end();
  }
  update(pos, dt) {
    const dx = pos.x - this.at.x, dz = pos.z - this.at.z; if (dx * dx + dz * dz > 64) { this.at.copy(pos); this.refill(pos.x, pos.z); } this.trains.update(pos, dt);
    let seen = false; for (const g of this.gates) { const d = Math.hypot(g.x - pos.x, g.z - pos.z); if (d < 700) seen = true; g.closed = d < 1500 && this.trains.near(g); if (d > 1500) { if (g.walls) { g.walls = false; this.ctx.collision?.clearWalls('gate' + g.i); } continue; } const to = g.closed ? 1 : 0; if (g.a !== to) { g.a = to > g.a ? Math.min(1, g.a + dt / 7) : Math.max(0, g.a - dt / 7); this.#pose(g); } const w = g.a > 0.6; if (w !== g.walls) { g.walls = w; if (w) this.ctx.collision?.setWalls('gate' + g.i, g.arms.flatMap(r => [r.x, r.z, r.x + r.ux * r.len, r.z + r.uz * r.len, 0.3, 1.4])); else this.ctx.collision?.clearWalls('gate' + g.i); } } this.booms.visible = seen; // the arms are drawn as far as their posts, not in the whole city
  }
}
