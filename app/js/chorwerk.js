// Hintergrundarbeit: rechnet gesungene Phrasen aus, damit die Partitur dabei flüssig bleibt
import { Voice, sing } from './singen.js';

let voice = null;
self.onmessage = ({ data }) => {
  if (data.db) { voice = new Voice(data.db); self.postMessage({}); return; }
  try {
    const r = sing(voice, data.phrase), d = r.data.slice();
    self.postMessage({ id: data.id, data: d, from: r.from }, [d.buffer]);
  } catch (e) { console.warn(e); self.postMessage({ id: data.id }); }
};
