// Akkorde zu einer Melodie finden, Begleitungen und mehrstimmige Sätze schreiben. Alles mit festen Regeln der Harmonielehre.
import * as M from './model.js';
import { RANGE, isCompound, octaveFor, readLine, starts, weight, writeLine } from './satz.js';

const mod = (n) => ((n % 12) + 12) % 12;
const TONES = { M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], d: [0, 3, 6] };
export const chordTones = (c) => TONES[c.q].map((x) => mod(c.r + x));
export function chordName(c, ks) {
  const n = M.midiToNote(60 + c.r, 'treble', ks), l = M.noteName(n, 'treble').replace(/-?\d+$/, '');
  return l + { M: '', m: 'm', 7: '7', d: '°' }[c.q];
}
// Leitereigene Akkorde einer Tonart und ein paar beliebte Gäste. deg: Stufe
const DUR = [[0, 'M', 'I'], [2, 'm', 'ii'], [4, 'm', 'iii'], [5, 'M', 'IV'], [7, 'M', 'V'], [7, '7', 'V7'], [9, 'm', 'vi'], [10, 'M', 'bVII'], [2, '7', 'V/V']];
const MOLL = [[0, 'm', 'I'], [2, 'd', 'ii'], [3, 'M', 'iii'], [5, 'm', 'IV'], [7, 'M', 'V'], [7, '7', 'V7'], [8, 'M', 'vi'], [10, 'M', 'bVII'], [7, 'm', 'v']];
export const palette = (tonic, minor) => (minor ? MOLL : DUR).map(([x, q, deg]) => ({ r: mod(tonic + x), q, deg }));
const GO = { // wie gern folgt ein Akkord auf den anderen
  I: { I: 0.1, ii: 0.45, iii: 0.2, IV: 0.7, V: 0.65, V7: 0.4, vi: 0.6, bVII: 0, 'V/V': 0, v: 0.2 },
  ii: { ii: 0, V: 0.8, V7: 0.8, IV: 0.1, vi: 0.05, I: 0, iii: 0, bVII: 0, 'V/V': 0.1, v: 0.3 },
  iii: { iii: 0, vi: 0.7, IV: 0.55, I: 0.1, ii: 0.1, V: 0.1, V7: 0, bVII: 0.4, 'V/V': 0, v: 0 },
  IV: { IV: 0.05, I: 0.55, V: 0.7, V7: 0.6, ii: 0.3, vi: 0.15, iii: 0, bVII: 0.2, 'V/V': 0.2, v: 0.2 },
  V: { V: 0.05, V7: 0.3, I: 0.85, vi: 0.5, IV: 0.15, iii: 0.05, ii: 0, bVII: 0, 'V/V': 0, v: 0 },
  V7: { V7: 0, I: 0.95, vi: 0.45, V: 0, IV: 0, iii: 0, ii: 0, bVII: 0, 'V/V': 0, v: 0 },
  vi: { vi: 0, IV: 0.75, ii: 0.5, V: 0.45, V7: 0.2, I: 0.25, iii: 0.25, bVII: 0.35, 'V/V': 0.35, v: 0.2 },
  bVII: { bVII: 0, IV: 0.5, I: 0.55, iii: 0.5, vi: 0.2, V: 0.1, V7: 0, ii: 0, 'V/V': 0, v: 0 },
  'V/V': { V: 0.9, V7: 0.9, 'V/V': 0, I: 0, ii: 0, IV: 0, vi: 0, iii: 0, bVII: 0, v: 0 },
  v: { I: 0.4, vi: 0.5, IV: 0.4, bVII: 0.4, v: 0, V: 0, V7: 0, ii: 0, iii: 0.3, 'V/V': 0 },
};
const RARE = { iii: 0.3, bVII: 0.45, 'V/V': 0.6, V7: 0.1, ii: 0.05, v: 0.4 };

