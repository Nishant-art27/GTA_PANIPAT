// The rider's settings, kept in this browser. Other modules read ctx.settings and may listen to 'settings' (whole object) and 'quality' (string).
//   quality 'low'|'medium'|'high'   volume 0..1   mute bool   look 0.3..2.5 (camera sensitivity, multiply mouse/touch look by it)   arrows bool (GPS arrows on the road)
const KEY = 'panipat-settings', DEFAULTS = { quality: 'high', volume: 0.8, mute: false, look: 1 }, mem = new Map();
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
const num = (v, a, b, d) => typeof v === 'number' && v >= a && v <= b ? v : d;
export const store = {
  /** Copy the saved values into ctx.settings. ?quality= in the address wins. */
  apply(ctx) {
    const v = read(), s = ctx.settings; s.volume = num(v.volume, 0, 1, DEFAULTS.volume); s.mute = !!v.mute; s.look = num(v.look, 0.3, 2.5, DEFAULTS.look); s.arrows = v.arrows !== false;
    if (!ctx.params.get('quality') && /^(low|medium|high)$/.test(v.quality)) s.quality = v.quality;
  },
  set(ctx, k, v) {
    ctx.settings[k] = v; const all = read(); all[k] = v; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private window: lasts until the tab closes */ }
    if (k === 'quality') { ctx.events.emit('quality', v); ctx.resize?.(); } ctx.events.emit('settings', ctx.settings);
  },
  flag: (k, v) => { if (v === undefined) { if (mem.has(k)) return mem.get(k); try { return localStorage.getItem('panipat-' + k); } catch { return null; } } mem.set(k, v); try { localStorage.setItem('panipat-' + k, v); } catch { /* private window: lasts until the tab closes */ } return v; },
};
