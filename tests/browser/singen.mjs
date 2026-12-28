// Der Chor singt den Liedtext: Wiedergabe, Änderungen unterwegs, Schleife, WAV, Schalter „ohne Text“, ohne Netz
import {start,ok,done} from './helfer.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block'}});
const S=(f,a)=>p.evaluate(f,a),W=ms=>p.waitForTimeout(ms);
const pick=async t=>{await p.click('#b-more');await p.click(`dialog button:has-text("${t}")`)};
await pick('Beispiel mit singendem Chor');await p.waitForFunction(()=>atelier.song.title.startsWith('Alle Vögel'));
// Pegel am Ausgang mitmessen
const live=()=>S(()=>{const q=atelier.player;return {pos:q.position(),playing:q.playing,hold:q.hold??null,on:q.singing.filter(x=>x.v&&x.v.end>q.ctx.currentTime&&x.when<q.ctx.currentTime).length,parts:new Set(q.singing.filter(x=>x.v).map(x=>x.part)).size,all:q.singing.length}});
let t0=Date.now();await p.click('#b-play');await p.waitForFunction(()=>atelier.player.playing&&atelier.player.hold==null);console.log('  Startzeit',Date.now()-t0,'ms');
await S(()=>{const q=atelier.player,a=q.ctx.createAnalyser();a.fftSize=2048;q.mix.out.connect(a);window.laut=()=>{const d=new Float32Array(2048);a.getFloatTimeDomainData(d);return Math.sqrt(d.reduce((x,y)=>x+y*y,0)/2048)}});
await W(1500);let l=await live();ok(l.on===4&&l.parts===4,'vier Stimmen singen',JSON.stringify(l));ok(await S(()=>laut())>.005,'es klingt',await S(()=>laut()));
ok(await S(()=>document.querySelectorAll('#paper .on').length)>=4,'gesungene Noten leuchten');
await S(()=>document.querySelector('#t-up,#b-tup')?.click());
await S(()=>{const q=atelier.player,s=atelier.song;s.tempo=120;q.setSong(s)});await W(1200);l=await live();ok(l.on===4,'Tempo während des Singens: keine doppelte Stimme',JSON.stringify(l));
const drift=await S(()=>{const q=atelier.player,b=q.segs.at(-1).base;return Math.max(...q.singing.map(x=>Math.abs(x.when-b-x.p.s)))});ok(drift<.06,'Gesang bleibt im Takt',drift);
await S(()=>atelier.player.seek(1920*4));await p.waitForFunction(()=>atelier.player.hold==null);await W(700);l=await live();ok(l.playing&&l.pos>1920*4&&l.on===4,'Springen',JSON.stringify(l));
await S(()=>{atelier.player.loop={a:0,b:1920*2};atelier.player.seek(1920)});await p.waitForFunction(()=>atelier.player.hold==null);let max=0,back=false,prev=0;for(let i=0;i<40;i++){const x=await live();if(x.pos<prev)back=true;prev=x.pos;max=Math.max(max,x.on);await W(100)}ok(back&&max<=8&&max>=4,'Schleife singt weiter',[back,max]);
await S(()=>{atelier.player.loop=null});await p.click('#b-play');l=await live();ok(!l.playing&&l.all===0,'Pause beendet den Gesang');
await S(()=>{const q=atelier.player;q.play(0);q.pause()});await W(1500);ok(!(await live()).playing,'Sofort wieder Pause bleibt Pause');
await p.click('#b-play');await p.waitForFunction(()=>atelier.player.playing&&atelier.player.hold==null);await p.click('#b-play');ok(!(await live()).playing,'Danach geht die Wiedergabe wieder');
// WAV mit und ohne Text
const wav=()=>S(async()=>{const s=JSON.parse(JSON.stringify(atelier.song));s.measures=s.measures.slice(0,2);delete s.measures[0].rs;s.parts.forEach(q=>{q.mute=!q.inst.match(/soprano/)});const b=await atelier.songWav(s),d=new Int16Array(await b.arrayBuffer(),44);let e=0,hi=0,pk=0;for(let i=2;i<d.length;i+=2){e+=d[i]**2;hi+=(d[i]-d[i-2])**2;pk=Math.max(pk,Math.abs(d[i]))}return {rms:Math.sqrt(e/d.length*2)/32768,zisch:hi/e,pk:pk/32768}});
const mit=await wav();ok(mit.rms>.01&&mit.pk<.98,'WAV mit Gesang',JSON.stringify(mit));
await S(()=>document.querySelector('#mixer [data-x=menu]')?.click());await W(100);
if(!await p.$('dialog button:has-text("Ohne Text")'))console.log('  Menü',await S(()=>[...document.querySelectorAll('#mixer [data-p] button')].slice(0,8).map(b=>b.outerHTML.slice(0,90)).join('\n')));
await p.click('dialog button:has-text("Ohne Text")');ok(await S(()=>atelier.song.parts[0].sing===false),'Sopran singt ohne Text');
const ohne=await wav();ok(ohne.rms>.01&&ohne.zisch!==mit.zisch,'WAV ohne Text',JSON.stringify(ohne));console.log('  Lautstärke mit zu ohne Text',(mit.rms/ohne.rms).toFixed(2));
await c.close();
// Fehlen die Chordateien, spielt das übrige Lied trotzdem und die App sagt Bescheid
{const {c,p}=await start({ctx:{serviceWorkers:'block'}});await p.route('**/stimme.bin',r=>r.abort());await p.click('#b-more');await p.click('dialog button:has-text("Beispiel mit singendem Chor")');await p.click('#b-play');await p.waitForFunction(()=>atelier.player.playing);await p.waitForTimeout(900);const n=await p.evaluate(()=>[atelier.player.live.size,atelier.player.sung.length,document.querySelector('#toasts').innerText]);ok(n[0]>1&&n[1]===0&&/ohne Chor/.test(n[2]),'Ohne Chordateien spielt das Klavier weiter',JSON.stringify(n));await c.close()}
// Klaviatur: Eine Chorstimme antwortet schnell und hört beim Loslassen auf
{const {c,p}=await start({ctx:{serviceWorkers:'block'}});await p.click('#b-more');await p.click('dialog button:has-text("Beispiel mit singendem Chor")');await p.waitForTimeout(300);
const r=await p.evaluate(async()=>{const q=atelier.player,s=atelier.song,z=[];await q.note(s.parts[0],70,.3);for(const m of [67,72,76]){const t=performance.now(),v=await q.note(s.parts[0],m,Infinity);z.push(Math.round(performance.now()-t));const e=v.end;v.stop(q.ctx.currentTime+.2);if(!(e>1))throw new Error('kein Ton')}return z});ok(Math.max(...r)<600,'Töne einzeln anspielen [ms]',r.join());await c.close()}
done();
