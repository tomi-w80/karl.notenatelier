// Das musikalische Modell: Lied → Takte → Stimmen → Noten, dazu alle Bearbeitungen.
// Keine Oberfläche, damit alles auch ohne Browser getestet werden kann.

export const DUR = { 1: 1920, 2: 960, 4: 480, 8: 240, 16: 120, 32: 60 };
export const DUR_NAME = { 1: 'Ganze', 2: 'Halbe', 4: 'Viertel', 8: 'Achtel', 16: 'Sechzehntel', 32: 'Zweiunddreißigstel' };

// step: Tonstufe ohne Vorzeichen, C4 = 28. bottom: unterste Notenlinie.
export const CLEFS = {
  treble: { name: 'Violinschlüssel', bottom: 30, glyph: 'gClef', at: 3, shift: 0 },
  bass: { name: 'Bassschlüssel', bottom: 18, glyph: 'fClef', at: 1, shift: 0 },
  treble8: { name: 'Violinschlüssel, 8 tiefer', bottom: 30, glyph: 'gClef8vb', at: 3, shift: -12 },
  bass8: { name: 'Bassschlüssel, 8 tiefer', bottom: 18, glyph: 'fClef8vb', at: 1, shift: -12 },
  treble8up: { name: 'Violinschlüssel, 8 höher', bottom: 30, glyph: 'gClef8va', at: 3, shift: 12 },
  alto: { name: 'Altschlüssel', bottom: 24, glyph: 'cClef', at: 2, shift: 0 },
  tenor: { name: 'Tenorschlüssel', bottom: 22, glyph: 'cClef', at: 1, shift: 0 },
  perc: { name: 'Schlagzeugschlüssel', bottom: 30, glyph: 'percClef', at: 2, shift: 0 },
};

// Instrumentenfamilien in der Reihenfolge einer Orchesterpartitur
export const FAMILIES = { holz: 'Holzbläser', blech: 'Blechbläser', schlag: 'Schlagwerk', tasten: 'Tasten und Zupfinstrumente', chor: 'Chor', streicher: 'Streicher' };
// bank: gemeinsame Aufnahmen (Chor) · oct: Oktave der Klaviatur · pan: Platz im Raum von links (-1) bis rechts (1)
export const INSTRUMENTS = {
  piano: { name: 'Klavier', short: 'Klav.', fam: 'tasten', clefs: ['treble', 'bass'], gm: 0, hands: true, pan: 0, oct: 4 },
  bass: { name: 'Bass', short: 'Bass', fam: 'tasten', clefs: ['bass8'], gm: 33, pan: 0.05, oct: 2 },
  guitar: { name: 'Gitarre', short: 'Git.', fam: 'tasten', clefs: ['treble8'], gm: 24, pan: 0.3, oct: 3 },
  violin: { name: 'Violine', short: 'Vl.', fam: 'streicher', clefs: ['treble'], gm: 40, pan: -0.35, oct: 4 },
  cello: { name: 'Cello', short: 'Vc.', fam: 'streicher', clefs: ['bass'], gm: 42, pan: 0.25, oct: 3 },
  flute: { name: 'Flöte', short: 'Fl.', fam: 'holz', clefs: ['treble'], gm: 73, pan: -0.2, oct: 5 },
  organ: { name: 'Orgel', short: 'Org.', fam: 'tasten', clefs: ['treble', 'bass'], gm: 19, hands: true, pan: 0, oct: 4 },
  trumpet: { name: 'Trompete', short: 'Trp.', fam: 'blech', clefs: ['treble'], gm: 56, pan: 0.2, oct: 4 },
  drums: { name: 'Schlagzeug', short: 'Schl.', fam: 'schlag', clefs: ['perc'], gm: 0, pan: 0, oct: 4 },
  synth: { name: 'Synthesizer', short: 'Synth.', fam: 'tasten', clefs: ['treble', 'bass'], gm: 81, hands: true, one: true, pan: -0.1, oct: 4 },
  piccolo: { name: 'Piccoloflöte', short: 'Picc.', fam: 'holz', clefs: ['treble8up'], gm: 72, pan: -0.25, oct: 6 },
  oboe: { name: 'Oboe', short: 'Ob.', fam: 'holz', clefs: ['treble'], gm: 68, pan: 0.08, oct: 5 },
  clarinet: { name: 'Klarinette', short: 'Klar.', fam: 'holz', clefs: ['treble'], gm: 71, pan: -0.12, oct: 4 },
  sax: { name: 'Saxofon', short: 'Sax.', fam: 'holz', clefs: ['treble'], gm: 65, pan: -0.05, oct: 4 },
  bassoon: { name: 'Fagott', short: 'Fg.', fam: 'holz', clefs: ['bass'], gm: 70, pan: 0.14, oct: 3 },
  horn: { name: 'Waldhorn', short: 'Hr.', fam: 'blech', clefs: ['treble'], gm: 60, pan: -0.28, oct: 4 },
  trombone: { name: 'Posaune', short: 'Pos.', fam: 'blech', clefs: ['bass'], gm: 57, pan: 0.32, oct: 3 },
  tuba: { name: 'Tuba', short: 'Tb.', fam: 'blech', clefs: ['bass'], gm: 58, pan: 0.38, oct: 2 },
  timpani: { name: 'Pauke', short: 'Pk.', fam: 'schlag', clefs: ['bass'], gm: 47, pan: 0.1, oct: 2 },
  glockenspiel: { name: 'Glockenspiel', short: 'Glsp.', fam: 'schlag', clefs: ['treble8up'], gm: 9, pan: -0.4, oct: 6 },
  xylophone: { name: 'Xylofon', short: 'Xyl.', fam: 'schlag', clefs: ['treble'], gm: 13, pan: -0.45, oct: 5 },
  harp: { name: 'Harfe', short: 'Hrf.', fam: 'tasten', clefs: ['treble', 'bass'], gm: 46, hands: true, pan: -0.42, oct: 4 },
  soprano: { name: 'Sopran', short: 'S.', fam: 'chor', clefs: ['treble'], gm: 52, bank: 'choir', pan: -0.35, oct: 4 },
  alto: { name: 'Alt', short: 'A.', fam: 'chor', clefs: ['treble'], gm: 52, bank: 'choir', pan: -0.12, oct: 4 },
  tenor: { name: 'Tenor', short: 'T.', fam: 'chor', clefs: ['treble8'], gm: 52, bank: 'choir', pan: 0.12, oct: 3 },
  basso: { name: 'Bass (Chor)', short: 'B.', fam: 'chor', clefs: ['bass'], gm: 52, bank: 'choir', pan: 0.35, oct: 3 },
  viola: { name: 'Bratsche', short: 'Br.', fam: 'streicher', clefs: ['alto'], gm: 41, pan: 0.1, oct: 4 },
  contrabass: { name: 'Kontrabass', short: 'Kb.', fam: 'streicher', clefs: ['bass8'], gm: 43, pan: 0.4, oct: 2 },
};
// Von oben nach unten, wie im Orchester üblich
export const SCORE_ORDER = ['piccolo', 'flute', 'oboe', 'clarinet', 'sax', 'bassoon', 'horn', 'trumpet', 'trombone', 'tuba', 'timpani', 'drums', 'glockenspiel', 'xylophone', 'harp', 'piano', 'organ', 'synth', 'guitar', 'bass', 'soprano', 'alto', 'tenor', 'basso', 'violin', 'viola', 'cello', 'contrabass'];
export const CASTS = [
  ['Streichquartett', { violin: 2, viola: 1, cello: 1 }],
  ['Streichorchester', { violin: 2, viola: 1, cello: 1, contrabass: 1 }],
  ['Kammerorchester', { flute: 1, oboe: 1, clarinet: 1, bassoon: 1, horn: 1, violin: 2, viola: 1, cello: 1, contrabass: 1 }],
  ['Sinfonieorchester', { piccolo: 1, flute: 1, oboe: 1, clarinet: 1, bassoon: 1, horn: 2, trumpet: 1, trombone: 1, tuba: 1, timpani: 1, glockenspiel: 1, xylophone: 1, harp: 1, violin: 2, viola: 1, cello: 1, contrabass: 1 }],
  ['Blasorchester', { piccolo: 1, flute: 1, oboe: 1, clarinet: 2, sax: 1, bassoon: 1, horn: 1, trumpet: 2, trombone: 1, tuba: 1, timpani: 1, drums: 1 }],
  ['Chor', { soprano: 1, alto: 1, tenor: 1, basso: 1 }],
  ['Chor und Klavier', { piano: 1, soprano: 1, alto: 1, tenor: 1, basso: 1 }],
  ['Chor und Orchester', { flute: 1, oboe: 1, clarinet: 1, bassoon: 1, horn: 1, trumpet: 1, timpani: 1, soprano: 1, alto: 1, tenor: 1, basso: 1, violin: 2, viola: 1, cello: 1, contrabass: 1 }],
];

