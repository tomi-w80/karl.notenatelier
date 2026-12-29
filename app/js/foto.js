// Noten abfotografieren oder als Bild einfügen: Die App liest das Blatt und macht daraus echte Noten.
// Das Bild bleibt im Arbeitsspeicher und ist weg, sobald das Fenster zugeht. Es verlässt das Gerät nicht.
import * as M from './model.js';
import { esc, instIcon, ui } from './ui.js';
import { Preview } from './probe.js';
import { toSong } from './lesen.js';
import { singOctave } from './satz.js';

const BIG = 2600;
const TONES = [['piano', 'Klavier'], ['flute', 'Flöte'], ['violin', 'Violine'], ['clarinet', 'Klarinette'], ['trumpet', 'Trompete'], ['sax', 'Saxofon'], ['guitar', 'Gitarre'], ['cello', 'Cello'], ['organ', 'Orgel'], ['soprano', 'Sopran']];
const LOW = { violin: 'cello', soprano: 'basso' }; // wer die untere Zeile übernimmt
const WHY = {
  klein: 'Das Bild ist zu klein, die Notenlinien sind kaum zu sehen. Geh mit der Kamera näher heran oder nimm ein größeres Bild.',
  nichts: 'Auf dem Bild finde ich keine Notenzeilen. Leg das Blatt flach hin, mach das Licht an und fotografiere gerade von oben.',
  fehler: 'Dieses Bild konnte ich nicht lesen. Probier es noch einmal mit einem neuen Foto.',
  bild: 'Diese Datei ist kein Bild, das der Browser öffnen kann. Nimm ein Foto oder einen Screenshot, zum Beispiel JPG oder PNG.',
};

