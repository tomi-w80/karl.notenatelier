// Die Singstimme: Aus Lauten (laute.js) und Tonhöhen wird Chorgesang.
// Jede Person im Chor ist eine Aufnahme eines echten Menschen (klang/saenger-*.bin, tools/saenger.py) mit eigener Tonhöhe,
// eigenem Vibrato, eigenem Einsatz und Platz. Gehaltene Vokale klingen so, wie sie aufgenommen wurden. Mitlaute und
// Übergänge formt klang/stimme.bin: Es sagt, wie sich die Klangfarbe alle 10 ms ändert. Läuft im Worker und in Node.
import { VOWELS } from './laute.js';

export const RATE = 32000;
const BREATHE = 0.32; // Atemholen vor einer Phrase
const LEVEL = 0.05; // Pegel der Vokale
const M = 1024, HOP = 0.01, VOICELESS = 'ptkfsSCXh_', isVowel = (p) => VOWELS.includes(p);
// clear: wie stark gehaltene Vokale zum gesprochenen Laut hin geformt werden, colour: dasselbe für Vokale ohne eigene Aufnahme
export const TUNE = { cons: 1.7, noise: 2.8, hiss: 2.2, sharp: 0.35, cap: 0, narrow: 1.3, speed: 1.3, clear: 0.45, colour: 0.75, tilt: 0.8 };
// Chorarten. size: Stimmgröße (höher = kleinerer Mundraum), vib: Vibrato in Halbtönen, blend: wie genau alle zusammen sind
// (Halbtöne, Sekunden), air: Hauch, bright: Höhen in dB, sex: Wer singt, wenn es nicht nach der Stimmlage geht
const KINDS = {
  klar: { size: 0, vib: 0.13, pitch: 0.04, time: 0.01, air: 0.3, bright: 0 },
  konzert: { size: 0, vib: 0.26, pitch: 0.07, time: 0.016, air: 0.5, bright: 0 }, kirche: { size: 0, vib: 0.1, pitch: 0.09, time: 0.02, air: 0.8, bright: -1.5 },
  kinder: { size: 3.6, vib: 0.03, pitch: 0.12, time: 0.026, air: 1.2, bright: -1, sex: 'f' }, jugend: { size: 1.5, vib: 0.08, pitch: 0.1, time: 0.022, air: 1, bright: 0 },
  frauen: { size: 0, vib: 0.2, pitch: 0.07, time: 0.016, air: 0.6, bright: 0, sex: 'f' }, maenner: { size: -0.3, vib: 0.2, pitch: 0.07, time: 0.016, air: 0.5, bright: 0, sex: 'm' },
};
export const sexOf = (inst, kind) => KINDS[kind]?.sex || (inst === 'tenor' || inst === 'basso' ? 'm' : 'f');
// Zu jedem Laut der nächste aufgenommene Vokal und dessen Laut in stimme.bin
const NEAR = { A: 'a', a: 'a', R: 'a', E: 'e', e: 'e', x: 'e', O: 'e', q: 'e', I: 'i', i: 'i', Y: 'i', y: 'i', o: 'o', c: 'o', U: 'u', u: 'u', m: 'u' };
const HOME = { a: 'A', e: 'E', i: 'I', o: 'o', u: 'U' };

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
const fftM = fourier(M);

