// Die Singstimme: macht aus Lauten (laute.js) und Tonhöhen gesungene Töne.
// klang/stimme.bin enthält zu jeder Lautverbindung die Klangfarbe alle 10 ms, ohne Tonhöhe. Daraus entsteht für jeden
// Stimmbandschlag eine kurze Antwort des Mundraums; der Abstand der Schläge ergibt die Tonhöhe. Mehrere leicht
// verschiedene Stimmen zusammen klingen wie ein Chor. Keine Oberfläche, läuft auch im Worker und in Node.
import { VOWELS } from './laute.js';

export const RATE = 22050;
const LEVEL = 0.05; // Pegel der Vokale
const N = 512, HALF = N / 2, HOP = 0.01, VOICELESS = 'ptkfsSCXh_', isVowel = (p) => VOWELS.includes(p);
// warp: Größe des Mundraums (höher = kleiner), n: Sänger je Stimme, air: Hauch
const SINGERS = {
  soprano: { warp: 1.17, gain: 0.9 }, alto: { warp: 1.1, gain: 1 }, tenor: { warp: 1.0, gain: 1 }, basso: { warp: 0.94, gain: 1.15 },
};

// ---------- Schnelle Fouriertransformation (Länge 512) ----------
const COS = new Float64Array(HALF), SIN = new Float64Array(HALF), REV = new Uint16Array(N);
for (let i = 0; i < HALF; i++) { COS[i] = Math.cos((2 * Math.PI * i) / N); SIN[i] = Math.sin((2 * Math.PI * i) / N); }
for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < 9; b++) if (i & (1 << b)) r |= 1 << (8 - b); REV[i] = r; }
function fft(re, im) {
  for (let i = 0; i < N; i++) { const j = REV[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= N; len <<= 1) {
    const h = len >> 1, st = N / len;
    for (let i = 0; i < N; i += len) for (let k = 0, q = 0; k < h; k++, q += st) {
      const a = i + k, b = a + h, x = re[b] * COS[q] + im[b] * SIN[q], y = im[b] * COS[q] - re[b] * SIN[q];
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}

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
    this.place = (f) => Math.max(0, Math.min(this.bands - 1.001, ((mel(f) - lo) / (hi - lo)) * (this.bands + 1) - 1));
  }
  unit(a, b) { return this.units.get(a + b) || this.units.get('_' + b) || null; }
  // Klangfarbe (dB) und Rauschanteil an einer Stelle zwischen zwei gespeicherten Bildern
  frame(u, pos, out) {
    const p = Math.max(0, Math.min(u.n - 1, pos)), i = Math.min(u.n - 2, Math.floor(p)), t = p - i, a = u.at + i * this.width, b = a + this.width, d = this.data;
    for (let k = 0; k < this.bands; k++) out[k] = (d[a + k] * (1 - t) + d[b + k] * t) / 2.2 - 100;
    for (let k = this.bands; k < this.width; k++) { const x = (d[a + k] * (1 - t) + d[b + k] * t) / 255; out[k] = x * x; }
  }
}

// ---------- Zeitplan: welcher Laut wann ----------
// notes: [{ s, e, ph }] in Sekunden, lückenlos; ph: Laute der Silbe, '' = Vokal weitersingen
// Ergebnis: Abschnitte { t0, t1, u, f0, f1, ph0, ph1 } und { t0, t1, u, v } (gehaltener Vokal: von Bild u-Ende nach v-Anfang)
export function plan(voice, notes) {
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
  const speed = 1.1; // Gesungene Mitlaute dürfen etwas länger sein als gesprochene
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
  segs.push({ t0: end, t1: end + 0.09, u: z, f0: z.cut, f1: z.n - 1, ph: P[P.length - 2].ph, out: true });
  segs.sort((x, y) => x.t0 - y.t0);
  first = Math.min(lead, notes[0].s - 0.02);
  return { segs, from: first, to: end + 0.12 };
}

// ---------- Singen ----------
// phrase: { voice: 'soprano', notes: [{ s, e, midi, ph, amp, env }] }. Liefert { data, from }: from = Startzeit des Klangs.
export function sing(voice, phrase, solo = false) {
  const kind = SINGERS[phrase.voice] || SINGERS.alto, notes = phrase.notes, { segs, from, to } = plan(voice, notes);
  const len = Math.ceil((to - from) * RATE), out = new Float32Array(len + N), frames = Math.ceil((to - from) / HOP) + 1, W = voice.width, B = voice.bands;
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
    env.set(a, f * W);
    voiced[f] = g.v ? 1 : a[B] < 0.8 || !(VOICELESS + 'bdg').includes(g.ph) ? 1 : 0;
    held[f] = g.v ? 1 : 0;
    soft[f] = isVowel(g.ph) ? 1 : 0;
    if (t < segs[0].t0) env.fill(-100, f * W, f * W + B);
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
    const o = f * W;
    for (let i = 0; i <= HALF; i++) {
      const hz = (i * RATE) / N, q = voice.place(hz / warp), j = Math.floor(q), t = q - j;
      let db = env[o + j] * (1 - t) + env[o + j + 1] * t;
      if (hz < 60) db -= (60 - hz) * 0.3;
      const z = hz < 750 ? 0 : hz < 2500 ? (hz - 750) / 1750 : hz < 4750 ? 1 + (hz - 2500) / 2250 : hz < 8500 ? 2 + (hz - 4750) / 3750 : 2.999, zi = Math.min(2, Math.floor(z)), zt = z - zi;
      let ap = voiced[f] ? env[o + B + zi] * (1 - zt) + env[o + B + zi + 1] * zt : 1;
      if (held[f]) ap *= 0.5;
      if (hz > 2200 && hz < 3800) db += 3.5; // „Sängerformant“: trägt über das Orchester
      bin[i] = (db * Math.LN10) / 20 + 0.5 * Math.log((periodic ? 1 - ap : ap) + 1e-6);
    }
  };
  const response = (f, warp) => {
    spectrum(f, warp, true);
    for (let i = 0; i <= HALF; i++) { re[i] = bin[i]; im[i] = 0; if (i && i < HALF) { re[N - i] = bin[i]; im[N - i] = 0; } }
    fft(re, im);
    for (let i = 0; i < N; i++) { re[i] = i === 0 || i === HALF ? re[i] / N : i < HALF ? (2 * re[i]) / N : 0; im[i] = 0; }
    fft(re, im);
    for (let i = 0; i < N; i++) { const m = Math.exp(re[i]), p = im[i]; re[i] = m * Math.cos(p); im[i] = -m * Math.sin(p); }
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
  const amp = new Float32Array(frames);
  let ag = loud(from);
  for (let f = 0; f < frames; f++) { ag += (loud(from + f * HOP) - ag) * 0.25; amp[f] = ag * lift[f] * kind.gain; }
  let seed = 7 + Math.round(notes[0].midi * 13 + notes[0].s * 100);
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };
  // Eine Stimme führt, zwei singen leiser mit: klingt nach Chor und bleibt verständlich
  const crew = solo ? 1 : 3, share = solo ? [1] : [0.8, 0.45, 0.4];
  for (let c = 0; c < crew; c++) {
    const warp = kind.warp * [1, 1.035, 0.965][c], det = [0, 0.08, -0.07][c], late = [0, 0.007, 0.012][c], rate = [5.3, 5.7, 4.9][c], ph0 = c * 2.1, cache = new Map();
    let i = 0, drift = 0, pos = 0;
    while (pos < len) {
      const t = from + pos / RATE, f = Math.min(frames - 1, Math.round((t - from) / HOP)), tt = t - late;
      while (i + 1 < notes.length && tt >= notes[i + 1].s - 0.035) i++;
      const n = notes[i], prev = notes[i - 1], x = prev ? Math.max(0, Math.min(1, (tt - (n.s - 0.035)) / 0.08)) : 1, y = x * x * (3 - 2 * x);
      drift += rnd() * 0.012 - drift * 0.02;
      const since = tt - n.s, vib = Math.min(1, Math.max(0, (since - 0.28) / 0.5)) * 0.32 * Math.sin(2 * Math.PI * rate * tt + ph0);
      const m = (prev ? prev.midi * (1 - y) + n.midi * y : n.midi - 0.5 * Math.max(0, 1 - (t - from) / 0.09)) + det + drift + vib;
      const T = RATE / (440 * 2 ** ((m - 69) / 12));
      if (voiced[f]) {
        // Im gehaltenen Vokal ändert sich wenig: Antworten wiederverwenden
        const key = held[f] ? f - (f % 6) : f;
        let r = cache.get(key);
        if (!r) { r = response(Math.min(key, frames - 1), warp); if (!held[Math.min(key, frames - 1)] && held[f]) r = response(f, warp); if (cache.size > 40) cache.clear(); cache.set(key, r); }
        const k = Math.floor(pos), z = pos - k, fr = (t - from) / HOP, fi = Math.min(frames - 2, Math.floor(fr)), g = (amp[fi] + (amp[fi + 1] - amp[fi]) * (fr - fi)) * Math.sqrt(T) * (1 + rnd() * 0.03) * share[c];
        let old = 0;
        for (let j = 0; j < N && k + j < out.length; j++) { const v = r[j]; out[k + j] += g * (v * (1 - z) + old * z); old = v; }
      }
      pos += T;
    }
  }
  // 4. Rauschen: Zischlaute, Verschlusslaute und etwas Atem
  const nr = new Float64Array(N), ni = new Float64Array(N), hop = Math.round(RATE * HOP), win = hop * 2;
  for (let f = 0; f < frames; f++) {
    spectrum(f, voiced[f] ? kind.warp : 1 + (kind.warp - 1) * 0.5, false);
    const g = amp[f] * (voiced[f] ? 1 : 1.6);
    if (level[f] < 1e-6) continue;
    for (let i = 0; i < N; i++) { nr[i] = i < win ? rnd() * 1.73 * Math.sin((Math.PI * (i + 0.5)) / win) ** 2 : 0; ni[i] = 0; }
    fft(nr, ni);
    for (let i = 0; i < N; i++) { const m = Math.exp(bin[i <= HALF ? i : N - i]); nr[i] *= m; ni[i] *= -m; }
    fft(nr, ni);
    const at = f * hop - hop;
    for (let i = 0; i < N; i++) if (at + i >= 0 && at + i < out.length) out[at + i] += (g * nr[i]) / N;
  }
  return { data: out.subarray(0, len), from };
}