// Dur oder Moll? Beide haben dieselben Vorzeichen; entscheidend sind Schluss, Anfang und lange Töne.
export function modeOf(line, ks) {
  const major = mod(ks * 7), minor = mod(major + 9);
  if (!line.length) return { tonic: major, minor: false };
  const top = (x) => mod(x.m.at(-1));
  let a = 0, b = 0;
  line.forEach((x, i) => {
    const w = Math.min(4, x.dur / 480) * (i === line.length - 1 ? 2.5 : i ? 1 : 1.5), p = top(x), has = (r, l) => l.includes(mod(p - r));
    if (has(major, [0, 4, 7])) a += w * (p === major ? 1.4 : 1);
    if (has(minor, [0, 3, 7])) b += w * (p === minor ? 1.4 : 1);
    if (p === mod(minor + 11)) b += w * 1.5; // Leitton von Moll
    if (p === mod(major + 7)) a += w * 0.3;
  });
  return b > a * 1.08 ? { tonic: minor, minor: true } : { tonic: major, minor: false };
}

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
// Akkorde für die Takte from…to. dense: zwei Akkorde je 4/4-Takt erlaubt. seed: 0 = der naheliegendste Vorschlag, sonst andere Ideen
export function harmonize(song, sid, from, to, { dense = false, seed = 0, fixed = {} } = {}) {
  const line = readLine(song, sid, from, to), at = starts(song, from, to), rnd = seeded(seed * 7919 + 17), slots = [];
  const { tonic, minor } = modeOf(line, song.measures[from].ks);
  // Im letzten Takt darf der Akkord wechseln, damit das Lied mit einer Schlusswendung endet
  const last = line.at(-1), close = (mi) => last && last.t >= at[mi - from] && last.t < (at[mi - from + 1] ?? Infinity) && last.t - at[mi - from] === 960;
  for (let mi = from; mi <= to; mi++) {
    const m = song.measures[mi], cap = M.capacity(m), n = !dense && cap === 1920 && close(mi) ? 2 : dense && cap >= 1920 && cap % 960 === 0 ? cap / 960 : dense && isCompound(m.ts) && cap === 1440 ? 2 : 1;
    for (let k = 0; k < n; k++) slots.push({ mi, t: at[mi - from] + (cap / n) * k, dur: cap / n, ts: m.ts, first: !k });
  }
  if (!line.length) return { slots: slots.map((s) => ({ ...s, c: palette(tonic, minor)[0] })), tonic, minor };
  const P = palette(tonic, minor), endMel = line.at(-1).t + line.at(-1).dur, lastSlot = slots.reduce((z, s, i) => (s.t < endMel - 1 ? i : z), 0);
  // Auftakt: Beginnt die Melodie erst spät im Takt, setzt die Begleitung mit dem nächsten Takt ein
  const pickup = to > from && line[0].t >= at[1] * 0.55 ? at[1] : 0, firstNote = Math.max(pickup, line[0].t), colour = P.map((c) => (seed ? (rnd() - 0.4) * 0.5 : 0) - (RARE[c.deg] || 0) * (seed ? 0.55 : 1));
  const own = slots.map((s) => {
    const inside = line.filter((x) => x.t < s.t + s.dur && x.t + x.dur > s.t);
    return P.map((c, k) => {
      const T = chordTones(c);
      let v = colour[k] + (seed ? (rnd() - 0.5) * 0.7 : 0);
      for (const x of inside) {
        const a = Math.max(x.t, s.t), d = Math.min(x.t + x.dur, s.t + s.dur) - a, w = Math.min(1.6, d / 480) * (0.35 + weight(a - at[s.mi - from], s.ts));
        for (const m of x.m.slice(-1)) { const i = T.indexOf(mod(m)); v += w * (i < 0 ? -1.15 : [1, 0.95, 0.8, 0.55][i]); }
      }
      return v;
    });
  });
  // Bester Weg durch alle Takte, mit Schlusswendung
  let cost = null;
  const back = [];
  slots.forEach((s, i) => {
    const force = fixed[`${s.mi}:${s.first ? 0 : Math.round((s.t - at[s.mi - from]) / s.dur)}`];
    const now = P.map((c, k) => {
      let v = own[i][k] * 0.8;
      if (i === lastSlot) v += c.deg === 'I' ? (chordTones(c).includes(mod(last.m.at(-1))) ? 6 : 2.2) : 0;
      else if (i > lastSlot) v += c.deg === 'I' ? 3 : 0;
      if (i === lastSlot - 1 && i) v += c.deg === 'V' || c.deg === 'V7' ? 0.7 : c.deg === 'IV' ? 0.2 : 0;
      if (s.t <= firstNote && s.t + s.dur > firstNote) v += c.deg === 'I' ? 0.7 : 0;
      if ((s.mi - from) % 8 === 3 && c.deg === 'V') v += 0.25;
      if (force && !(force.r === c.r && force.q === c.q)) v -= 50;
      return v;
    });
    const f = Array(P.length).fill(0);
    if (cost) now.forEach((v, k) => {
      let best = -Infinity;
      P.forEach((c, j) => { const same = j === k, g = cost[j] + (GO[c.deg][P[k].deg] ?? 0) + (same ? (s.first ? -0.05 : 0.45) : 0); if (g > best) { best = g; f[k] = j; } });
      now[k] = v + best;
    });
    back.push(f);
    cost = now;
  });
  let k = cost.indexOf(Math.max(...cost));
  for (let i = slots.length - 1; i >= 0; i--) { const s = slots[i], want = fixed[`${s.mi}:${s.first ? 0 : Math.round((s.t - at[s.mi - from]) / s.dur)}`]; s.c = want || P[k]; k = back[i][k]; }
  return { slots, tonic, minor, pickup };
}

