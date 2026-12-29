// Hintergrundarbeit: ein Foto lesen, ohne dass die Oberfläche stockt.
import { readPage } from './blatt.js';
import { openNet } from './blattnetz.js';
import data from './blattgewichte.js';
let net = null;
self.onmessage = ({ data: im }) => {
  net ||= openNet(data);
  try {
    const { P, systems, why } = readPage(im, net, (t) => self.postMessage(t));
    const lines = P.staves.map((z) => { const p = []; for (let i = 0; i <= 24; i++) { const x = z.x0 + ((z.x1 - z.x0) * i) / 24; p.push(x, z.y(x)); } return { p, s: z.s((z.x0 + z.x1) / 2) }; });
    self.postMessage({ page: P.im, lines, systems, why });
  } catch (e) { self.postMessage({ why: 'fehler', text: String(e?.message || e) }); }
};
