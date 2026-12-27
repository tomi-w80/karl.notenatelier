// Schritt 3: Trefferquote der ganzen Erkennung mit Schreibern, die das Netz nicht kennt
import fs from 'node:fs';
const J='../../app/js/';
const {loadNet,bbox,classify}=await import(J+'ink.js');const net=(await import(J+'net.js')).default;loadNet(net);
const {recognize,findHead,probs}=await import(J+'recognize.js');
const all=JSON.parse(fs.readFileSync(new URL('./daten/homus.json',import.meta.url))).filter(s=>s.w%7===0);
let seed=5;const R=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};const U=(a,b)=>a+(b-a)*R();
const H={whole:1.2,half:3.6,quarter:3.6,eighth:3.7,sixteenth:3.8,restQ:2.8,rest8:2,rest16:3,sharp:2.7,flat:2.5,natural:2.8,barline:4,dot:.3};
export const norm=(s)=>{const b=bbox(s.st);const k=s.k==='restWH'?1.3/b.w:H[s.k]/Math.max(b.h,s.k==='whole'||s.k==='dot'?b.w*.75:1e-6);return s.st.map(q=>q.map(p=>[(p[0]-b.x0)*k,(p[1]-b.cy)*k+2]))};
const T={whole:[1],half:[2],quarter:[4],eighth:[8],sixteenth:[16]};
const lab=r=>r.map(x=>x.type==='note'?'N'+x.d+(x.dot?'.':''):x.type==='rest'?'R'+(x.cls==='restWH'?'W':x.d):x.type==='acc'?'A'+x.a:x.type).join(' ');
const want={whole:'N1',half:'N2',quarter:'N4',eighth:'N8',sixteenth:'N16',restQ:'R4',rest8:'R8',rest16:'R16',restWH:'RW',sharp:'A1',flat:'A-1',natural:'A0',barline:'bar',dot:'dot'};
let t0=performance.now(),n=0;
for(const k in want){const a=all.filter(s=>s.k===k);let ok=0;const bad={};for(const s of a){n++;const l=lab(recognize(norm(s)));if(l===want[k])ok++;else bad[l]=(bad[l]||0)+1}
 console.log(k.padEnd(10),ok+'/'+a.length,(ok/a.length*100).toFixed(1)+'%',JSON.stringify(Object.fromEntries(Object.entries(bad).sort((x,y)=>y[1]-x[1]).slice(0,5))))}
console.log('ms/Zeichen',((performance.now()-t0)/n).toFixed(1));
const pick=k=>{const a=all.filter(s=>s.k===k);return a[Math.floor(R()*a.length)]};
for(const [name,mk] of [['vorz+note',()=>[['sharp','flat','natural'][Math.floor(R()*3)],['half','quarter','eighth'][Math.floor(R()*3)]]],['note+note',()=>[0,0].map(()=>['half','quarter','eighth','restQ'][Math.floor(R()*4)])],['3 noten',()=>[0,0,0].map(()=>['half','quarter','eighth'][Math.floor(R()*3)])]]){
 let ok=0,N=150;const t=performance.now();const bad={};for(let i=0;i<N;i++){const ks=mk();let x=0,st=[];for(const k of ks){const s=norm(pick(k));const b=bbox(s);st.push(...s.map(q=>q.map(p=>[p[0]+x,p[1]])));x+=b.w+U(.3,1.5)}
  const l=lab(recognize(st)),w=ks.map(k=>want[k]).join(' ');if(l===w)ok++;else bad[w+' => '+l]=1}
 console.log(name,ok+'/'+N,((performance.now()-t)/N).toFixed(0)+'ms',Object.keys(bad).slice(0,6))}
