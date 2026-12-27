// Version 4: Orchester, Zeichen, Besetzung, Mischpult, Liedtext, Dirigentenmodus, gezeichnete Zeichen, altes Lied
import fs from 'node:fs';import path from 'node:path';
import {start,newSong,at,ev,draw,ok,done,TMP,URL0} from './helfer.mjs';
const W=+process.env.WARTEN||760;
const {c,p}=await start({ctx:{serviceWorkers:'block'}});
const S=f=>p.evaluate(f),head=(mi,si,k)=>p.evaluate(([mi,si,k])=>{const S=atelier.layout.systems.find(S=>S.measures.some(m=>m.mi===mi)),m=S.measures.find(m=>m.mi===mi),st=S.staves[si],e=S.events.filter(e=>e.mi===mi&&e.sid===st.sid&&!e.ghost)[k];return [e.x+e.w/2-(m.cx??m.x),e.heads[0].y-st.y]},[mi,si,k]);
const tapN=async(mi,si,k)=>{const h=await head(mi,si,k),[a,b]=await at(p,mi,si,...h);await p.mouse.click(a,b);await p.waitForTimeout(80)};
// Note ans Ende des Takts setzen
const add=async(mi,y)=>{const x=await p.evaluate(mi=>{const m=atelier.layout.systems.flatMap(S=>S.measures).find(m=>m.mi===mi);return m.x+m.w-(m.cx??m.x)-.7},mi),[a,b]=await at(p,mi,0,x,y);await p.mouse.click(a,b);await p.waitForTimeout(50)};
const e0=(mi,k,si=0)=>p.evaluate(([mi,k,si])=>{const s=atelier.song;return s.measures[mi].ev[s.parts.flatMap(q=>q.staves)[si].id][k]},[mi,k,si]);
// ---- Klangdateien: keine darf stumm sein ----
const SO=[...(await (await fetch(new URL('sw.js',URL0))).text()).match(/const SOUNDS = \{([\s\S]*?)\};/)[1].matchAll(/(\w+): '([^']+)'/g)].flatMap(([,i,l])=>l.split(' ').map(n=>`${i}_${n}`));
const still=await p.evaluate(async L=>{const c=new OfflineAudioContext(1,1,22050),out=[];
 await Promise.all(L.map(async f=>{const b=await c.decodeAudioData(await (await fetch(`klang/${f}.mp3`)).arrayBuffer()),d=b.getChannelData(0);let m=0;for(let i=0;i<d.length;i+=3)m=Math.max(m,Math.abs(d[i]));if(m<.005)out.push(f)}));return [L.length,out]},SO);
