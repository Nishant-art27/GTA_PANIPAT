// Paints Indian shop signs on a 2D canvas (runs in a worker). Units: the board is 100 units high and 100 * (w / h) units wide, so nothing is stretched.
// Alpha of the result = how much a pixel shines at night (letters of an ACP sign, dots of an LED board, the whole face of a glow box).
import { PAL, rng, isDeva } from './shops-data.js';
const DEVA = '"Kohinoor Devanagari","Devanagari Sangam MN","Nirmala UI","Noto Sans Devanagari",Mangal', T = (f, w = 'bold', o = {}) => ({ f: `${f},${DEVA},sans-serif`, w, ...o });
export const FONTS = {
  heavy: [T('"Arial Black"', '900'), T('Impact,"Haettenschweiler"', '400', { track: .02 }), T('"Avenir Next Condensed","Arial Narrow"', '900'), T('Futura,"Century Gothic"', '800'), T('"Helvetica Neue",Arial', '900'), T('Verdana', '700'), T('"Arial Rounded MT Bold",Arial', '700'), T('"DIN Condensed","Arial Narrow"', '700', { track: .03 }), T('Arial', '700'), T('"Trebuchet MS"', '700'), T('Tahoma', '700')],
  serif: [T('"Times New Roman"', '700'), T('Georgia', '700'), T('Rockwell,"Roboto Slab"', '700'), T('Superclarendon,Georgia', '900'), T('Copperplate,"Times New Roman"', '700', { track: .04 }), T('Baskerville,Georgia', '700'), T('Palatino,"Book Antiqua"', '700')],
  script: [T('"Brush Script MT"', '400'), T('"Snell Roundhand","Brush Script MT"', '900'), T('SignPainter,"Brush Script MT"', '400'), T('"Marker Felt"', '700'), T('"Apple Chancery","Lucida Calligraphy"', '400')],
  modern: [T('"Helvetica Neue",Arial', '700'), T('"Avenir Next",Arial', '700'), T('Futura,Arial', '500', { track: .05 }), T('"Gill Sans",Arial', '700'), T('Optima,Georgia', '700', { track: .05 }), T('"Helvetica Neue",Arial', '300', { track: .08 }), T('"Bodoni 72",Georgia', '700', { track: .04 }), T('"DIN Alternate",Arial', '700', { track: .04 })],
  paint: [T('"Arial Black"', '900'), T('Arial', '700'), T('"Times New Roman"', '700'), T('SignPainter,"Brush Script MT"', '400'), T('Impact', '400', { track: .04 }), T('Rockwell', '700')],
  deva: [{ f: '"Shree Devanagari 714","Kohinoor Devanagari","Nirmala UI",Mangal,sans-serif', w: '700' }, { f: '"Kohinoor Devanagari","Nirmala UI",Mangal,sans-serif', w: '700' }, { f: '"ITF Devanagari","Kohinoor Devanagari","Nirmala UI",Mangal,sans-serif', w: '800' }, { f: '"Devanagari Sangam MN","Nirmala UI",Mangal,sans-serif', w: '700' }, { f: '"Devanagari MT","Nirmala UI",Mangal,sans-serif', w: '700' }],
};
const hex = (h, a = 1) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
const mix = (a, b, t) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), f = s => Math.round((x >> s & 255) * (1 - t) + (y >> s & 255) * t); return '#' + (f(16) << 16 | f(8) << 8 | f(0) | 1 << 24).toString(16).slice(1); };
const lum = h => { const n = parseInt(h.slice(1), 16); return (.3 * (n >> 16) + .59 * (n >> 8 & 255) + .11 * (n & 255)) / 255; };
const cache = new Map();
function metrics(c, text, font, italic) { // measured at 100 px once
  const k = font.w + font.f + (italic ? 'i' : '') + text; let m = cache.get(k); if (m) return m;
  c.font = `${italic ? 'italic ' : ''}${font.w} 100px ${font.f}`; if ('letterSpacing' in c) c.letterSpacing = (font.track || 0) * 100 + 'px'; const q = c.measureText(text); if (cache.size > 4000) cache.clear();
  cache.set(k, m = { w: Math.max(q.width - (font.track || 0) * 100, 1), l: q.actualBoundingBoxLeft, r: q.actualBoundingBoxRight, a: q.actualBoundingBoxAscent, d: q.actualBoundingBoxDescent }); return m;
}
/** Biggest size that fits the box; painters squeeze letters sideways before they make them small. */
function fit(c, text, font, W, H, o = {}) {
  const m = metrics(c, text, font, o.italic), th = Math.max(m.a + m.d, 40); let s = H / th * 100, w = m.w * s / 100, sx = 1; const lo = o.squeeze ?? .72; if (w > W) { sx = Math.max(lo, W / w); if (w * sx > W) { s *= W / (w * sx); w = m.w * s / 100; } }
  else if (o.stretch) sx = Math.min(o.stretch, W / w); return { text, font, s, sx, w: w * sx, h: th * s / 100, a: m.a * s / 100, d: m.d * s / 100, italic: o.italic };
}
/** Draws a fitted line centred on x (or left at x), vertically centred on y. fx: {fill, stroke, sw, drop:[dx,dy,colour], extrude:[n,dx,dy,colour], grad:[c0,c1], gloss} */
function put(c, t, x, y, fx, left) { // always the same 100 px font, sized by the canvas: a new font size for every board would cost 100 KB each, for ever
  const q = t.s / 100, kx = 1 / (t.sx * q), ky = 1 / q; c.save(); const base = y + (t.a - t.d) / 2; c.translate(left ? x : x - t.w / 2, base); c.scale(t.sx * q, q); c.font = `${t.italic ? 'italic ' : ''}${t.font.w} 100px ${t.font.f}`; if ('letterSpacing' in c) c.letterSpacing = (t.font.track || 0) * 100 + 'px'; c.lineJoin = 'round'; c.miterLimit = 2;
  if (fx.extrude) { const [n, dx, dy, col] = fx.extrude; c.fillStyle = col; c.strokeStyle = col; c.lineWidth = (fx.sw || 0) * ky; for (let i = n; i > 0; i--) { if (fx.sw) c.strokeText(t.text, dx * i / n * kx, dy * i / n * ky); c.fillText(t.text, dx * i / n * kx, dy * i / n * ky); } }
  if (fx.drop) { const [dx, dy, col] = fx.drop; c.fillStyle = c.strokeStyle = col; if (fx.sw) { c.lineWidth = fx.sw * ky; c.strokeText(t.text, dx * kx, dy * ky); } c.fillText(t.text, dx * kx, dy * ky); }
  if (fx.stroke2) { c.strokeStyle = fx.stroke2[0]; c.lineWidth = fx.stroke2[1] * ky; c.strokeText(t.text, 0, 0); }
  if (fx.stroke) { c.strokeStyle = fx.stroke; c.lineWidth = fx.sw * ky; c.strokeText(t.text, 0, 0); }
  if (fx.grad) { const g = c.createLinearGradient(0, -t.a * ky, 0, t.d * ky); fx.grad.forEach((q, i) => g.addColorStop(i / (fx.grad.length - 1), q)); c.fillStyle = g; } else c.fillStyle = fx.fill; c.fillText(t.text, 0, 0);
  if (fx.line) { c.strokeStyle = fx.line[0]; c.lineWidth = fx.line[1] * ky; c.strokeText(t.text, 0, 0); } c.restore();
}
function round(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function vgrad(c, y0, y1, ...cs) { const g = c.createLinearGradient(0, y0, 0, y1); cs.forEach((q, i) => g.addColorStop(i / (cs.length - 1), q)); return g; }
function hgrad(c, x0, x1, ...cs) { const g = c.createLinearGradient(x0, 0, x1, 0); cs.forEach((q, i) => g.addColorStop(i / (cs.length - 1), q)); return g; }
/** Break a long name into two balanced lines */
function twoLines(s) { const w = s.split(' '); if (w.length < 2) return [s]; let best = 1, bd = 1e9; for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length) + (/^(and|&|of|the)$/i.test(w[i - 1]) ? 3 : 0); if (d < bd) { bd = d; best = i; } } return [w.slice(0, best).join(' '), w.slice(best).join(' ')]; }
// little generic drawings, 100 x 100 box
const P2 = s => typeof Path2D === 'undefined' ? null : new Path2D(s);
const ICONS = {
  cross: [P2('M36 8h28v28h28v28H64v28H36V64H8V36h28z')], tooth: [P2('M22 18c10-12 22-2 28-2s18-10 28 2c12 15 0 34-4 48-3 14-4 28-10 28-8 0-5-26-14-26S42 94 36 94c-6 0-7-14-10-28C22 52 10 33 22 18z')],
  specs: [P2('M4 44a20 20 0 1 0 40 0 20 20 0 1 0-40 0zm52 0a20 20 0 1 0 40 0 20 20 0 1 0-40 0zM44 40q6-6 12 0v6q-6-5-12 0z')], phone: [P2('M30 4h40a7 7 0 0 1 7 7v78a7 7 0 0 1-7 7H30a7 7 0 0 1-7-7V11a7 7 0 0 1 7-7zm-1 12v62h42V16zm17 67a4 4 0 1 0 8 0 4 4 0 1 0-8 0z')],
  tyre: [P2('M50 3a47 47 0 1 0 .1 0zm0 21a26 26 0 1 1-.1 0zm0 8a18 18 0 1 0 .1 0zm0 11a7 7 0 1 1-.1 0z')], bolt: [P2('M58 2L20 56h24l-8 42 44-58H54z')], cup: [P2('M14 30h58v28a26 26 0 0 1-26 26h-6a26 26 0 0 1-26-26zm58 6h8a14 14 0 0 1 0 28h-10v-8h9a6 6 0 0 0 0-12h-7zM10 88h66v6H10zM30 22q-7-8 0-18 7 9 0 18zm20 0q-7-8 0-18 7 9 0 18z')],
  ring: [P2('M50 30a32 32 0 1 0 .1 0zm0 9a23 23 0 1 1-.1 0zM36 6h28l9 11-23 19-23-19z')], book: [P2('M50 22C40 12 22 10 6 14v66c16-4 34-2 44 8 10-10 28-12 44-8V14c-16-4-34-2-44 8zm-5 8v46c-9-6-20-8-31-7V22c12-1 23 2 31 8zm10 0c8-6 19-9 31-8v47c-11-1-22 1-31 7z')], cap: [P2('M50 12L2 34l48 22 38-17.500v25h6V36.500L98 34zM22 50v20c14 14 42 14 56 0V50L50 63z')],
  house: [P2('M50 8L4 48h12v44h26V62h16v30h26V48h12z')], plane: [P2('M96 8c-6-5-14-1-20 5L60 29 16 18l-8 8 36 20-17 18-14-3-7 7 18 9 9 18 7-7-3-14 18-17 20 36 8-8-11-44 16-16c6-6 9-14 8-19z')], dumb: [P2('M4 38h8v24H4zm10-12h14v48H14zm16 18h40v12H30zm42-18h14v48H72zm16 12h8v24h-8z')],
  shirt: [P2('M34 8L6 24l8 24 12-5v49h48V43l12 5 8-24L66 8c-4 12-28 12-32 0z')], scissor: [P2('M24 56a18 18 0 1 0 14 29L52 60l14 25a18 18 0 1 0 14-29q-8-2-14 2L78 6h-9L52 42 35 6h-9l12 52q-6-4-14-2zm0 9a9 9 0 1 1-.1 0zm56 0a9 9 0 1 1-.1 0z')], cake: [P2('M8 52q0-8 8-8h68q8 0 8 8v10q-7 8-14 0-7 8-14 0-7 8-14 0-7 8-14 0-7 8-14 0-7 8-14 0zM8 74q7 4 14 0 7 6 14 0 7 6 14 0 7 6 14 0 7 6 14 0 7 4 14 0v20H8zM46 22h8v20h-8zM50 4q9 9 0 16-9-7 0-16z')],
  drop: [P2('M50 4C36 28 20 44 20 64a30 30 0 0 0 60 0C80 44 64 28 50 4z')], car: [P2('M8 62l6-4 12-24q3-6 10-6h28q7 0 11 5l17 23 10 5q4 2 4 7v10h-9a12 12 0 0 1-24 0H37a12 12 0 0 1-24 0H6V68q0-4 2-6zm22-8h20V36H40q-4 0-6 5zm26 0h22L66 38q-2-2-5-2h-5z')], sofa: [P2('M16 46V32q0-10 10-10h48q10 0 10 10v14q-9 1-9 11v5H25v-5q0-10-9-11zM8 52q10-3 11 8v8h62v-8q1-11 11-8 6 2 5 9l-3 20q-1 5-6 5v6h-8v-6H20v6h-8v-6q-5 0-6-5L3 61q-1-7 5-9z')], chef: [P2('M30 90h40v-10H30zm0-16h40V56q18-4 16-20-3-15-19-13Q60 8 50 9T33 23q-16-2-19 13-2 16 16 20z')],
};
const TRADE_ICON = { medical: 'cross', clinic: 'cross', hospital: 'cross', dental: 'tooth', optical: 'specs', mobile: 'phone', tyre: 'tyre', garage: 'tyre', autoparts: 'tyre', electrical: 'bolt', electronics: 'bolt', battery: 'bolt', solar: 'bolt', lights: 'bolt', cafe: 'cup', jewellery: 'ring', stationery: 'book', library: 'book', coaching: 'cap', school: 'cap', college: 'cap', property: 'house', travel: 'plane', gym: 'dumb', clothes: 'shirt', mens: 'shirt', kids: 'shirt', uniform: 'shirt', tailor: 'scissor', barber: 'scissor', salon: 'scissor', bakery: 'cake', water: 'drop', paint: 'drop', autodealer: 'car', carwash: 'car', furniture: 'sofa', mattress: 'sofa', restaurant: 'chef', dhaba: 'chef', fastfood: 'chef', sweet: 'chef' };
function icon(c, name, x, y, s, col, col2) { const p = ICONS[name]; if (!p) return; c.save(); c.translate(x, y); c.scale(s / 100, s / 100); if (col2) { c.strokeStyle = col2; c.lineWidth = 9; c.lineJoin = 'round'; for (const q of p) c.stroke(q); } c.fillStyle = col; for (const q of p) c.fill(q, 'evenodd'); c.restore(); }

