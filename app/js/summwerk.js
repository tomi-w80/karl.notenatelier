// Hintergrundarbeit: aus der ganzen Aufnahme Töne oder Trommelschläge machen, ohne dass die Oberfläche stockt
import { findHits, findNotes, removeOwn, to16k, track } from './summen.js';
self.onmessage = ({ data: { x, own, cut = 0, rate, drums } }) => {
  let y = to16k(x, rate);
  if (own) y = removeOwn(y, to16k(own, rate));
  if (cut) y = y.slice(Math.round((cut / rate) * 16000));
  if (drums) { self.postMessage({ hits: findHits(y) }); return; }
  // Gleich mehrere Fassungen, von wenigen bis zu vielen Noten. Vorgeschlagen wird die mittlere.
  const T = track(y), sets = [];
  let level = 0;
  for (const fine of [-2, -1, 0, 1, 2]) {
    const F = findNotes(T, { fine }), same = sets.length && F.notes.length <= sets[sets.length - 1].notes.length;
    if (same && fine === 0) sets[sets.length - 1] = F; else if (!same) sets.push(F);
    if (fine === 0) level = sets.length - 1;
  }
  self.postMessage({ sets, level });
};
