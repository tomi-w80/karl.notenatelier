// Standard-MIDI-Datei (Format 1): eine Spur für Tempo und Taktart, eine je Instrument.
import { INSTRUMENTS, compile } from './model.js';
import { panOf, revOf } from './audio.js';

const vlq = (v) => { const o = [v & 127]; while ((v >>= 7)) o.unshift((v & 127) | 128); return o; };
const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const txt = (type, s) => { const b = [...new TextEncoder().encode(s)]; return [255, type, ...vlq(b.length), ...b]; };

function track(events) {
  events.sort((a, b) => a.t - b.t || a.o - b.o);
  const out = [];
  let t = 0;
  for (const e of events) { out.push(...vlq(Math.round(e.t - t)), ...e.b); t = Math.round(e.t); }
  out.push(0, 255, 47, 0);
  return [77, 84, 114, 107, ...u32(out.length), ...out];
}

// Klangfarbe der Spieltechniken in General MIDI: Pizzicato, Tremolo, gedämpfte Trompete
const voiceOf = (inst, tq, gm) => { const s = INSTRUMENTS[inst].fam === 'streicher'; return s && tq === 'pizz' ? 45 : s && tq === 'trem' ? 44 : inst === 'trumpet' && tq === 'sord' ? 59 : gm; };

export function songMidi(song) {
  const C = compile(song), tracks = [];
  const head = [{ t: 0, o: 0, b: txt(3, song.title) }];
  for (const x of C.tempos) { const us = Math.round(60e6 / x.bpm); head.push({ t: x.tick, o: 1, b: [255, 81, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] }); }
  let ts = '', ks = null;
  // So ausgeschrieben, wie das Lied klingt: Wiederholungen stehen doppelt in der Datei
  C.order.forEach((mi, k) => {
    const m = song.measures[mi], t = C.at[k];
    if (m.ts.join() !== ts) { ts = m.ts.join(); head.push({ t, o: 2, b: [255, 88, 4, m.ts[0], Math.log2(m.ts[1]), 24, 8] }); }
    if (m.ks !== ks) { ks = m.ks; head.push({ t, o: 3, b: [255, 89, 2, ks & 255, 0] }); }
    if (m.sec) head.push({ t, o: 4, b: txt(6, m.sec.name) });
  });
  tracks.push(track(head));
  // 15 Kanäle je Anschluss. Reichen sie nicht, teilen sich gleiche Instrumente einen Kanal.
  const slots = [], share = song.parts.filter((p) => p.inst !== 'drums').length > 15;
  const lyric = new Map(song.parts.flatMap((p) => p.staves.map((s) => [s.id, new Map()])));
  for (const m of song.measures) for (const [sid, l] of Object.entries(m.ev)) for (const e of l) if (e.ly) lyric.get(sid)?.set(e.id, e.ly);
  for (const p of song.parts) {
    const drum = p.inst === 'drums', gm = INSTRUMENTS[p.inst].gm;
    let c = 9, port = 0;
    if (!drum) {
      let i = share ? slots.indexOf(gm) : -1;
      if (i < 0) i = slots.push(gm) - 1;
      port = Math.floor(i / 15);
      c = i % 15;
      if (c >= 9) c++;
    }
    const ev = [{ t: 0, o: 0, b: txt(3, p.name) }, { t: 0, o: 2, b: [176 | c, 7, Math.round(p.vol * 127)] }, { t: 0, o: 2, b: [176 | c, 10, Math.max(0, Math.min(127, Math.round(64 + panOf(p) * 63)))] }, { t: 0, o: 2, b: [176 | c, 91, Math.round(revOf(p, song) * 127)] }];
    if (port) ev.push({ t: 0, o: -1, b: [255, 33, 1, port] });
    if (!drum) ev.push({ t: 0, o: 1, b: [192 | c, gm] });
    let sound = gm;
    for (const x of C.notes) if (x.part === p.id) {
      const g = drum || share ? gm : voiceOf(p.inst, x.tq, gm);
      if (g !== sound) { sound = g; ev.push({ t: x.t, o: 8.5, b: [192 | c, g] }); }
      const len = x.gate ? Math.max(30, x.dur * x.gate) : x.leg ? x.dur : Math.max(20, x.dur - 8);
      ev.push({ t: x.t, o: 9, b: [144 | c, x.midi, Math.max(1, Math.min(127, Math.round(x.vel * 110 * x.amp ** (x.amp > 1 ? 0.25 : 0.5))))] });
      ev.push({ t: x.t + len, o: 8, b: [128 | c, x.midi, 0] });
    }
    const seen = new Map();
    for (const x of C.spans) if (x.part === p.id) { // Liedtext, bei Wiederholungen die nächste Strophe
      const n = seen.get(x.id) || 0, ly = lyric.get(x.sid)?.get(x.id);
      seen.set(x.id, n + 1);
      if (ly) { const t = ly[Math.min(n, ly.length - 1)]; if (t) ev.push({ t: x.t, o: 7, b: txt(5, t.endsWith('-') ? t : t + ' ') }); }
    }
    tracks.push(track(ev));
  }
  const bytes = [77, 84, 104, 100, 0, 0, 0, 6, 0, 1, tracks.length >> 8, tracks.length & 255, 1, 224, ...tracks.flat()];
  return new Blob([new Uint8Array(bytes)], { type: 'audio/midi' });
}
