// The two entrances of the NFL township with boom barriers that open for whoever comes near and close again behind them.
// 'west' is the one from the Vikas Nagar market street: the owner told us about it (24 Dec 2026); the gap in the wall is measured, the look of posts, cabin and boom is a typical design.
import * as THREE from 'three';
const GATES = [
  { n: 'west', x: -35.6, z: 2855.1, h: Math.PI / 2, half: 2.75, arms: 1, posts: true, cabin: [2.6, -5.2] },      // h = compass direction of driving in
  { n: 'gt', x: 675.24, z: 3197.82, h: 1.4 + Math.PI, half: 5.35, arms: 2, posts: false, cabin: [3.2, 9.6] }];
export async function create(ctx) {
  const M = (c, r = 0.6, m = 0) => ctx.mat.patch(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })), mat = { cream: M(0xd9c9ae, 0.85), red: M(0xa8231d, 0.55), white: M(0xd8d6cf, 0.55), grey: M(0x55595d, 0.5, 0.5), dark: M(0x17191c, 0.35), yellow: M(0xd9a512, 0.5), roof: M(0x9a9c98, 0.9) };
  const glass = ctx.mat.patch(new THREE.MeshStandardMaterial({ color: 0x20282c, roughness: 0.12, emissive: 0xffe2b0, emissiveIntensity: 0 })), lampM = new THREE.MeshStandardMaterial({ color: 0x661008, emissive: 0xff2412, emissiveIntensity: 1.2, roughness: 0.4 });
  const root = new THREE.Group(); root.name = 'nfl gates'; ctx.scene.add(root); const list = [];
  const board = (lines, w, h, bg, fg) => { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(14, 14, c.width - 28, c.height - 28); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = lines.length; lines.forEach((t, i) => { let s = c.height * 0.72 / n; do { g.font = `700 ${s}px "Anek Latin","Kohinoor Devanagari",Arial,sans-serif`; s *= 0.94; } while (g.measureText(t).width > c.width * 0.9); g.fillText(t, c.width / 2, c.height * (0.14 + 0.72 * (i + 0.5) / n)); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), ctx.mat.patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0 }))); };
  for (const G of GATES) {
    // local frame: +z out of the township (towards who drives in), +x to the right hand of who drives in ... so rotate by the driving direction
    const g = new THREE.Group(); g.position.set(G.x, 0, G.z); g.rotation.y = -G.h; root.add(g); const box = (m, w, h, d, x, y, z, p = g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; p.add(b); return b; };
    const walls = [], W = (x, z) => [G.x + Math.cos(G.h) * x - Math.sin(G.h) * z, G.z + Math.sin(G.h) * x + Math.cos(G.h) * z], solid = (x0, z0, x1, z1, y1) => { const q = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([a, b]) => W(a, b)); for (let i = 0; i < 4; i++) walls.push(...q[i], ...q[(i + 1) % 4], 0, y1); };
    if (G.posts) for (const s of [-1, 1]) { const x = s * (G.half + 0.42); box(mat.cream, 0.7, 3.5, 0.7, x, 1.75, 0); box(mat.red, 0.76, 0.5, 0.76, x, 0.25, 0); box(mat.red, 0.86, 0.14, 0.86, x, 3.56, 0); solid(x - 0.36, -0.36, x + 0.36, 0.36, 3.6); }
    if (G.posts) { const span = 2 * G.half + 1.6; box(mat.cream, span, 0.95, 0.34, 0, 4.75, 0); box(mat.grey, 0.12, 1.2, 0.12, -G.half - 0.42, 4.1, 0); box(mat.grey, 0.12, 1.2, 0.12, G.half + 0.42, 4.1, 0); for (const s of [1, -1]) { const b = board(['NFL TOWNSHIP', 'एनएफएल टाउनशिप'], span - 0.3, 0.8, '#123a78', '#ffffff'); b.position.set(0, 4.75, s * 0.18); if (s < 0) b.rotation.y = Math.PI; g.add(b); G.boards = [...(G.boards ?? []), b]; } }
    { const [cx0, cz] = [G.cabin[1], -G.cabin[0]], w = 2.1, d = 2.3; box(mat.cream, w, 0.95, d, cx0, 0.475, cz); box(mat.cream, w, 0.35, d, cx0, 2.4, cz); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(mat.cream, 0.14, 1.4, 0.14, cx0 + a * (w / 2 - 0.07), 1.6, cz + b * (d / 2 - 0.07)); box(glass, w - 0.12, 1.3, d - 0.12, cx0, 1.6, cz); box(mat.roof, w + 0.7, 0.12, d + 0.7, cx0, 2.64, cz); solid(cx0 - w / 2, cz - d / 2, cx0 + w / 2, cz + d / 2, 2.7);
      const st = board(['रुकिए', 'STOP'], 0.62, 0.62, '#b3201a', '#ffffff'); st.position.set(-(G.half + 0.42) * (G.posts ? 1 : 0) - (G.posts ? 0 : G.half + 1.6), 2.2, G.posts ? 0.37 : 2.9); g.add(st); if (!G.posts) box(mat.grey, 0.06, 2.3, 0.06, st.position.x, 1.15, 2.86); }
    const arms = []; for (let k = 0; k < G.arms; k++) { const s = k ? 1 : -1, len = G.arms === 1 ? 2 * G.half - 0.25 : G.half - 0.12, px = s * (G.half - 0.02), z = G.posts ? 1.0 : 2.3; box(mat.yellow, 0.34, 1.02, 0.42, px + s * 0.12, 0.51, z); solid(px + s * 0.12 - 0.2, z - 0.24, px + s * 0.12 + 0.2, z + 0.24, 1.1); const a = new THREE.Group(); a.position.set(px + s * 0.12, 0.98, z); g.add(a);
      const n = Math.max(4, Math.round(len / 0.55)); for (let i = 0; i < n; i++) box(i & 1 ? mat.white : mat.red, len / n + 0.001, 0.09, 0.05, -s * (0.12 + (i + 0.5) * len / n), 0, 0, a); box(mat.dark, 0.5, 0.24, 0.16, s * 0.42, 0, 0, a); const l = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), lampM); l.position.set(-s * len * 0.62, 0.08, 0); a.add(l); arms.push({ a, s }); }
    const e0 = W(-G.half, G.posts ? 1 : 2.3), e1 = W(G.half, G.posts ? 1 : 2.3); list.push({ G, g, arms, open: 0, hold: 0, shut: null, bar: [...e0, ...e1, 0.6, 1.15] }); ctx.collision.setWalls('gate:' + G.n, walls);
    g.traverse(o => { o.updateMatrix(); if (!arms.some(q => q.a === o)) o.matrixAutoUpdate = false; });
    const L = W(G.cabin[1], -G.cabin[0] + 1.6), R = W(0, 1.5); ctx.lightmap.set('gate:' + G.n, [L[0], 2.7, L[1], 1.1, 0.95, 0.7, 7, R[0], 4.6, R[1], 0.7, 0.72, 0.75, 9]);
  }
  let t = 0; const cars = [];
  return { list, update(dt) {
    const p = ctx.player.pos, n = ctx.night; glass.emissiveIntensity = 0.7 * n; t -= dt;
    for (const q of list) {
      const { G } = q, d = Math.hypot(p.x - G.x, p.z - G.z); q.g.visible = d < 420; if (d > 170) continue; for (const b of G.boards ?? []) b.material.emissiveIntensity = 0.55 * n;
      if (t <= 0) { q.want = d < Math.max(15, 9 + Math.abs(ctx.player.speed) * 2.4); if (!q.want) { const v = ctx.modules.traffic?.list?.(190) ?? cars; q.want = v.some(c => Math.hypot(c.x - G.x, c.z - G.z) < 13); } if (q.want) q.hold = 2.2; }
      q.hold -= dt; const goal = q.hold > 0 ? 1 : 0; if (goal && q.open < 0.02 && !q.said) { q.said = true; ctx.events.emit('sfx', { name: 'switch', x: G.x, y: 1, z: G.z, gain: 0.8 }); } if (!goal) q.said = false;
      q.open += Math.max(-dt / 1.9, Math.min(dt / 1.1, goal - q.open)); const e = q.open * q.open * (3 - 2 * q.open); for (const { a, s } of q.arms) { a.rotation.z = -s * e * 1.42; a.updateMatrix(); a.updateMatrixWorld(true); }
      const shut = q.open < 0.3; if (shut !== q.shut) { q.shut = shut; if (shut) ctx.collision.setWalls('boom:' + G.n, q.bar); else ctx.collision.clearWalls('boom:' + G.n); }
    }
    if (t <= 0) t = 0.2;
  } };
}
