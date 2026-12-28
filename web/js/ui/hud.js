// What you see while riding: map dial with compass, speed dial with gears, the plate with road and colony, day/night switch, tools, messages.
// Rule for cost: text and attributes are written only when they change; everything that moves every frame is one transform on its own layer.
import { h, s, icon, key, text, show, stone, clear, coarse } from './dom.js';
import { roadInfo } from './names.js';

const TOP = 200, A = v => -135 + 270 * Math.min(TOP, Math.max(0, v)) / TOP; // dial angle in degrees, 0 = up
const polar = (r, deg) => { const a = deg * Math.PI / 180; return [Math.sin(a) * r, -Math.cos(a) * r]; };
const tick = (r0, r1, deg) => { const [a, b] = polar(r0, deg), [c, d] = polar(r1, deg); return `M${a.toFixed(2)} ${b.toFixed(2)}L${c.toFixed(2)} ${d.toFixed(2)}`; };

export function createHud(ui) {
  const { ctx, root } = ui, P = ctx.player;
  // --- map dial: the ring turns with the bike, so the letter at the top is where you are heading ---
  const rose = s('g', null, s('path', { class: 'tick', d: Array.from({ length: 24 }, (_, i) => i % 6 ? tick(44.4, 47.4, i * 15) : '').join('') }));
  for (const [c, d] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) rose.append(s('g', { transform: `rotate(${d})` }, c === 'N' && s('circle', { class: 'n', r: 4.3, cx: 0, cy: -46 }), s('text', { class: c === 'N' ? 'nt' : '', y: -43.6 }, c)));
  const roseSvg = s('svg', { viewBox: '-50 -50 100 100', class: 'rose' }, rose), me = s('path', { class: 'me', d: 'M0-6.5L4.9 5.4L0 2.9L-4.9 5.4z', transform: 'translate(0 12)' });
  const map = h('button', { class: 'dial map', type: 'button', 'aria-label': 'Open the big map (M)', onclick: () => ui.map?.open() }, s('svg', { viewBox: '-50 -50 100 100' }, s('circle', { class: 'ring', r: 46 }), me), roseSvg);
  // --- speed dial ---
  const now = s('text', { class: 'now', y: 9.5 }, '0'), needle = s('svg', { viewBox: '-50 -50 100 100', class: 'needle' }, s('path', { d: 'M0-48L1.9-38.6L-1.9-38.6z' }));
  let small = '', big = ''; for (let v = 0; v <= TOP; v += 10) v % 20 ? small += tick(45, 47.6, A(v)) : big += tick(43.2, 47.6, A(v));
  const [rx, ry] = polar(39.6, A(0)), [qx, qy] = polar(39.6, A(TOP)), ring = `M${rx.toFixed(2)} ${ry.toFixed(2)}A39.6 39.6 0 1 1 ${qx.toFixed(2)} ${qy.toFixed(2)}`, glow = s('path', { class: 'heat', d: ring, pathLength: 100 });
  const nums = [0, 40, 80, 120, 160, 200].map(v => { const [x, y] = polar(33.8, A(v)); return s('text', { class: 'num', x: x.toFixed(1), y: (y + 2.2).toFixed(1) }, v); });
  const G = ['N', 1, 2, 3, 4, 5], gx = i => (i - 2.5) * 7.6, lamp = s('rect', { width: 7.4, height: 8.6, rx: 1.8, y: 32.9, x: gx(0) - 3.7 }), gears = G.map((g, i) => s('text', { x: gx(i), y: 39.8 }, g));
  const speed = h('div', { class: 'dial speed plate', role: 'img', 'aria-label': 'Speed dial' }, s('svg', { viewBox: '-50 -50 100 100' }, s('path', { class: 'rail', d: ring, pathLength: 100 }), glow, s('path', { class: 'tick', d: small }), s('path', { class: 'tick big', d: big }), nums, now, s('text', { class: 'unit', y: 18.2 }, 'km/h'), s('g', { class: 'gear' }, lamp, gears)), needle);
  // --- where you are ---
  const stoneBox = h('span', { style: { display: 'contents' } }), t = h('p', { class: 't' }), u = h('p', { class: 'u' }), place = h('div', { class: 'place plate' }, stoneBox, h('div', null, t, u));
  // --- switches ---
  const daynight = h('button', { class: 'daynight plate', type: 'button', 'aria-label': 'Day or night (N)', onclick: () => ui.night() }, h('span', { class: 'sky' }, h('i', { class: 'orb' }), h('b', { class: 'd' }, 'Day'), h('b', { class: 'n' }, 'Night')), key('N')), clocks = [...daynight.querySelectorAll('b')]; let minute = -1; // the city's time, city/clock.js
  const tool = (ic, tip, k, fn) => h('button', { type: 'button', 'aria-label': `${tip} (${k})`, 'data-tip': `${tip}  ${k}`, onclick: fn }, icon(ic));
  const btn = ui.buttons = { search: tool('search', 'Search', '/', () => ui.search?.open()), map: tool('map', 'Map', 'M', () => ui.map?.open()), edit: tool('pencil', 'Correct the city', 'B', () => ui.edit?.toggle()), tape: tool('tape', 'Measuring tape', 'T', () => ui.tape?.toggle()), photo: tool('camera', 'Photo', 'P', () => ui.photo?.toggle()), settings: tool('gear', 'Settings', 'O', () => ui.settings?.open()) };
  const tools = h('nav', { class: 'tools plate', 'aria-label': 'Tools' }, tool('menu', 'Menu', 'Esc', () => ui.pause?.open()), Object.values(btn)), corner = h('div', { class: 'corner' }, tools, daynight);
  // --- messages ---
  const toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }), credit = h('button', { class: 'credit', type: 'button', onclick: () => ui.settings?.open('credits') }, 'Map data © OpenStreetMap contributors, Google, Microsoft');
  // on a phone: the keys that have no other button. They send the same key presses, so the bike needs no extra code.
  const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true })), thumbs = h('div', { class: 'thumbs' }, [['eye', 'Camera', 'KeyC'], ['walk', 'Get in or out', 'KeyE'], ['beam', 'Headlight', 'KeyL', 'ride'], ['bomb', 'Patakha, hold to throw farther', 'KeyX', 'foot'], ['sound', 'Horn', 'KeyH', 'ride'], ['hop', 'Jump', 'KeyH', 'foot'], ['music', 'Radio: next song, hold for off', 'KeyV', 'ride'], ['dance', 'Dance, again for the next step', 'KeyY', 'foot']].map(([ic, label, code, when]) => h('button', { type: 'button', class: when, 'aria-label': label, onpointerdown: e => { e.preventDefault(); send('keydown', code); }, onpointerup: () => send('keyup', code), onpointercancel: () => send('keyup', code), onpointerleave: () => send('keyup', code), oncontextmenu: e => e.preventDefault() }, icon(ic))));
  // --- on foot beside an empty vehicle: what E does now. On a phone the plate itself is the button ---
  const nearText = h('span'), near = h('button', { class: 'near plate', type: 'button', onclick: () => { send('keydown', 'KeyE'); send('keyup', 'KeyE'); } }, key('E'), nearText); let nearNow = '';
  // --- the name of the quarter one comes into, large at the lower right, for a moment ---
  const zone = h('p', { class: 'zone', 'aria-hidden': 'true' }); let zoneAt = 0, zoneName = null, zoneT = 0;
  function enters(name) { if (!name || name === zoneName) return; const t = performance.now(), first = zoneName === null; zoneName = name; if (first && !ctx.cinema || !first && t - zoneAt < 9000 || ctx.uiFocus) return; zoneAt = t; clearTimeout(zoneT); text(zone, name); show(zone, false); void zone.offsetWidth; show(zone, true); zoneT = setTimeout(() => show(zone, false), 3600); }
  root.append(map, speed, place, corner, credit, thumbs, near, toasts, zone); ctx.events.on('intro', () => { zoneName = ''; zoneAt = 0; setTimeout(() => enters(ui.areas.at(P.pos.x, P.pos.z).name), 900); });
  const live = []; // newest last, never more than three
  /** o: {icon, bad, ms (Infinity = stays), action: [label, fn]} -> {end()} */
  function toast(msg, o = {}) {
    msg = String(msg); const same = live.find(x => x.msg === msg); if (same) { same.wait(o.ms); return same; }
    const el = h('div', { class: 'toast plate' + (o.bad ? ' bad' : '') }, o.icon && icon(o.icon), h('span', null, msg), o.action && h('button', { type: 'button', onclick: () => { me2.end(); o.action[1](); } }, o.action[0]));
    const me2 = { msg, el, wait(ms = 3600) { clearTimeout(me2.t); if (ms !== Infinity) me2.t = setTimeout(me2.end, ms); }, end() { const i = live.indexOf(me2); if (i < 0) return; live.splice(i, 1); clearTimeout(me2.t); el.classList.remove('on'); setTimeout(() => el.remove(), 260); } };
    toasts.append(el); void el.offsetWidth; el.classList.add('on'); live.push(me2); if (live.length > 3) live[0].end(); me2.wait(o.ms); room(); return me2;
  }
  /** Messages lie in the middle of the lower edge. Where the street name, somebody's words, the radio or a question stand they move aside or get narrower; without any room they go up, under the tools */
  function room() {
    const N = near.style; if (N.marginBottom) N.marginBottom = ''; if (!live.length || root.classList.contains('touch')) return; const S = toasts.style, W = innerWidth, H = innerHeight, rem = parseFloat(getComputedStyle(document.documentElement).fontSize), g = 0.7 * rem, box = (...n) => n.map(q => q.nodeType ? q : root.querySelector(q)).filter(e => e && !e.hidden && (e === place || e === speed || e === corner || e.classList.contains('on') || e.querySelector?.('.on'))).map(e => e.getBoundingClientRect()).filter(b => b.width > 4);
    const wide = max => { S.maxWidth = max ? max + 'px' : ''; S.top = ''; S.left = '50%'; toasts.classList.remove('up'); }, free = () => { const y = H - 2.4 * rem - toasts.offsetHeight - g, low = l => l.filter(b => b.bottom > y && b.top < H); return [Math.max(g, ...low(box(place, '.heard', '.saying')).map(b => b.right + g)), Math.min(W - g, ...low(box('.radio', '.quiz', ...(foot ? [] : [speed]))).map(b => b.left - g))]; };
    let [l, r] = (wide(0), free()), w = toasts.offsetWidth; if (r - l < w && r - l > 16 * rem) { wide(Math.floor(r - l)); [l, r] = free(); w = toasts.offsetWidth; } if (r - l >= w - 1) { S.left = Math.max(l + w / 2, Math.min(r - w / 2, W / 2)) + 'px'; const over = toasts.offsetHeight - 3 * rem; if (over > 0) N.marginBottom = over + 'px'; return; } // what E does here stands above the messages
    wide(0); toasts.classList.add('up'); S.top = Math.max(...box(corner, '.turn', '.hint', '.purse', '.jobline').filter(b => b.left < W / 2 + w / 2 && b.right > W / 2 - w / 2).map(b => b.bottom), 0) + g + 'px'; const [b] = box('.sight'); if (b && b.right + g > W / 2 - w / 2) S.left = Math.min(b.right + g + w / 2, W - g - w / 2) + 'px';
  }
  // --- first ride: the few keys that matter ---
  let hint = null;
  function firstHint() {
    if (ui.layers.length || ui.edit?.on || ui.tape?.on || ui.photo?.on) return;
    const pair = (ks, w) => h('span', null, key(...ks), w), touch = coarse();
    hint = h('div', { class: 'hint plate' }, touch && P.mode === 'walk' ? [h('span', null, 'Left thumb walks, all the way up: run fast.'), h('span', null, 'Arrow: jump. Bomb: patakha, hold to throw farther.')] : touch ? [h('span', null, 'Left thumb steers.'), h('span', null, 'Right thumb: up to go, down to brake.')] : P.mode === 'walk' ? [pair(['W', 'A', 'S', 'D'], 'go'), pair(['Shift'], 'run fast'), pair(['Space'], 'jump'), pair(['E'], 'into any empty vehicle'), pair(['Q'], 'talk'), pair(['X'], 'patakha'), pair(['Y'], 'dance'), pair(['C'], 'camera')] : [pair(['W'], 'go'), pair(['S'], 'brake'), pair(['A', 'D'], 'turn'), pair(['E'], 'get off, get in'), pair(['H'], 'horn OK please'), pair(['Shift'], 'wheelie'), pair(['J'], 'work'), pair(['V'], 'radio'), pair(['M'], 'map'), pair(['/'], 'search')]);
    root.append(hint); void hint.offsetWidth; show(hint, true); const x0 = P.pos.x, z0 = P.pos.z, t0 = performance.now(), mode0 = P.mode;
    const iv = setInterval(() => { const s = (performance.now() - t0) / 1000; if (hint && P.mode !== mode0) { clearInterval(iv); endHint(); setTimeout(firstHint, 950); return; } if (!hint || s > 16 || (s > 6 && Math.hypot(P.pos.x - x0, P.pos.z - z0) > 45)) { clearInterval(iv); endHint(); } }, 400);
  }
  function endHint() { if (!hint) return; const e = hint; hint = null; show(e, false); setTimeout(() => e.remove(), 900); }

  // --- per frame ---
  let foot = null, kmh = -1, ang = 1e9, head = 1e9, gear = -1, slow = 0, stoneKey = null, idle = 0, lastEdge = -2, lastArea = null;
  ctx.events.on('edit', e => { if (e.kind === 'road') lastEdge = -2; }); // a lane got a name or lost it: the plate is written anew
  const gearNow = v => { if (P.mode === 'walk' || (v < 0.4 && !(P.throttle > 0.05))) return 0; if (Number.isInteger(P.gear)) return Math.min(5, Math.max(0, P.gear)); return v < 16 ? 1 : v < 31 ? 2 : v < 47 ? 3 : v < 66 ? 4 : 5; };
  /** the owner's bazaar (web/data/bazaars.json) that road e belongs to, unless the street itself has that name */
  function bazaar(e, street) { const p = e?.pts; if (!p) return ''; const n = 3 * ((p.length / 3 - 1) >> 1), x = (p[n] + p[n + 3]) / 2, z = (p[n + 2] + p[n + 5]) / 2; for (const b of ctx.data.bazaars ?? []) if (b.name !== street) for (const L of b.lines ?? []) for (let k = 0; k + 3 < L.length; k += 2) { const dx = L[k + 2] - L[k], dz = L[k + 3] - L[k + 1], q = Math.max(0, Math.min(1, ((x - L[k]) * dx + (z - L[k + 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(L[k] + dx * q - x, L[k + 1] + dz * q - z) < 1.6) return b.name; } return ''; }
  function where() {
    let i = P.edge; if (!(i >= 0)) { const n = ctx.ground.nearest(P.pos.x, P.pos.z, 9, P.pos.y); i = n ? n.edge : -1; }
    const a = ui.areas.at(P.pos.x, P.pos.z); if (i === lastEdge && a.name === lastArea) return; lastEdge = i; if (lastArea !== a.name) enters(a.name); lastArea = a.name; ui.area = a;
    const e = ctx.data.roads.edges[i], r = ui.road = roadInfo(e), named = r.name || r.shield, top = e?.elev ? Math.max(...e.pts.filter((_, k) => k % 3 === 1)) : 0, up = top > 2.5 ? 'Flyover' : top > 0.6 && e.bridge ? 'Bridge' : '';
    const spot = bazaar(e, r.name) || a.name; text(t, named ? r.full : spot); text(u, named ? [up, spot].filter(Boolean).join(', ') : e ? r.kind : 'Off the road');
    const k = r.shield ? r.shield.text + r.cap : ''; if (k !== stoneKey) { stoneKey = k; clear(stoneBox, r.shield && stone(r.shield, r.cap)); }
  }
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') idle = 0; }, { passive: true });
  function update(dt) {
    const onFoot = P.mode === 'walk'; if (foot !== onFoot) { speed.classList.toggle('off', foot = onFoot); root.classList.toggle('onfoot', foot); }
    const v = Math.abs(P.speed) * 3.6, r = Math.round(v); if (r !== kmh) { kmh = r; text(now, r); }
    const a = A(v); if (Math.abs(a - ang) > 0.15) { ang = a; needle.style.transform = `rotate(${a.toFixed(2)}deg)`; const u = Math.min(1, v / TOP); glow.style.strokeDashoffset = (100 - 100 * u).toFixed(1); glow.style.stroke = u > 0.55 ? 'var(--hot)' : 'var(--sun)'; }
    const hd = P.heading * 180 / Math.PI; if (Math.abs(hd - head) > 0.12) { head = hd; roseSvg.style.transform = `rotate(${(-hd).toFixed(2)}deg)`; }
    const q = ctx.modules.bike?.prompt ?? ''; if (q !== nearNow) { nearNow = q; if (q) text(nearText, q); show(near, !!q); }
    const g = gearNow(v); if (g !== gear) { gears[gear]?.classList.remove('on'); gear = g; gears[g].classList.add('on'); lamp.setAttribute('x', gx(g) - 3.7); }
    const m = ctx.clock ? Math.floor(ctx.clock.h * 60 + 0.02) : -1; if (m !== minute) { minute = m; const s = ctx.clock.text(); for (const b of clocks) text(b, s); }
    slow -= dt; idle += dt; if (slow <= 0) { slow = 0.2; where(); room(); const ride = idle > 3 && v > 8 && !ui.layers.length && !ui.edit?.on && !ui.tape?.on && !coarse(); if (ride !== root.classList.contains('riding')) root.classList.toggle('riding', ride); }
  }
  return { update, toast, firstHint, endHint, map, speed, place, tools, corner, daynight, credit, refresh: () => { lastEdge = -2; } };
}
