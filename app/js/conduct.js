// Dirigentenpult: zeigt während der Wiedergabe Takt, Abschnitt, Besetzung und wer gerade spielt oder gleich einsetzt.
import { ENSEMBLES, ensembleAt, find, noteName, sectionAt, sections, staffById, playersAt } from './model.js';
import { esc, instIcon } from './ui.js';
import { Maestro, styleChips } from './pult.js';

export class Desk {
  constructor(el, onstyle) {
    this.el = el;
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-set=style] [data-v]'); if (!b) return; onstyle(b.dataset.v); });
  }
  // Einsätze je Stimme und Notennamen vorbereiten
  open(song, C) {
    this.song = song; this.C = C; this.names = new Map(); this.key = '';
    this.parts = song.parts.map((p) => ({ p, spans: C.spans.filter((s) => s.part === p.id) }));
    this.secs = sections(song);
    this.el.innerHTML = `<div class="cd-head"><svg class="maestro" viewBox="0 26 120 74" aria-hidden="true"></svg><div class="cd-sec" data-sec></div><div class="cd-bar" data-bar></div><div class="cd-beats" data-beats></div><div class="cd-ens" data-ens></div><div class="cd-style" title="Wie frei wird gespielt?">${styleChips(song)}</div></div>
      <ul class="cd-parts">${song.parts.map((p) => `<li data-p="${esc(p.id)}">${instIcon(p.inst)}<b>${esc(p.name)}</b><span></span></li>`).join('')}</ul>`;
    this.maestro = new Maestro(this.el.querySelector('.maestro'));
    // Wie laut ist es wo? Danach richtet sich, wie weit der Dirigent ausholt
    this.loud = new Float32Array(Math.ceil(C.total / 240) + 2);
    for (const x of C.notes) for (let i = Math.floor(x.t / 240); i <= Math.floor((x.t + x.dur - 1) / 240) && i < this.loud.length; i++) this.loud[i] = Math.max(this.loud[i], x.amp);
    this.rows = [...this.el.querySelectorAll('li')];
    this.at = (k) => this.el.querySelector(`[data-${k}]`);
  }
  name(id) {
    if (!this.names.has(id)) { const f = find(this.song, id), clef = f && staffById(this.song, f.sid).clef; this.names.set(id, f ? f.e.n.map((n) => noteName(n, clef)).join(' ') : ''); }
    return this.names.get(id);
  }
  show(t, playing) {
    const { C, song } = this, k = C.stepAt(t), mi = C.order[k], m = song.measures[mi], inBar = t - C.at[k], beat = Math.min(m.ts[0] - 1, Math.floor(inBar / (1920 / m.ts[1])));
    const quiet = playersAt(song, mi), silent = song.parts.some((p) => p.solo);
    const key = `${k}/${beat}/${playing}`, rows = this.parts.map(({ p, spans }) => {
      const now = spans.filter((s) => s.t <= t && s.end > t);
      if (now.length) return { on: true, text: now.map((s) => this.name(s.id)).join('  ') };
      let a = 0, b = spans.length; // nächster Einsatz
      while (a < b) { const c = (a + b) >> 1; if (spans[c].t <= t) a = c + 1; else b = c; }
      const nx = spans[a], last = spans[a - 1], bars = nx ? C.stepAt(nx.t) - k : null, rest = nx && (!last || nx.t - last.end >= 960);
      if (rest && bars <= 2) return { soon: true, text: bars === 0 ? 'Einsatz in diesem Takt' : bars === 1 ? 'Einsatz im nächsten Takt' : 'Einsatz in 2 Takten' };
      return { text: quiet && !quiet.has(p.id) ? 'schweigt' : nx ? '' : 'fertig' };
    });
    const soon = rows.some((r) => r.soon), amp = this.loud[Math.floor(t / 240)] || 0.4;
    this.maestro.show({ beat: (inBar / (1920 / m.ts[1])) % m.ts[0], n: m.ts[0], loud: Math.max(0, Math.min(1, (Math.log(Math.max(0.1, amp)) + 1.6) / 2.4)), cue: soon, playing });
    rows.forEach((r, i) => {
      const li = this.rows[i], p = this.parts[i].p, off = p.mute || (silent && !p.solo), cls = off ? 'off' : r.on && playing ? 'on' : r.soon ? 'soon' : '';
      if (li.className !== cls) li.className = cls;
      const text = off ? 'stumm' : r.text;
      if (li.lastChild.textContent !== text) li.lastChild.textContent = text;
    });
    if (key === this.key) return;
    this.key = key;
    const s = sectionAt(song, mi), next = this.secs[s + 1], left = next ? next.start - mi : 0, E = ensembleAt(song, mi);
    this.at('sec').textContent = this.secs[s].name;
    this.at('bar').innerHTML = `Takt <b>${mi + 1}</b>${next && left <= 4 ? `<small>noch ${left} ${left === 1 ? 'Takt' : 'Takte'} bis ${esc(next.name)}</small>` : ''}`;
    this.at('beats').innerHTML = Array.from({ length: m.ts[0] }, (_, i) => `<i class="${i === beat && playing ? 'on' : ''}${i ? '' : ' one'}"></i>`).join('');
    this.at('ens').textContent = E ? ENSEMBLES[E.k][0] : '';
    this.at('ens').hidden = !E;
  }
}
