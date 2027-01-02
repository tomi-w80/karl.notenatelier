// Tief singen: Noten und Tonart schon beim Singen, Bassschlüssel, Tonart ändern, gesungene Lage
import fs from 'node:fs';import path from 'node:path';
import {start,ok,done,newSong,TMP} from './helfer.mjs';import {LIEDER,summ,wav} from '../summton.mjs';
const LIED=LIEDER.freude.split(' ').map((v,i)=>i%2?v:+v-7).join(' '),tief=path.join(TMP,'tief.wav');fs.writeFileSync(tief,wav(summ(LIED,{bpm:108,art:'la',seed:7,tief:12,vorher:.8,wild:1}).x)); // G-Dur, eine Oktave tiefer
const {c,p}=await start({ctx:{serviceWorkers:'block',permissions:['microphone'],args:['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',`--use-file-for-fake-audio-capture=${tief}%noloop`]}});
const S=(f,a)=>p.evaluate(f,a),W=ms=>p.waitForTimeout(ms);
const linie=(i,k)=>S(async([i,k])=>{const Q=await import(new URL('js/satz.js',location.href).href),s=atelier.song;return Q.readLine(s,s.parts[i].staves[k].id).map(x=>x.m.join('+')+' '+x.dur/480).join(' ')},[i,k]);
const soll=LIED.split(' ').map((v,i)=>i%2?v.replace(/^\./,'0.'):+v-12).join(' ');
await newSong(p,'Tief');await p.click('#b-hum');await p.click('[data-a=rec]');const t0=Date.now();
ok(await p.waitForFunction(()=>/Klingt nach G-Dur/.test(document.querySelector('.hum-say').textContent),null,{timeout:17000}).then(()=>true,()=>false),'Tonart steht schon beim Singen da');
await W(Math.max(0,20200-(Date.now()-t0)));await p.click('[data-a=done]');await p.waitForSelector('.hum-sheet',{timeout:20000});await W(300);
ok(await p.inputValue('#h-key')==='1','G-Dur erkannt',await p.inputValue('#h-key'));
ok(/rechte Hand/.test(await p.textContent('.hum-key p')),'Klavier: Melodie rückt in die rechte Hand und sagt es',await p.textContent('.hum-key p'));
await p.click('[data-inst=violin]');await W(300);ok(/spielt Violine nicht/.test(await p.textContent('.hum-key p')),'Violine rückt nach oben und sagt es',await p.textContent('.hum-key p'));
await p.click('[data-inst=cello]');await W(200);ok(/genau so hoch/.test(await p.textContent('.hum-key p')),'Cello bleibt in der gesungenen Lage');
await p.selectOption('#h-key','2');await W(200);ok(/D-Dur/.test(await p.textContent('.hum-in')),'Tonart von Hand geändert');await p.selectOption('#h-key','1');await W(200);
await p.click('[data-inst=piano]');await W(200);await p.click('[data-set=hand] [data-v=l]');await W(200);ok(/genau so hoch/.test(await p.textContent('.hum-key p')),'linke Hand: gesungene Lage');await p.click('[data-a=in]');await W(500);
ok(await linie(0,1)===soll,'linke Hand, Bassschlüssel, richtige Töne',await linie(0,1));ok(await linie(0,0)==='','rechte Hand bleibt leer');
ok(await S(()=>atelier.song.measures.every(m=>m.ks===1)),'Lied steht in G-Dur');
// Mittippen: so viele Noten wie Tipps, hier nur bei jedem zweiten Ton
{const {ref}=summ(LIED,{bpm:108,art:'la',seed:7,tief:12,vorher:.8,wild:1});await newSong(p,'Getippt');
await S(async()=>{navigator.mediaDevices.getUserMedia=async()=>{const c=atelier.player.ctx,d=c.createMediaStreamDestination(),b=c.createBuffer(1,window.roh.length,16000);b.copyToChannel(window.roh,0);const q=c.createBufferSource();q.buffer=b;q.connect(d);window.los=c.currentTime+1;q.start(window.los);return d.stream}});
await S(x=>{window.roh=Float32Array.from(x)},[...summ(LIED,{bpm:108,art:'la',seed:7,tief:12,vorher:.8,wild:1}).x]);
await p.click('#b-hum');await p.click('[data-a=rec]');await p.waitForSelector('.hum-tap');if(process.env.BILD)await p.screenshot({path:process.env.BILD+'0.png'});
const wann=ref.filter((_,i)=>i%2===0).map(r=>r.s);await S(w=>new Promise(ok=>{const pad=document.querySelector('.hum-tap'),c=atelier.player.ctx;let i=0;const f=()=>{while(i<w.length&&c.currentTime>=los+w[i]){pad.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}));i++}if(i<w.length)setTimeout(f,8);else setTimeout(ok,1500)};f()}),wann);
ok(await p.textContent('.hum-tap b')===wann.length+' Töne','Tipps werden gezählt',await p.textContent('.hum-tap b'));if(process.env.BILD)await p.screenshot({path:process.env.BILD+'1.png'});
await p.click('[data-a=done]');await p.waitForSelector('.hum-sheet',{timeout:20000});await W(300);if(process.env.BILD)await p.screenshot({path:process.env.BILD+'2.png'});
const n=()=>S(()=>+document.querySelector('.hum-n').textContent.split(' ')[0]);ok(await n()===wann.length,'genau so viele Noten wie Tipps',await n());
await p.click('[data-a=more]');ok(await n()>=28,'„Mehr“ führt zur Automatik zurück',await n());await p.keyboard.press('Escape');await W(300)}
// Eine Stimme klingt schon: Die Melodie passt sich an, die Tonart des Liedes bleibt
await S(async()=>{const M=await import(new URL('js/model.js',location.href).href),s=M.newSong('Schon da',{insts:['violin','flute'],bars:10,ks:-2});s.measures.forEach(m=>{m.ev[s.parts[0].staves[0].id]=[M.newEvent(1,0,[M.midiToNote(70,'treble',-2)])]});await atelier.store.put(s);localStorage.setItem('t-id',s.id)});
await newSong(p,'Leer',['flute']);await p.click('#b-hum');await p.setInputFiles('#h-file',tief);await p.waitForSelector('.hum-sheet',{timeout:20000});await p.click('[data-a=in]');await W(500);
ok(await S(()=>atelier.song.measures[0].ks===1&&atelier.song.parts[0].staves[0].clef==='treble'),'Flöte: Violinschlüssel, G-Dur');
await c.close();done();
