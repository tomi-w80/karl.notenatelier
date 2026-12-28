#!/usr/bin/env python3
"""Baut app/klang/saenger-f.bin und saenger-m.bin: einzelne echte Sängerinnen und Sänger für den Chor.

Quelle ist VocalSet (Wilkins, Seetharaman, Wahl, Pardo; CC BY 4.0, https://zenodo.org/records/1193957): 20 ausgebildete
Stimmen singen Tonleitern auf a, e, i, o, u. Das Werkzeug zerlegt die Tonleitern in Töne, misst den Tonhöhenverlauf und
zieht jeden Ton gerade. Der Verlauf (das echte Vibrato) steht daneben, damit die App ihn stärker oder schwächer singen kann.

  pip install numpy scipy pyworld soundfile   (dazu ffmpeg mit libmp3lame)
  python -I tools/saenger.py messen <VocalSet.zip> <Zwischenordner>
  python -I tools/saenger.py bauen <Zwischenordner> <Zielordner>
"""
import glob, io, json, os, pickle, re, struct, subprocess, sys, zipfile
from concurrent.futures import ProcessPoolExecutor
import numpy as np

SR, HOP = 32000, 0.01
STYLES = ('slow_forte', 'slow_piano', 'vibrato', 'straight')
BANDS = 44
mel = lambda f: 1127 * np.log(1 + f / 700)
CENTER = 700 * (np.exp(np.linspace(mel(60), mel(11025), BANDS + 2) / 1127) - 1)[1:-1]  # wie in stimme.bin