// ---------- Laut-Datenbank ----------
export class Voice {
  constructor(buf) {
    const b = new Uint8Array(buf);
    if (String.fromCharCode(...b.slice(0, 4)) !== 'KST1') throw new Error('Die Singstimme konnte nicht geladen werden.');
    this.bands = b[4]; this.data = b; this.width = b[4] + 4; this.units = new Map();
    const n = b[6] + b[7] * 256;
    let at = 8 + n * 4;
    for (let i = 0; i < n; i++) { const o = 8 + i * 4; this.units.set(String.fromCharCode(b[o], b[o + 1]), { at, n: b[o + 2], cut: b[o + 3] }); at += b[o + 2] * this.width; }
    const mel = (f) => 1127 * Math.log(1 + f / 700), lo = mel(60), hi = mel(11025);
    this.maps = new Map();
    this.place = (f) => Math.max(0, Math.min(this.bands - 1.001, ((mel(f) - lo) / (hi - lo)) * (this.bands + 1) - 1));
  }
  // Stelle jeder Frequenz in den gespeicherten Bändern, für eine Größe des Mundraums
  map(warp) {
    const key = Math.round(warp * 400);
    let m = this.maps.get(key);
    if (!m) this.maps.set(key, (m = Float32Array.from({ length: M / 2 + 1 }, (_, i) => this.place((i * RATE * 400) / (M * key)))));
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


// ---------- Die Sänger (tools/saenger.py) ----------
// Datei: 'KSA1', Länge des Kopfes, Kopf (JSON), Tonhöhenverläufe, Ton. Der Ton kommt schon entpackt als pcm (16 Bit, 32 kHz).
export class Singers {
  constructor({ head, track, pcm, shift = 0 }) {
    this.env = head.env; this.tilt = head.tilt; this.by = {}; this.names = [...new Set(head.clips.map((c) => c.s))];
    for (const c of head.clips) {
      const k = { ...c, d: pcm.subarray(c.o + shift, c.o + shift + c.n), tr: track.subarray(c.t, c.t + Math.ceil(c.n / 320) + 1) };
      if (k.d.length < c.n) continue;
      ((this.by[c.v] ??= {})[c.s] ??= []).push(k);
    }
    for (const v of Object.values(this.by)) for (const l of Object.values(v)) l.sort((a, b) => a.m - b.m);
  }
  // Aufnahme dieser Person, die am nächsten an der gewünschten Tonhöhe liegt
  clip(name, v, midi) { const l = this.by[v][name] || Object.values(this.by[v])[0]; return l.reduce((a, b) => (Math.abs(b.m - midi) < Math.abs(a.m - midi) ? b : a)); }
}
// Zwischenwert zwischen gespeicherten Punkten (kubisch, damit die Höhen erhalten bleiben)
const read = (d, p) => { const i = p | 0, t = p - i, a = d[i - 1], b = d[i], c = d[i + 1], e = d[i + 2]; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - e + t * (3 * (b - c) + e - a))); };
export const dice = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };
export const hash = (s) => [...s].reduce((x, ch) => (Math.imul(x, 31) + ch.charCodeAt(0)) >>> 0, 7);

// ---------- Zeitplan: welcher Laut wann ----------
// notes: [{ s, e, ph }] in Sekunden, lückenlos; ph: Laute der Silbe, '' = Vokal weitersingen
// Ergebnis: Abschnitte { t0, t1, u, f0, f1, ph0, ph1 } und { t0, t1, u, v } (gehaltener Vokal: von Bild u-Ende nach v-Anfang)
export function plan(voice, notes, breath = false, vow = 'A', speed = TUNE.speed) {
  const P = [{ ph: '_' }]; // Laute mit Ankern: at = Zeitpunkt, an dem der Vokal beginnt
  notes.forEach((n) => {
    let ph = n.ph;
    if (!ph) { if (P.length > 1) return; ph = vow; }
    const list = [...ph], v = list.map((p, i) => (isVowel(p) || ph === 'm' ? i : -1)).filter((i) => i >= 0);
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
  const segs = [], vows = [], heads = P.map((p, i) => (p.at !== undefined ? i : -1)).filter((i) => i >= 0);
  const vowelIn = (i) => Math.min(0.09, R(i - 1)), vowelOut = (i) => Math.min(0.08, L(i));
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
    segs.push({ t0: t, t1: t + a * q, u: ui, f0: ui.cut, f1: ui.n - 1, ph: P[h].ph, w: [1, 0] });
    segs.push({ t0: t + a * q, t1: cs - b * q, u: ui, v: uo, ph: P[h].ph });
    segs.push({ t0: cs - b * q, t1: cs, u: uo, f0: 0, f1: uo.cut, ph: P[h].ph, w: [0, 1] });
    vows.push({ ph: P[h].ph, t0: t, t1: cs, a: ui, b: uo });
    t = until;
  });
  // Ausklang in die Stille
  const z = U[U.length - 1];
  segs.push({ t0: end, t1: end + 0.13, u: z, f0: z.cut, f1: z.n - 1, ph: P[P.length - 2].ph, out: true });
  segs.sort((x, y) => x.t0 - y.t0);
  first = Math.min(lead, notes[0].s - 0.02);
  return { segs, vows, first, from: first - (breath ? BREATHE : 0), to: end + 0.24 };
}

