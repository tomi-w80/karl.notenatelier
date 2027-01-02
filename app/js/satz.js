// Melodien als einfache Linien [{ t, dur, m: [Töne] }] (Ticks) lesen und als saubere Noten in die Takte schreiben.
// Gebraucht vom Summen, von der Begleitung und vom Satz-Helfer.
import * as M from './model.js';

export const RANGE = {
  piano: [48, 84], bass: [28, 50], guitar: [40, 76], violin: [55, 93], cello: [36, 69], flute: [60, 93], organ: [48, 84], trumpet: [54, 81], synth: [48, 88], piccolo: [74, 103], oboe: [58, 86], clarinet: [52, 86], sax: [52, 80],
  bassoon: [35, 67], horn: [46, 74], trombone: [40, 67], tuba: [28, 55], timpani: [40, 55], glockenspiel: [79, 103], xylophone: [65, 96], harp: [48, 90], soprano: [60, 81], alto: [55, 74], tenor: [48, 67], basso: [40, 62], viola: [48, 79], contrabass: [28, 52],
};
export const isCompound = (ts) => ts[1] >= 8 && ts[0] % 3 === 0 && ts[0] > 3;

// ---------- Schreiben ----------
const VALUES = [[1920, 1, 0], [1440, 2, 1], [960, 2, 0], [720, 4, 1], [480, 4, 0], [360, 8, 1], [240, 8, 0], [120, 16, 0], [60, 32, 0]];
// Passt ein Notenwert an diese Stelle, ohne dass man den Takt nicht mehr mitzählen kann?
function fits(t, v, comp) {
  if (comp) return v >= 720 ? t % 720 === 0 && v % 720 === 0 : v === 480 ? t % 720 <= 240 && t % 240 === 0 : v === 360 ? t % 360 === 0 : t % v === 0 && Math.floor(t / 720) === Math.floor((t + v - 1) / 720);
  if (v === 1920) return t % 1920 === 0;
  if (v === 1440 || v === 960 || v === 720) return t % 480 === 0;
  if (v === 480) return t % 480 === 0 || (t % 480 === 240 && Math.floor(t / 960) === Math.floor((t + 479) / 960));
  if (v === 360) return t % 480 === 0;
  if (v === 240) return t % 240 === 0 || t % 480 === 120;
  return t % v === 0;
}
function pieces(t, dur, comp) {
  const out = [];
  while (dur >= 60) {
    const v = VALUES.find(([x]) => x <= dur && fits(t, x, comp)) || VALUES[8];
    out.push(v);
    t += v[0]; dur -= v[0];
  }
  return out;
}
// line: nach Zeit geordnet, ohne Überschneidung. bars: [{ cap, ts, ks }] → je Takt eine Liste von Ereignissen
export function engrave(line, bars, clef) {
  const seg = [], total = bars.reduce((s, b) => s + b.cap, 0);
  let at = 0;
  for (const x of line) {
    const t = Math.max(at, Math.round(x.t)), e = Math.min(total, Math.round(x.t + x.dur));
    if (e - t < 60) continue;
    if (t > at) seg.push({ t: at, e: t, m: [] });
    seg.push({ ...x, t, e });
    at = e;
  }
  if (at < total) seg.push({ t: at, e: total, m: [] });
  const out = [];
  let from = 0;
  for (const b of bars) {
    const end = from + b.cap, l = [], comp = isCompound(b.ts), here = seg.filter((s) => s.e > from && s.t < end), three = new Set();
    // In welchen Vierteln stehen Triolen?
    if (!comp) for (const s of here) for (const p of [s.t, s.e]) if (p > from && p < end && (p - from) % 120 && (p - from) % 160 === 0) three.add(Math.floor((p - from) / 480));
    const add = (s, a, z, d, dot, tr) => {
      const e = M.newEvent(d, dot, s.m.map((m) => toNote(m, clef, b.ks)));
      if (tr) e.tr = 1;
      if (s.src !== undefined) e.src = s.src; // nur für die Vorschau: Welcher Ton war das?
      if (e.n.length) {
        if (z < s.e) e.n.forEach((n) => { n.t = true; });
        if (a === s.t) { if (s.art) e.art = [...s.art]; if (s.dyn) e.dyn = s.dyn; if (s.ly) e.ly = [...s.ly]; }
        M.sortNotes(e);
      }
      l.push(e);
    };
    for (const s of here) {
      let a = Math.max(s.t, from);
      const z = Math.min(s.e, end);
      while (a < z) {
        const beat = Math.floor((a - from) / 480);
        if (three.has(beat)) {
          const stop = Math.min(z, from + (beat + 1) * 480), n = Math.round((stop - a) / 160);
          if (n <= 0) { a = stop; continue; }
          if (n === 3) add(s, a, stop, 4, 0, 0); else add(s, a, stop, n === 2 ? 4 : 8, 0, 1);
          a = stop;
          continue;
        }
        let stop = z;
        for (const k of three) if (from + k * 480 > a) stop = Math.min(stop, from + k * 480);
        if (s.m.length) for (const [v, d, dot] of pieces(a - from, stop - a, comp)) { add(s, a, a + v, d, dot, 0); a += v; } else l.push(...M.restsFor(stop - a, a - from));
        a = stop;
      }
    }
    out.push(l.some((e) => e.n.length) ? l : []);
    from = end;
  }
  return out;
}
const toNote = (m, clef, ks) => (clef === 'perc' ? { s: M.DRUMS.find((d) => d.midi === m)?.step ?? 35, a: 0 } : M.midiToNote(m, clef, ks));

