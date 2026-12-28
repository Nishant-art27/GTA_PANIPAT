// What one sees of the firecrackers besides the sparks (those come from fireworks.js): the sutli bomb, the rocket and the anaar themselves, flash, light on the ground, smoke, a black spot and the torn paper that stays on the road.
// Two draw calls while there is smoke or paper, one more for each kind of cracker that is about. The graphics card moves everything from its start, the processor writes a puff once. Nothing is created after the loading screen.
//   createFx(ctx) -> { smoke, flash, scorch, paper, shadow(i, ..), put(kind, i, x, y, z, dx, dy, dz, turn), hide(kind, i), clear(), update(dt) }
import * as THREE from 'three';
const { sin, cos, PI, random, min, max } = Math, N = 420, DOTS = 12, PAPER = 680, rnd = (a, b) => a + (b - a) * random(), any = a => a[Math.floor(random() * a.length)], NEVER = -1e6;
const SCRAPS = [[0.42, 0.035, 0.03], [0.50, 0.05, 0.04], [0.36, 0.03, 0.035], [0.47, 0.43, 0.34], [0.52, 0.48, 0.40], [0.40, 0.36, 0.28], [0.07, 0.20, 0.07], [0.09, 0.26, 0.09], [0.24, 0.15, 0.07], [0.62, 0.42, 0.08], [0.55, 0.10, 0.26]]; // red, newsprint, green, brown paper, some gold and pink
/** several shapes as one, each in its own colour */
function join(parts) { const P = [], K = [], C = []; for (const [geo, hex] of parts) { const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); K.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); } } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(K, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return o; }
/** The three crackers, drawn about half as big again as in the shop so that one sees them on the road. Bomb: a ball wound with green twine, fuse on top. Rocket: along +y. Anaar: a paper cone */
function shapes() {
  const R = 0.047, ball = [[new THREE.SphereGeometry(R, 16, 11), 0x2c5a2c]], twine = [0x5f8f45, 0x47783a, 0x6d9a50]; for (let k = 0; k < 8; k++) { const tilt = k * 2.399, up = [0, 0.55, -0.55, 0.9, -0.9, 0.25, -0.3, 1.2][k], g = new THREE.TorusGeometry(R * 1.005, 0.0052, 5, 22); g.rotateX(PI / 2 + up); g.rotateY(tilt); ball.push([g, twine[k % 3]]); }
  ball.push([new THREE.CylinderGeometry(0.004, 0.005, 0.035, 5).rotateZ(0.35).translate(-0.005, R + 0.015, 0), 0xcbb68a], [new THREE.CylinderGeometry(0.0035, 0.004, 0.03, 5).rotateZ(-0.5).translate(-0.004, R + 0.042, 0), 0x4a4038]);
  const rocket = [[new THREE.CylinderGeometry(0.0045, 0.0045, 0.52, 5).translate(0.02, -0.17, 0), 0xb79a66], [new THREE.CylinderGeometry(0.02, 0.02, 0.15, 10).translate(0, 0.06, 0), 0xb3201c], [new THREE.CylinderGeometry(0.0212, 0.0212, 0.03, 10).translate(0, 0.075, 0), 0xe0a92a], [new THREE.CylinderGeometry(0.0212, 0.0212, 0.02, 10).translate(0, 0.02, 0), 0x23508c], [new THREE.ConeGeometry(0.029, 0.06, 10).translate(0, 0.165, 0), 0xe0a92a]];
  const pot = (r0, r1, y0, y1, hex) => [new THREE.CylinderGeometry(r1, r0, y1 - y0, 14, 1).translate(0, (y0 + y1) / 2, 0), hex], anaar = [pot(0.066, 0.053, 0, 0.034, 0xb3201c), pot(0.053, 0.041, 0.034, 0.066, 0xe0a92a), pot(0.041, 0.029, 0.066, 0.098, 0x2f7a3a), pot(0.029, 0.018, 0.098, 0.128, 0xb3201c), [new THREE.CylinderGeometry(0.010, 0.012, 0.014, 8).translate(0, 0.133, 0), 0x3a332c]];
  return { bomb: join(ball), rocket: join(rocket), anaar: join(anaar) };
}
export function createFx(ctx) {
  const quad = new THREE.PlaneGeometry(2, 2), U = { uT: { value: 0 }, uSky: { value: new THREE.Vector3(0.8, 0.79, 0.76) }, uWind: { value: new THREE.Vector2(0.35, 0.15) } }, K = ctx.mat.uniforms, inst = (names, n) => { const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('normal', quad.attributes.normal); const A = names.map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return [g, A]; };
  // ---------------------------------------------------------------------------------------------------------------- smoke, flash, black spot, shadow: colour times cover, so that light (cover 0) and smoke are one draw call
  const [sg, [P, V, S, C, G]] = inst(['iP', 'iV', 'iS', 'iC', 'iG'], N); for (let i = 0; i < N; i++) P.array[4 * i + 3] = NEVER;
  const soft = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, fog: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U, uCityA: K.uCityA, uCityB: K.uCityB, uCityNear: K.uCityNear, uCityFar: K.uCityFar }, vertexShader: /* glsl */`
#include <common>
#include <fog_pars_vertex>
${ctx.mat.glsl}
attribute vec4 iP, iV, iS, iC, iG; uniform float uT; uniform vec3 uSky; uniform vec2 uWind; varying vec2 vQ; varying vec4 vC, vK; varying vec3 vL;
// iP = place, birth; iV = speed, life; iS = size at first, later, drag, what (0 smoke, 1 flash, 2 light on the ground, 3 black spot, 4 shadow); iC = colour, strength; iG = height of the ground, turn, how fast it rises, heat
void main() { float t = uT - iP.w, u = t / iV.w, w = iS.w; vQ = position.xy; vC = iC; vK = vec4( w, u, 1.0, iG.y ); vL = vec3( 1.0 ); vec4 mvPosition = vec4( 0.0, 0.0, 1.0, 1.0 );
	if ( t < 0.0 || u >= 1.0 ) { gl_Position = vec4( 0.0, 0.0, -9.0, 1.0 ); vC.w = 0.0; }
	else { vec3 p = iP.xyz, W; float size = iS.x;
		if ( w < 0.5 ) { float k = max( iS.z, 0.02 ); p += iV.xyz * ( 1.0 - exp( - k * t ) ) / k; p.y += iG.z * t; p.xz += uWind * t * t / ( t + 1.2 ); size = mix( iS.x, iS.y, 1.0 - exp( - t * 1.7 ) ) * ( 1.0 + 0.10 * t ); }
		else if ( w < 2.5 ) size = mix( iS.x, iS.y, sqrt( u ) );
		vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), up = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ); float a = iG.y + ( w < 0.5 ? 0.18 * t * sin( iG.y * 7.0 ) : 0.0 ), s = sin( a ), c = cos( a ); vec2 q = vec2( c * position.x - s * position.y, s * position.x + c * position.y );
		if ( w < 1.5 ) { W = p + ( right * q.x + up * q.y ) * size; if ( w > 0.5 ) { vec3 to = cameraPosition - p; float d = length( to ); W += to / d * min( 0.45, d * 0.3 ); } } else W = p + vec3( q.x, 0.0, q.y ) * size;
		vK.z = W.y - iG.x; mvPosition = viewMatrix * vec4( W, 1.0 ); gl_Position = projectionMatrix * mvPosition;
		if ( w < 0.5 ) { vec3 L; vL = uSky + cityLight( p + vec3( 0.0, 0.4, 0.0 ), vec3( 0.0, 1.0, 0.0 ), L ) * 0.30; vC.w *= min( 1.0, t * 16.0 ) * pow( 1.0 - u, 1.25 ) * smoothstep( 0.4, 1.8, - mvPosition.z ); vL += vec3( 5.0, 2.6, 0.9 ) * iG.w * exp( - t * 17.0 ); }
		else if ( w < 2.5 ) vC.w *= ( 1.0 - u ) * ( 1.0 - 0.6 * u ); else if ( w < 3.5 ) vC.w *= 1.0 - smoothstep( 0.8, 1.0, u ); }
	#include <fog_vertex>
}`, fragmentShader: /* glsl */`
#include <common>
#include <fog_pars_fragment>
varying vec2 vQ; varying vec4 vC, vK; varying vec3 vL; float h2( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() { float r = length( vQ ), a = 0.0; vec3 c = vec3( 0.0 ); if ( vC.w < 0.002 || r > 1.0 ) discard;
	if ( vK.x < 0.5 ) { vec2 s = vQ * 1.7 + vK.w * 13.0; float n = 0.55 * n2( s ) + 0.30 * n2( s * 2.3 + 4.0 ) + 0.15 * n2( s * 5.1 ); a = vC.w * smoothstep( 1.0, 0.22, r + ( n - 0.5 ) * 0.75 ) * ( 0.45 + 0.85 * n ) * smoothstep( - 0.03, 0.30, vK.z ); c = vC.rgb * vL * ( 0.78 + 0.30 * n + 0.16 * vQ.y ); }
	else if ( vK.x < 1.5 ) { float an = atan( vQ.y, vQ.x ), ray = pow( 0.5 + 0.5 * cos( an * 7.0 + vK.w * 9.0 ), 6.0 ) * 0.6 + pow( 0.5 + 0.5 * cos( an * 11.0 - vK.w * 5.0 ), 9.0 ) * 0.5, core = exp( - r * r * 26.0 ), g = exp( - r * r * 6.0 ) * 0.34 + ray * exp( - r * 4.2 ) * 0.55; c = ( vec3( 1.0, 0.96, 0.86 ) * core * 1.7 + vC.rgb * g ) * vC.w * ( 1.0 - r * r ) * smoothstep( - 0.05, 0.35, vK.z ); }
	else if ( vK.x < 2.5 ) c = vC.rgb * vC.w * ( exp( - r * r * 7.0 ) + 1.4 * exp( - r * r * 60.0 ) ) * ( 1.0 - r * r );
	else if ( vK.x < 3.5 ) { float an = atan( vQ.y, vQ.x ), n = n2( vec2( an * 3.2 + vK.w * 30.0, r * 2.0 ) ); a = vC.w * smoothstep( 0.62 + 0.38 * n, 0.12, r ); c = vec3( 0.010 ); }
	else { a = vC.w * smoothstep( 1.0, 0.1, r ); }
	gl_FragColor = vec4( vK.x > 0.5 && vK.x < 2.5 ? c : c * a, a );
	#ifdef USE_FOG
		float D = length( vCityRay ); vec3 X = vCityRay / max( D, 1e-4 ); float F = exp( - cityHazeTau( cameraPosition.y, X.y, D, fogNear ) ); gl_FragColor.rgb = gl_FragColor.rgb * F + cityHaze( X, fogFar ) * ( 1.0 - F ) * a;
	#endif
}` });
  const mist = new THREE.Mesh(sg, soft); mist.name = 'patakhe smoke';
  // ---------------------------------------------------------------------------------------------------------------- torn paper
  const [pg, [pp, pv, pc]] = inst(['aP', 'aV', 'aC'], PAPER); for (let i = 0; i < PAPER; i++) pp.array[4 * i + 3] = NEVER; const paperMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }); paperMat.name = 'patakhe paper';
  paperMat.onBeforeCompile = s => { s.uniforms.uT = U.uT; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aP, aV, aC; uniform float uT; varying vec3 vScrap; vec3 sP, sN; // aP = place, birth; aV = speed, height of the ground; aC = colour, dice
#define SCRAP_LIFE 110.0
mat3 spin( vec3 k, float a ) { float s = sin( a ), c = cos( a ), o = 1.0 - c; return mat3( o * k.x * k.x + c, o * k.x * k.y + k.z * s, o * k.x * k.z - k.y * s, o * k.x * k.y - k.z * s, o * k.y * k.y + c, o * k.y * k.z + k.x * s, o * k.x * k.z + k.y * s, o * k.y * k.z - k.x * s, o * k.z * k.z + c ); }
void scrap() { float t = uT - aP.w, d = aC.w, u = t / ( SCRAP_LIFE * ( 0.8 + 0.2 * d ) ); sP = vec3( 0.0, - 9e3, 0.0 ); sN = vec3( 0.0, 1.0, 0.0 ); vScrap = aC.rgb; if ( t < 0.0 || u >= 1.0 ) return;
	float k = 2.7, e = ( 1.0 - exp( - k * t ) ) / k; vec3 p = aP.xyz + aV.xyz * e; p.y -= ( 2.6 + 1.6 * d ) / k * ( t - e ); float g = aV.w + 0.022 + 0.012 * d, air = smoothstep( 0.0, 0.30, p.y - g ); p.xz += air * 0.09 * vec2( sin( t * 5.0 + d * 40.0 ), cos( t * 4.1 + d * 70.0 ) ); p.y = max( p.y, g );
	vec3 ax = normalize( vec3( sin( d * 91.0 ), 0.35, cos( d * 57.0 ) ) ); mat3 M = spin( vec3( 0.0, 1.0, 0.0 ), d * 251.0 ) * spin( ax, air * ( t * ( 7.0 + 9.0 * d ) + d * 20.0 ) + ( 1.0 - air ) * 0.45 * sin( d * 333.0 ) );
	vec2 q = position.xy * vec2( 0.018 + 0.030 * fract( d * 17.0 ), 0.013 + 0.022 * fract( d * 41.0 ) ) * ( 1.0 - smoothstep( 0.94, 1.0, u ) ); sP = p + M * vec3( q.x, 0.25 * abs( q.x ) * position.y, q.y ); sN = M * vec3( 0.0, 1.0, 0.0 ); }`).replace('#include <beginnormal_vertex>', 'scrap(); vec3 objectNormal = sN;').replace('#include <begin_vertex>', 'vec3 transformed = sP;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vScrap;').replace('#include <color_fragment>', 'diffuseColor.rgb = vScrap;'); };
  ctx.mat.patch(paperMat); const litter = new THREE.Mesh(pg, paperMat); litter.name = 'patakhe paper'; litter.receiveShadow = true;
  // ---------------------------------------------------------------------------------------------------------------- bomb, rocket, anaar
  const solid = ctx.mat.patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 })), geo = shapes(), M = {}, M4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), none = new THREE.Matrix4().makeScale(0, 0, 0), group = new THREE.Group(); group.name = 'patakhe'; group.matrixAutoUpdate = false;
  for (const [k, n] of [['bomb', 8], ['rocket', 6], ['anaar', 4]]) { const m = new THREE.InstancedMesh(geo[k], solid, n); m.name = 'patakhe ' + k; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) m.setMatrixAt(i, none); m.on = new Set(); M[k] = m; }
  for (const o of [mist, litter, ...Object.values(M)]) { o.frustumCulled = false; o.matrixAutoUpdate = false; o.visible = false; o.raycast = () => {}; group.add(o); } mist.renderOrder = 6; ctx.scene.add(group);
  // the first bang must not wait for the graphics card: one of each is drawn behind the loading screen
  for (const [g, m] of [[sg, soft], [pg, paperMat]]) { const h = new THREE.InstancedBufferGeometry(); h.index = g.index.clone(); for (const k in g.attributes) { const a = g.attributes[k]; h.setAttribute(k, a.isInstancedBufferAttribute ? new THREE.InstancedBufferAttribute(a.array.slice(0, 4), 4) : a.clone()); } h.instanceCount = 1; const o = new THREE.Mesh(h, m); o.receiveShadow = m === paperMat; ctx.warm?.(o); } { const o = new THREE.InstancedMesh(geo.bomb.clone(), solid, 1); o.setMatrixAt(0, none); o.receiveShadow = true; ctx.warm?.(o); }
  let T = 0, w = DOTS, pw = 0, until = 0, paperTill = 0; const range = { a: 1e9, b: -1 }, pr = { a: 1e9, b: -1 };
  const write = (i, x, y, z, vx, vy, vz, life, s0, s1, drag, what, c, k, ground, turn, rise, heat, delay = 0) => { P.array.set([x, y, z, T + delay], 4 * i); V.array.set([vx, vy, vz, life], 4 * i); S.array.set([s0, s1, drag, what], 4 * i); C.array.set([c[0], c[1], c[2], k], 4 * i); G.array.set([ground, turn, rise, heat], 4 * i); range.a = min(range.a, i); range.b = max(range.b, i); if (what < 4) until = max(until, T + delay + life); }, next = () => { const i = w; w = w + 1 < N ? w + 1 : DOTS; return i; };
  const send = (list, r) => { if (r.b < 0) return; for (const a of list) { a.clearUpdateRanges(); a.addUpdateRange(4 * r.a, 4 * (r.b - r.a + 1)); a.needsUpdate = true; } r.a = 1e9; r.b = -1; }, dots = new Set();
  return {
    get T() { return T; }, meshes: { mist, litter, ...M }, get busy() { return until > T; },
    /** a puff. o: { v: [x, y, z] speed, life, from, to (sizes), drag, c, k = how thick, ground, rise, heat = lit by the bang, delay } */
    smoke(x, y, z, o = {}) { const v = o.v ?? [0, 0, 0]; write(next(), x, y, z, v[0], v[1], v[2], o.life ?? 3, o.from ?? 0.2, o.to ?? 1, o.drag ?? 2, 0, o.c ?? [0.62, 0.61, 0.59], o.k ?? 0.5, o.ground ?? -99, random() * 6.28, o.rise ?? 0.25, o.heat ?? 0, o.delay ?? 0); },
    flash(x, y, z, size, k, c = [1, 0.70, 0.32], secs = 0.10, ground = null) { write(next(), x, y, z, 0, 0, 0, secs, size * 0.55, size, 1, 1, c, k, y, random() * 6.28, 0, 0); if (ground !== null) write(next(), x, ground + 0.045, z, 0, 0, 0, secs * 1.25, size * 1.5, size * 2.1, 1, 2, c, k * 0.26, ground, 0, 0, 0); },
    scorch(x, y, z, size, k = 0.55, secs = 100) { write(next(), x, y + 0.03, z, 0, 0, 0, secs, size, size, 1, 3, [0, 0, 0], k, y, random() * 6.28, 0, 0); },
    /** n scraps thrown up from a place, thinned out in the rain */
    paper(x, y, z, n, ground, v = 1) { for (let k = 0; k < n; k++) { const i = pw, a = rnd(0, 2 * PI), s = v * 7.5 * random(), c = any(SCRAPS), f = rnd(0.75, 1.15); pw = (pw + 1) % PAPER; pp.array.set([x + rnd(-0.05, 0.05), y, z + rnd(-0.05, 0.05), T], 4 * i); pv.array.set([cos(a) * s, v * rnd(1.5, 9), sin(a) * s, ground], 4 * i); pc.array.set([c[0] * f, c[1] * f, c[2] * f, random()], 4 * i); pr.a = min(pr.a, i); pr.b = max(pr.b, i); } paperTill = T + 110; },
    /** the soft shadow under cracker number i (0 .. 11); size 0 takes it away */
    shadow(i, x, y, z, size, k = 0.5) { if (!size) { if (!dots.delete(i)) return; write(i, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 4, [0, 0, 0], 0, 0, 0, 0, 0, NEVER); return; } dots.add(i); write(i, x, y + 0.03, z, 0, 0, 0, 1e5, size, size, 1, 4, [0, 0, 0], k, y, 0, 0, 0); },
    put(kind, i, x, y, z, dx, dy, dz, turn = 0) { const m = M[kind]; q0.setFromUnitVectors(Y, v0.set(dx, dy, dz).normalize()); q1.setFromAxisAngle(Y, turn); m.setMatrixAt(i, M4.compose(v1.set(x, y, z), q0.multiply(q1), one)); m.instanceMatrix.needsUpdate = true; m.on.add(i); m.visible = true; },
    hide(kind, i) { const m = M[kind]; if (!m.on.delete(i)) return; m.setMatrixAt(i, none); m.instanceMatrix.needsUpdate = true; m.visible = m.on.size > 0; },
    /** another part of the city: nothing of it is left */ clear() { for (let i = DOTS; i < N; i++) P.array[4 * i + 3] = NEVER; range.a = 0; range.b = N - 1; for (let i = 0; i < PAPER; i++) pp.array[4 * i + 3] = NEVER; pr.a = 0; pr.b = PAPER - 1; until = paperTill = 0; },
    update(dt) { T += dt; U.uT.value = T; const n = ctx.night ?? 0, W = ctx.weather, dull = 1 - 0.45 * min(1, (W?.rain ?? 0) * 2 + (W?.fog ?? 0) * 0.6), day = 0.80 * (1 - n) * dull; U.uSky.value.set(day + 0.030, day * 0.985 + 0.032, day * 0.95 + 0.036); send([P, V, S, C, G], range); send([pp, pv, pc], pr); mist.visible = until > T || dots.size > 0; litter.visible = paperTill > T; },
  };
}
