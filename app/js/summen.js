// Summen → Noten. Rechnet nur mit Zahlen, ohne Mikrofon und Oberfläche, damit alles ohne Browser prüfbar ist.
//   track(x)            Tonhöhe, Lautstärke und Klangwechsel alle 10 ms
//   findNotes(track)    einzelne Töne mit Anfang, Ende und Höhe
//   fitRhythm(notes)    Tempo finden und jeden Ton auf Zählzeiten setzen
//   findHits(x)         Beatbox und Klatschen → Schläge für das Schlagzeug

export const RATE = 16000, HOP = 160, WIN = 1024;
const LAG_MAX = 228, LAG_MIN = 7; // 70 Hz bis etwa 2300 Hz: tiefes Brummen bis Pfeifen
const midiOf = (hz) => 69 + 12 * Math.log2(hz / 440);
const median = (a) => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (n % 2 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2) : 0; };

// Auf 16 kHz umrechnen (mit Tiefpass, sonst entstehen falsche Töne)
export function to16k(x, rate) {
  if (rate === RATE) return x;
  const step = rate / RATE, n = Math.floor(x.length / step), y = new Float32Array(n), R = Math.ceil(8 * Math.max(1, step)), cut = Math.min(1, 1 / step) * 0.94, K = 64, tab = [];
  for (let k = 0; k <= K; k++) { // gefensterter Sinus für jede Lage zwischen zwei Abtastwerten
    const h = new Float32Array(2 * R), f = k / K;
    let sum = 0;
    for (let i = 0; i < 2 * R; i++) { const d = i - R + 1 - f, a = Math.PI * d * cut, w = Math.abs(d) < R ? 0.5 + 0.5 * Math.cos((Math.PI * d) / R) : 0; h[i] = (Math.abs(a) < 1e-6 ? 1 : Math.sin(a) / a) * w; sum += h[i]; }
    for (let i = 0; i < 2 * R; i++) h[i] /= sum;
    tab.push(h);
  }
  for (let i = 0; i < n; i++) {
    const p = i * step, a = Math.floor(p), h = tab[Math.round((p - a) * K)], from = a - R + 1;
    let s = 0;
    for (let k = Math.max(0, -from), z = Math.min(2 * R, x.length - from); k < z; k++) s += x[from + k] * h[k];
    y[i] = s;
  }
  return y;
}

// ---------- Tonhöhe ----------
// YIN: Bei welchem Versatz sieht die Welle sich selbst am ähnlichsten? Liefert Kandidaten [{ m, bad }], bad 0…1
const diff = new Float64Array(LAG_MAX + 2);
export function pitchAt(x, at) {
  const W = WIN - LAG_MAX;
  if (at < 0 || at + WIN + 1 >= x.length) return [];
  let run = 0;
  diff[0] = 1;
  for (let lag = 1; lag <= LAG_MAX + 1; lag++) {
    let s = 0;
    for (let i = at, e = at + W; i < e; i += 2) { const d = x[i] - x[i + lag]; s += d * d; }
    run += s;
    diff[lag] = run ? (s * lag) / run : 1;
  }
  const out = [];
  for (let lag = LAG_MIN; lag <= LAG_MAX; lag++) {
    const a = diff[lag - 1], b = diff[lag], c = diff[lag + 1];
    if (b > a || b >= c || b > 0.5) continue;
    const q = a - 2 * b + c, off = q > 1e-12 ? (a - c) / (2 * q) : 0;
    out.push({ m: midiOf(RATE / (lag + off)), bad: Math.max(0, b - ((a - c) * off) / 4) });
  }
  if (out.length < 2) return out;
  const least = Math.min(...out.map((p) => p.bad)), first = out.find((p) => p.bad < least + 0.09); // out ist nach Versatz sortiert: Der kürzeste gute ist fast immer der Ton
  return [first, ...out.filter((p) => p !== first).sort((p, q) => p.bad - q.bad).slice(0, 4)];
}
export const level = (x, at, n = 480) => { let s = 0, c = 0; for (let i = Math.max(0, at); i < Math.min(x.length, at + n); i++) { s += x[i] * x[i]; c++; } return 10 * Math.log10(s / Math.max(1, c) + 1e-10); };

