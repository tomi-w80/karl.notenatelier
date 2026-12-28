#!/usr/bin/env python3
"""Baut app/klang/stimme.bin: die Laute, aus denen der Chor den Liedtext singt.

Quelle ist die deutsche Stimme „Thorsten“ (CC0, https://github.com/thorstenMueller/Thorsten-Voice) als Piper-Modell.
Das Modell spricht jede Lautverbindung einmal, der WORLD-Vocoder zerlegt sie in Klangfarbe und Rauschanteil (ohne Tonhöhe).
Die Tonhöhe kommt erst in der App dazu (app/js/voice.js).

  pip install numpy pyworld "setuptools<81" onnx onnxruntime
  python tools/stimme.py <Ordner mit de_DE-thorsten-medium.onnx und .onnx.json> app/klang/stimme.bin
"""
import glob, json, sys, warnings
from concurrent.futures import ThreadPoolExecutor
warnings.filterwarnings('ignore')
import numpy as np, onnx, onnxruntime as ort, pyworld as pw

VOWELS = ['iː', 'yː', 'uː', 'eː', 'øː', 'oː', 'aː', 'ɪ', 'ʏ', 'ʊ', 'ɛ', 'œ', 'ɔ', 'a', 'ə', 'ɐ']
CONS = ['p', 'b', 't', 'd', 'k', 'ɡ', 'f', 'v', 's', 'z', 'ʃ', 'ç', 'x', 'h', 'm', 'n', 'ŋ', 'l', 'r', 'j']
CODE = 'IYUEOoAiyueqcaxRpbtdkgfvszSCXhmnNlrj'  # ein Zeichen je Laut, gleiche Reihenfolge; '_' ist Stille
PH = dict(zip(CODE, VOWELS + CONS))
SLOW = 1.35
BANDS, STEP = 44, 10  # Klangfarbe in 44 Bändern, alle 10 ms
VLESS = set('ptkfsSCXh')
SURE = set(VOWELS + ['v', 'z', 'm', 'n', 'ŋ', 'l', 'r', 'j'])

src = glob.glob(sys.argv[1] + '/*.onnx')[0]
cfg = json.load(open(src + '.json'))
ID, SR = cfg['phoneme_id_map'], cfg['audio']['sample_rate']
model = onnx.load(src)
model.graph.output.append(onnx.helper.make_tensor_value_info('/Ceil_output_0', onnx.TensorProto.FLOAT, None))  # Dauer je Laut
opt = ort.SessionOptions(); opt.intra_op_num_threads = 1
sess = ort.InferenceSession(model.SerializeToString(), opt)

def speak(seq, slow=SLOW):
    """seq: Liste aus Lautschrift-Zeichen. Liefert Ton und den Zeitraum jedes Zeichens in Sekunden."""
    ids, at = list(ID['^']) + list(ID['_']), []
    for s in seq:
        a = len(ids) - 1  # die Lücke davor gehört schon zum Laut, das zeigt das Spektrum
        for ch in s: ids += list(ID[ch]) + list(ID['_'])
        at.append((a, len(ids) - 1))
    ids += ID['$']
    y, w = sess.run(None, {'input': np.array([ids], np.int64), 'input_lengths': np.array([len(ids)], np.int64), 'scales': np.array([0.25, slow, 0.0], np.float32)})
    t = np.concatenate([[0], np.cumsum(w.reshape(-1))]) * 256 / SR
    return y.reshape(-1).astype(np.float64), [(t[a], t[b]) for a, b in at]

def carrier(a, b):
    """Kleines Kunstwort um die Verbindung a→b. Liefert Zeichen und Stelle von a."""
    V = set(CODE[:16])
    st = lambda x: None if x == '_' else ('ˈ' if x in V and x not in 'xR' else '') + PH[x]  # betont, damit der Vokal klar klingt
    A, B = st(a), st(b)
    if a == '_': return ([B, 't', 'ə', '.'] if b in V else [B, 'ˈaː', 't', 'ə', '.']), -1
    if b == '_': return (['d', 'ə', 't', A, '.'] if a in V else ['d', 'ə', 't', 'ˈaː', A, '.']), 3 if a in V else 4
    pre, post = ['d', 'ə'], ['t', 'ə', '.']
    if a in V and b in V: return pre + ['t', A, PH[b]] + post, 3
    if a in V: return pre + ['t', A, B, 'ə', '.'], 3
    if b in V: return pre + [A, B] + post, 2
    return pre + ['ˈa', A, B, 'aː'] + post, 3

