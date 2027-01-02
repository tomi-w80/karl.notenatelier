// Karls Notenatelier: verbindet Partitur, Werkzeuge, Handschrift, Wiedergabe und Speicher.
import * as M from './model.js';
import * as store from './store.js';
import { layout, tickToX } from './layout.js';
import { cmds, defs, systemSvg } from './svg.js';
import { $, accIcon, confirmBox, dialog, dotIcon, esc, instIcon, menu, noteIcon, restIcon, signIcon, toast, trioIcon, ui } from './ui.js';
import { Player, choir, loadFor, loadInstrument, revOf, songMp3, songWav } from './audio.js';
import { Maestro, choirDialog, fine, pitchDialog, stageDialog, styleChips, techDialog, tempoDialog } from './pult.js';
import { ROOM, ROOMS } from './raum.js';
import { songXml } from './musicxml.js';
import { castPicker, familyGrid } from './cast.js';
import { Desk } from './conduct.js';
import { hasNet, loadNet, loadSigns } from './ink.js';
import { learn, loadOwn, recognize } from './recognize.js';
import { Keys } from './keys.js';
import { Practice, choose, firstTone } from './ueben.js';
import * as Spiel from './spiel.js';
import { hasText, isChoir, willSing } from './chor.js';
import { EXAMPLES, birdSong, choirSong, demoSong, rockSong } from './demo.js';
import { songPdf } from './pdf.js';
import { humDialog } from './werkstatt.js';
import { imagesOf, photoDialog } from './foto.js';
import { barTool } from './takte.js';
import { arrangeDialog } from './begleiter.js';
import { songMidi } from './midi.js';

const small = () => innerWidth < 620;
const clone = (o) => JSON.parse(JSON.stringify(o));
const REC_D = [1, 2, 4, 8, 16, 32];

let song = null, L = null, sel = null, cur = null, clip = null, marked = null;
let undo = [], redo = [], lastKey = null, scale = 10;
const tool = { mode: 'select', d: 4, dot: 0, tr: 0, acc: null, rest: false };
const player = new Player();
const el = { scroll: $('#scroll'), paper: $('#paper'), ink: $('#ink'), card: $('#card'), hint: $('#hint'), mixer: $('#mixer'), signs: $('#signs'), lyric: $('#lyric') };
const VERSION = '8.5';
let armed = null, conducting = false, hiddenParts = new Set();
document.body.insertAdjacentHTML('beforeend', defs());

// ================= Bearbeiten, Rückgängig, Speichern =================
// live: Die Klaviatur spielt gerade. Dann wird nur der betroffene Takt gezeichnet, alles andere wartet auf eine Spielpause.
function edit(fn, { key = null, silent = false, live = false } = {}) {
  const before = JSON.stringify(song);
  let r;
  try { r = fn(song); M.tidy(song); } catch (e) {
    song = JSON.parse(before);
    if (!e.full) throw e;
    toast(e.message, true);
    return undefined;
  }
  if (JSON.stringify(song) === before) return r;
  if (!key || key !== lastKey) { undo.push(before); if (undo.length > 120) undo.shift(); }
  lastKey = key;
  redo = [];
  if (live) soon(); else changed(silent);
  return r ?? true;
}
function changed(silent) {
  quiet();
  song.modified = Date.now();
  if (sel && !M.find(song, sel.id)) sel = null;
  player.setSong(song);
  save();
  if (!silent) render();
  buttons();
}
// ---------- Flüssig spielen: erst der Ton, dann die Noten, zuletzt Speichern und Wiedergabe ----------
let pend = null, bars = []; // pend: Änderungen der Klaviatur, die noch nicht überall angekommen sind. bars: Takte beim letzten Zeichnen
function soon(ids = []) {
  if (!pend) { pend = { ids: new Set(), at: performance.now() }; $('#b-undo').disabled = false; $('#b-redo').disabled = true; }
  ids.forEach((id) => pend.ids.add(id));
  song.modified = Date.now();
  dirty = true;
  if (sel && !M.find(song, sel.id)) sel = null;
  // Auf langsamen Geräten seltener zeichnen, damit zwischen zwei Bildern genug Zeit für die nächsten Töne bleibt
  pend.raf ||= setTimeout(() => { if (pend) { pend.raf = 0; const t = performance.now(); drawLive(); soon.next = performance.now() + Math.min(900, (performance.now() - t) * 5); } }, Math.max(12, (soon.next || 0) - performance.now()));
  clearTimeout(pend.timer);
  const wait = () => { if (pend) pend.timer = setTimeout(() => (taken?.held.size ? wait() : calm()), 900); };
  wait();
}
function drawLive() {
  const now = song.measures.map((m) => JSON.stringify(m)), same = now.length === bars.length;
  let a = 0, b = now.length - 1;
  while (a < now.length && now[a] === bars[a]) a++;
  if (same) while (b > a && now[b] === bars[b]) b--;
  if (!same || a < now.length) { render({ L, a: Math.min(a, now.length - 1), b }, now); } else marks();
  pend.ids.forEach((id) => evEls.get(id)?.forEach((g) => g.classList.add('fresh')));
  pend.ids.clear();
  toBar(Math.min(cur.mi, song.measures.length - 1), 'near');
  if (performance.now() - pend.at > 4000) { pend.at = performance.now(); store.saveDraft(song); }
}
function quiet() { if (!pend) return null; const p = pend; clearTimeout(p.timer); clearTimeout(p.raf); pend = null; return p; }
// Spielpause: Jetzt erfährt auch der Rest der App von den neuen Noten
function calm() {
  runKeys();
  if (pend?.raf) { clearTimeout(pend.raf); drawLive(); }
  if (!quiet()) return;
  player.setSong(song);
  save();
  buttons();
}
function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(song));
  song = JSON.parse(from.pop());
  lastKey = null;
  fixCursor();
  changed();
  drawMixer();
  if (!$('#keys').hidden) keys.draw();
}

let saveTimer = 0, dirty = false;
function save() {
  dirty = true;
  const ok = store.saveDraft(song);
  $('#saved').textContent = 'Speichert …';
  $('#saved').className = 'saved';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flush(ok), 350);
}
async function flush(draftOk = true) {
  if (!dirty) return;
  dirty = false;
  try { await store.put(clone(song)); if (!dirty) $('#saved').textContent = 'Gespeichert'; } catch (e) {
    console.warn(e);
    $('#saved').textContent = draftOk ? 'Notspeicher' : 'Nicht gespeichert';
    $('#saved').className = 'saved bad';
    toast('Der Browser lässt kein dauerhaftes Speichern zu (vielleicht ein privates Fenster). Sichere dein Lied unter „Export“ als Projektdatei.', true, 8000);
  }
}

// ================= Partitur zeichnen =================
let sysEls = [], evEls = new Map();
function render(was = null, now = null) {
  const draw = tool.mode === 'draw', avail = was ? 0 : el.scroll.clientWidth - (small() ? 12 : 64);
  const base = draw ? (small() ? 13 : innerWidth < 900 ? 15 : 17) : small() ? 8 : 10;
  if (!was) scale = base * (store.pref('zoom') || 1);
  const only = training() ? (practice.only ? new Set([practice.part]) : null) : hiddenParts.size && !conducting ? new Set(song.parts.filter((p) => !hiddenParts.has(p.id)).map((p) => p.id)) : null;
  const set = (o) => (was ? layout(song, was.L.o, was) : layout(song, { ...o, only, barNumbers: false }));
  bars = now || song.measures.map((m) => JSON.stringify(m));
  if (!was && conducting) { // so groß, dass die ganze Partitur auf den Schirm passt
    const H = el.scroll.clientHeight - 24;
    scale = Math.min(small() ? 9 : 13, H / 14);
    for (let i = 0; i < 5; i++) {
      L = set({ width: Math.max(40, avail / scale - 1.5), min: 9, top: 2.4 });
      const tall = Math.max(...L.systems.map((S) => S.h)) * scale;
      if (tall <= H || scale <= 3) break;
      scale = Math.max(3, scale * Math.max(0.5, Math.min(0.96, (H / tall) * 0.99)));
    }
  } else if (was) set(); else {
  const width = Math.max(26, avail / scale - 1.5);
  L = set({ width, min: draw ? Math.min(30, width * 0.6) : small() ? 13 : 11, maxBars: draw ? (width > 85 ? 3 : 2) : 0, gap: draw ? 3 : 0, top: 2.4, bottom: draw ? 3 : 0.5 });
  }
  el.scroll.classList.toggle('drawing', draw);
  const secs = M.sections(song);
  // Gerüst nur neu aufbauen, wenn sich Aufteilung oder Köpfe ändern
  const frame = JSON.stringify([L.systems.map((s) => [s.si, s.measures.map((m) => m.mi)]), secs, song.title, song.composer, song.tempo, player.loop, song.measures.length]);
  if (render.frame !== frame) {
    render.frame = frame;
    // Jeder Eintrag ist ein Element auf dem Blatt. Was gleich bleibt, wird nicht angefasst.
    const list = [`<div class="sheethead"><h1>${esc(song.title)}</h1>${song.composer ? `<p>${esc(song.composer)}</p>` : ''}</div>`];
    L.systems.forEach((S, k) => {
      const sec = secs[S.si];
      if (S.first) list.push(`<div class="sechead"><h2><button class="secname" type="button" data-sec="${S.si}">${esc(sec.name)}${ui('edit')}</button></h2>
        <button class="secbtn" type="button" data-loop="${S.si}" aria-pressed="${player.loop?.id === song.measures[sec.start].id}">${ui('loop')}Abschnitt wiederholen</button><button class="secbtn" type="button" data-copy="${S.si}">${ui('copy')}Abschnitt kopieren</button>${sec.tempo ? `<span class="secbtn">♩ = ${Math.round(sec.tempo)}</span>` : ''}</div>`);
      list.push(`<div class="system" data-k="${k}"><div class="art"></div>${S.measures.map((m) => `<button class="barnum" type="button" data-bar="${m.mi}" aria-label="Takt ${m.mi + 1} bearbeiten">${m.mi + 1}</button>`).join('')}</div>`);
      if (L.systems[k + 1]?.si !== S.si) list.push(`<div class="addrow"><button class="add" type="button" data-add="1" data-at="${sec.end}">${ui('plus')}Takt</button><button class="add" type="button" data-add="4" data-at="${sec.end}">${ui('plus')}Notenzeile (4 Takte)</button>${S.si === secs.length - 1 ? `<button class="add big" type="button" data-newsec="1">${ui('plus')}Abschnitt</button>` : ''}</div>`);
    });
    const old = was && render.list?.length === el.paper.children.length ? render.list : [], n = list.length, m = old.length;
    if (!m) el.paper.innerHTML = list.join('');
    else {
      let a = 0, z = 0;
      while (a < n && a < m && list[a] === old[a]) a++;
      while (z < n - a && z < m - a && list[n - 1 - z] === old[m - 1 - z]) z++;
      const box = document.createElement('template');
      box.innerHTML = list.slice(a, n - z).join('');
      [...el.paper.children].slice(a, m - z).forEach((e) => e.remove());
      el.paper.insertBefore(box.content, el.paper.children[a] || null);
    }
    render.list = list;
    const had = new Map(sysEls.map((E) => [E.div, E]));
    sysEls = [...el.paper.querySelectorAll('.system')].map((div) => had.get(div) || { div, art: $('.art', div), nums: [...div.querySelectorAll('.barnum')], html: '', ev: [] });
  }
  L.systems.forEach((S, k) => {
    const E = sysEls[k];
    if (was && E.S === S && E.rev === S.rev) return;
    E.S = S; E.rev = S.rev;
    const html = systemSvg(S, scale);
    if (E.html !== html) {
      E.html = html;
      E.art.innerHTML = html;
      E.ev = [...E.art.querySelectorAll('.ev')].flatMap((g) => g.dataset.id.split(' ').map((id) => [id, g]));
      E.div.style.height = `${S.h * scale}px`;
      E.div.style.containIntrinsicSize = `auto ${S.h * scale}px`;
      S.measures.forEach((m, i) => { E.nums[i].style.left = `${(m.x + 0.1) * scale}px`; E.nums[i].style.top = `${S.numY * scale - 4}px`; });
    }
  });
  evEls = new Map();
  for (const E of sysEls) for (const [id, g] of E.ev) { const a = evEls.get(id); if (a) a.push(g); else evEls.set(id, [g]); }
  tint();
  marks();
  showHead();
  if (!was || draw) drawInk();
  placeLyric();
}

function marks() {
  el.paper.querySelectorAll('.sel').forEach((e) => e.classList.remove('sel'));
  if (sel) evEls.get(sel.id)?.forEach((g) => { if (g.children.length && g.dataset.id === sel.id) g.classList.add('sel'); });
  $('.caret')?.remove();
  el.paper.querySelectorAll('.barnum.act').forEach((b) => b.classList.remove('act'));
  if (marked != null) el.paper.querySelector(`[data-bar="${marked}"]`)?.classList.add('act');
  const w = cur && !sel && !conducting && !training() && !lyr && tool.mode !== 'bars' && where(cur.mi, cur.sid);
  if (w && (tool.mode !== 'draw')) {
    const ev = w.S.events.filter((e) => e.mi === cur.mi && e.sid === cur.sid && !e.ghost), next = ev[cur.idx], last = ev[ev.length - 1];
    const x = next ? next.x - 0.7 : last ? Math.min(w.Ms.x + w.Ms.w - 0.4, last.x + last.w + 0.7) : w.Ms.cx + 0.6;
    const c = document.createElement('div');
    c.className = 'caret';
    Object.assign(c.style, { left: `${x * scale}px`, top: `${(w.st.y - 0.8) * scale}px`, height: `${5.6 * scale}px` });
    sysEls[w.k].div.append(c);
  }
  drawCard();
}
function where(mi, sid) {
  const k = L.systems.findIndex((S) => S.measures.some((m) => m.mi === mi));
  if (k < 0) return null;
  const S = L.systems[k], st = S.staves.find((s) => s.sid === sid);
  return st && { k, S, st, Ms: S.measures.find((m) => m.mi === mi) };
}
const fresh = (ids) => ids.forEach((id) => evEls.get(id)?.forEach((g) => { g.classList.remove('fresh'); void g.getBoundingClientRect(); g.classList.add('fresh'); }));

// Bildschirm → Partitur
function locate(cx, cy) {
  let best = null, bd = Infinity;
  sysEls.forEach((E, k) => { const r = E.div.getBoundingClientRect(), d = cy < r.top ? r.top - cy : cy > r.bottom ? cy - r.bottom : 0; if (d < bd) { bd = d; best = { k, r }; } });
  if (!best) return null;
  const S = L.systems[best.k], x = (cx - best.r.left) / scale, y = (cy - best.r.top) / scale;
  const st = S.staves.reduce((a, b) => (Math.abs(b.y + 2 - y) < Math.abs(a.y + 2 - y) ? b : a));
  const Ms = S.measures.find((m) => x < m.x + m.w) || S.measures[S.measures.length - 1];
  return { k: best.k, S, x, y, st, Ms, off: bd, inside: x > S.left && x < S.width + 2 };
}
const stepAt = (st, y) => M.CLEFS[st.clef].bottom + 8 - Math.round((y - st.y) * 2);
const lane = (p) => p.S.events.filter((e) => e.mi === p.Ms.mi && e.sid === p.st.sid && !e.ghost);
const midX = (e) => e.x + e.w / 2;
function hitNote(p, r = 0.95) {
  let best = null, bd = r * r;
  for (const e of p.S.events) {
    if (e.ghost) continue;
    const pts = e.rest ? [{ x: e.x, y: e.y, ni: null }] : e.heads;
    for (const h of pts) { const dx = Math.max(0, Math.abs(h.x + e.w / 2 - p.x) - 0.35), dy = Math.max(0, Math.abs(h.y - p.y) - (e.rest ? 0.8 : 0)), d = dx * dx + dy * dy; if (d < bd) { bd = d; best = { e, ni: h.ni, h }; } }
  }
  return best;
}
const hitMark = (p) => p.S.marks.filter((k) => p.x > k.x0 && p.x < k.x1 && p.y > k.y0 && p.y < k.y1 && k.kind !== 'sl').pop() || p.S.marks.find((k) => k.kind === 'sl' && p.x > k.x0 && p.x < k.x1 && p.y > k.y0 && p.y < k.y1);
const dropMark = (s, k) => { if (k.kind === 'dyn' || k.kind === 'tq') { const f = M.find(s, k.id); if (f) delete f.e[k.kind]; } else M.clearSpan(s, k.id, k.kind); };
const partOf = (sid) => song.parts.find((p) => p.staves.some((s) => s.id === sid));
const clefOf = (sid) => M.staffById(song, sid)?.clef;

function select(id, ni = null) {
  sel = id ? { id, ni } : null;
  const f = id && M.find(song, id);
  if (f) { cur = { mi: f.mi, sid: f.sid, idx: f.ei + 1 }; activePart(f.sid); }
  marks();
  buttons();
}
let actPart = null;
function activePart(sid) { if (actPart === sid) return; actPart = sid; drawMixer(); if (!$('#keys').hidden) keys.draw(); }
function fixCursor() {
  const st = M.allStaves(song);
  if (!cur || !st.some((s) => s.id === cur.sid)) cur = { mi: 0, sid: st[0].id, idx: 0 };
  cur.mi = Math.min(cur.mi, song.measures.length - 1);
  if (!st.some((s) => s.id === actPart)) actPart = cur.sid;
}
function hear(ev, sid, only) {
  if (player.playing || !ev || M.isRest(ev)) return;
  const p = partOf(sid), clef = clefOf(sid);
  for (const n of only ? [only] : ev.n) player.note(p, M.noteMidi(n, clef), Math.min(1.2, (M.evTicks(ev) / 480) * (60 / song.tempo))).catch(soundFail);
}
let failed = false;
const soundFail = (e) => { console.warn(e); if (!failed) toast('Die Instrumentenklänge konnten nicht geladen werden. Prüfe deine Internetverbindung.', true); failed = true; };

// ================= Noten setzen, verschieben, löschen =================
function newNote(m, sid, idx, s, acc = tool.acc) {
  const clef = clefOf(sid);
  if (clef === 'perc') return { s: M.drumAt(s).step, a: 0 };
  return acc == null ? { s, a: M.impliedAlter(m, sid, idx, s) } : { s, a: acc, ...(acc === 0 ? { f: true } : {}) };
}
function placeAt(p) {
  const evs = lane(p), sid = p.st.sid, s = Math.max(1, Math.min(68, stepAt(p.st, p.y))), near = evs.find((e) => Math.abs(midX(e) - p.x) < 1);
  const id = edit((song) => {
    const m = song.measures[p.Ms.mi];
    if (near && !near.rest && !tool.rest) { // Akkord
      const e = m.ev[sid][near.ei];
      M.addToChord(e, newNote(m, sid, near.ei, s));
      return e.id;
    }
    const idx = near ? near.ei : evs.filter((e) => midX(e) < p.x).length;
    const e = M.newEvent(tool.d, tool.dot, []);
    if (tool.tr) e.tr = 1;
    if (!tool.rest) e.n = [newNote(m, sid, idx, s)];
    return M.place(m, sid, idx, e, !!near?.rest).id;
  });
  if (typeof id !== 'string') return;
  const f = M.find(song, id);
  select(id, f.e.n.findIndex((n) => n.s === s));
  fresh([id]);
  hear(f.e, sid, f.e.n.find((n) => n.s === s));
}
function eraseAt(p) {
  const h = hitNote(p, 1.1);
  if (!h || (h.e.rest && !h.e.id)) { const k = hitMark(p); if (k) edit((s) => dropMark(s, k), { key: eraseAt.key }); return !!k; }
  edit((s) => { const f = M.find(s, h.e.id); M.removeNote(f.m, f.sid, f.ei, h.ni); }, { key: eraseAt.key });
  return true;
}
const withSel = (fn, o) => { const f = sel && M.find(song, sel.id); if (!f) return; edit((s) => { const g = M.find(s, sel.id); return fn(g, sel.ni != null ? g.e.n[sel.ni] : null); }, o); const g = sel && M.find(song, sel.id); if (g) { if (sel.ni != null && sel.ni >= g.e.n.length) sel.ni = g.e.n.length - 1; hear(g.e, g.sid, g.e.n[sel.ni]); } };
const setSelDur = (d, dot) => withSel((f) => M.setDuration(f.m, f.sid, f.ei, d ?? f.e.d, dot ?? f.e.dot));
const trioSel = () => withSel((f) => M.toggleTrio(f.m, f.sid, f.ei));
function setSelAcc(a) {
  withSel((f, n) => {
    const l = n ? [n] : f.e.n;
    if (clefOf(f.sid) === 'perc') return;
    const all = l.every((x) => x.a === a && (a || x.f));
    for (const x of l) { if (all) { delete x.f; x.a = M.keyAlter(f.m.ks, x.s); } else { x.a = a; if (a === 0) x.f = true; else delete x.f; } }
  });
}
function moveSel(d) {
  let to = null;
  withSel((f, n) => {
    const perc = clefOf(f.sid) === 'perc';
    for (const x of n ? [n] : f.e.n) {
      if (perc) { const all = M.DRUMS.map((q) => q.step).sort((a, b) => a - b), i = all.indexOf(M.drumAt(x.s).step) + Math.sign(d); x.s = all[Math.max(0, Math.min(all.length - 1, i))]; } else { x.s = Math.max(1, Math.min(68, x.s + d)); x.a = M.impliedAlter(f.m, f.sid, f.ei, x.s); delete x.f; }
      to = x;
    }
    f.e.n = f.e.n.filter((x, i, a) => a.findIndex((z) => z.s === x.s) === i);
    M.sortNotes(f.e);
    if (sel.ni != null) sel.ni = f.e.n.indexOf(to);
  }, { key: 'move' + sel?.id });
}
function deleteSel() {
  if (!sel) return;
  const f = M.find(song, sel.id), ni = sel.ni;
  if (!f) return;
  edit((s) => { const g = M.find(s, sel.id); M.removeNote(g.m, g.sid, g.ei, ni); });
  const l = song.measures[f.mi].ev[f.sid] || [], keep = l[f.ei];
  sel = null;
  cur = { mi: f.mi, sid: f.sid, idx: Math.min(f.ei + (keep && M.isRest(keep) ? 1 : 0), l.length) };
  marks();
  buttons();
}
function tieSel() {
  withSel((f, n) => {
    const l = n ? [n] : f.e.n, on = !l.every((x) => x.t), next = f.l[f.ei + 1] || song.measures[f.mi + 1]?.ev[f.sid]?.[0];
    if (on && !l.some((x) => next?.n.some((z) => z.s === x.s && z.a === x.a))) { toast('Ein Haltebogen verbindet zwei gleiche Töne. Setze zuerst den gleichen Ton direkt dahinter.', true); return; }
    for (const x of l) if (on) x.t = true; else delete x.t;
  });
}

