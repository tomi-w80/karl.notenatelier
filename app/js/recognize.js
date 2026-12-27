// Aus gezeichneten Strichen echte Noten machen.
// Koordinaten: 1 = ein Zwischenraum. y = 0 ist die oberste Notenlinie, y = 4 die unterste.
import { classify, classifySign, raster, bbox } from './ink.js';

const len = (s) => { let l = 0; for (let i = 1; i < s.length; i++) l += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); return l; };
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

// Gleichmäßige Punktabstände, damit schnelles und langsames Zeichnen gleich aussieht
export function resample(s, step = 0.12) {
  const out = [s[0]];
  let prev = s[0], rest = step;
  for (let i = 1; i < s.length; i++) {
    let d = dist(prev, s[i]);
    while (d >= rest) {
      const t = rest / d, p = [prev[0] + (s[i][0] - prev[0]) * t, prev[1] + (s[i][1] - prev[1]) * t];
      out.push(p);
      prev = p;
      d = dist(prev, s[i]);
      rest = step;
    }
    rest -= d;
    prev = s[i];
  }
  if (dist(out[out.length - 1], s[s.length - 1]) > 0.02) out.push(s[s.length - 1]);
  return out;
}

const gap = (a, b) => { let m = Infinity; for (let i = 0; i < a.length; i += 2) for (let j = 0; j < b.length; j += 2) { const d = dist(a[i], b[j]); if (d < m) m = d; } return m; };

// Längster annähernd gerader, senkrechter Abschnitt eines Strichs (Notenhals)
function verticalRun(s, min) {
  let best = null;
  const cum = [0];
  for (let i = 1; i < s.length; i++) cum.push(cum[i - 1] + dist(s[i], s[i - 1]));
  for (let i = 0; i < s.length; i += 2) for (let j = s.length - 1; j > i; j--) {
    const L = cum[j] - cum[i];
    if (L < min || (best && L <= best.L)) break;
    const dx = s[j][0] - s[i][0], dy = s[j][1] - s[i][1], c = Math.hypot(dx, dy);
    if (c / L < 0.965 || Math.abs(dy) < min || Math.abs(dx) > 0.42 * Math.abs(dy)) continue;
    const a = dy > 0 ? s[i] : s[j], b = dy > 0 ? s[j] : s[i];
    best = { L, top: a, bot: b, i, j, h: Math.abs(dy) };
    break;
  }
  return best;
}
const stemX = (st, y) => { const t = (y - st.top[1]) / (st.bot[1] - st.top[1] || 1); return st.top[0] + t * (st.bot[0] - st.top[0]); };

function stems(strokes, min) {
  const out = [];
  strokes.forEach((s, k) => {
    const v = verticalRun(s, min);
    if (!v) return;
    out.push({ ...v, k });
    for (const part of [s.slice(0, v.i + 1), s.slice(v.j)]) { // zweiter Hals im selben Zug (Balken in einem Strich)
      const w = part.length > 3 && verticalRun(part, min);
      if (w && Math.abs(stemX(w, w.top[1]) - stemX(v, v.top[1])) > 1) out.push({ ...w, k });
    }
  });
  return out.sort((a, b) => a.top[0] - b.top[0]);
}

