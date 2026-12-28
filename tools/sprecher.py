#!/usr/bin/env python3
"""Baut app/klang/sprecher.bin: gesprochene Laute, aus denen die klare Singstimme (app/js/klar.js) singt.

Quelle ist die deutsche Stimme „Thorsten“ (CC0, https://github.com/thorstenMueller/Thorsten-Voice) als Piper-Modell
de_DE-thorsten-medium. Sopran und Alt formt die App daraus, indem sie den Mundraum verkleinert. Jede Lautverbindung wird einmal gesprochen und als Ton
gespeichert, dazu jeder Vokal lang gehalten. Zu jeder Schwingung der Stimme gibt es eine Marke, damit die App Tonhöhe und
Länge ändern kann, ohne den Klang neu zu berechnen.

  pip install numpy scipy pyworld "setuptools<81" onnx onnxruntime   (dazu ffmpeg)
  python tools/sprecher.py <Ordner mit .onnx und .onnx.json> app/klang/sprecher.bin
Datei: 'KSP1', Länge Kopf, Länge Marken, Kopf (JSON), Marken (Uint16, Abstände in Viertel-Abtastwerten), Ton (MP3, 32 kHz)
"""
import glob, json, struct, subprocess, sys, warnings
from concurrent.futures import ProcessPoolExecutor
warnings.filterwarnings('ignore')
import numpy as np, onnx, onnxruntime as ort, pyworld as pw
from scipy.signal import butter, resample_poly, sosfiltfilt

VOWELS = ['iː', 'yː', 'uː', 'eː', 'øː', 'oː', 'aː', 'ɪ', 'ʏ', 'ʊ', 'ɛ', 'œ', 'ɔ', 'a', 'ə', 'ɐ']
CONS = ['p', 'b', 't', 'd', 'k', 'ɡ', 'f', 'v', 's', 'z', 'ʃ', 'ç', 'x', 'h', 'm', 'n', 'ŋ', 'l', 'r', 'j']
CODE = 'IYUEOoAiyueqcaxRpbtdkgfvszSCXhmnNlrj'
PH = dict(zip(CODE, VOWELS + CONS))
RATE, SLOW, PAD, MARK = 32000, 1.15, 480, 3200  # PAD: Rand um jede Verbindung, MARK: Knacks am Anfang
VLESS = set('ptkfsSCXh')

src = glob.glob(sys.argv[1] + '/**/*.onnx', recursive=True)[0]
cfg = json.load(open(src + '.json'))
ID, SR = cfg['phoneme_id_map'], cfg['audio']['sample_rate']
model = onnx.load(src)
ceil = [n for n in model.graph.node if n.op_type == 'Ceil'][0]  # hier legt das Modell die Dauer jedes Lauts fest
name = ceil.output[0]; ceil.output[0] = name + '_frei'
model.graph.node.append(onnx.helper.make_node('Max', [name + '_frei', 'mindestens'], [name]))
nodes = sorted(model.graph.node, key=lambda n: 0); i = next(k for k, n in enumerate(nodes) if n is ceil or n.output[0] == name + '_frei')
nodes.insert(i + 1, nodes.pop()); del model.graph.node[:]; model.graph.node.extend(nodes)
model.graph.input.append(onnx.helper.make_tensor_value_info('mindestens', onnx.TensorProto.FLOAT, [1, 1, None]))
model.graph.output.append(onnx.helper.make_tensor_value_info(name, onnx.TensorProto.FLOAT, None))
opt = ort.SessionOptions(); opt.intra_op_num_threads = 1
sess = ort.InferenceSession(model.SerializeToString(), opt)

def least(s, long):
    """Mindestdauer eines Lauts in Sekunden: gesungen wird deutlicher gesprochen als geredet."""
    c = s.replace('ˈ', '')
    if c not in PH.values(): return .12
    if long: return long
    if c in VOWELS: return (.2 if 'ː' in c else .15 if 'ˈ' in s else .12)
    return .1 if c in 'fszʃçx' else .085

def speak(seq, slow=SLOW, long=0):
    ids, at, w0 = list(ID['^']) + list(ID['_']), [], [0, 0]
    for s in seq:
        a = len(ids) - 1; new = [i for ch in s for i in list(ID[ch]) + list(ID['_'])]
        ids += new; w0 += [round(least(s, long and 'ˈ' in s and long) * SR / 256 / len(new) + .2)] * len(new); at.append((a, len(ids) - 1))
    ids += ID['$']; w0.append(0)
    y, w = sess.run(None, {'input': np.array([ids], np.int64), 'input_lengths': np.array([len(ids)], np.int64), 'scales': np.array([0.2, slow, 0.0], np.float32), 'mindestens': np.array([[w0]], np.float32)})
    t = np.concatenate([[0], np.cumsum(w.reshape(-1))]) * 256 / SR
    y = y.reshape(-1).astype(np.float64)
    if SR == 16000:  # Höhen über 8 kHz: gespiegelt aus 5 bis 8 kHz, damit Zischlaute nicht dumpf sind
        up = np.zeros(len(y) * 2); up[::2] = y * 2
        y = resample_poly(y, 2, 1) + 0.35 * sosfiltfilt(butter(6, [8200, 11500], 'band', fs=RATE, output='sos'), up)
    else: y = resample_poly(y, 640, 441)
    return y, [(t[a], t[b]) for a, b in at]

