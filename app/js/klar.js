// Die klare Singstimme: eine einzelne Person, nah und ohne Hall. Sie besteht aus gesprochenen Lauten (klang/sprecher.bin,
// tools/sprecher.py). Nur Tonhöhe und Länge werden verändert: Jede einzelne Schwingung der Aufnahme wird unverändert an
// eine neue Stelle gesetzt. So bleiben Mitlaute und Klangfarbe wie beim Sprechen. Läuft im Worker und in Node.
import { VOWELS } from './laute.js';
import { RATE, Singers, Voice, dice, hash, loudness, plan, sing } from './singen.js';

// Für Chorarten mit kleineren oder größeren Stimmen, in Halbtönen
const LIKE = { kinder: { soprano: 2, alto: 2, tenor: 4, basso: 4 }, jugend: { soprano: 0.8, alto: 0.8, tenor: 0.8, basso: 0.5 }, frauen: { tenor: 1.8, basso: 2.8 }, maenner: { soprano: -2.8, alto: -2.6 } };
const FRAME = 320, LEVEL = 0.092, isVowel = (p) => VOWELS.includes(p);
// size: Stimmgröße in Halbtönen (höher = kleinerer Mundraum), vib: Vibrato in Halbtönen
export const WHO = { soprano: { size: 3.6, vib: 0.18 }, alto: { size: 3, vib: 0.16 }, tenor: { size: 1, vib: 0.17 }, basso: { size: -0.7, vib: 0.14 } };
// drift: wie schnell lange Vokale durch die Aufnahme wandern, breath: Hauch, speed: Dauer der Mitlaute, level: wie gleichmäßig laut die Vokale sind, hiss: Stärke stimmloser Laute, bright: Glanz bei lauten Tönen
export const CLEAR = { drift: 0.3, breath: 0.25, speed: 1.3, level: 0.75, hiss: 0.85, bright: 1 };

// Aufnahmen einer Person: jede Lautverbindung und jeder lange Vokal mit den Marken der Schwingungen
export class Speaker {
  constructor({ head, track, pcm, shift = 0 }) {
    this.pcm = pcm; this.pad = head.pad; this.gain = head.gain / 32768; this.units = new Map(); this.holds = new Map();
    let k = 0;
    for (const [name, at, n, c, m] of head.units) {
      const marks = new Float64Array(m);
      for (let i = 0, x = at + shift; i < m; i++) marks[i] = x += track[k++] / 4;
      const u = { name, at: at + shift, len: n, marks, n: (n - 2 * head.pad) / FRAME + 1, cut: c / FRAME };
      (name.length > 1 ? this.units : this.holds).set(name, u);
    }
  }
  unit(a, b) { return this.units.get(a + b) || this.units.get('_' + b) || null; }
}

