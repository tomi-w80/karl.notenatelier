// Laute und dichte Lieder: Der Ton darf nicht abreißen und nicht übersteuern
import {start,ok,done} from './helfer.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block'}});
await p.evaluate(async()=>{
  window.M=await import(new URL('js/model.js',location.href).href);window.A=await import(new URL('js/audio.js',location.href).href);
  // takte: { d: Notenwert, n: Töne im Akkord, dyn, ac: Akzente, z: (k, mi) → weitere Zeichen }
  window.lied=(insts,takte,ex={})=>{const s=M.newSong('t',{insts,bars:takte.length});
    takte.forEach((t,mi)=>{for(const q of s.parts)for(const st of q.staves){const tief=/bass/.test(st.clef),v=M.voice(s.measures[mi],st.id);v.length=0;for(let k=0;k<t.d;k++){const e=M.newEvent(t.d,0,Array.from({length:t.n||1},(_,j)=>({s:(q.inst==='drums'?33:tief?20:32)+j*2,a:0})));if(!k&&t.dyn)e.dyn=t.dyn;if(t.ac)e.art=['ac'];Object.assign(e,t.z?.(k,mi));v.push(e)}}});
    return Object.assign(M.validate(JSON.parse(JSON.stringify(s))),ex)};
  window.mess=async s=>{const b=await atelier.songWav(s),d=new Int16Array(await b.arrayBuffer(),44);let pk=0;const rms=[];for(let i=0;i<d.length;i++)pk=Math.max(pk,Math.abs(d[i])/32768);for(let i=0;i+8820<=d.length;i+=8820){let e=0;for(let j=i;j<i+8820;j++)e+=(d[j]/32768)**2;rms.push(10*Math.log10(e/8820+1e-12))}return {pk,rms}};
});
const S=(f,a)=>p.evaluate(f,a),mit=(a,b)=>Math.max(...a.slice(...b));
// ---- Sauber: keine abgeschnittenen Spitzen, leise Stellen bleiben hörbar ----
const teil=await S(async()=>{const alle=Object.keys(M.INSTRUMENTS).filter(k=>M.INSTRUMENTS[k].fam!=='chor'),L=(i,n,d)=>lied(i,[{d:4,dyn:'pp'},{d,dyn:'ff',n,ac:1},{d:4,dyn:'pp'}],{tempo:120});
  const [orch,rock]=await Promise.all([mess(L(alle,3,4)),mess(L(['guitar','bass','drums','piano','synth'],4,16))]);return {orch,rock}});
for(const [k,x] of Object.entries(teil)){const leise=mit(x.rms,[2,18]),laut=mit(x.rms,[20,38]),danach=mit(x.rms,[50,60]);ok(x.pk<.995,`${k}: übersteuert nicht`,x.pk.toFixed(3));ok(laut>-16&&laut-leise>6&&leise>-48&&danach>-48,`${k}: laut bleibt laut, leise bleibt hörbar`,[leise,laut,danach].map(v=>v.toFixed(1)).join(' / ')+' dB')}
ok(await S(()=>{const s=lied(['piano'],[{d:4}]);return A.headroom(s,M.compile(s))===1}),'normale Lieder bleiben, wie sie sind');
// ---- Querbeet: alle Zeichen, Techniken und Tempi durcheinander ----
const wild=await S(async()=>{let x=7;const r=n=>(x=(x*48271)%2147483647)%n,alle=Object.keys(M.INSTRUMENTS).filter(k=>M.INSTRUMENTS[k].fam!=='chor'),bad=[],warn=console.warn;console.warn=e=>bad.push(String(e));
  await Promise.all(Array.from({length:8},async(_,i)=>{const z=()=>({...(r(3)?{}:{dyn:['pp','p','mp','mf','f','ff'][r(6)]}),...(r(4)?{}:{hp:'<>'[r(2)]}),...(r(3)?{}:{hpe:true}),...(r(5)?{}:{sl:true}),...(r(4)?{}:{sle:true}),...(r(4)?{}:{tq:['pizz','trem','sord','norm'][r(4)]}),...(r(2)?{}:{art:[['ac'],['st'],['te'],['fe'],['ac','st']][r(5)]})});
    const s=lied(alle.filter((_,k)=>k%8===i),Array.from({length:4},()=>({d:[1,2,4,8,16][r(5)],n:1+r(4),z})),{tempo:[40,90,160,240][i%4]});try{const q=await mess(s);if(!(q.pk>0.001&&q.pk<.995))bad.push('Pegel '+q.pk)}catch(e){bad.push(e.message)}}));console.warn=warn;return bad});
