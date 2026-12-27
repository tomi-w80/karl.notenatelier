// Kopiert app/ nach dist/ und trägt im Service Worker eine Prüfsumme als Version ein.
// Ändert sich eine Datei, lädt der Browser dadurch die neue Fassung. Nur Node.js, keine Pakete.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = path.dirname(new URL(import.meta.url).pathname), OUT = path.join(ROOT, 'dist');
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'app'), OUT, { recursive: true });

const sum = createHash('sha256');
const files = fs.readdirSync(OUT, { recursive: true }).map(String).filter((f) => !f.startsWith('klang') && fs.statSync(path.join(OUT, f)).isFile()).sort();
for (const f of files) sum.update(f).update(fs.readFileSync(path.join(OUT, f)));
const sw = path.join(OUT, 'sw.js'), src = fs.readFileSync(sw, 'utf8'), version = `notenatelier-${sum.digest('hex').slice(0, 10)}`;
if (!src.includes('notenatelier-DEV')) throw new Error('In app/sw.js fehlt die Stelle für die Version (notenatelier-DEV).');
fs.writeFileSync(sw, src.replace('notenatelier-DEV', version));
console.log(`✓ gebaut nach dist/ (${version})`);
