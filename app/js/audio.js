// Klang: aufgenommene Instrumente abspielen, Wiedergabe steuern, WAV berechnen.
import { INSTRUMENTS, capacity, choirOf, compile, tempoMap } from './model.js';
import { Choir, LEAD, isChoir, phrases, willSing } from './chor.js';
import { RATE } from './singen.js';
import { SOUND, bankOf, levelOf, loadBank, prepare, tone } from './klang.js';
import { ROOM, ROOMS, impulse } from './raum.js';


const FULL_WET = 0.7; // Hallregler ganz rechts
export const panOf = (p) => p.pan ?? INSTRUMENTS[p.inst].pan;
// Klare Stimmen stehen vorn, fast ohne Hall
const near = (p, song) => song && isChoir(p) && choirOf(song).k === 'klar';
export const revOf = (p, song) => p.rev ?? (near(p, song) ? 0.08 : SOUND[bankOf(p)].wet / FULL_WET);
export const depOf = (p, song) => p.dep ?? (near(p, song) ? 0.12 : SOUND[bankOf(p)].dep);

// ---------- Klänge laden ----------
export const choir = new Choir();
const lenOf = (n) => Math.max(0.05, n.e - n.s);
// Alles laden und entpacken, was das Lied zum Klingen braucht
export async function loadFor(song, C = compile(song)) {
  const by = new Map(song.parts.map((p) => [p.id, { bank: bankOf(p), notes: [] }]));
  for (const n of C.notes) by.get(n.part)?.notes.push({ ...n, len: lenOf(n) });
  await Promise.all([prepare([...by.values()]), willSing(song) ? choir.load(song).catch((e) => console.warn(e)) : null]);
}
export const loadInstrument = (inst) => loadBank(bankOf({ inst }));

// ---------- Lautstärke im Voraus ----------
// Wie laut wird das Lied an seiner lautesten Stelle? Daraus ergibt sich, wie weit der Ausgang zurückgenommen wird.
// So bleibt ein Tutti im Fortissimo sauber und der Unterschied zu den leisen Stellen erhalten.
const BIN = 0.1, loudness = new WeakMap();
function power(song, C) {
  let by = loudness.get(C);
  if (by) return by;
  loudness.set(C, (by = new Map()));
  const size = Math.ceil(C.seconds / BIN) + 2, S = new Map(song.parts.map((p) => [p.id, SOUND[bankOf(p)]]));
  for (const n of C.notes) {
    const s = S.get(n.part);
    if (!s) continue;
    if (!by.has(n.part)) by.set(n.part, new Float32Array(size));
    const e = by.get(n.part), a = levelOf(s, n) ** 2, top = n.env ? Math.max(1, ...n.env.map(([, v]) => v / n.amp)) ** 2 : 1, i0 = Math.floor(n.s / BIN), i1 = Math.min(size - 1, i0 + Math.max(1, Math.min(300, Math.ceil((n.e - n.s) / BIN))));
    for (let i = i0; i < i1; i++) e[i] += a * top * (s.kind === 'pluck' ? 0.87 ** (i - i0) : 1);
  }
  return by;
}
// Stummgeschaltete Stimmen zählen nicht mit und werden gar nicht erst berechnet
export const silent = (song) => { const solo = song.parts.some((p) => p.solo); return new Set(song.parts.filter((p) => p.mute || (solo && !p.solo) || !p.vol).map((p) => p.id)); };
export function headroom(song, C) {
  if (!C) return 1;
  const by = power(song, C), all = new Float32Array(Math.ceil(C.seconds / BIN) + 2);
  for (const p of song.parts) { if (p.mute) continue; const e = by.get(p.id), v = (p.vol * p.vol * 1.5) ** 2; if (e) for (let i = 0; i < e.length; i++) all[i] += e[i] * v; }
  let max = 0;
  for (let i = 0; i + 3 < all.length; i++) max = Math.max(max, (all[i] + all[i + 1] + all[i + 2] + all[i + 3]) / 4);
  const over = 10 * Math.log10(max + 1e-9) - ROOMY;
  return over > 0 ? 10 ** (-Math.min(15, over * 0.9) / 20) : 1;
}
const ROOMY = 11; // bis hierhin (in dB, gemessen an vielen Liedern) reicht der Platz ohne Zurücknehmen

