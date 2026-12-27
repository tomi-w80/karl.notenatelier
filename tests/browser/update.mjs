// Neue Fassung auf dem Server: Kommt sie sofort an, und bleibt dabei alles erhalten?
// Eigener kleiner Server mit dist/. ALT=/pfad/zu/altem/dist prüft zusätzlich das Update von einer früheren Fassung.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const NEU=path.resolve(path.dirname(new URL(import.meta.url).pathname),'../../dist'),ALT=process.env.ALT;
const T={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.mp3':'audio/mpeg','.webmanifest':'application/manifest+json'};
let root=NEU,nr=1;
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(new URL(q.url,'http://x').pathname),f=path.join(root,u.endsWith('/')?u+'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}
 r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});
 if(u.endsWith('sw.js')&&root===NEU)r.end(fs.readFileSync(f,'utf8').replace(/(const CACHE = 'notenatelier-\w+)/,`$1x${nr}`));else fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(0,r));process.env.APPURL=`http://localhost:${srv.address().port}/`;
const {start,newSong,at,ev,ok,done}=await import('./helfer.mjs');
let {c,p,dir}=await start(),loads=0;p.on('load',()=>loads++);
const cache=()=>p.evaluate(async()=>(await caches.keys()).filter(k=>!k.includes('klang')).join());
const until=async(f,t=15000)=>{for(const e=Date.now()+t;Date.now()<e;await p.waitForTimeout(200))if(await Promise.resolve().then(f).catch(()=>false))return true;return false};
const ready=()=>p.waitForFunction(()=>window.atelier?.song&&navigator.serviceWorker.controller);
const fp=()=>p.evaluate(()=>JSON.stringify([atelier.song.id,atelier.song.title,atelier.song.measures,atelier.song.parts]));
const note=async(x)=>{const [a,b]=await at(p,0,0,x,1);await p.mouse.click(a,b);await p.waitForTimeout(80)};
await ready();await p.waitForTimeout(1000);ok(loads===0,'Erstes Öffnen: kein unnötiges Neuladen');
await newSong(p,'Update-Lied',['piano'],{bars:4});await p.click('[data-d="4"]');await note(2);await note(5);await p.waitForTimeout(900);const lied=await fp();

nr=2;await p.reload();ok(await until(async()=>loads>=2&&(await cache()).endsWith('x2')),'Neue Fassung lädt sich von selbst',`${loads} ${await cache()}`);await ready();await p.waitForTimeout(2500);
ok(loads===2,'Genau einmal neu geladen',loads);ok(await fp()===lied,'Lied unverändert');

nr=3;await p.click('#b-loop');await p.click('#b-play');await p.waitForTimeout(300);
ok(await p.evaluate(()=>atelier.player.playing),'Wiedergabe läuft');await p.evaluate(()=>{navigator.serviceWorker.getRegistration().then(r=>r.update())});
await until(async()=>(await cache()).endsWith('x3'));await p.waitForTimeout(1500);ok(loads===2,'Während der Wiedergabe wird nicht neu geladen',loads);
await p.evaluate(()=>{atelier.player.stop()});ok(await until(()=>loads===3),'Danach schon');await ready();await p.waitForTimeout(600);

nr=4;await p.click('[data-d="4"]');await note(13);ok((await ev(p,0,0)).length===3,'Dritte Note gesetzt');await p.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>r.update()));
ok(await until(()=>p.evaluate(()=>/neue Version/.test(document.body.innerText))),'Nach einer Änderung nur ein Hinweis');await p.waitForTimeout(6000);ok(loads===3,'Kein Neuladen mitten in der Arbeit',loads);
const mehr=await fp();await p.reload();await ready();ok(await fp()===mehr&&mehr!==lied,'Beim nächsten Öffnen ist alles da',JSON.stringify(await ev(p,0,0)));await c.close();

if(ALT){root=ALT;({c,p,dir}=await start());await ready();await newSong(p,'Altes Lied',['piano','violin'],{bars:4});await p.click('[data-d="4"]');await note(2);await note(5);await p.waitForTimeout(900);
 const alt=await p.evaluate(()=>JSON.stringify([atelier.song.id,atelier.song.measures.length,atelier.song.measures[0].ev]));await c.close();
 root=NEU;nr=9;({c,p}=await start({dir}));loads=0;p.on('load',()=>loads++);const t=Date.now();
 ok(await until(()=>p.evaluate(async()=>window.atelier?.song&&(await(await fetch('js/app.js')).text()).includes('watchUpdate')&&!!performance.getEntriesByType('navigation')[0]&&!!document.querySelector('dialog[open], #m-signs')),20000),'Alte Fassung lädt die neue von selbst',`${Date.now()-t} ms`);
 await p.waitForTimeout(6000);ok(loads<=1,'Auch hier nur einmal',loads);
 ok(await p.evaluate(()=>JSON.stringify([atelier.song.id,atelier.song.measures.length,atelier.song.measures[0].ev]))===alt,'Altes Lied unverändert');await c.close()}
srv.close();done();
