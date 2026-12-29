// Künstlicher Laiensummer für die Tests: verstimmt, rutscht langsam weg, wackelt im Rhythmus, mit Vibrato und Rauschen.
// fest: summt zu einem Metronom, wird also nicht schneller oder langsamer
// wild: rutscht in Töne hinein, sackt am Ende ab, und die Lautstärke wackelt, so wie bei echten Stimmen (1 bis 1,6)
// lied: „Ton Schläge Ton Schläge …“ (Ton 0 = Pause)
export const LIEDER = {
  voegel: '60 1.5 64 .5 67 1 72 1 69 1 72 .5 69 .5 67 2 65 1.5 67 .5 64 1 60 1 62 2 60 2',
  freude: '66 1 66 1 67 1 69 1 69 1 67 1 66 1 64 1 62 1 62 1 64 1 66 1 66 1.5 64 .5 64 2 66 1 66 1 67 1 69 1 69 1 67 1 66 1 64 1 62 1 62 1 64 1 66 1 64 1.5 62 .5 62 2',
  walzer: '67 2 71 1 74 2 71 1 72 1 71 1 69 1 67 3 66 2 69 1 72 2 69 1 71 1 69 1 66 1 67 3',
};
const zufall = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
export function summ(lied, { bpm = 96, art = 'da', seed = 1, tief = 12, vorher = 0.5, fest = false, wild = 0 } = {}) {
  const r = zufall(seed), g = () => (r() + r() + r() - 1.5) / 0.75, a = lied.split(' ').map(Number), ev = [], SR = 16000, spb = 60 / bpm;
  let b = 0, t0 = vorher, was = 0, j = 0, ph = 0;
  for (let i = 0; i < a.length; i += 2) { if (a[i]) ev.push({ b, d: a[i + 1], m: a[i] }); b += a[i + 1]; }
  const ref = ev.map((e, i) => { t0 += (e.b - was) * spb * (1 + g() * (fest ? 0 : 0.03)); was = e.b; return { s: t0 + g() * 0.03, e: t0 + e.d * spb * 0.97, b: e.b, soll: e.m, m: e.m - tief + 0.3 + (0.5 * i) / ev.length + g() * 0.18 }; });
  const z = zufall(seed * 77 + 5), art2 = ref.map(() => ({ rein: z() < 0.7 ? 2.2 * wild * z() : 0, lang: 0.06 + 0.14 * wild * z(), raus: z() < 0.45 ? 2.2 * wild * z() : 0, sack: (z() - 0.5) * wild, wackel: 2.5 * wild * z(), tempo: 2 + 3 * z() }));
  const x = new Float32Array(Math.ceil((b * spb * 1.08 + vorher + 1.1) * SR)), weich = { da: 0.08, la: 0.42, mm: 0.5 }[art];
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    while (j < ref.length - 1 && t >= ref[j + 1].s) j++;
    const q = ref[j], ende = Math.min(q.e, ref[j + 1]?.s ?? 1e9);
    x[i] = (r() - 0.5) * 0.012;
    if (t < q.s || t > q.e + 0.03) continue;
    const w = art2[j], u = t - q.s, rutsch = wild ? -w.rein * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, u / w.lang))) - w.raus * Math.max(0, (t - ende + 0.12) / 0.12) ** 2 + w.sack * (u / (q.e - q.s) - 0.5) : 0;
    const m = q.m + rutsch - (wild ? 0 : 1.2) * Math.max(0, 1 - (t - q.s) / 0.06) + 0.25 * Math.sin(33 * t) * Math.min(1, Math.max(0, (t - q.s - 0.25) / 0.3)), f = 440 * 2 ** ((m - 69) / 12);
    ph += (2 * Math.PI * f) / SR;
    let env = weich + (1 - weich) * Math.min(1, (t - q.s) / 0.035), s = 0;
    if (wild) env *= 10 ** ((w.wackel * Math.sin(6.28 * w.tempo * t)) / 40);
    if (t > ende - 0.03) env *= Math.max(weich, (ende - t) / 0.03);
    for (let k = 1; k * f < 7000 && k < 20; k++) s += Math.sin(k * ph) * (art === 'mm' ? 1 / k ** 2.2 : (1 / k) * (1 / (1 + ((k * f - 600) / 500) ** 2) + 0.6 / (1 + ((k * f - 1200) / 600) ** 2) + 0.08));
    x[i] += 0.12 * s * env;
  }
  return { x, ref };
}
// „bum ts ka ts“: 36 Bassdrum, 38 Snare, 42 Hi-Hat, alle step Sekunden
export function beatbox(folge, { step = 0.3, seed = 1, vorher = 0.4 } = {}) {
  const r = zufall(seed), SR = 16000, x = new Float32Array(Math.ceil((folge.length * step + vorher + 0.6) * SR));
  for (let i = 0; i < x.length; i++) x[i] = (r() - 0.5) * 0.004;
  folge.forEach((m, k) => {
    const a = Math.round((vorher + k * step + (r() - 0.5) * 0.02) * SR), v = 0.7 + r() * 0.3;
    let z = 0, y = 0;
    for (let i = 0; i < SR * 0.13; i++) {
      const t = i / SR, w = (r() - 0.5) * 2;
      if (m === 36) { z += (2 * Math.PI * (70 + 90 * Math.exp(-t * 30))) / SR; x[a + i] += v * 0.5 * Math.sin(z) * Math.exp(-t * 26); continue; }
      const hell = w - z;
      z = w; y += (w - y) * 0.45;
      x[a + i] += v * 0.4 * (m === 42 ? hell * 0.5 * Math.exp(-t * 38) : y * 0.6 * Math.exp(-t * 22) + 0.12 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 30));
    }
  });
  return x;
}
// Als WAV mit 48 kHz, so wie ein Mikrofon liefert
export function wav(x) {
  const n = x.length * 3, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { const a = Math.floor(i / 3), f = (i % 3) / 3; b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(((x[a] || 0) * (1 - f) + (x[a + 1] || 0) * f) * 60000))), 44 + i * 2); }
  return b;
}
