// Schritt 3: Trefferquote der ganzen Erkennung mit Schreibern, die das Netz nicht kennt
import fs from 'node:fs';
const J='../../app/js/';
const {loadNet,loadSigns,bbox,raster}=await import(J+'ink.js');loadNet((await import(J+'net.js')).default);loadSigns((await import(J+'net2.js')).default);
const {recognize}=await import(J+'recognize.js');
const all=JSON.parse(fs.readFileSync(new URL('./daten/homus.json',import.meta.url))).filter(s=>s.w%7===0);
let seed=5;const R=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};const U=(a,b)=>a+(b-a)*R();
const H={whole:1.2,half:3.6,quarter:3.6,eighth:3.7,sixteenth:3.8,restQ:2.8,rest8:2,rest16:3,rest32:3.6,thirtysecond:3.9,sharp:2.7,flat:2.5,natural:2.8,barline:4,dot:.3};
export const norm=(s)=>{const b=bbox(s.st);const k=s.k==='restWH'?1.3/b.w:H[s.k]/Math.max(b.h,s.k==='whole'||s.k==='dot'?b.w*.75:1e-6);return s.st.map(q=>q.map(p=>[(p[0]-b.x0)*k,(p[1]-b.cy)*k+2]))};
const T={whole:[1],half:[2],quarter:[4],eighth:[8],sixteenth:[16]};
const lab=r=>r.map(x=>x.type==='note'?'N'+x.d+(x.dot?'.':''):x.type==='rest'?'R'+(x.cls==='restWH'?'W':x.d):x.type==='acc'?'A'+x.a:x.type==='dyn'?x.dyn:x.type==='wedge'?(x.k==='>'&&x.w<2.6?'akzent':x.k):x.type==='repeat'?(x.end?'ende':'anfang'):x.type+(x.stacc?'st':'')).join(' ');
const want={whole:'N1',half:'N2',quarter:'N4',eighth:'N8',sixteenth:'N16',thirtysecond:'N32',restQ:'R4',rest8:'R8',rest16:'R16',rest32:'R32',restWH:'RW',sharp:'A1',flat:'A-1',natural:'A0',barline:'bar',dot:'dot'};
const nur=process.argv[2]; // noten, folgen, zeichen oder nichts für alles
let t0=performance.now(),n=0;
if(!nur||nur==='noten'){
for(const k in want){const a=all.filter(s=>s.k===k);let ok=0;const bad={};for(const s of a){n++;const l=lab(recognize(norm(s)));if(l===want[k])ok++;else bad[l]=(bad[l]||0)+1}
 console.log(k.padEnd(10),ok+'/'+a.length,(ok/a.length*100).toFixed(1)+'%',JSON.stringify(Object.fromEntries(Object.entries(bad).sort((x,y)=>y[1]-x[1]).slice(0,5))))}
console.log('ms/Zeichen',((performance.now()-t0)/n).toFixed(1));}
const pick=k=>{const a=all.filter(s=>s.k===k);return a[Math.floor(R()*a.length)]};
if(!nur||nur==='folgen')for(const [name,mk] of [['vorz+note',()=>[['sharp','flat','natural'][Math.floor(R()*3)],['half','quarter','eighth'][Math.floor(R()*3)]]],['note+note',()=>[0,0].map(()=>['half','quarter','eighth','restQ'][Math.floor(R()*4)])],['3 noten',()=>[0,0,0].map(()=>['half','quarter','eighth'][Math.floor(R()*3)])]]){
 let ok=0,N=150;const t=performance.now();const bad={};for(let i=0;i<N;i++){const ks=mk();let x=0,st=[];for(const k of ks){const s=norm(pick(k));const b=bbox(s);st.push(...s.map(q=>q.map(p=>[p[0]+x,p[1]])));x+=b.w+U(.3,1.5)}
  const l=lab(recognize(st)),w=ks.map(k=>want[k]).join(' ');if(l===w)ok++;else bad[w+' => '+l]=1}
 console.log(name,ok+'/'+N,((performance.now()-t)/N).toFixed(0)+'ms',Object.keys(bad).slice(0,6))}

