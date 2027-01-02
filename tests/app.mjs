// Prüft das Notenatelier ohne Browser: Liedmodell, Handschrifterkennung, MIDI, PDF und Offline-Dateiliste.
//   node tests/app.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import * as U from '../app/js/ueben.js';
import { EXAMPLES as EX6, rockSong as rock6 } from '../app/js/demo.js';

const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../app');
const load = (f) => import(path.join(APP, 'js', f));
const M = await load('model.js');
const Spiel = await load('spiel.js');
const { sounds } = await load('laute.js');
const { phrases, crews } = await load('chor.js');
const { Voice, Singers, sing, RATE } = await load('singen.js');
const { Speaker, singClear } = await load('klar.js');
const stimme = new Voice(new Uint8Array(fs.readFileSync(path.join(APP, 'klang/stimme.bin'))).buffer);
// Sänger zum Prüfen: gleichmäßige Obertöne statt der echten Aufnahmen, denn MP3 entpackt nur der Browser
const probe = (() => {
  const clips = [], N = 19200, tone = [46, 50, 54, 58, 62, 66, 70, 74, 78];
  const pcm = new Int16Array(tone.length * N);
  tone.forEach((m, k) => { const f = 440 * 2 ** ((m - 69) / 12), H = Math.floor(6000 / f); for (let i = 0; i < N; i++) { let x = 0; for (let h = 1; h <= H; h++) x += Math.sin((2 * Math.PI * h * f * i) / RATE + h * h) / h; pcm[k * N + i] = x * 4600; } });
  for (const s of ['p1', 'p2', 'p3']) for (const v of 'aeiou') tone.forEach((m, k) => clips.push({ s, v, m, o: k * N, n: N, t: 0, g: 2, w: 0 }));
  const env = Object.fromEntries([...'aeiou'].map((v) => [v, Array(44).fill(-20)]));
  return new Singers({ head: { clips, env, tilt: Array(44).fill(0) }, track: new Int8Array(70), pcm });
})();
const { birdSong, choirSong, demoSong, rockSong } = await load('demo.js');
const { layout } = await load('layout.js');
const { systemSvg } = await load('svg.js');
const { songMidi } = await load('midi.js');
const { songXml } = await load('musicxml.js');
const { songPdf } = await load('pdf.js');
const { loadNet, loadSigns } = await load('ink.js');
const { recognize } = await load('recognize.js');
loadNet((await load('net.js')).default);
loadSigns((await load('net2.js')).default);

let failed = 0, n = 0;
async function test(name, fn) {
  n++;
  try { await fn(); } catch (e) { failed++; console.error(`✗ Notenatelier, ${name}: ${e.message.split('\n').slice(0, 6).join(' ')}`); }
}

