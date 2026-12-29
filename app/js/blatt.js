// Der ganze Weg vom Foto zum Lied: Zeilen finden, Zeichen lesen, Takte bauen. Reine Rechnung ohne Browser.
import { HIGH, LINE, MID, findPage, quarter, strip } from './zeilen.js';
import { run } from './blattnetz.js';
import { place, symbols } from './lesen.js';

const read = (net, im, Z) => { const T = strip(im, Z), S = dots(T, symbols(run(net, T.a, HIGH, T.w), net.classes, net.attrs)), m = (Z.x0 + Z.x1) / 2; return { S, page: place({ xs: T.xs, x1: Z.x1 }), xs: Float32Array.from(T.xs), over: lids(T), x0: Z.x0, x1: Z.x1, y: Z.y(m), y0: Z.y(Z.x0), y1: Z.y(Z.x1), s: Z.s(m), Z }; };
// Wiederholungspunkte: zwei Punkte in den mittleren Zwischenräumen, links oder rechts neben dem Doppelstrich
function dots({ a, w }, S) {
  const at = (x, y) => { let m = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) m += a[(y + v) * w + Math.min(w - 1, Math.max(0, x + u))]; return m / 9; };
  for (const q of S) {
    if (q.g !== 4 || q.p < 0.3 || q.k === 'auf' || q.k === 'zu' || q.d.doppel < 0.3) continue;
    const side = (k) => {
      let best = 0;
      for (let u = 5; u <= 24; u++) for (let v = -2; v <= 2; v++) {
        const x = Math.round(q.x) + k * u, on = Math.min(at(x, MID - 6 + v), at(x, MID + 6 + v)), off = Math.max(at(x, MID - 18 + v), at(x, MID + 18 + v)), by = Math.max(at(x + k * 6, MID - 6 + v), at(x + k * 6, MID + 6 + v), Math.min(at(x - k * 6, MID - 6 + v), at(x - k * 6, MID - 18 + v)));
        best = Math.max(best, on - Math.max(off, by));
      }
      return best;
    };
    const l = side(-1) > 0.2, r = side(1) > 0.2;
    if (l || r) q.k = l && r ? 'beide' : l ? 'zu' : 'auf';
  }
  return S;
}
// Lange waagerechte Linien über der Zeile: die Klammern für das 1. und 2. Mal
function lids({ a, w }) {
  const l = [], top = MID - 24 - 14, on = (x, y) => a[y * w + x] > 0.3 && a[y * w + x] > Math.max(a[Math.max(0, y - 4) * w + x], a[(y + 4) * w + x]) + 0.15, used = new Uint8Array(w * HIGH);
  for (let x = 0; x < w; x += 6) for (let y = 4; y < top; y++) {
    if (used[y * w + x] || !on(x, y)) continue;
    let v = y, u = x, miss = 0, n = 0, last = x;
    for (; u < w && miss < 6; u++) {
      const t = [v, v - 1, v + 1].find((z) => z > 3 && z < top && on(u, z));
      if (t === undefined) miss++; else { v = t; miss = 0; n++; last = u; used[v * w + u] = 1; if (v) used[(v - 1) * w + u] = 1; used[(v + 1) * w + u] = 1; }
    }
    if (last - x > LINE * 5 && n > (last - x) * 0.85) l.push([x, last]);
  }
  return l;
}
const worth = (S) => S.reduce((n, s) => n + (s.g === 3 && s.p > 0.5 ? 3 : s.g === 0 && s.p > 0.5 ? 0.3 : s.g === 4 && s.p > 0.5 ? 0.3 : 0), 0);

