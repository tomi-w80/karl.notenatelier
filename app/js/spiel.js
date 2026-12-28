// Klaviatur „wie gespielt“: aus Tastendruck und Abstand zum nächsten Ton wird der Notenwert.
import { stepEnter, voice } from './model.js';

// Bis zu so vielen Vierteln gilt der Wert: [Grenze, Wert, Punkt]
const VALUES = [[0.35, 16, 0], [0.71, 8, 0], [1.3, 4, 0], [1.7, 4, 1], [2.6, 2, 0], [3.33, 2, 1], [Infinity, 1, 0]];
export const CHORD_MS = 90; // Tasten, die fast gleichzeitig fallen, sind ein Akkord

export const valueOf = (quarters) => VALUES.find(([lim]) => quarters < lim).slice(1);
// Nächste Länge (in Vierteln), ab der eine gehaltene Note wächst
export const nextLimit = (quarters) => VALUES.find(([lim]) => quarters < lim)[0];
// Endgültiger Wert, sobald der nächste Ton kommt. gap: Abstand der Anschläge, held: wie lange gedrückt (beides in Vierteln)
export function settle(gap, held, drum = false) {
  if (drum) return gap <= 2.6 ? valueOf(gap) : [4, 0];
  if (gap < 0.6) return valueOf(gap); // schnelle Läufe: der Rhythmus der Anschläge zählt
  // Kleine Lücken entstehen beim Fingerwechsel. Eine lange Denkpause verlängert die Note nicht.
  return valueOf(gap - held <= gap * 0.35 ? gap : held);
}

// Merkt sich die Stimme ab der Schreibmarke, damit eine wachsende Note immer neu eingesetzt werden kann
export const remember = (song, cur) => ({ cur: { ...cur }, count: song.measures.length, ev: song.measures.slice(cur.mi).map((m) => (m.ev[cur.sid] ? JSON.stringify(m.ev[cur.sid]) : null)) });
export function enter(song, was, [d, dot], notes) {
  const { cur, count, ev } = was;
  song.measures.length = Math.min(song.measures.length, count);
  ev.forEach((l, i) => { const m = song.measures[cur.mi + i]; if (l) { const v = voice(m, cur.sid); v.splice(0, v.length, ...JSON.parse(l)); } else delete m.ev[cur.sid]; });
  return stepEnter(song, cur, d, dot, notes);
}
