// His head: a face one sees. The helmet is only there on a motorbike or a scooter, and there he can leave it off too (page of the jhola in the phone); on foot, in a car, an auto or on a bicycle he is bareheaded and without gloves. Five haircuts and three beards from the barber (dukaan_sewa.js).
//   ctx.modules.sar  { bare = no helmet now, helmet = does he put it on when he rides, wants(on), off() = old name, nothing to do any more, cut, beard, CUTS, BEARDS, trim(cut, beard), hero, save(), load(o), update(dt) }
// The head itself: bike/hero.js (paint, eyes, hair) and bike/build/hero.mjs (shape).
import { createHero } from '../bike/hero.js';
const CUTS = { lambe: { name: 'Lambe baal' }, side: { name: 'Side ki maang' }, hero: { name: 'Hero cut' }, fauji: { name: 'Fauji cut' }, zero: { name: 'Zero machine' } }, BEARDS = { mooch: 'Sirf mooch', saaf: 'Clean shave', daadhi: 'Poori daadhi' }, LEGS = /^(cycle|crick)$/;
export async function create(ctx) {
  const M = ctx.modules, P = ctx.player, B = M.bike, R = B?.rider; if (!R?.walk || !R.sit) return {}; let H = null; try { H = await createHero(ctx, R); } catch (e) { console.info('hero:', e.message); return {}; } // without the file he keeps helmet and gloves as before
  let helmet = true, cut = 'hero', beard = 'mooch'; const kept = () => ctx.events.emit('settings', { sar: true });
  const look = () => H.style({ cut, mooch: beard !== 'saaf', beard: beard === 'daadhi', stubble: beard === 'saaf' ? 0.18 : 0.55 }); look();
  /** does he sit on something for which one wears a helmet? From the moment he climbs on until he is off again */
  let film = null; const rides = () => { if (film !== null) return film; const V = B.vehicle; return !!V && !!V.two && !LEGS.test(V.type); };
  const api = {
    CUTS, BEARDS, hero: H, /** the film: true = with the helmet, false = without, null = as usual */ set film(v) { film = v; }, get bare() { return !(rides() && helmet); }, get helmet() { return helmet; }, get cut() { return cut; }, get beard() { return beard; }, off() { /* he has none on his head on foot */ },
    wants(on) { helmet = !!on; ctx.events.emit('sfx', { name: 'switch', x: P.pos.x, y: P.pos.y + 1.6, z: P.pos.z, gain: 0.35 }); M.jhola?.again?.(); kept(); },
    trim(c, b) { if (Object.hasOwn(CUTS, c)) cut = c; if (Object.hasOwn(BEARDS, b)) beard = b; look(); kept(); },
    save: () => ({ v: 2, helmet, cut, beard }), load(o) { cut = Object.hasOwn(CUTS, o?.cut ?? '') ? o.cut : 'hero'; if (o?.v !== 2 && cut === 'lambe') cut = 'hero'; /* the first version began with a bowl of hair nobody had asked for */ beard = Object.hasOwn(BEARDS, o?.beard ?? '') ? o.beard : 'mooch'; helmet = o?.helmet !== false; look(); },
    update(dt) {
      const f = R.sit.group.visible && shown(R.sit.group) ? R.sit : R.walk.group.visible ? R.walk : null, on = rides() && helmet; for (const q of [R.sit, R.walk]) { const m = q.meshes[1]; if (m.visible !== on) m.visible = on; } // the baked head is the helmet
      const eyes = !!f?.noHead; H.show(on ? null : f, { hands: !on, head: !eyes }); if (!f || on) return; const c = B.camera, side = Math.atan2(Math.sin((c?.yaw ?? P.heading) - P.heading), Math.cos((c?.yaw ?? P.heading) - P.heading)); H.update(dt, { look: [P.mode === 'walk' && Math.abs(side) < 1.2 ? side * 0.25 : 0, 0] });
    },
  };
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  M.jhola?.extra.push(() => [{ icon: 'p:bike', name: 'Bike pe helmet', note: helmet ? 'haan, badlo' : 'nahi, badlo', run: () => api.wants(!helmet) }]); return api;
}