// ---------- Töne legen ----------
// Akkord mit n Tönen im Umfang, möglichst nah am vorigen Griff
function voicing(c, prev, lo, hi, n = 3) {
  const T = chordTones(c), pool = [];
  for (let m = lo; m <= hi; m++) if (T.includes(mod(m))) pool.push(m);
  let best = null;
  const mid = (lo + hi) / 2;
  for (let i = 0; i + n <= pool.length; i++) {
    const v = pool.slice(i, i + n), miss = T.slice(0, 3).filter((t, k) => !v.some((m) => mod(m) === t) && (n > 2 || k !== 2)).length;
    const c0 = (prev ? v.reduce((s, m, k) => s + Math.abs(m - (prev[k] ?? prev.at(-1))), 0) : 0) + Math.abs(v.reduce((a, b) => a + b, 0) / n - mid) * (prev ? 0.35 : 1) + miss * 14;
    if (!best || c0 < best.c0) best = { v, c0 };
  }
  return best ? best.v : pool.slice(0, n);
}
function near(pcs, prev, lo, hi) { // einzelner Ton, nah am vorigen
  let best = null;
  for (let m = lo; m <= hi; m++) if (pcs.includes(mod(m))) { const c = Math.abs(m - (prev ?? (lo + hi) / 2)); if (best === null || c < best[1]) best = [m, c]; }
  return best?.[0] ?? lo;
}
// Zählzeiten eines Takts: [{ t, len, strong }]
export function pulses(ts) {
  const cap = (1920 * ts[0]) / ts[1], g = isCompound(ts) || (ts[1] === 8 && ts[0] === 3) ? 720 : 480, out = [];
  for (let t = 0; t < cap; t += g) out.push({ t, len: Math.min(g, cap - t), strong: !t || (cap === 1920 && g === 480 && t === 960) || (g === 720 && cap === 2880 && t === 1440) });
  if (ts.join() === '3,8') return [{ t: 0, len: 240, strong: true }, { t: 240, len: 240 }, { t: 480, len: 240 }];
  return out;
}

// ---------- Begleitungen ----------
// Jede Stimme: [Instrument, was sie macht, Lautstärke]
export const STYLES = [
  { id: 'klavier', name: 'Klavier', text: 'Linke Hand wiegt sich in gebrochenen Akkorden', icon: 'piano', parts: [['piano', 'wiege', 0.62]] },
  { id: 'ballade', name: 'Ballade', text: 'Klavier, warme Streicher, sanfter Bass', icon: 'harp', parts: [['piano', 'wiege', 0.58], ['violin', 'liege', 0.42], ['cello', 'liege', 0.45], ['bass', 'grund', 0.55]] },
  { id: 'pop', name: 'Pop', text: 'Klavierakkorde, Bass und Schlagzeug', icon: 'synth', parts: [['piano', 'schlag', 0.58], ['bass', 'puls', 0.62], ['drums', 'pop', 0.55]] },
  { id: 'rock', name: 'Rock', text: 'Gitarre in Achteln, Bass, hartes Schlagzeug', icon: 'guitar', parts: [['guitar', 'riff', 0.68], ['bass', 'achtel', 0.68], ['drums', 'rock', 0.66]] },
  { id: 'marsch', name: 'Marsch', text: 'Tuba, Hörner auf den Nachschlag, Trommel', icon: 'tuba', parts: [['horn', 'nachschlag', 0.5], ['trombone', 'nachschlag', 0.42], ['tuba', 'wechsel', 0.66], ['drums', 'marsch', 0.5]] },
  { id: 'tanz', name: 'Tanz', text: 'Hum-ta-ta mit Streichern, gut für Walzer', icon: 'violin', parts: [['violin', 'nachschlag', 0.46], ['viola', 'nachschlag', 0.44], ['cello', 'wechsel', 0.62], ['harp', 'welle', 0.45]] },
  { id: 'streicher', name: 'Streicher', text: 'Ein ruhiger Teppich aus Geige bis Kontrabass', icon: 'cello', parts: [['violin', 'liege', 0.5], ['viola', 'liege', 0.5], ['cello', 'liege', 0.55], ['contrabass', 'grund', 0.55]] },
  { id: 'orchester', name: 'Großes Orchester', text: 'Beginnt zart und wird immer voller', icon: 'horn', parts: [['flute', 'oben', 0.45], ['clarinet', 'liege', 0.45], ['horn', 'liege', 0.5], ['trumpet', 'signal', 0.42], ['timpani', 'pauke', 0.5], ['harp', 'welle', 0.5], ['violin', 'flirren', 0.45], ['viola', 'liege', 0.5], ['cello', 'schritt', 0.58], ['contrabass', 'grund', 0.6]] },
];
const LAST = 'schluss';

