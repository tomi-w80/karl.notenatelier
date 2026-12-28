// Übemodus: eine Stimme hervorheben, die anderen leiser, langsamer und eine Stelle in Schleife. Am Lied selbst ändert sich dabei nichts.
import { isChoir } from './chor.js';
import { isRest, noteMidi, noteName, sections } from './model.js';
import { esc, ui } from './ui.js';

export const SPEEDS = [0.4, 1.2];
export const START = { rate: 1, me: 0.9, rest: 0.45, count: true, only: false };
const num = (v, lo, hi, def) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
// Gemerkte Einstellungen prüfen
export function settings(o) {
  const p = { ...START, ...o };
  return { rate: num(p.rate, ...SPEEDS, 1), me: num(p.me, 0, 1, START.me), rest: num(p.rest, 0, 1, START.rest), count: p.count !== false, only: !!p.only };
}
// Welche Stimme übst du? Zuletzt geübte, sonst die gewählte, wenn sie singt, sonst die erste Chorstimme
export function choose(song, last, act) {
  const by = (id) => song.parts.find((p) => p.id === id), a = by(act);
  return (by(last) || (a && isChoir(a) && a) || song.parts.find(isChoir) || a || song.parts[0]).id;
}
// Das Lied, wie es beim Üben klingt
export function practiceSong(song, P) {
  const r = P.rate, vol = (p) => (p.id === P.part ? P.me : p.vol * P.rest);
  const measures = r === 1 ? song.measures : song.measures.map((m) => (m.sec?.tempo || m.tp?.bpm ? { ...m, ...(m.sec?.tempo ? { sec: { ...m.sec, tempo: m.sec.tempo * r } } : {}), ...(m.tp?.bpm ? { tp: { ...m.tp, bpm: m.tp.bpm * r } } : {}) } : m));
  return { ...song, tempo: song.tempo * r, measures, parts: song.parts.map((p) => ({ ...p, vol: vol(p), solo: false, mute: p.id !== P.part && p.mute })) };
}
// Erster Ton (oder Akkord) der Stimme ab dieser Stelle
export function firstTone(song, C, part, from, to = Infinity) {
  const n = C.notes.filter((x) => x.part === part && x.t >= from && x.t < to), t = Math.min(...n.map((x) => x.t));
  return [...new Set(n.filter((x) => x.t === t).map((x) => x.midi))].sort((a, b) => a - b);
}
// Tiefster und höchster Ton je Stimme, klingend
export function rangeOf(song, p) {
  let lo = null, hi = null;
  for (const st of p.staves) if (st.clef !== 'perc') for (const m of song.measures) for (const e of m.ev[st.id] || []) if (!isRest(e)) for (const n of e.n) {
    const x = { midi: noteMidi(n, st.clef), name: noteName(n, st.clef) };
    if (!lo || x.midi < lo.midi) lo = x;
    if (!hi || x.midi > hi.midi) hi = x;
  }
  return lo && { lo, hi };
}

