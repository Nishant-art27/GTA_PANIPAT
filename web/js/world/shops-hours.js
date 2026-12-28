// When the shops open and shut. ESTIMATE: the usual hours of each trade in a North Indian bazaar in winter, spread at random. The data knows the hours of no shop.
// Two numbers per shop travel with its corners. c (0-255): it shuts at 17:00 + c * 1.8 minutes. k: how it opens, 0 between nine and half past ten, 1 between six and eight
// (milk, tea, sweets, temples), 2 between eight and nine, 3 it never shuts. In lists both are one number, code = 8 + c + 256 * k; 0 = always there.
// The main program (solid goods, light pools) and the shader (shutters, goods, boards, lamps) ask the same formula, so keep shutAt() and HOURS alike.
const rnd = (h, i) => { let t = Math.imul(h ^ Math.imul(i, 0x9e3779b1), 0x85ebca6b); t ^= t >>> 13; return (Math.imul(t, 0xc2b2ae35) >>> 8) / 16777216; };
const NEVER = /^(atm|hospital|hotel|fuel|police|station)$/, FAITH = /^(temple|gurudwara|mosque|church)$/, DESK = /^(bank|finance|insurance|property|travel|office|coaching|playschool|school|college|library|govt|post|ngo|courier|factory|transport|gasagency|clinic|dental|lab)$/;
const FOOD = /^(restaurant|fastfood|dhaba|cafe|icecream|sweet|liquor|cinema|mall|banquet)$/, DAILY = /^(kirana|supermarket|produce|dairy|bakery|gur|meat|barber|salon|gym|medical|water)$/;
const EARLY = /^(dairy|sweet|bakery|dhaba|produce|gym|water|temple|gurudwara|mosque|church)$/, EIGHT = /^(kirana|supermarket|medical|clinic|dental|lab|barber|garage|tyre|battery|carwash|cycle|autoparts|school|playschool|college|coaching|library|laundry|building|timber|steel|hardware|stationery|printing|transport|factory|gasagency|agri|nursery|meat|gur|fastfood)$/;
/** late: is it one of the three shops in four that are still open at half past eight? h = the hash of the shop */
export function hours(trade, late, h) {
  const u = rnd(h, 1), v = rnd(h, 2); if (NEVER.test(trade) || late && (trade === 'medical' && v < .12 || trade === 'dhaba' && v < .4)) return { c: 255, k: 3 };
  const [a, b] = DESK.test(trade) ? late ? [20.6, 21.3] : [17.1, 18.5] : FAITH.test(trade) ? late ? [21, 21.9] : [19.5, 20.4] : !late ? [19.1, 20.4] : trade === 'medical' ? [21.6, 23] : FOOD.test(trade) ? [21.8, 23.6] : DAILY.test(trade) ? [20.9, 22.3] : [20.6, 21.7];
  return { c: Math.round((a + (b - a) * u - 17) / .03), k: EARLY.test(trade) ? 1 : EIGHT.test(trade) || trade === 'cafe' ? 2 : 0 };
}
export const codeOf = ({ c, k }) => k === 3 ? 0 : 8 + c + 256 * k;
/** 0 open .. 1 the shutter is down */
export function shutAt(h, c, k) {
  if (k === 3) return 0; const f = c * .618034, u = f - Math.floor(f), a = k === 0 ? 9.1 + 1.45 * u : k === 1 ? 6 + 2 * u : 8 + 1.25 * u;
  return Math.min(1, Math.max(0, h > 13 ? (h - 17 - c * .03) * 12 : (a - h) * 12 + 1));
}
/** has what belongs to this code been taken in at this hour? */
export const isShut = (code, h) => code >= 8 && shutAt(h, code - 8 & 255, code - 8 >> 8) > 0;
/** the same for the shader. shOpens: the bits 4 and 128 of the flags are k */
export const HOURS = /* glsl */`
uniform float uHour;
float shShut( float k, float c ) {
  if ( k > 2.5 ) return 0.0; float u = fract( c * 0.618034 ), a = k < 0.5 ? 9.1 + 1.45 * u : k < 1.5 ? 6.0 + 2.0 * u : 8.0 + 1.25 * u;
  return clamp( uHour > 13.0 ? ( uHour - 17.0 - c * 0.03 ) * 12.0 : ( a - uHour ) * 12.0 + 1.0, 0.0, 1.0 );
}
float shOpens( float fl ) { return mod( floor( fl / 4.0 ), 2.0 ) + 2.0 * mod( floor( fl / 128.0 ), 2.0 ); }
`;
/** the same bits, for the builders */
export const bitsOf = k => (k & 1 ? 4 : 0) | (k & 2 ? 128 : 0);
