// What nobody of us can hear, measured: decodes a sound with afconvert and says length, peak, loudness (LUFS after ITU-R BS.1770, one number for the whole), silence at both ends, share above 5 kHz.
//   node tools/audio/measure.mjs file ...      or  import { decode, measure } from './measure.mjs'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
export function decode(file, rate = 48000) {
  const t = path.join(fs.mkdtempSync(os.tmpdir() + '/ton-'), 'a.wav'); execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEF32@${rate}`, '-c', '1', file, t], { stdio: 'pipe' }); const b = fs.readFileSync(t); fs.rmSync(path.dirname(t), { recursive: true });
  let p = 12; while (b.toString('latin1', p, p + 4) !== 'data') p += 8 + b.readUInt32LE(p + 4) + (b.readUInt32LE(p + 4) & 1); const n = Math.min(b.readUInt32LE(p + 4), b.length - p - 8) >> 2, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = b.readFloatLE(p + 8 + 4 * i); return { x, rate };
}
const biquad = (x, b0, b1, b2, a1, a2) => { const y = new Float32Array(x.length); let u = 0, v = 0, p = 0, q = 0; for (let i = 0; i < x.length; i++) { const s = x[i], o = b0 * s + b1 * u + b2 * v - a1 * p - a2 * q; v = u; u = s; q = p; p = o; y[i] = o; } return y; };
export function measure({ x, rate }) {
  if (rate !== 48000) throw new Error('48000 please'); let peak = 0; for (const s of x) { const a = Math.abs(s); if (a > peak) peak = a; }
  const y = biquad(biquad(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585), 1, -2, 1, -1.99004745483398, 0.99007225036621), W = 19200, H = 4800, P = []; for (let a = 0; a + W <= y.length || a === 0; a += H) { let e = 0; const n = Math.min(W, y.length - a); for (let i = a; i < a + n; i++) e += y[i] * y[i]; P.push(e / n); }
  const L = e => -0.691 + 10 * Math.log10(e + 1e-12), mean = l => l.reduce((a, b) => a + b, 0) / (l.length || 1), one = P.filter(e => L(e) > -70), two = one.filter(e => L(e) > L(mean(one)) - 10), th = peak * 0.02; let a = 0, b = x.length - 1; while (a < b && Math.abs(x[a]) < th) a++; while (b > a && Math.abs(x[b]) < th) b--;
  let hi = 0, all = 0, l = 0; const k = 1 - Math.exp(-2 * Math.PI * 5000 / rate); for (const s of x) { l += k * (s - l); hi += (s - l) ** 2; all += s * s; }
  const r = v => Math.round(v * 100) / 100; return { secs: r(x.length / rate), peak: r(peak), lufs: r(two.length ? L(mean(two)) : -99), from: r(a / rate), to: r((x.length - 1 - b) / rate), bright: r(hi / (all || 1)) };
}
if (import.meta.url === 'file://' + process.argv[1]) for (const f of process.argv.slice(2)) console.log(path.basename(f), JSON.stringify(measure(decode(f))));
