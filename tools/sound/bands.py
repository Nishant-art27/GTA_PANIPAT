#!/usr/bin/env python3
"""how loud is what: level per band, and A-weighted, of one or more recordings (24 kHz wav). bands.py a.wav b.wav"""
import sys, wave, numpy as np
B = [(60, 200), (200, 400), (400, 800), (800, 1600), (1600, 3200), (3200, 6400), (6400, 11800)]
def A(f): f = np.maximum(f, 1); r = 12194 ** 2 * f ** 4 / ((f ** 2 + 20.6 ** 2) * np.sqrt((f ** 2 + 107.7 ** 2) * (f ** 2 + 737.9 ** 2)) * (f ** 2 + 12194 ** 2)); return 20 * np.log10(r) + 2
print('%-26s %6s  ' % ('', 'dB(A)') + ' '.join('%9s' % f'{a}-{b}' for a, b in B))
for p in sys.argv[1:]:
    w = wave.open(p); d = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float) / 32768; d = d[24000:]; n = 4096; P = np.zeros(n // 2 + 1); k = 0
    for i in range(0, len(d) - n, n // 2): P += np.abs(np.fft.rfft(d[i:i + n] * np.hanning(n))) ** 2; k += 1
    P = P / max(1, k) / (n * n * 3 / 16) ; f = np.fft.rfftfreq(n, 1 / 24000); L = lambda s: 10 * np.log10(s + 1e-12)
    print('%-26s %6.1f  ' % (p.split('/')[-1][4:-4], L((P * 10 ** (A(f) / 10)).sum())) + ' '.join('%9.1f' % L(P[(f >= a) & (f < b)].sum()) for a, b in B))
