// Names on the big map, on a 2D canvas above the WebGL one. Each name is drawn once into a small picture and then only moved, so panning stays smooth.
// Which names fit is decided a few times a second: best rank first, nothing overlaps, new ones fade in.
const CAPS = [['#000', '#fff'], ['#12843f', '#fff'], ['#ffc400', '#000'], ['#ee7a12', '#000']];
export const MAPFONT = 'Anek, system-ui, sans-serif';

export function createLabels(canvas) {
  const c = canvas.getContext('2d'), pics = new Map(), live = new Map(); let night = false, dpr = 1, since = 9, last = null, made = 0;
  const lines = (g, s, max, rows = 2) => { const w = s.split(' '), out = ['']; for (const x of w) { const t = out[out.length - 1]; if (t && g.measureText(t + ' ' + x).width > max && out.length < rows) out.push(x); else out[out.length - 1] = t ? t + ' ' + x : x; } return out.map(l => { if (g.measureText(l).width <= max * 1.25) return l; while (l.length > 2 && g.measureText(l + '…').width > max * 1.2) l = l.slice(0, -1); return l.trimEnd() + '…'; }); };
  function pic(L) {
    const id = (night ? 'n' : 'd') + dpr + L.id; let p = pics.get(id); if (p) return p; if (made > 22) return null; made++; if (pics.size > 1400) for (const k of pics.keys()) { pics.delete(k); if (pics.size < 1000) break; }
    const e = document.createElement('canvas'), g = e.getContext('2d'); p = { e };
    if (L.stone) { const w = 21, h = 27, k = dpr; e.width = (w + 4) * k; e.height = (h + 4) * k; g.scale(k, k); g.translate(2, 2); const path = () => { g.beginPath(); g.moveTo(0, h); g.lineTo(0, w / 2); g.arc(w / 2, w / 2, w / 2, Math.PI, 0); g.lineTo(w, h); g.closePath(); }; const [bg, fg] = CAPS[L.stone.cap];
      path(); g.lineWidth = 3; g.strokeStyle = '#000'; g.stroke(); g.fillStyle = night ? '#dfe4e8' : '#fff'; g.fill(); g.save(); path(); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, w, 11.5); g.fillStyle = '#000'; g.fillRect(0, 11.5, w, 1.2); g.restore(); g.textAlign = 'center'; g.fillStyle = fg; g.fontStretch = 'condensed'; g.font = `800 8.500px ${MAPFONT}`; g.fillText(L.stone.code, w / 2, 9.9); g.fillStyle = '#000'; g.font = `800 ${L.stone.num.length > 3 ? 8 : 12.5}px ${MAPFONT}`; g.fillText(L.stone.num, w / 2, L.stone.num.length > 3 ? 22 : 23.7); }
    else {
      const f = `${L.weight || 600} ${L.size}px ${MAPFONT}`; g.font = f; g.fontStretch = L.stretch || 'normal'; const T = L.wrap ? lines(g, L.text, L.wrap, L.rows) : [L.text], lh = L.size * 1.12, w = Math.max(...T.map(t => g.measureText(t).width)) + 8, h = lh * T.length + 7; e.width = Math.ceil(w * dpr); e.height = Math.ceil(h * dpr); g.scale(dpr, dpr); g.font = f; g.fontStretch = L.stretch || 'normal'; g.textAlign = 'center'; g.lineJoin = 'round';
      g.lineWidth = 3.4; g.strokeStyle = night ? 'rgba(8,11,15,.9)' : 'rgba(255,255,255,.92)'; T.forEach((t, i) => g.strokeText(t, w / 2, 3.2 + L.size * 0.86 + i * lh)); g.fillStyle = L.color[night ? 1 : 0]; T.forEach((t, i) => g.fillText(t, w / 2, 3.2 + L.size * 0.86 + i * lh));
    }
    p.w = e.width; p.h = e.height; pics.set(id, p); return p;
  }
  const api = {
    c, clear() { live.clear(); last = null; }, forget() { pics.clear(); live.clear(); last = null; },
    /** cand(view) -> labels {id, x, z, dx, dy (css px from the point), rank, text|stone, size, color:[day,night], wrap, a (angle)}, sorted or not; px(x, z) -> [sx, sy] in css px */
    draw(view, o, cand, blocks) {
      const { px } = o; since += o.dt; made = 0; if (night !== o.night || dpr !== o.dpr) { night = o.night; dpr = o.dpr; last = null; }
      if (canvas.width !== view.w || canvas.height !== view.h) { canvas.width = view.w; canvas.height = view.h; last = null; }
      const W = view.w / dpr, H = view.h / dpr, moved = !last || Math.abs(Math.log(view.s / last.s)) > 0.04 || Math.hypot(view.x - last.x, view.z - last.z) * view.s / dpr > 26;
      if (!last || (moved && since > 0.11) || api.dirty) {
        since = 0; last = { x: view.x, z: view.z, s: view.s }; api.dirty = false; const grid = new Map(), G = 56, keep = new Set(), cells = (r, fn) => { for (let a = Math.floor(r[0] / G); a <= Math.floor(r[2] / G); a++) for (let b = Math.floor(r[1] / G); b <= Math.floor(r[3] / G); b++) if (fn(a * 4096 + b)) return true; return false; };
        const hit = r => cells(r, k => (grid.get(k) || []).some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])), take = r => { cells(r, k => { const l = grid.get(k); if (l) l.push(r); else grid.set(k, [r]); return false; }); };
        for (const b of blocks) take(b); const L = cand(view).sort((a, b) => b.rank + (live.has(b.id) ? 1.5 : 0) - a.rank - (live.has(a.id) ? 1.5 : 0)); let n = 0;
        for (const l of L) {
          if (n > 190) break; const [sx, sy] = px(l.x, l.z); if (sx < -80 || sy < -40 || sx > W + 80 || sy > H + 40) continue; const p = pic(l); if (!p) { api.dirty = true; continue; } const w = p.w / dpr, h = p.h / dpr, cx = sx + (l.dx || 0), cy = sy + (l.dy || 0) + (l.under ? h / 2 : 0), ca = Math.abs(Math.cos(l.a || 0)), sa = Math.abs(Math.sin(l.a || 0)), rw = (w * ca + h * sa) / 2, rh = (w * sa + h * ca) / 2;
          // long slanted names are tested as a chain of small boxes, not as one big box
          const parts = l.a && sa > 0.2 ? Array.from({ length: Math.max(1, Math.ceil(w / 26)) }, (_, i, m = Math.max(1, Math.ceil(w / 26))) => { const t = ((i + 0.5) / m - 0.5) * w; return [cx + t * Math.cos(l.a) - 11, cy + t * Math.sin(l.a) - 9, cx + t * Math.cos(l.a) + 11, cy + t * Math.sin(l.a) + 9]; }) : [[cx - rw, cy - rh + 2, cx + rw, cy + rh - 2]];
          if (l.apart && [...keep].some(id => { const q = live.get(id); return q?.l.group === l.group && Math.hypot(q.sx - sx, q.sy - sy) < l.apart; })) continue; if (parts.some(hit)) continue; parts.forEach(take); n++; keep.add(l.id); const old = live.get(l.id); if (old) { old.l = l; old.on = true; old.sx = sx; old.sy = sy; } else live.set(l.id, { l, k: 0, on: true, sx, sy });
        }
        for (const [id, q] of live) if (!keep.has(id)) q.on = false;
      }
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, view.w, view.h); let busy = !!api.dirty;
      for (const [id, q] of live) {
        const to = q.on ? 1 : 0; if (q.k !== to) { q.k = o.calm ? to : Math.max(0, Math.min(1, q.k + (to ? 1 : -1) * o.dt / 0.16)); busy = true; } if (q.k <= 0 && !q.on) { live.delete(id); continue; } const p = pic(q.l); if (!p) { busy = true; continue; }
        const [sx, sy] = px(q.l.x, q.l.z), cx = (sx + (q.l.dx || 0)) * dpr, cy = (sy + (q.l.dy || 0)) * dpr + (q.l.under ? p.h / 2 : 0); c.globalAlpha = q.k * (o.alpha ?? 1); if (q.l.a) { c.setTransform(Math.cos(q.l.a), Math.sin(q.l.a), -Math.sin(q.l.a), Math.cos(q.l.a), cx, cy); c.drawImage(p.e, -p.w / 2, -p.h / 2); c.setTransform(1, 0, 0, 1, 0, 0); } else c.drawImage(p.e, Math.round(cx - p.w / 2), Math.round(cy - p.h / 2));
      }
      c.globalAlpha = 1; return busy;
    },
  };
  return api;
}