// ================= Zeiger: Tippen, Ziehen =================
let drag = null, penSeen = 0;
el.scroll.addEventListener('touchstart', (e) => {
  if (e.target.closest('button') || conducting || training() || armed || lyr) return;
  if (tool.mode === 'draw') { if (e.cancelable) e.preventDefault(); return; }
  if (tool.mode === 'bars') { if (e.touches.length === 1 && e.cancelable && barTools.grabs()) e.preventDefault(); return; }
  if (e.touches.length === 1 && e.cancelable) { const p = locate(e.touches[0].clientX, e.touches[0].clientY); if (p && p.off < 4 && hitNote(p)) e.preventDefault(); }
}, { passive: false });

el.scroll.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button') || e.button > 0) return;
  if (e.pointerType === 'pen') penSeen = Date.now();
  if (conducting || training() || armed || lyr) { tapStart = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
  if (tool.mode === 'draw') return inkDown(e);
  if (tool.mode === 'bars') return barTools.down(e);
  const p = locate(e.clientX, e.clientY);
  if (!p) return;
  if (tool.mode === 'erase') { eraseAt.key = 'erase' + Date.now(); drag = { id: e.pointerId, erase: eraseAt(p) || e.pointerType !== 'touch', x: e.clientX, y: e.clientY }; return; }
  const h = p.off < 4 && hitNote(p, tool.mode === 'write' ? 0.62 : 0.95);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, p, h, snap: JSON.stringify(song) };
  if (h && h.e.id) { select(h.e.id, h.ni); try { el.scroll.setPointerCapture(e.pointerId); } catch { /* egal */ } }
});
el.scroll.addEventListener('pointermove', (e) => {
  if (conducting || training() || armed || lyr || tapStart) return;
  if (tool.mode === 'draw') return inkMove(e);
  if (tool.mode === 'bars') return barTools.move(e);
  if (!drag) return hover(e);
  if (e.pointerId !== drag.id) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 7) drag.moved = true;
  if (drag.erase) { const p = locate(e.clientX, e.clientY); if (p) eraseAt(p); return; }
  if (!drag.h || !drag.moved) return;
  dragNote(e, false);
});
// Tippen auf das Blatt, während ein Zeichen, der Liedtext oder das Dirigentenpult aktiv ist
let tapStart = null;
function tapped(e) {
  const p = locate(e.clientX, e.clientY);
  if (!p || p.off > 12) return;
  if (training()) { player.seek(player.C.starts[p.Ms.mi]); showHead(); return; }
  if (conducting) { const x = p.x, c = p.Ms.cols; let i = 0; while (i < c.length - 2 && c[i + 1][1] <= x) i++; player.seek(player.C.starts[p.Ms.mi] + c[i][0]); showHead(); return; }
  if (armed) return armTap(p);
  const h = hitNote(p, 1.6) || { e: p.S.events.filter((v) => !v.ghost && !v.rest && v.sid === p.st.sid).sort((a, b) => Math.abs(midX(a) - p.x) - Math.abs(midX(b) - p.x))[0] };
  if (h.e?.id && !h.e.rest) lyricAt(h.e.id);
}
const drop = (e) => {
  if (tapStart) { const t = tapStart; if (t.id === e.pointerId) { tapStart = null; if (e.type === 'pointerup' && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 14) tapped(e); } return; }
  if (tool.mode === 'draw') return inkUp(e);
  if (tool.mode === 'bars') return barTools.up(e);
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  if (d.h) { if (d.moved) dragNote(e, true); else { const f = M.find(song, d.h.e.id); if (f) hear(f.e, f.sid, f.e.n[d.h.ni]); } drag = null; return; }
  drag = null;
  if (d.moved || tool.mode === 'erase' || e.type === 'pointercancel') return;
  const p = d.p;
  if (p.off > 4 || !p.inside) return;
  const mk = tool.mode === 'select' && hitMark(p);
  if (mk) { select(mk.id); if (mk.kind === 'dyn') { sel.dyn = true; marks(); } return; }
  marked = null;
  if (tool.mode === 'write') return placeAt(p);
  sel = null;
  cur = { mi: p.Ms.mi, sid: p.st.sid, idx: lane(p).filter((x) => midX(x) < p.x).length };
  activePart(cur.sid);
  const x = p.S.events.filter((v) => v.mi === cur.mi && v.sid === cur.sid && !v.bar)[cur.idx];
  if (!player.playing) player.seek(player.C.starts[cur.mi] + Math.min(p.Ms.cap - 1, x ? x.t : 0));
  marks();
  showHead();
  buttons();
};
el.scroll.addEventListener('pointerup', drop);
el.scroll.addEventListener('pointercancel', drop);
el.scroll.addEventListener('pointerleave', () => $('.hover')?.remove());

function dragNote(e, done) {
  const d = drag, id = d.h.e.id, p = locate(e.clientX, e.clientY);
  if (e.type === 'pointercancel') { song = JSON.parse(d.snap); changed(); return; }
  if (!p) return;
  const before = JSON.parse(d.snap), src = M.find(before, id);
  if (!src) return;
  const dy = Math.round(((e.clientY - d.y) / scale) * 2), ni = d.h.ni, sideways = Math.abs(e.clientX - d.x) / scale > 1.6 || p.st.sid !== src.sid;
  const apply = (s) => {
    const f = M.find(s, id), only = ni != null && f.e.n.length > 1 && !sideways;
    let shiftBy = -dy;
    if (sideways && p.st.sid !== src.sid && !M.isRest(f.e)) shiftBy = stepAt(p.st, p.y) - f.e.n[ni ?? 0].s;
    for (const x of only ? [f.e.n[ni]] : f.e.n) {
      if (clefOf(p.st.sid) === 'perc') x.s = M.drumAt(x.s + shiftBy).step;
      else if (shiftBy) { x.s = Math.max(1, Math.min(68, x.s + shiftBy)); x.a = M.impliedAlter(f.m, f.sid, f.ei, x.s); delete x.f; }
    }
    const moved = f.e.n[ni];
    M.sortNotes(f.e);
    if (sel) sel.ni = ni == null ? null : f.e.n.indexOf(moved);
    if (!sideways) return;
    // Neuer Platz: Reihenfolge der übrigen Zeichen im Zieltakt
    const others = d.lane?.key === `${p.Ms.mi}/${p.st.sid}` ? d.lane.l : lane(p).filter((v) => v.id !== id).map((v) => ({ id: v.id, x: midX(v), rest: v.rest }));
    d.lane = { key: `${p.Ms.mi}/${p.st.sid}`, l: others };
    const same = src.mi === p.Ms.mi && src.sid === p.st.sid, ev = f.e;
    // Folgen im alten Takt noch Noten, bleibt dort eine Pause stehen, damit der Rhythmus stimmt
    if (ev.tr) { f.l[f.ei] = { ...M.newEvent(ev.d, 0), tr: 1 }; delete ev.tr; } // die Triole bleibt vollständig
    else if (!same && !M.isRest(ev) && f.l.slice(f.ei + 1).some((x) => !M.isRest(x))) f.l[f.ei] = M.newEvent(ev.d, ev.dot);
    else f.l.splice(f.ei, 1);
    const m2 = s.measures[p.Ms.mi], l2 = M.voice(m2, p.st.sid), on = others.find((o) => Math.abs(o.x - p.x) < 0.9);
    if (on && !on.rest && !M.isRest(ev)) { const t = l2.find((q) => q.id === on.id); ev.n.forEach((n) => M.addToChord(t, n)); if (sel) sel = { id: t.id, ni: null }; return; }
    const nx = others.find((o) => o.x > p.x), at = on ? l2.findIndex((q) => q.id === on.id) : nx ? l2.findIndex((q) => q.id === nx.id) : l2.length;
    M.place(m2, p.st.sid, at < 0 ? l2.length : at, ev, !!on?.rest);
  };
  if (!done) { // Vorschau: nur Tonhöhe sofort zeigen, seitlich folgt eine Marke
    const sig = `${dy}/${sideways ? p.Ms.mi + p.st.sid + lane(p).filter((v) => midX(v) < p.x).length : ''}`;
    if (sig === d.sig) return;
    d.sig = sig;
    song = JSON.parse(d.snap);
    if (!sideways && ni != null) { apply(song); render(); hear(M.find(song, id).e, src.sid, M.find(song, id).e.n[sel.ni]); } else { render(); if (sideways) { cur = { mi: p.Ms.mi, sid: p.st.sid, idx: lane(p).filter((v) => midX(v) < p.x).length }; const s = sel; sel = null; marks(); sel = s; } }
    return;
  }
  song = JSON.parse(d.snap);
  if (d.h.ni != null) sel = { id, ni: d.h.ni };
  edit((s) => { apply(s); });
  render();
  const f = sel && M.find(song, sel.id);
  if (f) { hear(f.e, f.sid); select(f.e.id, sel.ni); }
}

function hover(e) {
  $('.hover')?.remove();
  if (tool.mode !== 'write' || e.pointerType === 'touch' || e.target.closest('button')) return;
  const p = locate(e.clientX, e.clientY);
  if (!p || p.off > 0 || !p.inside || Math.abs(p.y - p.st.y - 2) > 6) return;
  const y = tool.rest ? 2 : Math.round((p.y - p.st.y) * 2) / 2, c = [];
  if (tool.rest) c.push(['g', { 1: 'restWhole', 2: 'restHalf', 4: 'restQuarter', 8: 'rest8th', 16: 'rest16th', 32: 'rest32nd' }[tool.d], p.x - 0.5, p.st.y + (tool.d === 1 ? 1 : 2), 1]);
  else {
    c.push(['g', tool.d === 1 ? 'noteheadWhole' : tool.d === 2 ? 'noteheadHalf' : 'noteheadBlack', p.x - 0.6, p.st.y + y, 1]);
    for (let l = -1; l >= y; l--) c.push(['l', p.x - 1, p.st.y + l, p.x + 1, p.st.y + l, 0.15]);
    for (let l = 5; l <= y; l++) c.push(['l', p.x - 1, p.st.y + l, p.x + 1, p.st.y + l, 0.15]);
  }
  const E = sysEls[p.k].div;
  E.insertAdjacentHTML('beforeend', `<svg class="hover" width="${p.S.width * scale}" height="${p.S.h * scale}" viewBox="0 0 ${p.S.width} ${p.S.h}">${cmds(c)}</svg>`);
  const h = E.lastElementChild;
  h.style.left = h.style.top = 0;
}

// ================= Handschrift =================
let strokes = [], live = new Map(), inkTimer = 0, pending = null, fading = [];
const g2 = el.ink.getContext('2d');
function inkDown(e) {
  const finger = e.pointerType === 'touch';
  live.set(e.pointerId, { x: e.clientX, y: e.clientY, finger });
  const fingers = [...live.values()].filter((v) => v.finger).length;
  if (finger && (penSeen > Date.now() - 6e5 || fingers > 1)) { // mit Stift: Finger verschieben das Blatt
    for (const v of live.values()) { v.pan = true; if (v.pts) { strokes = strokes.filter((s) => s !== v.pts); v.pts = null; } }
    drawInk();
    return;
  }
  try { el.scroll.setPointerCapture(e.pointerId); } catch { /* egal */ }
  clearTimeout(inkTimer);
  const pts = [[e.clientX, e.clientY + el.scroll.scrollTop]];
  pts.t = Date.now();
  live.get(e.pointerId).pts = pts;
  strokes.push(pts);
  drawInk();
}
function inkMove(e) {
  const v = live.get(e.pointerId);
  if (!v) return;
  if (v.pan) {
    const n = [...live.values()].filter((q) => q.pan).length;
    el.scroll.scrollTop -= (e.clientY - v.y) / n;
    el.scroll.scrollLeft -= (e.clientX - v.x) / n;
    v.x = e.clientX; v.y = e.clientY;
    return;
  }
  if (!v.pts) return;
  const ev = e.getCoalescedEvents?.() || [];
  for (const q of ev.length ? ev : [e]) { const p = [q.clientX, q.clientY + el.scroll.scrollTop], l = v.pts[v.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.8) v.pts.push(p); }
  drawInk();
}
function inkUp(e) {
  const v = live.get(e.pointerId);
  live.delete(e.pointerId);
  if (!v?.pts) return;
  if (e.type === 'pointercancel') { strokes = strokes.filter((s) => s !== v.pts); drawInk(); return; }
  clearTimeout(inkTimer);
  // Kurzer Tipp genau auf einen Notenkopf: auswählen statt zeichnen
  const s = v.pts, w = Math.max(...s.map((p) => p[0])) - Math.min(...s.map((p) => p[0])), h = Math.max(...s.map((p) => p[1])) - Math.min(...s.map((p) => p[1]));
  if (strokes.length === 1 && Math.max(w, h) < scale * 0.4 && Date.now() - s.t < 350) {
    const p = locate(s[0][0], s[0][1] - el.scroll.scrollTop), hit = p && hitNote(p, 0.4);
    if (hit?.e.id) { strokes = []; drawInk(); select(hit.e.id, hit.ni); const f = M.find(song, hit.e.id); hear(f.e, f.sid, f.e.n[hit.ni]); return; }
  }
  inkTimer = setTimeout(readInk, store.pref('delay') || 700);
}
function drawInk() {
  const c = el.ink, dpr = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = W * dpr; c.height = H * dpr; }
  g2.setTransform(dpr, 0, 0, dpr, 0, 0);
  g2.clearRect(0, 0, W, H);
  if (tool.mode !== 'draw') return;
  const r = c.getBoundingClientRect(), T = el.scroll.scrollTop;
  g2.lineCap = g2.lineJoin = 'round';
  g2.lineWidth = Math.max(2.4, scale * 0.17);
  const path = (s) => {
    g2.beginPath();
    g2.moveTo(s[0][0] - r.left, s[0][1] - r.top - T);
    if (s.length === 1) g2.lineTo(s[0][0] - r.left + 0.1, s[0][1] - r.top - T);
    for (let i = 1; i < s.length - 1; i++) g2.quadraticCurveTo(s[i][0] - r.left, s[i][1] - r.top - T, (s[i][0] + s[i + 1][0]) / 2 - r.left, (s[i][1] + s[i + 1][1]) / 2 - r.top - T);
    if (s.length > 1) g2.lineTo(s[s.length - 1][0] - r.left, s[s.length - 1][1] - r.top - T);
    g2.stroke();
  };
  const now = performance.now();
  fading = fading.filter((f) => f.until > now);
  for (const f of fading) { g2.globalAlpha = Math.min(1, (f.until - now) / f.ms); g2.strokeStyle = f.color; f.s.forEach(path); }
  g2.globalAlpha = 1;
  g2.strokeStyle = '#007a8a';
  pending?.ink.forEach(path);
  g2.strokeStyle = '#14314f';
  strokes.forEach(path);
  if (fading.length) requestAnimationFrame(drawInk);
}
el.scroll.addEventListener('scroll', () => { if (tool.mode === 'draw') drawInk(); }, { passive: true });

// Die Erkennung (160 KB) kommt nach. Wer schneller zeichnet, dessen Striche bleiben stehen, bis sie da ist.
let netLoad = null;
const needNet = () => (netLoad ??= Promise.all([import('./net.js'), import('./net2.js')]).then(([n, z]) => { loadNet(n.default); loadSigns(z.default); }).catch((e) => { netLoad = null; throw e; }));
function readInk() {
  if (!strokes.length || live.size && [...live.values()].some((v) => v.pts)) return;
  if (!hasNet()) {
    needNet().then(() => { clearTimeout(inkTimer); inkTimer = setTimeout(readInk, 50); }).catch(() => {
      toast('Die Handschrifterkennung konnte nicht geladen werden. Prüfe deine Internetverbindung, dann geht es weiter.', true);
      clearTimeout(inkTimer);
      inkTimer = setTimeout(readInk, 4000);
    });
    return;
  }
  const raw = strokes;
  strokes = [];
  const T = el.scroll.scrollTop, box = raw.flat(), cx = (Math.min(...box.map((p) => p[0])) + Math.max(...box.map((p) => p[0]))) / 2, cy = (Math.min(...box.map((p) => p[1])) + Math.max(...box.map((p) => p[1]))) / 2 - T;
  const P = locate(cx, cy), r = P && sysEls[P.k].div.getBoundingClientRect();
  const fail = (text) => { fading.push({ s: raw, until: performance.now() + 900, ms: 900, color: '#b3203a' }); drawInk(); toast(text, true); };
  if (!P || P.off > 60) return fail('Zeichne bitte direkt auf die Notenlinien.');
  const S = P.S, base = P.st.y, sp = raw.map((s) => s.map(([x, y]) => [(x - r.left) / scale, (y - T - r.top) / scale - base]));
  const inBox = (b) => S.events.filter((e) => !e.ghost && midX(e) > b.x0 - 0.2 && midX(e) < b.x1 + 0.2 && (e.rest ? e.y > base + b.y0 - 1 && e.y < base + b.y1 + 1 : e.heads.some((h) => h.y > base + b.y0 - 0.5 && h.y < base + b.y1 + 0.5)));
  const res = recognize(sp, (b) => inBox(b).length > 0 || marksIn(S, base, b).length > 0);
  const out = applyInk(res, S, base, inBox, raw);
  if (out.fail) fail(out.fail); else { fading.push({ s: raw, until: performance.now() + 260, ms: 260, color: '#14314f' }); drawInk(); }
  if (out.note) toast(out.note);
}

const marksIn = (S, base, b) => S.marks.filter((k) => k.x0 < b.x1 && k.x1 > b.x0 && k.y0 - base < b.y1 && k.y1 - base > b.y0);
// Lautstärke, Gabel, Bogen, Akzent, Fermate und Wiederholung an die passende Note oder den Takt setzen
const SIGN_TYPES = new Set(['dyn', 'wedge', 'arc', 'fermata', 'repeat']);
function applySign(song, r, S, base, fresh2) {
  const y = r.y + base, all = [...S.events.filter((e) => !e.ghost).map((e) => ({ id: e.id, sid: e.sid, x: midX(e), rest: e.rest, ys: e.rest ? [e.y] : e.heads.map((h) => h.y) })), ...fresh2].filter((e) => M.find(song, e.id));
  const near = (l, x) => l.reduce((a, b) => (!a || Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a), null);
  if (r.type === 'repeat') {
    const edge = (m) => (r.end ? m.x + m.w : m.x), m = S.measures.reduce((a, b) => (Math.abs(edge(b) - r.x) < Math.abs(edge(a) - r.x) ? b : a));
    if (r.end) song.measures[m.mi].re ??= 2; else song.measures[m.mi].rs = true;
    return { info: r.end ? `Wiederholung endet nach Takt ${m.mi + 1}.` : `Wiederholung beginnt bei Takt ${m.mi + 1}.` };
  }
  if (r.type === 'dyn' || r.type === 'wedge' && !(r.k === '>' && r.w < 2.6)) { // steht unter seiner Zeile, bei Gesang auch darüber
    const cost = (st) => (y > st.y + 4 ? y - st.y - 4 : y < st.y ? (st.y - y) * (st.ly ? 0.8 : 1.7) : 0), st = S.staves.reduce((a, b) => (cost(b) < cost(a) ? b : a)), l = all.filter((e) => e.sid === st.sid);
    if (!l.length) return { fail: 'Hier steht noch keine Note. Setze zuerst eine Note, dann die Lautstärke darunter.' };
    if (r.type === 'dyn') { const e = near(l, r.x); M.find(song, e.id).e.dyn = r.dyn; return { id: e.id, dyn: true, info: `${M.DYN_NAME[r.dyn]} (${r.dyn})` }; }
    const a = near(l, r.x0 + 0.4), b = near(l, r.x1 - 0.4);
    if (!spanIs(song, a.id, b.id, r.k)) M.setSpan(song, a.id, b.id, r.k);
    return { id: a.id, info: r.k === '<' ? 'Crescendo: lauter werden' : 'Decrescendo: leiser werden' };
  }
  const notes = all.filter((e) => !e.rest || r.type === 'fermata'), off = (e, yy) => Math.min(...e.ys.map((v) => Math.abs(v - yy)));
  if (r.type === 'arc') {
    const at = (x, yy) => notes.reduce((a, e) => { const d = Math.abs(e.x - x) + off(e, yy) * 0.45; return !a || d < a.d ? { e, d } : a; }, null)?.e;
    const a = at(r.x0, r.y0 + base), b = a && notes.filter((e) => e.sid === a.sid).reduce((q, e) => (!q || Math.abs(e.x - r.x1) < Math.abs(q.x - r.x1) ? e : q), null);
    if (!a || a === b) return { fail: 'Zeichne den Bogen von einer Note bis zu einer anderen.' };
    const line = M.lineOf(song, a.sid), i = line.findIndex((x) => x.e.id === a.id), j = line.findIndex((x) => x.e.id === b.id), A = line[Math.min(i, j)].e, B = line[Math.max(i, j)].e;
    const same = Math.abs(i - j) === 1 && A.n.filter((n) => B.n.some((z) => z.s === n.s && z.a === n.a));
    if (same && same.length) { same.forEach((n) => { n.t = true; }); return { id: A.id, info: 'Haltebogen: Beide Noten klingen als eine.' }; }
    if (!spanIs(song, A.id, B.id, 'sl')) M.setSpan(song, A.id, B.id, 'sl');
    return { id: A.id, info: 'Bindebogen: legato, also gebunden spielen' };
  }
  const best = notes.map((e) => ({ e, d: Math.abs(e.x - r.x) * 1.4 + off(e, y) * 0.5 })).sort((a, b) => a.d - b.d)[0];
  if (!best || Math.abs(best.e.x - r.x) > 2.5) return { fail: 'Zeichne das Zeichen direkt über oder unter eine Note.' };
  const e = M.find(song, best.e.id).e, k = r.type === 'fermata' ? 'fe' : 'ac';
  if (!M.hasArt(e, k)) M.toggleArt(e, k);
  return { id: e.id, info: `${M.ARTS[k]} gesetzt.` };
}
const spanIs = (song, a, b, k) => { const l = M.lineOf(song, M.find(song, a).sid), kind = k === 'sl' ? 'sl' : 'hp'; return M.pairs(l, kind).some(([i, j]) => l[i].e.id === a && l[j].e.id === b && (k === 'sl' || l[i].e.hp === k)); };

