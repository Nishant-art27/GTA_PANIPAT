// What makes these streets alive beyond traffic and walkers: dogs that run after the bike, kites over the roofs, boys playing cricket in the lane, a wedding procession in the evening, fireworks. Each part is its own file and can fail without the others.
// ?moments=0 switches all of it off; ?moments=cricket,kites starts only these, and at once (for tests and pictures).
// People and things of a part stand in life.actors (traffic/life.js draws them, keeps vehicles off them and tells when they are hit): { m, kind, x, y, z, h, ph, amp, seed, k0, g (movement) or raw, thing, air, off, r, struck }
const PARTS = { seema: './seema.js', dogs: './dogs.js', kites: './kites.js', cricket: './cricket.js', fire: './fireworks.js', baraat: './baraat.js', power: './power.js', herd: './herd.js', bandar: './monkeys.js', alaav: './alaav.js', pheri: './pheri.js', bachche: './bachche.js', khudai: './khudai.js', dangal: './dangal.js', rally: './rally.js', adda: './adda.js', chhajja: './chhajja.js', takkar: './takkar.js' };
export async function create(ctx) {
  const q = ctx.params.get('moments'), only = q && q !== '0' ? new Set(q.split(',')) : null, api = { parts: {}, only }, list = []; if (q === '0') return api;
  await Promise.all(Object.entries(PARTS).map(async ([n, f]) => { if (only && !only.has(n)) return; try { const p = await (await import(f)).create(ctx, api); if (!p) return; api.parts[n] = p; list.push([n, p, 0]); } catch (e) { console.error('moments ' + n + ':', e); } }));
  api.update = dt => { if (!(dt > 0)) return; for (const o of list) { if (o[2] > 3) continue; try { o[1].update(dt); } catch (e) { if (!o[2]++) console.error('moments ' + o[0] + ':', e); } } }; return api;
}
