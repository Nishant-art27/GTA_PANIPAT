// From the edge of the town: the herdsman with his bamboo stick, and a rhesus monkey on all fours (the sitting one is in animals.mjs).
import { Model, mat } from './kit.mjs'; import { smin, smax, ell, cap, sculpt, step } from './sculpt.mjs'; import { human, pose } from './human.mjs';
const W = mat(0xd9d6cb, 0.88), CREAM = mat(0xc9bda0, 0.9), RUST = mat(0x9a3f22, 0.85), H = mat(0xffffff, 0.86, 0, { z: 1 }), PINK = mat(0xb0705a, 0.7), RUMP = mat(0xb8604f, 0.7), DARK = mat(0x15110e, 0.5);
const memo = new Map(), S = (k, q, f, lo, hi, h, g, half = true) => { if (!memo.has(k)) memo.set(k, sculpt(f, lo, hi, h, g, { half }).lods); return memo.get(k)[q]; }, put = (m, s, M) => m.add(s.P, s.F.flat(), { mat: M, nrm: s.N });
const TR = { k: 14, p: [0, 0, 0, 0], w: [0, 0] }, both = (m, fn) => { fn(1); m.at(0, 0, 0, () => fn(-1), { s: [-1, 1, 1] }); };
function monkey(m, q) {
  m.rig(TR, () => { put(m, S('btrunk', q, (x, y, z) => { let d = smin(ell(x, y, z, 0, 0.365, -0.115, 0.070, 0.098, 0.125), ell(x, y, z, 0, 0.360, 0.115, 0.078, 0.092, 0.140), 0.07); d = smin(d, cap(x, y, z, [0, 0.415, -0.02], [0, 0.430, 0.10], 0.045, 0.045), 0.05); return smin(d, cap(x, y, z, [0, 0.405, -0.19], [0, 0.450, -0.265], 0.052, 0.043), 0.045); }, [0, 0.20, -0.36], [0.14, 0.52, 0.32], 0.0145, [560, 170, 44]), H); m.sides(() => m.ball(0.026, 0.352, 0.246, 0.028, 0.034, 0.014, RUMP, { seg: 7, rings: 5 })); });
  for (const [k, x, z, top, kn, kz, hz] of [[20, 0.056, -0.155, 0.345, 0.195, -0.140, -0.165], [22, 0.062, 0.165, 0.350, 0.200, 0.085, 0.180]]) both(m, s => m.rig({ k: k + (s > 0 ? 1 : 0), p: [top, z, kn, kz], w: p => [step(top + 0.03, top - 0.07, p.y), step(kn + 0.03, kn - 0.03, p.y)] }, () => {
    put(m, S('bleg' + k, q, (a, b, c) => smin(cap(a, b, c, [x, top, z], [x + 0.012, kn, kz], k === 22 ? 0.050 : 0.036, 0.024), cap(a, b, c, [x + 0.012, kn, kz], [x, 0.030, hz], 0.024, 0.015), 0.015), [0, -0.01, -0.32], [0.16, 0.44, 0.32], 0.0125, [170, 60, 18], false), H);
    put(m, S('bhand' + k, q, (a, b, c) => smin(cap(a, b, c, [x, 0.022, hz + 0.004], [x, 0.014, hz - 0.052], 0.016, 0.012), ell(a, b, c, x - 0.018, 0.013, hz - 0.022, 0.010, 0.008, 0.014), 0.008), [0, -0.01, hz - 0.09], [0.12, 0.06, hz + 0.05], 0.0085, [70, 30, 10], false), PINK); }));
  m.rig({ k: 24, p: [0.42, -0.21, 0, 0], w: p => [step(-0.20, -0.27, p.z), 0] }, () => {
    put(m, S('bhead', q, (x, y, z) => { let d = smin(ell(x, y, z, 0, 0.500, -0.300, 0.062, 0.062, 0.070), cap(x, y, z, [0, 0.430, -0.230], [0, 0.480, -0.285], 0.046, 0.046), 0.03); return smin(d, ell(x, y, z, 0.066, 0.503, -0.285, 0.010, 0.021, 0.015), 0.010); }, [0, 0.36, -0.42], [0.12, 0.60, -0.17], 0.0115, [420, 130, 34]), H);
    put(m, S('bface', q, (x, y, z) => { let d = ell(x, y, z, 0, 0.494, -0.342, 0.041, 0.046, 0.034); return smin(d, ell(x, y, z, 0, 0.466, -0.376, 0.026, 0.023, 0.026), 0.018); }, [0, 0.42, -0.43], [0.08, 0.56, -0.30], 0.0095, [220, 80, 20]), PINK);
    m.sides(() => { m.ball(0.0165, 0.503, -0.3735, 0.0068, 0.0068, 0.0050, DARK, { seg: 6, rings: 4 }); m.ball(0.0075, 0.477, -0.4005, 0.0030, 0.0022, 0.0020, DARK, { seg: 5, rings: 3 }); }); if (q < 2) m.box(0, 0.4565, -0.3985, 0.026, 0.0028, 0.004, DARK); });
  m.rig({ k: 25, p: [0.60, 0.24, 0, 0], w: [0.6, 0] }, () => m.tube([[0, 0.395, 0.235], [0, 0.440, 0.330], [0, 0.540, 0.385], [0, 0.640, 0.365], [0, 0.685, 0.310]], t => 0.0165 - 0.006 * t, H, { seg: 5, smooth: 3 }));
}
export const MODELS = [
  ['gwala', q => { const m = new Model('gwala', q); human(m, pose({}), { top: 'kurta', bottom: 'pyjama', hair: 'turban', shoe: 'sandal', gamcha: 1, moustache: 3, old: 1, fat: false, build: 0.96, stick: 1, turban: RUST }, { walk: true, top: CREAM, bot: W }); return m; }, { meta: { far: 0.62 } }],
  ['bandar', q => { const m = new Model('bandar', q); monkey(m, q); return m; }, { meta: { far: 0.45 } }],
]; void smax;