const barOf = (m) => ({ cap: M.capacity(m), ts: m.ts, ks: m.ks });
export const barsOf = (song, from, to = song.measures.length - 1) => song.measures.slice(from, to + 1).map(barOf);
// Wie viele Takte ab from braucht die Linie?
export function barsNeeded(song, from, ticks) {
  let n = 0;
  for (let t = 0; t < ticks - 1; n++) t += M.capacity(song.measures[from + n] || song.measures.at(-1));
  return Math.max(1, n);
}
// Schreibt die Linie ab Takt from und ersetzt, was in diesen Takten stand. Fehlende Takte kommen hinten dazu.
export function writeLine(song, sid, from, line, count = 0) {
  const n = Math.max(count, barsNeeded(song, from, line.reduce((z, x) => Math.max(z, x.t + x.dur), 0)));
  if (from + n > song.measures.length) M.insertMeasures(song, song.measures.length, from + n - song.measures.length);
  const clef = M.staffById(song, sid).clef;
  engrave(line, barsOf(song, from, from + n - 1), clef).forEach((l, i) => { if (l.length) song.measures[from + i].ev[sid] = l; else delete song.measures[from + i].ev[sid]; });
  return n;
}

// ---------- Lesen ----------
// Eine Notenzeile als Linie, gebundene Noten zusammengefasst. Zeit zählt ab Takt from.
export function readLine(song, sid, from = 0, to = song.measures.length - 1) {
  const clef = M.staffById(song, sid).clef, out = [];
  let base = 0, open = null;
  for (let mi = from; mi <= to; mi++) {
    let t = base;
    for (const e of song.measures[mi].ev[sid] || []) {
      const d = M.evTicks(e), m = e.n.map((n) => M.noteMidi(n, clef)).sort((a, b) => a - b);
      if (m.length) {
        if (open && open.t + open.dur === t && open.m.join() === m.join()) open.dur += d;
        else { open = { t, dur: d, m, id: e.id, mi, ...(e.ly ? { ly: e.ly } : {}) }; out.push(open); }
        if (!e.n.some((n) => n.t)) open = null;
      } else open = null;
      t += d;
    }
    base += M.capacity(song.measures[mi]);
  }
  return out;
}
export const starts = (song, from, to) => { const out = []; let t = 0; for (let i = from; i <= to; i++) { out.push(t); t += M.capacity(song.measures[i]); } out.push(t); return out; };

