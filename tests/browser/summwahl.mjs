// Summen für ein bestimmtes Instrument, beide Hände, ein Instrument nach dem anderen, schnelle und lange Töne
import fs from 'node:fs';import path from 'node:path';
import {start,ok,done,newSong,TMP} from './helfer.mjs';import {LIEDER,summ,wav} from '../summton.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block'}});const S=(f,a)=>p.evaluate(f,a),W=ms=>p.waitForTimeout(ms),B=process.env.BILD;
const linie=(i,k=0,ab=0)=>S(async([i,k,ab])=>{const Q=await import(new URL('js/satz.js',location.href).href),s=atelier.song;return Q.readLine(s,s.parts[i].staves[k].id,ab).map(x=>x.m.join('+')+' '+x.dur/480).join(' ')},[i,k,ab]);
const F=(n,l,o)=>{const f=path.join(TMP,n);fs.writeFileSync(f,wav(summ(l,o).x));return f},nur=t=>t.split(' ').filter((_,i)=>i%2).join(' ');
const oeffne=async f=>{await p.setInputFiles('#h-file',f);await p.waitForSelector('.hum-sheet',{timeout:20000});await W(200)};
// Mikrofon: spielt die vorbereitete Stimme ab, sobald das Lied beginnt
const mikro=roh=>S(x=>{const P=atelier.player;navigator.mediaDevices.getUserMedia=async()=>{const c=P.ctx,d=c.createMediaStreamDestination(),b=c.createBuffer(1,x.length,16000);b.copyToChannel(Float32Array.from(x),0);const f=()=>{if(!P.playing)return setTimeout(f,10);const q=c.createBufferSource();q.buffer=b;q.connect(d);q.start(P.begin)};f();return d.stream}},roh);
// Schnelles „la la la“ und ein langes „laaa“
const schnell='67 .25 67 .25 67 .25 67 .25 69 .25 69 .25 71 .5 72 2 67 .25 67 .25 67 .25 67 .25 69 .5 71 .5 72 2';
await newSong(p,'Schnell',['flute']);await p.click('#b-hum');ok(await p.getAttribute('[data-for=flute]','aria-pressed')==='true','Instrument aus dem Lied ist vorgeschlagen');if(B)await p.screenshot({path:B+'1.png'});
await p.click('[data-for=violin]');await oeffne(F('schnell.wav',schnell,{bpm:92,art:'la',seed:3}));ok(await p.getAttribute('[data-inst=violin]','aria-pressed')==='true','Gewähltes Instrument gilt auch im Ergebnis');
await p.click('[data-a=in]');await W(500);let a=await linie(1);ok(nur(a)===nur(schnell).replace(/(^| )\./g,'$10.'),'schnelle Töne kurz, lange Töne lang',a);ok(await S(()=>atelier.song.parts[1].inst==='violin'),'Violine angelegt');
// Hinten angehängt und viel schneller als das Lied: eigenes Tempo ab dort
await p.click('#b-hum');await oeffne(F('flott.wav',LIEDER.voegel,{bpm:122,seed:3}));ok(/Tempo 1[12]\d, dein Lied hat \d\d/.test(await p.textContent('.hum-in')),'Anderes Tempo wird gesagt',(await p.textContent('.hum-in')).match(/Du summst[^.]*/)?.[0]);
await p.click('[data-a=in]');await W(500);ok(await S(()=>{const m=atelier.song.measures.find(m=>m.tp);return m?.tp.k==='set'&&Math.abs(m.tp.bpm-122)<6}),'Takte spielen so schnell wie gesummt');
// Klavier, tief gesungen: Melodie rechts, Begleitung links, dann das nächste Instrument zum Lied dazu
await newSong(p,'Klavier');await p.click('#b-hum');await oeffne(F('tief.wav',LIEDER.freude,{bpm:104,art:'la',seed:5,tief:12}));if(B)await p.screenshot({path:B+'2.png'});
await p.click('[data-set=hand] [data-v=b]');await W(400);if(B){await p.evaluate(()=>document.querySelector('.hum-hand').scrollIntoView({block:'center'}));await p.screenshot({path:B+'3.png'})}
await p.click('[data-a=next]');await p.waitForSelector('[data-for]');a=await linie(0);ok(nur(a)===nur(LIEDER.freude).replace(/(^| )\./g,'$10.')&&+a.split(' ')[0]>=57,'Rechte Hand: genau die Melodie',a);ok((await linie(0,1)).length>20,'Linke Hand: Begleitung',(await linie(0,1)).slice(0,60));
ok(await p.inputValue('#h-hear')==='lied'&&await p.inputValue('#h-from')==='0','Nächstes Instrument: gleicher Takt, Lied läuft mit');if(B)await p.screenshot({path:B+'4.png'});
const tempo=await S(()=>atelier.song.tempo);await mikro([...summ('72 2 71 2 72 2 67 2',{bpm:tempo,seed:3,vorher:0,fest:true}).x]);
await p.click('[data-for=flute]');await p.click('[data-a=rec]');await p.waitForSelector('[data-a=done]',{timeout:15000});await W(60000/tempo*12+700);await p.click('[data-a=done]');await p.waitForSelector('.hum-sheet',{timeout:20000});await W(200);
await p.click('[data-a=in]');await W(500);ok(await S(()=>atelier.song.parts[1]?.inst==='flute'||atelier.song.parts[0].inst==='flute'),'Flöte dazu');const fl=await S(()=>atelier.song.parts.findIndex(q=>q.inst==='flute'));a=await linie(fl);ok(/^\d+ 2 \d+ 2 \d+ 2 \d+ \d/.test(a),'Flöte steht im Takt dazu',a);
await c.close();done();