// ---------- Liedmodell ----------
await test('Beispiellied hat volle Takte', () => {
  const s = demoSong();
  for (const m of s.measures) for (const l of Object.values(m.ev)) if (l.length) assert.equal(M.used(l), M.capacity(m));
});
await test('Kopieren in den Bassschlüssel: C bleibt C, nur tiefer', async () => {
  const Q = await load('satz.js'), left = Q.staffRange('piano', 'bass', true), up = (l, f, t, r = [0, 127], line) => l.map((m) => m + 12 * Q.octaveClef(l, r, f, t, line));
  assert.deepEqual(up([60, 62, 64, 67], 'treble', 'bass', left), [48, 50, 52, 55]);
  assert.deepEqual(up([72, 74, 76, 79], 'treble', 'bass', left), [48, 50, 52, 55]);
  assert.deepEqual(up([48, 50, 52], 'bass', 'treble'), [60, 62, 64]);
  assert.deepEqual(up([60, 64], 'treble', 'bass', Q.staffRange('cello', 'bass')), [48, 52], 'auch wenn das Cello das C oben spielen könnte');
  const line = [72, 74, 76, 79, 77, 76, 74, 67, 69];
  assert.equal(Q.octaveClef([79, 77], left, 'treble', 'bass', line), Q.octaveClef([67, 69], left, 'treble', 'bass', line), 'einzeln kopierte Takte rücken gleich weit');
});
await test('Takte zu anderen Instrumenten kopieren', async () => {
  const Q = await load('satz.js'), s = M.newSong('x', { insts: ['flute', 'trombone', 'sax', 'drums', 'tenor', 'viola'], bars: 4 }), sid = Object.fromEntries(s.parts.map((p) => [p.inst, p.staves[0].id])), N = (d, st, a = 0) => M.newEvent(d, 0, [{ s: st, a }]);
  s.measures[0].ev[sid.flute] = [N(1, 42)];
  const A = s.measures[1].ev[sid.flute] = [N(4, 42), N(4, 45, 1), { ...N(8, 44), dyn: 'p', sl: true, ly: ['la'] }, { ...N(8, 43), sle: true }, N(4, 42)], B = s.measures[2].ev[sid.flute] = [N(2, 42), { ...N(2, 40), hp: '<' }];
  A[4].n[0].t = true; B[1].n[0].t = true; s.measures[3].ev[sid.flute] = [{ ...N(1, 40), hpe: true }];
  s.measures[3].ev[sid.trombone] = [N(1, 24)];
  const src = JSON.stringify(s.measures.map((m) => m.ev[sid.flute])), clip = M.takeBars(s, sid.flute, 1, 2), mid = (k, mi) => s.measures[mi].ev[sid[k]].map((e) => M.noteMidi(e.n[0], M.staffById(s, sid[k]).clef));
  const oct = Q.octaveInto(M.barMidis(clip), Q.staffRange('trombone', 'bass'));
  assert.equal(oct, -2);
  for (const [k, o] of [['trombone', oct], ['sax', -1], ['tenor', -1], ['viola', 0]]) assert.equal(M.putBars(s, clip, sid[k], 1, o).length, 7);
  M.tidy(s);
  const w = mid('flute', 1), sixth = (k, o) => assert.deepEqual(mid(k, 1), w.map((x) => x + o * 12), k);
  sixth('trombone', -2); sixth('sax', -1); sixth('tenor', -1); sixth('viola', 0);
  assert.equal(JSON.stringify(s.measures.map((m) => m.ev[sid.flute])), src, 'die Vorlage bleibt, wie sie ist');
  const t = s.measures[1].ev[sid.trombone], u = s.measures[2].ev[sid.trombone];
  assert.ok(t[2].sl && t[3].sle && t[2].dyn === 'p' && !t[2].ly && s.measures[1].ev[sid.tenor][2].ly[0] === 'la');
  assert.ok(t[4].n[0].t && !u[1].n[0].t && !u[1].hp, 'Bögen über den Rand fallen weg');
  assert.equal(s.measures[3].ev[sid.trombone][0].dyn, 'mf', 'danach gilt wieder die alte Lautstärke');
  const ids = s.measures.flatMap((m) => Object.values(m.ev).flat().map((e) => e.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(M.putBars(s, clip, sid.drums, 1), null);
  assert.equal(M.putBars(s, clip, sid.sax, 3), null, 'über das Ende hinaus');
  assert.deepEqual(M.validate(JSON.parse(JSON.stringify(s))), JSON.parse(JSON.stringify(s)));
});
await test('Speichern und Laden ändert nichts', () => {
  const s = demoSong();
  assert.deepEqual(M.validate(JSON.parse(JSON.stringify(s))), JSON.parse(JSON.stringify(s)));
});
await test('kaputte Projektdatei wird abgelehnt', () => {
  for (const x of [null, {}, { app: 'x' }, [], { measures: 3 }]) assert.throws(() => M.validate(x));
});
await test('Noten eingeben, Taktgrenze, Ton und Dauer', () => {
  const s = M.newSong('x', { insts: ['piano'], bars: 2, tempo: 120 }), sid = s.parts[0].staves[0].id;
  let cur = { mi: 0, sid, idx: 0 };
  for (let i = 0; i < 5; i++) cur = M.stepEnter(s, cur, 4, 0, [{ s: 28 + i, a: 0 }]).cur;
  assert.equal(s.measures[0].ev[sid].length, 4);
  assert.equal(s.measures[1].ev[sid].length, 1);
  const C = M.compile(s);
  assert.deepEqual(C.notes.map((x) => x.midi), [60, 62, 64, 65, 67]);
  assert.deepEqual(C.notes.map((x) => x.t), [0, 480, 960, 1440, 1920]);
  assert.equal(C.toSec(1920), 2);
});
await test("Triolen: eingeben, umwandeln, auflösen, klingen", async () => {
  const s = M.newSong('t', { insts: ['violin'], bars: 2 }), sid = s.parts[0].staves[0].id, m = s.measures[0], C5 = [{ s: 35, a: 0 }];
  let cur = { mi: 0, sid, idx: 0 };
  for (let i = 0; i < 4; i++) { cur = M.stepEnter(s, cur, 8, 0, C5, 1).cur; M.tidy(s); }
  assert.deepEqual(m.ev[sid].map((e) => [e.d, e.tr, e.n.length]), [[8, 1, 1], [8, 1, 1], [8, 1, 1], [8, 1, 1], [8, 1, 0], [8, 1, 0]]);
  assert.equal(M.used(m.ev[sid]), 960);
  assert.deepEqual(M.compile(s).notes.map((n) => [n.t, n.dur]), [[0, 160], [160, 160], [320, 160], [480, 160]]);
  M.setDuration(m, sid, 3, 4, 0); // Viertel und Achtel als Triole
  assert.deepEqual(m.ev[sid].map((e) => e.d), [8, 8, 8, 4, 8]);
  M.removeEvent(m, sid, 3); M.tidy(s);
  assert.deepEqual(m.ev[sid].map((e) => [e.d, !!e.tr]), [[8, true], [8, true], [8, true], [4, false]]);
  M.toggleTrio(m, sid, 0);
  assert.deepEqual(m.ev[sid].map((e) => [e.d, !!e.tr, e.n.length]), [[8, false, 1], [8, false, 1], [8, false, 1], [4, false, 0]]);
  M.toggleTrio(m, sid, 0);
  assert.equal(M.trios(m.ev[sid]).length, 1);
  assert.deepEqual(M.validate(JSON.parse(JSON.stringify(s))), JSON.parse(JSON.stringify(s)));
  const xml = songXml(s);
  assert.ok(layout(s, { width: 80 }).systems[0].groups.some((g) => g.c[0][1] === '3'));
  assert.equal(xml.type, "application/vnd.recordare.musicxml+xml");
  const X = await xml.text(); assert.ok(X.includes("<divisions>24</divisions>") && X.includes("<duration>8</duration>") && X.match(/<tuplet type="start"/g).length === 1 && X.match(/<tuplet type="stop"/g).length === 1);
});
await test('Triolen: beliebige Bearbeitungen lassen nie einen kaputten Takt zurück', () => {
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  for (let run = 0; run < 60; run++) {
    let s = M.newSong('t', { insts: ['violin'], bars: 3, ts: [[4, 4], [3, 4], [6, 8], [2, 4]][rnd(4)] }); const sid = s.parts[0].staves[0].id;
    for (let k = 0; k < 50; k++) {
      const was = JSON.stringify(s), m = s.measures[rnd(s.measures.length)], l = M.voice(m, sid), i = rnd(l.length + 1), d = [2, 4, 8, 16, 1][rnd(5)], n = [{ s: 30 + rnd(8), a: 0 }];
      try {
        [() => M.place(m, sid, i, { ...M.newEvent(d, 0, n), ...(rnd(2) ? { tr: 1 } : {}) }, !!rnd(2)), () => M.removeEvent(m, sid, i), () => l[i] && M.setDuration(m, sid, i, d, rnd(2)), () => l[i] && M.toggleTrio(m, sid, i),
          () => M.stepEnter(s, { mi: s.measures.indexOf(m), sid, idx: i }, d, 0, n, rnd(2)), () => rnd(6) || M.setTime(s, [[4, 4], [3, 4], [6, 8], [5, 4], [7, 8]][rnd(5)])][rnd(6)]();
        M.tidy(s);
      } catch (e) { if (!e.full) throw e; s = JSON.parse(was); continue; }
      for (const q of s.measures) { const v = q.ev[sid] || []; assert.ok(M.used(v) <= M.capacity(q), 'Takt zu voll'); assert.equal(M.used(v) % 1, 0); assert.ok(M.trios(v).every((g) => g.whole), 'halbe Triole'); assert.ok(v.every((e) => !(e.tr && e.dot))); }
      assert.deepEqual(M.validate(JSON.parse(JSON.stringify(s))).measures, JSON.parse(JSON.stringify(s.measures)));
    }
  }
});
await test('Klaviatur wie gespielt: Dauer wird Notenwert', () => {
  assert.deepEqual([0.15, 0.5, 1, 1.5, 2, 3, 4, 9].map((q) => Spiel.valueOf(q).join('.')), ['16.0', '8.0', '4.0', '4.1', '2.0', '2.1', '1.0', '1.0']);
  assert.deepEqual(Spiel.settle(1, 0.8), [4, 0]); // kleine Lücke gehört zur Note
  assert.deepEqual(Spiel.settle(0.5, 0.1), [8, 0]); // schneller Lauf
  assert.deepEqual(Spiel.settle(6, 1), [4, 0]); // Denkpause
  const s = M.newSong('x', { insts: ['piano'], bars: 1 }), sid = s.parts[0].staves[0].id, note = { s: 28, a: 0 };
  const { cur } = M.stepEnter(s, { mi: 0, sid, idx: 0 }, 2, 1, [note]), was = Spiel.remember(s, cur);
  Spiel.enter(s, was, [2, 0], [note]); // reicht in einen neuen Takt
  assert.equal(s.measures.length, 2);
  Spiel.enter(s, was, [8, 0], [note]); // losgelassen: doch nur eine Achtel
  assert.equal(s.measures.length, 1);
  assert.deepEqual(s.measures[0].ev[sid].filter((e) => e.n.length).map((e) => `${e.d}${e.dot}`), ['21', '80']);
});
await test('Liedtext wird zu Lauten', () => {
  const say = (t) => sounds(M.syllables(t)).map((x) => x.ph).join(' ');
  assert.equal(say('Al-le Vö-gel sind schon da'), 'a lx fO gxl zint Son dA');
  assert.equal(say('Stil-le Nacht, hei-li-ge Nacht'), 'Sti lx naXt hai lI gx naXt');
  assert.equal(say('Früh-ling leuch-tet, ich sin-ge'), 'frY liN lcyC txt iC zi Nx');
  assert.equal(say('glück-lich, Tag, Haus-tür, zwei Spie-le'), 'glyk liC tAk haus tYR tsvai SpI lx');
  assert.equal(say('Hap-py Birth-day to you'), 'he pI bqs dEi tU jU');
  assert.equal(say('123 !? –'), '  ');
});
await test('Jede Lautverbindung aus den Beispielliedern ist da', () => {
  for (const s of [birdSong(), choirSong(), rockSong()]) for (const p of phrases(s, M.compile(s))) { const l = '_' + p.notes.map((n) => n.ph).join('').replace(/(.)\1/g, '$1') + '_'; for (let i = 0; i + 1 < l.length; i++) assert.ok(stimme.units.has(l.slice(i, i + 2)), `${l.slice(i, i + 2)} fehlt`); }
});
await test('Chor singt den Text: Phrasen, Strophen, geliehener Text, Aah', () => {
  const s = birdSong();
  for (const m of s.measures) for (const l of Object.values(m.ev)) assert.equal(M.used(l), M.capacity(m));
  let C = M.compile(s), P = phrases(s, C);
  assert.equal(C.notes.filter((n) => n.sung).length, 320);
  const text = (v) => phrases(s, M.compile(s)).filter((p) => p.voice === v).flatMap((p) => p.notes.map((n) => n.ph)).join(' ');
  assert.match(text('soprano'), /^a lx fO gxl zint Son dA .* vI zI a lx lus tiC zint /);
  assert.ok(P.every((p) => p.notes.every((n, i) => n.e > n.s && (!i || n.s >= p.notes[i - 1].e - 0.002))), 'lückenlos und der Reihe nach');
  const all = text('soprano'), alto = s.parts[1].staves[0].id;
  for (const m of s.measures) for (const e of m.ev[alto]) delete e.ly;
  assert.equal(text('alto'), all);
  s.parts[1].sing = false;
  assert.equal(M.validate(JSON.parse(JSON.stringify(s))).parts[1].sing, false);
  assert.ok(phrases(s, M.compile(s)).filter((p) => p.voice === 'alto').every((p) => p.notes.every((n) => !n.ph)), 'ohne Text: nur Vokal');
  assert.ok(M.compile(s).notes.length && phrases(demoSong(), M.compile(demoSong())).length === 0);
});
await test('Gesungene Töne: richtige Höhe, gleichmäßig laut', () => {
  for (const [v, midi, ph] of [['soprano', 72, 'lA'], ['soprano', 77, 'lI'], ['alto', 65, 'mO'], ['tenor', 57, 'zU'], ['basso', 45, 'naXt'], ['tenor', 60, ''], ['basso', 50, 'pst']]) {
    for (const n of [1, 9]) for (const breath of [false, true]) {
    const r = sing(stimme, probe, { voice: v, n, breath, vi: 0, notes: [{ s: 0, e: 1.2, midi, ph, amp: 1 }] }), a = Math.round((0.2 - r.from) * RATE), d = r.data[0].subarray(a, a + 2048);
    assert.ok(r.data.length === 2 && r.data.every((x) => x.every(Number.isFinite)), 'nur Zahlen');
    assert.ok(r.from >= -0.5, `Vorlauf ${r.from}`);
    const rms = Math.sqrt(d.reduce((x, y) => x + y * y, 0) / d.length);
    assert.ok(rms > 0.02 && rms < 0.2, `${v} ${ph}: Pegel ${rms.toFixed(3)}`);
    const T = RATE / (440 * 2 ** ((midi - 69) / 12)), corr = (k) => { let x = 0; for (let i = 0; i < 1500; i++) x += d[i] * d[i + k]; return x; };
    let best = 0, at = 0;
    for (let k = Math.round(T * 0.7); k < T * 1.4; k++) if (corr(k) > best) { best = corr(k); at = k; }
    assert.ok(Math.abs(at - T) < T * 0.04 + 1, `${v} ${ph}: Höhe ${at} statt ${T.toFixed(1)}`);
    }
  }
});
await test('Chor: Größe, Art, Vokal und Solo stehen in den Phrasen', () => {
  const s = M.newSong('x', { insts: ['soprano', 'tenor'], bars: 2 }), sid = s.parts[0].staves[0].id;
  let cur = { mi: 0, sid, idx: 0 };
  for (const st of [30, 32, 34, 30, 32, 34, 30, 32]) cur = M.stepEnter(s, cur, 4, 0, [{ s: st, a: 0 }]).cur;
  s.choir = { k: 'kinder', n: 20, vow: 'u' };
  let P = phrases(s, M.compile(s));
  assert.deepEqual(P.map((p) => [p.n, p.kind, p.vow, p.notes.length]), [[10, 'kinder', 'U', 8]]);
  assert.ok(P[0].notes.slice(1).every((n) => n.re), 'ohne Bogen neu angesetzt');
  assert.deepEqual(crews(s), ['f']);
  M.setEnsemble(s, 1, 1, 'solo', [s.parts[0].id]);
  P = phrases(s, M.compile(s));
  assert.deepEqual(P.map((p) => p.n), [10, 1]);
  delete s.choir;
  assert.deepEqual(crews(s), ['f', 'm']);
  assert.deepEqual(phrases(s, M.compile(s)).map((p) => [p.n, p.kind]), [[1, 'klar'], [1, 'klar']], 'ohne Einstellung: klare Stimmen');
  s.measures[0].ev[sid].forEach((e) => { e.ly = ['la']; });
  M.setEnsemble(s, 1, 1, 'tutti', []);
  assert.deepEqual(crews(s), ['k', 'f', 'm']);
  assert.ok(phrases(s, M.compile(s)).every((p) => p.clear === 1 && p.n === 1), 'mit Text singt eine Person');
  s.choir = { k: 'konzert', n: 20 };
  assert.deepEqual(phrases(s, M.compile(s)).map((p) => [p.n, !!p.clear]).slice(0, 2), [[10, false], [1, true]], 'im Chor singt eine klare Stimme mit');
});
await test('Rocklied aus 5.2 bekommt die klaren Stimmen, andere Chöre bleiben', () => {
  const s = rockSong(), k = (c, title = s.title) => M.validate({ ...JSON.parse(JSON.stringify(s)), title, choir: c }).choir.k, old = { k: 'jugend', n: 40, vow: 'a', vi: 0.5, br: 0.5 };
  assert.deepEqual([k(old), k({ ...old, own: 1 }), k({ ...old, n: 30 }), k(old, 'Mein Lied')], ['klar', 'jugend', 'jugend', 'jugend']);
});
// Sprecher zum Prüfen: jede Verbindung ist dieselbe gleichmäßige Schwingung mit Marken
const speaker = (() => {
  const P = 200, N = 8000, units = [], marks = [], pcm = new Int16Array(N + 8);
  for (let i = 0; i < N; i++) { let x = 0; for (let h = 1; h < 20; h++) x += Math.cos((2 * Math.PI * h * i) / P) / h; pcm[i] = x * 5000; }
  const add = (k, c) => { units.push([k, 0, N, c, 38]); for (let i = 0; i < 38; i++) marks.push((i ? P : 2 * P) * 4); };
  const all = 'IYUEOoAiyueqcaxRpbtdkgfvszSCXhmnNlrj';
  for (const a of [...'IYUEOoAiyueqcaxRm']) add(a, 0);
  for (const a of '_' + all) for (const b of all + '_') if (a !== b) add(a + b, 3000);
  return new Speaker({ head: { pad: 480, gain: 1, units }, track: Uint16Array.from(marks), pcm });
})();
await test('Klare Stimme: richtige Höhe, gleichmäßig laut, in der Mitte', () => {
  for (const [v, midi, ph] of [['soprano', 72, 'lA'], ['soprano', 79, 'lI'], ['alto', 65, 'mO'], ['tenor', 57, 'zU'], ['basso', 45, 'naXt'], ['basso', 50, 'pst']]) for (const breath of [false, true]) {
    const r = singClear(speaker, { voice: v, n: 1, breath, vi: 0, br: 0, clear: 1, notes: [{ s: 0, e: 1.2, midi, ph, amp: 1 }] }), a = Math.round((0.3 - r.from) * RATE), d = r.data[0].subarray(a, a + 4096);
    assert.ok(r.data[0].every(Number.isFinite) && r.data[0] === r.data[1]);
    const rms = Math.sqrt(d.reduce((x, y) => x + y * y, 0) / d.length);
    assert.ok(rms > 0.02 && rms < 0.2, `${v} ${ph}: Pegel ${rms.toFixed(3)}`);
    const T = RATE / (440 * 2 ** ((midi - 69) / 12)), corr = (k) => { let s = 0; for (let i = 0; i < 2048; i++) s += d[i] * d[i + k]; return s; };
    let best = 0, at = 0;
    for (let k = Math.round(T * 0.7); k < T * 1.4; k++) if (corr(k) > best) { best = corr(k); at = k; }
    assert.ok(Math.abs(at - T) < T * 0.04 + 1, `${v} ${ph}: Höhe ${at} statt ${T.toFixed(1)}`);
  }
});
await test('Sprecherdatei ist vollständig', () => {
  const b = fs.readFileSync(path.join(APP, 'klang/sprecher.bin')), n = b.readUInt32LE(4), t = b.readUInt32LE(8), h = JSON.parse(b.subarray(12, 12 + n)), names = new Set(h.units.map((u) => u[0]));
  assert.equal(b.subarray(0, 4).toString(), 'KSP1');
  assert.ok([...'IYUEOoAiyueqcaxRm'].every((v) => names.has(v)), 'lange Vokale');
  assert.ok([...stimme.units.keys()].every((k) => names.has(k)), 'dieselben Verbindungen wie im Chor');
  assert.ok(h.units.reduce((x, u) => x + u[4], 0) * 2 <= t && b[12 + n + t] === 0xff);
});
await test('Sängerdateien sind vollständig', () => {
  for (const x of 'fm') {
    const b = fs.readFileSync(path.join(APP, `klang/saenger-${x}.bin`)), n = b.readUInt32LE(4), t = b.readUInt32LE(8), h = JSON.parse(b.subarray(12, 12 + n));
    assert.equal(b.subarray(0, 4).toString(), 'KSA1');
    assert.ok(new Set(h.clips.map((c) => c.s)).size >= 8 && [...'aeiou'].every((v) => h.clips.filter((c) => c.v === v).length > 30));
    assert.ok(h.clips.every((c) => c.t + Math.ceil(c.n / 320) <= t && c.m > 40 && c.m < 90));
    assert.equal(b[12 + n + t], 0xff, 'MP3 beginnt');
  }
});
await test('Pausen und Akkorde', () => {
  const s = M.newSong('x', { insts: ['violin'], bars: 1 }), sid = s.parts[0].staves[0].id;
  let cur = { mi: 0, sid, idx: 0 };
  cur = M.stepEnter(s, cur, 4, 0, []).cur;
  M.stepEnter(s, cur, 2, 0, [{ s: 28, a: 0 }, { s: 30, a: 0 }, { s: 32, a: 1 }]);
  const C = M.compile(s);
  assert.deepEqual(C.notes.map((x) => [x.t, x.midi]), [[480, 60], [480, 64], [480, 68]]);
});
await test('Taktartwechsel behält alle Noten', () => {
  const s = demoSong();
  s.measures.slice(1).forEach((m) => { delete m.sec; }); // Abschnitte beginnen sonst immer mit einem neuen Takt
  const before = M.compile(s).notes.map((x) => `${x.t}/${x.midi}/${x.dur}`).sort();
  M.setTime(s, [3, 4], 0);
  assert.deepEqual(M.compile(s).notes.map((x) => `${x.t}/${x.midi}/${x.dur}`).sort(), before);
});
await test('Tonartwechsel lässt die Töne gleich', () => {
  const s = demoSong(), before = M.compile(s).notes.map((x) => x.midi);
  M.setKey(s, -4, 0);
  assert.deepEqual(M.compile(s).notes.map((x) => x.midi), before);
});
await test('Takte und Abschnitte', () => {
  const s = M.newSong('x', { bars: 4 });
  M.insertMeasures(s, 4, 4);
  assert.equal(s.measures.length, 8);
  for (const k of ['Strophe 1', 'Refrain', 'Outro']) M.addSection(s, k, 4);
  assert.equal(s.measures.length, 20);
  M.duplicateSection(s, 1);
  M.deleteSection(s, 0);
  assert.equal(M.sections(s).length, 4);
  M.moveSection(s, 1, 1);
  assert.equal(M.sections(s).reduce((a, x) => a + x.end - x.start, 0), s.measures.length);
});
await test('Abschnitt kopieren: Refrain 2 klingt wie Refrain 1, der Rest bleibt gleich', () => {
  const song = rockSong(), idx = (s, n) => M.sections(s).findIndex((x) => x.name === n), once = (s) => { for (const m of s.measures) { delete m.rs; delete m.re; delete m.vt; } return s; };
  // Was ein Abschnitt zu hören gibt: Töne, Längen, Lautstärke, Text. Eine Gabel im letzten Takt führt zu dem, was danach kommt.
  const sound = (s, i) => { const x = M.sections(s)[i], C = M.compile(s), swell = Object.values(s.measures[x.end - 1].ev).some((l) => l.some((e) => e.hp)), t0 = C.at[C.order.indexOf(x.start)]; return C.notes.filter((n) => n.mi >= x.start && n.mi < x.end).map((n) => [n.t - t0, n.midi, n.dur, n.part, n.mi === x.end - 1 && swell ? 'Gabel' : +n.amp.toFixed(3), n.ly || null, n.tq || null].join('|')).sort(); };
  for (const [name, after] of [['Refrain', null], ['Refrain', 0], ['Strophe 1 und 2', null], ['Strophe 1 und 2', 0]]) {
    const s = once(structuredClone(song)), i = idx(s, name), before = M.sections(s).map((_, k) => sound(s, k)), a = after ?? before.length - 1, n = s.measures.length;
    assert.ok(i >= 0, name + ' fehlt: ' + M.sections(s).map((x) => x.name));
    const at = M.duplicateSection(s, i, a);
    M.tidy(s);
    assert.equal(M.sections(s)[a + 1].start, at);
    assert.equal(M.sections(s)[a + 1].name, M.freeName(song, name));
    assert.deepEqual(sound(s, a + 1), before[i], name + ' Kopie');
    before.forEach((b, k) => assert.deepEqual(sound(s, k <= a ? k : k + 1), b, `Teil ${k} nach Kopie von ${name} hinter ${a}`));
    assert.equal(s.measures.length, n + M.sections(s)[a + 1].end - at);
    assert.equal(new Set(s.measures.map((m) => m.id)).size, s.measures.length);
    assert.deepEqual(JSON.parse(JSON.stringify(M.validate(structuredClone(s)).measures)), JSON.parse(JSON.stringify(s.measures)));
  }
  // ohne Text, eigener Name, Zählung
  const s = structuredClone(song), at = M.duplicateSection(s, idx(s, 'Refrain'), M.sections(s).length - 1, { name: 'Schluss', text: false });
  assert.equal(s.measures[at].sec.name, 'Schluss');
  assert.ok(!JSON.stringify(s.measures.slice(at)).includes('"ly"'));
  assert.equal(M.freeName(song, 'Refrain 1'), 'Refrain 2');
  assert.ok(M.compile(s).notes.length > M.compile(song).notes.length);
});
await test('Abschnitt kopieren: Wiederholungszeichen', () => {
  const mk = () => { const s = M.newSong('x', { bars: 2 }); s.measures[0].sec = { name: 'A' }; for (const n of ['B', 'C']) M.addSection(s, n, 2); return s; };
  let s = mk(); s.measures[2].rs = true; s.measures[3].re = 2; M.duplicateSection(s, 1, 2);
  assert.deepEqual(M.playOrder(s), [0, 1, 2, 3, 2, 3, 4, 5, 6, 7, 6, 7]);
  s = mk(); s.measures[1].re = 2; M.duplicateSection(s, 0, 2); // Wiederholung vom Anfang
  assert.deepEqual(M.playOrder(s), [0, 1, 0, 1, 2, 3, 4, 5, 6, 7, 6, 7]);
  s = mk(); s.measures[3].re = 2; M.duplicateSection(s, 1, 2); // A und B zusammen wiederholt: B einzeln kopiert
  assert.deepEqual(M.playOrder(s), [0, 1, 2, 3, 0, 1, 2, 3, 4, 5, 6, 7]);
  s = mk(); s.measures[1].re = 2; s.measures[3].re = 2; M.duplicateSection(s, 2, 0); // C zwischen zwei Wiederholungen
  assert.deepEqual(M.playOrder(s), [0, 1, 0, 1, 2, 3, 4, 5, 4, 5, 6, 7]);
});
await test('28 Instrumente, Klavier mit zwei Händen', () => {
  assert.equal(Object.keys(M.INSTRUMENTS).length, 28);
  const s = M.newSong('x', { insts: Object.keys(M.INSTRUMENTS), bars: 2 });
  assert.deepEqual(s.parts[0].staves.map((x) => x.clef), ['treble', 'bass']);
  const L = layout(s, { width: 90 });
  assert.equal(L.systems[0].staves.length, M.allStaves(s).length);
});

// ---------- Lieder aus Version 1 ----------
await test('Lied aus Version 1 bleibt gleich und klingt gleich', () => {
  const alt = JSON.parse(fs.readFileSync(new URL('./daten/lied-version-1.json', import.meta.url))), s = M.validate(structuredClone(alt.song)), C = M.compile(s);
  for (const k of ['title', 'tempo', 'measures', 'parts']) assert.deepEqual(JSON.parse(JSON.stringify(s[k])), alt.song[k], k);
  assert.deepEqual(C.notes.map((x) => [x.t, x.dur, x.midi, s.parts.findIndex((p) => p.id === x.part)]), alt.toene);
  assert.ok(C.notes.every((x) => x.amp === 1 && !x.env && !x.gate));
  assert.deepEqual(C.starts, alt.takte);
  assert.ok(Math.abs(C.toSec(C.total) - alt.sekunden) < 1e-5);
});

// ---------- Version 4: Zeichen, Wiederholung, Besetzung, Liedtext ----------
const four = (o = {}, bars = 2) => { // je Takt vier Viertel, aufsteigend
  const s = M.newSong('x', { insts: ['violin'], bars, tempo: 120, ...o }), sid = s.parts[0].staves[0].id;
  let cur = { mi: 0, sid, idx: 0 };
  for (let i = 0; i < bars * 4; i++) cur = M.stepEnter(s, cur, 4, 0, [{ s: 28 + (i % 8), a: 0 }]).cur;
  return { s, sid, e: M.lineOf(s, sid).map((x) => x.e) };
};
const copy = (s) => M.validate(JSON.parse(JSON.stringify(s)));
await test('Beispiel für Chor und Orchester', () => {
  const s = choirSong();
  for (const m of s.measures) for (const l of Object.values(m.ev)) if (l.length) assert.equal(M.used(l), M.capacity(m));
  assert.deepEqual(JSON.parse(JSON.stringify(copy(s))), JSON.parse(JSON.stringify(s)));
  assert.deepEqual(M.compile(s).order, [0, 1, 2, 3, 4, 5, 2, 3, 4, 6, 7, 8, 9, 10, 11]);
  const sop = s.parts.find((p) => p.inst === 'soprano').staves[0].id;
  assert.match(M.textOf(s, sop, 0), /^Lei-se fällt der ers-te Schnee,/);
  layout(s, { width: 90 });
});
await test('Rocklied: volle Takte, zwei Strophen, jede Silbe hat ihre Note', () => {
  const s = rockSong();
  for (const m of s.measures) for (const l of Object.values(m.ev)) if (l.length) assert.equal(M.used(l), M.capacity(m));
  assert.deepEqual(JSON.parse(JSON.stringify(copy(s))), JSON.parse(JSON.stringify(s)));
  assert.equal(M.compile(s).order.length, 38);
  for (const p of s.parts.slice(0, 4)) for (const v of [0, 1]) { assert.ok(M.sung(s, p.staves[0].id).every((e) => e.ly?.[v]), p.name); assert.match(M.textOf(s, p.staves[0].id, v), /al-le wach\.$/); }
  layout(s, { width: 90 });
});
await test('Karls Lied „Der Ausstieg“: Text auf jeder Silbe, eindeutige Kennungen', async () => {
  const make = EX6.find((x) => x[0] === 'ausstieg')[3], s = await make(), seen = new Set(), sop = s.parts.find((p) => p.inst === 'soprano').staves[0].id;
  assert.equal(s.measures.length, 37);
  for (const m of s.measures) for (const l of Object.values(m.ev)) { assert.ok(M.used(l) <= M.capacity(m)); for (const e of l) { assert.match(e.id, /^\w{8,}$/); assert.ok(!seen.has(e.id)); seen.add(e.id); } }
  assert.ok(M.compile(s).notes.length > 1500);
  assert.match(M.textOf(s, sop), /Nächs-ter _ Halt: Ich! Hier steig ich aus!.*Frei!$/);
  assert.notEqual((await make()).id, s.id);
  layout(s, { width: 90 });
});
await test('Lautstärken und Gabeln', () => {
  const { s, e } = four({}, 3);
  M.setDyn(s, e[0].id, 'p');
  M.setSpan(s, e[4].id, e[7].id, '<');
  M.setDyn(s, e[8].id, 'ff');
  const a = M.compile(copy(s)).notes.map((x) => x.amp);
  assert.ok(a[0] === a[3] && a[0] < 0.5, 'p');
  for (let i = 5; i < 8; i++) assert.ok(a[i] > a[i - 1], `lauter ${i}`);
  assert.ok(a[8] > a[7] && a[8] > 2, 'ff');
});
await test('Staccato, Akzent, Fermate', () => {
  const { s, e } = four();
  M.toggleArt(e[0], 'st'); M.toggleArt(e[1], 'ac'); M.toggleArt(e[3], 'fe');
  const C = M.compile(copy(s));
  assert.ok(C.notes[0].gate < 0.6 && !C.notes[1].gate);
  assert.ok(C.notes[1].amp > C.notes[2].amp);
  assert.equal(C.toSec(1440), 1.5);
  assert.equal(C.toSec(1920), 2.5); // Fermate: doppelt so lang
  M.toggleArt(e[0], 'st');
  assert.ok(!M.hasArt(e[0], 'st'));
});
await test('Bögen: legato und Haltebogen', () => {
  const { s, e } = four();
  M.setSpan(s, e[0].id, e[3].id, 'sl');
  const C = M.compile(copy(s));
  assert.deepEqual(C.notes.slice(0, 5).map((x) => !!x.leg), [true, true, true, false, false]);
  e[1].n[0].s = e[0].n[0].s; e[0].n[0].t = true;
  assert.equal(M.compile(s).notes[0].dur, 960);
  M.clearSpan(s, e[2].id, 'sl');
  assert.ok(M.compile(s).notes.every((x) => !x.leg));
});
await test('Wiederholung mit zwei Klammern', () => {
  const { s } = four({}, 4), m = s.measures;
  m[1].vt = 1; m[1].re = 2; m[2].vt = 2;
  assert.deepEqual(M.playOrder(copy(s)), [0, 1, 0, 2, 3]);
  delete m[1].vt; delete m[2].vt; m[1].rs = true; m[1].re = 3;
  const C = M.compile(copy(s));
  assert.deepEqual(C.order, [0, 1, 1, 1, 2, 3]);
  assert.equal(C.notes.length, 24);
  assert.equal(C.order[C.stepAt(1920 * 3)], 1);
});
await test('Solo, Duett und Tutti bestimmen, wer klingt', () => {
  const s = M.newSong('x', { insts: ['violin', 'flute', 'cello'], bars: 4 }), [a, b, c] = s.parts;
  for (const p of s.parts) for (let mi = 0; mi < 4; mi++) M.stepEnter(s, { mi, sid: p.staves[0].id, idx: 0 }, 1, 0, [{ s: 28, a: 0 }]);
  M.setEnsemble(s, 1, 1, 'solo', [a.id]);
  M.setEnsemble(s, 2, 2, 'duett', [b.id, c.id]);
  const C = M.compile(copy(s)), who = (mi) => new Set(C.notes.filter((n) => n.t === mi * 1920).map((n) => n.part));
  assert.deepEqual([0, 1, 2, 3].map((i) => who(i).size), [3, 1, 2, 3]);
  M.removePart(s, a.id);
  assert.equal(M.compile(copy(s)).notes.length, 8); // das Solo der entfernten Stimme fällt weg
});
await test('Liedtext verteilen und lesen', () => {
  const { s, sid } = four();
  assert.equal(M.layText(s, sid, 'Al-le Vög-lein sind schon da', 0), 0);
  assert.equal(M.textOf(copy(s), sid, 0).trim(), 'Al-le Vög-lein sind schon da');
  assert.ok(M.layText(s, sid, 'eins zwei drei vier fünf sechs sie-ben acht neun', 1) > 0);
});
await test('Zeichen überstehen Löschen und Einfügen', () => {
  const { s, sid, e } = four({}, 3);
  M.setSpan(s, e[2].id, e[5].id, 'sl');
  M.setSpan(s, e[4].id, e[11].id, '<');
  for (const id of [e[2].id, e[11].id]) { const f = M.find(s, id); M.removeEvent(f.m, f.sid, f.ei); M.tidy(s); }
  M.deleteMeasure(s, 1); M.tidy(s);
  M.insertMeasures(s, 1, 2); M.tidy(s);
  const l = M.lineOf(s, sid);
  for (const k of ['sl', 'hp']) { const n = l.filter((x) => (k === 'sl' ? x.e.sl : x.e.hp)).length; assert.equal(M.pairs(l, k).length, n, k); }
  layout(copy(s), { width: 80 });
  M.compile(s);
});
await test('Taktart ändern mit Wiederholung in leeren Takten', () => {
  const s = M.newSong('x', { insts: ['violin'], bars: 6 }), sid = s.parts[0].staves[0].id;
  M.stepEnter(s, { mi: 0, sid, idx: 0 }, 4, 0, [{ s: 28, a: 0 }]);
  s.measures[3].re = 2;
  M.setTime(s, [3, 4], 0); M.tidy(s);
  assert.equal(M.compile(copy(s)).order.length, 2 * M.compile(s).order.indexOf(s.measures.findIndex((m) => m.re)) + 2);
});
await test('Besetzungen und Orchester ordnen', () => {
  for (const [name, c] of M.CASTS) {
    const insts = Object.entries(c).flatMap(([k, n]) => Array(n).fill(k)), s = M.newSong(name, { insts: insts.reverse(), bars: 1 });
    M.sortParts(s);
    const at = s.parts.map((p) => M.SCORE_ORDER.indexOf(p.inst));
    assert.ok(at.every((x, i) => !i || x >= at[i - 1]), name);
    assert.equal(new Set(s.parts.map((p) => p.name)).size, s.parts.length, `${name}: Namen doppelt`);
  }
});
await test('großes Orchester als MIDI und PDF', async () => {
  const s = M.newSong('x', { insts: [...Object.keys(M.INSTRUMENTS), 'violin', 'violin'], bars: 6 });
  for (const p of s.parts) M.stepEnter(s, { mi: 0, sid: p.staves[0].id, idx: 0 }, 1, 0, [{ s: 28, a: 0 }]);
  const b = Buffer.from(await songMidi(s).arrayBuffer());
  assert.ok(b.readUInt16BE(10) >= s.parts.length);
  for (const only of [null, s.parts[3].id]) assert.ok(Buffer.from(await songPdf(s, only).arrayBuffer()).toString('latin1').startsWith('%PDF-1.'));
});

// ---------- Export ----------
await test('MIDI enthält alle Noten', async () => {
  const s = demoSong(), b = new Uint8Array(await songMidi(s).arrayBuffer());
  assert.equal(String.fromCharCode(...b.slice(0, 4)), 'MThd');
  let i = 14, on = 0;
  while (i < b.length) {
    assert.equal(String.fromCharCode(...b.slice(i, i + 4)), 'MTrk');
    const end = i + 8 + ((b[i + 4] << 24) | (b[i + 5] << 16) | (b[i + 6] << 8) | b[i + 7]);
    let j = i + 8, run = 0;
    const vlq = () => { let v = 0, c; do { c = b[j++]; v = v * 128 + (c & 127); } while (c & 128); return v; };
    while (j < end) {
      vlq();
      if (b[j] & 128) run = b[j++];
      if (run === 255) { j++; const l = vlq(); j += l; continue; }
      const h = run >> 4;
      j++;
      if (h !== 12 && h !== 13) { const v = b[j++]; if (h === 9 && v) on++; }
    }
    assert.equal(j, end);
    i = end;
  }
  assert.equal(on, M.compile(s).notes.length);
});
await test('PDF ist vollständig', async () => {
  const t = Buffer.from(await songPdf(demoSong()).arrayBuffer()).toString('latin1');
  assert.ok(t.startsWith('%PDF-1.') && t.trimEnd().endsWith('%%EOF'));
  const x = +t.match(/startxref\s+(\d+)/)[1];
  assert.equal(t.slice(x, x + 4), 'xref');
});

// ---------- Handschrift: Zeichnungen in Notenlinien-Abständen, y = 0 ist die oberste Linie ----------
const line = (x0, y0, x1, y1, k = 14) => Array.from({ length: k + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / k + Math.sin(i * 2) * 0.03, y0 + ((y1 - y0) * i) / k]);
const blob = (x, y) => Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * Math.PI * 8, r = 1 - (i / 34) * 0.75; return [x + Math.cos(a) * 0.6 * r, y + Math.sin(a) * 0.42 * r]; });
const ring = (x, y) => Array.from({ length: 22 }, (_, i) => [x + Math.cos((i / 21) * 6.3) * 0.65, y + Math.sin((i / 21) * 6.3) * 0.45]);
const flag = (x, y) => Array.from({ length: 10 }, (_, i) => [x + Math.sin((i / 9) * 2.2) * 1.1, y + (i / 9) * 1.7]);
const show = (r) => r.map((x) => (x.type === 'note' ? `${x.d}${x.dot ? '.' : ''}@${x.heads.map((h) => Math.round(h.y * 2) / 2).sort((a, b) => a - b).join('+')}` : x.type === 'rest' ? `r${x.d}` : x.type)).join(' ');
const DRAW = [
  ['Ganze', [ring(0, 1)], '1@1'],
  ['Halbe', [ring(0, 3), line(0.65, 3, 0.65, -0.5)], '2@3'],
  ['Viertel', [blob(0, 2), line(0.6, 2, 0.6, -1.4)], '4@2'],
  ['Viertel, Hals nach unten', [blob(0, 1), line(-0.6, 1, -0.6, 4.5)], '4@1'],
  ['punktierte Viertel', [blob(0, 2.5), line(0.6, 2.5, 0.6, -0.9), [[1.5, 2.5], [1.55, 2.55]]], '4.@2.5'],
  ['Achtel', [blob(0, 3), line(0.6, 3, 0.6, -0.4), flag(0.6, -0.4)], '8@3'],
  ['Sechzehntel', [blob(0, 3), line(0.6, 3, 0.6, -0.9), flag(0.6, -0.9), flag(0.6, 0)], '16@3'],
  ['Achtel mit Balken', [blob(0, 3), line(0.6, 3, 0.6, -0.4), blob(3, 2), line(3.6, 2, 3.6, -0.6), line(0.6, -0.4, 3.6, -0.6)], '8@3 8@2'],
  ['Sechzehntel mit Balken', [blob(0, 3), line(0.6, 3, 0.6, -0.6), blob(3, 2), line(3.6, 2, 3.6, -0.6), line(0.6, -0.6, 3.6, -0.6), line(0.6, 0.1, 3.6, 0.1)], '16@3 16@2'],
  ['Akkord', [blob(0, 3), blob(0, 2), blob(0, 1), line(0.6, 3, 0.6, -2.4)], '4@1+2+3'],
  ['Taktstrich', [line(0, -0.1, 0, 4.1)], 'bar'],
];
for (const [name, strokes, want] of DRAW) await test(`Handschrift ${name}`, () => assert.equal(show(recognize(strokes)), want));
// Zeichen neben den Noten
const arc = (x, y, w, h) => Array.from({ length: 17 }, (_, i) => [x + (w * i) / 16, y - Math.sin((i / 16) * Math.PI) * h]), dot = (x, y) => [[x, y], [x + 0.06, y + 0.05], [x + 0.02, y + 0.1]];
const SIGN = [
  ['Crescendo', [line(0, 6, 6, 5.3), line(0, 6, 6, 6.7)], (z) => z.type === 'wedge' && z.k === '<'],
  ['Decrescendo in einem Zug', [[...line(0, 5.3, 6, 6), ...line(6, 6, 0, 6.7).slice(1)]], (z) => z.type === 'wedge' && z.k === '>'],
  ['Akzent', [[...line(0, -2, 1.5, -1.5, 8), ...line(1.5, -1.5, 0, -1, 8).slice(1)]], (z) => z.type === 'wedge' && z.k === '>' && z.w < 2.6],
  ['Bogen', [arc(0, -1, 7, 1)], (z) => z.type === 'arc'],
  ['Fermate', [arc(0, -1.5, 2.4, 1.3), dot(1.2, -1.9)], (z) => z.type === 'fermata'],
  ['Wiederholung Anfang', [line(0, 0, 0, 4), line(0.6, 0, 0.6, 4), dot(1.4, 1.4), dot(1.4, 2.5)], (z) => z.type === 'repeat' && !z.end],
  ['Wiederholung Ende', [dot(0, 1.4), dot(0, 2.5), line(0.8, 0, 0.8, 4)], (z) => z.type === 'repeat' && z.end],
];
for (const [name, strokes, fits] of SIGN) await test(`Handschrift ${name}`, () => { const z = recognize(strokes); assert.ok(z.length === 1 && fits(z[0]), JSON.stringify(z.map((x) => [x.type, x.k]))); });
await test('Handschrift Note mit Staccato', () => { const z = recognize([blob(0, 1), line(-0.6, 1, -0.6, 4.5), dot(0, -0.3)]); assert.ok(z.length === 1 && z[0].type === 'note' && z[0].stacc && !z[0].dot, JSON.stringify(z.map((x) => x.type))); });
await test('Durchstreichen', () => {
  const zig = [Array.from({ length: 26 }, (_, i) => [i % 2 ? 1.2 : -1.2, -1.5 + i * 0.2])];
  assert.equal(recognize(zig, () => true)[0].type, 'erase');
});

