// Summen → Noten. Rechnet nur mit Zahlen, ohne Mikrofon und Oberfläche, damit alles ohne Browser prüfbar ist.
//   track(x)            Tonhöhe, Lautstärke und Klangwechsel alle 10 ms
//   findNotes(track)    einzelne Töne mit Anfang, Ende und Höhe
//   findTapped(track, taps) dasselbe, wenn beim Singen zu jedem Ton getippt wurde: ein Tipp, ein Ton
//   readMelody(notes)   welche Noten und welche Tonart gemeint sind, aus der ganzen Melodie gelesen
//   fitRhythm(notes)    Tempo finden und jeden Ton auf Zählzeiten setzen
//   removeOwn(x, ref)   zieht ab, was die App beim Aufnehmen selbst gespielt hat
//   findHits(x)         Beatbox und Klatschen → Schläge für das Schlagzeug

export const RATE = 16000, HOP = 160, WIN = 1024;
const LAG_MAX = 228, LAG_MIN = 7; // 70 Hz bis etwa 2300 Hz: tiefes Brummen bis Pfeifen
const midiOf = (hz) => 69 + 12 * Math.log2(hz / 440);
const median = (a) => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (n % 2 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2) : 0; };

// Auf 16 kHz umrechnen (mit Tiefpass, sonst entstehen falsche Töne)
// from, to: nur diese Ausgabewerte (fürs Mithören während der Aufnahme)
export function to16k(x, rate, from = 0, to = Math.floor((x.length * RATE) / rate)) {
  if (rate === RATE) return from || to !== x.length ? x.slice(from, to) : x;
  const step = rate / RATE, n = Math.max(0, to - from), y = new Float32Array(n), R = Math.ceil(8 * Math.max(1, step)), cut = Math.min(1, 1 / step) * 0.94, K = 64, tab = [];
  for (let k = 0; k <= K; k++) { // gefensterter Sinus für jede Lage zwischen zwei Abtastwerten
    const h = new Float32Array(2 * R), f = k / K;
    let sum = 0;
    for (let i = 0; i < 2 * R; i++) { const d = i - R + 1 - f, a = Math.PI * d * cut, w = Math.abs(d) < R ? 0.5 + 0.5 * Math.cos((Math.PI * d) / R) : 0; h[i] = (Math.abs(a) < 1e-6 ? 1 : Math.sin(a) / a) * w; sum += h[i]; }
    for (let i = 0; i < 2 * R; i++) h[i] /= sum;
    tab.push(h);
  }
  for (let i = 0; i < n; i++) {
    const p = (i + from) * step, a = Math.floor(p), h = tab[Math.round((p - a) * K)], z0 = a - R + 1;
    let s = 0;
    for (let k = Math.max(0, -z0), z = Math.min(2 * R, x.length - z0); k < z; k++) s += x[z0 + k] * h[k];
    y[i] = s;
  }
  return y;
}

// ---------- Eigenen Klang herausrechnen ----------
// Läuft beim Summen das Metronom oder das Lied über den Lautsprecher, hört das Mikrofon es mit, und daraus würden Noten.
// Die App weiß genau, was sie gespielt hat (ref). Gesucht ist, wie Lautsprecher und Raum daraus das Gehörte machen; das wird abgezogen.
function fft(re, im, back) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = ((back ? 2 : -2) * Math.PI) / len, h = len >> 1, C = new Float64Array(h), D = new Float64Array(h);
    for (let k = 0; k < h; k++) { C[k] = Math.cos(a * k); D[k] = Math.sin(a * k); }
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
      const p = i + k, q = p + h, x = re[q] * C[k] - im[q] * D[k], y = re[q] * D[k] + im[q] * C[k];
      re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y;
    }
  }
  if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