// Tinte neben einem Halsende: Schwerpunkt, Größe und Dichte (Notenkopf dicht, Fähnchen locker)
function inkAt(strokes, st, y, dir) {
  const pts = [];
  let L = 0;
  for (const s of strokes) for (let i = 0; i < s.length; i++) {
    const [px, py] = s[i], dy = (py - y) * dir;
    if (dy < -1.25 || dy > 1.1) continue;
    const dx = px - stemX(st, Math.max(st.top[1], Math.min(st.bot[1], py)));
    if (Math.abs(dx) > 2.3) continue;
    const off = Math.abs(dx) > 0.2 || dy > 0.25;
    if (off) { pts.push([px, py, dx]); if (i) L += Math.min(0.3, dist(s[i], s[i - 1])); }
  }
  if (pts.length < 4) return { n: 0, L: 0, dens: 0, side: 0 };
  const xs = pts.map((p) => p[0]).sort((a, b) => a - b), ys = pts.map((p) => p[1]).sort((a, b) => a - b);
  const q = (a, t) => a[Math.round((a.length - 1) * t)];
  const x0 = q(xs, 0.04), x1 = q(xs, 0.96), y0 = q(ys, 0.04), y1 = q(ys, 0.96);
  return { n: pts.length, L, dens: L / Math.max(0.35, Math.hypot(x1 - x0, y1 - y0)), side: pts.reduce((s, p) => s + p[2], 0) / pts.length, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}

const trimmed = (pts) => {
  const xs = pts.map((p) => p[0]).sort((a, b) => a - b), ys = pts.map((p) => p[1]).sort((a, b) => a - b), q = (a, t) => a[Math.round((a.length - 1) * t)];
  const x0 = q(xs, 0.04), x1 = q(xs, 0.96), y0 = q(ys, 0.04), y1 = q(ys, 0.96);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
};

// Alles, was nicht Hals ist, einzeln bewerten: Wie sehr sieht es nach einem Notenkopf am Halsende aus?
function headPieces(strokes, st) {
  const parts = [];
  strokes.forEach((s, k) => { if (k === st.k) parts.push(s.slice(0, st.i + 1), s.slice(st.j)); else parts.push(s); });
  const out = [];
  for (const s of parts) {
    if (s.length < 3) continue;
    const t = trimmed(s), L = len(s);
    if (L < 0.35 || t.h > 2.3 || t.w > 2.9) continue;
    const dens = L / Math.max(0.35, Math.hypot(t.w, t.h));
    for (const bottom of [true, false]) {
      const e = bottom ? st.bot : st.top, away = Math.abs(t.y - e[1]);
      if (away > 1.9 || Math.abs(t.x - e[0]) > 2.4) continue;
      const left = t.x < stemX(st, t.y) - 0.1, inside = bottom ? t.y < e[1] - 0.45 : t.y > e[1] + 0.45;
      const score = Math.min(2, Math.max(0, dens - 1.35) * 1.8) + (bottom && left ? 1.6 : 0) + (!bottom && !left ? 0.5 : 0) + (t.h < 1.3 ? 0.4 : 0) - away * 0.9 - (inside && dens < 1.6 ? 1 : 0) - (L > 2.4 && dens < 1.6 ? 1 : 0);
      out.push({ ...t, bottom, score, s });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

// Wo sitzt der Notenkopf? Liefert Mitte und Halsrichtung.
export function findHead(strokes, cls) {
  const b = bbox(strokes), all = stems(strokes, Math.max(1.1, b.h * 0.38));
  if (cls === 'whole' || cls === 'head') return { x: b.cx, y: b.cy, up: b.cy > 2 };
  if (!all.length) { // kein gerader Hals gefunden: dichtestes Ende nehmen
    const st = { top: [b.cx, b.y0], bot: [b.cx, b.y1] };
    const t = inkAt(strokes, st, b.y0 + 0.5, -1), u = inkAt(strokes, st, b.y1 - 0.5, 1);
    return u.L * u.dens >= t.L * t.dens ? { x: u.x ?? b.cx, y: u.y ?? b.y1 - 0.5, up: true } : { x: t.x, y: t.y, up: false };
  }
  const st = all.reduce((a, c) => (c.L > a.L ? c : a));
  const [p, ...more] = headPieces(strokes, st);
  if (p && p.score > -0.6) {
    const pts = [...p.s];
    for (const q of more) if (q.bottom === p.bottom && q.score > 0.3 && Math.abs(q.y - p.y) < 0.6 && Math.abs(q.x - p.x) < 0.9) pts.push(...q.s);
    return { ...trimmed(pts), up: p.bottom, stem: st };
  }
  const T = inkAt(strokes, st, st.top[1], -1), B = inkAt(strokes, st, st.bot[1], 1), bottom = B.L * B.dens >= T.L * T.dens, H = bottom ? B : T;
  if (!H.n) return { x: st[bottom ? 'bot' : 'top'][0], y: st[bottom ? 'bot' : 'top'][1], up: bottom, stem: st };
  return { x: H.x, y: H.y, up: bottom, stem: st };
}

// ---------- Größen, die zu einem Zeichen passen ----------
function sizeOk(c, b) {
  switch (c) {
    case 'sharp': case 'natural': return b.h > 1.2 && b.h < 4.6 && b.w < 3;
    case 'flat': return b.h > 1.2 && b.h < 4.2 && b.w < 2.4;
    case 'dsharp': return b.h < 2.2;
    case 'restQ': return b.h > 1.4 && b.h < 5.5 && b.w < 3;
    case 'rest8': return b.h > 0.9 && b.h < 4.5 && b.w < 3;
    case 'rest16': case 'rest32': return b.h > 1.2 && b.h < 6;
    case 'restWH': return b.h < 1.5 && b.w > 0.5 && b.w < 4;
    case 'whole': return b.h < 2.6 && b.w < 4 && b.w > 0.4;
    case 'head': return b.h < 2.2 && b.w < 3.2;
    case 'dot': return b.h < 0.6 && b.w < 0.6;
    case 'barline': return b.h > 3 && b.w < 1.2;
    case 'half': case 'quarter': case 'eighth': case 'sixteenth': case 'thirtysecond': return b.h > 1.7;
    case 'clefG': return b.h > 3.6;
    case 'clefF': return b.h > 1.6;
    case 'garbage': return true;
    default: return b.h > 1.8;
  }
}

// ---------- Eigene Handschrift dazulernen ----------
let own = [];
const soft = (strokes) => {
  const r = raster(strokes), out = new Float32Array(400);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    const v = r[y * 40 + x];
    if (!v) continue;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const X = (x + i) >> 1, Y = (y + j) >> 1;
      if (X >= 0 && Y >= 0 && X < 20 && Y < 20) out[Y * 20 + X] += v / (1 + i * i + j * j);
    }
  }
  let n = 0;
  for (const v of out) n += v * v;
  n = Math.sqrt(n) || 1;
  return Array.from(out, (v) => v / n);
};
export const loadOwn = (list) => { own = (Array.isArray(list) ? list : []).filter((o) => o?.c && o.v?.length === 400); };
export function learn(strokes, cls) {
  own.push({ c: cls, v: soft(strokes).map((v) => Math.round(v * 1000) / 1000) });
  if (own.length > 60) own.shift();
  return own;
}

export function probs(strokes) {
  const p = classify(strokes), b = bbox(strokes);
  for (const k in p) if (!sizeOk(k, b)) p[k] *= 0.02;
  p.thirtysecond *= 0.12; // Zweiunddreißigstel sind selten, im Zweifel Sechzehntel
  p.rest32 *= 0.5;
  if (own.length) {
    const v = soft(strokes), near = {};
    for (const o of own) { let s = 0; for (let i = 0; i < 400; i++) s += o.v[i] * v[i]; if (s > 0.8) near[o.c] = Math.max(near[o.c] || 0, s); }
    for (const [c, s] of Object.entries(near)) p[c] = Math.max(p[c] || 0, 0.02) * (1 + 400 * (s - 0.8) ** 2 * 5);
  }
  let sum = 0;
  for (const k in p) sum += p[k];
  return Object.entries(p).map(([c, v]) => ({ c, p: v / sum })).sort((x, y) => y.p - x.p);
}

const NOTE_D = { whole: 1, half: 2, quarter: 4, eighth: 8, sixteenth: 16, thirtysecond: 32, head: 4 };
const REST_D = { restQ: 4, rest8: 8, rest16: 16, rest32: 32 };
const ACC_A = { sharp: 1, flat: -1, natural: 0, dsharp: 2 };

// ---------- Balkengruppen: mehrere Hälse, verbunden durch waagerechte Striche ----------
function beamed(strokes) {
  const st = stems(strokes, 1.5);
  if (st.length < 2 || st.length > 8) return null;
  const xs = st.map((s) => stemX(s, (s.top[1] + s.bot[1]) / 2));
  for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] < 1.15) return null;
  // waagerechte Stücke suchen
  const bars = [];
  for (const s of strokes) {
    let i = 0;
    while (i < s.length - 3) {
      let j = i + 3;
      const flat = (a, b) => Math.abs(b[1] - a[1]) < 0.62 * Math.abs(b[0] - a[0]);
      const dir = Math.sign(s[j][0] - s[i][0]);
      while (j < s.length && flat(s[i], s[j]) && Math.sign(s[j][0] - s[j - 2][0]) === dir) j++;
      j--;
      if (Math.abs(s[j][0] - s[i][0]) > 1.0) { const a = s[i][0] < s[j][0] ? s[i] : s[j], b = a === s[i] ? s[j] : s[i]; bars.push({ a, b, w: b[0] - a[0] }); i = j; } else i++;
    }
  }
  const at = (b, x) => b.a[1] + ((x - b.a[0]) / b.w) * (b.b[1] - b.a[1]);
  const long = bars.filter((b) => b.w > (xs[1] - xs[0]) * 0.62);
  for (const up of [true, false]) {
    const main = long.filter((b) => st.filter((s, i) => b.a[0] < xs[i] + 0.7 && b.b[0] > xs[i] - 0.7 && Math.abs(at(b, xs[i]) - (up ? s.top[1] : s.bot[1])) < 1.1).length >= 2);
    if (!main.length) continue;
    const notes = st.map((s, i) => {
      const H = inkAt(strokes, s, up ? s.bot[1] : s.top[1], up ? 1 : -1);
      const end = up ? s.top[1] : s.bot[1];
      const hits = bars.filter((b) => b.a[0] < xs[i] + 0.55 && b.b[0] > xs[i] - 0.55 && (up ? at(b, xs[i]) - end : end - at(b, xs[i])) < 1.9 && (up ? at(b, xs[i]) - end : end - at(b, xs[i])) > -0.8)
        .map((b) => at(b, xs[i])).sort((a, b) => a - b);
      const n = hits.filter((y, k) => !k || y - hits[k - 1] > 0.3).length;
      const p = headPieces(strokes, s).find((q) => q.bottom === up && q.score > 0.3);
      if (p) return { x: p.x, y: p.y, beams: n };
      return H.n && H.dens > 0.9 ? { x: H.x, y: H.y, beams: n } : null;
    });
    if (notes.some((n) => !n) || notes.some((n) => !n.beams)) continue;
    return notes.map((n) => ({ type: 'note', d: n.beams >= 3 ? 32 : n.beams === 2 ? 16 : 8, dot: 0, x: n.x, heads: [{ y: n.y }], p: 0.9, strokes, group: true, alts: [] }));
  }
  return null;
}

