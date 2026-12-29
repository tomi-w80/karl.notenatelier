// Notenzeilen auf einem Foto finden und gerade ziehen. Reine Rechnung ohne Browser, läuft im Hintergrund (blattwerk.js).
// Bild: { w, h, d } mit d = Helligkeit 0…255 (Uint8Array)

export const LINE = 12, HIGH = 240, MID = 123; // Streifen: 12 Punkte je Linienabstand, mittlere Linie bei 123

export function shrink({ w, h, d }, f) { // f ≤ 1, mittelt die Flächen
  const W = Math.max(1, Math.round(w * f)), H = Math.max(1, Math.round(h * f)), o = new Uint8Array(W * H), xs = new Int32Array(W + 1);
  if (W === w && H === h) return { w, h, d };
  for (let x = 0; x <= W; x++) xs[x] = Math.min(w, Math.round((x * w) / W));
  for (let y = 0; y < H; y++) {
    const a = Math.floor((y * h) / H), b = Math.max(a + 1, Math.floor(((y + 1) * h) / H));
    for (let x = 0; x < W; x++) {
      const l = xs[x], r = Math.max(l + 1, xs[x + 1]);
      let s = 0;
      for (let v = a; v < b; v++) for (let u = l, i = v * w + l; u < r; u++, i++) s += d[i];
      o[y * W + x] = s / ((b - a) * (r - l));
    }
  }
  return { w: W, h: H, d: o };
}
export function quarter({ w, h, d }, n) { // n Vierteldrehungen im Uhrzeigersinn
  n = ((n % 4) + 4) % 4;
  if (!n) return { w, h, d };
  const W = n % 2 ? h : w, H = n % 2 ? w : h, o = new Uint8Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = n === 1 ? d[(h - 1 - x) * w + y] : n === 2 ? d[(h - 1 - y) * w + w - 1 - x] : d[x * w + w - 1 - y];
  return { w: W, h: H, d: o };
}
export function turn({ w, h, d }, a) { // kleine Drehung, a im Bogenmaß
  if (!a) return { w, h, d };
  const c = Math.cos(a), s = Math.sin(a), o = new Uint8Array(w * h), mx = w / 2, my = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = Math.min(w - 1.001, Math.max(0, mx + (x - mx) * c - (y - my) * s)), v = Math.min(h - 1.001, Math.max(0, my + (x - mx) * s + (y - my) * c)), i = (v | 0) * w + (u | 0), p = u % 1, q = v % 1;
      o[y * w + x] = (d[i] * (1 - p) + d[i + 1] * p) * (1 - q) + (d[i + w] * (1 - p) + d[i + w + 1] * p) * q;
    }
  }
  return { w, h, d: o };
}

