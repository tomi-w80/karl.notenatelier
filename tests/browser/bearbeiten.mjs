// Noten bearbeiten, Takte, Abschnitte, Instrumente, Klaviatur
import {start,newSong,at,ev,ok,done} from './helfer.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block'}});
const J=async(mi,si=0)=>JSON.stringify((await ev(p,mi,si)).map(e=>e.d+(e.dot?'.':'')+(e.n.length?':'+e.n.join('+'):'r')));
const tap=async(mi,si,x,y)=>{const [a,b]=await at(p,mi,si,x,y);await p.mouse.click(a,b);await p.waitForTimeout(40)};
const head=(mi,si,k,h=0)=>p.evaluate(([mi,si,k,h])=>{const S=atelier.layout.systems.find(S=>S.measures.some(m=>m.mi===mi)),m=S.measures.find(m=>m.mi===mi),st=S.staves[si],e=S.events.filter(e=>e.mi===mi&&e.sid===st.sid&&!e.ghost)[k];return [e.x+e.w/2-(m.cx??m.x),(e.rest?e.y:e.heads[h].y)-st.y]},[mi,si,k,h]);
const drag=async(mi,si,k,dx,dy,to)=>{const h=await head(mi,si,k),[a,b,s]=await at(p,mi,si,...h);let t=[a+dx*s,b+dy*s];if(to)t=await at(p,...to);await p.mouse.move(a,b);await p.mouse.down();await p.mouse.move((a+t[0])/2,(b+t[1])/2,{steps:4});await p.mouse.move(...t,{steps:4});await p.mouse.up();await p.waitForTimeout(60)};
await newSong(p,'Setzen',['piano','violin'],{bars:4});
await p.click('[data-d="4"]');await tap(0,0,2,2);ok(await J(0)==='["4:34"]','Setzen per Tipp',await J(0));
await tap(0,0,8,1);await tap(0,0,12,3);ok(await J(0)==='["4:34","4:36","4:32"]','Drei Noten',await J(0));
let h=await head(0,0,0);await tap(0,0,h[0],3);ok(await J(0)==='["4:32+34","4:36","4:32"]','Akkord',await J(0));
await p.click('[data-mode=select]');await drag(0,0,1,0,1);ok(await J(0)==='["4:32+34","4:34","4:32"]','Höhe ziehen',await J(0));
h=await head(0,0,2);await tap(0,0,...h);await p.click('#card [data-v="8"][data-r=""]');ok(await J(0)==='["4:32+34","4:34","8:32"]','Wert ändern',await J(0));
await p.click('#card [data-c=dot]');ok(/8\.:32/.test(await J(0)),'Punktieren',await J(0));await p.click('#card [data-a="-1"]');ok(/8\.:32b/.test(await J(0)),'B davor',await J(0));
await p.click('#card [data-a="0"]');ok(/8\.:32n/.test(await J(0)),'Auflösungszeichen',await J(0));await p.click('#card [data-v="8"][data-r="1"]');ok(/8\.r/.test(await J(0)),'In Pause',await J(0));
await p.click('#b-undo');await p.click('#b-undo');await p.click('#b-undo');await p.click('#b-undo');ok(await J(0)==='["4:32+34","4:34","8:32"]','4× Rückgängig',await J(0));await p.click('#b-redo');ok(/8\.:32/.test(await J(0)),'Wiederholen',await J(0));await p.click('#b-undo');await p.click('#b-undo');
await drag(0,0,2,0,0,[1,0,5,3]);console.log('  in anderen Takt',await J(0),await J(1));ok(await J(1)==='["4:32"]','Note in nächsten Takt',await J(1));
await drag(0,0,1,0,0,[0,0,.2,0]);console.log('  nach vorn',await J(0));
await drag(0,0,0,0,0,[0,2,4,2]);console.log('  auf andere Zeile',await J(0,0),await J(0,2));
h=await head(1,0,0);await tap(1,0,...h);await p.keyboard.press('Delete');ok(/^(\[\]|\["4r"\])$/.test(await J(1)),'Löschen',await J(1));
await p.click('[data-mode=erase]');h=await head(0,0,0);await tap(0,0,...h);console.log('  radiert',await J(0));
// Takte, Notenzeilen, Abschnitte
const M=()=>p.evaluate(()=>[atelier.song.measures.length,atelier.layout.systems.length,atelier.song.measures.filter(m=>m.sec).map(m=>m.sec.name).join()]);
let a=await M();await p.click('[data-add="1"]');let b=await M();ok(b[0]===a[0]+1,'+ Takt',b);await p.click('[data-add="4"]');let d=await M();ok(d[0]===b[0]+4&&d[1]>b[1],'+ Notenzeile',d);
for(const n of ['Strophe 1','Refrain','Bridge','Outro']){await p.click('[data-newsec]');await p.click(`dialog [data-n="${n}"]`);await p.waitForTimeout(60)}
d=await M();ok(d[0]===b[0]+4+16&&/Strophe 1,Refrain,Bridge,Outro/.test(d[2]),'4 Abschnitte',d);
await p.click('[data-sec="2"]');await p.click('dialog [data-a=dup]');const wo=await p.inputValue('#cw');await p.selectOption('#cw','4');await p.click('dialog .go');ok(wo==='3','Vorschlag: vor dem Outro',wo);ok(await p.evaluate(()=>{const h=document.querySelector('[data-copy="5"]').getBoundingClientRect(),s=document.querySelector('#scroll').getBoundingClientRect();return h.top>=s.top&&h.bottom<=s.bottom}),'Kopie ist gleich zu sehen');d=await M();ok(d[0]===b[0]+24&&/Outro,Refrain 2$/.test(d[2]),'Abschnitt ans Ende kopiert',d);
await p.click('[data-copy="2"]');await p.fill('#cn','Mitte');await p.selectOption('#cw','2');await p.click('dialog .go');d=await M();ok(/Refrain,Mitte,Bridge/.test(d[2]),'Abschnitt mit eigenem Namen dahinter kopiert',d);await p.click('#b-undo');d=await M();ok(d[0]===b[0]+24&&!/Mitte/.test(d[2]),'Kopieren rückgängig',d);
await p.click('[data-sec="1"]');await p.click('dialog [data-a=del]');await p.click('#yes');await p.waitForTimeout(150);d=await M();ok(!/Strophe/.test(d[2]),'Abschnitt gelöscht',d);
// Instrumente
for(const i of ['cello','drums','trumpet','synth','organ','flute','guitar','bass']){await p.click('#mixer [data-x=add]');await p.click(`dialog [data-i=${i}]`);if(i==='organ'||i==='synth')await p.click('dialog [data-h=r]');await p.waitForTimeout(30)}
ok(await p.evaluate(()=>atelier.song.parts.length)===10,'10 Stimmen');await p.click('#mixer [data-x=add]');await p.click('dialog [data-i=piano]');await p.click('dialog [data-h="2"]');ok(await p.evaluate(()=>atelier.song.parts.at(-1).staves.map(s=>s.clef).join())==='treble,bass','Klavier mit zwei Händen');
// Takt- und Tonart
await p.click('#b-title');await p.click('dialog [data-a=time]');await p.click('dialog [data-t="3/4"]');ok(await p.evaluate(()=>atelier.song.measures.every(m=>m.ts.join()==='3,4')),'Taktart 3/4');
await p.click('#b-title');await p.click('dialog [data-a=key]');await p.selectOption('#ks','-3');await p.click('#ok');ok(await p.evaluate(()=>atelier.song.measures[0].ks)===-3,'Tonart Es-Dur');
await p.click('[data-bar="1"]');await p.waitForSelector('dialog');await p.keyboard.press('Escape');
// Klaviatur
await p.evaluate(()=>{document.querySelector('#scroll').scrollTop=0});await p.click('[data-mode=select]');await tap(2,2,3,2);await p.click('#b-keys');await p.waitForTimeout(100);await p.click('[data-d="4"]');
const key=async m=>{await p.click(`#bed .wk[data-m="${m}"]`,{position:{x:15,y:140}});await p.waitForTimeout(60)};
ok(/wie gespielt/.test(await p.textContent('#k-len')),'Klaviatur schreibt anfangs wie gespielt');await p.click('#k-len');ok(/Viertel/.test(await p.textContent('#k-len')),'Fester Notenwert');
const o0=await p.textContent('.kbar');await key(72);await key(76);ok(await J(2,2)==='["4:35","4:37"]','Tasten → Noten',await J(2,2));await p.click('#k-chord');await key(72);await key(76);await key(79);ok(/"4:35\+37\+39"/.test(await J(2,2)),'Akkord über Tasten',await J(2,2));await p.click('#k-chord');
await p.click('#k-up');ok(await p.textContent('.kbar')!==o0,'Oktave höher');await p.click('#k-rest');await p.click('#k-back');await p.click('#k-rec');const q=await J(2,2);await key(84);ok(q===await J(2,2),'Nur spielen, nichts eintragen');
await c.close();done();