// ---------- Akkord in einem Zug: ein Hals, mehrere Köpfe ----------
function chord(strokes) {
  if (strokes.length < 3) return null;
  const st = stems(strokes, 1.7);
  if (st.length !== 1) return null;
  const s = st[0], blobs = [];
  for (let k = 0; k < strokes.length; k++) {
    if (k === s.k) continue;
    const b = bbox([strokes[k]]), L = len(strokes[k]);
    if (b.w > 2.4 || b.h > 1.7 || b.w < 0.4) return null;
    const near = Math.min(Math.abs(b.x0 - stemX(s, b.cy)), Math.abs(b.x1 - stemX(s, b.cy)), Math.abs(b.cx - stemX(s, b.cy)));
    const dens = L / Math.max(0.3, Math.hypot(b.w, b.h));
    if (near > 0.9 || dens < 1.75) return null;
    blobs.push({ x: b.cx, y: b.cy, dens, k });
  }
  if (blobs.length < 2) return null;
  blobs.sort((a, b) => a.y - b.y);
  for (let i = 1; i < blobs.length; i++) if (blobs[i].y - blobs[i - 1].y < 0.35) return null;
  if (Math.max(blobs[0].y - s.top[1], s.bot[1] - blobs[blobs.length - 1].y) < 1) return null;
  const top = probs([strokes[s.k], strokes[blobs[0].k]]), c = top.find((t) => t.c === 'half' || t.c === 'quarter')?.c || 'quarter';
  return [{ type: 'note', d: NOTE_D[c], dot: 0, x: blobs[0].x, heads: blobs.map((b) => ({ y: b.y })), p: 0.9, strokes, cls: c, alts: top.slice(0, 6) }];
}

