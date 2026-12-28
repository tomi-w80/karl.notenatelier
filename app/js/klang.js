// Instrumente: lädt die Aufnahmen (klang/*.kna, gebaut von tools/instrumente.py) und lässt Töne erklingen.
// Je Instrument gibt es mehrere Lautstärken und Spieltechniken. Entpackt wird nur, was ein Lied wirklich braucht.
import { INSTRUMENTS } from './model.js';

// gain: Grundlautstärke · rel: Ausklang in s · wet: Hall · dep: Platz auf der Bühne von vorn (0) bis hinten (1)
// kind: bow Streicher, wind Bläser, pluck angeschlagen oder gezupft (klingt von selbst aus), pipe Orgel
export const SOUND = {
  piano: { gain: 1, rel: 0.24, wet: 0.2, dep: 0.15, kind: 'pluck' }, guitar: { gain: 0.95, rel: 0.2, wet: 0.16, dep: 0.1, kind: 'pluck' }, bass: { gain: 1.05, rel: 0.1, wet: 0.05, dep: 0.2, kind: 'pluck' },
  violin: { gain: 0.8, rel: 0.16, wet: 0.26, dep: 0.05, kind: 'bow' }, viola: { gain: 0.8, rel: 0.17, wet: 0.26, dep: 0.1, kind: 'bow' }, cello: { gain: 0.9, rel: 0.2, wet: 0.24, dep: 0.1, kind: 'bow' }, contrabass: { gain: 1, rel: 0.22, wet: 0.2, dep: 0.42, kind: 'bow' },
  violins: { gain: 0.92, rel: 0.24, wet: 0.28, dep: 0.1, kind: 'bow', many: true }, violas: { gain: 0.9, rel: 0.25, wet: 0.28, dep: 0.15, kind: 'bow', many: true }, cellos: { gain: 0.98, rel: 0.26, wet: 0.26, dep: 0.25, kind: 'bow', many: true },
  flute: { gain: 0.62, rel: 0.12, wet: 0.28, dep: 0.4, kind: 'wind' }, piccolo: { gain: 0.42, rel: 0.1, wet: 0.28, dep: 0.38, kind: 'wind' }, oboe: { gain: 0.6, rel: 0.1, wet: 0.26, dep: 0.35, kind: 'wind' },
  clarinet: { gain: 0.66, rel: 0.12, wet: 0.26, dep: 0.38, kind: 'wind' }, bassoon: { gain: 0.76, rel: 0.12, wet: 0.24, dep: 0.38, kind: 'wind' }, sax: { gain: 0.66, rel: 0.12, wet: 0.22, dep: 0.35, kind: 'wind' },
  horn: { gain: 0.8, rel: 0.17, wet: 0.36, dep: 0.95, kind: 'wind', brass: true }, trumpet: { gain: 0.72, rel: 0.12, wet: 0.26, dep: 0.88, kind: 'wind', brass: true }, trombone: { gain: 0.8, rel: 0.14, wet: 0.28, dep: 0.88, kind: 'wind', brass: true }, tuba: { gain: 0.95, rel: 0.16, wet: 0.24, dep: 0.9, kind: 'wind', brass: true },
  organ: { gain: 0.72, rel: 0.14, wet: 0.42, dep: 0.6, kind: 'pipe' }, harp: { gain: 0.9, rel: 0.8, wet: 0.3, dep: 0.42, kind: 'pluck' }, timpani: { gain: 1.15, rel: 0.7, wet: 0.32, dep: 0.98, kind: 'pluck' },
  glockenspiel: { gain: 0.42, rel: 1.1, wet: 0.32, dep: 0.95, kind: 'pluck' }, xylophone: { gain: 0.62, rel: 0.4, wet: 0.24, dep: 0.95, kind: 'pluck' }, drums: { gain: 1, rel: 0.3, wet: 0.12, dep: 0.35, kind: 'pluck' },
  synth: { gain: 0.3, rel: 0.24, wet: 0.18, dep: 0.1, kind: 'synth' }, choir: { gain: 0.72, rel: 0.3, wet: 0.28, dep: 0.5, kind: 'choir' },
};
// Spieltechniken, die ein Instrument kennt. trem heißt je nach Instrument Tremolo, Wirbel oder Flatterzunge.
export const techniques = (inst) => {
  const f = INSTRUMENTS[inst].fam, k = SOUND[inst]?.kind;
  if (k === 'bow') return ['pizz', 'trem', 'sord'];
  if (SOUND[inst]?.brass) return ['sord', 'trem'];
  if (f === 'holz' || f === 'schlag' || k === 'pluck') return ['trem'];
  return [];
};
const GROUP = { violin: 'violins', viola: 'violas', cello: 'cellos', contrabass: 'contrabass' };
export const canGroup = (inst) => !!GROUP[inst];
export const bankOf = (p) => INSTRUMENTS[p.inst].bank || (p.grp && GROUP[p.inst]) || p.inst;
export const FILES = [...new Set(Object.keys(INSTRUMENTS).filter((k) => k !== 'synth' && !INSTRUMENTS[k].bank).concat(Object.values(GROUP)))];

