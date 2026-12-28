// Where the camera looks while the main menu is open (game/intro.js): every word of the menu has a view of its own in the living city round the player, and the camera travels from one to the next. The pointer moves it a little.
//   makeViews(ctx) -> { to(name), step(dt, f), here() }      f = { pos, look, fov, roll } as in intro.js
// CONTINUE = he himself, PLAY = the roofs of his part of the city, STORY = low along his street, SETTINGS = from above like a plan, EXIT = into the evening sun.
const { sin, cos, min, max, hypot, atan2, tan, PI, sqrt } = Math, soft = u => u * u * u * (u * (6 * u - 15) + 10), lerp = (a, b, t) => a + (b - a) * t;
export function makeViews(ctx) {
  const P = ctx.player, M = ctx.modules; let name = '', was = null, k = 1, T = 1.5, t = 0, mx = 0, my = 0, px = 0, py = 0, spot = null, key = '';
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
  /** in a room: the street before its door */
  const here = () => { const a = M.inside?.now && M.inside.visit?.at; return a ? { x: a.x + a.nx * 7, y: P.pos.y, z: a.z + a.nz * 7, h: atan2(a.nx, -a.nz), room: true } : { x: P.pos.x, y: P.pos.y, z: P.pos.z, h: P.heading }; };
  const clear = (c, a, r, y) => { for (let s = 0.7; s <= r + 0.4; s += 0.45) { const q = { x: c.x + sin(a) * s, y: c.y, z: c.z - cos(a) * s }; if (ctx.collision.resolve(q, 0.3, c.y + (y > 1 ? 0.2 : 0)).hit) return false; } return true; };
  /** a free place to look at him from: rather from the front, never through a wall */
  function portrait(c) { const n = [c.x, c.z, c.h].map(v => v.toFixed(1)).join(); if (n === key) return spot; key = n; spot = null; for (const r of [3.7, 3.0, 2.4]) for (const a of [0.55, -0.55, 0.95, -0.95, 0.15, 1.5, -1.5, 2.3, -2.3]) if (!spot && clear(c, c.h + a, r, 1)) spot = { a: c.h + a, r }; return spot; }
  /** moves the thing one looks at out of the way of the words: into the right part of the picture */
  function aside(f, c, y, part) { const as = ctx.camera.aspect; if (as < 1.1) return; const dx = c.x - f.pos[0], dz = c.z - f.pos[2], d = hypot(dx, dz) || 1, off = d * tan(f.fov * PI / 360) * as * part; f.look[0] = c.x + dz / d * off; f.look[1] = y; f.look[2] = c.z - dx / d * off; }
  const V = {
    title(f, c) { const a = c.h + 2.4 + t * 0.045; f.pos = [c.x + sin(a) * 34, c.y + 21 + 3 * sin(t * 0.12), c.z - cos(a) * 34]; f.look = [c.x, c.y + 3, c.z]; f.fov = 44; },
    continue(f, c) { const s = c.room ? null : portrait(c); if (!s) { const a = c.h + 0.5 + t * 0.03, r = c.room ? 15 : 9; f.pos = [c.x + sin(a) * r, c.y + (c.room ? 5.5 : 6), c.z - cos(a) * r]; f.fov = 46; aside(f, c, c.y + 1.4, -0.10); return; } const a = s.a + 0.07 * sin(t * 0.22), walk = P.mode === 'walk', car = walk ? 0 : max(0, (P.hl ?? 1) - 1.1), r = s.r * (walk ? 0.80 : 1) + car * 2.1; /* a car needs more room than a motorbike */ f.pos = [c.x + sin(a) * r, c.y + 1.18 + 0.35 * min(1.6, car) + 0.10 * sin(t * 0.17), c.z - cos(a) * r]; f.fov = 38; aside(f, c, c.y + (walk ? 1.24 : 1.0 - 0.2 * min(1, car)), -0.17); /* between the words and the figures */ },
    play(f, c) { const a = c.h + 2.5 + t * 0.022; f.pos = [c.x + sin(a) * 88, c.y + 46, c.z - cos(a) * 88]; f.look = [c.x - sin(a) * 60, c.y + 6, c.z + cos(a) * 60]; f.fov = 48; },
    story(f, c) { const S = sin(c.h), K = -cos(c.h), u = 1.6 * sin(t * 0.16); f.pos = [c.x + S * (-6.5 + u) - K * 0.9, c.y + 3.3, c.z + K * (-6.5 + u) + S * 0.9]; /* over the roofs of the cars that come by */ if (!clear({ ...c, h: 0 }, atan2(f.pos[0] - c.x, c.z - f.pos[2]), 6.6, 0)) { f.pos[0] = c.x - S * 3; f.pos[1] = c.y + 6; f.pos[2] = c.z - K * 3; } f.look = [c.x + S * 14, c.y + 2.6, c.z + K * 14]; f.fov = 58; },
    settings(f, c) { const a = c.h + t * 0.03; f.pos = [c.x + sin(a) * 9, c.y + 74, c.z - cos(a) * 9]; f.look = [c.x, c.y, c.z]; f.fov = 46; },
    exit(f, c) { const q = ctx.uniforms.uCitySun.value, l = hypot(q.x, q.z) || 1, sx = q.x / l, sz = q.z / l; f.pos = [c.x - sx * 46, c.y + 31 + 1.5 * sin(t * 0.1), c.z - sz * 46]; f.look = [c.x + sx * 200, c.y + 27 + max(-6, min(44, q.y * 150)), c.z + sz * 200]; f.fov = 42; },
  };
  const F = { pos: [0, 0, 0], look: [0, 0, 0], fov: 45 };
  return {
    here, get name() { return name; }, to(n, secs) { if (!V[n]) n = 'continue'; if (n === name) return; was = name ? { pos: [...F.pos], look: [...F.look], fov: F.fov } : null; name = n; k = was ? 0 : 1; T = secs ?? 1.55; },
    step(dt, f) {
      t += dt; px += (mx - px) * (1 - Math.exp(-dt * 3)); py += (my - py) * (1 - Math.exp(-dt * 3)); const c = here(); V[name](F, c);
      if (k < 1) { k = min(1, k + dt / T); const u = soft(k), d = hypot(F.pos[0] - was.pos[0], F.pos[1] - was.pos[1], F.pos[2] - was.pos[2]), up = 4 * u * (1 - u) * min(16, d * 0.22); /* in a bow over the roofs, not through the houses */ const a = was, G = { pos: [], look: [] }; for (let i = 0; i < 3; i++) { G.pos[i] = lerp(a.pos[i], F.pos[i], u) + (i === 1 ? up : 0); G.look[i] = lerp(a.look[i], F.look[i], u); } F.pos = G.pos; F.look = G.look; F.fov = lerp(a.fov, F.fov, u); }
      const dx = F.look[0] - F.pos[0], dy = F.look[1] - F.pos[1], dz = F.look[2] - F.pos[2], d = hypot(dx, dz) || 1, D = min(60, sqrt(d * d + dy * dy)), g = 0.035 * D; // the pointer
      for (let i = 0; i < 3; i++) { f.pos[i] = F.pos[i]; f.look[i] = F.look[i]; } f.pos[0] += -dz / d * px * g * 0.5; f.pos[2] += dx / d * px * g * 0.5; f.pos[1] = max(c.y + 0.35, f.pos[1] - py * g * 0.35); f.look[0] += -dz / d * px * g * -0.3; f.look[2] += dx / d * px * g * -0.3; f.fov = F.fov; f.roll = 0;
    },
  };
}