const BLOCK = 16384;
// Summe über i von a[i] · b[i + k] für k = 0 … lags − 1
function correlate(a, b, lags) {
  const N = BLOCK * 2, step = N - lags, R = new Float64Array(N), I = new Float64Array(N);
  for (let at = 0; at < a.length; at += step) {
    const ar = new Float64Array(N), ai = new Float64Array(N), br = new Float64Array(N), bi = new Float64Array(N);
    let any = 0;
    for (let i = 0; i < step && at + i < a.length; i++) { ar[i] = a[at + i]; any += ar[i] * ar[i]; }
    if (any < 1e-9) continue;
    for (let i = 0; i < N && at + i < b.length; i++) br[i] = b[at + i];
    fft(ar, ai); fft(br, bi);
    for (let k = 0; k < N; k++) { R[k] += ar[k] * br[k] + ai[k] * bi[k]; I[k] += ar[k] * bi[k] - ai[k] * br[k]; }
  }
  fft(R, I, true);
  return R.subarray(0, lags);
}
export function removeOwn(x, ref, taps = 2400) {
  const n = Math.min(x.length, ref.length), r = correlate(ref, ref, taps), power = r[0];
  if (power / n < 1e-9) return x;
  const all = correlate(ref, x, 9600); // Lautsprecher und Mikrofon brauchen je nach Gerät bis zu einer halben Sekunde
  let peak = 0;
  for (let k = 1; k < all.length; k++) if (Math.abs(all[k]) > Math.abs(all[peak])) peak = k;
  const lag = Math.max(0, peak - 160), g = correlate(ref.subarray(0, Math.max(0, ref.length - lag)), x.subarray(lag), taps);
  // Kleinste Quadrate mit Levinson
  const h = new Float64Array(taps), f = new Float64Array(taps), old = new Float64Array(taps), r0 = power * 1.0005;
  let err = r0;
  f[0] = 1; h[0] = g[0] / r0;
  for (let i = 1; i < taps; i++) {
    let s = 0, q = 0;
    for (let k = 0; k < i; k++) { s += f[k] * r[i - k]; q += h[k] * r[i - k]; }
    const c = -s / err;
    old.set(f);
    for (let k = 1; k <= i; k++) f[k] = old[k] + c * old[i - k];
    err *= 1 - c * c;
    if (!(err > power * 1e-9)) break;
    const w = (g[i] - q) / err;
    for (let k = 0; k <= i; k++) h[k] += w * f[i - k];
  }
  // h auf ref anwenden und abziehen
  const N = BLOCK * 2, step = N - taps, hr = new Float64Array(N), hi = new Float64Array(N), out = Float32Array.from(x);
  hr.set(h); fft(hr, hi);
  for (let at = 0; at < ref.length; at += step) {
    const a = new Float64Array(N), b = new Float64Array(N);
    for (let i = 0; i < step && at + i < ref.length; i++) a[i] = ref[at + i];
    fft(a, b);
    for (let k = 0; k < N; k++) { const p = a[k] * hr[k] - b[k] * hi[k]; b[k] = a[k] * hi[k] + b[k] * hr[k]; a[k] = p; }
    fft(a, b, true);
    for (let i = 0; i < N && lag + at + i < out.length; i++) out[lag + at + i] -= a[i];
  }
  let was = 0, now = 0;
  for (let i = 0; i < x.length; i++) { was += x[i] * x[i]; now += out[i] * out[i]; }
  return now < was ? out : x;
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

// Alle Kandidaten für Tonhöhen, alle 10 ms. T: weiterrechnen, wo der letzte Aufruf aufgehört hat
export function listen(x, T = { db: [], cands: [] }) {
  const n = Math.max(0, Math.floor((x.length - WIN) / HOP));
  for (let i = T.db.length; i < n; i++) {
    const db = level(x, i * HOP + (WIN - LAG_MAX) / 2 - 240);
    T.db.push(db);
    T.cands.push(db > -62 ? pitchAt(x, i * HOP) : []);
  }
  return T;
}
export const track = (x) => trace(listen(x));
// Der wahrscheinlichste Weg durch alle Kandidaten: kleine Schritte sind billig, Oktavsprünge teuer.
// Danach noch zweimal mit dem Wissen, in welcher Lage hier gesungen wird. Sonst rutscht bei tiefen Stimmen ein Ton leicht eine Oktave nach unten.
export function trace({ db: list, cands }) {
  const n = list.length, db = Float32Array.from(list), sorted = [...db].sort((a, b) => a - b), floor = sorted[Math.floor(n * 0.08)] ?? -90, top = sorted[Math.floor(n * 0.95)] ?? -90;
  const gate = Math.max(-62, Math.min(top - 14, Math.max(floor + 8, top - 34)));
  let way = walk(cands, db, gate, null);
  for (let z = 0; z < 2; z++) way = walk(cands, db, gate, around(way));
  return { n, ...way, db, gate, top, hop: HOP / RATE };
}
// Mittlere Lage der Stimme um jede Stelle herum (3 s) und im Ganzen
function around({ m, clear }) {
  const n = m.length, ref = new Float32Array(n), all = [];
  for (let i = 0; i < n; i++) if (m[i] && clear[i] > 0.7) all.push(m[i]);
  const mid = median(all);
  for (let i = 0; i < n; i += 10) {
    const w = [];
    for (let k = Math.max(0, i - 150); k < Math.min(n, i + 150); k += 2) if (m[k] && clear[k] > 0.7) w.push(m[k]);
    ref.fill(w.length > 15 ? median(w) * 0.6 + mid * 0.4 : mid, i, Math.min(n, i + 10));
  }
  return ref;
}
function walk(cands, db, gate, ref) {
  const n = cands.length, NONE = { m: 0, bad: 0.34 }, back = [];
  let prev = [{ c: NONE, cost: 0 }];
  for (let i = 0; i < n; i++) {
    const now = [NONE, ...(db[i] > gate ? cands[i] : [])].map((c) => {
      let best = Infinity, from = 0;
      const own = c.m ? 0.0007 * (128 - c.m) + (ref?.[i] ? Math.min(0.7, Math.max(0, ref[i] - c.m - 7, c.m - ref[i] - 9) * 0.12) : 0) : 0; // bei Gleichstand den höheren Ton, sonst entstehen Unter-Oktaven
      prev.forEach((p, k) => {
        const jump = !c.m && !p.c.m ? 0 : !c.m || !p.c.m ? 0.18 : Math.min(0.9, Math.abs(c.m - p.c.m) * 0.09 + (Math.abs(Math.abs(c.m - p.c.m) - 12) < 0.6 ? 0.35 : 0));
        if (p.cost + jump < best) { best = p.cost + jump; from = k; }
      });
      return { c, cost: best + c.bad + own, from };
    });
    back.push(now);
    prev = now;
  }
  const m = new Float32Array(n), clear = new Float32Array(n);
  let k = prev.reduce((b, p, i) => (p.cost < prev[b].cost ? i : b), 0);
  for (let i = n - 1; i >= 0; i--) { const s = back[i][k]; m[i] = s.c.m; clear[i] = s.c.m ? 1 - s.c.bad : 0; k = s.from; }
  return { m, clear };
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
// Regler „Weniger Töne … Mehr Töne“: Wie deutlich muss ein neuer Ton sein?
const FINE = { '-4': 9, '-3': 5, '-2': 2.6, '-1': 1.6, 0: 1, 1: 0.25, 2: 0.06 };
function prepare({ n, m, db }) {
  const sm = new Float32Array(n);
  for (let i = 0; i < n; i++) if (m[i]) { const w = []; for (let k = Math.max(0, i - 3); k <= Math.min(n - 1, i + 3); k++) if (m[k]) w.push(m[k]); sm[i] = median(w); }
  // Wie deutlich setzt hier ein neuer Ton an? Beim „da“ oder „la“ fällt die Lautstärke kurz ab, ein Wackeln der Stimme ist langsamer.
  const soft = new Float32Array(n), dip = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - 1); k <= Math.min(n - 1, i + 1); k++) { s += db[k]; c++; } soft[i] = s / c; }
  for (let i = 3; i < n - 3; i++) {
    let low = true, a = -99, b = -99;
    for (let k = Math.max(0, i - 4); k <= Math.min(n - 1, i + 4); k++) if (soft[k] < soft[i]) { low = false; break; }
    if (!low) continue;
    for (let k = Math.max(0, i - REACH); k < i; k++) a = Math.max(a, soft[k]);
    for (let k = i + 1; k <= Math.min(n - 1, i + REACH); k++) b = Math.max(b, soft[k]);
    dip[i] = Math.max(0, Math.min(a - soft[i], (b - soft[i]) * 0.9));
  }
  return { sm, dip };
}
export function findNotes(T, { minLen = 0.09, fine = 0 } = {}) {
  const { n, hop } = T, { sm, dip } = prepare(T), more = FINE[fine] ?? 1;
  let list = [];
  for (let i = 0; i < n;) { // Bögen: gesungene Stücke, zwischen denen höchstens 0,12 s nichts klingt
    if (!sm[i]) { i++; continue; }
    let end = i + 1, k = i + 1;
    while (k < n && k - end < 12) { if (sm[k]) end = k + 1; k++; }
    if (end - i >= 5) list.push(...arc(sm, dip, i, end, more));
    i = end;
  }
  list = list.filter((q) => (q.b - q.a) * hop >= minLen);
  return finish(T, list);
}
function finish({ db, hop }, list, all = false) {
  // Leise Reste (Atmen, Räuspern) weg
  const loud = (q) => { let s = -99; for (let i = q.a; i < q.b; i++) s = Math.max(s, db[i]); return s; }, ref = median(list.map(loud));
  if (!all) list = list.filter((q) => loud(q) > ref - 20);
  const off = drifting(list.filter((q) => q.b - q.a > 8).map((q) => ({ i: (q.a + q.b) / 2, m: q.m, w: Math.min(40, q.b - q.a) })));
  const notes = list.map((q) => { const raw = q.m - off((q.a + q.b) / 2); return { s: q.a * hop + 0.03, e: q.b * hop + 0.03, raw, midi: Math.round(raw), db: loud(q) }; });
  return { notes, tune: off(0), key: readMelody(notes) };
}
// taps: Zeiten in Sekunden, an denen beim Singen getippt wurde. Zu jedem Tipp gehört genau ein Ton, dazwischen darf die Stimme rutschen, wie sie will.
// Finger und Stimme sind nie ganz gleichzeitig, darum wird der wirkliche Anfang in der Nähe gesucht. fast: gröber, fürs Mithören
export function findTapped(T, taps, { fast = false } = {}) {
  const { n, hop } = T, { sm, dip } = prepare(T), at = [...taps].sort((a, b) => a - b).filter((t, i, l) => !i || t - l[i - 1] > 0.09).map((t) => (t - 0.03) / hop).filter((t) => t > -30 && t < n + 10);
  const next = new Int32Array(n + 1).fill(n), voiced = new Int32Array(n + 1); // nächste Stelle mit Ton, Zahl der Stellen mit Ton
  for (let i = n - 1; i >= 0; i--) next[i] = sm[i] ? i : next[i + 1];
  for (let i = 0; i < n; i++) voiced[i + 1] = voiced[i] + (sm[i] ? 1 : 0);
  const onset = (i) => { if (i > 0 && !sm[i - 1]) return sm[i] ? 1 : 0; let d = 0; for (let k = Math.max(0, i - 3); k <= Math.min(n - 1, i + 3); k++) d = Math.max(d, dip[k]); return Math.max(0, Math.min(1, (d - C.dipFrom) / (C.dipTo - C.dipFrom))); };
  // Wie viel zu früh oder zu spät wird im Mittel getippt? (auch das Mikrofon braucht etwas Zeit)
  const starts = findNotes(T).notes.map((q) => (q.s - 0.03) / hop), off = at.map((t) => starts.reduce((b, s) => (Math.abs(s - t) < Math.abs(b) ? s - t : b), 99)).filter((v) => Math.abs(v) < 32), late = off.length > 2 ? Math.max(-20, Math.min(20, median(off))) : 0;
  const spots = at.map((t) => { // mögliche Anfänge, nach vorne und hinten 0,24 s
    const out = new Set(), step = fast ? 5 : 2;
    for (let i = -24; i <= 24; i += step) { const k = Math.round(t + late + i); if (k >= 0 && k < n) out.add(next[k] - k < 12 && next[k] < n ? next[k] : k); }
    return [...out].map((i) => ({ i, own: 1.5 * ((i - t - late) / 11) ** 2 - 7 * onset(i) }));
  });
  // Ein Ton klingt bis zum nächsten Tipp oder bis die Stimme länger schweigt
  const stop = (a, b) => { let end = a, i = a; while (i < b && i - end < 13) { if (sm[i]) end = i + 1; i++; } return end; };
  const seg = (a, b) => { const z = stop(a, b); if (z - a < 5) return { cost: 45, z }; const q = fitTone(sm, a, z); return { cost: q.cost + (voiced[b] - voiced[z]) * 0.3 + (z - a < 9 ? 6 : 0), z, m: q.m }; };
  let way = [{ cost: 0, was: null }];
  spots.forEach((l) => {
    const now = l.map((s) => {
      let best = null;
      for (const p of way) {
        if (!p.s) { best = { cost: s.own, was: null, s }; break; }
        if (s.i - p.s.i < 7) continue;
        const g = seg(p.s.i, s.i), cost = p.cost + s.own + g.cost;
        if (!best || cost < best.cost) best = { cost, was: p, s, g };
      }
      return best;
    }).filter(Boolean);
    if (now.length) way = now; // sonst: zwei Tipps auf denselben Ton
  });
  const list = [];
  if (at.length) {
    let last = null;
    for (const p of way) { if (!p.s) continue; const g = seg(p.s.i, n), cost = p.cost + g.cost - (voiced[n] - voiced[g.z]) * 0.3; if (!last || cost < last.cost) last = { p, g, cost }; }
    for (let p = last?.p, g = last?.g; p; g = p.g, p = p.was) if (g.m) list.unshift({ a: p.s.i, b: g.z, m: g.m });
  }
  return finish(T, list, true);
}
const REACH = 9; // so viele Hundertstel um eine Stelle herum zählen für einen neuen Ansatz
// Preise, abgestimmt an echten Aufnahmen und künstlichen Summern: base für jeden Ton, gain zurück bei hörbarem Ansatz (Lautstärke fällt um dipFrom … dipTo dB),
// short für sehr kurze Töne; setzt ein kurzer Ton vorne und hinten deutlich neu an (schnelles „la la la“), fällt crisp davon weg. head und tail: Hundertstel am Anfang und Ende, die nur mit edge zählen. tol: so viel darf die Stimme wackeln.
// glide: Aufschlag, wenn die Stimme ohne neuen Ansatz nur weitergleitet und nirgends wenigstens still Hundertstel stehen bleibt
// pass: Aufschlag für Zwischentöne, also Töne ohne eigenen Ansatz, die kürzer als need Hundertstel gehalten werden. wob: weniger als so viele Halbtöne ist nur Wackeln
const C = { base: 10, gain: 5, gapHit: 0.35, dipFrom: 1.5, dipTo: 4.5, short: 9, edge: 0.22, head: 24, tail: 16, tol: 0.35, glide: 8, still: 6, pass: 14, need: 18, wob: 0.9, crisp: 0.9 };
// Ein Bogen → Töne. Gesucht ist die Aufteilung, die am wenigsten kostet: Jeder zusätzliche Ton kostet, außer er setzt hörbar neu an.
// Anfang und Ende eines Tons zählen kaum mit, denn dort rutscht jede Stimme hinein und heraus.
function arc(sm, dip, a, b, more) {
  const cuts = [a], gap = new Map();
  for (let i = a + 1; i < b; i++) {
    if (sm[i] && !sm[i - 1]) { let k = i - 1; while (!sm[k]) k--; cuts.push(i); gap.set(i, { z: k + 1, n: i - k - 1 }); continue; }
    if (!sm[i]) continue;
    // Mögliche Trennstellen: Lautstärke fällt kurz ab, oder die Tonhöhe bewegt sich hier am schnellsten
    const v = (k) => (k - 3 >= a && k + 3 < b && sm[k - 3] && sm[k + 3] ? Math.abs(sm[k + 3] - sm[k - 3]) : 0), w = v(i);
    if (dip[i] > 1.2 || (w > 0.45 && w >= v(i - 1) && w > v(i + 1) && w >= v(i - 2) && w >= v(i + 2))) cuts.push(i);
  }
  cuts.push(b);
  const N = cuts.length, best = new Float64Array(N).fill(Infinity), from = new Int32Array(N), seg = new Array(N);
  best[0] = 0;
  // 0: gleitet nur weiter, 1: setzt klar neu an
  const hits = cuts.map((i) => {
    const g = gap.get(i);
    let d = 0;
    for (let k = (g ? g.z : i) - 3; k <= i + 3; k++) d = Math.max(d, dip[k] || 0);
    return Math.max(g ? Math.min(1, C.gapHit + g.n * 0.08) : 0, Math.max(0, Math.min(1, (d - C.dipFrom) / (C.dipTo - C.dipFrom))));
  });
  const sharp = (i) => (!i || i === N - 1 ? 1 : Math.max(0, 2 * hits[i] - 1)); // wie deutlich ist diese Trennstelle?
  const lead = Array.from({ length: N }, () => []);
  for (let j = 1; j < N; j++) for (let i = j - 1; i >= 0 && cuts[j] - cuts[i] < 900; i--) {
    const z = gap.get(cuts[j])?.z ?? cuts[j], q = fitTone(sm, cuts[i], z);
    let own = q.cost;
    const len = z - cuts[i];
    if (len < 18) own += C.short * more ** 0.5 * Math.min(1.6, (18 - len) / 8) * (1 - C.crisp * sharp(i) * sharp(j));
    for (const p of i ? lead[i] : [null]) {
      let c = own;
      if (p) {
        const d = Math.abs(q.m - p.m), hit = hits[i];
        c += p.cost + (C.base * (1 - hit) - C.gain * hit) * more ** (hit < 0.7 ? 1 : 0.3) + (d < 0.6 && hit < 0.35 ? 14 : 0) // gleicher Ton ohne neuen Ansatz ist kein neuer Ton
          + C.glide * more * (1 - hit) * (2 - q.still - p.still) + (d < C.wob && hit < 0.35 ? 10 * more : 0)
          + C.pass * more * (1 - hit) * (Math.max(0, 1 - q.hold / C.need) + Math.max(0, 1 - p.hold / C.need));
      }
      if (c < best[j] + 25) lead[j].push({ cost: c, m: q.m, still: q.still, hold: q.hold, a: cuts[i], b: z, was: p });
      if (c < best[j]) best[j] = c;
    }
    if (lead[j].length > 24) lead[j] = lead[j].sort((x, y) => x.cost - y.cost).slice(0, 12);
  }
  const out = [];
  for (let p = lead[N - 1].sort((x, y) => x.cost - y.cost)[0]; p; p = p.was) out.unshift({ a: p.a, b: p.b, m: p.m });
  return out;
}
// Wo liegt der Ton? Dort, wo die Stimme am längsten bleibt. cost: wie schlecht ein einziger Ton das Stück beschreibt
function fitTone(sm, a, b) {
  const len = b - a, h = Math.min(C.head, len * 0.4), t = Math.min(C.tail, len * 0.28), v = [], w = [];
  for (let i = a; i < b; i++) {
    if (!sm[i]) continue;
    const x = i - a, y = b - 1 - i, edge = x < h ? C.edge + (1 - C.edge) * (x / h) ** 2 : y < t ? C.edge + (1 - C.edge) * (y / t) ** 2 : 1, s = i > a + 1 && i < b - 2 && sm[i - 2] && sm[i + 2] ? Math.abs(sm[i + 2] - sm[i - 2]) : 0.3;
    v.push(sm[i]); w.push([edge, edge / (1 + (s / 0.35) ** 2)]);
  }
  if (!v.length) return { m: 0, cost: 99, still: 0, hold: 0 };
  let top = -1, m = v[0];
  const jump = Math.max(1, Math.floor(v.length / 24));
  for (let k = 0; k < v.length; k += jump) { let s = 0; for (let i = 0; i < v.length; i++) { const d = Math.abs(v[i] - v[k]); if (d < 0.8) s += w[i][1] * (1 - (d / 0.8) ** 2); } if (s > top) { top = s; m = v[k]; } }
  let s = 0, W = 1e-9, cost = (len - v.length) * 0.25;
  for (let i = 0; i < v.length; i++) { const d = Math.abs(v[i] - m); if (d < 0.8) { s += (v[i] - m) * w[i][1]; W += w[i][1]; } }
  m += s / W;
  for (let i = 0; i < v.length; i++) { const d = Math.abs(v[i] - m), o = Math.abs(d - 12) < 0.8 ? 0.7 : Math.min(2, Math.max(0, d - C.tol)); cost += o * w[i][0]; }
  let still = 0; // so lange bleibt die Stimme auf dem Ton stehen
  for (let i = a + 4; i < b - 4; i++) if (sm[i - 4] && sm[i + 4] && Math.abs(sm[i + 4] - sm[i - 4]) < 0.3 && Math.abs(sm[i] - m) < 0.6) still++;
  return { m, cost, hold: still, still: Math.min(1, still / C.still) };
}