if(nur&&nur!=='zeichen')process.exit();
// Dynamikzeichen: Schriften, die das zweite Netz nicht kennt, unter und in den Notenlinien geschrieben
const L=JSON.parse(fs.readFileSync(new URL('./daten/buchstaben.json',import.meta.url))).filter((_,i)=>i%6===0);
const put=(st,h,x,y)=>{const b=bbox(st),k=h/b.h;return st.map(q=>q.map(p=>[(p[0]-b.x0)*k+x,(p[1]-b.y0)*k+y]))};
for(const [name,y] of [['unter den Linien',5.2],['mitten in den Linien',.8]])for(const k of ['pp','p','mp','mf','f','ff']){let ok=0;const bad={};for(const e of L){const l=lab(recognize(put(e[k],U(1.8,3),2,y)));if(l===k)ok++;else bad[l]=(bad[l]||0)+1}
 console.log(name,k.padEnd(3),ok+'/'+L.length,JSON.stringify(Object.fromEntries(Object.entries(bad).sort((x,y)=>y[1]-x[1]).slice(0,4))))}
// Gabeln, Bögen, Fermate, Akzent, Wiederholung: wackelig gezeichnete Linien
const wob=(f,n)=>{const a=U(-.12,.12),b=U(1,2.5),c=U(0,6);return Array.from({length:n+1},(_,i)=>{const t=i/n,[x,y]=f(t);return [x+U(-.03,.03),y+a*Math.sin(b*6.28*t+c)*.5+U(-.03,.03)]})};
const ln=(x0,y0,x1,y1,n=14)=>wob(t=>[x0+(x1-x0)*t,y0+(y1-y0)*t],n),dt=(x,y)=>[[x,y],[x+U(.02,.15),y+U(.02,.12)],[x+U(-.05,.1),y+U(.05,.16)]];
const G={'<':()=>{const w=U(4,12),h=U(.5,1.1),y=6.5;return R()<.5?[ln(1,y,1+w,y-h),ln(1+U(-.2,.2),y+U(-.1,.1),1+w+U(-.4,.4),y+h)]:[[...ln(1+w,y-h,1,y),...ln(1,y,1+w,y+h).slice(1)]]},
 '>':()=>{const w=U(4,12),h=U(.5,1.1),y=6.5;return R()<.5?[ln(1,y-h,1+w,y),ln(1+U(-.4,.4),y+h,1+w+U(-.2,.2),y+U(-.1,.1))]:[[...ln(1,y-h,1+w,y),...ln(1+w,y,1,y+h).slice(1)]]},
 akzent:()=>{const w=U(1.2,1.9),h=U(.4,.6),y=-1.4;return R()<.4?[ln(1,y-h,1+w,y,8),ln(1,y+h,1+w,y,8)]:[[...ln(1,y-h,1+w,y,8),...ln(1+w,y,1,y+h,8).slice(1)]]},
 arc:()=>{const w=U(2.6,14),h=U(.5,1.6)*(R()<.5?1:-1),y=h>0?-1:5.5;return [wob(t=>[1+w*t,y-Math.sin(3.1416*t)*h],18)]},
 fermata:()=>{const w=U(2,3),h=U(1,1.5),y=-1.5;return [wob(t=>[1+w/2-Math.cos(3.1416*t)*w/2,y-Math.sin(3.1416*t)*h],16),dt(1+w/2,y-.35)]},
 anfang:()=>[ln(1,0,1,4),...(R()<.6?[ln(1.6,0,1.6,4)]:[]),dt(2.4,1.4),dt(2.4,2.5)],ende:()=>[...(R()<.6?[ln(2.6,0,2.6,4)]:[]),ln(2,0,2,4),dt(1.2,1.4),dt(1.2,2.5)]};
for(const k in G){let ok=0,N=120;const bad={};for(let i=0;i<N;i++){const l=lab(recognize(G[k]()));if(l===k)ok++;else bad[l]=(bad[l]||0)+1}console.log(k.padEnd(8),ok+'/'+N,JSON.stringify(Object.fromEntries(Object.entries(bad).sort((x,y)=>y[1]-x[1]).slice(0,4))))}
