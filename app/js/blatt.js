// Der ganze Weg vom Foto zum Lied: Zeilen finden, Zeichen lesen, Takte bauen. Reine Rechnung ohne Browser.
import { HIGH, LINE, findPage, quarter, strip } from './zeilen.js';
import { run } from './blattnetz.js';
import { place, symbols } from './lesen.js';

const read = (net, im, Z) => { const T = strip(im, Z), S = symbols(run(net, T.a, HIGH, T.w), net.classes, net.attrs), m = (Z.x0 + Z.x1) / 2; return { S, page: place({ xs: T.xs, x1: Z.x1 }), xs: Float32Array.from(T.xs), x0: Z.x0, x1: Z.x1, y: Z.y(m), y0: Z.y(Z.x0), y1: Z.y(Z.x1), s: Z.s(m), Z }; };
const worth = (S) => S.reduce((n, s) => n + (s.g === 3 && s.p > 0.5 ? 3 : s.g === 0 && s.p > 0.5 ? 0.3 : s.g === 4 && s.p > 0.5 ? 0.3 : 0), 0);

// Gehören zwei Zeilen zusammen? Dann verbindet sie links ein durchgehender Strich, mit Papier auf beiden Seiten (sonst ist es der Blattrand)
function linked(P, a, b) {
  const { I, im } = P, s = (a.s(a.x0) + b.s(b.x0)) / 2, x0 = Math.max(a.x0, b.x0), gap = b.y(x0) - a.y(x0);
  if (gap > s * 24 || Math.abs(a.x0 - b.x0) > s * 6) return false;
  let best = 0;
  const light = (u, y, k) => { let m = 0; for (let q = 0.6; q <= 2; q += 0.35) { const x = Math.round(u + k * q * s); if (x >= 0 && x < im.w) m = Math.max(m, im.d[y * im.w + x]); } return m || 255; };
  for (let x = Math.max(0, Math.round(Math.min(a.x0, b.x0) - 2.5 * s)); x < Math.min(im.w, x0 + 3 * s); x++) {
    const y0 = Math.round(a.y(x) + s * 1.6), y1 = Math.round(b.y(x) - s * 1.6);
    for (const t of [-0.06, -0.03, 0, 0.03, 0.06]) { let n = 0, k = 0, edge = 0; for (let y = y0; y < y1; y++) { const u = Math.round(x + (y - y0) * t); if (u < 1 || u >= im.w - 1) continue; k++; const i = y * im.w + u; if (Math.max(I[i - 1], I[i], I[i + 1]) > Math.max(0.12, P.level * 0.55)) n++; if (y % 4 === 0 && light(u, y, -1) < light(u, y, 1) * 0.72) edge += 4; } if (k && edge < k * 0.4 && n / k > best) best = n / k; }
  }
  return best > 0.9;
}

export function readPage(im, net, tell = () => {}) {
  const small = Math.max(im.w, im.h) < 500;
  let P = findPage(im);
  if (!P.staves.length) return { P, systems: [], why: small ? 'klein' : 'nichts' };
  tell({ found: P.staves.length });
  // Steht das Blatt auf dem Kopf? Dann fehlt vorn der Schlüssel, und andersherum steht er da
  const clef = (Q) => [...Q.staves].sort((a, b) => b.x1 - b.x0 - a.x1 + a.x0).slice(0, 2).reduce((n, Z) => n + read(net, Q.im, Z).S.reduce((m, s) => (s.g === 3 && s.x < 8 * LINE ? Math.max(m, s.p) : m), 0), 0) / Math.min(2, Q.staves.length), up = clef(P);
  if (up < 0.5) { const Q = findPage(quarter(quarter(P.im, 1), 1)); if (Q.staves.length && clef(Q) > up + 0.15) P = Q; }
  const rows = [];
  P.staves.forEach((Z, i) => { rows.push(read(net, P.im, Z)); tell({ done: i + 1, of: P.staves.length }); });
  const good = rows.filter((r) => r.S.some((s) => s.g < 2 && s.p > 0.4) && worth(r.S) > 0.6), systems = [];
  // Zwischen zwei Zeilen: Was beide gesehen haben, gehört der näheren
  const at = (r, q) => { const x = r.page(q.x), m = (x - r.x0) / (r.x1 - r.x0 || 1); return [x, r.y0 + (r.y1 - r.y0) * m + ((q.r - 20) / 2) * r.s]; };
  good.forEach((b, i) => {
    const a = good[i - 1];
    if (!a || b.y - a.y > (a.s + b.s) * 14) return;
    for (const q of b.S) if (q.g < 3 && q.r < 17) { const [x, y] = at(b, q), o = a.S.find((z) => z.g === q.g && z.r > 21 && !z.off && (([u, v]) => Math.abs(u - x) < a.s * 0.6 && Math.abs(v - y) < a.s * 0.75)(at(a, z))); if (o) (20 - q.r > o.r - 20 ? q : o).off = true; }
  });
  for (const r of good) r.S = r.S.filter((q) => !q.off);
  good.forEach((r, i) => { if (i && linked(P, good[i - 1].Z, r.Z)) systems[systems.length - 1].push(r); else systems.push([r]); });
  if (!systems.length) return { P, systems, why: small || P.s < 5 ? 'klein' : 'nichts' };
  for (const s of systems) for (const q of s) { delete q.Z; delete q.page; } // damit alles aus dem Hintergrund zurückgeschickt werden kann
  return { P, systems };
}