def carrier(a, b):
    """Kleines Kunstwort um die Verbindung a→b. Liefert Zeichen, Stelle von a und Stelle eines betonten Vokals."""
    V = set(CODE[:16])
    st = lambda x: None if x == '_' else ('ˈ' if x in V and x not in 'xR' else '') + PH[x]
    A, B = st(a), st(b)
    if a == '_': return ([B, 't', 'ə', '.'] if b in V else [B, 'ˈaː', 't', 'ə', '.']), -1
    if b == '_': return (['d', 'ə', 't', A, '.'] if a in V else ['d', 'ə', 't', 'ˈaː', A, '.']), 3 if a in V else 4
    pre, post = ['d', 'ə'], ['t', 'ə', '.']
    if a in V and b in V: return pre + ['t', A, PH[b]] + post, 3
    if a in V: return pre + ['t', A, B, 'ə', '.'], 3
    if b in V: return pre + [A, B] + post, 2
    return pre + ['ˈa', A, B, 'aː'] + post, 3

TURN = None  # Winkel der Grundschwingung, bei dem die meiste Kraft liegt; einmal je Stimme bestimmt
def phase(y):
    """Winkel der Grundschwingung zu jeder Zeit und die Stellen, an denen Stimme klingt."""
    f0, t = pw.dio(y, RATE, f0_floor=65, f0_ceil=420, frame_period=2.5); f0 = pw.stonemask(y, f0, t, RATE)
    e = np.sqrt(np.convolve(y ** 2, np.ones(320) / 320, 'same')); on = (f0 > 0) & (np.interp(t * RATE, np.arange(len(e)), e) > e.max() * .025)
    if on.sum() < 8: return None, []
    k = np.arange(len(y)); f = np.interp(k / RATE, t[on], f0[on]); phi = 2 * np.pi * np.cumsum(f) / RATE
    w = np.hanning(int(2.5 * RATE / np.median(f0[on]))); c = np.convolve(y * np.exp(-1j * phi), w / w.sum(), 'same')
    runs = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(int), [0]]))).reshape(-1, 2)
    return phi + np.unwrap(np.angle(c)), [(int(t[i] * RATE), min(len(y) - 1, int(t[j - 1] * RATE))) for i, j in runs if (j - i) * .0025 >= .02]

def marks(y):
    """Eine Marke je Schwingung, immer beim selben Winkel. So passen alle Aufnahmen genau aufeinander."""
    global TURN
    if TURN is None:
        TURN, z = 0, 0
        for v in 'Aaec':
            q, at = speak(['d', 'ə', 't', 'ˈ' + PH[v], 't', 'ə', '.'], long=.4); th, _ = phase(q); hp = np.abs(sosfiltfilt(butter(3, 900, 'high', fs=RATE, output='sos'), q)); a, b = (int(x * RATE) for x in at[3])
            z += np.sum(hp[a:b] ** 2 * np.exp(1j * th[a:b]))
        TURN = float(np.angle(z))
    th, runs = phase(y); out = []
    for a, b in runs:
        n = (th[a:b] - TURN) / (2 * np.pi); m = np.arange(np.ceil(n[0]), np.floor(n[-1]) + 1)
        if len(m): out += list(a + np.interp(m, np.maximum.accumulate(n), np.arange(b - a)))
    return np.array(sorted(out))

def rms(y, a, b): return np.sqrt(np.mean(y[int(a * RATE):int(b * RATE)] ** 2) + 1e-12)

def cut_out(y, mk, t0, t1):
    a, b = int(t0 * RATE) - PAD, int(t1 * RATE) + PAD
    pad = max(0, -a); y = np.concatenate([np.zeros(pad), y, np.zeros(max(0, b - len(y)) + PAD)]); a += pad; b += pad
    m = mk + pad; m = m[(m > a + 40) & (m < b - 40)] - a
    return y[a:b], np.round(m * 4).astype(int)  # Viertel-Abtastwerte

