// Dial face and number plates, drawn once at start. 1024 x 512: left half = speedometer, right top = rear plate, right middle = front plate.
import * as THREE from 'three';
export const PLATE = ['HR 06', '0000'];
export function drawAtlas(ctx) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), font = (px, w = 700) => `${w} ${px}px "DIN Alternate","Bahnschrift","Arial Narrow","Helvetica Neue",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  // speedometer: 0..220, sweeps 270 degrees
  g.fillStyle = '#0d0f10'; g.fillRect(0, 0, 512, 512); const r = g.createRadialGradient(256, 256, 30, 256, 256, 256); r.addColorStop(0, '#1b1f21'); r.addColorStop(1, '#08090a'); g.fillStyle = r; g.beginPath(); g.arc(256, 256, 252, 0, 7); g.fill();
  const at = v => (135 + v / 220 * 270) * Math.PI / 180, ray = (v, a, b, w, col) => { const t = at(v), x = Math.cos(t), y = Math.sin(t); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(256 + x * a, 256 + y * a); g.lineTo(256 + x * b, 256 + y * b); g.stroke(); };
  g.strokeStyle = '#cfd2c6'; g.lineWidth = 3; g.beginPath(); g.arc(256, 256, 238, at(0), at(220)); g.stroke(); g.strokeStyle = '#c23a1e'; g.lineWidth = 9; g.beginPath(); g.arc(256, 256, 231, at(180), at(220)); g.stroke();
  for (let v = 0; v <= 220; v += 5) ray(v, v % 20 ? (v % 10 ? 225 : 215) : 202, 236, v % 20 ? (v % 10 ? 2 : 3.5) : 6.5, '#eceee4');
  g.fillStyle = '#f1f2ea'; for (let v = 0; v <= 220; v += 20) { const t = at(v), k = 170; g.font = font(v % 40 ? 27 : 36, 600); g.fillText(v, 256 + Math.cos(t) * k, 258 + Math.sin(t) * k); } g.font = font(26, 500); g.fillStyle = '#c9ccc0'; g.fillText('km/h', 256, 172);
  g.fillStyle = '#1a1d1e'; g.strokeStyle = '#565b58'; g.lineWidth = 2; g.beginPath(); g.roundRect(196, 312, 120, 34, 4); g.fill(); g.stroke(); g.font = font(26, 600); g.fillStyle = '#e8eae0'; '006014'.split('').forEach((d, i) => { g.fillText(d, 207 + i * 19.6, 330); }); g.font = font(17, 600); g.fillStyle = '#9ea398'; g.fillText('N', 181, 384); g.fillText('350', 256, 432);
  // Indian registration plate: white, black letters, blue IND on the left
  const plate = (x, y, w, h, lines, px) => { g.fillStyle = '#f4f4ef'; g.fillRect(x, y, w, h); g.strokeStyle = '#17181a'; g.lineWidth = Math.max(2, h * 0.02); g.beginPath(); g.roundRect(x + h * 0.03, y + h * 0.03, w - h * 0.06, h - h * 0.06, h * 0.06); g.stroke(); g.fillStyle = '#101113'; g.font = `800 ${px}px "DIN Alternate","Arial Narrow","Helvetica Neue",Arial,sans-serif`; lines.forEach((t, i) => { g.save(); g.translate(x + w * 0.52, y + h * (lines.length > 1 ? [0.30, 0.735][i] : 0.54)); try { g.letterSpacing = `${px * 0.06}px`; } catch { /* older browser */ } g.fillText(t, 0, 0); g.restore(); }); g.fillStyle = '#2a5aa8'; g.font = `700 ${Math.round(h * (lines.length > 1 ? 0.1 : 0.24))}px Arial,sans-serif`; g.fillText('IND', x + w * 0.065, y + h * 0.62); };
  plate(512, 0, 512, 256, PLATE, 122); plate(512, 256, 512, 86, [PLATE.join('  ')], 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
