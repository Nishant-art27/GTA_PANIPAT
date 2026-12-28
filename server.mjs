// Local server for Panipat Ride. Listens on this computer only. `node server.mjs [port]`
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(process.env.RIDE_ROOT || path.join(HERE, 'web')), EDITS = path.resolve(process.env.RIDE_EDITS || path.join(HERE, 'web', 'data', 'edits.json')), SAVE = path.resolve(process.env.RIDE_SAVE || path.join(HERE, 'data', 'save', 'save.json')); // also when RIDE_ROOT serves the preview copy
const FILES = { '/api/edits': EDITS, '/api/save': SAVE }; // corrections of the city | saved games (the state before the last save stays beside it as save.json.old)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.pack': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream', '.exr': 'application/octet-stream', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ktx2': 'image/ktx2' };
export function serve(port = 0) {
  const srv = http.createServer((q, r) => {
    const url = new URL(q.url, 'http://x'), send = (c, b, t = 'text/plain') => { r.writeHead(c, { 'Content-Type': t }); r.end(b); };
    const host = (q.headers.host || '').split(':')[0]; if (host !== 'localhost' && host !== '127.0.0.1') return send(403, 'local only');
    const own = FILES[url.pathname]; if (own) {
      if (q.method === 'GET' && own === SAVE) { const whole = f => { try { const b = fs.readFileSync(f, 'utf8'); return JSON.parse(b) && b; } catch { return null; } }; return send(200, whole(own) ?? whole(own + '.old') ?? '{}', 'application/json'); } // a file that broke off in the middle: the state before it
      if (q.method === 'GET') return fs.readFile(own, (e, b) => send(200, e ? '{}' : b, 'application/json'));
      // only our own page may write: another website cannot send this content type + origin without permission
      if (q.method !== 'POST' || !/^application\/json/.test(q.headers['content-type'] || '') || (q.headers.origin && new URL(q.headers.origin).host !== q.headers.host)) return send(403, 'no');
      let n = 0; const parts = []; q.on('data', d => { n += d.length; if (n > 5e6) { send(413, 'too big'); q.destroy(); } else parts.push(d); });
      return q.on('end', () => { try { const s = JSON.stringify(JSON.parse(Buffer.concat(parts).toString()), null, 1); fs.mkdirSync(path.dirname(own), { recursive: true }); fs.writeFileSync(own + '.tmp', s); if (own === SAVE && fs.existsSync(own)) fs.renameSync(own, own + '.old'); fs.renameSync(own + '.tmp', own); send(200, '{"ok":true}', 'application/json'); } catch (e) { send(400, 'bad json'); } });
    }
    let f = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname))); if (f !== ROOT && !f.startsWith(ROOT + path.sep)) return send(403, 'no');
    if (url.pathname.endsWith('/')) f = path.join(f, 'index.html');
    fs.stat(f, (e, s) => { if (e || !s.isFile()) return send(404, 'not found'); r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Content-Length': s.size, 'Cache-Control': 'no-cache', 'Last-Modified': s.mtime.toUTCString() }); fs.createReadStream(f).pipe(r); });
  });
  return new Promise((ok, no) => { srv.once('error', no); srv.listen(port, '127.0.0.1', () => ok(srv)); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let p = +process.argv[2] || 8420, srv; for (let i = 0; i < 10 && !srv; i++) try { srv = await serve(p + i); } catch (e) { if (e.code !== 'EADDRINUSE') throw e; }
  console.log(`Panipat Ride: http://localhost:${srv.address().port}/`);
}
