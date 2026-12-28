// Klang: aufgenommene Instrumente abspielen, Wiedergabe steuern, WAV berechnen.
import { INSTRUMENTS, compile } from './model.js';
import { Choir, LEAD, phrases, willSing } from './chor.js';

const NOTES = {
  piano: 'A0 C1 Ds1 Fs1 A1 C2 Ds2 Fs2 A2 C3 Ds3 Fs3 A3 C4 Ds4 Fs4 A4 C5 Ds5 Fs5 A5 C6 Ds6 Fs6 A6 C7 Ds7 Fs7 A7 C8',
  guitar: 'E2 G2 Bb2 Db3 E3 G3 Bb3 Db4 E4 G4 Bb4 Db5 E5 G5 Bb5 Db6',
  bass: 'B0 E1 A1 D2 G2 C3 F3 Bb3 Eb4 Ab4',
  violin: 'G3 Bb3 Db4 E4 G4 Bb4 Db5 E5 G5 Bb5 Db6 E6 G6 E7',
  cello: 'C2 Eb2 Gb2 A2 C3 Eb3 Gb3 A3 C4 Eb4 Gb4 A4 C5 Eb5 A5',
  flute: 'B3 D4 F4 Ab4 B4 D5 F5 Ab5 B5 D6 F6 Ab6 C7',
  organ: 'C2 F2 Bb2 Eb3 Ab3 Db4 Gb4 B4 E5 A5 D6 G6 C7',
  trumpet: 'E3 G3 Bb3 Db4 E4 G4 Bb4 Db5 E5 G5 Bb5 D6',
  drums: 'C2 D2 Gb2 Ab2 Bb2 F2 A2 B2 C3 Db3 Eb3 Db2 Eb2',
  viola: 'C3 E3 Ab3 C4 E4 Ab4 C5 E5 Ab5 C6 E6',
  contrabass: 'C1 E1 Ab1 C2 E2 Ab2 C3 E3 Ab3',
  clarinet: 'D3 Gb3 Bb3 D4 Gb4 Bb4 D5 Gb5 Bb5 D6 Gb6',
  oboe: 'Bb3 D4 Gb4 Bb4 D5 Gb5 Bb5 D6 Gb6',
  bassoon: 'Bb1 D2 Gb2 Bb2 D3 Gb3 Bb3 D4 Gb4 Bb4',
  piccolo: 'D5 Gb5 Bb5 D6 Gb6 Bb6 D7 Gb7 Bb7',
  sax: 'Db3 F3 A3 Db4 F4 A4 Db5 F5 A5',
  horn: 'B1 Eb2 G2 B2 Eb3 G3 B3 Eb4 G4 B4 Eb5 F5',
  trombone: 'E2 Ab2 C3 E3 Ab3 C4 E4 Ab4 C5',
  tuba: 'D1 Gb1 Bb1 D2 Gb2 Bb2 D3 Gb3 Bb3 D4',
  harp: 'C1 F1 Bb1 Eb2 Ab2 Db3 Gb3 B3 E4 A4 D5 G5 C6 F6 Bb6',
  timpani: 'C2 E2 Ab2 C3 E3 Ab3 C4',
  glockenspiel: 'G5 C6 F6 Bb6 Eb7 Ab7 C8',
  xylophone: 'F4 Bb4 Eb5 Ab5 Db6 Gb6 B6 E7 A7 C8',
  choir: 'E2 Ab2 C3 E3 Ab3 C4 E4 Ab4 C5 E5 Ab5 C6',
};
const SOUND = { // gain: Grundlautstärke, rel: Ausklang in s, loop: gehaltener Ton
  piano: { gain: 1, rel: 0.28, wet: 0.16 }, guitar: { gain: 1, rel: 0.2, wet: 0.14 }, bass: { gain: 1.15, rel: 0.12, wet: 0.04 },
  violin: { gain: 0.72, rel: 0.2, loop: true, wet: 0.24, soft: 0.03 }, cello: { gain: 0.85, rel: 0.24, loop: true, wet: 0.22, soft: 0.03 },
  flute: { gain: 0.62, rel: 0.14, loop: true, wet: 0.24 }, organ: { gain: 0.5, rel: 0.12, loop: true, wet: 0.3 },
  trumpet: { gain: 0.66, rel: 0.12, loop: true, wet: 0.18 }, drums: { gain: 1, rel: 0.3, wet: 0.08 }, synth: { gain: 0.3, rel: 0.22, wet: 0.15 },
  viola: { gain: 0.76, rel: 0.22, loop: true, wet: 0.24, soft: 0.035 }, contrabass: { gain: 1, rel: 0.25, loop: true, wet: 0.18, soft: 0.03 },
  clarinet: { gain: 0.62, rel: 0.13, loop: true, wet: 0.24, soft: 0.015 }, oboe: { gain: 0.55, rel: 0.13, loop: true, wet: 0.24, soft: 0.015 },
  bassoon: { gain: 0.72, rel: 0.14, loop: true, wet: 0.22, soft: 0.015 }, piccolo: { gain: 0.42, rel: 0.13, loop: true, wet: 0.24, soft: 0.01 },
  sax: { gain: 0.62, rel: 0.14, loop: true, wet: 0.2, soft: 0.012 }, horn: { gain: 0.74, rel: 0.2, loop: true, wet: 0.32, soft: 0.02 },
  trombone: { gain: 0.72, rel: 0.15, loop: true, wet: 0.24, soft: 0.012 }, tuba: { gain: 0.95, rel: 0.18, loop: true, wet: 0.2, soft: 0.015 },
  harp: { gain: 0.95, rel: 0.7, wet: 0.28 }, timpani: { gain: 1.25, rel: 0.9, wet: 0.3 }, glockenspiel: { gain: 0.5, rel: 1.1, wet: 0.3 }, xylophone: { gain: 0.75, rel: 0.4, wet: 0.2 },
  choir: { gain: 0.72, rel: 0.3, loop: true, wet: 0.4, soft: 0.06 },
};
const bankOf = (inst) => INSTRUMENTS[inst]?.bank || inst;
const FULL_WET = 0.7; // Hallregler ganz rechts
export const panOf = (p) => p.pan ?? INSTRUMENTS[p.inst].pan;
export const revOf = (p) => p.rev ?? SOUND[bankOf(p.inst)].wet / FULL_WET;
const PC = { C: 0, Db: 1, D: 2, Ds: 3, Eb: 3, E: 4, F: 5, Fs: 6, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const toMidi = (n) => PC[n.slice(0, -1)] + 12 * (+n.slice(-1) + 1);

// ---------- Klänge laden ----------
const banks = {};
let decoder = null;
export function loadInstrument(inst) {
  if (inst === 'synth') return Promise.resolve([]);
  inst = bankOf(inst);
  return (banks[inst] ??= (async () => {
    decoder ??= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
    const list = await Promise.all(NOTES[inst].split(' ').map(async (n) => {
      const r = await fetch(`klang/${inst}_${n}.mp3`);
      if (!r.ok) throw new Error(`Klang ${inst} ${n} konnte nicht geladen werden.`);
      const data = await r.arrayBuffer();
      const buf = await new Promise((ok, no) => { const p = decoder.decodeAudioData(data, ok, no); p?.then?.(ok, no); });
      return prepare(inst, toMidi(n), buf);
    }));
    list.sort((a, b) => a.midi - b.midi);
    banks[inst].ready = list;
    return list;
  })().catch((e) => { delete banks[inst]; throw e; }));
}
export const choir = new Choir();
export const loadFor = (song) => Promise.all([...[...new Set(song.parts.map((p) => p.inst))].map(loadInstrument), willSing(song) ? choir.load().catch((e) => console.warn(e)) : null]);

function prepare(inst, midi, buf) {
  const d = buf.getChannelData(0), sr = buf.sampleRate, s = SOUND[inst];
  let peak = 0;
  for (let i = 0; i < d.length; i += 3) peak = Math.max(peak, Math.abs(d[i]));
  let on = 0;
  while (on < d.length && Math.abs(d[on]) < peak * 0.02) on++;
  on = Math.max(0, on / sr - 0.004);
  // Alle Aufnahmen auf gleiche Lautheit bringen
  let sum = 0, n = 0;
  for (let i = Math.floor((on + 0.03) * sr); i < Math.min(d.length, (on + 0.6) * sr); i += 2) { sum += d[i] * d[i]; n++; }
  const rms = Math.sqrt(sum / Math.max(1, n)) || 1;
  const gain = inst === 'drums' ? Math.min(12, 0.55 / (peak || 1)) : Math.min(14, 0.085 / rms, 0.8 / (peak || 1));
  const out = { midi, buf, on, gain };
  if (s.loop) {
    // Gehaltener Ton: Ende weich in den Anfang der Schleife überblenden
    const a = Math.floor(1.1 * sr), b = Math.floor(Math.min(buf.duration - 0.12, 2.9) * sr), x = Math.floor(0.35 * sr);
    if (b - a > x * 2) {
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const q = buf.getChannelData(c);
        for (let i = 0; i < x; i++) { const t = i / x; q[b - x + i] = q[b - x + i] * Math.cos((t * Math.PI) / 2) + q[a - x + i] * Math.sin((t * Math.PI) / 2); }
      }
      out.loop = [a / sr, b / sr];
    }
  }
  return out;
}

