// Hintergrundarbeit: aus der ganzen Aufnahme Töne oder Trommelschläge machen, ohne dass die Oberfläche stockt.
// Läuft auch schon während der Aufnahme mit (add) und schickt jedes Mal alle Noten bis hierher.
import { RATE, findHits, findNotes, listen, removeOwn, to16k, trace, track } from './summen.js';
let raw = null, y = null, have = 0, done = 0, T;
function follow(add, rate) {
  if (!raw) { raw = new Float32Array(rate * 130); y = new Float32Array(RATE * 130); T = { db: [], cands: [] }; }
  add = add.subarray(0, raw.length - have);
  raw.set(add, have); have += add.length;
  const to = Math.max(done, Math.floor(((have - 40 * Math.max(1, rate / RATE)) * RATE) / rate)); // der Rand wird beim nächsten Mal genau
  y.set(to16k(raw.subarray(0, have), rate, done, to), done); done = to;
  const F = findNotes(trace(listen(y.subarray(0, done), T)));
  self.postMessage({ live: F.notes.map(({ s, e, midi }) => ({ s, e, midi })), key: F.key });
}
self.onmessage = ({ data: { x, own, cut = 0, rate, drums, add } }) => {
  if (add) { follow(add, rate); return; }
  let y = to16k(x, rate);
  if (own) y = removeOwn(y, to16k(own, rate));
  if (cut) y = y.slice(Math.round((cut / rate) * RATE));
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
