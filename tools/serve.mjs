// Vorschau von dist/ mit denselben Sicherheitsregeln wie im Container (deploy/nginx.conf).
//   npm start   →  http://localhost:8080
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 8080;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
const RULES = fs.readFileSync(path.join(ROOT, 'deploy/nginx.conf'), 'utf8'), rule = (n) => RULES.match(new RegExp(`${n} "([^"]+)"`))[1];

http
  .createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(DIST, path.normalize(url.endsWith('/') ? `${url}index.html` : url));
    const ok = file.startsWith(DIST + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
    res.writeHead(ok ? 200 : 404, { 'Content-Type': ok ? TYPES[path.extname(file)] || 'application/octet-stream' : 'text/plain; charset=utf-8', 'Content-Security-Policy': rule('Content-Security-Policy'), 'Permissions-Policy': rule('Permissions-Policy') });
    if (ok) fs.createReadStream(file).pipe(res);
    else res.end('Nicht gefunden');
  })
  .listen(PORT, () => console.log(`Vorschau: http://localhost:${PORT}`));
