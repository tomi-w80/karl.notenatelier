// Version 6: Übemodus, Tonhöhe, Bühne ohne verdeckte Instrumente
import {start,ok,done} from './helfer.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block'}});
const S=(f,a)=>p.evaluate(f,a),W=ms=>p.waitForTimeout(ms);
const beispiel=async t=>{await p.click('#b-more');await p.click(`dialog button:has-text("${t}")`);await W(400)};
await beispiel('Beispiel für Chor und Orchester');
// ---- Bühne: niemand verdeckt den anderen ----
const eng=()=>S(()=>{const s=[...document.querySelectorAll('#podium .seat')].map(b=>[b.textContent,b.getBoundingClientRect()]),o=[];s.forEach(([a,r],i)=>s.slice(i+1).forEach(([b,q])=>{if(r.left<q.right-1&&q.left<r.right-1&&r.top<q.bottom-1&&q.top<r.bottom-1)o.push(a+'/'+b)}));return o.join()});
const vorher=await S(()=>JSON.stringify(atelier.song));
await p.click('#mixer [data-x=stage]');await W(200);ok(await eng()==='','niemand verdeckt',await eng());
ok(await S(()=>JSON.stringify(atelier.song))===vorher,'Lied dabei unverändert');
const zieh=await S(()=>{const o=document.querySelector('#podium').getBoundingClientRect(),b=[...document.querySelectorAll('#podium .seat')],r=b.find(x=>x.textContent==='Harfe').getBoundingClientRect(),q=b.find(x=>x.textContent==='Alt').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,q.x+q.width/2,q.y+q.height/2,o.x,o.y]});
await p.mouse.move(zieh[0],zieh[1]);await p.mouse.down();await p.mouse.move(zieh[2],zieh[3],{steps:6});await p.mouse.up();await W(100);
const harfe=await S(()=>{const o=document.querySelector('#podium').getBoundingClientRect(),r=[...document.querySelectorAll('#podium .seat')].find(x=>x.textContent==='Harfe').getBoundingClientRect();return [r.x+r.width/2-o.x,r.y+r.height/2-o.y]});
ok(Math.hypot(harfe[0]+zieh[4]-zieh[2],harfe[1]+zieh[5]-zieh[3])<6,'Harfe steht, wo man sie loslässt');ok(await eng()==='','Alt macht Platz',await eng());
await p.keyboard.press('Escape');await p.click('#b-undo');
// ---- Tonhöhe ----
const klang=()=>S(()=>atelier.player.C.notes.filter(n=>atelier.song.parts.find(q=>q.id===n.part).inst!=='drums').map(n=>n.midi).join());
const k0=await klang(),n0=await S(()=>JSON.stringify(atelier.song.measures));
await p.click('#mixer [data-x=pitch]');for(let i=0;i<3;i++)await p.click('dialog [data-n="1"]');
ok(await klang()===k0.split(',').map(x=>+x+3).join(),'alles 3 Halbtöne höher');ok((await p.textContent('#pn')).includes('3 Halbtöne höher'),'Anzeige stimmt');ok(await p.locator('.ranges tr').count()===4,'Tonumfang für vier Chorstimmen');
for(let i=0;i<5;i++)await p.click('dialog [data-n="1"]');ok(await p.locator('.ranges .bad').count()>0,'warnt bei zu hohen Tönen');
await p.click('dialog [data-n="0"]');ok(await S(()=>JSON.stringify(atelier.song.measures))===n0,'„Wie vorher“ stellt alles genau wieder her');
await p.click('dialog [data-n="-1"]');await p.keyboard.press('Escape');ok(await klang()===k0.split(',').map(x=>+x-1).join(),'bleibt nach dem Schließen');
await p.click('#b-undo');ok(await S(()=>JSON.stringify(atelier.song.measures))===n0,'ein Schritt zurück genügt');
// ---- Übemodus ----
await beispiel('singendem Chor');const lied=await S(()=>JSON.stringify([atelier.song.parts,atelier.song.measures,atelier.song.tempo]));
const sek=await S(()=>atelier.player.C.seconds);
await p.click('#b-practice');await p.selectOption('#ue-part',{label:'Tenor'});await W(150);
const farbe=await S(()=>{const t=atelier.song.parts.find(q=>q.inst==='tenor'),ids=new Set(atelier.song.measures.flatMap(m=>(m.ev[t.staves[0].id]||[]).map(e=>e.id)));const g=[...document.querySelectorAll('.ev')];return [g.filter(x=>x.classList.contains('mine')).length,g.filter(x=>ids.has(x.dataset.id.split(' ')[0].replace('~',''))).length]});
ok(farbe[0]>10&&farbe[0]===farbe[1],'Tenor ist farbig, sonst niemand',farbe.join());
for(let i=0;i<5;i++)await p.click('[data-u=slow]');ok(Math.abs(await S(()=>atelier.player.C.seconds)-sek/.75)<.3,'drei Viertel des Tempos');
const laut=await S(()=>atelier.player.song.parts.map(q=>[q.inst,q.vol]));ok(laut.every(([i,v])=>i==='tenor'?v===.9:v<.5),'eigene Stimme lauter',JSON.stringify(laut));
await p.selectOption('#ue-place','own');await p.click('[data-u="from+"]');await p.click('[data-u="from+"]');for(let i=0;i<8;i++)await p.click('[data-u="to-"]');
const r=await S(()=>{const q=atelier.player;return [q.range(),q.C.starts[2],q.C.starts[4],q.tick,document.querySelectorAll('.place').length]});ok(r[0].a===r[1]&&r[0].b===r[2]&&r[3]===r[1],'Schleife Takt 3 bis 4',JSON.stringify(r));ok(r[4]>0,'Stelle ist im Blatt markiert');
await p.click('[data-u=tone]');await p.waitForSelector('.toast:has-text("Tenor beginnt mit")');ok(true,'Anfangston: '+await p.textContent('.toast:has-text("Tenor beginnt")'));
await p.click('#b-play');await p.waitForFunction(()=>atelier.player.playing&&atelier.player.hold==null&&atelier.player.begin,null,{timeout:20000});
const z=await S(async()=>{const q=atelier.player,t0=q.ctx.currentTime,vor=q.begin-t0,pos=q.position(),laut=q.singing.filter(x=>x.v&&x.when<q.begin-.01).length;while(q.ctx.currentTime<q.begin+.25)await new Promise(r=>setTimeout(r,20));return {vor,pos,laut,takt:q.lead(q.entry),nach:q.position()-q.entry}});
ok(z.pos===r[1]&&z.vor>z.takt.beat*(z.takt.n-1),'zählt einen Takt vor',JSON.stringify(z));ok(z.laut===0,'beim Einzählen singt niemand');ok(z.nach>50,'danach läuft es los');
await p.waitForFunction(()=>atelier.player.segs.length>1&&atelier.player.ctx.currentTime>atelier.player.segs[1].from,null,{timeout:15000});const w=await S(()=>[atelier.player.position(),atelier.player.range()]);ok(w[0]>=w[1].a&&w[0]<w[1].b,'Schleife springt zurück',JSON.stringify(w));
await p.locator('[data-k=me]').fill('0');ok(await S(()=>atelier.player.playing&&atelier.player.song.parts.find(q=>q.inst==='tenor').vol===0),'eigene Stimme aus, Musik läuft weiter');
await p.click('[data-u=only]');await W(200);ok(await S(()=>atelier.layout.systems[0].staves.length)===1,'nur meine Noten');
await p.keyboard.press('Control+z');await p.keyboard.press('c');
await p.click('[data-u=leave]');await W(200);ok(await S(()=>!atelier.player.playing&&!document.querySelector('.mine')&&document.querySelector('#practice').hidden&&!atelier.player.loop&&!atelier.player.countIn),'Üben beendet');
ok(await S(()=>JSON.stringify([atelier.song.parts,atelier.song.measures,atelier.song.tempo]))===lied,'das Lied ist unverändert');ok(Math.abs(await S(()=>atelier.player.C.seconds)-sek)<.01,'altes Tempo wieder da');
await p.click('#b-practice');ok(await S(()=>document.querySelector('.ue-speed b').textContent==='75 %'&&document.querySelector('#ue-part').selectedOptions[0].text==='Tenor'),'Einstellungen gemerkt');await p.click('#b-conduct');await W(200);ok(await S(()=>document.querySelector('#practice').hidden&&!document.querySelector('#conduct').hidden),'Wechsel zum Dirigieren');await p.click('#b-conduct');
await c.close();
// ---- Handy ----
{const {c,p}=await start({ctx:{serviceWorkers:'block',viewport:{width:390,height:844}}});await p.click('#b-more');await p.click('dialog button:has-text("Beispiel für Chor und Orchester")');await p.waitForTimeout(400);
await p.click('#b-mixer');await p.click('#mixer [data-x=stage]');await p.waitForTimeout(200);
ok(await p.evaluate(()=>{const s=[...document.querySelectorAll('#podium .seat')].map(b=>b.getBoundingClientRect());return s.every((r,i)=>s.slice(i+1).every(q=>!(r.left<q.right-1&&q.left<r.right-1&&r.top<q.bottom-1&&q.top<r.bottom-1)))}),'Handy: niemand verdeckt');await p.keyboard.press('Escape');
await p.click('#b-practice');await p.waitForTimeout(300);ok(await p.evaluate(()=>document.documentElement.scrollWidth<=390&&document.querySelector('#scroll').clientHeight>300&&atelier.layout.systems[0].staves.length===1),'Handy: Üben passt auf den Schirm');await c.close()}
done();
