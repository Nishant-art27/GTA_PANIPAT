// Street dogs run after whoever rides or runs past, most of all at night, and bark beside the rear wheel until they have had enough. How they run is in traffic/walkers.js (#hunt); here is when, and the barking.
const { abs, hypot, random } = Math;
export function create(ctx, all) {
  const P = ctx.player, force = !!all.only; let wait = force ? 1 : 25, look = 0, told = -1e9, t = 0;
  const bark = w => { const S = ctx.modules.sound, d = S?.B?.dog; if (S?.mix && d) S.mix.small('dog', d[random() * d.length | 0], w.x, 0.6, w.z, 0.88 + random() * 0.32, 1.1); else ctx.events.emit('sfx', { name: 'dog', x: w.x, y: 0.6, z: w.z, gain: 0.7 }); };
  return { update(dt) {
    const L = ctx.modules.traffic?.life, W = L?.walkers; t += dt; if (!W?.bring) return; for (const w of W.list) if (w.run && (w.run.bark -= dt) <= 0) { w.run.bark = 0.3 + random() * 0.9; bark(w); }
    if ((wait -= dt) > 0 || (look -= dt) > 0) return; look = 0.25; const sp = hypot(P.vel.x, P.vel.z), foot = P.mode === 'walk', h = ctx.clock?.h ?? 12, k = force ? 1 : h > 20.5 || h < 5.5 ? 0.75 : h > 18.3 || h < 7 ? 0.45 : 0.10; if (foot ? sp < 5 : sp < 3.2 || sp > 15 || (P.hw ?? 0.4) > 0.65) return; // two-wheelers and people who run
    const fx = P.vel.x / sp, fz = P.vel.z / sp, near = o => { const dx = o.x - P.pos.x, dz = o.z - P.pos.z, a = dx * fx + dz * fz, b = -dx * fz + dz * fx; return a > -3 && a < 14 && abs(b) < 8 && abs((o.y ?? 0) - P.pos.y) < 1; }, side = o => (-(o.x - P.pos.x) * fz + (o.z - P.pos.z) * fx) > 0 ? 1 : -1; let n = 0;
    const go = w => { w.run = { t: 0, T: 5 + 6 * random(), side: side(w), top: 9 + 2.5 * random(), bark: random() * 0.4, back: 0.3 * n }; w.lead = null; n++; };
    const wake = o => { o.gone = true; L.nearT = 0; go(W.bring({ m: L.id('dog'), kind: 'dog', dog: true, x: o.x, y: o.y, z: o.z, h: o.h, seed: o.seed, col: o.col, col2: o.col2 })); }; // one that lay there
    for (const w of W.list) if (n < 4 && w.dog && !w.down && !w.run && near(w) && random() < k) go(w); for (const o of L.near) if (n < 4 && o.dog && !o.gone && !o.skip && near(o) && random() < k) wake(o);
    if (n) { const a = W.list.find(w => w.run && w.run.t === 0), pack = o => hypot(o.x - a.x, o.z - a.z) < 14 && hypot(o.x - P.pos.x, o.z - P.pos.z) < 24; for (const w of W.list) if (n < 5 && w.dog && !w.down && !w.run && pack(w)) go(w); for (const o of L.near) if (n < 5 && o.dog && !o.gone && !o.skip && pack(o)) wake(o); } // where one runs the others run too
    if (!n) { wait = force ? 0.5 : 2; return; } wait = force ? 12 : 45 + 80 * random(); if (t - told > 300) { told = t; ctx.events.emit('toast', foot ? 'Kutte peeche pad gaye! Ruk ja ya bhaag le' : 'Kutte peeche pad gaye! Bhaga le bhai'); }
  } };
}
