// Läuft im Tonteil des Browsers und reicht die Mikrofontöne in kleinen Päckchen weiter. Nichts davon verlässt das Gerät.
class Horcher extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; this.t = 0; }
  process([input]) {
    const x = input[0];
    if (!x) return true;
    if (!this.n) this.t = currentTime;
    this.buf.set(x, this.n);
    this.n += x.length;
    if (this.n >= this.buf.length) { this.port.postMessage({ x: this.buf, t: this.t }); this.n = 0; }
    return true;
  }
}
registerProcessor('horcher', Horcher);
