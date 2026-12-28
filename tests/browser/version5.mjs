// Version 5: Bühne, Raum, Chor, Tempowechsel, Spieltechnik, Dirigent, neue Exporte
import {start,newSong,at,ok,done} from './helfer.mjs';
const {c,p}=await start({ctx:{serviceWorkers:'block'}});
const S=(f,a)=>p.evaluate(f,a),W=ms=>p.waitForTimeout(ms),part=i=>S(i=>atelier.song.parts[i],i);
// ---- Bühne: Instrumente dazustellen, verschieben, wegnehmen ----
await newSong(p,'Bühne',['violin'],{bars:4});
await p.click('#mixer [data-x=stage]');
await p.click('dialog [data-v=dom]');ok(await S(()=>atelier.song.room)==='dom','Kathedrale gewählt');
await p.click('#on [data-i=piano]');await W(150);ok(await S(()=>atelier.song.parts.map(q=>q.inst).join())==='violin,piano','Klavier auf die Bühne gestellt');
await p.click('#podium .floor',{position:{x:8,y:8}});await p.click('#on [data-i=chor]');await W(150);ok(await S(()=>atelier.song.parts.length)===6,'ganzer Chor dazu');
await p.click('#on [data-i=chor]');await W(80);ok(await S(()=>atelier.song.parts.length)===6,'Chor nicht doppelt');
await p.click('#on [data-o=more]');await p.click('#add [data-i=harp]');await W(150);ok(await S(()=>atelier.song.parts.at(-1).inst)==='harp','Harfe aus der ganzen Liste');
const ziehen=async(i,fx,fy)=>{const b=await p.locator('#podium .seat').nth(i).boundingBox(),d=await p.locator('#podium').boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.mouse.move(d.x+d.width*fx,d.y+d.height*fy,{steps:6});await p.mouse.up();await W(60)};
await p.locator('#podium').scrollIntoViewIfNeeded();
await ziehen(1,.12,.85);let q=await part(1);ok(q.pan<-.7&&q.dep<.15,'Klavier nach vorn links gezogen',JSON.stringify([q.pan,q.dep]));
await ziehen(1,.85,.4);q=await part(1);ok(q.pan>.7&&q.dep>.75,'Klavier nach hinten rechts gezogen',JSON.stringify([q.pan,q.dep]));
const mitte=await S(()=>{const b=document.querySelectorAll('#podium .seat')[1].getBoundingClientRect(),d=document.querySelector('#podium').getBoundingClientRect();return [(b.x+b.width/2-d.x)/d.width,(b.y+b.height/2-d.y)/d.height]});ok(Math.abs(mitte[0]-.85)<.03&&Math.abs(mitte[1]-.4)<.03,'steht, wo man loslässt',mitte.join());
await p.keyboard.press('Tab');await p.locator('#podium .seat').nth(0).focus();const vor=(await part(0)).pan??-.35;await p.keyboard.press('ArrowRight');ok((await part(0)).pan>vor,'mit Pfeiltasten verschoben');
await p.locator('#podium .seat').nth(6).click();await p.click('#on [data-o=off]');await W(100);ok(await S(()=>atelier.song.parts.length)===6,'Harfe weggenommen');
await p.keyboard.press('Escape');await W(100);
// ---- Chor ----
await p.click('#mixer [data-x=choir]');await p.click('dialog [data-v=kinder]');await p.click('dialog [data-v=u]');
await S(()=>{const i=document.querySelector('dialog input[type=range]');i.value=100;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))});
ok(await S(()=>{const h=atelier.song.choir;return h?.k==='kinder'&&h.vow==='u'&&h.n===100}),'Kinderchor, 100 Sänger, Uh',await S(()=>JSON.stringify(atelier.song.choir)));
await p.keyboard.press('Escape');await W(500);
await p.reload();await p.waitForFunction(()=>window.atelier?.layout);ok(await S(()=>atelier.song.choir?.k==='kinder'&&atelier.song.room==='dom'&&atelier.song.parts[1].pan>.7),'nach dem Neuladen noch da');
// ---- Dirigent ----
await p.click('#b-more');await p.click('dialog button:has-text("Chor und Orchester")');await W(400);await p.click('#b-conduct');await W(200);
const hand=()=>S(()=>document.querySelector('.maestro .arm,.maestro path')?.getAttribute('d'));
ok(!!await p.$('.maestro'),'Dirigent ist da');await p.click('#b-play');await p.waitForFunction(()=>atelier.player.playing&&atelier.player.hold==null,null,{timeout:20000});const h1=await S(()=>document.querySelector('.maestro').innerHTML);await W(350);ok(await S(()=>document.querySelector('.maestro').innerHTML)!==h1,'Dirigent bewegt sich');
await p.click('.cd-style button >> nth=2');ok(await S(()=>atelier.song.style)==='frei','Ausdrucksvoll');await p.click('#b-stop');await p.keyboard.press('Escape');
// ---- Export ----
await p.click('#b-export');const menu=await S(()=>document.querySelector('dialog[open]').innerText);ok(['MP3','WAV','MIDI','MusicXML','PDF'].every(x=>menu.includes(x)),'alle Exporte im Menü',menu.replace(/\s+/g,' ').slice(0,200));
await p.keyboard.press('Escape');
for(const [t,re] of [['xml',/\.(musicxml|xml)$/],['midi',/\.midi?$/],['pdf',/\.pdf$/]]){await p.click('#b-export');await p.click(`dialog [data-e="${t}"]`);await p.waitForSelector('#dl');const [d]=await Promise.all([p.waitForEvent('download'),p.click('#dl')]);ok(re.test(d.suggestedFilename()),'Datei '+t,d.suggestedFilename());await p.keyboard.press('Escape');await W(150);while(await p.$('dialog[open]')){await p.keyboard.press('Escape');await W(100)}}
await c.close();done();
