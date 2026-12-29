// MusicXML 4.0: damit lassen sich Lieder in MuseScore, Sibelius, Dorico oder Finale weiterbearbeiten.
import { CLEFS, DRUMS, ENSEMBLES, INSTRUMENTS, bpmText, capacity, drumAt, evTicks, hasArt, isRest, lineOf, pairs, restsFor, techText, tempoMap, trios, used } from './model.js';

const DIV = 24, TYPE = { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: '16th', 32: '32nd' }, STEP = 'CDEFGAB';
const CLEF = { treble: ['G', 2, 0], bass: ['F', 4, 0], treble8: ['G', 2, -1], bass8: ['F', 4, -1], treble8up: ['G', 2, 1], alto: ['C', 3, 0], tenor: ['C', 4, 0], perc: ['percussion', 0, 0] };
const ACC = { '-2': 'flat-flat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const dur = (t) => Math.round((t / 480) * DIV);

export function songXml(song) {
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">', '<score-partwise version="4.0">',
    `<work><work-title>${esc(song.title)}</work-title></work>`, `<identification>${song.composer ? `<creator type="composer">${esc(song.composer)}</creator>` : ''}<encoding><software>Karls Notenatelier</software><encoding-date>${new Date().toISOString().slice(0, 10)}</encoding-date></encoding></identification>`, '<part-list>'];
  song.parts.forEach((p, i) => {
    const I = INSTRUMENTS[p.inst], k = `P${i + 1}`, ch = p.inst === 'drums' ? 10 : (i % 15) + 1 + (i % 15 >= 9 ? 1 : 0);
    const vol = `<volume>${Math.round(p.vol * 100)}</volume>`;
    out.push(`<score-part id="${k}"><part-name>${esc(p.name)}</part-name><part-abbreviation>${esc(I.short)}</part-abbreviation>`);
    if (p.inst === 'drums') out.push(...DRUMS.map((d) => `<score-instrument id="${k}-I${d.midi}"><instrument-name>${esc(d.name)}</instrument-name></score-instrument>`), ...DRUMS.map((d) => `<midi-instrument id="${k}-I${d.midi}"><midi-channel>10</midi-channel><midi-program>1</midi-program><midi-unpitched>${d.midi + 1}</midi-unpitched>${vol}</midi-instrument>`));
    else out.push(`<score-instrument id="${k}-I1"><instrument-name>${esc(I.name)}</instrument-name></score-instrument><midi-instrument id="${k}-I1"><midi-channel>${ch}</midi-channel><midi-program>${I.gm + 1}</midi-program>${vol}</midi-instrument>`);
    out.push('</score-part>');
  });
  out.push('</part-list>');
  const tempi = tempoMap(song);
  song.parts.forEach((p, pi) => {
    out.push(`<part id="P${pi + 1}">`);
    const two = p.staves.length > 1, marks = p.staves.map((st) => { // Bögen und Gabeln über Taktgrenzen
      const line = lineOf(song, st.id), m = { slur: new Map(), slurEnd: new Map(), hp: new Map(), hpEnd: new Map(), tied: new Set() };
      pairs(line, 'sl').forEach(([a, b], i) => { m.slur.set(line[a].e.id, (i % 6) + 1); m.slurEnd.set(line[b].e.id, (i % 6) + 1); });
      pairs(line, 'hp').forEach(([a, b]) => { m.hp.set(line[a].e.id, line[a].e.hp); m.hpEnd.set(line[b].e.id, true); });
      // Haltebögen: Der Ton der nächsten Note bekommt das Ende
      for (let i = 0; i + 1 < line.length; i++) for (const n of line[i].e.n) if (n.t) { const q = line[i + 1].e.n.find((x) => x.s === n.s && x.a === n.a); if (q) m.tied.add(q); }
      m.last = new Map(); for (const { e } of line) (e.ly || []).forEach((t, v) => { if (t) { m.last.set(`${e.id}/${v}`, m[`w${v}`] ? 1 : 0); m[`w${v}`] = t.endsWith('-'); } });
      return m;
    });
    song.measures.forEach((m, mi) => {
      const before = song.measures[mi - 1], cap = capacity(m);
      out.push(`<measure number="${mi + 1}">`);
      if (m.rs || (m.vt && (!before || before.vt !== m.vt))) out.push(`<barline location="left">${m.vt && (!before || before.vt !== m.vt) ? `<ending number="${m.vt}" type="start"/>` : ''}${m.rs ? '<repeat direction="forward"/>' : ''}</barline>`);
      const key = !before || before.ks !== m.ks, time = !before || before.ts.join() !== m.ts.join();
      if (!mi || key || time) {
        out.push('<attributes>', !mi ? `<divisions>${DIV}</divisions>` : '', key ? `<key><fifths>${m.ks}</fifths></key>` : '', time ? `<time><beats>${m.ts[0]}</beats><beat-type>${m.ts[1]}</beat-type></time>` : '');
        if (!mi) { if (two) out.push(`<staves>${p.staves.length}</staves>`); p.staves.forEach((st, i) => { const [sign, line, oct] = CLEF[st.clef]; out.push(`<clef${two ? ` number="${i + 1}"` : ''}><sign>${sign}</sign>${line ? `<line>${line}</line>` : ''}${oct ? `<clef-octave-change>${oct}</clef-octave-change>` : ''}</clef>`); }); }
        out.push('</attributes>');
      }
      const say = (type, staff, place = 'above', sound = '') => out.push(`<direction placement="${place}"><direction-type>${type}</direction-type>${two ? `<staff>${staff}</staff>` : ''}${sound}</direction>`);
      if (!pi) {
        if (m.sec) say(`<rehearsal>${esc(m.sec.name)}</rehearsal>`, 1);
        const now = tempi[mi][0], own = !mi || (m.sec && now !== tempi[mi - 1][1]) || m.tp?.k === 'set' || m.tp?.k === 'atempo';
        if (own) say(`<metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(now)}</per-minute></metronome>`, 1, 'above', `<sound tempo="${Math.round(now)}"/>`);
        if (m.tp && m.tp.k !== 'set') say(`<words font-style="italic">${esc(bpmText(m.tp))}</words>`, 1);
        if (m.ens) say(`<words>${esc(ENSEMBLES[m.ens.k][0])}</words>`, 1);
      }
      p.staves.forEach((st, si) => {
        if (si) out.push(`<backup><duration>${dur(cap)}</duration></backup>`);
        const list = m.ev[st.id] || [], evs = [...list, ...restsFor(cap - used(list), used(list), m.ts)], M = marks[si], voice = si * 4 + 1, T = new Map(list.some((e) => e.tr) ? trios(list).flatMap((g) => [[list[g.a].id, 'start'], [list[g.b - 1].id, 'stop']]) : []);
        if (!list.length) { out.push(`<note><rest measure="yes"/><duration>${dur(cap)}</duration><voice>${voice}</voice>${two ? `<staff>${si + 1}</staff>` : ''}</note>`); return; }
        // Balken: Achtel und kürzer innerhalb eines Schlags
        for (const e of evs) {
          if (e.tq) say(`<words font-style="italic">${esc(techText(e.tq, INSTRUMENTS[p.inst].fam))}</words>`, si + 1, 'above', e.tq === 'pizz' ? '<sound pizzicato="yes"/>' : e.tq === 'norm' ? '<sound pizzicato="no"/>' : '');
          if (e.dyn) say(`<dynamics><${e.dyn}/></dynamics>`, si + 1, 'below', `<sound dynamics="${{ pp: 40, p: 54, mp: 71, mf: 89, f: 106, ff: 124 }[e.dyn]}"/>`);
          if (M.hp.has(e.id)) say(`<wedge type="${M.hp.get(e.id) === '<' ? 'crescendo' : 'diminuendo'}"/>`, si + 1, 'below');
          const len = `<duration>${dur(evTicks(e))}</duration>`, tail = (n) => `<voice>${voice}</voice><type>${TYPE[e.d]}</type>${e.dot ? '<dot/>' : ''}${n || ''}${e.tr ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : ''}`, trio = T.has(e.id) ? `<tuplet type="${T.get(e.id)}"/>` : '', staff = two ? `<staff>${si + 1}</staff>` : '';
          if (isRest(e)) { out.push(`<note><rest/>${len}${tail()}${staff}${trio || hasArt(e, 'fe') ? `<notations>${trio}${hasArt(e, 'fe') ? '<fermata/>' : ''}</notations>` : ''}</note>`); } else e.n.forEach((n, i) => {
            const tie = n.t, end = M.tied.has(n), d = st.clef === 'perc' ? drumAt(n.s) : null, oct = Math.floor(n.s / 7) + (st.clef === 'perc' ? 0 : CLEFS[st.clef].shift / 12);
            const no = [];
            if (end) no.push('<tied type="stop"/>');
            if (tie) no.push('<tied type="start"/>');
            if (!i) {
              if (trio) no.push(trio);
              if (M.slurEnd.has(e.id)) no.push(`<slur type="stop" number="${M.slurEnd.get(e.id)}"/>`);
              if (M.slur.has(e.id)) no.push(`<slur type="start" number="${M.slur.get(e.id)}"/>`);
              const art = [hasArt(e, 'ac') ? '<accent/>' : '', hasArt(e, 'st') ? '<staccato/>' : '', hasArt(e, 'te') ? '<tenuto/>' : ''].join('');
              if (art) no.push(`<articulations>${art}</articulations>`);
              if (hasArt(e, 'fe')) no.push('<fermata/>');
            }
            const ly = i ? '' : (e.ly || []).map((t, v) => { if (!t) return ''; const cont = M.last.get(`${e.id}/${v}`), more = t.endsWith('-'); return `<lyric number="${v + 1}"><syllabic>${cont ? (more ? 'middle' : 'end') : more ? 'begin' : 'single'}</syllabic><text>${esc(more ? t.slice(0, -1) : t)}</text></lyric>`; }).join('');
            out.push(`<note>${i ? '<chord/>' : ''}${d ? `<unpitched><display-step>${STEP[n.s % 7]}</display-step><display-octave>${oct}</display-octave></unpitched>` : `<pitch><step>${STEP[n.s % 7]}</step>${n.a ? `<alter>${n.a}</alter>` : ''}<octave>${oct}</octave></pitch>`}${len}${end ? '<tie type="stop"/>' : ''}${tie ? '<tie type="start"/>' : ''}${d ? `<instrument id="P${pi + 1}-I${d.midi}"/>` : ''}${tail(!d && n.f ? `<accidental>${ACC[n.a]}</accidental>` : '')}${d?.x ? '<notehead>x</notehead>' : ''}${staff}${no.length ? `<notations>${no.join('')}</notations>` : ''}${ly}</note>`);
          });
          if (M.hpEnd.has(e.id)) say('<wedge type="stop"/>', si + 1, 'below');
        }
      });
      const next = song.measures[mi + 1], stop = m.vt && next?.vt !== m.vt;
      if (m.re || stop || !next) out.push(`<barline location="right">${m.re || !next ? '<bar-style>light-heavy</bar-style>' : ''}${stop ? `<ending number="${m.vt}" type="${m.re ? 'stop' : 'discontinue'}"/>` : ''}${m.re ? `<repeat direction="backward"${m.re > 2 ? ` times="${m.re}"` : ''}/>` : ''}</barline>`);
      out.push('</measure>');
    });
    out.push('</part>');
  });
  out.push('</score-partwise>');
  return new Blob([out.filter(Boolean).join('\n')], { type: 'application/vnd.recordare.musicxml+xml' });
}
