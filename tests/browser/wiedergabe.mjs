// Wiedergabe: Pause, Stelle, Solo, Stumm, Tempo, Wiederholen
import {start,newSong,at,ev,ok,done} from './helfer.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block'}});
const st=()=>p.evaluate(()=>{const P=atelier.player;return {on:P.playing,t:P.position(),marks:[...document.querySelectorAll('.ev.on')].length,ctx:P.ctx?.state}});
const lvl=(ms=500)=>p.evaluate(async ms=>{const P=atelier.player,a=P.ctx.createAnalyser();a.fftSize=2048;const n=P.mix.out;if(!n)return 'kein Ausgang: '+Object.keys(P);n.connect(a);const b=new Float32Array(2048);let m=0;const t=performance.now();while(performance.now()-t<ms){a.getFloatTimeDomainData(b);for(const v of b)m=Math.max(m,Math.abs(v));await new Promise(r=>setTimeout(r,20))}n.disconnect(a);return m},ms);
await p.waitForTimeout(1500);
await p.click('#b-play');await p.waitForFunction(()=>atelier.player.playing);await p.waitForTimeout(900);let a=await st();ok(a.on&&a.t>0&&a.marks>0,'spielt und markiert',JSON.stringify(a));console.log('  Pegel',await lvl());
const col=await p.evaluate(()=>{const g=document.querySelector('.ev.on');return getComputedStyle(g).color+' '+getComputedStyle(g.querySelector('path,use')).fill});console.log('  Farbe',col);

await p.click('#b-play');a=await st();const t1=a.t;await p.waitForTimeout(300);ok(!(await st()).on&&Math.abs((await st()).t-t1)<2,'Pause hält Stelle',t1);
await p.click('#b-play');await p.waitForTimeout(400);ok((await st()).t>t1,'weiter ab Stelle');
await p.evaluate(()=>{const r=document.querySelector('#r-pos');r.value=480*4*8;r.dispatchEvent(new Event('input',{bubbles:true}))});await p.waitForTimeout(700);a=await st();ok(a.t>480*32&&a.t<480*36,'Stelle verschieben beim Spielen',a.t);const nm=a.marks;ok(nm>=3,'mehrere Stimmen gleichzeitig markiert',nm);
const all=await lvl(700);await p.click('.part:nth-child(2) .solo');await p.waitForTimeout(500);const solo=await lvl(700);await p.click('.part:nth-child(2) .solo');console.log('  Pegel alle/solo',all,solo);
for(let i=2;i<=5;i++)await p.click(`.part:nth-child(${i}) .mute`);await p.waitForTimeout(900);const mute=await lvl(500);ok(mute<.01,'alle stumm → still',mute);for(let i=2;i<=5;i++)await p.click(`.part:nth-child(${i}) .mute`);
await p.click('#b-metro');await p.click('#b-stop');await p.waitForTimeout(100);a=await st();ok(!a.on&&a.t===0,'Stopp → Anfang',JSON.stringify(a));
await p.click('#b-fast');ok(await p.evaluate(()=>atelier.song.tempo)===108,'Tempo +');await p.click('#b-tempo');await p.fill('#ask','240');await p.keyboard.press('Enter');ok(await p.evaluate(()=>atelier.song.tempo)===240,'Tempo eingeben');
await p.click('[data-loop="0"]');const L=await p.evaluate(()=>atelier.player.loop);await p.click('#b-play');await p.waitForFunction(()=>atelier.player.playing);const seen=[];for(let i=0;i<30;i++){seen.push((await st()).t);await p.waitForTimeout(100+L.b/480*0)}const wraps=seen.filter((v,i)=>i&&v<seen[i-1]).length;console.log('  Schleife',JSON.stringify(L),wraps,Math.max(...seen));const len=(L.b-L.a)/480*.25;ok(Math.max(...seen)<=L.b+5&&(wraps>0||len>3),'Abschnitt wiederholt',`Länge ${len}s`);
await p.click('#b-stop');await c.close();done();
