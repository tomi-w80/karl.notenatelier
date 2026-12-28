// Die Singstimme: macht aus Lauten (laute.js) und Tonhöhen gesungene Töne.
// klang/stimme.bin enthält zu jeder Lautverbindung die Klangfarbe alle 10 ms, ohne Tonhöhe. Daraus entsteht für jeden
// Stimmbandschlag eine kurze Antwort des Mundraums; der Abstand der Schläge ergibt die Tonhöhe. Dahinter singt
// der Stimmklang eines echten Chors (klang/chorklang.bin), den dieselben Laute formen. Keine Oberfläche, läuft auch im Worker und in Node.
import { VOWELS } from './laute.js';

export const RATE = 22050;
const BREATHE = 0.3; // Atemholen vor einer Phrase
const MIX = { throats: 0.75, lead: 0.62, side: 0.6, sharp: 0.4, speed: 1.3 }; // gemessen: natürlich wie die Aufnahme, Text am deutlichsten
const LEVEL = 0.05; // Pegel der Vokale
const N = 512, HALF = N / 2, HOP = 0.01, VOICELESS = 'ptkfsSCXh_', isVowel = (p) => VOWELS.includes(p);
// warp: Größe des Mundraums (höher = kleiner), n: Sänger je Stimme, air: Hauch
const SINGERS = {
  soprano: { warp: 1.17, gain: 0.9 }, alto: { warp: 1.1, gain: 1 }, tenor: { warp: 1.0, gain: 1 }, basso: { warp: 0.94, gain: 1.15 },
};

// ---------- Schnelle Fouriertransformation ----------
function fourier(N) {
  const H = N / 2, C = new Float64Array(H), S = new Float64Array(H), R = new Uint16Array(N), bits = Math.log2(N);
  for (let i = 0; i < H; i++) { C[i] = Math.cos((2 * Math.PI * i) / N); S[i] = Math.sin((2 * Math.PI * i) / N); }
  for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); R[i] = r; }
  return (re, im) => {
    for (let i = 0; i < N; i++) { const j = R[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let a = 0; a < N; a += 4) { // die ersten beiden Stufen brauchen keine Winkel
      const b = a + 1, c = a + 2, d = a + 3, p = re[a] + re[b], q = im[a] + im[b], r = re[a] - re[b], s = im[a] - im[b], t = re[c] + re[d], u = im[c] + im[d], v = re[c] - re[d], w = im[c] - im[d];
      re[a] = p + t; im[a] = q + u; re[c] = p - t; im[c] = q - u; re[b] = r + w; im[b] = s - v; re[d] = r - w; im[d] = s + v;
    }
    for (let len = 8; len <= N; len <<= 1) {
      const h = len >> 1, st = N / len;
      for (let k = 0, q = 0; k < h; k++, q += st) {
        const c = C[q], s = S[q];
        for (let a = k; a < N; a += len) {
          const b = a + h, rb = re[b], ib = im[b], ra = re[a], ia = im[a], x = rb * c + ib * s, y = ib * c - rb * s;
          re[b] = ra - x; im[b] = ia - y; re[a] = ra + x; im[a] = ia + y;
        }
      }
    }
  };
}
const fft = fourier(N), M = 1024, fftM = fourier(M);