// Lautstärke je 10 ms: Zeichen aus den Noten, dazu Bögen über Phrase und lange Töne
export function loudness(notes, from, frames) {
  const loud = (t) => {
    let i = notes.length - 1;
    while (i && notes[i].s > t + 0.02) i--;
    const n = notes[i];
    if (!n.env) return n.amp;
    let p = [0, n.amp];
    for (const q of n.env) { if (t - n.s <= q[0]) return p[1] + ((q[1] - p[1]) * Math.max(0, t - n.s - p[0])) / Math.max(1e-3, q[0] - p[0]); p = q; }
    return p[1];
  };
  const amp = new Float32Array(frames), end = notes[notes.length - 1].e, mid = notes.reduce((x, n) => x + n.midi, 0) / notes.length;
  let ag = 0;
  for (let f = 0, i = 0; f < frames; f++) {
    const t = from + f * HOP;
    while (i + 1 < notes.length && t >= notes[i + 1].s) i++;
    const n = notes[i], d = n.e - n.s, x = Math.max(0, Math.min(1, (t - n.s) / d)), nx = notes[i + 1], last = !nx;
    let v = loud(t) * (1 + 0.012 * Math.max(-8, Math.min(8, n.midi - mid))); // höhere Töne etwas kräftiger
    if (/^[^IYUEOoAiyueqca]*[xR]/.test(n.ph) && notes.length > 1) v *= 0.84; // unbetonte Silben: -le, -gel, -ter
    v *= 0.9 + 0.13 * Math.sin(Math.PI * Math.min(1, Math.max(0, t / end) ** 0.8)); // Bogen über die ganze Phrase
    if (d > 0.7) v *= 0.92 + 0.16 * Math.sin(Math.PI * x ** 0.8); // lange Töne blühen auf
    if (last) v *= 1 - 0.35 * Math.max(0, (x - 0.55) / 0.45) ** 1.5;
    // Neuer Ton auf demselben Vokal ohne Bogen: kurz absetzen
    if (nx?.re && nx.s - t < 0.07) v *= 0.3 + 0.7 * Math.max(0, (nx.s - t) / 0.07);
    if (t > end) v *= Math.exp(-(t - end) / 0.07);
    ag += (v - ag) * (f ? 0.2 : 1);
    amp[f] = ag;
  }
  return amp;
}

