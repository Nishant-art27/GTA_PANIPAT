// Height field of the houses round the camera (seen from above) and, made from it, how much sky each spot sees.
// Two squares side by side in one texture: near (256 m, 0.5 m texels) and far (1 km, 2 m texels). Above them the same two squares for the flyover decks:
// how much of the sky a deck takes away from the street below it. Roofs one can stand under count as decks: whatever cover() is given (shelters, halls and porches of the landmarks, canopies of the petrol pumps).
// The same upper squares also say where it stays dry when it rains (game/weather_glsl.js): share of roof within a step of the place, houses too, and the height below which it helps.
import * as THREE from 'three';
const N = 512, TILE = 250;
export const SKYVIS_PARS = /* glsl */`
#ifndef CITY_VIS_PARS
#define CITY_VIS_PARS
uniform sampler2D uCityVis;		// r = share of the sky that is visible, gb = towards which side it is open, a = height of what blocks it / 24 m
uniform vec4 uCityNearC;		// centre x, z, 1 / size, 1 when ready
uniform vec4 uCityFarC;			// w = 2 when there is a flyover in reach
float citySkyShare( vec3 w, vec3 n ) {
	if ( uCityNearC.w < 0.5 ) return 1.0;
	vec2 p = w.xz + n.xz * 0.8, qn = ( p - uCityNearC.xy ) * uCityNearC.z, qf = ( p - uCityFarC.xy ) * uCityFarC.z;
	float t = smoothstep( 0.42, 0.49, max( abs( qn.x ), abs( qn.y ) ) ), f = smoothstep( 0.42, 0.49, max( abs( qf.x ), abs( qf.y ) ) );
	vec4 v = vec4( 0.0 );
	if ( t < 1.0 ) v += textureLod( uCityVis, ( clamp( qn + 0.5, 0.002, 0.998 ) ) * 0.5, 0.0 ) * ( 1.0 - t );
	if ( t > 0.0 ) v += textureLod( uCityVis, ( clamp( qf + 0.5, 0.002, 0.998 ) ) * 0.5 + vec2( 0.5, 0.0 ), 0.0 ) * t;
	float open = v.r + dot( v.gb * 2.0 - 1.0, n.xz ) * 0.785;
	float up = clamp( w.y / max( v.a * 24.0, 0.5 ), 0.0, 1.0 );	// higher up on a wall you look over the roofs
	open = clamp( mix( open, 1.0, max( up * up * ( 3.0 - 2.0 * up ), f ) ), 0.0, 1.0 );
	if ( uCityFarC.w > 1.5 && f < 1.0 ) {
		vec4 d = textureLod( uCityVis, t < 0.5 ? clamp( qn + 0.5, 0.002, 0.998 ) * 0.5 + vec2( 0.0, 0.5 ) : clamp( qf + 0.5, 0.002, 0.998 ) * 0.5 + 0.5, 0.0 ); float top = d.g * 24.0;
		if ( d.r > 0.004 ) open *= 1.0 - d.r * ( 1.0 - f ) * ( n.y < - 0.5 ? step( w.y, top + 0.2 ) : 1.0 - smoothstep( top - 1.5, top - 0.3, w.y ) );
	}
	return open;
}
#endif
`;
export class CityHeight {
  constructor(ctx) {
    this.ctx = ctx; this.ready = false; this.roofs = new Map(); this.near = { x: 1e9, z: 1e9, half: 128, version: 0 }; this.far = { x: 1e9, z: 1e9, half: 512, version: 0 };
    this.uniforms = { uCityVis: { value: null }, uCityNearC: { value: new THREE.Vector4(0, 0, 1 / 256, 0) }, uCityFarC: { value: new THREE.Vector4(0, 0, 1 / 1024, 0) } };
  }
  start() {
    if (this.worker || !this.ctx.data.buildings) return; const { xy, start, h, kind, tiles } = this.ctx.data.buildings;
    this.worker = new Worker(new URL('./sky_height_worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }) => { this.worker.terminate(); this.#build(data); }; this.worker.onerror = e => { console.warn('city height field: worker failed', e.message); this.worker.terminate(); };
    this.worker.postMessage({ xy, start, h, kind, tiles });
  }
  /** roofs one can stand under, under a name: four corners and a height each, [x z x z x z x z y, ..], or null when they are gone */
  cover(key, quads) {
    const old = this.roofs.get(key); if (!old && !quads?.length) return; old?.mesh?.geometry.dispose(); this.roofs.delete(key);
    if (quads?.length) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < quads.length; i += 9) for (let k = i; k < i + 8; k += 2) { x0 = Math.min(x0, quads[k]); x1 = Math.max(x1, quads[k]); z0 = Math.min(z0, quads[k + 1]); z1 = Math.max(z1, quads[k + 1]); } this.roofs.set(key, { quads, x0, x1, z0, z1, mesh: null }); } this.invalidate();
  }
  /** how high is the roof above (x, z) that one can stand under, 0 = none. Houses and flyovers are not in here */
  roofAt(x, z) {
    let y = 0; for (const R of this.roofs.values()) { if (x < R.x0 || x > R.x1 || z < R.z0 || z > R.z1) continue; const q = R.quads; for (let i = 0; i < q.length; i += 9) { if (q[i + 8] <= y) continue; let a = 0, b = 0; for (let k = 0; k < 8; k += 2) { const m = i + k, n = i + (k + 2) % 8; if ((q[n] - q[m]) * (z - q[m + 1]) - (q[n + 1] - q[m + 1]) * (x - q[m]) >= 0) a++; else b++; } if (!a || !b) y = q[i + 8]; } } return y;
  }
  #roof(R) { const q = R.quads, n = q.length / 9, v = new Float32Array(n * 12), I = []; for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) { v[12 * i + 3 * k] = q[9 * i + 2 * k]; v[12 * i + 3 * k + 1] = q[9 * i + 8]; v[12 * i + 3 * k + 2] = q[9 * i + 2 * k + 1]; } I.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex(I); const m = R.mesh = new THREE.Mesh(g, this.matH); m.frustumCulled = false; m.matrixAutoUpdate = false; return m; }
  #build({ pos, index, ranges }) {
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.ranges = new Map(); for (let i = 0; i < ranges.length; i += 4) this.ranges.set(ranges[i] + ',' + ranges[i + 1], [ranges[i + 2], ranges[i + 3]]);
    this.rtH = new THREE.WebGLRenderTarget(2 * N, 2 * N, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }); this.rtH.scissorTest = true;
    this.rtV = new THREE.WebGLRenderTarget(2 * N, 2 * N, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }); this.rtV.scissorTest = true;
    this.texture = this.rtH.texture; this.uniforms.uCityVis.value = this.rtV.texture; this.cam = new THREE.OrthographicCamera();
    this.matH = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uRect: { value: new THREE.Vector4() } },
      vertexShader: 'uniform vec4 uRect; varying float vH; void main() { vH = position.y; gl_Position = vec4( ( position.xz - uRect.xy ) * uRect.z, 0.5, 1.0 ); }', fragmentShader: 'varying float vH; void main() { gl_FragColor = vec4( vH, 0.0, 0.0, 1.0 ); }' });
    this.mesh = new THREE.Mesh(g, [this.matH]); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.matV = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { uHgt: { value: this.texture }, uX: { value: 0 }, uY: { value: 0 }, uM: { value: 0.5 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.5, 1.0 ); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D uHgt; uniform float uX, uY, uM;	// uM = metres per texel
        float hAt( vec2 q ) { return textureLod( uHgt, ( clamp( q, 0.001, 0.999 ) + vec2( uX, uY ) ) * 0.5, 0.0 ).r; }
        float house( vec2 q ) { return textureLod( uHgt, ( clamp( q, 0.001, 0.999 ) + vec2( uX, 0.0 ) ) * 0.5, 0.0 ).r; }
        void main() {
          if ( uY > 0.5 ) {	// under a deck: rays spread like cosine-weighted light, how many of them meet a deck
            float hit = 0.0, top = 0.0, own = hAt( vUv ), far = own > 2.6 ? clamp( own - 0.4, 3.4, 6.5 ) : 6.5; for ( int i = 0; i < 40; i ++ ) { float r2 = ( float( i ) + 0.5 ) / 40.0, a = float( i ) * 2.3999632; vec2 q = vUv + vec2( cos( a ), sin( a ) ) * sqrt( r2 / ( 1.0 - r2 ) ) * far / ( uM * ${N}.0 ); float h = hAt( q ); if ( h > 2.6 && house( q ) < 2.0 ) { hit += 1.0; top = max( top, h ); } }	// the hall of a landmark that stands on the footprint of a house keeps the light it has
            float dry = 0.0, lid = 0.0; for ( int i = 0; i < 12; i ++ ) { float a = float( i ) * 2.3999632; vec2 q = vUv + vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + 0.5 ) / 12.0 ) * 1.5 / ( uM * ${N}.0 ); float h = hAt( q ), t = max( h > 2.6 ? h : 0.0, house( q ) - 1.9 ); if ( t > 0.6 ) { dry += 1.0; lid = max( lid, t ); } }	// rain comes a little from the side: the first step under a roof gets wet. In a house only the ground floor counts, its roof does not
            gl_FragColor = vec4( hit / 40.0, top / 24.0, dry / 12.0, min( lid / 24.0, 1.0 ) ); return;
          }
          float h0 = hAt( vUv ), sum = 0.0, hb = 0.0, wb = 1e-3; vec2 dir = vec2( 0.0 );
          for ( int k = 0; k < 14; k ++ ) {
            float a = ( float( k ) + 0.5 ) * 0.4487990; vec2 e = vec2( cos( a ), sin( a ) ); float tan2 = 0.0, top = 0.0;
            for ( int j = 0; j < 7; j ++ ) { float s = 0.9 * pow( 1.78, float( j ) ) + 0.5; float dh = hAt( vUv + e * s / ( uM * ${N}.0 ) ) - h0; if ( dh > 0.0 ) { float q = dh / s; if ( q * q > tan2 ) { tan2 = q * q; top = dh + h0; } } }
            float v = 1.0 / ( 1.0 + tan2 ); sum += v; dir += e * v; hb += top * ( 1.0 - v ); wb += 1.0 - v;
          }
          gl_FragColor = vec4( sum / 14.0, clamp( dir * 2.0 / 14.0, - 1.0, 1.0 ) * 0.5 + 0.5, clamp( hb / wb / 24.0, 0.0, 1.0 ) );
        }` });
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.quad = new THREE.Mesh(tri, this.matV); this.quad.frustumCulled = false;
    this.#decks(); this.ready = true;
  }
  #decks() { // the raised carriageways as strips
    const v = []; for (const e of this.ctx.data.roads?.edges || []) { if (!e.elev && !e.bridge) continue; const p = e.pts, h = e.w / 2 + 0.6; for (let k = 0; k + 5 < p.length; k += 3) { if (p[k + 1] < 2.6 && p[k + 4] < 2.6) continue; const dx = p[k + 3] - p[k], dz = p[k + 5] - p[k + 2], l = Math.hypot(dx, dz) || 1, nx = -dz / l * h, nz = dx / l * h, a = [p[k] + nx, p[k + 1], p[k + 2] + nz], b = [p[k] - nx, p[k + 1], p[k + 2] - nz], c = [p[k + 3] + nx, p[k + 4], p[k + 5] + nz], d = [p[k + 3] - nx, p[k + 4], p[k + 5] - nz]; v.push(...a, ...b, ...c, ...b, ...d, ...c); } }
    if (!v.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); this.deck = new THREE.Mesh(g, this.matH); this.deck.frustumCulled = false; this.deck.matrixAutoUpdate = false;
  }
  /** Recentre when the camera has moved far enough. At most one square per frame. -> true when something was drawn */
  update(cam) {
    if (!this.ready) return false; const far = c => Math.max(Math.abs(cam.x - c.x), Math.abs(cam.z - c.z));
    const c = far(this.near) > 22 ? this.near : far(this.far) > 90 ? this.far : null; if (!c) return false; this.#draw(c, cam); if (this.far.version === 0) this.#draw(this.far, cam);
    return true;
  }
  invalidate() { this.near.x = this.far.x = 1e9; }
  #draw(c, cam) {
    const { renderer } = this.ctx, isFar = c === this.far, m = 2 * c.half / N, X = isFar ? N : 0; c.x = Math.round(cam.x / m) * m; c.z = Math.round(cam.z / m) * m; c.version++;
    const g = this.geo; g.clearGroups(); let last = null;
    for (let tx = Math.floor((c.x - c.half - 30) / TILE); tx <= Math.floor((c.x + c.half + 30) / TILE); tx++) for (let tz = Math.floor((c.z - c.half - 30) / TILE); tz <= Math.floor((c.z + c.half + 30) / TILE); tz++) { const r = this.ranges.get(tx + ',' + tz); if (!r) continue; if (last && last.start + last.count === r[0]) last.count += r[1]; else { g.addGroup(r[0], r[1], 0); last = g.groups.at(-1); } }
    const old = renderer.getRenderTarget(), auto = renderer.autoClear, col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.autoClear = false;
    this.matH.uniforms.uRect.value.set(c.x, c.z, 1 / c.half, 0); this.matV.uniforms.uX.value = isFar ? 1 : 0; this.matV.uniforms.uM.value = m;
    const above = [this.deck]; for (const R of this.roofs.values()) if (R.x1 > c.x - c.half && R.x0 < c.x + c.half && R.z1 > c.z - c.half && R.z0 < c.z + c.half) above.push(R.mesh ?? this.#roof(R));
    for (const [Y, L] of [[0, g.groups.length ? [this.mesh] : []], [N, above]]) {
      this.rtH.viewport.set(X, Y, N, N); this.rtH.scissor.set(X, Y, N, N); renderer.setRenderTarget(this.rtH); renderer.clear(true, false, false); for (const o of L) if (o) renderer.render(o, this.cam);
      this.rtV.viewport.set(X, Y, N, N); this.rtV.scissor.set(X, Y, N, N); this.matV.uniforms.uY.value = Y ? 1 : 0; renderer.setRenderTarget(this.rtV); renderer.render(this.quad, this.cam);
    }
    renderer.setRenderTarget(old); renderer.setClearColor(col, al); renderer.autoClear = auto;
    const u = isFar ? this.uniforms.uCityFarC.value : this.uniforms.uCityNearC.value; u.set(c.x, c.z, 0.5 / c.half, isFar && this.deck ? 2 : 1);
  }
}
