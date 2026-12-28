// The weather over the city: clear, cloudy, light rain, heavy rain, storm, fog. weather_state.js holds the numbers, this file hands them on:
//   light   sky/sky.js places sun, haze and exposure anew in every frame; this module runs right after it and changes those values, so there is one sky and one light. With clear weather it changes nothing.
//   street  uCityWet = wet, pool, rain, lightning (core/materials.js), grip = core/physics.js, mirror image and drops = weather_view.js, sound = weather_sound.js.
//   others  ctx.weather = { rain, wet, pool, fog, cloud, wind, storm, dim (all 0 .. 1), kind, auto, roof }. dim = how dark it feels, drivers put their lights on from about 0.35. Event 'weather' (kind) when it begins to change.
// ?weather=clear|cloudy|light|heavy|storm|fog fixes it. With ?time= (pictures, checks) it is clear unless ?weather= says otherwise. Without both: what was chosen in the settings, at first by itself.
import * as THREE from 'three';
import { AIR } from '../sky/sky_glsl.js';
import * as PHYSICS from '../core/physics.js';
import { store } from '../ui/store.js';
import { KINDS, WeatherState, isKind } from './weather_state.js';
import { Mirror, RainView } from './weather_view.js';
import { WeatherSound } from './weather_sound.js';
import { createLightQuality } from './light_quality.js';
const { smoothstep, lerp, clamp } = THREE.MathUtils, STEP = 64;
/** soft patches of cloud that repeat without a seam: r = big ones, g = finer ones. 256 x 256, made once */
function cloudTexture() {
  const N = 256, d = new Uint8Array(N * N * 4), hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const layer = (per0, oct, seed) => { const f = new Float32Array(N * N); let amp = 1, sum = 0; for (let o = 0; o < oct; o++) { const per = per0 << o, cell = N / per, G = new Float32Array(per * per); for (let i = 0; i < G.length; i++) G[i] = hash(i % per, i / per | 0, seed + o); for (let y = 0; y < N; y++) { const v = y / cell, j = v | 0, b = v - j, w = b * b * (3 - 2 * b), j0 = j % per * per, j1 = (j + 1) % per * per; for (let x = 0; x < N; x++) { const u = x / cell, i = u | 0, a = u - i, s = a * a * (3 - 2 * a), i0 = i % per, i1 = (i + 1) % per, p = G[j0 + i0] + (G[j0 + i1] - G[j0 + i0]) * s, q = G[j1 + i0] + (G[j1 + i1] - G[j1 + i0]) * s; f[y * N + x] += (p + (q - p) * w) * amp; } } sum += amp; amp *= 0.52; } let lo = 1e9, hi = -1e9; for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; } return f.map(v => (v - lo) / (hi - lo)); };
  const a = layer(4, 6, 1), b = layer(8, 5, 40); for (let i = 0; i < N * N; i++) { d[4 * i] = a[i] * 255; d[4 * i + 1] = b[i] * 255; d[4 * i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export async function create(ctx) {
  const W = new WeatherState(), n = W.now, P = ctx.params, p = ctx.player, sky = ctx.modules.sky, dome = sky?.dome, post = sky?.post, wetU = ctx.mat.uniforms.uCityWet.value, view = new RainView(ctx), sound = new WeatherSound(ctx), drift = new THREE.Vector2(0.13, 0.41);
  const expoN = post?.k.exposureNight ?? 1.8, glow = post?.k.glow ?? 0.26, vivid = post?.k.vivid ?? 1, strikes = { wait: 5, t: -1, power: 0, x: 0, z: 0 }; let mirror = null, roof = 0, car = 0, look = 0, dark = false, lit = false, was = 0, snap = false, spray = 0, flash = 0, effects = 'full';
  if (dome) { dome.u.tCloud.value = cloudTexture(); mirror = new Mirror(ctx, view); } sound.prepare();
  const want = P.get('weather'), kept = store.flag('weather'); if (isKind(want)) W.go(want, 0); else if (want === 'auto') W.choose('auto'); else if (!ctx.clock?.fixed) { if (isKind(kept)) W.go(kept, 0); else W.choose('auto'); }
  const setEffects = v => { effects = v === 'calm' || v === 'off' ? v : 'full'; const q = ctx.settings.quality === 'low' ? 0.5 : ctx.settings.quality === 'medium' ? 0.75 : 1; view.amount = effects === 'off' ? 0 : effects === 'calm' ? 0.4 * q : q; }; setEffects(store.flag('effects'));
  ctx.events.on('quality', () => setEffects(effects)); ctx.events.on('ready', () => mirror?.warm());
  const api = ctx.weather = { get rain() { return n.rain; }, get wet() { return W.wet; }, get pool() { return W.pool; }, get fog() { return clamp(n.fog / KINDS.fog.fog, 0, 1); }, get cloud() { return n.cloud; }, get wind() { return n.wind; }, get storm() { return n.storm; }, get dim() { return W.dim; }, get kind() { return W.kind; }, get auto() { return W.auto; }, get roof() { return roof; }, get effects() { return effects; }, get flash() { return flash; }, KINDS, state: W, view, sound, mirror, quality: createLightQuality(ctx),
    /** 'auto' or a kind. seconds: how long the change takes, 0 = at once */
    choose(v, seconds = 9) { if (v !== 'auto' && !isKind(v)) return false; W.choose(v, seconds); if (seconds <= 0) snap = true; ctx.events.emit('weather', W.kind); return true; },
    /** the rider's choice in the settings: also remembered */
    set(v) { if (!api.choose(v)) return false; store.flag('weather', v); return true; },
    setEffects(v) { setEffects(v); store.flag('effects', effects); }, /** the next lightning comes now (only in a storm) */ strike() { strikes.wait = 0; }, save: () => W.save(), load(o) { const ok = W.load(o); if (ok) snap = true; return ok; } };
  /** height of the shelter, hall, porch or petrol pump canopy above (x, z), 0 = none */
  api.roofAt = (x, z) => ctx.mat.height?.roofAt?.(x, z) ?? 0;
  /** does it stay dry at this place when it rains? */
  api.covered = (x, y, z) => { if (ctx.collision.buildingAt(x, z) >= 0 || api.roofAt(x, z) > y + 1.9) return true; let r = false; ctx.ground.each(x, z, (i, sy, d) => { if (sy > y + 1.9 && d < ctx.ground.edges[i].w / 2 + 0.3) r = true; }, 1); return r; };
  /** is there something above the head? Decks of flyovers, houses and open roofs, a few times a second */
  function cover() { const { x, y, z } = ctx.camera.position; let r = ctx.modules.inside?.now ? 1 : 0; if (!r && y < 30) { ctx.ground.each(x, z, (i, sy, d) => { if (sy > y + 1.6 && d < ctx.ground.edges[i].w / 2 + 0.4) r = 0.75; }, 1); if (!r && y < 3.4 && ctx.collision.buildingAt(p.pos.x, p.pos.z) >= 0) r = 0.9; if (!r && api.roofAt(p.pos.x, p.pos.z) > p.pos.y + 1.9) r = 0.75; } return r; }
  function lightning(dt, k) {
    if (n.storm > 0.35 && effects !== 'off') { strikes.wait -= dt * n.storm; if (strikes.wait <= 0) { strikes.wait = 6 + Math.random() * 13; const c = ctx.camera, h = Math.atan2(-c.matrixWorld.elements[8], c.matrixWorld.elements[10]), a = h + (Math.random() < 0.7 ? (Math.random() - 0.5) * 1.5 : Math.random() * 6.283), D = 700 + 3300 * Math.random() ** 1.3, x = c.position.x + Math.sin(a) * D, z = c.position.z - Math.cos(a) * D; strikes.power = clamp(1.25 - D / 4600, 0.35, 1); strikes.x = Math.sin(a); strikes.z = -Math.cos(a); sound.strike(D, Math.sin(a - h)); if (effects === 'full') { strikes.t = 0; if (Math.random() < 0.72) view.strike(x, z, strikes.power); } } }
    // two or three quick pulses, at most one strike in six seconds: enough to see it, not enough to flicker
    if (strikes.t >= 0) { strikes.t += dt; const t = strikes.t; flash = strikes.power * (Math.exp(-t * 16) + (t > 0.13 ? 0.8 * Math.exp(-(t - 0.13) * 13) : 0) + (t > 0.30 ? 0.35 * Math.exp(-(t - 0.30) * 7) : 0)); if (t > 1.1) { strikes.t = -1; flash = 0; } } else flash = 0; return flash;
  }
  api.update = dt => {
    W.step(dt, ctx.clock?.h ?? 14.5); const k = Math.round(n.cloud * STEP) / STEP, N = ctx.night; look -= dt; if (look <= 0) { look = 0.3; api.above = cover(); } roof += ((api.above ?? 0) - roof) * (1 - Math.exp(-dt * 5)); const V = ctx.modules.bike?.vehicle; car += ((V && V.S?.how === 'door' && V.type !== 'auto' ? 1 : 0) - car) * (1 - Math.exp(-dt * 6));
    const fl = lightning(dt, k); wetU.set(W.wet, W.pool, n.rain, fl * lerp(0.30, 0.62, ctx.night)); if (PHYSICS.ROAD) PHYSICS.ROAD.wet = W.wet; if (ctx.modules.trees?.wind) { const g = 0.72 + 1.75 * n.wind; ctx.modules.trees.wind.value.set(0.8 * g, 0.6 * g); }
    if (dome) { // ---- light. Every value below was set by sky.update() a moment ago in this frame, or is written as base and weather together
      const f = ctx.scene.fog, air = f.near, nightAir = AIR.nightDensity + n.fog; if (k > 0) ctx.sun.intensity *= 1 - smoothstep(k, 0.02, 0.42); f.near = air + n.fog; f.far = N + 2 * Math.round(k * STEP);
      const up = n.fog * lerp(0.20, 1, smoothstep(n.fog, 0.004, 0.016)); dome.u.uAir.value.x += up; dome.u.uAir.value.y = dome.su.uAir.value = AIR.nightDensity + up; /* rain hides the street, not the clouds above it; fog hides both */ if (k > 0) { dome.su.uShow.value *= 1 - smoothstep(k, 0, 0.36); if (dome.su.uShow.value <= 0) dome.stars.visible = false; }
      const s = 0.0011 + 0.0062 * n.wind; drift.x = (drift.x + dt * s * 0.83) % 40; drift.y = (drift.y + dt * s * 0.55) % 40; dome.u.uCloud.value.set(k, drift.x, drift.y, 0); dome.cloud = k; dome.u.uFlash.value.set(strikes.x * 0.94, 0.34, strikes.z * 0.94, fl * (0.9 + 0.25 * N));
      const eye = smoothstep(k, 0, 0.6); post.k.exposureDay *= (1 + 1.05 * eye + 0.20 * smoothstep(k, 0.6, 1)) * (1 + 0.55 * fl); post.k.exposureNight = expoN * (1 + 0.9 * fl); post.k.vivid = vivid * (1 + 0.5 * eye); /* flat light, full colours */ post.k.glow = glow * (1 + 0.30 * Math.min(n.fog / AIR.nightDensity, 16)); post.fx.uniforms.uAirN.value = nightAir; ctx.scene.environmentIntensity = 1 + 2.2 * fl;
      if (snap || (was === 0) !== (k === 0) && Math.abs(k - was) > 0.3) { snap = false; post.snap = 20; dome.update(N, ctx.clock?.h, air, true); dome.u.uAir.value.x = air + up; if (k > 0) dome.su.uShow.value *= 1 - smoothstep(k, 0, 0.36); } was = k;
    }
    // ---- the own headlight: on by itself when it gets dark under the clouds, off again when it clears up and it is day. L still decides in between
    const D = W.dim, dn = ctx.nightTarget > 0.5; if (!dark && D > 0.36) { dark = true; if (!dn && p.mode === 'bike' && !p.headlight) { p.headlight = lit = true; } } else if (dark && D < 0.26) { dark = false; if (lit && !dn) p.headlight = false; lit = false; } if (dn) lit = false;
    const L = ctx.modules.bike?.lights?.lamp, U = view.u; if (L && L.intensity > 1) { L.getWorldPosition(_a); L.target.getWorldPosition(_b).sub(_a).normalize(); U.uLampP.value.set(_a.x, _a.y, _a.z, L.intensity / 3200 * 10); U.uLampD.value.copy(_b); } else U.uLampP.value.w = 0;
    if (mirror) { mirror.on = effects !== 'off' && post.q.glow; mirror.mist = effects === 'off' ? 0 : (n.fog * 1.1 + n.rain * 0.0016) * (0.35 + 0.65 * N); }
    view.update(dt, { rain: n.rain, wind: n.wind, k, flash: fl }); sound.update(dt, { rain: n.rain, wind: n.wind, roof, car });
    // ---- water thrown up by the own wheels
    const fx = ctx.modules.bike?.fx, ph = ctx.modules.bike?.phys, sp = Math.abs(p.speed); if (fx && ph && p.mode === 'bike' && W.wet > 0.3 && sp > 7 && !ph.air && !ph.down && effects !== 'off' && (api.above ?? 0) < 0.5) { spray += dt * Math.min(16, (sp - 5) * 0.9) * W.wet * (ph.spec?.two ? 0.7 : 1.5); const s = Math.sin(p.heading), c = -Math.cos(p.heading), hl = p.hl ?? 1; while (spray > 1) { spray--; const j = () => Math.random() - 0.5, q = (p.hw ?? 0.3) * (ph.spec?.two ? 0 : Math.random() < 0.5 ? -0.8 : 0.8); fx.puff(p.pos.x - s * hl * 0.72 - c * q + j() * 0.16, p.pos.y + 0.07, p.pos.z - c * hl * 0.72 + s * q + j() * 0.16, p.vel.x * 0.42 + j() * 0.8, 0.55 + Math.random() * 0.8, p.vel.z * 0.42 + j() * 0.8, 0.24 + 0.012 * sp + 0.2 * Math.random(), (0.12 + 0.13 * W.wet) * Math.min(1, sp / 14), false); } } else spray = 0;
  };
  return api;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