// Was eine Stimme spielt. H: harmonize-Ergebnis, mel: Melodielinie → Linien je Notenzeile (oben, unten)
function play(kind, inst, H, mel, bars) {
  const [lo, hi] = RANGE[inst] || [35, 56], out = [], low = [], S = H.slots, n = S.length, end = mel.length ? mel.at(-1).t + mel.at(-1).dur : 0;
  let prev = null, bass = null;
  const top = (t, d) => { let h = -1; for (const x of mel) if (x.t < t + d && x.t + x.dur > t) h = Math.max(h, x.m.at(-1)); return h; };
  const put = (l, t, dur, m, more) => l.push({ t, dur, m: [].concat(m).sort((a, b) => a - b), ...more });
  S.forEach((s, i) => {
    const c = s.c, root = c.r, fifth = mod(c.r + (c.q === 'd' ? 6 : 7)), last = s.t + s.dur >= end - 1, B = pulses(s.ts).map((p) => ({ ...p })).filter((p) => p.t < s.dur), part = n > 7 ? s.t / Math.max(1, end) : 1, T = chordTones(c);
    if (s.t >= end || H.pickup > s.t) return; // im Auftakt und nach dem letzten Melodieton ist Pause
    const beats = s.first || s.dur === 1920 ? B : B.map((p, k) => ({ ...p, strong: !k }));
    const comp = isCompound(s.ts), sub = (p) => (comp && p.len === 720 ? 3 : 2);
    const chord = (a, b, k = 3) => (prev = voicing(c, prev, a, b, k));
    const deep = (l = lo, h = Math.min(hi, lo + 17)) => (bass = near([root], bass, l, h));
    switch (last && !['pop', 'rock', 'marsch', 'pauke', 'signal'].includes(kind) ? LAST + kind : kind) {
      case 'wiege': { // links Grundton – Quinte – Oktave – Terz, rechts liegt der Akkord
        const b = near([root], bass ?? 45, 36, 52), up = [b, b + (c.q === 'd' ? 6 : 7), b + 12, b + 12 + (['m', 'd'].includes(c.q) ? 3 : 4), b + 12, b + (c.q === 'd' ? 6 : 7)];
        bass = b;
        let k = 0;
        for (const p of beats) for (let q = 0; q < sub(p); q++, k++) put(low, s.t + p.t + (p.len / sub(p)) * q, p.len / sub(p), up[k % (comp ? 6 : k > 7 ? 6 : up.length === 6 && beats.length === 4 ? 4 : 6)] ?? b);
        put(out, s.t, s.dur, chord(55, Math.max(67, Math.min(76, top(s.t, s.dur) - 1 || 72))));
        break;
      }
      case 'schlag':
        put(low, s.t, s.dur, [deep(36, 48), bass + 12]);
        for (const p of beats) put(out, s.t + p.t, p.len, chord(55, 74));
        break;
      case 'riff': { const r = near([root], prev?.[0] ?? 43, 40, 51), g = [r, r + (c.q === 'd' ? 6 : 7), r + 12]; prev = g; for (const p of beats) for (let q = 0; q < sub(p); q++) put(out, s.t + p.t + (p.len / sub(p)) * q, p.len / sub(p), g, p.strong && !q ? { art: ['ac'] } : {}); break; }
      case 'achtel': { deep(28, 40); const next = S[i + 1]?.c.r; beats.forEach((p, k) => { for (let q = 0; q < sub(p); q++) { const go = next !== undefined && next !== root && k === beats.length - 1 && q === sub(p) - 1; put(out, s.t + p.t + (p.len / sub(p)) * q, p.len / sub(p), go ? near([fifth], bass, 28, 45) : bass); } }); break; }
      case 'puls': deep(28, 40); beats.forEach((p, k) => { if (comp || p.len !== 480) put(out, s.t + p.t, p.len, k % 2 ? near([fifth], bass, 28, 45) : bass); else if (p.strong) { put(out, s.t + p.t, 720, bass); if (beats[k + 1]) put(out, s.t + p.t + 720, 240, bass); } else if (!beats[k - 1]?.strong) put(out, s.t + p.t, p.len, bass); }); break;
      case 'grund': put(out, s.t, s.dur, deep()); break;
      case 'wechsel': { deep(); let k = 0; for (const p of beats) if (p.strong || beats.length < 3) put(out, s.t + p.t, p.len === 720 ? 480 : Math.min(480, p.len), k++ % 2 ? near([fifth], bass - 3, lo, hi) : bass, { art: ['st'] }); break; }
      case 'nachschlag': { const g = chord(Math.max(lo, inst === 'trombone' ? 45 : 52), Math.min(hi, inst === 'violin' ? 74 : 69), 2); for (const p of beats) { if (p.len === 720) { put(out, s.t + p.t + 240, 240, g, { art: ['st'] }); put(out, s.t + p.t + 480, 240, g, { art: ['st'] }); } else if (beats.length % 3 === 0 || beats.length === 1) { if (!p.strong) put(out, s.t + p.t, p.len, g, { art: ['st'] }); } else put(out, s.t + p.t + p.len / 2, p.len / 2, g, { art: ['st'] }); } break; }
      case 'liege': case LAST + 'liege': { const at = { violin: [60, 76], viola: [53, 67], cello: [41, 57], clarinet: [58, 74], horn: [50, 65] }[inst] || [lo, hi]; if (inst === 'horn' && part < 0.25) break; if (inst === 'clarinet' && part < 0.12) break; if (inst === 'cello') { put(out, s.t, s.dur, near([root, fifth], prev?.[0], ...at)); prev = out.at(-1).m; } else if (inst === 'horn') put(out, s.t, s.dur, chord(...at, 2)); else { const m = near(inst === 'viola' ? [T[1], T[0]] : [T[2], T[1]], prev?.[0], ...at); prev = [m]; put(out, s.t, s.dur, m); } break; }
      case 'schritt': { deep(36, 50); if (part < 0.3) { put(out, s.t, s.dur, bass); break; } const g = [bass, bass + (c.q === 'd' ? 6 : 7), bass + 12, bass + (c.q === 'd' ? 6 : 7)]; let k = 0; for (const p of beats) for (let q = 0; q < sub(p); q++, k++) put(out, s.t + p.t + (p.len / sub(p)) * q, p.len / sub(p), g[k % (comp ? 3 : 4)]); break; }
      case 'flirren': { const a = chord(60, 76, 2); if (part < 0.5) put(out, s.t, s.dur, a); else for (const p of beats) for (let q = 0; q < sub(p); q++) put(out, s.t + p.t + (p.len / sub(p)) * q, p.len / sub(p), a[q % 2]); break; }
      case 'welle': { const b = near([root], bass, 41, 52), g = []; bass = b; for (let m = b; m < 86 && g.length < 7; m++) if (T.slice(0, 3).includes(mod(m))) g.push(m); let k = 0; for (const p of beats) for (let q = 0; q < sub(p); q++, k++) { const w = k % 12, m = g[w < g.length ? w : Math.max(0, 2 * g.length - 2 - w)] ?? b; put(m < 60 ? low : out, s.t + p.t + (p.len / sub(p)) * q, p.len / sub(p), m); } break; }
      case 'signal': if (part > 0.6 && (s.first || last)) { const g = near([T[2], T[0]], prev?.[0] ?? 67, 60, 74); prev = [g]; if (last) put(out, s.t, s.dur, g); else { put(out, s.t, 240, g, { art: ['ac'] }); put(out, s.t + 240, 240, g, { art: ['st'] }); put(out, s.t + 480, 480, g); } } break;
      case 'pauke': { const deg = c.deg, m = [mod(H.tonic), mod(H.tonic + 7)].includes(root) ? near([root], 46, 40, 53) : null; if (m === null || part < 0.3) break; if (last) put(out, s.t, s.dur, m, { art: ['ac'] }); else if (part > 0.75 && deg.startsWith('V')) for (const p of beats) for (let q = 0; q < sub(p); q++) put(out, s.t + p.t + (p.len / sub(p)) * q, p.len / sub(p), m); else put(out, s.t, 480, m); break; }
      case 'pop': case 'rock': case 'marsch': { // Schlagzeug
        if (last) { put(out, s.t, 480, kind === 'marsch' ? [36, 38] : [36, 49]); break; }
        let k = 0;
        beats.forEach((p, b) => {
          const back = beats.length % 3 === 0 || beats.length === 1 ? b > 0 : b % 2 === 1;
          if (kind === 'marsch') { if (!back) put(out, s.t + p.t, p.len / sub(p), 36); else put(out, s.t + p.t, p.len / sub(p), 38); for (let q = 1; q < sub(p); q++) if (back) put(out, s.t + p.t + (p.len / sub(p)) * q, p.len / sub(p), 38); k++; return; }
          for (let q = 0; q < sub(p); q++, k++) {
            const hit = [q || b || !(s.first && (s.mi - S[0].mi) % 8 === 0) ? 42 : 49];
            if (!q && !back) hit.push(36);
            if (!q && back) hit.push(38);
            if (q === 1 && !back && beats.length === 4 && b === 2) hit.push(36);
            if (kind === 'rock' && q === 1 && b === 0) hit.push(36);
            put(out, s.t + p.t + (p.len / sub(p)) * q, p.len / sub(p), hit);
          }
        });
        break;
      }
      case 'oben': break;
      default: { // Schluss: Grundton oder Akkord aushalten
        if (inst === 'piano' || inst === 'organ' || inst === 'harp') { put(low, s.t, s.dur, [deep(36, 48), bass + 12]); put(out, s.t, s.dur, chord(55, 72)); } else if (['violin', 'viola'].includes(inst)) put(out, s.t, s.dur, near([T[1], T[2]], prev?.[0], ...(inst === 'violin' ? [60, 76] : [53, 67]))); else if (kind === 'riff') { const r = near([root], prev?.[0] ?? 43, 40, 51); put(out, s.t, s.dur, [r, r + 7, r + 12]); } else if (kind === 'nachschlag') put(out, s.t, s.dur, chord(Math.max(lo, 48), Math.min(hi, 69), 2)); else put(out, s.t, s.dur, deep(...(inst === 'bass' ? [28, 40] : inst === 'cello' ? [36, 50] : [lo, Math.min(hi, lo + 17)])));
      }
    }
  });
  // Flöte: ab der Mitte die Melodie eine Oktave höher
  if (kind === 'oben') { const o = octaveFor(mel.map((x) => x.m.at(-1)), 'flute'), half = bars > 3 ? starts0(S, 0.5) : 0; for (const x of mel) if (x.t >= half) put(out, x.t, x.dur, x.m.at(-1) + o); }
  const join = (l) => { const r = []; for (const x of l) { const p = r.at(-1); if (p && ['liege', 'grund'].includes(kind) && p.t + p.dur === x.t && p.m.join() === x.m.join() && p.dur < 3840) p.dur += x.dur; else r.push(x); } return r; };
  return [join(out), join(low)];
}
const starts0 = (S, q) => S[Math.floor(S.length * q)].t;