// Erkannte Zeichen in die Partitur übernehmen
function applyInk(res, S, base, inBox, raw) {
  let last = null, failText = null, info = null;
  const added = [], new2 = [], cyOf = (r) => { const y = r.strokes.flat().map((p) => p[1]); return (Math.min(...y) + Math.max(...y)) / 2; };
  edit((song) => {
    for (const r of res) {
      if (SIGN_TYPES.has(r.type)) {
        const z = applySign(song, r, S, base, new2);
        if (z.fail) failText = z.fail;
        if (z.info) info = z.info;
        if (z.id) { last = { id: z.id, ni: null, r: null, sign: z.dyn ? r : null }; added.push(z.id); }
        continue;
      }
      const st = r.strokes ? S.staves.reduce((a, b) => (Math.abs(b.y + 2 - base - cyOf(r)) < Math.abs(a.y + 2 - base - cyOf(r)) ? b : a)) : S.staves.find((s) => s.y === base);
      const Ms = S.measures.find((m) => r.x < m.x + m.w) || S.measures[S.measures.length - 1], m = song.measures[Ms.mi], sid = st.sid;
      const evs = S.events.filter((e) => e.mi === Ms.mi && e.sid === sid && !e.ghost && M.find(song, e.id)), stepOf = (y) => stepAt(st, y + base);
      const clef = clefOf(sid);
      try {
        if (r.type === 'erase') { for (const e of inBox(r.box)) { const f = M.find(song, e.id); if (f) M.removeEvent(f.m, f.sid, f.ei); } if (!inBox(r.box).length) for (const k of marksIn(S, base, r.box)) dropMark(song, k); last = null; continue; }
        if (r.type === 'note' || r.type === 'rest') {
          let d = r.d, near = evs.find((e) => Math.abs(midX(e) - r.x) < (r.stemless ? 1.3 : 1.05));
          if (r.cls === 'restWH') d = cyOf(r) + base - st.y < 1.5 ? 1 : 2;
          if (r.type === 'note') {
            const heads = r.heads.map((h) => {
              const s = Math.max(1, Math.min(68, stepOf(h.y)));
              const hit = pending && pending.sid === sid && r.x - pending.x > -0.3 && r.x - pending.x < 6 && Math.abs(s - pending.s) <= 2;
              const n = newNote(m, sid, near ? near.ei : evs.filter((e) => midX(e) < r.x).length, s, hit ? pending.a : null);
              if (hit) pending = null;
              return n;
            });
            if (near && !near.rest) {
              const f = M.find(song, near.id), same = f.e.n.length === 1 && f.e.n[0].s === heads[0].s && heads.length === 1;
              if (same && !r.solid) M.setDuration(f.m, sid, f.ei, d, r.dot); else heads.forEach((n) => M.addToChord(f.e, n));
              last = { id: f.e.id, ni: f.e.n.findIndex((n) => n.s === heads[0].s), r };
              added.push(f.e.id);
              continue;
            }
            const e = M.newEvent(d, d === 32 ? 0 : r.dot, heads);
            M.sortNotes(e);
            if (r.stacc) M.toggleArt(e, 'st');
            put(song, m, sid, evs, r, e, near);
            new2.push({ id: e.id, sid, x: r.x, ys: r.heads.map((h) => h.y + base) });
            last = { id: e.id, ni: heads.length > 1 ? null : 0, r };
            added.push(e.id);
          } else {
            if (near && !near.rest) near = null;
            const e = put(song, m, sid, evs, r, M.newEvent(d, d === 32 ? 0 : r.dot), near);
            last = { id: e.id, ni: null, r };
            added.push(e.id);
          }
        } else if (r.type === 'acc') {
          const s = stepOf(r.y), c = evs.filter((e) => !e.rest && e.x - r.x > -0.4 && e.x - r.x < 4.5).flatMap((e) => e.heads.map((h) => ({ e, h, d: Math.abs(h.y - base - r.y) * 1.5 + Math.abs(e.x - r.x) * 0.4 }))).filter((q) => Math.abs(q.h.y - base - r.y) < 1.3).sort((a, b) => a.d - b.d)[0];
          if (clef === 'perc') { failText = 'Beim Schlagzeug gibt es keine Vorzeichen.'; continue; }
          if (c) { const f = M.find(song, c.e.id), n = f.e.n[c.h.ni]; n.a = r.a; if (r.a === 0) n.f = true; else delete n.f; last = { id: c.e.id, ni: c.h.ni, r: null }; added.push(c.e.id); } else {
            const last2 = res[res.indexOf(r) + 1];
            pending = { sid, x: r.x, s, a: r.a, ink: last2 ? [] : raw };
            if (!last2) info = 'Vorzeichen erkannt. Zeichne jetzt die Note rechts daneben.';
          }
        } else if (r.type === 'dot') {
          const over = evs.filter((e) => !e.rest && Math.abs(midX(e) - r.x) < 0.85).sort((a, b) => Math.abs(midX(a) - r.x) - Math.abs(midX(b) - r.x))[0], away = over && Math.min(...over.heads.map((h) => Math.abs(h.y - base - r.y)));
          if (over && away > 0.55 && away < 5) { const f = M.find(song, over.id); if (!M.hasArt(f.e, 'st')) M.toggleArt(f.e, 'st'); last = { id: over.id, ni: null, r: null }; added.push(over.id); info = 'Staccato: kurz gespielt'; continue; }
          const c = evs.filter((e) => midX(e) < r.x && r.x - midX(e) < 3.4).pop();
          if (c && Math.min(...(c.rest ? [Math.abs(c.y - base - r.y)] : c.heads.map((h) => Math.abs(h.y - base - r.y)))) < 1.3) { const f = M.find(song, c.id); M.setDuration(f.m, sid, f.ei, f.e.d, 1); last = { id: c.id, ni: null, r: null }; added.push(c.id); }
        } else if (r.type === 'bar') { M.insertMeasures(song, Ms.mi + 1, 1); info = `Takt ${Ms.mi + 2} eingefügt.`; } else if (r.type === 'clef' && r.p > 0.6 && clef !== 'perc') { setClef(song, sid, r.clef); info = `${M.CLEFS[r.clef].name} gesetzt.`; } else if (r.type === 'time' && r.p > 0.6 && M.TIMES.includes(r.ts.join('/'))) { M.setTime(song, r.ts, Ms.mi); info = `${r.ts.join('/')}-Takt ab Takt ${Ms.mi + 1}.`; } else failText = 'Das Zeichen war nicht eindeutig. Zeichne es bitte noch einmal, etwas größer.';
      } catch (e) { if (!e.full) throw e; failText = e.message; }
    }
  });
  if (pending && res.some((r) => r.type === 'note') && !pending.ink.length) pending = null;
  if (last && M.find(song, last.id)) {
    lastInk = last.sign ? { id: last.id, strokes: last.sign.strokes, dyn: last.sign.dyn } : last.r && added.length === 1 ? { id: last.id, strokes: last.r.strokes, y: last.r.heads?.[0]?.y } : null;
    select(last.id, last.ni);
    if (last.sign) { sel.dyn = true; marks(); }
    const f = M.find(song, last.id);
    hear(f.e, f.sid);
    fresh(added);
  } else { sel = null; marks(); }
  return { fail: failText, note: info };
}
let lastInk = null;
function put(song, m, sid, evs, r, e, near) {
  const l = M.voice(m, sid);
  if (near?.rest) { const i = l.findIndex((q) => q.id === near.id); if (i >= 0) return M.place(m, sid, i, e, true); }
  const nx = evs.find((q) => midX(q) > r.x), i = nx ? l.findIndex((q) => q.id === nx.id) : l.length;
  return M.place(m, sid, i < 0 ? l.length : i, e);
}
function setClef(song, sid, clef) {
  const p = song.parts.find((q) => q.staves.some((s) => s.id === sid)), st = p.staves.find((s) => s.id === sid), d = ((M.CLEFS[st.clef].shift - M.CLEFS[clef].shift) / 12) * 7;
  if (d) for (const m of song.measures) for (const e of m.ev[sid] || []) for (const n of e.n) n.s += d;
  st.clef = clef;
}

// ================= Karte: auswählen und korrigieren =================
const CLS = { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: 'sixteenth', 32: 'thirtysecond' }, CLSR = { 1: 'restWH', 2: 'restWH', 4: 'restQ', 8: 'rest8', 16: 'rest16', 32: 'rest32' };
function drawCard() {
  if (tool.mode === 'bars' && !conducting && !training() && !armed && !lyr) return barTools.draw();
  el.paper.querySelectorAll('.tk').forEach((d) => d.remove());
  const f = sel && !conducting && !training() && !armed && !lyr && M.find(song, sel.id), c = el.card;
  if (f && sel.dyn) { // Lautstärke gewählt oder gerade gezeichnet
    el.hint.hidden = true;
    c.innerHTML = `<div class="what">${f.e.dyn ? esc(M.DYN_NAME[f.e.dyn].split(',')[0]) : 'Lautstärke'}<small>${f.e.dyn ? esc(M.DYN_NAME[f.e.dyn].split(', ')[1]) : 'keine Angabe'}</small></div>${Object.keys(M.DYNAMICS).map((k) => `<button class="val wide" type="button" data-dyn="${k}" aria-pressed="${f.e.dyn === k}" aria-label="${M.DYN_NAME[k]}">${signIcon(k)}</button>`).join('')}<i class="sep"></i><button class="tb del" type="button" data-dyn="" aria-label="Lautstärke entfernen">${ui('trash')}</button>`;
    c.hidden = false;
    c.dataset.id = '';
    return;
  }
  if (f) el.hint.hidden = true;
  if (!f) { c.hidden = true; c.innerHTML = ''; return; }
  const n = sel.ni != null ? f.e.n[sel.ni] : null, clef = clefOf(f.sid), rest = M.isRest(f.e), one = n && f.e.n.length > 1 ? { ...f.e, n: [n] } : f.e;
  const [a, b] = M.evName(one, clef).match(/^(.*?)(?: (\S+\d(?: \+ .*)?|[^ ]*))?$/).slice(1), perc = clef === 'perc';
  const val = (d, r) => `<button class="val" type="button" data-v="${d}" data-r="${r ? 1 : ''}" aria-pressed="${f.e.d === d && rest === !!r}" aria-label="${M.evName(r ? { d, dot: 0, n: [] } : { d, dot: 0, n: [{ s: 28, a: 0 }] }, 'treble').replace(/ C4$/, '')}">${r ? restIcon(d) : noteIcon(d)}</button>`;
  const scroll = c.scrollLeft, was = c.dataset.id;
  c.innerHTML = `<div class="what">${rest ? esc(M.evName(f.e, clef)) : perc ? esc(M.noteName(n || f.e.n[0], clef)) : esc(b || a)}<small>${rest ? 'antippen zum Ändern' : perc ? esc(M.DUR_NAME[f.e.d]) : esc(a)}</small></div>
    ${rest ? '' : `<button class="tb" type="button" data-c="up" aria-label="Höher">${ui('up')}</button><button class="tb" type="button" data-c="down" aria-label="Tiefer">${ui('down')}</button>`}<button class="tb del" type="button" data-c="del" aria-label="Löschen">${ui('trash')}</button><i class="sep"></i>
    ${[1, 2, 4, 8, 16].map((d) => val(d)).join('')}<i class="sep"></i>${[1, 2, 4, 8, 16].map((d) => val(d, 1)).join('')}<i class="sep"></i>
    <button class="val" type="button" data-c="dot" aria-pressed="${!!f.e.dot}" aria-label="Punktiert">${dotIcon()}</button><button class="val wide" type="button" data-c="trio" aria-pressed="${!!f.e.tr}" aria-label="Triole">${trioIcon()}</button>
    ${rest ? '' : `${perc ? '' : [1, -1, 0].map((x) => `<button class="val" type="button" data-a="${x}" aria-pressed="${n ? n.a === x && (x !== 0 || !!n.f) : false}" aria-label="${{ 1: 'Kreuz', '-1': 'B', 0: 'Auflösungszeichen' }[x]}">${accIcon(x)}</button>`).join('')}<button class="tb" type="button" data-c="tie" aria-pressed="${!!(n || f.e.n[0]).t}" aria-label="Haltebogen">${ui('tie')}</button>`}<button class="val wide" type="button" data-c="signs" aria-label="Zeichen: Lautstärke, Staccato, Bögen">${signIcon('mf')}</button>`;
  c.hidden = false;
  c.dataset.id = sel.id;
  if (was === sel.id) c.scrollLeft = scroll; else c.scrollLeft = 0;
}
el.card.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !sel) return;
  if (b.dataset.dyn !== undefined) {
    const k = b.dataset.dyn, id = sel.id;
    if (lastInk?.id === id && lastInk.dyn && k && k !== lastInk.dyn) { store.pref('own', learn(lastInk.strokes, 'd:' + k)); lastInk.dyn = k; toast('Korrigiert. Die Erkennung merkt sich deine Handschrift.'); }
    edit((s) => { const e = M.find(s, id).e; if (k) e.dyn = k; else delete e.dyn; });
    if (!k) sel = null;
    marks();
    buttons();
    return;
  }
  if (b.dataset.v) {
    const d = +b.dataset.v, r = !!b.dataset.r, id = sel.id;
    if (lastInk?.id === id) { // aus der Korrektur lernen
      store.pref('own', learn(lastInk.strokes, r ? CLSR[d] : CLS[d]));
      toast('Korrigiert. Die Erkennung merkt sich deine Handschrift.');
    }
    withSel((f) => {
      M.setDuration(f.m, f.sid, f.ei, d, f.e.dot && d !== 32);
      if (r) { f.e.n = []; sel.ni = null; } else if (M.isRest(f.e)) { const y = lastInk?.id === id ? lastInk.y ?? 2 : 2, s = M.CLEFS[clefOf(f.sid)].bottom + 8 - Math.round(y * 2); f.e.n = [newNote(f.m, f.sid, f.ei, s, null)]; sel.ni = 0; }
    });
    marks();
  } else if (b.dataset.a) setSelAcc(+b.dataset.a);
  else ({ up: () => moveSel(1), down: () => moveSel(-1), del: deleteSel, dot: () => setSelDur(null, M.find(song, sel.id).e.dot ? 0 : 1), trio: trioSel, tie: tieSel, signs: () => showSigns(el.signs.hidden) })[b.dataset.c]?.();
});

