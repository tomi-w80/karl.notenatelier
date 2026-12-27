// Gemeinsame Helfer der Browsertests. Adresse: APPURL, sonst die Vorschau aus "npm start".
import {createRequire} from 'node:module';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
export const {chromium}=createRequire(import.meta.url)('playwright');
export const URL0=process.env.APPURL||'http://localhost:8080/';
export const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'notenatelier-'));process.on('exit',()=>fs.rmSync(TMP,{recursive:true,force:true}));
let bad=0;export const ok=(c,t,x='')=>{console.log(c?'ok  ':'FEHL',t,x);if(!c)bad++};export const done=()=>{console.log(bad?`${bad} FEHLER`:'alles ok');if(bad)process.exitCode=1};
export async function start(o={}){const dir=o.dir||fs.mkdtempSync(path.join(TMP,'profil-'));
 const c=await chromium.launchPersistentContext(dir,{viewport:{width:1180,height:820},hasTouch:true,acceptDownloads:true,args:['--autoplay-policy=no-user-gesture-required'],...o.ctx});
 const p=c.pages()[0]||await c.newPage();p.setDefaultTimeout(15000);p.on('console',m=>['error','warning'].includes(m.type())&&console.log('  [konsole]',m.text()));p.on('pageerror',e=>{bad++;console.log('  ERR',e.stack.slice(0,500))});
 await p.goto(URL0);await p.waitForFunction(()=>window.atelier?.song);await p.waitForTimeout(400);return {c,p,dir}}
export async function newSong(p,title,insts=['piano'],o={}){await p.click('#b-songs');await p.click('[data-a=new]');await p.fill('#nt',title);
 for(const i of new Set([...insts,'piano']))if(insts.includes(i)!==(i==='piano'))await p.click(`dialog [data-i=${i}]`);
 if(o.bars)await p.selectOption('#nb',String(o.bars));if(o.ts)await p.selectOption('#nts',o.ts);if(o.ks!=null)await p.selectOption('#nks',String(o.ks));
 await p.click('dialog form .go');await p.waitForFunction(t=>atelier.song.title===t,title);await p.waitForTimeout(200)}
// Bildschirmort: Takt mi, Notenzeile si (Index), x in sp ab Taktinhalt, y in sp ab oberster Linie
export const at=(p,mi,si,x,y)=>p.evaluate(([mi,si,x,y])=>{const L=atelier.layout,k=L.systems.findIndex(S=>S.measures.some(m=>m.mi===mi)),S=L.systems[k],m=S.measures.find(m=>m.mi===mi),d=document.querySelectorAll('.system')[k];let r=d.getBoundingClientRect();const st=S.staves[si],sc=document.querySelector('#scroll'),q=sc.getBoundingClientRect(),Y=r.top+(st.y+2)*atelier.scale;if(Y<q.top+120||Y>q.bottom-120){sc.scrollTop+=Y-(q.top+q.height/2);r=d.getBoundingClientRect()}return [r.left+((m.cx??m.x)+x)*atelier.scale,r.top+(st.y+y)*atelier.scale,atelier.scale]},[mi,si,x,y]);
export const ev=(p,mi,si)=>p.evaluate(([mi,si])=>{const s=atelier.song,sid=s.parts.flatMap(q=>q.staves)[si].id;return (s.measures[mi].ev[sid]||[]).map(e=>({d:e.d,dot:e.dot||0,n:e.n.map(n=>n.s+(n.a===1?'#':n.a===-1?'b':n.f?'n':'')+(n.t?'~':''))}))},[mi,si]);
export const draw=async(p,mi,si,x,st,o={})=>{const [X,Y,sc]=await at(p,mi,si,x,0);for(const s of st){const q=s.map(a=>[X+a[0]*sc,Y+a[1]*sc]);await p.mouse.move(...q[0]);await p.mouse.down();for(const a of q.slice(1))await p.mouse.move(...a);await p.mouse.up()}await p.waitForTimeout(o.wait??760)};