// ---------- Betonung ----------
// Wie schwer wiegt eine Stelle im Takt? 1 = Taktanfang
export function weight(t, ts) {
  const cap = (1920 * ts[0]) / ts[1], x = ((t % cap) + cap) % cap;
  if (!x) return 1;
  if (isCompound(ts)) return x % 720 === 0 ? 0.6 : x % 240 === 0 ? 0.15 : 0;
  if (cap === 1920 && x === 960) return 0.65;
  return x % 480 === 0 ? 0.4 : x % 240 === 0 ? 0.1 : 0;
}
// Wo beginnt der Takt? Lange Töne stehen gern auf schweren Zeiten. Liefert die Verschiebung in Ticks (Auftakt).
export function findShift(ev, ts, step = 480) {
  const cap = (1920 * ts[0]) / ts[1];
  let best = null;
  for (let s = 0; s < cap; s += step) {
    let v = 0, W = 0;
    ev.forEach((x, i) => { const w = Math.min(2.2, x.dur / 480) ** 1.3 + (i && Math.abs(x.midi - ev[i - 1].midi) > 2 ? 0.25 : 0); v += w * weight(x.t + s, ts); W += w; });
    const last = ev.at(-1);
    v = v / (W || 1) + 0.12 * weight(last.t + s, ts) - (!s ? 0 : s * 2 === cap ? 0.13 : 0.05) + (Math.abs(((last.t + last.dur + s + 240) % cap) - 240) < 130 ? 0.07 : 0);
    if (!best || v > best.v + 1e-9) best = { s, v };
  }
  return best;
}
export function guessTime(ev) {
  const four = findShift(ev, [4, 4]), three = findShift(ev, [3, 4]);
  return three.v > four.v + 0.075 && ev.length > 5 ? [3, 4] : [4, 4];
}
// Eine Tonfolge um Oktaven so verschieben, dass sie bequem in den Umfang des Instruments passt
// Gesummtes: Bleibt, wo es gesungen wurde. Nur wenn das Instrument dort nicht hinkommt, rückt es um Oktaven.
const WIDE = { piano: [26, 98], organ: [36, 96], synth: [28, 98], harp: [26, 98] };
export function singOctave(midis, inst) {
  const [lo, hi] = WIDE[inst] || RANGE[inst] || [36, 96];
  let best = 0, c = Infinity;
  for (let o = -60; o <= 60; o += 12) { let v = Math.abs(o) * 0.02 * midis.length; for (const m of midis) v += Math.max(0, lo - m - o, m + o - hi); if (v < c) { c = v; best = o; } }
  return best;
}
// Klavier, Orgel, Harfe: In der rechten Hand soll die Melodie im Violinschlüssel stehen, in der linken im Bassschlüssel
export function handOctave(midis, left) {
  const mean = midis.reduce((s, m) => s + m, 0) / (midis.length || 1);
  return left ? Math.min(0, -12 * Math.ceil((mean - 60) / 12)) : Math.max(0, 12 * Math.ceil((57 - mean) / 12));
}
// Umfang einer Notenzeile. Bei zwei Händen bekommt jede ihre Hälfte.
export function staffRange(inst, clef, two) {
  const [lo, hi] = WIDE[inst] || RANGE[inst] || [36, 96];
  return two ? (clef.startsWith('bass') ? [lo, 64] : [53, hi]) : [lo, hi];
}
// Oktaven, um die eine Melodie rücken muss, damit das Instrument sie spielen kann. Passt sie schon, bleibt sie, wo sie ist.
export function octaveInto(midis, [lo, hi]) {
  let best = 0, c = Infinity;
  for (let o = -5; o <= 5; o++) { let v = Math.abs(o) * 0.1 * midis.length; for (const m of midis) { const x = m + o * 12; v += Math.max(0, lo - x, x - hi); } if (v < c - 1e-9) { c = v; best = o; } }
  return best;
}
// Dasselbe beim Kopieren in einen anderen Schlüssel: Die Töne heißen gleich (C bleibt C), sollen aber in den Linien der neuen Zeile stehen.
// Vom Violin- in den Bassschlüssel geht es immer mindestens eine Oktave tiefer, umgekehrt höher.
// line: alle Töne der Vorlage im Lied. Nach ihnen richtet sich die Höhe, damit einzeln kopierte Takte zusammenpassen.
export const LINES = { treble: [64, 77], treble8: [52, 65], alto: [53, 67], bass: [43, 57], bass8: [31, 45], tenor: [50, 64], treble8up: [76, 89] };
export function octaveClef(midis, [lo, hi], from, to, line = midis) {
  const F = LINES[from], T = LINES[to];
  if (!F || !T || from === to) return octaveInto(midis, [lo, hi]);
  const gap = T[0] - F[0], least = Math.abs(gap) > 16 ? Math.sign(gap) : 0;
  let best = 0, c = Infinity;
  for (let o = -5; o <= 5; o++) {
    if (least && o * least < 1) continue;
    let v = Math.abs(o) * 0.1;
    for (const m of midis) v += (Math.max(0, lo - m - o * 12, m + o * 12 - hi) * 5) / midis.length;
    for (const m of line) v += Math.max(0, T[0] - 4 - m - o * 12, m + o * 12 - T[1] - 4) / line.length;
    if (v < c - 1e-9) { c = v; best = o; }
  }
  return best;
}
export function octaveFor(midis, inst) {
  const [lo, hi] = RANGE[inst] || [48, 84], mid = (lo + hi) / 2 + (hi - lo > 26 ? -2 : 0);
  let best = 0, c = Infinity;
  for (let o = -72; o <= 72; o += 12) { let s = 0; for (const m of midis) s += Math.max(0, lo - m - o, m + o - hi) * 12 + Math.abs(m + o - mid) * 0.5; if (s < c) { c = s; best = o; } }
  return best;
}
