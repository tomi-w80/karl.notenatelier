// Macht aus einer Projektdatei ein Beispiellied: node tools/lied.mjs <Projektdatei> <name> "<Titel>" "<Von wem>"
// Danach in app/js/demo.js (EXAMPLES) und in app/sw.js eintragen. Kennungen fallen weg, song() in demo.js vergibt neue.
import fs from 'node:fs';
import path from 'node:path';
import { validate } from '../app/js/model.js';

const [file, name, title, composer] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(name || '') || !title) throw new Error('Aufruf: node tools/lied.mjs <Projektdatei> <name> "<Titel>" "<Von wem>"');
const s = validate(JSON.parse(fs.readFileSync(file, 'utf8')));
const ids = new Map();
s.parts.forEach((p, i) => { ids.set(p.id, `p${i}`); p.id = `p${i}`; p.staves.forEach((st, k) => { ids.set(st.id, `p${i}s${k}`); st.id = ids.get(st.id); }); });
for (const m of s.measures) {
  delete m.id;
  if (m.ens) m.ens.p = m.ens.p.map((x) => ids.get(x));
  m.ev = Object.fromEntries(Object.entries(m.ev).filter(([, l]) => l.length).map(([sid, l]) => [ids.get(sid), l.map(({ id, dot, n, ...e }) => ({ ...e, ...(dot ? { dot } : {}), n: n.map(({ a, ...x }) => (a ? { ...x, a } : x)) }))]));
}
const { id, created, modified, ...rest } = s;
const out = path.resolve(path.dirname(new URL(import.meta.url).pathname), `../app/js/lied-${name}.js`);
fs.writeFileSync(out, `// Erzeugt mit tools/lied.mjs\nexport default ${JSON.stringify({ ...rest, title, composer: composer || '' })};\n`);
console.log(out, fs.statSync(out).size);
