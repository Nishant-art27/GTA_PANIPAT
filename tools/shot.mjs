// Screenshot + health check in real (GPU) headless Chrome. At most 2 run at once across all agents; the rest wait in line (first come, first served, PRIO=1 before the others), at most 120 s each. --bench runs alone.
// node tools/shot.mjs out.png "at=50,3816,90&time=night&cam=x,y,z,tx,ty,tz" [--w 1280] [--h 720] [--wait 1500] [--eval "js"] [--bench] [--keys "w:3000,d:500"] [--clip x,y,w,h] | --tour spots.json --dir out [--bench] [--nopic]
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
process.env.RIDE_SAVE ??= path.join(os.tmpdir(), `ride_save_${process.pid}.json`); const { serve } = await import('../server.mjs'); // tests never see or overwrite the owner's saved games
const A = process.argv.slice(2), opt = (n, d) => { const i = A.indexOf('--' + n); return i < 0 ? d : A[i + 1]; }, has = n => A.includes('--' + n);
const [out, query = ''] = A, W = +opt('w', 1280), H = +opt('h', 720), LOCK = path.join(path.dirname(fileURLToPath(import.meta.url)), '.locks'); fs.mkdirSync(LOCK, { recursive: true });
const held = [], need = has('bench') ? 2 : 1, alive = p => { try { process.kill(p, 0); return true; } catch { return false; } };
const free = () => { for (const f of held.splice(0)) try { fs.unlinkSync(f); } catch { /* gone */ } };
// a frame time only counts when nothing else runs: --bench waits for both places in the line, always first 0, then 1
const take = i => { const f = path.join(LOCK, 'slot' + i); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); held.push(f); return true; } catch { let p = 0; try { p = +fs.readFileSync(f, 'utf8').trim() || 0; } catch { return false; /* freed in this very moment */ } if (p && !alive(p)) try { fs.unlinkSync(f); } catch { /* someone else cleaned it */ } return false; } };
// tools/.locks/owner = time in ms until which the owner plays the game on this Mac: one browser at a time and no frame times, so that the game stays smooth for the owner
const owner = () => { try { return Date.now() < +fs.readFileSync(path.join(LOCK, 'owner'), 'utf8'); } catch { return false; } };
// one line for all: PRIO=1 (gate.sh, preview.sh) first, then whoever came first. Only the first of the line may take a place. A run may hold its place for 120 s, --bench too: split longer work
const ticket = path.join(LOCK, `wait-${process.env.PRIO ? 0 : 1}-${Date.now()}-${process.pid}`); fs.writeFileSync(ticket, '');
const first = () => { for (const f of fs.readdirSync(LOCK).filter(f => f.startsWith('wait-')).sort()) { if (f === path.basename(ticket)) return true; if (alive(+f.split('-')[3])) return false; try { fs.unlinkSync(path.join(LOCK, f)); } catch { /* someone else cleaned it */ } } return true; };
const LIMIT = 120, leave = () => { free(); for (const f of [ticket, ...(process.env.RIDE_SAVE.startsWith(os.tmpdir()) ? [process.env.RIDE_SAVE, process.env.RIDE_SAVE + '.old'] : [])]) try { fs.unlinkSync(f); } catch { /* gone */ } };
process.on('exit', leave); for (;;) { const o = owner(); if (need === 2 && o) free(); else if (first()) { if (need === 2) take(held.length); else take(0) || !o && take(1); } if (held.length >= need) break; await new Promise(r => setTimeout(r, 300)); }
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
// 60 single frames after 20 to warm up: the lower quartile counts, everything above it is other work of the Mac
const FRAME = `(() => { window.__bench(20); const t = []; for (let i = 0; i < 60; i++) t.push(window.__bench(1)); return +t.sort((a, b) => a - b)[15].toFixed(1); })()`;
// CHROME=testing takes Chrome for Testing, which keeps running: the normal headless Chrome of this Mac ends by itself after about 31 s. CHROME=/path takes that one, no CHROME = the normal one.
function browserPath() {
  const c = process.env.CHROME; if (!c) return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'; if (c !== 'testing') return c; const d = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  for (const f of (fs.existsSync(d) ? fs.readdirSync(d) : []).filter(f => /^chromium-\d+$/.test(f)).sort((a, b) => b.slice(9) - a.slice(9))) { const p = path.join(d, f, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'); if (fs.existsSync(p)) return p; }
  throw new Error('Chrome for Testing is not installed in ' + d);
}
try { fs.unlinkSync(ticket); } catch { /* gone */ }
const srv = await serve(0), errors = [], t0 = Date.now(); let browser; setTimeout(() => { console.log(JSON.stringify({ failed: `stopped after ${LIMIT} s: others wait in the line, split this run`, errors })); try { browser?.process()?.kill('SIGKILL'); } catch { /* gone */ } process.exit(3); }, LIMIT * 1000).unref();
try {
  browser = await puppeteer.launch({ executablePath: browserPath(), headless: true, dumpio: has('dump'), args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--hide-scrollbars', '--mute-audio', `--window-size=${W},${H}`] });
  const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') errors.push(m.type() + ': ' + m.text().slice(0, 600)); }); page.on('pageerror', e => errors.push('pageerror: ' + String(e.stack || e).slice(0, 600)));
  const born = Date.now(), life = w => errors.push(`${w} after ${((Date.now() - born) / 1000).toFixed(1)} s`); page.on('error', e => life('PAGE CRASH ' + e.message)); page.on('close', () => life('PAGE CLOSED')); page.on('framenavigated', f => { if (f === page.mainFrame() && Date.now() - born > 3000) life('PAGE RELOADED ' + f.url().slice(0, 80)); }); browser.on('disconnected', () => life('BROWSER GONE'));
  await page.goto(`http://localhost:${srv.address().port}/?${query}`, { waitUntil: 'domcontentloaded' });
  let ready = true; await page.waitForFunction('window.__ready===true', { timeout: 45000, polling: 100 }).catch(() => { ready = false; });
  const readyMs = Date.now() - t0;
  for (const k of (opt('keys', '') || '').split(',').filter(Boolean)) { const [n, ms] = k.split(':'); await page.keyboard.down(n); await new Promise(r => setTimeout(r, +ms || 100)); await page.keyboard.up(n); }
  await new Promise(r => setTimeout(r, +opt('wait', 1200)));
  const ev = opt('eval') ? await page.evaluate(opt('eval')) : undefined;
  if (opt('steps')) for (const s of JSON.parse(fs.readFileSync(opt('steps'), 'utf8'))) { for (const k of (s.keys || '').split(',').filter(Boolean)) { const [n, ms] = k.split(':'); await page.keyboard.down(n); await new Promise(r => setTimeout(r, +ms || 100)); await page.keyboard.up(n); } if (s.eval) console.log(s.n ?? '', JSON.stringify(await page.evaluate(s.eval))); await new Promise(r => setTimeout(r, s.wait ?? 0)); if (s.shot) await page.screenshot({ path: s.shot }); } // --steps file.json: [{n, keys: "w:3000", eval: "js", wait: ms, shot: "out.png"}], one after the other in the same browser; what eval gives back is printed
  if (opt('tour')) { // --tour spots.json outDir : many places in one browser; spots = [{n,x,z,h(deg),y?,cam?:[x,y,z,tx,ty,tz],night?:0|1}]
    const dir = opt('dir', 'data/check/tour'); fs.mkdirSync(dir, { recursive: true });
    for (const s of JSON.parse(fs.readFileSync(opt('tour'), 'utf8'))) {
      await page.evaluate(s => { const r = window.__ride, v = (x, y, z) => r.player.pos.clone().set(x, y, z); r.teleport(s.x, s.z, (s.h ?? 0) * Math.PI / 180, s.y ?? 0); r.debugCam = s.cam ? { pos: v(...s.cam.slice(0, 3)), look: v(...s.cam.slice(3)) } : null; if (s.night !== undefined) r.setNight(!!s.night, true); }, s); await new Promise(r => setTimeout(r, 700));
      await page.waitForFunction('window.__ride.chunks.idle', { timeout: 7000, polling: 100 }).catch(() => errors.push('tiles late at ' + s.n)); await new Promise(r => setTimeout(r, 500));
      if (!has('nopic')) await page.screenshot({ path: path.join(dir, s.n + '.jpg'), type: 'jpeg', quality: 82 }); const ms = has('bench') ? await page.evaluate(FRAME) : 0, i = await page.evaluate(() => { const r = window.__ride; return [r.renderer.info.render.calls, r.renderer.info.render.triangles, r.player.pos.toArray().map(v => +v.toFixed(1)).join(' '), r.player.onRoad]; }); console.log(s.n, i.join(' | ') + (ms ? ' | ' + ms + ' ms' : ''));
    }
  }
  if (out && out !== '-') { const c = opt('clip')?.split(',').map(Number); await page.screenshot({ path: out, ...(c && { clip: { x: c[0], y: c[1], width: c[2], height: c[3] } }) }); }
  const st = await page.evaluate(b => { const r = window.__ride, i = r?.renderer.info; return { frameMs: b, draws: i?.render.calls, tris: i?.render.triangles, programs: i?.programs?.length, textures: i?.memory.textures, geoms: i?.memory.geometries, heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6), pos: r?.player.pos.toArray().map(v => +v.toFixed(1)), kmh: Math.round((r?.player.speed || 0) * 3.6), modules: Object.keys(r?.modules || {}).join(',') }; }, has('bench') ? await page.evaluate(FRAME) : undefined);
  console.log(JSON.stringify({ ready, readyMs, ...st, eval: ev, errors: [...new Set(errors)].slice(0, 12) }, null, 1));
} catch (e) { console.log(JSON.stringify({ failed: String(e.stack || e), errors })); process.exitCode = 1; } finally { await browser?.close().catch(() => {}); srv.close(); free(); process.exit(); }