// ================= Werkzeugleiste =================
const MODES = [['select', 'hand', 'Auswählen'], ['write', 'note', 'Setzen'], ['draw', 'pen', 'Handschrift'], ['erase', 'erase', 'Radieren'], ['bars', 'copy', 'Kopieren']];
const HINTS = { draw: 'Zeichne Noten mit Stift oder Finger auf die Linien. Zwei Finger verschieben das Blatt.', write: 'Tippe auf die Linien, um eine Note zu setzen. Über oder unter einer Note entsteht ein Akkord.', erase: 'Tippe auf Noten oder ziehe darüber, um sie zu löschen.' };
// Auf schmalen Bildschirmen liegt die Instrumentenliste über dem Blatt und geht beim Schreiben zu
const overlay = matchMedia('(max-width: 860px)');
const shutOverlay = () => { if (overlay.matches) el.mixer.classList.add('shut'); };
overlay.addEventListener('change', () => { shutOverlay(); if (!overlay.matches && store.pref('mixer') !== false) el.mixer.classList.remove('shut'); });
el.scroll.addEventListener('pointerdown', (e) => { if (overlay.matches && !el.mixer.classList.contains('shut')) { e.stopImmediatePropagation(); e.preventDefault(); shutOverlay(); } }, { capture: true });
function setMode(m) {
  shutOverlay();
  disarm();
  endLyric();
  if (tool.mode === m) return;
  if (strokes.length) readInk();
  strokes = [];
  const top = centerBar();
  tool.mode = m;
  barTools.reset();
  pending = null;
  if (m === 'draw' && !hasNet()) needNet().catch(() => {});
  sel = null;
  render();
  if (top != null) toBar(top);
  buttons();
  clearTimeout(setMode.t);
  el.hint.textContent = HINTS[m] || '';
  el.hint.hidden = !HINTS[m];
  if (m === 'bars') return drawCard();
  setMode.t = setTimeout(() => { el.hint.hidden = true; }, 6000);
}
// Beim Vergrößern denselben Takt im Blick behalten
function centerBar() {
  const r = el.scroll.getBoundingClientRect();
  const k = sysEls.findIndex((E) => E.div.getBoundingClientRect().bottom > r.top + 60);
  return k >= 0 ? L.systems[k].measures[0].mi : null;
}
function toBar(mi, block = 'start') {
  const k = L.systems.findIndex((S) => S.measures.some((m) => m.mi === mi));
  if (k < 0) return;
  if (k === 0 && block === 'start') { el.scroll.scrollTop = 0; return; }
  const r = sysEls[k].div.getBoundingClientRect(), s = el.scroll.getBoundingClientRect();
  if (training() && r.height > s.height - 40) { // Passt nicht alles auf den Schirm, zählt die eigene Stimme
    const mine = L.systems[k].staves.filter((x) => myPart()?.staves.some((y) => y.id === x.sid)), y = mine.length ? r.top + (Math.min(...mine.map((x) => x.y)) + 2) * scale : r.top;
    if (Math.abs(y - s.top - s.height * 0.45) > s.height * 0.22) el.scroll.scrollBy({ top: y - s.top - s.height * 0.45, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }
  if (block === 'near' && r.top >= s.top && r.bottom <= s.bottom - 20) return;
  el.scroll.scrollBy({ top: r.top - s.top - (block === 'lead' ? 20 : 50), behavior: block !== 'start' && !lyr && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
}
function buildTools() {
  $('#modes').innerHTML = MODES.map(([k, i, t]) => `<button type="button" data-mode="${k}" title="${t}" aria-label="${t}">${ui(i)}<span>${t}</span></button>`).join('');
  $('#values').innerHTML = REC_D.map((d, i) => `<button class="val" type="button" data-d="${d}" title="${M.DUR_NAME[d]} (${i + 1})" aria-label="${M.DUR_NAME[d]}">${noteIcon(d)}</button>`).join('');
  $('#mods').innerHTML = `<button class="val" type="button" id="m-dot" title="Punktiert (.)" aria-label="Punktiert">${dotIcon()}</button><button class="val wide" type="button" id="m-trio" title="Triole: drei Noten in der Zeit von zweien (T)" aria-label="Triole">${trioIcon()}</button><button class="val" type="button" id="m-rest" title="Pause (R)" aria-label="Pause">${restIcon(4)}</button>${[1, -1, 0].map((a) => `<button class="val" type="button" data-acc="${a}" title="${{ 1: 'Kreuz', '-1': 'B', 0: 'Auflösungszeichen' }[a]}" aria-label="${{ 1: 'Kreuz', '-1': 'B', 0: 'Auflösungszeichen' }[a]}">${accIcon(a)}</button>`).join('')}<button class="tb" type="button" id="m-tie" title="Haltebogen" aria-label="Haltebogen">${ui('tie')}</button>`;
  $('#more').innerHTML = `<button class="tb" type="button" id="m-signs" title="Zeichen: Lautstärke, Bögen, Wiederholung, Text" aria-label="Zeichen">${signIcon('mf')}<span>Zeichen</span></button>`;
  const sb = (k, t, html = signIcon(k)) => `<button class="val wide" type="button" data-sign="${k}" title="${t}" aria-label="${t}">${html}</button>`;
  el.signs.innerHTML = `<div class="grp">${Object.keys(M.DYNAMICS).map((k) => sb(k, M.DYN_NAME[k])).join('')}${sb('<', 'Crescendo, lauter werden')}${sb('>', 'Decrescendo, leiser werden')}</div>
    <div class="grp">${sb('st', 'Staccato, kurz')}${sb('te', 'Tenuto, breit und voll ausgehalten')}${sb('ac', 'Akzent, betont')}${sb('fe', 'Fermate, aushalten')}${sb('sl', 'Bindebogen, legato', ui('slur'))}${sb('tie', 'Haltebogen, zwei gleiche Töne verbinden', ui('tie'))}</div>
    <div class="grp">${sb('rs', 'Wiederholung beginnt')}${sb('re', 'Wiederholung endet')}${sb('v1', '1. Klammer')}${sb('v2', '2. Klammer')}</div>
    <div class="grp"><button class="tb" type="button" data-sign="tq" title="Zupfen, Tremolo, Dämpfer">${ui('tune')}Spieltechnik</button><button class="tb" type="button" data-sign="tp" title="Tempowechsel">${ui('metro')}Tempo</button></div>
    <div class="grp"><button class="tb" type="button" data-sign="key" title="Tonart">${accIcon(1)}Tonart</button><button class="tb" type="button" data-sign="ens" title="Solo, Duett, Trio, Quartett, Tutti">${ui('cast')}Solo bis Tutti</button><button class="tb" type="button" data-sign="ly" title="Liedtext unter die Noten schreiben">${ui('lyric')}Liedtext</button></div>`;
  el.signs.addEventListener('click', (e) => { const b = e.target.closest('[data-sign]'); if (b) useSign(b.dataset.sign); });
  $('#zoom').innerHTML = `<button class="tb" type="button" id="z-out" aria-label="Kleiner">${ui('minus')}</button><span class="zoomv" id="z-val"></span><button class="tb" type="button" id="z-in" aria-label="Größer">${ui('plus')}</button>`;
  $('.tools').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const onSel = sel && (tool.mode === 'select' || tool.mode === 'draw');
    if (b.id === 'm-signs') return showSigns(el.signs.hidden);
    if (b.dataset.mode) { if (b.dataset.mode === tool.mode) { disarm(); endLyric(); } return setMode(b.dataset.mode); }
    if (b.dataset.d) setValue(+b.dataset.d);
    else if (b.id === 'm-dot') { if (onSel) setSelDur(null, M.find(song, sel.id).e.dot ? 0 : 1); else { tool.dot = tool.dot ? 0 : 1; tool.tr = 0; } if (!onSel) toWrite(); } else if (b.id === 'm-trio') { if (onSel) trioSel(); else { tool.tr = tool.tr ? 0 : 1; tool.dot = 0; if (tool.tr && ![2, 4, 8, 16].includes(tool.d)) tool.d = 8; toWrite(); } } else if (b.id === 'm-rest') { tool.rest = !tool.rest; toWrite(); } else if (b.dataset.acc) { const a = +b.dataset.acc; if (onSel && !M.isRest(M.find(song, sel.id).e)) setSelAcc(a); else { tool.acc = tool.acc === a ? null : a; toWrite(); } } else if (b.id === 'm-tie') { if (sel) tieSel(); else toast('Wähle zuerst eine Note aus. Der Haltebogen verbindet sie mit dem nächsten gleichen Ton.'); } else if (b.id === 'z-in' || b.id === 'z-out') { store.pref('zoom', Math.max(0.6, Math.min(2.2, Math.round(((store.pref('zoom') || 1) + (b.id === 'z-in' ? 0.1 : -0.1)) * 10) / 10))); const k = centerBar(); render(); if (k != null) toBar(k); }
    buttons();
    if (!$('#keys').hidden && b.dataset.d) keys.draw();
  });
}
// Was die Klang-Dialoge aus pult.js brauchen
const ctx = { act: () => actPart, cur: () => cur, soundFail, playAt: (t) => play(t), band: (o) => arrangeDialog(ctx, 'band', o), goto(mi, sid) { sel = null; actPart = sid; cur = { mi: Math.min(mi, song.measures.length - 1), sid, idx: 0 }; fixCursor(); drawMixer(); marks(); buttons(); toBar(cur.mi, 'near'); }, song: () => song, open: (s) => openSong(s, { fresh: true }), edit, structure, dialog, confirmBox, toast, player, play: () => play(), done: () => { drawMixer(); buttons(); }, after(id) { buttons(); const f = M.find(song, id); if (f && !M.isRest(f.e)) hear(f.e, f.sid); }, hear: (p) => player.note(p, p.inst === 'drums' ? 38 : 12 * (M.INSTRUMENTS[p.inst].oct + 1) + 7, 0.6).catch(soundFail) };

// ================= Zeichen: Lautstärke, Artikulation, Bögen, Wiederholung =================
function showSigns(on) { el.signs.hidden = !on; store.pref('signs', on); if (!on) { disarm(); endLyric(); } buttons(); }
function hint(text) { clearTimeout(setMode.t); el.hint.textContent = text; el.hint.hidden = !text; }
// Werkzeug „Kopieren“
const barTools = barTool({ song: () => song, view: () => ({ L, scale, sysEls }), mode: () => tool.mode, free: () => !conducting && !training() && !armed && !lyr, pref: (k, v) => store.pref('takte-' + k, v), paper: el.paper, scroll: el.scroll, card: el.card, locate, edit, fresh, toast, dialog, hint, at(mi, sid) { cur = { mi, sid, idx: 0 }; activePart(sid); if (!player.playing) { player.seek(player.C.starts[mi]); showHead(); } buttons(); } });
function disarm() { if (!armed) return; armed = null; hint(''); marks(); buttons(); }
const BAR_SIGNS = ['rs', 're', 'v1', 'v2'], SPANS = { '<': 'die Gabel', '>': 'die Gabel', sl: 'den Bogen' };
function useSign(k) {
  if (armed?.k === k) return disarm();
  armed = null;
  if (k !== 'ly') endLyric();
  const f = sel && M.find(song, sel.id), id = f?.e.id, mi = f?.mi ?? cur.mi;
  if (k === 'key') return keyDialog(mi);
  if (k === 'ens') return ensembleDialog(mi);
  if (k === 'tp') return tempoDialog(ctx, mi);
  if (k === 'tq') { if (f) techDialog(ctx, id); else arm('tq', 'Tippe auf die Note, ab der die Technik gilt.'); return; }
  if (k === 'ly') return lyr ? endLyric() : startLyric();
  if (k === 'tie') { if (f) tieSel(); else arm('tie', 'Tippe auf die erste der beiden gleichen Noten.'); return; }
  if (BAR_SIGNS.includes(k)) { if (f) barSign(mi, k); else arm(k, 'Tippe auf den Takt.'); return; }
  if (SPANS[k]) {
    if (f) { const line = M.lineOf(song, f.sid), i = line.findIndex((x) => x.e.id === id), kind = k === 'sl' ? 'sl' : 'hp', has = M.pairs(line, kind).some(([a, b]) => a <= i && b >= i && (k === 'sl' || line[a].e.hp === k)); if (has) { edit((s) => M.clearSpan(s, id, kind)); buttons(); return; } }
    return arm(k, f ? `Tippe auf die letzte Note für ${SPANS[k]}.` : `Tippe auf die erste Note für ${SPANS[k]}.`, id);
  }
  if (f) setSign(id, k); else arm(k, 'Tippe auf die Note.');
}
function arm(k, text, from = null) { armed = { k, from }; marks(); buttons(); hint(text); }
function setSign(id, k) {
  edit((s) => { if (M.DYNAMICS[k]) M.setDyn(s, id, k); else M.toggleArt(M.find(s, id).e, k); });
  const f = M.find(song, id);
  if (f && M.isRest(f.e) && (k === 'st' || k === 'te' || k === 'ac')) toast('Dieses Zeichen gehört an eine Note, nicht an eine Pause.');
  buttons();
  if (f) hear(f.e, f.sid);
}
function armTap(p) {
  const { k, from } = armed;
  if (BAR_SIGNS.includes(k)) { disarm(); return barSign(p.Ms.mi, k); }
  const l = p.S.events.filter((e) => !e.ghost && e.sid === p.st.sid && (!e.rest || M.DYNAMICS[k] || k === 'fe' || k === '<' || k === '>')), h = hitNote(p, 1.4)?.e, e = h?.id && l.includes(h) ? h : l.reduce((a, b) => (!a || Math.abs(midX(b) - p.x) < Math.abs(midX(a) - p.x) ? b : a), null);
  if (!e || Math.abs(midX(e) - p.x) > 4) return toast('Tippe direkt auf eine Note.');
  if (SPANS[k]) {
    if (!from) return arm(k, `Und jetzt auf die letzte Note für ${SPANS[k]}.`, e.id);
    const A = M.find(song, from);
    if (A && A.sid !== p.st.sid) return toast('Anfang und Ende müssen in derselben Notenzeile stehen.', true);
    if (k === 'sl' && from === e.id) return toast('Ein Bogen braucht zwei verschiedene Noten.', true);
    disarm();
    edit((s) => M.setSpan(s, from, e.id, k));
    fresh([`~${from}`]);
    return select(from);
  }
  disarm();
  select(e.id, h === e && hitNote(p, 1.4)?.ni != null ? hitNote(p, 1.4).ni : null);
  if (k === 'tie') tieSel(); else if (k === 'tq') techDialog(ctx, e.id); else setSign(e.id, k);
}
function barSign(mi, k) {
  edit((s) => {
    const ms = s.measures, m = ms[mi], n = k === 'v1' ? 1 : 2;
    if (k === 'rs') { if (m.rs) delete m.rs; else m.rs = true; } else if (k === 're') { if (m.re) delete m.re; else m.re = 2; } else if (m.vt === n) delete m.vt; else {
      m.vt = n;
      if (n === 1) { // Die Wiederholung endet am Ende der 1. Klammer
        if (ms[mi - 1]?.vt === 1) delete ms[mi - 1].re;
        if (ms[mi + 1]?.vt !== 1) m.re ??= 2;
      }
    }
  });
  const m = song.measures[mi];
  if (k === 'v2' && m.vt === 2 && song.measures[mi - 1]?.vt !== 1 && song.measures[mi - 1]?.vt !== 2) toast('Setze die 1. Klammer auf den Takt davor, dann werden beide richtig abgespielt.');
  buttons();
}
function repeatDialog(mi) {
  const d = dialog(`Wiederholung, Takt ${mi + 1}`, '', { cls: 'small' });
  const draw = () => {
    const m = song.measures[mi], c = (k, on, t) => `<button type="button" data-k="${k}" aria-pressed="${!!on}">${t}</button>`;
    d.body.innerHTML = `<h3>Vor diesem Takt</h3><div class="chips">${c('rs', m.rs, 'Wiederholung beginnt')}</div><h3>Nach diesem Takt</h3><div class="chips">${c('0', !m.re, 'keine')}${[2, 3, 4].map((n) => c(n, m.re === n, `${n}× spielen`)).join('')}</div><h3>Klammer</h3><div class="chips">${c('v1', m.vt === 1, '1. Mal')}${c('v2', m.vt === 2, '2. Mal')}</div><p>Ohne Anfangszeichen geht es vom Ende zurück bis zum letzten Wiederholungszeichen oder zum Anfang des Liedes.</p>`;
  };
  d.body.addEventListener('click', (e) => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; if (/^\d$/.test(k)) edit((s) => { if (+k) s.measures[mi].re = +k; else delete s.measures[mi].re; }); else barSign(mi, k); draw(); });
  draw();
}
function ensembleDialog(from, to = null) {
  const now = M.ensembleAt(song, from), secs = M.sections(song), sec = secs[M.sectionAt(song, from)];
  if (now && to == null) { from = now.start; to = now.end - 1; }
  to ??= sec.end - 1;
  let k = now?.k || 'solo';
  const p = new Set(now?.p.length ? now.p : [partOf(cur.sid)?.id]), n = song.measures.length, opts = (v) => Array.from({ length: n }, (_, i) => `<option value="${i}" ${i === v ? 'selected' : ''}>${i + 1}</option>`).join('');
  const d = dialog('Solo bis Tutti', `<div class="chips" id="ek">${Object.entries(M.ENSEMBLES).map(([q, [t]]) => `<button type="button" data-k="${q}">${t}</button>`).join('')}</div><div class="cols"><label class="field">Von Takt<select id="ef">${opts(from)}</select></label><label class="field">Bis Takt<select id="et">${opts(to)}</select></label></div>
    <div id="ep"><h3 id="eh"></h3><div class="chips">${song.parts.map((q) => `<button type="button" data-p="${q.id}">${esc(q.name)}</button>`).join('')}</div></div><p id="en"></p><div class="btns"><button class="btn go" type="button" id="ok">Kennzeichnen</button>${now ? '<button class="btn" type="button" id="no">Kennzeichnung entfernen</button>' : ''}</div>`, { cls: 'small' });
  const show = () => {
    const need = M.ENSEMBLES[k][1];
    d.body.querySelectorAll('[data-k]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
    d.body.querySelectorAll('[data-p]').forEach((b) => b.setAttribute('aria-pressed', String(p.has(b.dataset.p))));
    d.$('#ep').hidden = !need;
    d.$('#eh').textContent = need === 1 ? 'Wer spielt?' : `Wer spielt? (${p.size} von ${need})`;
    d.$('#en').textContent = !need ? 'In diesen Takten spielen alle.' : song.parts.length < need ? `Dafür braucht das Lied mindestens ${need} Stimmen. Füge zuerst Instrumente hinzu.` : 'Alle anderen Stimmen schweigen in diesen Takten. Ihre Noten bleiben erhalten und werden blass gezeigt.';
    d.$('#ok').disabled = !!need && p.size !== need;
  };
  d.body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.k) k = b.dataset.k;
    if (b.dataset.p) { if (k === 'solo') { p.clear(); p.add(b.dataset.p); } else if (!p.delete(b.dataset.p)) p.add(b.dataset.p); }
    if (b.id === 'ok' || b.id === 'no') { const [a, z] = [+d.$('#ef').value, +d.$('#et').value].sort((x, y) => x - y); d.close(); edit((s) => { M.setEnsemble(s, a, z, b.id === 'ok' ? k : null, song.parts.map((q) => q.id).filter((q) => p.has(q))); }); return; }
    if (k === 'solo' && p.size > 1) { const f = [...p][0]; p.clear(); p.add(f); }
    show();
  });
  show();
}

// ================= Liedtext direkt unter den Noten =================
let lyr = null;
function startLyric() {
  const sid = cur.sid, l = M.sung(song, sid), id = sel && l.some((e) => e.id === sel.id) ? sel.id : l.find((e) => { const f = M.find(song, e.id); return f.mi >= cur.mi; })?.id || l[0]?.id;
  if (!id) return toast('In dieser Zeile stehen noch keine Noten. Schreibe zuerst die Melodie, dann den Text.', true);
  if (tool.mode !== 'select') setMode('select');
  sel = null;
  lyr = { sid, id, verse: lyr?.verse || 0 };
  el.lyric.hidden = false;
  el.lyric.innerHTML = `<input id="ly-in" class="lyin" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" aria-label="Silbe">
    <div class="lybar"><label>Strophe <select id="ly-v">${Array.from({ length: M.VERSES }, (_, i) => `<option value="${i}">${i + 1}</option>`).join('')}</select></label><button class="tb" type="button" id="ly-p" aria-label="Vorige Note">${ui('left')}</button><button class="tb" type="button" id="ly-n" aria-label="Nächste Note">${ui('right')}</button><button class="tb" type="button" id="ly-t">Ganzer Text</button><button class="tb on" type="button" id="ly-x">Fertig</button></div>`;
  const i = $('#ly-in');
  $('#ly-v').value = String(lyr.verse);
  $('#ly-v').onchange = (e) => { commitLyric(0); lyr.verse = +e.target.value; lyricAt(lyr.id, false); };
  $('#ly-p').onclick = () => commitLyric(-1);
  $('#ly-n').onclick = () => commitLyric(1);
  $('#ly-x').onclick = () => endLyric();
  $('#ly-t').onclick = lyricDialog;
  i.oninput = () => { // Leerzeichen oder Trennstrich: weiter zur nächsten Note
    if (lyr.end) { i.value = M.find(song, lyr.id)?.e.ly?.[lyr.verse] || ''; i.select(); return; } // weitertippen darf die letzte Silbe nicht überschreiben
    const v = i.value, t = M.syllables(v);
    if (t.length > 1) { const { sid: q, id: from, verse } = lyr, all = M.sung(song, q), at = all.findIndex((e) => e.id === from); let over = 0; edit((s) => { over = M.layText(s, q, v, verse, from); }); if (over) toast(`${over} Silben haben keine Note mehr gefunden.`); lyricAt(all[Math.min(all.length - 1, at + t.length)].id, false); } else if (/\s$/.test(v) || (v.length > 1 && v.endsWith('-'))) commitLyric(1);
  };
  i.onkeydown = (e) => {
    if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey) || (e.key === 'ArrowRight' && i.selectionStart === i.value.length)) { e.preventDefault(); commitLyric(1); } else if ((e.key === 'Tab' && e.shiftKey) || ((e.key === 'ArrowLeft' || e.key === 'Backspace') && !i.selectionEnd)) { e.preventDefault(); commitLyric(-1); } else if (e.key === 'Escape') endLyric();
    e.stopPropagation();
  };
  marks();
  buttons();
  lyricAt(id, false);
  hint('');
}
function commitLyric(dir) {
  const { id, verse, sid } = lyr, v = $('#ly-in').value.trim();
  if (M.find(song, id)) edit((s) => { M.setSyllable(M.find(s, id).e, verse, v === '_' ? '' : v); }, { key: 'ly' + id });
  if (!dir) return;
  const l = M.sung(song, sid), n = l[l.findIndex((e) => e.id === id) + dir];
  if (n) lyricAt(n.id, false); else { lyricAt(id, false); if (dir > 0) { lyr.end = true; toast('Das war die letzte Note dieser Zeile.'); } }
}
function lyricAt(id, save = true) {
  if (save && lyr.id !== id) commitLyric(0);
  const f = M.find(song, id);
  if (!f) return endLyric(false);
  lyr.id = id; lyr.sid = f.sid; lyr.end = false; cur = { mi: f.mi, sid: f.sid, idx: f.ei };
  const i = $('#ly-in');
  i.value = f.e.ly?.[lyr.verse] || '';
  toBar(f.mi, 'near');
  i.focus({ preventScroll: true });
  i.select();
  seeLyric();
}
// Das Textfeld bleibt sichtbar: über der Leiste und über einer eingeblendeten Bildschirmtastatur
function seeLyric() {
  if (!lyr) return;
  const d = el.lyric.getBoundingClientRect(), v = window.visualViewport, free = v ? Math.max(0, d.bottom - (v.offsetTop + v.height)) : 0;
  el.lyric.querySelector('.lybar').style.bottom = `${14 + free}px`;
  placeLyric();
  if (!lyr) return;
  const i = $('#ly-in').getBoundingClientRect(), low = d.bottom - free - 90, over = i.bottom > low ? i.bottom - low + 30 : i.top < d.top + 60 ? i.top - d.top - 60 : 0;
  if (over) { el.scroll.scrollTop += over; placeLyric(); }
}
window.visualViewport?.addEventListener('resize', () => { seeLyric(); });
function placeLyric() {
  if (!lyr) return;
  if (!M.find(song, lyr.id)) return endLyric(false);
  const S = L.systems.find((x) => x.events.some((e) => e.id === lyr.id)), i = $('#ly-in');
  if (!S) { i.style.visibility = 'hidden'; return; }
  const e = S.events.find((x) => x.id === lyr.id), st = S.staves.find((x) => x.sid === e.sid), r = sysEls[L.systems.indexOf(S)].div.getBoundingClientRect(), d = el.lyric.parentNode.getBoundingClientRect(), size = Math.max(16, scale * 1.75);
  const w = Math.max(size * 3.2, i.value.length * size * 0.62 + 20);
  Object.assign(i.style, { visibility: '', left: `${r.left - d.left + midX(e) * scale - w / 2}px`, top: `${r.top - d.top + (st.y + (st.ly || 6.4) + lyr.verse * 2) * scale - size * 1.12}px`, width: `${w}px`, height: `${size * 1.6}px`, fontSize: `${size}px` });
}
function endLyric(save = true) {
  if (!lyr) return;
  if (save) commitLyric(0);
  if (hasText(song) && !song.parts.some(isChoir) && !endLyric.told) { endLyric.told = true; toast('Damit der Text auch gesungen wird, füge bei den Instrumenten Sopran, Alt, Tenor oder Bass hinzu.', false, 6000); }
  lyr = null;
  el.lyric.hidden = true;
  el.lyric.innerHTML = '';
  marks();
  buttons();
}
function lyricDialog() {
  commitLyric(0);
  const { sid, verse } = lyr, d = dialog(`Liedtext, Strophe ${verse + 1}`, '<label class="field">Text für diese Notenzeile<textarea id="lt" rows="7" spellcheck="false"></textarea><small>Trenne Silben mit einem Strich: Al-le Vög-lein. Ein Unterstrich _ lässt eine Note aus.</small></label><p id="lc"></p><div class="btns"><button class="btn go" type="button" id="ok">Unter die Noten setzen</button></div>', {}), t = d.$('#lt'), notes = M.sung(song, sid).length;
  t.value = M.textOf(song, sid, verse);
  const count = () => { d.$('#lc').textContent = `${M.syllables(t.value).length} Silben, ${notes} Noten`; };
  t.oninput = count;
  count();
  d.$('#ok').onclick = () => { const v = t.value; d.close(); edit((s) => { M.sung(s, sid).forEach((e) => M.setSyllable(e, verse, '')); M.layText(s, sid, v, verse); }); if (lyr) lyricAt(M.sung(song, sid)[0].id, false); };
}
el.scroll.addEventListener('scroll', placeLyric, { passive: true });

