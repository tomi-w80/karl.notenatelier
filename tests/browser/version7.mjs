// Version 7: Summen mit Mikrofon, Mundschlagzeug, Aufnahme als Datei, Begleitung, Stimmsatz, Triolen
import fs from 'node:fs';import path from 'node:path';
import {start,ok,done,newSong,ev,TMP} from './helfer.mjs';import {LIEDER,beatbox,summ,wav} from '../summton.mjs';
const F=(n,x)=>{const f=path.join(TMP,n);fs.writeFileSync(f,wav(x));return f};
const lied=F('voegel.wav',summ(LIEDER.voegel,{bpm:110,seed:3,vorher:.9}).x),datei=F('freude.wav',summ(LIEDER.freude,{bpm:104,art:'la',seed:5}).x),wackel=F('wackel.wav',summ(LIEDER.freude,{bpm:98,seed:4,wild:1.6}).x),trommel=F('beat.wav',beatbox([36,42,38,42,36,42,38,42,36,42,38,42,36,42,38,42],{step:.3}));
const {c,p}=await start({ctx:{serviceWorkers:'block',permissions:['microphone'],args:['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',`--use-file-for-fake-audio-capture=${lied}%noloop`]}});
const S=(f,a)=>p.evaluate(f,a),W=ms=>p.waitForTimeout(ms);
const linie=(i,k=0)=>S(async([i,k])=>{const Q=await import(new URL('js/satz.js',location.href).href),s=atelier.song;return Q.readLine(s,s.parts[i].staves[k].id).map(x=>x.m.join('+')+' '+x.dur/480).join(' ')},[i,k]);
const oktav=(t,o)=>t.split(' ').map((v,i)=>i%2?v:+v+o).join(' '),gleich=(a,soll)=>[-24,-12,0,12,24].some(o=>oktav(soll.replace(/ \./g,' 0.'),o)===a);
const oeffne=async f=>{await p.setInputFiles('#h-file',f);await p.waitForSelector('.hum-sheet',{timeout:20000});await W(200)};
// ---- frei summen ----
await newSong(p,'Gesummt');await p.click('#b-hum');await p.click('[data-a=rec]');const t0=Date.now();
ok(await p.waitForFunction(()=>/^[A-H]/.test(document.querySelector('.hum-note').textContent),null,{timeout:4000}).then(()=>true,()=>false),'Ton wird schon beim Summen gezeigt');
await W(Math.max(0,11400-(Date.now()-t0)));await p.click('[data-a=done]');await p.waitForSelector('.hum-sheet',{timeout:20000});await W(300);
await p.click('[data-inst=violin]');await W(1500);ok(await S(()=>!!document.querySelector('.hum-sheet .on')),'Vorschau spielt und markiert die Noten');
await p.click('[data-a=in]');await W(500);
let a=await linie(1);ok(gleich(a,LIEDER.voegel),'Alle Vögel gesummt → richtige Noten',a);
ok(await S(()=>atelier.song.parts[1].inst==='violin'&&Math.abs(atelier.song.tempo-110)<6),'Violine angelegt, Tempo erkannt',await S(()=>atelier.song.tempo));
ok(await S(()=>!atelier.player.playing),'Mikrofon und Wiedergabe sind aus');
// ---- Begleitung dazu ----
await p.click('[data-x=band]');await W(300);await p.click('[data-style=orchester]');ok(await p.waitForSelector('.chords .now',{timeout:15000}).then(()=>true,()=>false),'Begleitung spielt, Akkord ist markiert');
const vor=await S(()=>atelier.song.parts.length);await p.click('.chords [data-c="1"]');await p.click('.swap [data-p="6"]');const akk=await S(()=>document.querySelector('.chords [data-c="1"]').textContent);
ok(akk==='Am','Akkord getauscht',akk);await p.click('dialog [data-a=ok]');await W(700);
ok(await S(()=>atelier.song.parts.length)>vor+6,'Orchester dazugeschrieben');ok(await S(()=>atelier.song.measures.every(m=>Object.values(m.ev).every(l=>!l.length||Math.abs(l.reduce((s,e)=>s+1920/e.d*(e.dot?1.5:1)*(e.tr?2/3:1),0)-1920)<.1))),'alle Takte voll');
await p.click('#b-undo');await W(400);ok(await S(()=>atelier.song.parts.length)===vor,'Rückgängig nimmt alles auf einmal weg');
// ---- Aufnahme als Datei, Ton verbessern, ans Lied anpassen ----
await newSong(p,'Aus Datei',['flute'],{ks:2});await p.click('#b-hum');await oeffne(datei);
const erste=async()=>{const b=await p.locator('.hum-sheet .ev').nth(1).boundingBox();await p.mouse.click(b.x+b.width/2,b.y+b.height/2)};
await erste();await p.click('[data-a=up]');await p.click('[data-a=up]');await p.click('[data-a=down]');await p.click('[data-a=down]');await p.click('[data-a=in]');await W(400);
a=await linie(0);ok(gleich(a,LIEDER.freude),'Datei erkannt, Ton hoch und wieder runter',a);
await p.click('[data-x=satz]');await W(300);await p.click('[data-style=chor]');await W(300);await p.click('dialog [data-a=ok]');await W(700);
ok(await S(()=>['soprano','alto','tenor','basso'].every(k=>atelier.song.parts.some(p=>p.inst===k&&atelier.song.measures[0].ev[p.staves[0].id]?.length))),'Chorsatz geschrieben');
// ---- unsaubere Stimme: weniger oder mehr Noten ----
await newSong(p,'Wackelig',['violin']);await p.click('#b-hum');await oeffne(wackel);{const zahl=()=>S(()=>+(document.querySelector('.hum-n')?.textContent||'0').split(' ')[0]),n=await zahl();ok(Math.abs(n-30)<=1,'Rutschen und Wackeln wird nicht zu Noten',n);
 let hin=0;while(await p.locator('[data-a=more]').isEnabled()&&hin<5){await p.click('[data-a=more]');hin++}const viel=await zahl();for(let i=0;i<hin;i++)await p.click('[data-a=less]');ok(hin>0&&viel>n&&await zahl()===n,'„Mehr Noten“ und wieder zurück',viel);if(process.env.BILD)await p.screenshot({path:process.env.BILD})}await p.keyboard.press('Escape');await W(300);
