// The gang world: Balli's four men, those of Jagga and of the second gang (one mark in common: a mustard gamcha), their two bosses, police with vest. All invented, nobody real.
// They walk and hold weapons like everybody on foot (limbs.js). Zone 1 and 2 = the two colours of the instance, so one model serves for several men: game/gang_look.js says who is who.
import { Model, mat } from './kit.mjs'; import { human, pose, LEATHER } from './human.mjs';
const Z = (z, c = 0xffffff, r = 0.88) => mat(c, r, 0, { z }), A = Z(1), B = Z(2), SHIRT = Z(5), WHITE = mat(0xd4d1c6, 0.88), CREAM = mat(0xb9ab8a, 0.9), BLACK = mat(0x17181b, 0.88), JEANS = mat(0x232c3d, 0.9), DARK = mat(0x1d1f25, 0.9), COAL = mat(0x24262b, 0.86), LOI = mat(0x4b3f36, 0.95), MAROON = mat(0x4a1218, 0.92), KHAKI = mat(0x85785a, 0.9), KHAKI2 = mat(0x695d44, 0.9), CAPK = mat(0x776a4c, 0.85), BAND = mat(0x5a1216, 0.8), PEAK = mat(0x101012, 0.25), BADGE = mat(0xb9952f, 0.3, 0.8), BLAZER = mat(0x34373f, 0.82), META = { meta: { far: 0.62 } };
const walk = (n, look, mats, o = {}, more = null) => [n, q => { const m = new Model(n, q), J = pose(o); human(m, J, look, { walk: true, ...mats }); more?.(m, J, q); return m; }, META];
/** peaked cap of the police */
const cap = (m, J) => { const [x, y, z] = J.head; m.rig({ k: 14, p: [J.hip[1], J.hip[2], 0, 0], w: [0, 1] }, () => { m.lathe(x, y + 0.055, z + 0.004, [[0.098, -0.018], [0.104, 0.026], [0.136, 0.056], [0.127, 0.076], [0.05, 0.085], [0, 0.087]], CAPK, { seg: 18, crease: 35 }); m.lathe(x, y + 0.052, z + 0.004, [[0.1055, -0.012], [0.1085, 0.026]], BAND, { seg: 18 }); m.at(x, y + 0.040, z - 0.115, () => m.box(0, 0, 0, 0.13, 0.008, 0.075, PEAK, { r: 0.003 }), { rx: 0.35 }); m.ball(x, y + 0.078, z - 0.118, 0.012, 0.014, 0.004, BADGE, { seg: 8, rings: 4 }); }); };
export const MODELS = [
  // ---- the four of Balli
  walk('bittu', { top: 'tshirt', bottom: 'jeans', hair: 'quiff', shoe: 'white', face: 'lad', over: 'jacket', moustache: 1, build: 0.90, shades: 'amber', chain: 1 }, { top: WHITE, bot: JEANS, over: MAROON }),
  walk('kaptaan', { top: 'kurta', bottom: 'pyjama', hair: 'slick', shoe: 'shoe', over: 'vest', suit: 1, beard: 2, moustache: 2, build: 1.22, chadar: 1, watch: 'gold' }, { top: BLACK, bot: BLACK, over: LOI }),
  walk('sheru', { top: 'tshirt', bottom: 'jeans', hair: 'fade', shoe: 'shoe', face: 'lad', over: 'jacket', suit: 1, beard: 1, build: 1.02, shades: 'black', chain: 2 }, { top: WHITE, bot: BLACK, over: LEATHER }),
  walk('mewa', { top: 'kurta', bottom: 'pyjama', hair: 'short', shoe: 'sandal', old: 1, fat: false, moustache: 3, over: 'vest', suit: 1, gamcha: 2, build: 1.04 }, { top: CREAM, bot: WHITE, over: DARK }),
  // ---- the others: five bodies, eight men
  walk('gunda1', { top: 'shirt', bottom: 'jeans', hair: 'fade', shoe: 'white', face: 'lad', rolled: 1, gamcha: 2, mustard: 1, moustache: 1, build: 0.98, watch: 1 }, { top: A, bot: B }),
  walk('gunda2', { top: 'kurta', bottom: 'pyjama', hair: 'crop', shoe: 'shoe', over: 'vest', suit: 1, gamcha: 1, mustard: 1, beard: 2, moustache: 2, build: 1.12 }, { top: A, bot: B, over: DARK }),
  walk('gunda3', { top: 'tshirt', bottom: 'jeans', hair: 'crop', shoe: 'shoe', over: 'jacket', suit: 1, gamcha: 3, mustard: 1, build: 1.04 }, { top: A, bot: B, over: LEATHER }),
  walk('gunda4', { top: 'tshirt', bottom: 'jeans', hair: 'crop', shoe: 'white', face: 'lad', gamcha: 4, mustard: 1, moustache: 2, build: 0.94, chain: 1 }, { top: A, bot: B }),
  walk('gunda5', { top: 'shirt', bottom: 'trouser', hair: 'bald', shoe: 'shoe', gamcha: 1, mustard: 1, moustache: 3, build: 1.26, shades: 'black', chain: 2 }, { top: A, bot: B }),
  // ---- the bosses
  walk('jagga', { top: 'kurta', bottom: 'pyjama', hair: 'slick', shoe: 'shoe', over: 'vest', suit: 1, moustache: 3, build: 1.24, chadar: 2, mustard: 1, chain: 2, watch: 'gold' }, { top: BLACK, bot: BLACK, over: MAROON }),
  walk('bijli', { top: 'tshirt', bottom: 'trouser', hair: 'slick', shoe: 'shoe', over: 'jacket', suit: 1, beard: 1, moustache: 1, build: 1.04, shades: 'gold', chain: 1 }, { top: BLACK, bot: COAL, over: BLAZER }),
  // ---- police with vest
  walk('pulis', { top: 'shirt', bottom: 'trouser', hair: 'short', shoe: 'shoe', moustache: 2, build: 1.08, tuck: true, armor: 1 }, { top: KHAKI, bot: KHAKI2 }, {}, cap),
  walk('pulis2', { top: 'shirt', bottom: 'trouser', hair: 'tactical', shoe: 'shoe', build: 1.06, tuck: true, armor: 1, shades: 'black' }, { top: KHAKI, bot: KHAKI2 }),
]; void SHIRT;
