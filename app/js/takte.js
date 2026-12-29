// Werkzeug „Kopieren“: Takte antippen und auf andere Instrumente ziehen.
// x: was dieses Werkzeug von der Partitur braucht (siehe app.js)
import * as M from './model.js';
import { octaveClef, staffRange } from './satz.js';
import { esc, ui } from './ui.js';

const list = (l) => (l.length > 4 ? `${l.slice(0, 3).join(', ')} und ${l.length - 3} weitere` : l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l.at(-1)}` : l[0] || '');

export function barTool(x) {
  let block = null, clip = null, g = null, spin = 0; // block: { sid, a, b } · g: laufende Geste
  const on = () => x.mode() === 'bars', song = () => x.song();
  const nameOf = (sid) => { const s = M.staffById(song(), sid); return s.part.name + (s.part.staves.length > 1 ? s.index ? ', linke Hand' : ', rechte Hand' : ''); };
  const bars = (a, b) => (a === b ? `Takt ${a + 1}` : `Takt ${a + 1} bis ${b + 1}`);
  function check() { // nach Rückgängig oder Löschen kann der Takt weg sein
    const s = song(), n = s.measures.length;
    if (block && (!M.staffById(s, block.sid) || block.a >= n)) block = null;
    if (block) block.b = Math.min(block.b, n - 1);
  }
  const octFor = (c, sid) => {
    const s = M.staffById(song(), sid), m = M.barMidis(c);
    return s.clef === 'perc' || !m.length || x.pref('hoehe') ? 0 : octaveClef(m, staffRange(s.part.inst, s.clef, s.part.staves.length > 1), c.clef, s.clef, c.line);
  };

  // ---------- Kopieren ----------
  function put(c, sids, at) {
    const s = song(), last = at + c.bars.length, skip = [], done = [], oct = new Map(), ids = [];
    if (!c.bars.some((b) => b.l.length)) { x.toast('In diesem Takt stehen noch keine Noten.', true); return false; }
    if (c.bars.some((b, i) => s.measures[at + i] && M.capacity(s.measures[at + i]) !== b.cap)) { x.toast('Dort gilt eine andere Taktart. Die Noten passen nicht hinein.', true); return false; }
    for (const sid of sids) (M.barsFit(c, M.staffById(s, sid).clef) ? done : skip).push(sid);
    for (const sid of done) oct.set(sid, octFor(c, sid));
    if (done.length) x.edit((q) => {
      if (last > q.measures.length) M.insertMeasures(q, q.measures.length, last - q.measures.length);
      for (const sid of done) for (const e of M.putBars(q, c, sid, at, oct.get(sid)) || []) ids.push(e.id);
    });
    if (skip.length) x.toast(c.clef === 'perc' ? 'Schlagzeug-Noten lassen sich nur auf ein anderes Schlagzeug kopieren.' : 'Das Schlagzeug ist ausgelassen, es hat keine Tonhöhen.', !done.length, 5200);
    if (!done.length) return false;
    x.fresh(ids);
    const moved = done.filter((sid) => oct.get(sid)), quiet = done.map((sid) => M.partOfStaff(s, sid)).filter((p, i, l) => l.indexOf(p) === i && c.bars.some((_, k) => { const w = M.playersAt(song(), at + k); return w && !w.has(p.id); }));
    const n = moved.length ? Math.abs(oct.get(moved[0])) : 0, same = moved.every((sid) => oct.get(sid) === oct.get(moved[0]));
    x.toast(`${bars(at, last - 1)} steht jetzt bei: ${list(done.map(nameOf))}.${moved.length ? ` ${list(moved.map(nameOf))}: ${same ? `${n === 1 ? 'eine Oktave' : `${n} Oktaven`} ${oct.get(moved[0]) < 0 ? 'tiefer' : 'höher'}` : 'in passender Oktave'}, die Töne heißen gleich.` : ''}`, false, 5200);
    if (quiet.length) x.toast(`${list(quiet.map((p) => p.name))} ${quiet.length > 1 ? 'sind' : 'ist'} hier stumm, weil „${M.ENSEMBLES[M.ensembleAt(song(), at).k][0]}“ eingestellt ist. Das änderst du über die Taktnummer.`, true, 7000);
    return true;
  }
  const take = () => ({ ...M.takeBars(song(), block.sid, block.a, block.b), line: M.barMidis(M.takeBars(song(), block.sid, 0, song().measures.length - 1)) });
  function copy() { if (!block) return; clip = take(); x.toast(`${bars(block.a, block.b)} (${nameOf(block.sid)}) kopiert. Tippe auf einen anderen Takt und dann auf „Einfügen“.`); draw(); }
  function paste() {
    if (!block || !clip) return;
    const { sid, a } = block;
    if (put(clip, [sid], a)) { block = { sid, a, b: a + clip.bars.length - 1 }; draw(); }
  }
  function clear() { if (block) { const { sid, a, b } = block; x.edit((q) => { const c = M.takeBars(q, sid, a, b); c.bars.forEach((v) => { v.l = []; }); M.putBars(q, c, sid, a); }); draw(); } }
  function pick(ask) { // Instrumente aus einer Liste wählen
    if (!block) return;
    const all = M.allStaves(song());
    const d = x.dialog(`${bars(block.a, block.b)} kopieren`, `${ask ? `<label class="field">Noten von<select id="tk-von">${all.map((s) => `<option value="${s.id}">${esc(nameOf(s.id))}</option>`).join('')}</select></label>` : `<p>Noten von ${esc(nameOf(block.sid))}. Was dort bisher steht, wird ersetzt.</p>`}<div class="tk-list"></div><div class="btns"><button class="btn quiet" type="button" data-a="alle">Alle</button><button class="btn go" type="button" data-a="los">Kopieren</button></div>`, { cls: 'small' });
    const fill = () => { d.$('.tk-list').innerHTML = all.filter((s) => s.id !== block.sid).map((s) => `<label class="check"><input type="checkbox" value="${s.id}">${esc(nameOf(s.id))}</label>`).join('') || '<p class="note">In diesem Lied gibt es nur eine Stimme. Füge zuerst in der Instrumentenliste ein Instrument hinzu.</p>'; };
    fill();
    if (ask) { d.$('#tk-von').value = block.sid; d.$('#tk-von').onchange = (e) => { block = { ...block, sid: e.target.value }; fill(); draw(); }; }
    d.body.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a, boxes = [...d.body.querySelectorAll('.tk-list input')];
      if (a === 'alle') { const all1 = boxes.every((b) => b.checked); boxes.forEach((b) => { b.checked = !all1; }); }
      if (a !== 'los') return;
      const l = boxes.filter((b) => b.checked).map((b) => b.value);
      if (!l.length) return x.toast('Hake mindestens ein Instrument an.', true);
      d.close();
      put(take(), l, block.a);
      draw();
    });
  }

  // ---------- Zeigen ----------
  function frames(sid, a, b, cls) {
    const { L, scale, sysEls } = x.view();
    L.systems.forEach((S, k) => {
      const l = S.measures.filter((m) => m.mi >= a && m.mi <= b), i = S.staves.findIndex((s) => s.sid === sid);
      if (!l.length || i < 0) return;
      const y = S.staves[i].y, d = document.createElement('div'), left = l[0].x, right = l.at(-1).x + l.at(-1).w;
      d.className = 'tk ' + cls;
      Object.assign(d.style, { left: `${left * scale}px`, width: `${(right - left) * scale}px`, top: `${(y - 1.6) * scale}px`, height: `${7.2 * scale}px` });
      if (cls === 'von' && S.staves.length > 1) d.innerHTML = `${i ? `<i class="up">${ui('up')}</i>` : ''}${i < S.staves.length - 1 ? `<i class="down">${ui('down')}</i>` : ''}`;
      sysEls[k].div.append(d);
    });
  }
  function draw() {
    x.paper.querySelectorAll('.tk').forEach((d) => d.remove());
    if (!on() || !x.free()) return;
    check();
    if (block) { frames(block.sid, block.a, block.b, 'von'); for (const sid of g?.to || []) frames(sid, block.a, block.b, 'nach'); }
    card();
  }
  function card() {
    const c = x.card;
    if (!block) { c.hidden = true; c.innerHTML = ''; x.hint('Tippe auf einen Takt. Dann ziehst du ihn auf andere Instrumente.'); return; }
    x.hint('');
    const to = g?.to;
    c.dataset.id = '';
    c.innerHTML = to?.length ? `<div class="what tk-what">${esc(list(to.map(nameOf)))}<small>loslassen, dann stehen die Noten dort</small></div>`
      : `<div class="what tk-what">${bars(block.a, block.b)}<small>${esc(nameOf(block.sid))}</small></div><button class="tb" type="button" data-t="pick">${ui('cast')}Instrumente wählen</button><button class="tb" type="button" data-t="copy">${ui('copy')}Kopieren</button>${clip ? `<button class="tb" type="button" data-t="paste">${ui('import')}Einfügen</button>` : ''}<i class="sep"></i><button class="tb" type="button" data-t="oct" aria-pressed="${!x.pref('hoehe')}" title="Ein C bleibt ein C, im Bassschlüssel klingt es nur tiefer">${ui('pitch')}Oktave anpassen</button><button class="tb del" type="button" data-t="clear" aria-label="Takt leeren" title="Takt leeren">${ui('trash')}</button><button class="tb" type="button" data-t="off" aria-label="Auswahl aufheben" title="Auswahl aufheben">${ui('x')}</button>`;
    c.hidden = false;
  }
  x.card.addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (!t || !on()) return;
    if (t === 'oct') { x.pref('hoehe', !x.pref('hoehe')); x.toast(x.pref('hoehe') ? 'Die Noten klingen genau gleich hoch, auch wenn sie dann weit über oder unter den Linien stehen.' : 'Die Töne heißen gleich, ein C bleibt ein C. Im Bassschlüssel klingen sie tiefer, damit sie in die Linien passen.'); card(); } else ({ pick: () => pick(), copy, paste, clear, off: () => { block = null; draw(); } })[t]();
  });

  // ---------- Finger, Stift, Maus ----------
  const rowIn = (S, y) => S.staves.reduce((a, b) => (Math.abs(b.y + 2 - y) < Math.abs(a.y + 2 - y) ? b : a));
  const inside = (p) => block && p.st.sid === block.sid && p.Ms.mi >= block.a && p.Ms.mi <= block.b;
  function onKnob(cx, cy) { return [...x.paper.querySelectorAll('.tk.von i')].some((i) => { const r = i.getBoundingClientRect(); return Math.hypot(cx - r.left - r.width / 2, cy - r.top - r.height / 2) < 26; }); }
  function down(e) {
    const p = x.locate(e.clientX, e.clientY);
    g = null;
    if (!p) return;
    const mine = onKnob(e.clientX, e.clientY) || (p.off < 2 && p.inside && inside(p));
    if (!mine && (p.off > 2 || !p.inside)) return;
    // Der Finger verschiebt sonst das Blatt. Nur auf dem markierten Takt zieht er. Stift und Maus ziehen sofort.
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, k: p.k, p, mine, own: mine || e.pointerType !== 'touch', kind: mine ? 'pull' : null, to: [] };
    if (g.own) try { x.scroll.setPointerCapture(e.pointerId); } catch { /* egal */ }
  }
  const grabs = () => !!g?.own; // Blatt festhalten?
  function move(e) {
    if (!g || e.pointerId !== g.id || !g.own) return;
    g.cx = e.clientX; g.cy = e.clientY;
    const dx = Math.abs(g.cx - g.x), dy = Math.abs(g.cy - g.y);
    if (!g.moved && Math.max(dx, dy) < 9) return;
    if (!g.moved) {
      g.moved = true;
      g.kind ??= dy > dx ? 'pull' : 'mark';
      if (!g.mine) block = { sid: g.p.st.sid, a: g.p.Ms.mi, b: g.p.Ms.mi };
      if (!spin) spin = requestAnimationFrame(edge);
    }
    update();
  }
  function update() {
    if (g.kind === 'mark') {
      const q = x.locate(g.cx, g.cy), m = g.p.Ms.mi, sig = q?.Ms.mi;
      if (!q || sig === g.sig) return;
      g.sig = sig;
      block = { sid: block.sid, a: Math.min(m, q.Ms.mi), b: Math.max(m, q.Ms.mi) };
      return draw();
    }
    const { L, scale, sysEls } = x.view(), S = L.systems[g.k], y = (g.cy - sysEls[g.k].div.getBoundingClientRect().top) / scale;
    const from = S.staves.findIndex((s) => s.sid === block.sid), at = S.staves.indexOf(rowIn(S, y)), to = S.staves.filter((s, i) => i !== from && (i - from) * (i - at) <= 0).map((s) => s.sid);
    if (to.join() === g.to.join()) return;
    g.to = to;
    draw();
  }
  function edge() { // am Rand läuft das Blatt mit
    spin = 0;
    if (!g?.moved) return;
    const r = x.scroll.getBoundingClientRect(), up = r.top + 56 - g.cy, dn = g.cy - r.bottom + 56, v = up > 0 && g.cy < g.y ? -Math.min(16, up / 3) : dn > 0 && g.cy > g.y ? Math.min(16, dn / 3) : 0;
    if (v) { const was = x.scroll.scrollTop; x.scroll.scrollTop += v; if (x.scroll.scrollTop !== was) update(); }
    spin = requestAnimationFrame(edge);
  }
  function up(e) {
    const q = g;
    if (!q || e.pointerId !== q.id) return;
    g = null;
    if (e.type === 'pointercancel') return draw();
    if (q.moved) {
      if (q.kind === 'pull' && q.to.length) put(take(), q.to, block.a);
      return draw();
    }
    if (Math.hypot(e.clientX - q.x, e.clientY - q.y) > 12) return;
    const mi = q.p.Ms.mi, sid = q.p.st.sid, one = { sid, a: mi, b: mi };
    if (!block || block.sid !== sid) block = one; // andere Zeile: neu anfangen
    else if (mi >= block.a && mi <= block.b) block = block.a === block.b ? null : one;
    else block = { sid, a: Math.min(block.a, mi), b: Math.max(block.b, mi) };
    if (block) x.at(block.a, sid);
    draw();
  }
  function key(e, k, ctrl) { // true: erledigt
    if (ctrl && k === 'c' && block) copy();
    else if (ctrl && k === 'v' && block && clip) paste();
    else if (!ctrl && k === 'Escape' && block) { block = null; draw(); } else if (!ctrl && (k === 'Delete' || k === 'Backspace') && block) clear();
    else return false;
    e.preventDefault();
    return true;
  }
  return { down, move, up, grabs, draw, key, get block() { return block; }, open(mi, sid, ask) { block = { sid, a: mi, b: mi }; draw(); if (ask) pick(true); }, reset(all) { g = null; block = null; if (all) clip = null; } };
}
