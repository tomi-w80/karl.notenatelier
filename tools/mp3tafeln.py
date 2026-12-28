# Erzeugt app/js/mp3tab.js (Fenster und Huffman-Tafeln der MP3-Norm) aus minimp3.h (CC0, github.com/lieff/minimp3).
# Aufruf:  python3 -I tools/mp3tafeln.py minimp3.h app/js/mp3tab.js
import re, sys, json
src = open(sys.argv[1]).read()
def arr(name):
    m = re.search(name + r'\[[^\]]*\]\s*=\s*\{([^}]*)\}', src)
    return [int(x, 0) for x in re.findall(r'-?(?:0x[0-9a-fA-F]+|\d+)', m[1])]
win, tabs, tab32, tab33, index, lin = (arr(n) for n in ('g_win', r'\btabs', 'tab32', 'tab33', 'tabindex', 'g_linbits'))
# Fenster: g_win hält 15 Zeilen (j = 1…15) mit je 16 Beträgen, die Zeilen 0 und 16 stehen als Zahlen im Programm
D = [0] * 257
for r in range(15):
    for m in range(16): D[(16 * m if m % 2 == 0 else 16 * (m + 1)) + (r + 1) * (1 if m % 2 == 0 else -1)] = abs(win[r * 16 + m])
for i, v in enumerate([0, 29, 213, 459, 2037, 5153, 6574, 37489, 75038]): D[32 * i] = v
for i, v in enumerate([5, 104, 146, 1567, 45, 9727, 9975, 64019]): D[32 * i + 16] = v
for v in (104, 1567, 9727, 64019, 9975, 45, 146): assert str(v) in src
# Vorzeichen: Der Verlauf ist glatt, von der Mitte aus fortgesetzt
for i in range(254, -1, -1):
    want = 2 * D[i + 1] - D[i + 2]; D[i] = min((D[i], -D[i]), key=lambda v: abs(v - want))
def codes(t):
    base, out = index[t], {}
    def walk(bits, n, w, off):
        for v in range(1 << w):
            leaf = tabs[base + v + off]; b, k = bits << w | v, n + w
            if leaf < 0: walk(b, k, leaf & 7, -(leaf >> 3))
            else:
                ln = leaf >> 8; ln0 = n + ln; code = b >> (w - ln); x, y = leaf & 15, (leaf >> 4) & 15
                out[(x, y)] = (code, ln0)
    walk(0, 0, 5, 0)
    return out
huff = {}
for t in list(range(1, 14)) + [15, 16, 24]:
    if t in (4, 14): continue
    c = codes(t); n = max(max(k) for k in c) + 1
    assert len(c) == n * n, (t, len(c), n)
    assert abs(sum(2.0 ** -l for _, l in c.values()) - 1) < 1e-9, t
    huff[t] = [n, [c[(x, y)][0] for x in range(n) for y in range(n)], [c[(x, y)][1] for x in range(n) for y in range(n)]]
def quads(tab):
    out = {}
    for v in range(1 << 10):
        leaf = tab[v >> 6]
        if not leaf & 8: leaf = tab[(leaf >> 3) + ((v & 63) >> (6 - (leaf & 3)))]
        ln = leaf & 7; q = leaf >> 4; out[q] = (v >> (10 - ln), ln)
    return [[out[q][0] for q in range(16)], [out[q][1] for q in range(16)]]
q = [quads(tab32), quads(tab33)]
js = '// Erzeugt von tools/mp3tafeln.py: Fenster und Huffman-Tafeln der MP3-Norm. Nicht von Hand ändern.\n'
js += 'export const WINDOW = ' + json.dumps(D, separators=(',', ':')) + ';\n'
js += '// Tafel: [Größe, Codes, Längen], Zeile x, Spalte y\nexport const HUFF = ' + json.dumps(huff, separators=(',', ':')).replace('"', '') + ';\n'
js += 'export const QUAD = ' + json.dumps(q, separators=(',', ':')) + ';\n'
open(sys.argv[2], 'w').write(js)
print(D[::16], len(js))