mel = lambda f: 1127 * np.log(1 + f / 700)
EDGE = 700 * (np.exp(np.linspace(mel(60), mel(SR / 2), BANDS + 2) / 1127) - 1)

def analyse(y, sure):
    """sure: Zeiträume, in denen sicher Stimme klingt (Vokale, m, n, l …). Dort Lücken der Tonhöhenmessung füllen."""
    f0, t = pw.dio(y, SR, f0_floor=60, f0_ceil=300, frame_period=STEP / 2)
    ok = f0 > 0
    if ok.any():
        full = np.interp(t, t[ok], f0[ok])
        for p, q in sure: k = (t > p + .008) & (t < q - .008); f0[k] = full[k]
    sp, ap = pw.cheaptrick(y, f0, t, SR), pw.d4c(y, f0, t, SR)
    fr = np.linspace(0, SR / 2, sp.shape[1])
    lg = 10 * np.log10(sp + 1e-12)
    env = np.stack([np.interp(EDGE[1:-1], fr, x) for x in np.stack([np.convolve(x, [.25, .5, .25], 'same') for x in lg])])
    apb = np.stack([ap[:, (fr >= lo) & (fr < hi)].mean(1) for lo, hi in ((0, 1500), (1500, 3500), (3500, 6000), (6000, 11025))], 1)
    apb[f0 < 1] = 1
    return env, apb

def unit(pair):
    a, b = pair
    seq, i = carrier(a, b)
    y, at = speak(seq)
    y = np.concatenate([np.zeros(2205), y, np.zeros(2205)]); at = [(p + .1, q + .1) for p, q in at]
    env, ap = analyse(y, [w for x, w in zip(seq, at) if x.strip('') in SURE])
    if a == '_': cut = at[0][0]; t0, t1 = cut - .03, sum(at[0]) / 2
    elif b == '_': cut = at[i][1]; t0, t1 = sum(at[i]) / 2, cut + .06
    else: cut = at[i][1]; t0, t1 = sum(at[i]) / 2, sum(at[i + 1]) / 2
    if b in CODE[:16] and a != '_':
        t1 = at[i + 1][0] + .7 * (at[i + 1][1] - at[i + 1][0])
        if a in VLESS:  # der Vokal beginnt, wo die Stimme einsetzt
            low = 10 ** (env[:, 2:14] / 10); e = low.sum(1); k0, k1 = (int(x * 1000 / (STEP / 2)) for x in (t0, t1))
            on = k0 + int(np.argmax(e[k0:k1] > e[k0:k1].max() * .25)); cut = min(on * STEP / 2000, t1 - .02)
    n = max(3, min(40, round((t1 - t0) * 1000 / STEP)))
    k = np.clip(np.round(np.linspace(t0, t1, n) * 1000 / (STEP / 2)).astype(int), 0, len(env) - 1)
    return a + b, env[k], ap[k], int(np.clip(round((cut - t0) / (t1 - t0) * (n - 1)), 1, n - 1)), n

V, C = CODE[:16], CODE[16:]
pairs = [(a, b) for a in '_' + CODE for b in CODE + '_' if a + b != '__' and not (a == b)]
if __name__ == '__main__':
    with ThreadPoolExecutor(4) as ex: units = list(ex.map(unit, pairs))
    out = bytearray()
    out += b'KST1' + bytes([BANDS, STEP]) + len(units).to_bytes(2, 'little')
    for name, env, ap, cut, n in units: out += name.encode('latin1') + bytes([n, cut])
    for name, env, ap, cut, n in units:
        q = np.clip(np.round((env + 100) * 2.2), 0, 255).astype(np.uint8)
        r = np.clip(np.round(np.sqrt(ap) * 255), 0, 255).astype(np.uint8)
        out += np.concatenate([q, r], 1).tobytes()
    open(sys.argv[2], 'wb').write(out)
    allv = np.concatenate([u[1] for u in units])
    print(len(units), 'Verbindungen', len(out) // 1024, 'KB', 'Pegel', allv.min(), allv.max())