// Hin und her (oder auf und ab) über mehr als die halbe Breite: durchgestrichen
const isScribble = (s) => {
  const b = bbox([s]);
  const swings = (k, size) => {
    let n = 0, dir = 0, ext = s[0][k];
    for (const p of s) {
      const d = p[k] - ext;
      if (dir && Math.sign(d) === dir) ext = p[k];
      else if (Math.abs(d) > size * 0.58) { if (dir) n++; dir = Math.sign(d); ext = p[k]; }
    }
    return n;
  };
  return (b.w > 1.9 && b.h > 0.4 && swings(0, b.w) >= 3) || (b.h > 1.9 && b.w > 0.8 && swings(1, b.h) >= 3);
};

function toSymbol(strokes, ranked) {
  const b = bbox(strokes), top = ranked[0], c = top.c, alts = ranked.filter((r) => r.c !== 'garbage').slice(0, 8), base = { p: top.p, strokes, cls: c, alts };
  if (NOTE_D[c]) {
    const h = findHead(strokes, c);
    return { ...base, type: 'note', d: NOTE_D[c], dot: 0, x: h.x, heads: [{ y: h.y }], stemless: c === 'whole' || c === 'head', solid: c === 'head' };
  }
  if (REST_D[c]) return { ...base, type: 'rest', d: REST_D[c], dot: 0, x: b.cx };
  if (c === 'restWH') {
    // Ganze hängt unter der 4. Linie (y = 1), halbe sitzt auf der mittleren (y = 2)
    return { ...base, type: 'rest', d: b.cy < 1.5 ? 1 : 2, dot: 0, x: b.cx };
  }
  if (c in ACC_A) return { ...base, type: 'acc', a: ACC_A[c], x: b.cx, y: c === 'flat' ? b.y1 - Math.min(0.55, b.h * 0.22) : b.cy };
  if (c === 'barline') return { ...base, type: 'bar', x: b.cx };
  if (c === 'dot') return { ...base, type: 'dot', x: b.cx, y: b.cy };
  if (c === 'clefG' || c === 'clefF') return { ...base, type: 'clef', clef: c === 'clefG' ? 'treble' : 'bass', x: b.cx };
  if (c[0] === 't') return { ...base, type: 'time', ts: c === 'tC' ? [4, 4] : c === 'tCut' ? [2, 2] : c.slice(1).split('/').map(Number), x: b.cx };
  return { ...base, type: 'unknown', x: b.cx, y: b.cy };
}

