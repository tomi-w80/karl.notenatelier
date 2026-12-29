// Version 8: Notenblatt fotografieren, Bild aussuchen oder einfügen → echte Noten
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {start,ok,done,newSong,TMP} from './helfer.mjs';
const D=path.join(path.dirname(fileURLToPath(import.meta.url)),'../daten'),freude=path.join(D,'blatt-freude.jpg'),klavier=path.join(D,'blatt-klavier.jpg'),klammer=path.join(D,'blatt-klammer.jpg');
const {c,p}=await start({ctx:{serviceWorkers:'block'}});const S=(f,a)=>p.evaluate(f,a),W=ms=>p.waitForTimeout(ms);
const noten=()=>S(()=>{const s=atelier.song,N=n=>'cdefgab'[n.s%7]+(n.s/7|0)+(n.a>0?'#':n.a<0?'b':'');return s.parts.flatMap(q=>q.staves).map(st=>s.measures.map(m=>(m.ev[st.id]||[]).map(e=>(e.n.map(N).join('+')||'r')+'/'+e.d+(e.dot?'.':'')).join(' ')).join(' | '))});
const fertig=()=>p.waitForSelector('.foto[data-s=result]',{timeout:60000}),fremd=[];p.on('request',r=>{if(!r.url().startsWith(new URL(p.url()).origin)&&!/^(blob|data):/.test(r.url()))fremd.push(r.url())});
const FREUDE='f4#/4 f4#/4 g4/4 a4/4 | a4/4 g4/4 f4#/4 e4/4 | d4/4 d4/4 e4/4 f4#/4 | f4#/4. e4/8 e4/2 | f4#/4 f4#/4 g4/4 a4/4 | a4/4 g4/4 f4#/4 e4/4 | d4/4 d4/4 e4/4 f4#/4 | e4/4. d4/8 d4/2 | e4/4 e4/4 f4#/4 d4/4 | e4/4 f4#/8 g4/8 f4#/4 d4/4 | e4/4 f4#/8 g4/8 f4#/4 e4/4 | d4/4 e4/4 a3/2 | f4#/4 f4#/4 g4/4 a4/4 | a4/4 g4/4 f4#/4 e4/4 | d4/4 d4/4 e4/4 f4#/4 | e4/4. d4/8 d4/2';
// ---- Foto aussuchen → neues Lied ----
await p.click('#b-foto');ok(await S(()=>document.querySelector('#f-cam').getAttribute('capture')==='environment'),'Knopf „Fotografieren“ öffnet die Kamera');
const t=Date.now();await p.setInputFiles('#f-pic',freude);await fertig();console.log('     gelesen in',Date.now()-t,'ms');
ok(await S(()=>/^62 Töne in 16 Takten/.test(document.querySelector('.foto-sum').textContent)),'62 Töne in 16 Takten gelesen',await S(()=>document.querySelector('.foto-sum').textContent.slice(0,60)));
await p.locator('.foto-sheet .ev >> nth=30').click({force:true});ok(await S(()=>!!document.querySelector('.foto-sheet .here')),'Tippen auf einen Takt zeigt das Foto dazu');
await p.click('.foto [data-inst=violin]');await p.click('[data-a=play]');await W(1500);ok(await S(()=>!!document.querySelector('.foto-sheet .on')),'Vorschau spielt mit dem gewählten Instrument');
await p.fill('#f-title','Freude');await p.click('[data-a=in]');await p.waitForFunction(()=>atelier.song.title==='Freude');
let a=await noten();ok(a.length===1&&a[0]===FREUDE,'jede Note stimmt',a[0]===FREUDE?'':a.join('\n'));ok(await S(()=>{const m=atelier.song.measures[0];return m.ts.join('/')==='4/4'&&m.ks===2&&atelier.song.parts[0].inst==='violin'}),'4/4-Takt, D-Dur, Violine');
// ---- Klavier mit zwei Händen ans Ende des Lieds ----
await newSong(p,'Mein Klavier',['piano'],{bars:4});await p.click('#b-foto');await p.setInputFiles('#f-pic',klavier);await fertig();await p.selectOption('#f-to','hier');await p.click('[data-a=in]');await W(600);
a=await noten();ok(a.length===2,'zwei Hände in zwei Zeilen',a.length);const R='c5/4 a4/4 f4/4 | g4/8 a4/8 b4b/4 d5/4 | c5/4 b4/4 c5/4 | a4/2 r/4 | f5/4 e5/4 d5/4 | c5/8 d5/8 a4/4 f4/4 | g4/4 e4/4 c4/4 | f4/2 r/4',L='f3/4 a3+c4/4 a3+c4/4 | b2b/4 f3+b3b/4 f3+b3b/4 | c3/4 e3+b3b/4 e3+b3b/4 | f3/4 a3+c4/4 r/4 | b2b/4 d3+f3+b3b/4 d3+f3+b3b/4 | f3/4 a3+c4/4 a3+c4/4 | c3/4 e3+b3b/4 e3+b3b/4 | f2+f3/2 r/4';
ok(a[0]===R,'rechte Hand stimmt',a[0]===R?'':a[0]);ok(a[1]===L,'linke Hand stimmt',a[1]===L?'':a[1]);
ok(await S(()=>atelier.song.measures.length===8&&atelier.song.measures[0].ts.join()==='3,4'),'leeres Lied: Noten stehen am Anfang');await p.click('#b-undo');await W(300);ok(await S(()=>atelier.song.measures.length===4),'Rückgängig nimmt alles weg');
// ---- Gewölbt und links abgeschnitten: Die Zeilen unter der Klammer klingen trotzdem zusammen ----
await p.click('#b-foto');await p.setInputFiles('#f-pic',klammer);await fertig();ok(await S(()=>/^59 Töne in 8 Takten/.test(document.querySelector('.foto-sum').textContent)&&/immer 2/.test(document.querySelector('.foto-join [aria-pressed=true]').textContent)),'Klammer erkannt: immer zwei Zeilen zusammen',await S(()=>document.querySelector('.foto-ctl').textContent.slice(0,300)));
await p.click('[data-join="1"]');ok(await S(()=>/in 16 Takten/.test(document.querySelector('.foto-sum').textContent)&&document.querySelector('[data-join="1"]').getAttribute('aria-pressed')==='true'),'von Hand: jede Zeile einzeln');
await p.click('[data-join="2"]');ok(await S(()=>/in 8 Takten/.test(document.querySelector('.foto-sum').textContent)),'von Hand: immer zwei Zeilen');await p.click('.foto [data-inst=violin]');
await p.fill('#f-title','Klammer');await p.click('[data-a=in]');await p.waitForFunction(()=>atelier.song.title==='Klammer');a=await noten();ok(a.length===2&&a[0]===R&&a[1]===L,'Melodie und Bass stimmen Note für Note',a.join('\n'));ok(await S(()=>atelier.song.parts.map(q=>q.inst).join()==='violin,cello'),'Violine und Cello statt zwei Händen');
await newSong(p,'Weiter',['piano'],{bars:4});
// ---- Einfügen aus der Zwischenablage, anhängen ----
const bild=fs.readFileSync(freude).toString('base64');
await S(async b=>{const f=new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],'x.jpg',{type:'image/jpeg'}),d=new DataTransfer();d.items.add(f);document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},bild);
await fertig();ok(true,'eingefügtes Bild wird gelesen');await p.click('[data-a=more]').catch(()=>{});await p.setInputFiles('#f-pic',freude);await p.waitForFunction(()=>/in 32 Takten/.test(document.querySelector('.foto-sum')?.textContent||''),null,{timeout:60000});ok(true,'zweite Seite kommt dahinter');
await p.click('.dhead .x');await W(200);
// ---- Fehler verständlich ----
const leer=path.join(TMP,'leer.png');fs.writeFileSync(leer,Buffer.from(await S(async()=>{const c=document.createElement('canvas');c.width=900;c.height=700;const g=c.getContext('2d');g.fillStyle='#dcd';g.fillRect(0,0,900,700);g.fillStyle='#235';g.font='40px sans-serif';g.fillText('Einkaufszettel: Milch',60,200);return c.toDataURL().split(',')[1]}),'base64'));
await p.click('#b-foto');await p.setInputFiles('#f-pic',leer);await p.waitForSelector('.foto-stage.bad',{timeout:30000});ok(await S(()=>/keine Notenzeilen/.test(document.querySelector('.foto .hum-say').textContent)),'Bild ohne Noten: verständliche Meldung');
const kaputt=path.join(TMP,'x.jpg');fs.writeFileSync(kaputt,'kein Bild');await p.setInputFiles('#f-pic',kaputt);await W(500);ok(await S(()=>/kein Bild/.test(document.querySelector('.foto .hum-say').textContent)),'kaputte Datei: verständliche Meldung');
await p.click('.dhead .x');ok(!fremd.length,'kein fremder Server',fremd.join());
await c.close();done();
