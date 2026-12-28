// Head and neck in their own coordinates, metres: a to the right, h up, f to the front; the eyes are 0.031 to the side and 0.016 up, the mouth is at -0.0512 (the shader in looks.js draws iris, lids, lips and brows there).
// What makes a face: the skull is an egg and not a tube, temples go in, cheek bones come out, the eyes lie in sockets with lids over a ball, the nose has a bridge, a tip and two wings, the lips a crease, the jaw an angle.
import { smin, smax, ell, cap, step } from './sculpt.mjs';
const SIDES = [1, -1];
/** kind: man | woman | kid | old */
export function headShape(kind) {
  const w = kind === 'woman', kid = kind === 'kid', old = kind === 'old', soft = w || kid, jw = kid ? 0.90 : w ? 0.91 : 1, cy = kid ? 0.90 : w ? 0.965 : 1;
  const skull = (a, h, f) => { const s = Math.abs(a); if (h < -0.02) h = -0.02 + (h + 0.02) / cy; // short lower faces of children
    let d = ell(a, h, f, 0, 0.042, -0.020, 0.0755, 0.0860, 0.0960); d = smin(d, ell(a, h, f, 0, 0.050, 0.022, 0.0620, 0.0600, 0.0600), 0.030); // skull, forehead
    d = smin(d, ell(a, h, f, 0, -0.022, 0.022, 0.0590 * jw, 0.0680, 0.0590), 0.034); // the face itself
    d = smin(d, ell(s, h, f, 0.0430 * jw, -0.0080, 0.0500, 0.0190, 0.0150, 0.0200), 0.034); // cheek bones
    if (!old) d = smin(d, ell(s, h, f, 0.0330 * jw, -0.0340, 0.0520, 0.0220, 0.0270, soft ? 0.0245 : 0.0215), 0.034); // flesh of the cheeks
    d = smin(d, cap(s, h, f, [0.0500 * jw, -0.0440, -0.0060], [0.0150, -0.0930, 0.0560], soft ? 0.0125 : 0.0155, soft ? 0.0105 : 0.0130), soft ? 0.040 : 0.034); // edge of the jaw
    d = smin(d, ell(a, h, f, 0, -0.0930, 0.0630, soft ? 0.0135 : 0.0170, 0.0125, 0.0135), 0.028); // chin
    d = smin(d, ell(a, h, f, 0, -0.0500, 0.0600, 0.0270, 0.0240, 0.0225), 0.030); // the teeth under the lips
    d = smax(d, -ell(s, h, f, 0.0900, 0.0340, 0.0540, 0.0170, 0.0280, 0.0300), 0.040); // temples
    if (old) d = smax(d, -ell(s, h, f, 0.0600, -0.0420, 0.0640, 0.0090, 0.0220, 0.0180), 0.036); // hollow cheeks
    d = smin(d, cap(s, h, f, [0.0060, 0.0300, 0.0790], [0.0420, 0.0320, 0.0620], soft ? 0.0050 : 0.0085, 0.0060), 0.018); // edge over the eyes
    d = smax(d, -ell(s, h, f, 0.0310, 0.0140, 0.0950, 0.0190, 0.0120, 0.0170), 0.016); // sockets
    d = smin(d, Math.hypot(s - 0.0310, h - 0.0150, f - 0.0650) - 0.0142, 0.0050); // the ball with its lids
    d = smin(d, cap(s, h, f, [0.0190, 0.0225, 0.0755], [0.0425, 0.0215, 0.0690], 0.0030, 0.0026), 0.0050); // fold of the upper lid
    const tip = soft ? 0.0082 : 0.0098, root = soft ? 0.0052 : 0.0066; d = smin(d, cap(a, h, f, [0, 0.0230, 0.0780], [0, -0.0200, soft ? 0.0960 : 0.1000], root, tip), 0.0140); d = smin(d, ell(a, h, f, 0, -0.0120, 0.0740, soft ? 0.0125 : 0.0145, 0.0260, 0.0170), 0.0120); // bridge, tip, and the sides that slope to the cheeks
    d = smin(d, ell(s, h, f, soft ? 0.0105 : 0.0125, -0.0245, 0.0880, 0.0072, 0.0068, 0.0092), 0.0070); d = smax(d, -ell(s, h, f, 0.0062, -0.0320, 0.0930, 0.0036, 0.0036, 0.0060), 0.0030); // wings, nostrils
    d = smax(d, -ell(a, h, f, 0, -0.0400, 0.0900, 0.0032, 0.0070, 0.0040), 0.0040); // the groove over the lip
    const m = 26 * s * s, full = soft ? 1.12 : 0.95; d = smin(d, ell(a, h, f, 0, -0.0468 - m * 0.4, 0.0800 - m * 0.35, 0.0215, 0.0050 * full, 0.0074), 0.0050); d = smin(d, ell(a, h, f, 0, -0.0565 + m * 0.2, 0.0785 - m * 0.35, 0.0180, 0.0056 * full, 0.0078), 0.0050); // lips
    d = smax(d, -cap(s, h, f, [0, -0.0512, 0.0905], [0.0215, -0.0505, 0.0790], 0.0016, 0.0014), 0.0030); // and the line between them
    return smax(d, -ell(a, h, f, 0, -0.0720, 0.0830, 0.0150, 0.0045, 0.0050), 0.0100); };
  const ear = (a, h, f) => { let d = 9; for (const s of SIDES) { const x = a * s, y = h - 0.002, z = f + 0.012 + 0.16 * y; let e = ell(x - 0.25 * Math.max(0, -z), y, z, 0.0790, 0, 0, 0.0080, 0.0300, 0.0180); e = smax(e, -ell(x - 0.25 * Math.max(0, -z), y, z, 0.0885, 0.0040, 0.0010, 0.0068, 0.0190, 0.0110), 0.0040); d = Math.min(d, e); } return d; };
  return { skull, face: (a, h, f) => smin(skull(a, h, f), ear(a, h, f), 0.0060) };
}
/** more corners where people look: eyes, nose, mouth, ears */
export const faceWeight = (a, h, f) => { const s = Math.abs(a); return f > 0.045 && h > -0.075 && h < 0.045 && s < 0.052 ? 9 : f > 0.03 && h > -0.11 && h < 0.06 ? 2.5 : s > 0.070 && Math.abs(h) < 0.04 ? 2.5 : 1; };
void step;