// Laufendes Fenster: Mittel (box) oder Größtes (most), waagerecht und senkrecht
function box(a, w, h, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length), n = 2 * r + 1, c = (v, m) => (v < 0 ? 0 : v > m ? m : v);
  for (let y = 0; y < h; y++) { let s = 0; const i = y * w; for (let k = -r; k <= r; k++) s += a[i + c(k, w - 1)]; for (let x = 0; x < w; x++) { t[i + x] = s / n; s += a[i + c(x + r + 1, w - 1)] - a[i + c(x - r, w - 1)]; } }
  const S = new Float64Array(w);
  for (let k = -r; k <= r; k++) for (let x = 0, i = c(k, h - 1) * w; x < w; x++) S[x] += t[i + x];
  for (let y = 0; y < h; y++) { const p = c(y + r + 1, h - 1) * w, m = c(y - r, h - 1) * w, i = y * w; for (let x = 0; x < w; x++) { o[i + x] = S[x] / n; S[x] += t[p + x] - t[m + x]; } }
  return o;
}
function most(a, w, h, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let u = Math.max(0, x - r), i = y * w + u, e = Math.min(w - 1, x + r); u <= e; u++, i++) if (a[i] > m) m = a[i]; t[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let v = Math.max(0, y - r), i = v * w + x, e = Math.min(h - 1, y + r); v <= e; v++, i += w) if (t[i] > m) m = t[i]; o[y * w + x] = m; }
  return o;
}
// Licht ausgleichen: Papier → 0, Tinte → 1. k: so grob wird das Papier geschätzt
export function ink(a, w, h, k = 4) {
  const W = Math.max(1, Math.floor(w / k)), H = Math.max(1, Math.floor(h / k)), s = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let q = 0; const y0 = Math.floor((y * h) / H), x0 = Math.floor((x * w) / W); for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) q += a[(y0 + v) * w + x0 + u]; s[y * W + x] = q / (k * k); }
  const bg = box(most(s, W, H, 4), W, H, 4), o = new Float32Array(w * h), all = [];
  for (let y = 0; y < h; y++) {
    const v = Math.min(H - 1, Math.max(0, ((y + 0.5) * H) / h - 0.5)), v0 = Math.min(H - 1, v | 0), v1 = Math.min(H - 1, v0 + 1), q = v - v0;
    for (let x = 0; x < w; x++) {
      const u = Math.min(W - 1, Math.max(0, ((x + 0.5) * W) / w - 0.5)), u0 = u | 0, u1 = Math.min(W - 1, u0 + 1), p = u - u0, b = (bg[v0 * W + u0] * (1 - p) + bg[v0 * W + u1] * p) * (1 - q) + (bg[v1 * W + u0] * (1 - p) + bg[v1 * W + u1] * p) * q, i = y * w + x;
      const e = Math.min(1, Math.max(0, 1 - a[i] / Math.max(b, 12.75)));
      o[i] = e;
      if (i % 7 === 0) all.push(e);
    }
  }
  const S = Float32Array.from(all).sort(), n = Math.max(1, Math.floor(S.length / 50));
  let m = 0;
  for (let i = S.length - n; i < S.length; i++) m += S[i];
  m = Math.max(m / n, 0.25);
  for (let i = 0; i < o.length; i++) o[i] = Math.min(1.2, o[i] / m);
  return o;
}

// Linienabstand: Wie weit ist es senkrecht von einer dünnen Linie zur nächsten? Dazu, wie kräftig die Linien gedruckt sind.
function along(I, w, h, across, r = 4) {
  const o = new Float32Array(I.length), A = across ? w : h, B = across ? h : w, p = across ? w : 1, l = across ? 1 : w;
  for (let k = 0; k < A; k++) { let q = 0; const i = k * l; for (let j = 0; j < Math.min(B, 2 * r + 1); j++) q += I[i + j * p]; for (let j = 0; j < B; j++) { o[i + j * p] = q / (2 * r + 1); if (j >= r && j + r + 1 < B) q += I[i + (j + r + 1) * p] - I[i + (j - r) * p]; } }
  return o;
}
function gaps(I, w, h, across = false) {
  I = along(I, w, h, across); // erst längs verwischen: Linien bleiben, Rauschen verschwindet
  const H = new Float64Array(140), A = across ? h : w, B = across ? w : h, m = box(I, w, h, 11), runs = [];
  for (let x = 1; x < A - 1; x += 3) {
    let last = -1, start = -1, top = 0, was = 0;
    for (let y = 0; y < B; y++) {
      const i = across ? x * w + y : y * w + x, v = I[i], on = v > m[i] + 0.06;
      if (on) { if (start < 0) { start = y; top = 0; } if (v > top) top = v; } else if (start >= 0) {
        const t = y - start, c = (y + start) / 2;
        if (last >= 0 && t < 12) { const g = c - last; if (g < 139 && g > t * 2) { const k = g | 0; H[k] += 1 - (g % 1); H[k + 1] += g % 1; runs.push(g, Math.min(top, was)); } }
        last = t < 12 ? c : -1; start = -1; was = top;
      }
    }
  }
  let best = 0, s = 0;
  for (let i = 5; i < 138; i++) { const v = (H[i - 1] * 0.7 + H[i] + H[i + 1] * 0.7) * Math.min(1, i / 11) ** 1.5; if (v > best) { best = v; s = (H[i - 1] * (i - 1) * 0.7 + H[i] * i + H[i + 1] * (i + 1) * 0.7) / (H[i - 1] * 0.7 + H[i] + H[i + 1] * 0.7); } }
  const L = [];
  for (let i = 0; i < runs.length; i += 2) if (Math.abs(runs[i] - s) < 1.6) L.push(runs[i + 1]);
  L.sort((a, b) => a - b);
  return { s, n: best / (A * B), level: Math.max(0.08, L[L.length >> 1] || 1) };
}
// Nur Linien bleiben übrig: heller als die Nachbarschaft einen halben Abstand darüber und darunter zählt nicht. Eine gedruckte Linie → 1
function onlyLines(I, w, h, s, level) {
  const o = new Float32Array(w * h), a = Math.round(s * 0.5);
  for (let y = 0; y < h; y++) {
    const u = Math.max(0, y - a) * w, d = Math.min(h - 1, y + a) * w, i = y * w;
    for (let x = 0; x < w; x++) { const v = (I[i + x] - (I[u + x] + I[d + x]) * 0.5) / (level * 0.8); o[i + x] = v > 1 ? 1 : v < -1 ? -1 : v; }
  }
  return o;
}
function skew(I, w, h) { // Wie schief liegt das Blatt? Die Linien sollen waagerecht sein.
  let best = -1, at = 0;
  const try_ = (a) => {
    const t = Math.tan(a), P = new Float64Array(h), N = new Float64Array(h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 3) { const v = Math.round(y - (x - w / 2) * t); if (v >= 0 && v < h) { P[v] += I[y * w + x]; N[v]++; } }
    let q = 0;
    for (let y = 1; y < h; y++) if (N[y] > 20 && N[y - 1] > 20) q += (P[y] / N[y] - P[y - 1] / N[y - 1]) ** 2;
    if (q > best) { best = q; at = a; }
  };
  for (let g = -24; g <= 24; g++) try_((g * Math.PI) / 180);
  const m = at;
  for (let g = -4; g <= 4; g++) try_(m + (g * 0.2 * Math.PI) / 180);
  return at;
}

