// Everything that shines by itself on a traffic signal: round LED lamps, two-digit countdown, red and green man. One material, one draw call. The quads lie on black housings.
import * as THREE from 'three';
export const LAMP = 0, TIMER = 1, STAND = 2, WALK = 3;
const GLSL = /* glsl */`
varying vec2 vQ; flat varying vec4 vLed; uniform float uTime;
float ledCap( vec2 p, vec2 a, vec2 b, float r ) { vec2 d = b - a; float t = clamp( dot( p - a, d ) / dot( d, d ), 0.0, 1.0 ); return length( p - a - d * t ) - r; }
float ledSeg( vec2 p, int n ) {		// seven segments, p: x 0..1, y 0 (bottom)..1
	const int M[10] = int[10]( 0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F ); int m = M[clamp( n, 0, 9 )]; float d = 9.0, r = 0.065;
	if ( ( m & 1 ) != 0 ) d = min( d, ledCap( p, vec2( 0.24, 0.90 ), vec2( 0.76, 0.90 ), r ) ); if ( ( m & 2 ) != 0 ) d = min( d, ledCap( p, vec2( 0.82, 0.82 ), vec2( 0.82, 0.58 ), r ) );
	if ( ( m & 4 ) != 0 ) d = min( d, ledCap( p, vec2( 0.82, 0.42 ), vec2( 0.82, 0.18 ), r ) ); if ( ( m & 8 ) != 0 ) d = min( d, ledCap( p, vec2( 0.24, 0.10 ), vec2( 0.76, 0.10 ), r ) );
	if ( ( m & 16 ) != 0 ) d = min( d, ledCap( p, vec2( 0.18, 0.42 ), vec2( 0.18, 0.18 ), r ) ); if ( ( m & 32 ) != 0 ) d = min( d, ledCap( p, vec2( 0.18, 0.82 ), vec2( 0.18, 0.58 ), r ) );
	if ( ( m & 64 ) != 0 ) d = min( d, ledCap( p, vec2( 0.24, 0.50 ), vec2( 0.76, 0.50 ), r ) ); return d;
}
float ledMan( vec2 p, float walk ) {
	float s = walk * sin( uTime * 7.0 ), d = length( p - vec2( 0.5, 0.86 ) ) - 0.075; d = min( d, ledCap( p, vec2( 0.5, 0.68 ), vec2( 0.5, 0.48 ), 0.075 ) );
	vec2 a = vec2( mix( 0.045, 0.17 * s, walk ), 0.0 ); d = min( d, ledCap( p, vec2( 0.47, 0.46 ), vec2( 0.5, 0.12 ) - a, 0.04 ) ); d = min( d, ledCap( p, vec2( 0.53, 0.46 ), vec2( 0.5, 0.12 ) + a, 0.04 ) );
	d = min( d, ledCap( p, vec2( 0.42, 0.70 ), mix( vec2( 0.38, 0.45 ), vec2( 0.46 + 0.17 * s, 0.50 ), walk ), 0.03 ) ); return min( d, ledCap( p, vec2( 0.58, 0.70 ), mix( vec2( 0.62, 0.45 ), vec2( 0.54 - 0.17 * s, 0.50 ), walk ), 0.03 ) );
}
float ledDots( vec2 p, float n ) { vec2 g = fract( p * n ) - 0.5; float w = clamp( fwidth( p.x ) * n * 1.7 - 0.25, 0.0, 1.0 ); return mix( 0.25 + 1.5 * smoothstep( 0.44, 0.22, length( g ) ), 0.85, w ); }	// single diodes from close by, an even light from further away
`;
export class Leds {
  constructor(ctx, parent, cap = 512) {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateY(Math.PI); g.userData.shared = true; const m = new THREE.MeshBasicMaterial({ color: 0xffffff }); // looks north (-z)
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, ctx.uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLed; varying vec2 vQ; flat varying vec4 vLed;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = uv; vLed = aLed;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL).replace('#include <map_fragment>', /* glsl */`
        float ledD, ledN = 11.0; vec2 ledP = vQ; if ( vLed.x < 0.5 ) ledD = ( length( vQ - 0.5 ) - 0.47 );
        else if ( vLed.x < 1.5 ) { ledN = 22.0; float v = floor( vLed.y + 0.5 ), R = step( 0.5, vQ.x ); vec2 q = vec2( fract( vQ.x * 2.0 ), vQ.y ); q = ( q - 0.5 ) * vec2( 1.25, 1.16 ) + 0.5; ledD = v < 0.0 ? 9.0 : v < 10.0 && R < 0.5 ? 9.0 : ledSeg( q, int( R > 0.5 ? mod( v, 10.0 ) : floor( v / 10.0 ) ) ); }
        else { ledN = 18.0; ledD = ledMan( vQ, step( 2.5, vLed.x ) ); }
        float ledW = max( fwidth( vQ.x ), 0.004 ), ledA = 1.0 - smoothstep( - ledW, ledW, ledD ); diffuseColor.rgb = mix( vec3( 0.012 ), vColor.rgb * ledDots( ledP, ledN ), ledA );`).replace('#include <color_fragment>', '');
    }; m.customProgramCacheKey = () => 'street-led'; ctx.mat.patch(m); this.max = cap;
    const q = this.mesh = new THREE.InstancedMesh(g, m, cap); q.name = 'signal lamps'; q.frustumCulled = false; q.matrixAutoUpdate = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); q.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.led = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.led.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aLed', this.led); parent.add(q); this.n = 0;
  }
  /** centre, compass heading the quad looks to, size -> its number */
  add(x, y, z, h, w, hgt, kind) { if (this.n >= this.max) return -1; const i = this.n++, m = this.mesh.instanceMatrix.array, o = i * 16, c = Math.cos(h), s = Math.sin(h); m[o] = c * w; m[o + 1] = 0; m[o + 2] = s * w; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = hgt; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = -s; m[o + 9] = 0; m[o + 10] = c; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1; this.led.array[i * 4] = kind; return i; }
  set(i, r, g, b, value = 0) { if (i < 0) return; const c = this.mesh.instanceColor.array; c[3 * i] = r; c[3 * i + 1] = g; c[3 * i + 2] = b; this.led.array[4 * i + 1] = value; }
  placed() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; }
  lit() { this.mesh.instanceColor.needsUpdate = true; this.led.needsUpdate = true; }
}