// Letzte Sicherung: rundet Spitzen ab, statt sie abzuschneiden. Unterhalb von 0,8 ändert sich nichts.
const soft = (() => { const n = 4097, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 8 - 4, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18)); } return c; })();

// ---------- Mischpult ----------
// Weg eines Instruments: Klangregler → Entfernung → Lautstärke → links/rechts → Ausgang, dazu zwei Wege in den Raum
export function mixer(ctx, live = false) {
  const out = ctx.createGain(), limit = ctx.createDynamicsCompressor(), late = ctx.createGain(), early = ctx.createGain(), chans = {}, meter = live && ctx.createAnalyser ? ctx.createAnalyser() : null;
  limit.threshold.value = -4; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.2; limit.knee.value = 5;
  const quarter = ctx.createGain(), clip = ctx.createWaveShaper();
  quarter.gain.value = 0.25; clip.curve = soft;
  out.connect(limit); limit.connect(quarter); quarter.connect(clip); clip.connect(ctx.destination);
  if (meter) { meter.fftSize = 1024; clip.connect(meter); }
  let room = null, wet = null;
  const enter = (id) => {
    if (room === id) return;
    room = id;
    const old = wet, now = ctx.currentTime, g = ctx.createGain(), parts = [[late, 'late'], [early, 'early']].map(([from, kind]) => { const c = ctx.createConvolver(); c.normalize = false; c.buffer = impulse(ctx, id, kind); from.connect(c); c.connect(g); return [from, c]; });
    g.connect(out); wet = { g, parts };
    if (old) { g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + 0.3); old.g.gain.setValueAtTime(1, now); old.g.gain.linearRampToValueAtTime(0, now + 0.3); for (const [from, c] of old.parts) from.disconnect(c); setTimeout(() => old.g.disconnect(), 8000); }
  };
  const read = new Float32Array(1024), level = (an) => { an.getFloatTimeDomainData(read); let e = 0, n = an.fftSize; for (let i = 0; i < n; i++) e = Math.max(e, Math.abs(read[i])); return e; };
  return {
    end: clip,
    ctx, out,
    set(song, now = false, C = null) {
      const solo = song.parts.some((p) => p.solo), hall = song.wet ?? 0.5;
      enter(ROOMS[song.room] ? song.room : ROOM);
      const to = (q, x, hard) => { if (hard) { q.cancelScheduledValues?.(0); q.value = x; } else q.setTargetAtTime(x, ctx.currentTime, 0.02); };
      for (const p of song.parts) {
        let c = chans[p.id], hard = now;
        if (!c) {
          c = chans[p.id] = { in: ctx.createGain(), lo: ctx.createBiquadFilter(), hi: ctx.createBiquadFilter(), air: ctx.createBiquadFilter(), g: ctx.createGain(), dry: ctx.createGain(), late: ctx.createGain(), early: ctx.createGain() };
          c.lo.type = 'lowshelf'; c.lo.frequency.value = 220; c.hi.type = 'highshelf'; c.hi.frequency.value = 3200; c.air.type = 'highshelf'; c.air.frequency.value = 4500;
          c.in.connect(c.lo); c.lo.connect(c.hi); c.hi.connect(c.air); c.air.connect(c.g);
          let end = c.g;
          if (ctx.createStereoPanner) { end = c.pan = ctx.createStereoPanner(); c.g.connect(end); }
          end.connect(c.dry); c.dry.connect(out); end.connect(c.late); c.late.connect(late); end.connect(c.early); c.early.connect(early);
          if (live && ctx.createAnalyser) { c.meter = ctx.createAnalyser(); c.meter.fftSize = 1024; end.connect(c.meter); }
          hard = true;
        }
        const v = p.mute || (solo && !p.solo) ? 0 : p.vol * p.vol * 1.5, dep = depOf(p, song), wet = revOf(p, song);
        to(c.g.gain, v, hard);
        if (c.pan) to(c.pan.pan, panOf(p) * (1 - 0.15 * dep), hard);
        to(c.lo.gain, (p.lo || 0) * 12, hard); to(c.hi.gain, (p.hi || 0) * 12, hard);
        // Weiter hinten: leiser und matter direkt, dafür mehr Raum
        to(c.air.gain, -4.5 * dep, hard); to(c.dry.gain, 1 - 0.38 * dep, hard);
        to(c.late.gain, wet * FULL_WET * (0.75 + 0.6 * dep) * hall * 2, hard); to(c.early.gain, (0.25 + 0.55 * dep) * Math.min(1, wet * 3) * Math.min(1, hall * 2), hard);
      }
      for (const id of Object.keys(chans)) if (!song.parts.some((p) => p.id === id)) { for (const x of Object.values(chans[id])) x.disconnect(); delete chans[id]; }
      to(out.gain, 0.92 * Math.min(1, Math.sqrt(9 / Math.max(9, song.parts.length + 3))) * (song.vol ?? 1) * headroom(song, C), now);
    },
    chan: (id) => chans[id]?.in || out,
    // Pegel für die Anzeige, 0 … 1
    level: (id) => (id === undefined ? (meter ? level(meter) : 0) : chans[id]?.meter ? level(chans[id].meter) : 0),
  };
}