export function track(x, progress) {
  const n = Math.max(0, Math.floor((x.length - WIN) / HOP)), db = new Float32Array(n), cands = [];
  for (let i = 0; i < n; i++) db[i] = level(x, i * HOP + (WIN - LAG_MAX) / 2 - 240);
  const sorted = [...db].sort((a, b) => a - b), floor = sorted[Math.floor(n * 0.08)] ?? -90, top = sorted[Math.floor(n * 0.95)] ?? -90;
  const gate = Math.max(-62, Math.min(top - 14, Math.max(floor + 8, top - 34)));
  for (let i = 0; i < n; i++) { cands.push(db[i] > gate ? pitchAt(x, i * HOP) : []); if (progress && i % 400 === 0) progress(i / n); }
  // Der wahrscheinlichste Weg durch alle Kandidaten: kleine Schritte sind billig, Oktavsprünge teuer
  const NONE = { m: 0, bad: 0.34 }, back = [];
  let prev = [{ c: NONE, cost: 0 }];
  for (let i = 0; i < n; i++) {
    const now = [NONE, ...cands[i]].map((c) => {
      let best = Infinity, from = 0;
      const lowest = c.m ? 0.0007 * (128 - c.m) * -1 + 0.05 : 0; // bei Gleichstand den höheren Ton (kürzester Versatz), sonst entstehen Unter-Oktaven
      prev.forEach((p, k) => {
        const jump = !c.m && !p.c.m ? 0 : !c.m || !p.c.m ? 0.18 : Math.min(0.9, Math.abs(c.m - p.c.m) * 0.09 + (Math.abs(Math.abs(c.m - p.c.m) - 12) < 0.6 ? 0.35 : 0));
        if (p.cost + jump < best) { best = p.cost + jump; from = k; }
      });
      return { c, cost: best + c.bad + (c.m ? 0.05 - lowest : 0), from };
    });
    back.push(now);
    prev = now;
  }
  const m = new Float32Array(n), clear = new Float32Array(n);
  let k = prev.reduce((b, p, i) => (p.cost < prev[b].cost ? i : b), 0);
  for (let i = n - 1; i >= 0; i--) { const s = back[i][k]; m[i] = s.c.m; clear[i] = s.c.m ? 1 - s.c.bad : 0; k = s.from; }
  return { n, m, db, clear, gate, top, hop: HOP / RATE };
}

