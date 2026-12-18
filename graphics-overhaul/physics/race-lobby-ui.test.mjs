import assert from 'node:assert/strict';
import {mountRaceLobby,mountMultiplayerTimeSlipActions} from './race-staging-ui.mjs';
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
const root=new Element('root');const frames=[],choices=[],calls=[],messages=[],joins=[],offers=[],answers=[];
const lobby=mountRaceLobby(root,{onJoin:async data=>joins.push(data),onLeave(){},onInspectDriver:async({driverName})=>{assert.equal(driverName,'Bob');return [{plate:'AAA-222',modelName:'Bob car',safetyLocked:false},{plate:'AAA-223',modelName:'Locked',safetyLocked:true}];},onChallenge:async data=>offers.push(data),onAnswerChallenge:async data=>answers.push(data),onLaneChoice:async choice=>choices.push(choice),onSendChat:async message=>messages.push(message),raceCallAudio:{unlock(){},observe:view=>calls.push(view.chooseLane)},mountSpectator:()=>({update:frame=>frames.push(frame),destroy(){}})});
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
const wager=find(root,'mmc-lobby-wager');
const joinButton=root.querySelectorAll('button').find(b=>b.textContent==='Join queue');
wager.value='-10';wager.listeners.input();assert.equal(joinButton.disabled,true);
await joinButton.onclick();assert.equal(joins.length,0);
wager.value='25';wager.listeners.input();assert.equal(joinButton.disabled,false);
await joinButton.onclick();assert.deepEqual(joins,[{stakeCash:25}]);
lobby.update({...view,challengeOnly:true,allowedFormats:['heads-up'],position:null,waiting:[],matchId:null});
assert.equal(joinButton.hidden,true);
const driver=find(root,'mmc-driver-list').querySelectorAll('button').find(b=>b.textContent==='Bob');
driver.onclick();
const challengePanel=find(root,'mmc-challenge-panel');
assert.equal(challengePanel.hidden,false);
await challengePanel.querySelectorAll('button').find(b=>b.textContent==='Challenge').onclick();
const opponent=find(root,'mmc-challenge-car');assert.equal(opponent.value,'AAA-222');assert.equal(opponent.children[1].disabled,true);
const challengeBet=challengePanel.querySelectorAll('input').find(b=>b.className==='mmc-lobby-wager');
challengeBet.value='100';challengeBet.listeners.input();
await challengePanel.querySelectorAll('button').find(b=>b.textContent==='Send challenge').onclick();
assert.deepEqual(offers,[{targetDriverName:'Bob',opponentPlate:'AAA-222',format:'heads-up',stakeCash:100}]);
lobby.update({...view,challengeOnly:true,position:null,waiting:[],matchId:null,challenges:[{challengeId:'c-1',incoming:true,status:'offered',stakeCash:100,cars:[{driverName:'Bob',modelName:'Bob car',plate:'AAA-222'},{driverName:'Alice',modelName:'Own car',plate:'AAA-333'}]}]});
await find(root,'mmc-pending-challenges').querySelectorAll('button').find(b=>b.textContent==='Accept').onclick();
assert.deepEqual(answers,[{challengeId:'c-1',accept:true}]);
lobby.destroy();
assert.equal(root.children.length,0);
delete globalThis.document;
console.log('Lobby UI contract: spectator frame, roster, queue, plain-text chat, call interruption and one lane request verified.');

const slipRoot=new Element('root'),rematches=[],returns=[];
globalThis.document={createElement:tag=>new Element(tag),createTextNode:value=>({textContent:value,children:[]})};
const slipActions=mountMultiplayerTimeSlipActions(slipRoot,{onRematch:async data=>rematches.push(data),onReturnToLobby:()=>returns.push(true)});
const rematchButton=slipRoot.querySelectorAll('button').find(b=>b.textContent==='Rematch');
const lobbyButton=slipRoot.querySelectorAll('button').find(b=>b.textContent==='Return to lobby');
assert.equal(rematchButton.hidden,true);
slipActions.update({completedChallengeId:'c1',canRematch:true});
assert.equal(rematchButton.disabled,false);
await rematchButton.onclick();await rematchButton.onclick();
assert.deepEqual(rematches,[{completedChallengeId:'c1'}]);
assert.match(text(slipRoot),/back of the queue/);
assert.equal(rematchButton.disabled,true);
slipActions.update({completedChallengeId:'c2',canRematch:false,unavailableReason:'Safety DQ car requires repair and recheck'});
assert.equal(rematchButton.disabled,true);
assert.match(text(slipRoot),/repair and recheck/);
lobbyButton.onclick();assert.equal(returns.length,1);
slipActions.destroy();delete globalThis.document;
console.log('Settled time-slip rematch action, no duplicate offer, lockout reason and return to lobby verified.');

