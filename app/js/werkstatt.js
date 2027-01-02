// Summ-Werkstatt: summen, singen, pfeifen oder mit dem Mund trommeln, und die App schreibt die Noten.
// Die Aufnahme bleibt im Arbeitsspeicher und ist weg, sobald das Fenster zugeht.
import * as M from './model.js';
import G from './glyphs.js';
import { esc, instIcon, ui } from './ui.js';
import { click } from './audio.js';
import { Preview } from './probe.js';
import { RATE, WIN, findZero, fitRhythm, inKey, level, pitchAt, readMelody, tint, to16k } from './summen.js';
import { barsNeeded, findShift, guessTime, handOctave, singOctave, writeLine } from './satz.js';
import { leftHand } from './harmonie.js';

const LONGEST = 90;
const GRID = [['auto', 'Automatisch'], ['einfach', 'Nur Viertel'], ['normal', 'Bis Achtel'], ['fein', 'Bis Sechzehntel'], ['triolen', 'Mit Triolen']];
const DRUM = [36, 38, 42, 46, 49];
const tonicOf = (ks) => ((ks * 7) % 12 + 12) % 12;
const isEmpty = (song) => song.parts.every((p) => !M.partHasNotes(song, p));
const sayKey = (key) => M.KEYS.find((k) => k[0] === key.ks)[1].split(' / ')[key.minor ? 1 : 0];
const LOW = 57; // unter a: Bassschlüssel