// Alle Notenzeilen: [{ x0, x1, y(x), s(x) }] in Bildpunkten
export function findStaves(I, w, h, s0, level) {
  const E = onlyLines(I, w, h, s0, level);
  const step = Math.max(2, Math.round(s0)), cw = Math.max(3, Math.round(s0 * 1.6)), N = Math.floor((w - cw) / step) + 1;
  if (N < 6) return [];
  const F = [0.84, 0.88, 0.92, 0.96, 1, 1.04, 1.08, 1.13, 1.18], sc = Array.from({ length: N }, () => new Float32Array(h)), fi = Array.from({ length: N }, () => new Uint8Array(h));
  const P = new Float32Array(h), M = new Float32Array(h), L = new Float32Array(5);
  for (let c = 0; c < N; c++) {
    const x = c * step;
    for (let y = 0; y < h; y++) { let q = 0; for (let u = 0, i = y * w + x; u < cw; u++, i++) q += E[i]; P[y] = q / cw; }
    for (let y = 1; y < h - 1; y++) M[y] = Math.max(P[y - 1], P[y], P[y + 1]);
    F.forEach((f, k) => {
      const s = s0 * f, a = Math.ceil(s * 3.6), S = sc[c], K = fi[c];
      for (let y = a; y < h - a; y++) {
        for (let i = 0; i < 5; i++) L[i] = M[Math.round(y + (i - 2) * s)];
        const lo = Math.min(L[0], L[1], L[2], L[3], L[4]), sum = L[0] + L[1] + L[2] + L[3] + L[4], out = Math.max(0, M[Math.round(y - 3 * s)]) + Math.max(0, M[Math.round(y + 3 * s)]), v = sum * 0.15 + lo * 0.25 - out * 0.12 - Math.abs(f - 1) * 0.1;
        if (v > S[y]) { S[y] = v; K[y] = k; }
      }
    });
  }
  const seeds = [];
  for (let c = 0; c < N; c++) for (let y = 2; y < h - 2; y++) { const v = sc[c][y]; if (v > 0.45 && v >= sc[c][y - 1] && v > sc[c][y + 1]) seeds.push([v, c, y]); }
  seeds.sort((a, b) => b[0] - a[0]);
  const used = Array.from({ length: N }, () => []), out = [], R = Math.max(1, Math.round(s0 * 0.42));
  const free = (c, y) => used[c].every((u) => Math.abs(u - y) > s0 * 4.2);
  for (const [, c0, y0] of seeds) {
    if (!free(c0, y0)) continue;
    const T = new Map([[c0, [y0, sc[c0][y0], F[fi[c0][y0]]]]]);
    for (const dir of [1, -1]) {
      let y = y0, sl = 0, miss = 0;
      for (let c = c0 + dir; c >= 0 && c < N && miss < 10; c += dir) {
        const e = y + sl;
        let b = -1, at = e;
        for (let v = Math.max(0, Math.round(e) - R), m = Math.min(h - 1, Math.round(e) + R); v <= m; v++) { const q = sc[c][v] - (Math.abs(v - e) / s0) * 0.35; if (sc[c][v] > 0 && q > b) { b = q; at = v; } }
        const ok = b > 0.3 && free(c, at);
        if (ok) { sl += (at - y - sl) * 0.12; y = at; miss = 0; T.set(c, [at, sc[c][at], F[fi[c][at]]]); } else { y = e; miss++; }
      }
    }
    const cs = [...T.keys()].sort((a, b) => a - b), good = cs.reduce((n, c) => n + T.get(c)[1], 0) / cs.length;
    for (const c of cs) used[c].push(T.get(c)[0]);
    if (cs.length < 8 || cs.length < (cs[cs.length - 1] - cs[0]) * 0.45 || good < 0.45) continue;
    // Glätten: in jedem Abschnitt eine Gerade durch die Nachbarn
    const pts = cs.map((c) => [c * step + cw / 2, ...T.get(c)]), mean = pts.reduce((n, p) => n + p[3] * p[1 + 1], 0) / pts.reduce((n, p) => n + p[2], 0);
    const X = pts.map((p) => p[0]), Y = [], Z = [];
    const fit = (i, r, col, xq) => { let n = 0, a = 0, b = 0, q = 0, z = 0; for (let j = Math.max(0, i - r); j <= Math.min(pts.length - 1, i + r); j++) { const p = pts[j], g = p[2], x = p[0] - xq; n += g; a += g * x; b += g * p[col]; q += g * x * x; z += g * x * p[col]; } const D = n * q - a * a; return D > 1e-6 ? (b * q - a * z) / D : b / n; };
    pts.forEach((p, i) => { Y.push(fit(i, 5, 1, p[0])); Z.push(s0 * (mean * 0.3 + 0.7 * fit(i, 25, 3, p[0]))); });
    const at = (A) => (x) => { let i = 0, j = X.length - 1; if (x <= X[0]) return A === Y ? Y[0] + ((x - X[0]) * (Y[Math.min(6, j)] - Y[0])) / (X[Math.min(6, j)] - X[0]) : A[0]; if (x >= X[j]) return A === Y ? Y[j] + ((x - X[j]) * (Y[j] - Y[Math.max(0, j - 6)])) / (X[j] - X[Math.max(0, j - 6)]) : A[j]; while (j - i > 1) { const m = (i + j) >> 1; if (X[m] <= x) i = m; else j = m; } return A[i] + ((A[j] - A[i]) * (x - X[i])) / (X[j] - X[i]); };
    out.push({ x0: X[0] - cw / 2, x1: X[X.length - 1] + cw / 2, y: at(Y), s: at(Z), good });
  }
  out.sort((a, b) => a.y((a.x0 + a.x1) / 2) - b.y((b.x0 + b.x1) / 2));
  return out;
}