// ---------- Version 6: Tonhöhe, Übemodus, Bühne ----------
await test('Höher oder tiefer: alle Beispiellieder klingen genau verschoben und lassen sich zurückdrehen', async () => {
  const midi = (s) => M.compile(s).notes.filter((x) => s.parts.find((p) => p.id === x.part).inst !== 'drums').sort((a, b) => a.t - b.t || (a.part < b.part ? -1 : a.part > b.part ? 1 : 0) || a.midi - b.midi).map((x) => x.midi);
  for (const [name, make] of await Promise.all(EX6.map(async ([k, , , f]) => { const s = JSON.stringify(await f()); return [k, () => JSON.parse(s)]; }))) for (let k = -12; k <= 12; k++) {
    const s = M.validate(make()), was = midi(s), notes = JSON.stringify(s.measures), ties = JSON.stringify(s.measures.map((m) => Object.values(m.ev).map((l) => l.map((e) => e.n.filter((x) => x.t).length))));
    assert.ok(M.transpose(s, k) !== false);
    assert.deepEqual(midi(s), was.map((x) => x + k));
    assert.ok(s.measures.every((m) => Math.abs(m.ks) <= 7 && Object.values(m.ev).flat().every((e) => e.n.every((x) => Math.abs(x.a) <= 1))));
    assert.equal(JSON.stringify(s.measures.map((m) => Object.values(m.ev).map((l) => l.map((e) => e.n.filter((x) => x.t).length)))), ties);
    assert.deepEqual(midi(M.validate(JSON.parse(JSON.stringify(s)))), was.map((x) => x + k));
    M.transpose(s, -k);
    assert.deepEqual(midi(s), was);
    assert.deepEqual(s.measures.map((m) => m.ks), JSON.parse(notes).map((m) => m.ks));
    if (!['rock', 'ausstieg'].includes(name)) assert.equal(JSON.stringify(s.measures), notes); // dort stehen Dis und andere Vorzeichen, aus denen je nach Tonart ein Es wird
  }
});
await test('Tonhöhe: Tonarten und Schreibweise wandern mit', () => {
  const s = M.newSong('T', { ks: 1 }), sid = s.parts[0].staves[0].id;
  M.voice(s.measures[0], sid).push(M.newEvent(4, 0, [{ s: 31, a: 1 }])); // Fis in G-Dur
  M.transpose(s, 2);
  assert.equal(s.measures[0].ks, 3);
  assert.deepEqual(s.measures[0].ev[sid][0].n, [{ s: 32, a: 1 }]); // Gis in A-Dur
  M.voice(s.measures[0], sid).push(M.newEvent(4, 0, [{ s: 68, a: 0 }]));
  const was = JSON.stringify(s);
  assert.equal(M.transpose(s, 12), false);
  assert.equal(JSON.stringify(s), was);
});
await test('Übemodus: langsamer, eigene Stimme vorn, das Lied bleibt unberührt', () => {
  const s = M.validate(rock6()), was = JSON.stringify(s), part = s.parts[1].id, v = U.practiceSong(s, { ...U.START, rate: 0.5, part });
  assert.ok(Math.abs(M.compile(v).seconds - 2 * M.compile(s).seconds) < 0.05);
  assert.equal(M.compile(v).total, M.compile(s).total);
  assert.equal(v.parts[1].vol, U.START.me);
  assert.ok(v.parts.every((p, i) => i === 1 || p.vol < s.parts[i].vol));
  assert.equal(JSON.stringify(s), was);
  const C = M.compile(s), t = U.firstTone(s, C, part, 0);
  assert.equal(t[0], C.notes.filter((x) => x.part === part).sort((a, b) => a.t - b.t || a.midi - b.midi)[0].midi);
  assert.deepEqual(U.settings({ rate: 9, me: 'x', only: 1 }), { ...U.START, rate: 1.2, only: true });
});