// ---------- Einzelne Töne ----------
// Gestimmt wird nach dem Sänger: Wer durchgehend etwas zu tief summt, bekommt trotzdem die richtigen Noten.
// Viele rutschen beim Summen langsam nach unten oder oben. Gesucht: Abstand zur Stimmung und Drift, bei denen die Töne am besten auf Halbtöne fallen.
function drifting(list) {
  if (!list.length) return () => 0;
  const from = list[0].i, len = Math.max(1, list[list.length - 1].i - from), at = (i) => Math.max(0, Math.min(1, (i - from) / len));
  let best = null;
  for (let d = -1; d <= 1.001; d += 0.1) {
    if (Math.abs(d) > 0.05 && (list.length < 6 || len < 400)) continue;
    const off = tuning(list.map((q) => [q.m - d * at(q.i), q.w]));
    let e = 0, W = 0;
    for (const q of list) { const x = q.m - d * at(q.i) - off, r = x - Math.round(x); e += r * r * q.w; W += q.w; }
    const c = Math.sqrt(e / W) + Math.abs(d) * 0.035;
    if (!best || c < best.c) best = { c, d, off };
  }
  return (i) => best.off + best.d * at(i);
}
function tuning(list) {
  let re = 0, im = 0;
  for (const [m, w] of list) { const a = 2 * Math.PI * m; re += Math.cos(a) * w; im += Math.sin(a) * w; }
  return Math.hypot(re, im) > 1e-9 ? Math.atan2(im, re) / (2 * Math.PI) : 0;
}
const SPLIT = 2.9; // dB: so weit muss die Lautstärke zwischen zwei gleichen Tönen einbrechen
export function findNotes(T, { minLen = 0.09 } = {}) {
  const { n, m, db, hop } = T, sm = new Float32Array(n);
  for (let i = 0; i < n; i++) if (m[i]) { const w = []; for (let k = Math.max(0, i - 3); k <= Math.min(n - 1, i + 3); k++) if (m[k]) w.push(m[k]); sm[i] = median(w); }
  // Kurze Aussetzer mitten im Ton überbrücken
  for (let i = 1; i < n; i++) if (!sm[i] && sm[i - 1]) { let k = i; while (k < n && !sm[k]) k++; if (k < n && k - i <= 3 && Math.abs(sm[k] - sm[i - 1]) < 1.2) for (let q = i; q < k; q++) sm[q] = sm[i - 1]; i = k; }
  // Neuer Anschlag auf demselben Ton: Lautstärke fällt kurz ab („da da da“)
  const cut = new Uint8Array(n), soft = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - 1); k <= Math.min(n - 1, i + 1); k++) { s += db[k]; c++; } soft[i] = s / c; }
  for (let i = 3; i < n - 3; i++) {
    if (!sm[i]) continue;
    let low = true;
    for (let k = i - 4; k <= i + 4; k++) if (k >= 0 && k < n && soft[k] < soft[i]) { low = false; break; }
    if (!low) continue;
    let a = -99, b = -99;
    for (let k = Math.max(0, i - 14); k < i; k++) a = Math.max(a, soft[k]);
    for (let k = i + 1; k <= Math.min(n - 1, i + 14); k++) b = Math.max(b, soft[k]);
    if (Math.min(a - soft[i], (b - soft[i]) * 0.9) > SPLIT) cut[i] = 1;
  }
  const runs = [];
  for (let i = 0; i < n;) {
    if (!sm[i]) { i++; continue; }
    let k = i + 1;
    while (k < n && sm[k] && !cut[k] && Math.abs(sm[k] - sm[k - 1]) < 7) k++;
    if ((k - i) * hop >= 0.05) runs.push([i, k]);
    i = k;
  }
  const pass = (off) => {
    const out = [];
    for (const [a, b] of runs) out.push(...steps(sm, a, b, off, hop));
    return out;
  };
  const mid = (q) => { const len = q.b - q.a, lead = Math.min(Math.floor(len * 0.3), 8), l = []; for (let i = q.a + lead; i < q.b - Math.min(3, Math.floor(len * 0.15)); i++) l.push(sm[i]); return median(l.length ? l : [sm[q.a]]); };
  // Erst grob, daraus die Stimmung, dann fein
  const fit = (l) => drifting(l.filter((q) => q.b - q.a > 8).map((q) => ({ i: (q.a + q.b) / 2, m: mid(q), w: Math.min(40, q.b - q.a) })));
  let off = fit(pass(() => 0));
  off = fit(pass(off));
  let list = pass(off).map((q) => ({ ...q, raw: mid(q) - off((q.a + q.b) / 2) }));
  // Hineinrutschen und Nachrutschen gehören zum Hauptton
  for (let i = 0; i < list.length; i++) {
    const q = list[i], next = list[i + 1], prev = list[i - 1], len = (q.b - q.a) * hop;
    if (next && next.a === q.b && !cut[q.b] && len < 0.13 && (next.b - next.a) * hop > len * 1.3 && Math.abs(next.raw - q.raw) < 3.6) { next.a = q.a; list.splice(i--, 1); continue; }
    if (prev && prev.b === q.a && !cut[q.a] && len < 0.12 && (!next || next.a > q.b + 2)) { prev.b = q.b; list.splice(i--, 1); }
  }
  list = list.filter((q) => (q.b - q.a) * hop >= minLen);
  // Leise Reste (Atmen, Räuspern) weg
  const loud = (q) => { let s = -99; for (let i = q.a; i < q.b; i++) s = Math.max(s, db[i]); return s; }, ref = median(list.map(loud));
  list = list.filter((q) => loud(q) > ref - 20);
  const notes = list.map((q) => ({ s: q.a * hop + 0.03, e: q.b * hop + 0.03, raw: q.raw, midi: Math.round(q.raw), db: loud(q) }));
  const key = findKey(notes);
  for (const q of notes) { // Knapp daneben? Dann zählt der Ton, der zur Tonart passt
    const r = q.raw - Math.round(q.raw), other = Math.round(q.raw) + (r > 0 ? 1 : -1);
    if (Math.abs(r) > 0.27 && key.sure && !inKey(key.ks, Math.round(q.raw)) && inKey(key.ks, other)) q.midi = other;
  }
  return { notes, tune: off(0), key };
}
// Ein Bogen aus gleitenden Tönen → Stufen. Kostet jeder Wechsel etwas, bleiben Vibrato und kleine Schwankungen ein Ton.
function steps(sm, a, b, off, hop) {
  let lo = Infinity, hi = -Infinity;
  for (let i = a; i < b; i++) { lo = Math.min(lo, sm[i]); hi = Math.max(hi, sm[i]); }
  lo = Math.floor(lo) - 3; hi = Math.ceil(hi) + 3;
  const K = hi - lo + 1, SWITCH = 5.2, back = [];
  let cost = new Float64Array(K);
  for (let i = a; i < b; i++) {
    let best = 0;
    for (let k = 1; k < K; k++) if (cost[k] < cost[best]) best = k;
    const now = new Float64Array(K), from = new Int16Array(K);
    for (let k = 0; k < K; k++) {
      const d = Math.min(1.6, Math.abs(sm[i] - off(i) - lo - k)), stay = cost[k], go = cost[best] + SWITCH;
      from[k] = stay <= go ? k : best;
      now[k] = Math.min(stay, go) + (d < 0.35 ? d * 0.4 : d * 1.25 - 0.3);
    }
    back.push(from);
    cost = now;
  }
  let k = 0;
  for (let q = 1; q < K; q++) if (cost[q] < cost[k]) k = q;
  const path = new Int16Array(b - a);
  for (let i = b - a - 1; i >= 0; i--) { path[i] = k; k = back[i][k]; }
  const out = [];
  for (let i = 0; i < path.length;) { let j = i; while (j < path.length && path[j] === path[i]) j++; out.push({ a: a + i, b: a + j }); i = j; }
  return out;
}

