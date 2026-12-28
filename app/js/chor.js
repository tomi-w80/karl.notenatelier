// Der Chor: teilt die Chorstimmen in Phrasen auf, mit Liedtext oder auf einem Vokal, und lässt sie nebenher berechnen (chorwerk.js).
import { INSTRUMENTS, choirOf, ensembles } from './model.js';
import { sounds } from './laute.js';
import { decoder } from './klang.js';
import { RATE, sexOf } from './singen.js';

export const LEAD = 0.5; // so viel Vorlauf braucht eine Phrase höchstens: Einatmen und Mitlaute erklingen vor dem Schlag
const BREATH = 0.12, LEADER = 0.8;
export const isChoir = (p) => INSTRUMENTS[p.inst].bank === 'choir';
export const hasText = (song) => song.measures.some((m) => Object.values(m.ev).some((l) => l.some((e) => e.ly)));
export const willSing = (song) => song.parts.some(isChoir);
const VOWEL = { a: 'A', o: 'o', u: 'U', e: 'E', i: 'I', m: 'm' };
// Einstellungen des Chors für eine Stimme: Sänger, Art, Vokal, Vibrato, Atem
const castOf = (song, p) => { const c = choirOf(song), n = song.parts.filter(isChoir).length; return { n: c.k === 'klar' ? 1 : Math.max(1, Math.round(c.n / n)), kind: c.k, vow: VOWEL[p.vow || c.vow] || 'A', vi: p.vib === false ? 0 : c.vi, br: c.br }; };
// Wer eine Phrase singt: 'k' = klare Einzelstimme (klar.js), sonst die Frauen oder Männer des Chors (singen.js)
const crewOf = (p) => (p.clear ? 'k' : sexOf(p.voice, p.kind));
export const crews = (song) => [...new Set([...(hasText(song) ? ['k'] : []), ...song.parts.filter(isChoir).map((p) => sexOf(p.inst, choirOf(song).k))])];