// ---------- Mischpult ----------
function reverbIR(ctx) {
  const len = Math.floor(ctx.sampleRate * 1.9), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0, seed = 1234 + c * 999;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const t = i / len, k = 0.55 - 0.45 * t;
      lp += k * ((seed / 2147483648 - 1) - lp);
      d[i] = lp * (1 - t) ** 3.2 * (i < 400 ? i / 400 : 1);
    }
  }
  return ir;
}
export function mixer(ctx) {
  const out = ctx.createGain(), comp = ctx.createDynamicsCompressor(), rev = ctx.createConvolver(), chans = {};
  comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18; comp.knee.value = 12;
  rev.buffer = reverbIR(ctx);
  out.gain.value = 0.95;
  rev.connect(out); out.connect(comp); comp.connect(ctx.destination);
  return {
    ctx, out,
    set(song, now = false) {
      const solo = song.parts.some((p) => p.solo);
      for (const p of song.parts) {
        let c = chans[p.id];
        if (!c || c.inst !== p.inst) {
          c = chans[p.id] = { inst: p.inst, g: ctx.createGain(), send: ctx.createGain() };
          let end = c.g;
          if (ctx.createStereoPanner) { end = c.pan = ctx.createStereoPanner(); c.g.connect(end); }
          end.connect(out); end.connect(c.send); c.send.connect(rev);
          now = true;
        }
        const v = p.mute || (solo && !p.solo) ? 0 : p.vol * p.vol * 1.5;
        const to = (q, x) => { if (now) { q.cancelScheduledValues?.(0); q.value = x; } else q.setTargetAtTime(x, ctx.currentTime, 0.02); };
        to(c.g.gain, v);
        if (c.pan) to(c.pan.pan, panOf(p));
        to(c.send.gain, revOf(p) * FULL_WET);
      }
      out.gain.value = 0.95 * Math.min(1, Math.sqrt(8 / song.parts.length)); // großes Orchester: Platz nach oben lassen
    },
    chan: (id) => chans[id]?.g || out,
  };
}