// ---------- Tonart ----------
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const KS_OF = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 1: -5, 8: -4, 3: -3, 10: -2, 5: -1 };
export const inKey = (ks, midi) => { const tonic = (((ks * 7) % 12) + 12) % 12; return [0, 2, 4, 5, 7, 9, 11].includes((((midi - tonic) % 12) + 12) % 12); };
// notes: [{ midi, s, e }] → { ks, minor, root, sure }
export function findKey(notes) {
  const h = Array(12).fill(0), pc = (m) => ((m % 12) + 12) % 12;
  for (const q of notes) h[pc(q.midi)] += Math.min(1.2, q.e - q.s) + 0.15;
  if (notes.length) { h[pc(notes[notes.length - 1].midi)] += 0.5; h[pc(notes[0].midi)] += 0.25; }
  const sum = h.reduce((a, b) => a + b, 0), mean = sum / 12, all = [];
  if (!sum) return { ks: 0, minor: false, root: 0, sure: false };
  for (let r = 0; r < 12; r++) for (const [prof, minor] of [[MAJOR, false], [MINOR, true]]) {
    const pm = prof.reduce((a, b) => a + b, 0) / 12;
    let num = 0, x = 0, y = 0;
    for (let i = 0; i < 12; i++) { const a = h[(r + i) % 12] - mean, b = prof[i] - pm; num += a * b; x += a * a; y += b * b; }
    all.push({ root: r, minor, ks: KS_OF[minor ? (r + 3) % 12 : r], score: num / Math.sqrt(x * y || 1) });
  }
  all.sort((a, b) => b.score - a.score);
  const best = all[0], other = all.find((k) => k.ks !== best.ks), out = notes.filter((q) => !inKey(best.ks, q.midi)).length;
  return { ks: best.ks, minor: best.minor, root: best.root, sure: notes.length >= 6 && best.score - other.score > 0.04 && out <= notes.length * 0.2 };
}