// Eine Note aus compile() zum Klingen bringen: Staccato kurz, unter Bögen gebunden
// late: so viele Sekunden kommt er zu spät, dann ist er entsprechend kürzer
function sound(ctx, mix, C, bank, n, when, lean, late = 0) {
  const len = n.e - n.s - late, dur = n.gate ? Math.max(0.07, len * n.gate) : n.leg ? len + 0.05 : n.ten ? len : Math.max(0.05, len * 0.97 - (n.breath || 0));
  return tone(ctx, mix.chan(n.part), bank, n.env ? { ...n, env: n.env.map(([t, a]) => [C.toSec(n.t + t) - n.s - late, a]) } : n, when, dur, lean);
}
// Eine gesungene Phrase abspielen. when: Zeitpunkt des ersten Tons, auch schon vorbei (dann mitten hinein)
const SING_GAIN = 0.8;
function chant(ctx, dest, x, when, stop = Infinity) {
  if (!x.buf || x.ctx !== ctx) { x.buf = ctx.createBuffer(2, x.data[0].length, RATE); x.data.forEach((d, i) => x.buf.getChannelData(i).set(d)); x.ctx = ctx; }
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
export function click(ctx, dest, when, strong) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = strong ? 1760 : 1175;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(strong ? 0.5 : 0.3, when + 0.002); g.gain.exponentialRampToValueAtTime(0.001, when + 0.06);
  o.connect(g); g.connect(dest); o.start(when); o.stop(when + 0.08);
  return { end: when + 0.08, kill() { try { o.stop(); } catch { /* egal */ } } };
}

