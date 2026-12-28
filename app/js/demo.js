// Beispiellieder, eigene kleine Kompositionen: „Morgenlicht“ (beim ersten Start) „Der erste Schnee“ für Chor und Orchester und das Rocklied „Lauter als der Regen“. Dazu Karls Lied „Der Ausstieg“.
import { layText, newEvent, newSong, setEnsemble, setSpan, sung, uid, validate, voice } from './model.js';

const STEP = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
// "G4.8" = Achtel g', "[G3+B3].2" = Akkord, "r.4" = Pause, "*" am Ende = punktiert, "~" = Haltebogen
function parse(m, sid, text) {
  for (const t of text.split(/\s+/).filter(Boolean)) {
    const [, body, d, dot, tie] = t.match(/^(.+)\.(\d+)(\*?)(~?)$/);
    const n = body === 'r' ? [] : body.replace(/[[\]]/g, '').split('+').map((x) => { const [, l, acc, o] = x.match(/^([A-G])([#b]?)(\d)$/); return { s: +o * 7 + STEP[l], a: acc === '#' ? 1 : acc === 'b' ? -1 : 0, ...(tie ? { t: true } : {}) }; });
    voice(m, sid).push(newEvent(+d, !!dot, n));
  }
}

const SONG = [
  { name: 'Intro', bars: [
    { r: 'B4.8 D5.8 G5.4 F#5.8 D5.8 B4.4', l: '[G2+D3].2 [B2+G3].2' },
    { r: 'B4.8 E5.8 G5.4 F#5.8 E5.8 B4.4', l: '[E2+B2].2 [G2+E3].2' },
    { r: 'C5.8 E5.8 G5.4 E5.8 D5.8 C5.4', l: '[C3+G3].2 [E3+C4].2' },
    { r: '[A4+D5+F#5].2 r.8 D5.8 E5.8 F#5.8', l: '[D3+A3].2 [D3+C4].2', c: 'r.2 A3.4 C4.4' },
  ] },
  { name: 'Strophe 1', bars: [
    { f: 'G5.4* A5.8 B5.4 G5.4', r: '[B3+D4+G4].4 [B3+D4].4 [B3+D4+G4].4 [B3+D4].4', l: 'G2.2 D3.2', c: 'B3.2 D4.2' },
    { f: 'E5.4* F#5.8 G5.2', r: '[B3+E4+G4].4 [B3+E4].4 [B3+E4+G4].4 [B3+E4].4', l: 'E2.2 B2.2', c: 'G3.2 B3.2' },
    { f: 'E5.8 G5.8 C6.4 B5.8 A5.8 G5.4', r: '[C4+E4+G4].4 [C4+E4].4 [C4+E4+G4].4 [C4+E4].4', l: 'C3.2 G2.2', c: 'E3.2 G3.2' },
    { f: 'A5.2* r.4', r: '[A3+D4+F#4].4 [A3+D4].4 [A3+C4+F#4].4 [A3+D4].4', l: 'D3.2 A2.2', c: 'F#3.2 A3.4 C4.4' },
  ] },
  { name: 'Refrain', drums: true, bars: [
    { f: 'B5.4* B5.16 C6.16 D6.4 B5.4', r: 'G4.8 B4.8 D5.8 B4.8 G4.8 B4.8 D5.8 B4.8', l: '[G2+D3].2 [G2+D3].2', c: 'G3.4* D4.8 B3.2' },
    { f: 'A5.4* A5.16 B5.16 C6.4 A5.4', r: 'F#4.8 A4.8 D5.8 A4.8 F#4.8 A4.8 D5.8 A4.8', l: '[D2+A2].2 [D2+A2].2', c: 'F#3.4* A3.8 D4.2' },
    { f: 'G5.8 A5.8 B5.4 E6.4 D6.8 C6.8', r: 'G4.8 B4.8 E5.8 B4.8 G4.8 C5.8 E5.8 C5.8', l: '[E2+B2].2 [C3+G3].2', c: 'B3.2 C4.2' },
    { f: 'A5.4 F#5.4 G5.2~', r: 'F#4.8 A4.8 C5.8 A4.8 [G4+B4+D5].2~', l: '[D2+A2].2 [G2+D3].2~', c: 'A3.4 C4.4 B3.2~' },
    { f: 'G5.1', r: '[G4+B4+D5].1', l: '[G2+D3].1', c: 'B3.1', end: true },
  ] },
];

export function demoSong() {
  const s = newSong('Morgenlicht', { insts: ['flute', 'piano', 'cello', 'drums'], bars: 13, ks: 1, tempo: 104 });
  s.composer = 'Beispiellied';
  const [f, p, c, d] = s.parts, id = { f: f.staves[0].id, r: p.staves[0].id, l: p.staves[1].id, c: c.staves[0].id };
  f.vol = 0.8; p.vol = 0.82; c.vol = 0.75; d.vol = 0.62;
  let i = 0;
  for (const sec of SONG) for (const [k, b] of sec.bars.entries()) {
    const m = s.measures[i++];
    if (k === 0) m.sec = { name: sec.name }; else delete m.sec;
    for (const key of ['f', 'r', 'l', 'c']) if (b[key]) parse(m, id[key], b[key]);
    if (sec.drums) parse(m, d.staves[0].id, b.end ? '[F4+A5].1' : '[F4+G5].8 G5.8 [C5+G5].8 G5.8 [F4+G5].8 [F4+G5].8 [C5+G5].8 G5.8');
  }
  return s;
}

// Chor und Orchester: zeigt Lautstärken, Bögen, Wiederholung, Liedtext, Duett, Quartett und Tutti
const SNOW = {
  soprano: ['', '', 'A4.4 C5.4 Bb4.4 A4.4', 'G4.4 Bb4.4 A4.2', 'A4.4 C5.4 D5.4 C5.4', 'Bb4.4 G4.4 F4.2', 'Bb4.4 C5.4 A4.2', 'C5.4 C5.4 F5.4 E5.4', 'D5.4 Bb4.4 C5.2', 'C5.4 D5.4 C5.4 Bb4.4', 'A4.4 G4.4 F4.2~', 'F4.1'],
  alto: ['', '', 'F4.4 F4.4 D4.4 F4.4', 'E4.4 G4.4 F4.2', 'F4.4 F4.4 F4.4 F4.4', 'D4.4 E4.4 C4.2', 'D4.4 E4.4 F4.2', 'F4.4 F4.4 F4.4 G4.4', 'F4.4 G4.4 F4.2', 'F4.4 F4.4 F4.4 D4.4', 'F4.4 E4.4 C4.2~', 'C4.1'],
  tenor: ['', '', 'C5.4 A4.4 Bb4.4 C5.4', 'C5.4 C5.4 C5.2', 'C5.4 C5.4 Bb4.4 A4.4', 'Bb4.4 Bb4.4 A4.2', 'Bb4.4 Bb4.4 C5.2', 'A4.4 C5.4 D5.4 C5.4', 'Bb4.4 C5.4 A4.2', 'A4.4 Bb4.4 C5.4 Bb4.4', 'C5.4 Bb4.4 A4.2~', 'A4.1'],
  basso: ['', '', 'F3.4 F3.4 G3.4 A3.4', 'C3.4 E3.4 F3.2', 'F3.4 A2.4 Bb2.4 F3.4', 'G3.4 C3.4 F3.2', 'G3.4 C3.4 F3.2', 'F3.4 A3.4 Bb2.4 C3.4', 'Bb2.4 E3.4 F3.2', 'F3.4 Bb2.4 A2.4 G2.4', 'C3.4 C3.4 F2.2~', 'F2.1'],
  flute: ['C6.2 D6.2', 'Bb5.4 G5.4 A5.2', '', '', '', '', '', 'A5.4 C6.4 D6.4 C6.4', 'Bb5.4 G5.4 A5.2', 'F5.8 A5.8 Bb5.4 C6.4 D6.4', 'C6.4 Bb5.4 A5.2~', 'A5.1'],
  horn: ['', '', '', '', '', '', '', 'C4.2 D4.4 C4.4', 'D4.4 C4.4 A3.2', 'A3.4 Bb3.4 C4.4 D4.4', 'C4.2 A3.2~', 'A3.1'],
  timpani: ['', '', '', '', '', '', '', 'F2.4 r.4 r.4 C3.4', 'r.4 C3.4 F2.2', 'F2.4 r.4 r.2', 'C3.8 C3.8 C3.8 C3.8 F2.2~', 'F2.1'],
  harp: ['A4.8 C5.8 F5.8 C5.8 Bb4.8 D5.8 F5.8 D5.8', 'Bb4.8 C5.8 E5.8 C5.8 A4.8 C5.8 F5.8 C5.8', '', '', '', '', '', '[A4+C5+F5].4 [A4+C5+F5].4 [Bb4+D5+F5].4 [G4+C5+E5].4', '[Bb4+D5+F5].4 [Bb4+C5+E5].4 F4.8 A4.8 C5.8 F5.8', '[A4+C5+F5].4 [Bb4+D5+F5].4 [A4+C5+F5].4 [G4+Bb4+D5].4', '[A4+C5+F5].4 [Bb4+C5+E5].4 F4.8 A4.8 C5.8 F5.8', '[F4+A4+C5+F5].1'],
  harpL: ['F3.2 Bb2.2', 'C3.2 F3.2', '', '', '', '', '', '[F2+C3].4 A2.4 Bb2.4 C3.4', 'Bb2.4 E3.4 F3.2', 'F3.4 Bb2.4 A2.4 G2.4', 'C3.4 C3.4 F2.2', '[F2+C3].1'],
  violin: ['', '', '', '', '', '', '', 'C5.8 F5.8 C5.8 F5.8 D5.8 F5.8 E5.8 G5.8', 'F5.8 D5.8 E5.8 C5.8 F5.2', 'C5.8 F5.8 D5.8 F5.8 C5.8 F5.8 Bb4.8 D5.8', 'F5.4 E5.4 F5.2~', 'F5.1'],
  viola: ['', '', '', '', '', '', '', 'A4.4 A4.4 Bb4.4 G4.4', 'F4.4 G4.4 F4.2', 'F4.4 F4.4 F4.4 D4.4', 'F4.4 E4.4 C4.2~', 'C4.1'],
  cello: ['', '', '', '', '', '', '', 'F3.4 A2.4 Bb2.4 C3.4', 'Bb2.4 E3.4 F3.2', 'F3.4 Bb2.4 A2.4 G2.4', 'C3.4 C3.4 F2.2~', 'F2.1'],
  contrabass: ['', '', '', '', '', '', '', 'F3.4 A2.4 Bb2.4 C3.4', 'Bb2.4 E3.4 F3.2', 'F3.4 Bb2.4 A2.4 G2.4', 'C3.4 C3.4 F2.2~', 'F2.1'],
};
export function choirSong() {
  const insts = ['flute', 'horn', 'timpani', 'harp', 'soprano', 'alto', 'tenor', 'basso', 'violin', 'viola', 'cello', 'contrabass'];
  const s = newSong('Der erste Schnee', { insts, bars: 12, ks: -1, tempo: 88 }), sid = {}, pid = {};
  s.composer = 'Beispiel für Chor und Orchester';
  insts.forEach((k, i) => { sid[k] = s.parts[i].staves[0].id; pid[k] = s.parts[i].id; });
  sid.harpL = s.parts[3].staves[1].id;
  for (const k in SNOW) SNOW[k].forEach((t, i) => parse(s.measures[i], sid[k], t));
  const M = s.measures, first = (k, i) => M[i].ev[sid[k]].find((e) => e.n.length) || M[i].ev[sid[k]][0], last = (k, i) => M[i].ev[sid[k]].at(-1);
  M[0].sec = { name: 'Intro' }; M[2].sec = { name: 'Strophe' }; M[7].sec = { name: 'Refrain' };
  M[2].rs = true; M[5].vt = 1; M[5].re = 2; M[6].vt = 2;
  const choir = ['soprano', 'alto', 'tenor', 'basso'], band = insts.filter((k) => !choir.includes(k));
  first('flute', 0).dyn = 'mp'; first('harp', 0).dyn = 'p';
  setSpan(s, first('flute', 0).id, last('flute', 1).id, 'sl');
  for (const k of choir) { first(k, 2).dyn = 'mp'; first(k, 7).dyn = 'f'; setSpan(s, first(k, 6).id, last(k, 6).id, '<'); }
  for (const k of band) first(k, 7).dyn = k === 'timpani' ? 'mf' : 'f';
  for (const k of ['violin', 'viola', 'cello', 'contrabass', 'flute', 'horn']) setSpan(s, first(k, 9).id, last(k, 9).id, '<');
  for (const k of [...choir, ...band]) first(k, 10).dyn = 'ff';
  for (const k of [...choir, ...band, 'harpL']) last(k, 11).art = ['fe'];
  for (const k of ['timpani', 'harp', 'cello']) first(k, 7).art = ['ac'];
  for (const e of M[10].ev[sid.timpani].slice(0, 4)) e.art = ['st'];
  for (const k of choir) {
    const from = (i) => sung(s, sid[k]).find((e) => e.id === M[i].ev[sid[k]][0].id).id;
    layText(s, sid[k], 'Lei-se fällt der ers-te Schnee, deckt die Dä-cher und den See.', 0, from(2));
    layText(s, sid[k], 'War-mes Licht in je-dem Haus leuch-tet in die', 1, from(2));
    layText(s, sid[k], 'Nacht hi-naus.', 1, from(6));
    layText(s, sid[k], 'Singt mit uns in die-ser Nacht, bis der neu-e Tag er-wacht!', 0, from(7));
  }
  setEnsemble(s, 0, 1, 'duett', [pid.flute, pid.harp]);
  setEnsemble(s, 2, 6, 'quartett', choir.map((k) => pid[k]));
  setEnsemble(s, 7, 11, 'tutti', []);
  return s;
}

// Volkslied „Alle Vögel sind schon da“ (Text: Hoffmann von Fallersleben), eigener vierstimmiger Satz: zeigt den singenden Chor
const BIRD_BARS = {
  soprano: ['F4.4* A4.8 C5.4 F5.4', 'D5.4 F5.4 C5.2', 'Bb4.4* C5.8 A4.4 F4.4', 'G4.2 F4.2', 'C5.4 Bb4.4 A4.4 C5.4', 'Bb4.4 A4.4 G4.2'],
  alto: ['C4.4* F4.8 A4.4 A4.4', 'F4.4 F4.4 F4.2', 'G4.4* G4.8 F4.4 D4.4', 'E4.2 C4.2', 'F4.4 E4.4 F4.4 F4.4', 'F4.4 F4.4 E4.2'],
  tenor: ['A3.4* C4.8 C4.4 C4.4', 'Bb3.4 D4.4 A3.2', 'E4.4* E4.8 C4.4 A3.4', 'Bb3.2 A3.2', 'A3.4 C4.4 C4.4 A3.4', 'D4.4 C4.4 C4.2'],
  basso: ['F3.4* F3.8 F3.4 F3.4', 'Bb2.4 Bb2.4 F3.2', 'C3.4* C3.8 F3.4 D3.4', 'C3.2 F3.2', 'F3.4 G3.4 F3.4 F3.4', 'Bb2.4 F3.4 C3.2'],
  r: ['[A3+C4+F4].4 [A3+C4+F4].4 [A3+C4+F4].4 [A3+C4+F4].4', '[Bb3+D4+F4].4 [Bb3+D4+F4].4 [A3+C4+F4].2', '[Bb3+C4+E4].4 [Bb3+C4+E4].4 [A3+C4+F4].4 [A3+D4+F4].4', '[G3+Bb3+E4].2 [A3+C4+F4].2', '[A3+C4+F4].4 [Bb3+C4+E4].4 [A3+C4+F4].4 [A3+C4+F4].4', '[Bb3+D4+F4].4 [A3+C4+F4].4 [G3+C4+E4].2'],
  l: ['F2.2 C3.2', 'Bb2.2 F2.2', 'C3.2 F2.4 D3.4', 'C3.2 F2.2', 'F2.4 G2.4 F2.2', 'Bb2.4 F2.4 C3.2'],
};
const BIRD_TEXT = [
  'Al-le Vö-gel sind schon da, al-le Vö-gel, al-le! Welch ein Sin-gen, Mu-si-ziern, Pfei-fen, Zwit-schern, Ti-ri-liern! Früh-ling will nun ein-mar-schiern, kommt mit Sang und Schal-le.',
  'Wie sie al-le lus-tig sind, flink und froh sich re-gen! Am-sel, Dros-sel, Fink und Star und die gan-ze Vo-gel-schar wün-schen dir ein fro-hes Jahr, lau-ter Heil und Se-gen.',
];
export function birdSong() {
  const choir = ['soprano', 'alto', 'tenor', 'basso'], s = newSong('Alle Vögel sind schon da', { insts: [...choir, 'piano'], bars: 12, ks: -1, tempo: 104 });
  s.composer = 'Volkslied';
  const sid = Object.fromEntries(choir.map((k, i) => [k, s.parts[i].staves[0].id]));
  [sid.r, sid.l] = s.parts[4].staves.map((x) => x.id);
  s.parts[4].vol = 0.55;
  for (const k in BIRD_BARS) [0, 1, 2, 3, 4, 5, 4, 5, 0, 1, 2, 3].forEach((b, i) => parse(s.measures[i], sid[k], BIRD_BARS[k][b]));
  s.measures[0].sec = { name: 'Strophe 1 und 2' };
  s.measures[0].rs = true; s.measures[11].re = 2;
  BIRD_TEXT.forEach((t, v) => choir.forEach((k) => layText(s, sid[k], t, v)));
  return s;
}

// Rocklied für Chor und Band: eigene Melodie, eigener Text
const HAT = 'G5.8', BEAT = `[F4+G5].8 ${HAT} [C5+G5].8 ${HAT} [F4+G5].8 [F4+G5].8 [C5+G5].8 ${HAT}`, CRASH = BEAT.replace('[F4+G5]', '[F4+A5]');
const FILL = `[F4+G5].8 ${HAT} [C5+G5].8 ${HAT} E5.16 E5.16 D5.16 D5.16 A4.16 A4.16 [F4+C5].8`;
const eight = (a, b = a) => [a, a, a, a, b, b, b, b].map((n) => `${n}.8`).join(' ');
const pick = (...n) => n.map((x) => `${x}.8`).join(' ');
// Akkord: Bass, Gitarre gezupft (Strophe), Gitarre geschlagen (Refrain), Klavier rechts und links
const CHORDS = {
  Em: ['E2', pick('E3', 'B3', 'E4', 'G4', 'B3', 'G4', 'E4', 'B3'), '[E3+B3+E4+G4]', '[G4+B4+E5]', '[E2+E3]'],
  D: ['D2', pick('D3', 'A3', 'D4', 'F#4', 'A3', 'F#4', 'D4', 'A3'), '[D3+A3+D4+F#4]', '[F#4+A4+D5]', '[D2+D3]'],
  Am: ['A2', pick('A2', 'E3', 'A3', 'C4', 'E3', 'C4', 'A3', 'E3'), '[A2+E3+A3+C4]', '[E4+A4+C5]', '[A2+A3]'],
  C: ['C2', pick('C3', 'G3', 'C4', 'E4', 'G3', 'E4', 'C4', 'G3'), '[C3+G3+C4+E4]', '[E4+G4+C5]', '[C2+C3]'],
  G: ['G2', pick('G2', 'D3', 'G3', 'B3', 'D3', 'B3', 'G3', 'D3'), '[G2+D3+G3+B3]', '[D4+G4+B4]', '[G2+G3]'],
  B: ['B1', pick('B2', 'F#3', 'B3', 'D#4', 'F#3', 'D#4', 'B3', 'F#3'), '[B2+F#3+B3+D#4]', '[D#4+F#4+B4]', '[B1+B2]'],
};
const RIFF = [pick('E3', 'E3', 'G3', 'E3', 'A3', 'G3', 'E3', 'D3'), pick('E3', 'E3', 'G3', 'E3', 'B3', 'A3', 'G3', 'F#3')];
const RAIN = {
  solo: ['B4.4* A4.8 G4.4 A4.4', 'F#4.4 E4.4 D4.2', 'E4.4* E4.8 A4.4 B4.4', 'C5.4 B4.4 G4.2', 'B4.4* B4.8 E5.4 D5.4', 'D5.4 A4.4 F#4.2', 'E4.4* G4.8 C5.4 B4.4', 'B4.4 A4.4 B4.2'],
  soprano: ['C5.4 C5.4 E5.2', 'A4.4 D5.4 F#5.2', 'G5.4* F#5.8 E5.4 B4.4', 'D5.4 D5.4 B4.2', 'C5.4 C5.4 E5.2', 'D5.4 E5.4 F#5.2', 'F#5.4* E5.8 D#5.4 B4.4', 'E5.4 D5.4 E5.2'],
  alto: ['G4.4 G4.4 G4.2', 'F#4.4 F#4.4 A4.2', 'B4.4* A4.8 G4.4 G4.4', 'G4.4 G4.4 G4.2', 'G4.4 G4.4 G4.2', 'F#4.4 G4.4 A4.2', 'A4.4* A4.8 F#4.4 F#4.4', 'G4.4 F#4.4 G4.2'],
  tenor: ['E4.4 E4.4 C4.2', 'D4.4 A3.4 D4.2', 'E4.4* D4.8 B3.4 E4.4', 'B3.4 D4.4 D4.2', 'E4.4 E4.4 C4.2', 'A3.4 B3.4 D4.2', 'D#4.4* B3.8 B3.4 D#4.4', 'B3.4 B3.4 B3.2'],
  basso: ['C3.4 C3.4 C3.2', 'D3.4 D3.4 D3.2', 'E3.4* E3.8 E3.4 E3.4', 'G3.4 G3.4 G3.2', 'C3.4 C3.4 C3.2', 'D3.4 D3.4 D3.2', 'B2.4* B2.8 B2.4 B2.4', 'E3.4 B2.4 E3.2'],
};
const RAIN_TEXT = [
  'Re-gen fällt auf uns-re Stadt, kei-ner, der noch Far-ben hat. Doch aus ei-nem Fens-ter klingt ei-ne Stim-me, die noch singt.',
  'Trom-meln ru-fen durch die Nacht, ha-ben Fens-ter auf-ge-macht. Und aus ei-nem wer-den zehn, die auf ih-ren Dä-chern stehn.',
];
const RAIN_CHORUS = 'Wir sind laut! Wir sind hier! Je-de Stim-me singt mit mir. Wir sind laut! Macht es nach! Heu-te wer-den al-le wach.';
export function rockSong() {
  const choir = ['soprano', 'alto', 'tenor', 'basso'], s = newSong('Lauter als der Regen', { insts: [...choir, 'guitar', 'piano', 'bass', 'drums'], bars: 22, ks: 1, tempo: 92 });
  s.composer = 'Rocklied, Beispiel für Chor und Band';
  const by = Object.fromEntries(s.parts.map((p) => [p.inst, p])), id = (k, i = 0) => by[k].staves[i].id, put = (i, sid, t) => parse(s.measures[i], sid, t);
  by.guitar.vol = 0.85; by.piano.vol = 0.6; by.bass.vol = 0.75; by.drums.vol = 0.66;
  // Vorspiel: Gitarre allein, dann kommt die Band dazu
  for (let i = 0; i < 4; i++) {
    put(i, id('guitar'), RIFF[i % 2]);
    if (i > 1) { put(i, id('bass'), eight('E2')); put(i, id('drums'), i === 3 ? FILL : CRASH); }
  }
  ['Em', 'D', 'Am', 'C', 'Em', 'D', 'C', 'B', 'C', 'D', 'Em', 'G', 'C', 'D', 'B', 'Em'].forEach((c, k) => {
    const i = k + 4, [low, soft, loud, right, left] = CHORDS[c], ref = k > 7;
    put(i, id('guitar'), ref ? `${loud}.4 ${loud}.8 ${loud}.8 r.8 ${loud}.8 ${loud}.4` : soft);
    put(i, id('bass'), ref ? eight(low) : `${low}.4* ${low}.8 ${low}.2`);
    put(i, id('drums'), k % 8 === 7 ? FILL : k % 8 === 0 ? CRASH : BEAT);
    put(i, id('piano'), ref ? `${right}.4 ${right}.4 ${right}.4 ${right}.4` : `${right}.1`);
    put(i, id('piano', 1), ref ? `${left}.2 ${left}.2` : `${left}.1`);
    if (ref) for (const v of choir) put(i, id(v), RAIN[v][k - 8]); else put(i, id('soprano'), RAIN.solo[k]);
  });
  put(20, id('guitar'), RIFF[0]); put(20, id('bass'), eight('E2')); put(20, id('drums'), FILL);
  put(21, id('guitar'), '[E3+B3+E4+G4].1'); put(21, id('piano'), '[G4+B4+E5].1'); put(21, id('piano', 1), '[E2+E3].1'); put(21, id('bass'), 'E2.1'); put(21, id('drums'), '[F4+A5].1');
  [[0, 'Vorspiel'], [4, 'Strophe 1 und 2'], [12, 'Refrain'], [20, 'Schluss']].forEach(([i, name]) => { s.measures[i].sec = { name }; });
  s.measures[4].rs = true; s.measures[19].re = 2;
  const first = (k, i) => s.measures[i].ev[id(k)][0], last = (k, i) => s.measures[i].ev[id(k)].at(-1);
  first('soprano', 4).dyn = 'mf'; first('guitar', 0).dyn = 'mf'; first('guitar', 4).dyn = 'mp'; first('piano', 4).dyn = 'mp'; first('bass', 4).dyn = 'mf';
  for (const k of [...choir, 'guitar', 'piano', 'bass']) first(k, 12).dyn = 'f';
  for (const k of ['soprano', 'guitar', 'bass']) setSpan(s, first(k, 11).id, last(k, 11).id, '<');
  for (const k of ['guitar', 'piano', 'bass', 'drums']) last(k, 21).art = ['fe'];
  RAIN_TEXT.forEach((t, v) => layText(s, id('soprano'), `${t} ${RAIN_CHORUS}`, v));
  for (const k of ['alto', 'tenor', 'basso']) for (const v of [0, 1]) layText(s, id(k), RAIN_CHORUS, v);
  s.choir = { k: 'klar', n: 32, vow: 'a', vi: 0.5, br: 0.5 };
  return s;
}
// Karls eigene Lieder liegen als fertige Dateien daneben (tools/lied.mjs) und werden erst beim Öffnen geladen
const own = (load) => async () => {
  const s = structuredClone((await load()).default);
  s.id = uid();
  for (const m of s.measures) { m.id = uid(); for (const l of Object.values(m.ev)) for (const e of l) e.id = uid(); }
  return validate(s);
};
// Beispiele unter „Meine Lieder“
export const EXAMPLES = [
  ['ausstieg', 'Der Ausstieg', 'Lied von Karl für Chor und Orchester', own(() => import('./lied-ausstieg.js'))],
  ['rock', 'Lauter als der Regen', 'Rocklied für Chor, Gitarre, Klavier, Bass und Schlagzeug', rockSong],
  ['bird', 'Alle Vögel sind schon da', 'Volkslied für vierstimmigen Chor und Klavier', birdSong],
  ['snow', 'Der erste Schnee', 'Chor und Orchester', choirSong],
  ['light', 'Morgenlicht', 'Flöte, Klavier, Cello und Schlagzeug', demoSong],
];