// ---------- Rhythmus ----------
// Erlaubte Zählzeiten je Feinheit, in Ticks innerhalb eines Viertels, mit Kosten
export const GRIDS = {
  einfach: [[0, 0]],
  normal: [[0, 0], [240, 0.35]],
  fein: [[0, 0], [240, 0.35], [120, 1.1], [360, 1.1]],
  triolen: [[0, 0], [240, 0.5], [160, 0.75], [320, 0.75]],
};
function quantise(on, beat, grid, hard) {
  // on: Anfänge in Sekunden ab dem ersten Schlag. hard: mit Metronom, dann zählt die absolute Zeit
  const G = GRIDS[grid], sigA = hard ? 0.13 : 0.6, sigR = hard ? 0.3 : 0.12;
  let states = null;
  const trace = [];
  on.forEach((t, i) => {
    const b = t / beat, now = [];
    for (let q = Math.floor(b) - 1; q <= Math.ceil(b) + 1; q++) for (const [g, c] of G) {
      const k = q * 480 + g, p = k / 480;
      if (k < 0 || Math.abs(p - b) > (hard ? 0.55 : 1.05)) continue;
      const own = ((p - b) / sigA) ** 2 + c;
      if (!states) { if (hard || k === 0) now.push({ k, cost: own, from: -1 }); continue; }
      let best = Infinity, from = -1;
      states.forEach((s, j) => {
        if (s.k >= k) return;
        const d = (k - s.k) / 480, want = (t - on[i - 1]) / beat, e = (d - want) / (sigR * Math.max(0.55, Math.min(1.6, want ** 0.6)));
        const mix = (k % 480) % 240 === 120 && (s.k % 480) % 160 === 0 && s.k % 480 ? 2 : (k % 480) % 160 === 0 && k % 480 && Math.floor(s.k / 480) < Math.floor(k / 480) ? 1.5 : 0; // eine Triole mit nur einem Ton ist fast immer ein Achtel
        if (s.cost + Math.min(9, e * e) + mix < best) { best = s.cost + Math.min(9, e * e) + mix; from = j; }
      });
      if (from >= 0) now.push({ k, cost: best + own, from });
    }
    if (!now.length) { const last = states ? Math.min(...states.map((s) => s.k)) : 0, k = Math.max(last + G.length > 1 ? last + 240 : last + 480, Math.round(b) * 480), cand = states ? states.findIndex((s) => s.k < k) : -1; now.push({ k, cost: (states ? states[Math.max(0, cand)].cost : 0) + 12, from: Math.max(states ? 0 : -1, cand) }); }
    trace.push(now);
    states = now;
  });
  let j = states.reduce((b, s, i) => (s.cost < states[b].cost ? i : b), 0);
  const cost = states[j].cost, at = [];
  for (let i = on.length - 1; i >= 0; i--) { at[i] = trace[i][j].k; j = trace[i][j].from; }
  return { at, cost: cost / on.length };
}
// Welches Tempo passt? Der Takt ist frei gesummt, also alles zwischen 55 und 170 versuchen.
// grid 'auto' sucht auch die Feinheit aus: lieber einfache Notenwerte, außer die Töne passen klar besser auf Triolen oder Sechzehntel.
const AUTO = [['normal', 0], ['triolen', 0.2], ['fein', 0.2]];
export function findTempo(on, near = 0, grid = 'auto') {
  if (on.length < 3) return { bpm: near || 100, grid: grid === 'auto' ? 'normal' : grid };
  const rel = on.map((t) => t - on[0]), all = [];
  for (let bpm = 54; bpm <= 176; bpm *= 1.012) {
    for (const [g, more] of grid === 'auto' ? AUTO : [[grid, 0]]) all.push({ bpm, grid: g, cost: quantise(rel, 60 / bpm, g, false).cost + more + 0.55 * Math.log2(bpm / 98) ** 2 - (near && Math.abs(bpm / near - 1) < 0.05 ? 0.12 : 0) });
  }
  return all.sort((a, b) => a.cost - b.cost)[0];
}
// Töne → Ereignisse in Ticks. tempo: feste Zählzeit (mit Metronom, dann ist zero der erste Schlag), sonst wird es gesucht.
export function fitRhythm(notes, { tempo = 0, zero = 0, grid = 'auto', near = 0 } = {}) {
  if (!notes.length) return { bpm: tempo || near || 100, ev: [], grid: 'normal' };
  const hard = !!tempo, start = hard ? zero : notes[0].s, on = notes.map((q) => q.s - start);
  let bpm = tempo;
  if (!hard) ({ bpm, grid } = findTempo(on, near, grid));
  else if (grid === 'auto') grid = AUTO.map(([g, more]) => [g, quantise(on.map((t) => Math.max(0, t)), 60 / bpm, g, true).cost + more]).sort((a, b) => a[1] - b[1])[0][0];
  let beat = 60 / bpm;
  let R = quantise(on.map((t) => Math.max(0, t)), beat, grid, hard);
  if (!hard) for (let i = 0; i < 2 && notes.length > 3; i++) { // Tempo genau nachziehen
    let a = 0, b = 0;
    for (let k = 1; k < on.length; k++) { const d = (R.at[k] - R.at[k - 1]) / 480; if (d > 0 && d <= 4) { a += (on[k] - on[k - 1]) * d; b += d * d; } }
    const now = 60 / (a / b);
    if (!Number.isFinite(now) || Math.abs(now / bpm - 1) > 0.15) break;
    bpm = now; beat = 60 / bpm;
    R = quantise(on, beat, grid, false);
  }
  const least = Math.min(...GRIDS[grid].filter(([g]) => g).map(([g]) => g), 480), ev = [];
  notes.forEach((q, i) => {
    const t = R.at[i], next = R.at[i + 1] ?? Infinity, held = ((q.e - q.s) / beat) * 480, gap = next - t;
    let dur = gap;
    if (gap === Infinity) dur = Math.max(least, Math.round(held / (least < 240 ? 240 : least)) * (least < 240 ? 240 : least));
    else if (held < gap * 0.62 && gap - held > 200) { // hier ist wirklich eine Pause
      const unit = grid === 'einfach' ? 480 : 240, end = Math.ceil((t + held * 1.05 - unit * 0.3) / unit) * unit;
      if (end > t && end < next) dur = end - t;
    }
    ev.push({ t, dur, midi: q.midi, i });
  });
  return { bpm, ev, cost: R.cost, grid };
}