// ---------- Zeichen neben den Noten: Lautstärke, Gabeln, Bögen, Akzent, Fermate, Wiederholung ----------
const small = (s) => { const b = bbox([s]); return Math.max(b.w, b.h) <= 0.7 && len(s) < 2.4; };
const straight = (s) => { const L = len(s); return L > 0 && dist(s[0], s[s.length - 1]) / L; };

// Bogen: ein Zug von links nach rechts, der nur nach einer Seite ausweicht
function arcOf(s, loose = false) {
  let a = s[0], b = s[s.length - 1];
  const W = Math.abs(b[0] - a[0]), dir = Math.sign(b[0] - a[0]);
  if (W < (loose ? 0.8 : 1.5) || Math.abs(b[1] - a[1]) > W * 0.5) return null;
  let back = 0;
  for (let i = 1; i < s.length; i++) if ((s[i][0] - s[i - 1][0]) * dir < -0.01) back += Math.abs(s[i][0] - s[i - 1][0]);
  if (back > W * (loose ? 0.35 : 0.08)) return null;
  if (dir < 0) [a, b] = [b, a];
  let up = 0, down = 0;
  for (const p of s) { const y = a[1] + ((p[0] - a[0]) / (b[0] - a[0])) * (b[1] - a[1]) - p[1]; up = Math.max(up, y); down = Math.max(down, -y); }
  const h = Math.max(up, down);
  if (h < Math.max(0.16, W * (loose ? 0.2 : 0.045)) || h > W * (loose ? 1.4 : 0.8) || Math.min(up, down) > h * 0.3) return null;
  return { x0: a[0], x1: b[0], y0: a[1], y1: b[1], up: up > down, h, w: W };
}
// Gabel oder Akzent: zwei gerade Schenkel, die sich auf einer Seite treffen
function wedgeOf(strokes) {
  const legs = (tip, p, q) => {
    const w1 = p[0] - tip[0], w2 = q[0] - tip[0], W = Math.min(Math.abs(w1), Math.abs(w2)), h = Math.abs(p[1] - q[1]);
    if (w1 * w2 <= 0 || W < 0.6 || h < 0.3 || h > W * 1.25 || Math.max(Math.abs(w1), Math.abs(w2)) > W * 1.7) return null;
    if ((p[1] - tip[1]) * (q[1] - tip[1]) > 0 && Math.min(Math.abs(p[1] - tip[1]), Math.abs(q[1] - tip[1])) > h * 0.4) return null;
    const far = (p[0] + q[0]) / 2;
    return { type: 'wedge', k: w1 > 0 ? '<' : '>', x0: Math.min(tip[0], far), x1: Math.max(tip[0], far), y: tip[1], w: Math.abs(far - tip[0]), h };
  };
  if (strokes.length === 1) {
    const s = strokes[0], a = s[0], b = s[s.length - 1], mx = (a[0] + b[0]) / 2;
    if (s.length < 7) return null;
    let k = 0;
    s.forEach((p, i) => { if (Math.abs(p[0] - mx) > Math.abs(s[k][0] - mx)) k = i; });
    if (k < 3 || k > s.length - 4 || straight(s.slice(0, k + 1)) < 0.93 || straight(s.slice(k)) < 0.93) return null;
    return legs(s[k], a, b);
  }
  if (strokes.length !== 2 || strokes.some((s) => s.length < 4 || straight(s) < 0.94)) return null;
  const [A, B] = strokes, ends = [[A[0], A[A.length - 1], B[0], B[B.length - 1]], [A[0], A[A.length - 1], B[B.length - 1], B[0]], [A[A.length - 1], A[0], B[0], B[B.length - 1]], [A[A.length - 1], A[0], B[B.length - 1], B[0]]]; // [Spitze, Ende, Spitze, Ende]
  const e = ends.reduce((x, y) => (dist(y[0], y[2]) < dist(x[0], x[2]) ? y : x)), g = dist(e[0], e[2]), open = Math.abs(e[1][1] - e[3][1]);
  if (g > Math.max(0.55, open * 0.55)) return null;
  return legs([(e[0][0] + e[2][0]) / 2, (e[0][1] + e[2][1]) / 2], e[1], e[3]);
}
function fermataOf(strokes) {
  if (strokes.length !== 2) return null;
  const d = strokes.find(small), s = strokes.find((x) => x !== d), a = d && s && arcOf(s, true);
  if (!a || !a.up || a.w > 5) return null;
  const c = bbox([d]), b = bbox([s]);
  if (Math.abs(c.cx - b.cx) > b.w * 0.3 || c.cy < b.y0 + b.h * 0.2 || c.cy > b.y1 + 0.8) return null;
  return { type: 'fermata', x: b.cx, y: b.cy };
}
function repeatOf(strokes) {
  const d = strokes.filter(small), l = strokes.filter((s) => !small(s));
  if (d.length !== 2 || !l.length || l.length > 4) return null;
  const [p, q] = d.map((s) => bbox([s])), b = bbox(l);
  if (Math.abs(p.cx - q.cx) > 0.7 || Math.abs(p.cy - q.cy) < 0.35 || Math.abs(p.cy - q.cy) > 2.4 || b.h < 2.7 || b.w > 2.4 || l.some((s) => { const x = bbox([s]); return x.h < 2.4 || x.w > 0.8 || d.some((q) => gap(q, s) < 0.22); })) return null;
  const x = (p.cx + q.cx) / 2;
  if (x > b.x0 && x < b.x1) return null;
  return { type: 'repeat', end: x < b.cx, x: b.cx, y: b.cy };
}
export function signProbs(strokes) {
  const p = classifySign(strokes), mine = own.filter((o) => o.c.startsWith('d:'));
  if (mine.length) { const v = soft(strokes); for (const o of mine) { let s = 0; for (let i = 0; i < 400; i++) s += o.v[i] * v[i]; if (s > 0.8) { const k = o.c.slice(2); p[k] = Math.max(p[k], 0.02) * (1 + 2000 * (s - 0.8) ** 2); } } }
  let sum = 0;
  for (const k in p) sum += p[k];
  return Object.entries(p).map(([c, v]) => ({ c, p: v / sum })).sort((a, b) => b.p - a.p);
}
// Eine Gruppe von Strichen als Zeichen lesen, sonst null
function signOf(strokes) {
  const b = bbox(strokes), out = b.cy < -0.5 || b.cy > 4.5, base = { strokes, x: b.cx, y: b.cy };
  const geo = repeatOf(strokes) || fermataOf(strokes);
  if (geo) return { ...base, ...geo };
  const w = wedgeOf(strokes);
  if (w && (out || w.w > 3 || probs(strokes)[0].p < 0.7)) return { ...base, ...w };
  const a = strokes.length === 1 && arcOf(strokes[0]);
  if (a && (a.w > 2.2 || out || probs(strokes)[0].p < 0.7)) return { ...base, ...a, type: 'arc' };
  if (b.h < 0.7 || b.h > 7 || b.w < 0.4 || b.w > 10 || strokes.length > (out ? 16 : 8)) return null;
  const r = signProbs(strokes), t = r[0].c === 'other' ? r[1] : r[0], other = r.find((x) => x.c === 'other').p;
  if (out ? other > 0.4 : other > 0.02 || probs(strokes)[0].p > 0.5) return null;
  return { ...base, type: 'dyn', dyn: t.c, p: t.p, alts: r };
}
function clusters(strokes, reach) {
  const out = [];
  for (const s of strokes) {
    const hit = out.filter((a) => a.some((o) => gap(o, s) < reach)), m = [...hit.flat(), s];
    for (const h of hit) out.splice(out.indexOf(h), 1);
    out.push(m);
  }
  return out;
}

