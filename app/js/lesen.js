// Aus den gefundenen Zeichen (blattnetz.js) wird Musik: Schlüssel, Tonart, Taktart, Stimmen, Notenwerte. Reine Rechnung.
import { LINE } from './zeilen.js';
import { DUR, decompose, keyAlter, newEvent, newMeasure, newPart, newSong, tidy } from './model.js';

const sig = (v) => 1 / (1 + Math.exp(-v)), HEAD = { k1: 1, k2: 2, k4: 4, k8: 8, k16: 16, k32: 32 }, REST = { r1: 1, r2: 2, r4: 4, r8: 8, r16: 16, r32: 32 }, VALUES = [1, 2, 4, 8, 16, 32];
const ACC = { kreuz: 1, be: -1, nat: 0 }, BAR = ['strich', 'doppel', 'auf', 'zu'], sides = (k) => (k === 'beide' ? ['zu', 'auf'] : [k]);
const CLEF = { G: { bottom: 30, clef: 'treble', row: 22 }, F: { bottom: 18, clef: 'bass', row: 18 }, G8: { bottom: 30, clef: 'treble8', row: 22 }, C: { bottom: 24, clef: 'alto', row: 20 } };

// Ausgabe des Netzes → Zeichen [{ k, x, r, p, … }]. x in Punkten des Streifens, r: halbe Abstände von oben, 20 = mittlere Linie
export function symbols({ p, h, w }, classes, attrs) {
  const n = classes.length, N = h * w, groups = [classes.filter((k) => HEAD[k] || k === 'vor'), classes.filter((k) => REST[k]), Object.keys(ACC), Object.keys(CLEF), BAR, classes.filter((k) => /^z/.test(k)), ['tri']], out = [];
  groups.forEach((g, gi) => {
    const id = g.map((k) => classes.indexOf(k)), best = new Float32Array(N), P = id.map((i) => { const a = new Float32Array(N); for (let j = 0; j < N; j++) { a[j] = sig(p[i * N + j]); if (a[j] > best[j]) best[j] = a[j]; } return a; });
    const dy = gi === 0 ? 1 : 2, dx = gi === 0 ? 1 : gi === 4 ? 2 : 3, min = gi === 0 ? 0.3 : gi === 3 ? 0.2 : gi === 6 ? 0.35 : 0.33, list = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (best[y * w + x] > min) list.push([best[y * w + x], x, y]);
    list.sort((a, b) => b[0] - a[0]);
    const kept = [];
    for (const [v, x, y] of list) {
      if (gi === 4 && Math.abs(y - 20) > 2) continue;
      const near = kept.find((q) => Math.abs(q[1] - x) <= dx && Math.abs(q[2] - y) <= dy);
      if (near && !(gi === 4 && bars(near, x, y))) continue;
      kept.push([v, x, y]);
      const j = y * w + x, dist = P.map((a) => { let m = a[j]; if (x) m = Math.max(m, a[j - 1] * 0.8); if (x < w - 1) m = Math.max(m, a[j + 1] * 0.8); return m; });
      let b = 0;
      dist.forEach((q, i) => { if (P[i][j] > P[b][j]) b = i; });
      const s = { g: gi, k: g[b], x: (x + clamp(p[(n + attrs.length) * N + j])) * 6, r: y, y: (y + clamp(p[(n + attrs.length + 1) * N + j])) * 6, p: v, d: Object.fromEntries(g.map((k, i) => [k, dist[i]])) };
      attrs.forEach((a, i) => { s[a] = sig(p[(n + i) * N + j]); });
      out.push(s);
    }
    function bars(q, x, y) { const j = y * w + x, i = P.map((a) => a[j]), a = P.map((a_) => a_[q[2] * w + q[1]]); return i[2] > 0.5 && a[3] > 0.5 && i.indexOf(Math.max(...i)) !== a.indexOf(Math.max(...a)) && x !== q[1]; }
  });
  return out.sort((a, b) => a.x - b.x);
}
const clamp = (v) => Math.min(1.3, Math.max(-0.3, v));

// Tonart: Wie gut passen die Vorzeichen am Zeilenanfang zu jeder Tonart? Einzelne dürfen übersehen worden sein.
const SHARPS = [38, 35, 39, 36, 33, 37, 34], FLATS = [34, 37, 33, 36, 32, 35, 31]; // im Violinschlüssel
function inOrder(list, bottom, ks) { // Zeichen, die in der richtigen Reihenfolge zu dieser Tonart gehören
  const k = ks > 0 ? 'kreuz' : 'be', T = ks > 0 ? SHARPS : FLATS, on = [];
  let n = 0;
  for (const a of list) { if (a.k !== k) continue; for (let i = n; i < Math.abs(ks); i++) if ((T[i] - (bottom + 24 - a.r)) % 7 === 0) { on.push(a); n = i + 1; break; } }
  return on;
}
function keyCost(list, bottom) { // Kosten für -7 bis 7
  return Array.from({ length: 15 }, (_, i) => { const ks = i - 7, on = ks ? inOrder(list, bottom, ks) : []; return (Math.abs(ks) - on.length) * 0.8 + list.filter((a) => !on.includes(a) && a.k !== 'nat').reduce((q, a) => q + a.p * (a.on ? 0.45 : 1), 0); });
}
const bestKey = (c) => c.reduce((b, v, i) => (v < c[b] - 1e-6 || (Math.abs(v - c[b]) < 1e-6 && Math.abs(i - 7) < Math.abs(b - 7)) ? i : b), 7) - 7;

