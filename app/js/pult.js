// Dialoge rund um den Klang: Bühne und Raum, Chor, Tempowechsel, Spieltechnik.
// x: { song(), edit, structure, dialog, player } aus app.js
import { CHOIRS, INSTRUMENTS, STYLES, TEMPOS, VOWELS, choirOf, find, partOfStaff, techText, tempoMap } from './model.js';
import { depOf, panOf } from './audio.js';
import { canGroup, techniques } from './klang.js';
import { ROOM, ROOMS } from './raum.js';
import { esc, instIcon, ui } from './ui.js';

const chips = (list, on, key) => `<div class="chips" data-set="${key}">${list.map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${k === on}">${t}</button>`).join('')}</div>`;
const range = (k, label, v, min, max, text) => `<label class="field">${label}<span class="slide"><input type="range" data-r="${k}" min="${min}" max="${max}" value="${v}"><output>${text(v)}</output></span></label>`;
const fill = (r) => r.style.setProperty('--p', `${((r.value - r.min) / (r.max - r.min)) * 100}%`);
const pct = (v) => `${v} %`;

// ---------- Raum und Bühne ----------
// Bühne von oben: vorn sitzt das Publikum. Instrumente lassen sich mit Finger oder Stift verschieben.
const spot = (p) => ({ x: 50 + panOf(p) * (46 - 8 * depOf(p)), y: 86 - depOf(p) * 74 });
export function stageDialog(x) {
  const d = x.dialog('Raum und Bühne', '', { cls: 'wide' }), song = x.song();
  const room = song.room || ROOM;
  d.body.innerHTML = `<h3>Wo wird gespielt?</h3><div class="rooms" data-set="room">${Object.entries(ROOMS).map(([k, r]) => `<button type="button" data-v="${k}" aria-pressed="${k === room}"><b>${r.name}</b><small>${r.info}</small></button>`).join('')}</div>
    ${range('wet', 'Hall im Raum', Math.round((song.wet ?? 0.5) * 100), 0, 100, pct)}
    <h3>Wer sitzt wo?</h3><p>Schiebe die Instrumente an ihren Platz. Weiter hinten klingt es entfernter und halliger.</p>
    <div class="podium" id="podium"><i class="arc"></i><i class="arc"></i><i class="arc"></i>${song.parts.map((p) => `<button type="button" class="seat" data-p="${p.id}" aria-label="${esc(p.name)}, verschieben mit den Pfeiltasten">${instIcon(p.inst)}<span>${esc(p.name)}</span></button>`).join('')}<b class="crowd">Publikum</b></div>
    <div class="btns"><button class="btn" type="button" id="usual">Übliche Aufstellung</button></div>`;
  const pod = d.$('#podium'), part = (id) => x.song().parts.find((p) => p.id === id);
  const place = () => pod.querySelectorAll('.seat').forEach((b) => { const s = spot(part(b.dataset.p)); b.style.left = `${s.x}%`; b.style.top = `${s.y}%`; });
  const put = (id, X, Y, key) => {
    const dep = Math.max(0, Math.min(1, (86 - Y) / 74)), pan = Math.max(-1, Math.min(1, (X - 50) / (46 - 8 * dep)));
    x.edit((s) => { const p = s.parts.find((q) => q.id === id); p.dep = Math.round(dep * 100) / 100; p.pan = Math.abs(pan) < 0.05 ? 0 : Math.round(pan * 100) / 100; }, { key: `platz${id}${key}`, silent: true });
    place();
  };
  let drag = null;
  pod.addEventListener('pointerdown', (e) => { const b = e.target.closest('.seat'); if (!b) return; const r = b.getBoundingClientRect(); drag = { b, dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - (r.top + r.height / 2), key: Date.now(), x: e.clientX, y: e.clientY }; b.setPointerCapture(e.pointerId); b.classList.add('move'); });
  pod.addEventListener('pointermove', (e) => { if (!drag) return; if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return; drag.on = true; const r = pod.getBoundingClientRect(); put(drag.b.dataset.p, ((e.clientX - drag.dx - r.left) / r.width) * 100, ((e.clientY - drag.dy - r.top) / r.height) * 100, drag.key); });
  const drop = () => { if (!drag) return; drag.b.classList.remove('move'); if (!x.player.playing) x.hear(part(drag.b.dataset.p)); drag = null; };
  pod.addEventListener('pointerup', drop);
  pod.addEventListener('pointercancel', drop);
  pod.addEventListener('keydown', (e) => { const b = e.target.closest('.seat'), m = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key]; if (!b || !m) return; e.preventDefault(); const s = spot(part(b.dataset.p)); put(b.dataset.p, s.x + m[0], s.y + m[1], 'taste'); });
  d.$('#usual').onclick = () => { x.edit((s) => s.parts.forEach((p) => { delete p.pan; delete p.dep; }), { silent: true }); place(); };
  wire(d, x, (s, k, v) => { if (k === 'room') s.room = v; else s.wet = v / 100; });
  place();
  d.el.addEventListener('close', x.done);
}
// Gemeinsame Bedienung: Auswahlknöpfe und Regler
function wire(d, x, set, after = () => {}) {
  d.body.querySelectorAll('input[type=range]').forEach(fill);
  d.body.addEventListener('click', (e) => { const b = e.target.closest('[data-set] [data-v]'), box = b?.closest('[data-set]'); if (!b) return; x.edit((s) => { set(s, box.dataset.set, b.dataset.v); }, { silent: true }); box.querySelectorAll('[data-v]').forEach((q) => q.setAttribute('aria-pressed', String(q === b))); after(box.dataset.set); });
  d.body.addEventListener('input', (e) => { const r = e.target.closest('[data-r]'); if (!r) return; fill(r); r.nextElementSibling.textContent = (r.dataset.r === 'n' ? count : pct)(+r.value); x.edit((s) => { set(s, r.dataset.r, +r.value); }, { key: 'regler' + r.dataset.r, silent: true }); });
}

// ---------- Chor ----------
const count = (v) => `${v} Sänger`;
const CHOIR_INFO = { konzert: 'ausgebildete Stimmen, voll und rund', kirche: 'schlicht und verschmolzen, wenig Vibrato', kinder: 'helle, klare Kinderstimmen', jugend: 'junge, leichte Stimmen', frauen: 'nur Frauenstimmen, auch in den tiefen Lagen', maenner: 'nur Männerstimmen, auch in den hohen Lagen' };
export function choirDialog(x) {
  const c = choirOf(x.song()), d = x.dialog('Chor', '');
  d.body.innerHTML = `<h3>Welcher Chor singt?</h3><div class="rooms" data-set="k">${Object.entries(CHOIRS).map(([k, n]) => `<button type="button" data-v="${k}" aria-pressed="${k === c.k}"><b>${n}</b><small>${CHOIR_INFO[k]}</small></button>`).join('')}</div>
    ${range('n', 'Größe des ganzen Chors', c.n, 4, 100, count)}
    <h3>Ohne Liedtext singen sie</h3>${chips(Object.entries(VOWELS), c.vow, 'vow')}
    ${range('vi', 'Vibrato', Math.round(c.vi * 100), 0, 100, pct)}${range('br', 'Atem', Math.round(c.br * 100), 0, 100, pct)}
    <p class="note">Töne auf Ah, Oh und Uh klingen am echtesten. Der Liedtext wird vom Gerät berechnet: Man versteht ihn, aber ein echter Chor spricht deutlicher, vor allem bei schnellen Stellen und sehr hohen Tönen.</p>
    <p class="note">Solo, Duett, Trio und Quartett stellst du am Takt ein. Dort singt je Stimme nur eine Person.</p>`;
  wire(d, x, (s, k, v) => { const q = (s.choir = choirOf(s)); q[k] = k === 'vi' || k === 'br' ? v / 100 : v; });
  d.el.addEventListener('close', x.done);
}

// ---------- Dirigent ----------
export const styleChips = (song) => chips(Object.entries(STYLES).map(([k, [n]]) => [k, n]), song.style || 'natur', 'style');

// ---------- Tempowechsel ----------
export function tempoDialog(x, mi) {
  const song = x.song(), m = song.measures[mi], now = Math.round(tempoMap(song)[Math.max(0, mi - 1)][1]), d = x.dialog(`Tempo ab Takt ${mi + 1}`, '', { cls: 'small' });
  let tp = m.tp ? { ...m.tp } : null;
  const draw = () => {
    const k = tp?.k, ramp = k === 'rit' || k === 'acc';
    d.body.innerHTML = `<div class="chips"><button type="button" data-k="" aria-pressed="${!tp}">Keine Änderung</button>${Object.entries(TEMPOS).map(([q, n]) => `<button type="button" data-k="${q}" aria-pressed="${q === k}">${n}</button>`).join('')}</div>
      ${k === 'set' || ramp ? `<label class="field">${ramp ? 'Bis zum Tempo' : 'Viertel pro Minute'}<input id="tb" type="number" inputmode="numeric" min="20" max="300" value="${Math.round(tp.bpm)}"><small>Vorher sind es ${now}.</small></label>` : ''}
      ${ramp ? `<label class="field">Über wie viele Takte?<select id="tn">${[1, 2, 3, 4, 6, 8, 12, 16].map((n) => `<option ${n === tp.n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
      ${k === 'atempo' ? '<p>Es geht mit dem Tempo weiter, das vor dem Langsamer- oder Schnellerwerden galt.</p>' : ''}
      <div class="btns"><button class="btn go" type="button" id="ok">Übernehmen</button></div>`;
  };
  const read = () => { const b = d.$('#tb'), n = d.$('#tn'); if (b) tp.bpm = Math.max(20, Math.min(300, +b.value || now)); if (n) tp.n = +n.value; };
  d.body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.id === 'ok') { read(); d.close(); x.edit((s) => { if (tp) s.measures[mi].tp = tp; else delete s.measures[mi].tp; }); return; }
    if (b?.dataset.k === undefined) return;
    const k = b.dataset.k;
    tp = !k ? null : k === 'atempo' ? { k } : k === 'set' ? { k, bpm: now } : { k, bpm: Math.round(now * (k === 'rit' ? 0.7 : 1.35)), n: 2 };
    draw();
  });
  draw();
}

// ---------- Spieltechnik ab einer Note ----------
const TECH_INFO = { pizz: 'gezupft', sord: 'mit Dämpfer', norm: 'wieder normal' };
export function techDialog(x, id) {
  const f = find(x.song(), id), p = partOfStaff(x.song(), f.sid), fam = INSTRUMENTS[p.inst].fam, list = techniques(p.inst);
  if (!list.length) return x.toast(`${p.name} kennt keine besondere Spieltechnik.`);
  const d = x.dialog(`Spieltechnik, ${p.name}`, `<div class="menu">${[...list, 'norm'].map((k) => `<button type="button" data-t="${k}">${ui(f.e.tq === k ? 'solo' : 'note')}<span><b>${techText(k, fam)}</b> ${TECH_INFO[k] || { streicher: 'schnelles Zittern mit dem Bogen', schlag: 'viele schnelle Schläge' }[fam] || (fam === 'holz' || fam === 'blech' ? 'mit rollender Zunge' : 'schnell wiederholt')}</span></button>`).join('')}${f.e.tq ? `<button type="button" class="warn" data-t="">${ui('trash')}<span>Angabe entfernen</span></button>` : ''}</div><p>Gilt ab dieser Note, bis eine neue Angabe kommt.</p>`, { cls: 'small' });
  d.body.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; d.close(); x.edit((s) => { const q = find(s, id).e; if (b.dataset.t) q.tq = b.dataset.t; else delete q.tq; }); x.after(id); });
}

// ---------- Klangregler einer Stimme ----------
export function fine(p, slider) {
  const own = INSTRUMENTS[p.inst].fam === 'streicher', chip = (k, on, t) => `<button type="button" data-x="${k}" aria-pressed="${on}">${t}</button>`;
  return `${slider('pan', (panOf(p) + 1) / 2, 'Links und rechts', 'Links', 'Rechts')}${slider('dep', depOf(p), 'Vorn und hinten', 'Vorn', 'Hinten')}${slider('lo', ((p.lo || 0) + 1) / 2, 'Bässe', 'Bässe', '')}${slider('hi', ((p.hi || 0) + 1) / 2, 'Höhen', 'Höhen', '')}` +
    (own || canGroup(p.inst) ? `<div class="staves">${canGroup(p.inst) ? chip('grp', !!p.grp, p.grp ? 'Ganze Gruppe' : 'Einzeln') : ''}${chip('vib', p.vib !== false, 'Vibrato')}</div>` : '');
}

// ---------- Der virtuelle Dirigent ----------
// Schlagfiguren von vorn gesehen: Punkte der Schläge (rechte Hand), 0 = erster Schlag nach unten
const FIGURE = {
  1: [[0, 0]], 2: [[0, 0], [9, -9]], 3: [[0, 0], [17, -3], [7, -13]], 4: [[0, 0], [-12, -4], [16, -5], [5, -15]],
  6: [[0, 0], [-7, -3], [-14, -5], [9, -4], [17, -7], [5, -16]],
};
FIGURE[5] = [[0, 0], [-10, -4], [2, -4], [17, -6], [5, -15]];
FIGURE[7] = [[0, 0], [-7, -3], [-14, -5], [3, -4], [11, -5], [18, -8], [5, -16]];
const figure = (n) => FIGURE[n] || (n % 3 === 0 && n > 6 ? Array.from({ length: n }, (_, i) => { const a = FIGURE[n / 3] || FIGURE[4], q = a[Math.floor(i / 3) % a.length]; return [q[0] + (i % 3) * 2.2, q[1] - (i % 3) * 2]; }) : Array.from({ length: n }, (_, i) => [i ? 16 * Math.sin((i / n) * 6.28) : 0, i ? -14 * (i / n) : 0]));
export class Maestro {
  constructor(svg) {
    svg.innerHTML = '<path class="coat" d="M36 100C36 78 41 66 52 61L60 66 68 61C79 66 84 78 84 100Z"/><path class="shirt" d="M55 62 60 74 65 62 60 66Z"/><circle class="face" cx="60" cy="45" r="11.5"/><path class="hair" d="M48.500 45C46 30 74 28 71.500 45 70 38 64 36.500 60 37 56 36.500 50 38 48.500 45Z"/><path class="arm" data-l/><path class="arm" data-r/><path class="wand" data-w/><circle class="hand" data-hl r="3.6"/><circle class="hand" data-hr r="3.6"/>';
    this.q = Object.fromEntries(['l', 'r', 'w', 'hl', 'hr'].map((k) => [k, svg.querySelector(`[data-${k}]`)]));
    this.size = 1; this.cue = 0;
  }
  arm(el, sx, sy, hx, hy, bend) { // Ellbogen so legen, dass Ober- und Unterarm gleich lang bleiben
    const L = 23, dx = hx - sx, dy = hy - sy, D = Math.min(2 * L - 0.1, Math.hypot(dx, dy) || 1), h = Math.sqrt(Math.max(0, L * L - (D * D) / 4)), ex = sx + dx / 2 + (-dy / D) * h * bend, ey = sy + dy / 2 + (dx / D) * h * bend;
    el.setAttribute('d', `M${sx} ${sy}L${ex.toFixed(1)} ${ey.toFixed(1)} ${hx.toFixed(1)} ${hy.toFixed(1)}`);
  }
  // beat: Stelle im Takt in Schlägen (mit Nachkomma) · n: Schläge im Takt · loud: 0 … 1 · cue: Einsatz geben · hold: Fermate
  show({ beat, n, loud = 0.5, cue = false, playing = true }) {
    const F = figure(n), i = Math.floor(beat) % F.length, f = beat - Math.floor(beat), a = F[i], b = F[(i + 1) % F.length];
    this.size += (0.62 + 0.75 * loud - this.size) * 0.12; this.cue += ((cue ? 1 : 0) - this.cue) * 0.14;
    // Nach dem Schlag federt die Hand hoch und fällt beschleunigt in den nächsten Schlag
    const t = f < 0.45 ? f * 0.55 : 0.2475 + (f - 0.45) * 1.368, up = Math.sin(Math.PI * Math.min(1, f ** 0.8)) * (i === F.length - 1 ? 17 : 9), k = playing ? this.size : 0;
    const x = playing ? a[0] + (b[0] - a[0]) * t : 0, y = playing ? a[1] + (b[1] - a[1]) * t - up : 0;
    // Von vorn gesehen steht die rechte Hand links im Bild
    const hx = 30 - x * k, hy = (playing ? 72 : 84) + y * k, lx = 90 + x * k * 0.55 * (1 - this.cue) + this.cue * 10, ly = (playing ? 74 : 85) + y * k * 0.6 * (1 - this.cue) - this.cue * 26 - loud * 4;
    this.arm(this.q.r, 43, 67, hx, hy, 1); this.arm(this.q.l, 77, 67, lx, ly, -1);
    this.q.hr.setAttribute('cx', hx); this.q.hr.setAttribute('cy', hy); this.q.hl.setAttribute('cx', lx); this.q.hl.setAttribute('cy', ly);
    const tip = -0.9 + (playing ? 0.35 * Math.sin(f * Math.PI) : 0);
    this.q.w.setAttribute('d', `M${hx.toFixed(1)} ${hy.toFixed(1)}l${(20 * Math.cos(tip)).toFixed(1)} ${(20 * Math.sin(tip)).toFixed(1)}`);
  }
}
