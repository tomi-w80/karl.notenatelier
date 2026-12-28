#!/usr/bin/env python3
"""Baut app/klang/chorklang.bin: den Stimmklang eines echten Chors, ohne Vokal.

Quelle sind die Aufnahmen „Ahh Choir“ aus FluidR3 GM von Frank Wen (MIT-Lizenz, Paket fluid-soundfont-gm).
Aus jeder Aufnahme wird die Klangfarbe des „Aah“ herausgerechnet. Übrig bleibt, was einen Chor lebendig macht: viele
Kehlen, die nie genau gleich singen. Den Laut formt danach die App (app/js/singen.js).

  pip install numpy scipy
  python tools/chorklang.py FluidR3_GM.sf2 app/klang/chorklang.bin
"""
import struct, sys
import numpy as np
from scipy.signal import resample

RATE, SKIP, FADE = 22050, 0.35, 0.3
b = np.memmap(sys.argv[1], dtype=np.uint8, mode='r')
chunk = {}
def walk(a, e):
    while a < e:
        k, n = bytes(b[a:a + 4]).decode('latin1'), struct.unpack('<I', bytes(b[a + 4:a + 8]))[0]
        if k == 'LIST': walk(a + 12, a + 8 + n)
        else: chunk[k] = (a + 8, n)
        a += 8 + n + (n & 1)
walk(12, len(b))
a, n = chunk['shdr']; heads = {}
for k in range(n // 46):
    r = struct.unpack('<20sIIIIIBbHH', bytes(b[a + 46 * k:a + 46 * k + 46]))
    heads[r[0].split(b'\0')[0].decode('latin1')] = r[1:]
PC = {'C': 0, 'D#': 3, 'F#': 6, 'G#': 8, 'A': 9}

def tune(x, guess):
    """Tonhöhe genau messen: stärkste gemeinsame Verschiebung der Obertöne"""
    m = 1 << 18; X = np.log(np.abs(np.fft.rfft(x * np.hanning(len(x)), m)) + 1e-4); df = RATE / m
    c = np.arange(guess - .6, guess + .6, .01)
    s = [sum(X[int(round(h * 440 * 2 ** ((q - 69) / 12) / df))] for h in range(1, 7)) for q in c]
    return float(c[int(np.argmax(np.convolve(s, np.ones(9) / 9, 'same')))])

out, body = [], b''
for name in sorted(k for k in heads if k.startswith('Ahh Choir') and k.endswith('(L)')):
    key = name.split()[-1][:-3]; midi = 12 * (int(key[-1])) + PC[key[:-1]]
    ch = []
    for side in 'LR':
        st, en, ls, le, sr = heads[name.replace('(L)', f'({side})')][:5]; o = chunk['smpl'][0]
        y = np.frombuffer(bytes(b[o + 2 * st:o + 2 * le]), '<i2') / 32768
        y = resample(y, int(round(len(y) * RATE / sr))); f = int(FADE * RATE); y = y[int(SKIP * RATE):]
        w = np.linspace(0, 1, f); loop = y[f:].copy(); loop[-f:] = loop[-f:] * np.cos(w * np.pi / 2) + y[:f] * np.sin(w * np.pi / 2)
        ch.append(loop)
    m = tune(np.concatenate([ch[0], ch[0]]) + np.concatenate([ch[1], ch[1]]), midi); f0 = 440 * 2 ** ((m - 69) / 12)
    # Hüllkurve: Energie je Oberton, beide Kanäle gemeinsam, dazwischen interpoliert
    X = [np.fft.rfft(c) for c in ch]; fr = np.fft.rfftfreq(len(ch[0]), 1 / RATE); P = sum(np.abs(x) ** 2 for x in X)
    hs = np.arange(1, int(RATE / 2 / f0)); e = np.array([P[(fr >= (h - .5) * f0) & (fr < (h + .5) * f0)].mean() for h in hs])
    g = np.exp(-.5 * np.interp(fr, hs * f0, np.log(e))); g[fr < f0 * .6] *= .05
    g = np.minimum(g, g[(fr > 300) & (fr < 9000)].max())
    ch = [np.fft.irfft(x * g, len(c)) for x, c in zip(X, ch)]
    rms = np.sqrt(np.mean(np.array(ch) ** 2)); q = [np.clip(np.round(c / rms * 28), -127, 127).astype(np.int8) for c in ch]
    out.append((m, len(q[0]))); body += q[0].tobytes() + q[1].tobytes()
    print(name, 'Ton %.2f' % m, '%.2f s' % (len(q[0]) / RATE))
head = b'KCH1' + bytes([len(out), 0, 0, 0]) + b''.join(struct.pack('<fI', m, l) for m, l in out)
open(sys.argv[2], 'wb').write(head + body); print(len(head + body) // 1024, 'KB')