// Taktart: Zeichen an einer Stelle → Kosten je Taktart
const TIMES = [[4, 4, 0], [3, 4, 0.4], [2, 4, 0.6], [6, 8, 1], [2, 2, 2.5], [3, 8, 2.5], [9, 8, 3], [12, 8, 3], [3, 2, 3.5], [5, 4, 4], [6, 4, 4.5], [7, 8, 5], [5, 8, 5.5], [4, 2, 6], [4, 8, 6]];
function timeCost(l, [v, u]) {
  const has = (rows, k) => { let b = 0; for (const z of l) if (rows(z.r)) { const t = Object.values(z.d).reduce((a, q) => a + q, 0); b = Math.max(b, (z.d[k] || 0) / t); } return -Math.log(Math.max(0.03, b)); };
  const up = (r) => Math.abs(r - 18) <= 1, low = (r) => Math.abs(r - 22) <= 1, mid = (r) => Math.abs(r - 20) <= 2;
  const num = (v > 9 ? Math.max(has(up, 'z1'), has(up, `z${v - 10}`)) : has(up, `z${v}`)) + has(low, `z${u}`), c = v === 4 && u === 4 ? has(mid, 'zc') : v === 2 && u === 2 ? has(mid, 'zC') : 9;
  return Math.min(num, c * 2);
}

// Eine Notenzeile in Zeichen zerlegen: Kopf (Schlüssel, Tonart, Taktart), Taktstriche, Noten mit Vorzeichen
let ids = 0;
export function readStaff(S, clef0 = 'G') {
  const L = LINE, clefs = S.filter((s) => s.g === 3 && s.p > (s.x < 8 * LINE ? 0.2 : 0.5) && Math.abs(s.r - CLEF[s.k].row) <= 5), first = S.find((s) => s.x > 0 && (HEAD[s.k] || REST[s.k]) && s.p > 0.5)?.x ?? Infinity;
  let head = clefs.filter((c) => c.x < Math.min(first, 9 * L)).sort((a, b) => b.p - a.p)[0];
  const at = head ? head.x : -Infinity, cl = head?.k || clef0, clefAt = (x) => { let c = cl; for (const q of clefs) if (q !== head && q.x > at + 3 * L && q.x <= x) c = q.k; return c; };
  const bottomAt = (x) => { const c = clefAt(x); let b = CLEF[c].bottom; if (c === 'C') { const q = clefs.filter((z) => z.k === 'C' && z.x <= x + 1).pop() || head; if (q) b = 24 + (q.r - 20); } return b; };
  const heads = S.filter((s) => s.g === 0 && s.x > at + 1.2 * L), rests = S.filter((s) => s.g === 1 && s.x > at + 1.2 * L && Math.abs(s.r - 20) <= 14), accs = S.filter((s) => s.g === 2 && s.x > at + L);
  // Vorzeichen gehören zur Note rechts daneben auf gleicher Höhe
  const free = [];
  for (const a of accs) {
    const n = heads.filter((q) => Math.abs(q.r - a.r) <= (a.k === 'be' ? 1 : 1) && q.x - a.x > 0.45 * L && q.x - a.x < 4.6 * L).sort((p, q) => Math.abs(p.r - a.r) * 20 + p.x - (Math.abs(q.r - a.r) * 20 + q.x))[0];
    const between = n && heads.concat(rests).some((q) => q.x > a.x + 0.2 * L && q.x < n.x - 1.6 * L);
    if (n && !between && (n.acc === undefined || a.p > n.accP)) { a.on = n.id ||= ++ids; n.acc = ACC[a.k]; n.accP = a.p; } else free.push(a);
  }
  const digits = S.filter((s) => s.g === 5 && Math.abs(s.r - 20) <= 3 && s.x > at + 1.5 * L), nums = digits.filter((s) => s.p > 0.45), times = [];
  for (const z of nums) {
    if (z.k === 'zc' || z.k === 'zC') { if (Math.abs(z.r - 20) <= 2) times.push({ x: z.x, ts: z.k === 'zc' ? [4, 4] : [2, 2], p: z.p }); continue; }
    if (Math.abs(z.r - 22) > 1) continue;
    const up = nums.filter((q) => Math.abs(q.r - 18) <= 1 && /^z\d$/.test(q.k) && Math.abs(q.x - z.x) < 1.7 * L).sort((a, b) => a.x - b.x), v = +up.map((q) => q.k[1]).join(''), u = +z.k[1];
    if (up.length && [2, 4, 8].includes(u) && v >= 2 && v <= 12 && v !== 11 && !(u === 8 && v === 2)) times.push({ x: z.x, ts: [v, u], p: Math.min(z.p, ...up.map((q) => q.p)) });
  }
  const digit = nums.filter((z) => z.p > 0.5), barsL = S.filter((s) => s.g === 4 && s.x > at + 2 * L && !digit.some((z) => Math.abs(z.x - s.x) < 0.9 * L) && !(s.p < 0.62 && heads.some((q) => Math.abs(q.x - s.x) < 1.1 * L))); // ein Notenhals ist kein Taktstrich
  // Freie Vorzeichen: am Anfang oder gleich nach einem Taktstrich = Tonart
  const keys = [], base = CLEF[cl].bottom + (cl === 'C' && head ? head.r - 20 : 0), begin = accs.filter((a) => a.x < Math.min(first, Math.max(at, 2 * L) + 16 * L, ...times.filter((t) => t.x < first).map((t) => t.x)));
  for (const b of barsL) {
    const l = free.filter((a) => a.x > b.x && a.x < b.x + 9 * L && !begin.includes(a) && !heads.concat(rests).some((q) => q.x > b.x && q.x < a.x));
    if (l.length && l.length < 8) { const real = l.filter((a) => a.k !== 'nat'), k = real.length ? bestKey(keyCost(real, bottomAt(b.x + 1))) : 0; if (real.length ? k : l.length > 1) keys.push({ x: b.x, ks: k }); }
  }
  return { clef: cl, seen: !!head, sure: head?.p || 0, cbase: head && cl === 'C' ? head.r - 20 : 0, ks: keyCost(begin, base), begin, base, times, digits: digits.filter((z) => z.x < first || times.some((t) => Math.abs(t.x - z.x) < 1.7 * L)), keys, bars: barsL, tris: S.filter((s) => s.g === 6), notes: heads.filter((q) => q.k !== 'vor').map((q) => ({ ...q, s: bottomAt(q.x) + 4 + 20 - q.r })), rests, start: Math.max(at + 2 * L, ...times.filter((t) => t.x < first).map((t) => t.x + L)) };
}

