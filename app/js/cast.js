// Besetzung auswählen: Instrumente nach Familien, Vorlagen für Orchester und Chor.
import { CASTS, FAMILIES, INSTRUMENTS, SCORE_ORDER } from './model.js';
import { instIcon, ui } from './ui.js';

export const familyGrid = (cell) => Object.entries(FAMILIES).map(([f, name]) => `<h3>${name}</h3><div class="insts">${SCORE_ORDER.filter((k) => INSTRUMENTS[k].fam === f).map(cell).join('')}</div>`).join('');
export const casts = () => `<div class="chips" data-casts>${CASTS.map(([n], i) => `<button type="button" data-cast="${i}">${n}</button>`).join('')}</div>`;

// Auswahl mit Anzahl je Instrument. have: schon vorhandene Zahl, keep: so viele haben Noten und bleiben bei Vorlagen erhalten
export function castPicker(root, { have = {}, keep = {}, onchange = () => {} } = {}) {
  const n = { ...have }, order = Object.keys(have).filter((k) => have[k]);
  let sorted = false;
  const cell = (k) => `<div class="cast" data-k="${k}"><button type="button" data-i="${k}">${instIcon(k)}<span>${INSTRUMENTS[k].name}</span></button><div class="count"><button type="button" data-less aria-label="${INSTRUMENTS[k].name}: eins weniger">${ui('minus')}</button><b></b><button type="button" data-plus aria-label="${INSTRUMENTS[k].name}: noch eins">${ui('plus')}</button></div></div>`;
  root.innerHTML = `<h3>Vorlagen</h3>${casts()}${familyGrid(cell)}`;
  const show = () => {
    root.querySelectorAll('.cast').forEach((c) => { const v = n[c.dataset.k] || 0; c.querySelector('[data-i]').setAttribute('aria-pressed', String(v > 0)); c.querySelector('.count').hidden = !v; c.querySelector('b').textContent = v; });
    onchange(n);
  };
  const set = (k, v) => { n[k] = Math.max(0, Math.min(8, v)); const i = order.indexOf(k); if (n[k] && i < 0) order.push(k); else if (!n[k] && i >= 0) order.splice(i, 1); show(); };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'), k = b?.closest('.cast')?.dataset.k;
    if (!b) return;
    if (b.dataset.cast) {
      const want = CASTS[+b.dataset.cast][1];
      sorted = true;
      for (const x of SCORE_ORDER) { n[x] = Math.max(want[x] || 0, keep[x] || 0); }
      order.splice(0, order.length, ...SCORE_ORDER.filter((x) => n[x]));
      show();
    } else if (b.dataset.i) set(k, n[k] ? 0 : 1);
    else if (b.dataset.less !== undefined) set(k, n[k] - 1);
    else if (b.dataset.plus !== undefined) set(k, n[k] + 1);
  });
  show();
  return { counts: n, list: () => order.flatMap((k) => Array(n[k]).fill(k)), get sorted() { return sorted; } };
}