// ---------- Welche Zeilen klingen zusammen? ----------
// Dunkelster Weg von einer Zeile zur nächsten: ein Strich darf schief oder gebogen sein. from/to: wo er oben und unten ungefähr steht.
// → 0…1, wie viel davon wirklich ein dünner Strich ist (kein Blattrand, kein Schatten)
function thread(P, a, b, from, to, room) {
  const { I, im } = P, w = im.w, s = (a.s(from) + b.s(to)) / 2, y0 = Math.round(a.y(from) + a.s(from) * 1.7), y1 = Math.round(b.y(to) - b.s(to) * 1.7), H = y1 - y0;
  if (H < s * 0.8) return -1; // Zeilen stoßen fast aneinander: nichts zu sehen
  const R = Math.max(2, Math.round(room * s)), W = 2 * R + 1, lean = (to - from) / H, thr = Math.max(0.16, P.level * 0.6), near = Math.max(2, Math.round(s * 0.75)), X = (y, k) => Math.round(from + lean * y) - R + k;
  const on = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const row = (y + y0) * w;
    if (y + y0 < 0 || y + y0 >= im.h) continue;
    for (let k = 0; k < W; k++) {
      const x = X(y, k);
      if (x < 1 || x >= w - 1) continue;
      const v = Math.max(I[row + x - 1], I[row + x], I[row + x + 1]);
      if (v < thr) continue;
      // Dünn: links und rechts davon ist bald wieder Papier. Am Bildrand zählt die Seite, die zu sehen ist.
      let l = x - near < 0 ? null : 9, r = x + near >= w ? null : 9;
      if (l) for (let u = Math.max(0, x - near - 2); u < x - 1; u++) l = Math.min(l, I[row + u]);
      if (r) for (let u = x + 2; u <= Math.min(w - 1, x + near + 2); u++) r = Math.min(r, I[row + u]);
      on[y * W + k] = (l === null || l < v * 0.6) && (r === null || r < v * 0.6) && (l !== null || r !== null) ? 2 : 1;
    }
  }
  let A = new Float32Array(W), B = new Float32Array(W);
  for (let y = 0; y < H; y++) {
    for (let k = 0; k < W; k++) {
      let m = A[k];
      if (k && A[k - 1] - 0.35 > m) m = A[k - 1] - 0.35;
      if (k < W - 1 && A[k + 1] - 0.35 > m) m = A[k + 1] - 0.35;
      B[k] = m + (on[y * W + k] === 2 ? 1 : on[y * W + k] ? 0.45 : -0.5);
    }
    [A, B] = [B, A];
  }
  return Math.max(0, Math.max(...A) / H);
}
// Was spricht dafür, dass a und b zusammengehören? ends: der Strich ganz vorn. bars: Taktstriche, die durchgehen. same: Taktstriche, die genau untereinander stehen
export function clues(P, a, b) {
  const A = a.Z, B = b.Z, s = (a.s + b.s) / 2, gap = b.y - a.y, o = { ends: 0, bars: 0, of: 0, same: 0, gap: gap / s };
  if (gap > s * 48 || gap < s * 4) return o; // viele Strophen Liedtext brauchen Platz
  // Zwischen schiefen Zeilen steht auch der Strich schief: senkrecht zur Zeile
  const slope = ((a.y1 - a.y0) / (a.x1 - a.x0 || 1) + (b.y1 - b.y0) / (b.x1 - b.x0 || 1)) / 2, down = (x) => x - slope * (B.y(x) - A.y(x));
  const l = Math.min(a.x0, b.x0), r = Math.max(a.x0, b.x0);
  for (const [x, u] of [[a.x0, b.x0], [l, down(l)], [r, down(r)]]) o.ends = Math.max(o.ends, thread(P, A, B, x, u, 2.2));
  const bar = (q) => q.S.filter((z) => z.g === 4 && z.p > 0.45).map((z) => q.page(z.x)).filter((x) => x > q.x0 + 3 * s), X = bar(a), Y = bar(b);
  // Beide Zeilen haben eigene Breiten: Verschiebung aus der Lage der Ränder
  for (const x of X) {
    const e = a.x1 - a.x0 > 0 ? b.x0 + ((x - a.x0) * (b.x1 - b.x0)) / (a.x1 - a.x0) : x, y = Y.filter((v) => Math.abs(v - down(x)) < s * 2.6 || Math.abs(v - e) < s * 1.2).sort((p, q) => Math.abs(p - e) - Math.abs(q - e))[0];
    if (y === undefined) continue;
    o.same++;
    const t = thread(P, A, B, x, y, 0.8);
    if (t >= 0) { o.of++; if (t > 0.86) o.bars++; }
  }
  o.n = Math.max(X.length, Y.length); o.less = Math.min(X.length, Y.length);
  return o;
}
const clefOf = (q) => q.S.filter((z) => z.g === 3 && z.x < 9 * LINE).sort((x, y) => y.p - x.p)[0]?.k;
// Durchgehende Taktstriche oder ein Strich ganz vorn: dann gehören sie sicher zusammen
const firm = (c) => (c.bars >= 2 && c.bars >= c.of * 0.5) || (c.bars === 1 && c.of <= 2) || c.ends > 0.94;
export function join(P, rows) {
  // Balken und Hilfslinien zwischen zwei Zeilen sehen manchmal selbst wie ein Stück Notenzeile aus: kurz, eingerückt, ohne Schlüssel
  const wide = Math.max(...rows.map((q) => q.x1 - q.x0)), left = Math.min(...rows.map((q) => q.x0));
  rows = rows.filter((q, i) => {
    if (q.x1 - q.x0 > wide * 0.7 || q.x0 < left + q.s * 5 || clefOf(q)) return true;
    const a = rows[i - 1], b = rows[i + 1], far = Math.min(a ? q.y - a.y : 1e9, b ? b.y - q.y : 1e9) / q.s;
    return !(a && b && firm(clues(P, a, b))) && !(far < 7.5 && !q.S.some((z) => z.g === 4 && z.p > 0.5));
  });
  const C = rows.slice(1).map((b, i) => clues(P, rows[i], b)), n = rows.length;
  let on = C.map((c) => (firm(c) ? 1 : 0));
  // Ist der Rand abgeschnitten, verrät es die Reihenfolge: Schlüssel, die sich regelmäßig wiederholen (Violine, Bass, Violine, Bass …)
  const K = rows.map(clefOf);
  for (let k = 2; k <= Math.min(6, n / 2); k++) {
    if (n % k || K.some((c, i) => !c || c !== K[i % k]) || new Set(K).size < 2) continue;
    const seam = (i) => (i + 1) % k === 0;
    if (on.some((v, i) => v && seam(i))) continue;
    const inn = C.filter((_, i) => !seam(i)).map((c) => c.gap), out = C.filter((_, i) => seam(i)).map((c) => c.gap), mean = (l) => l.reduce((a, b) => a + b, 0) / l.length, full = Array.from({ length: n / k }, (_, g) => on.slice(g * k, g * k + k - 1).every(Boolean)).some(Boolean);
    if (full || (mean(inn) * 1.12 < mean(out) && Math.max(...inn) < Math.min(...out) * 1.05)) { on = C.map((_, i) => (seam(i) ? 0 : 1)); break; }
  }
  // Ein vollständiges System verrät, wie die halben zusammengehören
  const cut = () => { const l = []; rows.forEach((_, i) => { if (i && on[i - 1]) l[l.length - 1].push(i); else l.push([i]); }); return l; }, all = cut(), size = {};
  for (const g of all) if (g.length > 1 && g.every((i) => K[i])) { const t = g.map((i) => K[i]).join(''); size[t] = (size[t] || 0) + 1; }
  const T = Object.entries(size).filter(([t]) => new Set(t).size > 1).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0];
  if (T) for (let a = 0; a < all.length; a++) {
    if (all[a].length >= T.length) continue;
    let b = a, l = [...all[a]];
    while (l.length < T.length && all[b + 1]) l = l.concat(all[++b]);
    if (l.length !== T.length || l.some((i, k) => K[i] && K[i] !== T[k])) continue;
    const far = Math.max(...l.slice(1).map((i) => C[i - 1].gap)), next = Math.min(C[l[0] - 1]?.gap ?? 99, C[l[l.length - 1]]?.gap ?? 99);
    if (far > next * 1.03) continue;
    l.slice(1).forEach((i) => { on[i - 1] = 1; });
    a = b;
  }
  return { systems: cut().map((g) => g.map((i) => rows[i])), C, sure: on };
}

