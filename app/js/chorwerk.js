// Hintergrundarbeit: rechnet gesungene Phrasen aus, damit die Partitur dabei flüssig bleibt
import { Voice, Throats, sing } from './singen.js';

let voice = null, throats = null;
self.onmessage = ({ data }) => {
  if (data.db) { voice = new Voice(data.db); if (data.throats) throats = new Throats(data.throats); self.postMessage({}); return; }
  try {
    const r = sing(voice, data.phrase, throats), d = r.data.map((x) => x.slice());
    self.postMessage({ id: data.id, data: d, from: r.from }, d.map((x) => x.buffer));
  } catch (e) { console.warn(e); self.postMessage({ id: data.id }); }
};