// ---------- Laut-Datenbank ----------
export class Voice {
  constructor(buf) {
    const b = new Uint8Array(buf);
    if (String.fromCharCode(...b.slice(0, 4)) !== 'KST1') throw new Error('Die Singstimme konnte nicht geladen werden.');
    this.bands = b[4]; this.data = b; this.width = b[4] + 4; this.units = new Map();
    const n = b[6] + b[7] * 256;
    let at = 8 + n * 4;
    for (let i = 0; i < n; i++) { const o = 8 + i * 4; this.units.set(String.fromCharCode(b[o], b[o + 1]), { at, n: b[o + 2], cut: b[o + 3] }); at += b[o + 2] * this.width; }
    const mel = (f) => 1127 * Math.log(1 + f / 700), lo = mel(60), hi = mel(RATE / 2);
    this.maps = new Map();
    this.place = (f) => Math.max(0, Math.min(this.bands - 1.001, ((mel(f) - lo) / (hi - lo)) * (this.bands + 1) - 1));
  }
  // Stelle jeder Frequenz in den gespeicherten Bändern, für eine Größe des Mundraums
  map(warp) {
    const key = Math.round(warp * 400);
    let m = this.maps.get(key);
    if (!m) this.maps.set(key, (m = Float32Array.from({ length: HALF + 1 }, (_, i) => this.place((i * RATE * 400) / (N * key)))));
    return m;
  }
  unit(a, b) { return this.units.get(a + b) || this.units.get('_' + b) || null; }
  // Klangfarbe (dB) und Rauschanteil an einer Stelle zwischen zwei gespeicherten Bildern
  frame(u, pos, out) {
    const p = Math.max(0, Math.min(u.n - 1, pos)), i = Math.min(u.n - 2, Math.floor(p)), t = p - i, a = u.at + i * this.width, b = a + this.width, d = this.data;
    for (let k = 0; k < this.bands; k++) out[k] = (d[a + k] * (1 - t) + d[b + k] * t) / 2.2 - 100;
    for (let k = this.bands; k < this.width; k++) { const x = (d[a + k] * (1 - t) + d[b + k] * t) / 255; out[k] = x * x; }
  }
}

// ---------- Stimmklang des echten Chors (tools/chorklang.py) ----------
// Zu jeder Tonhöhe eine Schleife in Stereo, deren Obertöne alle gleich stark sind: der Klang vieler Kehlen ohne Vokal
export class Throats {
  constructor(buf) {
    const v = new DataView(buf);
    if (v.getUint32(0) !== 0x4b434831) throw new Error('Der Chorklang konnte nicht geladen werden.');
    this.list = [];
    let at = 8 + v.getUint8(4) * 8;
    for (let i = 0; i < v.getUint8(4); i++) { const midi = v.getFloat32(8 + i * 8, true), n = v.getUint32(12 + i * 8, true); this.list.push({ midi, n, l: new Int8Array(buf, at, n), r: new Int8Array(buf, at + n, n) }); at += n * 2; }
  }
  near(midi) { return this.list.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a)); }
}
// Zwischenwert zwischen gespeicherten Punkten (kubisch, damit die Höhen erhalten bleiben)
const read = (d, n, p) => { const i = Math.floor(p), t = p - i, a = d[(i + n - 1) % n], b = d[i % n], c = d[(i + 1) % n], e = d[(i + 2) % n]; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - e + t * (3 * (b - c) + e - a))); };

