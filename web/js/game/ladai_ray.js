// Where a bullet goes: walls and houses (core/collision.js), ground, vehicles, men. One object is used for all answers, whoever keeps it copies it.
//   createRay(ctx, list) -> { ray(x, y, z, dx, dy, dz, far, by) -> { d, x, y, z, nx, ny, nz, what: 'man' | 'car' | 'wall' | 'ground' | 'none', who, car, part }, free(ax, ay, az, bx, by, bz) = nothing solid in between, car(..) = share of the way to the first vehicle, calm(x, z) }
// Children and animals are never hit: the bullet goes past them. Near places of worship, schools and hospitals nobody shoots (calm).
const { sin, cos, min, max, abs, hypot, sqrt, floor } = Math, CHILD = /^(boy|girl|school|bachch|kid|benchgirl|sitboy|sitgirl)/, PERSON = /^(man|lad|jacket|sweater|kurta|chacha|elder|tau|dadi|sikh|office|worker|salwar|saree|college|pony|cardigan|police|pulis|bench|sit|vendor|halwai|kuli|vakeel|conductor|guard|baba|sadhu|pahl|gunda|cook|waiter|fauji)/, CALM = /worship|religious|^school|preschool|college_univ|^hospital|elementary|high_school/, NEAR = 34;
export function createRay(ctx, list) {
  const col = ctx.collision, G = ctx.ground, M = ctx.modules, R = { d: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, what: 'none', who: null, car: null, part: '' }, cells = new Map(), key = (x, z) => floor(x / 64) * 100003 + floor(z / 64);
  for (const p of ctx.data.places ?? []) if (CALM.test(p.cat ?? '')) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(p.x + i * 64, p.z + j * 64); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(p); }
  const calm = (x, z) => { for (const p of cells.get(key(x, z)) ?? []) if (hypot(p.x - x, p.z - z) < NEAR) return true; return false; };
  /** the first vehicle on the way from a to b: 0..1, 1 = none. skip = a vehicle that does not count. Its cabin is narrower than its body, glass does not stop anything but it is hit all the same */
  let car0 = null, cnx = 0, cnz = 0; function car(ax, ay, az, bx, by, bz, skip = null) {
    const S = M.traffic?.sim; car0 = null; if (!S) return 1; let best = 1; const dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    for (const l of [S.list, S.still, M.traffic.guests]) for (const v of l ?? []) {
      if (v === skip || v.gone || v.out) continue; const T = v.T; if (!T || abs((v.y ?? 0) - ay) > 6) continue; const u = max(0, min(1, ((v.x - ax) * dx + (v.z - az) * dz) / L2)); if (hypot(ax + dx * u - v.x, az + dz * u - v.z) > T.len / 2 + 0.6) continue;
      const s = v.fx ?? sin(v.heading), c = v.fz === undefined ? cos(v.heading) : -v.fz, px = ax - v.x, pz = az - v.z, f = px * s - pz * c, r = px * c + pz * s, df = dx * s - dz * c, dr = dx * c + dz * s, hl = T.len / 2, hw = T.hw * 0.94, top = (v.y ?? 0) + (T.two ? 1.0 : T.h * 0.94);
      let a = 0, b = 1, nf = 0, nr = 0; const cut = (p, d, m, isF) => { if (abs(d) < 1e-9) return abs(p) <= m; let q = (-m - p) / d, w = (m - p) / d; if (q > w) { const t = q; q = w; w = t; } if (q > a) { a = q; nf = isF ? -Math.sign(d) : 0; nr = isF ? 0 : -Math.sign(d); } if (w < b) b = w; return a <= b; };
      if (!cut(f, df, hl, true) || !cut(r, dr, hw, false) || a >= best || a <= 0) continue; const y = ay + dy * a; if (y < (v.y ?? 0) + 0.18 || y > top) continue; best = a; car0 = v; cnx = nf * s + nr * c; cnz = -nf * c + nr * s;
    } return best;
  }
  const free = (ax, ay, az, bx, by, bz, skip) => (col.raycast(ax, ay, az, bx, by, bz, 0.5) ?? 1) > 0.985 && car(ax, ay, az, bx, by, bz, skip) > 0.985;
  /** a man: round, 0.44 m wide, the head narrower. o = {x, y, z, k0, low} */
  let part0 = ''; function man(o, x, y, z, dx, dy, dz, far) {
    const px = x - o.x, pz = z - o.z, a = dx * dx + dz * dz; if (a < 1e-6) return far; const b = px * dx + pz * dz, t0 = -b / a; if (t0 < 0 || t0 > far + 0.4) return far; const m = hypot(px + dx * t0, pz + dz * t0); if (m > 0.25) return far; const t = max(0, t0 - sqrt(max(0, 0.25 * 0.25 - m * m) / a)), H = 1.74 * (o.k0 ?? 1) * (1 - 0.36 * (o.low ?? 0)), h = y + dy * t - o.y;
    if (h < 0 || h > H || t > far) return far; const u = h / H; if (u > 0.865) { if (m > 0.135) return far; part0 = 'head'; } else part0 = u < 0.45 ? 'leg' : 'body'; if (part0 === 'leg' && m > 0.2) return far; return t;
  }
  /** who rides a two-wheeler of the traffic: his body is above the box of the vehicle. -> metres */
  function rider(x, y, z, dx, dy, dz, far) { const S = M.traffic?.sim; let best = far, who = null; for (const v of S?.list ?? []) { if (!v.T?.two || v.gone || v.out || v.empty || abs(v.x - x) > far + 1 || abs(v.z - z) > far + 1) continue; O.x = v.x; O.y = (v.y ?? 0) + 0.28; O.z = v.z; const t = man(O, x, y, z, dx, dy, dz, best); if (t < best && y + dy * t > (v.y ?? 0) + 0.85) { best = t; who = v; } } rider.v = who; return best; }
  const O = { x: 0, y: 0, z: 0, k0: 0.86, low: 0 };
  function ray(x, y, z, dx, dy, dz, far = 120, by = null) {
    const bx = x + dx * far, by1 = y + dy * far, bz = z + dz * far; let d = far * (col.raycast(x, y, z, bx, by1, bz, 0.25) ?? 1); R.what = d < far - 0.01 ? 'wall' : 'none'; R.who = R.car = null; R.part = ''; const l = hypot(dx, dz) || 1; R.nx = -dx / l; R.ny = 0; R.nz = -dz / l;
    // the ground: steps of three metres, then halved
    { let a = 0, y0 = G.at(x, z, y, 0.5).y, was = y - y0; for (let s = min(3, d); s <= d + 1e-6 && was > 0; s = s < d ? min(d, s + 3) : d + 1) { const g = G.at(x + dx * s, z + dz * s, min(y, y0 + 1.5), 0.5).y, h = y + dy * s - g; if (h < 0) { let p = a, q = s; for (let i = 0; i < 6; i++) { const m = (p + q) / 2; if (y + dy * m - G.at(x + dx * m, z + dz * m, min(y, y0 + 1.5), 0.5).y < 0) q = m; else p = m; } if (q < d) { d = q; R.what = 'ground'; R.nx = R.nz = 0; R.ny = 1; } break; } a = s; y0 = g; was = h; } }
    const own = by?.V?.g ?? null, k = car(x, y, z, x + dx * d, y + dy * d, z + dz * d, own); if (k < 1) { d *= k; R.what = 'car'; R.car = car0; R.nx = cnx; R.ny = 0; R.nz = cnz; }
    for (const f of list) { if (f === by || f.hp <= 0 || f.V || f.state === 'down') continue; const t = man(f, x, y, z, dx, dy, dz, d); if (t < d) { d = t; R.what = 'man'; R.who = f; R.car = null; R.part = part0; } }
    /* people of the street: who walks, stands, sells, waits; whoever belongs to a story or a job (cast) too. By the name of the model, because not all of them have a kind */ const life = M.traffic?.life, N = life?.fleet?.models; if (life) for (const l of [life.walk, life.near, life.solid, life.actors, ctx.cast?.list]) for (const w of l ?? []) { if (w.gone || w.down || w.dog || w.beast || w.cow || w.thing || w.fighter || w.hl > 0.5 || w.lie || w.hidden || w.seat || w.body || abs(w.x - x) > d + 1 || abs(w.z - z) > d + 1) continue; const n = N?.[w.m]?.name ?? w.kind ?? ''; if (!PERSON.test(n) || CHILD.test(n) || CHILD.test(w.kind ?? '')) continue; const t = man(w, x, y, z, dx, dy, dz, d); if (t < d) { d = t; R.what = 'man'; R.who = w; R.car = null; R.part = part0; } }
    { const t = rider(x, y, z, dx, dy, dz, d); if (t < d) { d = t; R.what = 'man'; R.who = rider.v; R.car = null; R.part = part0; } }
    if (R.what === 'man') { R.nx = -dx / l; R.ny = 0; R.nz = -dz / l; } R.d = d; R.x = x + dx * d; R.y = y + dy * d; R.z = z + dz * d; return R;
  }
  return { ray, free, car, calm, get lastCar() { return car0; } };
}
