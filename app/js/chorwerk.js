// Hintergrundarbeit: rechnet gesungene Phrasen aus, damit die Partitur dabei flüssig bleibt
import { Singers, Voice, sing } from './singen.js';

let voice = null, singers = null;
self.onmessage = ({ data }) => {
  if (data.db) { voice = new Voice(data.db); singers = new Singers(data.singers); self.postMessage({}); return; }
  try {
    const r = sing(voice, singers, data.phrase), d = r.data.map((x) => x.slice());
    self.postMessage({ id: data.id, data: d, from: r.from }, d.map((x) => x.buffer));
  } catch (e) { console.warn(e); self.postMessage({ id: data.id }); }
};