// Stimme suchen, die in diesen Takten noch frei ist, sonst eine neue anlegen
function freePart(song, inst, from, to, taken) {
  const p = song.parts.find((q) => q.inst === inst && !taken.has(q.id) && !q.mute && song.measures.slice(from, to + 1).every((m) => q.staves.every((s) => !m.ev[s.id]?.some((e) => e.n.length))));
  if (p) return { p, neu: false };
  const np = M.newPart(inst);
  song.parts.push(np);
  return { p: np, neu: true };
}
// In Takten mit „Solo“ oder „Duett“ wären neue Stimmen stumm: Sie gehören dort ab jetzt dazu
function admit(song, from, to, ids) {
  const e = M.ensembleAt(song, from), ms = song.measures;
  if (e && e.k !== 'tutti' && !ms[from].ens) ms[from].ens = { k: e.k, p: [...e.p] };
  const after = M.ensembleAt(song, to);
  if (after && after.k !== 'tutti' && ms[to + 1] && !ms[to + 1].ens) ms[to + 1].ens = { k: after.k, p: [...after.p] };
  for (let i = from; i <= to; i++) if (ms[i].ens && ms[i].ens.k !== 'tutti' && ms[i].ens.p.length) ms[i].ens.p = [...new Set([...ms[i].ens.p, ...ids])];
}
function settle(song, added) {
  if (!added.length) return;
  M.sortParts(song);
  M.numberNames(song.parts);
  M.groupStrings(song, new Set(added));
}
// Schreibt die Begleitung ins Lied. Liefert die Namen der Stimmen
export function accompany(song, sid, from, to, styleId, H, volume = 1) {
  const st = STYLES.find((s) => s.id === styleId), mel = readLine(song, sid, from, to), own = M.partOfStaff(song, sid), taken = new Set([own.id]), added = [], used = [];
  for (const [inst, kind, vol] of st.parts) {
    const [hi, lo] = play(kind, inst, H, mel, to - from + 1);
    // Steht die Melodie schon in der rechten Hand eines Klaviers, übernimmt die linke Hand
    const left = own.staves[1], solo = inst === own.inst && left && left.id !== sid && lo.length && song.measures.slice(from, to + 1).every((m) => !m.ev[left.id]?.some((e) => e.n.length));
    if (solo) { writeLine(song, left.id, from, lo, to - from + 1); used.push(own.id); continue; }
    if (!hi.length && !lo.length) continue;
    const { p, neu } = freePart(song, inst, from, to, taken);
    taken.add(p.id); used.push(p.id);
    if (neu) { added.push(p.id); p.vol = Math.round(Math.min(1, vol * volume) * 100) / 100; }
    if (p.staves[1]) { writeLine(song, p.staves[0].id, from, hi, to - from + 1); writeLine(song, p.staves[1].id, from, lo, to - from + 1); } else writeLine(song, p.staves[0].id, from, hi.length ? hi : lo, to - from + 1);
  }
  admit(song, from, to, used);
  settle(song, added);
  return used;
}