// Phrasen aus compile(). Markiert gesungene Noten mit n.sung. Ergebnis: [{ key, part, voice, s, e, notes }], s und e in Sekunden
export function phrases(song, C) {
  const out = [];
  if (!willSing(song)) return out;
  const small = ensembles(song).filter((x) => x.k !== 'tutti'), alone = (mi) => small.some((x) => mi >= x.start && mi < x.end);
  // Silbe je Ton: die Strophe des Durchgangs, sonst die nächstgelegene, die in diesem Takt Text hat
  const verses = new Map(), verse = (n) => {
    const k = `${n.sid}/${n.mi}/${n.pass}`;
    if (!verses.has(k)) { const l = song.measures[n.mi].ev[n.sid] || [], top = Math.max(0, ...l.map((e) => e.ly?.length || 0)); const has = (i) => l.some((e) => e.ly?.[i]); let v = Math.min(n.pass, top - 1); while (v > 0 && !has(v)) v--; while (v < top - 1 && !has(v)) v++; verses.set(k, v); }
    return verses.get(k);
  };
  const by = new Map();
  for (const n of C.notes) { if (!by.has(n.part)) by.set(n.part, []); by.get(n.part).push(n); }
  const own = new Map();
  for (const [id, l] of by) {
    const text = new Map();
    for (const n of l) if (n.ly) { const t = n.ly[verse(n)]; if (t) text.set(n.t, t); }
    if (!text.size) continue;
    const at = [...text.keys()], s = sounds([...text.values()]);
    own.set(id, new Map(at.map((t, i) => [t, s[i]])));
  }
  // Stimmen ohne eigenen Text singen den der anderen mit, zuerst den einer Chorstimme
  const lend = [...song.parts.filter(isChoir), ...song.parts.filter((p) => !isChoir(p))].map((p) => own.get(p.id)).filter(Boolean);
  for (const p of song.parts) {
    if (!isChoir(p) || !by.has(p.id)) continue;
    const cast = castOf(song, p), mute = p.sing === false, text = own.get(p.id), at = (t) => (mute ? null : text ? text.get(t) : lend.map((x) => x.get(t)).find(Boolean));
    // Zwei Töne in einer Stimme: jede Lage bekommt ihre eigene Linie
    const chords = new Map(), lines = [];
    for (const n of by.get(p.id)) { if (!chords.has(n.t)) chords.set(n.t, []); chords.get(n.t).push(n); }
    for (const l of chords.values()) l.sort((a, b) => b.midi - a.midi).forEach((n, i) => { (lines[i] ??= []).push(n); });
    for (const line of lines) {
      let cur = null, last = null, before = -1; // last: zuletzt gesungene Silbe, kann über mehrere Töne gehen
      const close = () => {
        if (!cur) return;
        const s = cur[0].s, end = cur[cur.length - 1].end, breath = s - before > 0.4, r = (x) => Math.round(x * 1000) / 1000;
        const who = { ...cast, n: cur[0].one ? 1 : cast.n }, notes = cur.map((n) => ({ s: r(n.s - s), e: r(n.end - s), midi: n.midi, ph: n.ph, ...(n.re ? { re: 1 } : {}), amp: r(n.amp * (0.7 + 0.35 * n.vel)), ...(n.env ? { env: n.env.map(([t, a]) => [r(C.toSec(n.t + t) - n.s), r(a * (0.7 + 0.35 * n.vel))]) } : {}) }));
        const add = (w) => out.push({ part: p.id, voice: p.inst, s, e: end, notes, breath, ...w, key: p.inst + (breath ? '~' : '') + JSON.stringify([w, notes]) });
        if (!notes.some((n) => n.ph)) add(who);
        else if (who.n === 1) add({ ...who, clear: 1 }); // eine Person mit Text: die klare Stimme
        else { add(who); add({ ...who, n: 1, clear: LEADER }); } // im Chor singt sie leiser mit, damit man den Text versteht
        before = end;
        cur = null;
      };
      line.forEach((n, i) => {
        const next = line[i + 1], syl = at(n.t), hold = n.gate ? n.s + Math.max(0.12, (n.e - n.s) * 0.55) : n.e;
        n.sung = true;
        if (syl) last = syl;
        const x = { s: n.s, t: n.t, midi: n.midi, amp: n.amp, vel: n.vel, env: n.env, ph: syl?.ph || '', end: next ? Math.min(hold, next.s) : hold, one: alone(n.mi), re: !syl && !last && cur && !line[i - 1]?.leg };
        (cur ??= []).push(x);
        if (!next || next.s - x.end > 0.03 || alone(next.mi) !== x.one) return close();
        // Atmen: nach einem Satzzeichen, in langen Linien auch am Wortende
        const len = x.end - cur[0].s;
        if (at(next.t) ? (last?.stop && len > 1) || (last?.end && len > 7) : !last && !n.leg && len > 6) { x.end -= Math.min(BREATH, (x.end - x.s) * 0.25); close(); }
      });
      close();
    }
  }
  return out.sort((a, b) => a.s - b.s);
}

// Sängerdatei öffnen: Kopf lesen und den Ton entpacken. Ein Knacks am Anfang zeigt, wie viel Vorlauf der Browser weggeschnitten hat.
async function openSingers(sex) {
  const r = await fetch(sex === 'k' ? 'klang/sprecher.bin' : `klang/saenger-${sex}.bin`);
  if (!r.ok) throw new Error('Die Chorstimmen konnten nicht geladen werden.');
  const raw = await r.arrayBuffer(), v = new DataView(raw), n = v.getUint32(4, true), t = v.getUint32(8, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 12, n)));
  const D = decoder(head.rate), buf = await new Promise((ok, no) => { const p = D.decodeAudioData(raw.slice(12 + n + t), ok, no); p?.then?.(ok, no); });
  let d = buf.getChannelData(0);
  if (buf.sampleRate !== head.rate) { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, k = new O(1, Math.ceil(buf.duration * head.rate), head.rate), q = k.createBufferSource(); q.buffer = buf; q.connect(k.destination); q.start(); d = (await k.startRendering()).getChannelData(0); }
  let at = 0;
  for (let i = 0; i < head.mark * 2.5; i++) if (Math.abs(d[i]) > Math.abs(d[at])) at = i;
  const pcm = new Int16Array(d.length);
  for (let i = 0; i < d.length; i++) pcm[i] = Math.max(-1, Math.min(1, d[i])) * 32767;
  return { head, track: new (sex === 'k' ? Uint16Array : Int8Array)(raw.slice(12 + n, 12 + n + t)), pcm, shift: at - head.mark - 1 };
}

