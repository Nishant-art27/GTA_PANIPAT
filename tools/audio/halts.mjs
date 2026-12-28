// Does the voice stop where no comma stands? Looks at every new clip of the voices made on this Mac (record.mjs pack, heard.json) with the ear of the game's own lips (web/js/city/bol.js) and notes it in local/halts.json: file -> 1 or 0.
//   node tools/audio/halts.mjs        record.mjs jobs then asks for another take of these lines
import fs from 'node:fs'; import path from 'node:path'; import { decode } from './measure.mjs'; const ROOT = path.resolve(import.meta.dirname, '../..'), H = ROOT + '/data/work/team/awaaz/local/', { score, hearing } = await import(ROOT + '/web/js/city/bol.js'), F = H + 'halts.json', done = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {}, T0 = Date.now(); let n = 0, left = 0;
for (const q of JSON.parse(fs.readFileSync(H + 'heard.json', 'utf8'))) {
  if (q.f in done) continue; if (Date.now() - T0 > 240000) { left++; continue; } const { x, rate } = decode(H + 'small/' + q.f + '.m4a', 16000), h = hearing({ getChannelData: () => x, sampleRate: rate, duration: x.length / rate }), gaps = score(q.say).L.filter(l => l.gap).length, a = h.on.indexOf(1), b = h.on.lastIndexOf(1), z = h.quiet.filter(q => q[0] > a && q[1] < b).map(q => (q[1] - q[0]) / 100).sort((x, y) => y - x);
  done[q.f] = z.slice(gaps).some(t => t > 0.2) || (z[0] ?? 0) > 0.8 ? 1 : 0; n++;
}
fs.writeFileSync(F, JSON.stringify(done)); const v = Object.values(done); console.log('looked at', n, 'left', left, '| stops in', v.filter(Boolean).length, 'of', v.length);