ok(still[0]>280&&!still[1].length,'alle Klänge hörbar',JSON.stringify(still));
// ---- Orchester zusammenstellen ----
await newSong(p,'Orchester',['violin'],{bars:4});
await p.click('#mixer [data-x=cast]');await p.click('dialog button:has-text("Sinfonieorchester")');await p.click('dialog #ok');await p.waitForTimeout(400);
ok(await S(()=>atelier.song.parts.length)>=16,'Sinfonieorchester',await S(()=>atelier.song.parts.map(q=>q.name).join(', ')));
ok(await S(()=>atelier.layout.systems[0].staves.length===atelier.song.parts.flatMap(q=>q.staves).length),'eigene Notensysteme');
await p.click('#mixer [data-x=cast]');await p.click('dialog [data-k=tuba] [data-less]');await p.click('dialog [data-k=sax] [data-i=sax]');await p.click('dialog #ok');await p.waitForTimeout(300);
ok(await S(()=>!atelier.song.parts.some(q=>q.inst==='tuba')&&atelier.song.parts.some(q=>q.inst==='sax')),'Tuba weg, Saxofon dazu');
await p.click('#b-undo');ok(await S(()=>atelier.song.parts.some(q=>q.inst==='tuba')),'Rückgängig');
// ---- Zeichen setzen ----
await newSong(p,'Zeichen',['violin','cello','flute'],{bars:4});await p.click('[data-d="4"]');
for(let m=0;m<2;m++)for(let i=0;i<4;i++)await add(m,2-i*.5);
ok((await ev(p,0,0)).length===4&&(await ev(p,1,0)).length===4,'acht Viertel');
await p.click('[data-mode=select]');if(await p.isHidden('#signs'))await p.click('#m-signs');
const sign=k=>p.click(`#signs [data-sign="${k}"]`);
await tapN(0,0,0);await sign('p');ok((await e0(0,0)).dyn==='p','p gesetzt');await sign('st');await sign('ac');ok((await e0(0,0)).art.sort().join()==='ac,st','Staccato und Akzent');await sign('st');ok((await e0(0,0)).art.join()==='ac','Staccato wieder weg');
await sign('<');await tapN(0,0,3);ok((await e0(0,0)).hp==='<'&&(await e0(0,3)).hpe,'Crescendo');
await p.keyboard.press('Escape');await sign('sl');await tapN(1,0,0);await tapN(1,0,3);ok((await e0(1,0)).sl&&(await e0(1,3)).sle,'Bindebogen');
await p.keyboard.press('Escape');await sign('fe');await tapN(1,0,3);ok((await e0(1,3)).art?.join()==='fe','Fermate');
await p.keyboard.press('Escape');await sign('rs');await tapN(0,0,1);await p.keyboard.press('Escape');await sign('re');await tapN(1,0,1);ok(await S(()=>atelier.song.measures[0].rs&&atelier.song.measures[1].re===2),'Wiederholung');
const amp=await S(()=>{const C=atelier.player.C;return [C.order.join(),C.notes.slice(0,4).map(n=>n.amp)]});ok(amp[0]==='0,1,0,1,2,3'&&amp[1][3]>amp[1][1],'Wiederholung und Crescendo klingen',JSON.stringify(amp));
// ---- Besetzung ----
await p.keyboard.press('Escape');await sign('ens');await p.click('dialog [data-k=duett]');ok(await p.isDisabled('dialog #ok'),'Duett braucht zwei');
await p.click('dialog .chips [data-p] >> nth=1');await p.click('dialog #ok');ok(await S(()=>{const e=atelier.song.measures.find(m=>m.ens)?.ens;return e?.k==='duett'&&e.p.length===2}),'Duett gekennzeichnet');
// ---- Mischpult ----
await p.click('#mixer [data-x=more]');await p.evaluate(()=>{for(const [k,v] of [['pan',10],['rev',90],['vol',40]]){const i=document.querySelector(`#mixer input[data-k=${k}]`);i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))}});
ok(await S(()=>{const q=atelier.song.parts[0];return Math.abs(q.pan+.8)<.01&&q.rev===.9&&q.vol===.4}),'Lautstärke, Stereo, Hall',await S(()=>JSON.stringify(atelier.song.parts[0])));
await p.click('#mixer [data-x=eye] >> nth=1');ok(await S(()=>atelier.layout.systems[0].staves.length===2&&atelier.song.parts.length===3),'Stimme ausgeblendet');await p.click('#mixer [data-x=eye] >> nth=1');
// ---- Liedtext ----
await tapN(0,0,0);await sign('ly');await p.keyboard.type('Al-le Vög-lein sind ');await p.waitForTimeout(80);await p.click('#ly-x');
ok(await S(()=>{const s=atelier.song,l=s.measures.slice(0,2).flatMap(m=>m.ev[s.parts[0].staves[0].id]);return l.map(e=>e.ly?.[0]||'').join('|')})==='Al-|le|Vög-|lein|sind|||','Liedtext mit Tastatur',await S(()=>atelier.song.measures.slice(0,2).flatMap(m=>m.ev[atelier.song.parts[0].staves[0].id]).map(e=>e.ly?.[0]||'').join('|')));
// ---- Dirigentenmodus ----
await p.click('#b-more');await p.click('dialog button:has-text("Chor und Orchester")');await p.waitForTimeout(500);
await p.click('#b-conduct');await p.waitForTimeout(300);ok(await S(()=>atelier.layout.systems[0].h*atelier.scale<=document.querySelector('#scroll').clientHeight),'ganze Partitur auf dem Schirm');
await p.click('#b-play');await p.waitForTimeout(8200);
const cd=await S(()=>({on:[...document.querySelectorAll('.cd-parts .on')].map(x=>x.innerText.replace(/\s+/g,' ')),bar:document.querySelector('.cd-bar').innerText,ens:document.querySelector('.cd-ens').textContent,red:document.querySelectorAll('.sys .on').length,top:document.querySelector('#scroll').scrollTop}));
ok(cd.on.length===4&&/Sopran [A-H]/.test(cd.on[0])&&cd.ens==='Quartett'&&cd.red>0&&cd.top>50,'zeigt Spieler, Noten und läuft mit',JSON.stringify(cd));
await p.click('#b-stop');await p.keyboard.press('Escape');ok(await p.isVisible('.tools'),'Dirigentenmodus beendet');
// ---- Gezeichnete Zeichen ----
await newSong(p,'Gezeichnet',['violin'],{bars:4});await p.click('[data-d="4"]');
for(let i=0;i<4;i++)await add(0,2);
await p.click('[data-mode=draw]');await p.waitForTimeout(400);
const H=[];for(let i=0;i<4;i++)H.push((await head(0,0,i))[0]);
const ln=(a,b,x,y,n=14)=>Array.from({length:n+1},(_,i)=>[a+(x-a)*i/n,b+(y-b)*i/n]);
await draw(p,0,0,0,[ln(H[0],7,H[3],6.2),ln(H[0],7,H[3],7.8)],{wait:W});ok((await e0(0,0)).hp==='<'&&(await e0(0,3)).hpe,'Gabel gezeichnet',JSON.stringify(await e0(0,0)));
await draw(p,0,0,0,[Array.from({length:17},(_,i)=>[H[1]+(H[2]-H[1])*i/16,.6-Math.sin(i/16*Math.PI)*.8])],{wait:W});ok((await e0(0,1)).n[0].t,'Haltebogen gezeichnet',JSON.stringify(await e0(0,1)));
await draw(p,0,0,0,[Array.from({length:17},(_,i)=>[H[3]-1.2+2.4*i/16,-1-Math.sin(i/16*Math.PI)*1.3]),[[H[3],-1.4],[H[3]+.05,-1.3]]],{wait:W});ok((await e0(0,3)).art?.join()==='fe','Fermate gezeichnet',JSON.stringify(await e0(0,3)));
// p: Strich nach unten, dann Bauch
await draw(p,0,0,0,[ln(H[2],6,H[2]-.3,8.6),Array.from({length:18},(_,i)=>{const a=-2.6+i/17*5.2;return [H[2]+.55+Math.cos(a)*.65,6.8+Math.sin(a)*.75]})],{wait:W});ok((await e0(0,2)).dyn==='p','p gezeichnet',JSON.stringify(await e0(0,2)));
ok(await p.isVisible('#card [data-dyn=mf]'),'Korrekturkarte');await p.click('#card [data-dyn=mp]');ok((await e0(0,2)).dyn==='mp','p in mp korrigiert');
// ---- Lied aus Version 1 öffnen ----
const alt=JSON.parse(fs.readFileSync(new URL('../daten/lied-version-1.json',import.meta.url))),f=path.join(TMP,'alt.json');
await p.click('[data-mode=select]');await p.evaluate(s=>{window.__alt=JSON.stringify(s)},alt.song);
fs.writeFileSync(f,JSON.stringify(alt.song));await p.click('#b-songs');const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('dialog [data-a=import], dialog button:has-text("öffnen") >> nth=0')]);await fc.setFiles(f);
await p.waitForFunction(()=>/Altes Lied/.test(atelier.song.title));ok(await p.evaluate(()=>JSON.stringify(atelier.song.measures)===JSON.stringify(JSON.parse(window.__alt).measures)&&atelier.song.parts.length===10),'Lied aus Version 1');
await c.close();done();
