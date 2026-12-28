// Showing the way: asks the map worker for a route, follows the rider along it, tells the next turn, finds a new way when the rider leaves it.
// The line is drawn on both maps; on the road itself lies a thin row of arrows for the next 130 m (can be switched off in the settings).
import { h, icon, text, show, clear } from './dom.js';
import { locate, speedOf, footOf, WALK } from './route.js';
import { roadInfo, dist, mins } from './names.js';

const TURN = { left: ['Left', 'left', 0], right: ['Right', 'left', 1], 'slight-left': ['Keep left', 'slight', 0], 'slight-right': ['Keep right', 'slight', 1], 'sharp-left': ['Sharp left', 'sharp', 0], 'sharp-right': ['Sharp right', 'sharp', 1], uturn: ['U-turn', 'uturn', 1], up: ['Up the flyover', 'up', 0], under: ['Stay below', 'under', 0] };
/** 118 -> "120 m", 1340 -> "1.3 km": steps that do not flicker while riding */
const near = m => m < 95 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : m < 300 ? `${Math.round(m / 20) * 20} m` : m < 975 ? `${Math.round(m / 50) * 50} m` : dist(m);

export function createGps(ui) {
  const { ctx, root } = ui, P = ctx.player, E = ctx.data.roads.edges;
  const arrow = h('span', { class: 'arrow' }), t = h('p', { class: 't' }), u = h('p', { class: 'u' }), left = h('p', { class: 'left' });
  const plate = h('section', { class: 'turn plate', 'aria-label': 'Directions' }, arrow, h('div', { class: 'say' }, t, u, left), h('button', { class: 'end', type: 'button', 'aria-label': 'Stop showing the way (G)', title: 'Stop showing the way (G)', onclick: () => api.clear(true) }, icon('close'))); root.append(plate);
  /** On foot and at the wheel other rules hold (ui/route.js). way() changes with them: somebody who gets off, or into something else, gets a new route */
  const foot = () => P.mode === 'walk', can = e => (foot() ? footOf(e) : speedOf(e)) > 0, way = () => foot() ? 'walk' : 'ride ' + (P.type ?? ''), machine = () => { const top = ctx.modules.bike?.phys?.spec?.top; return top ? { top, slow: top < 12 } : {}; }; let asked = '', pace = 0, next = null;
  let R = null, k = 0, s = 0, off = 0, seq = 0, busy = false, wait = 0, art = '', drawn = -1, best = 0, set = null;
  const api = {
    goal: null, get route() { return R; }, get left() { return R ? R.len - s : 0; }, get at() { return s; }, /** the next place where the rider has to do something */ get next() { return next; }, /** "1.2 km, 4 min to .." */ get rest() { return R ? left.textContent : ''; },
    /** o: {x, z, name, up (goal is on the elevated road)} */
    async to(o) { if (!ui.map?.route) return ui.toast('The map is not ready, so there is no route.', { icon: 'warn' }); if (Math.hypot(o.x - P.pos.x, o.z - P.pos.z) < (foot() ? 8 : 18)) return ui.toast(`You are already at ${o.name || 'this place'}.`, { icon: 'flag' }); api.goal = { x: o.x, z: o.z, name: o.name || 'your point', up: !!o.up, /** a route from here that somebody has worked out already (game/race.js) */ way: o.way ?? null }; ctx.events.emit('goal', api.goal); text(t, 'Finding the way'); text(u, api.goal.name); text(left, ''); sign('straight', 0); show(plate, true); ui.hud.endHint(); return find(true); },
    clear(say) { if (!api.goal) return; const n = api.goal.name; api.goal = R = next = null; seq++; busy = false; ctx.events.emit('goal', null); show(plate, false); ui.map?.setRoute?.(null); ribbon?.hide(); if (say) ui.toast(`Way to ${n} removed.`, { ms: 2000 }); },
    /** After a jump to another place */
    moved() { if (!api.goal) return; if (Math.hypot(api.goal.x - P.pos.x, api.goal.z - P.pos.z) < 40) { api.clear(); return; } find(false); },
  };
  const sign = (name, flip) => { const id = name + flip; if (id === art) return; art = id; clear(arrow, icon(name)); arrow.classList.toggle('flip', !!flip); };
  // ends of the route: only roads that belong to the connected network, on the right level
  const pick = (x, z, bit, flag, y, up, lim) => { const out = [], used = new Set(), ok = lvl => (e, i) => !used.has(i) && can(e) && (!flag || flag[i] & bit && !(flag[i] & 4 && i !== P.edge)) && (lvl === null || !!e.elev === lvl); for (const [r, yr, lvl] of up ? [[lim, null, true], [lim, null, null]] : y === null ? [[lim, null, false], [lim, null, null]] : [[60, y, null], [lim, null, null]]) for (let n = 0; n < 2 && out.length < 3; n++) { const m = ctx.ground.nearest(x, z, r, yr, ok(lvl)); if (!m) break; used.add(m.edge); out.push({ edge: m.edge, ...locate(E[m.edge], x, z) }); } return out; };
  async function find(first) {
    const me = ++seq, g = api.goal, mode = foot() ? 'walk' : 'ride'; busy = true; asked = way(); const flag = await ui.map.graph(mode); if (me !== seq) return; const from = pick(P.pos.x, P.pos.z, 2, flag, P.pos.y, false, 900), to = pick(g.x, g.z, 1, flag, null, g.up && mode === 'ride', 1500); let r = g.way; g.way = null;
    if (P.edge >= 0 && can(E[P.edge]) && (!flag || flag[P.edge] & 2)) { const i = from.findIndex(f => f.edge === P.edge); if (i > 0) from.unshift(...from.splice(i, 1)); } /* the carriageway or flyover he is on, then the roads at his height, then any: a way that begins on the road below a flyover, or behind the divider, is of no use */ const level = from.filter(f => Math.abs(f.y - P.pos.y) < 3), own = level.filter(f => f.edge === P.edge && mode === 'ride' && (E[f.edge].oneway || E[f.edge].elev));
    for (const l of [own, level, from]) { if (r || !l.length || !to.length) continue; r = await ui.map.route({ mode, from: l, to, heading: P.heading, ...(mode === 'ride' && machine()) }); if (me !== seq) return; } busy = false; off = 0;
    if (!r) { if (first) { api.clear(); ui.toast(`No road connection to ${g.name} in the map data.`, { icon: 'warn', ms: 7000, action: ['Go there', () => ui.jump(g.x, g.z, { label: g.name, up: g.up })] }); } else wait = 6; return; }
    R = r; R.mode = mode; k = 0; s = best = 0; drawn = -1; set = new Set(r.edges.map(d => d >> 1)); ui.map.setRoute(r.pts); show(plate, true); first2 = !!first; say(); first2 = false; 
  }
  /** Where along the route the rider is; off = seconds away from it */
  function follow(dt) {
    const p = R.pts, c = R.cum, y = P.pos.y; let bd = 1e9, bi = k, bt = 0; const scan = (from, far) => { for (let i = from; i + 1 < c.length && (far || i < k + 4 || c[i] < s + 90); i++) { const a = 3 * i, dx = p[a + 3] - p[a], dz = p[a + 5] - p[a + 2], q = Math.max(0, Math.min(1, ((P.pos.x - p[a]) * dx + (P.pos.z - p[a + 2]) * dz) / (dx * dx + dz * dz || 1))), h2 = Math.abs(p[a + 1] + (p[a + 4] - p[a + 1]) * q - y), d = Math.hypot(p[a] + dx * q - P.pos.x, p[a + 2] + dz * q - P.pos.z) + (h2 > 3 ? 60 : 0); if (d < bd - 0.01) { bd = d; bi = i; bt = q; } } }; scan(Math.max(0, k - 3), false);
    const lim = P.edge >= 0 && !set.has(P.edge) ? 14 : 28; if (bd > lim) { bd = 1e9; scan(0, true); if (bd <= Math.min(lim, 12)) best = c[bi]; else bd = 1e9; } /* a short cut, or a jump: maybe the way is joined again somewhere else */ if (bd <= lim * (P.mode === 'walk' ? 2 : 1)) { k = bi; s = c[bi] + (c[bi + 1] - c[bi]) * bt; best = Math.max(best, s); if (s > best - 45) off = 0; else off += dt; } else off += dt;
    if (off > 1.3 && !busy && (wait -= dt) <= 0) { wait = 2; find(false); }
  }
  const roadName = i => { const r = roadInfo(E[i]); return r.name || r.shield ? r.full : r.kind; };
  /** Heading of the route a few metres ahead, relative to the rider: -PI..PI, + = to the right */
  function aside() { const p = R.pts, c = R.cum; let i = k; while (i + 2 < c.length && c[i + 1] < s + 9) i++; const a = 3 * (i + 1), dx = p[a] - P.pos.x, dz = p[a + 2] - P.pos.z, j = 3 * i, far = Math.hypot(dx, dz) > 4, x = far ? dx : p[a] - p[j], z = far ? dz : p[a + 2] - p[j + 2]; let d = Math.atan2(x, -z) - P.heading; d %= 2 * Math.PI; return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; }
  let wrong = 0, first2 = false;
  function say(el = 0) {
    const rest = R.len - s, n = R.turns.findIndex(q => q.s > s - 3), q = R.turns[n], g = api.goal; text(left, `${dist(rest)}, ${mins(R.time * rest / (R.len || 1) / (R.mode === 'walk' ? Math.max(1, pace / WALK) : 1))}${R.mode === 'walk' ? ' on foot' : ''} to ${g.name}`); next = q ?? null;
    const v = aside(), slow = Math.abs(P.speed) < 7; wrong = Math.abs(v) > 2.2 ? wrong + el : 0; if (wrong > 0.7 || (first2 && Math.abs(v) > 2.2)) { sign('uturn', v > 0 ? 1 : 0); text(t, 'Turn around'); text(u, 'The way is behind you'); return; } if (slow && s < 12 && Math.abs(v) > 0.8 && !(q && q.s - s < 14)) { sign('left', v > 0 ? 1 : 0); text(t, `Start to the ${v > 0 ? 'right' : 'left'}`); text(u, roadName(R.edges[0] >> 1)); return; }
    if (!q) { const m = R.pts.length - 3, dx = R.pts[m] - R.pts[m - 3], dz = R.pts[m + 2] - R.pts[m - 1], side = (g.x - R.pts[m]) * -dz + (g.z - R.pts[m + 2]) * dx, wide = Math.abs(side) / (Math.hypot(dx, dz) || 1) > 2.5; sign(rest > 900 ? 'straight' : 'flag', 0); text(t, rest > 900 ? `Straight for ${near(rest)}` : `Arrive in ${near(rest)}`); text(u, rest > 900 ? `Then ${g.name}` : wide ? `On your ${side > 0 ? 'right' : 'left'}` : g.name); return; }
    const d = q.s - s, [w, ic, fl] = R.mode === 'walk' && q.type === 'uturn' ? ['Turn back', 'uturn', 1] : TURN[q.type], then = R.turns[n + 1], soon = then && then.s - q.s < 70 ? `, then ${TURN[then.type][0].toLowerCase()}` : '', road = q.type === 'under' ? 'Do not take the flyover' : roadName(q.edge) + soon;
    if (d > 950) { sign('straight', 0); text(t, `Straight for ${near(d)}`); text(u, `Then ${w.toLowerCase()}, ${road}`); } else { sign(ic, fl); text(t, d < 22 ? `${w} now` : `${w} in ${near(d)}`); text(u, road); }
  }
  let ribbon = null, tick = 0;
  api.update = dt => {
    if (api.goal && !busy && asked !== way()) find(false); if (!R) return; tick += dt; if (tick < 0.09) return; const el = tick; tick = 0; pace += (Math.abs(P.speed) - pace) * Math.min(1, el / 5); follow(el); if (!R) return;
    const g = api.goal, d = Math.hypot(g.x - P.pos.x, g.z - P.pos.z), rest = R.len - s; if (foot() ? d < 7 || rest < 4 : rest < 13 || (d < 16 && rest < 60)) { const n = g.name; api.clear(); ui.toast(`Pahunch gaye! ${n}`, { icon: 'flag', ms: 5200 }); return; }
    say(el); if (k !== drawn && !busy) { drawn = k; ui.map.setRoute(k ? R.pts.slice(3 * k) : R.pts); }
    if (ctx.settings.arrows !== false && off < 1) { ribbon ??= createRibbon(ctx); ribbon.set(R, s, k, E); } else ribbon?.hide();
  };
  return api;
}