// Ein Foto lesen, Zeile für Zeile
export function readRows(im, net, tell = () => {}) {
  const small = Math.max(im.w, im.h) < 500;
  let P = findPage(im);
  if (!P.staves.length) return { P, rows: [], why: small ? 'klein' : 'nichts' };
  tell({ found: P.staves.length });
  // Steht das Blatt auf dem Kopf? Dann fehlt vorn der Schlüssel, und andersherum steht er da
  const clef = (Q) => [...Q.staves].sort((a, b) => b.x1 - b.x0 - a.x1 + a.x0).slice(0, 2).reduce((n, Z) => n + read(net, Q.im, Z).S.reduce((m, s) => (s.g === 3 && s.x < 8 * LINE ? Math.max(m, s.p) : m), 0), 0) / Math.min(2, Q.staves.length), up = clef(P);
  if (up < 0.5) { const Q = findPage(quarter(quarter(P.im, 1), 1)); if (Q.staves.length && clef(Q) > up + 0.15) P = Q; }
  const rows = [];
  P.staves.forEach((Z, i) => { rows.push(read(net, P.im, Z)); tell({ done: i + 1, of: P.staves.length }); });
  const good = rows.filter((r) => r.S.some((s) => s.g < 2 && s.p > 0.4) && worth(r.S) > 0.6);
  // Zwischen zwei Zeilen: Was beide gesehen haben, gehört der näheren
  const at = (r, q) => { const x = r.page(q.x), m = (x - r.x0) / (r.x1 - r.x0 || 1); return [x, r.y0 + (r.y1 - r.y0) * m + ((q.r - 20) / 2) * r.s]; };
  good.forEach((b, i) => {
    const a = good[i - 1];
    if (!a || b.y - a.y > (a.s + b.s) * 14) return;
    for (const q of b.S) if (q.g < 3 && q.r < 17) { const [x, y] = at(b, q), o = a.S.find((z) => z.g === q.g && z.r > 21 && !z.off && (([u, v]) => Math.abs(u - x) < a.s * 0.6 && Math.abs(v - y) < a.s * 0.75)(at(a, z))); if (o) (20 - q.r > o.r - 20 ? q : o).off = true; }
  });
  for (const r of good) r.S = r.S.filter((q) => !q.off);
  return { P, rows: good, why: good.length ? undefined : small || P.s < 5 ? 'klein' : 'nichts' };
}
export function readPage(im, net, tell) {
  const { P, rows, why } = readRows(im, net, tell);
  if (why) return { P, systems: [], why };
  const { systems } = join(P, rows);
  for (const q of rows) { delete q.Z; delete q.page; } // damit alles aus dem Hintergrund zurückgeschickt werden kann
  return { P, systems };
}