// ---------- Zeitplan: welcher Laut wann ----------
// notes: [{ s, e, ph }] in Sekunden, lückenlos; ph: Laute der Silbe, '' = Vokal weitersingen
// Ergebnis: Abschnitte { t0, t1, u, f0, f1, ph0, ph1 } und { t0, t1, u, v } (gehaltener Vokal: von Bild u-Ende nach v-Anfang)
export function plan(voice, notes, breath = false) {
  const P = [{ ph: '_' }]; // Laute mit Ankern: at = Zeitpunkt, an dem der Vokal beginnt
  notes.forEach((n) => {
    let ph = n.ph;
    if (!ph) { if (P.length > 1) return; ph = 'a'; }
    const list = [...ph], v = list.map((p, i) => (isVowel(p) ? i : -1)).filter((i) => i >= 0);
    if (!v.length) { list.push('x'); v.push(list.length - 1); }
    // Doppellaute: der erste Vokal wird gehalten, der zweite ist nur der Ausklang
    const heads = v.filter((i) => !(v.includes(i - 1) && /^(?:ai|au|cy|ou|.R)$/.test(list[i - 1] + list[i])));
    heads.forEach((i, k) => { list[i] = { ph: list[i], at: n.s + ((n.e - n.s) * k) / heads.length }; });
    for (const p of list) {
      const q = typeof p === 'string' ? { ph: p } : p, last = P[P.length - 1];
      if (last.ph === q.ph) { if (q.at === undefined) continue; if (last.at !== undefined) continue; P.pop(); }
      P.push(q);
    }
  });
  const end = notes[notes.length - 1].e;
  P.push({ ph: '_' });
  const U = [];
  for (let i = 0; i + 1 < P.length; i++) U.push(voice.unit(P[i].ph, P[i + 1].ph));
  const L = (i) => U[i].cut * HOP, R = (i) => (U[i].n - 1 - U[i].cut) * HOP; // Zeit vor und nach der Lautgrenze
  const segs = [], heads = P.map((p, i) => (p.at !== undefined ? i : -1)).filter((i) => i >= 0);
  const vowelIn = (i) => Math.min(0.09, R(i - 1)), vowelOut = (i) => Math.min(0.08, L(i));
  const speed = MIX.speed; // Gesungene Mitlaute dürfen etwas länger sein als gesprochene
  // Mitlaute zwischen zwei Vokalen a und b (oder vor dem ersten, nach dem letzten)
  const run = (a, b, tEnd, room) => {
    let sum = 0;
    for (let i = a; i < b; i++) { if (i > a) sum += L(i); if (i < b - 1) sum += R(i); }
    const k = Math.min(speed, sum ? room / sum : speed);
    let t = tEnd - sum * k;
    const from = t;
    for (let i = a; i < b; i++) {
      const u = U[i], l = i > a || P[a].ph === '_' ? L(i) * k : 0, r = i < b - 1 || P[b].ph === '_' ? R(i) * k : 0;
      if (i > a) { segs.push({ t0: t, t1: t + l, u, f0: 0, f1: u.cut, ph: P[i].ph }); t += l; }
      if (i < b - 1) { segs.push({ t0: t, t1: t + r, u, f0: u.cut, f1: u.n - 1, ph: P[i + 1].ph }); t += r; }
    }
    return from;
  };
  let first = 0;
  const lead = run(0, heads[0], notes[0].s, 0.16);
  let t = notes[0].s;
  heads.forEach((h, k) => {
    const nx = heads[k + 1], stop = nx === undefined ? P.length - 1 : nx, until = nx === undefined ? end : P[nx].at;
    const cs = run(h, stop, until, Math.max(0.03, (until - t) * 0.5)); // hier endet der Vokal
    const dur = cs - t, a = vowelIn(h) * 0.85, b = vowelOut(h) * 0.85, q = Math.min(1, (dur * 0.9) / (a + b)), ui = U[h - 1], uo = U[h];
    segs.push({ t0: t, t1: t + a * q, u: ui, f0: ui.cut, f1: ui.n - 1, ph: P[h].ph });
    segs.push({ t0: t + a * q, t1: cs - b * q, u: ui, v: uo, ph: P[h].ph });
    segs.push({ t0: cs - b * q, t1: cs, u: uo, f0: 0, f1: uo.cut, ph: P[h].ph });
    t = until;
  });
  // Ausklang in die Stille
  const z = U[U.length - 1];
  segs.push({ t0: end, t1: end + 0.13, u: z, f0: z.cut, f1: z.n - 1, ph: P[P.length - 2].ph, out: true });
  segs.sort((x, y) => x.t0 - y.t0);
  first = Math.min(lead, notes[0].s - 0.02);
  return { segs, first, from: first - (breath ? BREATHE : 0), to: end + 0.24 };
}