const SPLIT_COST = 2.2;
// Beste Aufteilung der Striche (von links nach rechts) in einzelne Zeichen
function partition(atoms) {
  const n = atoms.length, best = Array(n + 1).fill(null);
  best[0] = { s: 0, prev: -1 };
  for (let j = 1; j <= n; j++) for (let i = Math.max(0, j - 7); i < j; i++) {
    if (!best[i]) continue;
    const st = atoms.slice(i, j).flat(), b = bbox(st);
    if (j - i > 1 && b.w > 7) continue;
    const r = probs(st), g = r.find((x) => x.c === 'garbage')?.p || 0;
    const top = r[0].c === 'garbage' ? r[1] : r[0];
    const p = Math.max(1e-6, top.p * (1 - g));
    const s = best[i].s + st.length * Math.log(p) - SPLIT_COST;
    if (!best[j] || s > best[j].s) best[j] = { s, prev: i, st, r };
  }
  const out = [];
  for (let j = n; j > 0; j = best[j].prev) out.unshift({ st: best[j].st, r: best[j].r });
  return out;
}

// Hauptfunktion. hasNotes(box): liegt an dieser Stelle schon etwas? (für das Durchstreichen)
export function recognize(input, hasNotes = () => false) {
  let strokes = input.filter((s) => s.length).map((s) => resample(s));
  if (!strokes.length) return [];
  if (strokes.length <= 2 && strokes.every(isScribble)) { const b = bbox(strokes); if (hasNotes(b)) return [{ type: 'erase', box: b, x: b.cx }]; }

  // Alles zusammen ein Zeichen? Oder mehrere Gruppen, von denen einige Zeichen sind?
  const signs = [], whole = signOf(strokes);
  if (whole) return [whole];
  const groups = clusters(strokes, 0.9);
  if (groups.length > 1) {
    const rest = [];
    for (const g of groups) { const z = g.length === 1 && small(g[0]) ? null : signOf(g); if (z) signs.push(z); else rest.push(...g); }
    if (!rest.length) return signs.sort((a, b) => a.x - b.x);
    if (signs.length) strokes = strokes.filter((s) => rest.includes(s));
  }

  // Kleine Tupfer über oder unter einem Kopf = Staccato
  const stacc = [];
  if (strokes.length > 1) strokes = strokes.filter((s) => {
    const b = bbox([s]), o = strokes.filter((x) => x !== s && !small(x));
    if (Math.max(b.w, b.h) > 0.5 || !small(s) || !o.length) return true;
    const B = bbox(o), near = Math.min(...o.map((x) => gap(x, s)));
    if (near < 0.35 || near > 2 || (b.cy < B.y1 && b.cy > B.y0) || b.cx < B.x0 - 0.4 || b.cx > B.x1 + 0.4) return true;
    stacc.push(b);
    return false;
  });

  // Kleine Tupfer rechts neben anderem = Punktierung
  const dots = [];
  if (strokes.length > 1) strokes = strokes.filter((s) => {
    const b = bbox([s]);
    if (Math.max(b.w, b.h) > 0.62 || len(s) > 2.4) return true;
    const others = strokes.filter((o) => o !== s && Math.max(bbox([o]).w, bbox([o]).h) > 0.62);
    if (!others.length || bbox(others).cx > b.cx || bbox(others).x0 + 0.6 > b.x0 || Math.min(...others.map((o) => gap(o, s))) < 0.22) return true;
    dots.push({ type: 'dot', x: b.cx, y: b.cy });
    return false;
  });
  if (strokes.length === 1) {
    const b = bbox(strokes);
    if (Math.max(b.w, b.h) < 0.62 && len(strokes[0]) < 1.6) return [{ type: 'dot', x: b.cx, y: b.cy, strokes }, ...signs];
  }

  let res = beamed(strokes) || chord(strokes);
  if (!res) {
    // Berührende Striche gehören zusammen, dann von links nach rechts sortieren
    const atoms = [];
    for (const s of strokes) {
      const hit = atoms.filter((a) => a.some((o) => gap(o, s) < 0.16));
      const m = [...hit.flat(), s];
      for (const h of hit) atoms.splice(atoms.indexOf(h), 1);
      atoms.push(m);
    }
    atoms.sort((a, b) => bbox(a).cx - bbox(b).cx);
    let parts = partition(atoms);
    // Etwas Unlesbares aus mehreren Strichen: in Zeichenreihenfolge noch einmal versuchen
    parts = parts.flatMap((p) => (p.r[0].c === 'garbage' && p.st.length > 1 && p.st.length <= 12 ? (chord(p.st) ? [{ ready: chord(p.st) }] : partition(p.st.map((s) => [s]))) : [p]));
    res = parts.flatMap((p) => p.ready || [toSymbol(p.st, p.r)]);
  }
  // Punkte der nächstgelegenen Note links davon zuordnen
  for (const d of dots) {
    const c = res.filter((r) => (r.type === 'note' || r.type === 'rest') && r.x < d.x && d.x - r.x < 4).sort((a, b) => b.x - a.x)[0];
    if (c) c.dot = 1; else res.push(d);
  }
  for (const b of stacc) { const c = res.filter((r) => r.type === 'note').sort((p, q) => Math.abs(p.x - b.cx) - Math.abs(q.x - b.cx))[0]; if (c) c.stacc = true; }
  // Zeichen zuletzt, dann stehen die Noten schon da
  return [...res.sort((a, b) => a.x - b.x), ...signs];
}