// Linke Hand zur Melodie in der rechten: nur die zweite Zeile desselben Instruments
export function leftHand(song, sid, from, to) {
  const { inst, staves } = M.partOfStaff(song, sid), [, low] = play(inst === 'organ' ? 'schlag' : 'wiege', inst, harmonize(song, sid, from, to), readLine(song, sid, from, to), to - from + 1);
  for (const x of low) x.m = x.m.map((m) => (m > 60 ? m - 12 : m)); // nicht in die Melodie hineingreifen
  writeLine(song, staves[1].id, from, low, to - from + 1);
}

// ---------- Mehrstimmiger Satz ----------
export const GROUPS = {
  chor: { name: 'Chor', text: 'Sopran, Alt, Tenor, Bass', insts: ['soprano', 'alto', 'tenor', 'basso'], icon: 'soprano' },
  streicher: { name: 'Streicher', text: 'Zwei Geigen, Bratsche, Cello, Kontrabass', insts: ['violin', 'violin', 'viola', 'cello'], double: 'contrabass', icon: 'violin' },
  blech: { name: 'Blechbläser', text: 'Trompete, Horn, Posaune, Tuba', insts: ['trumpet', 'horn', 'trombone', 'tuba'], icon: 'trumpet' },
  holz: { name: 'Holzbläser', text: 'Flöte, Oboe, Klarinette, Fagott', insts: ['flute', 'oboe', 'clarinet', 'bassoon'], icon: 'flute' },
};
const FIT = { chor: [[55, 74], [48, 67], [40, 60]], streicher: [[55, 76], [48, 72], [36, 60]], blech: [[50, 72], [43, 64], [29, 53]], holz: [[58, 79], [52, 74], [35, 60]] };
// Vier Stimmen: Die Melodie liegt oben, drei andere kommen dazu. Regeln: nah beieinander, kleine Schritte, keine Quint- und Oktavparallelen
export function voices(mel, H, group, calm = false) {
  const R = FIT[group], ev = [];
  for (const x of mel) for (const s of H.slots) { // an Akkordwechseln teilen
    const a = Math.max(x.t, s.t), b = Math.min(x.t + x.dur, s.t + s.dur);
    if (b - a >= 60) ev.push({ t: a, dur: b - a, m: x.m.at(-1), c: s.c, slot: s, src: x, head: a === x.t });
  }
  const options = ev.map((x) => {
    const T = chordTones(x.c), pc = mod(x.m), in3 = T.slice(0, 3), l = [], pool = ([lo, hi], cap) => { const o = []; for (let m = lo; m <= Math.min(hi, cap); m++) if (T.includes(mod(m))) o.push(m); return o; };
    const bases = pool(R[2], x.m - 5);
    for (const a of pool(R[0], x.m)) {
      if (x.m - a > 14) continue;
      for (const t of pool(R[1], a)) {
        if (a - t > 12) continue;
        for (const b of bases) {
          if (b > t || t - b > 24) continue;
          const all = [pc, mod(a), mod(t), mod(b)];
          let k = 0;
          if (!all.includes(T[1])) k += 9; // ohne Terz klingt es leer
          if (!all.includes(T[0])) k += 6;
          if (x.c.q === '7' && !all.includes(T[3])) k += 1;
          for (const y of in3) k += Math.max(0, all.filter((q) => q === y).length - (y === T[1] ? 1 : 2)) * (y === T[1] ? 2.5 : 1.5);
          if (mod(b) === T[0]) k -= 1.5; else if (mod(b) === T[1]) k += 0.8; else k += 3.5;
          if (x.m === a) k += 1.6;
          if (x.m - a === 1 || (a - t === 1) || (a === t)) k += 2.5;
          if (T.includes(pc) === false && [1, 2].includes(x.m - a)) k += 2;
          if (t - b > 16) k += 1;
          if (x.m - a > 9) k += 0.8;
          l.push({ v: [a, t, b], k });
        }
      }
    }
    if (!l.length) { const a = near(T, x.m - 5, ...R[0]), t = near(T, a - 5, ...R[1]), b = near([T[0]], t - 9, ...R[2]); l.push({ v: [a, t, b].sort((p, q) => q - p), k: 20 }); }
    return l.sort((p, q) => p.k - q.k).slice(0, 70);
  });
  let cost = null;
  const back = [];
  options.forEach((o, i) => {
    const x = ev[i], y = ev[i - 1], f = new Int16Array(o.length), now = o.map((q, k) => {
      if (!cost) return q.k + Math.abs(q.v[0] - (R[0][0] + R[0][1]) / 2) * 0.15;
      let best = Infinity;
      options[i - 1].forEach((p, j) => {
        let c = cost[j];
        if (c >= best) return;
        const same = y.c.r === x.c.r && y.c.q === x.c.q;
        for (let s = 0; s < 3; s++) { const d = Math.abs(q.v[s] - p.v[s]); c += s === 2 ? d * 0.13 + (d > 7 ? (d === 12 ? 1 : 2.5) : 0) : d * 0.32 + (d > 4 ? 1.4 : 0) + (d > 7 ? 3 : 0); }
        if (!same || y.m !== x.m) {
          const A = [y.m, ...p.v], B = [x.m, ...q.v];
          for (let u = 0; u < 4; u++) for (let w = u + 1; w < 4; w++) { const g = mod(A[u] - A[w]), h = mod(B[u] - B[w]); if (g === h && (g === 0 || g === 7) && A[u] !== B[u] && A[w] !== B[w]) c += 4; }
        }
        if (c < best) { best = c; f[k] = j; }
      });
      return best + q.k;
    });
    back.push(f);
    cost = now;
  });
  const lines = [[], [], []];
  if (!ev.length) return lines;
  let k = cost.indexOf(Math.min(...cost));
  const pick = [];
  for (let i = ev.length - 1; i >= 0; i--) { pick[i] = options[i][k].v; k = back[i][k]; }
  ev.forEach((x, i) => {
    for (let s = 0; s < 3; s++) {
      const l = lines[s], p = l.at(-1), m = pick[i][s], next = p && p.t + p.dur === x.t && p.m[0] === m;
      // Gehalten wird, wenn die Melodie den Ton nur weiterhält – oder im ruhigen Satz bis zum nächsten schweren Schlag
      if (next && (!x.head || (calm && x.t !== x.slot.t))) p.dur += x.dur; else l.push({ t: x.t, dur: x.dur, m: [m] });
    }
  });
  return lines;
}
// Schreibt den Satz ins Lied. top: Melodie zusätzlich in die Oberstimme der Gruppe schreiben, falls sie woanders steht
export function arrange(song, sid, from, to, group, H, calm = false) {
  const g = GROUPS[group], own = M.partOfStaff(song, sid), taken = new Set([own.id]), added = [], used = [], count = to - from + 1;
  let mel = readLine(song, sid, from, to).map((x) => ({ ...x, m: [x.m.at(-1)] }));
  const add = (inst, line, vol) => { const { p, neu } = freePart(song, inst, from, to, taken); taken.add(p.id); used.push(p.id); if (neu) { added.push(p.id); p.vol = vol; } writeLine(song, p.staves[0].id, from, line, count); if (p.staves[1]) for (let i = from; i <= to; i++) delete song.measures[i].ev[p.staves[1].id]; };
  const o = own.inst === g.insts[0] ? 0 : octaveFor(mel.map((x) => x.m[0]), g.insts[0]);
  if (o) mel = mel.map((x) => ({ ...x, m: [x.m[0] + o] }));
  if (own.inst !== g.insts[0]) add(g.insts[0], mel.map(({ t, dur, m, ly }) => ({ t, dur, m, ly })), 0.75);
  else used.push(own.id);
  const lines = voices(mel, H, group, calm);
  g.insts.slice(1).forEach((inst, i) => add(inst, lines[i], [0.68, 0.68, 0.74][i]));
  if (g.double) add(g.double, lines[2].map((x) => { const m = x.m[0] - 12 >= 28 ? x.m[0] - 12 : x.m[0]; return { ...x, m: [m] }; }), 0.6);
  admit(song, from, to, used);
  settle(song, added);
  return used;
}
