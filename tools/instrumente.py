# Baut app/klang/<instrument>.kna aus freien Aufnahmen: je Instrument eine Datei mit mehreren Lautstärken und Spieltechniken.
# Aufruf:  python -I tools/instrumente.py <Ordner mit den Quellen> <Zielordner> [instrument …]
# Braucht numpy, scipy, soundfile und ffmpeg (libmp3lame). Quellen und Lizenzen: README.md, „Klänge“.
#
# Aufbau der Datei:  "KNA1" · Länge des Verzeichnisses (u32) · Verzeichnis (JSON) · MP3-Daten
# Verzeichnis: { inst, sr, tech: { sus: [{ m, v, r, n, c, g, lp, o, b }] } }
#   m klingende Tonhöhe (MIDI, mit Cent) · v Lautstärke der Aufnahme 0…1 · r Nummer der Wiederholung · n Länge in Abtastwerten
#   c Kanäle · g Faktor auf gleiche Lautheit · lp Schleife [von, bis] in Abtastwerten · o, b Lage und Länge der MP3-Daten
import glob, json, os, re, struct, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
from math import gcd
import numpy as np, soundfile as sf
from scipy.signal import resample_poly, butter, sosfilt

SRC, OUT = sys.argv[1], sys.argv[2]
PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
V, L = 'VSCO-2-CE/', 'VCSL/'

# (Technik, Muster, Verschiebung der Beschriftung, { Schalter })
#   loop: gehaltener Ton · len: Sekunden · st: Stereo · keep: Lautheit nur je Lautstärke angleichen (0 bis 1) · lay: nur diese Schichten
#   shift: Aufnahme eines verwandten Instruments um so viele Halbtöne versetzt (Größe des Korpus) · lo, hi: nur diese Töne
SUS = dict(loop=True, len=3.5)
SHORT = dict(len=0.7)
PIZZ = dict(len=1.1)
TREM = dict(loop=True, len=2.6)
def strings(name, p, sus, spic, pizz, trem, st=True):
    return [('sus', p + sus, 12, {**SUS, 'st': st}), ('stac', p + spic, 12, {**SHORT, 'st': st}), ('pizz', p + pizz, 12, {**PIZZ, 'st': st}), ('trem', p + trem, 12, {**TREM, 'st': st})]