def notes(job):
    """Eine Tonleiter in Töne zerlegen: gerade gezogener Klang, Verlauf in Cent, Klangfarbe"""
    import pyworld as pw, soundfile as sf
    from scipy.signal import resample_poly
    path, name = job
    m = re.match(r'([fm]\d+)_scales_(?:([a-z]+)_)?(.+)_([aeiou])\.wav$', name)
    y, sr = sf.read(io.BytesIO(zipfile.ZipFile(path).read(FILES[name])))
    if y.ndim > 1: y = y.mean(1)
    y = resample_poly(y, SR, sr).astype(np.float64)
    who, style, v = m[1], m[3], m[4]
    lo, hi = (70, 480) if who[0] == 'm' else (150, 1000)
    f0, t = pw.harvest(y, SR, f0_floor=lo, f0_ceil=hi, frame_period=5)
    f0 = pw.stonemask(y, f0, t, SR)
    on = f0 > 0; c = np.where(on, 69 + 12 * np.log2(np.maximum(f0, 1) / 440), np.nan)
    # geglättet über einen Vibrato-Bogen: Stufen der Tonleiter
    k = 37; s = np.full(len(c), np.nan)
    for i in range(len(c)):
        w = c[max(0, i - k // 2):i + k // 2 + 1]
        if np.isfinite(w).mean() > .9: s[i] = np.nanmean(w)
    out, i = [], 0
    loud = np.sqrt(np.convolve(y ** 2, np.ones(640) / 640, 'same'))[np.minimum((t * SR).astype(int), len(y) - 1)]
    while i < len(s):
        if not np.isfinite(s[i]): i += 1; continue
        j, r = i, [s[i]]
        while j + 1 < len(s) and np.isfinite(s[j + 1]) and abs(s[j + 1] - np.median(r)) < .45: j += 1; r.append(s[j])
        if (j - i) * .005 >= .3:
            a, b = i, j + 1; seg = c[a:b]; ok = np.isfinite(seg)
            seg = np.interp(np.arange(len(seg)), np.flatnonzero(ok), seg[ok]); mid = float(np.mean(seg)); dev = seg - mid
            # Oktavsprünge der Messung und zittrige Töne aussortieren
            if np.abs(dev).max() < 1.6 and np.abs(np.diff(seg)).max() < .35 and loud[a:b].min() > .35 * loud[a:b].max():
                # Zeit so verzerren, dass die Tonhöhe gerade wird
                fine = np.interp(np.arange((b - a) * 160) / 160, np.arange(b - a), dev)
                pos = np.concatenate([[0], np.cumsum(2 ** (fine / 12))])[:-1]; n = int(pos[-1]); at = np.interp(np.arange(n), pos, np.arange(len(pos))) + a * 160
                from scipy.ndimage import map_coordinates
                x = map_coordinates(y, [np.clip(at, 0, len(y) - 1)], order=3)
                # Verlauf auf der neuen Zeitachse, alle 10 ms
                tr = np.interp((np.interp(np.arange(0, n, int(SR * HOP)), pos, np.arange(len(pos)))) / 160, np.arange(b - a), dev)
                X = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2; fr = np.fft.rfftfreq(len(x), 1 / SR); f = 440 * 2 ** ((mid - 69) / 12)
                hs = np.arange(1, int(min(12000, SR / 2) / f)); e = np.array([X[(fr > (h - .5) * f) & (fr < (h + .5) * f)].sum() for h in hs]) / X.sum()
                near = np.array([X[(fr > (h - .08) * f) & (fr < (h + .08) * f)].sum() for h in hs]) / X.sum()
                out.append(dict(who=who, style=style, v=v, midi=mid, x=x.astype(np.float32), tr=tr.astype(np.float32), rms=float(np.sqrt(np.mean(x ** 2))), env=np.interp(CENTER, hs * f, 10 * np.log10(e + 1e-9)).astype(np.float32), harm=float(near[:12].sum() / e[:12].sum()), vib=float(np.std(tr))))
        i = j + 1
    return out

FILES = {}
def measure(path, tmp):
    z = zipfile.ZipFile(path)
    for n in z.namelist():
        b = os.path.basename(n)
        if n.endswith('.wav') and '__MACOSX' not in n and '/scales/' in n and any(f'/{s}/' in n for s in STYLES) and re.match(r'[fm]\d+_scales_(?:[a-z]+_)?.+_[aeiou]\.wav$', b): FILES[b] = n
    os.makedirs(tmp, exist_ok=True); jobs = [(path, b) for b in sorted(FILES)]; print(len(jobs), 'Aufnahmen', flush=True)
    all_ = []
    with ProcessPoolExecutor(4) as ex:
        for i, r in enumerate(ex.map(notes, jobs, chunksize=4)):
            all_ += r
            if i % 100 == 0: print(i, len(all_), flush=True)
    pickle.dump(all_, open(tmp + '/toene.pkl', 'wb')); print(len(all_), 'Töne')

if __name__ == '__main__' and sys.argv[1] == 'messen': measure(sys.argv[2], sys.argv[3])

def build(tmp, dest):
    from scipy.signal import resample_poly
    T = pickle.load(open(tmp + '/toene.pkl', 'rb'))
    for sex in 'fm':
        A = [t for t in T if t['who'][0] == sex]; whos = sorted({t['who'] for t in A}, key=lambda s: int(s[1:]))
        # Ton einer Aufnahme dieses Ordners auf Oktavfehler prüfen: Tonleitern liegen in einem festen Bereich
        lo, hi = (58.5, 79) if sex == 'f' else (46.5, 67.5)
        A = [t for t in A if lo < t['midi'] < hi and t['harm'] > .8]
        clips, body, track, at = [], [np.zeros(int(.2 * SR), np.float32)], [], int(.2 * SR); body[0][3200:3203] = .95
        for w in whos:
            for v in 'aeiou':
                L = [t for t in A if t['who'] == w and t['v'] == v]
                def score(t):
                    n = min(1.2, len(t['x']) / SR); return n + {'slow_forte': .35, 'vibrato': .4, 'slow_piano': .15, 'straight': 0}.get(t['style'], .2) + t['harm'] - abs(t['vib'] - .22) - .5 * max(0, abs(t['midi'] - round(t['midi'])) - .3)
                L.sort(key=score, reverse=True); take = []
                for t in L:
                    if all(abs(t['midi'] - u['midi']) > 1.4 for u, _ in take): take.append((t, [t]))
                    else:
                        for u, l in take:
                            if abs(t['midi'] - u['midi']) < .35 and sum(len(q['x']) for q in l) < 1.0 * SR and len(l) < 3 and abs(t['vib'] - u['vib']) < .12: l.append(t); break
                for u, l in take:
                    f = 440 * 2 ** ((u['midi'] - 69) / 12); per = SR / f; x = None; e = int(.04 * SR)
                    for t in l:
                        y = t['x'][e:-e]; r = 2 ** ((t['midi'] - u['midi']) / 12); y = np.interp(np.arange(0, len(y) - 1, 1 / r), np.arange(len(y)), y); y = y / np.sqrt(np.mean(y ** 2)); tr = t['tr'][4:-4]
                        if len(y) < .2 * SR: continue
                        if x is None: x, trk = y, tr; continue
                        n = 960; tail = x[-n:]; best = max(range(0, int(per * 1.1)), key=lambda o: float(np.dot(tail, y[o:o + n])))
                        y = y[best:]; w2 = np.linspace(0, 1, n); x = np.concatenate([x[:-n], tail * np.cos(w2 * np.pi / 2) ** 2 + y[:n] * np.sin(w2 * np.pi / 2) ** 2, y[n:]]); trk = np.concatenate([trk[:-3], tr])
                    if x is None or len(x) < .3 * SR: continue
                    x = x[:int(1.7 * SR)]; x = x / np.sqrt(np.mean(x ** 2)) * .125; pk = np.abs(x).max(); g = 1.0
                    if pk > .85: g = pk / .85; x = x / g
                    k = int(np.ceil(len(x) / 320)) + 1; tq = np.clip(np.round(np.interp(np.arange(k), np.arange(len(trk)), trk) * 50), -127, 127).astype(np.int8)
                    clips.append(dict(s=w, v=v, m=round(u['midi'], 3), o=at, n=len(x), t=sum(map(len, track)), g=round(g * 2, 3), w=round(float(np.std(tq / 50)), 3)))
                    track.append(tq); body += [x.astype(np.float32), np.zeros(640, np.float32)]; at += len(x) + 640
        env = {v: np.mean([t['env'] for t in A if t['v'] == v], 0) for v in 'aeiou'}
        d = []
        for w in whos:
            for v in 'aeiou':
                p, q = ([t['env'] for t in A if t['who'] == w and t['v'] == v and t['style'] == s] for s in ('slow_forte', 'slow_piano'))
                if len(p) > 3 and len(q) > 3: d.append(np.mean(p, 0) - np.mean(q, 0))
        tilt = np.convolve(np.pad(np.median(d, 0), 2, 'edge'), np.ones(5) / 5, 'valid')
        y = np.concatenate(body + [np.zeros(3200, np.float32)])
        r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '4', '-write_xing', '1', '-id3v2_version', '0', '-f', 'mp3', '-'], input=y.astype('<f4').tobytes(), capture_output=True); assert r.returncode == 0, r.stderr
        head = json.dumps(dict(rate=SR, mark=3200, clips=clips, env={k: [round(float(z), 1) for z in e] for k, e in env.items()}, tilt=[round(float(z), 2) for z in tilt]), separators=(',', ':')).encode(); tr = np.concatenate(track).tobytes()
        open(f'{dest}/saenger-{sex}.bin', 'wb').write(b'KSA1' + struct.pack('<II', len(head), len(tr)) + head + tr + r.stdout)
        print(sex, len(whos), 'Stimmen', len(clips), 'Töne', round(len(y) / SR), 's', os.path.getsize(f'{dest}/saenger-{sex}.bin') // 1024, 'KB', 'Tilt', np.round(tilt[::6], 1))
        for v in 'aeiou': print(' ', v, [round(c['m']) for c in clips if c['v'] == v and c['s'] == whos[0]])

if __name__ == '__main__' and sys.argv[1] == 'bauen': build(sys.argv[2], sys.argv[3])