export function humDialog(x) {
  const S = { state: 'start', drums: false, beat: false, hear: 'klick', from: 0, raw: null, inst: null, hand: 'r' }; // hand: r = rechts, l = links, b = beide
  const d = x.dialog('Summen', `<div class="hum">
    <div class="hum-stage"><canvas></canvas><output class="hum-note"></output><p class="hum-say" role="status"></p></div>
    <div class="hum-ctl"></div></div>`, { cls: 'wide', onclose: () => { quit(); view?.close(); x.done(); } });
  const stage = d.$('.hum-stage'), cv = d.$('canvas'), ctl = d.$('.hum-ctl'), say = (t) => { d.$('.hum-say').textContent = t; }, note = d.$('.hum-note');
  let rec = null, view = null, worker = null, raf = 0, B = null;

  // ---------- Bühne: Notenlinien, auf denen die Stimme leuchtet ----------
  const clef = new Path2D(G.gClef.d), head = new Path2D(G.noteheadBlack.d), sharp = new Path2D(G.sharp.d), flat = new Path2D(G.flat.d), natural = new Path2D(G.natural.d), bassClef = new Path2D(G.fClef.d);
  const NAT = [0, 2, 4, 5, 7, 9, 11, 12];
  const stepOf = (m) => { const o = Math.floor(m / 12), r = m - o * 12, i = NAT.findIndex((q) => q > r) - 1; return (o - 1) * 7 + i + (r - NAT[i]) / (NAT[i + 1] - NAT[i]); };
  const EXAMPLE = [[0.6, 67], [1.5, 69], [2.1, 71], [3, 74], [4.1, 72], [4.7, 71], [5.3, 69], [6.2, 67]];
  const BEAT = [36, 42, 38, 42, 36, 36, 38, 42].map((hit, i) => ({ t: 0.6 + i * 0.75, midi: 60, hit }));
  function paint(now) {
    const w = stage.clientWidth, h = stage.clientHeight, q = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * q) || cv.height !== Math.round(h * q)) { cv.width = Math.round(w * q); cv.height = Math.round(h * q); }
    const c = cv.getContext('2d'), g = Math.min(h / 11.5, 19), top = h * 0.46 - 2 * g, left = g * 3.8, deep = !!rec?.deep && S.state === 'listen', y = (st) => top + (((deep ? 26 : 38) - st) * g) / 2;
    c.setTransform(q, 0, 0, q, 0, 0);
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#a5c3c4'; c.globalAlpha = 0.55;
    for (let i = 0; i < 5; i++) c.fillRect(0, top + i * g - 0.6, w, 1.2);
    const glyph = (p, X, Y, s = g) => { c.save(); c.translate(X, Y); c.scale(s, s); c.fill(p); c.restore(); };
    const demo = S.state === 'start' || S.state === 'think', live = rec && !demo;
    const speed = Math.max(70, w / 9), edge = live ? w * 0.8 : 0, X = live ? (t) => edge - (now - t) * speed : (t) => left + (t / 7) * (w - left - g * 2);
    if (live && rec.beats) for (const b of rec.beats(now)) { const bx = X(b.t); if (bx > left && bx < w) { c.globalAlpha = b.strong ? 0.5 : 0.18; c.fillRect(bx, top, 1.5, 4 * g); } }
    // Stimme als leuchtende Linie
    const pts = live ? rec.pts : demo ? curve() : [], shift = live ? rec.shift : 0;
    c.lineCap = c.lineJoin = 'round';
    for (const [lw, a] of [[g * 1.1, 0.14], [g * 0.55, 0.3], [Math.max(2.5, g * 0.2), 1]]) {
      c.strokeStyle = '#e3b550'; c.globalAlpha = a; c.lineWidth = lw; c.beginPath();
      let open = false, was = 0;
      for (const p of pts) { const px = X(p.t); if (!p.m || px < left - 20) { open = false; continue; } const py = y(stepOf(p.m + shift)); if (open && Math.abs(p.m - was) < 9) c.lineTo(px, py); else { c.moveTo(px, py); c.lineTo(px + 0.1, py); } open = true; was = p.m; }
      c.stroke();
    }
    c.globalAlpha = 1; c.fillStyle = '#fff';
    const heads = live ? rec.heads : demo ? S.drums ? BEAT : EXAMPLE.map(([t, m]) => ({ t, midi: m })) : [];
    for (const n of heads) {
      const hx = X(n.t), midi = n.midi + shift, ks = live && rec.key ? rec.key.ks : 0, k = M.midiToNote(midi, deep ? 'bass' : 'treble', ks), age = live ? Math.min(1, (now - n.t) / 0.25) : 1;
      if (n.hit !== undefined) { const hy = y({ 36: 31, 38: 35, 42: 39 }[n.hit] || 35); c.globalAlpha = age; if (n.hit === 42) { c.save(); c.strokeStyle = '#fff'; c.lineWidth = g * 0.18; c.beginPath(); c.moveTo(hx, hy - g / 2); c.lineTo(hx + g, hy + g / 2); c.moveTo(hx + g, hy - g / 2); c.lineTo(hx, hy + g / 2); c.stroke(); c.restore(); } else glyph(head, hx, hy); continue; }
      if (hx < left - g) continue;
      const hy = y(k.s);
      c.globalAlpha = age;
      for (let l = deep ? 28 : 40; l <= k.s; l += 2) c.fillRect(hx - g * 0.4, y(l) - 0.7, g * 2, 1.4);
      for (let l = deep ? 16 : 28; l >= k.s; l -= 2) c.fillRect(hx - g * 0.4, y(l) - 0.7, g * 2, 1.4);
      glyph(head, hx, hy, g * (live ? 0.7 + 0.3 * age : 1));
      if (live && rec.key ? !inKey(ks, midi) : k.a) glyph(k.a > 0 ? sharp : k.a < 0 ? flat : natural, hx - g * 1.2, hy);
    }
    c.globalAlpha = 1;
    // Der Schlüssel steht fest, die Linie verschwindet darunter
    const fade = c.createLinearGradient(0, 0, left + g, 0);
    fade.addColorStop(0, '#0a2d34'); fade.addColorStop(0.75, '#0a2d34'); fade.addColorStop(1, '#0a2d3400');
    if (live) { c.fillStyle = fade; c.fillRect(0, 0, left + g, h); c.fillStyle = '#a5c3c4'; c.globalAlpha = 0.55; for (let i = 0; i < 5; i++) c.fillRect(0, top + i * g - 0.6, left, 1.2); c.globalAlpha = 1; }
    if (!S.drums) { c.fillStyle = '#e4efee'; glyph(deep ? bassClef : clef, g * 0.7, top + (deep ? 1 : 3) * g); } else { c.fillStyle = '#e4efee'; c.fillRect(g, top + g, g * 0.45, 2 * g); c.fillRect(g * 1.8, top + g, g * 0.45, 2 * g); }
    // Lautstärke: ein Ring um den Aufnahmepunkt
    if (live) { c.fillStyle = '#b3203a'; c.beginPath(); c.arc(edge, top + 7.4 * g, g * 0.4, 0, 7); c.fill(); c.globalAlpha = 0.4; c.beginPath(); c.arc(edge, top + 7.4 * g, g * (0.4 + rec.loud * 1.3), 0, 7); c.fill(); c.globalAlpha = 1; }
  }
  const curve = () => { const out = []; for (let i = 0; i < EXAMPLE.length; i++) { const [t, m] = EXAMPLE[i], [t2, m2] = EXAMPLE[i + 1] || [7, m]; for (let u = t; u < t2 - 0.04; u += 0.04) { const near = Math.max(0, 1 - (t2 - u) / 0.22); out.push({ t: u + 0.1, m: S.drums ? 0 : m + (m2 - m) * near * near + Math.sin(u * 19) * 0.16 }); } } return out; };
  const tickPaint = () => { cancelAnimationFrame(raf); paint(rec ? rec.now() : 0); if (rec) { showNow(); raf = requestAnimationFrame(tickPaint); } };
  const seen = new ResizeObserver(() => { if (stage.isConnected) { if (S.state !== 'result') tickPaint(); } else seen.disconnect(); });
  seen.observe(stage);

  // ---------- Anfang ----------
  // Instrumente, die schon im Lied sind, stehen vorne
  function players() {
    const has = new Set(x.song().parts.map((p) => p.inst)), all = M.SCORE_ORDER.filter((k) => k !== 'drums' && k !== 'timpani');
    return [...all.filter((k) => has.has(k)), ...all.filter((k) => !has.has(k))];
  }
  const who = (attr) => `<div class="hum-who">${players().map((k) => `<button type="button" data-${attr}="${k}" aria-pressed="${k === S.inst}">${instIcon(k)}<span>${M.INSTRUMENTS[k].name}</span></button>`).join('')}</div>`;
  function choose() { // Vorschlag: das Instrument, in dem die Schreibmarke steht
    if (S.inst && S.inst !== 'drums') return;
    const p = M.partOfStaff(x.song(), x.act());
    S.inst = p && p.inst !== 'drums' && p.inst !== 'timpani' ? p.inst : 'piano';
  }
  function start(msg) {
    S.state = 'start';
    if (!S.drums) choose();
    stage.hidden = false; note.textContent = '';
    d.$('.hum').dataset.s = 'start';
    say(msg || (S.drums ? 'Mach Trommelgeräusche: „bum“ wird Bassdrum, „ka“ wird Snare, „ts“ wird Hi-Hat. Klatschen und Klopfen geht auch.' : 'Summ, sing mit Text oder „da da da“, oder pfeif deine Melodie. Hoch oder tief ist egal, schiefe Töne auch.'));
    const s = x.song(), empty = isEmpty(s), bars = s.measures.map((_, i) => `<option value="${i}"${i === S.from ? ' selected' : ''}>Takt ${i + 1}</option>`).join('');
    const left = ctl.querySelector('.hum-who')?.scrollLeft;
    ctl.innerHTML = `${S.drums ? '' : `<h3 class="hum-for">Für welches Instrument?</h3>${who('for')}`}<div class="hum-row"><div class="chips" data-set="drums"><button type="button" data-v="" aria-pressed="${!S.drums}">Melodie</button><button type="button" data-v="1" aria-pressed="${S.drums}">Schlagzeug mit dem Mund</button></div>
      <div class="chips" data-set="beat"><button type="button" data-v="" aria-pressed="${!S.beat}">Einfach drauflos</button><button type="button" data-v="1" aria-pressed="${S.beat}">Mit Takt</button></div></div>
      ${S.beat ? `<div class="cols"><label class="field">Ab<select id="h-from">${bars}</select></label><label class="field">Dabei höre ich<select id="h-hear"><option value="vor"${S.hear === 'vor' ? ' selected' : ''}>nur das Vorzählen</option><option value="klick"${S.hear === 'klick' ? ' selected' : ''}>das Metronom</option>${empty ? '' : `<option value="lied"${S.hear === 'lied' ? ' selected' : ''}>mein Lied</option>`}</select></label></div><p class="note">${S.hear === 'vor' ? 'Ein Takt wird vorgezählt, dann ist es still.' : 'Am besten mit Kopfhörern. Ohne rechnet die App ihren eigenen Klang aus der Aufnahme heraus.'} Tempo: ${Math.round(M.tempoMap(s)[S.from]?.[0] || s.tempo)}.</p>` : `<p class="note">Die App findet dein Tempo selbst. ${S.drums ? '' : 'Bei gleichen Tönen hintereinander kurz absetzen, am besten mit „da“.'}</p>`}
      <button class="hum-go" type="button" data-a="rec">${ui('hum')}<span>Aufnehmen</span></button>
      <div class="btns mid"><button class="btn" type="button" data-a="file">${ui('file')}Aufnahme als Datei öffnen</button><input type="file" id="h-file" accept="audio/*,.m4a,.mp3,.wav" hidden></div>
      <p class="note mid">Deine Stimme bleibt auf diesem Gerät. Sie wird nicht gespeichert und nicht verschickt.</p>`;
    const row = ctl.querySelector('.hum-who');
    if (row) { if (left) row.scrollLeft = left; else { const b = row.querySelector('[aria-pressed=true]'); row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2; } }
    tickPaint();
  }
  // ---------- Zuhören ----------
  async function listen() {
    if (S.busy) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) return start('Dieser Browser gibt das Mikrofon nicht frei. Du kannst eine Aufnahme als Datei öffnen.');
    S.busy = true;
    const P = x.player;
    P.pause();
    let stream;
    try {
      try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch { /* nur iOS */ }
      const ctx = await P.wake();
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
      if (!d.el.open) throw new Error('zu');
      if (!ctx.horcher) { await ctx.audioWorklet.addModule(new URL('./horcher.js', import.meta.url)); ctx.horcher = true; }
      const src = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, 'horcher', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
      src.connect(node); node.connect(ctx.destination);
      const r = { stream, src, node, ctx, chunks: [], t0: null, pts: [], heads: [], shift: 0, loud: 0, near: [], clicks: [], taps: [], zero: null, now: () => ctx.currentTime };
      node.port.onmessage = ({ data }) => hear(r, data);
      if (S.beat) { // mitschreiben, was die App selbst spielt: Das wird nachher aus der Aufnahme herausgerechnet
        r.own = []; r.tap = new AudioWorkletNode(ctx, 'horcher', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
        r.tap.port.onmessage = ({ data }) => { if (!r.over) r.own.push(data); };
        P.mix.end.connect(r.tap); r.tap.connect(ctx.destination);
      }
      if (!S.drums) { // schon beim Summen richtige Noten schreiben, mit derselben Rechnung wie am Ende
        r.live = new Worker(new URL('./summwerk.js', import.meta.url), { type: 'module' }); r.wait = []; r.free = true;
        r.live.onmessage = ({ data }) => {
          r.free = true;
          const now = ctx.currentTime, k = data.key, id = `${k.ks} ${k.minor}`;
          r.same = id === r.id ? r.same + 1 : 0; r.id = id;
          if (data.live.length > 5 && (k.sure || r.same > 3)) r.key = k;
          r.heads = data.live.map((n) => ({ t: n.s + r.t0, e: n.e + r.t0, midi: n.midi })).filter((n) => n.t > (r.zero ?? 0) - 0.15 && now - n.t > 0.3);
          for (const q of r.pts) { const h = q.m && r.heads.find((n) => q.t >= n.t - 0.05 && q.t <= n.e); if (h && Math.abs(q.m - h.midi) > 9) q.m += 12 * Math.round((h.midi - q.m) / 12); } // die Linie folgt der genaueren Rechnung
        };
        r.live.onerror = (e) => { console.warn(e); r.live = null; };
      }
      stream.getAudioTracks()[0].onended = () => { if (rec === r) finish(); };
      if (S.beat) await countIn(r);
      rec = r;
      r.since = r.zero ?? ctx.currentTime;
      S.state = 'listen'; d.$('.hum').dataset.s = 'listen';
      say('');
      ctl.innerHTML = `${S.drums ? '' : `<button class="hum-tap" type="button"><b>Bei jedem neuen Ton hier tippen</b><span>Dann schreibt die App genau so viele Noten, wie du tippst. Ohne Tippen geht es auch.</span></button>`}<button class="hum-go on" type="button" data-a="done">${ui('stop')}<span>Fertig</span></button><div class="btns mid"><button class="btn" type="button" data-a="again">Abbrechen</button></div>`;
      tickPaint();
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      quit();
      if (d.el.open) start({ NotAllowedError: 'Der Browser darf das Mikrofon nicht benutzen. Erlaube es in den Einstellungen für diese Seite und tippe noch einmal auf „Aufnehmen“.', NotFoundError: 'Ich finde kein Mikrofon an diesem Gerät.' }[e.name] || 'Das Mikrofon lässt sich gerade nicht öffnen. Vielleicht benutzt es ein anderes Programm.');
      if (!e.name || e.name === 'TypeError') console.warn(e);
    } finally { S.busy = false; }
  }
  async function countIn(r) {
    const P = x.player, s = x.song(), m = s.measures[S.from], bpm = M.tempoMap(s)[S.from][0], n = m.ts[0] < 3 ? m.ts[0] * 2 : m.ts[0], beat = (M.capacity(m) / m.ts[0] / 480) * (60 / bpm);
    r.bpm = bpm;
    if (S.hear === 'lied') {
      const was = P.countIn;
      P.countIn = true;
      try { await x.playAt(P.C.starts[S.from]); } finally { P.countIn = was; }
      if (!P.playing) throw new Error('Wiedergabe');
      r.zero = P.begin;
    } else {
      r.zero = r.ctx.currentTime + 0.25 + n * beat;
      const all = S.hear === 'klick' ? Math.ceil((LONGEST + 4) / beat) : n;
      for (let i = 0; i < all; i++) r.clicks.push(click(r.ctx, P.mix.out, r.zero + (i - n) * beat, ((i - n) % m.ts[0] + m.ts[0]) % m.ts[0] === 0));
    }
    r.beats = (now) => { const out = []; for (let k = Math.floor((now - 9 - r.zero) / beat); k < (now + 3 - r.zero) / beat; k++) out.push({ t: r.zero + k * beat, strong: (k % m.ts[0] + m.ts[0]) % m.ts[0] === 0 }); return out; };
    r.left = () => Math.ceil((r.zero - r.ctx.currentTime) / beat);
  }
  // Während der Aufnahme: Tonhöhe sofort zeigen. Die genaue Auswertung kommt danach.
  function hear(r, { x: q, t }) {
    if (r.over) return;
    r.t0 ??= t;
    q.t = t;
    r.chunks.push(q);
    if (r.live) { r.wait.push(q); if (r.free && r.wait.length * q.length > r.ctx.sampleRate * 0.35) { const add = new Float32Array(r.wait.length * q.length); r.wait.forEach((c, i) => add.set(c, i * q.length)); r.wait = []; r.free = false; r.live.postMessage({ add, rate: r.ctx.sampleRate, taps: r.taps.map((t) => t - r.t0) }, [add.buffer]); } }
    const need = Math.ceil(((WIN + 80) * r.ctx.sampleRate) / RATE), tail = new Float32Array(need);
    for (let i = r.chunks.length - 1, at = need; i >= 0 && at > 0; i--) { const z = r.chunks[i], n = Math.min(at, z.length); tail.set(z.subarray(z.length - n), at - n); at -= n; }
    const y = to16k(tail, r.ctx.sampleRate), db = level(y, y.length - 480), time = t + q.length / r.ctx.sampleRate;
    r.loud += (Math.max(0, Math.min(1, (db + 55) / 40)) - r.loud) * 0.35;
    if (S.drums) {
      r.was ??= []; r.was.push(db);
      const before = Math.max(...r.was.slice(-5, -1), -90);
      if (db > -42 && db - before > 9 && time - (r.hitAt || 0) > 0.11) { r.hitAt = r.wait = time; }
      if (r.wait && time - r.wait > 0.045) { const h = tint(y, Math.max(0, y.length - Math.round((time - r.wait + 0.02) * RATE))); r.heads.push({ t: r.wait, midi: 60, hit: h.bright < 700 || (h.low > 0.55 && h.bright < 1500) ? 36 : h.bright > 2700 ? 42 : 38 }); r.wait = 0; }
      return;
    }
    // Die Linie: von allen möglichen Tönen der, der zur bisherigen Lage passt
    let c = null, least = 0.25;
    if (db > -52) for (const k of pitchAt(y, y.length - WIN - 2)) { const bad = k.bad + (r.all ? Math.min(0.6, Math.max(0, Math.abs(k.m - r.all) - 9) * 0.1) : 0); if (bad < least - (c ? 0.09 : 0)) { c = k; least = bad; } }
    const m = c ? c.m : 0;
    r.pts.push({ t: time - 0.035, m });
    if (r.pts.length > 900) r.pts.splice(0, 300);
    if (!m) { r.near = []; return; }
    r.near.push(m);
    if (r.near.length < 5) return;
    if (r.near.length > 5) r.near.shift();
    const mid = [...r.near].sort((a, b) => a - b)[2];
    r.all = r.all === undefined ? mid : r.all * 0.985 + mid * 0.015;
    r.deep = r.all < (r.deep ? 60 : LOW);
    if (r.all > 86 || (r.shift && r.all < 82)) r.shift = r.all > 86 ? -12 * Math.ceil((r.all - 84) / 12) : 0; // Pfeifen ist sehr hoch
  }
  // Mittippen: Jeder Tipp ist ein neuer Ton
  function tap() {
    if (!rec || S.state !== 'listen' || S.drums) return;
    rec.taps.push(rec.ctx.currentTime);
    const n = rec.taps.filter((t) => t > (rec.zero ?? 0) - 0.3).length, pad = d.$('.hum-tap');
    pad.querySelector('b').textContent = n === 1 ? '1 Ton' : `${n} Töne`;
    pad.querySelector('span').textContent = 'Weiter bei jedem neuen Ton tippen.';
    pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
  }
  ctl.addEventListener('pointerdown', (e) => { if (e.target.closest('.hum-tap')) { e.preventDefault(); tap(); } });
  stage.addEventListener('pointerdown', (e) => { if (S.state === 'listen') { e.preventDefault(); tap(); } });
  ctl.addEventListener('keydown', (e) => { if (e.target.closest('.hum-tap') && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) tap(); } });
  function showNow() {
    const now = rec.now(), left = rec.left?.();
    if (left > 0) { note.textContent = String(left); say('Gleich geht es los …'); return; }
    const t = now - rec.since, p = rec.pts.at(-1);
    note.textContent = !S.drums && p?.m ? M.noteName(M.midiToNote(Math.round(p.m), 'treble', 0), 'treble').replace(/-?\d+$/, '') : '';
    const deaf = t > 4 && !rec.heads.length, key = rec.key ? `Klingt nach ${sayKey(rec.key)}` : '';
    say(deaf ? 'Ich höre dich kaum. Geh näher ans Mikrofon oder summ etwas lauter.' : t > LONGEST - 10 ? `Noch ${Math.max(0, Math.ceil(LONGEST - t))} Sekunden` : `${key ? `${key}, ` : S.drums ? '' : `Für ${M.INSTRUMENTS[S.inst].name}, `}${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
    if (t > LONGEST) finish();
  }
  function quit() { // Mikrofon aus
    const r = rec;
    rec = null;
    cancelAnimationFrame(raf);
    if (!r) return null;
    r.over = true;
    r.stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    r.src.disconnect(); r.node.disconnect(); r.live?.terminate();
    if (r.tap) { x.player.mix.end.disconnect(r.tap); r.tap.disconnect(); }
    r.clicks.forEach((c) => c.kill());
    x.player.pause();
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* nur iOS */ }
    return r;
  }
  function finish() {
    const r = quit(), rate = r.ctx.sampleRate, last = r.chunks.at(-1);
    if (!last) { start('Das Mikrofon liefert keinen Ton. Versuch es noch einmal.'); return; }
    // Jedes Stück kommt an seine Zeit, auch wenn zwischendurch eines fehlt
    const at = (c) => Math.max(0, Math.round((c.t - r.t0) * rate)), all = new Float32Array(at(last) + last.length);
    for (const c of r.chunks) all.set(c, at(c));
    const taps = r.taps.filter((t) => t > (r.zero ?? 0) - 0.3).map((t) => t - r.t0);
    if (r.zero === null) return analyse(all, rate, null, { taps });
    const cut = Math.max(0, Math.round((r.zero - r.t0 - 0.12) * rate)); // das Vorzählen gehört nicht dazu
    const own = new Float32Array(all.length);
    for (const c of r.own) { const i = Math.round((c.t - r.t0) * rate); if (i >= 0 && i + c.x.length <= own.length) own.set(c.x, i); }
    return analyse(all, rate, { bpm: r.bpm, zero: r.zero - r.t0 - cut / rate }, { own, cut, taps: taps.map((t) => t - cut / rate) });
  }
  // ---------- Auswerten ----------
  function analyse(full, rate, sync = null, { own = null, cut = 0, taps = [] } = {}) {
    const pcm = cut ? full.slice(cut) : full;
    S.state = 'think'; d.$('.hum').dataset.s = 'think';
    note.textContent = ''; say('Einen Moment, ich schreibe die Noten …');
    ctl.innerHTML = '';
    tickPaint();
    worker?.terminate();
    worker = new Worker(new URL('./summwerk.js', import.meta.url), { type: 'module' });
    const fail = (e) => { console.warn(e); if (d.el.open) start('Das hat nicht geklappt. Versuch es noch einmal.'); };
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      worker.terminate(); worker = null;
      if (!d.el.open) return;
      const sets = data.sets || [{ notes: data.hits.map((h) => ({ ...h, e: h.s + 0.1 })) }], level = data.level || 0, { notes } = sets[level];
      if (notes.length < 2) { start(S.drums ? 'Ich habe keine Schläge gehört. Geh näher ans Mikrofon und mach kurze, deutliche Geräusche.' : 'Ich habe keine Melodie gehört. Geh näher ans Mikrofon und summ jeden Ton etwas länger.'); return; }
      const s = x.song(), empty = isEmpty(s);
      Object.assign(S, { raw: { notes, key: sets[level].key || null, sync, pcm, rate }, sets, level, grid: 'auto', len: 1, tapped: !!data.tapped, move: 0, oct: 0, ts: null, fit: null, ks: null, sel: null, target: null, at: null, empty });
      if (S.drums) S.inst = 'drums'; else choose();
      if (sync) sync.at = findZero(notes, sync.bpm, sync.zero);
      result();
    };
    worker.postMessage({ x: full, own, cut, rate, drums: S.drums, taps });
  }
  // ---------- Ergebnis ----------
  // Aus den erkannten Tönen und allen Einstellungen wird eine Melodie
  function build() {
    const s = x.song(), { raw } = S, notes = [], here = s.measures[Math.min(S.at ?? 0, s.measures.length - 1)];
    raw.notes.forEach((n, i) => { // Weggenommen? Dann klingt der Ton davor einfach weiter.
      const was = notes[notes.length - 1];
      if (!n.gone) notes.push({ ...n, i }); else if (was && !S.drums && n.s - was.e < 0.12) was.e = n.e;
    });
    const R = fitRhythm(notes, raw.sync ? { tempo: raw.sync.bpm, zero: raw.sync.at, grid: S.grid } : { grid: S.grid, near: s.tempo, song: S.empty ? 0 : pace() });
    const ev = R.ev.map((e) => ({ t: e.t * S.len, dur: e.dur * S.len, midi: e.midi, i: notes[e.i].i }));
    const ts = S.empty ? S.ts || (raw.sync ? s.measures[0].ts : S.drums ? [4, 4] : guessTime(ev)) : here.ts, cap = (1920 * ts[0]) / ts[1], step = ts[1] === 8 ? 240 : 480;
    const auto = raw.sync || !ev.length ? 0 : S.drums ? 0 : findShift(ev, ts, 480).s, shift = (((auto + S.move * step) % cap) + cap) % cap;
    // Leere Takte bekommen die gesungene Tonart. Klingt dort schon etwas, wird die Melodie an das Lied angepasst.
    let ks = here.ks, trans = 0;
    S.other = false;
    S.alone = S.empty || (!raw.sync && s.measures.slice(S.at).every((m) => Object.values(m.ev).every((l) => l.every((e) => !e.n.length))));
    if (!S.drums && raw.key) {
      if (S.alone) ks = raw.key.ks;
      else if (!raw.sync && raw.key.sure && raw.key.ks !== ks) { S.other = true; if (S.fit !== false) trans = ((tonicOf(ks) - tonicOf(raw.key.ks) + 18) % 12) - 6; }
    }
    // So hoch, wie gesungen wurde. Nur was das Instrument nicht spielen kann, rückt um Oktaven.
    let own = S.drums || !ev.length ? 0 : singOctave(ev.map((e) => e.midi + trans), S.inst);
    if (two() && ev.length) own += handOctave(ev.map((e) => e.midi + trans + own), S.hand === 'l');
    const oct = own + S.oct * 12;
    const line = ev.map((e) => ({ t: e.t + shift, dur: S.drums ? Math.min(e.dur, 480) : e.dur, m: [e.midi + trans + oct], src: e.i }));
    const bpm = Math.max(40, Math.min(220, Math.round(R.bpm * S.len))), home = S.empty && !raw.sync ? bpm : pace();
    // Hinten an ein Lied gesummt: Ist das Tempo deutlich anders, wird ab hier so schnell gespielt wie gesummt
    const other = !S.empty && !raw.sync && Math.abs(bpm / home - 1) > 0.12;
    return { line, ts, ks, bpm, home, other, tempo: other && S.alone && S.pace !== false ? bpm : home, grid: R.grid, trans, oct, own };
  }
  // Tempo des Liedes an der Stelle, an der die Melodie anfängt
  function pace() { const s = x.song(); return Math.round(M.tempoMap(s)[Math.min(S.at ?? 0, s.measures.length - 1)]?.[0] || s.tempo); }
  // Zwei Notenzeilen: Klavier, Orgel, Harfe
  function two() { const def = M.INSTRUMENTS[S.inst]; return !S.drums && (S.target && S.target !== 'neu' ? M.partOfStaff(x.song(), S.target).staves.length === 2 : def.clefs.length > 1 && !def.one); }
  // Tiefe Melodie: Bassschlüssel. Eine Zeile, in der schon Noten stehen, behält ihren.
  const low = () => B.line.reduce((q, l) => q + l.m[0], 0) / (B.line.length || 1) < LOW;
  const filled = (sid) => x.song().measures.some((m) => m.ev[sid]?.some((e) => e.n.length));
  function clefFor(def) {
    if (S.drums) return 'perc';
    if (two()) return S.hand === 'l' ? 'bass' : 'treble';
    const c = S.target === 'neu' ? def.clefs[0] : M.staffById(x.song(), S.target).clef, fest = S.target !== 'neu' && (filled(S.target) || M.partOfStaff(x.song(), S.target).staves.length > 1);
    return c === 'treble' && !fest && low() ? 'bass' : c;
  }
  function redraw(play = false) {
    B = build();
    const def = M.INSTRUMENTS[S.inst], pv = M.newSong('Vorschau', { insts: ['violin'], bars: 1, ts: B.ts, ks: S.drums ? 0 : B.ks, tempo: B.tempo });
    // Ganz trocken und nah: nur die Melodie, ohne Raum
    const both = two() && S.hand === 'b';
    pv.parts = [both ? M.newPart(S.inst) : M.newPart(S.inst, [clefFor(def)])]; pv.room = 'studio'; Object.assign(pv.parts[0], { rev: 0.03, dep: 0.05, vol: 0.9 });
    delete pv.measures[0].sec;
    if (B.line.length) { writeLine(pv, pv.parts[0].staves[0].id, 0, B.line); if (both) leftHand(pv, pv.parts[0].staves[0].id, 0, pv.measures.length - 1); }
    S.ids = new Map();
    for (const m of pv.measures) for (const e of m.ev[pv.parts[0].staves[0].id] || []) if (e.src !== undefined) S.ids.set(e.id, e.src);
    view.show(pv);
    const id = S.sel === null ? null : [...S.ids].find(([, i]) => i === S.sel)?.[0];
    view.mark(id || null);
    if (!id) S.sel = null;
    drawRow();
    if (play) view.play().catch(x.soundFail);
  }
  function result() {
    S.state = 'result'; d.$('.hum').dataset.s = 'result';
    stage.hidden = true;
    ctl.innerHTML = `<div class="hum-sheet" tabindex="0" aria-label="Deine Melodie als Noten"></div><div class="hum-edit"></div>
      <div class="btns"><button class="btn go" type="button" data-a="play"></button><button class="btn" type="button" data-a="mine">${ui('hum')}Meine Aufnahme</button><button class="btn" type="button" data-a="again">${ui('again')}Noch mal aufnehmen</button></div>
      <div class="hum-key"></div>
      ${S.drums ? '' : `<h3>Wer soll es spielen?</h3>${who('inst')}<div class="hum-hand"></div>`}
      <div class="hum-set"></div><div class="hum-in"></div>`;
    view?.close();
    view = new Preview(d.$('.hum-sheet'), x.player, { onstate: drawPlay, onpick: (id) => { S.sel = id && S.ids.has(id) ? S.ids.get(id) : null; view.mark(S.sel === null ? null : id); drawRow(); if (S.sel !== null) hearSel(); } });
    S.at = 0; S.target = 'neu';
    pickTarget();
    B = build();
    redraw();
    drawSet();
    drawIn();
    drawPlay();
    d.$('.hum-who [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    d.body.scrollTop = 0;
  }
  const hearSel = () => { const n = B.line.find((l) => l.src === S.sel); if (n && !view.playing) x.player.note(view.song.parts[0], n.m[0], 0.5).catch(x.soundFail); };
  function drawPlay() { const b = d.$('[data-a=play]'); if (b) b.innerHTML = view?.playing ? `${ui('stop')}Anhalten` : `${ui('play')}Anhören`; }
  // Einen Ton verbessern
  function drawRow() {
    const box = d.$('.hum-edit'), n = S.sel === null ? null : B.line.find((l) => l.src === S.sel);
    if (!n) {
      box.innerHTML = `<p class="note">${S.drums ? 'Falsche Trommel erkannt? Tippe auf den Schlag.' : S.tapped ? 'So viele Noten, wie du getippt hast. Ein Ton stimmt nicht? Tippe ihn an.' : 'Ein Ton stimmt nicht? Tippe ihn an, dann kannst du ihn verschieben oder wegnehmen.'}</p>${S.drums ? '' : `<div class="btns hum-count"><button class="btn" type="button" aria-label="Weniger Noten" data-a="less"${S.level ? '' : ' disabled'}>${ui('minus')}Weniger</button><output class="hum-n">${B.line.length} Noten</output><button class="btn" type="button" aria-label="Mehr Noten" data-a="more"${S.level < S.sets.length - 1 ? '' : ' disabled'}>${ui('plus')}Mehr</button></div>`}`;
      return;
    }
    box.innerHTML = S.drums ? `<div class="chips">${DRUM.map((m) => `<button type="button" data-drum="${m}" aria-pressed="${n.m[0] === m}">${M.DRUMS.find((q) => q.midi === m).name}</button>`).join('')}<button type="button" data-a="gone">${ui('trash')}Weg damit</button></div>`
      : `<div class="btns"><output>${M.noteName(M.midiToNote(n.m[0], 'treble', B.ks), 'treble')}</output><button class="btn" type="button" data-a="down">${ui('down')}Tiefer</button><button class="btn" type="button" data-a="up">${ui('up')}Höher</button><button class="btn" type="button" data-a="gone">${ui('trash')}Weg damit</button></div>`;
  }
  function drawKey() {
    const box = d.$('.hum-key'), k = S.raw.key;
    if (S.drums || !k) { box.innerHTML = ''; return; }
    const { name } = M.INSTRUMENTS[S.inst], far = Math.abs(B.own) / 12;
    box.innerHTML = `<label class="field">${k.sure ? 'Du singst in' : 'Vermutlich singst du in'}<select id="h-key">${M.KEYS.filter(([q]) => Math.abs(q) < 7).map(([q]) => `<option value="${q}"${q === k.ks ? ' selected' : ''}>${sayKey({ ks: q, minor: k.minor })}</option>`).join('')}</select></label>
      <p class="note">${B.trans ? `Dein Lied steht in einer anderen Tonart. Darum klingt die Melodie hier ${Math.abs(B.trans)} ${Math.abs(B.trans) === 1 ? 'Halbton' : 'Halbtöne'} ${B.trans > 0 ? 'höher' : 'tiefer'}, dann passt sie dazu.` : B.own ? `${two() ? `Für die ${S.hand === 'l' ? 'linke' : 'rechte'} Hand ist das zu ${B.own > 0 ? 'tief' : 'hoch'}.` : `So ${B.own > 0 ? 'tief' : 'hoch'} spielt ${name} nicht.`} Darum steht alles ${far === 1 ? 'eine Oktave' : `${far} Oktaven`} ${B.own > 0 ? 'höher' : 'tiefer'}.` : 'Die Noten stehen genau so hoch, wie du gesungen hast.'}</p>`;
  }
  const chips = (k, l, v) => `<div class="chips" data-set="${k}">${l.map(([a, t]) => `<button type="button" data-v="${a}" aria-pressed="${String(a) === String(v)}">${t}</button>`).join('')}</div>`;
  function drawSet() {
    drawKey();
    const h = d.$('.hum-hand');
    if (h) h.innerHTML = two() ? chips('hand', [['r', 'Rechte Hand (Melodie)'], ['b', 'Beide Hände'], ['l', 'Linke Hand (Bass)']], S.hand) + (S.hand === 'b' ? '<p class="note">Rechts steht genau deine Melodie. Links schreibt die App passende Begleitung dazu.</p>' : '') : '';
    d.$('.hum-set').innerHTML = `<details${S.more ? ' open' : ''}><summary>Rhythmus und Tonhöhe anpassen</summary><h3>Wie genau?</h3>${chips('grid', GRID, S.grid)}
      ${S.empty && !S.raw.sync ? `<h3>Taktart</h3>${chips('ts', ['2/4', '3/4', '4/4', '6/8'].map((t) => [t, t]), B.ts.join('/'))}` : ''}
      <div class="btns">${S.raw.sync ? '' : `<button class="btn" type="button" data-a="longer">Noten doppelt so lang</button><button class="btn" type="button" data-a="shorter">Noten halb so lang</button>`}<button class="btn" type="button" data-a="left">${ui('left')}Früher im Takt</button><button class="btn" type="button" data-a="right">${ui('right')}Später im Takt</button>${S.drums ? '' : `<button class="btn" type="button" data-a="odown">${ui('down')}Oktave tiefer</button><button class="btn" type="button" data-a="oup">${ui('up')}Oktave höher</button>`}</div>
      ${S.other ? `<h3>Tonart</h3>${chips('fit', [[true, 'Ans Lied angepasst'], [false, 'So hoch wie gesungen']], S.fit !== false)}` : ''}</details>`;
    d.$('.hum-set details').addEventListener('toggle', (e) => { S.more = e.target.open; });
  }
  // Wohin damit? Vorschlag: eine Stimme mit diesem Instrument, ab dem ersten freien Takt
  function pickTarget() {
    const s = x.song(), act = M.partOfStaff(s, x.act()), same = s.parts.filter((p) => p.inst === S.inst), p = same.includes(act) ? act : same[0];
    S.target = p ? (p === act ? x.act() : p.staves[0].id) : 'neu';
    if (p?.staves.length === 2 && !S.drums) S.target = p.staves[S.hand === 'l' ? 1 : 0].id;
    pickBar();
  }
  function pickBar() {
    const s = x.song();
    if (S.raw.sync) { S.at = S.from; return; }
    const full = (i) => S.target !== 'neu' && s.measures[i].ev[S.target]?.some((e) => e.n.length);
    let i = s.measures.length;
    while (i > 0 && !full(i - 1)) i--;
    S.at = S.target === 'neu' ? Math.min(x.cur().mi, s.measures.length - 1) : i;
  }
  function drawIn() {
    const s = x.song(), n = barsNeeded(s, Math.min(S.at, s.measures.length - 1), B.line.reduce((z, l) => Math.max(z, l.t + l.dur), 0)), name = M.INSTRUMENTS[S.inst].name;
    const opts = M.allStaves(s).filter((st) => (st.clef === 'perc') === S.drums).map((st) => `<option value="${st.id}"${st.id === S.target ? ' selected' : ''}>${esc(st.part.name)}${st.part.staves.length > 1 ? (st.index ? ', linke Hand' : ', rechte Hand') : ''}</option>`).join('');
    const into = S.target === 'neu' ? [] : two() && S.hand === 'b' ? M.partOfStaff(s, S.target).staves.map((t) => t.id) : [S.target], over = s.measures.slice(S.at, S.at + n).some((m) => into.some((id) => m.ev[id]?.some((e) => e.n.length)));
    d.$('.hum-in').innerHTML = `<h3>Wohin damit?</h3><div class="cols"><label class="field">Stimme<select id="h-to"><option value="neu"${S.target === 'neu' ? ' selected' : ''}>Neu: ${name}</option>${opts}</select></label><label class="field">Ab<select id="h-at">${s.measures.map((_, i) => `<option value="${i}"${i === S.at ? ' selected' : ''}>Takt ${i + 1}</option>`).join('')}<option value="${s.measures.length}"${S.at === s.measures.length ? ' selected' : ''}>nach dem Ende</option></select></label></div>
      <p class="note">${S.empty && !S.raw.sync ? `Dein Lied bekommt Tempo ${B.bpm}${S.drums ? '' : `, Tonart ${sayKey({ ks: B.ks, minor: S.raw.key.minor })}`} und ${B.ts.join('/')}-Takt.` : `Das sind ${n} ${n === 1 ? 'Takt' : 'Takte'}.`}${over ? ' Die Noten, die dort schon stehen, werden ersetzt.' : ''}</p>
      ${B.other ? S.alone ? `<p class="note">Du summst mit Tempo ${B.bpm}, dein Lied hat ${B.home}.</p>${chips('pace', [[true, 'So schnell wie gesummt'], [false, `Tempo ${B.home} behalten`]], S.pace !== false)}` : `<p class="note">Dein Lied hat Tempo ${B.home}. Darum klingt die Melodie hier etwas ${B.home > B.bpm ? 'schneller' : 'langsamer'} als gesummt.</p>` : ''}
      <div class="btns"><button class="btn go" type="button" data-a="in">${ui('check')}Ins Lied schreiben</button><button class="btn go brass" type="button" data-a="next">${ui('hum')}Ins Lied und nächstes Instrument summen</button>${S.drums ? '' : `<button class="btn" type="button" data-a="band">${ui('band')}Ins Lied und Begleitung dazu</button>`}</div>`;
  }
  function put(more) {
    view.stop();
    const s0 = x.song(), at = S.at, both = two() && S.hand === 'b';
    let sid, count;
    x.structure((s) => {
      if (S.empty && !S.raw.sync) { s.tempo = B.bpm; for (const m of s.measures) { m.ts = [...B.ts]; if (!S.drums) m.ks = B.ks; } }
      if (at >= s.measures.length) M.insertMeasures(s, s.measures.length, 1);
      if (S.alone && !S.drums) for (let i = at; i < s.measures.length; i++) s.measures[i].ks = B.ks;
      if (B.tempo !== B.home) s.measures[at].tp = { k: 'set', bpm: B.tempo };
      if (S.target === 'neu') {
        const def = M.INSTRUMENTS[S.inst], c = view.song.parts[0].staves[0].clef, p = M.newPart(S.inst, def.clefs.length > 1 && !def.one ? undefined : [c]);
        s.parts.push(p);
        if (s0.parts.length > 3) M.sortParts(s);
        M.numberNames(s.parts);
        sid = p.staves[p.staves.length > 1 && S.hand === 'l' ? 1 : 0].id;
        // In Takten mit „Solo“ oder „Duett“ wäre die neue Stimme sonst stumm
        for (const m of s.measures) if (m.ens && m.ens.k !== 'tutti' && m.ens.p.length) m.ens.p.push(p.id);
      } else {
        sid = S.target;
        const p = s.parts.find((q) => q.staves.some((t) => t.id === sid)), st = p.staves.find((t) => t.id === sid);
        if (!filled(sid) && p.staves.length === 1) st.clef = view.song.parts[0].staves[0].clef;
      }
      count = writeLine(s, sid, at, B.line.map(({ src, ...l }) => l));
      if (both) leftHand(s, sid, at, at + count - 1);
    });
    if (more === 'next') return again(at, sid);
    d.close();
    x.goto(at, sid);
    if (more) x.band({ sid, from: at, to: at + count - 1 }); else x.toast('Deine Melodie steht im Lied. Mit „Rückgängig“ ist sie wieder weg.');
  }
  // Das nächste Instrument: gleicher Takt, und das Lied läuft beim Summen mit
  function again(at, sid) {
    const name = M.partOfStaff(x.song(), sid).name;
    S.tape?.stop();
    x.goto(at, sid);
    view.close(); view = null;
    Object.assign(S, { raw: null, drums: false, beat: true, hear: 'lied', from: at, inst: null, hand: 'r', target: null, at: null, pace: null });
    start(`${name} steht ab Takt ${at + 1} im Lied. Such dir das nächste Instrument aus, dann summst du zu deinem Lied dazu.`);
    d.body.scrollTop = 0;
  }
  // Eigene Aufnahme zum Vergleich
  function mine() {
    view.stop();
    if (S.tape) { S.tape.stop(); return; }
    x.player.wake().then((ctx) => {
      const b = ctx.createBuffer(1, S.raw.pcm.length, S.raw.rate), q = ctx.createBufferSource();
      b.copyToChannel(S.raw.pcm, 0);
      q.buffer = b; q.connect(ctx.destination);
      q.onended = () => { S.tape = null; const e = d.$('[data-a=mine]'); if (e) e.innerHTML = `${ui('hum')}Meine Aufnahme`; };
      q.start(0, Math.max(0, S.raw.notes[0].s - 0.2));
      S.tape = q;
      d.$('[data-a=mine]').innerHTML = `${ui('stop')}Anhalten`;
    }).catch(x.soundFail);
  }
  async function openFile(f) {
    S.state = 'think';
    try {
      const ctx = await x.player.wake(), b = await ctx.decodeAudioData(await f.arrayBuffer());
      const n = Math.min(b.length, LONGEST * b.sampleRate), mono = new Float32Array(n);
      for (let c = 0; c < b.numberOfChannels; c++) { const q = b.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += q[i] / b.numberOfChannels; }
      S.beat = false;
      analyse(mono, b.sampleRate);
      if (b.duration > LONGEST) x.toast('Die Aufnahme ist lang. Ich nehme die ersten 90 Sekunden.');
    } catch { start('Diese Datei kann der Browser nicht öffnen. Nimm eine Tonaufnahme, zum Beispiel M4A, MP3 oder WAV.'); }
  }
  d.el.addEventListener('close', () => { S.tape?.stop(); worker?.terminate(); seen.disconnect(); });
  const fresh = (play) => { redraw(play); drawSet(); drawIn(); };
  ctl.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'h-from') { S.from = +t.value; start(); } else if (t.id === 'h-hear') { S.hear = t.value; start(); } else if (t.id === 'h-file' && t.files[0]) openFile(t.files[0]);
    else if (t.id === 'h-key') { S.ks = +t.value; S.minor = S.raw.key.minor; S.raw.key = { ...readMelody(S.raw.notes, S.ks), minor: S.minor }; fresh(view?.playing); d.$('#h-key').focus(); }
    else if (t.id === 'h-to') { S.target = t.value; const p = t.value !== 'neu' && M.partOfStaff(x.song(), t.value); if (p && p.staves.length === 2) { const left = p.staves[1].id === t.value; if (left !== (S.hand === 'l')) S.hand = left ? 'l' : 'r'; } if (p && p.inst !== S.inst) { S.inst = p.inst; d.$('.hum-who')?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.inst === S.inst))); } pickBar(); fresh(); } else if (t.id === 'h-at') { S.at = +t.value; fresh(); }
  });
  ctl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const set = b.closest('[data-set]')?.dataset.set, v = b.dataset.v, a = b.dataset.a, was = view?.playing;
    if (set === 'drums' || set === 'beat') { S[set] = !!v; if (set === 'beat' && v) S.from = Math.min(x.cur().mi, x.song().measures.length - 1); start(); ctl.querySelector(`[data-set=${set}] [aria-pressed=true]`)?.focus(); return; }
    if (set === 'hand') { S.hand = v; if (S.target !== 'neu') S.target = M.partOfStaff(x.song(), S.target).staves[v === 'l' ? 1 : 0].id; S.oct = 0; pickBar(); fresh(true); return; }
    if (b.dataset.for) { S.inst = b.dataset.for; ctl.querySelectorAll('[data-for]').forEach((q) => q.setAttribute('aria-pressed', String(q === b))); return; }
    if (set) { S[set] = set === 'ts' ? v.split('/').map(Number) : set === 'fit' || set === 'pace' ? v === 'true' : v; if (set === 'grid' || set === 'ts') S.move = 0; fresh(was); return; }
    if (b.dataset.inst) { S.inst = b.dataset.inst; S.oct = 0; d.$('.hum-who').querySelectorAll('button').forEach((q) => q.setAttribute('aria-pressed', String(q === b))); pickTarget(); fresh(true); return; }
    if (b.dataset.drum) { S.raw.notes[S.sel].midi = +b.dataset.drum; fresh(); hearSel(); return; }
    switch (a) {
      case 'rec': listen(); break;
      case 'file': d.$('#h-file').click(); break;
      case 'done': finish(); break;
      case 'again': quit(); S.tape?.stop(); view?.stop(); start(); break;
      case 'play': if (view.playing) view.stop(); else { S.tape?.stop(); view.play().catch(x.soundFail); } break;
      case 'mine': mine(); break;
      case 'up': case 'down': S.raw.notes[S.sel].midi += a === 'up' ? 1 : -1; S.raw.notes[S.sel].own = true; fresh(); hearSel(); break;
      case 'less': case 'more': { // Wie deutlich muss ein neuer Ton sein?
        S.level += a === 'more' ? 1 : -1; S.raw.notes = S.sets[S.level].notes; S.raw.key = S.sets[S.level].key; if (S.ks !== null) S.raw.key = { ...readMelody(S.raw.notes, S.ks), minor: S.minor }; S.sel = null; S.move = 0; fresh(was);
        (ctl.querySelector(`[data-a=${a}]:not(:disabled)`) || ctl.querySelector(`[data-a=${a === 'more' ? 'less' : 'more'}]`))?.focus();
        break;
      }
      case 'gone': S.raw.notes[S.sel].gone = true; S.sel = null; fresh(); break;
      case 'longer': case 'shorter': S.len = Math.max(0.5, Math.min(4, S.len * (a === 'longer' ? 2 : 0.5))); S.move = 0; fresh(was); break;
      case 'left': case 'right': S.move += a === 'right' ? 1 : -1; fresh(was); break;
      case 'oup': case 'odown': S.oct = Math.max(-2, Math.min(2, S.oct + (a === 'oup' ? 1 : -1))); fresh(was); break;
      case 'in': put(false); break;
      case 'band': put(true); break;
      case 'next': put('next'); break;
      default:
    }
  });
  S.from = Math.min(x.cur().mi, x.song().measures.length - 1);
  start();
}