// ---------- Stimmen zählen ----------
// Jeder klingende Ton kostet Rechenzeit. Werden es zu viele, kommt das Gerät nicht mehr nach und der Ton reißt ab.
// Darum gibt es eine Obergrenze: Ist sie erreicht, hören die leisesten Töne etwas früher auf.
const MOST = 110, LEAST = 28;
// Wie schnell ist das Gerät? Rechnet kurz 48 Töne wie im Lied und schließt daraus, wie viele es gleichzeitig schafft.
export async function measure(rate = 44100) {
  let best = Infinity;
  for (let k = 0; k < 2; k++) {
    const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, rate / 2, rate), b = ctx.createBuffer(2, rate, rate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.sin(i * 0.05) * 0.01; }
    for (let i = 0; i < 48; i++) { const q = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(); q.buffer = b; q.playbackRate.value = 1 + i * 0.004; f.type = 'highshelf'; f.gain.value = -5; q.connect(g); g.connect(f); f.connect(ctx.destination); q.start(0); }
    const t = performance.now();
    await new Promise((ok, no) => { ctx.oncomplete = ok; ctx.startRendering()?.catch?.(no); });
    best = Math.min(best, performance.now() - t);
  }
  return Math.max(LEAST, Math.min(MOST, Math.round(5500 / Math.max(1, best)))); // so bleibt gut die Hälfte der Rechenzeit frei
}
export class Voices {
  constructor() { this.max = MOST; this.all = []; }
  get used() { let n = 0; for (const v of this.all) n += v.cost; return n; }
  tidy(t) { this.all = this.all.filter((v) => v.end > t); }
  get lean() { return this.used > this.max * 0.55; }
  add(v, part, midi, t) {
    if (!v?.drop) return;
    v.part = part; v.midi = midi;
    // Dieselbe Saite, Taste oder Trommel noch einmal angeschlagen: Der alte Ton macht dem neuen Platz
    if (v.kind === 'pluck') { const same = this.all.filter((x) => !x.gone && x.part === part && x.midi === midi && x.start < v.start - 0.02); for (const x of same.slice(0, Math.max(0, same.length - 1))) x.drop(Math.max(t, v.start), 0.07); }
    this.all.push(v);
    let n = this.all.reduce((a, x) => a + (x.gone ? 0 : x.cost), 0);
    if (n <= this.max) return;
    const at = Math.max(t, v.start), old = this.all.filter((x) => !x.gone && x.start < at - 0.06).sort((a, b) => a.now(at) - b.now(at));
    for (const x of old) { if (n <= this.max) break; x.drop(at); n -= x.cost; }
  }
  // Auf schwachen Geräten: Spielen viele Instrumente gleichzeitig denselben Ton, genügen einige davon
  spare(midi, start) { return this.max < MOST && this.all.reduce((a, x) => a + (x.gone ? 0 : x.cost), 0) >= this.max && this.all.filter((x) => !x.gone && Math.abs(x.start - start) < 0.03 && (x.midi - midi) % 12 === 0).length > 1; }
  // Das Gerät kommt nicht nach: weniger Töne gleichzeitig
  strain() { this.max = Math.max(LEAST, Math.round(Math.min(this.max, this.used || this.max) * 0.7)); }
}

// ---------- Wiedergabe ----------
export class Player {
  constructor() { this.playing = false; this.tick = 0; this.metro = false; this.loop = null; this.plan = 0.5; this.countIn = false; this.begin = 0; this.waiting = false; this.view = (s) => s; this.onend = () => {}; this.live = new Set(); this.voices = new Voices(); this.sung = []; this.singing = []; choir.onready = () => this.joinIn(); }