let pics = null; /** goods photos for the printed boards: {name: {img, x, y, w, h}} */
export const setPics = p => { pics = p; };
const TRADE_PIC = { kirana: 'grocery', supermarket: 'grocery', textile: 'fabric', fabric: 'fabric', bedding: 'bedding', yarn: 'yarn', carpet: 'carpet', clothes: 'garments', ladies: 'garments', kids: 'garments', shoes: 'shoes', sweet: 'sweets', bakery: 'bakery', medical: 'medical', stationery: 'books', hardware: 'hardware', bangles: 'bangles', produce: 'produce', jewellery: 'jewel', furniture: 'furniture', tyre: 'tyres', mens: 'garments', restaurant: 'food', dhaba: 'food', fastfood: 'food', decor: 'bedding', paint: 'paints', toys: 'toys', gifts: 'toys' };
function photo(c, name, x, y, w, h, r, fade, dir, bg) {
  const p = pics?.[name]; if (!p) return false; const a = w / h, sw = Math.min(p.w, p.h * a), sh = sw / a, sx = p.x + (p.w - sw) * r(), sy = p.y + (p.h - sh) * r(); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.drawImage(p.img, sx, sy, sw, sh, x, y, w, h);
  if (fade) { c.fillStyle = dir > 0 ? hgrad(c, x, x + w, hex(bg, 0), hex(bg, .15), bg) : hgrad(c, x, x + w, bg, hex(bg, .15), hex(bg, 0)); c.fillRect(x, y, w, h); } c.restore(); return true;
}
function background(c, W, H, p, r, s) {
  const k = r(); if (k < .4) c.fillStyle = vgrad(c, 0, H, p[0], p[1]); else if (k < .62) c.fillStyle = hgrad(c, 0, W, p[1], p[0], p[1]); else if (k < .8) { const g = c.createRadialGradient(W / 2, H * .45, 5, W / 2, H * .5, W * .55); g.addColorStop(0, mix(p[0], '#ffffff', .22)); g.addColorStop(.5, p[0]); g.addColorStop(1, p[1]); c.fillStyle = g; } else c.fillStyle = p[0]; c.fillRect(0, 0, W, H);
  const q = r(); if (s.lod) return;
  if (q < .16) { c.save(); c.globalAlpha = .13; c.fillStyle = lum(p[0]) > .6 ? p[2] : '#ffffff'; c.translate(W / 2, H * .55); const n = 26; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, W, a, a + Math.PI / n); c.fill(); } c.restore(); }
  else if (q < .42) { c.save(); c.globalAlpha = .28; c.fillStyle = r() < .5 ? mix(p[0], '#ffffff', .5) : p[4]; const y = H * (.62 + r() * .2); c.beginPath(); c.moveTo(0, H); c.lineTo(0, y); c.bezierCurveTo(W * .25, y - 30, W * .6, H + 12, W, y - 24); c.lineTo(W, y - 12); c.bezierCurveTo(W * .6, H + 26, W * .25, y - 8, 0, H); c.fill(); c.restore(); }
  else if (q < .52) { c.save(); c.globalAlpha = .12; c.strokeStyle = '#ffffff'; c.lineWidth = 3; for (let x = -H; x < W; x += 14) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + H, 0); c.stroke(); } c.restore(); }
}
function border(c, W, H, p, r) { const k = r(); if (k < .35) return 0; const col = k < .6 ? p[2] : k < .85 ? p[4] : '#ffffff', w = 1.6 + r() * 1.6; c.strokeStyle = col; c.lineWidth = w; const m = 3.4 + r() * 1.6; k > .7 ? round(c, m, m, W - 2 * m, H - 2 * m, 7) : (c.beginPath(), c.rect(m, m, W - 2 * m, H - 2 * m)); c.stroke(); if (k > .5 && k < .72) { c.lineWidth = .8; c.beginPath(); c.rect(m + 3, m + 3, W - 2 * m - 6, H - 2 * m - 6); c.stroke(); } return m + w; }
function titleFx(p, r, size, s) { // looks a flex printer would pick
  const dark = lum(p[2]) < .5, k = r(), o = p[3], sw = size * .13; if (s.lod) return { fill: p[2], stroke: k < .7 ? o : undefined, sw: size * .11 };
  if (k < .3) return { fill: p[2], stroke: o, sw, drop: [size * .05, size * .06, dark ? 'rgba(0,0,0,.35)' : 'rgba(0,0,0,.6)'] };
  if (k < .55) return { fill: p[2], stroke: o, sw: sw * .8, extrude: [6, size * .07, size * .07, dark ? mix(p[2], '#000000', .55) : mix(p[1], '#000000', .55)] };
  if (k < .7) return { grad: dark ? [mix(p[2], '#ffffff', .25), p[2], mix(p[2], '#000000', .35)] : [p[2], mix(p[2], '#ffffff', .55), mix(p[2], '#c06000', .3)], stroke: o, sw, drop: [size * .04, size * .06, 'rgba(0,0,0,.5)'] };
  if (k < .85) return { fill: p[2], drop: [size * .035, size * .045, 'rgba(0,0,0,.45)'] }; return { fill: p[2], stroke: o, sw: sw * .7, stroke2: [dark ? p[4] : p[2], sw * 1.5] };
}
const up = (s, r) => isDeva(s) ? s : r() < .62 ? s.toUpperCase() : s;
const pickFont = (s, fam, r) => { const L = isDeva(s) ? FONTS.deva : FONTS[fam]; return L[Math.floor(r() * L.length)]; };
/** One block: small line above, title, strip below. Only lines that exist are drawn. */
function block(c, x0, x1, H, s, p, r, o = {}) {
  const w = x1 - x0, cx = (x0 + x1) / 2, m = o.m ?? 6, second = s.lines[0], third = s.lines[1]; let t0 = m, t1 = H - m;
  if (second) { const top = isDeva(second) && !isDeva(s.title) && r() < .42, hh = H * (third ? .2 : .24), f = pickFont(second, r() < .5 ? 'heavy' : 'modern', r); if (top) { const t = fit(c, second, f, w * .8, hh * .92); put(c, t, cx, m + hh * .52, { fill: o.flat ? p[2] : p[4] === p[0] ? p[2] : mix(p[2], p[4], .25) }); t0 = m + hh + 1; }
    else { const strip = r(), y = H - m - hh; if (strip < .78) { const full = strip < .45; c.fillStyle = p[4]; if (full) c.fillRect(x0 - (o.bleed ?? 0), H - hh - m * .7, w + 2 * (o.bleed ?? 0), hh + m * .7); else { round(c, cx - w * .46, y, w * .92, hh, hh * (r() < .5 ? .5 : .15)); c.fill(); } const t = fit(c, third && r() < .5 ? `${second}  •  ${third}` : second, f, w * .86, hh * .72); put(c, t, cx, full ? H - (hh + m * .7) / 2 : y + hh / 2, { fill: p[5] }); } else { const t = fit(c, second, f, w * .86, hh * .85); put(c, t, cx, y + hh / 2, { fill: p[2] }); } t1 = y - 3; } }
  if (third && !(second && t1 < H - m)) { const hh = H * .17, t = fit(c, third, pickFont(third, 'modern', r), w * .8, hh * .9); put(c, t, cx, H - m - hh / 2, { fill: p[2] }); t1 = H - m - hh - 2; }
  const fam = o.fam ?? (r() < .62 ? 'heavy' : r() < .75 ? 'serif' : 'script'); let title = s.title; const f = pickFont(title, fam, r); if (fam !== 'script') title = up(title, r); const italic = !isDeva(title) && fam !== 'script' && r() < .14, th = t1 - t0;
  const m1 = metrics(c, title, f, italic), oneH = Math.min(th * .84, w * .95 / m1.w * Math.max(m1.a + m1.d, 60) / .72); const L = oneH < th * .43 ? twoLines(title) : [title];
  const lh = th / L.length, ts = L.map(q => fit(c, q, f, w * .94, lh * (L.length > 1 ? .84 : .8), { italic, squeeze: .68, stretch: 1.12 })); const sz = Math.min(...ts.map(q => q.s)); const fx = o.fx ? o.fx(sz) : titleFx(p, r, sz, s);
  ts.forEach((t, i) => { if (L.length > 1 && t.s > sz * 1.25) { const u = fit(c, t.text, f, w * .94, t.h * sz * 1.25 / t.s, { italic }); put(c, u, cx, t0 + lh * (i + .5), fx); } else put(c, t, cx, t0 + lh * (i + .5), fx); }); return { t0, t1, fx };
}
// ---------------------------------------------------------------- board types
function flex(c, W, H, s, p, r) {
  background(c, W, H, p, r, s); const m = border(c, W, H, p, r) || 4, k = r(), pn = TRADE_PIC[s.trade], ic = TRADE_ICON[s.trade], a = W / H; let x0 = m + 3, x1 = W - m - 3;
  if (a > 2.7 && k < .5 && pics?.[pn]) { const w = H * (1 + r() * .7), both = a > 5 && r() < .6; photo(c, pn, 0, 0, w, H, r, !(r() < .3), 1, p[0]); x0 = w * .92; if (both) { photo(c, pn, W - w, 0, w, H, r, true, -1, p[0]); x1 = W - w * .92; } }
  else if (a > 2.7 && k < .82 && (ic || s.hi)) { const w = H * (.86 + r() * .3), sl = r() < .5 ? H * .22 : 0; c.fillStyle = p[4]; c.beginPath(); c.moveTo(0, 0); c.lineTo(w + sl, 0); c.lineTo(w, H); c.lineTo(0, H); c.fill(); if (sl) { c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(w + sl, 0); c.lineTo(w, H); c.stroke(); }
    if (ic && (r() < .7 || !s.hi)) { const z = H * .62; icon(c, ic, (w + sl * .4 - z) / 2, H * .19, z, /^(medical|clinic|hospital)$/.test(s.trade) ? (lum(p[4]) > .6 ? '#0a8a3c' : '#ffffff') : p[5]); if (a > 5 && r() < .5) { c.fillStyle = p[4]; c.fillRect(W - w, 0, w, H); icon(c, ic, W - w + (w - z) / 2, H * .19, z, p[5]); x1 = W - w - 4; } }
    else { const L = s.hi.split(' '), f = FONTS.deva[Math.floor(r() * 4)]; L.slice(0, 3).forEach((q, i, A) => put(c, fit(c, q, f, w * .84, H * .8 / A.length * .8), (w + sl * .4) / 2, H * (.1 + .8 * (i + .5) / A.length), { fill: p[5] })); s = { ...s, lines: s.lines.filter(q => q !== s.hi) }; } x0 = w + sl + 4; }
  block(c, x0, x1, H, s, p, r, { m: m + 1 });
}
function glow(c, W, H, s, p, r) {
  const k = r(); if (k < .3) { c.fillStyle = p[0]; c.fillRect(0, 0, W, H); } else { c.fillStyle = vgrad(c, 0, H, mix(p[0], '#ffffff', .1), p[0], p[1]); c.fillRect(0, 0, W, H); }
  const a = W / H, ic = TRADE_ICON[s.trade], med = /^(medical|clinic|hospital)$/.test(s.trade); let x0 = 6, x1 = W - 6; if (r() < .55 && ic && a > 2.6) { const z = H * .66, col = med ? (lum(p[0]) > .6 ? '#0b8f3f' : '#ffffff') : p[2]; if (r() < .5) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(H * .52, H / 2, H * .41, 0, 7); c.fill(); icon(c, ic, H * .52 - z * .36, H / 2 - z * .36, z * .72, med ? '#0b8f3f' : p[1]); } else icon(c, ic, H * .2, H * .17, z, col); x0 = H * 1.02; if (s.trade === 'medical' && a > 3.6) { icon(c, ic, W - H * .86, H * .17, z, col); x1 = W - H * 1.0; } }
  block(c, x0, x1, H, s, p, r, { m: 6, fam: r() < .5 ? 'heavy' : r() < .5 ? 'serif' : r() < .6 ? 'modern' : 'script', bleed: 0 }); if (r() < .4) { c.strokeStyle = p[2]; c.lineWidth = 1.5; round(c, 4, 4, W - 8, H - 8, 4); c.stroke(); }
}
function acp(c, W, H, s, p, r, mask) {
  const wood = p === PAL.woodWhite; c.fillStyle = p[0]; c.fillRect(0, 0, W, H); if (wood && !s.lod) { c.globalAlpha = .16; for (let y = 0; y < H; y += 1.3) { c.fillStyle = r() < .5 ? '#2a1405' : '#d49a62'; c.fillRect(0, y, W, .5 + r()); } c.globalAlpha = 1; } else { c.fillStyle = vgrad(c, 0, H, 'rgba(255,255,255,.10)', 'rgba(255,255,255,0)', 'rgba(0,0,0,.14)'); c.fillRect(0, 0, W, H); }
  if (!s.lod) { const step = 122 / s.h; c.fillStyle = 'rgba(0,0,0,.42)'; for (let x = W / 2 % step; x < W; x += step) c.fillRect(x, 0, 1.1, H); c.fillStyle = 'rgba(255,255,255,.16)'; for (let x = W / 2 % step; x < W; x += step) c.fillRect(x + 1.2, 0, .7, H); }
  if (s.accent && r() < .6) { c.fillStyle = s.accent; r() < .5 ? c.fillRect(0, H * .9, W, H * .1) : c.fillRect(0, 0, H * .12, H); }
  const col = p[2], fam = s.brand ? 'modern' : r() < .6 ? 'modern' : 'serif', fx = z => ({ fill: col, extrude: s.lod ? undefined : [5, z * .05, z * .055, 'rgba(0,0,0,.38)'], line: s.lod ? undefined : [mix(col, '#ffffff', .4), z * .012] });
  const st = r.state(), draw = (cc, f, q) => { r.reset(st); block(cc, H * .3, W - H * .3, H, { ...s, lines: s.lines.slice(0, 1) }, q, r, { m: 13, fam, flat: 1, fx: f, bleed: 0 }); };
  draw(c, fx, [p[0], p[1], p[2], p[3], 'rgba(0,0,0,0)', p[2]]); if (mask) { mask.fillStyle = '#000'; mask.fillRect(0, 0, W, H); draw(mask, z => ({ fill: '#ffffff', stroke2: ['rgba(255,255,255,.10)', z * .5], stroke: 'rgba(255,255,255,.22)', sw: z * .22 }), ['#000000', '#000000', '#ffffff', '#000000', 'rgba(0,0,0,0)', '#ffffff']); }
}
function painted(c, W, H, s, p, r) {
  c.fillStyle = p[0]; c.fillRect(0, 0, W, H); if (!s.lod) { c.globalAlpha = .06; for (let i = 0; i < 40; i++) { c.fillStyle = r() < .5 ? '#000' : '#fff'; c.fillRect(r() * W, r() * H, 20 + r() * 80, 1 + r() * 2.5); } c.globalAlpha = 1; } border(c, W, H, p, () => .3 + r() * .4);
  if (s.big) { const L = s.lines, sub = L[0], f = pickFont(s.title, r() < .6 ? 'heavy' : 'serif', r), t = up(s.title, () => .3); if (sub) put(c, fit(c, sub, pickFont(sub, 'modern', r), W * .8, H * .2), W / 2, L[1] ? H * .17 : H * .85, { fill: p[4] === p[0] ? p[2] : p[4] }); if (L[1]) put(c, fit(c, L[1], pickFont(L[1], 'modern', r), W * .8, H * .15), W / 2, H * .86, { fill: p[2] });
    const y0 = L[1] ? H * .3 : H * .08, y1 = L[1] ? H * .76 : sub ? H * .72 : H * .92, w1 = metrics(c, t, f).w, LL = w1 / 100 * (y1 - y0) * .8 > W * 1.5 ? twoLines(t) : [t]; LL.forEach((q, i) => put(c, fit(c, q, f, W * .92, (y1 - y0) / LL.length * .82, { squeeze: .7, stretch: 1.2 }), W / 2, y0 + (y1 - y0) * (i + .5) / LL.length, { fill: p[2], drop: s.lod ? undefined : [1.6, 1.8, 'rgba(0,0,0,.28)'] })); return; }
  block(c, 6, W - 6, H, s, p, r, { m: 8, fam: 'paint', fx: r() < .55 ? z => ({ fill: p[2], extrude: s.lod ? undefined : [5, z * .06, z * .06, p[4]] }) : z => ({ fill: p[2], stroke: p[3], sw: z * .05 }) });
}
function led(c, W, H, s, p, r, mask) { // black board, running-light border, letters made of light dots
  const col = ['#ff2a1a', '#ffb01a', '#2aff5a', '#ff4ad0', '#38c6ff'][Math.floor(r() * 5)], c2 = r() < .5 ? '#ffd21a' : '#2aff5a', f = FONTS.heavy[4 + Math.floor(r() * 3)]; c.fillStyle = '#0a0a0b'; c.fillRect(0, 0, W, H);
  const paint = (cc, a, b) => { const t = up(s.title, () => 0), sub = s.lines[0]; put(cc, fit(cc, t, f, W * .88, H * (sub ? .5 : .62)), W / 2, H * (sub ? .4 : .5), { fill: a }); if (sub) put(cc, fit(cc, sub, pickFont(sub, 'heavy', () => .3), W * .8, H * .2), W / 2, H * .77, { fill: b }); cc.fillStyle = b; for (let x = 4; x < W - 2; x += 5) { cc.beginPath(); cc.arc(x, 4, 1.3, 0, 7); cc.arc(x, H - 4, 1.3, 0, 7); cc.fill(); } for (let y = 4; y < H - 2; y += 5) { cc.beginPath(); cc.arc(4, y, 1.3, 0, 7); cc.arc(W - 4, y, 1.3, 0, 7); cc.fill(); } };
  paint(c, col, c2); if (!s.lod) { c.fillStyle = 'rgba(6,6,7,.62)'; for (let x = 0; x < W; x += 2.4) c.fillRect(x, 0, .8, H); for (let y = 0; y < H; y += 2.4) c.fillRect(0, y, W, .8); } if (mask) { mask.fillStyle = '#000'; mask.fillRect(0, 0, W, H); paint(mask, '#ffffff', '#ffffff'); }
}
function place(c, W, H, s) { // green / blue government board: name of a chowk, park, village
  const bg = s.trade === 'station' ? '#f6c913' : s.trade === 'park' ? '#0c6b34' : '#0b4f94', fg = s.trade === 'station' ? '#141414' : '#ffffff'; c.fillStyle = bg; c.fillRect(0, 0, W, H); c.strokeStyle = fg; c.lineWidth = 2; round(c, 4, 4, W - 8, H - 8, 7); c.stroke(); const L = [s.lines.find(isDeva) ?? '', s.title].filter(Boolean); if (L[0] === L[1]) L.pop(); const f = [FONTS.deva[1], FONTS.modern[0]];
  L.forEach((q, i) => { const n = L.length, tt = !isDeva(q) && metrics(c, q, f[1]).w / 100 * H * .3 > W ? twoLines(q) : [q]; tt.forEach((z, j) => put(c, fit(c, isDeva(z) ? z : z.toUpperCase(), isDeva(z) ? f[0] : f[1], W * .86, H * (n > 1 ? .33 : .5) / tt.length), W / 2, H * ((i + (j + .5) / tt.length) / n * .84 + .08), { fill: fg })); });
}
/** Tall or square box that sticks out over the street: words below each other */
function upright(c, W, H, s, p, r) {
  c.fillStyle = vgrad(c, 0, H, p[0], p[1]); c.fillRect(0, 0, W, H); const ic = TRADE_ICON[s.trade]; let y = 5; const wd = s.title.split(' '), words = []; for (const w of wd) { const l = words[words.length - 1]; if (l && (l + ' ' + w).length <= 9) words[words.length - 1] += ' ' + w; else words.push(w); } const L = words.slice(0, 5);
  if (ic && L.length < 4) { const z = Math.min(W * .5, H * .26); c.fillStyle = lum(p[0]) > .6 ? p[2] : '#ffffff'; c.beginPath(); c.arc(W / 2, y + z * .62, z * .62, 0, 7); c.fill(); icon(c, ic, W / 2 - z * .36, y + z * .26, z * .72, /^(medical|clinic|hospital)$/.test(s.trade) && lum(p[0]) <= .6 ? '#0b8f3f' : lum(p[0]) > .6 ? p[0] : p[1]); y += z * 1.3; } const strip = s.lines[0] ? H * .13 : 0; const h = (H - y - strip - 6) / L.length, f = pickFont(s.title, 'heavy', r);
  L.forEach((q, i) => put(c, fit(c, up(q, () => .1), f, W * .88, Math.min(h * .74, W * .42), { squeeze: .6 }), W / 2, y + h * (i + .5), { fill: p[2], stroke: p[3], sw: s.lod ? 0.01 : 1.6 })); if (strip) { c.fillStyle = p[4]; c.fillRect(0, H - strip, W, strip); put(c, fit(c, s.lines[0], pickFont(s.lines[0], 'heavy', r), W * .88, strip * .66), W / 2, H - strip / 2, { fill: p[5] }); }
}
/** Sun, rain, dust and the metal frame. This is what stops a sign from looking like a user interface. */
function weather(c, W, H, s, r) {
  const old = s.age; if (s.type !== 'l') { c.fillStyle = `rgba(226,212,186,${(s.type === 'a' ? .05 : .1) * old + .015})`; c.fillRect(0, 0, W, H); }
  if (!s.lod) {
    c.fillStyle = vgrad(c, H * .5, H, 'rgba(92,72,48,0)', `rgba(92,72,48,${.05 + .18 * old})`); c.fillRect(0, H * .5, W, H * .5); c.fillStyle = vgrad(c, 0, H * .2, `rgba(40,32,24,${.06 + .16 * old})`, 'rgba(40,32,24,0)'); c.fillRect(0, 0, W, H * .2);
    const n = Math.floor(old * W * .05); for (let i = 0; i < n; i++) { const x = r() * W, l = H * (.15 + r() * .7); c.fillStyle = vgrad(c, 0, l, `rgba(52,40,28,${.05 + r() * .14})`, 'rgba(52,40,28,0)'); c.fillRect(x, 0, .5 + r() * 1.6, l); }
    if (s.type === 'f') for (let i = 0; i < 3 + W / 90; i++) { const x = r() * W, w = 6 + r() * 22, sk = (r() - .5) * 40, a = .03 + r() * .07; c.save(); c.transform(1, 0, sk / H, 1, 0, 0); c.fillStyle = hgrad(c, x, x + w, 'rgba(0,0,0,0)', `rgba(0,0,0,${a})`, `rgba(255,255,255,${a * 1.3})`, 'rgba(255,255,255,0)'); c.fillRect(x, 0, w, H); c.restore(); }
  }
  const fw = s.type === 'a' ? 0 : s.type === 'g' ? 1.6 : s.type === 'p' ? 1.2 : 1.1; if (fw) { const col = s.type === 'g' ? ['#c9ccd0', '#2b2d31', '#e8e8e6', '#8d6b2f'][s.seed % 4] : s.type === 'l' ? '#3a3a3d' : ['#8b8f94', '#3b3d40', '#6e5a3c'][s.seed % 3]; c.strokeStyle = col; c.lineWidth = fw * 2; c.strokeRect(0, 0, W, H); }
}
function makeRng(seed) { let n = 0, f = rng(seed); const r = () => { n++; return f(); }; r.state = () => n; r.reset = k => { f = rng(seed); n = 0; while (n < k) r(); }; return r; }
const pads = {}, PAINT = { f: flex, g: glow, a: acp, p: painted, l: led, s: place, v: upright };
/** spec {type, title, lines[], hi, trade, w, h (metres), pal[6], accent, brand, seed, age, big} -> RGBA bytes, cw x ch */
export function paintSign(spec, cw, ch) {
  const key = cw + 'x' + ch; if (!pads[key]) pads[key] = [0, 1].map(() => new OffscreenCanvas(cw, ch).getContext('2d', { willReadFrequently: true, alpha: false })); const [cx, mx] = pads[key]; // a canvas of exactly this size: reading pixels copies the whole canvas
  const s = { ...spec, lod: ch < 60 }, H = 100, W = 100 * spec.w / spec.h, r = makeRng(spec.seed), useMask = s.type === 'a' || s.type === 'l';
  for (const q of [cx, mx]) { q.setTransform(cw / W, 0, 0, ch / H, 0, 0); q.globalAlpha = 1; q.globalCompositeOperation = 'source-over'; q.textBaseline = 'alphabetic'; q.textAlign = 'left'; }
  PAINT[s.type](cx, W, H, s, s.pal, r, useMask ? mx : null); weather(cx, W, H, s, r); const im = cx.getImageData(0, 0, cw, ch).data;
  if (useMask) { const m = mx.getImageData(0, 0, cw, ch).data; for (let i = 0; i < im.length; i += 4) im[i + 3] = m[i]; } else { const a = s.type === 'g' || s.type === 'v' ? 255 : 0; for (let i = 3; i < im.length; i += 4) im[i] = a; } return im;
}
/** All mip levels in one buffer (box filter), RGBA8 */
export function mips(src, w, h, levels) {
  let n = 0; for (let l = 0, a = w, b = h; l < levels; l++, a = Math.max(1, a >> 1), b = Math.max(1, b >> 1)) n += a * b * 4; const out = new Uint8Array(n); out.set(src); let so = 0, o = w * h * 4;
  for (let l = 1; l < levels; l++) { const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), dx = w > 1 ? 4 : 0, dy = h > 1 ? w * 4 : 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = so + ((h > 1 ? 2 * y : y) * w + (w > 1 ? 2 * x : x)) * 4, j = o + (y * W + x) * 4; for (let k = 0; k < 4; k++) out[j + k] = out[i + k] + out[i + dx + k] + out[i + dy + k] + out[i + dx + dy + k] + 2 >> 2; } so = o; o += W * H * 4; w = W; h = H; } return out;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
/** RGBA8 mip chain -> RGB5_A1 with ordered dither (half the memory, no banding) */
export function to5551(src, w, h, levels) { const out = new Uint16Array(src.length / 4); let i = 0; for (let l = 0; l < levels; l++) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const d = BAYER[(y & 3) * 4 + (x & 3)], j = i * 4, q = v => Math.min(31, Math.floor(v / 255 * 31 + d)); out[i] = q(src[j]) << 11 | q(src[j + 1]) << 6 | q(src[j + 2]) << 1 | (src[j + 3] > 110 ? 1 : 0); } w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } return out; }
