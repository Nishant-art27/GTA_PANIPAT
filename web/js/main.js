// Boot + frame loop. Every feature lives in its own module; one broken module never stops the others.
import * as THREE from 'three';
import { createCtx } from './core/ctx.js';
import { loadPack, loadJson } from './core/pack.js';
import { Chunks } from './core/chunks.js';
import { Ground } from './core/ground.js';
import { Collision } from './core/collision.js';
import { Edits } from './core/edits.js';
import { createMaterialKit } from './core/materials.js';
import { makeRoom } from './world/landmarks_list.js';
import { createClock } from './city/clock.js';
// [name, file] in create order. update() runs in the same order, except that `bike` updates first.
const MODULES = [['sky', 'sky/sky.js'], ['weather', 'game/weather.js'], ['ground', 'world/groundmesh.js'], ['roads', 'world/roads.js'], ['buildings', 'world/buildings.js'], ['shops', 'world/shops.js'], ['trees', 'world/trees.js'],
  ['infra', 'world/infra.js'], ['landmarks', 'world/landmarks.js'], ['underdeck', 'world/underdeck.js'], ['vikas', 'world/vikasnagar.js'], ['gates', 'world/gates.js'], ['lights', 'sky/streetlights.js'], ['bike', 'bike/bike.js'], ['traffic', 'traffic/traffic.js'], ['street', 'world/street.js'], ['audio', 'bike/audio.js'], ['sound', 'city/sound.js'], ['inside', 'game/inside.js'], ['school', 'game/school.js'], ['ghar', 'game/ghar.js'], ['moments', 'city/moments.js'], ['daring', 'game/daring.js'], ['ui', 'ui/ui.js'], ['talk', 'city/talk.js'], ['money', 'game/money.js'], ['phone', 'ui/phone.js'], ['jobs', 'game/jobs.js'], ['police', 'game/police.js'], ['jhagda', 'game/jhagda.js'], ['radio', 'city/radio.js'], ['naach', 'city/naach.js'], ['patakhe', 'city/patakhe.js'], ['chappal', 'city/chappal.js'], ['jhola', 'game/jhola.js'], ['khana', 'game/khana.js'], ['darshan', 'game/darshan.js'], ['race', 'game/race.js'], ['dukaan', 'game/dukaan.js'], ['asar', 'game/dukaan_asar.js'], ['gharlist', 'game/dukaan_ghar.js'], ['sar', 'game/dukaan_sar.js'], ['sewa', 'game/dukaan_sewa.js'], ['mez', 'game/dukaan_mez.js'], ['raunak', 'game/dukaan_raunak.js'], ['save', 'game/save.js'], ['intro', 'game/intro.js']];