// Einen Ton erzeugen. dur = Infinity: klingt, bis stop() gerufen wird.
// amp: Lautstärke aus der Dynamik (1 = mf) · env: [[Sekunden, amp], …], wenn sie sich im Ton ändert
export function voice(ctx, dest, inst, midi, when, dur, vel = 0.8, amp = 1, env = null) {
  inst = bankOf(inst);
  const S = SOUND[inst], g = ctx.createGain(), level = S.gain * (0.25 + 0.75 * vel * vel) * (inst === 'drums' ? 0.9 : 1) * amp, src = [];
  let len = Infinity;
  if (inst === 'synth') {
    const f = 440 * 2 ** ((midi - 69) / 12), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(Math.min(12000, f * 9 + 600), when);
    lp.frequency.exponentialRampToValueAtTime(Math.min(8000, f * 3 + 300), when + 0.45);
    for (const [type, mul, det, amp] of [['sawtooth', 1, -7, 0.4], ['sawtooth', 1, 7, 0.4], ['square', 0.5, 0, 0.22]]) {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.type = type; o.frequency.value = f * mul; o.detune.value = det; a.gain.value = amp;
      o.connect(a); a.connect(lp); o.start(when);
      src.push(o);
    }
    lp.connect(g);
  } else {
    const bank = banks[inst]?.ready;
    if (!bank?.length) return null;
    const s = bank.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    if (inst === 'drums' && s.midi !== midi) return null;
    const b = ctx.createBufferSource(), trim = ctx.createGain();
    b.buffer = s.buf;
    b.playbackRate.value = 2 ** ((midi - s.midi) / 12);
    trim.gain.value = s.gain;
    if (s.loop) { b.loop = true; [b.loopStart, b.loopEnd] = s.loop; } else len = (s.buf.duration - s.on) / b.playbackRate.value;
    b.connect(trim); trim.connect(g); b.start(when, s.on);
    src.push(b);
  }
  const at = inst === 'synth' ? 0.012 : S.soft || 0.002;
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(level, when + at);
  let tail = g;
  if (amp < 0.7 && !env && inst !== 'synth') { // leise gespielt klingt auch weicher
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.3; lp.frequency.value = 2200 + amp * 11000;
    tail.connect(lp); tail = lp;
  }
  if (env) {
    const e = ctx.createGain();
    e.gain.setValueAtTime(1, when);
    for (const [s, a] of env) e.gain.linearRampToValueAtTime(a / amp, when + Math.max(0.01, s));
    tail.connect(e); tail = e;
  }
  tail.connect(dest);
  const v = {
    end: when + len,
    stop(t, rel = S.rel) {
      t = Math.max(t, when + at);
      try {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(level, t);
        g.gain.setTargetAtTime(0, t, rel / 3.5);
        src.forEach((o) => o.stop(t + rel * 2));
        v.end = t + rel * 2;
      } catch { /* schon beendet */ }
    },
    kill() { try { g.gain.cancelScheduledValues(0); g.gain.value = 0; src.forEach((o) => o.stop()); } catch { /* schon beendet */ } },
  };
  src[0].onended = () => { g.disconnect(); if (tail !== g) tail.disconnect(); };
  if (inst === 'drums') { if (len < Infinity) src[0].stop(when + len + 0.05); } else if (dur < Infinity) v.stop(when + Math.max(0.05, dur));
  return v;
}
// Eine Note aus compile() zum Klingen bringen: Staccato kurz, unter Bögen gebunden
function sound(ctx, mix, C, inst, n, when) {
  const len = n.e - n.s, dur = n.gate ? Math.max(0.07, len * n.gate) : n.leg ? len + 0.04 : len * 0.97;
  return voice(ctx, mix.chan(n.part), inst, n.midi, when, dur, n.vel, n.amp, n.env?.map(([t, a]) => [C.toSec(n.t + t) - n.s, a]));
}
// Eine gesungene Phrase abspielen. when: Zeitpunkt des ersten Tons, auch schon vorbei (dann mitten hinein)
const SING_GAIN = 1.2;
function chant(ctx, dest, x, when, stop = Infinity) {
  if (!x.buf || x.ctx !== ctx) { x.buf = ctx.createBuffer(2, x.data[0].length, 22050); x.data.forEach((d, i) => x.buf.getChannelData(i).set(d)); x.ctx = ctx; }
  const b = ctx.createBufferSource(), g = ctx.createGain(), start = when + x.from, now = Math.max(ctx.currentTime, 0), late = Math.max(0, now - start);
  if (late >= x.buf.duration || stop <= now) return null;
  b.buffer = x.buf; b.connect(g); g.connect(dest);
  g.gain.setValueAtTime(late ? 0 : SING_GAIN, start + late);
  if (late) g.gain.linearRampToValueAtTime(SING_GAIN, start + late + 0.04);
  b.start(start + late, late);
  b.onended = () => g.disconnect();
  const v = {
    end: Math.min(stop + 0.1, start + x.buf.duration),
    fade(t) { try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(SING_GAIN, t); g.gain.linearRampToValueAtTime(0, t + 0.08); b.stop(t + 0.1); } catch { /* schon beendet */ } },
    kill() { try { b.stop(); } catch { /* schon beendet */ } },
  };
  if (stop < start + x.buf.duration) v.fade(stop);
  return v;
}
function click(ctx, dest, when, strong) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = strong ? 1760 : 1175;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(strong ? 0.5 : 0.3, when + 0.002); g.gain.exponentialRampToValueAtTime(0.001, when + 0.06);
  o.connect(g); g.connect(dest); o.start(when); o.stop(when + 0.08);
  return { end: when + 0.08, kill() { try { o.stop(); } catch { /* egal */ } } };
}