// Mit Metronom gesummt: Mikrofon und Lautsprecher brauchen je nach Gerät unterschiedlich lange. Gesucht ist die Verzögerung, bei der alles am besten auf den Schlag passt.
export function findZero(notes, tempo, zero) {
  let best = null;
  for (let d = -0.04; d <= 0.2; d += 0.01) {
    const c = quantise(notes.map((q) => Math.max(0, q.s - zero - d)), 60 / tempo, 'normal', true).cost + ((d - 0.07) / 0.1) ** 2 * 0.6;
    if (!best || c < best.c) best = { c, d };
  }
  return zero + (best?.d ?? 0);
}

// ---------- Beatbox ----------
// Kurze Geräusche: dumpf → Bassdrum, zischend → Hi-Hat, dazwischen → Snare
export function findHits(x) {
  const N = 512, H = 80, n = Math.floor((x.length - N) / H), e = new Float32Array(Math.max(0, n));
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * H; k < i * H + 160; k++) s += x[k] * x[k]; e[i] = 10 * Math.log10(s / 160 + 1e-9); }
  const top = [...e].sort((a, b) => a - b)[Math.floor(n * 0.985)] ?? -90, out = [];
  let last = -1e9;
  for (let i = 4; i < n - 6; i++) {
    let was = -99, peak = -99;
    for (let k = Math.max(0, i - 6); k < i - 1; k++) was = Math.max(was, e[k]);
    for (let k = i; k < i + 5; k++) peak = Math.max(peak, e[k]);
    if (peak < top - 26 || peak < -55 || peak - was < 9 || i - last < 18) continue;
    last = i;
    out.push({ s: (i * H) / RATE, db: peak, ...tint(x, i * H) });
  }
  if (!out.length) return out;
  // Jeder klingt anders: Grenzen richten sich nach dem, was in der Aufnahme vorkommt
  const c = out.map((h) => h.bright).sort((a, b) => a - b), lo = Math.min(1100, Math.max(420, c[0] * 1.9)), hi = Math.max(2500, Math.min(3900, c[c.length - 1] * 0.72));
  // Snare und Hi-Hat: an der größten Lücke zwischen dumpfer und heller trennen
  let gap = 1.45, cut = hi;
  for (let i = 1; i < c.length; i++) { const mid = Math.sqrt(c[i] * c[i - 1]); if (c[i - 1] > lo && mid > 1400 && mid < 4200 && c[i] / c[i - 1] > gap) { gap = c[i] / c[i - 1]; cut = mid; } }
  for (const h of out) h.midi = h.bright < lo || (h.low > 0.55 && h.bright < 1500) ? 36 : h.bright > cut && h.low < 0.12 ? 42 : 38;
  return out;
}
// Helligkeit (mittlere Frequenz) und Anteil der Tiefen aus vier einfachen Filtern
export function tint(x, at) {
  const n = Math.min(1100, x.length - at), P = [];
  for (let f = 90; f < 7600; f *= 1.32) { // Goertzel an festen Frequenzen
    const w = (2 * Math.PI * f) / RATE, c = 2 * Math.cos(w);
    let a = 0, b = 0;
    for (let i = 0; i < n; i++) { const s = x[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)) + c * a - b; b = a; a = s; }
    P.push([f, (a * a + b * b - c * a * b) * f]);
  }
  const sum = P.reduce((s, p) => s + p[1], 0) || 1;
  return { bright: Math.exp(P.reduce((s, [f, p]) => s + Math.log(f) * p, 0) / sum), low: P.filter(([f]) => f < 320).reduce((s, p) => s + p[1], 0) / sum };
}