// ---------- Rhythmus ----------
const cost = (p) => -Math.log(Math.min(0.999, Math.max(0.0008, p)));
const spread = (s, set) => { const o = VALUES.map((v) => s.d[(set === REST ? 'r' : 'k') + v] || 0), t = o.reduce((a, b) => a + b, 0) || 1; return o.map((v) => v / t); };
// Töne an derselben Stelle zu einem Akkord, dann Notenwerte so wählen, dass der Takt genau voll wird
// marks: [{ X, t }] aus anderen Zeilen. Was untereinander steht, klingt gleichzeitig.
function fit(items, cap, tris, open, marks = null, wide = 1) {
  const n = items.length, U = 60, T = Math.round(cap / U), W = T + 1, best = Array.from({ length: n + 1 }, () => new Float64Array(W).fill(Infinity)), from = Array.from({ length: n + 1 }, () => new Array(W));
  best[0][0] = 0;
  const off = items.map((it) => {
    if (!marks?.length) return null;
    const a = new Float64Array(W), near = marks.reduce((b, m) => (Math.abs(m.X - it.X) < Math.abs(b.X - it.X) ? m : b)), l = marks.filter((m) => m.X < it.X - wide * 0.8).pop(), r = marks.find((m) => m.X > it.X + wide * 0.8), hit = Math.abs(near.X - it.X) < wide * 0.7;
    for (let t = 0; t < W; t++) { const q = t * U; a[t] = hit ? (Math.abs(near.t - q) < 45 ? 0 : 2.6 * near.w) : (l && q <= l.t ? 1.6 * l.w : 0) + (r && q >= r.t ? 1.6 * r.w : 0); }
    return a;
  });
  const opt = items.map((it) => VALUES.flatMap((d, i) => [0, 1].map((dot) => ({ d, dot, t: (DUR[d] * (dot ? 1.5 : 1)) / U, c: cost(it.q[i]) + (dot ? cost(it.dot) : cost(1 - it.dot)) + (dot && d === 1 ? 3 : 0) }))).filter((o) => o.t % 1 === 0 && o.t <= T).sort((a, b) => a.c - b.c).slice(0, 7));
  const near = (i, k) => { const m = (items[i].x + items[i + k - 1].x) / 2, l = items[i + k - 1].x - items[i].x; return tris.some((t) => Math.abs(t.x - m) < Math.max(1.3 * LINE, l * 0.3)); };
  const inside = items.map((it, i) => (tris.some((t) => { const l = [...items].sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x)); return l[0] === items[i] && Math.abs(it.x - t.x) < 2.5 * LINE; }) ? 2.5 : 0));
  for (let i = 0; i < n; i++) for (let t = 0; t < W; t++) {
    if (best[i][t] === Infinity) continue;
    const b = best[i][t] + (off[i] ? off[i][t] : 0);
    const go = (k, l, c, w) => { if (t + l < W && b + c < best[i + k][t + l]) { best[i + k][t + l] = b + c; from[i + k][t + l] = [i, t, w]; } };
    for (const o of opt[i]) { // auf krummen Zeiten beginnt selten etwas Langes
      const odd = o.t >= 8 ? (t % 8 ? (t % 4 ? 2.5 : 0.35) : 0) : o.t >= 4 && t % (o.dot ? o.t / 3 : 4) ? 1.5 : 0;
      go(1, o.t, o.c + inside[i] + odd, [o]);
    }
    if (tris.length || n >= 3) {
      const V = (j, d) => cost(items[j].q[VALUES.indexOf(d)]) + cost(1 - items[j].dot) * 0.5;
      for (const [d, l] of [[4, 16], [8, 8], [16, 4]]) if (t % Math.min(l, 8) === 0) {
        if (i + 3 <= n) go(3, l, V(i, d) + V(i + 1, d) + V(i + 2, d) + (near(i, 3) ? 0 : 5.5), [d, d, d].map((q) => ({ d: q, tr: 1 })));
        if (d < 16 && i + 2 <= n) for (const [a, z] of [[d / 2, d], [d, d / 2]]) go(2, l, V(i, a) + V(i + 1, z) + (near(i, 2) ? 0 : 7), [{ d: a, tr: 1 }, { d: z, tr: 1 }]);
      }
    }
  }
  let end = T, v = best[n][T];
  for (let t = 0; t < T; t++) { const c = best[n][t] + (open ? 1.2 : 5) + ((T - t) / T) * (open ? 0.5 : 3); if (c < v) { v = c; end = t; } }
  if (v === Infinity) return null;
  const out = new Array(n);
  for (let i = n, t = end; i > 0;) { const [a, b, w] = from[i][t]; let q = b * U; w.forEach((o, k) => { const l = o.tr ? (DUR[o.d] * 2) / 3 : o.t * U; out[a + k] = { ...o, at: q, len: l }; q += l; }); i = a; t = b; }
  return { ev: out, cost: v, total: end * U };
}
const group = (notes, rests) => {
  const l = [];
  for (const n of [...notes].sort((a, b) => a.x - b.x)) {
    const dir = n.hoch > 0.5 ? 1 : n.runter > 0.5 ? -1 : 0;
    // Gleicher Hals: Köpfe stehen übereinander oder eine Kopfbreite daneben
    const c = l.find((q) => !q.rest && Math.abs(q.x - n.x) < (q.dir === dir ? 1.45 : 0.4) * LINE && (q.dir === dir || !q.dir || !dir) && Math.abs(Math.log2(q.v / HEADV(n))) < 1.1);
    if (c) { c.n.push(n); c.x = c.n.reduce((s, q) => s + q.x, 0) / c.n.length; c.dir ||= dir; } else l.push({ x: n.x, X: n.X, dir, n: [n], v: HEADV(n) });
  }
  for (const c of l) { const Q = c.n.map((n) => spread(n, HEAD)); c.q = VALUES.map((_, i) => Q.reduce((s, q) => s + q[i], 0) / Q.length); c.dot = c.n.reduce((s, n) => s + n.punkt, 0) / c.n.length; c.r = c.n.reduce((s, n) => s + n.r, 0) / c.n.length; }
  for (const r of rests) l.push({ x: r.x, X: r.X, rest: true, n: [], q: spread(r, REST), dot: r.punkt, r: r.r, k: r.k, p: r.p });
  return l.sort((a, b) => a.x - b.x);
};
const HEADV = (n) => HEAD[n.k] || 4;