// ---------- Musikalische Zeichen ----------
// Am Ereignis e: dyn = Lautstärke · hp = '<' oder '>' beginnt, hpe = Gabel endet · sl = Bindebogen beginnt, sle = endet
//                art = Liste aus st (Staccato), ac (Akzent), fe (Fermate) · ly = Liedtext je Strophe
// Am Takt m:     rs = Wiederholung beginnt · re = Wiederholung endet, Zahl der Durchgänge · vt = Klammer 1 oder 2
//                ens = Besetzung ab hier: { k, p: [Stimmen] }
export const DYNAMICS = { pp: 0.2, p: 0.36, mp: 0.62, mf: 1, f: 1.5, ff: 2.15 };
export const DYN_NAME = { pp: 'Pianissimo, sehr leise', p: 'Piano, leise', mp: 'Mezzopiano, halbleise', mf: 'Mezzoforte, halblaut', f: 'Forte, laut', ff: 'Fortissimo, sehr laut' };
const LEVELS = Object.keys(DYNAMICS);
export const ARTS = { st: 'Staccato', te: 'Tenuto', ac: 'Akzent', fe: 'Fermate' };
// Spieltechnik, gilt ab der Note bis zur nächsten Angabe: e.tq. Welche ein Instrument kann, steht in klang.js (techniques).
export const TECHS = { norm: 'normal', pizz: 'pizz.', trem: 'trem.', sord: 'con sord.' };
export const techText = (tq, fam) => (tq === 'norm' ? (fam === 'streicher' ? 'arco' : 'normal') : tq === 'trem' ? ({ holz: 'Flatterzunge', blech: 'Flatterzunge', schlag: 'Wirbel' }[fam] || 'trem.') : TECHS[tq]);
// Tempowechsel am Takt: m.tp = { k: 'set' | 'rit' | 'acc' | 'atempo', bpm, n: Takte }
export const TEMPOS = { set: 'Neues Tempo', rit: 'Langsamer werden', acc: 'Schneller werden', atempo: 'Zurück zum Tempo' };
export const bpmText = (tp) => ({ set: `♩ = ${Math.round(tp.bpm)}`, rit: 'rit.', acc: 'accel.', atempo: 'a tempo' }[tp.k]);
// Der Dirigent bestimmt, wie frei gespielt wird
export const STYLES = { streng: ['Genau', 'exakt nach Noten, ohne Schwankungen'], natur: ['Natürlich', 'kleine Unterschiede wie bei echten Spielern'], frei: ['Ausdrucksvoll', 'das Tempo atmet, Phrasen blühen auf, der Schluss wird breiter'] };
// Chor des Liedes: song.choir = { k: Art, n: Sänger, vow: Vokal ohne Text, br: Atem 0…1, vi: Vibrato 0…1 }
export const CHOIRS = { klar: 'Klare Stimmen', konzert: 'Konzertchor', kirche: 'Kirchenchor', kinder: 'Kinderchor', jugend: 'Jugendchor', frauen: 'Frauenchor', maenner: 'Männerchor' };
export const VOWELS = { a: 'Ah', o: 'Oh', u: 'Uh', e: 'Eh', i: 'Ih', m: 'Summen' };
export const choirOf = (song) => ({ k: 'klar', n: 32, vow: 'a', br: 0.5, vi: 0.5, ...song.choir });
export const ENSEMBLES = { solo: ['Solo', 1], duett: ['Duett', 2], trio: ['Trio', 3], quartett: ['Quartett', 4], tutti: ['Tutti', 0] };
export const VERSES = 4;
const START_MARKS = ['dyn', 'hp', 'sl', 'ly', 'tq'], END_MARKS = ['hpe', 'sle'];
const has = (e, k) => !!e.art?.includes(k);
export const hasArt = has;

// Schlagzeug: Tonstufe im System → General-MIDI-Taste, Notenkopf
export const DRUMS = [
  { step: 31, midi: 36, name: 'Bassdrum' },
  { step: 35, midi: 38, name: 'Snare' },
  { step: 39, midi: 42, name: 'Hi-Hat', x: true },
  { step: 41, midi: 46, name: 'Hi-Hat offen', x: true },
  { step: 29, midi: 44, name: 'Hi-Hat Pedal', x: true },
  { step: 33, midi: 41, name: 'Standtom' },
  { step: 36, midi: 45, name: 'Tom tief' },
  { step: 37, midi: 48, name: 'Tom hoch' },
  { step: 38, midi: 51, name: 'Ride', x: true },
  { step: 40, midi: 49, name: 'Crash', x: true },
  { step: 34, midi: 37, name: 'Rimshot', x: true },
  { step: 32, midi: 39, name: 'Klatschen', x: true },
  { step: 42, midi: 56, name: 'Cowbell', x: true },
];
export const drumAt = (step) => DRUMS.reduce((a, b) => (Math.abs(b.step - step) < Math.abs(a.step - step) ? b : a));

const PC = [0, 2, 4, 5, 7, 9, 11];
export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'H'];
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];

let counter = 0;
export const uid = () => Date.now().toString(36) + (counter++).toString(36) + Math.random().toString(36).slice(2, 6);
const mod7 = (n) => ((n % 7) + 7) % 7;

// tr: Teil einer Triole, drei Noten in der Zeit von zweien. Eine Triole ist immer vollständig (notfalls mit Pausen, die auch tr tragen).
export const evTicks = (e) => (DUR[e.d] * (e.dot ? 1.5 : 1) * (e.tr ? 2 : 3)) / 3;
export const capacity = (m) => (1920 * m.ts[0]) / m.ts[1];
export const used = (list) => list.reduce((s, e) => s + evTicks(e), 0);
export const isRest = (e) => !e.n.length;
export const stepToMidi = (s, a = 0) => 12 * (Math.floor(s / 7) + 1) + PC[mod7(s)] + a;

export function keyAlter(ks, step) {
  const i = SHARP_ORDER.indexOf(mod7(step));
  if (ks > 0) return i < ks ? 1 : 0;
  if (ks < 0) return i >= 7 + ks ? -1 : 0;
  return 0;
}
export function noteMidi(note, clef) {
  if (clef === 'perc') return drumAt(note.s).midi;
  return stepToMidi(note.s, note.a) + CLEFS[clef].shift;
}
// Klingender Ton → Notation (Schreibweise passend zur Tonart)
export function midiToNote(midi, clef, ks = 0) {
  const w = midi - CLEFS[clef].shift, pc = ((w % 12) + 12) % 12, oct = Math.floor(w / 12) - 1;
  for (let i = 0; i < 7; i++) if (((PC[i] + keyAlter(ks, i)) % 12 + 12) % 12 === pc) {
    const a = keyAlter(ks, i);
    return { s: (oct + (PC[i] + a > 11 ? -1 : PC[i] + a < 0 ? 1 : 0)) * 7 + i, a };
  }
  let i = PC.indexOf(pc);
  if (i >= 0) return { s: oct * 7 + i, a: 0 };
  if (ks < 0 || (ks === 0 && (pc === 10 || pc === 3))) { i = PC.indexOf(pc + 1); return { s: oct * 7 + i, a: -1 }; }
  i = PC.indexOf(pc - 1);
  return { s: oct * 7 + i, a: 1 };
}
export function noteName(note, clef) {
  if (clef === 'perc') return drumAt(note.s).name;
  const i = mod7(note.s), l = LETTERS[i], oct = Math.floor(note.s / 7) + CLEFS[clef].shift / 12;
  let n = l;
  if (note.a === 1) n = l + 'is';
  if (note.a === -1) n = l === 'H' ? 'B' : l === 'E' || l === 'A' ? l + 's' : l + 'es';
  if (note.a === 2) n = l + 'isis';
  if (note.a === -2) n = l === 'H' ? 'Heses' : l === 'E' || l === 'A' ? l + 'ses' : l + 'eses';
  return n + oct;
}
export function evName(e, clef) {
  const what = isRest(e) ? { 1: 'Ganze Pause', 2: 'Halbe Pause', 4: 'Viertelpause', 8: 'Achtelpause', 16: 'Sechzehntelpause', 32: 'Zweiunddreißigstelpause' }[e.d]
    : { 1: 'Ganze Note', 2: 'Halbe Note', 4: 'Viertelnote', 8: 'Achtelnote', 16: 'Sechzehntelnote', 32: 'Zweiunddreißigstelnote' }[e.d];
  const t = (e.dot ? 'Punktierte ' + what.replace(/^(Ganze|Halbe) /, (x) => x.toLowerCase()) : what) + (e.tr ? ' (Triole)' : '');
  return isRest(e) ? t : `${t} ${e.n.map((n) => noteName(n, clef)).join(' + ')}`;
}

export const KEYS = [
  [-7, 'Ces-Dur / as-Moll'], [-6, 'Ges-Dur / es-Moll'], [-5, 'Des-Dur / b-Moll'], [-4, 'As-Dur / f-Moll'], [-3, 'Es-Dur / c-Moll'],
  [-2, 'B-Dur / g-Moll'], [-1, 'F-Dur / d-Moll'], [0, 'C-Dur / a-Moll'], [1, 'G-Dur / e-Moll'], [2, 'D-Dur / h-Moll'],
  [3, 'A-Dur / fis-Moll'], [4, 'E-Dur / cis-Moll'], [5, 'H-Dur / gis-Moll'], [6, 'Fis-Dur / dis-Moll'], [7, 'Cis-Dur / ais-Moll'],
];
export const TIMES = ['2/4', '3/4', '4/4', '5/4', '6/4', '7/4', '2/2', '3/2', '3/8', '5/8', '6/8', '7/8', '9/8', '12/8'];

// ---------- Anlegen ----------
export function newPart(inst, clefs) {
  const def = INSTRUMENTS[inst];
  return {
    id: uid(), inst, name: inst === 'basso' ? 'Bass' : def.name, vol: 0.8, mute: false, solo: false,
    staves: (clefs || (def.one ? def.clefs.slice(0, 1) : def.clefs)).map((clef) => ({ id: uid(), clef })),
  };
}
export const newMeasure = (ts = [4, 4], ks = 0) => ({ id: uid(), ts: [...ts], ks, ev: {} });
export const newEvent = (d, dot, notes = []) => ({ id: uid(), d, dot: dot ? 1 : 0, n: notes });

export function newSong(title = 'Neues Lied', { insts = ['piano'], bars = 8, ts = [4, 4], ks = 0, tempo = 100 } = {}) {
  const now = Date.now();
  const s = {
    app: 'karls-notenatelier', v: 7, id: uid(), title, composer: '', tempo, created: now, modified: now,
    parts: numberNames(insts.map((i) => newPart(i))),
    measures: Array.from({ length: bars }, () => newMeasure(ts, ks)),
  };
  groupStrings(s);
  s.measures[0].sec = { name: 'Intro' };
  return s;
}

// In großen Besetzungen spielen Streicher als Gruppe, im Quartett jeder für sich
export function groupStrings(song, ids) {
  const winds = song.parts.filter((p) => ['holz', 'blech', 'schlag'].includes(INSTRUMENTS[p.inst].fam)).length, low = song.parts.some((p) => p.inst === 'contrabass');
  if (winds >= 3 || low) for (const p of song.parts) if (INSTRUMENTS[p.inst].fam === 'streicher' && (!ids || ids.has(p.id))) p.grp = true;
}

