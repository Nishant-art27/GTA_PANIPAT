// Headlight (the one real lamp besides the sun), tail, brake, indicators, instrument lighting.
import * as THREE from 'three';
import { LAMPS } from './material.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const HALF = 1.06, AIM = 0.10, H = 0.87, PEAK = 3200; // half opening of the beam, how far its axis points down (rad), lamp height
/** Low beam as candela per direction: even light on the road from 3 m to about 45 m, sharp edge at the horizon, a little stray light above it for signs, trees and walls */
function cookie() {
  const n = 512, d = new Uint16Array(n * n * 4), T = Math.tan(HALF), f = THREE.DataUtils.toHalfFloat, ca = Math.cos(AIM), sa = Math.sin(AIM);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n * 2 - 1) * T, y = ((j + 0.5) / n * 2 - 1) * T, L = Math.hypot(x, y, 1), dy = (y * ca - sa) / L, dz = (ca + y * sa) / L, az = Math.atan2(x / L, dz), e = Math.asin(dy), down = -e, D = H / Math.tan(Math.max(down, 0.004));
    const want = (0.12 + 2.7 * sstep(0.7, 4.2, D)) * (0.30 + 0.70 * Math.exp(-(((D - 10) / 34) ** 2))), side = Math.exp(-((az / (0.30 + 0.36 * (1 - sstep(4, 22, D)))) ** 2)) + 0.17 * Math.exp(-((az / 0.62) ** 2)) + 0.02 * Math.exp(-((az / 1.0) ** 4)); // narrow far away, wide in front of the wheel
    let I = down > 0.004 ? Math.min(PEAK, want * H * H / Math.max(1e-7, Math.sin(down) ** 3)) * side : 0; const edge = sstep(-0.004, 0.018, down + 0.012 * sstep(0, 0.2, az)), stray = 62 * Math.exp(-((az / 0.62) ** 2)) * Math.exp(-Math.max(0, e) * 4.5); I = I * edge + stray; // the beam reaches a little higher on the left: India keeps left
    const rim = 1 + 0.10 * Math.sin(az * 46) * Math.exp(-((az / 0.5) ** 2)), k = 4 * (j * n + i), v = I / PEAK * rim; d[k] = f(v); d[k + 1] = f(v * 0.945); d[k + 2] = f(v * 0.83); d[k + 3] = f(1);
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** Eyes and cameras adapt: light received by a surface is compressed above a few units, so a white wall two metres ahead keeps its colour and texture while the road, hit at a grazing angle,
 *  stays as bright as before. Only touches the spot light, and the headlight is the only one there is. Runs before anything is compiled. */
