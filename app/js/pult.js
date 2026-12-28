// Dialoge rund um den Klang: Bühne und Raum, Chor, Tonhöhe, Tempowechsel, Spieltechnik.
// x: { song(), edit, structure, dialog, player } aus app.js
import { CHOIRS, INSTRUMENTS, KEYS, STYLES, TEMPOS, VOWELS, choirOf, find, newPart, numberNames, partHasNotes, partOfStaff, removePart, techText, tempoMap, transpose } from './model.js';
import { depOf, panOf } from './audio.js';
import { canGroup, techniques } from './klang.js';
import { familyGrid } from './cast.js';
import { ROOM, ROOMS } from './raum.js';
import { rangeOf } from './ueben.js';
import { esc, instIcon, ui } from './ui.js';

const chips = (list, on, key) => `<div class="chips" data-set="${key}">${list.map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${k === on}">${t}</button>`).join('')}</div>`;
const range = (k, label, v, min, max, text) => `<label class="field">${label}<span class="slide"><input type="range" data-r="${k}" min="${min}" max="${max}" value="${v}"><output>${text(v)}</output></span></label>`;
const fill = (r) => r.style.setProperty('--p', `${((r.value - r.min) / (r.max - r.min)) * 100}%`);
const pct = (v) => `${v} %`;

// ---------- Raum und Bühne ----------
// Bühne von vorn, wie vom Zuschauerplatz: unten vorn, oben hinten. Instrumente lassen sich mit Finger oder Stift verschieben.
const spot = (p, song) => ({ x: 50 + Math.sign(panOf(p)) * Math.abs(panOf(p)) ** 0.55 * (46 - 9 * depOf(p, song)), y: 88 - depOf(p, song) * 56, k: 1.08 - 0.3 * depOf(p, song) });
// Plätze auf der Bühne: Wen du selbst hingestellt hast, der bleibt genau dort. Alle anderen rücken im Bild so weit zur Seite,
// dass niemand verdeckt ist (am Klang ändert das nichts). W, H: Größe der Bühne, size(k): Größe eines Schildes, beides in Pixeln
export function seating(song, W, H, size) {
  const out = new Map(), done = [], own = (p) => p.pan !== undefined || p.dep !== undefined;
  const over = (x, y, s, gap) => done.reduce((sum, q) => sum + Math.max(0, (s.w + q.w) / 2 + gap - Math.abs(x - q.x)) * Math.max(0, (s.h + q.h) / 2 + gap - Math.abs(y - q.y)), 0);
  for (const p of [...song.parts.filter(own), ...song.parts.filter((q) => !own(q))]) {
    const at = spot(p, song), s = size(at.k), x0 = (at.x / 100) * W, y0 = (at.y / 100) * H;
    let best = { x: x0, y: y0 };
    if (!own(p) && over(x0, y0, s, 3) > 0) {
      let least = Infinity;
      for (let r = 0; r < Math.max(W, H) && least > 0; r += 6) for (let i = 0, n = Math.max(1, Math.round(r / 4)); i < n; i++) {
        const w = (i / n) * 2 * Math.PI, x = x0 + r * Math.cos(w), y = y0 + r * Math.sin(w);
        if (x < s.w / 2 + 2 || x > W - s.w / 2 - 2 || y < H * 0.24 || y > H - s.h / 2 - 2) continue;
        const o = over(x, y, s, 3);
        if (o < least) { least = o; best = { x, y }; if (!o) break; }
      }
    }
    done.push({ ...s, ...best });
    out.set(p.id, { x: (best.x / W) * 100, y: (best.y / H) * 100, k: at.k });
  }
  return out;
}
// Rückwand je Raum, 400 × 130
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const arch = (x, w, y, h, c) => `<path class="${c}" d="M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z"/>`;
const gothic = (x, w, y, h, c) => `<path class="${c}" d="M${x} ${y + h}V${y + w * 0.8}Q${x + w * 0.08} ${y + w * 0.25} ${x + w / 2} ${y}Q${x + w * 0.92} ${y + w * 0.25} ${x + w} ${y + w * 0.8}V${y + h}Z"/>`;
const WALLS = {
  studio: rep(10, (i) => rep(3, (j) => `<rect class="${(i + j) % 2 ? 'w2' : 'w3'}" x="${i * 40 + 2}" y="${j * 40 + 6}" width="36" height="36" rx="3"/>`)) + '<rect class="glass" x="140" y="24" width="120" height="58" rx="4"/>',
  saal: rep(16, (i) => `<rect class="${i % 2 ? 'w2' : 'w3'}" x="${i * 25}" y="0" width="25" height="130"/>`) + rep(17, (i) => { const h = 58 - Math.abs(i - 8) * 4 + (i % 2) * 6; return `<rect class="gold" x="${134 + i * 8}" y="${92 - h}" width="5.500" height="${h}" rx="2"/>`; }) + '<rect class="w1" x="126" y="92" width="148" height="14" rx="2"/>',
  oper: rep(20, (i) => `<rect class="${i % 2 ? 'w2' : 'w3'}" x="${i * 20}" y="0" width="20" height="130"/>`) + `<path class="w1" d="M0 0H400V16${rep(8, (i) => `Q${375 - i * 50} 44 ${350 - i * 50} 16`)}Z"/><path class="line" d="M0 19${rep(8, (i) => `Q${25 + i * 50} 47 ${50 + i * 50} 19`)}"/>`,
  kirche: '<rect class="w2" width="400" height="130"/>' + [30, 100, 262, 332].map((x) => arch(x, 38, 18, 78, 'glass')).join('') + arch(166, 68, 6, 124, 'w3') + '<path class="gold" d="M197 34h6v12h12v6h-12v30h-6V52h-12v-6h12z"/>',
  dom: '<rect class="w2" width="400" height="130"/>' + [18, 62, 298, 342].map((x) => gothic(x, 38, 8, 104, 'glass')).join('') + gothic(118, 164, -26, 158, 'w3') + `<circle class="glass" cx="200" cy="52" r="32"/>${rep(8, (i) => `<path class="line" d="M200 52L${(200 + 32 * Math.cos(i * 0.785)).toFixed(1)} ${(52 + 32 * Math.sin(i * 0.785)).toFixed(1)}"/>`)}<circle class="gold" cx="200" cy="52" r="7"/>` + [106, 284].map((x) => `<rect class="w1" x="${x}" y="0" width="10" height="130"/>`).join(''),
};
const CHOIR = ['soprano', 'alto', 'tenor', 'basso'];
export function stageDialog(x) {
  const d = x.dialog('Raum und Bühne', '', { cls: 'wide' });
  let on = null, more = false;
  const part = (id) => x.song().parts.find((p) => p.id === id);
  d.body.innerHTML = `<div class="rooms" data-set="room">${Object.entries(ROOMS).map(([k, r]) => `<button type="button" data-v="${k}" aria-pressed="${k === (x.song().room || ROOM)}"><b>${r.name}</b><small>${r.info}</small></button>`).join('')}</div>
    <div class="podium" id="podium"><svg class="wall" viewBox="0 0 400 130" preserveAspectRatio="none" aria-hidden="true"></svg><div class="floor"></div><div id="seats"></div></div>
    <div class="onstage" id="on"></div>
    <div id="add" hidden></div>
    ${range('wet', 'Hall im Raum', Math.round((x.song().wet ?? 0.5) * 100), 0, 100, pct)}`;
  const pod = d.$('#podium'), box = d.$('#seats');
  let seat = new Map();
  // Beim Ziehen bleiben die anderen stehen, erst danach machen sie Platz
  const place = (only) => {
    const all = [...box.querySelectorAll('.seat')], big = Math.max(...all.map((b) => b.offsetWidth)), tall = Math.max(...all.map((b) => b.offsetHeight));
    if (only) seat.set(only, spot(part(only), x.song())); else seat = seating(x.song(), pod.clientWidth, pod.clientHeight, (k) => ({ w: big * k, h: tall * k }));
    all.forEach((b) => { const s = seat.get(b.dataset.p); b.style.left = `${s.x}%`; b.style.top = `${s.y}%`; b.style.zIndex = Math.round(s.y); b.style.setProperty('--k', s.k); b.classList.toggle('sel', b.dataset.p === on); });
  };
  const wall = () => { const k = x.song().room || ROOM; pod.dataset.room = k; pod.querySelector('.wall').innerHTML = WALLS[k]; };
  const seats = () => { box.innerHTML = x.song().parts.map((p) => `<button type="button" class="seat" data-p="${p.id}" aria-label="${esc(p.name)}, verschieben mit den Pfeiltasten">${instIcon(p.inst)}<span>${esc(p.name)}</span></button>`).join(''); place(); };
  // Leiste unter der Bühne: was mit dem gewählten Instrument geht, sonst Neues dazustellen
  const bar = () => {
    const p = on && part(on), parts = x.song().parts, quick = [['piano', 'Klavier'], ['chor', 'Ganzer Chor'], ['violin', 'Violine'], ['trumpet', 'Trompete'], ['drums', 'Schlagzeug']];
    d.$('#on').innerHTML = p ? `<b>${esc(p.name)}</b><button class="btn" type="button" data-o="hear">${ui('play')}Anhören</button><button class="btn" type="button" data-o="back">Üblicher Platz</button><button class="btn warn" type="button" data-o="off" ${parts.length < 2 ? 'disabled' : ''}>${ui('trash')}Wegnehmen</button>`
      : `<b>Dazustellen:</b>${quick.map(([k, n]) => `<button class="btn" type="button" data-i="${k}">${instIcon(k === 'chor' ? 'soprano' : k)}${n}</button>`).join('')}<button class="btn" type="button" data-o="more" aria-pressed="${more}">${ui('plus')}Mehr …</button><button class="btn" type="button" data-o="usual">Alle an den üblichen Platz</button>`;
    d.$('#add').hidden = !more || !!p;
    if (more && !p && !d.$('#add').innerHTML) d.$('#add').innerHTML = familyGrid((k) => `<button type="button" data-i="${k}">${instIcon(k)}${INSTRUMENTS[k].name}</button>`);
  };
  const pick = (id) => { on = id; place(); bar(); };
  const add = (k) => {
    const have = x.song().parts, list = k === 'chor' ? CHOIR.filter((c) => !have.some((p) => p.inst === c)) : [k];
    if (!list.length) return x.toast('Der ganze Chor steht schon auf der Bühne.');
    const fresh = list.map((i) => newPart(i));
    // Steht dort schon jemand, einen Schritt daneben
    x.structure((s) => { for (const p of fresh) { s.parts.push(p); const c = spot(p, s); if (s.parts.some((q) => q !== p && Math.hypot(spot(q, s).x - c.x, spot(q, s).y - c.y) < 7)) p.pan = Math.max(-1, Math.min(1, panOf(p) + (panOf(p) >= 0 ? 0.3 : -0.3))); } numberNames(s.parts); });
    seats();
    if (fresh.length === 1) { pick(fresh[0].id); x.hear(part(fresh[0].id)); } else bar();
    pod.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    x.toast(`${fresh.length > 1 ? 'Der Chor' : part(fresh[0].id).name} steht auf der Bühne. Zum Verschieben einfach ziehen.`);
  };
  d.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-o], [data-i]');
    if (!b) return;
    if (b.dataset.i) return add(b.dataset.i);
    const o = b.dataset.o, p = on && part(on);
    if (o === 'hear') x.hear(p);
    if (o === 'back') { x.edit((s) => { const q = s.parts.find((r) => r.id === on); delete q.pan; delete q.dep; }, { silent: true }); place(); }
    if (o === 'usual') { x.edit((s) => s.parts.forEach((q) => { delete q.pan; delete q.dep; }), { silent: true }); place(); }
    if (o === 'more') { more = !more; bar(); if (more) d.$('#add').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    if (o === 'off' && (!partHasNotes(x.song(), p) || await x.confirmBox(`${p.name} wegnehmen?`, 'Die Noten dieser Stimme werden mit entfernt. Du kannst das rückgängig machen.', 'Wegnehmen'))) { x.structure((s) => { removePart(s, p.id); numberNames(s.parts); }); on = null; seats(); bar(); }
  });
  const put = (id, X, Y, key) => {
    const dep = Math.max(0, Math.min(1, (88 - Y) / 56)), off = (X - 50) / (46 - 9 * dep), pan = Math.sign(off) * Math.min(1, Math.abs(off)) ** (1 / 0.55);
    x.edit((s) => { const p = s.parts.find((q) => q.id === id); p.dep = Math.round(dep * 100) / 100; p.pan = Math.abs(pan) < 0.05 ? 0 : Math.round(pan * 100) / 100; }, { key: `platz${id}${key}`, silent: true });
    place(id);
  };
  let drag = null;
  pod.addEventListener('pointerdown', (e) => { const b = e.target.closest('.seat'); if (!b) return pick(null); const r = b.getBoundingClientRect(); drag = { b, dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - (r.top + r.height / 2), key: Date.now(), x: e.clientX, y: e.clientY }; b.setPointerCapture(e.pointerId); b.classList.add('move'); });
  pod.addEventListener('pointermove', (e) => { if (!drag) return; if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return; drag.on = true; const r = pod.getBoundingClientRect(); put(drag.b.dataset.p, ((e.clientX - drag.dx - r.left) / r.width) * 100, ((e.clientY - drag.dy - r.top) / r.height) * 100, drag.key); });
  const drop = () => { if (!drag) return; drag.b.classList.remove('move'); pick(drag.b.dataset.p); if (!x.player.playing) x.hear(part(on)); drag = null; };
  pod.addEventListener('pointerup', drop);
  pod.addEventListener('pointercancel', drop);
  pod.addEventListener('keydown', (e) => { const b = e.target.closest('.seat'), m = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key]; if (!b) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return pick(b.dataset.p); } if (!m) return; e.preventDefault(); const s = seat.get(b.dataset.p); put(b.dataset.p, s.x + m[0], s.y + m[1], 'taste'); });
  wire(d, x, (s, k, v) => { if (k === 'room') s.room = v; else s.wet = v / 100; }, (k) => { if (k === 'room') { wall(); if (!x.player.playing) x.hear(x.song().parts[0]); } });
  wall(); seats(); bar();
  const ro = new ResizeObserver(() => place());
  ro.observe(pod);
  d.el.addEventListener('close', () => { ro.disconnect(); x.done(); });
}
// ---------- Tonhöhe: das ganze Lied höher oder tiefer ----------
const COMFORT = { soprano: [60, 81], alto: [53, 76], tenor: [47, 69], basso: [40, 64] }; // was die meisten gut singen können
const keyName = (ks) => KEYS.find((k) => k[0] === ks)[1].split(' / ');
export function pitchDialog(x) {
  const start = JSON.stringify(x.song().measures), key = `tonhoehe${Date.now()}`, ks0 = x.song().measures[0].ks;
  let n = 0;
  const d = x.dialog('Höher oder tiefer', `<p>Das ganze Lied rutscht nach oben oder unten, alle Stimmen gemeinsam. Praktisch, wenn es zum Singen zu hoch oder zu tief ist.</p>
    <div class="pitch"><button class="btn" type="button" data-n="-1">${ui('down')}Tiefer</button><output id="pn" aria-live="polite"></output><button class="btn" type="button" data-n="1">${ui('up')}Höher</button></div>
    <p id="pk" class="note"></p><div id="pr"></div><div class="btns"><button class="btn go" type="button" data-n="play"></button><button class="btn" type="button" data-n="0">Wie vorher</button></div>`, { cls: 'small' });
  const draw = () => {
    const s = x.song(), [a0, b0] = keyName(ks0), [a, b] = keyName(s.measures[0].ks), rows = s.parts.filter((p) => COMFORT[p.inst]).map((p) => {
      const r = rangeOf(s, p), [lo, hi] = COMFORT[p.inst], w = r && [r.lo.midi < lo && 'sehr tief', r.hi.midi > hi && 'sehr hoch'].filter(Boolean).join(' und ');
      return r ? `<tr${w ? ' class="bad"' : ''}><th scope="row">${esc(p.name)}</th><td>${r.lo.name} bis ${r.hi.name}</td><td>${w || 'gut zu singen'}</td></tr>` : '';
    }).join('');
    d.$('#pn').innerHTML = `<b>${n ? `${Math.abs(n)} ${Math.abs(n) === 1 ? 'Halbton' : 'Halbtöne'} ${n > 0 ? 'höher' : 'tiefer'}` : 'Wie vorher'}</b>`;
    d.$('#pk').textContent = n && Math.abs(n) % 12 ? `Aus ${a0} wird ${a}, aus ${b0} wird ${b}.` : `Tonart: ${a} oder ${b}.`;
    d.$('#pr').innerHTML = rows ? `<table class="ranges">${rows}</table>` : '';
    d.$('[data-n="-1"]').disabled = n <= -12; d.$('[data-n="1"]').disabled = n >= 12; d.$('[data-n="0"]').disabled = !n;
    d.$('[data-n=play]').innerHTML = x.player.playing || x.player.starting ? `${ui('stop')}Anhalten` : `${ui('play')}Anhören`;
  };
  d.body.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-n]')?.dataset.n;
    if (!k) return;
    if (k === 'play') { if (x.player.playing || x.player.starting) x.player.pause(); else { const p = x.play(); draw(); await p; } return draw(); }
    const to = +k ? Math.max(-12, Math.min(12, n + +k)) : 0;
    // Immer vom Anfang aus rechnen, dann stimmt die Schreibweise auch nach vielen Schritten
    const ok = x.edit((s) => { const was = s.measures; s.measures = JSON.parse(start); if (transpose(s, to)) return 'ja'; s.measures = was; return 'nein'; }, { key });
    if (ok === 'nein') x.toast('Weiter geht es nicht: Die Noten passen sonst nicht mehr aufs Blatt.'); else n = to;
    draw();
  });
  draw();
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
const CHOIR_INFO = { klar: 'je Stimme eine Person, nah und ohne Hall, gut zu verstehen', konzert: 'ausgebildete Stimmen, voll und rund', kirche: 'schlicht und verschmolzen, wenig Vibrato', kinder: 'helle, klare Kinderstimmen', jugend: 'junge, leichte Stimmen', frauen: 'nur Frauenstimmen, auch in den tiefen Lagen', maenner: 'nur Männerstimmen, auch in den hohen Lagen' };
export function choirDialog(x) {
  const c = choirOf(x.song()), d = x.dialog('Chor', '');
  d.body.innerHTML = `<h3>Welcher Chor singt?</h3><div class="rooms" data-set="k">${Object.entries(CHOIRS).map(([k, n]) => `<button type="button" data-v="${k}" aria-pressed="${k === c.k}"><b>${n}</b><small>${CHOIR_INFO[k]}</small></button>`).join('')}</div>
    <div id="size"${c.k === 'klar' ? ' hidden' : ''}>${range('n', 'Größe des ganzen Chors', c.n, 4, 100, count)}</div>
    <h3>Ohne Liedtext singen sie</h3>${chips(Object.entries(VOWELS), c.vow, 'vow')}
    ${range('vi', 'Vibrato', Math.round(c.vi * 100), 0, 100, pct)}${range('br', 'Atem', Math.round(c.br * 100), 0, 100, pct)}
    <div class="btns"><button class="btn go" type="button" id="probe">${ui('play')}Anhören</button></div>
    <p class="note">„Klare Stimmen“ kommen von einer freien deutschen Computerstimme, die von einem echten Sprecher gelernt hat. Ihre Laute bleiben, wie sie sind, dein Gerät ändert nur Tonhöhe und Länge. Ein Mensch singt freier, vor allem bei schnellen Stellen und sehr hohen Tönen.</p>
    <p class="note">In den Chören singen Aufnahmen echter Sängerinnen und Sänger. Töne auf Ah, Oh und Uh klingen dort am echtesten. Kinder- und Jugendchor entstehen aus Frauenstimmen, die kleiner und heller gemacht werden.</p>
    <p class="note">Solo, Duett, Trio und Quartett stellst du am Takt ein. Dort singt je Stimme nur eine Person.</p>`;
  wire(d, x, (s, k, v) => { const q = (s.choir = { ...choirOf(s), own: 1 }); q[k] = k === 'vi' || k === 'br' ? v / 100 : v; }, (k) => { if (k === 'k') d.$('#size').hidden = choirOf(x.song()).k === 'klar'; });
  // Ein Akkord mit den Chorstimmen des Lieds
  const chord = { soprano: 72, alto: 67, tenor: 64, basso: 48 };
  d.$('#probe').onclick = () => { const l = x.song().parts.filter((p) => chord[p.inst]); if (!l.length) return x.toast('Füge zuerst eine Chorstimme hinzu, zum Beispiel unter „Bühne“ mit „Ganzer Chor“.'); if (x.player.playing) x.player.pause(); Promise.all(l.map((p) => x.player.note(p, chord[p.inst], 2.5))).catch(() => x.toast('Die Chorstimmen konnten nicht geladen werden.', true)); };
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
export function fine(p, slider, song) {
  const own = INSTRUMENTS[p.inst].fam === 'streicher', chip = (k, on, t) => `<button type="button" data-x="${k}" aria-pressed="${on}">${t}</button>`;
  return `${slider('pan', (panOf(p) + 1) / 2, 'Links und rechts', 'Links', 'Rechts')}${slider('dep', depOf(p, song), 'Vorn und hinten', 'Vorn', 'Hinten')}${slider('lo', ((p.lo || 0) + 1) / 2, 'Bässe', 'Bässe', '')}${slider('hi', ((p.hi || 0) + 1) / 2, 'Höhen', 'Höhen', '')}` +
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