// Gleiche Instrumente durchzählen: Violine 1, Violine 2
export function numberNames(parts) {
  for (const inst of new Set(parts.map((p) => p.inst))) {
    const base = newPart(inst).name, l = parts.filter((p) => p.inst === inst), auto = l.filter((p) => p.name === base || new RegExp(`^${base.replace(/[()]/g, '.')} \\d+$`).test(p.name));
    if (l.length > 1) { const used = new Set(l.filter((p) => !auto.includes(p)).map((p) => p.name)); let n = 1; for (const p of auto) { while (used.has(`${base} ${n}`)) n++; p.name = `${base} ${n++}`; } } else if (auto[0]) auto[0].name = base;
  }
  return parts;
}
export const sortParts = (song) => { const at = (p) => SCORE_ORDER.indexOf(p.inst); song.parts = song.parts.map((p, i) => [p, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map((x) => x[0]); };
export function removePart(song, id) {
  const p = song.parts.find((q) => q.id === id);
  if (!p || song.parts.length < 2) return;
  song.parts = song.parts.filter((q) => q !== p);
  for (const m of song.measures) { p.staves.forEach((st) => { delete m.ev[st.id]; }); if (m.ens) m.ens.p = m.ens.p.filter((x) => x !== id); }
}
export const partHasNotes = (song, p) => song.measures.some((m) => p.staves.some((s) => m.ev[s.id]?.some((e) => e.n.length)));

export const allStaves = (song) => song.parts.flatMap((p) => p.staves.map((st, i) => ({ ...st, part: p, index: i })));
export const partOfStaff = (song, sid) => song.parts.find((p) => p.staves.some((s) => s.id === sid));
export const staffById = (song, sid) => allStaves(song).find((s) => s.id === sid);
export const voice = (m, sid) => (m.ev[sid] ??= []);

// ---------- Rhythmus ----------
const SPLIT = [[2880, 1, 1], [1920, 1, 0], [1440, 2, 1], [960, 2, 0], [720, 4, 1], [480, 4, 0], [360, 8, 1], [240, 8, 0], [180, 16, 1], [120, 16, 0], [60, 32, 0]];
// Beliebige Länge in darstellbare Notenwerte zerlegen
export function decompose(ticks, start = 0, dotted = true) {
  const out = [];
  while (ticks >= 60) {
    const c = SPLIT.find(([t, , dot]) => t <= ticks && (dotted || !dot) && (dot ? start % (t / 3) === 0 : start % Math.min(t, 480) === 0)) || [60, 32, 0];
    out.push([c[1], c[2]]);
    ticks -= c[0];
    start += c[0];
  }
  return out;
}
export const restsFor = (ticks, start) => decompose(ticks, start, false).map(([d, dot]) => newEvent(d, dot));

// Vorzeichen, das an dieser Stelle ohne neues Zeichen gilt
export function impliedAlter(m, sid, idx, step) {
  let a = keyAlter(m.ks, step);
  const l = m.ev[sid] || [];
  for (let i = 0; i < Math.min(idx, l.length); i++) for (const n of l[i].n) if (n.s === step) a = n.a;
  return a;
}
export const sortNotes = (e) => (e.n.sort((x, y) => x.s - y.s || x.a - y.a), e);

export class TaktVoll extends Error {
  constructor(free) {
    super(free > 0 ? `Dafür ist im Takt zu wenig Platz. Frei: ${freeText(free)}.` : 'Dieser Takt ist voll. Nimm den nächsten Takt oder lösche erst eine Note.');
    this.full = true;
  }
}
function freeText(t) {
  return decompose(t, 0).map(([d, dot]) => `${dot ? 'punktierte ' : ''}${DUR_NAME[d]}`).join(' + ');
}

// Zeichen, die an einer ersetzten Pause standen, gehen auf die neue Note über
function inherit(ev, gone) {
  for (const o of gone) for (const k of [...START_MARKS, ...END_MARKS]) if (o[k] !== undefined && ev[k] === undefined) ev[k] = o[k];
  return ev;
}
// Note oder Pause an Stelle idx setzen. replaceRest: vorhandene Pause dort überschreiben.
export function place(m, sid, idx, ev, replaceRest = false) {
  const l = voice(m, sid), cap = capacity(m), need = evTicks(ev);
  if (isRest(ev) && ev.d === 1 && !ev.dot && !l.length && cap < need) {
    const r = restsFor(cap, 0);
    l.push(...r);
    return r[0];
  }
  const g = inTrio(l, idx);
  if (g && (g.a < idx || (replaceRest && isRest(l[idx])))) return placeInTrio(l, g, idx, ev, replaceRest);
  if (ev.tr) return placeTrio(m, sid, idx, ev, replaceRest);
  const start = used(l.slice(0, idx));
  if (replaceRest && l[idx] && isRest(l[idx])) {
    let have = 0, k = idx;
    while (k < l.length && isRest(l[k]) && !l[k].tr && have < need) have += evTicks(l[k++]);
    const free = cap - used(l);
    if (have >= need) {
      const rest = have - need;
      inherit(ev, l.slice(idx, k));
      l.splice(idx, k - idx, ev, ...(rest ? restsFor(rest, start + need) : []));
      return ev;
    }
    if (have + free >= need) { inherit(ev, l.slice(idx, k)); l.splice(idx, k - idx, ev); return ev; }
    throw new TaktVoll(have + free);
  }
  let free = cap - used(l);
  if (free < need) { // Pausen dahinter aufbrauchen
    let k = idx, have = free;
    while (k < l.length && isRest(l[k]) && !l[k].tr && have < need) have += evTicks(l[k++]);
    if (have < need) throw new TaktVoll(have);
    const rest = have - need;
    inherit(ev, l.slice(idx, k));
    l.splice(idx, k - idx, ev, ...(rest ? restsFor(rest, start + need) : []));
    return ev;
  }
  l.splice(idx, 0, ev);
  return ev;
}

export function find(song, evId) {
  for (let mi = 0; mi < song.measures.length; mi++) for (const [sid, l] of Object.entries(song.measures[mi].ev)) {
    const ei = l.findIndex((e) => e.id === evId);
    if (ei >= 0) return { mi, sid, ei, m: song.measures[mi], l, e: l[ei] };
  }
  return null;
}

export function removeEvent(m, sid, ei) {
  const l = voice(m, sid), e = l[ei];
  if (!e) return;
  if (e.tr) { // Die Triole bleibt vollständig. Sind nur noch Pausen übrig, löst tidy sie auf
    e.n = []; delete e.art; delete e.ly; return;
  }
  if (!isRest(e) && l.slice(ei + 1).some((x) => !isRest(x))) { e.n = []; delete e.art; delete e.ly; return; }
  const to = l[ei + 1] || l[ei - 1]; // Lautstärke und Bögen bleiben beim Nachbarn
  if (to) { const { ly, ...rest } = e; inherit(to, [rest]); }
  l.splice(ei, 1);
  while (l.length && !isRest(e) && isRest(l[l.length - 1]) && !l[l.length - 1].tr) l.pop();
}
export function removeNote(m, sid, ei, ni) {
  const e = voice(m, sid)[ei];
  if (e && e.n.length > 1 && ni != null) e.n.splice(ni, 1);
  else removeEvent(m, sid, ei);
}

export function setDuration(m, sid, ei, d, dot) {
  if (d === 32) dot = 0;
  const l = voice(m, sid), e = l[ei];
  if (e.tr) return setInTrio(l, ei, d, dot);
  const old = evTicks(e), need = DUR[d] * (dot ? 1.5 : 1);
  let miss = need - old - (capacity(m) - used(l));
  if (miss > 0) {
    let k = ei + 1, have = 0;
    while (k < l.length && isRest(l[k]) && !l[k].tr && have < miss) have += evTicks(l[k++]);
    if (have < miss) throw new TaktVoll(capacity(m) - used(l) + old + have);
    const start = used(l.slice(0, ei)) + need;
    l.splice(ei + 1, k - ei - 1, ...(have > miss ? restsFor(have - miss, start) : []));
  }
  e.d = d;
  e.dot = dot ? 1 : 0;
}

// ---------- Triolen ----------
export class TrioFehler extends Error { constructor(t) { super(t || 'Mitten in einer Triole passt keine weitere Note. Ändere die Noten der Triole oder löse sie auf.'); this.full = true; } }
const TRIO_ENDS = new Set([120, 240, 480, 960, 1920]);
const TRIO_VALUES = [[640, 2], [320, 4], [160, 8], [80, 16], [40, 32]];
const trioFill = (t) => { const out = []; for (const [n, d] of TRIO_VALUES) while (t >= n) { out.push(d); t -= n; } return out; };
export const trioRests = (t) => trioFill(t).reverse().map((d) => ({ ...newEvent(d, 0), tr: 1 }));
// Alle Triolen einer Stimme: [{ a, b, ticks, whole }], b liegt hinter der letzten Note
export function trios(l) {
  const out = [];
  for (let i = 0; i < l.length;) {
    if (!l[i].tr) { i++; continue; }
    let t = 0, k = i;
    while (k < l.length && l[k].tr) { t += evTicks(l[k++]); if (TRIO_ENDS.has(t)) break; }
    out.push({ a: i, b: k, ticks: t, whole: TRIO_ENDS.has(t) });
    i = k;
  }
  return out;
}
export const inTrio = (l, i) => (l[i]?.tr || l[i - 1]?.tr ? trios(l).find((g) => i >= g.a && i < g.b) : undefined);
// Note auf eine Pause in einer Triole setzen: Sie wird so lang wie gewünscht, höchstens bis zur nächsten Note
function placeInTrio(l, g, idx, ev, replaceRest) {
  if (!replaceRest || !isRest(l[idx])) throw new TrioFehler();
  let have = 0, k = idx;
  while (k < g.b && isRest(l[k])) have += evTicks(l[k++]);
  const fit = TRIO_VALUES.find(([t, d]) => t <= have && d >= ev.d) || TRIO_VALUES.find(([t]) => t <= have);
  inherit(ev, l.slice(idx, k));
  ev.d = fit[1]; ev.dot = 0; ev.tr = 1;
  l.splice(idx, k - idx, ev, ...trioRests(have - fit[0]));
  return ev;
}
// Neue Triole anlegen: erste Note und zwei Pausen, zusammen so lang wie zwei normale Noten
function placeTrio(m, sid, idx, ev, replaceRest) {
  if (!TRIO_OK(ev)) throw new TrioFehler('Eine Triole geht mit Halben, Vierteln, Achteln und Sechzehnteln ohne Punkt.');
  const box = place(m, sid, idx, newEvent(ev.d / 2, 0, [{ s: 28, a: 0 }]), replaceRest), l = voice(m, sid), at = l.indexOf(box);
  for (const k of [...START_MARKS, ...END_MARKS]) if (box[k] !== undefined && ev[k] === undefined) ev[k] = box[k];
  l.splice(at, 1, ev, { ...newEvent(ev.d, 0), tr: 1 }, { ...newEvent(ev.d, 0), tr: 1 });
  return ev;
}
const TRIO_OK = (e) => [2, 4, 8, 16].includes(e.d) && !e.dot;
function setInTrio(l, ei, d, dot) {
  const e = l[ei], g = inTrio(l, ei);
  if (dot) throw new TrioFehler('In einer Triole gibt es hier keine punktierten Noten.');
  let have = evTicks(e), k = ei + 1;
  while (k < g.b && isRest(l[k])) have += evTicks(l[k++]);
  const need = (DUR[d] * 2) / 3;
  if (need > have || d === 1) throw new TrioFehler('So lang passt die Note nicht in die Triole.');
  e.d = d;
  l.splice(ei + 1, k - ei - 1, ...trioRests(have - need));
}
// Drei gleiche Noten ab hier zur Triole machen oder die Triole wieder auflösen
export function toggleTrio(m, sid, ei) {
  const l = voice(m, sid), e = l[ei], g = inTrio(l, ei);
  if (g) {
    let evs = l.slice(g.a, g.b), room = capacity(m) - used(l), k = g.b;
    const grow = () => evs.reduce((s, x) => s + DUR[x.d], 0) - g.ticks;
    while (grow() > room && evs.length > 1 && isRest(evs[evs.length - 1])) evs = evs.slice(0, -1);
    while (grow() > room && k < l.length && isRest(l[k]) && !l[k].tr) room += evTicks(l[k++]);
    if (grow() > room) throw new TrioFehler('Als normale Noten passen die drei nicht mehr in den Takt. Lösche erst eine Note.');
    for (const x of evs) delete x.tr;
    const start = used(l.slice(0, g.a)), more = grow(), gone = l.slice(g.b, k).reduce((s, x) => s + evTicks(x), 0), rest = gone - more > 0 ? gone - more : k === g.b && more < 0 && k < l.length ? -more : 0;
    l.splice(g.a, k - g.a, ...evs, ...(rest > 0 ? restsFor(rest, start + g.ticks + more) : []));
    return;
  }
  if (!TRIO_OK(e)) throw new TrioFehler('Eine Triole geht mit Halben, Vierteln, Achteln und Sechzehnteln ohne Punkt.');
  let n = 1;
  while (n < 3 && l[ei + n]?.d === e.d && !l[ei + n].dot && !l[ei + n].tr) n++;
  if (n === 1) setDuration(m, sid, ei, e.d / 2, 0);
  const d = n === 1 ? e.d * 2 : e.d, start = used(l.slice(0, ei));
  e.d = d;
  for (let i = 0; i < n; i++) l[ei + i].tr = 1;
  l.splice(ei + n, 0, ...Array.from({ length: 3 - n }, () => ({ ...newEvent(d, 0), tr: 1 })), ...(n === 3 && ei + 3 < l.length ? restsFor(DUR[d], start + 2 * DUR[d]) : []));
}
// Nach jeder Änderung: Triolen nur aus Pausen werden normale Pausen, unvollständige werden aufgefüllt
function mendTrios(m) {
  for (const l of Object.values(m.ev)) {
    if (!l.some((e) => e.tr)) continue;
    for (const g of trios(l).reverse()) {
      const part = l.slice(g.a, g.b);
      if (g.whole && part.every(isRest) && !part.some((e) => [...START_MARKS, ...END_MARKS, 'art'].some((k) => e[k] !== undefined))) l.splice(g.a, g.b - g.a, ...restsFor(g.ticks, used(l.slice(0, g.a))));
      else if (!g.whole) {
        const full = [...TRIO_ENDS].find((t) => t > g.ticks);
        if (full && full - g.ticks <= capacity(m) - used(l)) { if (part.every(isRest)) l.splice(g.a, g.b - g.a, ...restsFor(full, used(l.slice(0, g.a)))); else l.splice(g.b, 0, ...trioRests(full - g.ticks)); }
        else { // passt nicht mehr: als kurze normale Notenwerte weiterschreiben
          let t = used(l.slice(0, g.a));
          part.forEach((e) => { const s = Math.round(t / 60) * 60; t += evTicks(e); const [d] = decompose(Math.max(60, Math.round(t / 60) * 60 - s), s, false)[0]; delete e.tr; e.d = d; });
        }
      }
    }
    while (used(l) > capacity(m)) l.pop();
  }
}

export function addToChord(e, note) {
  if (e.n.some((n) => n.s === note.s && n.a === note.a)) return false;
  e.n = e.n.filter((n) => n.s !== note.s);
  e.n.push(note);
  sortNotes(e);
  return true;
}

// ---------- Takte ----------
export function insertMeasures(song, at, n = 1) {
  const ref = song.measures[Math.max(0, at - 1)] || song.measures[0];
  const add = Array.from({ length: n }, () => newMeasure(ref?.ts, ref?.ks));
  song.measures.splice(at, 0, ...add);
  if (at === 0 && song.measures[n]?.sec) { add[0].sec = song.measures[n].sec; delete song.measures[n].sec; if (song.measures[n].ens) { add[0].ens = song.measures[n].ens; delete song.measures[n].ens; } }
  return add;
}
export function deleteMeasure(song, mi) {
  if (song.measures.length <= 1) { song.measures[0].ev = {}; return; }
  const [m] = song.measures.splice(mi, 1);
  const next = song.measures[mi];
  for (const k of ['sec', 'rs', 'ens']) if (m[k] && next && !next[k]) next[k] = m[k];
  if (m.re && mi && !song.measures[mi - 1].re && !m.rs) song.measures[mi - 1].re = m.re;
}
export function cloneMeasure(m) {
  const c = JSON.parse(JSON.stringify(m));
  c.id = uid();
  for (const l of Object.values(c.ev)) for (const e of l) e.id = uid();
  return c;
}

// ---------- Abschnitte ----------
export function sections(song) {
  const out = [];
  song.measures.forEach((m, i) => { if (m.sec || !i) out.push({ start: i, end: i + 1, name: m.sec?.name || 'Teil 1', tempo: m.sec?.tempo }); else out[out.length - 1].end = i + 1; });
  return out;
}
export const sectionAt = (song, mi) => sections(song).findIndex((s) => mi >= s.start && mi < s.end);
export function addSection(song, name, bars = 4, after = sections(song).length - 1) {
  const at = sections(song)[after].end;
  insertMeasures(song, at, bars)[0].sec = { name };
  return at;
}
// Kopiert Abschnitt i samt Noten, Liedtext und Zeichen hinter Abschnitt „after“ und liefert den ersten Takt der Kopie.
// Lautstärke, Spieltechnik und Besetzung gelten oft schon von früher: Die Kopie und alles danach klingen wie zuvor.
export function duplicateSection(song, i, after = i, { name, text = true } = {}) {
  const all = sections(song), s = all[i], at = all[after].end, sids = allStaves(song).map((x) => x.id), ms = song.measures;
  const then = sids.map((sid) => [stateAt(song, sid, s.start), stateAt(song, sid, at)]), ens = [ensembleAt(song, s.start), ensembleAt(song, at)];
  const copy = ms.slice(s.start, s.end).map(cloneMeasure), alone = { measures: copy };
  copy[0].sec = { ...copy[0].sec, name: name || freeName(song, s.name) };
  // Bögen und Gabeln, die über die Grenze laufen, enden an der Grenze
  for (const sid of sids) {
    cutSpans(lineOf(song, sid), (x) => x.mi < at);
    const l = lineOf(alone, sid);
    for (const [kind, a, b] of [['hp', 'hp', 'hpe'], ['sl', 'sl', 'sle']]) {
      const p = pairs(l, kind), from = new Set(p.map((x) => x[0])), to = new Set(p.map((x) => x[1]));
      l.forEach((x, k) => { if (!from.has(k)) delete x.e[a]; if (!to.has(k)) delete x.e[b]; });
    }
    if (!text) for (const x of l) delete x.e.ly;
  }
  // Haltebögen über die Grenze: nur behalten, wenn danach noch derselbe Takt kommt
  const untie = (m) => { for (const sid of sids) for (const n of m.ev[sid]?.at(-1)?.n || []) delete n.t; };
  untie(ms[at - 1]);
  if (after !== i) untie(copy.at(-1));
  // Wiederholungen: Was ganz im Abschnitt liegt, wird mitkopiert, halbe Klammern fallen weg
  const from = (l, k) => { while (k > 0 && !l[k].rs && !l[k - 1].re) k--; return k; }, re = copy.findIndex((m) => m.re), next = ms.slice(at).find((m) => m.rs || m.re);
  if (re >= 0) {
    if (from(ms, s.start + re) >= s.start) copy[from(copy, re)].rs = true;
    else { delete copy[re].re; copy.forEach((m, k) => { if (k <= re || !copy.slice(re, k + 1).some((x) => x.rs)) delete m.vt; }); }
  }
  copy.forEach((m, k) => { if (m.rs && !copy.slice(k).some((x) => x.re)) delete m.rs; });
  if (ms[at - 1].re && next && !next.rs) ms[at].rs = true;
  ms.splice(at, 0, ...copy);
  const end = at + copy.length;
  sids.forEach((sid, k) => { keepState(song, sid, at, then[k][0]); keepState(song, sid, end, then[k][1]); });
  [[at, ens[0]], [end, ens[1]]].forEach(([mi, want]) => {
    if (!ms[mi] || ms[mi].ens) return;
    const now = ensembleAt(song, mi), key = (x) => (x && x.k !== 'tutti' ? x.k + x.p : '');
    if (key(now) !== key(want)) ms[mi].ens = want ? { k: want.k, p: [...want.p] } : { k: 'tutti', p: [] };
  });
  return at;
}
// ---------- Takte einer Stimme zu anderen Stimmen oder an eine andere Stelle kopieren ----------
export function takeBars(song, sid, a, b) {
  const st = staffById(song, sid), ms = song.measures.slice(a, b + 1);
  return { clef: st.clef, fam: INSTRUMENTS[st.part.inst].fam, bars: ms.map((m) => ({ cap: capacity(m), l: JSON.parse(JSON.stringify(m.ev[sid] || [])) })) };
}
export const barMidis = (clip) => clip.bars.flatMap((x) => x.l.flatMap((e) => e.n.map((n) => noteMidi(n, clip.clef))));
// Passt das? Schlagzeug hat keine Tonhöhen, da gehen nur Pausen hin und her
export const barsFit = (clip, clef) => (clip.clef === 'perc') === (clef === 'perc') || clip.bars.every((x) => x.l.every(isRest));
// Ersetzt die Takte ab `at` in der Zeile sid. oct: Oktaven höher oder tiefer. Liefert die neuen Zeichen.
export function putBars(song, clip, sid, at, oct = 0) {
  const st = staffById(song, sid), end = at + clip.bars.length, fam = INSTRUMENTS[st.part.inst].fam, ms = song.measures;
  if (!barsFit(clip, st.clef) || clip.bars.some((x, i) => !ms[at + i] || capacity(ms[at + i]) !== x.cap)) return null;
  const then = stateAt(song, sid, end), shift = st.clef === 'perc' ? 0 : ((CLEFS[clip.clef].shift - CLEFS[st.clef].shift) / 12 + oct) * 7, out = [];
  cutSpans(lineOf(song, sid), (x) => x.mi < at);
  cutSpans(lineOf(song, sid), (x) => x.mi < end);
  clip.bars.forEach((x, i) => {
    const l = JSON.parse(JSON.stringify(x.l));
    for (const e of l) {
      e.id = uid();
      if (fam !== clip.fam) delete e.tq; // Zupfen gibt es nicht auf der Posaune
      if (fam !== 'chor') delete e.ly;
      for (const n of e.n) { n.s += shift; while (n.s > 68) n.s -= 7; while (n.s < 1) n.s += 7; }
      sortNotes(e);
      out.push(e);
    }
    if (l.length) ms[at + i].ev[sid] = l; else delete ms[at + i].ev[sid];
  });
  // Bögen und Gabeln, die in der Vorlage über den Rand hinausgehen
  for (const [kind, a, b] of [['hp', 'hp', 'hpe'], ['sl', 'sl', 'sle']]) {
    const line = out.map((e) => ({ e })), p = pairs(line, kind), from = new Set(p.map((x) => x[0])), to = new Set(p.map((x) => x[1]));
    line.forEach((x, k) => { if (!from.has(k)) delete x.e[a]; if (!to.has(k)) delete x.e[b]; });
  }
  // Haltebögen am Rand nur, wenn dahinter wirklich derselbe Ton kommt
  for (const mi of [at - 1, end - 1]) {
    const next = ms[mi + 1]?.ev[sid]?.[0];
    for (const n of ms[mi]?.ev[sid]?.at(-1)?.n || []) if (n.t && !next?.n.some((z) => z.s === n.s && z.a === n.a)) delete n.t;
  }
  keepState(song, sid, end, then);
  return out;
}
function cutSpans(line, before) {
  for (const [kind, a, b] of [['hp', 'hp', 'hpe'], ['sl', 'sl', 'sle']]) for (const [x, y] of pairs(line, kind)) if (before(line[x]) && !before(line[y])) { delete line[x].e[a]; delete line[y].e[b]; }
}
// Lautstärke und Spieltechnik, die am Anfang von Takt mi gelten
function stateAt(song, sid, mi) {
  const line = lineOf(song, sid).filter((x) => x.mi < mi);
  return { dyn: levelAfter(line), tq: line.reduce((q, x) => x.e.tq || q, 'norm') };
}
// Gilt ab Takt mi etwas anderes als gewünscht, steht es an der ersten Note
function keepState(song, sid, mi, want) {
  const now = stateAt(song, sid, mi), first = lineOf(song, sid).find((x) => x.mi >= mi && x.e.n.length);
  if (!first) return;
  const early = (k) => { const m = lineOf(song, sid).find((x) => x.mi >= mi && x.e[k]); return m && (m.mi < first.mi || (m.mi === first.mi && m.t <= first.t)); };
  if (now.dyn !== want.dyn && !early('dyn')) first.e.dyn = want.dyn;
  if (now.tq !== want.tq && !early('tq')) first.e.tq = want.tq;
}
export function freeName(song, name) {
  const used = new Set(sections(song).map((s) => s.name)), base = name.replace(/ \d+$/, '');
  let i = +(name.match(/ (\d+)$/)?.[1] || 1) + 1;
  while (used.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}
export function deleteSection(song, i) {
  const all = sections(song);
  if (all.length < 2) return false;
  song.measures.splice(all[i].start, all[i].end - all[i].start);
  return true;
}
export function moveSection(song, i, dir) {
  const all = sections(song), j = i + dir;
  if (j < 0 || j >= all.length) return false;
  const blocks = all.map((s) => song.measures.slice(s.start, s.end));
  [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  song.measures = blocks.flat();
  return true;
}

// ---------- Taktart und Tonart ----------
export function setKey(song, ks, from = 0) {
  const old = song.measures[from].ks;
  for (let i = from; i < song.measures.length; i++) {
    if (from && song.measures[i].ks !== old) break;
    song.measures[i].ks = ks;
  }
}
// Taktart ab Takt „from“ ändern; vorhandene Noten werden neu auf die Takte verteilt.
// Das ganze Lied um n Halbtöne höher oder tiefer. Tonarten wandern im Quintenzirkel mit, und jede Note behält ihren Platz in der Tonleiter,
// damit alles so geschrieben bleibt, wie es gemeint war. Schlagzeug ändert sich nicht. false: Die Noten passen dann nicht mehr aufs Blatt.
export function transpose(song, n) {
  if (!n) return true;
  const up = (((7 * n) % 12) + 12) % 12, far = (f) => Math.max(...song.measures.map((m) => Math.abs(m.ks + f)));
  const all = [up, up - 12].sort((a, b) => far(a) - far(b) || Math.abs(a) - Math.abs(b) || (n > 0 ? b - a : a - b))[0];
  const clefs = new Map(allStaves(song).map((s) => [s.id, s.clef])), jobs = [];
  for (const m of song.measures) {
    const f = m.ks + all > 7 ? all - 12 : m.ks + all < -7 ? all + 12 : all;
    jobs.push(() => { m.ks += f; });
    for (const [sid, l] of Object.entries(m.ev)) if (clefs.get(sid) !== 'perc') for (const e of l) for (const x of e.n) {
      const most = Math.max(1, Math.abs(x.a));
      let q = SHARP_ORDER.indexOf(mod7(x.s)) + 7 * x.a + f; // Platz in der Reihe F C G D A E H, Fis Cis …
      while (Math.floor(q / 7) > most) q -= 12;
      while (Math.floor(q / 7) < -most) q += 12;
      const a = Math.floor(q / 7), i = SHARP_ORDER[mod7(q)], s = Math.round((stepToMidi(x.s, x.a) + n - a - PC[i]) / 12 - 1) * 7 + i;
      if (s < 0 || s > 69) return false;
      jobs.push(() => { x.s = s; x.a = a; });
    }
  }
  jobs.forEach((j) => j());
  for (const m of song.measures) for (const l of Object.values(m.ev)) l.forEach(sortNotes);
  return true;
}
export function setTime(song, ts, from = 0) {
  const old = song.measures[from].ts.join('/');
  let end = song.measures.length;
  if (from) { end = from; while (end < song.measures.length && song.measures[end].ts.join('/') === old) end++; }
  const cuts = [from];
  for (let i = from + 1; i < end; i++) if (song.measures[i].sec) cuts.push(i);
  cuts.push(end);
  const out = [];
  for (let c = 0; c < cuts.length - 1; c++) {
    const ms = song.measures.slice(cuts[c], cuts[c + 1]), neu = rebar(song, ms, ts), next = song.measures[cuts[c + 1]];
    // Fallen leere Takte am Ende weg, gilt ihre Besetzung ab dem nächsten Takt
    const lost = ms.slice(neu.length).filter((m) => m.ens).pop();
    if (lost && next && !next.ens) next.ens = lost.ens;
    out.push(...neu);
  }
  song.measures.splice(from, end - from, ...out);
}
function rebar(song, ms, ts) {
  const cap = (1920 * ts[0]) / ts[1], sids = allStaves(song).map((s) => s.id);
  if (ms.every((m) => !sids.some((s) => m.ev[s]?.length))) { ms.forEach((m) => { m.ts = [...ts]; }); return ms; }
  const flat = {};
  let need = 1;
  for (const sid of sids) {
    const l = [];
    for (const m of ms) { const v = m.ev[sid] || [], g = capacity(m) - used(v); l.push(...v, ...(g > 0 ? restsFor(g, used(v)) : [])); }
    while (l.length && isRest(l[l.length - 1])) l.pop();
    flat[sid] = l;
    need = Math.max(need, Math.ceil(used(l) / cap));
  }
  const out = Array.from({ length: Math.max(need, 1) }, (_, i) => ({ ...(ms[Math.min(i, ms.length - 1)]), id: i < ms.length ? ms[i].id : uid(), ts: [...ts], ev: {}, sec: undefined, re: undefined, ...(i < ms.length ? {} : { rs: undefined, vt: undefined, ens: undefined }) }));
  // Wiederholungszeichen bleiben am Anfang und Ende ihres Bereichs
  ms.forEach((m, i) => { if (m.re) out[i === ms.length - 1 ? out.length - 1 : Math.min(i, out.length - 1)].re = m.re; });
  out.forEach((m) => { for (const k of ['sec', 're', 'rs', 'vt', 'ens']) if (!m[k]) delete m[k]; });
  if (ms[0].sec) out[0].sec = ms[0].sec;
  for (const sid of sids) {
    let t = 0;
    for (const e of flat[sid]) {
      let left = evTicks(e), first = true;
      while (left > 0) {
        const mi = Math.floor(t / cap), pos = t % cap, now = Math.min(left, cap - pos), whole = now === evTicks(e);
        const parts = whole ? [[e.d, e.dot]] : e.tr ? trioFill(now).map((d) => [d, 0]) : decompose(now, pos);
        parts.forEach(([d, dot], k) => {
          const last = left - now <= 0 && k === parts.length - 1;
          const x = { id: first ? e.id : uid(), d, dot, n: e.n.map((n) => ({ ...n, t: last ? n.t : true })), ...(e.tr ? { tr: 1 } : {}) };
          if (first) for (const q of START_MARKS) if (e[q] !== undefined) x[q] = e[q];
          if (last) for (const q of END_MARKS) if (e[q]) x[q] = e[q];
          const art = (e.art || []).filter((q) => (q === 'fe' ? last : first));
          if (art.length) x.art = art;
          voice(out[mi], sid).push(x);
          first = false;
        });
        t += now;
        left -= now;
      }
    }
  }
  return out;
}

// ---------- Eingabe Ton für Ton (Klaviatur) ----------
// cur = { mi, sid, idx }. Läuft von selbst in den nächsten Takt und bindet über den Taktstrich.
// tr: als Triole. Steht die Marke schon in einer Triole, füllt sie deren Pausen.
export function stepEnter(song, cur, d, dot, notes, tr = 0) {
  const here = song.measures[cur.mi]?.ev[cur.sid] || [], g = inTrio(here, cur.idx);
  if (g && isRest(here[cur.idx]) && notes.length) {
    const e = place(song.measures[cur.mi], cur.sid, cur.idx, newEvent(d, 0, notes.map((n) => ({ ...n }))), true);
    return { ids: [e.id], cur: { ...cur, idx: cur.idx + 1 } };
  }
  if (g) return { ids: [], cur: { ...cur, idx: cur.idx + 1 } }; // Pause in der Triole überspringen
  if (tr && notes.length) {
    let { mi, idx } = cur;
    const free = () => { const m = song.measures[mi], l = voice(m, cur.sid); idx = Math.min(idx, l.length); let r = capacity(m) - used(l); for (let k = idx; k < l.length && isRest(l[k]) && !l[k].tr; k++) r += evTicks(l[k]); return r; };
    if (mi >= song.measures.length) insertMeasures(song, mi, 1);
    if (free() <= 0) { mi++; idx = 0; if (mi >= song.measures.length) insertMeasures(song, mi, 1); }
    const e = place(song.measures[mi], cur.sid, idx, { ...newEvent(d, dot, notes.map((n) => ({ ...n }))), tr: 1 }, true);
    return { ids: [e.id], cur: { mi, sid: cur.sid, idx: idx + 1 } };
  }
  let left = DUR[d] * (dot ? 1.5 : 1);
  const ids = [];
  let { mi, idx } = cur;
  const { sid } = cur;
  let parts = [[d, dot]], prev = null;
  while (left > 0) {
    if (mi >= song.measures.length) insertMeasures(song, mi, 1);
    const m = song.measures[mi], l = voice(m, sid);
    idx = Math.min(idx, l.length);
    let room = capacity(m) - used(l);
    for (let k = idx; k < l.length && isRest(l[k]) && !l[k].tr; k++) room += evTicks(l[k]);
    if (room <= 0) { mi++; idx = 0; continue; }
    const now = Math.min(left, room);
    if (now < left || prev) parts = decompose(now, used(l.slice(0, idx)));
    for (const [dd, dt] of parts) {
      const e = newEvent(dd, dt, notes.map((n) => ({ ...n })));
      place(m, sid, idx, e, true);
      if (prev) prev.n.forEach((n) => { n.t = true; });
      prev = e;
      ids.push(e.id);
      idx++;
    }
    left -= now;
  }
  return { ids, cur: { mi, sid, idx } };
}

// ---------- Prüfen (Import) ----------
export function validate(o) {
  if (!o || o.app !== 'karls-notenatelier' || !Array.isArray(o.measures) || !Array.isArray(o.parts)) throw new Error('Das ist keine Projektdatei aus Karls Notenatelier.');
  const num = (v, lo, hi, def) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : def);
  const str = (v, def, n = 200) => (typeof v === 'string' ? v.slice(0, n) : def);
  const id = (v) => (/^[\w-]{1,40}$/.test(v) ? v : uid());
  const parts = o.parts.filter((p) => INSTRUMENTS[p?.inst]).map((p) => ({
    id: id(p.id), inst: p.inst, name: str(p.name, INSTRUMENTS[p.inst].name, 60), vol: num(p.vol, 0, 1, 0.8), mute: !!p.mute, solo: !!p.solo, ...(p.sing === false ? { sing: false } : {}),
    ...(p.grp ? { grp: true } : {}), ...(p.vib === false ? { vib: false } : {}), ...(Object.hasOwn(VOWELS, p.vow ?? '') ? { vow: p.vow } : {}),
    ...(Number.isFinite(p.dep) ? { dep: num(p.dep, 0, 1, 0) } : {}), ...(Number.isFinite(p.lo) ? { lo: num(p.lo, -1, 1, 0) } : {}), ...(Number.isFinite(p.hi) ? { hi: num(p.hi, -1, 1, 0) } : {}),
    ...(Number.isFinite(p.pan) ? { pan: num(p.pan, -1, 1, 0) } : {}), ...(Number.isFinite(p.rev) ? { rev: num(p.rev, 0, 1, 0.2) } : {}),
    staves: (Array.isArray(p.staves) ? p.staves : []).filter((s) => CLEFS[s?.clef]).slice(0, 2).map((s) => ({ id: id(s.id), clef: s.clef })),
  })).filter((p) => p.staves.length);
  if (!parts.length) parts.push(newPart('piano'));
  const sids = new Set(parts.flatMap((p) => p.staves.map((s) => s.id))), pids = new Set(parts.map((p) => p.id));
  const measures = o.measures.filter((m) => m && typeof m === 'object').map((m) => {
    const ts = Array.isArray(m.ts) && [2, 4, 8, 16].includes(m.ts[1]) ? [Math.round(num(m.ts[0], 1, 16, 4)), m.ts[1]] : [4, 4];
    const out = { id: id(m.id), ts, ks: Math.round(num(m.ks, -7, 7, 0)), ev: {} };
    if (m.sec) { out.sec = { name: str(m.sec.name, 'Teil', 60) }; if (m.sec.tempo) out.sec.tempo = num(m.sec.tempo, 20, 300, 100); }
    if (Object.hasOwn(TEMPOS, m.tp?.k ?? '')) out.tp = { k: m.tp.k, ...(m.tp.k === 'atempo' ? {} : { bpm: num(m.tp.bpm, 20, 300, 100) }), ...(m.tp.k === 'rit' || m.tp.k === 'acc' ? { n: Math.round(num(m.tp.n, 1, 32, 2)) } : {}) };
    if (m.rs) out.rs = true;
    if (m.re) out.re = Math.round(num(m.re, 2, 8, 2));
    if (m.vt) out.vt = m.vt === 2 ? 2 : 1;
    if (Object.hasOwn(ENSEMBLES, m.ens?.k ?? '')) out.ens = { k: m.ens.k, p: (Array.isArray(m.ens.p) ? m.ens.p : []).filter((x) => pids.has(x)) };
    for (const [sid, l] of Object.entries(m.ev || {})) {
      if (!sids.has(sid) || !Array.isArray(l)) continue;
      let t = 0;
      out.ev[sid] = l.filter((e) => e && DUR[e.d]).map((e) => ({
        id: id(e.id), d: e.d, dot: e.dot && e.d !== 32 && !(e.tr && e.d > 1) ? 1 : 0, ...(e.tr && e.d > 1 ? { tr: 1 } : {}),
        n: (Array.isArray(e.n) ? e.n : []).map((n) => {
          const r = { s: Math.round(num(n.s, 0, 69, 28)), a: Math.round(num(n.a, -2, 2, 0)) };
          if (n.t) r.t = true;
          if (n.f) r.f = true;
          return r;
        }),
        ...marks(e),
      })).filter((e) => (t += evTicks(e)) <= capacity(out));
    }
    mendTrios(out);
    return out;
  });
  function marks(e) {
    const r = {};
    if (Object.hasOwn(DYNAMICS, e.dyn ?? '')) r.dyn = e.dyn;
    if (Object.hasOwn(TECHS, e.tq ?? '')) r.tq = e.tq;
    if (e.hp === '<' || e.hp === '>') r.hp = e.hp;
    for (const k of ['hpe', 'sl', 'sle']) if (e[k]) r[k] = true;
    const art = Array.isArray(e.art) ? Object.keys(ARTS).filter((k) => e.art.includes(k)) : [];
    if (art.length) r.art = art;
    if (Array.isArray(e.ly)) { const ly = e.ly.slice(0, VERSES).map((t) => str(t, '', 40)); if (ly.some(Boolean)) r.ly = ly; }
    return r;
  }
  if (!measures.length) measures.push(newMeasure());
  if (!measures[0].sec) measures[0].sec = { name: 'Teil 1' };
  const extra = {};
  if (typeof o.room === 'string' && /^[a-z]{2,12}$/.test(o.room)) extra.room = o.room;
  if (Number.isFinite(o.wet)) extra.wet = num(o.wet, 0, 1, 0.5);
  if (Number.isFinite(o.vol)) extra.vol = num(o.vol, 0, 1.5, 1);
  if (Object.hasOwn(STYLES, o.style ?? '')) extra.style = o.style;
  if (o.choir && typeof o.choir === 'object') { const c = o.choir; extra.choir = { k: Object.hasOwn(CHOIRS, c.k ?? '') ? c.k : 'konzert', n: Math.round(num(c.n, 4, 100, 32)), vow: Object.hasOwn(VOWELS, c.vow ?? '') ? c.vow : 'a', br: num(c.br, 0, 1, 0.5), vi: num(c.vi, 0, 1, 0.5), ...(c.own ? { own: 1 } : {}) }; }
  // Das Beispiel-Rocklied aus 5.1 und 5.2 kam mit einem großen Jugendchor. Wer daran nichts geändert hat, bekommt die klaren Stimmen
  const c = extra.choir;
  if (o.title === 'Lauter als der Regen' && !c?.own && c?.k === 'jugend' && c.n === 40 && c.vow === 'a' && c.br === 0.5 && c.vi === 0.5) c.k = 'klar';
  return {
    app: 'karls-notenatelier', v: 7, id: id(o.id), title: str(o.title, 'Ohne Titel'), composer: str(o.composer, ''),
    tempo: num(o.tempo, 20, 300, 100), created: num(o.created, 0, 1e14, Date.now()), modified: num(o.modified, 0, 1e14, Date.now()), ...extra, parts, measures,
  };
}

// ---------- Zeichen setzen ----------
// Alle Ereignisse einer Notenzeile in Reihenfolge, mit Takt und Zeit im Takt
export function lineOf(song, sid) {
  const out = [];
  song.measures.forEach((m, mi) => { let t = 0; (m.ev[sid] || []).forEach((e, ei) => { out.push({ e, mi, ei, t }); t += evTicks(e); }); });
  return out;
}
const setFlag = (e, k, on) => { if (on) e[k] = on; else delete e[k]; };
export function setDyn(song, id, dyn) { const f = find(song, id); if (f) setFlag(f.e, 'dyn', f.e.dyn === dyn ? null : dyn); }
export function toggleArt(e, k) {
  if (isRest(e) && k !== 'fe') return;
  const l = new Set(e.art || []);
  if (!l.delete(k)) l.add(k);
  if (l.size) e.art = Object.keys(ARTS).filter((x) => l.has(x)); else delete e.art;
}
// Anfang und Ende von Gabeln (hp, hpe) und Bindebögen (sl, sle) paaren
export function pairs(line, kind) {
  const [a, b] = kind === 'hp' ? ['hp', 'hpe'] : ['sl', 'sle'], out = [];
  let from = null;
  line.forEach((x, i) => {
    if (kind === 'hp' && x.e[a] && x.e[b] && from === null) { out.push([i, i]); return; } // Gabel unter einer einzigen Note
    if (x.e[b] && from !== null) { out.push([from, i]); from = null; }
    if (x.e[a]) from = i;
  });
  return out;
}
// Bogen oder Gabel zwischen zwei Noten derselben Zeile. Noch einmal gesetzt: wieder entfernt. k: 'sl', '<' oder '>'
export function setSpan(song, idA, idB, k) {
  const A = find(song, idA), B = find(song, idB);
  if (!A || !B || A.sid !== B.sid) return false;
  const line = lineOf(song, A.sid), [a, b] = k === 'sl' ? ['sl', 'sle'] : ['hp', 'hpe'], kind = k === 'sl' ? 'sl' : 'hp';
  let i = line.findIndex((x) => x.e.id === idA), j = line.findIndex((x) => x.e.id === idB);
  if (i > j) [i, j] = [j, i];
  if (k === 'sl' && i === j) return false;
  const old = pairs(line, kind).find(([x, y]) => x === i && y === j), same = old && (k === 'sl' || line[i].e.hp === k);
  for (const [x, y] of pairs(line, kind)) if (x < j && y > i || (x === i && y === j)) { delete line[x].e[a]; delete line[y].e[b]; }
  if (same) return true;
  line[i].e[a] = k === 'sl' ? true : k;
  line[j].e[b] = true;
  return true;
}
export function clearSpan(song, id, kind) {
  const f = find(song, id);
  if (!f) return false;
  const line = lineOf(song, f.sid), i = line.findIndex((x) => x.e.id === id), p = pairs(line, kind).find(([x, y]) => x <= i && y >= i), [a, b] = kind === 'hp' ? ['hp', 'hpe'] : ['sl', 'sle'];
  if (!p) return false;
  delete line[p[0]].e[a];
  delete line[p[1]].e[b];
  return true;
}
// Nach jeder Bearbeitung: übrig gebliebene halbe Bögen und Gabeln entfernen
export function tidy(song) {
  song.measures.forEach(mendTrios);
  for (const st of allStaves(song)) {
    const l = song.measures.flatMap((m) => m.ev[st.id] || []);
    if (!l.some((e) => e.hp || e.hpe || e.sl || e.sle)) continue;
    const line = l.map((e) => ({ e }));
    for (const [kind, a, b] of [['hp', 'hp', 'hpe'], ['sl', 'sl', 'sle']]) {
      const p = pairs(line, kind), from = new Set(p.map((x) => x[0])), to = new Set(p.map((x) => x[1]));
      line.forEach((x, i) => { if (x.e[a] && !from.has(i)) delete x.e[a]; if (x.e[b] && !to.has(i)) delete x.e[b]; });
    }
  }
}

// ---------- Liedtext ----------
// „Al-le Vög-lein“ → Silben. Ein Strich am Ende heißt: Das Wort geht weiter. „_“ lässt eine Note aus.
export const syllables = (text) => text.replace(/\s*\n\s*/g, ' ').trim().split(/\s+/).filter(Boolean).flatMap((w) => (w.match(/[^-]+-?|-/g) || []));
// Noten, die eine eigene Silbe bekommen (nicht die Fortsetzung eines Haltebogens)
export function sung(song, sid) {
  let tied = [];
  return song.measures.flatMap((m) => m.ev[sid] || []).filter((e) => {
    const cont = e.n.length > 0 && e.n.every((n) => tied.some((t) => t.s === n.s && t.a === n.a));
    tied = e.n.filter((n) => n.t);
    return e.n.length && !cont;
  });
}
export function setSyllable(e, verse, text) {
  const l = Array.from({ length: Math.max(verse + 1, e.ly?.length || 0) }, (_, i) => e.ly?.[i] || '');
  l[verse] = text.slice(0, 40);
  while (l.length && !l[l.length - 1]) l.pop();
  if (l.length) e.ly = l; else delete e.ly;
}
// Text ab einer Note verteilen. Liefert, wie viele Silben keinen Platz fanden.
export function layText(song, sid, text, verse = 0, fromId = null) {
  const s = syllables(text), l = sung(song, sid), at = Math.max(0, fromId ? l.findIndex((e) => e.id === fromId) : 0);
  s.forEach((x, i) => { if (l[at + i]) setSyllable(l[at + i], verse, x === '_' ? '' : x); });
  return Math.max(0, s.length - (l.length - at));
}
export function textOf(song, sid, verse = 0) {
  const l = sung(song, sid).map((e) => e.ly?.[verse] || '_');
  while (l.length && l[l.length - 1] === '_') l.pop();
  return l.join(' ').replace(/- /g, '-');
}

// ---------- Solo, Duett, Trio, Quartett, Tutti ----------
export function ensembles(song) {
  const out = [];
  song.measures.forEach((m, i) => { if (m.ens) { if (out.length) out[out.length - 1].end = i; out.push({ start: i, end: song.measures.length, k: m.ens.k, p: m.ens.p }); } });
  return out;
}
export const ensembleAt = (song, mi) => ensembles(song).find((x) => mi >= x.start && mi < x.end) || null;
// null = alle spielen
export const playersAt = (song, mi) => { const x = ensembleAt(song, mi); return x && x.k !== 'tutti' && x.p.length ? new Set(x.p) : null; };
// k = null entfernt die Kennzeichnung in diesem Bereich
export function setEnsemble(song, from, to, k, p = []) {
  const after = ensembleAt(song, to), ms = song.measures, before = from ? ensembleAt(song, from - 1) : null;
  for (let i = from; i <= to; i++) delete ms[i].ens;
  if (k) ms[from].ens = { k, p: k === 'tutti' ? [] : [...p] };
  else if (before && before.k !== 'tutti') ms[from].ens = { k: 'tutti', p: [] };
  if (to + 1 < ms.length && !ms[to + 1].ens) {
    const next = after && after.start < from ? { k: after.k, p: [...after.p] } : { k: 'tutti', p: [] };
    if (k && (k !== 'tutti' || next.k !== 'tutti')) ms[to + 1].ens = next;
    else if (!k && next.k !== 'tutti') ms[to + 1].ens = next;
  }
  return ms[from].ens;
}

// ---------- Wiederholungen: Reihenfolge, in der die Takte klingen ----------
export function playOrder(song) {
  const ms = song.measures, out = [];
  let start = 0, pass = 1, i = 0, volta = false;
  while (i < ms.length && out.length < 20000) {
    const m = ms[i];
    if ((m.rs && i !== start) || (volta && !m.vt && pass > 1)) { start = i; pass = 1; }
    volta = !!m.vt;
    if (m.vt && m.vt < pass) { i++; continue; } // 1. Klammer beim zweiten Mal auslassen
    out.push(i);
    if (m.re) {
      if (pass < m.re) { pass++; i = start; volta = false; continue; }
      start = i + 1;
      pass = 1;
    }
    i++;
  }
  return out;
}

// ---------- Dynamik: Verlauf der Lautstärke einer Notenzeile ----------
// Liefert Stützstellen [Zeit in der Partitur, Faktor]; dazwischen gerade Linien, gleiche Zeit = Sprung.
const levelAfter = (line) => dynCurve(line, []).level;
function dynCurve(line, at) {
  const pts = [], P = pairs(line, 'hp'), time = (i) => at[line[i].mi] + line[i].t, end = (i) => time(i) + evTicks(line[i].e);
  let now = 'mf';
  line.forEach((x, i) => {
    if (x.e.dyn) { now = x.e.dyn; pts.push([time(i), DYNAMICS[now], 1]); }
    const p = P.find((q) => q[0] === i);
    if (!p) return;
    const up = x.e.hp === '<', j = p[1];
    // Ziel: das nächste Zeichen am Ende der Gabel, sonst zwei Stufen lauter oder leiser
    const goal = (j > i && line[j].e.dyn) || line[j + 1]?.e.dyn, lv = LEVELS.indexOf(now);
    let to = goal, stop = j > i && line[j].e.dyn ? time(j) : end(j);
    if (!to || (up ? LEVELS.indexOf(to) <= lv : LEVELS.indexOf(to) >= lv)) { to = LEVELS[Math.max(0, Math.min(5, lv + (up ? 2 : -2)))]; if (to === now) to = null; }
    pts.push([time(i), DYNAMICS[now], 1], [stop, to ? DYNAMICS[to] : DYNAMICS[now] * (up ? 1.2 : 0.7), 0]);
    if (to) now = to;
  });
  return Object.assign(pts.sort((a, b) => a[0] - b[0]), { level: now });
}
function curveAt(pts, t) {
  let a = null;
  for (let i = 0; i < pts.length && pts[i][0] <= t; i++) a = i;
  if (a === null) return 1;
  const n = pts[a + 1];
  if (!n || n[2] || n[0] === pts[a][0]) return pts[a][1];
  return pts[a][1] + ((t - pts[a][0]) / (n[0] - pts[a][0])) * (n[1] - pts[a][1]);
}

// ---------- Spielen wie Menschen ----------
// Nummeriert die Noten je Stimme, lässt Bläser atmen und verteilt kleine Unterschiede. Immer gleich für dasselbe Lied.
const WINDS = new Set(['holz', 'blech']);
function perform(song, notes, order, at, exact, free) {
  const bars = new Set(at);
  song.parts.forEach((part, pi) => {
    const l = notes.filter((n) => n.part === part.id), wind = WINDS.has(INSTRUMENTS[part.inst].fam), sing = INSTRUMENTS[part.inst].bank === 'choir', low = Math.min(...l.map((n) => n.midi)), span = Math.max(8, Math.max(...l.map((n) => n.midi)) - low);
    let since = 0, end = -9;
    l.forEach((n, i) => {
      n.i = i + pi * 7;
      if (part.grp) n.grp = true;
      if (part.vib === false) n.vib = false;
      if (wind) {
        if (n.s - end > 0.18) since = n.s;
        end = Math.max(end, n.e);
        const next = l.slice(i + 1, i + 8).find((x) => x.t > n.t), held = n.e - since, bar = bars.has(n.t + n.dur);
        if (next && next.s - n.e < 0.18 && !n.leg && ((held > 4.2 && bar) || held > 7.5) && n.e - n.s > 0.24) { n.breath = Math.min(0.24, (n.e - n.s) * 0.3); since = next.s; }
      }
      if (exact || sing) return;
      const drum = part.inst === 'drums', late = noise(i, pi) * (drum ? 0.003 : free ? 0.012 : 0.007), up = 1 + noise(pi, i) * 0.05 + ((n.midi - low) / span - 0.5) * (free ? 0.16 : 0.07);
      n.s = Math.max(0, n.s + late);
      if (!drum) n.hum = up;
    });
  });
}

// ---------- Für die Wiedergabe übersetzen ----------
// Zeiten laufen so, wie das Lied klingt: Wiederholungen sind ausgeschrieben. order[i] = Takt, at[i] = Beginn.
// starts[mi] = erster Einsatz des Takts mi.
const HOLD = 0.5; // Fermate: halbes Tempo, also doppelt so lang
// Tempo je Takt am Anfang und am Ende: Abschnitte, Tempowechsel, allmähliches Langsamer- und Schnellerwerden
export function tempoMap(song) {
  let now = song.tempo, home = song.tempo, ramp = null;
  return song.measures.map((m, i) => {
    if (m.sec) { now = home = m.sec.tempo || song.tempo; ramp = null; }
    if (m.tp) {
      ramp = null;
      if (m.tp.k === 'set') now = home = m.tp.bpm;
      else if (m.tp.k === 'atempo') now = home;
      else ramp = { from: now, to: m.tp.bpm, n: m.tp.n, i };
    } else if (!m.sec && i === 0) now = song.tempo;
    if (!ramp) return [now, now];
    const at = (k) => ramp.from + (ramp.to - ramp.from) * Math.min(1, k / ramp.n), r = [at(i - ramp.i), at(i - ramp.i + 1)];
    now = r[1];
    if (i - ramp.i + 1 >= ramp.n) ramp = null;
    return r;
  });
}
// Ausdrucksvoller Dirigent: Das Tempo geht in der Mitte einer Phrase (4 Takte) etwas voran und gibt am Ende nach
function sway(song, mi, x, last) {
  let a = mi, b = mi + 1;
  while (a > 0 && !song.measures[a].sec) a--;
  while (b < song.measures.length && !song.measures[b].sec) b++;
  const k = (mi - a) % 4, len = Math.min(4, b - (mi - k)), p = (k + x) / len;
  if (last) return 1 - 0.3 * x;
  return 1 + 0.035 * Math.sin(Math.PI * p) - (p > 0.86 ? ((p - 0.86) / 0.14) * 0.085 : 0);
}
const noise = (a, b) => { let h = Math.imul(a + 11, 0x9e3779b1) ^ Math.imul(b + 5, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
export function compile(song) {
  const order = playOrder(song), at = [], starts = song.measures.map(() => -1), len = song.measures.length;
  const bpms = tempoMap(song), free = song.style === 'frei', exact = song.style === 'streng';
  // Fermaten: Haltestellen je Takt, für alle Stimmen gemeinsam
  const holds = song.measures.map((m) => {
    const l = [];
    for (const evs of Object.values(m.ev)) { let t = 0; for (const e of evs) { const d = evTicks(e); if (has(e, 'fe')) l.push([t, t + d]); t += d; } }
    l.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [a, b] of l) { const z = out[out.length - 1]; if (z && a < z[1]) z[1] = Math.max(z[1], b); else out.push([a, b]); }
    return out;
  });
  const tempos = [], tempo = (tick, b) => { const z = tempos[tempos.length - 1]; if (z && z.tick === tick) z.bpm = b; else if (!z || z.bpm !== b) tempos.push({ tick, bpm: b }); };
  let t = 0;
  for (const mi of order) {
    at.push(t);
    if (starts[mi] < 0) starts[mi] = t;
    const cap = capacity(song.measures[mi]), [b0, b1] = bpms[mi], cuts = new Set([0]), H = holds[mi];
    if (b0 !== b1 || free) for (let x = 0; x < cap; x += 240) cuts.add(x);
    for (const [a, b] of H) { cuts.add(a); if (b < cap) cuts.add(b); }
    for (const x of [...cuts].sort((a, b) => a - b)) {
      let v = b0 + (b1 - b0) * Math.min(1, (x + (b0 === b1 ? 0 : 120)) / cap);
      if (free) v *= sway(song, mi, x / cap, order.indexOf(mi, at.length) < 0 && at.length === order.length);
      if (H.some(([a, b]) => x >= a && x < b)) v *= HOLD;
      tempo(t + x, v);
    }
    t += capacity(song.measures[mi]);
  }
  const total = t;
  for (let i = len - 1, n = total; i >= 0; i--) if (starts[i] < 0) starts[i] = n; else n = starts[i];
  for (let i = tempos.length - 1; i > 0; i--) if (tempos[i].bpm === tempos[i - 1].bpm) tempos.splice(i, 1);
  let sec = 0;
  tempos.forEach((x, i) => { if (i) sec += ((x.tick - tempos[i - 1].tick) / 480) * (60 / tempos[i - 1].bpm); x.sec = sec; });
  const seg = (key, v) => { let a = 0, b = tempos.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (tempos[c][key] <= v) a = c; else b = c - 1; } return tempos[a]; };
  const toSec = (tick) => { const x = seg('tick', tick); return x.sec + ((tick - x.tick) / 480) * (60 / x.bpm); };
  const toTick = (s) => { const x = seg('sec', s); return x.tick + (s - x.sec) * (x.bpm / 60) * 480; };

  // Partiturzeit (ohne Wiederholungen) für Dynamik, die über Takte läuft
  const flat = [];
  let f = 0;
  for (const m of song.measures) { flat.push(f); f += capacity(m); }
  const curves = {}, slurs = {}, how = {};
  for (const p of song.parts) {
    const own = p.staves.map((st) => { const line = lineOf(song, st.id), s = new Map(); for (const [a, b] of pairs(line, 'sl')) for (let i = a; i < b; i++) s.set(line[i].e.id, true); slurs[st.id] = s; let q = null; how[st.id] = new Map(); for (const { e } of line) { if (e.tq) q = e.tq === 'norm' ? null : e.tq; if (q) how[st.id].set(e.id, q); } return dynCurve(line, flat); });
    // Ein Zeichen in einer Hand gilt für beide, solange die andere keine eigenen hat
    p.staves.forEach((st, i) => { curves[st.id] = own[i].length ? own[i] : own.find((c) => c.length) || []; });
  }

  const notes = [], spans = [], quiet = song.measures.map((_, mi) => playersAt(song, mi));
  for (const st of allStaves(song)) {
    const curve = curves[st.id], slur = slurs[st.id], tqs = how[st.id];
    let open = [], bound = -1;
    const passes = song.measures.map(() => 0);
    order.forEach((mi, k) => {
      const m = song.measures[mi], pass = passes[mi]++;
      if (quiet[mi] && !quiet[mi].has(st.part.id)) { open = []; return; }
      let p = at[k];
      for (const e of m.ev[st.id] || []) {
        const ticks = evTicks(e), next = [], inBar = p - at[k], score = flat[mi] + inBar;
        if (e.n.length) spans.push({ t: p, end: p + ticks, id: e.id, part: st.part.id, sid: st.id });
        for (const n of e.n) {
          const midi = noteMidi(n, st.clef);
          let o = open.find((x) => x.midi === midi && x.t + x.dur === p);
          if (o) o.dur += ticks;
          else {
            notes.push(o = { t: p, dur: ticks, midi, part: st.part.id, vel: inBar === 0 ? 0.92 : inBar % 480 === 0 ? 0.84 : 0.76, amp: curve.length ? curveAt(curve, score) : 1, score, mi });
            if (e.ly) Object.assign(o, { ly: e.ly, sid: st.id, pass });
            if (has(e, 'ac')) { o.amp *= 1.45; o.vel = Math.min(1, o.vel + 0.08); }
            if (has(e, 'st')) o.gate = has(e, 'te') ? 0.75 : 0.45;
            else if (has(e, 'te')) { o.ten = true; o.amp *= 1.06; }
            if (has(e, 'ac')) o.ac = true;
            if (tqs.has(e.id)) o.tq = tqs.get(e.id);
            if (bound === p) o.pre = true;
          }
          if (curve.length) o.last = score + ticks;
          o.leg = slur.has(e.id);
          if (n.t) next.push(o);
        }
        if (e.n.length) bound = slur.has(e.id) ? p + ticks : -1;
        open = next;
        p += ticks;
      }
    });
    // Ändert sich die Lautstärke, während ein Ton klingt, bekommt er einen Verlauf
    if (curve.length) for (const o of notes) if (o.last !== undefined) {
      const inner = curve.filter(([x]) => x > o.score && x < o.last), a = curveAt(curve, o.score), k = o.amp / a, end = curveAt(curve, o.last - 1);
      if (inner.length || Math.abs(end - a) > 0.02) o.env = [...inner.map(([x]) => [x - o.score, curveAt(curve, x) * k]), [o.last - o.score, end * k]];
      delete o.last;
    }
  }
  for (const o of notes) { delete o.score; delete o.last; if (!o.leg) delete o.leg; o.s = toSec(o.t); o.e = toSec(o.t + o.dur); }
  notes.sort((a, b) => a.t - b.t);
  perform(song, notes, order, at, exact, free);
  spans.sort((a, b) => a.t - b.t);
  const beats = [];
  order.forEach((mi, k) => { const m = song.measures[mi], step = 1920 / m.ts[1]; for (let i = 0; i < m.ts[0]; i++) beats.push({ t: at[k] + i * step, strong: i === 0 }); });
  const stepAt = (tick) => { let a = 0, b = order.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (at[c] <= tick) a = c; else b = c - 1; } return a; };
  return { notes, spans, beats, starts, tempos, total, order, at, stepAt, toSec, toTick, seconds: toSec(total) };
}