const toWrite = () => { if (['select', 'erase', 'bars'].includes(tool.mode)) setMode('write'); };
function setValue(d) {
  tool.d = d;
  if (d === 32) tool.dot = 0;
  if (d === 32 || d === 1) tool.tr = 0;
  if (sel && (tool.mode === 'select' || tool.mode === 'draw')) setSelDur(d); else toWrite();
}
function buttons() {
  const f = sel && M.find(song, sel.id), s = f && (tool.mode === 'select' || tool.mode === 'draw') ? f.e : null, n = s && sel.ni != null ? s.n[sel.ni] : null;
  const press = (b, on) => b.setAttribute('aria-pressed', String(!!on));
  document.querySelectorAll('[data-mode]').forEach((b) => press(b, b.dataset.mode === tool.mode));
  document.querySelectorAll('[data-d]').forEach((b) => press(b, +b.dataset.d === (s ? s.d : tool.d) && (s || tool.mode === 'write')));
  press($('#m-dot'), s ? s.dot : tool.dot);
  press($('#m-trio'), s ? s.tr : tool.tr);
  press($('#m-rest'), s ? M.isRest(s) : tool.rest);
  document.querySelectorAll('.tools [data-acc]').forEach((b) => press(b, s ? n && +b.dataset.acc === n.a && (n.a || n.f) : tool.acc === +b.dataset.acc));
  $('#z-val').textContent = `${Math.round((store.pref('zoom') || 1) * 100)} %`;
  $('#b-undo').disabled = !undo.length;
  $('#b-redo').disabled = !redo.length;
  $('#t-title').textContent = song.title;
  $('#t-info').textContent = `${song.measures.length} Takte, ${time(player.C?.seconds || 0)}`;
  $('#b-tempo').innerHTML = `${noteIcon(4)}${Math.round(song.tempo)}`;
  press($('#m-signs'), !el.signs.hidden);
  const e = sel && f?.e, bar = song.measures[e ? f.mi : cur.mi], inside = (kind, k) => { if (!e) return false; const l = M.lineOf(song, f.sid), i = l.findIndex((x) => x.e.id === e.id); return M.pairs(l, kind).some(([a, b]) => a <= i && b >= i && (!k || l[a].e.hp === k)); };
  if (!el.signs.hidden) for (const b of el.signs.querySelectorAll('[data-sign]')) {
    const k = b.dataset.sign;
    press(b, armed ? armed.k === k : k === 'ly' ? lyr : k === 'rs' || k === 're' ? bar?.[k] : k === 'v1' || k === 'v2' ? bar?.vt === +k[1] : k === 'sl' ? inside('sl') : k === '<' || k === '>' ? inside('hp', k) : k === 'tie' ? e?.n.some((x) => x.t) : k === 'key' ? false : k === 'tp' ? bar?.tp : k === 'tq' ? e?.tq : k === 'ens' ? M.ensembleAt(song, e ? f.mi : cur.mi) : e && (e.dyn === k || M.hasArt(e, k)));
  }
  press($('#b-conduct'), conducting);
  press($('#b-practice'), training());
  press($('#b-loop'), player.loop);
  press($('#b-metro'), player.metro);
  press($('#b-keys'), !$('#keys').hidden);
}
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ================= Instrumente =================
let details = !!store.pref('mixmore');
function drawMixer() {
  const slider = (p, k, v, label, l, r2) => `<label class="fine"><span>${l}</span><input type="range" data-k="${k}" min="0" max="100" value="${Math.round(v * 100)}" aria-label="${label} ${esc(p.name)}"><span>${r2}</span></label>`;
  const choral = song.parts.some(isChoir), all = (k, v, label) => `<label class="fine"><span>${label}</span><input type="range" data-all="${k}" min="0" max="100" value="${Math.round(v * 100)}" aria-label="${label}"><span></span></label>`;
  el.mixer.innerHTML = `<div class="mixtop"><button class="tb" type="button" data-x="cast">${ui('cast')}Orchester</button><button class="tb" type="button" data-x="more" aria-pressed="${details}" title="Position, Hall, Bässe und Höhen zeigen">${ui('tune')}Klang</button><button class="tb" type="button" data-x="stage" title="Raum und Platz der Instrumente">${ui('stage')}Bühne</button>${choral ? `<button class="tb" type="button" data-x="choir" title="Chorart, Größe und Vokal">${ui('lyric')}Chor</button>` : ''}<button class="tb" type="button" data-x="pitch" title="Das ganze Lied höher oder tiefer">${ui('pitch')}Tonhöhe</button><button class="tb" type="button" data-x="band" title="Die App schreibt Klavier, Bass, Schlagzeug oder ein Orchester zu deiner Melodie">${ui('band')}Begleitung</button><button class="tb" type="button" data-x="satz" title="Aus einer Melodie werden vier Stimmen">${ui('voices')}Stimmsatz</button></div>` + song.parts.map((p) => `<div class="part${p.staves.some((s) => s.id === actPart) ? ' act' : ''}${hiddenParts.has(p.id) ? ' hid' : ''}" data-p="${p.id}">
    <div class="row"><button class="pname" type="button" data-x="pick">${instIcon(p.inst)}<span>${esc(p.name)}</span></button>${song.parts.length > 2 ? `<button class="tb eye" type="button" data-x="eye" aria-pressed="${hiddenParts.has(p.id)}" aria-label="${esc(p.name)} ${hiddenParts.has(p.id) ? 'wieder zeigen' : 'im Blatt ausblenden'}" title="Im Blatt zeigen oder ausblenden">${ui(hiddenParts.has(p.id) ? 'eyeoff' : 'eye')}</button>` : ''}<button class="tb" type="button" data-x="menu" aria-label="${esc(p.name)} bearbeiten">${ui('more')}</button></div>
    ${p.staves.length > 1 ? `<div class="staves">${p.staves.map((s, i) => `<button type="button" data-s="${s.id}" aria-pressed="${s.id === actPart}">${i ? 'Linke' : 'Rechte'} Hand</button>`).join('')}</div>` : ''}
    <div class="row"><div class="fader"><input type="range" data-k="vol" min="0" max="100" value="${Math.round(p.vol * 100)}" aria-label="Lautstärke ${esc(p.name)}"><i class="vu" data-vu="${p.id}"></i></div><button class="ms mute" type="button" data-x="mute" aria-pressed="${p.mute}" aria-label="${esc(p.name)} stummschalten" title="Stumm">${ui('mute')}</button><button class="ms solo" type="button" data-x="solo" aria-pressed="${p.solo}" aria-label="${esc(p.name)} solo" title="Solo">${ui('solo')}</button></div>
    ${details ? slider(p, 'rev', revOf(p, song), 'Hall', 'Hall', '') + fine(p, (k, v, label, l, r2) => slider(p, k, v, label, l, r2), song) : ''}
  </div>`).join('') + `<button class="add" type="button" data-x="add">${ui('plus')}Instrument</button>
  <div class="part master"><div class="row"><b>Gesamt</b><button class="tb" type="button" data-x="stage">${ROOMS[song.room || ROOM].name}</button></div><div class="fader">${all('vol', (song.vol ?? 1) / 1.5, 'Laut')}<i class="vu" data-vu=""></i></div>${all('wet', song.wet ?? 0.5, 'Hall')}</div>`;
  el.mixer.querySelectorAll('input').forEach((r) => r.style.setProperty('--p', r.value + '%'));
  vus = [...el.mixer.querySelectorAll('[data-vu]')].map((i) => ({ i, id: i.dataset.vu || undefined, v: 0 }));
}
// Pegel: schnell hoch, langsam herunter
let vus = [];
function showLevels() {
  if (!player.mix || el.mixer.classList.contains('shut') || conducting) return;
  for (const u of vus) { const db = 20 * Math.log10(player.playing ? player.mix.level(u.id) + 1e-5 : 1e-5), v = Math.max(0, Math.min(1, (db + 48) / 48)); u.v = Math.max(v, u.v - 0.03); u.i.style.transform = `scaleX(${u.v.toFixed(3)})`; }
}
el.mixer.addEventListener('input', (e) => {
  const id = e.target.closest('[data-p]')?.dataset.p, k = e.target.dataset.k, all = e.target.dataset.all;
  let v = e.target.value / 100;
  if (all) { e.target.style.setProperty('--p', e.target.value + '%'); edit((s) => { s[all] = all === 'vol' ? v * 1.5 : v; }, { key: 'gesamt' + all, silent: true }); return; }
  if (!id) return;
  if (k === 'pan' || k === 'lo' || k === 'hi') { v = v * 2 - 1; if (Math.abs(v) < 0.06) v = 0; } // in der Mitte einrasten
  e.target.style.setProperty('--p', e.target.value + '%');
  edit((s) => { s.parts.find((p) => p.id === id)[k] = v; }, { key: k + id, silent: true });
});
el.mixer.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const p = song.parts.find((q) => q.id === b.closest('[data-p]')?.dataset.p), pick = (sid) => { cur = { mi: cur.mi, sid, idx: (song.measures[cur.mi].ev[sid] || []).length }; sel = null; actPart = sid; drawMixer(); marks(); if (!$('#keys').hidden) keys.draw(); };
  if (b.dataset.s) return pick(b.dataset.s);
  switch (b.dataset.x) {
    case 'pick': pick(p.staves[0].id); player.note(p, p.inst === 'drums' ? 38 : 12 * (M.INSTRUMENTS[p.inst].oct + 1) + 7, 0.6).catch(soundFail); break;
    case 'mute': case 'solo': edit((s) => { const q = s.parts.find((x) => x.id === p.id); q[b.dataset.x] = !q[b.dataset.x]; }, { silent: true }); drawMixer(); break;
    case 'add': addInstrument(); break;
    case 'cast': castDialog(); break;
    case 'stage': stageDialog(ctx); break;
    case 'choir': choirDialog(ctx); break;
    case 'pitch': pitchDialog(ctx); break;
    case 'band': case 'satz': player.pause(); arrangeDialog(ctx, b.dataset.x); break;
    case 'grp': edit((s) => { const q = s.parts.find((x) => x.id === p.id); if (q.grp) delete q.grp; else q.grp = true; }, { silent: true }); drawMixer(); loadFor(song).then(() => { if (!player.playing) ctx.hear(partOf(p.staves[0].id)); }).catch(soundFail); break;
    case 'vib': edit((s) => { const q = s.parts.find((x) => x.id === p.id); if (q.vib === false) delete q.vib; else q.vib = false; }, { silent: true }); drawMixer(); break;
    case 'more': details = !details; store.pref('mixmore', details); drawMixer(); break;
    case 'eye':
      if (!hiddenParts.delete(p.id)) { if (hiddenParts.size >= song.parts.length - 1) return toast('Mindestens eine Stimme muss sichtbar bleiben.'); hiddenParts.add(p.id); if (hiddenParts.size === 1) toast('Ausgeblendete Stimmen klingen weiter mit und bleiben im Lied.'); }
      saveHidden();
      render();
      drawMixer();
      break;
    case 'menu': partMenu(p); break;
    default:
  }
});
const saveHidden = () => store.pref('hide.' + song.id, [...hiddenParts]);
// Orchester: Besetzung aus Vorlagen oder einzeln zusammenstellen
function castDialog() {
  const have = {}, keep = {};
  for (const p of song.parts) { have[p.inst] = (have[p.inst] || 0) + 1; if (M.partHasNotes(song, p)) keep[p.inst] = (keep[p.inst] || 0) + 1; }
  const d = dialog('Orchester zusammenstellen', '<div id="cp"></div><label class="check"><input type="checkbox" id="so" checked> In der Reihenfolge einer Orchesterpartitur anordnen</label><div class="btns stick"><button class="btn go" type="button" id="ok">Übernehmen</button><span id="cn"></span></div>', { cls: 'wide' });
  const pick = castPicker(d.$('#cp'), { have, keep, onchange: (n) => { const k = Object.values(n).reduce((a, b) => a + b, 0); d.$('#cn').textContent = `${k} ${k === 1 ? 'Stimme' : 'Stimmen'}`; d.$('#ok').disabled = !k; } });
  d.$('#ok').onclick = async () => {
    const want = pick.counts, order = d.$('#so').checked, gone = [];
    for (const inst of Object.keys(have)) { // zuerst leere Stimmen entfernen, dann die letzten
      const l = song.parts.filter((p) => p.inst === inst), less = l.length - (want[inst] || 0);
      if (less > 0) gone.push(...[...l].reverse().sort((a, b) => M.partHasNotes(song, a) - M.partHasNotes(song, b)).slice(0, less));
    }
    const full = gone.filter((p) => M.partHasNotes(song, p));
    if (full.length && !await confirmBox('Stimmen mit Noten entfernen?', `${full.map((p) => p.name).join(', ')}: Die Noten werden mit entfernt. Du kannst das rückgängig machen.`, 'Entfernen')) return;
    d.close();
    const old = new Set(song.parts.map((p) => p.id));
    structure((s) => {
      for (const inst of M.SCORE_ORDER) for (let i = s.parts.filter((p) => p.inst === inst).length; i < (want[inst] || 0); i++) s.parts.push(M.newPart(inst));
      M.groupStrings(s, new Set(s.parts.filter((p) => !old.has(p.id)).map((p) => p.id)));
      gone.forEach((p) => M.removePart(s, p.id));
      M.numberNames(s.parts);
      if (order) M.sortParts(s);
    });
    gone.forEach((p) => hiddenParts.delete(p.id));
    toast(`${song.parts.length} Stimmen in der Partitur.`);
  };
}
function structure(fn) { const r = edit(fn); fixCursor(); render(); drawMixer(); if (!$('#keys').hidden) keys.draw(); loadFor(song).catch(soundFail); return r; }
function addInstrument() {
  const d = dialog('Instrument hinzufügen', `${familyGrid((k) => `<button type="button" data-i="${k}">${instIcon(k)}${M.INSTRUMENTS[k].name}</button>`)}<div id="hands" hidden><h3>Welche Hände?</h3><div class="chips"><button type="button" data-h="2">Beide Hände</button><button type="button" data-h="r">Nur rechte Hand</button><button type="button" data-h="l">Nur linke Hand</button></div></div>`);
  let inst = null;
  const add = (clefs) => { d.close(); let np; structure((s) => { np = M.newPart(inst, clefs); s.parts.push(np); M.numberNames(s.parts); }); actPart = np.staves[0].id; cur = { mi: cur.mi, sid: actPart, idx: 0 }; drawMixer(); marks(); toast(`${np.name} hinzugefügt.`); };
  d.body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.i) { inst = b.dataset.i; loadInstrument(inst).catch(soundFail); if (!M.INSTRUMENTS[inst].hands) return add(); d.body.querySelectorAll('[data-i]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); d.$('#hands').hidden = false; d.$('#hands').scrollIntoView({ block: 'end' }); }
    if (b.dataset.h) add({ 2: ['treble', 'bass'], r: ['treble'], l: ['bass'] }[b.dataset.h]);
  });
}
function partMenu(p) {
  const i = song.parts.indexOf(p), get = (s) => s.parts.find((q) => q.id === p.id), items = [
    { icon: 'edit', text: 'Umbenennen', run: () => ask('Stimme umbenennen', 'Name', p.name, (v) => structure((s) => { get(s).name = v; })) },
  ];
  if (isChoir(p)) items.push({ icon: 'lyric', text: p.sing === false ? 'Liedtext singen' : 'Ohne Text singen', run: () => { edit((s) => { const q = get(s); if (p.sing === false) delete q.sing; else q.sing = false; }); toast(p.sing === false ? `${p.name} singt wieder den Liedtext.` : `${p.name} singt jetzt ohne Text.`); } });
  if (p.inst !== 'drums') items.push({ icon: 'gear', text: 'Schlüssel wählen', run: () => clefDialog(p) });
  if (M.INSTRUMENTS[p.inst].hands) {
    if (p.staves.length < 2) items.push({ icon: 'plus', text: p.staves[0].clef.startsWith('bass') ? 'Rechte Hand ergänzen' : 'Linke Hand ergänzen', run: () => structure((s) => { const q = get(s), low = q.staves[0].clef.startsWith('bass'), st = { id: M.uid(), clef: low ? 'treble' : 'bass' }; if (low) q.staves.unshift(st); else q.staves.push(st); }) });
    else for (const k of [1, 0]) items.push({ icon: 'minus', text: `${k ? 'Linke' : 'Rechte'} Hand entfernen`, run: async () => { const sid = p.staves[k].id, has = song.measures.some((m) => m.ev[sid]?.length); if (!has || await confirmBox('Hand entfernen?', 'Die Noten dieser Hand werden mit entfernt. Du kannst das rückgängig machen.', 'Entfernen')) structure((s) => { get(s).staves.splice(k, 1); s.measures.forEach((m) => { delete m.ev[sid]; }); }); } });
  }
  items.push({ icon: 'up', text: 'Nach oben', off: !i, run: () => structure((s) => { s.parts.splice(i - 1, 0, s.parts.splice(i, 1)[0]); }) }, { icon: 'down', text: 'Nach unten', off: i === song.parts.length - 1, run: () => structure((s) => { s.parts.splice(i + 1, 0, s.parts.splice(i, 1)[0]); }) }, {
    icon: 'trash', text: 'Instrument entfernen', warn: true, off: song.parts.length < 2, run: async () => { if (await confirmBox(`${p.name} entfernen?`, 'Alle Noten dieser Stimme werden mit entfernt. Du kannst das rückgängig machen.', 'Entfernen')) { structure((s) => { M.removePart(s, p.id); }); hiddenParts.delete(p.id); } },
  });
  menu(p.name, items);
}
function clefDialog(p) {
  const d = dialog('Schlüssel', p.staves.map((s, i) => `<label class="field">${p.staves.length > 1 ? (i ? 'Linke Hand' : 'Rechte Hand') : 'Notenzeile'}<select data-s="${s.id}">${Object.entries(M.CLEFS).filter(([k]) => k !== 'perc').map(([k, c]) => `<option value="${k}" ${k === s.clef ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>`).join('') + '<p>Die Töne bleiben gleich, nur die Schreibweise ändert sich.</p>', { cls: 'small' });
  d.body.addEventListener('change', (e) => structure((s) => setClef(s, e.target.dataset.s, e.target.value)));
}
function ask(title, label, value, ok) {
  const d = dialog(title, `<form><label class="field">${esc(label)}<input id="ask" autofocus maxlength="80" autocomplete="off"></label><div class="btns"><button class="btn go">Übernehmen</button></div></form>`, { cls: 'small' });
  d.$('#ask').value = value;
  if (matchMedia('(pointer: fine)').matches) d.$('#ask').select();
  d.$('form').onsubmit = (e) => { e.preventDefault(); const v = d.$('#ask').value.trim(); if (v) { d.close(); ok(v); } };
}

// ================= Takte und Abschnitte =================
el.paper.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.bar) barMenu(+b.dataset.bar);
  else if (b.dataset.add) { const at = +b.dataset.at, n = +b.dataset.add; edit((s) => { M.insertMeasures(s, at, n); }); cur = { mi: at, sid: cur.sid, idx: 0 }; sel = null; marks(); toBar(at, 'near'); } else if (b.dataset.newsec) newSection();
  else if (b.dataset.sec) sectionDialog(+b.dataset.sec);
  else if (b.dataset.copy) copyDialog(+b.dataset.copy);
  else if (b.dataset.loop) {
    const s = M.sections(song)[+b.dataset.loop], id = song.measures[s.start].id;
    player.loop = player.loop?.id === id ? null : { id };
    syncLoop();
    render();
    buttons();
  }
});
// Wiederholung hängt am Abschnitt, nicht an festen Zeiten
function syncLoop() {
  const l = player.loop;
  if (!l || !player.C) return;
  if (l.bars) { // Stelle im Übemodus, samt Wiederholungen darin
    const C = player.C, [a, b] = l.bars, k = C.order.findIndex((mi) => mi >= a && mi <= b);
    let z = k;
    while (z >= 0 && z < C.order.length && C.order[z] >= a && C.order[z] <= b) z++;
    player.loop = { bars: l.bars, a: k >= 0 ? C.at[k] : 0, b: k >= 0 ? C.at[z] ?? C.total : C.total };
    return;
  }
  if (l.all) { player.loop = { all: true, a: 0, b: player.C.total }; return; }
  const s = M.sections(song).find((x) => song.measures[x.start].id === l.id);
  if (!s) { player.loop = null; return; }
  const C = player.C, k = C.order.findIndex((mi) => mi >= s.start && mi < s.end);
  let z = k;
  while (z >= 0 && z < C.order.length && C.order[z] >= s.start && C.order[z] < s.end) z++; // samt Wiederholungen darin
  player.loop = k >= 0 ? { id: l.id, a: C.at[k], b: C.at[z] ?? C.total } : null;
}
const setSong0 = player.setSong.bind(player);
player.setSong = (s) => { setSong0(s); syncLoop(); if (conducting) desk.open(s, player.C); };

function barMenu(mi) {
  marked = mi;
  marks();
  const m = song.measures[mi], one = (fn) => () => { edit(fn); render(); };
  menu(`Takt ${mi + 1}`, [
    { icon: 'play', text: 'Ab hier abspielen', run: () => play(player.C.starts[mi]) },
    { icon: 'gear', text: `Taktart ändern (${m.ts.join('/')})`, run: () => timeDialog(mi) },
    { icon: 'tie', text: `Tonart ändern (${M.KEYS.find((k) => k[0] === m.ks)[1]})`, run: () => keyDialog(mi) },
    { icon: 'metro', text: m.tp ? `Tempowechsel (${M.bpmText(m.tp)})` : 'Tempo ab hier ändern', run: () => tempoDialog(ctx, mi) },
    { icon: 'loop', text: 'Wiederholungszeichen', run: () => repeatDialog(mi) },
    { icon: 'cast', text: M.ensembleAt(song, mi) ? `Besetzung ändern (${M.ENSEMBLES[M.ensembleAt(song, mi).k][0]})` : 'Solo, Duett, Trio, Quartett, Tutti', run: () => ensembleDialog(mi) },
    { icon: 'plus', text: 'Takt davor einfügen', run: one((s) => { M.insertMeasures(s, mi, 1); }) },
    { icon: 'plus', text: 'Takt danach einfügen', run: one((s) => { M.insertMeasures(s, mi + 1, 1); }) },
    { icon: 'cast', text: 'Zu anderen Instrumenten kopieren', off: M.allStaves(song).length < 2, run: () => { const sid = cur.sid; setMode('bars'); barTools.open(mi, sid, true); } },
    { icon: 'copy', text: 'Ganzen Takt kopieren (alle Stimmen)', run: () => { clip = clone(m); toast(`Takt ${mi + 1} kopiert.`); } },
    { icon: 'import', text: 'Einfügen (ersetzt den Inhalt)', off: !clip || clip.ts.join() !== m.ts.join(), run: one((s) => { const c = M.cloneMeasure(clip), ok = new Set(M.allStaves(s).map((x) => x.id)); s.measures[mi].ev = Object.fromEntries(Object.entries(c.ev).filter(([k]) => ok.has(k))); }) },
    { icon: 'section', text: m.sec ? 'Abschnitt bearbeiten' : 'Neuen Abschnitt hier beginnen', run: () => (m.sec ? sectionDialog(M.sectionAt(song, mi)) : pickName('Abschnitt beginnen', (n) => { edit((s) => { s.measures[mi].sec = { name: n }; }); })) },
    { icon: 'erase', text: 'Takt leeren', run: one((s) => { s.measures[mi].ev = {}; }) },
    { icon: 'trash', text: 'Takt löschen', warn: true, off: song.measures.length < 2, run: () => { edit((s) => { M.deleteMeasure(s, mi); }); fixCursor(); render(); } },
  ]).el.addEventListener('close', () => { marked = null; marks(); });
}
const SECTIONS = ['Intro', 'Strophe 1', 'Refrain', 'Strophe 2', 'Bridge', 'Solo', 'Outro'];
function pickName(title, ok, extra = '') {
  const names = M.sections(song).map((s) => s.name), d = dialog(title, `<div class="chips">${SECTIONS.map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}</div>${extra}<form><label class="field">Eigener Name<input id="sn" maxlength="40" autocomplete="off"></label><div class="btns"><button class="btn go">Anlegen</button></div></form>`, { cls: 'small' });
  const free = (n) => { if (!names.includes(n)) return n; const base = n.replace(/ \d+$/, ''); let i = 2; while (names.includes(`${base} ${i}`)) i++; return `${base} ${i}`; };
  const go = (n) => { const bars = +(d.$('#sb')?.value || 4); d.close(); ok(n, bars); };
  d.body.addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b) go(free(b.dataset.n)); });
  d.$('form').onsubmit = (e) => { e.preventDefault(); const v = d.$('#sn').value.trim(); if (v) go(v); };
}
function newSection() {
  pickName('Neuer Abschnitt', (name, bars) => { let at; edit((s) => { at = M.addSection(s, name, bars); }); cur = { mi: at, sid: cur.sid, idx: 0 }; sel = null; marks(); toBar(at, 'near'); toast(`„${name}“ mit ${bars} Takten angelegt.`); }, '<label class="field">Anzahl Takte<select id="sb"><option>2</option><option selected>4</option><option>8</option><option>12</option><option>16</option></select></label>');
}
function sectionDialog(i) {
  const s = M.sections(song)[i], n = M.sections(song).length;
  const d = dialog(s.name, `<label class="field">Name<input id="n" maxlength="40" autocomplete="off"></label><div class="chips">${SECTIONS.map((x) => `<button type="button" data-n="${x}">${x}</button>`).join('')}</div>
    <label class="field">Tempo in diesem Abschnitt<input id="t" type="number" inputmode="numeric" min="20" max="300" placeholder="wie im Lied (${Math.round(song.tempo)})"><small>Leer lassen, um das Liedtempo zu verwenden.</small></label>
    <div class="menu"><button type="button" data-a="play">${ui('play')}<span>Ab hier abspielen</span></button><button type="button" data-a="ens">${ui('cast')}<span>Solo, Duett, Trio, Quartett, Tutti</span></button><button type="button" data-a="dup">${ui('copy')}<span>Abschnitt kopieren</span></button><button type="button" data-a="up" ${i ? '' : 'disabled'}>${ui('up')}<span>Nach vorn schieben</span></button><button type="button" data-a="down" ${i < n - 1 ? '' : 'disabled'}>${ui('down')}<span>Nach hinten schieben</span></button><button type="button" class="warn" data-a="del" ${n > 1 ? '' : 'disabled'}>${ui('trash')}<span>Abschnitt löschen</span></button></div>`, { cls: 'small' });
  d.$('#n').value = s.name;
  d.$('#t').value = s.tempo ? Math.round(s.tempo) : '';
  const put2 = () => edit((q) => { const sec = q.measures[s.start].sec ??= {}; sec.name = d.$('#n').value.trim() || s.name; const t = +d.$('#t').value; if (t) sec.tempo = Math.max(20, Math.min(300, t)); else delete sec.tempo; }, { key: 'sec' + s.start });
  d.$('#n').onchange = d.$('#t').onchange = put2;
  d.body.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.n) { d.$('#n').value = b.dataset.n; put2(); d.close(); }
    if (!b?.dataset.a) return;
    d.close();
    if (b.dataset.a === 'play') play(player.C.starts[s.start]);
    if (b.dataset.a === 'ens') ensembleDialog(s.start, s.end - 1);
    if (b.dataset.a === 'dup') copyDialog(i);
    if (b.dataset.a === 'up') edit((q) => { M.moveSection(q, i, -1); });
    if (b.dataset.a === 'down') edit((q) => { M.moveSection(q, i, 1); });
    if (b.dataset.a === 'del' && await confirmBox(`„${s.name}“ löschen?`, `${s.end - s.start} Takte mit allen Noten werden gelöscht. Du kannst das rückgängig machen.`, 'Löschen')) { edit((q) => { M.deleteSection(q, i); }); fixCursor(); marks(); }
  });
}
// Refrain 1 → Refrain 2: alle Noten, Texte und Zeichen noch einmal an anderer Stelle
function copyDialog(i) {
  const all = M.sections(song), s = all[i], last = all.length - 1, bars = s.end - s.start;
  const words = song.measures.slice(s.start, s.end).some((m) => Object.values(m.ev).some((l) => l.some((e) => e.ly)));
  const d = dialog(`„${s.name}“ kopieren`, `<p>${bars === 1 ? 'Der Takt wird' : `Alle ${bars} Takte werden`} mit Noten und Zeichen noch einmal eingefügt.</p><form><label class="field">Name der Kopie<input id="cn" maxlength="40" autocomplete="off"></label>
    <label class="field">Wohin?<select id="cw">${all.map((x, k) => `<option value="${k}">${k === last ? 'Ganz ans Ende' : 'Nach'}${k === last ? ` (nach „${esc(x.name)}“)` : ` „${esc(x.name)}“`}</option>`).join('')}</select></label>
    ${words ? '<label class="check"><input id="ct" type="checkbox" checked>Liedtext mitkopieren</label>' : ''}<div class="btns"><button class="btn go">Kopieren</button></div></form>`, { cls: 'small' });
  d.$('#cn').value = M.freeName(song, s.name);
  // Vor einem Schluss einfügen, sonst ganz hinten
  d.$('#cw').value = String(last > 0 && i < last && /^(outro|schlu(ss|ß)|ende|coda|nachspiel)/i.test(all[last].name) ? last - 1 : last);
  d.$('form').onsubmit = (e) => {
    e.preventDefault();
    const name = d.$('#cn').value.trim() || M.freeName(song, s.name), after = +d.$('#cw').value, text = d.$('#ct')?.checked ?? true;
    let at;
    d.close();
    edit((q) => { at = M.duplicateSection(q, i, after, { name, text }); });
    cur = { mi: at, sid: cur.sid, idx: 0 }; sel = null; marks();
    const head = el.paper.querySelector(`[data-copy="${after + 1}"]`)?.closest('.sechead');
    if (head) el.scroll.scrollTop += head.getBoundingClientRect().top - el.scroll.getBoundingClientRect().top - 8;
    toast(`„${name}“ ist eingefügt: Takt ${at + 1} bis ${at + bars}.`);
  };
}
const scopeHtml = (mi) => (mi ? `<div class="chips" id="scope"><button type="button" data-all="" aria-pressed="true">Ab Takt ${mi + 1}</button><button type="button" data-all="1" aria-pressed="false">Ganzes Lied</button></div>` : '');
const scope = (d) => { let all = false; d.$('#scope')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; all = !!b.dataset.all; d.$('#scope').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }); return () => all; };
function timeDialog(mi) {
  const now = song.measures[mi].ts.join('/'), d = dialog('Taktart', `${scopeHtml(mi)}<div class="chips" id="ts">${M.TIMES.map((t) => `<button type="button" data-t="${t}" aria-pressed="${t === now}">${t}</button>`).join('')}</div><p>Vorhandene Noten werden neu auf die Takte verteilt.</p>`, { cls: 'small' }), all = scope(d);
  d.$('#ts').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; d.close(); const ts = b.dataset.t.split('/').map(Number); edit((s) => { M.setTime(s, ts, all() ? 0 : mi); }); fixCursor(); marks(); };
}
function keyDialog(mi) {
  const now = song.measures[mi].ks, d = dialog('Tonart', `${scopeHtml(mi)}<label class="field">Tonart<select id="ks">${M.KEYS.map(([k, n]) => `<option value="${k}" ${k === now ? 'selected' : ''}>${n}${k ? ` (${Math.abs(k)} ${k > 0 ? '♯' : '♭'})` : ''}</option>`).join('')}</select><small>Vorhandene Noten klingen weiter gleich. Soll das Lied höher oder tiefer klingen, nimm „Tonhöhe“ in der Instrumentenliste.</small></label><div class="btns"><button class="btn go" type="button" id="ok">Übernehmen</button></div>`, { cls: 'small' }), all = scope(d);
  d.$('#ok').onclick = () => { const k = +d.$('#ks').value; d.close(); edit((s) => { M.setKey(s, k, all() ? 0 : mi); }); };
}

// ================= Wiedergabe =================
let raf = 0, onIds = [], follow = 0;
async function play(from) {
  calm();
  try {
    await player.wake();
    if (!hasSounds()) toast('Instrumente werden geladen …');
    await loadFor(song);
    $('#toasts').querySelectorAll('.toast:not(.bad)').forEach((t) => t.remove());
    if (willSing(song) && !choir.ready(song)) toast('Die Chorstimmen konnten nicht geladen werden. Das Lied spielt ohne Chor.', true);
  } catch (e) { return soundFail(e); }
  failed = false;
  const slow = setTimeout(() => { if (player.starting) toast('Der Chor holt noch Luft …'); }, 700);
  await player.play(from ?? player.tick);
  clearTimeout(slow);
  loopFrame();
}
let loaded = '';
const hasSounds = () => { const k = song.parts.map((p) => p.inst).sort().join(); const r = loaded === k; loaded = k; return r; };
function loopFrame() { cancelAnimationFrame(raf); showHead(); showLevels(); if (player.playing || vus.some((u) => u.v > 0)) raf = requestAnimationFrame(loopFrame); if (!player.playing) { follow = -1; clearOn(); showHead(); } }
const clearOn = () => { onIds.forEach((id) => evEls.get(id)?.forEach((g) => g.classList.remove('on'))); onIds = []; };
let headEl = null, playIcon = null;
function showHead() {
  if (!player.C || !L) return;
  const t = player.position(), C = player.C;
  const st = C.stepAt(t), mi = C.order[st];
  const k = L.systems.findIndex((S) => S.measures.some((m) => m.mi === mi)), S = L.systems[k];
  if (S) {
    const Ms = S.measures.find((m) => m.mi === mi), x = tickToX(Ms, t - C.at[st]);
    if (!headEl) { headEl = document.createElement('div'); headEl.className = 'head'; }
    if (headEl.parentNode !== sysEls[k].div) sysEls[k].div.append(headEl);
    headEl.hidden = !player.playing && t === 0;
    Object.assign(headEl.style, { transform: `translateX(${x * scale}px)`, left: 0, top: `${(S.top - 1.2) * scale}px`, height: `${(S.bottom - S.top + 2.4) * scale}px` });
    if ((player.playing || conducting) && follow !== k) { follow = k; toBar(mi, conducting ? 'lead' : 'near'); }
  }
  if (player.playing) {
    const now = C.spans.filter((s) => s.t <= t && s.end > t).map((s) => s.id);
    if (now.join() !== onIds.join()) { clearOn(); onIds = now; } // nach jedem Neuzeichnen wieder setzen
    now.forEach((id) => evEls.get(id)?.forEach((g) => { if (g.dataset.id === id) g.classList.add('on'); }));
  }
  if (conducting) desk.show(t, player.playing);
  const r = $('#r-pos');
  if (+r.max !== C.total) r.max = C.total;
  if (!r.matches(':active')) r.value = t;
  r.style.setProperty('--p', `${(t / C.total) * 100}%`);
  const text = `<b>Takt ${mi + 1}</b>${time(C.toSec(t))} / ${time(C.seconds)}`;
  if (showHead.t !== text) $('#t-pos').innerHTML = showHead.t = text;
  if (playIcon !== player.playing) { playIcon = player.playing; $('#b-play').innerHTML = ui(playIcon ? 'pause' : 'play'); $('#b-play').setAttribute('aria-label', playIcon ? 'Pause' : 'Wiedergabe'); }
}
player.onend = () => { clearOn(); showHead(); };
// ================= Dirigentenmodus =================
const desk = new Desk($('#conduct'), (v) => edit((s) => { s.style = v; }, { silent: true }));
let awake = null;
async function conduct(on) {
  if (conducting === on) return;
  if (on) practise(false);
  disarm();
  endLyric();
  sel = null;
  conducting = on;
  $('#app').classList.toggle('conducting', on);
  $('#conduct').hidden = !on;
  follow = -1;
  render.frame = null;
  if (on) desk.open(song, player.C);
  render();
  buttons();
  showHead();
  if (on && !player.playing) toBar(player.C.order[player.C.stepAt(player.position())], 'lead');
  stayAwake(on);
}
async function stayAwake(on) { try { if (on) awake = await navigator.wakeLock?.request('screen'); else { await awake?.release(); awake = null; } } catch { /* Bildschirm darf dann ausgehen */ } }

// ================= Übemodus =================
const training = () => practice.on;
const myPart = () => song.parts.find((p) => p.id === practice.part);
const practice = new Practice($('#practice'), {
  song: () => song,
  leave: () => practise(false),
  tone: firstNote,
  changed(was) {
    store.pref('ueben', practice.save());
    player.countIn = practice.count;
    if (was === 'laut') return player.mixNow(song);
    if (was === 'zählen') return undefined;
    if (was === 'blatt') { render.frame = null; render(); return toBar(player.C.order[player.C.stepAt(player.position())], 'near'); }
    if (was === 'stelle') setPlace();
    player.setSong(song);
    if (was === 'stelle') {
      const r = player.range();
      if (!r) { if (!player.playing) player.seek(0); } else if (player.playing) player.seek(r.a); else player.tick = r.a;
      render();
      toBar(practice.from, 'near');
    }
    if (was === 'stimme') render();
    showHead();
    return undefined;
  },
});
player.view = (s) => practice.view(s);
let loopBefore = null;
function setPlace() { player.loop = practice.place === 'all' ? null : { bars: [practice.from, practice.to] }; }
function practise(on) {
  if (training() === on) return;
  if (on && conducting) conduct(false);
  player.pause();
  clearOn();
  disarm();
  endLyric();
  sel = null;
  if (on) {
    const saved = { only: small() && song.parts.length > 2, ...store.pref('ueben') };
    loopBefore = player.loop;
    setMode('select');
    practice.open(song, choose(song, saved.part, partOf(actPart)?.id), saved);
    setPlace();
  } else { practice.on = false; player.loop = loopBefore; }
  player.countIn = on && practice.count;
  $('#app').classList.toggle('practicing', on);
  $('#practice').hidden = !on;
  follow = -1;
  render.frame = null;
  player.setSong(song);
  render();
  buttons();
  showHead();
  toBar(player.C.order[player.C.stepAt(player.position())], 'near');
  stayAwake(on);
}
// Erster Ton der eigenen Stimme an der Stelle, an der es losgeht
async function firstNote() {
  const r = player.range(), from = r ? r.a : player.tick, p = myPart(), tones = firstTone(song, player.C, p.id, from, r ? r.b : Infinity);
  if (!tones.length) return toast(`${p.name} hat hier keine Noten.`);
  if (player.playing || player.starting) { player.pause(); clearOn(); showHead(); }
  const clef = p.staves[0].clef, ks = song.measures[player.C.order[player.C.stepAt(from)]].ks;
  toast(`${p.name} beginnt mit ${tones.map((m) => M.noteName(clef === 'perc' ? { s: M.DRUMS.find((x) => x.midi === m).step, a: 0 } : M.midiToNote(m, clef, ks), clef)).join(' + ')}.`);
  for (const m of tones) player.note(p, m, 1.6).catch(soundFail);
  return undefined;
}
// Eigene Stimme farbig, die anderen blasser, geübte Takte hinterlegt
function tint() {
  const on = training(), mine = new Set();
  if (!on && !tint.was) return;
  tint.was = on;
  if (on) for (const st of myPart()?.staves || []) for (const m of song.measures) for (const e of m.ev[st.id] || []) { mine.add(e.id); mine.add(`~${e.id}`); }
  for (const g of el.paper.querySelectorAll('.ev')) g.classList.toggle('mine', on && g.dataset.id.split(' ').some((id) => mine.has(id)));
  el.paper.querySelectorAll('.place').forEach((d) => d.remove());
  if (!on || practice.place === 'all') return;
  L.systems.forEach((S, k) => {
    const M0 = S.measures.filter((m) => m.mi >= practice.from && m.mi <= practice.to);
    if (!M0.length) return;
    const a = M0[0], b = M0[M0.length - 1], d = document.createElement('div');
    d.className = 'place';
    Object.assign(d.style, { left: `${a.x * scale}px`, width: `${(b.x + b.w - a.x) * scale}px`, top: `${(S.top - 1.6) * scale}px`, height: `${(S.bottom - S.top + 3.2) * scale}px` });
    sysEls[k].div.prepend(d);
  });
}
function setTempo(v) { edit((s) => { s.tempo = Math.max(20, Math.min(300, Math.round(v))); }, { key: 'tempo' }); }

// ================= Klaviatur =================
let group = null;
// Note, die gerade „wie gespielt“ entsteht: wächst, solange die Taste gedrückt ist
let taken = null;
const beat = (mi) => 60000 / (M.sections(song)[M.sectionAt(song, Math.min(mi, song.measures.length - 1))]?.tempo || song.tempo);
const takenOk = () => taken && lastKey === taken.key && cur === taken.cur;
function take(val) {
  const g = taken;
  g.val = val;
  const r = edit((s) => Spiel.enter(s, g.was, val, g.notes), { key: g.key, live: true });
  if (!r?.ids) { clearTimeout(g.timer); return false; }
  cur = g.cur = r.cur;
  soon(r.ids);
  keys.live(M.DUR_NAME[val[0]] + (val[1] ? ' mit Punkt' : ''));
  return true;
}
function grow() {
  const g = taken, q = (performance.now() - g.t0) / g.beat, lim = Spiel.nextLimit(q);
  if (lim === Infinity) return;
  g.timer = setTimeout(() => { if (taken !== g || !takenOk() || !g.held.size) return; if (take(Spiel.valueOf(lim))) grow(); }, (lim - q) * g.beat + 4);
}
function playNote(sid, note, h, t, slide) { // slide: über die Tasten gewischt, das ist nie ein Akkord
  const drum = clefOf(sid) === 'perc';
  if (!slide && takenOk() && taken.was.cur.sid === sid && t - taken.t0 <= Spiel.CHORD_MS) {
    if (!taken.notes.some((n) => n.s === note.s && n.a === note.a)) { taken.notes = [...taken.notes.filter((n) => n.s !== note.s), note]; take(taken.val); }
  } else {
    endTaken(t);
    taken = { key: `spiel${Date.now()}${Math.random()}`, was: Spiel.remember(song, cur), notes: [note], t0: t, beat: beat(cur.mi), held: new Set(), drum };
    if (!take(drum ? [8, 0] : [16, 0])) { taken = null; return; }
    if (!drum) grow();
  }
  taken.held.add(h);
  h.g = taken;
}
// Der nächste Ton kommt: jetzt steht der Rhythmus fest
function endTaken(t) {
  const g = taken;
  if (!g) return;
  clearTimeout(g.timer);
  if (takenOk() && t !== undefined) {
    const gap = (t - g.t0) / g.beat, val = Spiel.settle(gap, Math.min(gap, ((g.off ?? t) - g.t0) / g.beat), g.drum);
    if (String(val) !== String(g.val)) take(val);
  }
  taken = null;
}
// Was die Klaviatur schreibt, kommt erst nach dem Ton an die Reihe: Beim schnellen Spielen soll nichts stocken
let jobs = [];
const channel = new MessageChannel();
channel.port1.onmessage = () => runKeys();
function runKeys() { const l = jobs; jobs = []; for (const j of l) j(); }
function laterKeys(job) { if (jobs.push(job) === 1) setTimeout(() => channel.port2.postMessage(0), 0); }
const keys = new Keys($('#keys'), {
  state: () => { const p = partOf(actPart) || song.parts[0], i = p.staves.findIndex((s) => s.id === actPart); return { drum: p.inst === 'drums', d: tool.d, value: M.DUR_NAME[tool.d] + (tool.dot ? ' mit Punkt' : ''), target: `${p.name}${p.staves.length > 1 ? (i ? ', linke Hand' : ', rechte Hand') : ''}` }; },
  down(midi, rec, t, slide) {
    const sid = actPart, p = partOf(sid), clef = clefOf(sid), h = { v: null, up: false };
    player.note(p, midi, Infinity).then((v) => { h.v = v; if (h.up) v?.stop(player.ctx.currentTime); }).catch(soundFail);
    if (rec) laterKeys(() => this.write(sid, clef, midi, h, t, slide));
    return h;
  },
  write(sid, clef, midi, h, t, slide) {
    if (!M.staffById(song, sid)) return;
    const note = clef === 'perc' ? { s: M.DRUMS.find((d) => d.midi === midi).step, a: 0 } : M.midiToNote(midi, clef, song.measures[Math.min(cur.mi, song.measures.length - 1)].ks);
    if (cur.sid !== sid) cur = { mi: cur.mi, sid, idx: (song.measures[cur.mi].ev[sid] || []).length };
    if (keys.play && !keys.chord) { sel = null; playNote(sid, note, h, t, slide); return; }
    if (group && group.sid === sid && group.ids.every((id) => M.find(song, id))) edit((s) => { group.ids.forEach((id) => { const e = M.find(s, id).e, n = { ...note }; if (e.n.some((x) => x.t)) n.t = true; M.addToChord(e, n); }); }, { key: group.key, live: true });
    else {
      const key = 'key' + Date.now(), r = edit((s) => M.stepEnter(s, cur, tool.d, tool.dot, [note], tool.tr), { key, live: true });
      if (r?.ids) { group = { ids: r.ids, sid, key }; cur = r.cur; }
    }
    sel = null;
    soon(group?.ids);
  },
  up(h, all, t) {
    h.up = true;
    h.v?.stop(player.ctx.currentTime);
    laterKeys(() => this.ended(h, all, t));
  },
  ended(h, all, t) {
    if (all && !keys.chord) group = null;
    const g = h.g;
    if (!g || g !== taken) return;
    g.held.delete(h);
    if (g.held.size) return;
    clearTimeout(g.timer);
    g.off = t;
    const val = Spiel.valueOf((t - g.t0) / g.beat);
    if (!g.drum && takenOk() && String(val) !== String(g.val)) take(val);
    setTimeout(() => { if (taken === g || !taken) keys.live(''); }, 900);
  },
  chord() { runKeys(); group = null; endTaken(); },
  length(on) { runKeys(); group = null; endTaken(); store.pref('spiel', on); },
  rest() { calm(); group = null; endTaken(); const r = edit((s) => M.stepEnter(s, cur, tool.d, tool.dot, [])); if (r?.cur) cur = r.cur; sel = null; marks(); },
  back() {
    calm();
    group = null;
    endTaken();
    let { mi, idx } = cur;
    while (idx === 0 && mi > 0) { mi--; idx = (song.measures[mi].ev[cur.sid] || []).length; }
    if (!idx) return;
    edit((s) => { M.voice(s.measures[mi], cur.sid).splice(idx - 1, 1); });
    cur = { mi, sid: cur.sid, idx: idx - 1 };
    sel = null;
    marks();
  },
});

// ================= Lieder =================
async function openSong(s, { fresh: isNew = false } = {}) {
  practise(false);
  player.pause();
  armed = null;
  endLyric();
  await flush();
  song = M.validate(s);
  hiddenParts = new Set((store.pref('hide.' + song.id) || []).filter((id) => song.parts.some((p) => p.id === id)));
  // Lied aus einer älteren Fassung: den alten Stand unverändert aufheben, bevor zum ersten Mal neu gespeichert wird
  if (!isNew && (s.v || 1) < 7) { try { if (!(await store.backups(song.id)).some((b) => b.why?.includes('Version 7'))) await store.backup(s, false, 'vor dem Update auf Version 7'); } catch { /* Sicherung ist nur ein Zusatz */ } }
  undo = []; redo = []; sel = null; cur = null; actPart = null; lastKey = null; lastInk = null; pending = null;
  player.loop = null;
  player.tick = 0;
  fixCursor();
  actPart = cur.sid;
  player.setSong(song);
  store.pref('last', song.id);
  store.saveDraft(song);
  $('#saved').textContent = 'Gespeichert';
  render.frame = null;
  render();
  drawMixer();
  buttons();
  if (conducting) desk.open(song, player.C);
  el.scroll.scrollTop = 0;
  if (!$('#keys').hidden) keys.draw();
  if (isNew) { dirty = true; await flush(); } else {
    try { const b = (await store.backups(song.id))[0]; if ((!b || Date.now() - b.time > 12 * 36e5) && song.measures.some((m) => Object.values(m.ev).some((l) => l.length))) await store.backup(song, true); } catch { /* Sicherung ist nur ein Zusatz */ }
  }
  loadFor(song).catch(() => {});
}
const when = (t) => new Date(t).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
async function songsDialog() {
  await flush();
  const d = dialog('Meine Lieder', '', { cls: 'wide' });
  const draw = async () => {
    let list = [];
    try { list = await store.list(); } catch { list = [song]; }
    d.body.innerHTML = `<div class="btns"><button class="btn go" type="button" data-a="new">${ui('plus')}Neues Lied</button><button class="btn" type="button" data-a="foto">${ui('camera')}Noten fotografieren</button><button class="btn" type="button" data-a="import">${ui('import')}Datei öffnen</button><button class="btn" type="button" data-a="all">${ui('safe')}Alle Lieder sichern</button></div><p></p>
    <div class="songs">${list.map((s) => `<div class="song${s.id === song.id ? ' now' : ''}" data-id="${esc(s.id)}"><button class="open" type="button" data-a="open"><b>${esc(s.title)}</b><small>${s.measures.length} Takte, ${time(M.compile(M.validate(s)).seconds)} Minuten, ${esc(s.parts.map((p) => p.name).join(', '))}<br>zuletzt geändert am ${when(s.modified)}</small></button>
      <div class="acts"><button type="button" data-a="rename" aria-label="Umbenennen" title="Umbenennen">${ui('edit')}</button><button type="button" data-a="dup" aria-label="Duplizieren" title="Duplizieren">${ui('copy')}</button><button type="button" data-a="safe" aria-label="Sicherungskopien" title="Sicherungskopien">${ui('safe')}</button><button class="warn" type="button" data-a="del" aria-label="Löschen" title="Löschen">${ui('trash')}</button></div></div>`).join('')}</div>
    <h3>Beispiellieder</h3><div class="songs">${EXAMPLES.map(([k, n, info]) => `<div class="song demo"><button class="open" type="button" data-a="demo" data-k="${k}"><b>${n}</b><small>${info}</small></button></div>`).join('')}</div>`;
  };
  d.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const id = b.closest('[data-id]')?.dataset.id, s = id && (id === song.id ? song : M.validate(await store.get(id)));
    if (b.dataset.a === 'new') { d.close(); newDialog(); }
    if (b.dataset.a === 'demo') { d.close(); await openSong(await EXAMPLES.find((x) => x[0] === b.dataset.k)[3](), { fresh: true }); toast('Das Beispiel ist jetzt eins deiner Lieder. Du kannst es ändern, wie du willst.'); }
    if (b.dataset.a === 'import') pickFile(() => d.close());
    if (b.dataset.a === 'foto') { d.close(); photo(); }
    if (b.dataset.a === 'all') { const list = await store.list(); deliver(new Blob([JSON.stringify({ app: 'karls-notenatelier-sammlung', v: 1, songs: list })], { type: 'application/json' }), `Notenatelier-Sicherung-${new Date().toLocaleDateString('sv')}.json`, `${list.length} Lieder in einer Datei. Zum Zurückholen: „Datei öffnen“.`); }
    if (b.dataset.a === 'open') { d.close(); if (id !== song.id) openSong(s); }
    if (b.dataset.a === 'rename') ask('Lied umbenennen', 'Titel', s.title, async (v) => { if (id === song.id) { edit((q) => { q.title = v; }); await flush(); } else { s.title = v; s.modified = Date.now(); await store.put(s); } draw(); });
    if (b.dataset.a === 'dup') { const c = clone(s); c.id = M.uid(); c.title = `${s.title} (Kopie)`; c.created = c.modified = Date.now(); await store.put(c); toast('Lied dupliziert.'); draw(); }
    if (b.dataset.a === 'safe') backupDialog(s);
    if (b.dataset.a === 'del' && await confirmBox(`„${s.title}“ löschen?`, 'Das Lied und seine Sicherungskopien werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.', 'Endgültig löschen')) {
      if (id === song.id) { clearTimeout(saveTimer); dirty = false; player.pause(); }
      await store.remove(id);
      if (id === song.id) { const rest = await store.list(); await openSong(rest[0] || M.newSong('Mein erstes Lied'), { fresh: !rest.length }); }
      draw();
    }
  });
  await draw();
}
function newDialog() {
  const d = dialog('Neues Lied', `<form><label class="field">Titel<input id="nt" maxlength="80" autocomplete="off" placeholder="Mein neues Lied" autofocus></label><div id="cp"></div>
    <div class="cols"><label class="field">Taktart<select id="nts">${M.TIMES.map((t) => `<option ${t === '4/4' ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label class="field">Tonart<select id="nks">${M.KEYS.map(([k, n]) => `<option value="${k}" ${k ? '' : 'selected'}>${n}</option>`).join('')}</select></label><label class="field">Tempo<input id="ntp" type="number" inputmode="numeric" min="20" max="300" value="100"></label><label class="field">Takte<select id="nb"><option>4</option><option selected>8</option><option>16</option><option>32</option></select></label></div>
    <div class="btns stick"><button class="btn go">Lied anlegen</button><span id="cn"></span></div></form>`, { cls: 'wide' });
  const pick = castPicker(d.$('#cp'), { have: { piano: 1 }, onchange: (n) => { const l = Object.values(n).reduce((a, b) => a + b, 0); d.$('#cn').textContent = l ? `${l} ${l === 1 ? 'Stimme' : 'Stimmen'}` : 'Ohne Auswahl: Klavier'; } });
  d.$('form').onsubmit = (e) => {
    e.preventDefault();
    const insts = pick.list();
    const s = M.newSong(d.$('#nt').value.trim() || 'Mein neues Lied', { insts: insts.length ? insts : ['piano'], bars: +d.$('#nb').value, ts: d.$('#nts').value.split('/').map(Number), ks: +d.$('#nks').value, tempo: Math.max(20, Math.min(300, +d.$('#ntp').value || 100)) });
    d.close();
    openSong(s, { fresh: true }).then(() => setMode('write'));
  };
}
async function backupDialog(s) {
  const d = dialog('Sicherungskopien', '', { cls: 'small' });
  const draw = async () => {
    const l = await store.backups(s.id);
    d.body.innerHTML = `<p>Von „${esc(s.title)}“. Beim Öffnen legt die App automatisch eine Kopie an, höchstens alle zwölf Stunden. Die Kopien liegen in diesem Browser. Für ein anderes Gerät exportiere eine Projektdatei.</p><div class="btns"><button class="btn go" type="button" data-b="now">${ui('safe')}Jetzt sichern</button></div><p></p><div class="menu">${l.map((b, i) => `<button type="button" data-b="${i}">${ui('undo')}<span>${when(b.time)}${b.why ? ` (${esc(b.why)})` : b.auto ? ' (automatisch)' : ''}, ${b.data.measures.length} Takte</span></button>`).join('') || '<p>Noch keine Kopie vorhanden.</p>'}</div>`;
    d.body.onclick = async (e) => {
      const b = e.target.closest('[data-b]');
      if (!b) return;
      if (b.dataset.b === 'now') { await store.backup(s); toast('Sicherungskopie angelegt.'); return draw(); }
      const x = l[+b.dataset.b];
      if (!await confirmBox('Diese Kopie wiederherstellen?', `Stand vom ${when(x.time)}. Der jetzige Stand wird vorher selbst gesichert.`, 'Wiederherstellen')) return;
      await store.backup(s);
      const r = { ...M.validate(x.data), id: s.id, modified: Date.now() };
      document.querySelectorAll('dialog').forEach((q) => q.close());
      dirty = false;
      await openSong(r, { fresh: true });
      toast('Kopie wiederhergestellt.');
    };
  };
  await draw();
}
function songDialog() {
  const d = dialog('Lied-Einstellungen', `<label class="field">Titel<input id="st" maxlength="80" autocomplete="off"></label><label class="field">Komponiert von<input id="sc" maxlength="80" autocomplete="off" placeholder="Dein Name"></label><label class="field">Tempo (Viertel pro Minute)<input id="sb" type="number" inputmode="numeric" min="20" max="300"></label>
    <div class="menu"><button type="button" data-a="time">${ui('gear')}<span>Taktart: ${song.measures[0].ts.join('/')}</span></button><button type="button" data-a="key">${ui('tie')}<span>Tonart: ${M.KEYS.find((k) => k[0] === song.measures[0].ks)[1]}</span></button><button type="button" data-a="pitch">${ui('pitch')}<span>Höher oder tiefer</span></button><button type="button" data-a="safe">${ui('safe')}<span>Sicherungskopien</span></button></div>`, { cls: 'small' });
  d.$('#st').value = song.title; d.$('#sc').value = song.composer; d.$('#sb').value = Math.round(song.tempo);
  d.$('#st').onchange = () => edit((s) => { s.title = d.$('#st').value.trim() || s.title; });
  d.$('#sc').onchange = () => edit((s) => { s.composer = d.$('#sc').value.trim(); });
  d.$('#sb').onchange = () => { if (+d.$('#sb').value) setTempo(+d.$('#sb').value); };
  d.body.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; d.close(); ({ time: () => timeDialog(0), key: () => keyDialog(0), pitch: () => pitchDialog(ctx), safe: () => backupDialog(song) })[a](); });
}

// ================= Export und Import =================
const fileName = (ext) => `${song.title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'Lied'}${ext}`;
function deliver(blob, name, text = '') {
  const url = URL.createObjectURL(blob), kb = blob.size / 1024, file = new File([blob], name, { type: blob.type }), share = matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] });
  const d = dialog('Datei ist fertig', `<p><b>${esc(name)}</b><br>${kb > 900 ? (kb / 1024).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(kb)) + ' KB'}</p>${text ? `<p>${esc(text)}</p>` : ''}<div class="btns"><a class="btn go" id="dl">${ui('import')}Herunterladen</a>${share ? `<button class="btn" type="button" id="sh">${ui('share')}Teilen</button>` : ''}</div>`, { cls: 'small', onclose: () => setTimeout(() => URL.revokeObjectURL(url), 60000) });
  const a = d.$('#dl');
  a.href = url;
  a.download = name;
  if (share) d.$('#sh').onclick = () => navigator.share({ files: [file], title: song.title }).catch(() => {});
}
function exportDialog() {
  const d = dialog('Exportieren', `<div class="exp"><button type="button" data-e="mp3">${ui('wave')}<b>Musikdatei (MP3)</b><small>Klein und überall abspielbar, zum Anhören und Verschicken.</small></button><button type="button" data-e="wav">${ui('wave')}<b>Audiodatei (WAV)</b><small>In voller Qualität, aber groß. Stumme Instrumente fehlen darin.</small></button><button type="button" data-e="pdf">${ui('file')}<b>Notenblatt (PDF)</b><small>Zum Ausdrucken und Nachspielen, im Format A4.</small></button>${song.parts.length > 1 ? `<button type="button" data-e="part">${ui('cast')}<b>Einzelstimme (PDF)</b><small>Nur die Noten für ein Instrument, zum Verteilen an Mitspieler.</small></button>` : ''}<button type="button" data-e="midi">${ui('keys')}<b>MIDI-Datei</b><small>Für andere Musikprogramme und Keyboards.</small></button><button type="button" data-e="xml">${ui('file')}<b>MusicXML</b><small>Für andere Notenprogramme, zum Beispiel MuseScore.</small></button><button type="button" data-e="json">${ui('edit')}<b>Projektdatei</b><small>Zum Weiterbearbeiten hier im Notenatelier, auch auf einem anderen Gerät.</small></button></div><div class="btns"><button class="btn" type="button" data-e="import">${ui('import')}Projektdatei öffnen</button></div>`);
  d.body.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-e]')?.dataset.e;
    if (!k) return;
    d.close();
    if (k === 'import') return pickFile();
    if (k === 'json') return deliver(new Blob([JSON.stringify(song)], { type: 'application/json' }), fileName('.notenatelier.json'));
    if (k === 'midi') return deliver(songMidi(song), fileName('.mid'));
    if (k === 'xml') return deliver(songXml(song), fileName('.musicxml'));
    if (k === 'pdf') return deliver(songPdf(song), fileName('.pdf'));
    if (k === 'part') { menu('Welche Stimme?', song.parts.map((p) => ({ icon: 'file', text: p.name, run: () => deliver(songPdf(song, p.id), fileName(` - ${p.name.replace(/[\\/:*?"<>|]+/g, ' ')}.pdf`)) }))); return; }
    const w = dialog('Audiodatei wird berechnet', '<div class="bar"><i id="pb"></i></div><p>Das dauert je nach Länge des Liedes ein paar Sekunden.</p>', { cls: 'small' });
    try { const b = await (k === 'mp3' ? songMp3 : songWav)(clone(song), (p) => { const i = w.$('#pb'); if (i) i.style.width = `${p * 100}%`; }); w.close(); deliver(b, fileName(`.${k}`)); } catch (err) { console.warn(err); w.close(); toast('Die Audiodatei konnte nicht berechnet werden. Schließe andere Apps und versuche es noch einmal.', true, 6000); }
  });
}
// Notenblatt als Foto oder Bild: Knopf, Einfügen (Strg+V) oder ins Fenster ziehen
function photo(files) { practise(false); conduct(false); disarm(); endLyric(); photoDialog(ctx, files); }
addEventListener('paste', (e) => {
  if (document.querySelector('dialog[open]') || e.target.closest?.('input, textarea')) return;
  const l = imagesOf(e.clipboardData);
  if (l.length) { e.preventDefault(); photo(l); }
});
function pickFile(after) {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = '.json,application/json';
  i.onchange = async () => { const f = i.files[0]; if (f && await importText(await f.text())) after?.(); };
  i.click();
}
async function importText(text) {
  try {
    const o = JSON.parse(text);
    if (o?.app === 'karls-notenatelier-sammlung') {
      const have = new Set((await store.list()).map((s) => s.id));
      let n = 0;
      for (const x of o.songs) { const s = M.validate(x); if (have.has(s.id)) { s.id = M.uid(); s.title += ' (aus Sicherung)'; } await store.put(s); n++; }
      toast(`${n} Lieder zurückgeholt. Du findest sie unter „Meine Lieder“.`);
      return true;
    }
    const s = M.validate(o);
    if (await store.get(s.id)) { s.id = M.uid(); s.title += ' (importiert)'; }
    await openSong(s, { fresh: true });
    toast(`„${s.title}“ geöffnet.`);
    return true;
  } catch (e) { toast(e instanceof SyntaxError ? 'Diese Datei lässt sich nicht lesen. Wähle eine Projektdatei aus Karls Notenatelier.' : e.message, true); return false; }
}
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', async (e) => { e.preventDefault(); const l = imagesOf(e.dataTransfer); if (l.length) { if (!document.querySelector('dialog[open]')) photo(l); return; } const f = e.dataTransfer?.files?.[0]; if (f) importText(await f.text()); });

