// The shape of the player's head, measured instead of guessed: about ninety points of a man's head (how far forward the skin is at this height and this far from the middle), joined by a thin plate that bends as little as it can. So brow, temples,
// cheekbones, cheeks and jaw are one continuous skin with planes, not balls stuck together. Nose, lids, lips, ears and neck are worked out on top of it. A strong face of this region, 27 years old, made up from the usual proportions: nobody real.
// Head frame as in hero.mjs: x = his right, y = up, f = forwards (-z), metres. Eyes (0.0297, 0.0205), line of the mouth (-0.0470 + 1.2 x2) and corners (0.0238) stay where bike/hero.js moves them.
import { sin, cos, abs, min, max, sqrt, hypot, atan2, clamp, lerp, sstep, sd, PI } from './geo.mjs';
const E = sd.ell, C = sd.cone, S = sd.sphere, smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const h3 = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }, q3 = t => t * t * (3 - 2 * t);
export const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = q3(x - i), v = q3(y - j), w = q3(z - k); let s = 0; for (let c = 0; c < 8; c++) { const a = c & 1, b = c >> 1 & 1, d = c >> 2; s += h3(i + a, j + b, k + d) * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w); } return s * 2 - 1; };
export const EYE = [0.0297, 0.0205, 0.0650], RE = 0.0133;
/** the egg everything is measured against */
const cranium = E([0, 0.044, -0.008], [0.0755, 0.0835, 0.0970]), faceB = E([0, -0.014, 0.016], [0.0600, 0.0800, 0.0640]), egg = (X, y, f) => smin(cranium(X, y, f), faceB(X, y, f), 0.040);
/** [away from the middle, height, forward] in millimetres; a number behind it = how strongly the point pulls (1) */
const POINTS = [
  // the middle line: forehead, brow, root of the nose (the nose itself comes later), under the nose, lips, chin
  [0, 104, 58, 0.15], [0, 94, 70], [0, 82, 81], [0, 70, 86.6], [0, 58, 90.2], [0, 48, 92.2], [0, 38, 94.6], [0, 25, 86], [0, 8, 85], [0, -10, 87], [0, -23, 92.5], [0, -34, 94.2], [0, -47, 93.0], [0, -57, 91.0], [0, -65, 88.0], [0, -73, 90.6], [0, -81, 92.0], [0, -88, 88.5], [0, -94, 78],
  // forehead: a broad plane, then the corner over the temple
  [18, 92, 68], [18, 76, 80.6], [18, 60, 87.8], [19, 49, 90.2], [36, 88, 56], [36, 74, 71], [36, 60, 79.5], [36, 49, 83.8], [52, 78, 43], [52, 63, 57], [52, 50, 65.5], [64, 66, 25], [66, 50, 34],
  // edge of the brow
  [12, 38, 94.0, 2], [23, 39.5, 92.2, 2], [34, 40, 87.6, 2], [44, 38, 79.2, 2], [52, 33.5, 68.2],
  // socket of the eye
  [14, 27, 79.4], [21.5, 29, 78.0], [30, 29.5, 77.4], [40, 28.5, 72.6], [14, 17, 77.0], [22, 9.5, 76.4], [31, 8.5, 75.8], [41, 10.5, 71.0], [48.5, 20, 65.0], [58, 21, 53.5],
  // cheekbone and the front of the cheek
  [20, 2, 80.5], [31, -1, 80.2], [41, -2, 76.8], [50, -2, 71.0], [57.5, 1, 61.0], [64, 4, 45.0], [69, 8, 27.0],
  [17, -12, 85.0], [27, -13, 81.8], [38, -14, 76.0], [48, -15, 66.0], [56, -14, 53.5], [63, -11, 36.0], [68, -8, 16.0],
  // beside nose and mouth, down the cheek (flat, a little hollow, never a pit)
  [14, -24, 89.0], [22, -26, 84.6], [32, -28, 78.2], [43, -29, 65.0], [51.5, -30, 49.5], [58, -29, 32.0], [63, -27, 12.5], [12, -36, 91.6], [20, -39, 87.2], [27, -47, 81.6], [36, -46, 73.0], [45.5, -46, 57.0], [53.5, -47, 38.0], [60, -48, 13.5],
  // under the lip, chin, edge of the jaw to its corner
  [12, -62, 87.6], [21, -61, 82.0], [30, -62, 73.5], [42, -61, 60.0], [52, -60, 42.0], [59.5, -57, 16.0], [61, -54, -2.0], [12, -80, 91.0], [21, -80, 84.0], [30, -76, 73.0], [39, -72, 59.0], [48, -67, 41.0], [55, -62, 18.0], [11, -91, 83.0], [20, -89, 75.5],
  // temple and side of the head
  [70, 34, 28], [73, 20, 14], [74.5, 44, 4], [71, -4, 4],
];
/** solves the plate: weights for r2 log r plus a plane. Every point stands on both sides, so the middle line has no crease */
const FIT = (() => {
  const P = []; for (const [x, y, f, w = 1] of POINTS) for (const s of x ? [1, -1] : [1]) { const X = x / 1000, Y = y / 1000, F = f / 1000, a = atan2(X, F + 0.004) * s; P.push([a * 0.078, Y, egg(X, Y, F), w]); } for (const a of [1.95, 2.5, 3.1]) for (const y of [0.10, 0.06, 0.02, -0.02, -0.06]) for (const s of [1, -1]) P.push([a * 0.078 * s, y, 0, 1]); for (const a of [0, 0.5, 1, 1.5]) for (const s of a ? [1, -1] : [1]) P.push([a * 0.078 * s, 0.122, 0, 1]);
  const n = P.length, m = n + 3, U = r2 => r2 < 1e-14 ? 0 : r2 * Math.log(r2), A = Array.from({ length: m }, () => new Float64Array(m + 1)), K = 1e3; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] = U(((P[i][0] - P[j][0]) * K / 40) ** 2 + ((P[i][1] - P[j][1]) * K / 40) ** 2); A[i][i] += 0.0035 / P[i][3]; A[i][n] = A[n][i] = 1; A[i][n + 1] = A[n + 1][i] = P[i][0] * 10; A[i][n + 2] = A[n + 2][i] = P[i][1] * 10; A[i][m] = P[i][2] * K; }
  for (let c = 0; c < m; c++) { let p = c; for (let r = c + 1; r < m; r++) if (abs(A[r][c]) > abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; const d = A[c][c]; for (let k = c; k <= m; k++) A[c][k] /= d; for (let r = 0; r < m; r++) if (r !== c && A[r][c]) { const q = A[r][c]; for (let k = c; k <= m; k++) A[r][k] -= q * A[c][k]; } }
  const W = A.map(r => r[m]), at = (u, v) => { let s = W[n] + W[n + 1] * u * 10 + W[n + 2] * v * 10; for (let j = 0; j < n; j++) s += W[j] * U(((u - P[j][0]) * K / 40) ** 2 + ((v - P[j][1]) * K / 40) ** 2); return s / K; };
  // once on a grid (a from 0 to PI, y from -0.12 to 0.14), then only looked up
  const NA = 220, NY = 180, G = new Float64Array((NA + 1) * (NY + 1)); for (let i = 0; i <= NA; i++) for (let j = 0; j <= NY; j++) G[i * (NY + 1) + j] = at(i / NA * PI * 0.078, -0.12 + j / NY * 0.26);
  return (a, y) => { const u = clamp(a / PI, 0, 1) * NA, v = clamp((y + 0.12) / 0.26, 0, 1) * NY, i = min(NA - 1, Math.floor(u)), j = min(NY - 1, Math.floor(v)), s = u - i, t = v - j, g = (p, q) => G[p * (NY + 1) + q]; return (g(i, j) * (1 - s) + g(i + 1, j) * s) * (1 - t) + (g(i, j + 1) * (1 - s) + g(i + 1, j + 1) * s) * t; };
})();
/** the lower edge of the jaw: from the corner under the ear to the chin; behind the ear the skull ends higher up */
const edgeY = f => f > 0.004 ? lerp(-0.0560, -0.0945, clamp((f - 0.004) / 0.072, 0, 1) ** 0.85) : lerp(-0.0560, -0.0420, sstep(0.004, -0.050, f));
/** the head without nose, lips, lids and ears: what hair, beard and brows lie on */
export function skull(X, y, f) { const a = atan2(X, f + 0.004), r = hypot(X, f + 0.004), fade = sstep(0.012, 0.034, r) * sstep(0.135, 0.112, y), d = egg(X, y, f) - FIT(a, y) * fade; return smax(d, (edgeY(f) - y) * 0.90, lerp(0.0300, 0.0130, sstep(0.005, 0.050, f))); }
// ---- nose: a wedge whose ridge and width follow the height; two wings with a groove behind them, a tip of two soft domes, nostrils
const line = P => y => { let i = 0; while (i < P.length - 2 && y < P[i + 1][0]) i++; const [y0, a] = P[i], [y1, b] = P[i + 1], p = P[max(0, i - 1)], q = P[min(P.length - 1, i + 2)], t = clamp((y - y0) / (y1 - y0), 0, 1), m0 = i ? (b - p[1]) / (y1 - p[0]) * (y1 - y0) : b - a, m1 = i < P.length - 2 ? (q[1] - a) / (q[0] - y0) * (y1 - y0) : b - a, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b + (t3 - t2) * m1; };
const ridge = line([[0.040, 0.0925], [0.030, 0.0900], [0.024, 0.0895], [0.016, 0.0955], [0.008, 0.1025], [0.000, 0.1072], [-0.007, 0.1110], [-0.013, 0.1132], [-0.020, 0.1105]]), wide = line([[0.040, 0.0105], [0.028, 0.0095], [0.016, 0.0118], [0.004, 0.0142], [-0.008, 0.0142], [-0.020, 0.0140]]), blunt = line([[0.040, 0.0070], [0.024, 0.0042], [0.010, 0.0040], [0.000, 0.0044], [-0.012, 0.0062], [-0.020, 0.0066]]);
const tip = sd.smooth(0.0085, S([0.0028, -0.0126, 0.1078], 0.0050), E([0, -0.0136, 0.1060], [0.0058, 0.0062, 0.0080])), wing = sd.smooth(0.0050, E([0.0119, -0.0150, 0.0930], [0.0047, 0.0066, 0.0092]), E([0.0100, -0.0180, 0.0985], [0.0037, 0.0038, 0.0066])), hole = sd.smooth(0.002, E([0.0064, -0.0230, 0.0995], [0.0036, 0.0066, 0.0066]), E([0.0080, -0.0215, 0.0945], [0.0034, 0.0062, 0.0046])), groove = sd.smooth(0.002, sd.cap([0.0166, -0.0040, 0.0905], [0.0192, -0.0125, 0.0878], 0.0010), sd.cap([0.0192, -0.0125, 0.0878], [0.0182, -0.0215, 0.0870], 0.0010)), cleft = sd.cap([0.0100, -0.0055, 0.1045], [0.0112, -0.0125, 0.1052], 0.0008);
function nose(X, y, f) {
  if (f < 0.070 || y > 0.046 || y < -0.034 || X > 0.032) return 1; const yy = clamp(y, -0.020, 0.040), R = ridge(yy), w = wide(yy), r = blunt(yy), D = max(0.004, R - 0.0800), L = hypot(w, D), Xr = sqrt(X * X + r * r) - r * 0.82, c = D / L, s = w / L; let d = Xr * c + (f - R) * s; const base = -0.0222 + 0.16 * (f - 0.100) + 0.10 * max(0, 0.090 - f); d = smax(d, base - y, 0.0070); d = smin(d, tip(X, y, f), 0.0060); d = smin(d, wing(X, y, f), 0.0068); d = smax(d, -groove(X, y, f), 0.0036);  d = smax(d, -hole(X, y, f), 0.0030); return d + 0.004 * sstep(0.028, 0.044, y);
}
// ---- lips: a bow above, a full pillow below, each with its edge; the groove under the nose, the hollow under the lip
// the red of the lips as two rolls: how high, how far forward and how thick over the way from the middle to the corner
const roll = (...L) => { const [ys, fs, rs] = L.map(P => line(P.map(([x, v]) => [-x, v]))); return (X, y, f) => { if (X > 0.030) return 1; const x = -min(X, 0.0236); return hypot(y - ys(x), (f - fs(x)) * 0.92, max(0, X - 0.0236)) - rs(x); }; };
const lipU = roll([[0, -0.0431], [0.004, -0.0423], [0.010, -0.0430], [0.017, -0.0442], [0.0236, -0.0456]], [[0, 0.0949], [0.004, 0.0950], [0.010, 0.0932], [0.017, 0.0891], [0.0236, 0.0838]], [[0, 0.0041], [0.004, 0.0046], [0.010, 0.0042], [0.017, 0.0032], [0.0236, 0.0016]]), lipL = roll([[0, -0.0535], [0.006, -0.0533], [0.013, -0.0516], [0.019, -0.0489], [0.0236, -0.0466]], [[0, 0.0917], [0.006, 0.0914], [0.013, 0.0893], [0.019, 0.0859], [0.0236, 0.0830]], [[0, 0.0060], [0.006, 0.0060], [0.013, 0.0052], [0.019, 0.0036], [0.0236, 0.0018]]);
const philtrum = sd.cap([0, -0.0270, 0.0975], [0, -0.0380, 0.0995], 0.0014), under = E([0, -0.0652, 0.0955], [0.0165, 0.0042, 0.0068]), corner = S([0.0262, -0.0474, 0.0866], 0.0022), crease = sd.smooth(0.004, sd.cap([0.0215, -0.0150, 0.0880], [0.0272, -0.0270, 0.0850], 0.0008), sd.cap([0.0272, -0.0270, 0.0850], [0.0318, -0.0410, 0.0800], 0.0006));
// ---- lids over the eyeball. e = from the inner corner (-1) to the outer one (1)
export const lidUp = e => 0.0041 * (1 - abs(e + 0.10 * (1 - e * e)) ** 2.2) + 0.0011 * e, lidLow = e => -0.0041 * (1 - e * e) * (1 + 0.16 * e) + 0.0011 * e, LIDW = 0.0144;
const tear = E([EYE[0] - 0.0136, EYE[1] - 0.0010, 0.0730], [0.0026, 0.0017, 0.0030]), rear = E([EYE[0] + 0.0140, EYE[1] + 0.0010, 0.0668], [0.0026, 0.0022, 0.0040]); // the corners: the little red knob inside, skin outside
function lids(X, y, f, d) {
  const dx = X - EYE[0], Y = y - EYE[1], r = hypot(dx, Y, f - EYE[2]), e = dx / LIDW, ee = clamp(e, -1, 1); let l = r - RE - 0.0016 - 0.0006 * sstep(0, 0.004, Y); d = smin(d, l, 0.0070 + 0.0050 * sstep(0.3, 1.0, e)); const fold = abs(Y - lidUp(ee) - 0.0046 + 0.0016 * ee * ee) - 0.0002; if (abs(e) < 1.15) d = smax(d, -(hypot(fold, r - RE - 0.0036) - lerp(0.0012, -0.0060, sstep(0.40, 0.95, abs(e)))), 0.0060); /* the fold over the upper lid */ if (abs(e) < 1.3) { const open = max(Y - lidUp(ee), lidLow(ee) - Y, (abs(e) - 1) * LIDW, 0.0630 - f); d = smax(d, -open, 0.0010); } return min(d, tear(X, y, f), rear(X, y, f));
}
// ---- neck: slimmer under the jaw, broad where it comes out of the shirt; the two bands from behind the ear to the collar bone, the apple
const neckF = sd.smooth(0.030, C([0, -0.010, -0.022], [0, -0.110, -0.026], 0.0455, 0.0475), C([0, -0.110, -0.026], [0, -0.225, -0.038], 0.0475, 0.0590), C([0, -0.070, 0.004], [0, -0.215, -0.002], 0.0325, 0.0430)), band = sd.smooth(0.010, C([0.0410, -0.0580, -0.0240], [0.0350, -0.1100, 0.0100], 0.0065, 0.0092), C([0.0350, -0.1100, 0.0100], [0.0120, -0.1880, 0.0370], 0.0092, 0.0080)), apple = E([0, -0.1230, 0.0405], [0.0066, 0.0185, 0.0068]), hollow = E([0, -0.1980, 0.0500], [0.0130, 0.0120, 0.0100]);
export const neck = (X, y, f) => { let d = smin(neckF(X, y, f), band(X, y, f), 0.011); d = smin(d, apple(X, y, f), 0.016); return smax(d, -hollow(X, y, f), 0.014); };
// ---- ear: a shell, turned a little outwards; rim, inner fold, hollow, flap in front of the hole, lobe
const EA = [0.0712, 0.0085, -0.0130], ca = cos(0.21), sa = sin(0.21), ct = cos(0.17), st = sin(0.17), earF = f => (x, y, z) => { const a = x - EA[0], b = y - EA[1], c = z - EA[2], o = a * ca - c * sa, d = a * sa + c * ca; return f(o, b * ct - d * st, d * ct + b * st); };
const rimP = Array.from({ length: 13 }, (_, i) => { const a = -0.35 + i / 12 * 4.35; return [0.0075 + 0.0012 * sin(i * 0.5), 0.0040 + 0.0285 * sin(a) * (a > PI ? 0.9 : 1), 0.0005 + 0.0165 * cos(a)]; }), rim = sd.or(...rimP.slice(1).map((q, i) => sd.cone(rimP[i], q, 0.0018, 0.0018))), anti = sd.smooth(0.004, sd.cap([0.0060, 0.0190, -0.0060], [0.0068, 0.0020, -0.0090], 0.0026), sd.cap([0.0068, 0.0020, -0.0090], [0.0060, -0.0130, -0.0010], 0.0026), sd.cap([0.0060, 0.0190, -0.0060], [0.0050, 0.0245, 0.0060], 0.0020));
export const ear = earF((o, b, d) => { let e = E([0.0020, 0.0030, 0.0000], [0.0050, 0.0290, 0.0165])(o, b, d); e = smax(e, -E([0.0100, -0.0010, 0.0010], [0.0085, 0.0125, 0.0085])(o, b, d), 0.004); e = smin(e, rim(o, b, d), 0.0035); e = smin(e, anti(o, b, d), 0.0035); e = smin(e, E([0.0040, -0.0245, 0.0030], [0.0038, 0.0085, 0.0070])(o, b, d), 0.006); return smin(e, E([0.0050, -0.0030, 0.0125], [0.0030, 0.0055, 0.0035])(o, b, d), 0.004); });
export function head(x, y, z) {
  const X = abs(x), f = -z; let d = y > -0.108 ? skull(X, y, f) : 1;
  if (f > 0.050 && y < 0.060 && y > -0.085) { if (X > 0.008 && X < 0.054 && abs(y - 0.0205) < 0.022) d = lids(X, y, f, d); d = smin(d, nose(X, y, f), 0.0062); d = smax(d, -philtrum(X, y, f), 0.0046); d = smin(d, lipU(X, y, f), 0.0040); d = smin(d, lipL(X, y, f), 0.0050); d = smax(d, -under(X, y, f), 0.0100); d = smax(d, -corner(X, y, f), 0.0060); d = smax(d, -crease(X, y, f) - 0.0006, 0.0075); }
  if (X > 0.052 && y > -0.05 && y < 0.06) d = smin(d, ear(X, y, f), 0.0065); if (y < 0.012) d = smin(d, neck(X, y, f) + 0.045 * sstep(-0.034, 0.012, y), 0.016 + 0.014 * sstep(0.026, 0.046, X)); return d + 0.00022 * noise(x * 55 + 3, y * 55, z * 55);
}
void PI; void lerp;