function bar(notes, rests, cap, tris, open, marks, wide) { // ein Takt einer Zeile → { ev: [{ at, len, d, dot, tr, n }], bad }
  const all = group(notes, rests);
  if (!all.length) return { ev: [], bad: false, empty: true };
  if (all.every((q) => q.rest) && all.length <= 2 && all.some((q) => q.k === 'r1')) return { ev: [], bad: false };
  // Zwei Stimmen? Dann stehen Noten mit Hals nach oben und nach unten genau übereinander
  const clash = all.some((a, i) => all.some((b, j) => j > i && Math.abs(a.x - b.x) < 0.95 * LINE && !(a.rest && b.rest))), plain = () => { const F = fit(all, cap, tris, open, marks, wide); return F && { ...F, items: all }; };
  let one = clash ? null : plain();
  if (one && (one.cost < 6 + all.length * 0.9 || !all.some((q) => q.dir === -1) || !all.some((q) => q.dir === 1))) return { ev: join([one]), bad: one.cost > 4 + all.length * 0.35 || (!open && one.total !== cap), cost: one.cost };
  const A = [], B = [];
  for (const q of all) {
    if (q.dir) (q.dir > 0 ? A : B).push(q);
    else if (q.rest && q.k === 'r1' && all.some((z) => Math.abs(z.x - q.x) < 3 * LINE)) continue;
    else { const o = all.find((z) => z !== q && Math.abs(z.x - q.x) < 1.6 * LINE); (o ? (o.r > q.r ? A : B) : q.r <= 20 ? A : B).push(q); }
  }
  const fa = A.length ? fit(A, cap, tris, true, marks, wide) : null, fb = B.length ? fit(B, cap, tris, true, marks, wide) : null, V = [fa && { ...fa, items: A }, fb && { ...fb, items: B }].filter(Boolean);
  if (!V.length) return one ? { ev: join([one]), bad: true } : { ev: [], bad: true };
  const two = V.reduce((s, v) => s + v.cost, 0);
  if (one && one.cost <= two + 3) return { ev: join([one]), bad: true, cost: one.cost };
  // Spät einsetzende Stimme: an die andere anlegen
  if (V.length === 2) for (const [a, b] of [[V[0], V[1]], [V[1], V[0]]]) if (a.total < b.total) { const k = b.items.findIndex((q) => Math.abs(q.x - a.items[0].x) < LINE); if (k >= 0 && b.ev[k].at + a.total <= cap) a.ev.forEach((e) => { e.at += b.ev[k].at; }); }
  return { ev: join(V), bad: two > 5 + all.length * 0.5 || V.every((v) => v.total !== cap), cost: two };
}
// Stimmen zu einer Reihe von Akkorden zusammenlegen; was weiterklingt, bekommt Haltebögen
function join(V) {
  const L = V.map((v) => v.ev.map((e, i) => ({ ...e, n: v.items[i].n, x: v.items[i].x, X: v.items[i].X })));
  if (L.length === 1) return L[0];
  const [a, b] = L[0].length >= L[1].length ? L : [L[1], L[0]];
  if (a.some((e) => e.tr) || b.some((e) => e.tr)) { // Triolen: die zweite Stimme nur, wo sie auf einen Ton der ersten fällt
    for (const e of b) { const q = a.find((z) => Math.abs(z.at - e.at) < 5); if (q && e.n.length) q.n = [...q.n, ...e.n]; }
    return a;
  }
  const cut = [...new Set([...a, ...b].flatMap((e) => [e.at, e.at + e.len]))].sort((x, y) => x - y), out = [];
  for (let i = 0; i + 1 < cut.length; i++) {
    let t = cut[i];
    const on = [...a, ...b].filter((e) => e.n.length && e.at <= t && e.at + e.len > t), end = cut[i + 1];
    for (const [d, dot] of decompose(end - t, t)) {
      const len = DUR[d] * (dot ? 1.5 : 1), z = t + len;
      out.push({ at: t, len, d, dot, x: Math.min(...on.map((e) => e.x), Infinity), n: on.flatMap((e) => e.n.map((n) => ({ ...n, go: e.at + e.len > z, was: e.at < t }))) });
      t = z;
    }
  }
  // Pausen zwischen den Stimmen nicht zerstückeln
  return out;
}