// ================= Hilfe =================
let installEvent = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
function moreMenu() {
  const own = (store.pref('own') || []).length, standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  menu('Notenatelier', [
    { icon: 'help', text: 'So geht’s', run: help },
    ...(standalone ? [] : [{ icon: 'install', text: 'Auf den Startbildschirm legen', run: async () => { if (installEvent) { installEvent.prompt(); installEvent = null; } else dialog('Auf den Startbildschirm', '<h3>iPad und iPhone</h3><p>In Safari auf Teilen tippen, dann auf „Zum Home-Bildschirm“.</p><h3>Android</h3><p>In Chrome oben rechts auf ⋮ tippen, dann auf „App installieren“.</p><h3>Computer</h3><p>In Chrome oder Edge auf das Installieren-Symbol in der Adresszeile klicken.</p>', { cls: 'small' }); } }]),
    { icon: 'pen', text: 'Handschrift einstellen', run: () => {
      const d = dialog('Handschrift', `<label class="field">Erkennung startet nach dem letzten Strich<select id="dl"><option value="450">schnell (0,5 Sekunden)</option><option value="700">normal (0,7 Sekunden)</option><option value="1100">langsam (1,1 Sekunden)</option><option value="1700">sehr langsam (1,7 Sekunden)</option></select></label><p>${own ? `Aus deinen Korrekturen gelernt: ${own} Zeichen.` : 'Wenn du eine falsch erkannte Note korrigierst, merkt sich die App deine Schreibweise.'}</p>${own ? '<div class="btns"><button class="btn" type="button" id="fo">Gelerntes vergessen</button></div>' : ''}`, { cls: 'small' });
      d.$('#dl').value = String(store.pref('delay') || 700);
      d.$('#dl').onchange = () => store.pref('delay', +d.$('#dl').value);
      if (own) d.$('#fo').onclick = () => { store.pref('own', []); loadOwn([]); d.close(); toast('Die Erkennung startet wieder von vorn.'); };
    } },
    { icon: 'songs', text: 'Beispiellied öffnen', run: () => openSong(demoSong(), { fresh: true }) },
    { icon: 'lyric', text: 'Beispiel mit singendem Chor öffnen', run: () => openSong(birdSong(), { fresh: true }) },
    { icon: 'songs', text: 'Rocklied mit Chor und Band öffnen', run: () => openSong(rockSong(), { fresh: true }) },
    { icon: 'cast', text: 'Beispiel für Chor und Orchester öffnen', run: () => openSong(choirSong(), { fresh: true }) },
    { icon: 'section', text: 'Das ist neu', run: news },
    { icon: 'file', text: 'Quellen und Lizenzen', run: () => dialog('Quellen und Lizenzen', `<div class="credits"><p>Karls Notenatelier von Karl Warnecke, Version ${VERSION}. Alle Lieder bleiben auf deinem Gerät, nichts davon wird übertragen.</p><ul><li>Notenzeichen: Bravura von Steinberg, SIL Open Font License 1.1</li><li>Klavierklang: Salamander Grand Piano von Alexander Holm, CC BY 3.0, gekürzt</li><li>Orchester: VSCO 2 Community Edition von Versilian Studios und Versilian Community Sample Library, CC0</li><li>Schlagzeug: Virtuosity Drums von Versilian Studios und Karoryfer Samples, CC0. Gitarre: Spanish Classical Guitar von Freepats, CC0. Bass: Black And Blue Basses von Karoryfer Samples, CC0</li><li>Chorstimmen: VocalSet von J. Wilkins, P. Seetharaman, A. Wahl und B. Pardo (2018), 20 echte Sängerinnen und Sänger, CC BY 4.0, geschnitten und auf eine Tonhöhe gezogen</li><li>Klare Stimmen und Mitlaute des Liedtexts: aus der freien Stimme „Thorsten“ von Thorsten Müller und Dominik Kreutz, CC0</li><li>Lied „Alle Vögel sind schon da“: Volksweise, Text von Hoffmann von Fallersleben, gemeinfrei</li><li>Handschrifterkennung: eigenes neuronales Netz, trainiert mit dem HOMUS-Datensatz von J. Calvo-Zaragoza und J. Oncina (2014), für die Lautstärkezeichen zusätzlich mit freien Handschrift-Schriften von Google Fonts</li><li>Schriften: Hanken Grotesk und Old Standard, SIL Open Font License 1.1</li></ul><p><a href="https://apps.karl-warnecke.de/impressum">Impressum</a> und <a href="https://apps.karl-warnecke.de/datenschutz">Datenschutz</a></p></div>`) },
  ]);
}
function help() {
  dialog('So geht’s', `<h3>Mit der Hand schreiben</h3><p>Tippe auf „Handschrift“ und zeichne auf die Linien. Kurz nach dem letzten Strich wird daraus eine echte Note. Die Höhe des Notenkopfs bestimmt den Ton.</p><ul><li>Kopf ausgemalt und Hals: Viertelnote. Kopf offen und Hals: halbe Note. Nur offener Kopf: ganze Note.</li><li>Ein Fähnchen: Achtel, zwei Fähnchen: Sechzehntel. Auch Noten mit Balken gehen.</li><li>Punkt rechts neben die Note: punktiert. Kreuz, B und Auflösungszeichen links davor.</li><li>Kopf über oder unter eine Note: Akkord.</li><li>Ganze Pause unter die zweite Linie von oben, halbe Pause auf die mittlere Linie.</li><li>Senkrechter Strich durch alle fünf Linien: neuer Takt.</li><li>Kräftig durchstreichen: löschen.</li><li>Unter die Noten: p, mp, mf, f, pp, ff und Gabeln für lauter und leiser.</li><li>Punkt über oder unter dem Kopf: Staccato. Kleiner Keil: Akzent. Bogen mit Punkt darüber: Fermate.</li><li>Bogen von Note zu Note: Haltebogen bei gleichen Tönen, sonst Bindebogen.</li><li>Senkrechter Strich mit zwei Punkten: Wiederholung.</li></ul><p>Falsch erkannt? Tippe unten in der Karte auf das richtige Zeichen. Die App lernt dabei deine Schrift.</p>
  <h3>Takte zu anderen Instrumenten kopieren</h3><p>Tippe oben auf „Kopieren“ und dann auf einen Takt. Er bekommt einen gelben Rahmen. Zieh ihn nach unten oder oben: Jedes Instrument, über das du ziehst, bekommt dieselben Noten. Mehrere Takte wählst du, indem du auf den ersten und dann auf den letzten tippst. Soll nicht jedes Instrument dazwischen mitspielen, tippe auf „Instrumente wählen“. An eine andere Stelle kommt der Takt mit „Kopieren“, dort antippen und „Einfügen“. Die Töne heißen überall gleich: Ein C bleibt ein C, im Bassschlüssel klingt es nur tiefer. Schaltest du „Oktave anpassen“ aus, bleibt auch die Höhe genau gleich. Was vorher dort stand, wird ersetzt. Der Pfeil oben macht es rückgängig.</p>
  <h3>Noten fotografieren</h3><p>Tippe unten auf die Kamera. Dann fotografierst du ein Notenblatt, suchst ein Bild aus oder fügst ein kopiertes Bild ein, am Computer auch mit Strg+V. Die App liest Schlüssel, Tonart, Taktart, Töne, Pausen und Vorzeichen. Rote Takte solltest du mit dem Foto vergleichen: Tippe darauf, dann siehst du oben die Stelle. Danach kommen die Noten in ein neues Lied oder ans Ende von deinem. Am besten klappt es mit gedruckten Noten, flach hingelegt, bei gutem Licht und mit einer Seite pro Foto. Handgeschriebene Noten, Liedtext und Lautstärken liest die App nicht. Das Foto bleibt auf deinem Gerät.</p>
  <h3>Summen</h3><p>Tippe unten auf „Summen“ und dann auf „Aufnehmen“. Summ, sing mit Text oder „da da da“, oder pfeif, und die App schreibt die Noten. Schiefe Töne rückt sie gerade, Tempo, Taktart und Tonart findet sie selbst. Die Tonart steht unter den Noten, dort kannst du sie auch ändern. Singst du tief, schreibt sie im Bassschlüssel. Danach suchst du aus, welches Instrument deine Melodie spielt. Stimmt ein Ton nicht, tippe ihn an und schieb ihn höher oder tiefer. Sind es zu viele oder zu wenige Noten, tippe darunter auf „Weniger“ oder „Mehr“. Ganz sicher geht es mit Mittippen: Tippe beim Singen bei jedem neuen Ton auf das große Feld, dann schreibt die App genau so viele Noten. Stimmt der Rhythmus nicht, hilft „Rhythmus und Tonhöhe anpassen“. Mit „Schlagzeug mit dem Mund“ wird aus „bum ts ka ts“ ein Trommelrhythmus. „Mit Takt“ zählt vor, und du kannst zu deinem Lied eine zweite Stimme summen. Setz dabei Kopfhörer auf. Deine Stimme bleibt auf dem Gerät und wird nicht gespeichert.</p><h3>Begleitung und Stimmsatz</h3><p>Beides findest du in der Instrumentenliste. „Begleitung“ schreibt zu deiner Melodie zum Beispiel Klavier, eine Rockband oder ein großes Orchester. „Stimmsatz“ macht aus einer Melodie vier Stimmen für Chor, Streicher, Blech oder Holzbläser. Hör dir die Vorschläge an, tausche einzelne Akkorde oder lass dir andere geben. Es sind normale Noten, du kannst danach alles ändern.</p><h3>Noten bearbeiten</h3><p>Note antippen und nach oben, unten oder zur Seite ziehen. Die Karte unten ändert Wert, Vorzeichen und Tonhöhe. Eine gelöschte Note wird zur Pause; löschst du auch die Pause, rücken die Noten nach.</p><h3>Takte und Abschnitte</h3><p>Die Zahl über jedem Takt öffnet das Taktmenü. Mit den Plus-Schaltflächen kommen Takte, Notenzeilen und Abschnitte dazu. „Abschnitt kopieren“ über den Noten macht aus dem ersten Refrain den zweiten: Du wählst, wo er stehen soll, und ob der Liedtext mitkommt.</p>
  <h3>Lautstärke, Bögen und andere Zeichen</h3><p>Tippe auf eine Note und dann in der Leiste „Zeichen“ auf das passende Symbol. Bei Gabeln und Bögen tippst du danach auf die letzte Note. Noch einmal antippen entfernt ein Zeichen.</p><ul><li>Lautstärken gelten für die ganze Stimme, bis eine neue kommt. Ohne Angabe klingt alles mezzoforte.</li><li>„Solo bis Tutti“ bestimmt, wer in welchen Takten spielt. Von Solo bis Quartett singt im Chor je Stimme nur eine Person.</li><li>„Tempo“ ändert die Geschwindigkeit ab einem Takt oder wird nach und nach langsamer und schneller. „Spieltechnik“ schaltet auf Pizzicato, Tremolo oder Dämpfer um.</li><li>„Liedtext“ schreibt unter die Noten: Leertaste springt zur nächsten Note, ein Strich trennt Silben.</li></ul>
  <h3>Orchester und Mischpult</h3><p>In der Instrumentenliste stellt „Orchester“ die Besetzung zusammen, „Klang“ zeigt Position, Hall, Bässe und Höhen. „Bühne“ wählt den Raum: Stelle dort Instrumente und Chor dazu und ziehe sie an ihren Platz. Weiter hinten klingt es entfernter. Das Auge blendet eine Stimme im Blatt aus, sie klingt aber weiter. Alle Stimmen sind so notiert, wie sie klingen, auch Klarinette, Saxofon, Trompete und Horn.</p>
  <h3>Klaviatur</h3><p>Bei „Länge: wie gespielt“ zählt, wie lange du drückst. Beim Tempo 100 ist eine halbe Sekunde ein Viertel, zwei Sekunden eine Ganze. Bei schnellen Läufen zählt der Abstand der Töne. Drückst du zwei Tasten zusammen, wird daraus ein Zweiklang. Spielst du langsamer als das eingestellte Tempo, stelle das Tempo niedriger. Ein Tipp auf „Länge“ wechselt zum festen Notenwert aus der Werkzeugleiste.</p><h3>Chor mit Liedtext</h3><p>Füge Sopran, Alt, Tenor oder Bass hinzu, schreibe Noten und darunter den Liedtext. Bei der Wiedergabe singen die Stimmen den Text. Trenne Silben mit einem Strich, dann passt jede Silbe auf ihre Note. Eine Chorstimme ohne eigenen Text singt den der anderen mit. Ohne Text singt der Chor einen Vokal. Unter „Chor“ in der Instrumentenliste wählst du Chorart, Größe und Vokal. Gesungene Vokale sind echte Aufnahmen, die Mitlaute berechnet das Gerät. Darum ist der Text nicht ganz so deutlich wie bei einem echten Chor.</p>
  <h3>Üben</h3><p>Die Zielscheibe unten öffnet den Übemodus. Wähle deine Stimme: Sie ist im Blatt blau und klingt lauter als die anderen. Stell das Tempo langsamer und lass einen Abschnitt oder einzelne Takte in Schleife laufen. „Anfangston hören“ gibt dir den ersten Ton, dann zählt die App einen Takt vor. Kannst du deine Stimme schon, stell „Meine Stimme“ auf aus und sing selbst mit. Ein Tipp auf einen Takt springt dorthin. Am Lied ändert sich dabei nichts.</p><h3>Höher oder tiefer</h3><p>„Tonhöhe“ in der Instrumentenliste schiebt das ganze Lied nach oben oder unten. Darunter siehst du, wie hoch und tief jede Chorstimme dann singen muss.</p>
  <h3>Dirigentenmodus</h3><p>Der Taktstock unten zeigt die ganze Partitur, wer gerade spielt und wer gleich einsetzt. Das Blatt läuft von selbst mit. Ein Tipp auf einen Takt springt dorthin.</p><h3>Tasten am Computer</h3><p>Leertaste: abspielen. 1 bis 6: Notenwert. T: Triole. C D E F G A H: Note eingeben. R: Pause. Pfeile: Note bewegen oder nächste wählen. Entf: löschen. Strg+Z: rückgängig.</p>`);
}

