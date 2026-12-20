import {reactionPresses} from './lane-qte.mjs';
import assert from 'node:assert/strict';
import {instrumentValues,drawRaceInstruments} from './race-instruments-v1.16.0.mjs';
import {openOfflineTrack,createDriverPortrait} from './offline-track-ui-v1.16.25.mjs';
import {readFileSync} from 'node:fs';
import {createOfflineRace} from './offline-race-v1.16.25.mjs';

// Exercise the actual click handlers with lightweight DOM, canvas and race
// worker substitutes. No browser or account data is needed for UI logic tests.
class Node {
 constructor(doc,tag){this.ownerDocument=doc;this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.events={};this.hidden=false;this.disabled=false;this.inert=false;this.textContent='';this.className='';this.style={setProperty(k,v){this[k]=v;}};this.clientWidth=1200;this.clientHeight=600;}
 append(...children){for(const child of children){if(child.parent)child.remove();child.parent=this;this.children.push(child);}}
 insertBefore(child,before){child.parent=this;this.children.splice(this.children.indexOf(before),0,child);}
 replaceChildren(...children){for(const child of this.children)child.parent=null;this.children=[];this.append(...children);}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null;}}
 setAttribute(k,v){this.attrs[k]=String(v);}
 addEventListener(k,f){this.events[k]=f;}
 getBoundingClientRect(){return this.className==='offline-driver-bubble'?{left:280,top:260,width:30,height:30}:{left:100,top:50,width:600,height:300};}
 focus(){this.ownerDocument.activeElement=this;}
 click(){if(!this.disabled)this.events.click?.();}
 getContext(){return new Proxy({getImageData:(_,__,w,h)=>({data:new Uint8ClampedArray(w*h*4).fill(100)}),createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});}
}
function fixture(){
 const timers=new Map(),listeners=new Map();let next=0,raf=null;
 const win={requestAnimationFrame:f=>{raf=f;return 1;},cancelAnimationFrame(){},setTimeout:f=>{timers.set(++next,f);return next;},clearTimeout:i=>timers.delete(i),addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
 const doc={baseURI:'https://cx1320.github.io/midnight-motor-club/',defaultView:win,createElement:tag=>new Node(doc,tag),createTextNode:t=>Object.assign(new Node(doc,'text'),{textContent:t}),querySelector:()=>null,addEventListener(){},removeEventListener(){}};
 doc.head=new Node(doc,'head');const host=new Node(doc,'main');
 return {doc,host,timers,blur(){listeners.get('blur')?.()},hide(){listeners.get('pagehide')?.()},frame(t){raf?.(t);},key(code,type='keydown'){listeners.get(type)?.({code,repeat:false,preventDefault(){},stopImmediatePropagation(){}});},pad(race,buttons=[]){win.MMCInput={getState:()=>({race,controller:{index:0,buttons}})};},fireTimers(){for(const [id,f] of [...timers]){timers.delete(id);f();}},backKey(){listeners.get('keydown')?.({code:'Escape',repeat:false,preventDefault(){},stopImmediatePropagation(){}});}};
}
const all=(root,fn)=>[...root.children.flatMap(c=>all(c,fn)),...(fn(root)?[root]:[])];
const byClass=(root,cls)=>all(root,n=>n.className.split(' ').includes(cls))[0];
const byText=(root,txt,tag)=>all(root,n=>n.textContent===txt&&(!tag||tag===n.tagName))[0];
const click=(root,text)=>{const b=byText(root,text,'button');assert.ok(b,'Missing button '+text);b.click();};
const driver=(host,name)=>all(host,n=>n.className==='offline-driver').find(n=>n.attrs['aria-label']===name);
globalThis.Path2D=class{bezierCurveTo(){} rect(){} moveTo(){} lineTo(){} closePath(){}}
globalThis.Image=class{set src(url){if(url.includes('cars-v1.')){this.width=1536;this.height=1024;queueMicrotask(()=>this.onload());return}this.width=url.endsWith('.webp')||url.endsWith('.png')?2172:1400;this.height=url.endsWith('.webp')||url.endsWith('.png')?724:933;queueMicrotask(()=>this.onload());}};
const workers=[];
globalThis.Worker=class{constructor(){this.messages=[];workers.push(this);}postMessage(m){this.messages.push(m);}terminate(){this.terminated=true;}};
const player={modelId:'01',transmission:'automatic',plate:'TST-001',driverName:'Test Driver',service:{},admission:{}};
const f=fixture();globalThis.document=f.doc;
const fallback=createDriverPortrait(f.doc,{name:'Free driver'});
assert.equal(byClass(fallback,'offline-driver-name').dataset.membership,'free');
assert.ok(!byClass(fallback,'offline-driver-helmet').hidden);
assert.equal(byClass(fallback,'offline-driver-photo'),undefined);
const member=createDriverPortrait(f.doc,{name:'Member',isMember:true,profilePicture:'https://example.com/avatar.png'});
assert.equal(byClass(member,'offline-driver-name').dataset.membership,'member');
const photo=byClass(member,'offline-driver-photo');assert.equal(photo.src,'https://example.com/avatar.png');assert.equal(photo.alt,'');
assert.ok(photo.hidden);photo.events.load();assert.ok(!photo.hidden);assert.ok(byClass(member,'offline-driver-helmet').hidden);
photo.events.error();assert.ok(!byClass(member,'offline-driver-helmet').hidden);assert.equal(byClass(member,'offline-driver-photo'),undefined);
assert.equal(byClass(createDriverPortrait(f.doc,{name:'Invalid',photoURL:'javascript:alert(1)'}),'offline-driver-photo'),undefined);
const css=readFileSync(new URL('./offline-track-v1.16.2.css',import.meta.url),'utf8');
assert.match(css,/offline-driver-name\{[^}]*bottom:0;transform:translate\(-50%,50%\)/);
assert.match(css,/offline-driver-name\{[^}]*color:#000/);assert.match(css,/offline-driver-name\[data-membership=member\]\{color:#08772c/);
assert.match(css,/\[data-phase=lobby\]\[data-practice=false\] \.offline-bottom\{height:50%;min-height:0;flex:0 0 50%/);
assert.match(css,/offline-driver-overlay \.offline-dialog\{[^}]*transform:translateY\(-100%\)/);

let exited=null;
const carPreviews=[];
const stripAttempts=[];
const saveRep=async(id,report)=>{
 stripAttempts.push(id);assert.equal(report.opponent,'03');assert.equal(report.outcome,'win');
 if(stripAttempts.length===1)throw Error('Connection lost');
 return {rep:{opponent:'03',before:3,after:6,rivalAfter:132}};
};
const ui=await openOfflineTrack(f.host,{player,mode:'driver',saveRep,onExit:x=>exited=x,drawDriverCarPreview:(cv,id)=>{carPreviews.push([id,cv.width,cv.height]);return true;}});
const queuePanel=all(f.host,n=>n.className==='offline-panel')[0],overlay=byClass(f.host,'offline-overlay'),driverOverlay=byClass(f.host,'offline-driver-overlay'),entry=byClass(queuePanel,'offline-queue-entry');
assert.ok(byText(queuePanel,'Race queue','h3'));
assert.ok(byText(queuePanel,'No races queued.'));assert.ok(entry.hidden);
assert.equal(byText(f.host,'Challenge','button'),undefined,'No permanent Challenge button');
assert.equal(byClass(f.host,'mmc-offline-track').dataset.phase,'lobby');
const preview=all(f.host,n=>n.tagName==='canvas')[0];assert.equal(preview.height,600);
for(const name of ['Mitch','Dylan','Jess']){const b=driver(f.host,name);assert.ok(byClass(b,'offline-driver-helmet'));assert.equal(byClass(b,'offline-driver-name').textContent,name);assert.equal(byClass(b,'offline-driver-name').dataset.membership,'free');}
driver(f.host,'Dylan').click();
assert.equal(driverOverlay.hidden,false);assert.ok(overlay.hidden);assert.ok(byText(driverOverlay,'Dylan','h2'));assert.ok(byText(driverOverlay,'Challenge','button'));assert.ok(entry.hidden);
const driverCar=byClass(driverOverlay,'offline-driver-car-preview');assert.ok(driverCar);assert.equal(driverCar.attrs['aria-label'],'Toyota KE70 Corolla — front three-quarter view');assert.deepEqual(carPreviews.at(-1),['02',550,310]);
const anchored=byClass(driverOverlay,'offline-dialog');assert.equal(anchored.style.left,'390px');assert.equal(anchored.style.top,'450px');assert.equal(anchored.style.maxWidth,'806px');assert.equal(anchored.style.maxHeight,'446px');assert.equal(anchored.style['--driver-popup-height'],'446px');
click(driverOverlay,'Challenge');assert.ok(byText(overlay,'Challenge Dylan','h2'));assert.ok(entry.hidden);
click(overlay,'Cancel');assert.ok(byText(driverOverlay,'Dylan','h2'));ui.back();assert.ok(driverOverlay.hidden);assert.ok(overlay.hidden);assert.equal(exited,null);
driver(f.host,'Jess').click();assert.deepEqual(carPreviews.at(-1),['03',550,310]);f.backKey();assert.ok(driverOverlay.hidden);assert.ok(overlay.hidden);assert.equal(exited,null);
driver(f.host,'Dylan').click();click(driverOverlay,'Challenge');click(overlay,'Right lane');
assert.ok(overlay.hidden);assert.equal(entry.hidden,false);assert.ok(byText(entry,'Test Driver vs Dylan'));assert.ok(byText(entry,'Next up · Right lane'));
assert.ok(driver(f.host,'Mitch').disabled);assert.equal(f.timers.size,1);
click(entry,'Cancel');assert.ok(entry.hidden);assert.equal(f.timers.size,0);assert.equal(driver(f.host,'Mitch').disabled,false);
driver(f.host,'Jess').click();click(driverOverlay,'Challenge');click(overlay,'Left lane');f.fireTimers();await Promise.resolve();await Promise.resolve();
assert.equal(workers.length,1);assert.equal(workers[0].messages[0].config.opponentId,'03');assert.equal(workers[0].messages[0].config.laneChoice,'left');assert.ok(byText(entry,'On track'));assert.equal(byClass(f.host,'mmc-offline-track').dataset.phase,'racing');assert.equal(preview.width,1350);assert.equal(preview.height,675);
const bottom=byClass(f.host,'offline-bottom'),top=byClass(f.host,'offline-header'),chat=byClass(f.host,'offline-chat');
assert.ok(bottom.hidden&&top.hidden);
assert.equal(byClass(f.host,'offline-controls').hidden,false);
ui.back();assert.ok(bottom.hidden&&top.hidden);click(overlay,'Resume');
// A second crossing is terminal for physics but the slip waits for the boards.
const paired=createOfflineRace({player:{...player,service:undefined,admission:{mode:'driver',plate:player.plate}},opponentId:'03'}).view();
paired.phase='results';paired.result.winnerLaneId='left';paired.result.cancelled=false;
for(const lane of paired.lanes){
 lane.distanceM=400;lane.finishOverlay=true;lane.winLight=lane.laneId==='left';
 Object.assign(lane.slip,{finished:true,etS:lane.winLight?12.345:13.210,trapMph:99.3});
 Object.assign(paired.result.slips.find(s=>s.laneId===lane.laneId),lane.slip);
}
const terminal={data:{type:'frame',frame:paired}};
workers[0].onmessage(terminal);workers[0].onmessage(structuredClone(terminal));
assert.equal(f.timers.size,1);assert.ok(workers[0].terminated);
assert.ok(ui.isRaceActive()&&overlay.hidden&&top.hidden&&bottom.hidden);
assert.ok(byClass(f.host,'offline-controls').hidden);
f.frame(50);f.frame(120);assert.equal(workers[0].messages.filter(m=>m.type==='step').length,0);
f.fireTimers();await Promise.resolve();await Promise.resolve();
assert.ok(ui.isUpdateBusy());ui.back();assert.equal(exited,null);
click(overlay,'Retry result');await Promise.resolve();await Promise.resolve();
assert.equal(stripAttempts.length,2);assert.equal(stripAttempts[0],stripAttempts[1]);
assert.ok(byText(overlay,'REP +3 · Total 6 · Jess 132 REP'));assert.ok(byClass(overlay,'offline-slip'));assert.equal(chat.children.at(-1).textContent,'Test Driver beat Jess');
click(overlay,'Rematch');await Promise.resolve();await Promise.resolve();
assert.ok(!byClass(f.host,'offline-controls').hidden);
const slips=[{laneId:'right',driverName:'Jess',fouls:[]},{laneId:'left',driverName:'Test Driver',fouls:[]}];
for(const [winnerLaneId,summary] of [['left','Test Driver beat Jess'],['right','Jess beat Test Driver'],[null,'Race complete · No winner']]){
 const before=chat.children.length;
 const frame={phase:'results',myLane:'left',result:{slips,cancelled:false,winnerLaneId}};
 const worker=workers.at(-1);
 worker.onmessage({data:{type:'frame',frame}});
 worker.onmessage({data:{type:'frame',frame}});
 assert.equal(chat.children.length,before+1);
 assert.equal(chat.children.at(-1).textContent,summary);
 assert.ok(byText(overlay,summary,'h2'));assert.ok(byClass(overlay,'offline-slip'));
 assert.ok(!bottom.hidden&&!top.hidden);
 click(overlay,'Rematch');await Promise.resolve();await Promise.resolve();
 assert.ok(bottom.hidden&&top.hidden);
}
workers.at(-1).onmessage({data:{type:'frame',frame:{phase:'results',myLane:'left',result:{slips,cancelled:true,winnerLaneId:null}}}});
assert.equal(chat.children.at(-1).textContent,'Staging cancelled');
click(overlay,'Rematch');await Promise.resolve();await Promise.resolve();
workers.at(-1).onmessage({data:{type:'frame',frame:{phase:'aborted',reason:'Run abandoned',myLane:'left',result:{slips:[],cancelled:false}}}});
assert.equal(chat.children.at(-1).textContent,'Run abandoned');
assert.ok(entry.hidden);click(overlay,'Return to lobby');assert.ok(!bottom.hidden&&!top.hidden);assert.ok(overlay.hidden);assert.equal(driver(f.host,'Mitch').disabled,false);assert.equal(byText(f.host,'Challenge','button'),undefined);
driver(f.host,'Mitch').click();assert.deepEqual(carPreviews.at(-1),['01',550,310]);click(driverOverlay,'Challenge');click(overlay,'Coin flip');assert.equal(f.timers.size,1);ui.close('track-map');assert.equal(f.timers.size,0);assert.equal(exited,'track-map');
const guest=fixture();globalThis.document=guest.doc;
const practice=await openOfflineTrack(guest.host,{player,mode:'guest'});
assert.ok(byText(guest.host,'Solo practice','h2'));click(byClass(guest.host,'offline-overlay'),'Start');await Promise.resolve();await Promise.resolve();assert.equal(workers.at(-1).messages[0].config.opponentId,null);
const worker=workers.at(-1),actual=createOfflineRace({player:{...player,service:undefined},mode:'guest'}).view();
const pushFrame=(gear)=>{actual.lanes[0].gear=gear;worker.onmessage({data:{type:'frame',frame:actual}});};
const pointer=(b,type,id)=>b.events[type]({pointerId:id,pointerType:"touch",preventDefault(){}});
const r=byText(guest.host,'R','button'),n=byText(guest.host,'N','button'),d=byText(guest.host,'D','button'),brake=byText(guest.host,'Brake','button');
assert.ok(r&&n&&d);assert.equal(d.attrs['aria-pressed'],'true');
pushFrame(1);guest.frame(10);
pointer(brake,'pointerdown',1);
pointer(n,'pointerdown',2);pointer(n,'pointerup',2);guest.frame(60);
assert.equal(worker.messages.at(-1).controls.selectNeutral,true,'Short N tap survives worker batching');
assert.equal(worker.messages.at(-1).controls.digitalBrake,true);
assert.equal(brake.style['--travel'],'1');assert.equal(brake.dataset.held,'true');assert.ok(byClass(brake,'mmc-pedal-face'));assert.equal(byClass(guest.host,'mmc-instruments').hidden,false);
pushFrame(0);assert.equal(n.attrs['aria-pressed'],'true');assert.equal(d.attrs['aria-pressed'],'false');
pointer(r,'pointerdown',3);pointer(r,'pointerup',3);guest.frame(110);assert.equal(worker.messages.at(-1).controls.selectReverse,true);assert.equal(worker.messages.at(-1).controls.assistReverse,true);
pushFrame(0);guest.frame(160);assert.equal(worker.messages.at(-1).controls.selectReverse,false,'Worker retains the direction request. UI sends a single edge.');
pushFrame(-1);assert.equal(r.attrs['aria-pressed'],'true');
guest.key('KeyD');guest.key('KeyD','keyup');guest.frame(210);assert.equal(worker.messages.at(-1).controls.selectForward,true);
pushFrame(1);pointer(brake,'pointerup',1);
guest.pad({clutch:.8,upshift:false,downshift:true});guest.frame(260);assert.equal(worker.messages.at(-1).controls.selectNeutral,true);assert.equal(worker.messages.at(-1).controls.footBrake,.8);assert.equal(worker.messages.at(-1).controls.digitalBrake,false);assert.equal(brake.style['--travel'],'0.8');
pushFrame(0);guest.pad({clutch:.8});guest.frame(310);pushFrame(0);
guest.pad({clutch:.8,downshift:true});guest.frame(360);assert.equal(worker.messages.at(-1).controls.selectReverse,true);assert.equal(worker.messages.at(-1).controls.downshift,false);
{
 const own=actual.lanes[0],hud=byClass(guest.host,'mmc-adders'),spray=byClass(byClass(guest.host,'mmc-selector'),'mmc-spray'),boost=byClass(hud,'mmc-boost');
 let clock=360;
 const step=expected=>{
  pushFrame(1);guest.frame(clock+=50);
  assert.equal(worker.messages.at(-1).controls.nitrous,expected);
  assert.equal(spray.dataset.held,String(expected));
 };
 assert.equal(spray.textContent,'');
 own.finishOverlay=true;guest.pad({clutch:.72},[1]);step(false);
 assert.equal(worker.messages.at(-1).controls.footBrake,.72);
 own.finishOverlay=false;guest.pad({});
 guest.key('KeyI');step(false);assert(!('starter' in worker.messages.at(-1).controls));guest.key('KeyI','keyup');
 guest.pad({nitrous:true});step(false);assert(!hud.hidden&&spray.hidden);guest.pad({});
 const meter=byClass(hud,'mmc-stress').children[1];
 for(const [stressPct,colour] of [[82,'#ffc052'],[100,'#ff5959'],[28,'#7ee8bd']]){
  own.stressPart=stressPct===82?'converter':'headGasket';
  own.chassisPct=73;own.stressPct=stressPct;step(false);
  assert.equal(byClass(guest.host,'mmc-frame-load').textContent,'Chassis 73%');
  const warning=byClass(guest.host,'mmc-stress-part');
  assert.equal(warning.hidden,stressPct<80);
  assert.equal(warning.textContent,stressPct===82?'Converter':stressPct===100?'Head gasket':'');assert.equal(meter.textContent,stressPct+'%');assert.equal(meter.style.color,colour);
 }
 Object.assign(own,{hasBoost:true,boostPsi:8.65});step(false);assert(!hud.hidden&&spray.hidden);
 assert.equal(byClass(hud,'mmc-boost').children[1].textContent,'8.7');
 Object.assign(own,{hasNitrous:true,nitrousRemaining:.75,hasBoost:false});step(false);
 assert(!spray.hidden&&boost.hidden);assert.equal(byClass(hud,'mmc-bottle').children[1].textContent,'75%');
 guest.key('KeyN');step(false);assert(worker.messages.at(-1).controls.selectNeutral);guest.key('KeyN','keyup');
 own.hasBoost=true;
 guest.key('ShiftLeft');step(true);assert(!boost.hidden&&!spray.hidden);
 assert.equal(spray.dataset.active,'false');
 own.nitrousActive=true;step(true);assert.equal(spray.dataset.active,'true');
 guest.key('ShiftRight');guest.key('ShiftLeft','keyup');step(true);
 own.nitrousActive=false;guest.key('ShiftRight','keyup');step(false);
 pointer(spray,'pointerdown',50);pointer(spray,'pointerdown',51);step(true);
 pointer(spray,'pointerup',50);step(true);pointer(spray,'pointercancel',51);step(false);
 pointer(spray,'pointerdown',52);step(true);pointer(spray,'lostpointercapture',52);step(false);
 guest.pad({nitrous:true});step(true);guest.blur();step(false);
 guest.pad({});step(false);guest.pad({nitrous:true});step(true);
 practice.back();assert(hud.hidden);practice.back();step(false);
 guest.pad({});guest.key('ShiftLeft');step(true);guest.blur();step(false);
 own.nitrousRemaining=0;step(false);assert(spray.disabled);assert.equal(byClass(hud,'mmc-bottle').children[1].textContent,'EMPTY');
 guest.key('ShiftLeft');guest.pad({nitrous:true});step(false);
 own.buttonMode='boost';own.hasNitrous=false;guest.pad({});guest.key('ShiftLeft','keyup');step(false);
 guest.key('ShiftLeft');step(true);assert(!spray.disabled&&!spray.hidden);
 guest.key('ShiftLeft','keyup');step(false);
 own.buttonMode='nitrous';own.hasNitrous=true;own.nitrousRemaining=.5;own.shutdownHold=true;step(false);
 console.log('Live boost, bottle level, spray feedback, neutral, held keyboard, RB and multi-touch release passed.');
}
{
 const lane=actual.lanes[0];lane.shutdownHold=false;
 let clock=3000;
 const poll=()=>guest.frame(clock+=20);
 const controls=()=>worker.messages.at(-1).controls.heldDirections;
 const pressed=()=>Object.keys(controls()).filter(k=>controls()[k]);
 let index=0;
 for(const [i,key] of ['up','down','left','right'].entries()){
  const pad=Array(17).fill(0);pad[12+i]=1;
  lane.qte={index:index++,direction:key,status:'pending',spawnS:0,targetS:1,expiresS:1.18};
  guest.pad({});pushFrame(1);poll();
  // A complete tap while the previous step is still being processed.
  guest.pad({},pad);poll();guest.pad({});poll();pushFrame(1);poll();
  assert.deepEqual(pressed(),[key]);
  pushFrame(1);poll();assert.deepEqual(pressed(),[]);
  guest.pad({},pad);poll();lane.qte.index=index++;guest.pad({});pushFrame(1);poll();
  assert.deepEqual(pressed(),[],'old cue tap discarded');
  guest.pad({},pad);pushFrame(1);poll();
  const first=controls();assert.deepEqual(pressed(),[key]);
  pushFrame(1);poll();
  assert.deepEqual(reactionPresses(first,controls()),[],'held direction is not a fresh tap');
  guest.pad({});pushFrame(1);poll();assert.deepEqual(pressed(),[]);
 }
 lane.qte=null;
 console.log('Four D-pad directions, short taps during a busy worker, holds and stale cue rejection passed.');
}
{
 const lane=actual.lanes[0],launch=byClass(guest.host,'mmc-launch-button');
 lane.atStage=true;lane.canToggleDirection=true;lane.aftermarketAuto=true;lane.shutdownHold=false;lane.finishOverlay=false;
 guest.pad({});pushFrame(1);guest.frame(5000);
 assert(!launch.hidden);
 assert(byClass(guest.host,'mmc-handbrake').hidden);
 pointer(launch,'pointerdown',98);pushFrame(1);guest.frame(5050);
 assert(worker.messages.at(-1).controls.transbrake&&!worker.messages.at(-1).controls.handbrake);
 pointer(launch,'pointercancel',98);pushFrame(1);guest.frame(5100);
 assert(!worker.messages.at(-1).controls.transbrake);
 guest.pad({launch:true},[1]);pushFrame(1);guest.frame(5125);
 assert(worker.messages.at(-1).controls.transbrake&&!worker.messages.at(-1).controls.handbrake);
 assert.equal(worker.messages.at(-1).controls.footBrake,0);
 guest.pad({bump:true});pushFrame(1);guest.frame(5150);
 assert(!worker.messages.at(-1).controls.transbrake&&!worker.messages.at(-1).controls.selectReverse);
 guest.pad({});pushFrame(1);guest.key('KeyM');guest.key('KeyE');guest.frame(5200);
 assert(worker.messages.at(-1).controls.manualAuto&&worker.messages.at(-1).controls.upshift&&!worker.messages.at(-1).controls.selectForward);
 guest.key('KeyE','keyup');guest.key('KeyM');pushFrame(1);guest.frame(5250);
 assert.equal(launch.children[0].textContent,'A');
 const gas=byClass(guest.host,'mmc-pedal-accelerator');
 assert.equal(gas.dataset.pad,'RT');
 guest.doc.defaultView.MMCInput={getState:()=>({controller:{index:0,buttons:[]},bindings:{race:{throttle:5,launch:2,bump:3}}})};
 pushFrame(1);guest.frame(5300);
 assert.equal(gas.dataset.pad,'RB');assert.equal(launch.children[0].textContent,'X');
 guest.doc.defaultView.MMCInput=undefined;
 pushFrame(1);guest.frame(5350);
 assert.equal(gas.dataset.pad,undefined);assert.equal(launch.children[0].textContent,'T');
 assert(!worker.messages.at(-1).controls.manualAuto);
}
practice.close('track-map');
console.log('Offline lobby: correct Service front-view car per NPC, circular portraits, default helmet, membership colours, photo fallback, anchored driver popup, half-screen lobby, driver popup, direct challenge, queue acceptance/cancellation/dispatch, lane selection, results, close and guest practice passed.');
const cd=fixture();globalThis.document=cd.doc;let cdExit=null,cdCash=5000,entries=0,results=[],savedTimes=0;
cd.doc.defaultView.localStorage={getItem:()=>null,setItem:()=>savedTimes++};
const cashDaysWallet={makeId:()=> 'test-event-0000001',enter:async id=>{assert.equal(id,'test-event-0000001');entries++;cdCash-=1250;return {profile:{cash:cdCash}};},result:async(id,round,won)=>{assert.equal(id,'test-event-0000001');results.push([round,won]);const payout=won&&round===2?10000:0;cdCash+=payout;return {payout};}};
const cdUI=await openOfflineTrack(cd.host,{player,mode:'driver',venue:'cash-days',cashDaysWallet,onExit:x=>cdExit=x});
assert.equal(byClass(cd.host,'mmc-offline-track').dataset.practice,'true');
assert.equal(entries,0,'no fee for preview');
const flush=async()=>{await new Promise(r=>setTimeout(r,25))};
click(byClass(cd.host,'offline-overlay'),'Enter $1,250');await flush();
assert.equal(cdCash,3750);assert.equal(entries,1);
const used=[];
for(let r=0;r<3;r++){
 const w=workers.at(-1),config=w.messages[0].config;assert.equal(config.venue,'cash-days');assert.match(config.opponentId,/^cd-/);assert.ok(!used.includes(config.opponentId));used.push(config.opponentId);
 w.onmessage({data:{type:'frame',frame:{phase:'results',myLane:'left',track:{id:'cash-days'},lanes:[],result:{slips:[{laneId:'left',finished:true,rtS:.48,etS:12.345,trapMph:100}],winnerLaneId:'left',cancelled:false}}}});
 await flush();const o=byClass(cd.host,'offline-overlay');
 assert.ok(byText(o,'WIN','h2'));assert.equal(byClass(o,'offline-slip'),undefined);assert.equal(savedTimes,0);
 if(r<2){assert.equal(cdCash,3750,'no intermediate payout');click(o,r===0?'Next: Semi-final':'Next: Final');await flush();}
 else assert.ok(byText(o,'Cash Days champion — $10,000 won.'));
}
assert.equal(cdCash,13750);assert.equal(entries,1);assert.deepEqual(results,[[0,true],[1,true],[2,true]]);
click(byClass(cd.host,'offline-overlay'),'Town map');assert.equal(cdExit,'map');
const lost=fixture();globalThis.document=lost.doc;
await openOfflineTrack(lost.host,{player,mode:'driver',venue:'cash-days',cashDaysWallet});
click(byClass(lost.host,'offline-overlay'),'Enter $1,250');await flush();const lw=workers.at(-1);
lw.onmessage({data:{type:'frame',frame:{phase:'results',myLane:'left',track:{id:'cash-days'},lanes:[],result:{slips:[],winnerLaneId:'right',cancelled:false}}}});await flush();
assert.ok(byText(lost.host,'LOSS','h2'));assert.ok(byText(lost.host,'Eliminated — $0 payout.'));assert.equal(cdCash,12500);assert.deepEqual(results.at(-1),[0,false]);
console.log('Cash Days UI: $1,250 entry only once, three winning heats pay $10,000 only in final, loss gets $0, no time slips/records, town exit passed.');

import {drivers} from './maccas-v1.16.25.mjs';
const mc=fixture();globalThis.document=mc.doc;
let chosen,mcCash=0,mcEntry=0,mcResults=[],mcExit=null,mcPreviews=[],mcId=0;
const maccasWallet={makeId:()=>('maccas-test-'+(++mcId)).padEnd(16,'0'),balance:()=>mcCash,
 enter:async(id,n)=>{mcEntry++;chosen=drivers.find(d=>d.id===n);assert.ok(chosen);return {profile:{cash:mcCash}};},
 result:async(id,won)=>{mcResults.push([id,won]);mcCash+=won?chosen.prize:0;return {profile:{cash:mcCash},payout:won?chosen.prize:0};}};
await openOfflineTrack(mc.host,{player,mode:'driver',venue:'maccas',maccasWallet,onExit:x=>mcExit=x,drawDriverCarPreview:(_,id)=>{mcPreviews.push(id);return true;}});
assert.equal(mcPreviews.length,5);
const tags=all(mc.host,n=>n.className==='maccas-prize');assert.equal(tags.length,5);
const parking=byClass(mc.host,'maccas-parking'),mcCars=all(mc.host,n=>n.className==='maccas-car');
assert.equal(mcCars.length,5);assert.equal(parking.hidden,false);assert.equal(mcEntry,0);
const names=()=>all(mc.host,n=>n.className==='maccas-driver-name').map(n=>n.textContent);
const initialField=names();
const nextField=before=>{
 const current=names();
 assert.equal(current.length,5);assert.deepEqual(current.filter(n=>before.includes(n)),['Nate']);
 return current;
};
mcCars[0].click();click(byClass(mc.host,'offline-overlay'),'Cancel');assert.equal(mcEntry,0);
assert.deepEqual(names(),initialField);
mcCars[0].click();click(byClass(mc.host,'offline-overlay'),'Left lane');
await new Promise(resolve=>setTimeout(resolve,50));
assert.equal(mcEntry,1);assert.equal(mcCash,0);assert.equal(parking.hidden,true);
const mw=workers.at(-1);assert.equal(mw.messages[0].config.venue,'maccas');assert.equal(mw.messages[0].config.opponentId,chosen.id);
const credit=chosen.prize;assert.equal(tags[0].textContent,'$'+credit.toLocaleString('en-AU'));assert.equal(mcPreviews[0],chosen.modelId);
mw.onmessage({data:{type:'frame',frame:{phase:'results',myLane:'left',lanes:[],result:{slips:[],winnerLaneId:'left',cancelled:false}}}});
await flush();assert.equal(mcCash,credit);assert.equal(mcResults.length,1);
assert.ok(byText(mc.host,'WIN','h2'));assert.equal(byClass(mc.host,'offline-slip'),undefined);
click(byClass(mc.host,'offline-overlay'),'Return to Macca’s');assert.equal(parking.hidden,false);
const secondField=nextField(initialField);all(mc.host,n=>n.className==='maccas-car')[1].click();click(byClass(mc.host,'offline-overlay'),'Right lane');await new Promise(resolve=>setTimeout(resolve,50));
assert.equal(mcCash,credit);
workers.at(-1).onmessage({data:{type:'frame',frame:{phase:'aborted',myLane:'right',lanes:[],result:{slips:[],winnerLaneId:null,cancelled:false}}}});
await flush();assert.equal(mcCash,credit);assert.ok(byText(mc.host,'LOSS','h2'));
assert.equal(mcResults.length,2);assert.notEqual(mcResults[0][0],mcResults[1][0]);
click(byClass(mc.host,'offline-overlay'),'Return to Macca’s');mcCash=0;nextField(secondField);all(mc.host,n=>n.className==='maccas-car')[2].click();
assert.ok(byText(mc.host,'Left lane'));assert.equal(mcEntry,2);
click(byClass(mc.host,'offline-overlay'),'Cancel');click(mc.host,'Town map');assert.equal(mcExit,'map');
console.log('Macca’s five bays, free entry, prize, abort, return and $0 challenge passed.');

// Quota failures can occur during the inspection, transaction or final save.
// Only an unbooked car can run against the same NPC without account activity.
{
 const quota=()=>Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'});
 const checked={...player,conditions:{tyres:.81,block:.9},tyreCondition:81,practiceReady:true,service:{oilLevel:.88}};
 const frame={mode:'driver',phase:'racing',myLane:'right',lanes:[],clockS:8,condition:{tyres:.79},underway:true,
  result:{slips:[{laneId:'right'},{laneId:'left'}],winnerLaneId:'right',cancelled:false}};
 const send=(worker,phase)=>worker.onmessage({data:{type:'frame',frame:{...frame,phase}}});
 async function open({readError,enterError,wearError,resultError,car=checked,updateResume,onOffline}={}){
  const fx=fixture();globalThis.document=fx.doc;
  const log={reads:0,entries:[],results:[],wear:0,rep:0,exit:null,ids:0};
  const maccasWallet={balance:()=>500,makeId:()=>'quota-test-event-'+(++log.ids),
   enter:async(...args)=>{log.entries.push(args);if(enterError&&log.entries.length===1)throw enterError;},
   result:async(...args)=>{log.results.push(args);if(resultError&&log.results.length===1)throw resultError;return {payout:100,profile:{cash:600}};}};
  const ui=await openOfflineTrack(fx.host,{player:car,mode:'driver',venue:'maccas',maccasWallet,updateResume,onOffline,
   readService:async()=>{log.reads++;if(readError&&log.reads===1)throw readError;return {oilLevel:.77}},
   saveCondition:async()=>{log.wear++;if(wearError&&log.wear===1)throw wearError;},
   saveRep:async()=>{log.rep++},onExit:dest=>{log.exit=dest}});
  const overlay=byClass(fx.host,'offline-overlay');
  const challenge=async()=>{byClass(fx.host,'maccas-car').click();click(overlay,'Right lane');await flush()};
  if(!updateResume)await challenge();
  return {fx,log,ui,overlay,challenge};
 }
 for(const stage of ['inspect','enter']){
  const count=workers.length;
  const {fx,log,ui,overlay,challenge}=await open(stage==='inspect'?{readError:Error('Quota exceeded.')}:{enterError:quota()});
  assert.equal(workers.length,count);assert.equal(log.reads,1);
  assert(all(overlay,n=>n.textContent.includes('server limit')).length);
  assert(byText(overlay,'Free practice','button'));assert(!byText(overlay,'Retry race','button'));
  ui.back();await challenge();assert.equal(log.reads,1,'reopening the popup does not spam inspection');
  click(overlay,'Free practice');await flush();
  const w=workers.at(-1),config=w.messages[0].config;
  assert.equal(config.venue,'maccas');assert.equal(config.laneChoice,'right');
  assert.equal(config.player.service.oilLevel,stage==='inspect'?.88:.77);
  assert.equal(config.player.conditions.tyres,.81);assert.ok(createOfflineRace(config).view().lanes.length===2);
  send(w,'racing');fx.hide();ui.back();click(overlay,'Abandon run');
  send(w,stage==='inspect'?'aborted':'results');await flush();
  assert(byText(overlay,'No cash, REP or wear saved.'));assert.equal(log.wear,0);assert.equal(log.rep,0);
  assert.equal(log.entries.length,stage==='inspect'?0:1);assert.equal(log.results.length,0);
  assert.equal(ui.getUpdateResume().paid,undefined);assert.equal(log.reads,1);
  if(stage==='inspect'){click(overlay,'Return to Macca’s');ui.back()}else click(overlay,'Town map');
  assert.equal(log.exit,'map');assert.equal(fx.timers.size,0);
 }
 for(const options of [
  {readError:quota(),car:{...checked,practiceReady:false}},
  {readError:quota(),car:{...checked,conditions:{block:0,tyres:.7}}},
  {enterError:new DOMException('Quota exceeded.','QuotaExceededError')},
  {readError:Object.assign(Error('Quota exceeded.'),{code:'permission-denied'})}
 ]){
  const {ui,overlay}=await open(options);
  assert(!byText(overlay,'Free practice','button'));
  if(options.enterError)assert(all(overlay,n=>n.textContent.includes('Device storage')).length);
  if(options.readError?.code==='permission-denied')assert(byText(overlay,'Retry entry / race','button'));
  ui.close('map');
 }
 const booked={venue:'maccas',modelId:'01',transmission:'automatic',opponentId:drivers[0].id,eventId:'quota-saved-event',paid:true};
 const choices=[],handoff=await open({readError:quota(),onOffline:choice=>choices.push(choice)});
 assert(!byText(handoff.overlay,'Free practice','button'));assert.equal(choices.length,0);
 const offlineButton=byText(handoff.overlay,'Race offline','button');
 offlineButton.click();offlineButton.click();
 assert.equal(choices.length,1);assert.equal(choices[0].venue,'maccas');assert.equal(choices[0].laneChoice,'right');
 assert(drivers.some(n=>n.id===choices[0].opponentId));assert.equal(handoff.log.entries.length,0);
 assert.equal(handoff.log.exit,'map');assert.equal(handoff.fx.host.children.length,0);assert.equal(handoff.fx.timers.size,0);
 const resumed=await open({updateResume:booked,readError:quota(),onOffline:choice=>choices.push(choice)});
 click(resumed.overlay,'Continue race');await flush();
 assert(!byText(resumed.overlay,'Free practice','button'));assert(!byText(resumed.overlay,'Race offline','button'));
 resumed.ui.back();assert.equal(resumed.ui.getUpdateResume().eventId,booked.eventId);assert.equal(resumed.log.results.length,0);
 resumed.ui.close('map');
 const {fx,log,ui,overlay}=await open({enterError:quota(),wearError:quota(),resultError:quota()});
 fx.fireTimers();click(overlay,'Retry race');await flush();
 assert.equal(log.ids,1);assert.equal(log.reads,2);assert.deepEqual(log.entries[0],log.entries[1]);
 send(workers.at(-1),'results');await flush();
 assert(byText(overlay,'Wear save pending','h2'));assert(!byText(overlay,'Free practice','button'));
 fx.hide();assert.equal(log.wear,1);assert.equal(log.results.length,0);
 fx.fireTimers();click(overlay,'Retry save');await flush();
 assert(byText(overlay,'Result not confirmed','h2'));assert(!byText(overlay,'Free practice','button'));
 assert.equal(ui.getUpdateResume().pendingWin,true);assert.equal(log.results[0][0],log.entries[0][0]);
 assert.equal(log.results[0][2].outcome,'win');assert.equal(log.results.length,1);
 fx.fireTimers();click(overlay,'Retry result');await flush();
 assert.equal(log.wear,2);assert.equal(log.results.length,2);assert.deepEqual(log.results[0],log.results[1]);
 assert(byText(overlay,'WIN','h2'));assert.equal(ui.getUpdateResume().paid,undefined);ui.close('map');
 console.log('Macca’s quota handling, explicit no-write practice, healthy inspection, cooldown and receipt replay passed.');
}

// The offline page owns persistence and synchronization. No cloud services
// are installed in this fixture. Each accepted operation has a local receipt.
{
 const saved=[],entries=[],settled=[],exits=[],reps=[];
 const local={...player,conditions:{tyres:.76,block:.97},tyreCondition:76,admission:{mode:'driver',plate:player.plate}};
 const result={mode:'driver',myLane:'left',phase:'results',condition:{tyres:.75},lanes:[],
  result:{slips:[{laneId:'left',fouls:[]},{laneId:'right',fouls:[]}],winnerLaneId:'left',cancelled:false}};
 const finish=async(frame=result)=>{workers.at(-1).onmessage({data:{type:'frame',frame}});await flush()};
 const report=id=>({opponent:id,before:21,after:24,rivalAfter:19,penalty:0});
 const wallet={balance:()=>500,makeId:()=> 'device-race-id-0001',
  enter:async(...args)=>{
   entries.push(args);
   if(entries.length===1)return {queued:true}; // No confirmed local booking yet.
   return {profile:{cash:500}};
  },
  result:async(...args)=>{
   settled.push(args);
   if(settled.length===1)return {queued:true};
   return {profile:{cash:600},payout:100,rep:report(args.at(-1).opponent)};
  }
 };
 const options={player:local,localCareer:true,readService:async()=>local.service,saveCondition:wear=>saved.push(wear),
  saveRep:async(id,r)=>{reps.push([id,r]);return {rep:report(r.opponent)};},
  onExit:dest=>exits.push(dest),maccasWallet:wallet,cashDaysWallet:wallet};
 async function open(venue,mode='driver',updateResume=null){
  const f=fixture();globalThis.document=f.doc;
  const ui=await openOfflineTrack(f.host,{...options,venue,mode,updateResume});
  assert(byText(f.host,'Offline · Sync pending'));
  return {f,ui,o:byClass(f.host,'offline-overlay')};
 }
 const mc=await open('maccas'),before=workers.length;
 byClass(mc.f.host,'maccas-car').click();click(mc.o,'Left lane');await flush();
 assert.equal(workers.length,before);assert(!byText(mc.o,'Free practice','button'));
 click(mc.o,'Retry entry / race');await flush();assert.deepEqual(entries[0],entries[1]);
 assert.equal(workers.length,before+1);await finish();
 assert(byText(mc.o,'Result not confirmed','h2'));assert(!byText(mc.o,'WIN','h2'));
 const pending=structuredClone(mc.ui.getUpdateResume());
 assert.equal(pending.localCareer,true);assert.equal(pending.pendingWin,true);assert.equal(pending.plate,local.plate);
 await assert.rejects(openOfflineTrack(fixture().host,{...options,localCareer:false,venue:'maccas',mode:'driver',updateResume:pending}),/original mode/);
 await assert.rejects(open('maccas','driver',{...pending,localCareer:undefined}),/original mode/);
 await assert.rejects(open('maccas','driver',{...pending,plate:'XYZ-999'}),/original car/);
 const restored=await open('maccas','driver',pending);await flush();
 assert.deepEqual(settled[0],settled[1]);assert.equal(entries.length,2);assert.equal(saved.length,1);
 assert(byText(restored.o,'WIN','h2'));assert(byText(restored.o,'Cash $600'));
 assert(byText(restored.o,'Offline · Changes save on this device. Sync pending.'));
 assert.equal(restored.ui.getUpdateResume().paid,undefined);click(restored.o,'Race menu');
 wallet.balance=()=>5000;wallet.makeId=()=> 'device-race-id-0002';
 const cd=await open('cash-days');click(cd.o,'Enter $1,250');await flush();await finish();
 const bracket=structuredClone(cd.ui.getUpdateResume());assert.equal(bracket.tournament.round,1);
 assert.equal(bracket.localCareer,true);assert.equal(bracket.paid,true);
 assert.equal(entries.length,3);assert.equal(entries[2][2],1250);cd.ui.close('map');
 const next=await open('cash-days','driver',bracket);click(next.o,'Continue Semi-final');await flush();
 await finish();assert.equal(entries.length,3);assert.equal(settled.at(-1)[0],bracket.eventId);
 assert.equal(settled.at(-1)[1],1);assert.equal(next.ui.getUpdateResume().tournament.round,2);
 click(next.o,'Race menu');
 const solo=await open('strip','guest');click(solo.o,'Start');await flush();
 await finish({...result,mode:'guest'});assert.equal(reps.length,0);click(solo.o,'Race menu');
 const strip=await open('strip');
 driver(strip.f.host,'Jess').click();click(strip.f.host,'Challenge');click(strip.o,'Left lane');strip.f.fireTimers();await flush();await finish();
 assert.equal(reps.length,1);assert.equal(reps[0][1].outcome,'win');assert.equal(saved.length,5);
 assert.equal(settled.length,4);assert.equal(entries.length,3);
 click(strip.o,'Race menu');assert.deepEqual(exits,['map','map','map','track-map','track-map']);
 console.log('Offline career uses device receipts, pending sync, paid resume, Macca’s, Cash Days, strip REP and solo wear.');
}

// Manual foot controls use the exact same values dispatched to the worker.
const mt=fixture();globalThis.document=mt.doc;
const manualPlayer={...player,transmission:'manual',parachutes:1};
const manualUI=await openOfflineTrack(mt.host,{player:manualPlayer,mode:'guest'});
click(byClass(mt.host,'offline-overlay'),'Start');await flush();
const manualWorker=workers.at(-1),manualFrame=createOfflineRace({player:manualPlayer,mode:'guest'}).view();
const sendFrame=()=>manualWorker.onmessage({data:{type:'frame',frame:manualFrame}});
const gas=byText(mt.host,'Throttle','button'),clutch=byText(mt.host,'Clutch','button');
assert.ok(gas&&clutch);assert.equal(gas.attrs['aria-label'],'Throttle');assert.equal(clutch.dataset.control,'clutchPedal');
const manualN=byText(mt.host,'N','button');
assert.ok(manualN&&byText(mt.host,'1','button'));
manualFrame.lanes[0].atStage=true;sendFrame();mt.frame(10);mt.key('KeyT');mt.key('KeyW');mt.key('Space');mt.frame(60);
assert.equal(manualWorker.messages.at(-1).controls.throttle,1);assert.equal(manualWorker.messages.at(-1).controls.clutchPedal,1);assert.equal(gas.style['--travel'],'1');assert.equal(clutch.style['--travel'],'1');
assert(manualWorker.messages.at(-1).controls.twoStep&&!manualWorker.messages.at(-1).controls.transbrake);
mt.key('KeyT','keyup');manualFrame.lanes[0].atStage=false;
mt.key('KeyW','keyup');mt.key('Space','keyup');
mt.pad({clutch:1,launch:true},[1]);sendFrame();mt.frame(80);
assert(!manualWorker.messages.at(-1).controls.selectReverse);
manualFrame.lanes[0].atStage=true;sendFrame();mt.frame(100);
assert(manualWorker.messages.at(-1).controls.twoStep);
assert.equal(manualWorker.messages.at(-1).controls.footBrake,0);
assert.equal(byClass(mt.host,'mmc-launch-button').children[0].textContent,'A');
manualFrame.lanes[0].atStage=false;sendFrame();mt.pad({throttle:.37,clutch:.64});mt.frame(125);
assert.equal(manualWorker.messages.at(-1).controls.throttle,.37);assert.equal(gas.style['--travel'],'0.37');assert.equal(clutch.style['--travel'],'0.64');
sendFrame();mt.pad({throttle:0,clutch:0});mt.frame(160);assert.equal(gas.dataset.held,'false');assert.equal(gas.style['--travel'],'0');
// Latch quick releases that fall entirely between two worker frames.
const manualR=byText(mt.host,'R','button');
sendFrame();pointer(manualR,'pointerdown',9);pointer(manualR,'pointerup',9);mt.frame(210);assert.equal(manualWorker.messages.at(-1).controls.assistReverse,true);
assert.equal(manualWorker.messages.at(-1).controls.selectReverse,true);
assert.equal(manualWorker.messages.at(-1).controls.clutchPedal,0);
manualFrame.lanes[0].gear=-1;sendFrame();assert.equal(manualR.attrs['aria-pressed'],'true');
pointer(manualN,'pointerdown',91);pointer(manualN,'pointerup',91);mt.frame(233);
assert.equal(manualWorker.messages.at(-1).controls.selectNeutral,true);
sendFrame();mt.key('KeyN');mt.key('KeyN','keyup');mt.frame(246);
assert.equal(manualWorker.messages.at(-1).controls.selectNeutral,true,'Manual N key tap survives between frames');
sendFrame();mt.key('KeyF');mt.key('KeyF','keyup');mt.frame(260);
assert.equal(manualWorker.messages.at(-1).controls.selectForward,true);
manualFrame.lanes[0].gear=1;sendFrame();mt.pad({bump:true});mt.frame(310);assert.equal(manualWorker.messages.at(-1).controls.assistReverse,false);
assert.equal(manualWorker.messages.at(-1).controls.selectReverse,true);
sendFrame();mt.frame(360);assert.equal(manualWorker.messages.at(-1).controls.selectReverse,false);
const hand=byText(mt.host,'Handbrake','button');
sendFrame();mt.pad({});pointer(hand,'pointerdown',10);pointer(gas,'pointerdown',11);mt.frame(410);
assert.equal(manualWorker.messages.at(-1).controls.handbrake,1);
assert.equal(manualWorker.messages.at(-1).controls.throttle,1);
sendFrame();pointer(hand,'pointerup',10);mt.frame(460);
assert.equal(manualWorker.messages.at(-1).controls.handbrake,0);
assert.equal(manualWorker.messages.at(-1).controls.throttle,1);
pointer(gas,'pointerup',11);sendFrame();mt.key('KeyH');mt.frame(510);
assert.equal(manualWorker.messages.at(-1).controls.handbrake,1);
mt.key('KeyH','keyup');sendFrame();mt.pad({handbrake:1});mt.frame(560);
assert.equal(manualWorker.messages.at(-1).controls.handbrake,1);
sendFrame();byText(mt.host,'CHUTE','button').click();mt.frame(610);
assert.equal(manualWorker.messages.at(-1).controls.manualDeploy,true);
assert.equal(manualWorker.messages.at(-1).controls.autoArmed,true);
sendFrame();mt.frame(660);assert(!manualWorker.messages.at(-1).controls.manualDeploy);
sendFrame();mt.pad({});mt.key('KeyQ');mt.key('KeyQ','keyup');mt.frame(710);
assert.equal(manualWorker.messages.at(-1).controls.downshift,true);
sendFrame();mt.frame(760);assert.equal(manualWorker.messages.at(-1).controls.downshift,false);
// Clutch and gear both released before the next worker frame.
const plus=byText(mt.host,'+ Gear','button');
for(const [i,source] of ['keys','pointer','pad'].entries()){
 if(source==='keys'){mt.key('Space');mt.key('KeyE');mt.key('KeyE','keyup');mt.key('Space','keyup')}
 if(source==='pointer'){pointer(clutch,'pointerdown',21);pointer(plus,'pointerdown',22);pointer(plus,'pointerup',22);pointer(clutch,'pointerup',21)}
 if(source==='pad'){mt.pad({clutch:.94,upshift:true});mt.frame(929);mt.pad({})}
 sendFrame();mt.frame(810+i*70);
 const command=manualWorker.messages.at(-1).controls;
 assert(command.upshift&&command.clutchPedal>=.8,source+' lost a shift');
 sendFrame();mt.frame(845+i*70);
 assert(!manualWorker.messages.at(-1).controls.upshift);
}
Object.assign(manualFrame.lanes[0],{shiftHint:true,grindCount:1});sendFrame();
assert.equal(clutch.dataset.missed,'true');
assert.equal(byClass(mt.host,'range-note').textContent,'Press clutch to shift');
manualFrame.lanes[0].shiftHint=false;sendFrame();assert.equal(clutch.dataset.missed,'false');
manualFrame.lanes[0].waitingLift=false;manualFrame.lanes[0].pendingRange='selectReverse';sendFrame();
assert.equal(byClass(mt.host,'range-note').textContent,'Shifting to R');
manualFrame.lanes[0].hardReverseWear=.0056;sendFrame();
assert.equal(byClass(mt.host,'range-note').textContent,'Hard reverse · 0.6% wear');
mt.pad({bump:true});mt.frame(1035);assert.equal(manualWorker.messages.at(-1).controls.selectForward,true);
const lamps=byClass(mt.host,'mmc-failures');
const lit=()=>lamps.children.filter(n=>!n.hidden).map(n=>n.dataset.part);
manualFrame.condition={gearbox:0};sendFrame();assert(lamps.hidden);
manualFrame.underway=true;manualFrame.condition={gearbox:.00001,tyres:.05};manualFrame.lanes[0].engineRunning=false;sendFrame();assert(lamps.hidden);
for(const [slot,id] of [['bearings','engine'],['gearbox','gearbox'],['coupler','coupler'],['diff','diff'],['tyres','tyres']]){
 manualFrame.condition={[slot]:0};sendFrame();assert.deepEqual(lit(),[id]);
}
manualFrame.condition={rods:0,pistons:0,gearbox:0,diff:0,tyres:0};sendFrame();
assert.deepEqual(lit(),['engine','gearbox','diff','tyres']);
manualUI.back();assert(lamps.hidden);manualUI.back();assert(!lamps.hidden);
manualFrame.lanes[0].finishOverlay=true;sendFrame();
mt.pad({clutch:.66},[1]);mt.frame(3000);
const shutdownControls=manualWorker.messages.at(-1).controls;
assert.equal(shutdownControls.footBrake,.66);assert.equal(shutdownControls.manualDeploy,true);
assert.equal(shutdownControls.clutchPedal,1);
manualFrame.lanes[0].finishOverlay=false;
manualFrame.phase='aborted';sendFrame();assert(lamps.hidden);manualFrame.phase='racing';
manualUI.close('track-map');
console.log('Red failure lamps only during an active pass, no duplicates, no stall or wear false positives.');
const values=instrumentValues({modelId:'01',rpm:3500,speedMps:-10,gear:-1,tractionLoss:true,engineRunning:true});
assert.equal(values.gear,'R');assert.equal(values.mph,22);assert.equal(values.max,7000);assert.equal(values.slip,true);assert.equal(values.stalled,false);
assert.equal(instrumentValues({modelId:'03',rpm:9000,gear:0,engineRunning:false}).gear,'N');
assert.equal(instrumentValues({modelId:'03',rpm:9000}).needle,instrumentValues({modelId:'03',rpm:8000}).needle);
const ctx=mt.doc.createElement('canvas').getContext('2d');drawRaceInstruments(ctx,{modelId:'01',rpm:3500,speedMps:10,gear:2,tractionLoss:true,engineRunning:false},208,220);
console.log('Club Sport controls: manual keyboard and analogue controller travel, automatic brake/pointer travel, accessible control labels, reverse/neutral/speed, independent gauge, traction telltale and stalled rendering passed.');
// Test-only licence sessions cannot create official or personal results.
const lr=fixture();globalThis.document=lr.doc;let passed=0,licenceExit=null,stored=0,dq=0;
lr.doc.defaultView.localStorage={getItem:()=>null,setItem:()=>stored++};
await openOfflineTrack(lr.host,{player,mode:'guest',venue:'strip',licenceTest:{onPassed(){passed++;}},onSafetyDQ(){dq++;},onExit:x=>licenceExit=x});
assert.ok(byText(lr.host,'Licence practical test','h2'));assert.equal(byClass(lr.host,'mmc-offline-track').dataset.licenceTest,'true');
click(byClass(lr.host,'offline-overlay'),'Start test');await flush();
const testWorker=workers.at(-1);
assert.equal(testWorker.messages[0].config.mode,'guest');assert.equal(testWorker.messages[0].config.opponentId,null);
const trainingRace=createOfflineRace({player,mode:'guest',licenceTraining:true}).view();assert.equal(testWorker.messages[0].config.licenceTraining,true);
const lane=trainingRace.lanes[0];
testWorker.onmessage({data:{type:'frame',frame:trainingRace}});lr.frame(20);
assert.equal(byClass(lr.host,'mmc-licence-coach').hidden,false);
assert.match(byClass(lr.host,'mmc-licence-coach').children[0].textContent,/Move to|Select/);
const fail={...trainingRace,phase:'aborted',reason:'Run abandoned',result:{...trainingRace.result,slips:[]}};
testWorker.onmessage({data:{type:'frame',frame:fail}});
assert.equal(passed,0);assert.ok(byText(lr.host,'Practice again','h2'));click(byClass(lr.host,'offline-overlay'),'Retry test');await flush();
const success={...trainingRace,mode:'guest',phase:'results',lanes:[{...lane,phase:'stopped',speedMps:0,distanceM:510}],result:{...trainingRace.result,finalSlipReady:true,cancelled:false,slips:[{laneId:trainingRace.myLane,finished:true,dq:false,crashed:false,fouls:[]}]}};
workers.at(-1).onmessage({data:{type:'frame',frame:success}});
assert.ok(byText(lr.host,'Practical test passed','h2'));assert.equal(passed,1);assert.equal(stored,0);assert.equal(dq,0);
click(byClass(lr.host,'offline-overlay'),'Return to VicRoads');assert.equal(licenceExit,'map');
console.log('Licence race UI: coach, real guest worker, failed/abandoned retry, clean result callback and no account/record writes passed.');

// Updating on a paid Cash Days result resumes the same bracket and event.
const before=fixture();globalThis.document=before.doc;
let paidEntries=0,settledRounds=[],walletCash=5000;
const updateWallet={makeId:()=> 'update-event-000001',enter:async()=>{paidEntries++;walletCash-=1250;return {profile:{cash:walletCash}}},result:async(id,round,won)=>{assert.equal(id,'update-event-000001');settledRounds.push([round,won]);if(round===2&&won)walletCash+=10000;return {payout:round===2&&won?10000:0}}};
const initial=await openOfflineTrack(before.host,{player,mode:'driver',venue:'cash-days',cashDaysWallet:updateWallet});
assert.equal(initial.isRaceActive(),false);click(byClass(before.host,'offline-overlay'),'Enter $1,250');await flush();
assert.equal(initial.isRaceActive(),true);assert.throws(()=>initial.getUpdateResume());
const wonFrame={phase:'results',myLane:'left',lanes:[],result:{slips:[],winnerLaneId:'left',cancelled:false}};
workers.at(-1).onmessage({data:{type:'frame',frame:wonFrame}});await flush();
assert.equal(initial.isRaceActive(),false);assert.equal(initial.isUpdateBusy(),false);
const snapshot=JSON.parse(JSON.stringify(initial.getUpdateResume()));assert.equal(snapshot.tournament.round,1);assert.equal(snapshot.paid,true);assert.equal(paidEntries,1);
initial.close('map');const after=fixture();globalThis.document=after.doc;
const restored=await openOfflineTrack(after.host,{player,mode:'driver',venue:'cash-days',cashDaysWallet:updateWallet,updateResume:snapshot});
assert.ok(byText(after.host,'Cash Days — entry paid','h2'));click(byClass(after.host,'offline-overlay'),'Continue Semi-final');await flush();
assert.equal(paidEntries,1);assert.equal(workers.at(-1).messages[0].config.opponentId,snapshot.tournament.entrants[1].id);
workers.at(-1).onmessage({data:{type:'frame',frame:wonFrame}});await flush();
click(byClass(after.host,'offline-overlay'),'Next: Final');await flush();workers.at(-1).onmessage({data:{type:'frame',frame:wonFrame}});await flush();
assert.equal(walletCash,13750);assert.deepEqual(settledRounds,[[0,true],[1,true],[2,true]]);assert.equal(restored.getUpdateResume().paid,undefined);
restored.close('map');

// A failed result receipt can refresh and retry the identical event without a new debit.
const failReceipt=fixture();globalThis.document=failReceipt.doc;let receiptCalls=0,receiptEntries=0;
const receiptWallet={makeId:()=> 'receipt-event-00001',enter:async()=>{receiptEntries++;return {profile:{cash:400}}},result:async(id,round,won)=>{assert.equal(id,'receipt-event-00001');assert.equal(round,0);assert.equal(won,true);if(++receiptCalls===1)throw Error('Connection lost');return {payout:0}}};
const failedUI=await openOfflineTrack(failReceipt.host,{player,mode:'driver',venue:'cash-days',cashDaysWallet:receiptWallet});
click(byClass(failReceipt.host,'offline-overlay'),'Enter $1,250');await flush();workers.at(-1).onmessage({data:{type:'frame',frame:wonFrame}});await flush();
assert.ok(byText(failReceipt.host,'Result not confirmed','h2'));assert.equal(failedUI.isUpdateBusy(),false);
const retrySnapshot=failedUI.getUpdateResume();assert.equal(retrySnapshot.pendingWin,true);failedUI.close('map');
const retried=fixture();globalThis.document=retried.doc;
const retryUI=await openOfflineTrack(retried.host,{player,mode:'driver',venue:'cash-days',cashDaysWallet:receiptWallet,updateResume:retrySnapshot});await flush();
assert.ok(byText(retried.host,'WIN','h2'));assert.equal(receiptCalls,2);assert.equal(receiptEntries,1);assert.equal(retryUI.getUpdateResume().tournament.round,1);
retryUI.close('map');
console.log('Mid-tournament update resume, exact bracket/event, no double fee, final payout, failed receipt replay and active race protection passed.');
const persisted=fixture();globalThis.document=persisted.doc;
let writes=0;
const ownUI=await openOfflineTrack(persisted.host,{player:manualPlayer,mode:'guest',saveCondition:async report=>{
 assert.equal(report.gearbox,.9944);writes++;
 if(writes===2)throw Error('Offline');
}});
click(byClass(persisted.host,'offline-overlay'),'Start');await flush();
const carWorker=workers.at(-1),wearFrame={...manualFrame,condition:{gearbox:.9944}};
carWorker.onmessage({data:{type:'frame',frame:wearFrame}});await flush();assert.equal(writes,1);
carWorker.onmessage({data:{type:'frame',frame:{...wearFrame,phase:'aborted'}}});await flush();
assert.ok(byText(persisted.host,'Wear save pending','h2'));assert(ownUI.isUpdateBusy());
click(byClass(persisted.host,'offline-overlay'),'Retry save');await flush();
assert.equal(writes,3);assert(!ownUI.isUpdateBusy());
assert.ok(byText(persisted.host,'Race again','button'));ownUI.close('track-map');
console.log('Owned solo wear saved at forced reverse and abort. A failed save held the rematch until retry.');

// Use a real qualified Midnight Outlaws draw before the mock Unlimited case.
{
 const u=fixture(),charged=[];globalThis.document=u.doc;
 const wallet={makeId:()=> 'outlaw-event-000001',balance:()=>5000,enter:async(...args)=>{charged.push(args);return {profile:{cash:250}}},result:async()=>({payout:0})};
 await openOfflineTrack(u.host,{player,mode:'driver',venue:'cash-days',cashDaysWallet:wallet});
 click(u.host,'Midnight Outlaws');
 assert.equal(charged.length,0);
 click(u.host,'Enter $3,125');await flush();
 assert.equal(charged.length,1);assert.equal(charged[0][1],1);assert.equal(charged[0][2],3125);
 const config=workers.at(-1).messages[0].config;
 const {measured}=await import('./cash-qualifying-v1.16.25.mjs');
 const time=measured[JSON.stringify({...config.rival.build,conditions:{}})];
 assert(time>=8.5&&time<10);
 assert(createOfflineRace(config).view().lanes.some(l=>l.modelId===config.rival.build.modelId));
 console.log('Midnight Outlaws entry and qualified opponent passed.');
}
// Enable an otherwise unavailable class in this test process only.
{
 const {measured}=await import('./cash-qualifying-v1.16.25.mjs');
 const saved=Object.entries(measured).slice(0,7);
 try{
  // Draw the six-second class directly from the published street measurements.
  const six=fixture(),fees=[];globalThis.document=six.doc;
  await openOfflineTrack(six.host,{player,mode:'driver',venue:'cash-days',cashDaysWallet:{
   balance:()=>6250,makeId:()=> 'six-entry-00000001',enter:async(...args)=>{fees.push(args);return {profile:{cash:0}}},result:async()=>({payout:0})
  }});
  click(six.host,'Six-Second Syndicate');
  assert(byText(six.host,'8 drivers · Winner takes $50,000 · No cage required'));
  click(six.host,'Enter $6,250');await flush();
  assert.deepEqual(fees,[['six-entry-00000001',2,6250]]);
  for(const [key] of saved)measured[key]=5.98;
  const u=fixture(),charged=[];globalThis.document=u.doc;
  const wallet={makeId:()=> 'match-event-000001',balance:()=>12500,enter:async(...args)=>{charged.push(args);return {profile:{cash:0}}},result:async()=>({payout:0})};
  await openOfflineTrack(u.host,{player,mode:'driver',venue:'cash-days',cashDaysWallet:wallet});
  click(u.host,'Street Kings');
  assert.equal(byClass(u.host,'cd-stake'),undefined);
  assert(byText(u.host,'8 drivers · Winner takes $100,000 · No cage required'));
  assert.equal(charged.length,0);
  click(u.host,'Enter $12,500');await flush();
  assert.deepEqual(charged,[['match-event-000001',3,12500]]);
  console.log('Street Kings fixed buy-in preview and payment passed.');
 }finally{Object.assign(measured,Object.fromEntries(saved))}
}

{
 const u=fixture();globalThis.document=u.doc;
 const wallet={balance:()=>372,makeId:()=> 'poor-event-000001',result:async()=>{},enter:async()=>assert.fail('insufficient funds')};
 await openOfflineTrack(u.host,{player,mode:'driver',venue:'cash-days',cashDaysWallet:wallet});
 assert(byText(u.host,'8 drivers · Winner takes $10,000 · No cage required'));
 assert(byText(u.host,'Enter $1,250','button').disabled);
 assert(byText(u.host,'$878 more needed to enter.'));
}
