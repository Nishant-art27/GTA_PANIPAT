// Keyboard, gamepad, touch and mouse-look. Everything ends up in one plain object: steer -1..1, gas 0..1, brake 0..1, hard (Space), look {yaw,pitch}.
const HELD = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'space', ShiftLeft: 'shift', ShiftRight: 'shift', KeyH: 'horn' };
const TAP = { KeyC: 'camera', KeyE: 'mount', KeyF: 'mount', KeyL: 'light', KeyR: 'reset', KeyN: 'night' };
const typing = e => e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
export function createControls(ctx) {
  const held = {}, taps = [], look = { yaw: 0, pitch: 0, idle: 9, active: false }, pad = { steer: 0, gas: 0, brake: 0, horn: false, prev: [] }, touch = { steer: 0, gas: 0, brake: 0, on: false };
  const C = { steer: 0, gas: 0, brake: 0, hard: 0, horn: false, run: false, slow: false, mx: 0, mz: 0, look, taps, touched: false, source: 'keys' };
  let lost = false, upAt = 0, dash = false; // W twice within a third of a second: he runs until W is let go
  const first = () => { if (!C.touched) { C.touched = true; } };
  addEventListener('keydown', e => {
    first(); if (ctx.uiFocus || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const h = HELD[e.code], t = TAP[e.code];
    if (e.getModifierState) C.slow = e.getModifierState('CapsLock'); if (h === 'up' && !e.repeat) { const t = performance.now(); if (t - upAt < 330) dash = true; upAt = t; }
    if (h) { held[h] = true; C.source = 'keys'; if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); }
    if (t && !e.repeat) taps.push(t); if ((e.code === 'Space' || e.code === 'KeyH' && ctx.player.mode === 'walk') && !e.repeat) C.jump = true; // H: the horn button on a phone jumps when on foot
  });
  addEventListener('keyup', e => { const h = HELD[e.code]; if (h) held[h] = false; if (h === 'up') dash = false; if (e.getModifierState) C.slow = e.getModifierState('CapsLock'); });
  const clear = () => { for (const k in held) held[k] = false; }; addEventListener('blur', clear); document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });

  // --- mouse look: drag anywhere on the 3D view; when walking a click captures the pointer (Esc frees it) ---------------------
  const el = ctx.canvas; let drag = null; el.style.touchAction = 'none';
  const turn = (dx, dy, k = 0.0032) => { k *= (ctx.settings.look ?? 1) * (C.fine ?? 1) /* slower while he aims, game/hathiyar.js */; look.yaw += dx * k; look.pitch = Math.max(-1.35, Math.min(1.35, look.pitch + dy * k)); look.idle = 0; };
  el.addEventListener('pointerdown', e => { first(); if (e.pointerType === 'touch') return touchDown(e); if (ctx.uiFocus) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } });
  el.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return touchMove(e);
    if (document.pointerLockElement === el) return turn(e.movementX, e.movementY, 0.0024);
    if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); look.active = true; turn(dx, dy);
  });
  const up = e => { if (e.pointerType === 'touch') return touchUp(e); if (drag && drag.moved < 4 && ctx.player.mode === 'walk' && !ctx.uiFocus && e.type === 'pointerup' && el.requestPointerLock) { try { el.requestPointerLock()?.catch?.(() => {}); } catch { /* not allowed right now */ } } drag = null; look.active = false; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  document.addEventListener('pointerlockchange', () => { lost = document.pointerLockElement !== el; });

  // --- touch: left half = steering (thumb slides sideways), right half = throttle up / brake down, second finger on the right = look ---
  const fingers = new Map(); let pads = null;
  const showPads = () => {
    if (pads) return; touch.on = true; pads = document.createElement('div'); pads.id = 'bike-touch'; pads.setAttribute('aria-hidden', 'true');
    pads.innerHTML = '<i class="L"><b></b></i><i class="R"><b></b></i>'; const s = document.createElement('style');
    s.textContent = '#bike-touch{position:fixed;inset:0;pointer-events:none;z-index:5}#bike-touch i{position:absolute;bottom:max(26px,env(safe-area-inset-bottom));border-radius:999px;background:rgba(10,14,20,.28);border:1.5px solid rgba(255,255,255,.35)}#bike-touch .L{left:max(26px,env(safe-area-inset-left));width:170px;height:64px}#bike-touch .R{right:max(26px,env(safe-area-inset-right));width:64px;height:170px}#bike-touch b{position:absolute;left:50%;top:50%;width:50px;height:50px;margin:-25px;border-radius:50%;background:rgba(255,255,255,.6)}';
    document.head.append(s); document.body.append(pads);
  };
  const thumb = (cls, x, y) => { const b = pads?.querySelector(cls + ' b'); if (b) b.style.transform = `translate(${x}px,${y}px)`; };
  function touchDown(e) {
    if (ctx.uiFocus) return; showPads(); const side = e.clientX < innerWidth / 2 ? 'L' : 'R', used = [...fingers.values()].some(f => f.side === side);
    fingers.set(e.pointerId, { side: used ? 'look' : side, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY });
  }
  function touchMove(e) {
    const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y;
    if (f.side === 'look') turn(e.clientX - f.lx, e.clientY - f.ly, 0.005);
    else if (f.side === 'L') { touch.steer = Math.max(-1, Math.min(1, dx / 60)); touch.my = Math.max(-1, Math.min(1, -dy / 60)); thumb('.L', touch.steer * 55, 0); }
    else { const v = Math.max(-1, Math.min(1, -dy / 60)); touch.gas = Math.max(0, v); touch.brake = Math.max(0, -v); thumb('.R', 0, -v * 55); }
    f.lx = e.clientX; f.ly = e.clientY;
  }
  function touchUp(e) { const f = fingers.get(e.pointerId); fingers.delete(e.pointerId); if (f?.side === 'L') { touch.steer = 0; touch.my = 0; thumb('.L', 0, 0); } if (f?.side === 'R') { touch.gas = touch.brake = 0; thumb('.R', 0, 0); } }

  // --- gamepad: left stick / dpad steer, triggers gas+brake, A horn (on foot: jump), B in and out, X light, Y camera, Start reset ---------------------
  const dead = v => Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88;
  function readPad(dt) {
    pad.steer = pad.gas = pad.brake = pad.my = 0; pad.horn = pad.run = false; let g = null; for (const q of navigator.getGamepads?.() ?? []) if (q?.connected && q.buttons.length >= 8) { g = q; break; } if (!g) { pad.on = false; return; }
    pad.on = true; const b = i => g.buttons[i]?.value ?? 0, hit = (i, name) => { const on = b(i) > 0.5; if (on && !pad.prev[i]) { taps.push(name); first(); } pad.prev[i] = on; };
    pad.steer = dead(g.axes[0] ?? 0) + (b(15) - b(14)); pad.my = -dead(g.axes[1] ?? 0); pad.gas = b(7); pad.brake = b(6); pad.horn = b(0) > 0.5; pad.run = b(10) > 0.5 || b(5) > 0.5;
    const rx = dead(g.axes[2] ?? 0), ry = dead(g.axes[3] ?? 0); if (rx || ry) turn(rx * dt * 900, ry * dt * 600);
    hit(1, 'mount'); hit(2, ctx.modules.hathiyar?.armed ? 'load' : 'light'); hit(3, 'camera'); hit(9, 'reset'); hit(8, 'night'); const j = b(0) > 0.5; if (j && !pad.j) C.jump = true; pad.j = j; C.vib = g.vibrationActuator;
  }
  C.rumble = (strong, ms) => { try { C.vib?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, strong * 0.6) }); } catch { /* no motor */ } };
  C.locked = () => document.pointerLockElement === el;
  C.update = dt => {
    readPad(dt); if (ctx.uiFocus) { clear(); taps.length = 0; if (C.locked()) document.exitPointerLock?.(); }
    if (lost && ctx.player.mode !== 'walk') lost = false;
    const k = (a, b) => (held[a] ? 1 : 0) - (held[b] ? 1 : 0), clamp = v => Math.max(-1, Math.min(1, v));
    C.steer = clamp(k('right', 'left') + pad.steer + touch.steer); C.gas = Math.min(1, (held.up ? 1 : 0) + pad.gas + touch.gas); C.brake = Math.min(1, (held.down ? 1 : 0) + pad.brake + touch.brake); C.hard = held.space ? 1 : 0;
    C.horn = !!held.horn || pad.horn; C.run = !!held.shift || dash && !!held.up || pad.run || (touch.my ?? 0) > 0.95; C.analog = !!(pad.steer || touch.steer); C.up = (!!held.shift || pad.run) && ctx.player.mode !== 'walk';
    C.mx = clamp(k('right', 'left') + pad.steer + touch.steer); C.mz = clamp(k('up', 'down') + pad.my + (touch.my ?? 0) + touch.gas - touch.brake);
    look.idle += dt; if (look.active || C.locked()) look.idle = Math.min(look.idle, 0.2);
  };
  C.pressed = () => Object.values(held).some(Boolean) || pad.gas > 0.1 || touch.gas > 0.1;
  return C;
}