VN, CB = V + 'Strings/Solo Violin/', V + 'Strings/Solo Contrabass/'
I = {
    'violin': [('sus', VN + 'Arco Vib/*.wav', 0, SUS), ('stac', VN + 'spic/*.wav', 12, SHORT), ('pizz', VN + 'Pizz/*.wav', 0, PIZZ), ('trem', VN + 'Trem/*.wav', 12, TREM)],
    'violins': strings('violins', V + 'Strings/Violin Section/', 'susVib/*.wav', 'Spic/*.wav', 'Pizz/*.wav', 'Trem/*.wav'),
    'violas': strings('violas', V + 'Strings/Viola Section/', 'susvib/*.wav', 'spic/*.wav', 'pizz/*.wav', 'trem/*.wav'),
    'cellos': strings('cellos', V + 'Strings/Cello Section/', 'susvib/*.wav', 'spic/*.wav', 'pizzT/*.wav', 'trem/*.wav'),
    'viola': [('sus', VN + 'Arco Vib/*.wav', 0, {**SUS, 'shift': -7, 'hi': 84}), ('stac', VN + 'spic/*.wav', 12, {**SHORT, 'shift': -7, 'hi': 84}), ('pizz', VN + 'Pizz/*.wav', 0, {**PIZZ, 'shift': -7, 'hi': 84}), ('trem', VN + 'Trem/*.wav', 12, {**TREM, 'shift': -7, 'hi': 84})],
    'cello': [('sus', CB + 'SusVib/*.wav', 12, {**SUS, 'shift': 8, 'hi': 57}), ('sus', VN + 'Arco Vib/*.wav', 0, {**SUS, 'shift': -10, 'lo': 58, 'hi': 82}),
              ('stac', CB + 'Spic/*.wav', 12, {**SHORT, 'shift': 8, 'hi': 57}), ('stac', VN + 'spic/*.wav', 12, {**SHORT, 'shift': -10, 'lo': 58, 'hi': 82}),
              ('pizz', CB + 'Pizz/*.wav', 12, {**PIZZ, 'shift': 8, 'hi': 57}), ('pizz', VN + 'Pizz/*.wav', 0, {**PIZZ, 'shift': -10, 'lo': 58, 'hi': 82}),
              ('trem', CB + 'Trem/*.wav', 12, {**TREM, 'shift': 8, 'hi': 57}), ('trem', VN + 'Trem/*.wav', 12, {**TREM, 'shift': -10, 'lo': 58, 'hi': 82})],
    'contrabass': [('sus', CB + 'SusVib/*.wav', 12, SUS), ('nv', CB + 'SusNV/*.wav', 12, SUS), ('stac', CB + 'Spic/*.wav', 12, SHORT), ('pizz', CB + 'Pizz/*.wav', 12, dict(len=1.6)), ('trem', CB + 'Trem/*.wav', 12, TREM)],
    'flute': [('sus', V + 'Woodwinds/Flute/susvib/*.wav', 12, SUS), ('nv', V + 'Woodwinds/Flute/susNV/*.wav', 12, SUS), ('stac', V + 'Woodwinds/Flute/stac/*.wav', 12, SHORT)],
    'oboe': [('sus', V + 'Woodwinds/Oboe/Vib/*.wav', 12, SUS), ('nv', V + 'Woodwinds/Oboe/Sus/*.wav', 12, SUS), ('stac', V + 'Woodwinds/Oboe/Stacc/*.wav', 12, {**SHORT, 'lay': (1, 3)})],
    'clarinet': [('sus', V + 'Woodwinds/Clarinet/susLong/*.wav', 12, SUS), ('stac', V + 'Woodwinds/Clarinet/stac/*.wav', 12, {**SHORT, 'lay': (1, 3)})],
    'bassoon': [('sus', V + 'Woodwinds/Bassoon/vib/*.wav', 12, SUS), ('nv', V + 'Woodwinds/Bassoon/sus/*.wav', 12, SUS), ('stac', V + 'Woodwinds/Bassoon/stac/*.wav', 12, SHORT)],
    'piccolo': [('sus', V + 'Woodwinds/Piccolo/Sus/*.wav', 12, SUS), ('stac', V + 'Woodwinds/Piccolo/Stac/*.wav', 12, SHORT)],
    'sax': [('sus', L + '**/Tenor Saxophone/Vibrato/*.wav', 12, SUS), ('nv', L + '**/Tenor Saxophone/Non-Vibrato/*.wav', 12, SUS), ('stac', L + '**/Tenor Saxophone/Staccato/*.wav', 12, SHORT)],
    'horn': [('sus', V + 'Brass/F Horn/sus/*.wav', 12, SUS), ('stac', V + 'Brass/F Horn/stac/*.wav', 12, SHORT), ('sord', V + 'Brass/F Horn/mute/*.wav', 12, {**SUS, 'lay': (1, 2)})],
    'trumpet': [('sus', V + 'Brass/Trumpet/susvib/*.wav', 12, SUS), ('nv', V + 'Brass/Trumpet/sus/*.wav', 12, SUS), ('stac', V + 'Brass/Trumpet/stac/*.wav', 12, SHORT)],
    'trombone': [('sus', V + 'Brass/Tenor Trombone/sus/*.wav', 12, SUS), ('stac', V + 'Brass/Tenor Trombone/stac/*.wav', 12, {**SHORT, 'lay': (1, 2, 4)})],
    'tuba': [('sus', V + 'Brass/Tuba/sus/*.wav', 12, SUS), ('stac', V + 'Brass/Tuba/stac/*.wav', 12, SHORT)],
    'organ': [('sus', L + '**/Pipe Organ/Quiet/*.wav', 12, {**SUS, 'st': True, 'keep': .6, 'v': 0.2}), ('sus', L + '**/Pipe Organ/Loud/*.wav', 12, {**SUS, 'st': True, 'keep': .6, 'v': 0.8})],
    'harp': [('sus', L + '**/Concert Harp/*.wav', 0, dict(len=4.5, keep=.2))],
    'piano': [('sus', 'SalamanderGrandPiano/Samples/[AD]*v*.flac', 0, dict(len=7, st=True, keep=True, lay=(3, 7, 11, 15)))],
    'guitar': [('sus', 'spanish-classical-guitar/samples/*.flac', 0, dict(len=4, keep=.5, step=2))],
    'bass': [('sus', 'karoryfer.black-and-blue-basses/Samples/babyblue/reg/*_rr[12].wav', -12, dict(len=3.5, keep=.5, step=3))],
    'glockenspiel': [('sus', L + '**/Struck Idiophones/Glockenspiel/*.wav', 12, dict(len=3.5, keep=.5, hz=44100))],
    'xylophone': [('sus', L + '**/Xylophone/Medium Mallets/*.wav', 12, dict(len=0.9, keep=.4, hz=44100))],
    'timpani': [('sus', V + 'Percussion/Timpani/*Hit*.wav', None, dict(len=3.2, keep=.4)), ('trem', V + 'Percussion/Timpani/Rolls/*.wav', None, {**SUS, 'len': 4.2, 'keep': .4})],
}
VD = 'virtuosity_drums/Samples/mid/'
DRUMS = [  # MIDI-Taste, Muster, Schichten, Länge, Lautstärke, Versatz in Halbtönen
    (36, VD + 'kick/mid_kick_snon_vl%d_rr*.flac', (1, 2, 3, 4), 0.9, 1.0, 0), (38, VD + 'snare/mid_snare_center_vl%d.flac', (4, 12, 20, 30, 36), 0.8, 0.9, 0),
    (42, VD + 'hh/mid_hh_closed_vl%d_rr*.flac', (1, 2, 3, 4), 0.4, 0.5, 0), (46, VD + 'hh/mid_hh_open_vl%d_rr*.flac', (1, 2, 3, 4), 1.6, 0.55, 0),
    (44, VD + 'hh/mid_hh_pedal_vl%d_rr*.flac', (1, 2, 3), 0.5, 0.4, 0), (41, VD + 'ltom/mid_ltom_center_vl%d.flac', (3, 8, 13, 16), 1.6, 0.9, -5),
    (45, VD + 'ltom/mid_ltom_center_vl%d.flac', (3, 8, 13, 16), 1.4, 0.85, 0), (48, VD + 'htom/mid_htom_center_vl%d.flac', (3, 8, 13, 16), 1.2, 0.85, 0),
    (51, VD + 'ride/mid_ride_ride_vl%d_rr*.flac', (1, 2, 3), 3.0, 0.5, 0), (49, VD + 'crash/mid_crash_crash_vl%d_rr*.flac', (1, 2, 3), 4.0, 0.8, 0),
    (37, VD + 'snare/mid_snare_crossstick_vl%d.flac', (3, 7, 11), 0.5, 0.7, 0), (39, L + '**/Claps/Clap_rr*.wav', None, 0.6, 0.6, 0), (56, L + '**/Cowbells/Cowbell1_Normal_v%d_rr1_Mid.wav', (2, 3), 0.6, 0.55, 0),
]