// ---------- Lautstärke ----------
// Dynamik (1 = mf) als Stelle zwischen ganz leise (0) und ganz laut (1): wählt die Aufnahme und die Klangfarbe
const strength = (amp) => Math.max(0, Math.min(1, 0.08 + (0.84 * (Math.log(Math.max(0.02, amp)) + 1.61)) / 2.376));

// ---------- Laden ----------
const banks = {}; // name → { tech, raw, sr } oder ein laufendes Laden
let used = 0;
const decoders = {};
export const decoder = (sr) => (decoders[sr] ??= (() => { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; try { return new O(1, 1, sr); } catch { return new O(1, 1, 44100); } })());
export function loadBank(name) {
  if (name === 'synth' || name === 'choir') return Promise.resolve(null);
  const b = (banks[name] ??= {});
  return (b.load ??= (async () => {
    const r = await fetch(`klang/${name}.kna`);
    if (!r.ok) throw new Error(`Der Klang „${name}“ konnte nicht geladen werden.`);
    const raw = await r.arrayBuffer(), n = new DataView(raw).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 8, n)));
    Object.assign(b, { raw, from: 8 + n, sr: head.sr, tech: head.tech, name });
    for (const l of Object.values(b.tech)) { const v = [...new Set(l.map((s) => s.v))].sort(); l.layers = v; }
    return b;
  })().catch((e) => { delete banks[name]; throw e; }));
}
// Eine Aufnahme entpacken. Browser schneiden den Vorlauf der MP3-Datei unterschiedlich ab, deshalb wird er an der Länge erkannt.
function decode(b, s) {
  return (s.wait ??= (async () => {
    const D = decoder(b.sr), data = b.raw.slice(b.from + s.o, b.from + s.o + s.b), buf = await new Promise((ok, no) => { const p = D.decodeAudioData(data, ok, no); p?.then?.(ok, no); });
    const k = buf.sampleRate, u = k / b.sr, extra = Math.round(buf.length / u) - s.n, pad = extra > 1000 ? 1105 / b.sr : 0;
    s.pad = pad;
    if (s.lp) s.loop = s.lp.map((x) => x / b.sr + pad);
    // Wie schnell steht der Ton? Danach richtet sich, wie viel vom Anstrich bei kurzen Noten wegfällt
    const d = buf.getChannelData(0), h = Math.floor(0.01 * k), rms = (t) => { let e = 0; const a = Math.floor((t + pad) * k); for (let i = a; i < a + h && i < d.length; i++) e += d[i] * d[i]; return Math.sqrt(e / h); };
    let full = 0; for (let t = 0.25; t < 0.6; t += 0.05) full = Math.max(full, rms(t));
    s.att = 0;
    if (s.lp) while (s.att < 0.3 && rms(s.att) < full * 0.5) s.att += 0.01;
    used += buf.length * buf.numberOfChannels * 4;
    s.size = buf.length * buf.numberOfChannels * 4;
    return (s.buf = buf);
  })().catch((e) => { s.wait = null; throw e; }));
}
// Speicher freigeben: Aufnahmen, die das aktuelle Lied nicht braucht
function clean(keep) {
  if (used < 160e6) return;
  for (const b of Object.values(banks)) for (const l of Object.values(b.tech || {})) for (const s of l) if (s.buf && !keep.has(s)) { used -= s.size; s.buf = s.wait = null; }
}

