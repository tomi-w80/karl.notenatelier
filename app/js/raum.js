// Räume: berechnet den Nachhall von Tonstudio bis Kathedrale. Jeder Raum hat frühe Rückwürfe (Wände in der Nähe)
// und einen langen Nachhall, der in tiefen Lagen länger steht als in hohen. Alles ohne Aufnahmen, nur gerechnet.

// t: Nachhallzeit in s für [tief, mittel, hoch, sehr hoch] · size: Länge, Breite, Höhe in m · pre: Verzögerung bis zum Nachhall in s
// late: Stärke des Nachhalls · early: Stärke der frühen Rückwürfe · grow: so lange baut sich der Hall auf
export const ROOMS = {
  studio: { name: 'Tonstudio', info: 'trocken und nah', t: [0.42, 0.36, 0.3, 0.22], size: [7, 5, 3.2], pre: 0.004, late: 0.34, early: 0.34, grow: 0.004 },
  saal: { name: 'Konzertsaal', info: 'warm und klar', t: [2.3, 2.0, 1.55, 0.9], size: [38, 21, 16], pre: 0.022, late: 1, early: 0.62, grow: 0.03 },
  oper: { name: 'Opernhaus', info: 'deutlich, wenig Hall', t: [1.55, 1.3, 1.05, 0.65], size: [28, 22, 18], pre: 0.016, late: 0.72, early: 0.6, grow: 0.02 },
  kirche: { name: 'Kirche', info: 'hell und weit', t: [3.6, 3.4, 2.4, 1.2], size: [45, 18, 15], pre: 0.03, late: 1.3, early: 0.55, grow: 0.05 },
  dom: { name: 'Kathedrale', info: 'sehr lang und groß', t: [7.4, 6.4, 3.8, 1.6], size: [95, 34, 32], pre: 0.05, late: 1.65, early: 0.4, grow: 0.1 },
};
export const ROOM = 'saal';

const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Nachhall als zwei Kanäle. Rauschen, in vier Lagen geteilt, jede klingt verschieden schnell aus.
export function lateIR(id, sr) {
  const R = ROOMS[id] || ROOMS[ROOM], pre = Math.floor(R.pre * sr), len = pre + Math.floor(Math.max(...R.t) * 1.02 * sr), split = [260, 1500, 5200], out = [];
  for (let c = 0; c < 2; c++) {
    const d = new Float32Array(len), r = rng(77 + c * 1013), k = split.map((f) => 1 - Math.exp((-2 * Math.PI * f) / sr)), lp = [0, 0, 0], lq = [0, 0, 0];
    const fall = R.t.map((t) => Math.exp(-6.91 / (t * sr))), amp = [1.25, 1, 0.8, 0.5], grow = Math.max(1, R.grow * sr);
    let e = 0;
    for (let i = pre; i < len; i++) {
      const x = r() * 2 - 1, n = i - pre, up = n < grow ? n / grow : 1;
      let y = 0, last = 0;
      for (let b = 0; b < 4; b++) {
        let v = x;
        if (b < 3) { lp[b] += k[b] * (x - lp[b]); lq[b] += k[b] * (lp[b] - lq[b]); v = lq[b]; }
        y += (v - last) * amp[b]; last = v; amp[b] *= fall[b];
      }
      d[i] = y * up; e += d[i] * d[i];
    }
    const g = R.late / Math.sqrt(e), cut = Math.floor(len * 0.08); // gleiche Gesamtstärke in jedem Raum, danach R.late
    for (let i = pre; i < len; i++) d[i] *= g * (i > len - cut ? (len - i) / cut : 1);
    out.push(d);
  }
  return out;
}
// Frühe Rückwürfe an Wänden, Decke und Boden: gespiegelte Schallquellen in einem Quader
export function earlyIR(id, sr) {
  const R = ROOMS[id] || ROOMS[ROOM], [L, W, H] = R.size, src = [L * 0.2, W * 0.46, 1.4], ear = [L * 0.45, W * 0.5, 1.7], taps = [], c = 343, dir = Math.hypot(...src.map((v, i) => v - ear[i]));
  for (let x = -1; x <= 1; x++) for (let y = -2; y <= 2; y++) for (let z = -1; z <= 1; z++) for (let m = 1; m < 8; m++) {
    const p = [src[0] * (m & 1 ? -1 : 1) + 2 * x * L, src[1] * (m & 2 ? -1 : 1) + 2 * y * W, src[2] * (m & 4 ? -1 : 1) + 2 * z * H], v = p.map((q, i) => q - ear[i]), dist = Math.hypot(...v);
    const bounces = Math.abs(2 * x - (m & 1)) + Math.abs(2 * y - ((m >> 1) & 1)) + Math.abs(2 * z - ((m >> 2) & 1)), t = (dist - dir) / c;
    if (t > 0.002 && t < 0.13) taps.push([t, (dir / dist) * 0.78 ** bounces, v[1] / dist]);
  }
  taps.sort((a, b) => b[1] - a[1]);
  const len = Math.floor(0.14 * sr), out = [new Float32Array(len), new Float32Array(len)];
  let e = 0;
  for (const [t, a, side] of taps.slice(0, 26)) for (let ch = 0; ch < 2; ch++) {
    const s = ch ? side : -side, at = t * sr + (1 - s) * 0.00032 * sr, g = a * Math.sqrt(0.5 + 0.42 * s);
    for (let i = 0, w = 1; i < 14; i++, w *= 0.62) { const j = Math.floor(at) + i; if (j < len) out[ch][j] += g * w * 0.38; } // Wände schlucken Höhen
  }
  for (const d of out) for (const v of d) e += v * v;
  const g = R.early / Math.sqrt(e / 2 || 1);
  for (const d of out) for (let i = 0; i < d.length; i++) d[i] *= g;
  return out;
}
const cache = new Map();
export function impulse(ctx, id, kind) {
  const key = `${id}/${kind}/${ctx.sampleRate}`;
  if (!cache.has(key)) cache.set(key, (kind === 'late' ? lateIR : earlyIR)(id, ctx.sampleRate));
  const d = cache.get(key), b = ctx.createBuffer(2, d[0].length, ctx.sampleRate);
  d.forEach((x, i) => b.getChannelData(i).set(x));
  return b;
}
