// One material for everything the shops module draws, so a tile of 200 shops is a single draw call.
// The interiors are "interior mapping": the ray goes on behind the wall into a box as wide and as deep as the real shop, no geometry needed.
import * as THREE from 'three';
import { HOURS } from './shops-hours.js';
const VERT_PARS = /* glsl */`
attribute vec4 tint; attribute vec4 aux; attribute vec4 room;
uniform sampler2D uSlots;
varying vec4 vSUv; varying vec4 vSCol; varying vec3 vSRay; varying vec4 vAux; varying vec4 vRoom; varying vec3 vSlot;
` + HOURS;
// goods of a shop are taken in when its shutter starts to come down: all corners on one point
const GONE = 'if ( room.z > 254.5 && ( aux.x < 0.5 || aux.x > 2.5 && aux.x < 8.5 ) && shShut( room.x, room.w ) > 0.0 ) gl_Position = vec4( 0.0, 0.0, 0.0, 1.0 );';
const VERT = /* glsl */`
{ vec4 shW = vec4( transformed, 1.0 ); vec3 shN = objectNormal;
  #ifdef USE_BATCHING
    shW = batchingMatrix * shW; shN = mat3( batchingMatrix ) * shN;
  #endif
  shW = modelMatrix * shW; shN = normalize( mat3( modelMatrix ) * shN ); vec3 ray = shW.xyz - cameraPosition; vec3 shR = vec3( shN.z, 0.0, - shN.x ); shR /= max( length( shR ), 1e-3 );
  vSRay = vec3( dot( ray, shR ), ray.y, - dot( ray, shN ) ); vSUv = vec4( uv, shW.y, shN.y ); vAux = aux; vRoom = room; vec3 c = tint.rgb; c = c * ( c * ( c * 0.305306011 + 0.682171111 ) + 0.012522878 ); vSCol = vec4( c, 0.0 ); vSlot = vec3( -1.0 );
  #ifdef USE_BATCHING_COLOR
    if ( tint.a < 0.75 ) vSCol.rgb *= getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb;
  #endif
  if ( aux.x > 0.5 && aux.x < 1.5 ) { int id = int( room.x + room.y * 256.0 + 0.5 ); vec4 s = floor( texelFetch( uSlots, ivec2( id & 127, id >> 7 ), 0 ) * 255.0 + 0.5 ); vSlot = vec3( s.a - 1.0, s.b - 1.0, s.r + s.g * 256.0 - 1.0 ); }
  ${GONE} }
`;
const FRAG_PARS = HOURS + /* glsl */`
uniform sampler2DArray uSignA; uniform sampler2DArray uSignB; uniform sampler2DArray uSignC; uniform sampler2DArray uRooms; uniform float uPx; uniform float uLampDay; uniform vec4 uSee; // uSee: the player as the camera sees him (bike/camera.js), w = 0: nothing is dissolved
#ifndef USE_CITY
  uniform float uNight;
#endif
varying vec4 vSUv; varying vec4 vSCol; varying vec3 vSRay; varying vec4 vAux; varying vec4 vRoom; varying vec3 vSlot;
vec3 shEmis; float shRough; float shMetal; vec2 shBend;
vec3 shLin( vec3 c ) { return c * ( c * ( c * 0.305306011 + 0.682171111 ) + 0.012522878 ); }
float shH( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float shNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( shH( i ), shH( i + vec2( 1, 0 ) ), f.x ), mix( shH( i + vec2( 0, 1 ) ), shH( i + vec2( 1, 1 ) ), f.x ), f.y ); }
bool shBit( float f, float b ) { return mod( floor( f / b ), 2.0 ) > 0.5; }
float shMir( float u ) { return 1.0 - abs( fract( u * 0.5 ) * 2.0 - 1.0 ); }
// rolling shutter: slats of 7.5 cm, faded paint, dust and a little rust
vec3 shShutter( vec3 base, vec2 p, float seed ) { float w = max( fwidth( p.y ), 1e-4 ) / 0.075, a = clamp( 1.3 - w * 1.6, 0.0, 1.0 ), q = p.y / 0.075, s = sin( q * 6.2832 ); shBend = vec2( 0.0, cos( q * 6.2832 ) * 0.55 * a ); shRough = 0.62; float n = shNoise( vec2( p.x * 1.7 + seed, p.y * 0.9 ) ), r = shNoise( p * vec2( 5.0, 14.0 ) + seed );
  vec3 c = base * ( 0.86 + 0.14 * s * a ) * ( 0.8 + 0.35 * n ); c *= 1.0 - 0.45 * smoothstep( 0.93, 1.0, fract( q ) ) * a; return mix( c, vec3( 0.16, 0.075, 0.035 ), 0.5 * smoothstep( 0.72, 0.92, r ) * smoothstep( 0.5, 0.0, p.y ) ); }
vec3 shInterior( float layer, float fl, float gone, bool glass, out float dim ) {
  float W = vRoom.x * 0.1, H = vRoom.y * 0.1, D = vRoom.z * 0.1; vec3 o = vec3( vSUv.xy, 0.0 ), d = normalize( vSRay ); d.z = max( d.z, 0.03 ); d.x += abs( d.x ) < 1e-4 ? 1e-4 : 0.0; d.y += abs( d.y ) < 1e-4 ? 1e-4 : 0.0; float dist = length( vSRay ), h2 = vRoom.w / 255.0;
  float tz = D / d.z, tx = ( d.x > 0.0 ? W - o.x : - o.x ) / d.x, ty = ( d.y > 0.0 ? H - o.y : - o.y ) / d.y, t = min( tz, min( max( tx, 0.0 ), max( ty, 0.0 ) ) ); vec3 p = o + d * t, c; float foot = ( dist + t ) * uPx * 128.0; float day = 1.0 - uNight; bool warm = shBit( fl, 8.0 );
  float L = 0.5 + 0.5 * exp( - p.z * 0.22 ), e = min( min( p.x, W - p.x ), D - p.z );
  if ( t >= tz - 1e-3 || t >= tx - 1e-3 && tx <= ty ) { bool back = t >= tz - 1e-3; float u = back ? p.x * 0.25 + h2 : p.z * 0.25 + h2 + ( d.x > 0.0 ? 0.37 : 0.71 ), cs = back ? d.z : abs( d.x ); c = textureLod( uRooms, vec3( shMir( u ), clamp( 0.75 * ( 1.0 - p.y / 3.0 ), 0.004, 0.744 ), layer ), log2( max( foot / max( cs, 0.3 ), 1.0 ) ) ).rgb; c = shLin( c ); L *= back ? 1.0 : 0.82; L *= 0.55 + 0.45 * smoothstep( 0.0, 0.5, min( min( p.y, H - p.y ), e + ( back ? 0.0 : 1.0 ) ) ); }
  else if ( d.y < 0.0 ) { vec2 g = p.xz / 0.6, q = abs( fract( g ) - 0.5 ); float f = smoothstep( 0.0, 0.03, 0.5 - max( q.x, q.y ) ), v = shH( floor( g ) ); vec3 a = h2 < 0.35 ? vec3( 0.52, 0.47, 0.40 ) : h2 < 0.7 ? vec3( 0.62, 0.61, 0.58 ) : vec3( 0.30, 0.20, 0.15 ); c = a * ( 0.85 + 0.15 * v ) * mix( 1.0, 0.7 + 0.3 * f, clamp( 1.5 - foot * 0.05, 0.0, 1.0 ) ); L *= ( 0.45 + 0.55 * smoothstep( 0.0, 0.7, e ) ) * mix( 1.0, 0.68, uNight ); }
  else { float a = abs( p.x - W * 0.5 ), b = abs( fract( p.z / 1.9 ) - 0.45 ) * 1.9; float lamp = ( 1.0 - smoothstep( 0.55, 0.6, a ) ) * ( 1.0 - smoothstep( 0.035, 0.05 + foot * 0.004, b ) ); c = vec3( 0.62, 0.61, 0.58 ) * ( 0.75 + 0.25 * smoothstep( 1.4, 0.0, a ) ) + lamp * vec3( 7.0 ) * uNight + lamp * 5.0 * day; }
  if ( shBit( fl, 16.0 ) ) { float zc = min( 1.0, D * 0.35 ), tc = zc / d.z; vec3 q = o + d * tc; if ( tc < t && q.y < 0.985 && q.y > 0.0 && q.x > 0.05 && q.x < W - 0.75 ) { vec4 s = textureLod( uRooms, vec3( shMir( q.x * 0.25 + h2 * 3.0 ), 0.752 + 0.246 * ( 1.0 - q.y ), layer ), log2( max( ( dist + tc ) * uPx * 128.0, 1.0 ) ) ); if ( s.a > 0.5 ) { c = shLin( s.rgb ); L = 0.95 * ( 0.6 + 0.4 * smoothstep( 0.0, 0.4, q.y ) ); p = q; } } }
  vec3 lamp = warm ? vec3( 1.0, 0.80, 0.55 ) : vec3( 0.93, 1.0, 1.04 ); dim = shBit( fl, 64.0 ) ? 1.0 - 0.97 * uNight * gone : 1.0; vec3 E = dim * lamp * L * mix( 0.24, 1.55, uNight ) + vec3( 1.0, 1.02, 1.06 ) * day * 0.42 * exp( - p.z * 1.1 ); return c * E;
}
void shopSurface( inout vec4 dc ) {
  float k = floor( vAux.x + 0.5 ), l = floor( vAux.y + 0.5 ), fl = floor( vAux.z + 0.5 ), sd = floor( vAux.w + 0.5 ); vec2 uv = vSUv.xy, dx = dFdx( uv ), dy = dFdy( uv ); vec3 base = vSCol.rgb; float wy = vSUv.z; shEmis = vec3( 0.0 );
  if ( vViewPosition.z < uSee.w ) { float q = max( smoothstep( 0.55, 1.12, length( ( - vViewPosition.xy / vViewPosition.z - uSee.xy ) * vec2( 1.4, 1.0 ) ) / uSee.z ), smoothstep( 0.72, 0.88, vViewPosition.z / uSee.w ) ); if ( fl == 210.0 && k > 4.5 && k < 6.5 ) q = min( q, smoothstep( 0.24, 0.5, length( vViewPosition ) / uSee.w ) ); if ( q < 0.99 && fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ) >= q ) discard; } // well in front of him (he is taller than wide), or an awning (mark 210, shops-geom.js) right beside the camera; dress dummies stay whole
  shRough = 0.9; shMetal = 0.0; shBend = vec2( 0.0 ); float grime = 1.0;
  if ( k == 1.0 ) { // ---------------- painted board
    vec4 s; if ( vSlot.x > -0.5 ) s = textureGrad( uSignA, vec3( uv, floor( vSlot.x + 0.5 ) ), dx, dy ); else if ( vSlot.y > -0.5 ) { s = textureGrad( uSignB, vec3( uv, floor( vSlot.y + 0.5 ) ), dx, dy ); s.rgb = shLin( s.rgb ); } else if ( vSlot.z > -0.5 ) { s = textureGrad( uSignC, vec3( uv, floor( vSlot.z + 0.5 ) ), dx, dy ); s.rgb = shLin( s.rgb ); } else s = vec4( vec3( 0.42 ), 0.0 );
    float h = fract( sd * 0.381966 + 0.13 ), gone = shShut( shOpens( fl ), sd ), on = shBit( fl, 2.0 ) ? 0.0 : ( l < 2.5 && fract( h * 5.17 ) < 0.12 ? 1.0 : 1.0 - gone ) * smoothstep( h * 0.6, h * 0.6 + 0.2, uNight ), W = vRoom.x * 0.1, /* every eighth sign stays on all night */ H = vRoom.y * 0.04; grime = 0.0; dc.rgb = s.rgb * 0.88 * ( 1.0 - 0.55 * on * step( 0.5, l ) );
    if ( l < 0.5 ) { shRough = 0.5; shEmis = s.rgb * on * ( 0.12 + 1.0 * exp( - uv.y * 2.4 ) * ( 0.72 + 0.28 * cos( uv.x * W * 2.85 + 3.1416 ) ) ); }
    else if ( l < 1.5 ) { shRough = 0.32; vec2 q = min( uv, 1.0 - uv ) * vec2( W, H ); float tube = 0.86 + 0.14 * cos( ( uv.y - 0.5 ) * 12.566 ), edge = 0.55 + 0.45 * smoothstep( 0.0, 0.16, min( q.x, q.y ) ); shEmis = s.rgb * on * 1.9 * tube * edge; }
    else if ( l < 2.5 ) { shRough = 0.3; shEmis = on * ( s.rgb * smoothstep( 0.3, 0.9, s.a ) * 2.6 + mix( vec3( 1.0, 0.93, 0.82 ), s.rgb, 0.3 ) * smoothstep( 0.0, 0.3, s.a ) * ( 1.0 - smoothstep( 0.4, 0.8, s.a ) ) * 0.3 + s.rgb * 0.05 ); }
    else if ( l < 3.5 ) { shRough = 0.72; shEmis = s.rgb * on * 0.07; }
    else if ( l < 4.5 ) { shRough = 0.4; float a = shBit( fl, 2.0 ) ? 0.0 : ( 1.0 - gone ) * mix( 0.9, 4.2, uNight ); shEmis = s.rgb * s.a * a; }
    else shRough = 0.45;
  } else if ( k == 2.0 || k == 9.0 ) { // ---------------- inside of the shop
    float H = vRoom.y * 0.1, gone = shBit( fl, 2.0 ) ? 1.0 : shShut( shOpens( fl ), sd ), shut = shBit( fl, 64.0 ) ? 0.0 : gone; bool glass = k == 9.0; float yb = H * ( 1.0 - shut );
    if ( uv.y > yb - 0.001 && shut > 0.0 ) { dc.rgb = shShutter( glass ? vec3( 0.33, 0.35, 0.37 ) : base, vec2( uv.x, uv.y - yb ), sd ); grime = 0.6; }
    else { float dim; vec3 c = shInterior( l, fl, gone, glass, dim ); dc.rgb = vec3( 0.0 ); shRough = 1.0; grime = 0.0;
      if ( glass ) { float cs = clamp( vSRay.z / max( length( vSRay ), 1e-3 ), 0.0, 1.0 ), fr = 0.05 + 0.75 * pow( 1.0 - cs, 4.0 ), up = clamp( vSRay.y / max( length( vSRay ), 1e-3 ) * 2.5 + 0.35, 0.0, 1.0 ); vec3 sky = mix( mix( vec3( 0.16, 0.14, 0.12 ), vec3( 0.62, 0.72, 0.82 ), up ), vec3( 0.012, 0.014, 0.02 ), uNight ); c = c * vec3( 0.80, 0.86, 0.86 ) * ( 1.0 - fr ) + sky * fr; shRough = 0.08;
        if ( shBit( fl, 32.0 ) ) { float b = smoothstep( 0.72, 0.74, uv.y ) * ( 1.0 - smoothstep( 1.22, 1.24, uv.y ) ) * ( 0.75 + 0.25 * step( 0.03, abs( fract( uv.y / 0.12 ) - 0.5 ) ) ); c = mix( c, c * 0.35 + vec3( 0.55, 0.58, 0.6 ) * mix( 0.42, 0.5, uNight ), b * 0.8 ); } }
      shEmis = c; } }
  else if ( k == 3.0 ) { vec4 s = textureGrad( uRooms, vec3( shMir( uv.x ), uv.y, l ), dx, dy ); if ( shBit( fl, 1.0 ) && s.a < 0.5 ) discard; s.rgb = shLin( s.rgb ); dc.rgb = s.rgb * base * 0.92; shRough = 0.7; grime = 0.3; if ( shBit( fl, 2.0 ) ) { shEmis = s.rgb * ( uNight * 0.85 * step( 0.5, vRoom.w ) + 0.05 ); shRough = 0.15; } }
  else if ( k == 4.0 ) dc.rgb = shShutter( base, uv, sd );
  else if ( k == 5.0 ) { float w = max( fwidth( uv.x ), 1e-4 ) / 0.076, a = clamp( 1.3 - w * 1.6, 0.0, 1.0 ), q = uv.x / 0.076 * 6.2832, n = shNoise( uv * vec2( 1.3, 2.7 ) + sd ), r = shNoise( uv * vec2( 6.0, 3.0 ) + sd * 1.7 ); shBend = vec2( cos( q ) * 0.7 * a, 0.0 ); dc.rgb = base * ( 0.85 + 0.15 * sin( q ) * a ) * ( 0.75 + 0.4 * n ); dc.rgb = mix( dc.rgb, vec3( 0.18, 0.08, 0.04 ), 0.65 * smoothstep( 0.62, 0.85, r ) ); shRough = 0.55; shMetal = 0.25; }
  else if ( k == 6.0 ) { float n = shNoise( uv * vec2( 2.1, 3.3 ) + sd ); if ( l > 0.5 ) { float p = l * 0.01, w = fwidth( uv.x ) / p, s = smoothstep( 0.25 - w, 0.25 + w, abs( fract( uv.x / p ) - 0.5 ) ); base = mix( base, vec3( 0.72, 0.70, 0.64 ), mix( s, 0.5, clamp( w - 0.6, 0.0, 1.0 ) ) ); } else { float cr = shNoise( uv * vec2( 9.0, 7.0 ) + sd ); base *= 0.85 + 0.3 * cr; shBend = vec2( cr - 0.5, n - 0.5 ) * 0.5; } dc.rgb = base * ( 0.72 + 0.42 * n ); dc.rgb = mix( dc.rgb, vec3( 0.32, 0.27, 0.20 ), 0.25 * n ); shRough = 0.85; if ( vSUv.w < -0.2 ) shEmis = base * ( fl > 254.5 ? 0.30 : 0.10 ) * ( 1.0 - uNight ); } // the sun shines through; the cloths over a lane are thin
  else if ( k == 7.0 ) { float off = l > 1.5 ? 1.0 - shShut( shOpens( fl ), sd ) : 1.0; dc.rgb = vec3( 0.8 ); shEmis = ( mod( l, 2.0 ) > 0.5 ? vec3( 1.0, 0.78, 0.5 ) : vec3( 0.93, 1.0, 1.05 ) ) * mix( uLampDay, 9.0, uNight ) * off; grime = 0.0; }
  else if ( k == 8.0 ) { float z = l * 0.01; vec2 g = uv / z, f = abs( fract( g ) - 0.5 ), w = fwidth( g ); float line = max( smoothstep( 0.5 - 0.02 - w.x, 0.5 - 0.005, f.x ), smoothstep( 0.5 - 0.02 - w.y, 0.5 - 0.005, f.y ) ) * clamp( 1.4 - max( w.x, w.y ) * 3.0, 0.0, 1.0 ), v = shH( floor( g ) + sd ), m = shNoise( uv * 7.0 ) * 0.6 + shNoise( uv * 23.0 ) * 0.4; dc.rgb = base * ( 0.88 + 0.12 * v ) * ( 0.86 + 0.28 * m ) * ( 1.0 - 0.45 * line ); shRough = mix( fl / 255.0, 0.85, line ); }
  else { float n = shNoise( uv * vec2( 1.7, 1.1 ) + sd ), m = shNoise( uv * vec2( 11.0, 4.0 ) ); dc.rgb = base * ( 0.86 + 0.16 * n + 0.06 * m ); shRough = max( fl / 255.0, 0.05 ); shMetal = sd > 0.5 && sd < 1.5 ? 0.6 : 0.0; if ( sd > 0.5 && sd < 1.5 ) grime = 0.3; }
  dc.rgb *= min( 1.0, 0.72 / max( max( dc.r, max( dc.g, dc.b ) ), 1e-3 ) ); // white paint in the real world: 0.7, brighter burns out in the headlight
  if ( grime > 0.0 && wy < 1.2 ) { float n = shNoise( uv * vec2( 2.3, 5.0 ) + 7.0 ), g = grime * ( 1.0 - smoothstep( 0.0, 0.25 + 0.7 * n, wy ) ); dc.rgb = mix( dc.rgb, vec3( 0.20, 0.165, 0.125 ) * ( 0.7 + 0.5 * n ), g * 0.55 ); }
}
`;
export function shopMaterial(ctx, u) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 }); m.name = 'shops'; m.defines = { STANDARD: '', CITY_DRY: '' }; // rain does not reach the inside of a shop
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uNight: ctx.uniforms.uNight }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FRAG_PARS).replace('#include <map_fragment>', 'shopSurface( diffuseColor );').replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = shRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = shMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif ( shBend.x != 0.0 || shBend.y != 0.0 ) { vec3 wn = inverseTransformDirection( normal, viewMatrix ), wr = normalize( vec3( wn.z, 1e-4, - wn.x ) ), wu = cross( wn, wr ); normal = normalize( ( viewMatrix * vec4( wn + wr * shBend.x + wu * shBend.y, 0.0 ) ).xyz ); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += shEmis; cityOwn = step( 0.72, fract( floor( vAux.w + 0.5 ) * 0.7548777 ) );');
  };
  return ctx.mat.patch(m);
}
/** for the sun shadow: goods that have been taken in throw none */
export function shopShadow(u) {
  const m = new THREE.MeshDepthMaterial(); m.name = 'shops shadow';
  m.onBeforeCompile = s => { s.uniforms.uHour = u.uHour; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aux; attribute vec4 room;' + HOURS).replace('#include <project_vertex>', '#include <project_vertex>\n' + GONE); };
  return m;
}