// ---------- Auswählen ----------
const hash = (a, b) => { let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Beste Aufnahme einer Technik: erst die Lautstärke, dann der nächste Ton, bei Wiederholung im Wechsel
function pick(b, tech, midi, d, i = 0, other = 0) {
  const l = b.tech[tech];
  if (!l) return null;
  if (b.name === 'drums') { const m = l.filter((s) => s.m === midi); if (!m.length) return null; const v = m.reduce((a, s) => Math.min(a, Math.abs(s.v - d)), 9), r = m.filter((s) => Math.abs(s.v - d) < v + 0.01); return r[i % r.length]; }
  const v = l.layers.reduce((a, x) => (Math.abs(x - d) < Math.abs(a - d) ? x : a));
  const near = l.filter((s) => Math.abs(s.v - v) < 0.26 / l.layers.length + 0.01).map((s) => [Math.abs(s.m - midi) + Math.abs(s.v - v) * 2, s]).sort((a, z) => a[0] - z[0]);
  const same = near.filter(([x]) => x < near[0][0] + 0.6);
  // other: eine andere Aufnahme als sonst, damit Bogenwechsel und zweite Pulte nicht gleich klingen
  if (other) { const far = near.filter(([x, s]) => s !== near[i % same.length][1] && x < near[0][0] + 5); if (far.length) return far[(other - 1) % Math.min(2, far.length)][1]; }
  return same[i % same.length][1];
}
// Was für eine Note gebraucht wird: { shots: [{ s, at, off, w, one }], syn }
// lean: mit möglichst wenig Rechenarbeit, wenn sehr viele Töne zugleich klingen
function plan(b, S, n, dur, lean = false) {
  const d = strength(n.amp), has = (t) => !!b.tech[t], i = n.i || 0, bow = S.kind === 'bow', wind = S.kind === 'wind', nv = has('nv');
  let tech = 'sus', one = S.kind === 'pluck', syn = '';
  if (n.tq === 'pizz' && has('pizz')) { tech = 'pizz'; one = true; }
  else if (n.tq === 'trem') { if (has('trem') && (b.name !== 'drums' || n.midi === 38)) { tech = 'trem'; one = false; } else syn = wind ? 'flz' : one ? 'roll' : ''; }
  else if (n.tq === 'sord') { if (has('sord')) tech = 'sord'; else syn = 'sord'; }
  if (tech === 'sus' && has('stac') && !n.leg && !n.pre && (n.gate || dur < 0.17)) { tech = 'stac'; one = true; }
  if (tech === 'sus' && nv && (n.vib === false || dur < 0.32)) tech = 'nv';
  // Fehlt mit Vibrato ein naher Ton, hilft die Aufnahme ohne
  if (tech === 'sus' && nv) { const gap = (t) => b.tech[t].reduce((a, s) => Math.min(a, Math.abs(s.m - n.midi)), 99); if (gap('sus') > 2.6 && gap('nv') < gap('sus') - 1) tech = 'nv'; }
  const shots = [], add = (o) => { if (o.s) shots.push(o); };
  const ends = n.env ? [n.amp, ...n.env.map((x) => x[1])].map(strength) : [d], lo = Math.min(...ends), hi = Math.max(...ends), L = b.tech[tech].layers;
  const a = pick(b, tech, n.midi, n.env ? lo : d, i), z = n.env && !lean && L.length > 1 && !one ? pick(b, tech, n.midi, hi, i) : null;
  if (z && a && z.v - a.v > 0.15) { add({ s: a, lo: a.v, hi: z.v, side: 0 }); add({ s: z, lo: a.v, hi: z.v, side: 1 }); } else add({ s: n.env ? pick(b, tech, n.midi, (lo + hi) / 2, i) : a });
  if (n.ac && !lean && has('stac') && tech !== 'stac' && !one) add({ s: pick(b, 'stac', n.midi, Math.min(1, d + 0.1), i), one: true, w: 0.6 });
  // Kontrabässe als Gruppe: zwei Pulte aus verschiedenen Aufnahmen
  if (n.grp && !lean && b.name === 'contrabass') add({ s: pick(b, tech, n.midi, d, i, 1), w: 0.75, late: 0.012 });
  for (const x of shots) x.one ??= one;
  // Bogenwechsel: Ein langer Ton wird weitergestrichen, laut früher als leise
  if (bow && !one && tech !== 'trem' && shots.length && !z) {
    const step = (S.many ? 3.2 : 4.4 - 2 * d) * (0.92 + 0.16 * hash(i, 3));
    for (let t = step, k = 1; t < dur - 0.7 && k < 40; t += step, k++) add({ s: pick(b, tech, n.midi, d, i, k % 2 ? 1 : 0), at: t, turn: true, one: false });
  }
  return { shots, tech, syn, one, d, dur };
}
// Alle Aufnahmen laden, die diese Noten brauchen: [{ bank, notes: [Note mit len in s] }]
export async function prepare(list) {
  const need = new Map(), keep = new Set();
  await Promise.all(list.map(async ({ bank, notes }) => {
    const b = await loadBank(bank);
    if (!b) return;
    for (const n of notes) for (const x of plan(b, SOUND[bank], n, n.len).shots) { need.set(x.s, b); keep.add(x.s); }
  }));
  clean(keep);
  const jobs = [...need].filter(([s]) => !s.buf);
  let k = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (k < jobs.length) { const [s, b] = jobs[k++]; await decode(b, s); } }));
}