// ---------- Melodie lesen ----------
// Niemand trifft jeden Ton genau. Einzeln gerundet landet deshalb jeder fünfte Ton einen Halbton daneben.
// Darum wird die ganze Melodie auf einmal gelesen: Welche Noten in welcher Tonart passen am besten zu allem, was zu hören war?
// Wie wahrscheinlich ein Tonschritt ist, ist aus 1400 Volksliedern gezählt. STEP: je Stufe über dem Grundton die Schritte von −12 bis +12
// Halbtönen, zwei Ziffern je Schritt, als Kosten (−10·ln). TONE: Kosten der zwölf Stufen selbst.
const STEP = [
  '55996173425962266530392014611642213777307547757050',
  '82546947476546603143191337162920305349644966585481',
  '67808766903699556432115715341529653091499956599964',
  '70686490557070484921401218321464275067686951956979',
  '74868548995899582274126415194818763799684599779968',
  '83995799617144508321281017621754336458529956857972',
  '83528757775451723045122529114423603942754664496481',
  '56997879513799374420154512442251402493436639499954',
  '80647960467347512821370927252834286153484546775578',
  '65996957834881433245075816462129673796514676659959',
  '81715788495052386120262120361355312747437939826879',
  '65619956835463622658146222096322523954764878589978',
].map((w) => w.match(/../g).map(Number));
const TONE = [18, 52, 19, 36, 18, 22, 46, 16, 47, 26, 44, 29];
const BINS = 31, NEAR = 5; // Verstimmung −1,5 … +1,5 in Zehnteln, fünf Noten zur Auswahl je Ton
// Setzt q.midi für alle Töne und liefert die Tonart. ks: feste Tonart (sonst wird sie gesucht). Von Hand geänderte Töne (q.own) bleiben.
export function readMelody(notes, ks = null) {
  const n = notes.length;
  if (!n) return { ks: ks ?? 0, minor: false, root: 0, sure: false };
  // Wer genau singt, dem wird auch ein ungewöhnlicher Ton geglaubt
  let e = 0, W = 0;
  for (const q of notes) { const d = q.raw - Math.round(q.raw), w = Math.min(0.4, q.e - q.s); e += d * d * w; W += w; }
  const sig = Math.max(0.16, Math.min(0.5, Math.sqrt(e / W) * 1.9)), low = notes.map((q) => Math.round(q.raw) - 2), size = NEAR * BINS;
  const fit = notes.map((q, i) => {
    const s = sig + 0.25 * Math.max(0, 1 - (q.e - q.s) / 0.3), out = new Float64Array(size);
    for (let a = 0; a < NEAR; a++) for (let b = 0; b < BINS; b++) { const d = (q.raw - low[i] - a - (b - 15) / 10) / s; out[a * BINS + b] = q.own && low[i] + a !== q.midi ? 1e6 : Math.min(q.own ? 0.1 : 8, (d * d) / 2); }
    return out;
  });
  const all = [];
  for (let key = 0; key < 12; key++) {
    if (ks !== null && KS_OF[key] !== ks && KS_OF[key] !== ks - 12 && KS_OF[key] !== ks + 12) continue;
    let was = new Float64Array(size), now = new Float64Array(size);
    const back = [], pc = (m) => (((m - key) % 12) + 12) % 12, moved = new Float64Array(size), via = new Int16Array(size);
    for (let a = 0; a < NEAR; a++) for (let b = 0; b < BINS; b++) was[a * BINS + b] = Math.abs(b - 15) > 5 ? 1e9 : fit[0][a * BINS + b] + TONE[pc(low[0] + a)] * 0.05;
    for (let i = 1; i < n; i++) {
      const from = new Int16Array(size), rise = notes[i].raw - notes[i - 1].raw;
      for (let p = 0; p < size; p++) { // die Stimmung darf langsam wandern
        const b = p % BINS;
        let c = Infinity, f = p;
        for (let q = Math.max(0, b - 4); q <= Math.min(BINS - 1, b + 4); q++) { const v = was[p - b + q] + Math.min(5, ((b - q) / 1.4) ** 2 / 2); if (v < c) { c = v; f = p - b + q; } }
        moved[p] = c; via[p] = f;
      }
      for (let a = 0; a < NEAR; a++) {
        const step = [];
        for (let p = 0; p < NEAR; p++) {
          const d = low[i] + a - low[i - 1] - p, turn = Math.abs(rise) > 0.6 && d * rise <= 0 ? TURN * Math.min(2, Math.abs(rise)) * (d ? 2 : 1) : 0; // hochgesungen heißt hoch geschrieben
          step.push((Math.abs(d) > 12 ? 99 : STEP[pc(low[i - 1] + p)][d + 12]) * 0.05 + turn);
        }
        for (let b = 0; b < BINS; b++) {
          let c = Infinity, f = 0;
          for (let p = 0; p < NEAR; p++) { const v = moved[p * BINS + b] + step[p]; if (v < c) { c = v; f = via[p * BINS + b]; } }
          now[a * BINS + b] = c + fit[i][a * BINS + b]; from[a * BINS + b] = f;
        }
      }
      back.push(from);
      [was, now] = [now, was];
    }
    let z = 0;
    for (let p = 1; p < size; p++) if (was[p] < was[z]) z = p;
    all.push({ key, cost: was[z], z, back });
  }
  all.sort((a, b) => a.cost - b.cost);
  const [best, next] = all;
  for (let i = n - 1, z = best.z; i >= 0; i--) { if (!notes[i].own) notes[i].midi = low[i] + Math.floor(z / BINS); z = i ? best.back[i - 1][z] : 0; }
  const mine = ks ?? KS_OF[best.key], { minor } = findKey(notes, KS_OF[best.key]);
  return { ks: mine, minor, root: (best.key + (minor ? 9 : 0)) % 12, sure: ks !== null || (n >= 6 && next.cost - best.cost > 1), clear: next ? next.cost - best.cost : 99 };
}
const TURN = 1;

