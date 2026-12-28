// Vertex shader part that lets people and animals move: the angles follow the distance walked, so feet do not slide. Kinds: 10 11 legs left right, 12 13 arms, 14 trunk and head, 15 cloth over the
// legs, 16 17 legs on pedals, 18 telephone in the right hand (only there for the gestures call and phone), 19 cricket bat (only for bat), 20-23 animal legs (front left right, hind left right), 24 neck, 25 tail, 26 wings, 27 head and 28 forearm of somebody who sits or stands at his work (aPiv = y, z, x of neck or elbow, phase). aPiv = upper joint (y, z), lower joint (y, z). weights in aRig.yz
// 29 30 hand left right: aPiv = height of the shoulder, its x, elbow y z; aRig.y = how far out on the thumb, aRig.z = part (0 palm, 1..4 fingers, 5 thumb) + 6 x size (man, woman, child). Closed by hand() below
// For walkers  A = (phase, how much 0..1, idle time, gesture)  C = (turn of the head, lean, lift, 1 person | 2 four-legged)
// gesture = number + how much (0 .. 0.99): GESTURE below. Arms leave their swing and do something: talk, scold, telephone, wave ... (traffic/gestures.js chooses)
export const GESTURE = { none: 0, grapple: 40, clinch: 41, flail: 42, thigh: 43, cheer: 44, clap: 45, hold: 46, pole: 47, fist: 48, talk: 1, angry: 2, call: 3, phone: 4, wave: 5, namaste: 6, back: 7, what: 8, dance: 9, hips: 10, folded: 11, point: 12, hand: 13, umbrella: 14, cover: 15, kite: 16, bat: 17, bowl: 18, drum: 19, ready: 20, push: 21, warm: 22, ears: 23, cup: 24, eat: 25, rail: 26, pour: 27, thaila: 28,
  /** at a desk, in a kitchen, at a machine (game/room_people.js) */ write: 29, raise: 30, lap: 31, type: 32, stir: 33, sweep: 34, work: 35, wash: 36, read: 37, give: 38,
  /** quarrel, friends, bargaining */ finger: 50, armsup: 51, laugh: 52, shoulder: 53, taali: 54, count: 55, plead: 56, shove: 57, pick: 58,
  /** weapons, danger (a.gun, a.aim of an actor choose them: gestures.js armed()); from 64 on both hands are needed unless FREE() below says something else */ aimone: 70, aimtwo: 71, aimduo: 72, carry: 73, lowone: 74, reload: 75, duck: 76, hurt: 77, surrender: 78, signal: 79, swag: 80, up: 81, signall: 82, hurtl: 83 };