// ---------- Singen ----------
// phrase: { voice: 'soprano', breath, notes: [{ s, e, midi, ph, amp, env }] }. throats: Stimmklang des Chors, ohne ihn singt eine einzelne Stimme.
// Liefert { data: [links, rechts], from }: from = Startzeit des Klangs.
export function sing(voice, phrase, throats = null) {
  const kind = SINGERS[phrase.voice] || SINGERS.alto, notes = phrase.notes, { segs, first, from, to } = plan(voice, notes, !!phrase.breath && !!throats);
  const len = Math.ceil((to - from) * RATE), out = [new Float32Array(len + M), new Float32Array(len + M)], frames = Math.ceil((to - from) / HOP) + 1, W = voice.width, B = voice.bands;
  // 1. Klangfarbe je 10 ms
  const env = new Float32Array(frames * W), voiced = new Float32Array(frames), held = new Uint8Array(frames), soft = new Uint8Array(frames), a = new Float32Array(W), b = new Float32Array(W);
  for (let f = 0, k = 0; f < frames; f++) {
    const t = from + f * HOP;
    while (k + 1 < segs.length && t >= segs[k].t1) k++;
    const g = segs[k], x = Math.max(0, Math.min(1, (t - g.t0) / Math.max(1e-4, g.t1 - g.t0)));
    if (g.v) {
      voice.frame(g.u, g.u.n - 1, a); voice.frame(g.v, 0, b);
      const y = x * x * (3 - 2 * x);
      for (let i = 0; i < W; i++) a[i] = a[i] * (1 - y) + b[i] * y;
    } else voice.frame(g.u, g.f0 + (g.f1 - g.f0) * x, a);
    // Klangfarbe schärfer zeichnen: Resonanzen heben sich deutlicher ab, die Vokale werden klarer
    if (MIX.sharp && isVowel(g.ph)) { for (let i = 0; i < B; i++) { let m = 0, c = 0; for (let j = Math.max(0, i - 4); j <= Math.min(B - 1, i + 4); j++) { m += a[j]; c++; } b[i] = MIX.sharp * (a[i] - m / c); } for (let i = 0; i < B; i++) a[i] += b[i]; }
    env.set(a, f * W);
    voiced[f] = g.v ? 1 : a[B] < 0.8 || !(VOICELESS + 'bdg').includes(g.ph) ? 1 : 0;
    held[f] = g.v ? 1 : 0;
    soft[f] = isVowel(g.ph) ? 1 : 0;
    if (t < segs[0].t0 - 1e-6) env.fill(-100, f * W, f * W + B);
  }
  // Alle Vokale ähnlich laut, damit „ie“ neben „a“ nicht verschwindet. Mitlaute richten sich nach ihren Nachbarn.
  const pitch = new Float32Array(frames);
  for (let f = 0, i = 0; f < frames; f++) {
    while (i + 1 < notes.length && from + f * HOP >= notes[i + 1].s) i++;
    const f0 = pitch[f] = 440 * 2 ** ((notes[i].midi - 69) / 12);
    // Liegt der Ton höher als die erste Resonanz des Vokals (hohes „ie“), öffnen Sänger den Mund weiter: Resonanz auf den Ton ziehen
    if (voiced[f]) { const top = Math.ceil(voice.place((f0 * 1.2) / kind.warp)), o = f * W; let m = -200; for (let k = 2; k <= top; k++) m = Math.max(m, env[o + k]); for (let k = 2; k <= top; k++) env[o + k] = m; }
  }
  const level = new Float32Array(frames), lift = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { // Effektivwert vorhersagen: aus den Obertönen, bei stimmlosen Lauten aus dem Rauschen
    const f0 = voiced[f] ? pitch[f] : 150;
    let p = 0;
    for (let hz = f0; hz < (voiced[f] ? 5000 : 10500); hz += f0) { const q = voice.place(hz / kind.warp), j = Math.floor(q); p += 10 ** ((env[f * W + j] * (1 - q + j) + env[f * W + j + 1] * (q - j)) / 10); }
    level[f] = Math.sqrt(voiced[f] ? (2 * f0 * p) / RATE : (p * f0) / RATE * 2) + 1e-9;
  }
  for (let f = 0, before = -1; f <= frames; f++) {
    if (f < frames && !held[f]) continue;
    const g = f < frames ? Math.min(40, (LEVEL / level[f]) ** 0.8) : lift[before];
    for (let k = before + 1; k < f; k++) lift[k] = Math.min((soft[k] ? 1 : 1.8) * (before < 0 ? g : lift[before] + ((g - lift[before]) * (k - before)) / (f - before)), (LEVEL * (soft[k] ? 1 : 1.5)) / level[k]);
    if (f < frames) lift[f] = g;
    before = f;
  }
  for (let f = 1; f < frames; f++) lift[f] = Math.min(lift[f], lift[f - 1] * 2 + 0.02);
  // 2. Antwort des Mundraums, kleinste Phase
  const re = new Float64Array(N), im = new Float64Array(N), bin = new Float32Array(HALF + 1);
  const spectrum = (f, warp, periodic) => { // Betrag in Neper je Frequenz
    const o = f * W, map = voice.map(warp);
    for (let i = 0; i <= HALF; i++) {
      const hz = (i * RATE) / N, q = map[i], j = Math.floor(q), t = q - j;
      let db = env[o + j] * (1 - t) + env[o + j + 1] * t;
      if (hz < 60) db -= (60 - hz) * 0.3;
      const z = hz < 750 ? 0 : hz < 2500 ? (hz - 750) / 1750 : hz < 4750 ? 1 + (hz - 2500) / 2250 : hz < 8500 ? 2 + (hz - 4750) / 3750 : 2.999, zi = Math.min(2, Math.floor(z)), zt = z - zi;
      let ap = voiced[f] ? env[o + B + zi] * (1 - zt) + env[o + B + zi + 1] * zt : 1;
      if (held[f]) ap *= 0.6;
      if (hz > 2200 && hz < 3800) db += 3.5; // „Sängerformant“: trägt über das Orchester
      bin[i] = (db * Math.LN10) / 20 + 0.5 * Math.log((periodic ? 1 - ap : ap) + 1e-6);
    }
  };
  const response = (f, warp, turn) => {
    spectrum(f, warp, true);
    for (let i = 0; i <= HALF; i++) { re[i] = bin[i]; im[i] = 0; if (i && i < HALF) { re[N - i] = bin[i]; im[N - i] = 0; } }
    fft(re, im);
    for (let i = 0; i < N; i++) { re[i] = i === 0 || i === HALF ? re[i] / N : i < HALF ? (2 * re[i]) / N : 0; im[i] = 0; }
    fft(re, im);
    for (let i = 0; i < N; i++) { const m = Math.exp(re[i]), p = im[i] + (i <= HALF ? turn[i] : -turn[N - i]); re[i] = m * Math.cos(p); im[i] = -m * Math.sin(p); }
    fft(re, im);
    const r = new Float32Array(N + 1);
    for (let i = 0; i < N; i++) r[i] = (re[i] / N) * (i > N * 0.7 ? 1 - (i - N * 0.7) / (N * 0.3) : 1);
    return r;
  };
  // 3. Lautstärke und Tonhöhe
  const loud = (t) => {
    let i = notes.length - 1;
    while (i && notes[i].s > t + 0.02) i--;
    const n = notes[i];
    if (!n.env) return n.amp;
    let p = [0, n.amp];
    for (const q of n.env) { if (t - n.s <= q[0]) return p[1] + ((q[1] - p[1]) * Math.max(0, t - n.s - p[0])) / Math.max(1e-3, q[0] - p[0]); p = q; }
    return p[1];
  };
  // Jede Stimme und jede Phrase singt etwas anders, aber immer gleich: Zufall mit festem Anfang
  const dice = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };
  const own = [...phrase.voice].reduce((x, ch) => (x * 31 + ch.charCodeAt(0)) >>> 0, 7), rnd = dice(own + Math.round(notes[0].midi * 977 + notes.length * 131 + notes[0].e * 1000));
  const amp = new Float32Array(frames), end = notes[notes.length - 1].e, mid = notes.reduce((x, n) => x + n.midi, 0) / notes.length;
  let ag = 0;
  for (let f = 0, i = 0; f < frames; f++) {
    const t = from + f * HOP;
    while (i + 1 < notes.length && t >= notes[i + 1].s) i++;
    const n = notes[i], d = n.e - n.s, x = Math.max(0, Math.min(1, (t - n.s) / d)), last = i === notes.length - 1;
    let a = loud(t) * (1 + 0.012 * Math.max(-8, Math.min(8, n.midi - mid))); // höhere Töne etwas kräftiger
    if (/^[^IYUEOoAiyueqca]*[xR]/.test(n.ph) && notes.length > 1) a *= 0.84; // unbetonte Silben: -le, -gel, -ter
    a *= 0.9 + 0.13 * Math.sin(Math.PI * Math.min(1, Math.max(0, t / end) ** 0.8)); // Bogen über die ganze Phrase
    if (d > 0.7) a *= 0.92 + 0.16 * Math.sin(Math.PI * x ** 0.8); // lange Töne blühen auf
    if (last) a *= 1 - 0.4 * Math.max(0, (x - 0.55) / 0.45) ** 1.5;
    if (t > end) a *= Math.exp(-(t - end) / 0.07);
    ag += (a - ag) * (f ? 0.16 : 1);
    amp[f] = ag * lift[f] * kind.gain;
  }
  const at = (pos) => { const fr = pos / (RATE * HOP), i = Math.min(frames - 2, Math.floor(fr)); return amp[i] + (amp[i + 1] - amp[i]) * (fr - i); };
  // Tonhöhe: Die Stimme zieht federnd zum nächsten Ton, schwingt leicht über, wandert ein wenig und bekommt auf langen Tönen Vibrato
  const STEP = 0.0025, steps = Math.ceil((to - from) / STEP) + 2;
  const melody = (r, { bias = 0, late = 0, rate = 5.5, depth = 0.3, wander = 1 }) => {
    const p = new Float32Array(steps), scoop = 0.25 + 0.45 * Math.abs(r());
    let i = 0, m = notes[0].midi - scoop, v = 0, w = 36 + 12 * r(), off = late + 0.01 * r(), slow = 0, fast = 0, vr = rate, phase = r() * 3, wait = 0.3 + 0.12 * r(), dep = depth;
    for (let k = 0; k < steps; k++) {
      const t = from + k * STEP;
      while (i + 1 < notes.length && t >= notes[i + 1].s - 0.045 + off) { i++; w = 38 + 14 * r(); off = late + 0.012 * r(); wait = 0.26 + 0.14 * r(); dep = depth * (1 + 0.35 * r()); }
      const n = notes[i], since = t - n.s - off, fall = i === notes.length - 1 ? 0.35 * Math.max(0, (t - n.e + 0.05) / 0.2) : 0;
      if (t > first - 0.02) { v += (w * w * (n.midi - fall - m) - 1.5 * w * v) * STEP; m += v * STEP; }
      slow += r() * 0.006 - slow * 0.006; fast += r() * 0.012 - fast * 0.12;
      vr += r() * 0.03 + (rate - vr) * 0.01;
      phase += 2 * Math.PI * vr * STEP;
      const long = n.e - n.s, vib = long > 0.4 ? Math.min(1, Math.max(0, (since - wait) / 0.45)) : 0;
      p[k] = m + bias + wander * (slow + fast) + vib * dep * Math.sin(phase);
    }
    return p;
  };
  const pick = (p, pos) => { const x = pos / (RATE * STEP), i = Math.min(steps - 2, Math.floor(x)); return p[i] + (p[i + 1] - p[i]) * (x - i); };
  // 3a. Vorsänger: einzelne Stimmen Schlag für Schlag. Sie machen den Text deutlich.
  const crew = throats ? 3 : 1, body = [1, 1.045, 0.96], pan = [0, -0.55, 0.6], part = throats ? [0.85, 0.42 * MIX.side, 0.42 * MIX.side].map((x) => x * MIX.lead) : [1];
  for (let c = 0; c < crew; c++) {
    const r = dice(own * 7 + c * 104729 + notes.length * 17), p = melody(r, { bias: [0, 0.05, -0.05][c], late: [0, 0.008, 0.014][c], rate: 5.5 + 0.5 * r(), depth: 0.27 + 0.08 * r() }), cache = new Map();
    // Jede Kehle verteilt die Energie eines Stimmbandschlags anders über die Zeit. Ohne das schnarrt die Stimme.
    const turn = new Float32Array(HALF + 1), tw = [r() * 3, r() * 3, r() * 3];
    for (let i = 0; i <= HALF; i++) { const x = i / HALF, g = Math.min(1, x * 6); turn[i] = g * (2.2 * Math.sin(7 * x + tw[0]) + 1.5 * Math.sin(17 * x + tw[1]) + 0.9 * Math.sin(31 * x + tw[2])) - (2 * Math.PI * i * 24) / N; }
    const gl = Math.cos(((pan[c] + 1) * Math.PI) / 4) * Math.SQRT2 * part[c], gr = Math.sin(((pan[c] + 1) * Math.PI) / 4) * Math.SQRT2 * part[c];
    let pos = 0, shim = 0;
    while (pos < len) {
      const f = Math.min(frames - 1, Math.round(pos / (RATE * HOP))), T = (RATE / (440 * 2 ** ((pick(p, pos) - 69) / 12))) * (1 + r() * 0.004);
      if (voiced[f]) {
        const step = c ? 8 : 4, key = held[f] ? f - (f % step) : c ? f - (f % 2) : f, q = held[key] === held[f] && voiced[key] ? key : f;
        let h = cache.get(q);
        if (!h) { h = response(q, kind.warp * body[c] * (1 + 0.012 * Math.sin(q * 0.021 + tw[0]) + 0.008 * Math.sin(q * 0.057 + tw[1])), turn); if (cache.size > 40) cache.clear(); cache.set(q, h); }
        shim += r() * 0.05 - shim * 0.3;
        const k = Math.floor(pos), z = pos - k, g = at(pos) * Math.sqrt(T) * (1 + shim);
        let old = 0;
        for (let j = 0; j < N && k + j < len; j++) { const v = h[j], y = g * (v * (1 - z) + old * z); out[0][k + j] += y * gl; out[1][k + j] += y * gr; old = v; }
      }
      pos += T;
    }
  }
  // 3b. Der Chor dahinter: Stimmklang aus der Aufnahme, auf die Tonhöhe gezogen
  const thr = throats ? [new Float32Array(len + M), new Float32Array(len + M)] : null;
  if (throats) for (let layer = 0; layer < 2; layer++) {
    const p = melody(rnd, { bias: 0.03 * (layer ? 1 : -1), late: 0.006 + layer * 0.012, depth: 0.1, wander: 0.6 });
    // Zwei Aufnahmen übereinander: doppelt so viele Sänger, und die Schleife fällt nicht auf
    const choose = (m) => throats.near(m + (layer ? 3 : 0)), fade = Math.round(RATE * 0.06);
    let cur = choose(p[steps >> 1]), old = null, x = 0, pos = 0, oldPos = 0, next = -1, m = 0, go = 1, oldGo = 1;
    for (let k = 0; k < len; k++) {
      const fresh = k % 20 === 0;
      if (fresh) m = pick(p, k);
      if (k % 220 === 0 && next !== Math.round(m) && Math.abs(m - Math.round(m)) < 0.25) {
        next = Math.round(m);
        const w = choose(next);
        if (w !== cur || !k) { old = k ? cur : null; oldPos = pos; cur = w; pos = Math.abs(rnd()) * w.n; x = k ? fade : 0; }
      }
      if (fresh) { go = 2 ** ((m - cur.midi) / 12); if (old) oldGo = 2 ** ((m - old.midi) / 12); }
      pos += go; if (pos >= cur.n) pos -= cur.n;
      const q = (pos + cur.n * 0.37) % cur.n; // rechts an anderer Stelle: noch breiter
      let l = read(cur.l, cur.n, pos), r = read(cur.r, cur.n, q);
      if (x > 0 && old) { oldPos += oldGo; if (oldPos >= old.n) oldPos -= old.n; const y = x / fade, a = Math.sin((y * Math.PI) / 2), b = Math.cos((y * Math.PI) / 2); l = l * b + read(old.l, old.n, oldPos) * a; r = r * b + read(old.r, old.n, (oldPos + old.n * 0.37) % old.n) * a; x--; }
      thr[0][k] += l * 0.0253; thr[1][k] += r * 0.0253; // 28 = Pegel 1, zwei Lagen
    }
  }
  // 4. Laute formen: Chorklang für alles Stimmhafte, Rauschen für Zischlaute und Hauch
  const bell = Float64Array.from({ length: M }, (_, i) => (i < 2 * Math.round(RATE * HOP) ? Math.sin((Math.PI * (i + 0.5)) / (2 * Math.round(RATE * HOP))) ** 2 : 0));
  const nr = new Float64Array(M), ni = new Float64Array(M), sr = new Float64Array(M), si = new Float64Array(M), hop = Math.round(RATE * HOP), win = hop * 2, hn = new Float32Array(HALF + 1), hv = new Float32Array(HALF + 1);
  for (let f = 0; f < frames; f++) {
    if (level[f] < 1e-6) continue;
    const at0 = f * hop - hop, g = amp[f] * (voiced[f] ? 0.8 : 1.6);
    spectrum(f, voiced[f] ? kind.warp : 1 + (kind.warp - 1) * 0.5, false);
    for (let i = 0; i <= HALF; i++) hn[i] = Math.exp(bin[i]) * g;
    const deep = thr && voiced[f];
    if (deep) { spectrum(f, kind.warp, true); for (let i = 0; i <= HALF; i++) hv[i] = Math.exp(bin[i]) * amp[f] * MIX.throats; }
    for (let i = 0; i < M; i++) {
      const w = bell[i], a = i < win ? rnd() * 1.73 : 0, b = i < win ? rnd() * 1.73 : 0;
      nr[i] = w * a; ni[i] = w * (voiced[f] ? b : 0.9 * a + 0.44 * b);
      const k = at0 + i;
      sr[i] = deep && w && k >= 0 && k < len ? thr[0][k] * w : 0; si[i] = deep && w && k >= 0 && k < len ? thr[1][k] * w : 0;
    }
    fftM(nr, ni); if (deep) fftM(sr, si);
    for (let i = 0; i < M; i++) { // links und rechts zusammen: links steckt im Realteil, rechts im Imaginärteil
      const j = (i <= M / 2 ? i : M - i) / 2, a = Math.floor(j), t = j - a, b = Math.min(HALF, a + 1), n = hn[a] * (1 - t) + hn[b] * t, v = deep ? hv[a] * (1 - t) + hv[b] * t : 0;
      nr[i] = nr[i] * n + sr[i] * v; ni[i] = -(ni[i] * n + si[i] * v);
    }
    fftM(nr, ni);
    // Antwort symmetrisch um das Fenster: die Hälfte liegt davor
    for (let i = 0; i < M; i++) { const k = at0 + (i < win + 290 ? i : i - M); if (k >= 0 && k < len) { out[0][k] += nr[i] / M; out[1][k] -= ni[i] / M; } }
  }
  // Einatmen vor der Phrase, ganz leise
  if (from < first - 0.1) {
    const u = voice.unit('h', [...notes[0].ph].find(isVowel) || 'a'), h = new Float32Array(W), n = Math.round((BREATHE - 0.04) * RATE);
    voice.frame(u, Math.max(0, u.cut - 2), h);
    for (let c = 0; c < 2; c++) for (let f = 0; f * hop < n; f++) {
      for (let i = 0; i < M; i++) { nr[i] = i < win ? rnd() * 1.73 * Math.sin((Math.PI * (i + 0.5)) / win) ** 2 : 0; ni[i] = 0; }
      fftM(nr, ni);
      let e = 0;
      const w = [];
      for (let i = 0; i <= M / 2; i++) { const hz = (i * RATE) / M, q = voice.place(hz / kind.warp), j = Math.floor(q); w[i] = hz < 300 ? 0 : 10 ** ((h[j] * (1 - q + j) + h[j + 1] * (q - j)) / 20); e += w[i] * w[i]; }
      const g = (0.0042 * notes[0].amp * Math.sin(Math.PI * Math.min(1, (f * hop) / n) ** 1.4) ** 1.3) / Math.sqrt(e / (M / 2));
      for (let i = 0; i < M; i++) { const v = w[i <= M / 2 ? i : M - i] * g; nr[i] *= v; ni[i] *= -v; }
      fftM(nr, ni);
      for (let i = 0; i < win + 290; i++) if (f * hop + i < len) out[c][f * hop + i] += nr[i] / M;
    }
  }
  return { data: out.map((x) => x.subarray(0, len)), from };
}