// Die Zeilen eines Takts: erst jede für sich, dann hören sie aufeinander
function together(rows, cap, open, wide) {
  let got = rows.map((q) => bar(q.notes, q.rests, cap, q.tris, open));
  if (rows.length < 2) return got;
  for (let k = 0; k < 2; k++) {
    const was = got;
    got = rows.map((q, i) => {
      const marks = was.flatMap((g, j) => (j === i || !g.ev.length ? [] : g.ev.filter((e) => e.X !== undefined).map((e) => ({ X: e.X, t: e.at, w: g.bad ? 0.35 : 1 })))).sort((a, b) => a.X - b.X);
      return marks.length ? bar(q.notes, q.rests, cap, q.tris, open, marks, wide) : was[i];
    });
  }
  return got;
}

// ---------- Alles zusammen ----------
// systems: je System seine Zeilen aus blatt.js, von oben nach unten, auch von mehreren Seiten
// Stelle im Streifen → Stelle im Bild
export const place = (q) => (x) => { const n = q.xs.length; return x === Infinity ? q.x1 : x <= 0 ? q.xs[0] : x >= n - 1 ? q.xs[n - 1] : q.xs[x | 0] + (q.xs[(x | 0) + 1] - q.xs[x | 0]) * (x % 1); };
export function toSong(systems, { title = 'Abfotografiert' } = {}) {
  const count = {}; for (const s of systems) count[s.length] = (count[s.length] || 0) + 1;
  const many = Math.max(1, ...Object.keys(count).map(Number).filter((k) => count[k] * 4 >= systems.length)), wide = Math.max(...systems.flat().map((q) => q.x1 - q.x0));
  const slim = (s) => { // eine Zeile zu viel? Kurze Bruchstücke sind meist keine
    const extra = s.length - many, bits = s.filter((q) => q.x1 - q.x0 < Math.min(wide, Math.max(...s.map((z) => z.x1 - z.x0))) * 0.7);
    return extra > 0 && bits.length === extra ? s.filter((q) => !bits.includes(q)) : s;
  };
  const sys = systems.map((s, i) => Object.assign(slim([...s]).map((q) => ({ ...q, page: place(q) })), { i })).filter((s) => s.length <= many);
  const clefs = Array.from({ length: many }, (_, i) => { const n = {}; for (const s of sys) if (s.length === many) for (const c of s[i].S) if (c.g === 3 && c.x < 9 * LINE) n[c.k] = (n[c.k] || 0) + c.p; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || (many > 1 && i === many - 1 ? 'F' : 'G'); });
  // Fehlen in einem System Zeilen (sie schweigen dort), sagt der Schlüssel, welche da sind. Im Zweifel die unteren
  for (const s of sys) {
    const K = s.map((q) => q.S.filter((c) => c.g === 3 && c.x < 9 * LINE).sort((a, b) => b.p - a.p)[0]?.k);
    let best = null;
    const pick = (l, k, c) => { if (l.length === s.length) { if (!best || c <= best.c) best = { l, c }; return; } for (let i = k; i <= many - (s.length - l.length); i++) pick([...l, i], i + 1, c + (K[l.length] && K[l.length] !== clefs[i] ? 1 : 0)); };
    pick([], 0, 0); s.slot = best.l;
  }
  const R = sys.map((s) => s.map((z, i) => {
    const r = readStaff(z.S, clefs[s.slot[i]]);
    if (r.sure > 0.5 || r.begin.length < 2) return r;
    // Schlüssel kaum zu sehen: Dann verrät ihn die Lage der Vorzeichen
    const other = readStaff(z.S.filter((q) => q.g !== 3 || q.x > 9 * LINE), r.clef === 'F' ? 'G' : 'F');
    return Math.min(...other.ks) + 0.7 + r.sure < Math.min(...r.ks) ? other : r;
  }));
  // Tonart je System: alle Zeilen zusammen, ein Wechsel ohne angekündigtes Vorzeichen ist unwahrscheinlich
  const vote = (l) => { const n = new Map(); for (const v of l) n.set(v, (n.get(v) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || Math.abs(b[0]) - Math.abs(a[0]))[0]?.[0] ?? 0; };
  const own = R.map((r) => Array.from({ length: 15 }, (_, k) => r.reduce((q, z) => q + z.ks[k], 0))), ks = [], way = [];
  own.forEach((c, i) => {
    const step = i && R[i - 1].some((z) => z.keys.length) ? 0.5 : 1.4 + many * 0.6, prev = i ? way[i - 1].v : null, m = prev ? prev.indexOf(Math.min(...prev)) : 0;
    way.push({ v: c.map((v, k) => v + (prev ? Math.min(prev[k], prev[m] + step) : Math.abs(k - 7) * 0.01)), from: c.map((_, k) => (prev && prev[k] > prev[m] + step ? m : k)) });
  });
  for (let i = way.length - 1, k = way.length ? way[i].v.indexOf(Math.min(...way[i].v)) : 7; i >= 0; i--) { ks[i] = k - 7; k = way[i].from[k]; }
  // Was zur Tonart zählt, gehört keiner Note mehr
  R.forEach((r, i) => r.forEach((z) => { for (const a of ks[i] ? inOrder(z.begin, z.base, ks[i]) : []) if (a.on) { const n = z.notes.find((q) => q.id === a.on); if (n) delete n.acc; } }));
  let ts = null, key = ks[0] ?? 0;
  const raw = [];
  R.forEach((r, si) => {
    key = ks[si];
    // Taktstriche: Was in den meisten Zeilen an derselben Stelle steht
    const marks = [];
    r.forEach((z, i) => z.bars.forEach((b) => { const X = sys[si][i].page(b.x), m = marks.find((q) => Math.abs(q.X - X) < sys[si][i].s * 1.2 && !q.by.has(i)); if (m) { m.by.add(i); m.k.push(...sides(b.k)); m.p += b.p; } else marks.push({ X, by: new Set([i]), k: sides(b.k), p: b.p }); }));
    let bars = marks.filter((m) => (r.length === 1 ? m.p > 0.4 : m.by.size * 2 > r.length || (m.by.size * 2 === r.length && m.p / m.by.size > 0.6))).sort((a, b) => a.X - b.X);
    const lefts = r.map((z, i) => sys[si][i].page(z.start)), left = Math.min(...lefts), right = Math.max(...sys[si].map((z) => z.page(Infinity)));
    // Kommt ein „:“ am Zeilenanfang vor, ist das kein eigener Takt
    const lead = bars.filter((b) => b.X <= left + sys[si][0].s * 0.5), rs0 = r.some((z) => z.bars.some((b) => sides(b.k).includes('auf') && b.x < z.start + 1.5 * LINE)) || lead.some((b) => b.k.includes('auf'));
    bars = bars.filter((b) => !lead.includes(b));
    const edges = [{ X: left - sys[si][0].s, k: rs0 ? ['auf'] : [] }, ...bars];
    if (right - edges[edges.length - 1].X > sys[si][0].s * 3) edges.push({ X: right + 9, k: [], loose: true });
    for (let e = 0; e + 1 < edges.length; e++) {
      const a = edges[e], b = edges[e + 1], rows = r.map((z, i) => { const P = sys[si][i].page, inn = (q) => P(q.x) > a.X && P(q.x) <= b.X; return { notes: z.notes.filter(inn).map((n) => ({ ...n, X: P(n.x) })), rests: z.rests.filter(inn).map((n) => ({ ...n, X: P(n.x) })), tris: z.tris.filter(inn), digits: z.digits.filter((t) => P(t.x) <= b.X && (e === 0 || P(t.x) > a.X)), times: z.times.filter((t) => P(t.x) > a.X && P(t.x) <= b.X || (e === 0 && P(t.x) <= a.X)), keys: z.keys.filter((k) => Math.abs(P(k.x) - a.X) < sys[si][i].s * 1.2) }; });
      const T = rows.flatMap((q) => q.times).sort((x, y) => y.p - x.p)[0], K = rows.flatMap((q) => q.keys), thin = b.X - a.X < sys[si][0].s * 6, some = rows.some((q) => q.notes.some((n) => !thin || n.p > 0.5) || q.rests.some((n) => !thin || n.p > 0.6));
      if (K.length * 2 >= r.length && some) key = vote(K.map((k) => k.ks));
      if (T && (some || e + 2 === edges.length)) ts = T;
      if (!some) { if (b.X - a.X < sys[si][0].s * 5 || !e && b.X - left < sys[si][0].s * (Math.max(...r.map((z) => z.start)) / LINE + 4) || !edges[e + 2] && e) { if (raw.length && b.k.includes('zu')) raw[raw.length - 1].re = 1; if (b.k.includes('auf')) b.k = ['auf']; continue; } }
      const full = Array.from({ length: many }, (_, k) => rows[sys[si].slot.indexOf(k)] || { notes: [], rests: [], tris: [], digits: [], times: [], keys: [] });
      raw.push({ T: ts, digits: rows.map((q) => q.digits).filter((l) => l.length), ks: key, rows: full, sys: si, X: [a.X, b.X], rs: a.k.includes('auf'), re: b.k.includes('zu'), loose: !!b.loose, s: sys[si][0].s, lx: [Math.max(a.X, left), Math.min(b.X, right)], lids: (sys[si][0].over || []).map(([p, q]) => [sys[si][0].page(p), sys[si][0].page(q)]) }); // nur über der obersten Zeile, sonst sind es die Linien der Zeile darüber
    }
  });
  if (!raw.length) return null;
  // Taktart: was dasteht und womit die Takte am besten aufgehen, zusammen entscheiden
  let guessed = false;
  for (let i = 0; i < raw.length;) {
    let j = i + 1;
    while (j < raw.length && raw[j].T === raw[i].T) j++;
    const part = raw.slice(i, j), seen = part[0].digits, rows = part.flatMap((m, k) => m.rows.map((q) => ({ l: group(q.notes, q.rests), tris: q.tris, open: i + k === 0 || k === part.length - 1 }))).filter((q) => q.l.length && !(q.l.length === 1 && q.l[0].rest)).slice(0, 24);
    let best = null;
    for (const [v, u, extra] of TIMES) {
      let c = 0;
      for (const l of seen) c += Math.min(7, timeCost(l, [v, u])) * 3;
      if (!seen.length) c += v / u === 1 && u === 4 ? 0 : extra * 2;
      c += rows.reduce((q, m) => q + Math.min(9, fit(m.l, (1920 * v) / u, m.tris, m.open)?.cost ?? 9), 0) * (seen.length ? 0.5 : 1);
      if (!best || c < best.c) best = { c, t: [v, u] };
    }
    part.forEach((m) => { m.ts = best.t; });
    if (!i && !seen.length) guessed = true;
    i = j;
  }
  // Ein Takt ohne Taktstrich am Zeilenende geht in der nächsten Zeile weiter: beide Hälften zusammensetzen
  for (let i = 0; i + 1 < raw.length; i++) {
    const a = raw[i], b = raw[i + 1], cap = (1920 * a.ts[0]) / a.ts[1];
    if (!a.loose || a.sys === b.sys || b.rs || b.ts.join() !== a.ts.join()) continue;
    const len = (m) => m.rows.map((q) => bar(q.notes, q.rests, cap, q.tris, true).ev.reduce((s, e) => Math.max(s, e.at + e.len), 0)), A = len(a), B = len(b), both = A.map((v, k) => (v && B[k] ? v + B[k] : 0)).filter(Boolean);
    if (!both.length || !both.includes(cap) || both.some((v) => v > cap * 1.3)) continue;
    const all = (m) => m.rows.flatMap((q) => [...q.notes, ...q.rests]).map((n) => n.X), s = sys[a.sys][0].s, by = Math.max(...all(a)) + s * 4 - Math.min(...all(b));
    a.rows.forEach((q, k) => {
      const z = b.rows[k], first = [...z.notes, ...z.rests][0], last = [...q.notes, ...q.rests][0], move = first && last ? last.x + ((first.X + by - last.X) * LINE) / s - first.x : 0;
      for (const f of ['notes', 'rests']) q[f] = [...q[f], ...z[f].map((n) => ({ ...n, x: n.x + move, X: n.X + by }))];
      q.tris = [...q.tris, ...z.tris.map((n) => ({ ...n, x: n.x + move }))];
    });
    a.re = b.re; a.loose = false; a.lids = b.lids; a.lx = b.lx; a.lsys = b.sys;
    raw.splice(i + 1, 1);
  }
  // Klammern über den Takten: Die erste endet am Wiederholungszeichen, die zweite beginnt dort
  const under = (m, [l, r], part = 0.6) => Math.min(m.lx[1], r) - Math.max(m.lx[0], l) > (m.lx[1] - m.lx[0]) * part, on = (m) => m.lsys ?? m.sys;
  raw.forEach((m, i) => {
    const next = raw[i + 1];
    if (!m.re || !next) return;
    const one = m.lids.find((l) => Math.abs(l[1] - m.lx[1]) < m.s * 3 && under(m, l)), two = next.lids.find((l) => l[0] > next.lx[0] - next.s * 3 && l[0] < next.lx[0] + next.s * (on(next) === on(m) ? 3 : 12) && under(next, l, 0.4));
    if (!one || !two) return;
    for (let k = i; k >= 0 && i - k < 4 && on(raw[k]) === on(m) && under(raw[k], one) && (k === i || !raw[k].re); k--) raw[k].vt = 1;
    for (let k = i + 1; k < raw.length && k - i <= 4 && on(raw[k]) === on(next) && under(raw[k], two, 0.4); k++) raw[k].vt = 2;
  });
  // Violin- und Bassschlüssel unter einer Klammer sind zwei Hände am Klavier, darüber steht vielleicht noch eine Melodie
  const names = clefs.map((c) => CLEF[c].clef), hands = many === 2 ? names[1] === 'bass' : many === 3 && names[0] === 'treble' && names[1] === 'treble' && names[2] === 'bass';
  const song = newSong(title, { insts: ['piano'], bars: 1 });
  song.parts = [...(hands ? names.slice(0, -2) : names).map((c) => newPart('piano', [c])), ...(hands ? [newPart('piano', names.slice(-2))] : [])];
  const staves = song.parts.flatMap((p) => p.staves), notesBad = [];
  song.measures = raw.map((m, mi) => {
    const M = newMeasure(m.ts, m.ks), cap = (1920 * m.ts[0]) / m.ts[1], open = mi === 0 || raw[mi - 1].re || m.re || mi === raw.length - 1, got = together(m.rows, cap, open, sys[m.sys][0].s);
    if (m.rs && mi) M.rs = true;
    if (m.re) M.re = 2;
    if (m.vt) M.vt = m.vt;
    // Auftakt: am Anfang des Liedes stehen die Pausen vorn
    const len = Math.max(...got.map((g) => g.ev.reduce((s, e) => Math.max(s, e.at + e.len), 0))), late = mi === 0 && len > 0 && len < cap && len % 120 === 0 ? cap - len : 0;
    got.forEach((g, i) => {
      const state = {}, l = [];
      let t = 0;
      const rest = (to) => { if (to - t > 1) decompose(to - t, t, false).forEach(([d, dot]) => l.push(newEvent(d, dot))); t = to; };
      for (const e of g.ev) {
        if (!e.tr && e.at + late - t > 1) rest(e.at + late);
        const seen = new Set(), n = [];
        for (const q of [...e.n].sort((x, y) => (y.acc !== undefined) - (x.acc !== undefined))) {
          if (q.acc !== undefined) state[q.s] = q.acc;
          if (seen.has(q.s) || q.s < 0 || q.s > 69) continue;
          seen.add(q.s); n.push({ s: q.s, a: q.acc ?? state[q.s] ?? keyAlter(m.ks, q.s), q });
        }
        l.push({ ...newEvent(e.d, e.dot, n.sort((x, y) => x.s - y.s)), ...(e.tr ? { tr: 1 } : {}) });
        t = e.at + late + e.len;
      }
      if (l.length) { if (cap - t > 1) rest(cap); M.ev[staves[i].id] = l; } else if (!g.empty) M.ev[staves[i].id] = [];
    });
    if (got.some((g) => g.bad)) notesBad.push(mi);
    return M;
  });
  // Haltebögen: Ein Bogen zur nächsten Note mit demselben Ton hält ihn
  for (const st of staves) {
    const line = song.measures.flatMap((m) => m.ev[st.id] || []);
    line.forEach((e, i) => {
      const next = line[i + 1];
      for (const n of e.n) {
        const same = next?.n.find((z) => z.s === n.s);
        if (n.q.go && same?.q.was) n.t = true;
        else if (same && !same.q.was && n.q.bogenan > 0.5 && same.q.bogenaus > 0.5) { n.t = true; if (same.q.acc === undefined) same.a = n.a; }
      }
    });
    line.forEach((e) => e.n.forEach((n) => delete n.q));
  }
  if (!song.measures[0].sec) song.measures[0].sec = { name: 'Teil 1' };
  tidy(song);
  return { song, bad: notesBad, where: raw.map((m) => ({ sys: sys[m.sys].i, X: m.X })), guessed, staves: many, systems: sys.length, left: systems.length - sys.length, notes: song.measures.reduce((s, m) => s + Object.values(m.ev).reduce((a, l) => a + l.reduce((q, e) => q + e.n.length, 0), 0), 0) };
}