// ---------- Wiedergabe ----------
export class Player {
  constructor() { this.playing = false; this.tick = 0; this.metro = false; this.loop = null; this.onend = () => {}; this.live = new Set(); this.sung = []; this.singing = []; choir.onready = () => this.joinIn(); }

  // Muss aus einer Berührung heraus gerufen werden, sonst sperren Browser den Ton.
  async wake() {
    if (!this.ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* nur iOS */ }
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      this.mix = mixer(this.ctx);
    }
    if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume(), new Promise((r) => { setTimeout(r, 800); })]);
    return this.ctx;
  }
  setSong(song) {
    const pos = this.playing ? this.position() : this.tick;
    this.song = song;
    this.C = compile(song);
    this.findPhrases();
    this.tick = Math.min(pos, this.C.total);
    this.mix?.set(song);
    if (this.hold != null) this.hold = this.tick;
    else if (this.playing) { this.anchor(this.tick, true); this.resing(); }
  }
  // ---- Chor mit Liedtext ----
  findPhrases() {
    if (choir.state !== 'an' && willSing(this.song)) choir.load().then(() => this.findPhrases()).catch(() => {});
    this.sung = choir.state === 'an' ? phrases(this.song, this.C) : []; clearTimeout(this.early); if (this.sung.length && !this.playing) this.early = setTimeout(() => this.ahead(this.C.toSec(this.tick), 25), 700);
  }
  // Phrasen berechnen lassen, die in den nächsten Sekunden gebraucht werden
  ahead(sec, span) { return choir.need(this.sung.filter((p) => p.e > sec && p.s < sec + span)); }
  sing(p, base, stop) {
    if (this.singing.some((q) => q.key === p.key && q.part === p.part && Math.abs(q.when - base - p.s) < 0.02)) return;
    const q = { key: p.key, part: p.part, when: base + p.s, base, stop, p, v: null };
    this.singing.push(q);
    this.joinIn();
  }
  // Fertig berechnete Phrasen starten. Wird eine erst während des Singens fertig, steigt sie mitten hinein ein.
  joinIn() {
    if (!this.playing || this.hold != null) return;
    const now = this.ctx.currentTime;
    this.singing = this.singing.filter((q) => now < q.base + q.p.e + 1);
    const late = [];
    for (const q of this.singing) {
      const x = q.v ? null : choir.get(q.p);
      if (!x) { if (!q.v && x === undefined) late.push(q.p); continue; }
      q.v = chant(this.ctx, this.mix.chan(q.part), x, q.when, q.stop) || { end: 0, fade() {}, kill() {} };
      this.live.add(q.v);
    }
    if (late.length) choir.need(late);
  }
  // Nach einer Änderung während der Wiedergabe: Phrasen beenden, die es so nicht mehr gibt, und die neuen übernehmen
  resing() {
    const { base } = this.segs[0], now = this.ctx.currentTime, keep = [];
    for (const q of this.singing) {
      if (this.sung.some((p) => p.key === q.key && p.part === q.part && Math.abs(base + p.s - q.when) < 0.05)) { q.base = q.when - q.p.s; keep.push(q); } else q.v?.fade(now);
    }
    this.singing = keep;
    this.enter(now - base, base);
  }
  // Alle Phrasen, die an dieser Stelle schon klingen
  enter(sec, base) { const r = this.range(), end = r ? this.C.toSec(r.b) : Infinity; for (const p of this.sung) if (p.s < sec + LEAD && p.e > sec + 0.05 && p.s < end) this.sing(p, base, base + end); }
  mixNow(song) { this.mix?.set(song); }
  range() { const l = this.loop; return l && l.b <= this.C.total && l.a < l.b ? l : l ? { a: 0, b: this.C.total } : null; }

  // base: Zeitpunkt der Audiouhr, an dem Sekunde 0 des Liedes läge
  anchor(tick, keep) {
    const now = this.ctx.currentTime + (keep ? 0 : this.sung.length ? 0.3 : 0.08), done = keep ? Math.max(this.until ?? 0, now) : now;
    this.segs = [{ from: -Infinity, base: now - this.C.toSec(tick) }];
    this.until = done;
    this.cursor = keep ? this.C.toSec(tick) + (done - now) : this.C.toSec(tick);
  }
  async play(tick = this.tick) {
    const mark = this.starting = {}; // Pause oder ein neuer Start bricht das Warten ab
    await this.wake();
    if (this.starting !== mark) return;
    const r = this.range();
    if (r && (tick < r.a || tick >= r.b)) tick = r.a;
    if (tick >= this.C.total - 1) tick = r ? r.a : 0;
    this.stopVoices();
    this.mix.set(this.song, true);
    if (choir.state === 'an' && !this.sung.length) this.findPhrases();
    clearTimeout(this.early);
    if (this.sung.length) { // auf den Anfang kurz warten, der Rest wird unterwegs fertig
      clearInterval(this.timer);
      this.hold = this.tick = tick;
      await Promise.race([this.ahead(this.C.toSec(tick), 2.5), new Promise((ok) => { setTimeout(ok, 4000); })]);
      if (this.starting !== mark) return;
      this.hold = null;
    }
    this.starting = null;
    this.playing = true;
    this.finish = null;
    this.anchor(tick);
    if (this.sung.length) this.enter(this.C.toSec(tick), this.segs[0].base);
    this.pump();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.pump(), 40);
  }
  position() {
    if (!this.playing || this.hold != null) return this.hold ?? this.tick;
    const t = this.ctx.currentTime;
    let s = this.segs[0];
    for (const x of this.segs) if (x.from <= t) s = x;
    return Math.max(0, Math.min(this.C.total, this.C.toTick(Math.max(0, t - s.base))));
  }
  pump() {
    const { ctx, C } = this, now = ctx.currentTime, ahead = document.hidden ? 1.6 : 0.22, r = this.range(), endSec = C.toSec(r ? r.b : C.total);
    if (this.finish) { if (now >= this.finish) { this.pause(); this.tick = 0; this.onend(); } return; }
    let base = this.segs[this.segs.length - 1].base;
    for (let guard = 0; guard < 50 && base + this.cursor < now + ahead; guard++) {
      const to = Math.min(endSec, now + ahead - base);
      this.schedule(this.cursor, to, base);
      this.cursor = to;
      this.until = base + to;
      if (to < endSec) break;
      if (!r) { this.finish = base + endSec + 0.25; break; }
      const a = C.toSec(r.a); // Schleife: nahtlos an den Anfang
      base = base + endSec - a;
      this.segs.push({ from: base + a, base });
      if (this.segs.length > 6) this.segs.splice(1, 1);
      this.cursor = a;
      this.enter(a, base);
    }
    if (this.sung.length && !(this.beatNo = ((this.beatNo || 0) + 1) % 12)) { const s = now - base; this.ahead(s, 20); if (r && s > endSec - 8) this.ahead(C.toSec(r.a), 8); }
    for (const v of this.live) if (v.end < now) this.live.delete(v);
  }
  schedule(a, b, base) {
    const { C, ctx, mix, song } = this, inst = {};
    for (const p of song.parts) inst[p.id] = p.inst;
    let i = 0, z = C.notes.length;
    while (i < z) { const m = (i + z) >> 1; if (C.notes[m].s < a - 1e-6) i = m + 1; else z = m; }
    for (; i < C.notes.length && C.notes[i].s < b - 1e-6; i++) {
      const n = C.notes[i];
      if (n.sung) continue;
      const v = sound(ctx, mix, C, inst[n.part], n, Math.max(ctx.currentTime, base + n.s));
      if (v) this.live.add(v);
    }
    const stop = this.range() ? base + C.toSec(this.range().b) : Infinity;
    for (const p of this.sung) if (p.s - LEAD >= a - 1e-6 && p.s - LEAD < b - 1e-6 && base + p.s < stop) this.sing(p, base, stop);
    if (this.metro) for (const x of C.beats) { const s = C.toSec(x.t); if (s >= a - 1e-6 && s < b - 1e-6) this.live.add(click(ctx, mix.out, base + s, x.strong)); }
  }
  stopVoices() { for (const v of this.live) v.kill(); this.live.clear(); this.singing = []; }
  pause() {
    if (this.playing) this.tick = this.position();
    this.starting = this.hold = null;
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    this.stopVoices();
  }
  stop() { this.pause(); this.tick = 0; }
  seek(tick) { this.tick = Math.max(0, Math.min(this.C.total, tick)); if (this.playing) this.play(this.tick); }

  // Einzelnen Ton anspielen (Klaviatur, Noteneingabe)
  async note(part, midi, dur = 0.5) {
    await this.wake();
    this.mix.set(this.song);
    await loadInstrument(part.inst);
    return voice(this.ctx, this.mix.chan(part.id), part.inst, midi, this.ctx.currentTime, dur, 0.85);
  }
}