  // Muss aus einer Berührung heraus gerufen werden, sonst sperren Browser den Ton.
  async wake() {
    if (!this.ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* nur iOS */ }
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 0.03 }); // etwas Vorrat, damit dichte Stellen nicht abreißen
      this.mix = mixer(this.ctx, true);
      measure(this.ctx.sampleRate).then((n) => { this.voices.max = Math.min(this.voices.max, n); }).catch(() => {});
      // Anruf, Wecker oder ein anderes Programm hat den Ton angehalten: weiterspielen, sobald es geht
      this.ctx.onstatechange = () => { if (this.playing && this.ctx.state !== 'running') this.ctx.resume()?.catch?.(() => {}); };
    }
    if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume(), new Promise((r) => { setTimeout(r, 800); })]);
    return this.ctx;
  }
  setSong(song) {
    const pos = this.playing ? this.position() : this.tick;
    this.song = song = this.view(song); // der Übemodus spielt das Lied langsamer und anders gemischt
    this.C = compile(song); this.off = silent(song);
    this.findPhrases();
    this.tick = Math.min(pos, this.C.total);
    this.mix?.set(song, false, this.C);
    if (this.hold != null) this.hold = this.tick;
    else if (this.playing) { this.anchor(this.tick, true); this.resing(); }
  }
  // ---- Chor ----
  findPhrases() {
    const on = willSing(this.song), ok = on && choir.ready(this.song);
    if (on && !ok) choir.load(this.song).then(() => this.findPhrases()).catch(() => {});
    this.sung = ok ? phrases(this.song, this.C) : []; clearTimeout(this.early); if (this.sung.length && !this.playing) this.early = setTimeout(() => this.ahead(this.C.toSec(this.tick), 25), 700);
  }
  // Phrasen berechnen lassen, die in den nächsten Sekunden gebraucht werden
  ahead(sec, span) { const off = silent(this.song); return choir.need(this.sung.filter((p) => p.e > sec && p.s < sec + span && !off.has(p.part))); }
  sing(p, base, stop) {
    if (silent(this.song).has(p.part)) return;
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
      if (this.waiting && q.when < this.begin - 0.01) continue; // mitten in der Phrase eingestiegen: erst nach dem Einzählen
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
  mixNow(song) {
    const was = this.off || new Set(); // das Lied selbst ist hier schon geändert
    this.song = this.view(song); this.off = silent(this.song); this.mix?.set(this.song, false, this.C);
    // Wieder eingeschaltete Chorstimmen steigen mitten in der Phrase ein
    if (this.playing && this.hold == null && this.sung.length && [...was].some((id) => !this.off.has(id))) { const { base } = this.segs[this.segs.length - 1]; this.enter(this.ctx.currentTime - base, base); }
  }
  range() { const l = this.loop; return l && l.b <= this.C.total && l.a < l.b ? l : l ? { a: 0, b: this.C.total } : null; }

  // base: Zeitpunkt der Audiouhr, an dem Sekunde 0 des Liedes läge
  anchor(tick, keep, wait = 0) {
    const now = this.ctx.currentTime + wait + (keep ? 0 : this.sung.length ? 0.3 : 0.08), done = keep ? Math.max(this.until ?? 0, now) : now;
    this.begin = wait ? now : 0; this.waiting = !!wait; this.entry = tick;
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
    this.mix.set(this.song, true, this.C);
    if (!this.sung.length && willSing(this.song)) { await choir.load(this.song).catch((e) => console.warn(e)); if (this.starting !== mark) return; this.findPhrases(); }
    clearTimeout(this.early);
    if (this.sung.length) { // auf den Anfang kurz warten, der Rest wird unterwegs fertig
      clearInterval(this.timer);
      this.hold = this.tick = tick;
      await Promise.race([this.ahead(this.C.toSec(tick), 2.5), new Promise((ok) => { setTimeout(ok, 4000); })]);
      if (this.starting !== mark) return;
      this.hold = null;
    }
    this.starting = null;
    this.clock = null; this.pumped = 0;
    this.playing = true;
    this.finish = null;
    const pre = this.countIn ? this.lead(tick) : null;
    this.anchor(tick, false, pre ? pre.n * pre.beat : 0);
    if (pre) for (let i = 0; i < pre.n; i++) this.live.add(click(this.ctx, this.mix.out, this.begin - (pre.n - i) * pre.beat, i % pre.bar === 0));
    if (this.sung.length) this.enter(this.C.toSec(tick), this.segs[0].base);
    this.pump();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.pump(), 40);
  }
  // Vorzählen: ein Takt, bei ganz kurzen Takten zwei
  lead(tick) {
    const mi = this.C.order[this.C.stepAt(tick)], m = this.song.measures[mi], bar = m.ts[0];
    return { bar, n: bar < 3 ? bar * 2 : bar, beat: (capacity(m) / bar / 480) * (60 / tempoMap(this.song)[mi][0]) };
  }
  position() {
    if (!this.playing || this.hold != null) return this.hold ?? this.tick;
    const t = this.ctx.currentTime;
    if (t < this.begin) return this.entry;
    let s = this.segs[0];
    for (const x of this.segs) if (x.from <= t) s = x;
    return Math.max(0, Math.min(this.C.total, this.C.toTick(Math.max(0, t - s.base))));
  }
  pump() {
    const { ctx, C } = this, now = ctx.currentTime, ahead = document.hidden ? 1.6 : this.plan, r = this.range(), endSec = C.toSec(r ? r.b : C.total);
    if (this.waiting && now >= this.begin - 0.03) { this.waiting = false; this.joinIn(); }
    if (this.finish) { if (now >= this.finish) { this.pause(); this.tick = 0; this.onend(); } return; }
    // War die App mit dem Zeichnen der Noten beschäftigt, wird ab jetzt weiter vorausgeplant
    const beat = performance.now(), gap = (beat - (this.pumped || beat)) / 1000;
    this.pumped = beat;
    if (!document.hidden && gap > this.plan * 0.4 && gap < 3) this.plan = Math.min(1.4, this.plan * 1.5);
    this.watch(now);
    this.voices.tidy(now);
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
  // Bleibt die Audiouhr hinter der echten Zeit zurück, ist das Gerät überlastet
  watch(now) {
    const t = performance.now() / 1000, c = this.clock;
    if (!c || document.hidden || this.ctx.state !== 'running' || t - c.t > 2) { this.clock = { t, now }; return; }
    if (t - c.t < 0.5) return;
    if (t - c.t - (now - c.now) > 0.045) this.voices.strain();
    this.clock = { t, now };
  }
  schedule(a, b, base) {
    const { C, ctx, mix, song } = this, inst = {}, off = silent(song);
    for (const p of song.parts) inst[p.id] = bankOf(p);
    // Die Noten sind nach ihrem Platz in der Partitur geordnet; gespielt weichen sie ein paar Millisekunden ab
    const near = 0.06;
    let i = 0, z = C.notes.length;
    while (i < z) { const m = (i + z) >> 1; if (C.notes[m].s < a - near) i = m + 1; else z = m; }
    for (; i < C.notes.length && C.notes[i].s < b + near; i++) {
      const n = C.notes[i];
      if (n.sung || off.has(n.part) || n.s < a - 1e-6 || n.s >= b - 1e-6) continue;
      // War die App kurz beschäftigt, holt sie nicht alles auf einmal nach
      const now = ctx.currentTime, late = now - base - n.s;
      if ((late > 0.12 && n.e - n.s - late < 0.15) || this.voices.spare(n.midi, Math.max(now, base + n.s))) continue;
      try {
        const v = sound(ctx, mix, C, inst[n.part], n, Math.max(now, base + n.s), this.voices.lean, late > 0.12 ? late : 0);
        if (v) { this.live.add(v); this.voices.add(v, n.part, n.midi, now); }
      } catch (e) { console.warn(e); } // ein einzelner Ton darf nie das ganze Lied anhalten
    }
    const stop = this.range() ? base + C.toSec(this.range().b) : Infinity;
    for (const p of this.sung) if (p.s - LEAD >= a - 1e-6 && p.s - LEAD < b - 1e-6 && base + p.s < stop) this.sing(p, base, stop);
    if (this.metro) for (const x of C.beats) { const s = C.toSec(x.t); if (s >= a - 1e-6 && s < b - 1e-6) this.live.add(click(ctx, mix.out, base + s, x.strong)); }
  }
  stopVoices() { for (const v of this.live) v.kill(); this.live.clear(); this.voices.all = []; this.singing = []; }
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

  // Zweiter Spieler für Vorschauen, mit demselben Tonausgang
  async twin() {
    await this.wake();
    const p = new Player();
    p.ctx = this.ctx; p.mix = mixer(this.ctx, true); p.voices.max = this.voices.max;
    p.leave = () => { p.pause(); p.mix.out.disconnect(); };
    return p;
  }

  // Einzelnen Ton anspielen (Klaviatur, Noteneingabe)
  async note(part, midi, dur = 0.5) {
    await this.wake();
    this.mix.set(this.song, false, this.C);
    if (isChoir(part)) {
      await choir.load(this.song);
      const x = await choir.tone(this.song, part, midi, dur === Infinity ? 5 : dur), t = this.ctx.currentTime + 0.01, v = x && chant(this.ctx, this.mix.chan(part.id), x, t - x.from);
      if (v) v.stop = (at) => v.fade(Math.max(at, t + 0.12));
      return v;
    }
    const bank = bankOf(part), n = { midi, amp: 1, vel: 0.85, i: (this.count = (this.count || 0) + 1), grp: part.grp, vib: part.vib };
    await prepare([{ bank, notes: [{ ...n, len: dur === Infinity ? 1 : dur }] }]);
    return tone(this.ctx, this.mix.chan(part.id), bank, n, this.ctx.currentTime, dur);
  }
}

