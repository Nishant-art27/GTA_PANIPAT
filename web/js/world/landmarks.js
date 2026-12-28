// Landmarks: railway station, malls, bus stand, toll plaza, monuments. Each one is built in a worker when the rider comes within about 900 m and thrown away
// behind; further out a simple block model stands in. Outlines are measured on satellite pictures (pipeline/custom/landmarks.json has the same footprints).
import * as THREE from 'three';
import { LIST } from './landmarks_list.js';
import { nearer } from './buildings_shader.js';
const BUILD = 900, DROP = 1150, FAR = 3000, DETAIL = 230, G = 6;
/** one material for walls, roofs, steel, glass: layer / roughness / metalness / glow come with every vertex */
function solid(ctx, tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }), u = { value: tex };
  m.onBeforeCompile = s => {
    s.uniforms.uSurf = u; Object.assign(s.uniforms, ctx.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aUv; attribute vec4 aCol; attribute vec4 aSurf; varying vec2 vU; varying vec4 vC; flat varying vec4 vS; varying float vH; varying float vWall; varying vec3 vWn;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vU = aUv; vC = aCol; float lmRank = floor( aSurf.x / 16.0 ); vS = vec4( aSurf.x - 16.0 * lmRank, aSurf.yzw ); vH = ( modelMatrix * vec4( position, 1.0 ) ).y; vWall = 1.0 - abs( normal.y ); vWn = normal;`).replace('#include <project_vertex>', nearer('lmRank'));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2DArray uSurf; uniform float uNight; varying vec2 vU; varying vec4 vC; flat varying vec4 vS; varying float vH; varying float vWall; varying vec3 vWn;
      float lmHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1130 ) + 0.07 ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 7.13 ); }
      // lit glass at night (glossy, glow below 6): rooms of 3 x 4 m behind it with a tube light on the back wall, every fourth one dark, as in the houses (buildings_shader.js). Before, all panes were one even white
      vec3 lmRoom( vec3 W, vec3 N, float glow, float dark ) {
        vec3 T = normalize( vec3( N.z, 0.0, - N.x ) ), V = normalize( W - cameraPosition ), d = vec3( dot( V, T ), V.y, max( - dot( V, N ), 0.02 ) ); vec2 c = vec2( dot( W, T ) / 2.97, ( W.y - 0.3 ) / 4.03 ), id = floor( c ); vec2 q = ( c - id ) * vec2( 2.97, 4.03 ); float far = smoothstep( 0.10, 0.45, max( fwidth( c.x ), fwidth( c.y ) ) );
        float h = lmHash( id + floor( dot( W, N ) * 0.23 ) * 7.0 ), h2 = fract( h * 17.3 ), on = step( dark, h ) * ( 0.45 + 0.65 * h2 ); vec3 lc = h2 < 0.55 ? vec3( 1.0, 0.80, 0.55 ) : vec3( 0.80, 0.93, 1.0 );
        vec3 lo = vec3( 0.0 ), hi = vec3( 2.97, 3.5, 3.4 + 2.0 * h2 ), o = vec3( q, 0.0 ), s = 1.0 / max( abs( d ), vec3( 1e-4 ) ), t = ( mix( lo, hi, step( 0.0, d ) ) - o ) * sign( d ) * s; float k = max( min( t.x, min( t.y, t.z ) ), 0.0 ); vec3 p = o + d * k;
        vec3 r = k == t.y ? ( d.y > 0.0 ? vec3( 0.80 ) : vec3( 0.20, 0.16, 0.13 ) ) : mix( vec3( 0.66, 0.60, 0.48 ), vec3( 0.50, 0.62, 0.60 ), fract( h * 5.7 ) ), l = vec3( 1.5, 3.0, hi.z * 0.7 ) - p; r *= 0.14 + 1.5 / ( 0.7 + dot( l, l ) ); if ( k == t.z && abs( p.y - 2.75 ) < 0.045 && abs( p.x - 1.5 ) < 0.62 ) r = vec3( 4.0 );
        return mix( r * lc * on, vec3( 0.36, 0.33, 0.28 ) * 0.62, far ) * glow; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec4 sTx = texture( uSurf, vec3( vU, vS.x ) );
      if ( vS.x > 11.5 || abs( vS.x - 7.0 ) < 0.5 ) { // earth, asphalt, grass: open ground. The same layer once more, turned and larger, in patches; from afar only its mean, so that no pattern repeats from above
        vec4 sT2 = texture( uSurf, vec3( mat2( 0.79, 0.61, -0.61, 0.79 ) * vU * 0.31 + 0.23, vS.x ) ); sTx = mix( sTx, sT2, 0.22 + 0.6 * smoothstep( 0.36, 0.64, texture( uSurf, vec3( vU * 0.047 + 0.11, 1.0 ) ).r ) );
        sTx.rba = mix( sTx.rba, vec3( 0.49, 0.502, 0.502 ), 0.8 * smoothstep( 25.0, 130.0, length( vViewPosition ) ) ); }
      float sA = sTx.r * 2.0; vec3 sTint = vC.rgb * vC.rgb;		// colours travel as square roots
      float sBig = texture( uSurf, vec3( vU * 0.071 + 0.37, 1.0 ) ).r * 2.0 - 1.0, sStreak = texture( uSurf, vec3( vU.x * 0.61, vU.y * 0.09, 1.0 ) ).r * 2.0 - 1.0;
      diffuseColor.rgb = vS.x > 12.5 ? sTint * min( sA, 1.6 ) : mix( sTint * min( sA, 1.25 ), vec3( 0.36, 0.33, 0.29 ), smoothstep( 1.25, 1.42, sA ) * 0.85 ); // paint that came off, not on leaves
      diffuseColor.rgb *= 1.0 + vC.a * ( sBig * 1.5 + sStreak * 1.3 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.27, 0.21, 0.145 ), vC.a * 0.5 * exp( - max( vH, 0.0 ) * 3.2 ) * vWall );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vS.y / 255.0 * sTx.g * 2.0, 0.045, 1.0 );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vS.z / 255.0;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( vU ), s1 = dFdy( vU ); vec3 N = normal, a1 = cross( q1, N ), a0 = cross( N, q0 ), T = a1 * s0.x + a0 * s1.x, B = a1 * s0.y + a0 * s1.y; float det = max( dot( T, T ), dot( B, B ) );
        vec2 b = ( sTx.ba - 0.502 ) * 2.4 * mix( 0.1, 1.0, smoothstep( 0.45, 0.85, vS.y / 255.0 ) ); /* paint and metal are smooth, plaster and stone are not */ if ( det > 0.0 ) normal = normalize( N + ( T * b.x + B * b.y ) * inversesqrt( det ) ); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if ( vS.w > 0.5 && vS.w < 100.0 && vS.y < 30.0 && vWall > 0.7 ) { if ( uNight > 0.0 ) totalEmissiveRadiance += lmRoom( vCityWorld, normalize( vWn ), vS.w > 20.0 ? 0.95 : 1.25, vS.w > 20.0 ? 0.0 : 0.24 ) * uNight; } else totalEmissiveRadiance += sTint * vS.w / 17.0 * uNight;`);
  };
  m.customProgramCacheKey = () => 'lmSolid'; return ctx.mat.patch(m);
}
/** boards: the same attributes, picture from the atlas of the landmark, lit up at night by their glow */
function boards(ctx, map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.5, metalness: 0, alphaTest: 0.5 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, ctx.uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSurf; attribute vec4 aCol; varying vec4 vS2; varying vec3 vT;').replace('#include <project_vertex>', nearer('6.0')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvS2 = aSurf; vT = aCol.rgb * aCol.rgb;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying vec4 vS2; varying vec3 vT;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vT; vec3 sLit = diffuseColor.rgb; diffuseColor.rgb *= 0.86;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vS2.y / 255.0;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += sLit * vS2.w / 17.0 * uNight;');
  };
  m.customProgramCacheKey = () => 'lmSign'; return ctx.mat.patch(m);
}
function mesh(d, m, own = false) {
  const g = new THREE.BufferGeometry(), at = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm)); at('position', d.pos, 3); at('normal', d.nor, 4, true); at(own ? 'uv' : 'aUv', d.uv, 2);
  at('aCol', d.col, 4, true); at('aSurf', d.srf, 4); g.setIndex(new THREE.BufferAttribute(d.idx, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...d.bb.slice(0, 3)), new THREE.Vector3(...d.bb.slice(3))); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  const o = new THREE.Mesh(g, m); o.position.set(d.ox, 0, d.oz); o.matrixAutoUpdate = false; o.updateMatrix(); o.receiveShadow = true; o.castShadow = true; return o;
}
export async function create(ctx) {
  const wait = new Map(); let id = 0, worker = null; const group = new THREE.Group(); group.name = 'landmarks'; group.matrixAutoUpdate = false; ctx.scene.add(group);
  const ask = msg => new Promise((ok, no) => { if (!worker) { worker = new Worker(new URL('./landmarks_worker.js', import.meta.url), { type: 'module' }); worker.onmessage = e => { const p = wait.get(e.data.id); wait.delete(e.data.id); if (p) e.data.error ? p[1](new Error(e.data.error)) : p[0](e.data); }; worker.onerror = e => { console.error('landmarks worker:', e.message); for (const p of wait.values()) p[1](new Error(e.message)); wait.clear(); }; } wait.set(++id, [ok, no]); worker.postMessage({ ...msg, id }); });
  const t = await ask({ op: 'tex', url: new URL('../../assets/landmarks/surface.webp', import.meta.url).href }), tex = new THREE.DataArrayTexture(t.data, t.N, t.N, t.n); tex.format = THREE.RGBAFormat; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.onUpdate = () => { tex.image.data = null; }; tex.needsUpdate = true; const parked = []; // vehicles standing at the landmarks that are built right now: {type, x, y, z, heading, seed, color (0 = any)}
  const mat = solid(ctx, tex), marks = LIST.map(d => ({ ...d, state: 'far', near: null, block: null })), floors = new Map(), stats = { built: 0, tris: 0, ms: 0 }; let cool = 0, first = true;
  { const px = new THREE.DataTexture(new Uint8Array(4), 1, 1); px.colorSpace = THREE.SRGBColorSpace; px.needsUpdate = true; ctx.warm?.(mesh({ ox: 0, oz: 0, pos: new Float32Array(9), nor: new Int8Array(12), uv: new Float32Array(6), col: new Uint8Array(12), srf: new Uint8Array(12), idx: new Uint16Array(3), bb: [0, 0, 0, 0, 0, 0] }, boards(ctx, px), true)); } // a board without size: its shader is ready before the first landmark with boards comes near
  // ---- floors to walk on
  const cellOf = (x, z) => Math.floor(x / G) * 100003 + Math.floor(z / G);
  function addFloors(m, list) { m.floors = list; for (const f of list) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < f.p.length; i += 2) { x0 = Math.min(x0, f.p[i]); x1 = Math.max(x1, f.p[i]); z0 = Math.min(z0, f.p[i + 1]); z1 = Math.max(z1, f.p[i + 1]); } for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) { const k = i * 100003 + j; (floors.get(k) ?? floors.set(k, []).get(k)).push(f); } } }
  function dropFloors(m) { const s = new Set(m.floors); for (const [k, a] of floors) { const b = a.filter(f => !s.has(f)); b.length ? floors.set(k, b) : floors.delete(k); } m.floors = null; }
  const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  /** height of a platform, stair or bridge floor under (x,z) that can be reached from height yRef, or null */
  function groundAt(x, z, yRef = 0, step = 1) { const a = floors.get(cellOf(x, z)); if (!a) return null; let best = null; const low = ctx.player.mode === 'walk' ? Math.min(step, 0.36) : -1; /* steps and plinths nobody made a floor for: only feet find them (wheels would jump), and only as high as one step */ for (const f of a) { if (f.low && low < 0) continue; const y = f.a * x + f.b * z + f.c; if (y <= yRef + (f.low ? low : step) && (best === null || y > best) && inside(f.p, x, z)) best = y; } return best; }
  // the walker, the bike and the camera ask ctx.ground.at: let it know about these floors too (only ever raises the answer, never changes a road)
  const base = ctx.ground.at; ctx.ground.at = function (x, z, yRef = 0, step = 1) { const g = base.call(this, x, z, yRef, step); if (floors.size) { const y = groundAt(x, z, yRef, step); if (y !== null && y > g.y + 0.002) { g.y = y; g.surface = 'concrete'; } } return g; };
  // ---- build and drop
  async function build(m) {
    m.state = 'busy'; let r; try { r = await ask({ file: m.file, fn: m.fn, cell: m.cell ?? 0, data: m.data }); } catch (e) { console.error(`landmark ${m.key}:`, e); m.state = 'dead'; return; }
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.name = 'lm:' + m.key; m.det = []; for (const d of r.big) g.add(mesh(d, mat)); for (const d of r.det) { const o = mesh(d, mat); o.visible = false; m.det.push(o); g.add(o); }
    if (r.sign) { const tx = new THREE.CanvasTexture(r.bmp); tx.flipY = false; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.onUpdate = () => { r.bmp?.close?.(); r.bmp = null; }; const o = mesh(r.sign, boards(ctx, tx), true); m.map = tx; m.sign = o; g.add(o); }
    m.near = g; m.state = 'near'; group.add(g); if (r.walls.length) ctx.collision.setWalls('lm:' + m.key, r.walls); if (r.lamps.length) ctx.lightmap.set('lm:' + m.key, r.lamps); for (let i = 0; i < r.low.length; i += 7) r.floors.push({ p: r.low.slice(i, i + 6), a: 0, b: 0, c: r.low[i + 6], low: true }); addFloors(m, r.floors); ctx.mat.height?.cover('lm:' + m.key, r.roof); m.parked = r.parked; m.seats = r.seats ?? []; parked.push(...r.parked); ctx.modules.ground?.local?.set?.('lm:' + m.key, r.pave); for (const [x, z] of m.open ?? []) { const b = ctx.collision.buildingAt(x, z); if (b >= 0) ctx.collision.disabled.add(b); }
    m.tris = r.tris; m.ms = r.ms; stats.built++; stats.tris += r.tris; if (m.block) m.block.visible = false; details(m, focus());
  }
  function drop(m) { group.remove(m.near); m.near.traverse(o => o.geometry?.dispose()); m.sign?.material.dispose(); m.map?.dispose(); ctx.collision.clearWalls('lm:' + m.key); ctx.lightmap.clear('lm:' + m.key); dropFloors(m); ctx.mat.height?.cover('lm:' + m.key, null); const gone = new Set(m.parked); for (let i = parked.length - 1; i >= 0; i--) if (gone.has(parked[i])) parked.splice(i, 1); ctx.modules.ground?.local?.extra?.delete('lm:' + m.key); m.near = m.sign = m.map = null; m.det = []; m.state = 'far'; stats.built--; stats.tris -= m.tris; }
  const focus = () => ctx.debugCam ? ctx.debugCam.pos : ctx.player.pos, v = new THREE.Vector3();
  function details(m, p) { for (const o of m.det) { v.set(p.x - o.position.x, p.y, p.z - o.position.z); const d = o.geometry.boundingBox.distanceToPoint(v); o.visible = d < DETAIL; o.castShadow = d < 70; } }
  function step() {
    const p = focus(); let next = null, nd = 1e9;
    for (const m of marks) { const d = Math.hypot(p.x - m.x, p.z - m.z) - m.r; if (m.block) m.block.visible = m.state !== 'near' && d < FAR; else if (m.blocks && d < FAR && !m.asked) { m.asked = true; ask({ file: 'public', fn: 'farBlock', data: m.blocks }).then(r => { m.block = mesh(r.big[0], mat); m.block.castShadow = false; m.block.visible = m.state !== 'near'; group.add(m.block); }, e => console.error('landmarks far:', e)); } if (m.state === 'far' && d < BUILD && d < nd) { next = m; nd = d; } else if (m.state === 'near') { if (d > DROP) drop(m); else details(m, p); } }
    if (next && !marks.some(m => m.state === 'busy')) return build(next); return null;
  }
  // everything close to the start is there when the loading screen goes
  for (let i = 0; i < 3; i++) { const p = focus(), m = marks.filter(m => m.state === 'far' && Math.hypot(p.x - m.x, p.z - m.z) - m.r < 350)[0]; if (m) await build(m); else break; }
  return { groundAt, parked, marks, stats, material: mat, update(dt) { cool -= dt; if (cool > 0) return; cool = first ? 0.05 : 0.25; first = false; step(); } };
}