MODULES.push(['tune', 'game/sangeet.js']); // the music of the game and its places
MODULES.push(['nazar', 'traffic/nazar.js']); // is everybody really in the picture?
MODULES.push(['kahani', 'game/kahani.js']); // the story of Balli: missions, each opens the next
MODULES.push(['gangfilm', 'game/gang_film.js']); // arrivals like in a film
MODULES.push(['ghadi', 'game/ghadi.js']); // the black SUV: doors, windows, who sits in it
MODULES.push(['hathiyar', 'game/hathiyar.js']); // weapons of the player and the one way everybody shoots (data/work/flow/GANG_API.md)
MODULES.push(['khel', 'game/khel.js']); // games and favours in the street (a line of its own: several terminals work on this file)
MODULES.push(['ladai', 'game/ladai.js'], ['gang', 'game/gang.js'], ['wanted', 'game/wanted.js'], ['raid', 'game/gang_raid.js'], ['bhagdad', 'game/bhagdad.js']); // fights, his four men and the yards of the gangs, the wanted level (data/work/flow/GANG_API.md)
const ctx = window.__ride = createCtx(document.getElementById('gl')), P = ctx.params;
const boot = document.getElementById('boot'), say = (m, f = 0) => { document.getElementById('bootmsg').textContent = m; ctx.events.emit('boot', { msg: m, frac: f }); };
const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
const optional = p => p.catch(e => (console.info('optional data missing:', e.message), null));
const EARLY = new Set(['roads', 'flyover', 'buildings']); // layers of tiles that workers build from the map data alone
async function start() {
  say('Loading Panipat map data…', 0.05);
  const skip = new Set((P.get('skip') || '').split(',')), files = new Map(MODULES.filter(([n]) => !skip.has(n)).map(([n, f]) => [n, import('./' + f)])); for (const f of files.values()) f.catch(() => {}); // all scripts at once while the map loads; one that fails is reported below
  const before = import('./game/save.js').then(m => m.early(ctx)).catch(() => null); // the ride goes on where it stopped: that place has to be known before the first street is built
  const [meta, roads, buildings, places, areas, nature, lights, saved] = await Promise.all([json('data/meta.json'), loadJson('data/roads.json.gz'), loadPack('data/buildings.pack.gz'), json('data/places.json'), json('data/areas.json'),
    optional(loadPack('data/nature.pack.gz')), optional(loadPack('data/lights.pack.gz')), before]);
  Object.assign(ctx.data, { meta, roads, buildings, places, areas, nature, lights });
  const byB = ctx.data.placesByBuilding = new Map(); places.forEach(p => { if (p.b >= 0) (byB.get(p.b) ?? byB.set(p.b, []).get(p.b)).push(p); });
  say('Building the city…', 0.35);
  const gone = makeRoom(ctx.data); ctx.edits = new Edits(ctx.events); await ctx.edits.load();
  ctx.mat = createMaterialKit(ctx); ctx.chunks = new Chunks(ctx); ctx.ground = new Ground(roads); ctx.collision = new Collision(buildings); gone.forEach(i => ctx.collision.disabled.add(i));
  const at = (saved ? null : lost.at()) ?? P.get('at')?.split(',').map(Number), s = meta.spawn, me = saved?.me; ctx.saved = saved; // ?at=x,z,headingDegrees[,y]
  ctx.player.pos.set(at?.[0] ?? me?.x ?? s.x, at?.[3] ?? me?.y ?? s.y ?? 0, at?.[1] ?? me?.z ?? s.z); ctx.player.heading = at ? (at[2] || 0) * Math.PI / 180 : me?.h ?? s.heading;
  if (P.has('cam')) { const c = P.get('cam').split(',').map(Number); ctx.debugCam = { pos: new THREE.Vector3(c[0], c[1], c[2]), look: new THREE.Vector3(c[3], c[4], c[5]) }; }
  createClock(ctx); if (Number.isFinite(saved?.hour) && !ctx.clock.fixed) ctx.clock.set(saved.hour); // the time of day: ?time=day | night | 18:10 stops it, otherwise a day takes 48 minutes
  const early = setInterval(() => ctx.chunks.update(ctx.debugCam ? ctx.debugCam.pos : ctx.player.pos, 0.05, EARLY), 50); // the streets around the rider are built while the other modules still load
  for (const f of files.values()) f.then(m => m.prepare?.(ctx)).catch(() => {}); // a module may read its pictures and start its workers now, while the ones before it are created; create() waits for them and reports what went wrong
  for (const [i, [name]] of MODULES.entries()) {
    if (skip.has(name)) continue; say(`Preparing ${name}…`, 0.4 + 0.5 * i / MODULES.length);
    try { ctx.modules[name] = await (await files.get(name)).create(ctx) || {}; }
    catch (e) { (/Failed to fetch dynamically imported|error loading dynamically/i.test(e.message) ? console.info : console.error)(`module ${name}:`, e.message, e.stack); }
    if (name === 'bike') shaders(); // the headlight was the last lamp: from now on every shader has its final form
  }
  shadowKinds(); shaders();
  clearInterval(early); resize(); addEventListener('resize', resize); last = performance.now(); requestAnimationFrame(loop);
  const t0 = performance.now(); // hide the loading screen once the streets around the rider exist
  const there = () => ctx.chunks.idle && Object.values(ctx.modules).every(m => typeof m.idle !== 'function' || m.idle());
  const poll = setInterval(() => { if ((there() && frames > 10 && calm >= 15) || performance.now() - t0 > 12000) { clearInterval(poll); boot.classList.add('done'); window.__ready = true; ctx.events.emit('ready'); } }, 60);
}
/** Things that only appear later (signs of landmarks, parks): a module hands over a tiny sample with ctx.warm(mesh) while it is created. It is drawn behind the loading screen and goes some seconds later, so the ride does not stop for a shader when the first real one comes */
const samples = new THREE.Group(); samples.name = 'samples'; ctx.scene.add(samples); ctx.warm = m => { m.frustumCulled = false; samples.add(m); };
ctx.events.on('ready', () => setTimeout(() => { ctx.scene.remove(samples); samples.traverse(m => m.geometry?.dispose()); samples.clear(); }, 7000)); // the sky module compiles once more 4 s after the start
/** A shader stays once it is there. three.js throws it away with the last material that uses it, and the next sign of a landmark would have it compiled again in the middle of the ride */
const kept = new Set(); function keep() { const all = ctx.renderer.info.programs; if (all.length !== kept.size && kept.size < 400) for (const p of all) if (!kept.has(p)) { kept.add(p); p.usedTimes++; } }
/** three.js draws all shadows with one material and looks its shader up again whenever the kind of object changes (plain, instanced, batched, with bones): 28 times in every frame. So every kind has its own */
function shadowKinds() {
  const own = {}; ctx.scene.traverse(o => { if (!o.castShadow || o.customDepthMaterial || !(o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh)) return; const m = o.material; if (Array.isArray(m) || m.alphaMap || m.alphaTest > 0 || m.displacementMap || m.alphaToCoverage) return; // these get their own from three.js
    o.customDepthMaterial = own[o.isBatchedMesh ? o.uuid : o.isSkinnedMesh ? 'bones' : o.instanceColor ? 'colour' : 'plain'] ??= new THREE.MeshDepthMaterial(); });
}
/** compiles what the scene needs side by side in the background, otherwise the first picture stops for each shader one after the other */
function shaders() { const r = ctx.renderer, to = ctx.modules.sky?.post?.main, was = r.getRenderTarget(); if (!to) return; r.setRenderTarget(to); r.compileAsync(ctx.scene, ctx.camera).catch(() => {}); r.setRenderTarget(was); }
function resize() { const q = ctx.settings.quality, max = q === 'low' ? 1 : q === 'medium' ? 1.25 : 1.5; ctx.renderer.setPixelRatio(Math.min(devicePixelRatio, max)); ctx.renderer.setSize(innerWidth, innerHeight, false); ctx.camera.aspect = innerWidth / innerHeight; ctx.camera.updateProjectionMatrix(); ctx.events.emit('resize'); }
ctx.resize = resize;
let last = 0, frames = 0, calm = 0; // calm: frames in a row without a hitch, the loading screen stays until the ride runs smoothly
function step(dt) {
  frames++; const u = ctx.uniforms; u.uTime.value += dt; ctx.clock.step(dt);
  const M = ctx.modules, run = (n, m) => { if (!m?.update || m.dead) return; try { m.update(dt); m.errs = 0; } catch (e) { m.errs = (m.errs || 0) + 1; if (m.errs === 1) console.error(`update ${n}:`, e); if (m.errs > 120) m.dead = true; } };
  run('bike', M.bike);
  if (ctx.debugCam) { ctx.camera.position.copy(ctx.debugCam.pos); ctx.camera.lookAt(ctx.debugCam.look); }
  for (const n in M) if (n !== 'bike') run(n, M[n]);
  ctx.chunks.update(ctx.debugCam ? ctx.debugCam.pos : ctx.player.pos, dt);
  ctx.render(dt); keep();
}
function loop(now) { requestAnimationFrame(loop); const raw = (now - last) / 1000; if (raw <= 0) return; last = now; calm = raw < 0.045 ? calm + 1 : 0; if (window.__pause) return; const dt = Math.min(0.05, raw); if (raw > 0) { ctx.stats.ms += (raw * 1000 - ctx.stats.ms) * 0.05; ctx.stats.fps = 1000 / ctx.stats.ms; } step(dt); }
// tools/shot.mjs uses this: real cost of a frame (CPU + GPU), not capped by the display
window.__bench = (n = 40) => { window.__pause = true; const gl = ctx.renderer.getContext(), px = new Uint8Array(4), a = performance.now(); for (let i = 0; i < n; i++) { step(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } const ms = (performance.now() - a) / n; window.__pause = false; last = performance.now(); return ms; };
// The Mac can take the graphics card away from the page (driver reset, long sleep). The arrays of streets and houses are gone from memory once they are uploaded, so the page loads again and the ride goes on at the same place; after a second loss it waits until 30 s have passed since the last time.
const lost = { key: 'panipat-lost', read() { try { return JSON.parse(sessionStorage.getItem(this.key)); } catch { return null; } }, at() { const b = this.read(); return b && Date.now() - b.t < 20000 ? b.at : null; } };
ctx.canvas.addEventListener('webglcontextlost', () => { const p = ctx.player, now = Date.now(), wait = Math.min(30000, Math.max(400, (lost.read()?.t ?? 0) + 30000 - now)); try { sessionStorage.setItem(lost.key, JSON.stringify({ t: now + wait, at: [p.pos.x, p.pos.z, p.heading * 180 / Math.PI, p.pos.y].map(v => +v.toFixed(2)) })); } catch { /* private window: starts at the usual place */ } setTimeout(() => location.reload(), wait); }, { once: true });
start().catch(e => { console.error('boot failed', e); say('Could not start: ' + e.message); });
