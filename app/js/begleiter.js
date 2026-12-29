// Begleitung und Stimmsatz: Stil wählen, Akkorde ansehen und tauschen, anhören, ins Lied schreiben.
import * as M from './model.js';
import { esc, instIcon, ui } from './ui.js';
import { Preview } from './probe.js';
import { GROUPS, STYLES, accompany, arrange, chordName, harmonize, palette } from './harmonie.js';

const clone = (o) => JSON.parse(JSON.stringify(o));
const isLine = (st) => st.clef !== 'perc' && st.part.inst !== 'timpani';
const count = (s, sid, a = 0, b = s.measures.length - 1) => s.measures.slice(a, b + 1).reduce((n, m) => n + (m.ev[sid]?.filter((e) => e.n.length).length || 0), 0);
// Vermutlich die Melodie: die gewählte Zeile, sonst Gesang, sonst die oberste mit den meisten Noten
function guess(song, act) {
  const l = M.allStaves(song).filter((s) => isLine(s) && count(song, s.id));
  return (l.find((s) => s.id === act) || l.find((s) => s.part.inst === 'soprano') || l.sort((a, b) => count(song, b.id) - count(song, a.id))[0])?.id;
}

export function arrangeDialog(x, kind, o = {}) {
  const satz = kind === 'satz', song0 = x.song(), first = o.sid || guess(song0, x.act());
  if (!first) { x.toast(satz ? 'Schreibe oder summe zuerst eine Melodie, dann kommen die anderen Stimmen dazu.' : 'Schreibe oder summe zuerst eine Melodie, dann kommt die Begleitung dazu.'); return; }
  const S = { sid: first, area: o.from === undefined ? 'alles' : 'neu', style: satz ? 'chor' : o.from !== undefined ? 'orchester' : 'klavier', seed: 0, dense: satz, calm: false, fixed: {}, open: null };
  const secs = M.sections(song0), own = (sid) => M.partOfStaff(song0, sid);
  if (satz) S.style = Object.keys(GROUPS).find((g) => GROUPS[g].insts[0] === own(first).inst) || (song0.parts.some((p) => p.inst === 'alto') ? 'chor' : 'streicher');
  const cards = satz ? Object.entries(GROUPS).map(([id, g]) => ({ id, ...g })) : STYLES;
  const names = M.allStaves(song0).filter((s) => isLine(s) && count(song0, s.id)).map((s) => `<option value="${s.id}"${s.id === first ? ' selected' : ''}>${esc(s.part.name)}${s.part.staves.length > 1 ? (s.index ? ', linke Hand' : ', rechte Hand') : ''}</option>`).join('');
  const d = x.dialog(satz ? 'Stimmsatz' : 'Begleitung', `<p>${satz ? 'Aus einer Melodie werden vier Stimmen, nach den Regeln, die auch Komponisten benutzen. Danach kannst du jede Note ändern.' : 'Du hast die Melodie, die App schlägt die anderen Instrumente vor. Danach kannst du jede Note ändern.'}</p>
    <div class="cols"><label class="field">Melodie<select id="b-mel">${names}</select></label><label class="field">Bereich<select id="b-area">${o.from === undefined ? '' : `<option value="neu">Takt ${o.from + 1} bis ${o.to + 1}</option>`}<option value="alles">Ganzes Lied</option>${secs.length > 1 ? secs.map((s, i) => `<option value="${i}">${esc(s.name)} (Takt ${s.start + 1} bis ${s.end})</option>`).join('') : ''}</select></label></div>
    <div class="styles">${cards.map((c) => `<button type="button" data-style="${c.id}">${instIcon(c.icon)}<b>${c.name}</b><small>${c.text}</small></button>`).join('')}</div>
    <h3>Akkorde</h3><div class="chords" role="group" aria-label="Akkorde je Takt"></div><div class="swap" hidden></div>
    <div class="btns"><button class="btn" type="button" data-a="dice">${ui('dice')}Andere Akkorde</button><button class="btn" type="button" data-a="dense" aria-pressed="false">Zwei je Takt</button>${satz ? '<button class="btn" type="button" data-a="calm" aria-pressed="false">Ruhiger Satz</button>' : ''}</div>
    <p class="note" id="b-info"></p>
    <div class="btns end"><button class="btn go" type="button" data-a="play"></button><button class="btn go brass" type="button" data-a="ok">${ui('check')}Ins Lied schreiben</button></div>`, { cls: 'wide', onclose: () => { view.close(); x.done(); } });
  const drawPlay = () => { d.$('[data-a=play]').innerHTML = view.playing ? `${ui('stop')}Anhalten` : `${ui('play')}Anhören`; };
  const view = new Preview(document.createElement('div'), x.player, { onstate: drawPlay, ontick(t, C) {
    let on = -1;
    if (t >= 0) { const k = C.stepAt(t), mi = C.order[k], rel = t - C.at[k]; H.slots.forEach((s, i) => { if (s.mi === mi && rel >= (s.first ? 0 : s.dur * 0.999)) on = i; }); }
    if (on === view.on) return;
    view.on = on;
    d.body.querySelectorAll('.chords button').forEach((b) => b.classList.toggle('now', +b.dataset.c === on));
    d.$('.chords .now')?.scrollIntoView({ block: 'nearest' });
  } });
  let H = null, R = null, trial = null, used = [];
  const area = () => (S.area === 'neu' ? [o.from, o.to] : S.area === 'alles' ? [0, x.song().measures.length - 1] : [secs[+S.area].start, secs[+S.area].end - 1]);
  const write = (s) => (satz ? arrange(s, S.sid, ...R, S.style, H, S.calm) : accompany(s, S.sid, ...R, S.style, H));
  function draw() {
    const was = view.playing;
    if (was) view.stop();
    R = area();
    const has = count(x.song(), S.sid, ...R);
    H = harmonize(x.song(), S.sid, ...R, { dense: S.dense, seed: S.seed, fixed: S.fixed });
    trial = clone(x.song());
    used = has ? write(trial) : [];
    M.tidy(trial);
    view.load(trial);
    const ks = x.song().measures[R[0]].ks;
    let html = '', mi = -1;
    H.slots.forEach((s, i) => { if (s.mi !== mi) { if (mi >= 0) html += '</span>'; mi = s.mi; html += `<span class="cbar"><i>${mi + 1}</i>`; } html += `<button type="button" data-c="${i}" aria-pressed="${S.open === i}">${chordName(s.c, ks)}</button>`; });
    d.$('.chords').innerHTML = `${html}</span>`;
    drawSwap();
    d.body.querySelectorAll('[data-style]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.style === S.style)));
    d.$('[data-a=dense]').setAttribute('aria-pressed', String(S.dense));
    d.$('[data-a=calm]')?.setAttribute('aria-pressed', String(S.calm));
    const old = new Set(x.song().parts.map((p) => p.id)), neu = trial.parts.filter((p) => used.includes(p.id) && !old.has(p.id)).map((p) => p.name);
    d.$('#b-info').textContent = !has ? 'In diesem Bereich hat die Melodie keine Noten.' : neu.length ? `Neu dazu: ${neu.join(', ')}.` : 'Geschrieben wird in Stimmen, die hier noch frei sind.';
    d.$('[data-a=ok]').disabled = d.$('[data-a=play]').disabled = !has;
    drawPlay();
    if (was && has) listen();
  }
  function drawSwap() {
    const box = d.$('.swap'), s = H.slots[S.open], ks = x.song().measures[R[0]].ks;
    box.hidden = !s;
    if (!s) return;
    box.innerHTML = `<p class="note">Akkord in Takt ${s.mi + 1} tauschen:</p><div class="chips">${palette(H.tonic, H.minor).map((c, i) => `<button type="button" data-p="${i}" aria-pressed="${c.r === s.c.r && c.q === s.c.q}">${chordName(c, ks)}</button>`).join('')}</div>`;
  }
  const listen = () => view.play(...R).catch(x.soundFail);
  d.body.addEventListener('change', (e) => { S.fixed = {}; S.open = null; if (e.target.id === 'b-mel') S.sid = e.target.value; if (e.target.id === 'b-area') S.area = e.target.value; draw(); });
  d.body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.style) { S.style = b.dataset.style; draw(); if (!view.playing) listen(); return; }
    if (b.dataset.c) { S.open = S.open === +b.dataset.c ? null : +b.dataset.c; d.body.querySelectorAll('.chords button').forEach((q) => q.setAttribute('aria-pressed', String(+q.dataset.c === S.open))); drawSwap(); if (S.open !== null) d.$('.swap').scrollIntoView({ block: 'nearest' }); return; }
    if (b.dataset.p) { const s = H.slots[S.open], nth = H.slots.filter((q) => q.mi === s.mi).indexOf(s); S.fixed[`${s.mi}:${nth}`] = palette(H.tonic, H.minor)[+b.dataset.p]; draw(); return; }
    switch (b.dataset.a) {
      case 'dice': S.seed++; S.fixed = {}; S.open = null; draw(); break;
      case 'dense': S.dense = !S.dense; S.fixed = {}; S.open = null; draw(); break;
      case 'calm': S.calm = !S.calm; draw(); break;
      case 'play': if (view.playing) view.stop(); else listen(); break;
      case 'ok': {
        view.stop();
        let ids = [];
        x.structure((s) => { ids = write(s); });
        d.close();
        const l = x.song().parts.filter((p) => ids.includes(p.id)).map((p) => p.name);
        x.toast(`${satz ? 'Der Satz' : 'Die Begleitung'} steht im Lied: ${l.length > 4 ? `${l.length} Stimmen` : l.join(', ')}. Mit „Rückgängig“ ist alles wieder weg.`, false, 6000);
        break;
      }
      default:
    }
  });
  if (o.from !== undefined) d.$('#b-area').value = 'neu';
  draw();
}
