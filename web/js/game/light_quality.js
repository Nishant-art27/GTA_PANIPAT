// Shadows and light, chosen apart from the quality of the picture. 'auto' = what the picture quality brings (sky/sky_post.js QUALITY).
//   shadows  auto | sharp | soft | off        lighting  auto | full | simple (no shading in corners, no glow of lamps in the haze, no mirror image on wet roads)
import { QUALITY } from '../sky/sky_post.js';
import { store } from '../ui/store.js';
const SIZE = { sharp: 3072, soft: 1024 }, ONE = { shadows: ['auto', 'sharp', 'soft', 'off'], lighting: ['auto', 'full', 'simple'] };
export function createLightQuality(ctx) {
  const sky = ctx.modules.sky, get = k => { const v = store.flag(k); return ONE[k].includes(v) ? v : 'auto'; }; if (!sky?.post || !sky.shadow) return { get, set() {}, apply() {} };
  const apply = () => {
    const { post, shadow } = sky, base = ctx.settings.quality in QUALITY ? ctx.settings.quality : 'high', Q = QUALITY[base], sh = get('shadows'), li = get('lighting'); let level = base;
    if (li !== 'auto') { level = base + ' ' + li; QUALITY[level] ??= li === 'simple' ? { ...Q, slices: 0, steps: 0, glow: false } : { ...Q, slices: Math.max(Q.slices, 3), steps: Math.max(Q.steps, 4), glow: true, levels: 6 }; }
    if (post.level !== level) post.setQuality(level); shadow.setSize(SIZE[sh] ?? Q.shadow); shadow.enabled = sh !== 'off'; ctx.sun.shadow.intensity = sh === 'off' ? 0 : 1;
  };
  ctx.events.on('quality', apply); if (get('shadows') !== 'auto' || get('lighting') !== 'auto') apply();
  return { get, apply, set(k, v) { if (!ONE[k]?.includes(v)) return; store.flag(k, v); apply(); } };
}
