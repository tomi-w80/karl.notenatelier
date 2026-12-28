// Hintergrundarbeit: rechnet gesungene Phrasen aus, damit die Partitur dabei flüssig bleibt
import { singer } from './klar.js';

let one = null;
self.onmessage = ({ data }) => {
  if (data.singers) { one = singer(data.db, data.singers); self.postMessage({}); return; }
  try {
    const r = one(data.phrase), a = r.data[0].slice(), d = r.data[1] === r.data[0] ? [a, a] : [a, r.data[1].slice()];
    self.postMessage({ id: data.id, data: d, from: r.from }, [...new Set(d.map((x) => x.buffer))]);
  } catch (e) { console.warn(e); self.postMessage({ id: data.id }); }
};