export class Practice {
  // api: song(), changed(was), tone(), leave()
  constructor(el, api) {
    Object.assign(this, { el, api, on: false, ...START, part: null, from: 0, to: 0, place: 'all' });
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.press(b); });
    el.addEventListener('input', (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      this[k] = +e.target.value / 100;
      e.target.style.setProperty('--p', e.target.value + '%');
      e.target.nextElementSibling.textContent = this[k] ? `${e.target.value} %` : 'aus';
      api.changed('laut');
    });
    el.addEventListener('change', (e) => {
      const s = e.target;
      if (s.id === 'ue-part') { this.part = s.value; api.changed('stimme'); }
      if (s.id === 'ue-place') { this.where(s.value); this.draw(); api.changed('stelle'); }
    });
  }
  open(song, part, saved) {
    Object.assign(this, settings(saved), { part, on: true, place: 'all', from: 0, to: song.measures.length - 1 });
    this.draw();
  }
  view(song) { return this.on && song.parts.some((p) => p.id === this.part) ? practiceSong(song, this) : song; }
  save() { return { rate: this.rate, me: this.me, rest: this.rest, count: this.count, only: this.only, part: this.part }; }
  where(v) {
    const song = this.api.song(), s = sections(song)[+v];
    this.place = v;
    if (v === 'all') { this.from = 0; this.to = song.measures.length - 1; } else if (v !== 'own' && s) { this.from = s.start; this.to = s.end - 1; }
  }
  press(b) {
    const { api } = this, n = api.song().measures.length;
    switch (b.dataset.u) {
      case 'leave': return api.leave();
      case 'tone': return api.tone();
      case 'slow': case 'fast': this.rate = Math.round(Math.min(SPEEDS[1], Math.max(SPEEDS[0], this.rate + (b.dataset.u === 'slow' ? -0.05 : 0.05))) * 100) / 100; this.draw(); return api.changed('tempo');
      case 'from-': case 'from+': this.from = Math.max(0, Math.min(n - 1, this.from + (b.dataset.u === 'from+' ? 1 : -1))); this.to = Math.max(this.to, this.from); break;
      case 'to-': case 'to+': this.to = Math.max(0, Math.min(n - 1, this.to + (b.dataset.u === 'to+' ? 1 : -1))); this.from = Math.min(this.from, this.to); break;
      case 'count': this.count = !this.count; this.draw(); return api.changed('zählen');
      case 'only': this.only = !this.only; this.draw(); return api.changed('blatt');
      default: return undefined;
    }
    this.draw();
    return api.changed('stelle');
  }
  draw() {
    const { el } = this, song = this.api.song(), pc = Math.round(this.rate * 100), was = document.activeElement?.dataset?.u;
    const step = (k, text) => `<div class="ue-step"><button class="tb" type="button" data-u="${k}-" aria-label="${text} früher">${ui('minus')}</button><span>${text}<b>${this[k] + 1}</b></span><button class="tb" type="button" data-u="${k}+" aria-label="${text} später">${ui('plus')}</button></div>`;
    const loud = (k, text) => { const v = Math.round(this[k] * 100); return `<label class="ue-loud"><span>${text}</span><input type="range" data-k="${k}" min="0" max="100" value="${v}" aria-label="Lautstärke: ${text}"><output>${v ? `${v} %` : 'aus'}</output></label>`; };
    const flip = (k, text, title) => `<button class="tb" type="button" data-u="${k}" aria-pressed="${this[k]}" title="${title}">${text}</button>`;
    el.innerHTML = `<div class="ue-head"><h2>Üben</h2><button class="tb" type="button" data-u="leave">Fertig</button></div>
      <label class="ue-pick"><span>Meine Stimme</span><select id="ue-part">${song.parts.map((p) => `<option value="${esc(p.id)}" ${p.id === this.part ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <button class="tb ue-tone" type="button" data-u="tone">${ui('note')}Anfangston hören</button>
      <div class="ue-step ue-speed"><button class="tb" type="button" data-u="slow" aria-label="Langsamer üben" ${this.rate <= SPEEDS[0] ? 'disabled' : ''}>${ui('minus')}</button><span>Tempo<b>${pc} %</b></span><button class="tb" type="button" data-u="fast" aria-label="Schneller üben" ${this.rate >= SPEEDS[1] ? 'disabled' : ''}>${ui('plus')}</button></div>
      <label class="ue-pick"><span>Stelle</span><select id="ue-place"><option value="all">Ganzes Lied</option>${sections(song).map((s, i) => `<option value="${i}">${esc(s.name)} in Schleife</option>`).join('')}<option value="own">Takte wählen …</option></select></label>
      ${this.place === 'own' ? `<div class="ue-bars">${step('from', 'von Takt')}${step('to', 'bis Takt')}</div>` : ''}
      ${loud('me', 'Meine Stimme')}${loud('rest', 'Die anderen')}
      <div class="ue-flips">${flip('count', 'Einzählen', 'Vor dem Start einen Takt vorzählen')}${flip('only', 'Nur meine Noten', 'Die anderen Stimmen im Blatt ausblenden')}</div>`;
    el.querySelector('#ue-place').value = this.place;
    el.querySelectorAll('input[type=range]').forEach((r) => r.style.setProperty('--p', r.value + '%'));
    if (was) el.querySelector(`[data-u="${was}"]`)?.focus({ preventScroll: true });
  }
}