// Auf welligem Papier reißt eine Zeile manchmal in zwei Stücke. Liegt das nächste genau in der Verlängerung, gehören sie zusammen.
export function mend(l) {
  l = [...l];
  for (let again = true; again;) {
    again = false;
    for (const a of l) {
      const s = a.s(a.x1), b = l.filter((q) => q !== a && q.x0 > a.x1 - s * 4 && q.x0 < a.x1 + s * 14 && q.x1 > a.x1 + s * 3).map((q) => {
        const lean = (z, x, d) => (z.y(x) - z.y(x - d)) / d, m = (a.x1 + q.x0) / 2, far = Math.abs(a.y(a.x1) + lean(a, a.x1, s * 6) * (m - a.x1) - q.y(q.x0) + lean(q, q.x0 + s * 6, s * 6) * (q.x0 - m));
        return { q, far: Math.min(far, Math.abs(a.y(a.x1) - q.y(q.x0))) };
      }).filter((c) => c.far < s * 1.4 && Math.abs(c.q.s(c.q.x0) / s - 1) < 0.2).sort((x, y) => x.far - y.far)[0]?.q;
      if (!b) continue;
      const x0 = Math.min(a.x1, b.x0 - 1), x1 = Math.max(b.x0, x0 + 1), mix = (f) => (x) => (x <= x0 ? a[f](x) : x >= x1 ? b[f](x) : a[f](x0) + ((b[f](x1) - a[f](x0)) * (x - x0)) / (x1 - x0));
      l = l.filter((q) => q !== a && q !== b);
      l.push({ x0: a.x0, x1: b.x1, y: mix('y'), s: mix('s'), good: Math.min(a.good, b.good) });
      again = true;
      break;
    }
  }
  const mid = (z) => z.y((z.x0 + z.x1) / 2);
  return l.sort((a, b) => mid(a) - mid(b));
}

