// MP3 schreiben: MPEG-1 Layer III, Stereo, feste Datenrate. Ohne fremde Pakete, läuft im Hintergrund (mp3werk.js).
import { HUFF, QUAD, WINDOW } from './mp3tab.js';

const BANDS = { // Grenzen der Frequenzbänder je Abtastrate
  44100: [0, 4, 8, 12, 16, 20, 24, 30, 36, 44, 52, 62, 74, 90, 110, 134, 162, 196, 238, 288, 342, 418, 576],
  48000: [0, 4, 8, 12, 16, 20, 24, 30, 36, 42, 50, 60, 72, 88, 106, 128, 156, 190, 230, 276, 330, 384, 576],
};
const RATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const PROTO = Float64Array.from({ length: 512 }, (_, i) => WINDOW[i <= 256 ? i : 512 - i] / 65536 / 32);
const COS = Array.from({ length: 32 }, (_, k) => Float64Array.from({ length: 64 }, (_, i) => Math.cos(((2 * k + 1) * (i - 16) * Math.PI) / 64)));
const SINE = Float64Array.from({ length: 36 }, (_, i) => Math.sin((Math.PI / 36) * (i + 0.5)));
const MDCT = Array.from({ length: 18 }, (_, i) => Float64Array.from({ length: 36 }, (_, k) => (SINE[k] * Math.cos((Math.PI / 72) * (2 * k + 19) * (2 * i + 1))) / 9));
const ALIAS = [-0.6, -0.535, -0.33, -0.185, -0.095, -0.041, -0.0142, -0.0037].map((c) => [1 / Math.sqrt(1 + c * c), c / Math.sqrt(1 + c * c)]);

// Welche Tafel braucht für einen Bereich die wenigsten Bits?
const SMALL = [[], [1], [2, 3], [5, 6], [7, 8, 9], [7, 8, 9], [10, 11, 12], [10, 11, 12]];
const LIN = [1, 2, 3, 4, 6, 8, 10, 13, 4, 5, 6, 7, 8, 9, 11, 13];
function best(q, a, b) {
  let top = 0;
  for (let i = a; i < b; i++) if (q[i] > top) top = q[i];
  if (!top) return [0, 0];
  if (top < 16) {
    let r = null;
    for (const t of SMALL[top] || [13, 15]) { const [n, , L] = HUFF[t]; let s = 0; for (let i = a; i < b; i += 2) s += L[q[i] * n + q[i + 1]] + (q[i] ? 1 : 0) + (q[i + 1] ? 1 : 0); if (!r || s < r[1]) r = [t, s]; }
    return r;
  }
  let r = null;
  for (const f of [0, 8]) {
    let k = f;
    while (k < f + 8 && top - 15 >= 1 << LIN[k]) k++;
    if (k === f + 8) continue;
    const L = HUFF[f ? 24 : 16][2], lin = LIN[k];
    let s = 0;
    for (let i = a; i < b; i += 2) { const x = Math.min(15, q[i]), y = Math.min(15, q[i + 1]); s += L[x * 16 + y] + (x ? 1 : 0) + (y ? 1 : 0) + (x === 15 ? lin : 0) + (y === 15 ? lin : 0); }
    if (!r || s < r[1]) r = [16 + k, s];
  }
  return r;
}

class Bits {
  constructor() { this.b = new Uint8Array(1 << 16); this.n = 0; }
  put(v, len) {
    if ((this.n >> 3) + 8 > this.b.length) { const x = new Uint8Array(this.b.length * 2); x.set(this.b); this.b = x; }
    for (let i = len - 1; i >= 0; i--) { if ((v >>> i) & 1) this.b[this.n >> 3] |= 128 >> (this.n & 7); this.n++; }
  }
}

