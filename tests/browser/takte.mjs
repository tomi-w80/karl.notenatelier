// Werkzeug „Kopieren“: Takt antippen, auf andere Instrumente ziehen (Maus und Finger), Liste, Einfügen, Rückgängig
import {start,ok,done,newSong} from './helfer.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block',viewport:{width:1180,height:1100}}});const S=(f,a)=>p.evaluate(f,a),W=ms=>p.waitForTimeout(ms);
const at=(mi,si,x=.6,y=2)=>S(([mi,si,x,y])=>{const L=atelier.layout,k=L.systems.findIndex(S=>S.measures.some(m=>m.mi===mi)),Y=L.systems[k],m=Y.measures.find(m=>m.mi===mi),r=document.querySelectorAll('.system')[k].getBoundingClientRect(),z=atelier.scale;return [r.left+(m.x+m.w*x)*z,r.top+(Y.staves[si].y+y)*z]},[mi,si,x,y]);
const mid=(si,mi)=>S(async([si,mi])=>{const M=await import(new URL('js/model.js',location.href).href),s=atelier.song,st=M.allStaves(s)[si];return (s.measures[mi].ev[st.id]||[]).map(e=>(e.n.map(n=>M.noteMidi(n,st.clef)).join('+')||'r')+'/'+e.d).join(' ')},[si,mi]);
const cdp=await c.newCDPSession(p),T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y])=>({x,y}))});
const finger=async(a,b,n=8)=>{await T('touchStart',[a]);for(let i=1;i<=n;i++){await T('touchMove',[[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]]);await W(20)}await W(60);await T('touchEnd',[]);await W(300)};
const tipp=async a=>{await T('touchStart',[a]);await T('touchEnd',[]);await W(150)};
const maus=async(a,b)=>{await p.mouse.move(...a);await p.mouse.down();await p.mouse.move((a[0]*3+b[0])/4,(a[1]*3+b[1])/4,{steps:3});await p.mouse.move(...b,{steps:5});await p.mouse.up();await W(300)};
// Reihenfolge im Blatt: Flöte, Saxofon, Trompete, Posaune, Schlagzeug, Klavier (2), Violine
await newSong(p,'Kopie',['flute','sax','trumpet','trombone','drums','piano','violin'],{bars:8});
const R=await S(async()=>{const M=await import(new URL('js/model.js',location.href).href);return M.allStaves(atelier.song).map(s=>s.part.inst)}),I=k=>R.indexOf(k),fl=I('flute');
await p.click('[data-mode=write]');for(const [i,y] of [[.35,1],[.52,0],[.69,2],[.86,1]].map((v,i)=>v)){await p.mouse.click(...await at(0,fl,i,y));await W(90)}
const FL=await mid(fl,0),um=(s,o)=>s.replace(/\d+(?=\/)/g,v=>+v+12*o);ok(FL.split(' ').length===4,'vier Noten in der Flöte',FL);
await p.click('[data-mode=bars]');ok(/Tippe auf einen Takt/.test(await p.textContent('#hint')),'Hinweis erklärt das Werkzeug');
// ---- Maus: direkt runterziehen ----
await maus(await at(0,fl),await at(0,Math.max(I('sax'),I('trombone'),I('trumpet'))));
ok(await mid(I('sax'),0)===FL&&await mid(I('trumpet'),0)===FL,'Saxofon und Trompete haben denselben Takt');ok(await mid(I('trombone'),0)===um(FL,-2),'Posaune: Töne heißen gleich und stehen in den Bass-Linien',await mid(I('trombone'),0));
ok(await mid(I('drums'),0)===''&&await mid(I('violin'),0)==='','nur bis dahin, wo losgelassen wurde');ok(/Posaune: 2 Oktaven tiefer, die Töne heißen gleich/.test(await p.textContent('#toasts')),'Meldung nennt die Oktave');
await p.click('#b-undo');await W(200);ok(await mid(I('sax'),0)===''&&await mid(I('trombone'),0)===''&&await mid(fl,0)===FL,'ein Schritt zurück nimmt alles weg');
// ---- Finger: antippen, dann ziehen ----
await p.click('[data-t=off]').catch(()=>{});await tipp(await at(0,fl));ok(await p.locator('.tk.von').count()===1,'Tippen markiert den Takt');
const y0=await S(()=>document.querySelector('#scroll').scrollTop);await finger(await at(0,fl),await at(0,I('trombone')));
ok(await mid(I('sax'),0)===FL&&await mid(I('trombone'),0)===um(FL,-2),'mit dem Finger runtergezogen');ok(await S(()=>document.querySelector('#scroll').scrollTop)===y0,'das Blatt bleibt dabei stehen');
// ---- hochziehen ----
await tipp(await at(0,I('trombone')));await maus(await at(0,I('trombone')),await at(0,I('trombone')-1));ok(await p.locator('.tk.von').count()===1,'hochziehen geht auch');
// ---- am Rand läuft das Blatt mit ----
await p.setViewportSize({width:1180,height:640});await W(400);await S(()=>{document.querySelector('#scroll').scrollTop=0});await tipp(await at(0,fl));{const q=await at(0,fl);await T('touchStart',[q]);await T('touchMove',[[q[0],q[1]+20]]);const b=await S(()=>document.querySelector('#scroll').getBoundingClientRect().bottom);await T('touchMove',[[q[0],b-8]]);await W(900);await T('touchEnd',[]);await W(300)}ok(await mid(R.length-1,0)!=='','am Rand läuft das Blatt mit, bis zum letzten Instrument');await p.click('#b-undo');await p.setViewportSize({width:1180,height:1100});await S(()=>{document.querySelector('#scroll').scrollTop=0});await W(400);
// ---- Finger daneben verschiebt das Blatt ----
const a=await at(1,I('trombone'));await finger(a,[a[0],a[1]-160]);ok(await S(()=>document.querySelector('#scroll').scrollTop)>y0+20,'neben dem markierten Takt verschiebt der Finger das Blatt');await S(()=>{document.querySelector('#scroll').scrollTop=0});await W(300);
// ---- Mehrere Takte, Einfügen an anderer Stelle ----
await p.click('[data-t=off]');await tipp(await at(0,fl));await tipp(await at(1,fl));ok(/Takt 1 bis 2/.test(await p.textContent('#card')),'zweiter Tipp nimmt weitere Takte dazu');await tipp(await at(0,fl));ok(/^\s*Takt 1\s*Flöte/.test(await p.textContent('#card')),'Tipp in die Auswahl nimmt nur diesen Takt',await p.textContent('#card'));
await p.click('[data-t=copy]');await tipp(await at(2,I('sax')));await p.click('[data-t=paste]');await W(300);ok(await mid(I('sax'),2)===FL,'Einfügen in Takt 3 beim Saxofon');
await p.keyboard.press('Control+c');await tipp(await at(3,I('sax')));await S(()=>0);await p.click('[data-t=off]');await tipp(await at(3,I('sax')));await p.keyboard.press('Control+v');await W(300);ok(await mid(I('sax'),3)===FL,'Strg+C und Strg+V');
await p.click('[data-t=clear]');await W(200);ok(await mid(I('sax'),3)==='','Takt leeren');
// ---- Liste, Schlagzeug, gleiche Höhe ----
await tipp(await at(0,fl));await p.click('[data-t=oct]');await p.click('[data-t=pick]');ok(await p.locator('.tk-list input').count()===R.length-1,'Liste zeigt alle anderen Stimmen');await p.click('dialog [data-a=alle]');await p.click('dialog [data-a=los]');await W(500);
ok(await mid(I('trombone'),0)===FL,'ohne Anpassen bleibt die Höhe genau gleich');ok(await mid(I('piano'),0)===FL&&await mid(I('violin'),0)===FL,'alle Instrumente auf einmal');ok(await mid(I('drums'),0)===''&&/Schlagzeug ist ausgelassen/.test(await p.textContent('#toasts')),'Schlagzeug wird mit Hinweis ausgelassen');
await p.click('[data-t=oct]');
// ---- rechte Hand in die linke ----
{const k=I('piano');await S(()=>document.querySelector('#toasts').replaceChildren());await p.click('[data-t=off]');await maus(await at(0,k),await at(0,k+1));const [A,B]=[await mid(k,0),await mid(k+1,0)].map(t=>t.split(' ').map(v=>+v.split('/')[0]));ok(A.length===4&&A.every((v,i)=>(v-B[i])%12===0&&B[i]<=62&&B[i]>=40),'linke Hand: C bleibt C, steht in den Bass-Linien',A+' → '+B)}
// ---- Über das Menü an der Taktnummer ----
await p.click('[data-mode=select]');ok(await p.locator('.tk').count()===0,'andere Werkzeuge: kein Rahmen mehr');await p.click('[data-bar="0"]');await p.click('dialog button:has-text("Zu anderen Instrumenten kopieren")');await p.waitForSelector('#tk-von');ok(true,'Menü am Takt öffnet die Auswahl');await p.click('dialog .x');
// ---- stumm wegen Duett ----
await S(async()=>{const M=await import(new URL('js/model.js',location.href).href),s=atelier.song;M.setEnsemble(s,0,0,'solo',[s.parts[0].id])});await S(()=>document.querySelector('#toasts').replaceChildren());await p.click('[data-mode=select]');await p.click('[data-mode=bars]');await maus(await at(0,fl),await at(0,fl+1));ok(/stumm, weil „Solo“/.test(await p.textContent('#toasts')),'sagt, wenn eine Stimme dort stumm ist');
// ---- bleibt gespeichert ----
await W(1200);await p.reload();await p.waitForFunction(()=>window.atelier?.song);await W(400);ok(await mid(I('violin'),0)===FL,'nach dem Neuladen noch da');
await c.close();done();