// Eine Zeile als gerader Streifen (Papier 0, Tinte 1), dazu wohin jede Spalte im Bild gehört
export function strip(im, Z, pad = 2) {
  const mid = (Z.x0 + Z.x1) / 2, s = Z.s(mid), half = s / LINE > 1.5 ? 2 : 1, src = half > 1 ? shrink(im, 1 / half) : im, k = 1 / half, xs = [];
  for (let x = Z.x0 - pad * s; x < Z.x1 + pad * s && xs.length < 6000; x += Z.s(x) / LINE) xs.push(x);
  const w = Math.ceil(xs.length / 6) * 6, a = new Float32Array(w * HIGH).fill(255), { w: W, h: H, d } = src;
  while (xs.length < w) xs.push(xs[xs.length - 1] + s / LINE);
  xs.forEach((x, i) => {
    const y = Z.y(x), q = Z.s(x) / LINE, t = (Z.y(x + s) - Z.y(x - s)) / (2 * s);
    for (let v = 0; v < HIGH; v++) {
      const o = (v - MID) * q, X = Math.min(W - 1.001, Math.max(0, (x - o * t) * k)), Y = Math.min(H - 1.001, Math.max(0, (y + o) * k)), j = (Y | 0) * W + (X | 0), p = X % 1, r = Y % 1;
      a[v * w + i] = (d[j] * (1 - p) + d[j + 1] * p) * (1 - r) + (d[j + W] * (1 - p) + d[j + W + 1] * p) * r;
    }
  });
  return { w, h: HIGH, a: ink(a, w, HIGH), xs };
}

// Ein ganzes Foto: aufrichten und alle Zeilen suchen
export function findPage(im) {
  const f = Math.min(1, 2600 / Math.max(im.w, im.h));
  im = shrink(im, f);
  let I = ink(im.d, im.w, im.h, 6), q = 0;
  const up = gaps(I, im.w, im.h), side = gaps(I, im.w, im.h, true);
  if (side.n > up.n * 1.6) { im = quarter(im, 1); I = ink(im.d, im.w, im.h, 6); q = 1; }
  const g = Math.min(1, 900 / im.w), S = shrink(im, g), a = skew(ink(S.d, S.w, S.h, 4), S.w, S.h);
  if (Math.abs(a) > 0.005) { im = turn(im, a); I = ink(im.d, im.w, im.h, 6); }
  const { s, level } = gaps(I, im.w, im.h);
  if (!s) return { im, staves: [], s, q, a, f };
  let staves = findStaves(I, im.w, im.h, s, level);
  // Andere Größe als gedacht? Mit dem gemessenen Abstand noch einmal
  if (!staves.length) for (const k of [0.5, 2, 0.75, 1.4]) { staves = findStaves(I, im.w, im.h, s * k, level); if (staves.length) break; }
  staves = mend(staves);
  const L = staves.map((z) => z.x1 - z.x0).sort((x, y) => x - y)[Math.floor(staves.length * 0.7)] || 0;
  staves = staves.filter((z) => z.x1 - z.x0 > L * 0.16);
  return { im, I, staves, s, q, a, f, level };
}
