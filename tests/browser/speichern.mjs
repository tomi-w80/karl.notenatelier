// Export, Speichern, Offline, Meine Lieder, Sicherungskopien
import fs from 'node:fs';import {start,newSong,at,ev,ok,done,TMP} from './helfer.mjs';
let {c,p,dir}=await start();
const dl=async(sel,name)=>{await p.click('#b-export');await p.click(`dialog [data-e=${sel}]`);await p.waitForSelector('#dl',{timeout:40000});const [d]=await Promise.all([p.waitForEvent('download'),p.click('#dl')]);const f=TMP+'/'+d.suggestedFilename();await d.saveAs(f);await p.keyboard.press('Escape');await p.waitForTimeout(80);return f};
const files={};for(const k of ['wav','pdf','midi','json']){const t=Date.now();files[k]=await dl(k);console.log('  ',k,files[k],fs.statSync(files[k]).size,Date.now()-t+'ms')}
await newSong(p,'Dauerhaft',['piano'],{bars:4});await p.click('[data-d="2"]');const [X,Y]=await at(p,0,0,3,2);await p.mouse.click(X,Y);
await p.reload();await p.waitForFunction(()=>window.atelier?.song);await p.waitForTimeout(300);ok(await p.textContent('#t-title')==='Dauerhaft'&&JSON.stringify(await ev(p,0,0))==='[{"d":2,"dot":0,"n":["34"]}]','Neu laden direkt nach Note',JSON.stringify(await ev(p,0,0)));
await p.waitForFunction(()=>navigator.serviceWorker.ready.then(()=>true));await p.waitForTimeout(3500);console.log('  Cache',await p.evaluate(async()=>{const o={};for(const k of await caches.keys())o[k]=(await (await caches.open(k)).keys()).length;return JSON.stringify(o)}));
await c.close();({c,p}=await start({dir}));ok(await p.textContent('#t-title')==='Dauerhaft'&&(await ev(p,0,0)).length===1,'Browser geschlossen und neu geöffnet');
await c.setOffline(true);await p.reload();await p.waitForFunction(()=>window.atelier?.song);ok((await ev(p,0,0)).length===1,'Offline geladen');await p.click('#b-play');await p.waitForTimeout(700);ok(await p.evaluate(()=>atelier.player.position()>0),'Offline spielt');await p.click('#b-stop');await p.click('[data-mode=draw]');await p.waitForTimeout(300);await c.setOffline(false);
// Meine Lieder
const names=()=>p.$$eval('.song b',l=>l.map(x=>x.textContent).join('|'));
await p.click('#b-songs');await p.waitForSelector('.song');console.log('  Lieder',await names());
await p.click('.song.now [data-a=dup]');await p.waitForTimeout(200);ok(/Dauerhaft \(Kopie\)/.test(await names()),'Duplizieren',await names());
await p.click('.song.now [data-a=rename]');await p.fill('#ask','Umbenannt');await p.keyboard.press('Enter');await p.waitForTimeout(300);ok(/Umbenannt/.test(await names())&&await p.textContent('#t-title')==='Umbenannt','Umbenennen',await names());
await p.click('.song:has(b:text-is("Dauerhaft (Kopie)")) [data-a=del]');await p.click('#yes');await p.waitForTimeout(300);ok(!/Kopie/.test(await names()),'Löschen',await names());

await p.click('.song.now [data-a=safe]');await p.click('dialog [data-b=now]');await p.waitForTimeout(200);await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.waitForTimeout(100);
await p.click('[data-mode=select]');await p.click('[data-add="4"]');ok(await p.evaluate(()=>atelier.song.measures.length)===8,'vor Wiederherstellen 8 Takte');
await p.click('#b-title');await p.click('dialog [data-a=safe]');await p.click('dialog [data-b="0"]');await p.click('#yes');await p.waitForTimeout(400);ok(await p.evaluate(()=>atelier.song.measures.length)===4,'Sicherungskopie zurückgeholt');
await p.click('#b-export');let [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('dialog [data-e=import]')]);await fc.setFiles(files.json);await p.waitForTimeout(500);ok(/Morgenlicht/.test(await p.textContent('#t-title')),'Projektdatei importiert',await p.textContent('#t-title'));
fs.writeFileSync(TMP+'/kaputt.json','{"a":');await p.click('#b-export');[fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('dialog [data-e=import]')]);await fc.setFiles(TMP+'/kaputt.json');await p.waitForTimeout(200);console.log('  Kaputte Datei:',await p.$$eval('.toast',l=>l.map(x=>x.textContent).join('|')));
await p.click('#b-songs');const [d]=await Promise.all([p.waitForSelector('#dl'),p.click('dialog [data-a=all]')]);ok(true,'Alle sichern');
await c.close();// Beispiellieder unter „Meine Lieder“: Öffnen legt ein eigenes Lied an
{const {c,p}=await start({ctx:{serviceWorkers:'block'}});await p.click('#b-songs');await p.waitForSelector('.song.demo');ok(await p.locator('.song.demo').count()===5,'Fünf Beispiellieder stehen bereit');
const vor=await p.locator('.song:not(.demo)').count();await p.click('.song.demo:has-text("Lauter als der Regen") button');await p.waitForFunction(()=>atelier.song.title==='Lauter als der Regen');
await p.click('#b-songs');await p.waitForSelector('.song:not(.demo)');ok(await p.locator('.song:not(.demo)').count()===vor+1,'Rocklied liegt jetzt bei den eigenen Liedern');await p.click('.song.demo:has-text("Der Ausstieg") button');await p.waitForFunction(()=>atelier.song.title==='Der Ausstieg');ok(await p.evaluate(()=>atelier.song.measures.length===37&&atelier.song.composer==='Karl'),'Karls Lied „Der Ausstieg“ lässt sich öffnen');await p.click('#b-songs');await p.waitForSelector('.song:not(.demo)');await p.keyboard.press('Escape');
await p.click('#b-play');await p.waitForFunction(()=>atelier.player.playing);await p.waitForTimeout(600);ok(await p.evaluate(()=>atelier.player.live.size>0),'Rocklied spielt');await p.click('#b-play');
const r=await p.evaluate(async()=>{const t=performance.now(),b=await atelier.songWav(atelier.song);return [Math.round((performance.now()-t)/1000),b.size]});ok(r[0]<75&&r[1]>16e6,'Langes Lied mit Band und Chor wird zügig berechnet [s, Byte]',r.join());await c.close()}
done();