// ---- Mundschlagzeug ----
await newSong(p,'Trommel');await p.click('#b-hum');await p.click('[data-set=drums] [data-v="1"]');await oeffne(trommel);await p.click('[data-a=in]');await W(500);
ok(await S(()=>atelier.song.parts[1].inst==='drums'),'Schlagzeug angelegt');const tr=await S(()=>atelier.song.measures.slice(0,2).map(m=>(m.ev[atelier.song.parts[1].staves[0].id]||[]).flatMap(e=>e.n.map(n=>({31:'B',35:'S',39:'h'})[n.s]))).flat().join(''));
ok(tr==='BhShBhShBhShBhSh','bum ts ka ts → Noten',tr);
// ---- mit Takt, das Lied läuft dabei mit ----
await newSong(p,'Zweite Stimme',['piano'],{bars:8});
await S(async()=>{const M=await import(new URL('js/model.js',location.href).href),s=JSON.parse(JSON.stringify(atelier.song));s.measures.forEach(m=>{m.ev[s.parts[0].staves[1].id]=[M.newEvent(1,0,[M.midiToNote(48,'bass',0)])]});await atelier.store.put(s)});await p.reload();await p.waitForFunction(()=>window.atelier?.song);await W(400);
const roh=[...summ(LIEDER.voegel,{bpm:100,seed:3,vorher:0,fest:true}).x];
await S(x=>{const P=atelier.player;navigator.mediaDevices.getUserMedia=async()=>{const c=P.ctx,d=c.createMediaStreamDestination(),b=c.createBuffer(1,x.length,16000);b.copyToChannel(Float32Array.from(x),0);const laut=c.createGain(),weg=c.createDelay(1);laut.gain.value=.7;weg.delayTime.value=.06;P.mix.end.connect(laut);laut.connect(weg);weg.connect(d);const t=setInterval(()=>{if(P.begin>c.currentTime+.1){clearInterval(t);const q=c.createBufferSource();q.buffer=b;q.connect(d);q.start(P.begin)}},20);return d.stream}},roh);
await p.click('#b-hum');await p.click('[data-set=beat] [data-v="1"]');await p.selectOption('#h-from','0');
if(await p.locator('#h-hear option[value=lied]').count()){await p.selectOption('#h-hear','lied');await p.click('[data-a=rec]');await W(600);ok(await S(()=>/^[1-4]$/.test(document.querySelector('.hum-note').textContent)),'es wird vorgezählt');await W(12600);await p.click('[data-a=done]');await p.waitForSelector('.hum-sheet',{timeout:20000});await W(300);await p.selectOption('#h-to','neu');await p.click('[data-a=in]');await W(500);a=await linie(1);ok(await linie(1,1)==="","Klavier: Melodie steht in der rechten Hand");ok(gleich(a,LIEDER.voegel),'zum Lied aus dem Lautsprecher gesummt: nur die eigenen Töne, genau auf dem Takt',a);ok(await S(()=>atelier.song.tempo===100&&!atelier.player.playing&&!atelier.player.countIn),'Tempo des Liedes bleibt')}else ok(false,'Lied zum Mitsummen fehlt');
// ---- Triolen ----
await newSong(p,'Triolen',['violin']);await p.keyboard.press('4');await p.click('#m-trio');for(const k of ['c','d','e'])await p.keyboard.press(k);await W(200);
ok(await S(()=>atelier.song.measures[0].ev[atelier.song.parts[0].staves[0].id].filter(e=>e.tr&&e.n.length).length)===3,'drei Triolennoten');
await c.close();done();