// ---------- Singen ----------
// phrase: { voice: 'soprano', n: Sänger, kind, vow, vi, br, breath, notes: [{ s, e, midi, ph, amp, env, re }] }. re: gleiche Silbe neu ansetzen.
// Liefert { data: [links, rechts], from }: from = Startzeit des Klangs.
export function sing(voice, singers, phrase) {
  const K = KINDS[phrase.kind] || KINDS.konzert, notes = phrase.notes, crew = Math.max(1, phrase.n || 8), vi = (phrase.vi ?? 0.5) * 2, br = (phrase.br ?? 0.5) * 2;
  const { segs, vows, first, from, to } = plan(voice, notes, !!phrase.breath, phrase.vow || 'A');
  const len = Math.ceil((to - from) * RATE), out = [new Float32Array(len + M), new Float32Array(len + M)], frames = Math.ceil((to - from) / HOP) + 1, W = voice.width, B = voice.bands;
  const own = hash(phrase.voice + (phrase.kind || '')), rnd = dice(own + Math.round(notes[0].midi * 977 + notes.length * 131 + notes[0].e * 1000));
  const lowVoice = phrase.voice === 'basso' ? -0.6 : phrase.voice === 'alto' ? -0.4 : phrase.voice === 'soprano' ? 0.4 : 0.2, size = K.size + lowVoice;

  // 1. Klangfarbe je 10 ms aus den Lauten
  const env = new Float32Array(frames * W), voiced = new Uint8Array(frames), held = new Uint8Array(frames), soft = new Uint8Array(frames), form = new Float32Array(frames), a = new Float32Array(W), b = new Float32Array(W);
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
    form[f] = g.v ? 0 : g.w ? g.w[0] + (g.w[1] - g.w[0]) * x : isVowel(g.ph) ? 0.8 : 1;
    soft[f] = isVowel(g.ph) ? 1 : 0;
    if (t < segs[0].t0 - 1e-6) env.fill(-100, f * W, f * W + B);
  }

  // 2. Lautstärke: Zeichen aus den Noten, dazu Bögen über Phrase und lange Töne
  const amp = loudness(notes, from, frames);

  // 3. Die Sänger. Aufeinanderfolgende Silben liegen in zwei Lagen, damit jede ihre eigene Klangformung bekommt
  const src = [0, 1].map(() => [new Float32Array(len + M), new Float32Array(len + M)]);
  const spans = vows.map((v, k) => ({ ...v, near: NEAR[v.ph] || 'a', a: k ? (vows[k - 1].t1 + v.t0) / 2 : first - 0.02, b: k + 1 < vows.length ? (v.t1 + vows[k + 1].t0) / 2 : to, U: v.a, V: v.b, shift: 0, count: 0 }));
  const STEP = 0.0025, steps = Math.ceil((to - from) / STEP) + 2, step = Math.round(RATE * STEP);
  const pool = [...singers.names].sort((x, y) => hash(x + own) - hash(y + own)), vibOf = (c) => c.w;
  const gainAll = (LEVEL * crew ** 0.12) / Math.sqrt(crew) / 8192;
  const pit = new Float32Array(steps), vib = new Float32Array(steps), lev = new Float32Array(steps);
  for (let c = 0; c < crew; c++) {
    const r = dice(own * 7 + c * 104729), name = pool[c % pool.length], again = Math.floor(c / pool.length);
    for (let i = 0; i < 4; i++) r();
    const solo = crew === 1, mine = size + (solo ? 0 : 0.9 * r() + (again % 2 ? 0.9 : -0.9) * Math.min(1, again)), bias = solo ? 0 : K.pitch * r(), lateBase = solo ? 0 : K.time * r(), rate = 5.4 + 0.6 * r(), depth = K.vib * vi * (solo ? 1.25 : 1) * (0.75 + 0.35 * r());
    const wide = solo ? 0 : 0.85 * (((c * 0.618034) % 1) * 2 - 1), strong = 1 + 0.18 * r(), gl = Math.cos(((wide + 1) * Math.PI) / 4) * Math.SQRT2 * gainAll * strong, gr = Math.sin(((wide + 1) * Math.PI) / 4) * Math.SQRT2 * gainAll * strong;
    // Tonhöhe: Die Stimme zieht federnd zum nächsten Ton, schwingt leicht über und wandert ein wenig
    { const q = dice(own + c * 7919 + notes.length * 31 + Math.round(notes[0].e * 100)); q(); q();
      let i = 0, m = notes[0].midi - 0.12 - 0.22 * Math.abs(q()), v = 0, w = 40 + 14 * q(), off = lateBase + K.time * 0.4 * q(), slow = 0, fast = 0, wait = 0.16 + 0.1 * q(), miss = K.pitch * 0.5 * q();
      for (let k = 0; k < steps; k++) {
        const t = from + k * STEP;
        while (i + 1 < notes.length && t >= notes[i + 1].s - 0.04 + off) { i++; w = 42 + 16 * q(); off = lateBase + K.time * 0.4 * q(); wait = 0.14 + 0.1 * q(); miss = K.pitch * 0.5 * q(); }
        const n = notes[i], since = t - n.s - off, fall = i === notes.length - 1 ? 0.3 * Math.max(0, (t - n.e + 0.05) / 0.2) : 0;
        if (t > first - 0.02) { v += (w * w * (n.midi + miss - fall - m) - 1.6 * w * v) * STEP; m += v * STEP; }
        slow += q() * 0.004 - slow * 0.006; fast += q() * 0.006 - fast * 0.12;
        pit[k] = m + bias + slow + fast;
        vib[k] = n.e - n.s > 0.3 ? Math.min(1, Math.max(0.15, (since - wait) / 0.4)) : 0.15;
        lev[k] = 1;
      } }
    let cur = null, pos = 0, go = 1, old = null, oldPos = 0, oldGo = 1, fade = 0, scale = 1, own1 = 0, phase = r() * 3, wob = 0;
    const FADE = 640;
    // Zur nächsten Stelle oder Aufnahme springen, ohne dass die Schwingung bricht
    const jump = (clip, goNew) => {
      const per = RATE / (440 * 2 ** ((clip.m - 69) / 12)), lo = Math.max(2, Math.floor(clip.n * 0.03)), room = Math.max(1, clip.n * 0.35);
      let p0 = lo + ((r() + 1) / 2) * room;
      if (cur) {
        let best = -Infinity, at = p0;
        const L = Math.min(260, Math.floor((cur.n - 4 - pos) / go));
        if (L > 60) for (let o = 0; o < per; o += 2) { let s = 0; for (let j = 0; j < L; j += 6) s += cur.d[(pos + j * go) | 0] * clip.d[(p0 + o + j * goNew) | 0]; if (s > best) { best = s; at = p0 + o; } }
        p0 = at; old = cur; oldPos = pos; oldGo = go; fade = FADE;
      }
      cur = clip; pos = p0; go = goNew;
      const have = vibOf(clip); scale = Math.min(2.2, depth / Math.max(0.03, have)); own1 = Math.max(0, depth - have * scale) * 1.3;
    };
    for (let h = 0; h < spans.length; h++) {
      const S = spans[h], buf = src[h & 1], k0 = Math.max(0, Math.round((S.a - 0.022 - from) * RATE)), k1 = Math.min(len, Math.round((S.b + 0.022 - from) * RATE)), up = h ? Math.min(1408, (k1 - k0) >> 1) : 480, down = h + 1 < spans.length ? Math.min(1408, (k1 - k0) >> 1) : 480;
      let want = NaN, m = 0;
      for (let k = k0; k < k1; k++) {
        if (k === k0 || k % step === 0) {
          const j = Math.min(steps - 1, (k / step) | 0);
          m = pit[j];
          const goal = m - mine;
          // Weit weg von der Aufnahme: eine passendere derselben Person nehmen
          if (k === k0 || (Math.abs(goal - want) > 1.6 && fade <= 0)) { want = goal; const cl = singers.clip(name, S.near, goal); if (cl !== cur || k === k0) jump(cl, 2 ** ((m - cl.m) / 12)); }
          else if (pos > cur.n - 900 * Math.max(1, go) && fade <= 0) jump(cur, go);
          const tr = cur.tr[Math.min(cur.tr.length - 1, (pos / 320) | 0)] / 50;
          wob += ((tr * scale) - wob) * 0.45;
          phase += 2 * Math.PI * rate * STEP;
          const x = m + (wob + own1 * Math.sin(phase)) * vib[j];
          go = 2 ** ((x - cur.m) / 12);
          if (fade > 0) oldGo = 2 ** ((x - old.m) / 12);
          S.shift += m - cur.m; S.count++;
        }
        let y = pos < cur.n - 3 ? read(cur.d, pos) * cur.g : 0;
        pos += go;
        if (fade > 0) { const x = fade / FADE; y = y * (1 - x) + (oldPos < old.n - 3 ? read(old.d, oldPos) * old.g : 0) * x; oldPos += oldGo; fade--; }
        const u = k - k0, d = k1 - k;
        if (u < up) y *= Math.sin((u / up) * 1.5708); if (d < down) y *= Math.sin((d / down) * 1.5708);
        buf[0][k] += y * gl; buf[1][k] += y * gr;
      }
    }
  }

  // 4. Formen: vom aufgenommenen Vokal zur Klangfarbe des Lauts, damit Mitlaute, Übergänge und die übrigen Vokale entstehen
  const tiltOf = singers.tilt, half = M / 2, map = voice.map(2 ** (K.size / 12) * ({ soprano: 1.17, alto: 1.1, tenor: 1, basso: 0.95 }[phrase.voice] || 1) * (K.sex === 'm' ? 0.95 : 1)), flat = voice.map(1);
  const pitchAt = (t) => { let i = notes.length - 1; while (i && notes[i].s > t + 0.02) i--; return 440 * 2 ** ((notes[i].midi - 69) / 12); };
  // Liegt der Ton höher als die erste Resonanz des Vokals (hohes „ie“), öffnen Sänger den Mund weiter: Resonanz auf den Ton ziehen
  const open = (row, f0) => { const top = Math.ceil(map[Math.min(half, Math.round((f0 * 1.2 * M) / RATE))]); let m = -200; for (let k = 2; k <= top; k++) m = Math.max(m, row[k]); for (let k = 2; k <= top; k++) row[k] = m; };
  for (let f = 0; f < frames; f++) if (voiced[f]) open(env.subarray(f * W, f * W + B), pitchAt(from + f * HOP));
  const total = (at, f0) => { let p = 0; for (let hz = f0; hz < 5000; hz += f0) p += 10 ** (at(Math.round((hz * M) / RATE)) / 10); return 10 * Math.log10(p + 1e-12); };
  const refs = spans.map((S) => {
    const u = new Float32Array(W), v = new Float32Array(W), ref = new Float32Array(B), E = singers.env[S.near], shift = S.shift / Math.max(1, S.count), f0 = pitchAt((S.t0 + S.t1) / 2);
    voice.frame(S.U, S.U.n - 1, u); voice.frame(S.V, 0, v);
    for (let i = 0; i < B; i++) ref[i] = (u[i] + v[i]) / 2;
    open(ref, f0);
    // Klangfarbe der Aufnahme, wie sie gespielt wird (played), und wie sie bei der gewünschten Stimmgröße wäre (want)
    const row = (st) => Float32Array.from({ length: half + 1 }, (_, i) => { const q = voice.place((i * RATE) / M / 2 ** (st / 12)), j = Math.floor(q); return E[j] + (E[j + 1] - E[j]) * (q - j); }), played = row(shift), want = Math.abs(shift - size) > 0.8 ? row(size) : played;
    const lift = total((i) => want[i], f0) - total((i) => { const q = map[i], j = Math.floor(q); return ref[j] + (ref[j + 1] - ref[j]) * (q - j); }, f0);
    return { ref, played, want, lift: lift - (S.ph === 'm' ? 4 : 0), full: total((i) => want[i], f0), f0, hold: S.ph === HOME[S.near] || S.ph === 'a' ? TUNE.clear * (S.ph === 'E' || S.ph === 'o' ? TUNE.narrow : 1) : S.ph === 'm' ? 1 : TUNE.colour };
  });
  // Rauschanteil je Bild und Frequenz
  const zone = Float32Array.from({ length: half + 1 }, (_, i) => { const hz = (i * RATE) / M; return hz < 750 ? 0 : hz < 2500 ? (hz - 750) / 1750 : hz < 4750 ? 1 + (hz - 2500) / 2250 : hz < 8500 ? 2 + (hz - 4750) / 3750 : 2.999; });
  const noisy = (f, i) => { if (!voiced[f]) return 1; const y = zone[i], j = Math.floor(y), o = f * W + B + j; return env[o] + (env[o + 1] - env[o]) * (y - j); };
  const bell = Float64Array.from({ length: M }, (_, i) => (i < 640 ? Math.sin((Math.PI * (i + 0.5)) / 640) ** 2 : 0)), hop = 320, win = 640;
  const nr = new Float64Array(M), ni = new Float64Array(M), sr = new Float64Array(M), si = new Float64Array(M), gain = new Float32Array(half + 1), hn = new Float32Array(half + 1), D = new Float32Array(B);
  // Pegel der Laute in stimme.bin: Rauschen richtet sich nach dem Vokal daneben
  const vowelLevel = spans.map((_, k) => { let p = 0; for (let hz = 200; hz < 5000; hz += 200) { const q = voice.place(hz), j = Math.floor(q); p += 10 ** (refs[k].ref[j] / 10); } return Math.sqrt((2 * 200 * p) / 22050); });
  const mix = (i0) => { for (let i = 0; i < M; i++) { const k = i0 + (i < 832 ? i : i - M); if (k >= 0 && k < len) { out[0][k] += nr[i] / M; out[1][k] += ni[i] / M; } } };
  for (let f = 0, h = 0; f < frames; f++) {
    const t = from + f * HOP, at0 = f * hop - hop, e = f * W;
    while (h + 1 < spans.length && t > spans[h].b) h++;
    if (env[e] < -99 && env[e + 5] < -99) continue;
    const db = 20 * Math.log10(Math.max(0.02, amp[f])), press = Math.max(-1.2, Math.min(1, (db + 4) / 12)) * TUNE.tilt;
    for (const L of [h - 1, h, h + 1]) {
      const S = spans[L];
      if (!S || t < S.a - 0.035 || t > S.b + 0.035) continue;
      if (!voiced[f]) continue;
      const { played, want, lift, hold, full, f0 } = refs[L], w = hold + (1 - hold) * form[f], boost = amp[f] * (1 + (TUNE.cons - 1) * (soft[f] ? 0 : 1)), src2 = src[L & 1];
      for (let i = 0; i < B; i++) D[i] = env[e + i];
      // Resonanzen der Mitlaute deutlicher zeichnen
      if (TUNE.sharp) for (let i = 0; i < B; i++) { let m = 0, c = 0; for (let j = Math.max(0, i - 4); j <= Math.min(B - 1, i + 4); j++) { m += env[e + j]; c++; } D[i] += TUNE.sharp * form[f] * (env[e + i] - m / c); }
      for (let i = 0; i <= half; i++) {
        const hz = (i * RATE) / M, p = map[i], j = Math.floor(p);
        let d = Math.max(-50, Math.min(14, want[i] + (D[j] + (D[j + 1] - D[j]) * (p - j) + lift - want[i]) * w - played[i]));
        const tj = flat[i], ti = Math.floor(tj); d += (tiltOf[ti] + (tiltOf[ti + 1] - tiltOf[ti]) * (tj - ti)) * press;
        if (w > 0.3) d += 10 * Math.log10(1 - noisy(f, i) * 0.98) * form[f];
        if (hz > 2500) d += K.bright;
        if (hz < 70) d -= (70 - hz) * 0.4;
        gain[i] = d;
      }
      // Mitlaute nicht lauter als der Vokal daneben
      const over = w > 0.3 ? Math.max(0, total((i) => played[i] + gain[i], f0) - full - TUNE.cap) * form[f] : 0;
      for (let i = 0; i <= half; i++) gain[i] = 10 ** ((gain[i] - over) / 20) * boost;
      for (let i = 0; i < M; i++) { const w = bell[i], k = at0 + i; if (w && k >= 0 && k < len) { sr[i] = src2[0][k] * w; si[i] = src2[1][k] * w; } else sr[i] = si[i] = 0; }
      // links im Realteil, rechts im Imaginärteil: Der Filter ist reell, beide bleiben getrennt
      fftM(sr, si);
      for (let i = 0; i < M; i++) { const g = gain[i <= half ? i : M - i]; nr[i] = sr[i] * g; ni[i] = -si[i] * g; }
      fftM(nr, ni); for (let i = 0; i < M; i++) ni[i] = -ni[i];
      mix(at0);
    }
    // Rauschen: Zischlaute, Hauch
    const airy = held[f] ? 0.1 * K.air * br : 1;
    if (airy < 0.02) continue;
    const n0 = crew > 6 ? 1 : 0, vl = vowelLevel[h], g = ((amp[f] * LEVEL * crew ** 0.12) / vl) * (voiced[f] ? 0.8 : TUNE.noise) * airy;
    for (let i = 0; i <= half; i++) {
      const hz = (i * RATE) / M, p = flat[i], j = Math.floor(p), x = p - j;
      let s = 0;
      for (let z = -n0; z <= n0; z++) { // ein großer Chor zischt nicht ganz gleichzeitig
        const o = Math.max(0, Math.min(frames - 1, f + z));
        s += 10 ** ((env[o * W + j] * (1 - x) + env[o * W + j + 1] * x) / 20) * Math.sqrt(noisy(o, i));
      }
      hn[i] = (s / (2 * n0 + 1)) * g * (hz < 120 ? 0 : hz > 11000 ? Math.max(0, 1 - (hz - 11000) / 4000) : 1);
    }
    // Zischlaute nicht lauter als die Vokale
    let e2 = 0;
    for (let i = 0; i <= half; i++) e2 += hn[i] * hn[i];
    const top = (TUNE.hiss * LEVEL * amp[f] * crew ** 0.12) / Math.sqrt(e2 / half + 1e-20);
    if (top < 1) for (let i = 0; i <= half; i++) hn[i] *= top;
    for (let i = 0; i < M; i++) { const w = bell[i], x = i < win ? rnd() * 1.73 : 0, y = i < win ? rnd() * 1.73 : 0, near = crew > 1 ? 0.7 : 1; nr[i] = w * x; ni[i] = w * (near * x + Math.sqrt(1 - near * near) * y); }
    fftM(nr, ni);
    for (let i = 0; i < M; i++) { const v = hn[i <= half ? i : M - i]; nr[i] *= v; ni[i] *= -v; }
    fftM(nr, ni); for (let i = 0; i < M; i++) ni[i] = -ni[i];
    mix(at0);
  }

  // 5. Einatmen vor der Phrase, ganz leise
  if (from < first - 0.1 && br > 0.02) {
    const u = voice.unit('h', [...notes[0].ph].find(isVowel) || 'a'), h = new Float32Array(W), n = Math.round((BREATHE - 0.04) * RATE);
    voice.frame(u, Math.max(0, u.cut - 2), h);
    const w = new Float32Array(half + 1);
    let e = 0;
    for (let i = 0; i <= half; i++) { const hz = (i * RATE) / M, q = flat[i], j = Math.floor(q); w[i] = hz < 300 || hz > 13000 ? 0 : 10 ** ((h[j] * (1 - q + j) + h[j + 1] * (q - j)) / 20); e += w[i] * w[i]; }
    for (let f = 0; f * hop < n; f++) {
      const g = (0.0044 * br * Math.sqrt(notes[0].amp) * Math.sin(Math.PI * Math.min(1, (f * hop) / n) ** 1.4) ** 1.3) / Math.sqrt(e / half);
      for (let i = 0; i < M; i++) { nr[i] = i < win ? rnd() * 1.73 * bell[i] : 0; ni[i] = i < win ? rnd() * 1.73 * bell[i] : 0; }
      fftM(nr, ni);
      for (let i = 0; i < M; i++) { const v = w[i <= half ? i : M - i] * g; nr[i] *= v; ni[i] *= -v; }
      fftM(nr, ni); for (let i = 0; i < M; i++) ni[i] = -ni[i];
      mix(f * hop);
    }
  }
  return { data: out.map((x) => x.subarray(0, len)), from };
}
