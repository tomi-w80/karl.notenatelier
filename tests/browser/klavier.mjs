// Klaviatur „wie gespielt“: Druckdauer und Abstand der Töne ergeben den Notenwert
import {start,newSong,ev,ok,done} from './helfer.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block'}});
const J=async(n=1,si=0)=>{let o=[];for(let i=0;i<n;i++)o.push((await ev(p,i,si)).map(e=>e.d+(e.dot?'.':'')+(e.n.length?':'+e.n.join('+'):'r')).join(' '));return o.join(' | ')};
// Tastendrücke mit festen Zeitstempeln: [Taste, an, aus] in ms. Der Testrechner darf dabei trödeln.
const play=(list)=>p.evaluate(async list=>{const bed=document.querySelector('#bed'),t0=performance.now()+60,E=[];
  list.forEach(([m,a,b],i)=>E.push([a,'pointerdown',m,i+50],[b,'pointerup',m,i+50]));E.sort((x,y)=>x[0]-y[0]);
  for(const [t,type,m,id] of E){await new Promise(r=>setTimeout(r,Math.max(0,t0+t-performance.now())));const k=bed.querySelector(`[data-m="${m}"]`),r=k.getBoundingClientRect(),e=new PointerEvent(type,{pointerId:id,clientX:r.x+r.width/2,clientY:r.bottom-12,bubbles:true,cancelable:true});Object.defineProperty(e,'timeStamp',{value:t0+t});bed.dispatchEvent(e)}
  await new Promise(r=>setTimeout(r,60))},list);
const neu=async(t,insts=['piano'],o={})=>{await newSong(p,t,insts,{bars:4,...o});await p.evaluate(()=>{atelier.song.tempo=120});if(await p.isHidden('#keys'))await p.click('#b-keys')};
const sys=()=>p.evaluate(()=>atelier.song.measures.length);
// Tempo 120: ein Viertel dauert 500 ms
await neu('Kurz und lang');await play([[60,0,90]]);ok(await J()==='16:28','Ganz kurz → Sechzehntel',await J());
await neu('Achtel');await play([[60,0,240]]);ok(await J()==='8:28','Kurz → Achtel',await J());
await neu('Viertel');await play([[60,0,480]]);ok(await J()==='4:28','Normal → Viertel',await J());
await neu('Ganze');await play([[64,0,2000]]);ok(await J()==='1:30','Lang → Ganze',await J());
await neu('Sehr lang');await play([[64,0,2900]]);ok(await J()==='1:30','Noch länger bleibt eine Ganze',await J());
await neu('Lauf');await play([[60,0,200],[62,250,450],[64,500,700],[65,750,950],[67,1000,1460],[67,1500,1980]]);ok(await J()==='8:28 8:29 8:30 8:31 4:32 4:32','Achtellauf mit zwei Vierteln',await J());
await neu('Schnell');await play([[60,0,60],[62,125,190],[64,250,310],[65,375,440],[67,500,960]]);ok(await J()==='16:28 16:29 16:30 16:31 4:32','Schneller Lauf → Sechzehntel',await J());
await neu('Zwei zugleich');await play([[60,0,480],[64,25,500]]);ok(await J()==='4:28+30','Zwei Tasten zugleich → ein Zweiklang',await J());
await neu('Zwei nacheinander');await play([[60,0,560],[64,500,990]]);ok(await J()==='4:28 4:30','Zwei Tasten nacheinander, überlappend → zwei Noten',await J());
await neu('Punktiert');await play([[60,0,740],[62,750,980],[64,1000,1990]]);ok(await J()==='4.:28 8:29 2:30','Punktierte Viertel, Achtel, Halbe',await J());
await neu('Denkpause');await play([[60,0,480],[62,2200,2680]]);ok(await J()==='4:28 4:29','Lange Denkpause verlängert nichts',await J());
await neu('Taktgrenze');await play([[60,0,1480],[62,1500,2480]]);ok(await J(2)==='2.:28 4:29~ | 4:29','Über den Taktstrich wird gebunden',await J(2));
await neu('Anwachsen');const g=play([[60,0,1900]]);const seen=new Set();for(let i=0;i<20;i++){seen.add(await J());seen.add(await p.textContent('#k-len b'));await p.waitForTimeout(80)}await g;ok(seen.has('4:28')&&seen.has('2:28')&&seen.has('Halbe'),'Note wächst sichtbar mit',[...seen].join(', '));
ok(await sys()===4,'Keine überzähligen Takte');await p.click('#b-undo');ok(await J()==='','Eine Note = ein Schritt zurück',await J());
await neu('Zurück beim Halten');const g2=play([[60,0,1300]]);await p.waitForTimeout(700);await p.click('#b-undo');await g2;ok(await J()==='','Rückgängig während des Haltens bleibt rückgängig',await J());
await neu('Oktave beim Halten');const g3=play([[60,0,900]]);await p.waitForTimeout(400);await p.evaluate(()=>document.querySelector('#k-up').click());await g3;ok(await p.evaluate(()=>!document.querySelector('.dn')),'Oktavwechsel lässt keine Taste hängen');
await neu('Langsam',['piano'],{});await p.evaluate(()=>{atelier.song.tempo=60});await play([[60,0,480]]);ok(await J()==='8:28','Tempo 60: gleiche Dauer ist eine Achtel',await J());
await neu('Trommeln',['drums']);await play([[36,0,40],[38,500,540],[36,1000,1040],[38,1250,1290],[36,1500,1540]]);ok(/^4:\d+ 4:\d+ 8:\d+ 8:\d+ 8:\d+$/.test(await J()),'Schlagzeug: Abstand der Schläge zählt',await J());
await c.close();done();