// The arrows on the road: one mesh of 66 cross-sections, two metres apart, on the half of the road the rider should use. Unlit, so it reads by day and glows softly at night.
function createRibbon(ctx) {
  const T = ctx.THREE, N = 66, STEP = 2, pos = new Float32Array(N * 6), uv = new Float32Array(N * 4), ix = []; for (let i = 0; i + 1 < N; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.BufferAttribute(uv, 2).setUsage(T.DynamicDrawUsage)); g.setIndex(ix);
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, uniforms: { uS: { value: 0 }, uNight: ctx.uniforms.uNight, uEnd: { value: 1e9 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vU; uniform float uS, uNight, uEnd; void main(){ float x = vU.x, d = vU.y - uS, y = (vU.y + abs(x) * 0.85) / 4.5, f = fract(y), w = fwidth(y) * 0.8 + 0.002; float a = smoothstep(0.0, w, f) * (1.0 - smoothstep(0.34, 0.34 + w, f)); float e = 1.0 - smoothstep(0.9, 1.0, abs(x)); a *= e * smoothstep(5.0, 13.0, d) * (1.0 - smoothstep(85.0, 128.0, d)) * step(vU.y, uEnd);
      if (a < 0.01) discard; gl_FragColor = vec4(mix(vec3(0.86, 0.02, 0.19), vec3(0.62, 0.03, 0.2), uNight), a * 0.9);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'gps arrows'; mesh.visible = false; ctx.scene.add(mesh); let last = -99, of = null;
  return {
    hide() { mesh.visible = false; last = -99; },
    set(R, s, k, E) {
      m.uniforms.uS.value = s; m.uniforms.uEnd.value = R.len; mesh.visible = true; if (of === R && Math.abs(s - last) < 1.5) return; of = R; last = s; const p = R.pts, c = R.cum, base = Math.floor(s / STEP) * STEP, at = q => { q = Math.max(0, Math.min(R.len, q)); let i = k; while (i > 0 && c[i] > q) i--; while (i + 2 < c.length && c[i + 1] < q) i++; const t = (q - c[i]) / (c[i + 1] - c[i] || 1), a = 3 * i; return [p[a] + (p[a + 3] - p[a]) * t, p[a + 1] + (p[a + 4] - p[a + 1]) * t, p[a + 2] + (p[a + 5] - p[a + 2]) * t, i]; };
      const side = i => { let j = 0; while (j < R.ends.length - 1 && R.ends[j] <= i) j++; const e = E[R.edges[j] >> 1]; return R.mode === 'walk' ? Math.max(0, e.w / 2 - 0.8) : e.oneway ? 0 : Math.max(0, Math.min(e.w / 4, e.w / 2 - 0.9)); }; let o = null; // on foot along the edge, out of the traffic
      for (let n = 0; n < N; n++) { const q = base + n * STEP, [x, y, z, i] = at(q), [ax, , az] = at(q - 2.5), [bx, , bz] = at(q + 2.5), L = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / L, dz = (bz - az) / L, w = side(i); o = o === null ? w : o + (w - o) * 0.35; const cx = x + dz * o, cz = z - dx * o; for (const [v, r] of [[0, -0.55], [1, 0.55]]) { const a = 6 * n + 3 * v; pos[a] = cx - dz * r; pos[a + 1] = y + 0.05; pos[a + 2] = cz + dx * r; uv[4 * n + 2 * v] = v ? 1 : -1; uv[4 * n + 2 * v + 1] = q; } }
      g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = true;
    },
  };
}
