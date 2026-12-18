import assert from 'node:assert/strict';
import {mountRaceLobby} from './race-staging-ui.mjs';
// Lightweight DOM contract fixture; NOT a browser layout test.
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.listeners={};this.value='';this.hidden=false;this.className='';this.classList={add:c=>{this.className+=' '+c}};this.scrollHeight=0;this.scrollTop=0;this.clientHeight=0;}
 append(...elements){this.children.push(...elements);for(const el of elements)el.parent=this;}
 replaceChildren(...elements){this.children=[];this.append(...elements);}
 setAttribute(key,value){this[key]=value;}
 addEventListener(type,fn){this.listeners[type]=fn;}
 querySelectorAll(tag){return this.children.flatMap(el=>[...(el.tagName===tag?[el]:[]),...(el.querySelectorAll?.(tag)??[])]);}
 remove(){this.parent.children=this.parent.children.filter(el=>el!==this);}
}
const find=(root,cls)=>root.className?.split(' ').includes(cls)?root:root.children?.map(el=>find(el,cls)).find(Boolean);
const text=(root)=>String(root.textContent??'')+(root.children??[]).map(text).join('');
globalThis.document={createElement:tag=>new Element(tag),createTextNode:value=>({textContent:value,children:[]})};
const root=new Element('root');const frames=[],choices=[],calls=[],messages=[];
const lobby=mountRaceLobby(root,{onJoin(){},onLeave(){},onLaneChoice:async choice=>choices.push(choice),onSendChat:async message=>messages.push(message),raceCallAudio:{unlock(){},observe:view=>calls.push(view.chooseLane)},mountSpectator:()=>({update:frame=>frames.push(frame),destroy(){}})});
const view={waiting:[{position:1,entryId:'a',driverName:'Alice',format:'heads-up'}],position:1,activeDrivers:['Bob','Charlie'],activeStatus:'racing',spectatingMatchId:'race-0',matchId:null,chooseLane:false,waitingForOpponentChoice:false,assignedLane:null,roster:[{driverName:'Alice',own:true,status:'Queued'},{driverName:'Bob',own:false,status:'Racing'}],chat:[],canChat:true};
assert.throws(()=>lobby.update({waiting:[]}),/Multiplayer room view required/);
lobby.update(view,{matchId:'race-0',clockS:2});
assert.equal(find(root,'mmc-spectator-view').hidden,false);
assert.equal(frames.at(-1).clockS,2);
assert.equal(find(root,'mmc-driver-list').children.length,2);
assert.equal(find(root,'mmc-queue-list').children.length,1);
assert.match(text(find(root,'mmc-lobby-position')),/Queue position: 1/);
const input=find(root,'mmc-chat-input'),form=find(root,'mmc-chat-form');
input.value='<img src=x>';input.listeners.input();
await form.listeners.submit({preventDefault(){}});
assert.equal(messages[0],'<img src=x>');assert.equal(input.value,'');
lobby.update({...view,chat:[{id:0,driverName:'Alice',text:messages[0]}]});
assert.match(text(find(root,'mmc-chat-log')),/<img src=x>/);
assert.equal(find(root,'mmc-chat-log').querySelectorAll('img').length,0);
const called={...view,spectatingMatchId:null,matchId:'race-1',chooseLane:true,position:null,laneChoiceSeconds:15};
lobby.update(called,{matchId:'race-0'});
assert.equal(frames.at(-1),null);
assert.equal(find(root,'mmc-spectator-view').hidden,true);
assert.equal(calls.at(-1),true);
const choice=find(root,'mmc-lane-choice');
assert.equal(choice.hidden,false);assert.match(text(choice),/15s/);
const left=choice.querySelectorAll('button')[0];
await left.onclick();
lobby.update(called);
assert.equal(left.disabled,true,'do not unlock while same lane request is pending');
await left.onclick();
assert.deepEqual(choices,[{matchId:'race-1',choice:'left'}]);
lobby.update({...view,position:null,waiting:[],matchId:null,callCancelled:{missedCall:true}});
assert.match(text(find(root,'mmc-lobby-position')),/SC penalty/);
lobby.update({...view,position:null,waiting:[],matchId:null,callCancelled:{missedCall:false}});
assert.match(text(find(root,'mmc-lobby-position')),/Opponent missed race call/);
lobby.destroy();
assert.equal(root.children.length,0);
delete globalThis.document;
console.log('Lobby UI contract: spectator frame, roster, queue, plain-text chat, call interruption and one lane request verified.');