function softClip(limit) {
  const C = THREE.ShaderChunk, a = 'directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;'; if (C.lights_fragment_begin.includes('kSpotE')) return; if (!C.lights_fragment_begin.includes(a)) { console.warn('headlight: three has changed, soft clip not applied'); return; }
  const add = `{ float kSpotE = max( directLight.color.r, directLight.color.g ) * saturate( dot( geometryNormal, directLight.direction ) ); directLight.color /= 1.0 + kSpotE / ${limit.toFixed(2)}; }`; C.lights_fragment_begin = C.lights_fragment_begin.replace('RE_Direct( directLight, geometryPosition', m => m).replace(a, a + '\n\t\t#define K_SPOT 1'); const i = C.lights_fragment_begin.indexOf('#define K_SPOT 1'), j = C.lights_fragment_begin.indexOf('RE_Direct( directLight', i); C.lights_fragment_begin = C.lights_fragment_begin.slice(0, i) + C.lights_fragment_begin.slice(i + '#define K_SPOT 1'.length, j) + add + '\n\t\t' + C.lights_fragment_begin.slice(j);
}
export function createLights(ctx, model) {
  softClip(2.6);
  const u = model.material.u.uLamp.value, K = model.key, lamp = new THREE.SpotLight(0xffffff, 0, 90, HALF, 0.5, 2); lamp.map = cookie(); lamp.castShadow = false; lamp.position.set(K.lamp[0], K.lamp[1], K.lamp[2] - 0.12); lamp.target.position.set(0, lamp.position.y - Math.tan(AIM) * 10, lamp.position.z - 10); const holder = model.bars.children[0]; holder.add(lamp, lamp.target); // always in the scene, by day with intensity 0: adding a lamp later would recompile every material
  const S = { lamp, blink: 0, left: 0, right: 0, side: 0, hold: 0, off: 0, near: 1, lvl: 0, brake: 0, tick: false }, o = new THREE.Vector3(), f = new THREE.Vector3();
  /** The one lamp goes where the player is. g = null: own bike. g and at: another vehicle, lamp place in its frame (none: a small light on the handlebar). g alone: on foot, the torch of a phone in the right hand */
  S.attach = (g, at) => {
    const put = (o, x, y, z, tx, ty, tz) => { o.add(lamp, lamp.target); lamp.position.set(x, y, z); lamp.target.position.set(tx, ty, tz); }; S.near = 0.05; S.torch = 0; S.own = !g; if (!g) { put(holder, K.lamp[0], K.lamp[1], K.lamp[2] - 0.12, 0, K.lamp[1] - Math.tan(AIM) * 10, K.lamp[2] - 10.12); return; }
    if (at === undefined) { put(g, 0.24, 1.18, -0.30, 0.1, 1.18 - Math.tan(0.16) * 10, -10); S.torch = 1; } else { const [x, y, z] = at ?? [0, 0.95, -0.55]; put(g, x, y, z - 0.12, x, y - Math.tan(AIM) * 10, z - 10.12); if (!at) S.torch = 1; } }; S.own = true;
  S.update = (dt, st) => { // st: {on, brake, steer (input), speed, gear, still, mode}
    S.lvl += ((st.on ? 1 : 0) - S.lvl) * (1 - Math.exp(-dt * 16)); const day = 1 + 0.5 * (1 - ctx.night), on = S.lvl;
    // our eyes adapt: close to a wall the beam must not burn out the picture (see softClip)
    lamp.getWorldPosition(o); lamp.target.getWorldPosition(f).sub(o).normalize(); const t = ctx.collision.raycast(o.x, o.y, o.z, o.x + f.x * 14, o.y, o.z + f.z * 14) * 14, want = clamp((t / 6.5) ** 2, 0.008, 1); /* it falls with the square of the distance: at a gate right in front the edge of the cone would else be as bright as the middle, a disc with a hard rim */ S.near += (want - S.near) * (1 - Math.exp(-dt * 7)); lamp.intensity = on * PEAK * S.near * (0.10 + 0.90 * ctx.night) * (S.torch ? 0.30 : 1);
    // indicators: held steering at town speed
    const dir = Math.abs(st.steer) > 0.5 && Math.abs(st.speed) > 0.8 && Math.abs(st.speed) < 13 && st.mode === 'bike' ? Math.sign(st.steer) : 0; if (dir) { S.hold = dir === S.want ? S.hold + dt : 0; S.want = dir; S.off = 0; if (S.hold > 0.22) S.side = dir; } else { S.hold = 0; S.off += dt; if (S.off > 0.9) S.side = 0; }
    S.blink = S.side || st.hazard ? (S.blink + dt * 1.45) % 1 : 0; const lit = (S.side || st.hazard) && S.blink < 0.52; if (lit !== S.tick) { S.tick = lit; if (S.side) ctx.events.emit('sfx', { name: 'tick', x: ctx.player.pos.x, y: ctx.player.pos.y + 1, z: ctx.player.pos.z, gain: lit ? 0.5 : 0.35 }); } const e = 1 - Math.exp(-dt * 22);
    S.left += ((lit && (S.side < 0 || st.hazard) ? 1 : 0) - S.left) * e; S.right += ((lit && (S.side > 0 || st.hazard) ? 1 : 0) - S.right) * e; S.brake += ((st.brake > 0.05 && st.mode === 'bike' && S.own ? 1 : 0) - S.brake) * (1 - Math.exp(-dt * 26));
    const bikeOn = S.own ? on : 0; u[LAMPS.head] = 25 * bikeOn * day; u[LAMPS.tail] = 4 * bikeOn * day; u[LAMPS.brake] = 10 * S.brake * day + 0.6 * bikeOn; u[LAMPS.left] = S.own ? 8 * S.left * day : 0; u[LAMPS.right] = S.own ? 8 * S.right * day : 0; u[LAMPS.dial] = 1.1 * bikeOn * ctx.night + 0.22 * (1 - ctx.night); u[LAMPS.neutral] = st.still && S.own && st.mode === 'bike' ? 2.2 * day : 0; u[LAMPS.pilot] = 2.5 * bikeOn * day; u[LAMPS.high] = 0;
  };
  return S;
}