/** where the cup is: 0 before the chest .. 1 at the mouth; t = the time the movement gets. The same lines as in the shader. HOLD: middle of the right hand of somebody 1.72 m high, seen from between his feet: x right, y up, z back; for the leaf bowl in the left hand x is negative */
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const SIP = t => { const s = t / 9.3 - Math.floor(t / 9.3); return ss(0.02, 0.10, s) * (1 - ss(0.20, 0.29, s)); }, HOLD = [[0.075, 1.17, -0.315], [0.035, 1.455, -0.165]];
/** Somebody sits down: limbs value (instance C.w) and how much lower his hip is, for a seat of height h and a person of size k (1 = 1.72 m). s = 0 stands .. 1 sits */
export const SIT = (s, h = 0.45, k = 1) => { const T = 0.425 * k, low = Math.min(T * 1.02, Math.max(0, 0.905 * k - h - 0.085 * k)) * s, a = Math.acos(Math.max(-0.02, 1 - low / T)); return [1 + Math.min(0.995, a / 1.70), -low]; };
/** angle of the bowling arm (straight down = 0, over the head) for the strength u of the movement `bowl`; the same line as in the shader */
export const SWING = u => -(-0.4 - 4.8 * u);
/** what a face does (instance C.w: 1 + this + how far he sits): he speaks, is angry, laughs, is frightened, tired. FACE.talk + FACE... are not added: one at a time */
export const FACE = { calm: 0, talk: 1, angry: 2, laugh: 3, scared: 4, tired: 5 };
/** where the hand holds the weapon in the three ways of aiming (level, in the frame of the barrel): right, up, forward. For the muzzle, traffic/held.js */
export const GRIPS = { 70: [0.032, 1.480, 0.625], 71: [0.085, 1.405, 0.300], 72: [0.012, 1.475, 0.500] };
export const LIMBS = /* glsl */`
// Weapons (kind 31 = a thing in the right hand, its own coordinates: hand at 0, muzzle to - z, y up; traffic/held.js draws it) and fights: E = (angle up or down, twist of the trunk, crouches 0..1, how far he has fallen 0..0.98 + 1 when on his face + 2 x (1 one-handed, 2 two-handed weapon)).
// The angles of the arms were worked out backwards from where both hands have to be on the weapon; the hands themselves are then turned so that the barrel points exactly where he aims, however the arm lies.
mat3 yp( float y, float p ) { float a = sin( y ), b = cos( y ), c = sin( p ), d = cos( p ); return mat3( b, 0.0, a, - a * c, d, b * c, - a * d, - c, b * d ); } /* yaw to the right, then up: columns = right, up, back */
mat3 upright( mat3 M ) { vec3 u = normalize( M[ 1 ] ), p = normalize( M[ 2 ] - u * dot( M[ 2 ], u ) ), n = M[ 0 ] - u * dot( M[ 0 ], u ) - p * dot( M[ 0 ], p ); return mat3( normalize( n ), u, p ); }
/** the trunk stands sideways to the barrel by this */
float blade( int g ) { return g == 70 ? - 0.55 : g == 71 ? 0.60 : g == 72 ? 0.05 : 0.0; }
bool aims( int g ) { return g >= 70 && g <= 72; }
/** the weapon in the frame of the trunk; up = how far he aims up */
mat3 gunOf( int g, float up ) { if ( aims( g ) ) { mat3 M = yp( - blade( g ), up ); for ( int i = 0; i < 3; i ++ ) { vec3 v = M[ i ]; turn( v.yz, - up ); M[ i ] = v; } return M; } return g == 73 ? yp( - 0.90, - 0.45 ) : g == 74 ? yp( - 0.02, - 0.62 ) : g == 75 ? yp( - 0.35, 0.30 ) : g == 80 ? yp( 0.15, 1.0 ) : yp( 0.15, 1.40 ); }
bool guns( int g ) { return g >= 70 && g <= 75 || g == 80 || g == 81; }
/** one hand of such a movement in the frame of the trunk: columns = to the thumb, along the fingers, out of the palm. false: the hand simply goes on where the forearm ends */
bool handOf( int g, bool r, float up, float t, out mat3 H ) {
	H = mat3( 1.0 ); if ( g == 78 ) { float s = r ? 1.0 : - 1.0; H = upright( mat3( 0.0, 1.0, 0.0, - 0.88 * s, 0.35, 0.25, 0.0, 0.0, - 1.0 ) ); H[ 0 ] = cross( H[ 1 ], H[ 2 ] ) * s; return true; }
	if ( ( g == 77 || g == 83 && ! r ) ) { float s = r ? 1.0 : - 1.0; H = upright( mat3( 0.0, 1.0, 0.0, - 0.9 * s, 0.05, - 0.25, 0.0, 0.0, 1.0 ) ); H[ 0 ] = cross( H[ 1 ], H[ 2 ] ) * s; return true; }
	if ( ! guns( g ) || ! r && ( g == 70 || g == 74 || g >= 80 ) ) return false; vec2 o = r ? ( g == 70 ? vec2( - 0.10, 0.12 ) : g == 72 ? vec2( - 0.35, 0.30 ) : g == 71 ? vec2( - 0.25, 0.40 ) : g == 73 ? vec2( 0.0, 0.40 ) : g == 74 ? vec2( 0.0, 0.20 ) : g == 80 ? vec2( 0.0, - 0.60 ) : g == 81 ? vec2( 0.0, - 0.20 ) : vec2( 0.0 ) ) : g == 72 ? vec2( 0.30, 0.30 ) : g == 71 ? vec2( 0.60, 0.10 ) : vec2( 1.0, 0.10 );
	mat3 M = gunOf( g, up ), Q = M * yp( o.x, o.y ); if ( r ) { H = mat3( Q[ 1 ], - Q[ 2 ], - Q[ 0 ] ); return true; } if ( g == 72 ) { H = mat3( Q[ 1 ], - Q[ 2 ], Q[ 0 ] ); return true; }
	vec3 u = - Q[ 2 ], p = normalize( M[ 1 ] - u * dot( M[ 1 ], u ) ); H = mat3( cross( p, u ), u, p ); return true;
}
/** while he loads: 0 = the left hand is at the weapon .. 1 = at the belt */
float loads( float t ) { float s = fract( t / 1.25 ); return smoothstep( 0.18, 0.42, s ) * ( 1.0 - smoothstep( 0.62, 0.88, s ) ); }
/** the arm swings freely while he walks although the other one is busy */
bool swings( int g, bool r ) { return r ? g == 28 || g == 82 : ( g >= 3 && g <= 5 || g >= 12 && g < 64 && g != 21 && g != 23 && g != 28 && ( g < 40 || g > 46 ) || g == 70 || g == 74 || g == 79 || g == 80 || g == 81 ); }
/** what the fingers do in a movement: x = the first finger, y = the other three (0 straight .. 1 closed), z = thumb (0 beside the palm .. 1 across), w = how far they are spread. x < 0: nothing special, the hand hangs */
vec4 fingers( int g, bool r, float t ) {
	const vec4 LOOSE = vec4( - 1.0 ), FIST = vec4( 0.98, 1.0, 1.0, 0.0 ), FLAT = vec4( 0.03, 0.05, 0.12, 0.0 ), POINT = vec4( 0.0, 0.96, 0.92, 0.0 ), GRIP = vec4( 0.80, 0.86, 0.80, 0.0 ), OPEN = vec4( 0.07, 0.14, 0.0, 0.6 ); 
	if ( g >= 64 ) { if ( g == 76 || g == 79 || g == 82 ) return g != 76 && r != ( g == 79 ) ? LOOSE : FLAT; if ( g == 77 || g == 78 || g == 83 ) return g == 83 && r ? LOOSE : vec4( 0.30, 0.36, 0.20, 0.1 ); if ( r ) return vec4( 0.40, 0.92, 0.80, 0.0 ); return g == 72 ? vec4( 0.76, 0.82, 0.50, 0.0 ) : g == 71 || g == 73 || g == 75 ? vec4( 0.56, 0.62, 0.30, 0.0 ) : LOOSE; }
	if ( g == 1 ) { float s = 0.5 + 0.5 * sin( t * 2.1 + ( r ? 0.0 : 2.0 ) ); return vec4( 0.10 + 0.22 * s, 0.18 + 0.34 * s, 0.10 + 0.30 * s, 0.35 * ( 1.0 - s ) ); } // talks: opens and closes
	if ( g == 2 ) return r ? mix( POINT, vec4( 0.12, 0.2, 0.1, 0.5 ), smoothstep( 0.2, 0.6, sin( t * 0.9 ) ) ) : vec4( 0.35, 0.45, 0.3, 0.2 );
	if ( g == 12 || g == 50 ) return r ? POINT : g == 50 ? vec4( 0.35, 0.45, 0.4, 0.0 ) : LOOSE;
	if ( g == 3 ) return r ? vec4( 0.46, 0.50, 0.42, 0.0 ) : LOOSE; // round the telephone
	if ( g == 4 ) return r ? vec4( 0.10, 0.15, 0.62, 0.0 ) : LOOSE; // it lies in the palm, the fingers behind it, the thumb over the glass
	if ( g == 5 || g == 30 ) return r ? vec4( 0.03, 0.06, 0.0, 0.55 ) : g == 30 ? vec4( 0.3, 0.4, 0.3, 0.0 ) : LOOSE;
	if ( g == 6 || g == 45 || g == 54 || g == 56 ) return g == 54 && ! r ? LOOSE : FLAT;
	if ( g == 8 || g == 51 || g == 13 || g == 44 ) return g == 13 && ! r ? LOOSE : OPEN;
	if ( g == 9 ) return vec4( 0.05, 0.75, 0.45, 0.0 ); // bhangra: the first finger up
	if ( g == 48 ) return r ? FIST : LOOSE;
	if ( g == 14 || g == 38 ) return r ? vec4( 0.62, 0.68, 0.60, 0.0 ) : LOOSE;
	if ( g == 16 || g == 17 || g == 19 || g == 21 || g == 34 || g == 47 || g == 27 || g == 33 ) return g == 47 && ! r ? LOOSE : g == 33 && ! r ? vec4( 0.4, 0.45, 0.35, 0.0 ) : GRIP;
	if ( g == 28 ) return r ? LOOSE : vec4( 0.92, 0.94, 0.6, 0.0 ); // the handles of a bag
	if ( g == 18 || g == 58 || g == 40 ) return vec4( 0.35, 0.40, 0.35, 0.3 );
	if ( g == 24 || g == 25 ) return r ? vec4( 0.52, 0.60, 0.62, 0.0 ) : g == 25 ? vec4( 0.30, 0.34, 0.10, 0.0 ) : LOOSE; // cup, bowl
	if ( g == 29 ) return r ? vec4( 0.50, 0.70, 0.86, 0.0 ) : FLAT; // holds a pen
	if ( g == 32 ) return vec4( 0.34 + 0.10 * sin( t * 11.0 ), 0.36 + 0.10 * sin( t * 14.0 + 1.0 ), 0.2, 0.2 );
	if ( g == 37 ) return vec4( 0.30, 0.42, 0.50, 0.0 );
	if ( g == 55 ) return r ? vec4( 0.40 + 0.08 * sin( t * 6.0 ), 0.62, 0.75 + 0.2 * sin( t * 6.0 ), 0.0 ) : vec4( 0.42, 0.48, 0.45, 0.0 ); // the thumb pushes the notes
	if ( g == 57 || g == 15 || g == 43 || g == 23 || g == 26 || g == 11 ) return vec4( 0.12, 0.18, 0.15, 0.15 );
	if ( g == 10 || g == 7 || g == 31 || g == 41 || g == 46 || g == 53 || g == 52 || g == 35 || g == 36 || g == 22 || g == 20 ) return vec4( 0.30, 0.38, 0.30, 0.1 );
	return LOOSE;
}
/** how far the hand is turned about the forearm: 0 = thumb up when the forearm points forward, + the palm looks down, - it looks up */
float rollOf( int g, bool r ) {
	if ( g == 4 ) return r ? - 1.15 : 0.0; if ( g == 13 || g == 38 ) return r ? - 1.25 : 0.0; if ( g == 8 || g == 51 ) return - 1.0; if ( g == 1 ) return r ? - 0.45 : - 0.2;
	if ( g == 29 ) return r ? 0.85 : 1.25; if ( g == 32 || g == 31 || g == 26 || g == 22 ) return 1.2; if ( g == 12 ) return r ? 0.7 : 0.0; if ( g == 43 || g == 58 || g == 36 ) return 0.9; if ( g == 37 ) return - 0.6; return 0.0;
}
/** closes the hand. F = fingers(), rest of the numbers: joints of bake/hand.mjs and the way human.mjs hangs the hand on the arm */
/** the hand as it hangs on the arm: columns = to the thumb, along the fingers, out of the palm; wr = the wrist */
mat3 rest( bool r, vec4 piv, float k, out vec3 wr ) { float sg = r ? 1.0 : - 1.0; vec3 dn = vec3( sg * 0.016, - 0.24735 * k, - 0.060 ), u = normalize( dn ), p = vec3( - sg * ( 1.0 - 0.9 * abs( u.z ) ), - 1.2 * abs( u.z ), 0.0 ); wr = vec3( sg * ( piv.y + 0.040 ), piv.z, piv.w ) + 0.87 * dn; p = normalize( p - u * dot( p, u ) ); vec3 n = cross( p, u ); if ( dot( n, vec3( - sg * abs( u.z ), 0.0, - 1.01 + abs( u.z ) ) ) < 0.0 ) n = - n; return mat3( n, u, p ); }
/** the same turned by roll about the forearm */
mat3 rolled( mat3 D, float a ) { float s = sin( a ), c = cos( a ); return mat3( D[ 0 ] * c + D[ 2 ] * s, D[ 1 ], D[ 2 ] * c - D[ 0 ] * s ); }
/** W = where the hand is to point (columns as above) when own is true; otherwise roll */
void hand( inout vec3 P, inout vec3 N, bool r, vec4 piv, float out1, int part, vec4 F, float roll, bool own, mat3 W ) {
	float k = ( piv.x - piv.z ) / 0.280725; int size = part / 6, id = part - size * 6;
	float c = 0.95 * k * ( size == 0 ? 1.0 : size == 1 ? 0.88 : 0.86 ); vec3 wr; mat3 D = rest( r, piv, k, wr ); vec3 n = D[ 0 ], u = D[ 1 ], p = D[ 2 ];
	vec3 d = P - wr, q = vec3( dot( d, n ), dot( d, u ), dot( d, p ) ) / c, m = vec3( dot( N, n ), dot( N, u ), dot( N, p ) );
	if ( id == 5 ) { float a = 0.75 * F.z * smoothstep( 0.55, 0.78, out1 ), b = 1.15 * F.z * smoothstep( 0.0, 0.42, out1 ); vec2 e = vec2( 0.0830, 0.0150 ); q.yz -= e; turn( q.yz, a ); q.yz += e; turn( m.yz, a ); e = vec2( 0.0190, 0.0050 ); q.xz -= e; turn( q.xz, b ); q.xz += e; turn( m.xz, b ); }
	else if ( id > 0 ) { float x = id == 1 ? 0.0282 : id == 2 ? 0.0090 : id == 3 ? - 0.0094 : - 0.0268, l0 = id == 1 ? 0.090 : id == 2 ? 0.094 : id == 3 ? 0.090 : 0.082, l1 = l0 + ( id == 1 ? 0.042 : id == 2 ? 0.046 : id == 3 ? 0.042 : 0.033 ), l2 = l1 + ( id == 1 ? 0.025 : id == 2 ? 0.029 : id == 3 ? 0.027 : 0.020 ), v = id == 1 ? F.x : F.y * ( 0.90 + 0.06 * float( id ) ), l = q.y;
		float w0 = smoothstep( l0 - 0.009, l0 + 0.007, l ), w1 = smoothstep( l1 - 0.006, l1 + 0.006, l ), w2 = smoothstep( l2 - 0.005, l2 + 0.005, l ), a;
		a = 0.95 * v * w2; q.y -= l2; turn( q.yz, a ); q.y += l2; turn( m.yz, a ); a = 1.72 * v * w1; q.y -= l1; turn( q.yz, a ); q.y += l1; turn( m.yz, a ); a = 1.42 * v * w0; q.y -= l0; turn( q.yz, a ); q.y += l0; turn( m.yz, a );
		a = - w0 * F.w * ( id == 1 ? 0.16 : id == 2 ? 0.04 : id == 3 ? - 0.09 : - 0.22 ); q.y -= l0; q.x -= x; turn( q.xy, a ); q.x += x; q.y += l0; turn( m.xy, a ); }
	float e = smoothstep( - 0.050, 0.004, q.y ); if ( own ) { mat3 M = upright( D * ( 1.0 - e ) + W * e ); P = wr + M * q * c; N = M * m; return; }
	{ float a = roll * e; turn( q.xz, a ); turn( m.xz, a ); }
	P = wr + ( n * q.x + u * q.y + p * q.z ) * c; N = n * m.x + u * m.y + p * m.z;
}
/** how far the mouth is open: 0..1. t = the time of this person */
float mouthOf( float mood, float t ) { float s = max( 0.0, sin( t * 13.0 ) * 0.6 + sin( t * 7.3 + 1.0 ) * 0.5 ) * smoothstep( - 0.7, 0.1, sin( t * 2.1 ) ); return mood < 0.5 ? 0.0 : mood < 1.5 ? 0.75 * s : mood < 2.5 ? 0.35 + 0.65 * s : mood < 3.5 ? 0.45 + 0.25 * s : mood < 4.5 ? 0.55 : 0.0; }
/** nobody is built like anybody else: girth, shoulders, belly, thick or thin limbs, and the head: narrow or round, jaw, chin, nose. From the seed s, in the pose of the model */
void figure( inout vec3 P, int k, float w2, float s ) {
	float f1 = fract( s * 41.17 ), fat = f1 * f1, y = P.y;
	if ( k == 14 && w2 > 0.5 ) {
		float h = y - 1.565, f = - P.z - 0.012, up = smoothstep( - 0.15, - 0.04, h ), f2 = fract( s * 87.31 ) - 0.5, f3 = fract( s * 59.93 ) - 0.5, f4 = fract( s * 133.71 ) - 0.5, f5 = fract( s * 201.37 ) - 0.5, front = smoothstep( 0.02, 0.07, f );
		float jaw = exp( - ( h + 0.062 ) * ( h + 0.062 ) * 520.0 ), nose = exp( - P.x * P.x * 3600.0 - ( h + 0.012 ) * ( h + 0.012 ) * 1700.0 ) * smoothstep( 0.066, 0.092, f ), chin = exp( - P.x * P.x * 900.0 - ( h + 0.092 ) * ( h + 0.092 ) * 1800.0 ) * front;
		P.x *= 1.0 + up * ( 0.13 * f2 + 0.05 * ( fat - 0.3 ) ) + jaw * ( 0.16 * f3 + 0.12 * ( fat - 0.25 ) ); P.y += up * h * 0.13 * f4 + 0.016 * f3 * up; P.z -= nose * ( 0.0135 * f5 + 0.002 ) + chin * 0.016 * f4 + front * up * 0.008 * f2; P.x *= 1.0 + nose * 0.45 * f3;
	} else if ( k == 12 || k == 13 || k == 18 || k == 19 ) { float sg = P.x > 0.0 ? 1.0 : - 1.0, t = 1.0 + 0.24 * ( f1 - 0.40 ) * smoothstep( 0.78, 0.95, y ); vec2 c = vec2( sg * 0.195, 0.0 ); P.xz = c + ( P.xz - c ) * t; P.x += sg * ( 0.020 * ( f1 - 0.35 ) + 0.012 * fat ); }
	else { float g = exp( - ( y - 1.05 ) * ( y - 1.05 ) * 34.0 ), leg = k <= 11 ? smoothstep( 0.95, 0.72, y ) : 0.0, t = 1.0 + 0.16 * ( f1 - 0.42 ) * smoothstep( 1.47, 1.36, y ); if ( k == 15 || k == 14 ) t = mix( t, max( t, 1.0 ) + ( k == 14 ? 0.030 : 0.022 ), smoothstep( 1.0, 0.80, y ) ); /* cloth over the legs is never narrower than they are */ vec2 c = vec2( P.x > 0.0 ? 0.09 : - 0.09, 0.0 ) * leg; float bz = P.z < 0.0 ? 0.50 : 0.14; vec2 q = vec2( t + 0.13 * fat * g, t + bz * fat * g ); q = mix( q, vec2( 1.0 + 0.15 * ( f1 - 0.45 ) * smoothstep( 0.10, 0.30, y ) ), leg ); P.xz = c + ( P.xz - c ) * q; }
}
void bend( inout vec3 P, inout vec3 N, vec2 piv, float a ) { P.yz -= piv; turn( P.yz, a ); P.yz += piv; turn( N.yz, a ); }
/** angles of one arm for a gesture: x = upper arm forward, y = elbow, z = arm out to the side, w = forearm turned inwards. r = right arm, t = time */
vec4 gesture( int g, bool r, float t, float u ) {
	if ( g >= 64 ) { // weapons and danger
		if ( g == 71 ) return r ? vec4( 1.129, 1.262, - 0.312, 0.829 ) : vec4( 1.427, 0.160, 0.223, 0.877 ); if ( g == 70 ) return r ? vec4( 1.754, 0.019, 0.247, - 0.200 ) : vec4( - 0.16, 0.42, 0.14, 0.2 ); if ( g == 72 ) return r ? vec4( 1.679, 0.200, - 0.215, 0.904 ) : vec4( 1.558, 0.297, - 0.191, 0.437 );
		if ( g == 73 ) return r ? vec4( 0.346, 1.522, 0.594, 1.005 ) : vec4( 0.436, 0.308, - 0.424, - 0.162 ); if ( g == 74 ) return r ? vec4( 0.348, 0.661, 0.143, 0.261 ) : vec4( 0.02, 0.28, 0.08, 0.2 ); if ( g == 75 ) return r ? vec4( 0.158, 1.507, 0.033, 0.406 ) : mix( vec4( 0.774, 0.098, - 0.388, 0.593 ), vec4( - 0.327, 1.326, 0.340, 0.560 ), loads( t ) );
		if ( g == 76 ) return vec4( 0.95, 2.36, 0.52, 0.62 ); if ( g == 77 ) return r ? vec4( 0.417, 1.289, 0.107, 1.317 ) : vec4( 0.333, 0.986, 0.063, 1.365 ); if ( g == 78 ) return vec4( 0.584, 2.081, 2.405, - 1.494 ); if ( g == 83 ) return r ? vec4( 0.05, 0.35, 0.14, 0.1 ) : vec4( 0.333, 0.986, 0.063, 1.365 );
		if ( g == 79 || g == 82 ) { if ( r != ( g == 79 ) ) return vec4( 0.05, 0.35, 0.06, 0.2 ); float s = smoothstep( - 0.6, 0.8, sin( t * 5.4 ) ); return vec4( mix( 2.45, 1.38, s ), mix( 0.95, 0.10, s ), 0.18, 0.0 ); }
		if ( g == 80 ) return r ? vec4( - 0.093, 1.475, 0.062, - 0.179 ) : vec4( 0.02, 0.22, 0.10, 0.1 ); return r ? vec4( 0.458, 1.942, 0.202, - 0.198 ) : vec4( 0.05, 0.30, 0.06, 0.2 );
	}
	if ( g == 16 ) { float k = r ? 1.0 : - 1.0; return vec4( 1.25 + 0.22 * k * sin( t * 3.1 ), 1.05 + 0.35 * k * sin( t * 3.1 + 0.6 ), 0.05, 0.30 ); } // the string of a kite, hand over hand
	if ( g == 17 ) { float s = u * u * ( 3.0 - 2.0 * u ), f = 0.25 * sin( s * PI ); return r ? vec4( 0.62 + f, 0.35, mix( 0.95, - 1.35, s ), 0.25 ) : vec4( 0.66 + f, 0.62, mix( - 1.10, 1.15, s ), 0.55 ); } // both hands on the bat, from behind to the front; u = how far
	if ( g == 18 ) return r ? vec4( - 0.4 - 4.8 * u, 0.12, 0.08, 0.0 ) : vec4( mix( 1.9, - 0.5, u ), 0.5, 0.10, 0.1 ); // over the head
	if ( g == 19 ) return vec4( 0.34 + 0.05 * sin( t * 6.5 ), 1.02 + 0.30 * sin( t * 13.0 + ( r ? 0.0 : 2.2 ) ), 0.30, 0.10 ); // two sticks on a drum
	if ( g == 20 ) return vec4( 0.62, 0.75, 0.10, 0.30 ); // ready to catch
	if ( g == 21 ) return vec4( 0.60, 0.72, 0.10, 0.12 ); // both hands on the bar of a cart
	if ( g == 22 ) return vec4( 0.66 + 0.05 * sin( t * 1.3 + ( r ? 0.0 : 1.0 ) ), 0.62 + 0.10 * sin( t * 2.3 + ( r ? 0.0 : 0.6 ) ), 0.06, 0.18 ); // hands to the fire
	if ( g == 23 ) return vec4( 0.80, 2.42 + 0.03 * sin( t * 9.0 ), 0.60, 0.64 ); // both hands over the ears
	// 40..46 wrestling and those who watch it (city/dangal.js), 47, 48 a procession (city/rally.js)
	if ( g == 40 ) return vec4( 1.02 + 0.16 * sin( t * 2.6 + ( r ? 0.0 : 1.9 ) ), 0.85 + 0.22 * sin( t * 3.3 + ( r ? 0.0 : 2.4 ) ), 0.24, 0.12 ); // hands in front, looking for a hold
	if ( g == 41 ) return r ? vec4( 1.62, 0.55 + 0.10 * sin( t * 5.0 ), 0.10, 0.62 ) : vec4( 1.18, 0.95 + 0.12 * sin( t * 5.0 + 1.0 ), 0.16, 0.55 ); // one hand on the neck of the other, one under his arm
	if ( g == 42 ) return vec4( 1.7 + 0.9 * sin( t * 13.0 + ( r ? 0.0 : 2.1 ) ), 0.55 + 0.45 * sin( t * 11.0 + ( r ? 0.6 : 3.0 ) ), 0.75, 0.0 ); // in the air
	if ( g == 43 ) { float s = 0.5 + 0.5 * sin( t * 7.5 + ( r ? 0.0 : PI ) ); return vec4( mix( 0.12, 1.25, s ), mix( 0.35, 1.15, s ), 0.10, 0.10 ); } // slaps his thighs
	if ( g == 44 ) return vec4( 2.75 + 0.18 * sin( t * 9.0 + ( r ? 0.0 : 1.3 ) ), 0.35 + 0.30 * sin( t * 9.0 + ( r ? 0.4 : 1.7 ) ), 0.30, 0.0 ); // both arms up
	if ( g == 45 ) return vec4( 0.78, 1.18, 0.10, 0.42 + 0.26 * sin( t * 19.0 ) ); // claps
	if ( g == 46 ) return vec4( 1.05, 0.80, 0.12, 0.80 ); // arms round somebody
	if ( g == 47 ) return r ? vec4( 0.35, 1.95, 0.04, 0.25 ) : vec4( 0.05, 0.30, 0.04, 0.2 ); // a flag pole (jhanda in bake/mela.mjs)
	if ( g == 48 ) { float s = 0.5 + 0.5 * sin( t * 6.8 ); return r ? vec4( mix( 1.7, 2.75, s ), mix( 1.55, 0.25, s ), 0.16, 0.0 ) : vec4( 0.05, 0.35, 0.05, 0.2 ); } // a fist to the slogan
	if ( g == 26 ) return r ? vec4( 0.62, 1.02, 0.12, 0.72 + 0.03 * sin( t * 0.9 ) ) : vec4( 0.58, 1.06, 0.14, 0.80 ); // both forearms on a railing, one over the other (city/chhajja.js)
	if ( g == 27 ) { float s = u * u * ( 3.0 - 2.0 * u ); return vec4( mix( 0.42, 1.55, s ), mix( 1.00, 0.22, s ), 0.06, 0.10 ); } // empties a bucket, u = how far
	if ( g == 28 ) return r ? vec4( 0.05, 0.30, 0.05, 0.2 ) : vec4( 0.03 + 0.03 * sin( t * 1.9 ), 0.05, 0.10, 0.0 ); // a bag in the left hand, the arm hangs still: thaila and panni in bake/props.mjs
	if ( g == 29 ) return r ? vec4( 0.60 + 0.02 * sin( t * 1.1 ), 1.02 + 0.03 * sin( t * 7.3 ), 0.04, 0.50 + 0.07 * sin( t * 5.1 ) + 0.10 * sin( t * 0.8 ) ) : vec4( 0.55, 1.05, 0.10, 0.72 ); // writes
	if ( g == 30 ) return r ? vec4( 2.85 + 0.05 * sin( t * 3.0 ), 0.18, 0.06, 0.0 ) : vec4( 0.50, 0.95, 0.08, 0.60 ); // puts up a hand
	if ( g == 31 ) return vec4( 0.36, 0.82, 0.04, 0.42 ); // hands in the lap
	if ( g == 32 ) return vec4( 0.55, 1.06 + 0.05 * sin( t * 11.0 + ( r ? 0.0 : 2.3 ) ) * step( 0.0, sin( t * 0.9 ) ), 0.05, 0.28 + 0.05 * sin( t * 3.7 + ( r ? 0.0 : 1.0 ) ) ); // types
	if ( g == 33 ) return r ? vec4( 0.72 + 0.09 * sin( t * 3.6 ), 0.82 + 0.12 * cos( t * 3.6 ), 0.08, 0.28 + 0.22 * cos( t * 3.6 ) ) : vec4( 0.55, 0.80, 0.14, 0.10 ); // stirs
	if ( g == 34 ) return vec4( 0.52 + 0.12 * sin( t * 3.1 ), 0.45, r ? 0.06 : - 0.02, 0.30 + 0.30 * sin( t * 3.1 ) * ( r ? 1.0 : - 1.0 ) ); // a broom from side to side
	if ( g == 35 ) return vec4( 0.78 + 0.20 * sin( t * 2.7 + ( r ? 0.0 : 2.6 ) ), 0.85 + 0.28 * sin( t * 2.7 + ( r ? 0.7 : 3.3 ) ), 0.10, 0.18 ); // both hands at a machine
	if ( g == 36 ) return vec4( 0.70 + 0.05 * sin( t * 6.0 ), 0.72, 0.04, 0.42 + 0.14 * sin( t * 6.0 + ( r ? 0.0 : 1.6 ) ) ); // washes, rubs
	if ( g == 37 ) return vec4( 0.52, 1.32 + 0.01 * sin( t ), 0.05, 0.46 ); // reads what he holds
	if ( g == 38 ) return r ? vec4( 1.05, 0.55, 0.04, 0.12 ) : vec4( 0.05, 0.30, 0.04, 0.2 ); // hands something over
	if ( g == 50 ) { float s = 0.5 + 0.5 * sin( t * 8.5 ), q = step( 0.0, sin( t * 1.3 ) ); s *= q; return r ? vec4( 1.12 + 0.22 * s, 0.95 - 0.45 * s, 0.02, 0.14 ) : vec4( - 0.28, 1.32, 0.58, 1.0 ); } // a finger before the other one's nose
	if ( g == 51 ) { float s = smoothstep( - 0.2, 0.7, sin( t * 2.4 ) ); return vec4( mix( 0.45, 1.05, s ), mix( 1.35, 0.75, s ), mix( 0.25, 0.75, s ), - 0.55 ); } // both arms thrown up: what have I done?
	if ( g == 52 ) return r ? vec4( 0.55 + 0.10 * sin( t * 9.0 ), 1.45, 0.06, 0.95 ) : vec4( 0.50 + 0.45 * abs( sin( t * 3.2 ) ), 0.55 + 0.4 * abs( sin( t * 3.2 ) ), 0.05, 0.10 ); // holds his belly laughing, slaps his thigh
	if ( g == 53 ) return r ? vec4( 0.55, 0.35, 1.22, 0.55 ) : vec4( 0.05, 0.35, 0.05, 0.2 ); // an arm round the shoulder of whoever stands on his right
	if ( g == 54 ) { float s = pow( 0.5 + 0.5 * sin( t * 3.1 ), 3.0 ); return r ? vec4( mix( 0.55, 1.35, s ), mix( 1.55, 0.55, s ), 0.12, 0.10 ) : vec4( 0.10, 0.45, 0.05, 0.25 ); } // gives five
	if ( g == 55 ) return r ? vec4( 0.52 + 0.03 * sin( t * 6.0 ), 1.48 + 0.10 * sin( t * 6.0 ), 0.02, 0.52 ) : vec4( 0.48, 1.42, 0.02, 0.52 ); // counts money
	if ( g == 56 ) return vec4( 0.72 + 0.05 * sin( t * 5.0 ), 1.50, 0.02, 0.58 ); // hands together, please
	if ( g == 58 ) return vec4( r ? 0.62 : 0.50, 0.16, 0.02, 0.10 ); // both hands down to something on the floor
	if ( g == 57 ) { float s = pow( 0.5 + 0.5 * sin( t * 4.2 ), 4.0 ); return vec4( 0.75 + 0.45 * s, 1.35 - 1.1 * s, 0.10, 0.10 ); } // pushes
	if ( g == 24 ) { float s = fract( t / 9.3 ); s = smoothstep( 0.02, 0.10, s ) * ( 1.0 - smoothstep( 0.20, 0.29, s ) ); return r ? mix( vec4( 0.246, 1.393, - 0.083, 0.362 ), vec4( 0.963, 1.943, - 0.183, 0.650 ), s ) : vec4( 0.05, 0.30, 0.04, 0.2 ); } // a cup of tea: SIP
	if ( g == 25 ) { float s = fract( t / 5.1 ); s = smoothstep( 0.10, 0.26, s ) * ( 1.0 - smoothstep( 0.36, 0.52, s ) ); return r ? mix( vec4( 0.578, 1.276, - 0.031, 0.695 ), vec4( 0.963, 1.943, - 0.183, 0.650 ), s ) : vec4( 0.246, 1.393, - 0.083, 0.362 ); } // golgappe: the left hand holds the bowl, the right one goes to the mouth
	if ( g == 1 ) return r ? vec4( 0.42 + 0.16 * sin( t * 2.3 ) + 0.10 * sin( t * 5.1 ), 1.25 + 0.35 * sin( t * 3.1 + 1.0 ), 0.14 + 0.08 * sin( t * 1.7 ), 0.25 + 0.35 * sin( t * 2.7 ) ) : vec4( 0.16 + 0.12 * sin( t * 1.9 + 2.0 ), 0.75 + 0.45 * sin( t * 1.3 ), 0.10, 0.35 );
	if ( g == 2 ) return r ? vec4( 1.30 + 0.30 * sin( t * 10.0 ), 1.15 + 0.45 * sin( t * 10.0 + 0.8 ), 0.12, 0.10 ) : vec4( 0.30 + 0.35 * sin( t * 6.3 ), 1.10 + 0.40 * sin( t * 6.3 + 1.0 ), 0.30, - 0.20 );
	if ( g == 3 ) return r ? vec4( 0.52, 2.42 + 0.04 * sin( t ), 0.26, 0.34 ) : vec4( 0.05, 0.30, 0.05, 0.2 );
	if ( g == 4 ) return r ? vec4( 0.34, 1.55 + 0.04 * sin( t * 3.0 ), 0.02, 0.45 ) : vec4( 0.10, 0.35, 0.04, 0.2 );
	if ( g == 5 ) return r ? vec4( 2.55, 0.45 + 0.10 * sin( t * 7.0 ), 0.30 + 0.28 * sin( t * 7.0 ), 0.0 ) : vec4( 0.0, 0.2, 0.05, 0.1 );
	if ( g == 6 ) return vec4( 0.46, 1.72, 0.02, 0.62 );
	if ( g == 7 ) return r ? vec4( - 0.30, 0.96, 0.18, 1.68 ) : vec4( - 0.30, 1.12, 0.25, 1.80 ); // one hand in the other across the small of the back (angles worked out for wrists 7 cm beside the spine, 15 cm behind it)
	if ( g == 8 ) return vec4( 0.38 + 0.10 * sin( t * 4.0 ), 1.45 + 0.12 * sin( t * 4.0 ), 0.34, - 0.65 );
	if ( g == 9 ) return vec4( 2.65 + 0.25 * sin( t * 8.4 + ( r ? 0.0 : PI ) ), 0.75 + 0.45 * sin( t * 8.4 + ( r ? 1.2 : 4.0 ) ), 0.42, 0.25 * sin( t * 4.2 ) );
	if ( g == 10 ) return vec4( - 0.30, 1.35, 0.62, 1.05 );
	if ( g == 11 ) return r ? vec4( 0.40, 1.50, 0.04, 1.25 ) : vec4( 0.52, 1.62, 0.04, 1.18 );
	if ( g == 12 ) return r ? vec4( 1.42 + 0.04 * sin( t * 2.0 ), 0.12, 0.10, 0.0 ) : vec4( 0.02, 0.25, 0.04, 0.2 );
	if ( g == 14 ) return r ? vec4( 0.35, 1.95, 0.04, 0.25 ) : vec4( 0.05, 0.30, 0.04, 0.2 ); // the umbrella itself: chhata in bake/props.mjs
	if ( g == 15 ) return r ? vec4( 2.35, 1.55, 0.20, 0.75 ) : vec4( 0.05, 0.40, 0.05, 0.3 ); // a hand over the head in the rain
	if ( g == 13 ) return r ? vec4( 0.75 + 0.05 * sin( t * 2.0 ), 0.95, 0.06, 0.15 ) : vec4( 0.05, 0.30, 0.05, 0.2 );
	return vec4( 0.0 );
}
/** the angles of one arm now: x = shoulder forward, y = elbow, z = out to the side, w = forearm inwards. gu = how much of movement gk, g0 the one before it, m walks, run, u = how far on (bat, bucket), lie: he falls and lies */
vec4 armNow( int g0, int gk, bool r, float gu, float ph, float m, float run, float t, float u, float lie, float seed ) {
	float s = sin( ph + ( r ? PI : 0.0 ) ), free = m * ( 1.0 - lie ); vec4 G = gu > 0.0 ? gesture( gk, r, t, u ) : vec4( 0.0 ), O = vec4( free * ( 0.36 + 0.34 * run ) * s + 0.02 * sin( t ) + 0.10 * run, 0.06 + free * ( 0.16 + 0.24 * max( s, 0.0 ) ) + 1.30 * run, 0.0, 0.0 ), R;
	if ( g0 > 0 ) { G = mix( gesture( g0, r, t, 1.0 ), G, gu ); gu = swings( gk, r ) || swings( g0, r ) ? ( m > 0.2 ? gu * ( 1.0 - m ) : 1.0 ) : 1.0; } else if ( swings( gk, r ) ) gu *= 1.0 - m;
	R = mix( O, G, gu ); if ( lie > 0.0 ) { float q = fract( seed * ( r ? 63.1 : 29.7 ) ), up = sin( PI * min( 1.0, lie * 1.15 ) ); R = mix( R, vec4( - 0.04 + 0.9 * up * ( 1.0 - lie ), 0.20 + 0.35 * q, 0.45 + 0.95 * q, 0.3 ), smoothstep( 0.0, 0.55, lie ) ); } return R;
}
/** one leg so that the foot stands where it shall: L = thigh, shin; d = how much lower the hip is, f = how far in front of the hip the foot is, up = the ankle is higher. x = thigh forward, y = knee */
vec2 stand( vec2 L, float d, float f, float up ) { float v = L.x + L.y - d - up, D = clamp( length( vec2( v, f ) ), 0.25, L.x + L.y - 0.002 ); return vec2( atan( f, v ) + acos( clamp( ( L.x * L.x + D * D - L.y * L.y ) / ( 2.0 * L.x * D ), - 1.0, 1.0 ) ), PI - acos( clamp( ( L.x * L.x + L.y * L.y - D * D ) / ( 2.0 * L.x * L.y ), - 1.0, 1.0 ) ) ); }
void limbs( inout vec3 P, inout vec3 N, int k, vec4 A, vec4 C, vec4 piv, vec4 E, float seed ) {
	float w1 = aRig.y, w2 = aRig.z, ph = A.x, run = k <= 19 || k >= 29 ? clamp( A.y - 1.0, 0.0, 1.0 ) : 0.0, m = run > 0.0 ? 1.0 : A.y, sit = C.w > 1.004 && C.w < 7.5 ? fract( C.w ) * 1.70 : 0.0, mood = floor( C.w ) - 1.0; // sit: how far the thighs are bent forward, SIT below. A.y from 1 to 2: from walking to running
	int g0 = int( floor( A.w / 128.0 + 1e-4 ) ); A.w = mod( A.w, 128.0 ); // the movement before this one, while the arms go over from one to the other (gestures.js flow)
	int gn = int( floor( A.w ) ), armed = int( E.w * 0.5 + 0.001 ); float gw = A.w > 0.5 ? smoothstep( 0.0, 0.95, fract( A.w ) ) : 0.0, lie = clamp( fract( E.w ) / 0.98, 0.0, 1.0 ), face = mod( floor( E.w + 0.001 ), 2.0 ), bn = floor( E.z * 0.5 + 0.001 ), low = E.z - 2.0 * bn, nodd = bn > 0.5 && armed < 1 ? E.x : 0.0; /* bn: city/chehra.js pack() */ if ( gn == 17 || gn == 18 || gn == 27 ) gw = 1.0;
	bool r = P.x > 0.0, thing = k == 31; float yr = P.y; if ( k == 29 || k == 30 ) r = k == 30; if ( k == 12 || k == 13 ) r = k == 13;
	if ( k >= 29 ) { if ( thing ) r = true; vec4 G = armNow( g0, gn, r, gw, ph, m, run, A.z, fract( A.w ) / 0.98, lie, seed ); float r1 = fract( seed * 77.7 ), g1 = gw * ( swings( gn, r ) ? 1.0 - m : 1.0 ), sg = r ? 1.0 : - 1.0, up = E.x; if ( ! ( g0 > 0 ) ) up *= 1.0; // the loose hand of somebody who walks or stands: the fingers a little bent, each more than the one before
		vec3 wr; mat3 D = rest( r, piv, ( piv.x - piv.z ) / 0.280725, wr ), Ha = D, Hb = D, H; bool oa = g0 > 0 && handOf( g0, r, up, A.z, Ha ), ob = gw > 0.0 && handOf( gn, r, up, A.z, Hb ), own = ( oa || ob ) && lie < 0.5;
		if ( own ) for ( int j = 0; j < 2; j ++ ) if ( j == 0 ? oa : ob ) for ( int i = 0; i < 3; i ++ ) { vec3 v = j == 0 ? Ha[ i ] : Hb[ i ]; turn( v.yz, - G.x ); turn( v.xy, - sg * G.z ); turn( v.xz, sg * G.w ); turn( v.yz, - G.y ); if ( j == 0 ) Ha[ i ] = v; else Hb[ i ] = v; } // back through the arm
		float ra = rollOf( g0, r ), rb = rollOf( gn, r ), roll = mix( ra, rb, g1 ) * ( m > 0.3 && ! r && gn < 64 ? 1.0 - m : 1.0 ); if ( own ) { if ( ! oa ) Ha = rolled( D, g0 > 0 ? ra : 0.0 ); if ( ! ob ) Hb = rolled( D, rb ); float q = ( g0 > 0 ? gw : g1 ) ; H = upright( Ha * ( 1.0 - q ) + Hb * q ); float back = gn == 75 && ! r ? loads( A.z ) : 0.0; if ( back > 0.0 ) H = upright( H * ( 1.0 - back ) + D * back ); if ( lie > 0.0 ) H = upright( H * ( 1.0 - 2.0 * lie ) + D * 2.0 * lie ); }
		if ( thing ) { // the weapon: held in the palm, pointed by gunOf() or simply going on with the hand
			mat3 W = own ? H : rolled( D, roll ), M = mat3( - W[ 2 ], W[ 0 ], - W[ 1 ] ); vec3 at = wr + W * vec3( 0.0, 0.075, 0.030 ) * 0.95; bool xa = g0 > 0 && guns( g0 ), xb = gw > 0.0 && guns( gn );
			if ( own && ( xa || xb ) ) { mat3 Ma = M, Mb = M; if ( xa ) Ma = gunOf( g0, up ); if ( xb ) Mb = gunOf( gn, up ); for ( int j = 0; j < 2; j ++ ) if ( j == 0 ? xa : xb ) for ( int i = 0; i < 3; i ++ ) { vec3 v = j == 0 ? Ma[ i ] : Mb[ i ]; turn( v.yz, - G.x ); turn( v.xy, - sg * G.z ); turn( v.xz, sg * G.w ); turn( v.yz, - G.y ); if ( j == 0 ) Ma[ i ] = v; else Mb[ i ] = v; } float q = g0 > 0 ? gw : g1; mat3 K = Ma * ( 1.0 - q ) + Mb * q, U = upright( mat3( K[ 1 ], K[ 2 ], K[ 0 ] ) ); K = mat3( U[ 2 ], U[ 0 ], U[ 1 ] ); if ( lie > 0.0 ) { K = K * ( 1.0 - 2.0 * lie ) + M * 2.0 * lie; U = upright( mat3( K[ 1 ], K[ 2 ], K[ 0 ] ) ); K = mat3( U[ 2 ], U[ 0 ], U[ 1 ] ); } M = K; }
			vec3 s0 = wr; figure( s0, 13, 0.0, seed ); P = at + M * P + s0 - wr; N = M * N; yr = wr.y;
		} else { vec4 L = vec4( 0.20 + 0.14 * r1, 0.30 + 0.18 * r1, 0.26, 0.0 ), a = g0 > 0 ? fingers( g0, r, A.z ) : L, b = fingers( gn, r, A.z ); if ( a.x < 0.0 ) a = L; if ( b.x < 0.0 ) b = L; if ( m > 0.3 && ! r && gn != 28 && gn < 64 ) { a = mix( a, L, m ); b = mix( b, L, m ); } if ( armed > 0 && r ) a = b = vec4( 0.40, 0.92, 0.80, 0.0 ); a = mix( a, b, gw ); if ( lie > 0.0 ) a = mix( a, L, lie );
			hand( P, N, r, piv, w1, int( w2 * 255.0 + 0.5 ), a, roll, own, H ); }
		piv.y = 0.006; w1 = w2 = 1.0; k = r ? 13 : 12; }
	if ( k == 18 ) { if ( gn == 3 || gn == 4 ) hand( P, N, true, piv, 0.0, 0, vec4( 0.0 ), rollOf( gn, true ) * gw, false, mat3( 1.0 ) ); else P = vec3( 0.2, 0.86, 0.0 ); piv.y = 0.006; k = 13; r = true; } // it goes with the palm
	if ( k == 19 ) { if ( int( floor( A.w ) ) != 17 ) P = vec3( 0.2, 0.86, 0.0 ); else { float u = ( fract( A.w ) / 0.98 - 0.42 ) / 0.17; bend( P, N, vec2( 0.80, - 0.045 ), - 1.0 * exp( - u * u ) ); } k = 13; r = true; } // the bat hangs down while he waits
	if ( k <= 19 && k != 16 && k != 17 && ! thing ) { if ( k == 14 && w2 > 0.5 && ( mood > 0.5 || bn > 0.5 ) ) { float o = bn > 0.5 ? mod( floor( bn * 0.5 ), 32.0 ) / 31.0 : mouthOf( mood, A.z ), h = P.y - 1.565, f = - P.z - 0.012; P.y -= 0.0105 * o * smoothstep( - 0.045, - 0.060, h ) * smoothstep( - 0.145, - 0.105, h ) * smoothstep( 0.0, 0.05, f ); } figure( P, k, w2, seed ); }
	// how somebody stands who has nothing to do: the weight on one leg, the other knee loose, now and then the other way round; the arms hang as they like
	float idle = ( 1.0 - smoothstep( 0.0, 0.35, m ) ) * ( sit > 0.0 ? 0.0 : 1.0 ) * ( 1.0 - lie ) * ( 1.0 - low ), way = clamp( 2.6 * sin( A.z * 0.11 + seed * 47.0 ) + 1.3 * ( fract( seed * 19.7 ) - 0.5 ), - 1.0, 1.0 ), y0 = thing ? yr : P.y; if ( k <= 15 && idle > 0.0 ) {
		if ( k <= 11 ) { float sg = k == 11 ? 1.0 : - 1.0, loose = idle * max( 0.0, - sg * way ); if ( y0 < 0.14 ) { vec2 c = vec2( sg * 0.092, 0.0 ); P.xz -= c; turn( P.xz, - sg * idle * ( 0.10 + 0.16 * fract( seed * 71.3 ) ) ); P.xz += c; } bend( P, N, piv.zw, - w2 * 0.34 * loose ); bend( P, N, piv.xy, w1 * 0.20 * loose ); }
		else if ( k == 15 ) { float sg = P.x > 0.0 ? 1.0 : - 1.0, loose = idle * max( 0.0, - sg * way ) * smoothstep( 0.0, 0.07, abs( P.x ) ); P.z -= w1 * loose * ( P.z < 0.02 ? 0.095 : 0.040 ); } // the cloth goes along with the loose knee
		else if ( k <= 13 ) { float sg = r ? 1.0 : - 1.0, e = 1.0 - ( g0 > 0 ? 1.0 : gw ), q = fract( seed * ( k == 13 ? 91.3 : 37.9 ) ); bend( P, N, piv.zw, w2 * e * idle * ( 0.08 + 0.34 * q ) ); vec2 sh = vec2( sg * 0.167, piv.x ); float a = - sg * 0.035 * idle * e * w1; P.xy -= sh; turn( P.xy, a ); P.xy += sh; bend( P, N, piv.xy, w1 * e * idle * 0.16 * ( q - 0.35 ) ); }
	}
	if ( k <= 15 ) { vec3 P0 = P; P0.y = thing ? yr : P.y; float gu = gw; int gk = gn; if ( k <= 13 && k >= 12 && swings( gk, r ) ) gu *= 1.0 - m; // the free arm goes on swinging
		float aw = ( aims( gn ) ? gw : 0.0 ) + ( g0 > 0 && aims( g0 ) ? 1.0 - gw : 0.0 ), bl = ( blade( gn ) * gw + ( g0 > 0 ? blade( g0 ) * ( 1.0 - gw ) : 0.0 ) ) * ( 1.0 - lie ); aw *= 1.0 - lie;
		// legs under load: he kneels behind something (right knee on the ground), walks bent, stands with one foot in front while he aims, gives way in the knees when he falls
		float gives = lie > 0.0 ? 0.75 * smoothstep( 0.0, 0.45, lie ) * ( 1.0 - smoothstep( 0.55, 1.0, lie ) ) : 0.0, size = piv.x / 0.905, still = 1.0 - m, kneel = low * still * ( 1.0 - lie ), drop = 0.0, fl = 0.0, fr = 0.0; bool legs = low + aw + lie > 0.0;
		if ( legs ) { size = k <= 11 || k == 15 ? size : 1.0; drop = ( 0.415 * kneel + 0.15 * low * m * ( 1.0 - lie ) + 0.030 * aw * ( 1.0 - kneel ) + ( face > 0.5 ? 0.38 : 0.47 ) * gives ) * size; float st = aw * still * ( 1.0 - kneel ) * ( bl < - 0.2 ? - 1.0 : 1.0 ); fl = ( 0.35 * kneel + 0.17 * st ) * size; fr = ( - 0.40 * kneel - 0.17 * st ) * size; }
		if ( k <= 11 && P0.y < 0.14 ) { float s = ph + ( k == 10 ? PI : 0.0 ), roll = m * ( 0.42 * max( 0.0, cos( s - 0.35 ) ) * max( 0.0, - sin( s - 0.55 ) ) * 2.0 - 0.24 * max( 0.0, sin( s + 0.25 ) ) * max( 0.0, cos( s ) + 0.3 ) ); if ( legs ) { vec2 q = stand( vec2( piv.x - piv.z, piv.z - 0.075 ), drop, k == 11 ? fr : fl, k == 11 ? 0.030 * kneel : 0.0 ); roll += ( q.x - q.y ) * ( k == 11 ? 1.0 - 0.72 * kneel : 1.0 ); } bend( P, N, vec2( 0.075, 0.010 ), - roll * smoothstep( 0.135, 0.075, P0.y ) ); } // heel first, off with the toes; flat on the ground when he crouches
		if ( k <= 11 ) { ph += k == 10 ? PI : 0.0; float s = sin( ph ), sw = max( 0.0, cos( ph + 0.28 ) ); vec2 q = legs ? stand( vec2( piv.x - piv.z, piv.z - 0.075 ), drop, k == 11 ? fr : fl, k == 11 ? 0.030 * kneel : 0.0 ) : vec2( 0.0 ); if ( lie > 0.0 ) { float e = smoothstep( 0.35, 1.0, lie ), z = fract( seed * ( k == 11 ? 17.3 : 83.9 ) ); if ( face < 0.5 ) q += e * vec2( 0.62, 1.10 ) * max( 0.0, z - 0.35 ); else q.y += e * 0.25 * z; } bend( P, N, piv.zw, - w2 * ( m * ( 0.09 + 0.22 * run + ( 0.90 + 0.85 * run ) * sw * sqrt( sw ) ) + q.y ) ); bend( P, N, piv.xy, w1 * ( m * ( ( 0.42 + 0.34 * run ) * s + 0.05 + 0.20 * run ) + q.x ) ); if ( sit > 0.0 ) { bend( P, N, piv.zw, - w2 * sit ); bend( P, N, piv.xy, w1 * sit ); } }
		float lean = C.y; if ( gu > 0.0 ) lean += gu * ( gk == 2 ? 0.07 + 0.03 * sin( A.z * 10.0 ) : gk == 50 ? 0.11 + 0.03 * sin( A.z * 8.5 ) : gk == 51 ? - 0.07 : gk == 52 ? 0.20 + 0.05 * sin( A.z * 9.0 ) : gk == 56 ? 0.12 : gk == 57 ? 0.16 : gk == 1 ? 0.018 * sin( A.z * 2.3 ) : gk == 33 || gk == 34 || gk == 36 ? 0.10 : 0.0 ); lean += 0.16 * run + ( 1.0 - lie ) * ( 0.36 * low + 0.05 * aw ) + gives * 0.4 * ( face > 0.5 ? 1.0 : - 0.6 ); lean -= 0.35 * aw * E.x;
		if ( k <= 13 && k >= 12 ) { float sg = r ? 1.0 : - 1.0; vec4 G = armNow( g0, gk, r, gw, ph, m, run, A.z, fract( A.w ) / 0.98, lie, seed );
			bend( P, N, piv.zw, w2 * G.y ); if ( G.z != 0.0 || G.w != 0.0 ) { vec2 el = vec2( sg * 0.207, piv.w ); float a = - sg * G.w * w2; P.xz -= el; turn( P.xz, a ); P.xz += el; turn( N.xz, a ); vec2 sh = vec2( sg * 0.167, piv.x ); a = sg * G.z * w1; P.xy -= sh; turn( P.xy, a ); P.xy += sh; turn( N.xy, a ); } bend( P, N, piv.xy, w1 * ( G.x + aw * ( E.x + lean ) ) ); }
		else if ( k == 14 ) { if ( w2 > 0.5 ) { float nod = gu > 0.0 ? gu * ( gk == 4 ? 0.42 : gk == 6 ? 0.22 : gk == 2 ? 0.06 * sin( A.z * 10.0 ) - 0.05 : gk == 1 ? 0.05 * sin( A.z * 2.9 ) : gk == 3 ? 0.10 : gk == 52 ? 0.16 + 0.10 * sin( A.z * 9.0 ) : gk == 55 ? 0.30 : gk == 51 ? - 0.12 : gk == 23 ? 0.24 : gk == 29 || gk == 37 ? 0.36 : gk == 33 || gk == 36 ? 0.24 : gk == 32 || gk == 35 ? 0.14 : 0.0 ) : 0.0; nod += gu * ( gk == 71 ? 0.10 : gk == 76 ? 0.42 : gk == 77 || gk == 83 ? 0.38 : gk == 78 ? 0.16 : gk == 75 ? 0.26 : gk == 80 ? - 0.10 : 0.0 ); bend( P, N, vec2( 1.46, 0.0 ), - nod - nodd + aw * ( E.x + lean ) + ( 1.0 - aw ) * ( 1.0 - lie ) * ( 0.30 * low + 0.12 * run ) ); float ct = C.x - bl + ( lie > 0.0 ? smoothstep( 0.4, 1.0, lie ) * ( fract( seed * 51.7 ) > 0.5 ? 0.55 : - 0.55 ) : 0.0 ), tilt = - 0.20 * ( gk == 71 ? gu : 0.0 ); turn( P.xz, ct ); turn( N.xz, ct ); P.y -= 1.46; turn( P.xy, tilt ); P.y += 1.46; turn( N.xy, tilt ); } P.z -= 0.004 * sin( A.z * 1.3 ) * step( piv.x + 0.2, P.y ); }
		else if ( k == 15 ) { float s = sin( ph ), q = clamp( P.x * 7.0, - 1.0, 1.0 ); P.z -= w1 * m * s * q * ( piv.w > 0.5 ? 0.40 : 0.24 ) * ( 1.0 + 0.5 * run ); P.z += w1 * m * 0.03; P.x *= 1.0 - 0.10 * w1 * m; float a = sit; if ( legs ) a += mix( stand( vec2( piv.x - piv.z, piv.z - 0.075 ), drop, fl, 0.0 ).x, stand( vec2( piv.x - piv.z, piv.z - 0.075 ), drop, fr, 0.030 * kneel ).x, 0.5 + 0.5 * q ) * ( P0.z < 0.02 ? 1.0 : 1.0 - 0.8 * kneel ); if ( a != 0.0 ) { bend( P, N, vec2( piv.z, 0.0 ), - a * smoothstep( piv.z + 0.07, piv.z - 0.07, P0.y ) ); bend( P, N, piv.xy, a * smoothstep( piv.x + 0.03, piv.x - 0.13, P0.y ) ); } }
		{ bool arm = k >= 12 && k <= 13; float own = arm ? max( max( gw * float( gn >= 64 ), g0 >= 64 ? 1.0 - gw : 0.0 ), lie ) : 0.0, up = mix( smoothstep( 0.80, 1.30, P0.y ), 1.0, own ), dn = ( 1.0 - smoothstep( 0.55, 0.95, P0.y ) ) * ( 1.0 - own ), tw = m * sin( A.x ) * ( 1.0 + 0.4 * run ) * ( ( k == 14 && w2 > 0.5 ) ? 0.02 : 0.105 * up - 0.055 * ( 1.0 - up ) * ( 1.0 - dn ) ); if ( gu > 0.0 && gk == 9 ) tw += 0.22 * gu * sin( A.z * 4.2 ) * up; turn( P.xz, tw ); turn( N.xz, tw ); P.x += m * 0.016 * sin( A.x ) * smoothstep( 0.06, 0.85, P0.y ); if ( gu > 0.0 && gk == 9 ) { P.x += gu * 0.045 * sin( A.z * 4.2 ) * smoothstep( 0.1, 0.9, P0.y ); P.y += gu * 0.035 * abs( sin( A.z * 4.2 ) ) * smoothstep( 0.02, 0.5, P0.y ); } } // shoulders against hips, weight over the standing leg
		P.x += idle * way * ( 0.026 * smoothstep( 0.05, 0.92, y0 ) - 0.020 * smoothstep( 1.0, 1.45, y0 ) ); if ( k >= 12 ) { float r = idle * way * 0.030 * ( k <= 13 ? 1.0 : smoothstep( 0.95, 1.25, y0 ) * ( w2 > 0.5 && k == 14 ? - 0.4 : 1.0 ) ); P.y -= 1.2; turn( P.xy, r ); P.y += 1.2; }
		if ( k >= 12 ) bend( P, N, piv.xy * vec2( k >= 14 ? 1.0 : 0.0, 0.0 ) + vec2( k >= 14 ? 0.0 : 0.9, 0.0 ), - lean * ( k == 15 && legs ? smoothstep( piv.x - 0.06, piv.x + 0.12, P0.y ) : 1.0 ) ); // of a kurta only what is above the belt leans with him
		if ( k >= 12 ) { float a = ( E.y + bl ) * ( k == 15 || k == 14 && w2 < 0.5 ? smoothstep( 0.90, 1.26, P0.y ) : 1.0 ); if ( a != 0.0 ) { turn( P.xz, a ); turn( N.xz, a ); } }
		P.y += C.z + m * ( 0.018 + 0.026 * run ) * cos( 2.0 * A.x ) - drop;
		if ( lie > 0.0 ) { float q = lie * lie * ( 1.6 - 0.6 * lie ), a = 1.5708 * q * ( face > 0.5 ? - 1.0 : 1.0 ), z = ( fract( seed * 23.3 ) - 0.5 ) * 0.7 * lie; bend( P, N, vec2( 0.0 ), a ); P.y += ( face > 0.5 ? 0.135 : 0.120 ) * sin( abs( a ) ); turn( P.xz, z ); turn( N.xz, z ); } // he falls on his back or on his face
	} else if ( k <= 17 ) { float a = A.x / 0.62 + ( k == 16 ? PI : 0.0 ); bend( P, N, piv.zw, - w2 * ( 0.06 - 0.50 * cos( a - 0.35 ) ) ); bend( P, N, piv.xy, w1 * ( - 0.04 + 0.33 * cos( a ) ) ); }
	else if ( k <= 23 ) { ph += k == 22 ? 0.0 : k == 20 ? 1.5708 : k == 23 ? PI : 4.7124; float s = sin( ph ), sw = max( 0.0, cos( ph + 0.4 ) ); bend( P, N, piv.zw, ( k >= 22 ? 0.75 : - 0.75 ) * w2 * m * sw * sw * ( k >= 22 ? - 1.0 : 1.0 ) ); bend( P, N, piv.xy, w1 * m * 0.36 * s ); P.y += C.z; }
	else if ( k == 24 ) { bend( P, N, piv.xy, w1 * ( C.x + 0.05 * m * sin( 2.0 * A.x ) + 0.03 * sin( A.z * 0.7 ) ) ); P.y += C.z; }
	else if ( k == 25 ) { float a = w1 * ( 0.35 * sin( A.z * 1.7 ) + 0.2 * sin( A.z * 0.6 ) ); P.x += a * ( piv.x - P.y ) * 0.7; P.y += C.z; }
	else if ( k == 27 ) { float a = w1 * ( 0.30 * sin( A.z * 0.53 + piv.w ) + 0.17 * sin( A.z * 1.31 + piv.w * 3.0 ) ); vec2 c = piv.zy; P.xz -= c; turn( P.xz, a ); P.xz += c; turn( N.xz, a ); P.y += w1 * 0.006 * sin( A.z * 2.1 + piv.w ); }
	else if ( k == 28 ) P += w1 * vec3( 0.014 * sin( A.z * 3.1 + piv.w ), 0.022 * sin( A.z * 4.7 + piv.w * 2.0 ) * ( 0.55 + 0.45 * sin( A.z * 0.7 + piv.w ) ), 0.014 * cos( A.z * 2.7 + piv.w ) );
	else if ( k == 26 ) { float a = m * 1.15 * sin( A.x ) * w1 * sign( P.x ); vec2 q = vec2( P.x - sign( P.x ) * piv.x, P.y - piv.y ); q.x *= mix( 0.35, 1.0, m ); turn( q, a ); P.xy = q + vec2( sign( P.x ) * piv.x, piv.y ); P.y += C.z; }
}`;