// ---------- WAV ----------
export async function songWav(song, progress = () => {}) {
  await loadFor(song);
  const C = compile(song), choral = choir.state === 'an' ? phrases(song, C) : [], pre = choral.length ? LEAD : 0.05, rate = 44100, length = Math.ceil((C.seconds + 2.2) * rate);
  const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, length, rate), mix = mixer(ctx);
  mix.set(song, true);
  const inst = Object.fromEntries(song.parts.map((p) => [p.id, p.inst]));
  for (const n of C.notes) if (!n.sung) sound(ctx, mix, C, inst[n.part], n, n.s + pre);
  for (const [i, p] of choral.entries()) { const [x] = await choir.need(choral.slice(i, i + 4)); if (x) chant(ctx, mix.chan(p.part), { ...x, buf: null }, p.s + pre); progress((i / choral.length) * 0.5); }
  const tick = setInterval(() => progress(Math.min(0.99, choral.length ? 0.5 + ctx.currentTime / (length / rate) / 2 : ctx.currentTime / (length / rate))), 200);
  const buf = await new Promise((ok, no) => { ctx.oncomplete = (e) => ok(e.renderedBuffer); ctx.startRendering()?.catch?.(no); });
  clearInterval(tick);
  return encodeWav(buf);
}
function encodeWav(buf) {
  const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length, out = new ArrayBuffer(44 + n * 4), v = new DataView(out);
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const k = peak > 0.97 ? 0.97 / peak : 1, str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  const s = new Int16Array(out, 44);
  for (let i = 0; i < n; i++) { s[i * 2] = L[i] * k * 32767; s[i * 2 + 1] = R[i] * k * 32767; }
  return new Blob([out], { type: 'audio/wav' });
}
