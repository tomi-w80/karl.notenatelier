// Offline-Betrieb. Alles kommt zuerst aus dem Speicher, damit die App auch bei schlechtem Netz sofort startet.
// Beim Bauen setzt build.mjs für DEV eine Prüfsumme ein: Ändert sich eine Datei, lädt der Browser die neue Fassung
// im Hintergrund, und die Seite lädt sich damit gleich neu (watchUpdate in app.js). Klänge und Schriften liegen getrennt und bleiben erhalten.
const CACHE = 'notenatelier-DEV';
const STILL = 'notenatelier-klang-1';
const CORE = ['./', 'app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-180.png',
  'fonts/hanken.woff2', 'fonts/oldstandard-bold.woff2', 'fonts/oldstandard.woff2', 'js/app.js', 'js/audio.js', 'js/begleiter.js', 'js/harmonie.js', 'js/horcher.js', 'js/foto.js', 'js/takte.js', 'js/blatt.js', 'js/blattnetz.js', 'js/blattgewichte.js', 'js/blattwerk.js', 'js/lesen.js', 'js/zeilen.js', 'js/probe.js', 'js/satz.js', 'js/summen.js', 'js/summwerk.js', 'js/werkstatt.js', 'js/cast.js', 'js/chor.js', 'js/chorwerk.js', 'js/conduct.js', 'js/demo.js', 'js/glyphs.js', 'js/ink.js', 'js/keys.js', 'js/klang.js', 'js/klar.js', 'js/spiel.js', 'js/laute.js', 'js/lied-ausstieg.js', 'js/layout.js', 'js/midi.js', 'js/model.js', 'js/net.js', 'js/net2.js', 'js/pdf.js', 'js/pult.js', 'js/raum.js', 'js/mp3.js', 'js/mp3tab.js', 'js/mp3werk.js', 'js/musicxml.js', 'js/recognize.js', 'js/singen.js', 'js/store.js', 'js/svg.js', 'js/ueben.js', 'js/ui.js'];
const KLANG = 'bass bassoon cello cellos clarinet contrabass drums flute glockenspiel guitar harp horn oboe organ piano piccolo sax timpani trombone trumpet tuba viola violas violin violins xylophone';
const SOUND_FILES = ['klang/stimme.bin', 'klang/sprecher.bin', 'klang/saenger-f.bin', 'klang/saenger-m.bin', ...KLANG.split(' ').map((n) => `klang/${n}.kna`)];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k.startsWith('notenatelier-') && k !== CACHE && k !== STILL);
    for (const k of old) await caches.delete(k);
    await self.clients.claim();
    if (old.length) renewOld(); // nicht darauf warten: Das Neuladen braucht den fertigen Service Worker
  })());
  // Alle Klänge im Hintergrund laden, damit auch neue Instrumente offline spielen. Nicht darauf warten.
  loadSounds();
});
// Offene Seiten aus Fassungen vor 4.1 kennen das Neuladen noch nicht und antworten nicht. Die lädt der Service Worker neu,
// das Lied sichern sie beim Verlassen selbst.
async function renewOld() {
  for (const c of await self.clients.matchAll({ type: 'window' })) {
    const m = new MessageChannel();
    const knows = await new Promise((r) => { m.port1.onmessage = () => r(true); setTimeout(() => r(false), 4000); c.postMessage('neu', [m.port2]); });
    if (!knows) await c.navigate(c.url).catch(() => {});
  }
}
let loading = null;
const loadSounds = () => (loading ??= (async () => {
  const c = await caches.open(STILL);
  for (const u of SOUND_FILES) if (!(await c.match(u))) await c.add(u).catch(() => {});
  // Klänge früherer Fassungen aufräumen, aber erst, wenn die neuen da sind
  const want = new Set(SOUND_FILES.map((u) => new URL(u, location).href)), have = await c.keys();
  if (have.filter((r) => want.has(r.url)).length === want.size) for (const r of have) if (!want.has(r.url)) await c.delete(r);
  loading = null;
})());
self.addEventListener('message', (e) => { if (e.data === 'klang') e.waitUntil(loadSounds()); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location).pathname)) return;
  e.respondWith((async () => {
    const get = async (k) => (await caches.open(k)).match(e.request, { ignoreSearch: true });
    const old = (await get(CACHE)) || (await get(STILL));
    if (old) return old;
    const r = await fetch(e.request);
    if (r.status === 200 && url.pathname.includes('/klang/')) (await caches.open(STILL)).put(e.request, r.clone());
    return r;
  })());
});