// Berechnet Phrasen im Hintergrund und merkt sich die fertigen. Frauen- und Männerstimmen haben je eine eigene Hilfskraft.
const KEEP = 400; // Sekunden fertiger Gesang im Speicher
export class Choir {
  constructor() { this.done = new Map(); this.wait = new Map(); this.seconds = 0; this.queue = []; this.crew = {}; this.loads = {}; this.onready = () => {}; }
  ready(song) { return crews(song).every((x) => this.crew[x]); }
  load(song) { return Promise.all(crews(song).map((x) => this.hire(x))); }
  hire(sex) {
    if (Date.now() - (this.failed?.[sex] || 0) < 5000) return Promise.reject(new Error('Die Chorstimmen konnten nicht geladen werden.'));
    return (this.loads[sex] ??= (async () => {
      const [db, data] = await Promise.all([sex === 'k' ? null : (this.db ??= fetch('klang/stimme.bin').then((r) => { if (!r.ok) throw new Error('Die Laute konnten nicht geladen werden.'); return r.arrayBuffer(); })), openSingers(sex)]);
      let w;
      try {
        w = await new Promise((ok, no) => {
          const k = new Worker(new URL('./chorwerk.js', import.meta.url), { type: 'module' });
          k.onerror = (e) => { e.preventDefault?.(); no(new Error('Worker')); };
          k.onmessage = () => { k.onmessage = (e) => { k.busy = false; this.finish(e.data.id, e.data); this.next(); }; ok(k); };
          k.postMessage({ db, singers: data }, [data.pcm.buffer, data.track.buffer]);
        });
      } catch { // sehr alte Browser: ohne Hintergrundarbeit
        const { singer } = await import('./klar.js'), one = singer(db, await openSingers(sex));
        w = { postMessage: ({ id, phrase }) => setTimeout(() => { w.busy = false; try { this.finish(id, one(phrase)); } catch { this.finish(id, {}); } this.next(); }) };
      }
      this.crew[sex] = w;
      this.next();
    })().catch((e) => { delete this.loads[sex]; this.db = null; (this.failed ??= {})[sex] = Date.now(); throw e; }));
  }
  finish(key, { data, from }) {
    const w = this.wait.get(key);
    this.wait.delete(key);
    if (data) {
      this.done.set(key, { data, from });
      this.seconds += data[0].length / RATE;
      for (const [k, x] of this.done) { if (this.seconds < KEEP || k === key) break; this.done.delete(k); this.seconds -= (x?.data[0].length || 0) / RATE; }
    } else this.done.set(key, null);
    w?.ok(this.done.get(key));
    this.onready(key);
  }
  // Nächste Phrase verteilen: Was zuletzt gebraucht wurde, kommt zuerst dran
  next() {
    for (const [sex, w] of Object.entries(this.crew)) {
      if (w.busy) continue;
      const i = this.queue.findIndex((p) => crewOf(p) === sex);
      if (i < 0) continue;
      const [{ key, voice, breath, notes, n, kind, vow, vi, br, clear }] = this.queue.splice(i, 1);
      w.busy = true;
      w.postMessage({ id: key, phrase: { voice, breath, notes, n, kind, vow, vi, br, clear } });
    }
  }
  // Ein einzelner Ton zum Anhören, etwa von der Klaviatur
  tone(song, part, midi, dur) {
    const cast = castOf(song, part), notes = [{ s: 0, e: dur, midi, ph: cast.vow, amp: 0.95 }], p = { voice: part.inst, breath: false, notes, ...cast, n: Math.min(12, cast.n) };
    p.key = part.inst + JSON.stringify([cast, notes]);
    return this.request(p, false, true);
  }
  // Mehrere Phrasen vorziehen, die erste zuerst
  need(list) {
    const all = Promise.all(list.map((p) => this.request(p, true))), keys = new Set(list.map((p) => p.key)), first = this.queue.filter((p) => keys.has(p.key));
    const at = new Map(list.map((p, i) => [p.key, i]));
    this.queue = [...first.sort((a, b) => at.get(a.key) - at.get(b.key)), ...this.queue.filter((p) => !keys.has(p.key))];
    this.next();
    return all;
  }
  get(p) { return this.done.get(p.key); }
  request(p, later = false, first = false) {
    if (this.done.has(p.key)) { const x = this.done.get(p.key); this.done.delete(p.key); this.done.set(p.key, x); return Promise.resolve(x); }
    let w = this.wait.get(p.key);
    if (!w) {
      w = {};
      w.promise = new Promise((ok) => { w.ok = ok; });
      this.wait.set(p.key, w);
      if (first) this.queue.unshift(p); else this.queue.push(p);
      if (!later) this.next();
    }
    return w.promise;
  }
}