def label(f, off):
    b = os.path.basename(f)
    b = re.sub(r'^babyblue_([a-g])(b?)(\d)', lambda q: '_' + q[1].upper() + q[2] + q[3], b)
    m = re.search(r'[_-]([A-G])([#b]?)(\d)(?=[_.v])', '_' + b)
    return None if m is None or off is None else PC[m[1]] + {'#': 1, 'b': -1}.get(m[2], 0) + 12 * (int(m[3]) + 1) + off

def layer(f):
    b = os.path.basename(f).lower()
    m = re.search(r'v(\d+)(?=[_.])|vl(\d+)(?=[_.])', b)
    if m: return int(m[1] or m[2])
    m = re.search(r'_(pp|mp|mf|ff|p|f)\d?(?=[_.])', b) or re.search(r'glock_(soft|medium|loud)', b)
    return {'pp': 1, 'p': 1, 'soft': 1, 'mp': 2, 'mf': 2, 'medium': 2, 'f': 3, 'loud': 3, 'ff': 4}[m[1]] if m else 1

def rr(f):
    m = re.search(r'rr(\d)', os.path.basename(f).lower()) or re.search(r'_v\d_(\d)\.', os.path.basename(f))
    return int(m[1]) if m else 1

def pitch(x, sr, near, span):
    n = 1 << 18
    X = np.abs(np.fft.rfft(x * np.hanning(len(x)), n)); X = np.log(X + X.max() * 1e-4); df = sr / n
    c = near + np.arange(-span, span + .001, .01); f0 = 440 * 2 ** ((c - 69) / 12); s = np.zeros(len(c))
    for k in range(1, 9):
        i = np.round(k * f0 / df).astype(int); ok = k * f0 < min(sr * .45, 9000)
        s += np.where(ok, X[np.minimum(i, len(X) - 1)], X.min())
        j = np.round((k - .5) * f0 / df).astype(int); s -= .7 * np.where(ok, X[np.minimum(j, len(X) - 1)], X.min())
    s = np.convolve(s, np.hanning(9) / np.hanning(9).sum(), 'same'); i = int(np.argmax(s))
    return c[i], (s[i] - np.median(s)) / 8

