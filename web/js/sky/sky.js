// Sky, sun, night light, haze and the picture itself. Per frame: update() places the light and refreshes the light map, ctx.render() (sky_post.js) draws.
import * as THREE from 'three';
import { AIR, SUN_DIR, sunColor } from './sky_glsl.js';
import { DAY, EVENING } from '../city/clock.js';
import { SkyDome } from './sky_dome.js';
import { SunShadow } from './sky_shadow.js';
import { Post } from './sky_post.js';
const { smoothstep, lerp } = THREE.MathUtils;
/** Keeps the frame rate: measures what the picture costs the GPU and lowers the inner resolution (never the size of the window) when it is too much. */
class Governor {
  constructor(ctx, post) { this.ctx = ctx; this.post = post; this.gl = ctx.renderer.getContext(); this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.wait = []; this.frame = 0; this.gpu = 0; this.age = -3; this.t = 0; this.up = -99; this.hold = 0; this.min = 0.6; this.ms = 16.7; this.last = 0; this.last2 = 0; this.armed = false; this.on = !navigator.webdriver || ctx.params.has('dyn'); }
  begin() { this.live = !!this.ext && this.armed && this.wait.length < 3 && this.frame++ % 5 === 0 && !this.gl.getQuery(this.ext.TIME_ELAPSED_EXT, this.gl.CURRENT_QUERY); if (this.live) { this.q = this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); } }
  end(dt) {
    const { gl, ext } = this, now = performance.now(), raw = now - this.last; this.last = now; this.t += dt; this.ms += (Math.min(raw, 34) - this.ms) * 0.04; // one hitch (a new street arriving) is not a slow picture
    if (this.live) { gl.endQuery(ext.TIME_ELAPSED_EXT); this.wait.push(this.q); this.live = false; }
    while (this.wait.length && gl.getQueryParameter(this.wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.wait.shift(), ok = !gl.getParameter(ext.GPU_DISJOINT_EXT), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); if (ok && ms < 500) this.gpu = this.gpu ? lerp(this.gpu, ms, 0.2) : ms; }
    const { stats } = this.ctx; stats.gpu = this.gpu; if (!this.on || !dt || !this.armed || document.hidden) return; this.age += dt; if (this.age < 1) return; this.age = 0.5;
    // Apple GPUs slow their clock down when there is little to do, so a long GPU time alone means nothing: act only when pictures are really late
    // Only the number of pixels changes. Never the edge smoothing: that would rebuild every pipeline, a stop of half a second in the middle of a ride.
    const P = this.post, gpu = ext ? this.gpu : this.ms * 0.72, late = this.ms > 18.6 && gpu > 8; let s = P.scale;
    if (late) { s = Math.max(this.min, s * Math.max(0.8, Math.min(0.93, Math.sqrt(12.5 / gpu)))); if (this.t - this.up < 8) this.hold = this.t + 40; }
    else if (s < 1 && this.ms < 17.3 && this.t > this.hold && (gpu * 1.25 < 14 || this.t - this.last2 > 6)) { s = Math.min(1, s * 1.12); this.up = this.t; }
    s = Math.round(s * 40) / 40; if (s !== P.scale) { P.scale = s; P.resize(); this.last2 = this.t; this.gpu = 0; this.ms = 16.7; this.age = late ? -0.8 : -2; }
  }
}
export async function create(ctx) {
  const { scene, camera, renderer, mat } = ctx; if (renderer.extensions.has('EXT_clip_control') && ctx.params.get('rev') !== '0') renderer.state.buffers.depth.setReversed(true); // 0.15 m to 6 km without z-fighting
  renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false; mat.enableAO();
  const post = new Post(ctx, mat.light), dense = () => Math.min(devicePixelRatio, 1.5) >= 1.25 && ctx.settings.quality !== 'ultra' ? 2 : 4, shadow = new SunShadow(ctx, post.q.shadow), sun = shadow.sun, dome = new SkyDome(ctx), gov = new Governor(ctx, post), clock = ctx.clock, expo = post.k.exposureDay; let seen = 9;
  if (post.maxSamples !== dense()) { post.maxSamples = dense(); post.resize(true); } // a dense screen needs less edge smoothing
  scene.fog = new THREE.Fog(0xffffff, AIR.dayDensity, 0); await dome.load(); mat.height.start();
  const place = now => { // everything that follows the clock: where the sun is and what it does to the light, the haze and the sky. The lamps come up while it is dusk.
    const n = ctx.night, y = SUN_DIR.y, h = clock.h, air = AIR.dayDensity * (1 + 1.1 * Math.exp(-(((h - 7.4) / 1.2) ** 2))), f = scene.fog; // winter mornings are hazy here
    sunColor(y, sun.color); sun.intensity = smoothstep(y, -0.012, 0.035); shadow.turn(); f.color.r = SUN_DIR.x; f.color.g = y; f.color.b = SUN_DIR.z; f.near = lerp(air, AIR.nightDensity, n); f.far = n; // the colour of the fog carries the direction to the sun, see sky_glsl.js
    const low = 1 - smoothstep(y, -0.02, 0.40); post.k.exposureDay = expo * (1 + 1.55 * low); if (Math.abs(y - seen) > 0.06) post.snap = 20; seen = y; dome.update(n, h, air, now); // eyes open up when the sun is low
  };
  for (const h of [EVENING, 18.3, DAY, clock.h]) { clock.put(h); place(true); post.render(); } mat.light.warm(); // compile day and night now, so that the first toggle does not stutter
  ctx.render = (dt = 0) => { gov.begin(); try { post.render(dt); } finally { gov.end(dt); } };
  ctx.events.on('resize', () => post.resize()); ctx.events.on('quality', () => { if (post.level === ctx.settings.quality) return; post.scale = 1; post.maxSamples = dense(); post.setQuality(ctx.settings.quality); shadow.setSize(post.q.shadow); });
  const compile = () => { const old = renderer.getRenderTarget(); renderer.setRenderTarget(post.main); renderer.compileAsync(scene, camera).catch(() => {}); renderer.setRenderTarget(old); }; // first drawing of a material costs up to 0.1 s (pipeline states), so look round once while the loading screen fades instead of stuttering at the first corner
  const lookRound = () => {
    const cam = camera.clone(), old = renderer.getRenderTarget(), now = clock.h, hidden = []; cam.fov = 100; cam.aspect = 1.6; cam.updateProjectionMatrix();
    for (const h of [ctx.night > 0.5 ? DAY : EVENING, now]) { // the other time of day first: lamp glows, beams and shadows are drawn once before anybody can see it
      clock.put(h); place(true); const n = ctx.night; for (const k of ['lights', 'infra', 'shops', 'landmarks', 'vikas', 'buildings', 'trees']) try { ctx.modules[k]?.update?.(1 / 60); } catch { /* reported by the main loop */ }
      mat.light.update(camera.position, n, mat.height); scene.traverse(o => { if (o.material && !o.visible) { o.visible = true; hidden.push(o); } });
      for (let i = 0; i < 4; i++) { cam.rotation.set(0, i * Math.PI / 2, 0); cam.updateMatrixWorld(); renderer.setRenderTarget(post.main); renderer.render(scene, cam); } shadow.warm = 1; renderer.setRenderTarget(post.main); renderer.render(scene, camera);
      for (const o of hidden.splice(0)) o.visible = false;
    }
    renderer.setRenderTarget(old);
  };
  let early = 0; ctx.events.on('ready', () => { early = -1; lookRound(); compile(); setTimeout(() => { gov.armed = true; gov.ms = 16.7; }, 2500); shadow.warm = 3; setTimeout(() => { compile(); shadow.warm = 3; }, 4000); });
  return { dome, shadow, post, gov, update() { if (early >= 0 && ++early % 15 === 0) compile(); const n = ctx.night; place(false); mat.height.update(camera.position); mat.light.update(camera.position, 1.75 * smoothstep(n, 0.25, 0.95), mat.height); } };
}