export class Mp3 {
  constructor(rate = 44100, kbps = 256) {
    if (!BANDS[rate]) throw new Error('Diese Abtastrate geht nicht.');
    this.rate = rate; this.kbps = kbps; this.sfb = BANDS[rate]; this.out = new Bits(); this.rest = 0;
    this.hist = [0, 1].map(() => new Float64Array(512 + 1152)); this.sub = [0, 1].map(() => new Float64Array(32 * 54)); // 18 alte + 36 neue Werte je Teilband
    this.gain = [[180, 180], [180, 180]];
  }
  // 1152 Werte links und rechts zu einem Rahmen machen
  frame(L, R) {
    const spec = [[], []];
    [L, R].forEach((x, ch) => {
      const h = this.hist[ch], S = this.sub[ch], y = new Float64Array(64);
      h.copyWithin(0, 1152); h.set(x, 512);
      S.copyWithin(0, 32 * 36);
      for (let t = 0; t < 36; t++) { // Filterbank: 32 Teilbänder
        const end = 512 + t * 32 + 31;
        for (let i = 0; i < 64; i++) { let s = 0; for (let j = 0, sg = 1; j < 8; j++, sg = -sg) { const n = i + 64 * j; s += sg * PROTO[n] * h[end - n]; } y[i] = s; }
        const o = (18 + t) * 32;
        for (let k = 0; k < 32; k++) { let s = 0; const c = COS[k]; for (let i = 0; i < 64; i++) s += c[i] * y[i]; S[o + k] = k & 1 && t & 1 ? -s : s; }
      }
      for (let g = 0; g < 2; g++) { // MDCT und Ausgleich zwischen den Teilbändern
        const X = new Float64Array(576), z = new Float64Array(36);
        for (let k = 0; k < 32; k++) {
          for (let i = 0; i < 36; i++) z[i] = S[(g * 18 + i) * 32 + k];
          for (let i = 0; i < 18; i++) { let s = 0; const c = MDCT[i]; for (let j = 0; j < 36; j++) s += c[j] * z[j]; X[k * 18 + i] = s; }
        }
        for (let k = 1; k < 32; k++) for (let i = 0; i < 8; i++) { const [cs, ca] = ALIAS[i], u = X[k * 18 - 1 - i], d = X[k * 18 + i]; X[k * 18 - 1 - i] = u * cs + d * ca; X[k * 18 + i] = d * cs - u * ca; }
        spec[g][ch] = X;
      }
    });
    // Mitte und Seite getrennt speichern, wenn sich links und rechts ähneln
    let mid = 0, side = 0;
    for (const [l, r] of spec) for (let i = 0; i < 576; i++) { mid += (l[i] + r[i]) ** 2; side += (l[i] - r[i]) ** 2; }
    const ms = side < mid * 0.35;
    if (ms) for (const g of spec) for (let i = 0; i < 576; i++) { const l = g[0][i], r = g[1][i]; g[0][i] = (l + r) * Math.SQRT1_2; g[1][i] = (l - r) * Math.SQRT1_2; }
    // Rahmenlänge
    const exact = (144 * this.kbps * 1000) / this.rate;
    this.rest += exact - Math.floor(exact);
    const pad = this.rest >= 1 ? 1 : 0;
    this.rest -= pad;
    const size = Math.floor(exact) + pad, start = this.out.n;
    let left = (size - 36) * 8;
    const parts = [];
    for (let g = 0; g < 2; g++) for (let ch = 0; ch < 2; ch++) {
      const k = 4 - g * 2 - ch, e = spec[g].map((x) => { let s = 0; for (const v of x) s += v * v; return Math.log2(1 + s * 1e7) + 0.5; }), share = ch ? 1 : Math.min(0.72, Math.max(0.45, e[0] / (e[0] + e[1])));
      const q = this.quant(spec[g][ch], Math.min(4095, Math.floor(ch ? left / (k > 1 ? 2 : 1) * (g ? 1 : 1) : (left * share) / (g ? 1 : 2))), g, ch);
      left -= q.bits; parts.push(q);
    }
    const o = this.out;
    o.put(0xfffb, 16); o.put(RATES.indexOf(this.kbps), 4); o.put(this.rate === 48000 ? 1 : 0, 2); o.put(pad, 1); o.put(0, 1); o.put(1, 2); o.put(ms ? 2 : 0, 2); o.put(4, 4);
    o.put(0, 9); o.put(0, 3); o.put(0, 8);
    for (const p of parts) { o.put(p.bits, 12); o.put(p.big >> 1, 9); o.put(p.gain, 8); o.put(0, 4); o.put(0, 1); for (const t of p.tab) o.put(t, 5); o.put(p.r0, 4); o.put(p.r1, 3); o.put(0, 1); o.put(0, 1); o.put(p.quad, 1); }
    for (const p of parts) this.write(p);
    while (o.n < start + size * 8) o.put(0, Math.min(24, start + size * 8 - o.n));
  }
  // Größte Genauigkeit suchen, die in die Bits passt
  quant(X, budget, g, ch) {
    let peak = 0;
    const p = new Float64Array(576), cut = Math.floor((19500 / (this.rate / 2)) * 576);
    for (let i = 0; i < cut; i++) { const v = Math.abs(X[i]); p[i] = Math.sqrt(v * Math.sqrt(v)); if (p[i] > peak) peak = p[i]; }
    if (peak < 1e-7) return { q: new Int32Array(576), X, bits: 0, big: 0, gain: 210, tab: [0, 0, 0], r0: 0, r1: 0, quad: 0, end: 0 };
    let lo = Math.max(0, Math.ceil(210 + (16 / 3) * Math.log2(peak / 8190))), hi = 255, r = null;
    const old = this.gain[g][ch], near = (gain) => { const c = this.count(p, X, gain); if (c.bits <= budget) { hi = gain; r = c; } else lo = gain + 1; };
    for (const x of [old, old - 4, old + 4]) if (x >= lo && x < hi) near(x);
    while (lo < hi) near((lo + hi) >> 1);
    if (!r || r.gain !== hi) r = this.count(p, X, hi);
    this.gain[g][ch] = r.gain;
    return r;
  }
  count(p, X, gain) {
    const q = new Int32Array(576), k = 2 ** ((-3 / 16) * (gain - 210));
    let end = 576;
    for (let i = 0; i < 576; i++) q[i] = p[i] * k + 0.4054;
    while (end > 1 && !q[end - 1] && !q[end - 2]) end -= 2;
    let big = end;
    while (big > 3 && q[big - 1] < 2 && q[big - 2] < 2 && q[big - 3] < 2 && q[big - 4] < 2) big -= 4;
    let a = 0, b = 0;
    for (let i = big; i < end; i += 4) { const v = q[i] * 8 + q[i + 1] * 4 + q[i + 2] * 2 + q[i + 3], s = q[i] + q[i + 1] + q[i + 2] + q[i + 3]; a += QUAD[0][1][v] + s; b += QUAD[1][1][v] + s; }
    // Drei Bereiche mit eigener Tafel
    const F = this.sfb;
    let n = 0, r0 = 0, r1 = 0, tab, bits;
    while (n < 22 && F[n] < big) n++;
    if (n < 3) { tab = [best(q, 0, big), [0, 0], [0, 0]]; r0 = Math.max(0, n - 1); r1 = 0; } else {
      const x = Math.min(16, Math.max(1, Math.round(n * 0.38))), y = Math.min(x + 8, Math.max(x + 1, Math.round(n * 0.74)));
      r0 = x - 1; r1 = y - x - 1; tab = [best(q, 0, Math.min(big, F[x])), best(q, Math.min(big, F[x]), Math.min(big, F[y])), best(q, Math.min(big, F[y]), big)];
    }
    bits = tab[0][1] + tab[1][1] + tab[2][1] + Math.min(a, b);
    return { q, X, bits, big, gain, tab: tab.map((t) => t[0]), r0, r1, quad: b < a ? 1 : 0, end };
  }
  write({ q, X, big, tab, r0, r1, quad, end }) {
    const o = this.out, F = this.sfb, e1 = Math.min(big, F[r0 + 1]), e2 = Math.min(big, F[r0 + r1 + 2]);
    for (let i = 0; i < big; i += 2) {
      const t = tab[i < e1 ? 0 : i < e2 ? 1 : 2];
      if (!t) continue;
      const [n, C, L] = HUFF[t < 16 ? t : t < 24 ? 16 : 24], lin = t < 16 ? 0 : LIN[t - 16], x = lin ? Math.min(15, q[i]) : q[i], y = lin ? Math.min(15, q[i + 1]) : q[i + 1];
      o.put(C[x * n + y], L[x * n + y]);
      if (lin && x === 15) o.put(q[i] - 15, lin);
      if (x) o.put(X[i] < 0 ? 1 : 0, 1);
      if (lin && y === 15) o.put(q[i + 1] - 15, lin);
      if (y) o.put(X[i + 1] < 0 ? 1 : 0, 1);
    }
    for (let i = big; i < end; i += 4) {
      const v = q[i] * 8 + q[i + 1] * 4 + q[i + 2] * 2 + q[i + 3];
      o.put(QUAD[quad][0][v], QUAD[quad][1][v]);
      for (let j = 0; j < 4; j++) if (q[i + j]) o.put(X[i + j] < 0 ? 1 : 0, 1);
    }
  }
  bytes() { return this.out.b.slice(0, this.out.n >> 3); }
}
// Titel und Komponist (ID3v2.3), damit sie im Abspielgerät stehen
export function tag(fields) {
  const body = [];
  for (const [id, s] of Object.entries(fields)) { if (!s) continue; const t = [1, 255, 254]; for (const c of s) for (let i = 0; i < c.length; i++) t.push(c.charCodeAt(i) & 255, c.charCodeAt(i) >> 8); body.push(...[...id].map((c) => c.charCodeAt(0)), 0, 0, t.length >> 8, t.length & 255, 0, 0, ...t); }
  const n = body.length;
  return new Uint8Array([73, 68, 51, 3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127, ...body]);
}
export function encode(L, R, rate, kbps, progress = () => {}) {
  const m = new Mp3(rate, kbps), n = Math.ceil((L.length + 1105) / 1152), a = new Float64Array(1152), b = new Float64Array(1152);
  for (let i = 0; i < n; i++) { a.fill(0); b.fill(0); a.set(L.subarray(i * 1152, i * 1152 + 1152)); b.set(R.subarray(i * 1152, i * 1152 + 1152)); m.frame(a, b); if (!(i % 100)) progress(i / n); }
  return m.bytes();
}
