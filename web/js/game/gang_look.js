// Who is who in the world of the gangs: which model (traffic/bake/gang.mjs), which man (seed: skin, build, face), which colours. Everybody here is invented.
// kind = model on foot, seed, k0 = size (1 = 1.72 m), col and col2 = top and trousers of the models that take colours, name = what others call him, mood = how he stands about when nothing happens: stance and movement for traffic/gestures.js.
const M = (kind, name, seed, k0, col = 0, col2 = 0, mood = {}) => ({ kind, name, seed, k0, col, col2, mood });
export const LOOKS = {
  // ---- Balli's four
  /** lean, quick, talks a lot */ bittu: M('bittu', 'Bittu', 0.199, 0.99, 0, 0, { stance: 'ready', act: ['talk', 'laugh', 'point', 'phone'] }),
  /** big, calm, beard, shawl */ kaptaan: M('kaptaan', 'Kaptaan', 0.463, 1.07, 0, 0, { stance: 'swag', act: ['back', 'folded'] }),
  /** young, sunglasses, chain, leather */ sheru: M('sheru', 'Sheru', 0.336, 1.02, 0, 0, { stance: 'swag', act: ['hips', 'folded'] }),
  /** older, gamcha, few words */ mewa: M('mewa', 'Mewa', 0.452, 1.0, 0, 0, { stance: '', act: ['back'] }),
  // ---- the men of the other side: dark clothes, a mustard gamcha on every one of them
  d1: M('gunda1', 'Kaala', 0.189, 0.99, 0x2b2f38, 0x20242e, { stance: 'ready', act: ['hips', 'talk'] }), d2: M('gunda2', 'Pehelwan', 0.600, 1.04, 0x2a2622, 0x25221f, { stance: 'swag', act: ['folded'] }),
  d3: M('gunda3', 'Naqabposh', 0.482, 1.01, 0x3a3d42, 0x1a1c20, { stance: 'ready', act: ['folded'] }), d4: M('gunda4', 'Patti', 0.326, 0.97, 0x1d1f22, 0x2c3546, { stance: 'up', act: ['finger', 'talk'] }),
  d5: M('gunda5', 'Mota Bhai', 0.079, 1.02, 0x3b2226, 0x1c1d21, { stance: 'swag', act: ['back', 'hips'] }), d6: M('gunda1', 'Pinnu', 0.353, 0.96, 0x33402f, 0x2a2622, { stance: 'ready', act: ['phone', 'talk'] }),
  d7: M('gunda4', 'Chikna', 0.747, 1.01, 0x40322a, 0x1d1f25, { stance: 'ready', act: ['hips'] }), d8: M('gunda2', 'Kaku', 0.225, 0.98, 0x23303c, 0x1b1e24, { stance: '', act: ['back'] }),
  // ---- the bosses
  jagga: M('jagga', 'Jagga Thekedar', 0.216, 1.06, 0, 0, { stance: 'swag', act: ['back', 'finger'] }), bijli: M('bijli', 'Bijli', 0.619, 1.04, 0, 0, { stance: 'up', act: ['folded', 'point'] }),
  // ---- police
  sipahi: M('pulis', 'Sipahi', 0.326, 1.02, 0, 0, { stance: 'ready', act: ['hips'] }), commando: M('pulis2', 'Commando', 0.463, 1.04, 0, 0, { stance: 'ready', act: ['folded'] }),
};
/** the models, for the tests and the zoo */
export const KINDS = [...new Set(Object.values(LOOKS).map(l => l.kind))];
