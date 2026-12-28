// Shared context handed to every module. See ARCHITECTURE.md for the contract.
import * as THREE from 'three';
export const PARAMS = new URLSearchParams(location.search);
export class Events {
  #m = new Map();
  on(type, fn) { (this.#m.get(type) ?? this.#m.set(type, new Set()).get(type)).add(fn); return () => this.#m.get(type)?.delete(fn); }
  emit(type, data) { for (const fn of this.#m.get(type) ?? []) { try { fn(data); } catch (e) { console.error(`event ${type}:`, e); } } }
}
export function createCtx(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: (PARAMS.get('skip') || '').split(',').includes('sky'), powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(); scene.matrixAutoUpdate = false; // the scene never moves. Otherwise three.js works out the place of every object again in every frame, also of everything that stands still
  const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.15, 6000);
  const ctx = {
    THREE, renderer, scene, camera, canvas, params: PARAMS, events: new Events(),
    uniforms: { uTime: { value: 0 }, uNight: { value: 0 }, uCityCut: { value: new THREE.Vector4(0, 0, 1, 0) }, uSee: { value: new THREE.Vector4(0, 0, 1, 0) } }, veil: { on: false, x: 0, y: 0, z: 0 }, // uSee, veil: where the player is, seen from the camera (bike/camera.js); what is in front of him is dissolved. // uCityCut: a power cut (city/power.js): centre x, z, radius, how much
    night: 0, nightTarget: 0,                       // 0 = day, 1 = night (night eases towards nightTarget)
    setNight(on, instant = false) { ctx.nightTarget = on ? 1 : 0; if (instant) ctx.night = ctx.nightTarget; ctx.events.emit('night', !!on); },
    toggleNight() { ctx.setNight(ctx.nightTarget < 0.5); },
    settings: { quality: PARAMS.get('quality') || 'high' },
    player: { mode: 'bike', pos: new THREE.Vector3(), vel: new THREE.Vector3(), heading: 0, speed: 0, lean: 0, pitch: 0, steer: 0, throttle: 0, brake: 0, horn: false, headlight: false, edge: -1, onRoad: true },
    teleport(x, z, heading, y) { ctx.events.emit('teleport', { x, z, heading, y }); },
    render() { renderer.render(scene, camera); },    // the sky module replaces this with its post-processing chain
    uiFocus: false,                                 // true while a text box / big map / panel is open: bike input must ignore keys
    lightmap: { set() {}, clear() {} },              // night light pools, real version comes from core/materials.js
    debugCam: null, data: {}, modules: {}, stats: { fps: 60, ms: 16 },
  };
  return ctx;
}
// heading: compass radians. 0 = north (-z), PI/2 = east (+x). A model that faces -z uses rotation.y = -heading.
export const fwd = (h, out = new THREE.Vector3()) => out.set(Math.sin(h), 0, -Math.cos(h));