ok(!wild.length,'wilde Mischung ohne Fehler',wild.slice(0,3).join(' | '));
// ---- Wiedergabe: Obergrenze der Töne, nichts bleibt stehen ----
const lauf=await S(async()=>{const alle=Object.keys(M.INSTRUMENTS).filter(k=>M.INSTRUMENTS[k].fam!=='chor'),P=atelier.player,s=lied(alle,Array.from({length:4},()=>({d:8,dyn:'ff',n:3,ac:1})),{tempo:120});await A.loadFor(s);P.setSong(s);
  const pegel=[];let most=0;await P.play(0);const t0=performance.now();while(performance.now()-t0<5000){await new Promise(r=>setTimeout(r,60));pegel.push(20*Math.log10(P.mix.level()+1e-6));most=Math.max(most,P.voices.all.reduce((a,v)=>a+(v.gone?0:v.cost),0));if(performance.now()-t0>2500&&!P.t){P.t=1;P.voices.strain();P.voices.strain();P.voices.strain();P.voices.strain();P.voices.strain()}}
  const o={min:Math.min(...pegel.slice(8)),most,max:P.voices.max,spielt:P.playing};
  await P.ctx.suspend();await new Promise(r=>setTimeout(r,400));o.zustand=P.ctx.state;P.pause();o.rest=P.voices.all.length;return o});
ok(lauf.spielt&&lauf.min>-30,'volles Orchester spielt ohne Lücke',JSON.stringify(lauf));ok(lauf.most<=300&&lauf.max===28,'weniger Töne, wenn das Gerät nicht nachkommt');ok(lauf.zustand==='running','nach einer Unterbrechung geht der Ton weiter');ok(lauf.rest===0,'Pause räumt auf');
// ---- Obergrenze: die leisesten gehen zuerst, der neue Ton nie ----
ok(await S(()=>{const V=new A.Voices(),weg=[],v=(n,l,t)=>({cost:1,kind:'bow',level:l,start:t,end:t+9,now:()=>l,drop(){this.gone=true;weg.push(n)}});V.max=30;for(let i=0;i<30;i++)V.add(v(i,i===4?.01:1,0),'a',i,0);V.add(v('neu',.001,1),'a',99,1);return weg.join()==='4'}),'der leiseste Ton macht Platz');
ok(await S(async()=>{const P=atelier.player,s=lied(['piano'],[{d:4},{d:4}]);P.setSong(s);await A.loadFor(s);const n=P.C.notes[2];n.midi=NaN;const w=console.warn;console.warn=()=>{};await P.play(0);await new Promise(r=>setTimeout(r,2600));console.warn=w;const weiter=P.position()>1440;P.stop();return weiter}),'ein kaputter Ton hält das Lied nicht an');
// ---- Stummgeschaltete Stimmen kosten nichts und sind nach dem Einschalten wieder da ----
const stumm=await S(async()=>{const P=atelier.player,s=lied(['flute','violin','soprano'],Array.from({length:6},()=>({d:8})),{tempo:120}),[fl,vl,so]=s.parts;vl.mute=so.mute=true;await A.loadFor(s);P.setSong(s);await new Promise(r=>setTimeout(r,900));const da=()=>[...new Set(P.voices.all.map(v=>v.part))],w=ms=>new Promise(r=>setTimeout(r,ms));
  await P.play(0);await w(900);const o={vor:da().length,chorVor:P.singing.length};vl.mute=so.mute=false;P.mixNow(s);await w(1500);o.nach=da().length;o.chorNach=P.singing.filter(q=>q.v).length;P.stop();return o});
ok(stumm.vor===1&&stumm.chorVor===0,'stumm heißt: wird nicht berechnet',JSON.stringify(stumm));ok(stumm.nach===2&&stumm.chorNach>0,'eingeschaltet sofort wieder dabei');
ok(await S(async()=>{const n=await A.measure();return n>=28&&n<=110}),'Gerät eingeschätzt');
await c.close();done();
