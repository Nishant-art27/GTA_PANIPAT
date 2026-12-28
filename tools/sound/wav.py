#!/usr/bin/env python3
"""film json with a recording -> wav, numbers, a picture of the spectrum over time. wav.py <json> <out prefix>"""
import sys, json, base64, wave, numpy as np
from PIL import Image, ImageDraw
j = json.load(open(sys.argv[1])); e = j['eval']; out = sys.argv[2]
if not isinstance(e, dict) or 'wav' not in e: print(json.dumps(j)[:1500]); sys.exit(1)
raw = base64.b64decode(e.pop('wav')); d = np.frombuffer(raw, dtype='<i2').astype(np.float32) / 32768; w = wave.open(out + '.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(raw); w.close()
n = 1024; h = 480; W = np.hanning(n); F = np.array([np.abs(np.fft.rfft(d[i:i + n] * W)) for i in range(0, len(d) - n, h)]).T; dB = 20 * np.log10(F / n * 4 + 1e-6)
# rows by the ear's scale: 60 Hz .. 12 kHz, logarithmic
H = 300; f = np.geomspace(60, 11800, H); rows = np.array([dB[min(len(dB) - 1, int(round(q / 24000 * n)))] for q in f])[::-1]; p = np.clip((rows + 85) / 65, 0, 1); im = np.stack([np.clip(p * 2.2 - 0.6, 0, 1), np.clip(p * 1.6 - 0.35, 0, 1) ** 1.2, np.clip(0.25 + p * 1.0 - np.clip(p - 0.6, 0, 1) * 1.5, 0, 1) * (p > 0.02)], -1); I = Image.fromarray((im * 255).astype(np.uint8)).resize((1000, H)); D = ImageDraw.Draw(I)
for q in (100, 300, 1000, 3000, 10000): y = H - 1 - int(np.argmin(abs(f - q))); D.text((2, y - 5), f'{q}', fill=(255, 255, 255)); D.line([(28, y), (36, y)], fill=(255, 255, 255))
secs = len(d) / 24000
for s in range(0, int(secs) + 1, 2): x = int(s / secs * 1000); D.text((x + 2, H - 12), f'{s}s', fill=(255, 255, 255))
D.text((40, 2), f"{e.get('what')}  peak {e.get('peak')}  over {e.get('over')}  rms {e.get('rms_dB')} dB  into limiter {e.get('before_limiter')}", fill=(255, 255, 120)); I.save(out + '.png'); e.pop('log', None); e.pop('film', None); print(json.dumps({k: v for k, v in e.items() if k != 'film'})[:900])
