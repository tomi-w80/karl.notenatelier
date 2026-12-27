// Handschrift mit Maus, Finger und Stift, Korrektur und Lernen
import {start,newSong,at,ev,draw,ok,done} from './helfer.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block'}});await p.evaluate(()=>localStorage.setItem('notenatelier.delay','60'));
const J=async(mi,si=0)=>JSON.stringify((await ev(p,mi,si)).map(e=>e.d+(e.dot?'.':'')+(e.n.length?':'+e.n.join('+'):'r')));
const line=(x0,y0,x1,y1,n=14)=>Array.from({length:n+1},(_,i)=>[x0+(x1-x0)*i/n+Math.sin(i*2)*.03,y0+(y1-y0)*i/n]);
const blob=(x,y,w=.6,h=.42)=>{const o=[];for(let i=0;i<34;i++){const a=i/34*Math.PI*8,r=1-i/34*.75;o.push([x+Math.cos(a)*w*r,y+Math.sin(a)*h*r])}return o};
const ring=(x,y,w=.65,h=.45)=>Array.from({length:22},(_,i)=>[x+Math.cos(i/21*6.3)*w,y+Math.sin(i/21*6.3)*h]);
const clr=async()=>{await p.keyboard.press('Escape');for(let i=0;i<30&&!(await p.isDisabled('#b-undo'));i++)await p.click('#b-undo')};
await newSong(p,'Hand',['piano'],{bars:8});await p.click('[data-mode=draw]');await p.waitForTimeout(300);
const W={wait:+process.env.WARTEN||180};
await draw(p,0,0,3,[blob(0,1),line(.6,1,.6,-2.4)],W);ok(await J(0)==='["4:36"]','Viertel mit Kringel',await J(0));
const hx=()=>p.evaluate(()=>{const S=atelier.layout.systems[0],e=S.events.find(e=>e.heads?.length&&!e.ghost);return e.x+e.w/2-(S.measures[0].cx??S.measures[0].x)});
await draw(p,0,0,await hx()+1.5,[[[0,1],[.05,1.05]]],W);ok(await J(0)==='["4.:36"]','Punkt daneben → punktiert',await J(0));
await draw(p,0,0,await hx()-1.2,[line(-.7,0,-.9,2.4),line(-.2,-.1,-.4,2.3),line(-1.2,.9,.2,.6),line(-1.2,1.8,.2,1.5)],W);ok(await J(0)==='["4.:36#"]','Kreuz davor',await J(0));
await draw(p,0,0,await hx(),[blob(0,3)],W);ok(/^\["4\.:32\+36#"\]$/.test(await J(0)),'Zweiter Kopf → Akkord',await J(0));
{const [x,y,s]=await at(p,0,0,0,0);const e=await p.evaluate(()=>atelier.layout.systems[0].events.find(e=>!e.ghost&&e.heads?.length)?.x);console.log('  x der Note',e)}
const ex=await p.evaluate(()=>{const S=atelier.layout.systems[0],e=S.events.find(e=>e.heads?.length&&!e.ghost);return e.x+e.w/2-(S.measures[0].cx??S.measures[0].x)});
await draw(p,0,0,ex,[Array.from({length:26},(_,i)=>[(i%2?1.2:-1.2),-1.5+i*.2])],W);ok(await J(0)==='[]'||await J(0)==='["4.r"]'||/^\["4\.r"\]$/.test(await J(0)),'Durchstreichen löscht',await J(0));
await clr();
await draw(p,0,0,3,[blob(0,3),line(.6,3,.6,-.4),blob(3,2),line(3.6,2,3.6,-.6),line(.6,-.4,3.6,-.6)],W);ok(await J(0)==='["8:32","8:34"]','Zwei Achtel mit Balken',await J(0));await clr();
await draw(p,0,0,3,[blob(0,3),line(.6,3,.6,-.6),blob(3,2),line(3.6,2,3.6,-.6),line(.6,-.6,3.6,-.6),line(.6,.1,3.6,.1)],W);ok(await J(0)==='["16:32","16:34"]','Zwei Sechzehntel mit Doppelbalken',await J(0));await clr();
await draw(p,0,0,3,[blob(0,3),blob(0,2),blob(0,1),line(.6,3,.6,-2.4)],W);ok(await J(0)==='["4:32+34+36"]','Akkord in einem Zug',await J(0));await clr();
await draw(p,0,0,3,[ring(0,4)],W);ok(await J(0)==='["1:30"]','Ganze Note',await J(0));await clr();
await draw(p,0,0,3,[ring(0,3),line(.65,3,.65,-.5)],W);ok(await J(0)==='["2:32"]','Halbe Note',await J(0));
// Korrektur über die Karte
await p.click('#card [data-v="4"][data-r=""]');ok(await J(0)==='["4:32"]','Korrektur über Karte',await J(0));ok(await p.evaluate(()=>JSON.parse(localStorage['notenatelier.own']||'[]').length)===1,'Korrektur gelernt');
await p.evaluate(()=>localStorage.removeItem('notenatelier.own'));await clr();
const n0=await p.evaluate(()=>atelier.song.measures.length);
await draw(p,0,0,3,[blob(0,3),line(.6,3,.6,-.4)],W);await draw(p,0,0,7,[blob(0,3),line(.6,3,.6,-.4)],W);
const mid=await p.evaluate(()=>{const S=atelier.layout.systems[0],e=S.events.filter(e=>e.heads?.length&&!e.ghost);return (e[0].x+e[1].x)/2+.5-(S.measures[0].cx??S.measures[0].x)});
await draw(p,0,0,mid,[line(0,-.1,0,4.1)],W);console.log('  Taktstrich:',await J(0),await J(1),await p.evaluate(()=>atelier.song.measures.length),n0);await clr();
// Stift und Finger über CDP
const cdp=await c.newCDPSession(p);const [X,Y,s]=await at(p,0,0,3,0);const tp=async(st)=>{for(const q of st){const a=q.map(v=>({x:X+v[0]*s,y:Y+v[1]*s,id:1}));await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a[0]]});for(const b of a.slice(1))await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[b]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}await p.waitForTimeout(200)};
await tp([blob(0,2),line(.6,2,.6,-1.4)]);ok(await J(0)==='["4:34"]','Mit dem Finger',await J(0));await clr();
{const t0=await p.evaluate(()=>document.querySelector('#scroll').scrollTop);const f=(t,y)=>cdp.send('Input.dispatchTouchEvent',{type:t,touchPoints:y==null?[]:[{x:600,y,id:1},{x:750,y,id:2}]});await f('touchStart',600);for(let y=580;y>=400;y-=20)await f('touchMove',y);await f('touchEnd');await p.waitForTimeout(250);const t1=await p.evaluate(()=>document.querySelector('#scroll').scrollTop);ok(t1-t0>120,'Zwei Finger verschieben',`${t0}→${t1}`);ok(await J(0)==='[]','… ohne Note');}
{const [X,Y,s]=await at(p,0,0,3,0);for(const q of [blob(0,2),line(.6,2,.6,-1.4)]){const a=q.map(v=>({x:X+v[0]*s,y:Y+v[1]*s}));const m=(type,b)=>cdp.send('Input.dispatchMouseEvent',{type,x:b.x,y:b.y,button:'left',buttons:1,clickCount:1,pointerType:'pen'});await m('mousePressed',a[0]);for(const b of a.slice(1))await m('mouseMoved',b);await m('mouseReleased',a.at(-1))}await p.waitForTimeout(200);ok(await J(0)==='["4:34"]','Mit dem Stift',await J(0));}
await c.close();done();
