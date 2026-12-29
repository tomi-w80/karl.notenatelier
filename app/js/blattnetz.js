// Kleines Netz, das Notenzeichen auf einem Streifen findet. Reine Rechnung ohne Browser.
// Aufbau und Training: tools/noten/. Gewichte: blattgewichte.js
export function openNet(j) {
  const bin = atob(j.data), b = new Int8Array(bin.length);
  for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i);
  let at = 0;
  const F = new Float32Array(Uint8Array.from(atob(j.f), (c) => c.charCodeAt(0)).buffer);
  let fa = 0;
  // Jede Ausgabe hat einen eigenen Maßstab
  const take = (rows, cols) => { const w = new Float32Array(rows * cols); for (let r = 0; r < rows; r++) { const s = F[fa++]; for (let c = 0; c < cols; c++) w[r * cols + c] = b[at++] * s; } return w; };
  const bias = (n) => F.slice(fa, (fa += n));
  return { ...j, layers: j.layers.map((l) => (l.k === 'c' ? { ...l, w: take(l.b, l.a * l.n * l.n), q: bias(l.b) } : l.k === 'o' ? { ...l, w: take(l.b, l.a), q: bias(l.b) } : { ...l, dw: take(l.a, l.n * l.n), w: take(l.b, l.a), q: bias(l.b) })) };
}
const relu = (a) => { for (let i = 0; i < a.length; i++) if (a[i] < 0) a[i] = 0; return a; };
function conv(x, C, H, W, { w, q, b, n, st, p }) { // gewöhnliche Faltung (nur die erste Schicht)
  const h = Math.floor((H + 2 * p - n) / st) + 1, v = Math.floor((W + 2 * p - n) / st) + 1, o = new Float32Array(b * h * v);
  for (let k = 0; k < b; k++) {
    for (let y = 0; y < h; y++) {
      const O = (k * h + y) * v;
      for (let u = 0; u < v; u++) o[O + u] = q[k];
      for (let c = 0; c < C; c++) for (let j = 0; j < n; j++) {
        const Y = y * st + j - p;
        if (Y < 0 || Y >= H) continue;
        for (let i = 0; i < n; i++) { const g = w[(k * C + c) * n * n + j * n + i], I = (c * H + Y) * W + i - p, a = Math.max(0, Math.ceil((p - i) / st)), e = Math.min(v, Math.floor((W - 1 + p - i) / st) + 1); for (let u = a, z = I + a * st; u < e; u++, z += st) o[O + u] += g * x[z]; }
      }
    }
  }
  return [o, b, h, v];
}
function deep(x, C, H, W, { dw, n, st, d, p }) { // jede Ebene für sich
  const h = Math.floor((H + 2 * p - d * (n - 1) - 1) / st) + 1, v = Math.floor((W + 2 * p - d * (n - 1) - 1) / st) + 1, o = new Float32Array(C * h * v);
  for (let c = 0; c < C; c++) for (let y = 0; y < h; y++) {
    const O = (c * h + y) * v;
    for (let j = 0; j < n; j++) {
      const Y = y * st + j * d - p;
      if (Y < 0 || Y >= H) continue;
      for (let i = 0; i < n; i++) { const g = dw[c * n * n + j * n + i], s = i * d - p, I = (c * H + Y) * W + s, a = Math.max(0, Math.ceil(-s / st)), e = Math.min(v, Math.floor((W - 1 - s) / st) + 1); for (let u = a, z = I + a * st; u < e; u++, z += st) o[O + u] += g * x[z]; }
    }
  }
  return [o, C, h, v];
}
function mixIn(x, C, N, b, w, q) { // Ebenen mischen, immer vier auf einmal, in kleinen Stücken für den schnellen Speicher
  const o = new Float32Array(b * N), S = 512;
  for (let s = 0; s < N; s += S) {
    const e = Math.min(N, s + S);
    for (let k = 0; k < b; k++) {
      const O = k * N, Q = q[k];
      for (let i = s; i < e; i++) o[O + i] = Q;
      for (let c = 0; c < C; c += 4) {
        const W = k * C + c, g = w[W], h = w[W + 1], m = w[W + 2], n = w[W + 3], A = c * N, B = A + N, D = B + N, E = D + N;
        for (let i = s; i < e; i++) o[O + i] += g * x[A + i] + h * x[B + i] + m * x[D + i] + n * x[E + i];
      }
    }
  }
  return o;
}
export function run(net, a, H, W) { // → { p, c, h, w }: Werte vor der letzten Kurve
  let x = a, C = 1, h = H, w = W;
  for (const l of net.layers) {
    if (l.k === 'c') { [x, C, h, w] = conv(x, C, h, w, l); relu(x); } else if (l.k === 'o') { x = mixIn(x, C, h * w, l.b, l.w, l.q); C = l.b; } else {
      const y = x;
      [x, C, h, w] = deep(x, C, h, w, l);
      x = relu(mixIn(x, C, h * w, l.b, l.w, l.q)); C = l.b;
      if (l.r) for (let i = 0; i < x.length; i++) x[i] += y[i];
    }
  }
  return { p: x, c: C, h, w };
}