// phrase wie bei sing() in singen.js. Liefert { data: [links, rechts], from }.
export function singClear(speaker, phrase) {
  const notes = phrase.notes, W = WHO[phrase.voice] || WHO.alto, size = W.size + (LIKE[phrase.kind]?.[phrase.voice] || 0), vi = (phrase.vi ?? 0.5) * 2, br = (phrase.br ?? 0.5) * 2;
  const { segs, vows, first, from, to } = plan(speaker, notes, !!phrase.breath, phrase.vow || 'A', CLEAR.speed);
  const len = Math.ceil((to - from) * RATE), out = new Float32Array(len), d = speaker.pcm, lo = 2, hi = d.length - 4;
  const r = dice(hash(phrase.voice) * 7 + Math.round(notes[0].midi * 977 + notes.length * 131 + notes[0].e * 1000));
  for (let i = 0; i < 4; i++) r();
  const read = (p) => { const i = p | 0, t = p - i, a = d[i - 1], b = d[i], c = d[i + 1], e = d[i + 2]; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - e + t * (3 * (b - c) + e - a))); };

  // Tonhöhe alle 2,5 ms: federnd zum nächsten Ton, ein wenig lebendig, Vibrato erst auf längeren Tönen
  const STEP = 0.0025, steps = Math.ceil((to - from) / STEP) + 2, pit = new Float32Array(steps);
  {
    let i = 0, m = notes[0].midi - 0.5 - 0.3 * Math.abs(r()), v = 0, w = 48, slow = 0, fast = 0, wait = 0.22, phase = r() * 3, rate = 5.3 + 0.3 * r(), miss = 0;
    for (let k = 0; k < steps; k++) {
      const t = from + k * STEP;
      while (i + 1 < notes.length && t >= notes[i + 1].s - 0.035) { i++; w = 48 + 12 * r(); wait = 0.22 + 0.08 * r(); miss = 0.05 * r(); }
      const n = notes[i], fall = i === notes.length - 1 ? 0.35 * Math.max(0, (t - n.e + 0.05) / 0.2) : 0;
      if (t > first - 0.02) { v += (w * w * (n.midi + miss - fall - m) - 1.5 * w * v) * STEP; m += v * STEP; }
      slow += r() * 0.006 - slow * 0.008; fast += r() * 0.012 - fast * 0.1;
      phase += 2 * Math.PI * (rate + slow) * STEP;
      const grow = n.e - n.s > 0.35 ? Math.max(0, Math.min(1, (t - n.s - wait) / 0.45)) : 0;
      pit[k] = m + slow + fast + W.vib * vi * grow * Math.sin(phase);
    }
  }
  const pitch = (t) => pit[Math.max(0, Math.min(steps - 1, Math.round((t - from) / STEP)))];

  // Welche Stelle welcher Aufnahme klingt zur Zeit t? Lange Vokale laufen in der lang gehaltenen Aufnahme hin und her.
  let k = 0;
  const holdPos = new Map();
  const place = (g, f) => g.at + speaker.pad + f * FRAME;
  const where = (t, list) => {
    while (k > 0 && t < segs[k].t0) k--;
    while (k + 1 < segs.length && t >= segs[k].t1) k++;
    const g = segs[k], x = Math.max(0, Math.min(1, (t - g.t0) / Math.max(1e-4, g.t1 - g.t0)));
    list.length = 0;
    if (t < segs[0].t0 - 0.004) return g;
    if (!g.v) { list.push([g.u, place(g.u, g.f0 + (g.f1 - g.f0) * x), 1]); return g; }
    const H = speaker.holds.get(g.ph) || speaker.holds.get('x'), dur = g.t1 - g.t0, fade = Math.min(0.09, dur / 2), a = Math.max(0, 1 - (t - g.t0) / fade), b = Math.max(0, 1 - (g.t1 - t) / fade);
    let q = holdPos.get(g);
    if (!q) holdPos.set(g, (q = { p: H.at + speaker.pad + ((r() + 1) / 2) * (H.len - 2 * speaker.pad) * 0.5, dir: 1, t }));
    q.p += q.dir * (t - q.t) * RATE * CLEAR.drift; q.t = t;
    const h0 = H.at + speaker.pad, h1 = H.at + H.len - speaker.pad;
    if (q.p > h1) { q.p = h1; q.dir = -1; } else if (q.p < h0) { q.p = h0; q.dir = 1; }
    const ease = (z) => z * z * (3 - 2 * z), wa = ease(a), wb = ease(b);
    if (wa > 0) list.push([g.u, place(g.u, g.u.n - 1), wa]);
    if (wb > 0) list.push([g.v, place(g.v, 0), wb]);
    if (1 - wa - wb > 0) list.push([H, q.p, 1 - wa - wb]);
    return g;
  };
  // Schwingung an der Stelle p: Nummer der Marke davor, -1 = stimmlos
  const find = (m, p) => { let a = 0, b = m.length - 1; if (b < 1) return -1; while (b - a > 1) { const c = (a + b) >> 1; if (m[c] <= p) a = c; else b = c; } return p > m[b] ? b : a; };
  const period = (m, i) => Math.min(i > 0 ? m[i] - m[i - 1] : 1e9, i + 1 < m.length ? m[i + 1] - m[i] : 1e9);
  const voiced = (u, p) => { const m = u.marks, i = find(m, p); if (i < 0) return -1; const P = period(m, i); if (P > 700) return -1; return p < m[i] - P * 0.8 || p > m[i] + P * 1.2 ? -1 : i; };

  // 1. Stimmhaftes: Schwingung für Schwingung an die neue Tonhöhe setzen, jede ein weicher Übergang zwischen zwei Nachbarn
  const list = [];
  const air = new Float32Array(len), grain = (u, i, at, T, step, w, to = out) => {
    const c = u.marks[i], P = period(u.marks, i), half = P / step, g = w * Math.sqrt(T / P) * speaker.gain, k0 = Math.max(0, Math.ceil(at - half)), k1 = Math.min(len - 1, Math.floor(at + half));
    for (let q = k0; q <= k1; q++) { const x = (q - at) / half, y = c + (q - at) * step; if (y > lo && y < hi) to[q] += g * (0.5 + 0.5 * Math.cos(Math.PI * x)) * read(y); }
  };
  for (let t = Math.max(from, first - 0.01) + 0.001; t < to - 0.012;) {
    const m = pitch(t), T = RATE / (440 * 2 ** ((m - 69) / 12)), at = (t - from) * RATE, step = 2 ** ((size + Math.max(0, m - 70) * 0.12) / 12);
    where(t, list);
    for (const [u, p, w] of list) {
      const i = voiced(u, p);
      if (i < 0) continue;
      const a = u.marks[i], b = u.marks[i + 1], x = b - a < period(u.marks, i) * 1.4 ? Math.max(0, Math.min(1, (p - a) / (b - a))) : 0;
      grain(u, i, at, T, step, w * (1 - x));
      if (x > 0) grain(u, i + 1, at, T, step, w * x);
      // Hauch: dieselbe Klangfarbe geflüstert, in hohen Lagen mehr. Sonst hört man dort kaum, welcher Vokal es ist
      const h = CLEAR.breath * br * Math.max(0.4, Math.min(1.6, (m - 45) / 18));
      if (h > 0) grain(u, i, at + r() * T, T, step * (1 + 0.03 * r()), w * h * (r() > 0 ? 1 : -1), air);
    }
    t += T / RATE;
  }
  // Hauch nur in den Höhen, unten bliebe er als Heiserkeit hängen
  for (let i = 0, a = 0, b = 0; i < len; i++) { a += 0.3 * (air[i] - a); const x = air[i] - a; b += 0.3 * (x - b); out[i] += x - b; }
  // 2. Stimmloses: Zischen, Hauchen und Plopp-Laute im gleichen Zeitmaß übernehmen
  k = 0;
  const HOP = 128;
  for (let at = 0; at < len; at += HOP) {
    where(from + at / RATE, list);
    if (list.length !== 1) continue;
    const [u, p] = list[0];
    if (voiced(u, p) >= 0) continue;
    for (let q = -HOP; q < HOP; q++) { const z = at + q, y = (p + q) | 0; if (z >= 0 && z < len && y > lo && y < hi) out[z] += speaker.gain * CLEAR.hiss * (0.5 + 0.5 * Math.cos((Math.PI * q) / HOP)) * d[y]; }
  }

  // 3. Lautstärke: Vokale gleichmäßig, dann die Zeichen aus den Noten
  const frames = Math.ceil((to - from) * 100) + 1, amp = loudness(notes, from, frames);
  const want = vows.map((v) => { const a = Math.max(0, Math.round((v.t0 - from) * RATE)), b = Math.min(len, Math.round((v.t1 - from) * RATE)); let e = 0; for (let i = a; i < b; i++) e += out[i] * out[i]; return { t: (v.t0 + v.t1) / 2, g: Math.max(0.35, Math.min(3, (0.1 / Math.sqrt(e / Math.max(1, b - a) + 1e-9)) ** CLEAR.level)) }; });
  let h = 0, lp = 0;
  for (let i = 0; i < len; i++) {
    const t = from + i / RATE, f = i / FRAME, j = Math.min(frames - 2, f | 0);
    while (h + 1 < want.length && t > want[h + 1].t) h++;
    const A = want[h], B = want[h + 1], x = B ? Math.max(0, Math.min(1, (t - A.t) / (B.t - A.t))) : 0, g = B ? A.g * (1 - x) + B.g * x : A.g, a = amp[j] + (amp[j + 1] - amp[j]) * (f - j);
    // Kräftiger gesungen klingt es auch heller
    lp += 0.35 * (out[i] - lp);
    out[i] = (out[i] + (out[i] - lp) * 0.5 * CLEAR.bright * Math.max(-0.5, Math.min(1, a - 0.3))) * g * a * ((LEVEL * (phrase.clear || 1)) / 0.1);
  }
  // 4. Einatmen, ganz leise
  if (from < first - 0.1 && br > 0.02) {
    const u = speaker.unit('_', 'h') || speaker.unit('h', 'a'), a = u.at + speaker.pad + u.cut * FRAME, span = Math.max(400, Math.min(1600, (u.n - 1 - u.cut) * FRAME * 0.7)), n = Math.round((first - from - 0.04) * RATE);
    for (let at = 0; at < n; at += 200) { const c = a + ((r() + 1) / 2) * span; for (let q = -400; q < 400; q++) { const z = at + q, y = (c + q) | 0; if (z >= 0 && z < n && y > lo && y < hi) out[z] += 0.1 * br * Math.sqrt(notes[0].amp) * Math.sin((Math.PI * z) / n) ** 1.5 * speaker.gain * (0.5 + 0.5 * Math.cos((Math.PI * q) / 400)) * d[y]; } }
  }
  return { data: [out, out], from };
}

// Eine Hilfskraft: singt entweder als klare Einzelstimme (ohne db) oder als Chor
export function singer(db, data) {
  if (!db) { const who = new Speaker(data); return (phrase) => singClear(who, phrase); }
  const voice = new Voice(db), crew = new Singers(data);
  return (phrase) => sing(voice, crew, phrase);
}