// ---------- Ein Ton ----------
// n: { midi, amp, vel, env, tq, gate, ac, leg, pre, i, vib, grp } · dur in Sekunden, Infinity: klingt bis stop()
export const levelOf = (S, n) => S.gain * (0.55 + 0.45 * (n.vel ?? 0.8) ** 2) * n.amp * (n.hum || 1);
export function tone(ctx, dest, bank, n, when, dur, lean = false) {
  const S = SOUND[bank], level = levelOf(S, n);
  if (bank === 'synth') return synth(ctx, dest, S, n, when, dur, level);
  const b = banks[bank];
  if (!b?.tech) { loadBank(bank).catch(() => {}); return null; }
  const P = plan(b, S, n, dur === Infinity ? 1 : dur, lean), out = ctx.createGain(), nodes = [out], src = [], at = n.pre ? 0.07 : S.kind === 'bow' && P.tech !== 'stac' ? 0.02 + 0.05 * (1 - P.d) : S.kind === 'wind' ? 0.012 + 0.02 * (1 - P.d) : 0.002;
  let long = 0;
  for (const x of P.shots) {
    let s = x.s;
    if (!s.buf) { // noch nicht entpackt: nachholen und so lange die nächste fertige nehmen
      decode(b, s).catch(() => {});
      s = b.tech[P.tech].filter((y) => y.buf && (bank !== 'drums' || y.m === n.midi)).sort((p, q) => Math.abs(p.m - n.midi) - Math.abs(q.m - n.midi))[0];
      if (!s) continue;
    }
    const q = ctx.createBufferSource(), g = ctx.createGain(), t0 = when + (x.at || 0) + (x.late || 0), rate = bank === 'drums' ? 1 : 2 ** ((n.midi - s.m) / 12);
    q.buffer = s.buf; q.playbackRate.value = rate;
    if (s.loop && !x.one) { q.loop = true; [q.loopStart, q.loopEnd] = s.loop; }
    // Bei schnellen und gebundenen Noten fällt der langsame Anstrich weg
    const cut = x.one ? 0 : x.turn || n.pre ? s.att + 0.09 : Math.max(0, s.att - (dur < 0.4 ? 0.02 : 0.055)), gain = s.g * (x.w ?? 1), fade = x.turn ? (S.many ? 0.32 : 0.09) : at;
    // Klangfarbe: leiser gespielt heißt dunkler, lauter heißt heller, auch zwischen den Aufnahmen
    const shade = (a) => S.kind === 'pipe' ? 0 : Math.max(-15, Math.min(7, (strength(a) - s.v) * (S.brass ? 26 : S.kind === 'pluck' ? 20 : 18)));
    // Das Filter kostet mehr Rechenzeit als der Ton selbst: weglassen, wo man es kaum hört
    const tilt = (n.env ? lean : Math.abs(shade(n.amp)) < (lean ? 4 : 0.8)) ? null : ctx.createBiquadFilter();
    if (tilt) { tilt.type = 'highshelf'; tilt.frequency.value = Math.max(1400, Math.min(6000, 440 * 2 ** ((n.midi - 69) / 12) * 3.5));
    tilt.gain.setValueAtTime(shade(n.amp), t0); }
    const mix = (a) => { if (x.side === undefined) return gain; const w = Math.max(0, Math.min(1, (strength(a) - x.lo) / (x.hi - x.lo))) * (Math.PI / 2); return gain * (x.side ? Math.sin(w) : Math.cos(w)); };
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(mix(n.amp), t0 + fade);
    if (n.env) {
      let pa = n.amp, pt = 0;
      for (const [t, a] of n.env) { for (const k of [0.5, 1]) { const tt = Math.max(fade + 0.01, pt + (t - pt) * k), aa = pa + (a - pa) * k; tilt?.gain.linearRampToValueAtTime(shade(aa), when + tt); if (x.side !== undefined) g.gain.linearRampToValueAtTime(mix(aa), when + tt); } pa = a; pt = t; }
    }
    // Der nächste Bogen löst diesen ab
    const nx = P.shots[P.shots.indexOf(x) + 1];
    let over = 0;
    if (nx?.turn) { const e = when + nx.at, f = S.many ? 0.36 : 0.08; g.gain.setValueAtTime(gain, e); g.gain.linearRampToValueAtTime(0, e + f); over = e + f + 0.02; }
    q.connect(g); if (tilt) { g.connect(tilt); tilt.connect(out); nodes.push(tilt); } else g.connect(out);
    if (P.syn === 'roll') { roll(ctx, q, g, s, rate, gain, t0, dur, n.i || 0, src); } else { q.start(t0, s.pad + cut * rate); if (over) q.stop(over); }
    src.push(q); nodes.push(g);
    long = Math.max(long, x.one ? (x.at || 0) + (s.buf.duration - s.pad) / rate : Infinity);
  }
  if (!src.length) return null;
  let tail = out;
  const then = (x) => { tail.connect(x); tail = x; nodes.push(x); }, eq = (type, f, gain, q) => { const e = ctx.createBiquadFilter(); e.type = type; e.frequency.value = f; e.gain.value = gain; if (q) e.Q.value = q; then(e); };
  if (P.syn === 'sord') { if (S.brass) { eq('highpass', 380, 0); eq('peaking', 1750, 9, 1.1); eq('highshelf', 5000, -4); } else { eq('highshelf', 1700, -9); eq('peaking', 450, 2, 0.8); } }
  if (P.syn === 'flz') { const o = ctx.createOscillator(), a = ctx.createGain(), f = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 23; a.gain.value = 0.42; f.gain.value = 0.6; o.connect(a); a.connect(f.gain); then(f); o.start(when); src.push(o); }
  if (n.env) { const e = ctx.createGain(); e.gain.setValueAtTime(1, when); for (const [s, a] of n.env) e.gain.linearRampToValueAtTime(a / n.amp, when + Math.max(0.01, s)); then(e); }
  else if (!P.one && dur > 0.9 && dur < Infinity && S.kind !== 'pipe') { // lange Töne leben: sie wachsen etwas und werden zum Ende hin leiser
    const e = ctx.createGain(); e.gain.setValueAtTime(0.93, when); e.gain.linearRampToValueAtTime(1.06, when + dur * 0.42); e.gain.linearRampToValueAtTime(n.leg ? 0.98 : 0.9, when + dur); then(e);
  }
  const loud = level * (P.syn === 'sord' ? 0.7 : 1);
  out.gain.setValueAtTime(loud, when);
  return finish(ctx, dest, { out, tail, nodes, src, level: loud, when, dur, S, one: P.one && P.syn !== 'roll', long, at, ring: P.tech === 'stac' || P.tech === 'pizz' || bank === 'drums' });
}
// Wirbel aus einzelnen Schlägen: Klavier, Xylofon, Harfe …
function roll(ctx, q, g, s, rate, gain, t0, dur, i, src) {
  const end = dur === Infinity ? 6 : dur;
  q.start(t0, s.pad);
  for (let t = 0.075, k = 1; t < end - 0.02 && k < 200; k++) {
    const x = ctx.createBufferSource(), y = ctx.createGain();
    x.buffer = s.buf; x.playbackRate.value = rate * (1 + (hash(i, k) - 0.5) * 0.002);
    y.gain.value = 0.62 + 0.3 * hash(k, i); x.connect(y); y.connect(g);
    x.start(t0 + t, s.pad); x.stop(t0 + t + 0.6); src.push(x);
    t += 0.07 + 0.012 * hash(i, k * 3);
  }
}
function finish(ctx, dest, { out, tail, nodes, src, level, when, dur, S, long, at, ring }) {
  tail.connect(dest);
  const base = level;
  let off = Infinity, fall = 1; // ab wann und wie schnell der Ton ausklingt
  const v = {
    end: when + long, start: when, cost: src.length, level, kind: S.kind,
    // Wie laut der Ton zur Zeit t noch ist, geschätzt
    now: (t) => (t < when ? level : level * (S.kind === 'pluck' ? Math.exp((when - t) / 1.4) : 1) * (t > off ? Math.exp((off - t) / fall) : 1)),
    // Schnell und ohne Knacken ausblenden, auch wenn der Ton schon ausklingt
    drop(t, rel = 0.05) { try { const g = t > off ? base * Math.exp((off - t) / fall) : base; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(g, t); out.gain.setTargetAtTime(0, t, rel); src.forEach((o) => { try { o.stop(t + rel * 6); } catch { /* schon zu Ende */ } }); off = Math.min(off, t); fall = rel; v.end = t + rel * 6; v.gone = true; } catch { /* schon beendet */ } },
    stop(t, rel = S.rel) {
      t = Math.max(t, when + at);
      try { out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(base, t); out.gain.setTargetAtTime(0, t, rel / 3.2); off = t; fall = rel / 3.2; src.forEach((o) => { try { o.stop(t + rel * 2.2); } catch { /* schon zu Ende */ } }); v.end = t + rel * 2.2; } catch { /* schon beendet */ }
    },
    kill() { try { out.gain.cancelScheduledValues(0); out.gain.value = 0; src.forEach((o) => { try { o.stop(); } catch { /* egal */ } }); } catch { /* schon beendet */ } },
  };
  let left = src.length;
  src.forEach((o) => { o.onended = () => { if (!--left) nodes.forEach((x) => x.disconnect()); }; });
  if (!ring && dur < Infinity) v.stop(when + Math.max(0.05, dur));
  return v;
}
// Synthesizer: gestimmte Sägezähne, links und rechts verteilt, mit Filter, der sich beim Anschlag öffnet
function synth(ctx, dest, S, n, when, dur, level) {
  const out = ctx.createGain(), f = 440 * 2 ** ((n.midi - 69) / 12), d = strength(n.amp), lp = ctx.createBiquadFilter(), src = [], nodes = [out, lp];
  lp.type = 'lowpass'; lp.Q.value = 2.5;
  lp.frequency.setValueAtTime(Math.min(14000, f * (3 + 10 * d) + 500), when);
  lp.frequency.exponentialRampToValueAtTime(Math.min(9000, f * (1.6 + 2.4 * d) + 250), when + 0.5);
  for (const [type, mul, det, a, pan] of [['sawtooth', 1, -9, 0.3, -0.6], ['sawtooth', 1, 8, 0.3, 0.6], ['sawtooth', 2, 3, 0.1, 0], ['triangle', 1, 0, 0.25, 0], ['square', 0.5, 0, 0.16, 0]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner?.();
    o.type = type; o.frequency.value = f * mul; o.detune.value = det; g.gain.value = a;
    o.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(lp); nodes.push(p); } else g.connect(lp);
    o.start(when); src.push(o); nodes.push(g);
  }
  lp.connect(out);
  let tail = out;
  if (n.env) { const e = ctx.createGain(); e.gain.setValueAtTime(1, when); for (const [s, a] of n.env) e.gain.linearRampToValueAtTime(a / n.amp, when + Math.max(0.01, s)); out.connect(e); tail = e; nodes.push(e); }
  out.gain.setValueAtTime(0, when); out.gain.linearRampToValueAtTime(level, when + 0.014);
  const v = finish(ctx, dest, { out, tail, nodes, src, level, when, dur, S, long: Infinity, at: 0.014 });
  return v;
}
