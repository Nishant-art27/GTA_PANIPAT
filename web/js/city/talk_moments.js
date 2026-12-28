// What people say at the city's moments (js/city/moments.js): the boys at cricket, the wedding procession, whoever sees dogs run after the player or a kite that has been cut, everybody when the light goes and comes back, the herdsman and whoever stands behind his buffaloes, monkeys and whoever they rob; and at the player's tricks (game/daring.js): the front wheel up, through between two vehicles.
// This only looks at what those parts show and changes nothing there; each of them may be missing. Asked six times a second, after talk_see.js.
const { max, abs, hypot, random } = Math, any = a => a[Math.floor(random() * a.length)], NONE = [];
export function createMoments(S) {
  const { ctx, T, info, speak, play, later, due, ready } = S, P = ctx.player, W = T.life.walkers, parts = () => ctx.modules.moments?.parts, D = o => hypot(o.x - P.pos.x, o.z - P.pos.z), alone = () => !S.plays.some(p => p.rank === 1);
  let was = '', ball = 0, stay = 0, look = 0, halt = 0, next = 0, sp = 0;
  /** the nearest of them who can say it and is in the picture or close by */
  const near = (men, what, r, not = NONE) => { let best = null, b = r; for (const o of men) { if (o.thing || not.includes(o)) continue; const d = D(o); if (d >= b || info(o).now || !S.can(what, info(o)) || !S.shown(o, 9)) continue; b = d; best = o; } return best; };
  // ---- cricket: everybody who plays has the same lines, the young men too
  const C = { rank: 1, far: 48, hear: 24 }, cricket = (o, what, q) => o && !S.ctx.modules.moments?.parts?.cricket?.match?.you /* the player bats: the boys speak about him (game/khel.js) */ && speak(o, 'cricket.' + what, { ...C, keys: [`cricket.${what}.c`], ...q }) && (S.eyes.next = max(S.eyes.next, S.t + 3.5), true), player = men => { let best = men[0]; for (const o of men) if (!info(o).now && D(o) < D(best)) best = o; return best; };
  /** one of these who is really heard: in the picture or close by, not at the far end of the pitch; else the nearest of all */
  const heard = (men, all) => { const L = men.filter(o => !info(o).now && D(o) < 27 && S.shown(o, 9)); return L.length ? any(L) : player(all); };
  function match(M, dt) {
    const [bat, bowl, keep] = M.men, from = was, s = was = M.state, d = D(M); if (d > 44) { ball = M.hitT; stay = look = 0; return; }
    if (M.hitT !== ball) { ball = M.hitT; later(0.4, () => cricket(player(M.men), 'sorry', { rank: 3, face: true, act: 'folded' })); return; } // the ball has hit the player
    if (s !== from && from) {
      if (s === 'out' && alone()) { const o = heard([bowl, keep], [bowl, keep]), k = w => ({ ...C, keys: [`cricket.${w}.c`] }); play([[o, 'cricket.out', k('out')], [bat, 'cricket.notout', k('notout')], ...random() < 0.5 ? [[o === bowl ? keep : bowl, 'cricket.out', k('out')]] : []], { while: () => D(M) < 48 }); S.eyes.next = max(S.eyes.next, S.t + 7); }
      else if (s === 'field') { if (M.big) cricket(heard([keep, bat], M.men), 'six'); else if (due('cricket.run', 5)) cricket(heard(M.men.slice(1), M.men.slice(1)), 'run'); } else if (s === 'miss') { if (due('cricket.miss', 9)) cricket(heard([keep, bowl], M.men), 'miss'); } else if (s === 'aside') { if (due('cricket.aside', 9)) cricket(player(M.men), 'aside'); } else if (s === 'ready' && random() < 0.45 && due('cricket.any', 11)) later(0.5, () => cricket(heard(M.men, M.men), 'any'));
    }
    const x = P.pos.x - M.x, z = P.pos.z - M.z, a = x * M.dx + z * M.dz, on = abs(z * M.dx - x * M.dz) < M.hw + 0.3 && a > -15 && a < 12; stay = on && sp < 0.6 ? stay + dt : 0; look = !on && sp < 0.6 && d < 22 ? look + dt : 0; // in their way, or somebody who watches
    if (!alone() || M.men.some(o => info(o).now)) return; /* the game goes first */ if (M.you || hypot(a - 6.85, z * M.dx - x * M.dz + 0.5) < 3.4) return; /* he bats, or stands at the crease and may */ if (stay > 3 && due('cricket.pitch', 8)) cricket(player(M.men), 'pitch', { rank: 2, face: true, act: 'hand' }); if (look > 6 && due('cricket.watch', 20)) cricket(player(M.men), 'watch', { rank: 2, face: true, act: 'wave' });
  }
  // ---- the light goes, the light comes back: the whole street has something to say, one after the other; children are the first when it is back
  ctx.events.on('moment', e => {
    if (!e || S.quiet) return; const at = { x: e.x, z: e.z }, one = (what, r = 22, q) => S.eyes.one(what, r, { ...at, ...q }), say = (t, what, q, r, f) => later(t, () => { const o = one(what, r, f); if (o) speak(o, what, { rank: 3, face: true, far: 45, hear: 20, ...q }); });
    if (e.kind === 'herd hit') { const M = parts()?.herd?.herd, tau = M?.men?.find(o => info(o).k === 'e'), not = tau ? { not: tau } : {}; S.eyes.next = max(S.eyes.next, S.t + 6); if (tau && e.buffalo) later(0.4, () => speak(tau, 'herdhit', { rank: 5, mood: 'angry', act: 'angry', far: 48, hear: 28 })); else if (!e.buffalo) { say(0.6, 'cowhit', { act: 'angry' }, 22, not); say(3.2 + random(), 'cowhit', { act: 'folded' }, 22, not); } return; } // e.x, e.z = the animal
    if (e.kind === 'monkey theft') { S.eyes.next = max(S.eyes.next, S.t + 5); const F = S.eyes.folk; let c = null; for (let i = 0; i < S.eyes.n && !c; i++) if (/^(fruit|veg)$/.test(info(F[i]).goods) && hypot(F[i].x - e.x, F[i].z - e.z) < 8) c = F[i]; if (c) later(0.2, () => speak(c, 'monkeytheft', { rank: 4, act: 'angry', far: 45, hear: 24 })); say(2.6 + random(), 'monkeytheft', { act: 'point' }, 20, { k: 'me' }); return; }
    if (e.kind === 'monkey robbed') { S.eyes.next = max(S.eyes.next, S.t + 7); say(0.7, 'monkeyrob', { act: 'point' }); say(3 + random(), 'monkeyrob', { act: 'talk' }); return; }
    if (e.kind === 'cart hit') { const V = parts()?.pheri?.pheri; S.eyes.next = max(S.eyes.next, S.t + 7); if (V) later(0.35, () => speak(V.man, 'cart', { rank: 5, mood: 'angry', far: 48, hear: 28 })); say(3.6, 'cartby', { act: 'point' }, 20, { k: 'me' }); say(6.6 + random(), 'cartby', { act: 'talk' }, 20, { k: 'me' }); return; }
    if (e.kind === 'alaav') { say(0.2, 'alaav', { rank: 2 }, 3.2, { k: 'me' }); return; }
    if (e.kind === 'alaav hit') { S.eyes.next = max(S.eyes.next, S.t + 6); say(0.35, 'alaavhit', { rank: 5, mood: 'angry', act: 'angry' }, 6, { k: 'me' }); say(3.2 + random(), 'alaavhit', { mood: 'angry', act: 'angry' }, 9, { k: 'me' }); return; }
    const what = e.kind === 'power off' ? 'poweroff' : e.kind === 'power on' ? 'poweron' : null; if (!what || hypot(e.x - P.pos.x, e.z - P.pos.z) > (e.r ?? 300)) return; const L = [], on = what === 'poweron';
    for (let i = 0; i < 4; i++) later((on ? 0.3 : 0.9) + 1.7 * i + 0.7 * random(), () => { const q = { view: i < 2, skip: L }, o = (i === 0 && on ? S.eyes.one(what, 24, { ...q, k: 'c' }) : null) ?? S.eyes.one(what, 24, q); if (o) { L.push(o); speak(o, what, { rank: 3, act: on ? 'wave' : i & 1 ? 'talk' : 'what', far: 40, hear: 20 }); } }); S.eyes.next = max(S.eyes.next, S.t + 8);
  });
  /** the herd goes by, the troop comes over the roofs: one after the other has an opinion */
  function animals(M) {
    const H = M.herd?.herd, A = M.bandar?.troop; if (H?.men?.length && !H.alone && ready('herdsee') && alone() && D(H.men[0]) < 30) { const o = S.eyes.one('herdsee', 24, { view: true, skip: H.men }); if (o && speak(o, 'herdsee', { rank: 1, act: 'talk', hear: 14 })) due('herdsee', 22); }
    if (A && A.t > 2 && ready('monkeys') && hypot(A.x - P.pos.x, A.z - P.pos.z) < 34) { const o = S.eyes.one('monkeys', 26, { view: true }); if (o && speak(o, 'monkeys', { rank: 2, act: info(o).k === 'c' ? 'wave' : 'point', far: 40, hear: 16 })) due('monkeys', 13); }
  }
  /** the lanes: the vegetable seller calls and haggles (city/pheri.js), boys with a tyre (city/bachche.js), whoever sweeps, irons or plays marbles beside the player */
  function lanes(M) {
    const V = M.pheri?.pheri, Y = M.bachche?.play, E = S.eyes; if (V && !(V.sorry > 0) && D(V.cart) < 30 && alone() && ready('mol')) { const b = V.halt > 0 && V.buyers.find(b => b.there && !b.gone && info(b).k && !info(b).now); if (b && !info(V.man).now && E.scene('haggle.veg', b, V.man, { sex: info(b).sex }, 28)) { due('mol', 10 + 6 * random()); E.next = max(E.next, S.t + 5); } }
    if (Y && D(Y.a) < 26 && alone() && ready('tyre') && !info(Y.a).now) { const o = random() < 0.7 || !Y.b ? Y.a : Y.b; if (speak(o, 'tyre', { rank: 1, far: 34, hear: 18 })) due('tyre', 7 + 6 * random()); }
    if (ready('lanes')) for (let i = 0; i < E.n; i++) { const o = E.folk[i], n = info(o).n; if (E.dist(i) > 4.2 || !/^(jhadu|kancha|press)$/.test(n) || info(o).now || !S.shown(o, 5)) continue; if (speak(o, n, { rank: 2, hear: 12 })) due('lanes', 18); break; }
  }
  // ---- tricks: seen by whoever stands there; a policeman comes first
  ctx.events.on('stunt', e => {
    if (!e || S.quiet) return; const by = e.by, d = { rank: 3, mood: 'angry' };
    if (/^wheelie/.test(e.kind)) { if (!due('wheelie', 3)) return; if (S.eyes.police('wheelie', 38, 0.2)) return; const o = S.eyes.one('wheelie', 30, { view: true }); if (o) speak(o, 'wheelie', { rank: 3, face: true, act: info(o).k === 'c' ? 'wave' : random() < 0.5 ? 'point' : 'what', far: 45, hear: 20 }); }
    else if (e.kind === 'gap') { if (due('gap', 6)) later(0.35, () => speak(S.eyes.wheel('gap', 18), 'gap', { ...d, hear: 20 })); }
    else if (by && /^(near|head|big)$/.test(e.kind) && S.t - (info(by).close ?? -99) > 6 && due('near', 3)) { info(by).close = S.t; later(0.35, () => { if (!by.out) speak(by, 'near', { ...d, hear: 16 }); }); }
  });
  // ---- the wedding: guests dance, the groom sits on the mare, a horn or a hit has consequences
  function wedding(M) {
    if (M.halt > halt + 1) { const L = []; for (let i = 0; i < 3; i++) { const o = near(M.men, 'baraathit', 30, L); if (o) L.push(o); } L.forEach((o, i) => later(0.8 + 2.1 * i, () => speak(o, 'baraathit', { rank: 4, mood: 'angry', far: 40, hear: 20 }))); S.eyes.next = max(S.eyes.next, S.t + 9); } halt = M.halt; if (halt > 0 || D(M.mare) > 46) return;
    if (P.horn && ready('baraathorn')) { const o = near(M.men, 'baraathorn', 24); if (o && due('baraathorn', 7)) later(0.5, () => speak(o, 'baraathorn', { rank: 3, face: true, act: 'hand', far: 40 })); }
    if (P.mode === 'walk' && ready('baraatjoin')) { const o = near(M.men, 'baraatjoin', 3.4); if (o && due('baraatjoin', 15)) speak(o, 'baraatjoin', { rank: 2, act: 'wave' }); }
    if (D(M.mare) < 18 && ready('groom') && speak(M.mare, 'groom', { rank: 1, far: 30, hear: 9 })) { due('groom', 26); next = S.t + 3; }
    if (S.t < next || !alone()) return; next = S.t + 2.6 + 3 * random(); const o = any(M.men); if (/^(dance|notes|walk)$/.test(o.role) && D(o) < 32 && S.can('baraat', info(o)) && speak(o, 'baraat', { rank: 1, far: 38, hear: 12 })) S.eyes.next = max(S.eyes.next, S.t + 4); else next = S.t + 0.5;
  }
  return { tick(dt) {
    sp = hypot(P.vel.x, P.vel.z); const M = parts(); if (S.inside) return;
    if (ready('dogs')) for (const w of W.list) if (w.run && w.run.t > 0.4 && w.run.t < w.run.T && D(w) < 14) { const foot = P.mode === 'walk', what = foot ? 'dogrun' : 'dogride', o = S.eyes.one(what, 26, { view: true }); if (o && speak(o, what, { rank: 3, face: true, act: foot ? 'hand' : 'point' })) due('dogs', 6); break; }
    if (!M) return; const m = M.cricket?.match, b = M.baraat?.party, K = M.kites?.list; if (m) match(m, dt); else was = ''; if (b) wedding(b); else halt = 0; animals(M); lanes(M);
    if (K && ready('kite')) for (const k of K) if (k.cut > 0.3 && k.cut < 5 && D(k) < 150) { const o = S.eyes.one('kite', 26, { view: true }); if (o && speak(o, 'kite', { rank: 1, act: 'point', hear: 15 })) due('kite', 28); break; }
  } };
}