globalThis.document={createElement:tag=>new Element(tag),createTextNode:value=>({textContent:value,children:[]})};
const resultRoot=new Element('root'),resultFrames=[],resultRematches=[],winnerCars=[],uploads=[];
const resultLobby=mountRaceLobby(resultRoot,{onRematch:async data=>resultRematches.push(data),onUploadAvatar:async f=>uploads.push(f),avatarUrlForKey:key=>'/verified-avatar/'+key,renderWinnerCar:(parent,car)=>winnerCars.push(car),mountSpectator:()=>({update:frame=>resultFrames.push(frame)})});
const avatarView={...view,roster:[{driverName:'Alice',own:true,status:'Watching',avatarKey:'avatar_abc123456789'},{driverName:'Bob',own:false,status:'Racing'}],position:null,waiting:[]};
const frame={matchId:'race-0',clockS:5};
const result={resultId:'finished-1',winnerLaneId:'left',wagerWinnerLaneId:'left',lanes:[{laneId:'left',driverName:'Alice',modelName:'Car A',plate:'AAA-111',own:true,rtS:.2,etS:12,trapMph:110,finished:true,fouls:[]},{laneId:'right',driverName:'Bob',modelName:'Car B',plate:'BBB-222',own:false,rtS:.1,etS:13,trapMph:100,finished:true,fouls:[]}],personal:{netCashChange:200,scChange:1,trackPrizeCash:200},rematch:{completedChallengeId:'finished-1',canRematch:true}};
resultLobby.update(avatarView,frame,result);
const pane=find(resultRoot,'mmc-race-results'),viewport=find(resultRoot,'mmc-race-viewport');
assert.equal(pane.parent,viewport);assert.equal(find(resultRoot,'mmc-spectator-view').parent,viewport);
assert.equal(pane.hidden,false);assert.equal(find(resultRoot,'mmc-spectator-view').hidden,true);assert.equal(resultFrames.at(-1),null);
assert.match(text(pane),/Alice wins/);assert.match(text(pane),/12\.000/);assert.deepEqual(winnerCars,[{modelName:'Car A',plate:'AAA-111'}]);
assert.equal(find(resultRoot,'mmc-lobby-chat').hidden,false);assert.equal(find(resultRoot,'mmc-lobby-roster').hidden,false);assert.equal(find(resultRoot,'mmc-lobby-queue').hidden,false);
assert.equal(find(resultRoot,'mmc-driver-list').querySelectorAll('img')[0].src,'/verified-avatar/avatar_abc123456789');
const upload=find(resultRoot,'mmc-avatar-input');upload.files=[{type:'image/png',size:1234}];await upload.listeners.change();assert.equal(uploads.length,1);
upload.files=[{type:'image/svg+xml',size:123}];await upload.listeners.change();assert.equal(uploads.length,1);
const changed={...avatarView,chat:[{id:'new',driverName:'Bob',text:'Nice pass'}],waiting:[{position:1,driverName:'Clara',format:'heads-up'}]};
resultLobby.update(changed,{...frame,clockS:8},result);
assert.match(text(find(resultRoot,'mmc-chat-log')),/Nice pass/);assert.match(text(find(resultRoot,'mmc-queue-list')),/Clara/);
assert.equal(pane.hidden,false);
await pane.querySelectorAll('button').find(b=>b.textContent==='Rematch').onclick();
assert.deepEqual(resultRematches,[{completedChallengeId:'finished-1'}]);
pane.querySelectorAll('button').find(b=>b.textContent==='Return to lobby').onclick();
assert.equal(pane.hidden,true);assert.equal(find(resultRoot,'mmc-spectator-view').hidden,false);assert.equal(resultFrames.at(-1).clockS,8);
resultLobby.update(changed,frame,result);assert.equal(pane.hidden,true,'same result must not reopen');
const next={...result,resultId:'finished-2',rematch:{completedChallengeId:'finished-2',canRematch:true}};
resultLobby.update(changed,frame,next);assert.equal(pane.hidden,false);
resultLobby.update(called,frame,next);assert.equal(pane.hidden,true,'own next race call interrupts result');
resultLobby.update(changed,frame,{...result,resultId:'spectator-result',lanes:result.lanes.map(l=>({...l,own:false}))});assert.equal(pane.hidden,true);
assert.equal(find(resultRoot,'mmc-chat-author').className,'mmc-chat-author');
resultLobby.destroy();delete globalThis.document;
console.log('Results occupy only the live viewport, other panels update, rematch and dismiss restore feed, spectators skip results, avatars and upload preflight verified.');
