// Hört dem Mikrofon zu und reicht die Töne in Stücken weiter, jeweils mit der genauen Zeit des ersten Werts.
// Liefert das Mikrofon kurz nichts, kommt Stille hinein, damit die Zeit weiterläuft.
class Horcher extends AudioWorkletProcessor {
  constructor() { super(); this.x = new Float32Array(1024); this.n = 0; this.t = 0; }
  process([input]) {
    const q = input[0], len = q ? q.length : 128;
    if (!this.n) this.t = currentTime;
    if (q) this.x.set(q, this.n); else this.x.fill(0, this.n, this.n + len);
    this.n += len;
    if (this.n >= this.x.length) { this.port.postMessage({ x: this.x.slice(), t: this.t }); this.n = 0; }
    return true;
  }
}
registerProcessor('horcher', Horcher);