def hold(v):
    """Langer Vokal: das gleichmäßigste Stück aus mehreren Versuchen."""
    best = None
    for pre, post in (('t', 't'), ('d', 'n'), ('b', 'l'), ('h', 't')):
        for long in (.35, .5, .7):
            y, at = speak(['d', 'ə', pre, 'ˈ' + PH[v], post, 'ə', '.'], long=long)
            p, q = at[3]; mk = marks(y); size = .24
            for t0 in np.arange(p + .06, q - .05 - size, .02):
                m = mk[(mk > t0 * RATE) & (mk < (t0 + size) * RATE)]; gap = np.diff(m)
                if len(m) < 12 or gap.max() > 1.3 * np.median(gap): continue
                e = np.array([rms(y, t0 + k * .02, t0 + k * .02 + .03) for k in range(11)]); sp = np.array([np.abs(np.fft.rfft(y[k - 512:k + 512] * np.hanning(1024)))[2:160] for k in m.astype(int)])
                sp = np.log(np.stack([np.convolve(x, np.ones(9) / 9, 'same') for x in sp]) + 1e-4)
                cost = np.std(20 * np.log10(e)) + 6 * sp.std(0).mean() - 20 * np.log10(e.mean()) * .15
                if best is None or cost < best[0]: best = (cost, y, mk, t0, t0 + size)
    if best is None: raise SystemExit('Kein gleichmäßiger Vokal für ' + v)
    d, m = cut_out(*best[1:]); g = .1 / np.sqrt(np.mean(d ** 2))
    return dict(k=v, d=d * g, m=m, n=len(d), c=0)

def middle(y, c, span):
    """Nahtstelle in einem Laut. Bei p, t, k, b, d, g: die stille Stelle vor dem Plopp, sonst ploppt es doppelt."""
    p, q = span
    if c not in 'pbtdkg': return (p + q) / 2
    ts = np.arange(p + .005, p + .7 * (q - p), .0025)
    return float(ts[int(np.argmin([rms(y, t - .006, t + .006) for t in ts]))])

def unit(pair):
    a, b = pair
    seq, i = carrier(a, b)
    y, at = speak(seq)
    y = np.concatenate([np.zeros(4800), y, np.zeros(4800)]); at = [(p + .15, q + .15) for p, q in at]
    if a == '_': cut = at[0][0]; t0, t1 = cut - .03, middle(y, b, at[0])
    elif b == '_': cut = at[i][1]; t0, t1 = middle(y, a, at[i]), cut + .06
    else: cut = at[i][1]; t0, t1 = middle(y, a, at[i]), middle(y, b, at[i + 1])
    mk = marks(y)
    if b in CODE[:16] and a != '_':
        t1 = at[i + 1][0] + .7 * (at[i + 1][1] - at[i + 1][0])
        if a in VLESS:  # der Vokal beginnt, wo die Stimme einsetzt
            z = mk[(mk > (cut - .03) * RATE) & (mk < t1 * RATE)]
            if len(z): cut = min(max(cut, z[0] / RATE), t1 - .02)
    if a in CODE[:16]: t0 = max(t0, cut - .1)
    if b in CODE[:16]: t1 = min(t1, cut + .11)
    v = next(k for k, s in enumerate(seq) if 'ˈ' in s) if any('ˈ' in s for s in seq) else next(k for k, s in enumerate(seq) if s in VOWELS)
    p, q = at[v]; g = .1 / rms(y, p + .25 * (q - p), p + .75 * (q - p))
    d, m = cut_out(y, mk, t0, t1)
    g = min(g, .8 / np.abs(d).max())
    return dict(k=a + b, d=d * g, m=m, n=len(d), c=int((cut - t0) * RATE))

pairs = [(a, b) for a in '_' + CODE for b in CODE + '_' if a + b != '__' and a != b]
if __name__ == '__main__':
    marks(speak(['ˈaː', '.'])[0])  # Winkel festlegen, bevor sich die Arbeit aufteilt
    with ProcessPoolExecutor(int(sys.argv[3]) if len(sys.argv) > 3 else 4) as ex: items = list(ex.map(hold, CODE[:16] + 'm')) + list(ex.map(unit, pairs, chunksize=8))
    head, ms, tone, at = [], [], [np.zeros(MARK), np.array([.9, -.9]), np.zeros(MARK)], 2 * MARK + 2
    for x in items:
        w = np.minimum(1, np.minimum(np.arange(x['n']), np.arange(x['n'])[::-1]) / 64)
        head.append([x['k'], at, x['n'], x['c'], len(x['m'])]); ms.append(np.diff(np.concatenate([[0], x['m']]))); tone.append(x['d'] * w); at += x['n']
    pcm = np.concatenate(tone + [np.zeros(MARK)]); peak = np.abs(pcm[2 * MARK + 2:]).max(); pcm[2 * MARK + 2:] *= .9 / peak
    raw = (np.clip(pcm, -1, 1) * 32767).astype('<i2').tobytes()
    mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', '-id3v2_version', '0', '-f', 'mp3', '-'], input=raw, capture_output=True, check=True).stdout
    h = json.dumps(dict(rate=RATE, mark=MARK, pad=PAD, gain=round(peak / .9, 4), units=head), separators=(',', ':'), ensure_ascii=False).encode()
    h += b' ' * (-len(h) % 4); t = np.concatenate(ms).astype('<u2').tobytes(); t += b'\0' * (-len(t) % 4)
    open(sys.argv[2], 'wb').write(b'KSP1' + struct.pack('<II', len(h), len(t)) + h + t + mp3)
    print(len(pairs), 'Verbindungen', round(at / RATE), 's', (12 + len(h) + len(t) + len(mp3)) // 1024, 'KB, Spitze', round(peak, 2))