// ---------- Offline: Der Service Worker kennt alle Dateien ----------
await test('Service Worker listet alle Dateien', () => {
  const src = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8'), get = (k) => src.match(new RegExp(`const ${k} = ([\\[{'][\\s\\S]*?[\\]}']);`))[1];
  const core = Function(`return ${get('CORE')}`)(), sounds = Function(`return ${get('KLANG')}`)().split(' ').map((x) => `klang/${x}.kna`);
  for (const f of [...core, ...sounds]) assert.ok(fs.existsSync(path.join(APP, f)), `${f} fehlt`);
  for (const f of fs.readdirSync(path.join(APP, 'js'))) assert.ok(core.includes(`js/${f}`), `js/${f} steht nicht in sw.js`);
  for (const f of fs.readdirSync(path.join(APP, 'klang'))) assert.ok(f.endsWith('.kna') ? sounds.includes(`klang/${f}`) : src.includes(`'klang/${f}'`), `klang/${f} steht nicht in sw.js`);
});
await test('Seite ohne Inline-Skripte und fremde Server', () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.ok(!/\sstyle="|<style|<script(?![^>]*\ssrc=)|https?:\/\//.test(html));
});

// ---------- Version 7: Summen, Begleitung, Stimmsatz ----------
const Summ = await load('summen.js'), Satz = await load('satz.js'), Harm = await load('harmonie.js'), { LIEDER, beatbox, summ } = await import('./summton.mjs');
const ereignisse = (lied) => { const a = lied.split(' ').map(Number), out = []; let t = 0; for (let i = 0; i < a.length; i += 2) { if (a[i]) out.push({ t, dur: a[i + 1] * 480, midi: a[i], m: [a[i]] }); t += a[i + 1] * 480; } return out; };
await test('Summen: richtige Töne trotz schiefer Stimmung, Tempo und Rhythmus stimmen', () => {
  for (const [name, bpm, ks] of [['voegel', 96, 0], ['freude', 104, 2], ['walzer', 120, 1]]) for (const art of ['da', 'la', 'mm']) for (const tief of [0, 12]) {
    const { x, ref } = summ(LIEDER[name], { bpm, art, tief, seed: tief + 5 }), F = Summ.findNotes(Summ.track(x)), wo = `${name} ${art} ${tief}`;
    assert.deepEqual(F.notes.map((n) => n.midi + tief), ref.map((r) => r.soll), wo);
    assert.equal(F.key.ks, ks, `${wo} Tonart`);
    const R = Summ.fitRhythm(F.notes);
    assert.ok(Math.abs(R.bpm / bpm - 1) < 0.05, `${wo} Tempo ${R.bpm}`);
    assert.deepEqual(R.ev.map((e) => e.t), ref.map((r) => r.b * 480), `${wo} Rhythmus`);
  }
});
await test('Summen: Rutschen und Wackeln werden keine eigenen Noten', () => {
  let soll = 0, dazu = 0, fehlt = 0, falsch = 0;
  for (const [name, lied] of Object.entries(LIEDER)) for (const art of ['da', 'la']) for (const seed of [3, 4]) {
    const { x, ref } = summ(lied, { art, seed, bpm: 90 + seed * 4, wild: seed === 3 ? 1 : 1.6 }), T = Summ.track(x), got = Summ.findNotes(T).notes, used = new Set();
    for (const r of ref) { const i = got.findIndex((g, k) => !used.has(k) && Math.abs(g.s - r.s) < 0.17); if (i < 0) fehlt++; else { used.add(i); if (got[i].midi + 12 !== r.soll) falsch++; } }
    soll += ref.length; dazu += got.length - used.size;
    const zahl = [-2, -1, 0, 1, 2].map((fine) => Summ.findNotes(T, { fine }).notes.length);
    assert.ok(zahl[0] <= zahl[2] && zahl[2] <= zahl[4], `${name}: Weniger/Mehr ${zahl}`);
  }
  assert.ok(dazu <= soll * 0.02 && fehlt <= soll * 0.03 && falsch <= soll * 0.05, `von ${soll} Tönen: ${dazu} erfunden, ${fehlt} fehlen, ${falsch} falsch`);
});
await test('Summen: tiefe Stimme rutscht nicht in die Oktave darunter', () => {
  // Alle 10 ms zwei Möglichkeiten: der echte Ton und die Oktave darunter, die in Ton 3 etwas klarer aussieht
  const db = [], cands = [], ton = [50, 52, 54, 55, 54, 52];
  ton.forEach((m, k) => { for (let i = 0; i < 50; i++) { const still = i > 44; db.push(still ? -80 : -20); cands.push(still ? [] : [{ m, bad: k === 2 ? 0.2 : 0.05 }, { m: m - 12, bad: k === 2 ? 0.08 : 0.3 }]); } });
  assert.deepEqual(Summ.findNotes(Summ.trace({ db, cands })).notes.map((n) => n.midi), ton);
});
await test('Summen mit Mittippen: ein Tipp, ein Ton, auch wenn ungenau getippt wird', () => {
  for (const [name, wild, spaet] of [['voegel', 1.6, 0.08], ['freude', 2.2, -0.07], ['walzer', 1.6, 0]]) {
    const { x, ref } = summ(LIEDER[name], { seed: 6, wild, bpm: 92, art: 'mm' }), T = Summ.track(x), taps = ref.map((r, i) => r.s + spaet + ((i * 37) % 11 - 5) * 0.012), N = Summ.findTapped(T, taps).notes;
    assert.equal(N.length, ref.length, name);
    assert.ok(N.filter((n, i) => Math.abs(n.s - ref[i].s) < 0.12).length >= ref.length - 1, `${name}: Anfang`);
    assert.ok(N.filter((n, i) => n.midi + 12 === ref[i].soll).length >= ref.length - 2, `${name}: ${N.map((n) => n.midi + 12)}`);
    // Doppelt getippt, vor dem Singen und danach: Es kommt nichts dazu
    assert.equal(Summ.findTapped(T, [0.02, ...taps, taps[2] + 0.03, x.length / 16000 + 1]).notes.length, ref.length, `${name}: überzählige Tipps`);
  }
  // Rutschen zwischen zwei Tönen mit kurzem Zögern: ohne eigenen Tipp keine Note
  const m = [...Array(60).fill(60), ...Array(16).fill(57.5), ...Array(60).fill(55)], r = Summ.findTapped({ n: m.length, m: Float32Array.from(m), db: new Float32Array(m.length).fill(-20), hop: 0.01 }, [0.03, 0.72]).notes;
  assert.deepEqual(r.map((n) => n.midi), [60, 55]);
  assert.equal(Summ.findTapped(Summ.track(new Float32Array(32000)), [0.2, 0.5, 1]).notes.length, 0);
});
await test('Summen: die Melodie wird im Ganzen gelesen, mit Tonart', () => {
  const lies = (raw, ks = null) => { const n = raw.map((r, i) => ({ raw: r, s: i * 0.5, e: i * 0.5 + 0.45 })); return { key: Summ.readMelody(n, ks), n }; };
  const falsch = { alt: 0, neu: 0 };
  let gut = 0, zahl = 0, seed = 5;
  const z = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, g = () => (z() + z() + z() + z() - 2) / 0.577;
  for (const [name, ks] of [['voegel', 0], ['freude', 2], ['walzer', 1]]) for (let k = 0; k < 30; k++) {
    const soll = ereignisse(LIEDER[name]).map((e) => e.midi), raw = soll.map((m) => m + g() * 0.3), { key, n } = lies(raw);
    zahl++; if (key.ks === ks) gut++;
    soll.forEach((m, i) => { if (Math.round(raw[i]) !== m) falsch.alt++; if (n[i].midi !== m) falsch.neu++; });
  }
  assert.ok(gut >= zahl * 0.85, `Tonart ${gut} von ${zahl}`);
  assert.ok(falsch.neu < falsch.alt * 0.55, `falsche Töne ${falsch.neu}, einzeln gerundet ${falsch.alt}`);
  // Wer genau singt, behält auch Töne, die nicht in die Tonart passen
  const bunt = [60, 62, 64, 66, 67, 68, 69, 67, 63, 64, 62, 61, 60];
  assert.deepEqual(lies(bunt.map((m, i) => m + (i % 3 - 1) * 0.06)).n.map((n) => n.midi), bunt);
  // Feste Tonart gilt, von Hand geänderte Töne bleiben
  assert.equal(lies([60, 62, 64, 65, 67], -3).key.ks, -3);
  const own = [60, 62, 64, 65, 67].map((r, i) => ({ raw: r, midi: i === 2 ? 66 : r, own: i === 2, s: i, e: i + 0.9 }));
  Summ.readMelody(own);
  assert.equal(own[2].midi, 66);
});
await test('Summen: beim Mithören in Stücken kommt dasselbe heraus', () => {
  const { x } = summ(LIEDER.voegel, { seed: 3, wild: 1 }), y = new Float32Array(x.length);
  for (let a = 0, T; a < x.length; a += 7001) { y.set(Summ.to16k(x, 16000, a, Math.min(x.length, a + 7001)), a); T = Summ.listen(y.subarray(0, a), T); }
  assert.deepEqual(y, x);
  const r48 = Float32Array.from({ length: 48000 }, (_, i) => Math.sin(i / 30)), ganz = Summ.to16k(r48, 48000), teil = Summ.to16k(r48, 48000, 5000, 9000);
  assert.deepEqual([...teil], [...ganz.subarray(5000, 9000)]);
  let T; for (let a = 7001; a < x.length + 7001; a += 7001) T = Summ.listen(x.subarray(0, a), T);
  assert.deepEqual(Summ.findNotes(Summ.trace(T)).notes, Summ.findNotes(Summ.track(x)).notes);
});
await test('Schnelles „la la la“: kein Ton geht verloren, lange Töne bleiben ganz', () => {
  for (const seed of [1, 2, 3]) {
    const lied = '67 .25 67 .25 67 .25 67 .25 69 .5 71 .5 72 2 67 .25 67 .25 67 .25 67 .25 69 .5 71 .5 72 2', { x, ref } = summ(lied, { bpm: 92, art: 'la', seed }), N = Summ.findNotes(Summ.track(x)).notes;
    assert.equal(N.length, ref.length);
    const R = Summ.fitRhythm(N, { song: 92 }); // im Lied: gleiche Werte wie gesummt, nicht doppelt so lang
    assert.ok(Math.abs(R.bpm - 92) < 6, String(R.bpm));
    assert.deepEqual(R.ev.slice(0, -1).map((e) => e.dur), ref.slice(0, -1).map((r, i) => (ref[i + 1].b - r.b) * 480));
  }
});
await test('Zwei Hände: Melodie rechts, Bass links, Begleitung bleibt unter der Melodie', () => {
  assert.equal(Satz.handOctave([48, 50, 52], false), 12); assert.equal(Satz.handOctave([64, 67], false), 0);
  assert.equal(Satz.handOctave([48, 50], true), 0); assert.equal(Satz.handOctave([64, 67], true), -12);
  const s = M.newSong('Hände', { insts: ['piano'], bars: 4 }), [r, l] = s.parts[0].staves.map((q) => q.id), mel = [60, 64, 67, 64, 65, 69, 67, 65, 64, 62, 60].map((m, i) => ({ t: i * 480, dur: 480, m: [m] }));
  Satz.writeLine(s, r, 0, mel); const vorher = JSON.stringify(s.measures.map((m) => m.ev[r]));
  Harm.leftHand(s, r, 0, 3);
  assert.equal(JSON.stringify(s.measures.map((m) => m.ev[r])), vorher);
  const links = Satz.readLine(s, l, 0, 3);
  assert.ok(links.length > 10 && links.every((x) => Math.max(...x.m) <= 60));
});
await test('Notensatz: Nur die geänderten Takte neu setzen ergibt dasselbe Blatt', () => {
  const blatt = (L) => L.systems.map((S) => systemSvg(S, 10).replace(/(ghost[^>]*data-id=")[^"]*/g, '$1')).join('|'), o = { width: 60, min: 11, top: 2.4, bottom: 0.5, barNumbers: false };
  const s = M.newSong('Zeilen', { insts: ['piano', 'flute'], bars: 24 }), sid = s.parts[1].staves[0].id;
  let L = layout(s, o), alt = s.measures.map((m) => JSON.stringify(m)), cur = { mi: 9, sid, idx: 0 };
  for (let i = 0; i < 40; i++) {
    if (i === 25) cur = { mi: 23, sid, idx: 0 }; // am Ende wachsen Takte an
    cur = Spiel.enter(s, Spiel.remember(s, cur), [[16, 0], [8, 0], [4, 1], [1, 0]][i % 4], [{ s: 30 + (i % 9), a: 0 }]).cur;
    M.tidy(s);
    const neu = s.measures.map((m) => JSON.stringify(m)), gleich = neu.length === alt.length;
    let a = neu.findIndex((m, k) => m !== alt[k]), b = neu.length - 1;
    if (gleich) while (b > a && neu[b] === alt[b]) b--;
    L = layout(s, L.o, { L, a, b }); alt = neu;
    assert.equal(blatt(L), blatt(layout(s, o)), `Schritt ${i}`);
  }
  assert.ok(s.measures.length > 24);
});
await test('Gesummtes bleibt in der gesungenen Lage, wenn das Instrument dort hinkommt', () => {
  assert.equal(Satz.singOctave([43, 47, 50], 'piano'), 0);
  assert.equal(Satz.singOctave([43, 47, 50], 'cello'), 0);
  assert.ok(Satz.singOctave([43, 47, 50], 'violin') >= 12);
  assert.ok(Satz.singOctave([43, 47, 50], 'violin') % 12 === 0);
});
await test('Summen: Was die App selbst spielt, wird aus der Aufnahme herausgerechnet', () => {
  const { x, ref } = summ(LIEDER.voegel, { bpm: 98, seed: 7, vorher: 2.6 }), own = new Float32Array(x.length), mic = Float32Array.from(x), echo = [[1500, 1], [1610, -0.4], [2050, 0.3], [2900, -0.15]];
  for (let b = 0; b * 9796 + 2000 < x.length; b++) for (let i = 0; i < 1300; i++) own[1600 + b * 9796 + i] = 0.4 * Math.sin((6.2832 * (b % 4 ? 1175 : 1760) * i) / 16000) * Math.exp(-i / 180);
  for (let i = 0; i < own.length; i++) for (const [d, v] of echo) if (i + d < mic.length) mic[i + d] += own[i] * v;
  const zahl = (y) => Summ.findNotes(Summ.track(y)).notes.filter((n) => n.s > 2.3).length;
  assert.ok(zahl(mic) > ref.length, `ohne Abziehen stört das Metronom: ${zahl(mic)}`);
  assert.equal(zahl(Summ.removeOwn(mic, own)), ref.length);
  assert.equal(zahl(Summ.removeOwn(x, own)), ref.length, 'mit Kopfhörern ändert sich nichts');
  assert.equal(Summ.removeOwn(x, new Float32Array(x.length)), x);
});
await test('Summen mit Takt: Verzögerung des Geräts wird ausgeglichen', () => {
  for (const spaet of [0, 0.09, 0.16]) {
    const { x, ref } = summ(LIEDER.freude, { bpm: 100, vorher: 0.3 + spaet, seed: 9, fest: true }), n = Summ.findNotes(Summ.track(x)).notes, R = Summ.fitRhythm(n, { tempo: 100, zero: Summ.findZero(n, 100, 0.3) });
    const gut = R.ev.filter((e, i) => e.t === ref[i].b * 480).length;
    assert.ok(gut >= ref.length - 3, `${spaet}: ${gut} von ${ref.length}`);
  }
});
await test('Mundschlagzeug: Bassdrum, Snare und Hi-Hat', () => {
  const folge = [36, 42, 38, 42, 36, 36, 38, 42, 36, 42, 38, 42], H = Summ.findHits(beatbox(folge, { seed: 4 }));
  assert.equal(H.length, folge.length);
  assert.ok(H.filter((h, i) => h.midi === folge[i]).length >= 11, H.map((h) => h.midi).join());
});
await test('Stille und Rauschen ergeben keine Noten, jede Abtastrate geht', () => {
  assert.equal(Summ.findNotes(Summ.track(new Float32Array(48000))).notes.length, 0);
  assert.equal(Summ.findNotes(Summ.track(Float32Array.from({ length: 48000 }, () => Math.random() * 0.01))).notes.length, 0);
  assert.equal(Summ.findHits(new Float32Array(16000)).length, 0);
  for (const rate of [44100, 48000, 96000]) { const x = Float32Array.from({ length: rate }, (_, i) => Math.sin((2 * Math.PI * 220 * i) / rate)), c = Summ.pitchAt(Summ.to16k(x, rate), 6000)[0]; assert.ok(Math.abs(c.m - 57) < 0.05, `${rate}: ${c.m}`); }
});
await test('Linien schreiben und wieder lesen ergibt dasselbe, auch mit Triolen', () => {
  const R = (a, b) => a + Math.floor(Math.random() * (b - a));
  for (let k = 0; k < 600; k++) {
    const ts = M.TIMES[R(0, M.TIMES.length)].split('/').map(Number), s = M.newSong('x', { insts: ['violin'], bars: 1, ts, ks: R(-5, 6) }), sid = s.parts[0].staves[0].id, cap = (1920 * ts[0]) / ts[1], line = [];
    for (let t = 0; t < cap * 4;) {
      if (!Satz.isCompound(ts) && (t % cap) % 480 === 0 && (t % cap) + 480 <= cap && Math.random() < 0.2) { for (let q = 0; q < 3; q++) line.push({ t: t + q * 160, dur: 160, m: [R(60, 80)] }); t += 480; continue; }
      const dur = [120, 240, 240, 480, 480, 720, 960, 360, 1440][R(0, 9)];
      if (Math.random() < 0.8) line.push({ t, dur, m: [R(60, 80)] });
      t += dur;
    }
    if (!line.length) continue;
    Satz.writeLine(s, sid, 0, line); M.tidy(s);
    for (const m of s.measures) if (m.ev[sid]) assert.ok(Math.abs(M.used(m.ev[sid]) - M.capacity(m)) < 0.01, `voller Takt ${ts}`);
    assert.deepEqual(Satz.readLine(s, sid).map((x) => [Math.round(x.t), Math.round(x.dur), ...x.m]), line.map((x) => [x.t, x.dur, ...x.m]), ts.join('/'));
  }
});
const melodie = (name, inst, ks, ts = [4, 4]) => { const s = M.newSong(name, { insts: [inst], bars: 1, ks, ts }), sid = s.parts[0].staves[0].id; Satz.writeLine(s, sid, 0, ereignisse(LIEDER[name])); return { s, sid, to: s.measures.length - 1 }; };
await test('Begleitung: Melodie bleibt, Takte sind voll, Schluss auf dem Grundton', () => {
  for (const [name, ks, ts] of [['voegel', 0], ['freude', 2], ['walzer', 1, [3, 4]]]) for (const st of Harm.STYLES) for (const seed of [0, 1, 2]) {
    const { s, sid, to } = melodie(name, st.id === 'klavier' ? 'piano' : 'oboe', ks, ts), davor = JSON.stringify(s.measures.map((m) => m.ev[sid])), H = Harm.harmonize(s, sid, 0, to, { seed, dense: seed === 2 });
    assert.equal(H.slots.at(-1).c.r, H.tonic, `${name} Schluss`);
    const ids = Harm.accompany(s, sid, 0, to, st.id, H);
    M.tidy(s);
    assert.ok(ids.length);
    assert.equal(JSON.stringify(s.measures.map((m) => m.ev[sid])), davor, `${name} ${st.id}: Melodie`);
    for (const m of s.measures) for (const l of Object.values(m.ev)) if (l.length) assert.ok(Math.abs(M.used(l) - M.capacity(m)) < 0.01, `${name} ${st.id}`);
    if (st.id === 'klavier') assert.equal(s.parts.length, 1, 'linke Hand desselben Klaviers');
    M.compile(M.validate(JSON.parse(JSON.stringify(s))));
  }
});
await test('Begleitung im Solo-Abschnitt ist nicht stumm', () => {
  const { s, sid, to } = melodie('voegel', 'flute', 0);
  M.insertMeasures(s, to + 1, 2);
  M.setEnsemble(s, 0, to, 'solo', [s.parts[0].id]);
  const ids = Harm.accompany(s, sid, 0, to, 'pop', Harm.harmonize(s, sid, 0, to));
  for (const id of ids) assert.ok(M.playersAt(s, 1).has(id));
});
await test('Stimmsatz: keine Kreuzungen, keine Quint- und Oktavparallelen', () => {
  for (const [name, ks, ts] of [['voegel', 0], ['freude', 2], ['walzer', 1, [3, 4]]]) for (const g of Object.keys(Harm.GROUPS)) for (const calm of [false, true]) {
    const { s, sid, to } = melodie(name, 'piano', ks, ts), H = Harm.harmonize(s, sid, 0, to, { dense: true });
    Harm.arrange(s, sid, 0, to, g, H, calm);
    M.tidy(s);
    const taken = new Set(), L = Harm.GROUPS[g].insts.map((i) => { const p = s.parts.find((q) => q.inst === i && !taken.has(q)); taken.add(p); return Satz.readLine(s, p.staves[0].id); });
    let was = null, par = 0;
    for (const t of [...new Set(L.flat().map((x) => x.t))].sort((a, b) => a - b)) {
      const v = L.map((l) => l.find((x) => x.t <= t && x.t + x.dur > t)?.m[0]);
      assert.ok(v.every((x) => x > 0), `${name} ${g}: Lücke`);
      for (let i = 0; i < 3; i++) assert.ok(v[i] >= v[i + 1], `${name} ${g}: Kreuzung`);
      if (was) for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { const d = (was[a] - was[b]) % 12, e = (v[a] - v[b]) % 12; if (d === e && (d === 0 || d === 7) && was[a] !== v[a] && was[b] !== v[b]) par++; }
      was = v;
    }
    assert.ok(par <= (calm ? 2 : 0), `${name} ${g} ${calm}: ${par} Parallelen`);
  }
});
await test('Das Mikrofon ist nur für die eigene Seite erlaubt', () => {
  assert.match(fs.readFileSync(path.join(APP, '../deploy/nginx.conf'), 'utf8'), /Permissions-Policy "camera=\(\), microphone=\(self\)/);
});

// ---------- Version 8: Noten fotografieren ----------
const Zeilen = await load('zeilen.js'), Lesen = await load('lesen.js');
await test('Notenlinien finden: gerade, schief, mit Schatten', () => {
  for (const [schief, schatten] of [[0, 0], [0.04, 0.5], [-0.06, 0.4]]) {
    const w = 1400, h = 1000, d = new Uint8Array(w * h), rows = [200, 500, 800];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = 235;
      if (x > 100 && x < 1300) for (const r of rows) for (let i = -2; i <= 2; i++) if (Math.abs(y - (r + i * 14 + (x - 700) * schief)) < 1) v = 40;
      d[y * w + x] = v * (1 - (schatten * x) / w);
    }
    const P = Zeilen.findPage({ w, h, d });
    assert.equal(P.staves.length, 3, `${schief} ${schatten}: ${P.staves.length} Zeilen`);
    P.staves.forEach((z, i) => { assert.ok(Math.abs(z.s(700) - 14) < 0.7); if (!P.a) assert.ok(Math.abs(z.y(700) - rows[i]) < 3); });
  }
  assert.equal(Zeilen.findPage({ w: 600, h: 600, d: new Uint8Array(360000).fill(220) }).staves.length, 0);
});
await test('Noten lesen: Tonart, Vorzeichen und Taktfüllung', () => {
  const xs = Float32Array.from({ length: 700 }, (_, i) => i), z = (k, x, r, o = {}) => ({ g: /^k/.test(k) && k !== 'kreuz' ? 0 : /^r/.test(k) ? 1 : ['kreuz', 'be', 'nat'].includes(k) ? 2 : k === 'G' ? 3 : k === 'strich' ? 4 : 5, k, x, r, p: 0.9, d: { [k]: 0.9 }, punkt: 0, hoch: 1, runter: 0, bogenan: 0, bogenaus: 0, ...o });
  // G-Dur, 3/4: g a h | c. (unsicher Viertel oder Achtel) d | fis bleibt bis zum Taktende erhöht
  const S = [z('G', 40, 22), z('kreuz', 70, 16), z('z3', 90, 18), z('z4', 90, 22), z('k4', 130, 22), z('k4', 170, 21), z('k4', 210, 20), z('strich', 240, 20), z('k4', 270, 19, { punkt: 0.9 }), z('k8', 320, 18, { d: { k8: 0.5, k4: 0.6 } }), z('k4', 360, 17), z('strich', 400, 20), z('kreuz', 420, 23), z('k4', 440, 23), z('k4', 480, 23), z('r4', 520, 20), z('strich', 560, 20)];
  const R = Lesen.toSong([[{ S, xs, x0: 0, x1: 600, y: 100, y0: 100, y1: 100, s: 12 }]]), ev = R.song.measures.map((m) => Object.values(m.ev)[0].map((e) => `${e.n.map((n) => n.s + (n.a > 0 ? '#' : '')).join('+') || 'r'}/${e.d}${e.dot ? '.' : ''}`).join(' '));
  assert.equal(R.song.measures[0].ks, 1);
  assert.deepEqual(R.song.measures[0].ts, [3, 4]);
  assert.deepEqual(ev, ['32/4 33/4 34/4', '35/4. 36/8 37/4', '31#/4 31#/4 r/4']);
  assert.deepEqual(R.bad, []);
});
await test('Klammern: Welche Zeilen klingen zusammen?', async () => {
  const { join } = await load('blatt.js'), w = 900, s = 12, sym = (g, k, x) => ({ g, k, x, r: 20, p: 0.95, d: { [k]: 1 } });
  // Zeilen bei y, links ein Strich (left) und durchgehende Taktstriche (thru) zwischen den Zeilen eines Systems
  const page = (ys, size, clefs, { left = false, thru = false } = {}) => {
    const I = new Float32Array(w * 1600), Z = (y) => ({ x0: 100, x1: 800, y: () => y, s: () => s }), bars = [300, 500, 800];
    ys.forEach((y, i) => { if ((i + 1) % size) for (let v = y; v < ys[i + 1]; v++) for (const x of [...(left ? [100] : []), ...(thru ? bars : [])]) I[v * w + x] = I[v * w + x + 1] = 1; });
    const xs = Float32Array.from({ length: 701 }, (_, i) => i + 100), rows = ys.map((y, i) => ({ Z: Z(y), y, y0: y, y1: y, x0: 100, x1: 800, s, xs, page: Lesen.place({ xs, x1: 800 }), S: [...(clefs[i] ? [sym(3, clefs[i], 30)] : []), ...bars.map((x) => sym(4, 'strich', x - 100))] }));
    return join({ I, im: { w, h: 1600 }, level: 1 }, rows).systems.map((q) => q.length).join();
  };
  const P = [100, 220, 460, 580, 820, 940], eng = [100, 280, 460, 640, 820, 1000];
  assert.equal(page(P, 2, 'GFGFGF', { left: true }), '2,2,2'); // Strich ganz vorn
  assert.equal(page(P, 2, 'GGGGGG', { thru: true }), '2,2,2'); // durchgehende Taktstriche
  assert.equal(page(P, 2, 'GFGFGF'), '2,2,2'); // Rand abgeschnitten: Schlüssel und Abstände
  assert.equal(page(eng, 1, 'GGGGGG'), '1,1,1,1,1,1'); // sechs einzelne Zeilen
  assert.equal(page(eng, 1, 'GFGFGF'), '1,1,1,1,1,1'); // gleiche Abstände: nichts spricht für Paare
  assert.equal(page([100, 220, 340, 600, 720, 840], 3, 'GGFGGF', { left: true }), '3,3');
});
await test('Zerrissene Notenzeile wird wieder eine', () => {
  const z = (x0, x1, y) => ({ x0, x1, y: (x) => y + (x - 100) * -0.02, s: () => 10, good: 1 });
  const l = Zeilen.mend([z(500, 900, 200), z(100, 440, 200), z(100, 900, 420), z(100, 400, 640), z(520, 900, 700)]);
  assert.deepEqual(l.map((q) => [q.x0, q.x1]), [[100, 900], [100, 900], [100, 400], [520, 900]]); // das letzte Paar liegt nicht in einer Linie
  assert.ok(Math.abs(l[0].y(470) - 192.6) < 0.5);
});
await test('Abfotografiert: Takt über das Zeilenende, Wiederholung mit 1. und 2. Mal', () => {
  const xs = Float32Array.from({ length: 700 }, (_, i) => i), z = (k, x, r = 20) => ({ g: /^k/.test(k) ? 0 : ['strich', 'zu', 'auf', 'beide'].includes(k) ? 4 : /^z/.test(k) ? 5 : 3, k, x, r, p: 0.9, d: { [k]: 0.9 }, punkt: 0, hoch: 1, runter: 0, bogenan: 0, bogenaus: 0 });
  const row = (y, S, over = []) => ({ S: [z('G', 40, 22), ...S], xs, x0: 0, x1: 600, y, y0: y, y1: y, s: 12, over }), four = (x) => [0, 1, 2, 3].map((i) => z('k4', x + i * 40));
  const R = Lesen.toSong([[row(100, [z('z4', 80, 18), z('z4', 80, 22), ...four(120), z('strich', 280), ...four(320).slice(0, 3)])], [row(400, [z('k4', 120), z('strich', 170), ...four(200), z('zu', 370), ...four(400), z('strich', 570)], [[175, 365], [375, 560]])]]);
  assert.deepEqual(R.song.measures.map((m) => Object.values(m.ev)[0].map((e) => e.d).join()), ['4,4,4,4', '4,4,4,4', '4,4,4,4', '4,4,4,4']);
  assert.deepEqual(R.song.measures.map((m) => [m.re || 0, m.vt || 0].join()), ['0,0', '0,0', '2,1', '0,2']);
});
await test('Abfotografiert: schweigende Zeilen fehlen im System', () => {
  const xs = Float32Array.from({ length: 700 }, (_, i) => i), z = (k, x, r) => ({ g: /^k/.test(k) ? 0 : k === 'strich' ? 4 : /^z/.test(k) ? 5 : 3, k, x, r, p: 0.9, d: { [k]: 0.9 }, punkt: 0, hoch: 1, runter: 0, bogenan: 0, bogenaus: 0 });
  const row = (clef, y, r) => ({ S: [z(clef, 40, clef === 'F' ? 18 : 22), z('k1', 200, r), z('strich', 560, 20)], xs, x0: 0, x1: 600, y, y0: y, y1: y, s: 12 });
  const R = Lesen.toSong([[row('G', 100, 20), row('G', 220, 22), row('F', 340, 20)], [row('G', 500, 21), row('F', 620, 19)], [row('G', 800, 20), row('G', 920, 22), row('F', 1040, 20)]]);
  assert.equal(R.left, 0); assert.equal(R.staves, 3); assert.equal(R.song.measures.length, 3);
  assert.deepEqual(R.song.parts.map((p) => p.staves.map((q) => q.clef).join()), ['treble', 'treble,bass']); // Melodie und Klavier
  const st = R.song.parts.flatMap((p) => p.staves), on = (m, i) => (R.song.measures[m].ev[st[i].id] || []).some((e) => e.n.length);
  assert.deepEqual([0, 1, 2].map((i) => on(1, i)), [false, true, true]);
});

if (failed) process.exit(1);
console.log(`✓ Notenatelier: ${n} Prüfungen`);
