// Hintergrundarbeit: MP3 schreiben, ohne dass die Partitur dabei stockt
import { encode, tag } from './mp3.js';
self.onmessage = ({ data: { L, R, rate, kbps, tags } }) => {
  const head = tag(tags), body = encode(L, R, rate, kbps, (p) => self.postMessage({ p }));
  self.postMessage({ parts: [head, body] }, [head.buffer, body.buffer]);
};