def centre(m, hz, near):  # Mitte des Vibratos: Tonhöhe in kurzen Fenstern verfolgen
    w = int(.1 * hz); l = [pitch(m[a:a + w], hz, near, .8)[0] for a in range(int(.25 * hz), min(len(m) - w, int(2.6 * hz)), int(.06 * hz))]
    if len(l) < 6: return near
    l = np.array(l); q = np.median(l); l = l[abs(l - q) < .6]
    return float((np.percentile(l, 12) + np.percentile(l, 88)) / 2 * .5 + l.mean() * .5)

HP = {}
def loud(x, sr):  # Lautheit: Bässe und Rauschen zählen weniger, lauteste 300 ms
    if sr not in HP: HP[sr] = butter(1, [250, 5000], 'band', fs=sr, output='sos')
    y = sosfilt(HP[sr], x) + .25 * x; w = int(.3 * sr); c = np.concatenate([[0], np.cumsum(y ** 2)])
    return float(np.sqrt(max((c[w:] - c[:-w]).max() / w, 1e-12))) if len(y) > w else float(np.sqrt((y ** 2).mean() + 1e-12))

def onset(m, sr):
    h = int(.004 * sr); e = np.sqrt((m[:len(m) // h * h].reshape(-1, h) ** 2).mean(1)); pk = np.percentile(e, 99)
    i = int(np.argmax(e > pk * .12))
    while i > 0 and e[i - 1] > pk * .02 and e[i - 1] < e[i] * 1.05: i -= 1
    return max(0, i * h - int(.003 * sr))

def bake(y, sr, want):  # Schleife einrechnen: das Ende geht unhörbar in den Anfang der Schleife über
    n = min(len(y), int(want * sr)); m = y.mean(1); x = int(.18 * sr)
    b = n - 1; best = (-2, None); w = m[b - x:b]; wn = np.sqrt((w ** 2).sum()) + 1e-9
    lo, hi = int(max(.75, want * .22) * sr), b - int(max(.9, want * .4) * sr)
    if hi - lo < x: return None
    seg = m[lo - x:hi]; c = np.correlate(seg, w, 'valid') if len(seg) < 4000 else np.fft.irfft(np.fft.rfft(seg, 1 << 19) * np.conj(np.fft.rfft(w, 1 << 19)), 1 << 19)[:len(seg) - x + 1]
    p = np.concatenate([[0], np.cumsum(seg ** 2)]); c = c / (np.sqrt(p[x:] - p[:-x]) * wn + 1e-9); i = int(np.argmax(c)); r = float(c[i]); a = lo + i
    # a: Schleifenanfang, m[a-x:a] ähnelt m[b-x:b]
    t = (np.arange(x) / x)[:, None]; k = max(0., min(1., r)); u, v = np.cos(t * np.pi / 2), np.sin(t * np.pi / 2)
    f = 1 / np.sqrt(u * u + v * v + 2 * k * u * v)  # gleiche Lautstärke, egal wie ähnlich sich beide Stellen sind
    z = y[:b].copy(); ga = np.sqrt((z[b - x:b] ** 2).mean() / ((z[a - x:a] ** 2).mean() + 1e-12)); 
    z[b - x:b] = (z[b - x:b] * u + z[a - x:a] * v) * f
    # Lautstärke der Schleife einebnen, sonst pumpt sie
    h = int(.05 * sr); cs = np.concatenate([[0], np.cumsum(z.mean(1) ** 2)]); j = np.arange(len(z)); p0, p1 = np.maximum(0, j - 3 * h), np.minimum(len(z), j + 3 * h); e = np.sqrt(np.maximum(cs[p1] - cs[p0], 0) / (p1 - p0)); ref = np.median(e[a:b]); g = np.clip(ref / (e + 1e-9), .5, 2) ** .8
    ramp = np.clip((np.arange(len(z)) - a * .55) / (a * .45), 0, 1); g = 1 + (g - 1) * ramp; g[b - x:b] = g[b - x:b] * (1 - t[:, 0]) + g[a - x:a] * t[:, 0]
    z = z * g[:, None]
    return np.concatenate([z, z[a:a + 1500]]), a, b, r

def mp3(y, sr, st):
    q = np.clip(y if st else y.mean(1, keepdims=True), -1, 1)
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', str(q.shape[1]), '-i', '-', '-c:a', 'libmp3lame', '-q:a', '4' if st else '3', '-joint_stereo', '1', '-write_xing', '1', '-id3v2_version', '0', '-f', 'mp3', '-'], input=q.astype('<f4').tobytes(), capture_output=True)
    if r.returncode: raise RuntimeError(r.stderr.decode())
    return r.stdout

def job(a):
    f, tech, off, o, inst = a
    hz, st, shift = o.get('hz', 32000), o.get('st', False), o.get('shift', 0)
    try: y, sr = sf.read(f, dtype='float64', always_2d=True)
    except Exception as e: return dict(err=f'{f}: {e}')
    if y.shape[1] == 1: y = np.repeat(y, 2, 1)
    y = y - y.mean(0)
    # Bei „shift“ wird die Aufnahme wie eine mit anderer Abtastrate gelesen, dann stimmen Tonhöhe und Korpus zusammen
    ratio = hz / sr / 2 ** (shift / 12); q = 1000; p = int(round(ratio * q)); g = gcd(p, q); true = p / q
    y = resample_poly(y, p // g, q // g, axis=0); drift = 12 * np.log2(ratio / true)
    m = y.mean(1); on = onset(m, hz); y = y[on:]; m = m[on:]
    lab = label(f, off)
    s0 = int(.25 * hz) if o.get('loop') else int(.03 * hz); x = m[s0:s0 + int((1.6 if o.get('loop') else .8) * hz)]
    if off is None:  # Pauke: stärkster Teilton im Tonumfang
        X = np.abs(np.fft.rfft(m[int(.05 * hz):int(1.8 * hz)] * np.hanning(len(m[int(.05 * hz):int(1.8 * hz)])), 1 << 18)); fr = np.arange(len(X)) * hz / (1 << 18); X = np.log(X + X.max() * 1e-4); c = np.arange(70, 215, .1)  # Teiltöne eines Paukenfells: 1 · 1,5 · 2 · 2,44
        sc = sum(w * np.max([np.interp(c * k * (1 + e), fr, X) for e in ([0] if k == 1 else np.arange(-.03, .031, .005))], 0) for k, w in ((1, 1.5), (1.5, 1), (1.98, .8), (2.44, .5))); midi = 69 + 12 * np.log2(c[int(np.argmax(sc))] / 440); conf = 1
    else:
        lab += shift; midi, conf = pitch(x, hz, lab, 1.3 if o.get('loop') and tech != 'trem' else .7)
        if o.get('loop') and tech != 'trem': midi = centre(m, hz, midi)
        if (o.get('loop') is None or tech == 'trem') and (conf < .6 or abs(midi - lab) > .35): midi = lab
    if not o.get('lo', 0) <= round(midi) <= o.get('hi', 127): return None
    want, lp, r = o['len'], None, 0
    if o.get('loop'):
        # nur bis dahin, wo der Ton noch steht
        h = int(.05 * hz); e = np.sqrt((m[:len(m) // h * h].reshape(-1, h) ** 2).mean(1)); ref = np.percentile(e[int(.2 * hz / h):], 70) if len(e) > 8 else e.max(); ok = np.nonzero(e > ref * .4)[0]; end = (ok[-1] - 2) * h / hz if len(ok) else 0
        best = None
        for w in (want, want * .88, want * .76, want * .64):
            z = bake(y, hz, min(w, end)) if end > 1.9 else None
            if z and (best is None or z[3] > best[3] + .03): best = z
        if best is None: return dict(err=f'{f}: zu kurz für eine Schleife ({end:.1f} s)')
        y, a, b, r = best; lp = [a, b]
    else:
        n = min(len(y), int(want * hz)); h = int(.01 * hz); mm = y[:n].mean(1); e = np.sqrt((mm[:n // h * h].reshape(-1, h) ** 2).mean(1)); ok = np.nonzero(e > e.max() * .0025)[0]; n = min(n, (ok[-1] + 2) * h); y = y[:n].copy(); k = min(n // 3, int(.12 * hz) if want < 2 else int(.5 * hz)); y[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))[:, None] ** 2
    y[:int(.002 * hz)] *= np.linspace(0, 1, int(.002 * hz))[:, None]
    ld = loud(y.mean(1), hz); pk = np.abs(y).max(); y = y * (.82 / pk)
    return dict(tech=tech, m=round(float(midi - drift), 3), dev=round(float(midi - (lab if lab is not None else midi)), 2), v=o.get('v', layer(f)), r=rr(f), n=len(y), c=2 if st else 1, ld=ld, pk=float(pk), lp=lp, corr=round(r, 2), mp3=mp3(y, hz, st), hz=hz, keep=float(o.get('keep', 0)), f=f[len(SRC):])

def pack(inst, rows, hz):
    tech, blob = {}, b''
    for t in dict.fromkeys(r['tech'] for r in rows):
        rs = [r for r in rows if r['tech'] == t]; vs = sorted({r['v'] for r in rs})
        med = {v: float(np.median([r['ld'] for r in rs if r['v'] == v])) for v in vs}
        for r in sorted(rs, key=lambda r: (r['m'], r['v'], r['r'])):
            v = r['v'] if isinstance(r['v'], float) else (vs.index(r['v']) + .5) / len(vs)
            g = .1 / (med[r['v']] ** r['keep'] * r['ld'] ** (1 - r['keep'])) * r['pk'] / .82
            e = dict(m=r['m'], v=round(v, 3), r=r['r'], n=r['n'], c=r['c'], g=round(g, 4), o=len(blob), b=len(r['mp3']))
            if r['lp']: e['lp'] = r['lp']
            tech.setdefault(t, []).append(e); blob += r['mp3']
    head = json.dumps(dict(inst=inst, sr=hz, tech=tech), separators=(',', ':')).encode()
    with open(os.path.join(OUT, inst + '.kna'), 'wb') as fh: fh.write(b'KNA1' + struct.pack('<I', len(head)) + head + blob)
    print(f"{inst:13s}{(len(head) + len(blob)) / 1e6:6.2f} MB  " + '  '.join(f"{t}: {len(l)} Aufn., {len({round(e['m']) for e in l})} Töne {min(e['m'] for e in l):.0f}–{max(e['m'] for e in l):.0f}, {len({e['v'] for e in l})} Stufen" for t, l in tech.items()), flush=True)

def drums(pool):
    todo = []
    for midi, pat, lay, ln, lv, sh in DRUMS:
        files = [(i, f) for i, v in enumerate(lay) for f in sorted(glob.glob(SRC + '/' + pat % v, recursive=True))[:3]] if lay else [(0, f) for f in sorted(glob.glob(SRC + '/' + pat, recursive=True))[:4]]
        todo += [(midi, i / max(1, len(lay or [0]) - 1) if lay else .5, k, f, ln, lv, sh) for k, (i, f) in enumerate(files)]
    rows = list(pool.map(drum, todo))
    rolls = list(pool.map(roll, [(i, f) for i, f in enumerate(sorted(glob.glob(SRC + '/' + VD + 'snare/mid_snare_roll_vl*.wav')))]))
    return rows + [r for r in rolls if r]

def both(f, sh, hz=44100):  # Nah- und Raummikrofone zusammen
    y, sr = sf.read(f, dtype='float64', always_2d=True); y = np.repeat(y, 2, 1) if y.shape[1] == 1 else y
    o = f.replace('/mid/', '/oh/').replace('mid_', 'oh_')
    if o != f and os.path.exists(o): z, _ = sf.read(o, dtype='float64', always_2d=True); z = np.repeat(z, 2, 1) if z.shape[1] == 1 else z; n = min(len(y), len(z)); y = y[:n] * .8 + z[:n]
    p = int(round(hz / sr / 2 ** (sh / 12) * 1000)); g = gcd(p, 1000)
    return y if p == 1000 else resample_poly(y, p // g, 1000 // g, axis=0)

def drum(a):
    midi, v, k, f, ln, lv, sh = a; hz = 44100; y = both(f, sh); on = onset(y.mean(1), hz); y = y[on:on + int(ln * hz)].copy(); n = min(len(y) // 2, int(ln * .4 * hz)); y[-n:] *= np.cos(np.linspace(0, np.pi / 2, n))[:, None] ** 2
    pk = np.abs(y).max()
    return dict(tech='sus', m=midi, v=round(.1 + .8 * v, 3), r=k, n=len(y), c=2, ld=.1 / lv, pk=.4, lp=None, mp3=mp3(y * .82 / pk, hz, True), keep=0)
def roll(a):
    i, f = a; hz = 44100; y = both(f, 0); m = y.mean(1); on = onset(m, hz); z = bake(y[on:], hz, 2.6)
    if not z: return None
    y, x, b, r = z; pk = np.abs(y).max()
    return dict(tech='trem', m=38, v=round(.1 + .2 * i, 3), r=1, n=len(y), c=2, ld=.1 / .7, pk=.4, lp=[x, b], mp3=mp3(y * .82 / pk, hz, True), keep=0)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); names = sys.argv[3:] or [*I, 'drums']
    with ProcessPoolExecutor(int(os.environ.get('KERNE', '4'))) as pool:
        for inst in names:
            if inst == 'drums':
                rows = drums(pool); tr = {}
                for r in rows: r['v'] = float(r['v'])
                pack('drums', rows, 44100); continue
            todo = []
            for tech, pat, off, o in I[inst]:
                fs = [f for f in sorted(glob.glob(SRC + '/' + pat, recursive=True)) if (not o.get('lay') or layer(f) in o['lay']) and rr(f) <= 2]
                if o.get('step'): ls = sorted({label(f, off) for f in fs}); keep = set(ls[::o['step']]) | {ls[-1]}; fs = [f for f in fs if label(f, off) in keep]
                if inst in ('viola', 'cello'): fs = [f for f in fs if rr(f) == 1]
                todo += [(f, tech, off, o, inst) for f in fs]
            res = [r for r in pool.map(job, todo, chunksize=2) if r]
            for r in res:
                if 'err' in r: print('  !', r['err'])
            rows = [r for r in res if 'err' not in r]
            bad = [(r['f'].split('/')[-1], r['dev']) for r in rows if abs(r['dev']) > .3]; low = [(r['f'].split('/')[-1], r['corr']) for r in rows if r['lp'] and r['corr'] < .5]
            if bad: print('  verstimmt:', bad[:8], len(bad))
            if low: print('  Schleife unähnlich:', len(low), 'von', sum(1 for r in rows if r['lp']), low[:4])
            pack(inst, rows, rows[0]['hz'])
