// The views while driving, for every vehicle: chase, close, first (rider's eyes or over the bonnet), cine. Views on foot are in camera.js.
// Everything that moves the camera is a spring that is solved exactly for the time of the frame, so the picture glides the same way at 30, 60 or 144 frames per second and never starts or stops with a jerk.
// Writes ctx.camera (position, quaternion, fov), keeps its own state and never reads the camera back, so camera.js may blend on top of it.
import * as THREE from 'three';
const MODES = ['chase', 'close', 'first', 'cine'], TITLE = { chase: 'Chase camera', close: 'Close camera', first: "Driver's eyes", cine: 'Cinematic camera' };
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = (rate, dt) => 1 - Math.exp(-rate * dt), sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wobble = t => Math.sin(t * 1.7) * 0.5 + Math.sin(t * 2.9 + 1.3) * 0.3 + Math.sin(t * 5.3 + 0.7) * 0.2;
/** critically damped spring, exact for any dt: moves o = {x, v} towards `to` (w = stiffness, 1/s) and never swings past it */
const glide = (o, to, w, dt) => { const d = o.x - to, e = Math.exp(-w * dt), t = (o.v + w * d) * dt; o.x = to + (d + t) * e; o.v = (o.v - w * t) * e; return o.x; };
const PEEK = [0.5, 1, 1.7, 2.6]; // so much higher the cinematic camera may go (m)
const NO_LOOK = { yaw: 0, pitch: 0, idle: 9 };
export function createDriveCamera(ctx) {
  const cam = ctx.camera, pivot = new THREE.Vector3(), want = new THREE.Vector3(), aim = new THREE.Vector3(), up = new THREE.Vector3(), tmp = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ'), quat = new THREE.Quaternion(), mat = new THREE.Matrix4();
  const s = () => ({ x: 0, v: 0 }), S = { yaw: s(), base: s(), dist: s(), arm: s(), lead: s(), tilt: s(), lift: s(), cap: s(), over: s(), top: s(), peek: s(), speed: s(), low: s(), fov: s(), roll: s(), turn: 0, look: 0, lookV: 0, calm: 0, way: null, wayT: 0 }; let mode = 0, snap = true, t = 0, shake = 0, free = 9, lx = 0, lz = 0, shot = 0, shotT = 0; const fix = new THREE.Vector3();
  const floor = (x, z, y) => ctx.ground.at(x, z, y, 0.6).y, set = (o, x) => { o.x = x; o.v = 0; return x; };
  /** sizes that depend on the vehicle: distance, height of the point it looks at, how steep it looks down */
  const shape = q => { const two = q.two, h = q.spec?.tall ?? 1.7, len = 2 * (q.hl ?? 1.02); return { two, h, len, dist: 1.9 + 0.98 * len + 0.25 * h + (two ? 0.37 : 0), eye: two ? 1.22 : h > 2 ? 0.3 + 0.66 * h : 0.42 + 0.56 * h, down: two ? 0.17 : 0.18 }; };
  /** highest place for the camera under a bridge the vehicle can pass under (1.35 m below the road up there), no bridge: no limit */
  function deck(x, z, y) { let r = 1e9; ctx.ground.each(x, z, (i, sy) => { if (sy > y + 4 && sy - 1.35 < r) r = sy - 1.35; }); return r; }
  /** how far can the camera go from the vehicle before it meets a wall? side = test also this far left and right. Poles and trunks are no walls: they pass through the picture */
  function reach(from, to, side) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, L = Math.hypot(dx, dy, dz) || 1, f = Math.hypot(dx, dz) || 1, sx = -dz / f * side, sz = dx / f * side; let r = 1; const C = ctx.collision;
    for (let k = -1; k < 2; k++) { if (!side && k) continue; const a = C.raycast(from.x, from.y, from.z, to.x + sx * k, to.y, to.z + sz * k, 1.3); if (a < r) r = a; } return r < 1 ? Math.max(0.1, r * L - 0.34) : L;
  }
  const shots = [[3.1, 0.55, 0.7, 0.72, 42], [-1.7, 0.42, 4.6, 0.8, 46], [-3.6, 0.9, -1.7, 0.75, 44], [1.5, 0.34, -3.1, 0.75, 52], [0.3, 4.6, -8.2, 1.2, 50], null]; // right, up, forward, height it looks at, fov; for a motorbike, bigger vehicles stretch them
  const api = {
    names: MODES, name: () => MODES[mode], set(n) { const i = MODES.indexOf(n); if (i >= 0) { mode = i; snap = true; } }, get yaw() { return S.yaw.x; }, state: S,
    next() { mode = (mode + 1) % MODES.length; shotT = 0; snap = true; ctx.events.emit('toast', TITLE[MODES[mode]]); },
    kick(v) { shake = Math.min(1, shake + v); }, reset() { snap = true; },
    /** view: { phys, eye (rider's own bike: where his eyes are), look (mouse look {yaw, pitch, idle}) } */
    update(dt, view) {
      const ph = view.phys, p = ph.p, K = shape(ph), L = view.look ?? ctx.modules.bike?.controls?.look ?? NO_LOOK, name = MODES[mode], v = Math.abs(ph.v), sv = snap ? set(S.speed, v) : glide(S.speed, v, 5, dt), f = Math.min(1, sv / 27.78), fast = clamp((sv - 27.78) / 27.78, 0, 1), /* distance and lens follow the speed gently: a crash from 60 to 0 must not pull the camera forward */ down = !!ph.down, x = p.pos.x, z = p.pos.z, h = p.heading; t += dt; if (Math.hypot(x - lx, z - lz) > 12) snap = true; lx = x; lz = z;
      // mouse look swings back by itself while driving
      if (L.idle > 1.1 && (v > 2 || name === 'first')) { const k = ease(v > 2 ? 2.6 : 1.4, dt); L.yaw = wrap(L.yaw); L.yaw -= L.yaw * k; L.pitch -= L.pitch * k; }
      S.lookV = snap ? 0 : S.lookV + (clamp(wrap(L.yaw - S.look) / Math.max(dt, 1e-3), -4, 4) - S.lookV) * ease(14, dt); S.look = L.yaw; // how fast the mouse swings the view
      shake *= Math.exp(-dt * 4.5); const q = shake * shake * 0.05 + f * f * 0.0012 + fast * fast * 0.0010 + Math.min(0.4, Math.abs(ph.sf.x) * 2.2) * (K.two ? 0.012 : 0.006) * f, jy = wobble(t * 9) * q, jp = wobble(t * 11 + 40) * q, jr = wobble(t * 7 + 90) * q * 0.7;
      S.turn += ((down ? 0 : ph.yaw) - S.turn) * ease(7, dt); const slope = ph.slope ?? 0, y = ph.Y ?? p.pos.y; let fov, roll = 0, mid = 0; if (snap) { set(S.yaw, h); set(S.base, y); set(S.lead, 0); set(S.tilt, slope); set(S.dist, 0); set(S.lift, 0); set(S.cap, 0); set(S.over, 0); set(S.top, 99); set(S.low, 0); S.turn = 0; S.calm = 0; S.way = null; } S.calm = down ? 1 : S.calm * Math.exp(-dt / 0.9);
      // the height follows roads and ramps, bumps are left out. Going up a ramp it does not lag behind (the climb is known from the slope)
      if (Math.abs(y - S.base.x) > 3) set(S.base, y); const wb = ph.airT > 0.08 ? 7 : 11; const base = glide(S.base, y + (ph.airT > 0.08 ? 0 : 2 * Math.sin(slope) * ph.v / wb), wb, dt), tilt = glide(S.tilt, slope, 5, dt);
      if (name === 'first') {
        const fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx, lean = K.two ? ph.lean : (p.lean ?? 0);
        if (view.eye && K.two) { want.copy(view.eye); want.x -= fx * 0.07; want.z -= fz * 0.07; want.y -= 0.045; }
        else { const big = K.h > 2.05, fo = K.two ? -0.05 : big ? K.len / 2 + 0.04 : K.len * 0.13, hi = K.two ? K.h * 0.93 : big ? K.h * 0.62 : K.h * 0.80, sd = K.two ? Math.sin(lean) * hi * 0.6 : 0; want.set(x + fx * fo + rx * sd, p.pos.y + hi + Math.sin(slope) * fo + (y - p.pos.y) * 0.8, z + fz * fo + rz * sd); }
        e.set((K.two ? tilt * 0.85 - 0.26 : tilt - 0.07) - L.pitch + jp, -(h + L.yaw + clamp(S.turn * (K.two ? 0.30 : 0.16), -0.32, 0.32)) + jy, -lean * (K.two ? 0.55 : 0.8) + jr); { const dx = want.x - x, dz = want.z - z, l = Math.hypot(dx, dz), k = 1 + 0.14 / (l || 1), hit = l > 0.02 ? ctx.collision.raycast(x, want.y, z, x + dx * k, want.y, z + dz * k) : 1; if (hit < 1) { const n = Math.max(0, hit * k - 0.14 / l); want.x = x + dx * n; want.z = z + dz * n; } } /* the rider leans over, or the nose touches a wall: the eyes stay on this side */ cam.position.copy(want); cam.quaternion.setFromEuler(e); set(S.yaw, h); fov = K.two ? lerp(82, 90, f * f) : lerp(66, 78, f * f); finish(fov, dt); return;
      }
      if (name === 'cine') {
        shotT -= dt; const fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx, k = K.dist / 4.7; if (shotT <= 0 || snap) { shot = snap ? 0 : (shot + 1) % shots.length; shotT = 9; free = 9; set(S.arm, 99); set(S.peek, -1); if (!shots[shot]) { if (v < 6) shot = 0; else { fix.set(x + fx * v * 3 + rx * 3.4 * k, 0, z + fz * v * 3 + rz * 3.4 * k); fix.y = floor(fix.x, fix.z, p.pos.y + 1) + 0.7; shotT = 6; } } }
        const c = shots[shot], drift = wobble(t * 0.35) * 0.25; aim.set(x, base + (c ? c[3] : 0.9) * (0.4 + 0.6 * k), z); if (c) { want.set(x + (rx * (c[0] + drift) + fx * (c[2] + drift * 2)) * k, base + c[1] * (0.5 + 0.5 * k), z + (rz * (c[0] + drift) + fz * (c[2] + drift * 2)) * k); fov = c[4]; } else { want.copy(fix); fov = clamp(70 - want.distanceTo(aim) * 1.1, 22, 60); }
        if (L.yaw || L.pitch) { tmp.copy(want).sub(aim); const a = -L.yaw, ca = Math.cos(a), sa = Math.sin(a), nx = tmp.x * ca + tmp.z * sa; tmp.z = tmp.z * ca - tmp.x * sa; tmp.x = nx; want.copy(aim).add(tmp); want.y = Math.max(base + 0.3, want.y + L.pitch * 3); }
        { const hid = q => ctx.collision.raycast(x, base + 0.15, z, want.x, want.y + q, want.z, 1.3) < 1, q = c && hid(0) ? PEEK.find(q => !hid(q)) ?? 0 : 0; want.y += snap || S.peek.x < 0 ? set(S.peek, q) : glide(S.peek, q, 3.5, dt); } // a kerb or a parapet in between hides the wheels: look over it (behind a house nothing helps, there the arm gets shorter)
        if (hold(aim, want, dt, 1, 0) < 0.45 && c) shotT = Math.min(shotT, 0.25);
      } else {
        const close = name === 'close', near = close ? (K.two ? 0.68 : 0.76) : 1; // the camera swings round behind the vehicle: it starts gently, looks a little into the curve and arrives without swinging past
        // A bike that lies there may turn as it likes: the camera stays on the side it came from, or moves to the nearest side with a free view, and swings round gently when it stands again
        const w = down ? 3 : lerp(3.4, 5.6, sstep(1, 14, v)) * lerp(1, 0.42, S.calm), yaw = S.yaw; if (!down) { S.way = null; if (Math.abs(wrap(h - yaw.x)) > 2.6 && v < 1) yaw.v *= 0.5; } else { S.way ??= yaw.x + yaw.v / w; if ((S.wayT -= dt) <= 0) { S.wayT = 0.15; S.way = sight(x, base + K.eye, z, S.way, K.dist * near); } } const to = yaw.x + wrap((down ? S.way ?? h : h + S.turn * (1.55 / w)) - yaw.x); if (!snap) glide(yaw, to, w, dt); yaw.x = wrap(yaw.x);
        const push = glide(S.dist, clamp((ph.accel || 0) * 0.075, -0.65, 0.42), 4.5, dt), D = K.dist * near * lerp(1, 1.24, f) + push, a = yaw.x + L.yaw, lead = glide(S.lead, clamp(S.turn * 0.42, -0.42, 0.42) * Math.min(1, v / 8) * (Math.abs(L.yaw) < 0.4 ? 1 : 0), 3.6, dt);
        const flat = (close ? K.down * 0.8 : K.down) + L.pitch - tilt * 0.8, pi = clamp(flat + S.lift.x * 0.30, -0.2, 1.35), still = 1 - sstep(0.5, 2.5, v), pr = clamp(flat + S.lift.x * 0.30 * (1 - still), -0.2, 1.35), cp = Math.cos(pr), side = K.two ? ph.lean * 0.35 * (1 - sstep(0.75, 1.15, Math.abs(ph.lean))) : 0; pivot.set(x + Math.cos(h) * side, base + K.eye - (close ? 0.05 : 0), z + Math.sin(h) * side); want.set(pivot.x - Math.sin(a) * cp * D, pivot.y + Math.sin(pr) * D, pivot.z + Math.cos(a) * cp * D);
        const r = hold(pivot, want, dt, clamp(K.dist / 4.7, 1, 2.4), S.turn * 0.22 + yaw.v * 0.1 + S.lookV * 0.16), ahead = (3.2 + f * 3 + fast * 3) * Math.max(1, K.dist / 6.5); raise(want, pi, a, r * D, D, pi - pr > 1e-3, dt); // standing: how much room there is, is looked up without the lift. With it the view would open over a low wall, the camera go back, the lift sink, the wall be in the way again, and so on for ever
        glide(S.lift, sstep(0.75, 0.2, r) || (1 - sstep(0.2, 0.75, r)), 5, dt); const lies = K.two ? sstep(0.6, 1.25, Math.abs(ph.lean)) : 0; want.y += S.lift.x * (K.two ? 0.95 + 0.75 * lies : 0.55 * K.h); // no room behind: the camera goes up and looks over the vehicle, higher when it lies on the ground
        aim.set(pivot.x + Math.sin(a + lead * 0.5) * ahead, pivot.y + 0.12 - Math.tan(pi) * ahead * 0.55, pivot.z - Math.cos(a + lead * 0.5) * ahead); fov = K.two ? lerp(close ? 58 : 60, close ? 70 : 74, f * f) + fast * 9 : lerp(56, 69, f * f) + fast * 7; roll = K.two ? -ph.lean * 0.1 * (1 - lies) : 0; mid = K.two ? lerp(0.7, 0.35, lies) : 0.5 * K.h;
      }
      const roof = Math.min(deck(want.x, want.z, p.pos.y), deck(x, z, p.pos.y)); glide(S.cap, Math.max(0, want.y - roof), 9, dt); want.y = Math.min(want.y - S.cap.x, Math.max(deck(want.x, want.z, p.pos.y), p.pos.y + 0.5));
      { let top = 0; ctx.ground.each(want.x, want.z, (i, sy) => { if (sy > p.pos.y + 0.9 && sy <= p.pos.y + 4 && want.y > sy - 1.1 && want.y < sy + 0.4) top = Math.max(top, sy + 0.4 - want.y); }); want.y += glide(S.over, top, top ? 14 : 5, dt); }
      const g = floor(want.x, want.z, Math.max(want.y, p.pos.y + 0.4)) + 0.32; if (want.y < g) want.y = g;
      if (mid) { const run = Math.hypot(aim.x - want.x, aim.z - want.z), now = Math.atan2(aim.y - want.y, run), most = Math.atan2(y + mid - want.y, Math.hypot(x - want.x, z - want.z)) + Math.atan(0.62 * Math.tan(S.fov.x * Math.PI / 360 || 0.52)), low = snap ? set(S.low, Math.max(0, now - most)) : glide(S.low, Math.max(0, now - most), 8, dt); if (low > 1e-4) aim.y = want.y + Math.tan(Math.max(-1.35, now - low)) * run; } // the vehicle never leaves the picture at the lower edge: with a wall close behind the camera looks down at it
      const rr = glide(S.roll, roll, 9, dt) + jr; up.set(Math.sin(rr) * Math.cos(S.yaw.x), Math.cos(rr), Math.sin(rr) * Math.sin(S.yaw.x)); mat.lookAt(want, aim, up); quat.setFromRotationMatrix(mat); cam.position.copy(want); cam.quaternion.copy(quat); if (q > 1e-5) { cam.rotateX(jp); cam.rotateY(jy); } finish(fov, dt);
    } };
  /** from which side does one see the place (x, y, z)? The direction a if there is room for 0.7 of the arm D, else the nearest one that has it, else the one with the most */
  function sight(x, y, z, a, D) {
    let best = a, most = 0; pivot.set(x, y, z); for (let n = 0; n < 9; n++) for (const q of n ? [1, -1] : [1]) { const b = a + q * n * 0.21; up.set(x - Math.sin(b) * 0.98 * D, y + 0.17 * D, z + Math.cos(b) * 0.98 * D); const r = reach(pivot, up, 0.5); if (r > 0.7 * D) return b; if (r > most) { most = r; best = b; } } return best;
  }
  /** Keeps the arm out of walls. Walls that come near are seen early (wide rays, and where the camera will be in a moment), so the arm gets shorter smoothly; the narrow ray is the hard limit. It grows back slowly. -> share of the wanted length */
  function hold(from, to, dt, wide, swing) {
    const L = to.distanceTo(from) || 1, hard = reach(from, to, 0.26); let soft = hard; tmp.copy(to).sub(from); { const c = Math.cos(swing), n = Math.sin(swing); up.set(from.x + tmp.x * c - tmp.z * n, to.y, from.z + tmp.x * n + tmp.z * c); } // up is only a spare vector here
    for (const [q, w] of [[to, 0.75 * wide], [up, 0.3 * wide]]) { const r = reach(from, q, w); if (r < soft) soft = r; } soft = Math.min(L, Math.max(soft, hard * 0.55)); const A = S.arm;
    if (snap || A.x > L + 1 || A.x <= 0) set(A, Math.min(hard, soft)); else { free = soft < A.x - 0.02 ? 0 : free + dt; if (soft < A.x) glide(A, soft, 11, dt); else if (free > 0.25) glide(A, soft, 2.6, dt); else A.v = 0; if (A.x > hard) { const next = Math.max(hard, hard + (Math.min(A.x, L) - hard) * Math.exp(-20 * dt) - 1.5 * dt), d = next / L; A.x = Math.abs(S.lookV) > 0.3 || house(from.x + tmp.x * d, from.y + tmp.y * d, from.z + tmp.z * d) ? hard : next; A.v = Math.min(0, A.v); } } // a corner comes in between: a quick glide of a few frames as long as the camera stands in the open; at once when it would be in a house, or while the mouse swings the view
    const d = Math.min(A.x, L); to.copy(from).addScaledVector(tmp, d / L); return d / L;
  }
  /** Puts the camera (to) on the lifted line: as far from the pivot as the arm is long, or as far as there is room up there. Corners come in with a quick glide, like in hold() */
  function raise(to, pitch, a, len, D, test, dt) {
    const c = Math.cos(pitch), dx = -Math.sin(a) * c, dy = Math.sin(pitch), dz = Math.cos(a) * c, T = S.top, put = (o, d) => o.set(pivot.x + dx * d, pivot.y + dy * d, pivot.z + dz * d);
    const room = test ? reach(pivot, put(up, D), 0.26) : D; // the ray goes the whole way: a shorter one would open wider at the sides and catch corners the arm does not see
    if (snap || T.x > D) set(T, D); if (room >= T.x) glide(T, room, 2.6, dt); else { const now = Math.min(T.x, len); set(T, Math.abs(S.lookV) > 0.3 ? room : Math.max(room, room + (now - room) * Math.exp(-20 * dt) - 1.5 * dt)); if (room < now) { put(up, T.x); if (house(up.x, up.y, up.z)) set(T, room); } }
    put(to, Math.min(len, T.x));
  }
  const house = (x, y, z) => { const C = ctx.collision, o = C.buildingAt?.(x, z) ?? -1; return o >= 0 && (C.b?.h?.[o] ?? 99) > y - 0.3; };
  function finish(f, dt) { if (snap) set(S.fov, f); else glide(S.fov, f, 4.5, dt); if (Math.abs(cam.fov - S.fov.x) > 0.02) { cam.fov = S.fov.x; cam.updateProjectionMatrix(); } snap = false; }
  return api;
}