export function photoDialog(x, files = []) {
  const S = { pages: [], inst: 'piano', target: 'neu', at: 0, join: 0 }; // join: so viele Zeilen klingen zusammen, 0 = wie erkannt
  const d = x.dialog('Noten fotografieren', `<div class="foto"><div class="foto-stage"><canvas></canvas><p class="hum-say" role="status"></p></div><div class="foto-ctl"></div>
    <input type="file" id="f-cam" accept="image/*" capture="environment" hidden><input type="file" id="f-pic" accept="image/*" multiple hidden></div>`, { cls: 'wide', onclose: () => { alive = false; cancelAnimationFrame(raf); worker?.terminate(); view?.close(); removeEventListener('paste', onPaste, true); x.done(); } });
  const root = d.$('.foto'), stage = d.$('.foto-stage'), cv = d.$('canvas'), ctl = d.$('.foto-ctl'), say = (t) => { d.$('.hum-say').textContent = t; };
  let alive = true, worker = null, view = null, raf = 0, pic = null, found = 0, read = 0, lines = [], spot = null;

  // ---------- Bild zeigen: das Foto, darauf leuchten die gelesenen Zeilen ----------
  function paint() {
    const w = stage.clientWidth, h = stage.clientHeight, q = Math.min(2, devicePixelRatio || 1), c = cv.getContext('2d');
    cv.width = Math.round(w * q); cv.height = Math.round(h * q);
    c.setTransform(q, 0, 0, q, 0, 0);
    if (!pic) return blank(c, w, h);
    const R = spot || { x: 0, y: 0, w: pic.width, h: pic.height }, k = Math.min((w - 16) / R.w, (h - (spot ? 16 : 52)) / R.h), X = (w - R.w * k) / 2, Y = spot ? (h - R.h * k) / 2 : 8;
    c.imageSmoothingQuality = 'high';
    c.drawImage(pic, R.x, R.y, R.w, R.h, X, Y, R.w * k, R.h * k);
    if (spot?.mark) { c.fillStyle = '#e3b55055'; c.fillRect(X + (spot.mark[0] - R.x) * k, Y, (spot.mark[1] - spot.mark[0]) * k, R.h * k); }
    if (spot) return;
    lines.forEach((l, i) => {
      if (i >= read && found) return;
      c.strokeStyle = '#e3b550'; c.globalAlpha = 0.5; c.lineWidth = Math.max(4, l.s * 4.6 * k); c.lineCap = 'round'; c.beginPath();
      for (let j = 0; j < l.p.length; j += 2) c[j ? 'lineTo' : 'moveTo'](X + l.p[j] * k, Y + l.p[j + 1] * k);
      c.stroke(); c.globalAlpha = 1;
    });
  }
  function blank(c, w, h) { // Am Anfang: ein Blatt, aus dem die Noten in die App wandern
    const g = Math.min(h / 17, w / 36, 15), X = w / 2, top = h * 0.4 - 2 * g;
    c.save(); c.translate(X, h * 0.42); c.rotate(-0.06); c.fillStyle = '#fff'; c.fillRect(-g * 13, -g * 5.4, g * 26, g * 10.8);
    c.fillStyle = '#12181b';
    for (let i = 0; i < 5; i++) c.fillRect(-g * 11.5, (i - 2) * g - 0.5, g * 23, 1);
    [[-7, 2], [-4, 1], [-1, 0], [2, -1], [5, 0.5], [8, 1.5]].forEach(([u, v]) => { c.save(); c.translate(u * g, v * g); c.rotate(-0.35); c.beginPath(); c.ellipse(0, 0, g * 0.62, g * 0.44, 0, 0, 7); c.fill(); c.restore(); c.fillRect(u * g + g * 0.48, (v - 3.4) * g, 1.4, 3.3 * g); });
    c.restore();
    c.strokeStyle = '#e3b550'; c.lineWidth = 4; c.lineCap = c.lineJoin = 'round';
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const u = X + a * g * 15.5, v = top + 2.3 * g + b * g * 6.6; c.beginPath(); c.moveTo(u - a * g * 2.2, v); c.lineTo(u, v); c.lineTo(u, v - b * g * 2.2); c.stroke(); }
  }
  const seen = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); });
  seen.observe(stage);

  // ---------- 1. Bild holen ----------
  const paste = !!navigator.clipboard?.read;
  function start(text = '') {
    root.dataset.s = 'start';
    pic = null; spot = null; lines = []; paint();
    say(text || 'Fotografiere ein Notenblatt, und die App schreibt die Noten.');
    stage.classList.toggle('bad', !!text);
    ctl.innerHTML = `<button class="hum-go" type="button" data-a="cam">${ui('camera')}Fotografieren</button>
      <div class="btns mid"><button class="btn" type="button" data-a="pic">${ui('picture')}Bild aussuchen</button>${paste ? `<button class="btn" type="button" data-a="paste">${ui('copy')}Kopiertes Bild einfügen</button>` : ''}</div>
      <ul class="tips"><li>Gedruckte Noten kann die App lesen, handgeschriebene kaum.</li><li>Leg das Blatt flach hin und fotografiere gerade von oben, bei gutem Licht.</li><li>Nimm eine Seite pro Foto. Mehrere Seiten kannst du nacheinander dazunehmen.</li></ul>
      <p class="note">Das Foto bleibt auf deinem Gerät und wird nicht gespeichert.</p>`;
  }
  async function toGray(f) {
    const b = await createImageBitmap(f), k = Math.min(1, BIG / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // durchsichtige Bilder stehen auf Papier
    g.imageSmoothingQuality = 'high';
    g.drawImage(b, 0, 0, c.width, c.height);
    b.close?.();
    const a = g.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height);
    let sum = 0;
    for (let i = 0, j = 0; i < o.length; i++, j += 4) { o[i] = a[j] * 0.3 + a[j + 1] * 0.59 + a[j + 2] * 0.11; sum += o[i]; }
    if (sum / o.length < 85 && dark(o)) for (let i = 0; i < o.length; i++) o[i] = 255 - o[i]; // weiße Noten auf Schwarz (dunkler Modus)
    return { c, im: { w: c.width, h: c.height, d: o } };
  }
  const dark = (o) => { let n = 0; for (let i = 0; i < o.length; i += 37) if (o[i] < 60) n++; return n / (o.length / 37) > 0.75; };
  // Ein oder mehrere Bilder nacheinander lesen
  async function take(list) {
    list = [...list].filter((f) => f && (/^image\//.test(f.type) || !f.type || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(f.name || '')));
    if (!list.length) { fail('bild'); return; }
    view?.close(); view = null;
    let bad = null;
    for (const [i, f] of list.entries()) {
      let q;
      try { q = await toGray(f); } catch { bad = 'bild'; continue; }
      if (!alive) return;
      pic = q.c; spot = null; lines = []; found = read = 0; root.dataset.s = 'think'; stage.classList.remove('bad'); paint();
      const n = list.length > 1 ? `Bild ${i + 1} von ${list.length}: ` : '';
      say(`${n}Ich suche die Notenzeilen …`);
      ctl.innerHTML = `<progress max="1"></progress><div class="btns mid"><button class="btn" type="button" data-a="stop">Abbrechen</button></div>`;
      const r = await work(q.im, n);
      if (!alive || !r) return;
      if (r.why) { bad = r.why; continue; }
      pic = sheet(r.page); lines = r.lines;
      S.pages.push({ pic, systems: r.systems });
    }
    if (!S.pages.length) { fail(bad || 'nichts'); return; }
    if (bad) x.toast(WHY[bad], true);
    result();
  }
  function fail(why) { if (S.pages.length) { x.toast(WHY[why], true); result(); } else start(WHY[why]); }
  const sheet = ({ w, h, d: g }) => { const c = document.createElement('canvas'), o = new ImageData(w, h); c.width = w; c.height = h; for (let i = 0, j = 0; i < g.length; i++, j += 4) { o.data[j] = o.data[j + 1] = o.data[j + 2] = g[i]; o.data[j + 3] = 255; } c.getContext('2d').putImageData(o, 0, 0); return c; };
  function work(im, n) {
    return new Promise((good) => {
      worker?.terminate();
      worker = new Worker(new URL('./blattwerk.js', import.meta.url), { type: 'module' });
      worker.onerror = () => good({ why: 'fehler' });
      worker.onmessage = ({ data: r }) => {
        if (r.found) { found = r.found; say(`${n}${found} ${found === 1 ? 'Notenzeile' : 'Notenzeilen'} gefunden. Ich lese …`); } else if (r.done) { const p = d.$('progress'); if (p) p.value = r.done / r.of; } else { worker.terminate(); worker = null; good(r); }
      };
      stop = () => { worker?.terminate(); worker = null; good(null); if (S.pages.length) result(); else start(); };
      worker.postMessage(im, [im.d.buffer]);
    });
  }
  let stop = () => {};

  // ---------- 2. Ergebnis ----------
  let R = null;
  function build() {
    const cut = (l) => { const o = []; for (let i = 0; i < l.length; i += S.join) o.push(l.slice(i, i + S.join)); return o; };
    const all = S.pages.flatMap((p, i) => (S.join ? cut(p.systems.flat()) : p.systems).map((s) => Object.assign([...s], { pg: i })));
    R = toSong(all, { title: S.title || 'Abfotografiert' });
    if (!R || !R.notes) return false;
    R.all = all;
    return true;
  }
  // Die gewählten Instrumente einsetzen. Zwei Zeilen mit Violin- und Bassschlüssel bleiben zusammen, wenn das Instrument das kann.
  function voiced() {
    const s = structuredClone(R.song), def = M.INSTRUMENTS[S.inst], split = (p) => (p.staves.length === 2 && !def.hands ? p.staves.map((st) => ({ ...M.newPart((st.clef === 'bass' && LOW[S.inst]) || S.inst, [st.clef]), staves: [st] })) : [{ ...M.newPart(S.inst, p.staves.map((q) => q.clef)), staves: p.staves }]);
    s.tempo = S.tempo; s.title = S.title || 'Abfotografiert';
    s.parts = s.parts.flatMap(split);
    for (const p of s.parts) for (const st of p.staves) { // zu hoch oder zu tief für das Instrument: um Oktaven rücken
      const l = s.measures.flatMap((m) => m.ev[st.id] || []).flatMap((e) => e.n), o = l.length ? singOctave(l.map((n) => M.noteMidi(n, st.clef)), p.inst) / 12 : 0;
      if (o) l.forEach((n) => { n.s += o * 7; });
    }
    M.numberNames(s.parts);
    return s;
  }
  function result() {
    if (!build()) { S.pages.pop(); fail('nichts'); return; }
    root.dataset.s = 'result';
    S.tempo ||= 100;
    if (S.bar === undefined || S.bar >= R.song.measures.length) S.bar = R.bad[0] ?? 0;
    const n = R.song.measures.length, bad = R.bad, rows = Math.max(...S.pages.map((p) => p.systems.flat().length)), as = (k) => (k === 1 ? 'Jede Zeile einzeln' : `Immer ${k} Zeilen`);
    if (!S.join) { S.auto = R.staves; S.even = R.all.every((s) => s.length === R.staves); }
    say('');
    ctl.innerHTML = `<div class="foto-sheet hum-sheet"></div>
      <div class="btns"><button class="btn go" type="button" data-a="play">${ui('play')}Anhören</button><button class="btn" type="button" data-a="more">${ui('plus')}Nächste Seite</button><button class="btn" type="button" data-a="again">${ui('undo')}Neues Foto</button></div>
      <p class="foto-sum"><b>${R.notes} Töne in ${n} ${n === 1 ? 'Takt' : 'Takten'}.</b> ${bad.length ? `Bei ${bad.length === 1 ? 'einem Takt' : `${bad.length} Takten`} bin ich unsicher. Vergleiche sie oben mit dem Foto:` : 'Alle Takte gehen genau auf. Tippe auf einen Takt, dann siehst du oben das Foto dazu.'}</p>
      ${bad.length ? `<div class="chips foto-bad">${bad.slice(0, 60).map((i) => `<button type="button" data-bar="${i}" aria-pressed="${i === S.bar}">Takt ${i + 1}</button>`).join('')}</div>` : ''}
      ${R.guessed ? `<p class="note">Auf dem Bild steht keine Taktart. Ich nehme ${R.song.measures[0].ts.join('/')}, das passt am besten.</p>` : ''}${R.left ? `<p class="note">${R.left} ${R.left === 1 ? 'Notensystem hat' : 'Notensysteme haben'} eine andere Zahl von Zeilen und ${R.left === 1 ? 'fehlt' : 'fehlen'} darum hier.</p>` : ''}
      ${rows > 1 ? `<h3>Was klingt zusammen?</h3><div class="chips foto-join">${[0, 1, 2, 3, 4].filter((k) => k <= rows).map((k) => `<button type="button" data-join="${k}" aria-pressed="${k === S.join}">${k ? as(k) : `Wie erkannt: ${S.auto === 1 ? 'jede einzeln' : `${S.even ? 'immer' : 'meist'} ${S.auto}`}`}</button>`).join('')}</div>
      <p class="note">${R.staves === 1 ? 'Jede Notenzeile wird nach der anderen gespielt. Steht vorn eine Klammer um mehrere Zeilen, wähle hier, wie viele es sind.' : `Immer ${R.staves} Zeilen klingen gleichzeitig${R.song.parts.at(-1).staves.length < 2 ? '.' : R.staves === 2 ? ': oben die rechte Hand, unten die linke.' : ': oben die Melodie, darunter die rechte und die linke Hand.'}`}</p>` : ''}
      <h3>Instrument</h3><div class="hum-who">${TONES.map(([k, t]) => `<button type="button" data-inst="${k}" aria-pressed="${k === S.inst}">${instIcon(k)}${t}</button>`).join('')}</div>
      <div class="cols"><label class="field">Tempo<input id="f-bpm" type="number" inputmode="numeric" min="20" max="300" value="${S.tempo}"></label><label class="field">Wohin damit?<select id="f-to"><option value="neu">Neues Lied</option><option value="hier">Ans Ende von „${esc(x.song().title)}“</option></select></label><label class="field" id="f-tl">Titel<input id="f-title" maxlength="80" autocomplete="off" placeholder="Abfotografiert" value="${esc(S.title || '')}"></label></div>
      <p class="note">Liedtext, Lautstärke und Fingersätze liest die App nicht mit. Falsche Noten kannst du danach im Lied wie immer ändern.</p>
      <div class="btns stick"><button class="btn go brass" type="button" data-a="in">${ui('check')}Noten übernehmen</button></div>`;
    d.$('#f-to').value = S.target; d.$('#f-tl').hidden = S.target !== 'neu';
    view?.close();
    view = new Preview(d.$('.foto-sheet'), x.player, { onstate: () => { const b = d.$('[data-a=play]'); if (b) b.innerHTML = view?.playing ? `${ui('stop')}Anhalten` : `${ui('play')}Anhören`; }, ontick: (t, C) => { if (t >= 0) { const i = C.order[C.stepAt(t)]; if (i !== undefined && i !== S.bar) look(i); } } });
    draw(); look(S.bar);
  }
  function draw() {
    const s = voiced();
    view.show(s, { rows: 200, scale: d.el.clientWidth < 620 ? 7 : 8 });
    // Takte zum Antippen: jede Note kennt ihren Takt
    S.of = new Map(); s.measures.forEach((m, i) => Object.values(m.ev).forEach((l) => l.forEach((e) => S.of.set(e.id, i))));
    const bad = new Set(R.bad);
    view.els.forEach((g, id) => { if (bad.has(S.of.get(id))) g.classList.add('doubt'); });
  }
  // Foto-Ausschnitt zu diesem Takt
  function look(i, scroll = false) {
    S.bar = i;
    const w = R.where[i], sys = R.all[w.sys], a = sys[0], b = sys[sys.length - 1], top = Math.min(a.y, a.y0, a.y1) - a.s * 7, end = Math.max(b.y, b.y0, b.y1) + b.s * 7;
    pic = S.pages[sys.pg].pic;
    const mid = (w.X[0] + w.X[1]) / 2, need = Math.max(w.X[1] - w.X[0] + a.s * 14, ((end - top) * stage.clientWidth) / stage.clientHeight * 0.96), W = Math.min(need, pic.width), X = Math.max(0, Math.min(pic.width - W, mid - W / 2));
    spot = { x: X, y: Math.max(0, top), w: W, h: Math.min(pic.height, end) - Math.max(0, top), mark: w.X };
    paint();
    ctl.querySelectorAll('.foto-bad button').forEach((q) => q.setAttribute('aria-pressed', String(+q.dataset.bar === i)));
    let first = null;
    view.els.forEach((g, id) => { const on = S.of.get(id) === i; g.classList.toggle('here', on); if (on) first ||= g; });
    if (scroll) first?.closest('.pv')?.scrollIntoView({ block: 'nearest' });
  }
  async function put() {
    view.stop();
    const s = voiced();
    s.measures.forEach((m) => { if (m.sec && m !== s.measures[0]) delete m.sec; });
    if (S.target === 'neu') { d.close(); await x.open(s); x.toast('Die Noten stehen in einem neuen Lied. Du kannst alles ändern.'); return; }
    let at, sid;
    x.structure((o) => {
      // Ist das Lied noch leer, kommen die Noten an den Anfang
      const empty = o.parts.every((p) => !M.partHasNotes(o, p));
      at = empty ? 0 : o.measures.length;
      const ids = new Map();
      for (const p of s.parts) { // gleiche Stimme weiterschreiben, sonst eine neue dazu
        const same = o.parts.find((q) => q.inst === p.inst && q.staves.length === p.staves.length && ![...ids.values()].includes(q.staves[0].id));
        const q = same || p;
        if (!same) o.parts.push(p);
        if (empty && same) same.staves.forEach((st, i) => { st.clef = p.staves[i].clef; });
        p.staves.forEach((st, i) => ids.set(st.id, q.staves[i].id));
        sid ??= q.staves[0].id;
      }
      M.numberNames(o.parts);
      if (empty) { s.measures[0].sec = o.measures[0].sec; o.measures = []; o.tempo = s.tempo; } else s.measures[0].sec = { name: M.freeName(o, 'Vom Blatt'), ...(s.tempo === o.tempo ? {} : { tempo: s.tempo }) };
      for (const m of s.measures) o.measures.push({ ...m, ev: Object.fromEntries(Object.entries(m.ev).map(([k, l]) => [ids.get(k), l])) });
    });
    d.close();
    x.goto(at, sid);
    x.toast('Die Noten stehen im Lied. Mit „Rückgängig“ sind sie wieder weg.');
  }

  // ---------- Bedienung ----------
  const onPaste = (e) => { const l = imagesOf(e.clipboardData); if (l.length) { e.preventDefault(); e.stopPropagation(); take(l); } };
  addEventListener('paste', onPaste, true);
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.type === 'file') { const l = [...t.files]; t.value = ''; if (l.length) take(l); } else if (t.id === 'f-bpm') { S.tempo = Math.min(300, Math.max(20, +t.value || 100)); t.value = S.tempo; const was = view.playing; draw(); look(S.bar); if (was) view.play(S.bar).catch(x.soundFail); } else if (t.id === 'f-to') { S.target = t.value; d.$('#f-tl').hidden = S.target !== 'neu'; } else if (t.id === 'f-title') S.title = t.value.trim();
  });
  ctl.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) {
      const g = e.target.closest('.pv') && nearest(e);
      if (g !== null && g !== undefined) look(g);
      return;
    }
    if (b.dataset.bar) { look(+b.dataset.bar, true); return; }
    if (b.dataset.join) { S.join = +b.dataset.join; S.bar = undefined; const top = d.el.scrollTop; view.stop(); result(); d.el.scrollTop = top; ctl.querySelector(`[data-join="${S.join}"]`)?.focus({ preventScroll: true }); return; }
    if (b.dataset.inst) { S.inst = b.dataset.inst; ctl.querySelectorAll('[data-inst]').forEach((q) => q.setAttribute('aria-pressed', String(q === b))); const was = view.playing; view.stop(); draw(); look(S.bar); if (was) view.play(S.bar).catch(x.soundFail); return; }
    switch (b.dataset.a) {
      case 'cam': d.$('#f-cam').click(); break;
      case 'pic': case 'more': d.$('#f-pic').click(); break;
      case 'paste':
        try { const l = []; for (const i of await navigator.clipboard.read()) { const t = i.types.find((q) => q.startsWith('image/')); if (t) l.push(await i.getType(t)); } if (l.length) take(l); else x.toast('In der Zwischenablage liegt kein Bild. Kopiere zuerst ein Bild mit Noten.', true); } catch { x.toast('Der Browser gibt die Zwischenablage nicht frei. Nimm „Bild aussuchen“.', true); }
        break;
      case 'stop': stop(); break;
      case 'again': view.close(); view = null; S.pages = []; S.bar = undefined; S.join = 0; start(); break;
      case 'play': if (view.playing) view.stop(); else view.play().catch(x.soundFail); break;
      case 'in': put(); break;
    }
  });
  function nearest(e) { // Finger sind breiter als Noten: die nächste Note nehmen
    let best = null, c = 60;
    for (const g of e.target.closest('.pv').querySelectorAll('.ev')) { const i = S.of.get(g.dataset.id); if (i === undefined) continue; const r = g.getBoundingClientRect(), far = Math.max(r.left - e.clientX, e.clientX - r.right, 0) + Math.max(r.top - e.clientY, e.clientY - r.bottom, 0) * 0.3; if (far < c) { c = far; best = i; } }
    return best;
  }
  start();
  if (files.length) take(files);
}
export const imagesOf = (t) => [...(t?.files || [])].filter((f) => /^image\//.test(f.type));