// ---------- Audiodateien ----------
// Das ganze Lied berechnen, schneller als in Echtzeit
async function renderSong(song, progress) {
  const C = compile(song);
  await loadFor(song, C);
  const off = silent(song), choral = phrases(song, C).filter((p) => !off.has(p.part)), pre = choral.length ? LEAD : 0.05, rate = 44100, length = Math.ceil((C.seconds + 1.2 + Math.min(7, ROOMS[song.room || ROOM]?.t[1] ?? 2)) * rate);
  const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, length, rate), mix = mixer(ctx);
  mix.set(song, true, C);
  const inst = Object.fromEntries(song.parts.map((p) => [p.id, bankOf(p)]));
  // Töne erst kurz vor ihrem Einsatz anlegen: Liegen alle von Anfang an bereit, wird die Rechnung bei langen Liedern viel zu langsam
  const jobs = C.notes.filter((n) => !n.sung && !off.has(n.part)).map((n) => [n.s, () => sound(ctx, mix, C, inst[n.part], n, n.s + pre)]);
  for (const [i, p] of choral.entries()) { const [x] = await choir.need(choral.slice(i, i + 4)); if (x) jobs.push([p.s - LEAD, () => chant(ctx, mix.chan(p.part), { ...x, buf: null }, p.s + pre)]); progress((i / choral.length) * 0.5); }
  jobs.sort((a, b) => a[0] - b[0]);
  let next = 0;
  const lay = (to) => { while (next < jobs.length && jobs[next][0] < to) jobs[next++][1](); }, STEP = 2;
  if ('suspend' in ctx) {
    lay(STEP * 2);
    for (let t = STEP; t < C.seconds; t += STEP) ctx.suspend(t).then(() => { lay(t + STEP * 2); }).finally(() => ctx.resume());
  } else lay(Infinity);
  const tick = setInterval(() => progress(Math.min(0.99, choral.length ? 0.5 + ctx.currentTime / (length / rate) / 2 : ctx.currentTime / (length / rate))), 200);
  const buf = await new Promise((ok, no) => { ctx.oncomplete = (e) => ok(e.renderedBuffer); ctx.startRendering()?.catch?.(no); });
  clearInterval(tick);
  return buf;
}
export const songWav = async (song, progress = () => {}) => encodeWav(await renderSong(song, progress));
export async function songMp3(song, progress = () => {}) {
  const buf = await renderSong(song, (p) => progress(p * 0.85)), L = new Float32Array(buf.getChannelData(0)), R = new Float32Array(buf.getChannelData(1));
  let peak = 0;
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  if (peak > 0.95) for (let i = 0; i < L.length; i++) { L[i] *= 0.95 / peak; R[i] *= 0.95 / peak; }
  const w = new Worker(new URL('./mp3werk.js', import.meta.url), { type: 'module' });
  try {
    const parts = await new Promise((ok, no) => {
      w.onerror = (e) => { e.preventDefault?.(); no(new Error(e.message || 'MP3')); };
      w.onmessage = ({ data }) => { if (data.parts) ok(data.parts); else progress(0.85 + data.p * 0.15); };
      w.postMessage({ L, R, rate: buf.sampleRate, kbps: 256, tags: { TIT2: song.title, TPE1: song.composer, TSSE: 'Karls Notenatelier' } }, [L.buffer, R.buffer]);
    });
    return new Blob(parts, { type: 'audio/mpeg' });
  } finally { w.terminate(); }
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
