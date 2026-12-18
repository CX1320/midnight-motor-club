import assert from 'node:assert/strict';
import {openOfflineTrack} from './offline-track-ui-v1.4.1.mjs';

// Exercise the actual click handlers with lightweight DOM, canvas and race
// worker substitutes. No browser or account data is needed for UI logic tests.
class Node {
 constructor(doc,tag){this.ownerDocument=doc;this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.events={};this.hidden=false;this.disabled=false;this.inert=false;this.textContent='';this.className='';}
 append(...children){for(const child of children){if(child.parent)child.remove();child.parent=this;this.children.push(child);}}
 replaceChildren(...children){for(const child of this.children)child.parent=null;this.children=[];this.append(...children);}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null;}}
 setAttribute(k,v){this.attrs[k]=String(v);}
 addEventListener(k,f){this.events[k]=f;}
 focus(){this.ownerDocument.activeElement=this;}
 click(){if(!this.disabled)this.events.click?.();}
 getContext(){return {drawImage(){},clearRect(){},fillText(){},putImageData(){},getImageData:(_,__,w,h)=>({data:new Uint8ClampedArray(w*h*4).fill(100)})};}
}
function fixture(){
 const timers=new Map(),listeners=new Map();let next=0;
 const win={requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout:f=>{timers.set(++next,f);return next;},clearTimeout:i=>timers.delete(i),addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
 const doc={defaultView:win,createElement:tag=>new Node(doc,tag),createTextNode:t=>Object.assign(new Node(doc,'text'),{textContent:t}),querySelector:()=>null,addEventListener(){},removeEventListener(){}};
 doc.head=new Node(doc,'head');const host=new Node(doc,'main');
 return {doc,host,timers,fireTimers(){for(const [id,f] of [...timers]){timers.delete(id);f();}},backKey(){listeners.get('keydown')?.({code:'Escape',repeat:false,preventDefault(){},stopImmediatePropagation(){}});}};
}
const all=(root,fn)=>[...root.children.flatMap(c=>all(c,fn)),...(fn(root)?[root]:[])];
const byClass=(root,cls)=>all(root,n=>n.className.split(' ').includes(cls))[0];
const byText=(root,txt,tag)=>all(root,n=>n.textContent===txt&&(!tag||tag===n.tagName))[0];
const click=(root,text)=>{const b=byText(root,text,'button');assert.ok(b,'Missing button '+text);b.click();};
const driver=(host,name)=>all(host,n=>n.className==='offline-driver').find(n=>n.children[0].textContent===name);
globalThis.Image=class{set src(url){this.width=url.endsWith('.png')?2172:1400;this.height=url.endsWith('.png')?724:933;queueMicrotask(()=>this.onload());}};
const workers=[];
globalThis.Worker=class{constructor(){this.messages=[];workers.push(this);}postMessage(m){this.messages.push(m);}terminate(){this.terminated=true;}};
const player={modelId:'01',transmission:'automatic',plate:'TST-001',driverName:'Test Driver',service:{},admission:{}};
const f=fixture();globalThis.document=f.doc;
let exited=null;
const ui=await openOfflineTrack(f.host,{player,mode:'driver',onExit:x=>exited=x});
const queuePanel=all(f.host,n=>n.className==='offline-panel')[0],overlay=byClass(f.host,'offline-overlay'),entry=byClass(queuePanel,'offline-queue-entry');
assert.ok(byText(queuePanel,'Race queue','h3'));
assert.ok(byText(queuePanel,'No races queued.'));assert.ok(entry.hidden);
assert.equal(byText(f.host,'Challenge','button'),undefined,'No permanent Challenge button');
driver(f.host,'Dylan').click();
assert.equal(overlay.hidden,false);assert.ok(byText(overlay,'Dylan','h2'));assert.ok(byText(overlay,'Challenge','button'));assert.ok(entry.hidden);
click(overlay,'Challenge');assert.ok(byText(overlay,'Challenge Dylan','h2'));assert.ok(entry.hidden);
click(overlay,'Cancel');assert.ok(byText(overlay,'Dylan','h2'));ui.back();assert.ok(overlay.hidden);assert.equal(exited,null);
driver(f.host,'Jess').click();f.backKey();assert.ok(overlay.hidden);assert.equal(exited,null);
driver(f.host,'Dylan').click();click(overlay,'Challenge');click(overlay,'Right lane');
assert.ok(overlay.hidden);assert.equal(entry.hidden,false);assert.ok(byText(entry,'Test Driver vs Dylan'));assert.ok(byText(entry,'Next up · Right lane'));
assert.ok(driver(f.host,'Mitch').disabled);assert.equal(f.timers.size,1);
click(entry,'Cancel');assert.ok(entry.hidden);assert.equal(f.timers.size,0);assert.equal(driver(f.host,'Mitch').disabled,false);
driver(f.host,'Jess').click();click(overlay,'Challenge');click(overlay,'Left lane');f.fireTimers();await Promise.resolve();await Promise.resolve();
assert.equal(workers.length,1);assert.equal(workers[0].messages[0].config.opponentId,'03');assert.equal(workers[0].messages[0].config.laneChoice,'left');assert.ok(byText(entry,'On track'));
workers[0].onmessage({data:{type:'frame',frame:{phase:'aborted',reason:'Run abandoned',myLane:'left',result:{slips:[],cancelled:false}}}});
assert.ok(entry.hidden);click(overlay,'Return to lobby');assert.ok(overlay.hidden);assert.equal(driver(f.host,'Mitch').disabled,false);assert.equal(byText(f.host,'Challenge','button'),undefined);
driver(f.host,'Mitch').click();click(overlay,'Challenge');click(overlay,'Coin flip');assert.equal(f.timers.size,1);ui.close('track-map');assert.equal(f.timers.size,0);assert.equal(exited,'track-map');
const guest=fixture();globalThis.document=guest.doc;
const practice=await openOfflineTrack(guest.host,{player,mode:'guest'});
assert.ok(byText(guest.host,'Solo practice','h2'));click(byClass(guest.host,'offline-overlay'),'Start');await Promise.resolve();await Promise.resolve();assert.equal(workers.at(-1).messages[0].config.opponentId,null);practice.close('track-map');
console.log('Offline lobby: driver popup, direct challenge, queue acceptance/cancellation/dispatch, lane selection, results, close and guest practice passed.');
