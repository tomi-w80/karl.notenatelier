// Der Chor singt den Liedtext: teilt die Chorstimmen in Phrasen auf und lässt sie nebenher berechnen (chorwerk.js).
import { INSTRUMENTS } from './model.js';
import { sounds } from './laute.js';

export const LEAD = 0.3; // so viel Vorlauf braucht eine Phrase höchstens: Mitlaute erklingen vor dem Schlag
const BREATH = 0.12;
export const isChoir = (p) => INSTRUMENTS[p.inst].bank === 'choir';
export const hasText = (song) => song.measures.some((m) => Object.values(m.ev).some((l) => l.some((e) => e.ly)));
export const willSing = (song) => song.parts.some((p) => isChoir(p) && p.sing !== false) && hasText(song);

// Phrasen aus compile(). Markiert gesungene Noten mit n.sung. Ergebnis: [{ key, part, voice, s, e, notes }], s und e in Sekunden
export function phrases(song, C) {
  const out = [];
  if (!willSing(song)) return out;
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
    if (!isChoir(p) || p.sing === false || !by.has(p.id)) continue;
    const text = own.get(p.id), at = (t) => (text ? text.get(t) : lend.map((x) => x.get(t)).find(Boolean));
    // Zwei Töne in einer Stimme: jede Lage bekommt ihre eigene Linie
    const chords = new Map(), lines = [];
    for (const n of by.get(p.id)) { if (!chords.has(n.t)) chords.set(n.t, []); chords.get(n.t).push(n); }
    for (const l of chords.values()) l.sort((a, b) => b.midi - a.midi).forEach((n, i) => { (lines[i] ??= []).push(n); });
    for (const line of lines) {
      let cur = null, last = null; // last: zuletzt gesungene Silbe, kann über mehrere Töne gehen
      const close = () => {
        if (!cur) return;
        const s = cur[0].s, r = (x) => Math.round(x * 1000) / 1000;
        const notes = cur.map((n) => ({ s: r(n.s - s), e: r(n.end - s), midi: n.midi, ph: n.ph, amp: r(n.amp * (0.7 + 0.35 * n.vel)), ...(n.env ? { env: n.env.map(([t, a]) => [r(C.toSec(n.t + t) - n.s), r(a * (0.7 + 0.35 * n.vel))]) } : {}) }));
        out.push({ part: p.id, voice: p.inst, s, e: cur[cur.length - 1].end, notes, key: p.inst + JSON.stringify(notes) });
        cur = null;
      };
      line.forEach((n, i) => {
        const next = line[i + 1], syl = at(n.t), hold = n.gate ? n.s + Math.max(0.12, (n.e - n.s) * 0.55) : n.e;
        n.sung = true;
        if (syl) last = syl;
        const x = { s: n.s, t: n.t, midi: n.midi, amp: n.amp, vel: n.vel, env: n.env, ph: syl?.ph || '', end: next ? Math.min(hold, next.s) : hold };
        (cur ??= []).push(x);
        if (!next || next.s - x.end > 0.03) return close();
        // Atmen: nach einem Satzzeichen, in langen Linien auch am Wortende
        const len = x.end - cur[0].s;
        if (at(next.t) && ((last?.stop && len > 1) || (last?.end && len > 7))) { x.end -= Math.min(BREATH, (x.end - x.s) * 0.25); close(); }
      });
      close();
    }
  }
  return out.sort((a, b) => a.s - b.s);
}

// Berechnet Phrasen im Hintergrund und merkt sich die fertigen
export class Choir {
  constructor() { this.done = new Map(); this.wait = new Map(); this.seconds = 0; this.state = 'aus'; this.onready = () => {}; }
  // Lädt die Laute. Schlägt das fehl (erstes Mal ohne Netz), klingt der Chor wie bisher auf „Aah“.
  load() {
    return (this.loading ??= (async () => {
      const r = await fetch('klang/stimme.bin');
      if (!r.ok) throw new Error('Die Singstimme konnte nicht geladen werden.');
      const data = await r.arrayBuffer();
      try {
        this.work = await new Promise((ok, no) => {
          const w = new Worker(new URL('./chorwerk.js', import.meta.url), { type: 'module' });
          w.onerror = (e) => { e.preventDefault?.(); no(new Error('Worker')); };
          w.onmessage = () => { w.onmessage = (e) => this.finish(e.data.id, e.data); ok(w); };
          w.postMessage({ db: data });
        });
      } catch { // sehr alte Browser: ohne Hintergrundarbeit
        const m = await import('./singen.js'), v = new m.Voice(data);
        this.work = { postMessage: ({ id, phrase }) => setTimeout(() => { try { this.finish(id, m.sing(v, phrase)); } catch { this.finish(id, {}); } }) };
      }
      this.state = 'an';
    })().catch((e) => { this.loading = null; throw e; }));
  }
  finish(key, { data, from }) {
    const w = this.wait.get(key);
    this.wait.delete(key);
    if (data) {
      this.done.set(key, { data, from });
      this.seconds += data.length / 22050;
      for (const [k, x] of this.done) { if (this.seconds < 300 || k === key) break; this.done.delete(k); this.seconds -= x.data.length / 22050; }
    } else this.done.set(key, null);
    w?.ok(this.done.get(key));
    this.onready(key);
  }
  get(p) { return this.done.get(p.key); }
  request(p) {
    if (this.done.has(p.key)) { const x = this.done.get(p.key); this.done.delete(p.key); this.done.set(p.key, x); return Promise.resolve(x); }
    let w = this.wait.get(p.key);
    if (!w) {
      w = {};
      w.promise = new Promise((ok) => { w.ok = ok; });
      this.wait.set(p.key, w);
      this.work.postMessage({ id: p.key, phrase: { voice: p.voice, notes: p.notes } });
    }
    return w.promise;
  }
}
