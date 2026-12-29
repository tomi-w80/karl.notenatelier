// Vorschau: ein kleines Notenblatt mit eigener Wiedergabe, für Summen, Begleitung und Satz
import { layout } from './layout.js';
import { systemSvg } from './svg.js';
import { loadFor } from './audio.js';

export class Preview {
  constructor(box, main, { onstate = () => {}, onpick = null, ontick = null } = {}) {
    this.box = box; this.main = main; this.ontick = ontick; this.els = new Map(); this.end = Infinity; this.onstate = onstate; this.song = null; this.sel = null; this.want = null;
    if (onpick) box.addEventListener('click', (e) => { // Finger sind breiter als Noten: die nächste in dieser Zeile nehmen
      let best = null;
      for (const g of e.target.closest('.pv')?.querySelectorAll('.ev') || []) { if (g.dataset.id.includes(' ')) continue; const r = g.getBoundingClientRect(), far = Math.max(r.left - e.clientX, e.clientX - r.right, 0) + Math.max(r.top - e.clientY, e.clientY - r.bottom, 0) * 0.3; if (far < 26 && (!best || far < best.far)) best = { far, id: g.dataset.id }; }
      onpick(best?.id ?? null);
    });
  }
  // song: vollständiges Lied (Kopie). rows: höchstens so viele Zeilen zeichnen
  show(song, { rows = 40, scale = 8.5, from = 0, names = false } = {}) {
    this.song = song;
    const w = Math.max(24, (this.box.clientWidth - 8) / scale - 1), part = { ...song, measures: from ? song.measures.slice(from) : song.measures };
    this.L = layout(part, { width: w, min: 10, names, barNumbers: false, top: 2.2, bottom: 0.8 });
    this.scale = scale; this.from = from;
    this.box.innerHTML = this.L.systems.slice(0, rows).map((S) => `<div class="pv">${systemSvg(S, scale)}</div>`).join('');
    this.els = new Map();
    this.box.querySelectorAll('.ev').forEach((g) => { if (!g.dataset.id.includes(' ')) this.els.set(g.dataset.id, g); }); // Balken gehören mehreren Noten
    this.mark();
    if (this.p) this.p.setSong(song);
  }
  // Nur anhören, ohne Notenblatt
  load(song) { this.song = song; if (this.p && !this.playing) this.p.setSong(song); }
  mark(id = this.sel) { this.sel = id; this.box.querySelectorAll('.sel').forEach((g) => g.classList.remove('sel')); if (id) this.els.get(id)?.classList.add('sel'); }
  get playing() { return !!this.want; }
  // from: erster Takt, to: letzter Takt (sonst bis zum Ende)
  async play(from = 0, to = Infinity) {
    this.stop();
    const mine = this.want = {};
    this.onstate();
    try {
      this.main.pause();
      this.p ||= await this.main.twin();
      await loadFor(this.song);
      if (this.want !== mine) return;
      this.p.setSong(this.song);
      this.p.onend = () => this.stop();
      const C = this.p.C, last = C.order.indexOf(to), start = C.starts[from] ?? 0;
      this.end = last < 0 ? Infinity : C.at[last + 1] ?? Infinity;
      this.p.tick = start;
      await this.p.play(start);
      if (this.want !== mine) { this.p.pause(); return; }
      this.frame();
    } catch (e) { this.stop(); throw e; }
  }
  frame() {
    if (!this.want) return;
    const t = this.p.position();
    if (t >= this.end) { this.stop(); return; }
    this.ontick?.(t, this.p.C);
    const on = new Set(this.p.C.spans.filter((s) => s.t <= t && s.end > t).map((s) => s.id));
    let first = null;
    this.els.forEach((g, id) => { const a = on.has(id); if (g.classList.contains('on') !== a) g.classList.toggle('on', a); if (a) first ||= g; });
    const row = first?.closest('.pv');
    if (row && row !== this.row) { this.row = row; row.scrollIntoView({ block: 'nearest' }); }
    this.raf = requestAnimationFrame(() => this.frame());
  }
  stop() {
    const was = this.want;
    this.want = null; this.row = null;
    cancelAnimationFrame(this.raf);
    this.p?.stop();
    this.box.querySelectorAll('.on').forEach((g) => g.classList.remove('on'));
    if (was) { this.ontick?.(-1); this.onstate(); }
  }
  close() { this.stop(); this.p?.leave(); this.p = null; }
}
