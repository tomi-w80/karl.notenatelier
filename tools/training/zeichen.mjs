// Schritt 2 für die Dynamikzeichen: Trainingsbilder für pp p mp mf f ff und „anderes“ erzeugen.
// Buchstaben kommen aus daten/buchstaben.json (schrift.py), „anderes“ aus daten/homus.json (daten.mjs).
// Jede 6. Schrift und jeder 7. Schreiber sind nur zum Testen da.
import fs from 'node:fs';
import { raster, bbox, SIGNS } from '../../app/js/ink.js';
const D = new URL('./daten/', import.meta.url).pathname, L = JSON.parse(fs.readFileSync(D + 'buchstaben.json')), H = JSON.parse(fs.readFileSync(D + 'homus.json'));
let seed = 11; const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, U = (a, b) => a + (b - a) * R(), pk = (a) => a[Math.floor(R() * a.length)];
const move = (st, dx, dy, k = 1) => st.map((s) => s.map(([x, y]) => [x * k + dx, y * k + dy]));
function aug(st, m = 1) {
  const a = U(-.16, .16) * m, sh = U(-.25, .35) * m, sx = U(.75, 1.35), b = bbox(st), q = Math.max(b.w, b.h), j = q * U(0, .012), c = Math.cos(a), s = Math.sin(a);
  const f1 = U(1, 3), f2 = U(1, 3), p1 = U(0, 6), p2 = U(0, 6), w = q * U(0, .05) * m; // weiche Verformung
  return st.map((k) => { const ox = U(-1, 1) * j * 2, oy = U(-1, 1) * j * 2; return k.map(([x, y]) => { x -= b.cx; y -= b.cy; const X = x + w * Math.sin(f1 * 6.28 * y / q + p1), Y = y + w * Math.sin(f2 * 6.28 * x / q + p2); x = X * sx - sh * Y; y = Y; return [x * c - y * s + ox + U(-j, j), x * s + y * c + oy + U(-j, j)]; }); });
}
// Zwei Buchstaben einzeln geschrieben, mit eigenem Abstand und eigener Größe
function duo(e, t) { const [a, b] = [aug(e[t[0]], .5), aug(e[t[1]], .5)], A = bbox(a), B = bbox(b), h = Math.max(A.h, 1), k = U(.85, 1.15), low = t[0] === 'm' ? A.y1 : A.y0; const dy = t[1] === t[0] ? A.y0 - B.y0 * k + U(-.12, .12) * h : (t[1] === 'p' ? A.y0 - B.y0 * k : low - (B.y0 + B.h * .72) * k) + U(-.15, .15) * h; return [...a, ...move(b, A.x1 - B.x0 * k + U(-.12, .3) * Math.max(A.w, B.w), dy, k)]; }
const S1 = (e, t) => (t.length === 2 && R() < .6 ? duo(e, t) : e[t]);
const line = (a, b, n = 12) => { const c = U(-.05, .05), L = Math.hypot(b[0] - a[0], b[1] - a[1]); return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, z = Math.sin(t * 3.14) * c * L; return [a[0] + (b[0] - a[0]) * t + z, a[1] + (b[1] - a[1]) * t + z]; }); };
function shape() { // Gabeln, Akzente, Bögen, Fermaten, Wiederholungszeichen, Gekritzel
  const r = R(), w = U(1, 8), h = U(.4, 1.2);
  if (r < .25) { const o = R() < .5; return o ? [line([0, 0], [w, -h]), line([0, 0], [w, h])] : [line([0, -h], [w, 0]), line([0, h], [w, 0])]; }
  const arc = (W, q) => Array.from({ length: 16 }, (_, i) => [W * i / 15, -Math.sin(3.14 * i / 15) * q]);
  if (r < .45) return [arc(U(2, 9), U(-1.5, 1.5))];
  if (r < .65) return [arc(2.4, U(.9, 1.6)), [[1.2, -.2], [1.25, -.15]]];
  if (r < .85) { const x = U(.4, .8), s = R() < .5 ? 1 : -1; return [line([0, 0], [0, 4]), ...(R() < .7 ? [line([x * s, 0], [x * s, 4])] : []), [[-x * s, 1.5], [-x * s + .05, 1.55]], [[-x * s, 2.5], [-x * s + .05, 2.55]]]; }
  let x = 0, y = 0; return [Array.from({ length: 14 }, () => [x += U(-1, 1), y += U(-1, 1)])];
}
function emit(name, t) {
  const X = [], Y = [], add = (st, k) => { const r = raster(st), u = Buffer.alloc(r.length); for (let i = 0; i < r.length; i++) u[i] = Math.round(r[i] * 255); X.push(u); Y.push(k); };
  const fonts = L.filter((_, i) => (i % 6 === 0) === t), notes = H.filter((s) => (s.w % 7 === 0) === t), n = t ? 5 : 60, O = SIGNS.length - 1;
  for (const e of fonts) SIGNS.slice(0, -1).forEach((k, c) => { for (let i = 0; i < n; i++) add(aug(S1(e, k)), c); });
  for (const s of notes) if (t || R() < .9) add(t ? s.st : aug(s.st), O);
  const norm = (st) => { const b = bbox(st), k = 3 / Math.max(b.h, b.w, 1e-6); return move(st, -b.x0 * k, -b.cy * k, k); };
  for (let i = 0; i < (t ? 300 : 7000); i++) add(shape(), O);
  for (let i = 0; i < (t ? 200 : 5000); i++) { const a = norm(pk(notes).st); add([...a, ...move(norm(pk(notes).st), bbox(a).x1 + U(.1, 1), U(-1, 1))], O); }
  for (let i = 0; i < (t ? 100 : 5000); i++) { const e = pk(fonts), a = pk(['a', 't', 's', 'g', 'o', 'e']); add(aug(R() < .5 ? e[a] : duo(e, a + pk(['a', 't', 's', 'o']))), O); }
  fs.writeFileSync(D + name + '.x', Buffer.concat(X)); fs.writeFileSync(D + name + '.y', Buffer.from(Y)); console.log(name, Y.length);
}
if (process.argv[2] !== 'nur-import') { emit('ztrain', false); emit('ztest', true); }
