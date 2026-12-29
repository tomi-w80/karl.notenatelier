// Hintergrundarbeit: aus der ganzen Aufnahme Töne oder Trommelschläge machen, ohne dass die Oberfläche stockt
import { findHits, findNotes, to16k, track } from './summen.js';
self.onmessage = ({ data: { x, rate, drums } }) => {
  const y = to16k(x, rate);
  if (drums) { self.postMessage({ hits: findHits(y) }); return; }
  self.postMessage(findNotes(track(y)));
};
