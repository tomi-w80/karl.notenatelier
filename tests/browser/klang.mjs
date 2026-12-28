// Was wirklich zu hören ist: jedes Instrument, Dynamik, Räume, Tempowechsel, Chorarten und Chorgrößen, MP3
import {start,ok,done} from './helfer.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block'}});
await p.evaluate(async()=>{
  window.modell=await import(new URL('js/model.js',location.href).href);
  // Ton berechnen und messen: Pegel in dB je Zeitfenster
  window.ton=async s=>{const b=await atelier.songWav(s),d=new Int16Array(await b.arrayBuffer(),44),n=d.length/2,o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=(d[2*i]+d[2*i+1])/65536;return o};
  window.db=(d,a,b)=>{let e=0,n=0;for(let i=Math.round(a*44100);i<Math.min(d.length,b*44100);i++){e+=d[i]*d[i];n++}return 10*Math.log10(e/Math.max(1,n)+1e-12)};
  // Grundton: stärkste Selbstähnlichkeit um die erwartete Tonhöhe, Ergebnis in Cent daneben
  window.cent=(d,t,midi)=>{const T=44100/(440*2**((midi-69)/12)),a=Math.round(t*44100),N=8192;let best=-1e9,at=0;for(let k=Math.floor(T*.94);k<=T*1.06+1;k++){let s=0;for(let i=0;i<N;i++)s+=d[a+i]*d[a+i+k];if(s>best){best=s;at=k}}return 1200*Math.log2(T/at)};
  window.lied=(inst,noten,extra={})=>{const M=modell,s=M.newSong('t',{insts:[inst],bars:1}),sid=s.parts[0].staves[0].id;let cur={mi:0,sid,idx:0};for(const [d,n,z] of noten){const r=M.stepEnter(s,cur,d,0,n);cur=r.cur;if(z)Object.assign(M.find(s,r.ids[0]).e,z)}return Object.assign(s,extra)};
});
const S=(f,a)=>p.evaluate(f,a);
const alle=await S(()=>Object.keys(modell.INSTRUMENTS)),teil=process.env.TEIL||'alles';
// ---- Jedes Instrument: hörbar, richtige Tonhöhe, pp leiser als mf leiser als ff ----
const messen=(inst)=>S(async inst=>{
  const M=modell,clef=M.INSTRUMENTS[inst].clefs[0],st=inst==='drums'?33:{timpani:20,xylophone:35,glockenspiel:35,basso:20,contrabass:20,tuba:20,cello:22,bassoon:22,trombone:22,bass:20}[inst]??32,out=[];
  for(const dyn of ['pp','mf','ff']){const s=lied(inst,[[2,[{s:st,a:0}],{dyn}]]);const C=M.compile(s),d=await ton(s),t=C.notes[0].midi;let g=-99;for(let a=0;a<1;a+=.1)g=Math.max(g,db(d,a+.05,a+.25));out.push(+g.toFixed(1));if(dyn==='mf'&&!['drums','timpani'].includes(inst))out.c=Math.round(cent(d,M.INSTRUMENTS[inst].bank?.length?.95:.35,t))}
  return [out.slice(),out.c]},inst);
if(teil!=='raum'){
  const erg={};
  for(let i=0;i<alle.length;i+=4)await Promise.all(alle.slice(i,i+4).map(async k=>{erg[k]=await messen(k)}));
  for(const k of alle){const [[a,b,x],ct]=erg[k];ok(b>-50&&b>a+2.5&&x>b+1.5&&(ct===undefined||Math.abs(ct)<45),`${k}: leise bis laut`,`pp ${a} mf ${b} ff ${x} dB, ${ct??'–'} Cent`)}
}
if(teil!=='instrumente'){
  // ---- Räume: Nachhall wird von Tonstudio bis Kathedrale länger ----
  const hall=await S(async()=>{const o={};for(const room of ['studio','oper','saal','kirche','dom']){const d=await ton(lied('trumpet',[[4,[{s:34,a:0}],{art:['st']}]],{room,wet:.6}));let pk=-99;for(let t=0;t<1;t+=.05)pk=Math.max(pk,db(d,t,t+.05));let t=.4;while(t<6&&db(d,t,t+.1)>pk-40)t+=.05;o[room]=+t.toFixed(2)}return o});
  ok(hall.studio<hall.oper&&hall.oper<hall.saal&&hall.saal<hall.kirche&&hall.kirche<hall.dom,'Räume hallen unterschiedlich lang',JSON.stringify(hall));
  const platz=await S(async()=>{const seit=async pan=>{const s=lied('trumpet',[[2,[{s:32,a:0}]]]);s.parts[0].pan=pan;s.wet=0;const b=await atelier.songWav(s),d=new Int16Array(await b.arrayBuffer(),44);let l=0,r=0;for(let i=0;i<d.length;i+=2){l+=d[i]**2;r+=d[i+1]**2}return 10*Math.log10(l/r)};return [await seit(-.9),await seit(.9)]});
  ok(platz[0]>6&&platz[1]<-6,'links und rechts',platz.map(x=>x.toFixed(1)).join());
  // ---- Chor: Arten, Größe, Vokale ----
  const chor=await S(async()=>{const o={},hell=d=>{let a=0,b=0,z=0;for(let i=22050;i<66150;i++){z+=.25*(d[i]-z);a+=z*z;b+=(d[i]-z)**2}return 10*Math.log10(b/a)};
    for(const [n,ch,sg] of [['konzert4',{k:'konzert',n:4}],['konzert100',{k:'konzert',n:100}],['kirche',{k:'kirche',n:30}],['kinder',{k:'kinder',n:30}],['jugend',{k:'jugend',n:30}],['frauen',{k:'frauen',n:30}],['maenner',{k:'maenner',n:30}],['uh',{k:'konzert',n:30,vow:'u'}],['ih',{k:'konzert',n:30,vow:'i'}],['summen',{k:'konzert',n:30,vow:'m'}]]){const t0=performance.now(),d=await ton(lied('alto',[[1,[{s:30,a:0}]]],{choir:ch,wet:.1}));o[n]=[+db(d,.6,1.8).toFixed(1),Math.round(cent(d,1,64)),+hell(d).toFixed(1),Math.round(performance.now()-t0)]}return o});
  console.log('  Chor [dB, Cent, Helligkeit, ms]',JSON.stringify(chor));
  ok(Object.values(chor).every(([a,ct])=>a>-40&&Math.abs(ct)<30),'jede Chorart singt sauber');
  ok(new Set(Object.values(chor).map(x=>x[2])).size>=8&&chor.uh[2]<chor.ih[2]&&chor.summen[2]<chor.konzert4[2],'Vokale klingen verschieden');
  // ---- MP3 lässt sich wieder abspielen ----
  const mp3=await S(async()=>{const s=lied('piano',[[4,[{s:28,a:0}]],[4,[{s:32,a:0}]]]),b=await atelier.songMp3(s),w=await atelier.songWav(s),d=await new OfflineAudioContext(2,1,44100).decodeAudioData(await b.arrayBuffer());return [d.duration,(w.size-44)/4/44100,b.size,db(d.getChannelData(0),0,1)]});
  ok(Math.abs(mp3[0]-mp3[1])<.1&&mp3[3]>-45,'MP3 spielt ab',JSON.stringify(mp3));
}
await c.close();done();