// ---------- Tonart ----------
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const KS_OF = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 1: -5, 8: -4, 3: -3, 10: -2, 5: -1 };
export const inKey = (ks, midi) => { const tonic = (((ks * 7) % 12) + 12) % 12; return [0, 2, 4, 5, 7, 9, 11].includes((((midi - tonic) % 12) + 12) % 12); };
// notes: [{ midi, s, e }] → { ks, minor, root, sure }
// only: Vorzeichen stehen fest, gefragt ist nur noch Dur oder Moll
export function findKey(notes, only = null) {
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
  if (only !== null) return all.find((k) => k.ks === only);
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
const AUTO = [['normal', 0], ['triolen', 0.3], ['fein', 0.2]];
export function findTempo(on, near = 0, grid = 'auto') {
  if (on.length < 3) return { bpm: near || 100, grid: grid === 'auto' ? 'normal' : grid };
  const rel = on.map((t) => t - on[0]), all = [];
  for (let bpm = 54; bpm <= 176; bpm *= 1.012) {
    for (const [g, more] of grid === 'auto' ? AUTO : [[grid, 0]]) all.push({ bpm, grid: g, cost: quantise(rel, 60 / bpm, g, false).cost + more + 0.55 * Math.log2(bpm / 98) ** 2 - (near && Math.abs(bpm / near - 1) < 0.05 ? 0.12 : 0) });
  }
  return all.sort((a, b) => a.cost - b.cost)[0];
}
// Töne → Ereignisse in Ticks. tempo: feste Zählzeit (mit Metronom, dann ist zero der erste Schlag), sonst wird es gesucht.
export function fitRhythm(notes, { tempo = 0, zero = 0, grid = 'auto', near = 0, song = 0 } = {}) {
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
  // song: Das Lied hat schon ein Tempo. Achtel bei 180 sind dann Sechzehntel bei 90, so klingt schnell Gesummtes auch im Lied schnell.
  let f = song && !hard ? 2 ** Math.round(Math.log2(song / bpm)) : 1;
  if (f < 1 && grid === 'triolen') f = 1;
  if (f !== 1) for (const e of ev) { e.t *= f; e.dur *= f; }
  return { bpm: bpm * f, ev, cost: R.cost, grid };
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
