// Schritt 1: Zeichnungen aus dem HOMUS-Datensatz in Trainingsbilder umwandeln (jeder 7. Schreiber nur zum Testen)
import fs from 'node:fs';
import { raster, bbox, CLASSES, SIZE } from '../../app/js/ink.js';
const D=process.argv[2];if(!D)throw new Error('Aufruf: node tools/training/daten.mjs <Ordner HOMUS>');
const OUT=new URL('./daten/',import.meta.url).pathname;fs.mkdirSync(OUT,{recursive:true});
const M={'Whole-Note':'whole','Half-Note':'half','Quarter-Note':'quarter','Eighth-Note':'eighth','Sixteenth-Note':'sixteenth','Thirty-Two-Note':'thirtysecond','Sixty-Four-Note':'thirtysecond','Whole-Half-Rest':'restWH','Quarter-Rest':'restQ','Eighth-Rest':'rest8','Sixteenth-Rest':'rest16','Thirty-Two-Rest':'rest32','Sixty-Four-Rest':'rest32',Sharp:'sharp',Flat:'flat',Natural:'natural','Double-Sharp':'dsharp',Barline:'barline',Dot:'dot','G-Clef':'clefG','F-Clef':'clefF','C-Clef':'clefC','2-4-Time':'t2/4','3-4-Time':'t3/4','4-4-Time':'t4/4','3-8-Time':'t3/8','6-8-Time':'t6/8','9-8-Time':'t9/8','12-8-Time':'t12/8','2-2-Time':'t2/2','Common-Time':'tC','Cut-Time':'tCut'};
let seed=7; const R=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}; const U=(a,b)=>a+(b-a)*R();
const all=[]; const cnt={};
for(const w of fs.readdirSync(D)) for(const f of fs.readdirSync(D+'/'+w)){
  const L=fs.readFileSync(D+'/'+w+'/'+f,'latin1').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const k=M[L[0]]; if(!k){console.log('?',L[0]);continue}
  const st=L.slice(1).map(s=>s.split(';').filter(Boolean).map(p=>p.split(',').map(Number))).filter(s=>s.length&&s.every(p=>p.length===2&&isFinite(p[0]+p[1])));
  if(!st.length)continue; cnt[k]=(cnt[k]||0)+1; all.push({w:+w,k,st,f});
}
console.log(all.length,cnt);
fs.writeFileSync(OUT+'homus.json',JSON.stringify(all));
const test=w=>w%7===0;
const aug=(st)=>{const a=U(-.13,.13),sh=U(-.15,.15),sx=U(.8,1.25),j=R()<.5?0:U(0,.012);const b=bbox(st),q=Math.max(b.w,b.h)*j;const c=Math.cos(a),s=Math.sin(a);
 return st.map(k=>{const dx=U(-1,1)*q*2,dy=U(-1,1)*q*2;return k.map(([x,y])=>{x=(x-b.cx)*sx;y=y-b.cy;x+=sh*y;return[x*c-y*s+dx+U(-q,q),x*s+y*c+dy+U(-q,q)]})})};
const by={};for(const s of all)((by[s.k]??=[[],[]])[+test(s.w)]).push(s);
const pick=(k,t)=>{const a=by[k][+t];return a[Math.floor(R()*a.length)].st};
const norm=(st,h)=>{const b=bbox(st),k=h/Math.max(b.h,1e-6);return st.map(s=>s.map(([x,y])=>[(x-b.x0)*k,(y-b.cy)*k]))};
function head(t){ // gefüllter Kopf: kompakter Strich aus einer Viertelnote
  for(;;){const st=pick('quarter',t);const b=bbox(st);const c=st.filter(s=>{const q=bbox([s]);return q.h<b.h*.45&&q.w>b.w*.4&&q.w<q.h*4&&s.length>5});if(c.length&&c.length<st.length)return c}}
const NOTE=['quarter','half','eighth','sixteenth','whole'];const ACC=['sharp','flat','natural'];
const pk=a=>a[Math.floor(R()*a.length)];
function garbage(t){const r=R();
  const H=k=>k==='whole'?U(.8,1.2):ACC.includes(k)?U(2,3.2):U(2.6,4);
  const join=(ks)=>{let x=0,o=[];for(const k of ks){const s=norm(pick(k,t),H(k));const dy=U(-1.2,1.2);o.push(...s.map(q=>q.map(p=>[p[0]+x,p[1]+dy])));x+=bbox(s).w+U(.05,1.3)}return o};
  if(r<.45)return join([pk(ACC),pk(NOTE)]);
  if(r<.8)return join([pk([...NOTE,'restQ','rest8']),pk([...NOTE,'restQ','rest8'])]);
  if(r<.9)return join([pk(NOTE),pk(NOTE),pk(NOTE)]);
  const a=norm(pick('quarter',t),U(2.8,3.6)),b2=norm(pick('quarter',t),U(2.8,3.6)),g=U(1.6,4);const A=bbox(a),o=[...a,...b2.map(s=>s.map(p=>[p[0]+g,p[1]]))];const B=bbox(o);
  o.push([[A.x1-U(0,.4),A.y0+U(-.2,.2)],[B.x1+U(-.2,.2),A.y0+U(-.4,.4)]]);if(R()<.4)o.push([[A.x1,A.y0+.6],[B.x1,A.y0+.6]]);return o}
function emit(name,t,rep){const X=[],Y=[];const add=(st,k)=>{const r=raster(st);const u=new Uint8Array(r.length);for(let i=0;i<r.length;i++)u[i]=Math.round(r[i]*255);X.push(Buffer.from(u));Y.push(CLASSES.indexOf(k))};
  for(const s of all)if(test(s.w)===t)for(let i=0;i<rep;i++)add(i?aug(s.st):s.st,s.k);
  const n=t?150:900*1;for(let i=0;i<n*(t?1:3);i++)add(t?head(t):aug(head(t)),'head');
  for(let i=0;i<(t?500:9000);i++)add(garbage(t),'garbage');
  fs.writeFileSync(OUT+name+'.x',Buffer.concat(X));fs.writeFileSync(OUT+name+'.y',Buffer.from(Y));console.log(name,Y.length)}
emit('train',false,6);emit('test',true,1);