function news() {
  dialog('Neu in Version 8', '<p>Deine Lieder sind alle noch da, und alles von vorher geht noch.</p><ul><li>Neu in 8.5, Klaviatur: Auch beim Mitschreiben klingt jeder Ton sofort, egal wie schnell du spielst. Du kannst jetzt auch über die Tasten wischen</li><li>Neu in 8.5, Summen für jedes Instrument: Wähle zuerst, wer spielen soll, und summ dann ein Instrument nach dem anderen zu deinem Lied dazu. Beim Klavier gibt es rechte Hand, linke Hand oder beide. Schnelle Töne werden schnelle Noten, lange Töne lange</li><li>Neu in 8.4, Kopieren in den Bassschlüssel: Aus einem C wird wieder ein C, nur tiefer. Die Noten stehen jetzt richtig in den Bass-Linien statt hoch darüber</li><li>Neu in 8.3, Fotos vom Chorblatt: Zeilen mit viel Liedtext dazwischen bleiben zusammen, und Wiederholungen mit 1. und 2. Schluss liest die App auch</li><li>Neu in 8.2, Klammern auf Fotos: Stehen Melodie und Bass unter einer Klammer, klingen sie zusammen. Unter „Was klingt zusammen?“ kannst du es auch selbst wählen</li><li>Neu in 8.1, Takte kopieren: Tippe oben auf „Kopieren“, dann auf einen Takt, und zieh ihn auf andere Instrumente. Alle bekommen dieselben Noten</li><li>Noten fotografieren: Tippe unten auf die Kamera und fotografiere ein gedrucktes Notenblatt. Die App liest Töne, Pausen, Vorzeichen und Taktart und schreibt sie als echte Noten auf</li><li>Bild einfügen: Du kannst auch ein Bild oder einen Screenshot mit Noten kopieren und einfügen, am Computer mit Strg+V</li><li>Vergleichen: Die App zeigt dir zu jedem Takt das Stück Foto dazu und sagt, wo sie unsicher ist</li></ul><h3>Aus Version 7</h3><ul><li>Summen: Du summst, singst oder pfeifst eine Melodie, und die App schreibt die Noten. Danach spielt sie jedes Instrument, das du willst</li><li>Schlagzeug mit dem Mund: Aus „bum ts ka ts“ wird ein Trommelrhythmus</li><li>Begleitung: Die App schreibt zu deiner Melodie Klavier, eine Band oder ein ganzes Orchester. Akkorde kannst du tauschen</li><li>Stimmsatz: Aus einer Melodie werden vier Stimmen für Chor, Streicher, Blech oder Holzbläser</li><li>Triolen: drei Noten auf einen Schlag, neben dem Punkt in der Werkzeugleiste</li><li>Neu in 7.3: Zwischentöne beim Rutschen von Ton zu Ton werden strenger weggelassen. Und du kannst beim Summen mittippen: ein Tipp, eine Note</li><li>Neu in 7.2: Das Summen liest deine ganze Melodie auf einmal. Gehst du hoch, gehen auch die Noten hoch, und schiefe Töne landen öfter richtig. Du kannst auch mit Text singen, siehst gleich deine Tonart, und tiefe Stimmen stehen im Bassschlüssel</li><li>Neu in 7.1: Das Summen schreibt nur noch, was du wirklich summst. Hineinrutschen, Wackeln und das Metronom aus dem Lautsprecher werden keine Noten mehr. Passt es noch nicht, tippe unter den Noten auf „Weniger“ oder „Mehr“</li></ul><h3>Aus Version 6</h3><ul><li>Neues Beispiellied „Der Ausstieg“: Karl hat es selbst komponiert. Du findest es unter „Meine Lieder“</li><li>Laute Stellen: Der Ton bricht nicht mehr ab, wenn viele Instrumente laut und schnell spielen, und übersteuert nicht mehr</li><li>Übemodus: „Üben“ (die Zielscheibe unten) macht deine Stimme lauter und blau, spielt langsamer, wiederholt schwere Stellen, gibt den Anfangston und zählt vor</li><li>Höher oder tiefer: „Tonhöhe“ in der Instrumentenliste schiebt das ganze Lied und zeigt, ob es für den Chor noch gut zu singen ist</li><li>Bühne: Instrumente verdecken sich nicht mehr</li></ul><h3>Aus Version 5</h3><ul><li>„Klare Stimmen“. Sopran, Alt, Tenor und Bass singen deinen Text nah, fast ohne Hall und viel verständlicher. Einen großen Chor wählst du weiter unter „Chor“</li><li>„Abschnitt kopieren“ macht aus Refrain 1 mit einem Tipp Refrain 2, samt Liedtext und Zeichen</li><li>Neues Rocklied „Lauter als der Regen“: Alle Beispiellieder stehen jetzt unter „Meine Lieder“</li><li>Neuer Chor aus 20 echten Stimmen: jede Person mit eigenem Vibrato und eigenem Einsatz, 4 bis 100 Sänger</li><li>Konzertchor, Kirchenchor, Kinderchor, Jugendchor, Frauenchor und Männerchor, auf Ah, Oh, Uh oder mit Liedtext</li><li>Alle Instrumente neu aufgenommen: leise und laute Töne klingen wirklich verschieden, Bläser atmen, Streicher wechseln den Bogen</li><li>Bühne: Stelle Klavier, Chor und alle anderen hin, wo du willst, im Konzertsaal, Opernhaus, Tonstudio, in Kirche oder Kathedrale</li><li>Tempowechsel, Pizzicato, Tremolo, Dämpfer und Tenuto</li><li>Neues Mischpult mit Pegelanzeige, Bässen und Höhen</li><li>Ein Dirigent schlägt den Takt und gibt Einsätze</li><li>Export als MP3 und MusicXML</li></ul>', { cls: 'small' });
}

// ================= Tastatur =================
addEventListener('keydown', (e) => {
  if (e.target.closest('input:not([type=range]), select, textarea') || document.querySelector('dialog[open]')) return;
  const k = e.key, ctrl = e.ctrlKey || e.metaKey;
  const go = (f) => { e.preventDefault(); f(); };
  if (tool.mode === 'bars' && !conducting && !training() && barTools.key(e, ctrl ? k.toLowerCase() : k, ctrl)) return;
  if (ctrl && training()) return;
  if (ctrl) { if (k === 'z' && !e.shiftKey) go(() => step(undo, redo)); else if (k === 'y' || (k.toLowerCase() === 'z' && e.shiftKey)) go(() => step(redo, undo)); else if (k === 's') go(() => { flush(); toast('Lieder werden automatisch gespeichert.'); }); return; }
  if (k === ' ') return go(() => $('#b-play').click());
  if (k === 'Escape') return go(() => { if (training()) return practise(false); if (conducting) return conduct(false); if (armed) return disarm(); sel = null; marks(); buttons(); });
  if (conducting || training()) return;
  if (k >= '1' && k <= '6') return go(() => { setValue(REC_D[+k - 1]); buttons(); if (!$('#keys').hidden) keys.draw(); });
  if (k === '.') return go(() => $('#m-dot').click());
  if (k === 'Delete' || k === 'Backspace') return go(() => (sel ? deleteSel() : keys.api.back()));
  if (k === 'ArrowUp' || k === 'ArrowDown') { if (sel) go(() => moveSel((k === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 7 : 1))); return; }
  if (k === 'ArrowLeft' || k === 'ArrowRight') return go(() => {
    const sid = cur.sid, all = song.measures.flatMap((m) => m.ev[sid] || []), i = sel ? all.findIndex((x) => x.id === sel.id) : -1, n = all[i < 0 ? 0 : i + (k === 'ArrowRight' ? 1 : -1)];
    if (n) { select(n.id, n.n.length ? 0 : null); toBar(cur.mi, 'near'); hear(n, sid); }
  });
  if (k.toLowerCase() === 't') return go(() => $('#m-trio').click());
  if (k.toLowerCase() === 'r') return go(() => keys.api.rest());
  const i = 'cdefgah'.indexOf(k.toLowerCase() === 'b' ? 'h' : k.toLowerCase());
  if (i >= 0 && k.length === 1) go(() => {
    const clef = clefOf(cur.sid), l = song.measures[cur.mi]?.ev[cur.sid] || [], ref = l.slice(0, cur.idx).reverse().find((x) => x.n.length)?.n[0]?.s ?? M.CLEFS[clef].bottom + 4;
    let s = Math.round((ref - i) / 7) * 7 + i;
    if (clef === 'perc') s = M.drumAt(s).step;
    const r = edit((q) => { const m = q.measures[cur.mi]; return M.stepEnter(q, cur, tool.d, tool.dot, [{ s, a: tool.acc ?? (m && clef !== 'perc' ? M.impliedAlter(m, cur.sid, cur.idx, s) : 0) }], tool.tr); });
    if (r?.cur) { cur = r.cur; sel = null; marks(); fresh(r.ids); const f = M.find(song, r.ids[0]); hear(f.e, f.sid); toBar(Math.min(cur.mi, song.measures.length - 1), 'near'); }
  });
});

// ================= Start =================
function wire() {
  const set = (id, html, fn) => { const b = $(id); if (html) b.innerHTML = html; b.addEventListener('click', fn); };
  set('#b-songs', `${ui('songs')}<span>Meine Lieder</span>`, songsDialog);
  $('#b-songs').setAttribute('aria-label', 'Meine Lieder');
  set('#b-title', '', songDialog);
  set('#b-undo', ui('undo'), () => step(undo, redo));
  set('#b-redo', ui('redo'), () => step(redo, undo));
  set('#b-export', `${ui('share')}<span>Export</span>`, exportDialog);
  $('#b-export').setAttribute('aria-label', 'Exportieren');
  set('#b-more', ui('help'), moreMenu);
  set('#b-mixer', ui('mixer'), () => { el.mixer.classList.toggle('shut'); if (!overlay.matches) store.pref('mixer', !el.mixer.classList.contains('shut')); render(); });
  set('#b-stop', ui('stop'), () => { player.stop(); clearOn(); showHead(); toBar(0); });
  set('#b-play', '', () => (player.playing || player.starting ? (player.pause(), clearOn(), showHead()) : play()));
  set('#b-loop', ui('loop'), () => { player.loop = player.loop ? null : { all: true }; syncLoop(); render(); buttons(); toast(player.loop ? 'Das ganze Lied wird wiederholt. Einzelne Abschnitte wiederholst du über ihrer Überschrift.' : 'Wiederholung aus.'); });
  set('#b-metro', ui('metro'), () => { player.metro = !player.metro; store.pref('metro', player.metro); buttons(); });
  set('#b-slow', ui('minus'), () => setTempo(song.tempo - 4));
  set('#b-fast', ui('plus'), () => setTempo(song.tempo + 4));
  set('#b-tempo', '', () => ask('Tempo', 'Viertel pro Minute (20 bis 300)', String(Math.round(song.tempo)), (v) => { if (+v) setTempo(+v); }));
  set('#b-keys', `${ui('keys')}<span>Klaviatur</span>`, () => { const on = $('#keys').hidden; keys.show(on); if (on && !small()) keys.oct = Math.max(2, M.INSTRUMENTS[partOf(actPart).inst].oct - 1), keys.draw(); store.pref('keys', on); buttons(); if (on) toBar(cur.mi, 'near'); });
  $('#b-keys').setAttribute('aria-label', 'Klaviatur');
  set('#b-hum', `${ui('hum')}<span>Summen</span>`, () => { practise(false); conduct(false); disarm(); endLyric(); humDialog(ctx); });
  set('#b-foto', `${ui('camera')}<span>Foto</span>`, () => photo());
  set('#b-practice', `${ui('practice')}<span>Üben</span>`, () => practise(!training()));
  set('#b-conduct', `${ui('baton')}<span>Dirigieren</span>`, () => conduct(!conducting));
  $('#r-pos').addEventListener('input', (e) => { const to = +e.target.value; if (player.playing) { clearTimeout(wire.t); wire.t = setTimeout(() => player.seek(to), 60); } else { player.tick = to; showHead(); toBar(player.C.order[player.C.stepAt(to)], 'near'); } });
  const ro = new ResizeObserver(() => { if (song && (ro.w !== el.scroll.clientWidth || conducting)) { ro.w = el.scroll.clientWidth; render(); if (conducting) { follow = -1; showHead(); } } else { drawInk(); seeLyric(); } });
  ro.observe(el.scroll);
  const bye = () => { calm(); store.saveDraft(song); flush(); };
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, (e) => { if (!e.target.closest?.('#keys')) calm(); }, { capture: true });
  addEventListener('pagehide', bye);
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return bye();
    // In einem anderen Tab weitergeschrieben? Dann den neueren Stand holen.
    try { const s = await store.get(song.id); if (s && s.modified > song.modified && !dirty) { await openSong(s); toast('Neueren Stand aus einem anderen Fenster geladen.'); } } catch { /* egal */ }
  });
}
// Neue Fassung der App: sofort neu laden, aber nur, solange hier noch nichts geändert wurde und niemand gerade etwas tut.
// Sonst gilt sie ab dem nächsten Öffnen, damit Rückgängig und die laufende Arbeit erhalten bleiben.
function watchUpdate() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  let touched = 0;
  for (const t of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(t, () => { touched = performance.now(); }, { capture: true, passive: true });
  // Der Service Worker fragt nach. Nur Fassungen, die das hier noch nicht können, lädt er selbst neu.
  sw.addEventListener('message', (e) => { if (e.data === 'neu') e.ports[0]?.postMessage('selbst'); });
  if (!sw.controller) return; // allererstes Öffnen, da ist schon alles neu
  const renew = async () => {
    if (undo.length || redo.length) { toast('Eine neue Version ist da. Du bekommst sie beim nächsten Öffnen.'); return; }
    if (player.playing || document.querySelector('dialog[open]') || performance.now() - touched < 1500) { setTimeout(renew, 700); return; }
    store.saveDraft(song); await flush(); location.reload();
  };
  sw.addEventListener('controllerchange', renew, { once: true });
}
async function start() {
  buildTools();
  wire();
  player.metro = !!store.pref('metro');
  loadOwn(store.pref('own'));
  if (store.pref('mixer') === false || overlay.matches) el.mixer.classList.add('shut');
  let s = null, isNew = false;
  const d = store.draft();
  try {
    const list = await store.list();
    s = list.find((x) => x.id === store.pref('last')) || list[0];
    if (d && (!s || (d.id === s.id && d.modified > s.modified) || !list.some((x) => x.id === d.id))) { s = d; isNew = true; }
  } catch { s = d; toast('Dieser Browser erlaubt kein dauerhaftes Speichern. Sichere deine Lieder als Projektdatei.', true, 8000); }
  if (!s) { s = demoSong(); isNew = true; }
  await openSong(s, { fresh: isNew });
  if (store.pref('signs')) showSigns(true);
  // Wer schon Lieder aus einer früheren Fassung hat, erfährt einmal, was neu ist
  if (!isNew && store.pref('version') !== VERSION) news();
  store.pref('version', VERSION);
  keys.play = store.pref('spiel') !== false;
  if (store.pref('keys') && !small()) { keys.show(true); buttons(); }
  setTimeout(() => needNet().catch(() => {}), 1200);
  watchUpdate();
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => r.active?.postMessage('klang')).catch((e) => console.warn(e));
}
start().catch((e) => { console.error(e); toast('Beim Start ist etwas schiefgegangen. Lade die Seite neu.', true, 10000); });
Object.assign(window, { atelier: { get song() { return song; }, get layout() { return L; }, get scale() { return scale; }, player, store, tool, songWav, songMp3, songPdf, songMidi, songXml } });
