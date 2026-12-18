import assert from 'node:assert/strict';
import {initialPublicTrackLobby,initialRaceLobbyRoom,enterRaceLobby,leaveRaceLobby,postRaceLobbyChat,raceLobbyRoomView,trackVisitMode,raceEntryDestination,LOBBY_CHAT_HISTORY} from './race-lobby-room.mjs';
import {initialRaceQueue,joinRaceQueue,callNextRace,chooseQueuedLane,expireQueuedLaneChoice,resolveQueuedLanes} from './race-queue.mjs';
import {quotedMissedCallStreetCred} from './street-cred.mjs';
const check=(signature,plate='TST-001')=>({mode:'driver',signature,plate,declared:{etHundredths:1400,trapMph:100}});
const guest={mode:'guest',signature:'Guest',plate:'TST-001',declared:null};
assert.equal(trackVisitMode(null),'unchecked');
assert.equal(trackVisitMode(guest),'singleplayer');
assert.equal(trackVisitMode(check('Alice')),'multiplayer');
assert.equal(trackVisitMode({...check('Alice'),declared:null,inspection:'automatic'}),'multiplayer');
assert.throws(()=>trackVisitMode({...check('Alice'),declared:null}),/check-in/);
assert.equal(raceEntryDestination({checkIn:null,format:'heads-up'}),'scrutineering');
assert.equal(raceEntryDestination({checkIn:guest,format:'solo'}),'solo-staging');
assert.equal(raceEntryDestination({checkIn:check('Alice'),format:'heads-up'}),'multiplayer-lobby');
assert.equal(raceEntryDestination({checkIn:check('Alice'),format:'bracket'}),'multiplayer-lobby');
assert.throws(()=>raceEntryDestination({checkIn:guest,format:'heads-up'}),/solo passes only/);
assert.throws(()=>raceEntryDestination({checkIn:check('Alice'),format:'solo'}),/recheck as guest/);
assert.throws(()=>trackVisitMode({mode:'driver',signature:'Alice'}),/check-in/);
let room=initialRaceLobbyRoom('quarter-heads-up');
const enter=(room,accountId,driverName,plate)=>enterRaceLobby(room,{accountId,driverName,checkIn:{...check(driverName,plate),rulesVersion:'1'},verifiedRulesAcceptance:{version:'1',acceptedAt:100}});
room=enter(room,'private-a','Alice');
room=enter(room,'private-b','Bob','TST-002');
room=enter(room,'private-c','Charlie','TST-003');
assert.equal(enter(room,'private-a','Alice'),room);
assert.throws(()=>enter(room,'private-a','Renamed'),/cannot change/);
assert.throws(()=>enter(room,'private-d','ALICE'),/already present/);
assert.throws(()=>enterRaceLobby(room,{accountId:'guest',driverName:'Guest',checkIn:guest}),/Signed driver/);
assert.throws(()=>enterRaceLobby(room,{accountId:'private-a',driverName:'Bob',checkIn:check('Alice')}),/Signed driver/);
const track={lanes:[{id:'left',centerM:-2},{id:'right',centerM:2}]};
let queue=initialRaceQueue(track);
const join=(id,name,plate,format='heads-up',mode='driver')=>({accountId:'private-'+id,entryId:'entry-'+id,driverName:name,plate,mode,format});
queue=joinRaceQueue(queue,join('a','Alice','TST-001'));
assert.equal(raceLobbyRoomView(room,queue,'private-c').roster.find(e=>e.driverName==='Alice').status,'Queued');
assert.equal(raceLobbyRoomView(room,queue,'private-a').position,1);
queue=joinRaceQueue(queue,join('b','Bob','TST-002'));
queue=callNextRace(queue);
assert.equal(raceLobbyRoomView(room,queue,'private-a').chooseLane,true);
assert.equal(raceLobbyRoomView(room,queue,'private-c').roster.find(e=>e.driverName==='Alice').status,'Called');
assert.equal(raceLobbyRoomView(room,queue,'private-c').roster.find(e=>e.driverName==='Charlie').status,'Watching');
assert.throws(()=>raceLobbyRoomView(room,queue,'outsider'),/membership/);
const send=(r,accountId,text,nowMs)=>postRaceLobbyChat(r,{accountId,text,nowMs,rating:10});
room=send(room,'private-a','  <img src=x onerror=alert(1)>  ',1000);
assert.equal(raceLobbyRoomView(room,queue,'private-b').chat[0].text,'<img src=x onerror=alert(1)>');
assert.equal(raceLobbyRoomView(room,queue,'private-b').chat[0].driverName,'Alice');
assert.throws(()=>send(room,'private-a','spam',1500),/wait/);
room=send(room,'private-b','Hello racers',1500);
assert.throws(()=>send(room,'outsider','hello',2000),/Join the lobby/);
assert.throws(()=>send(room,'private-a',' ',2000),/Enter a message/);
assert.throws(()=>send(room,'private-a','a'.repeat(241),2000),/too long/);
room=leaveRaceLobby(room,'private-b');
assert.throws(()=>send(room,'private-b','hi',2000),/Join the lobby/);
room=enter(room,'private-b','Bob','TST-002');
assert.throws(()=>send(room,'private-b','spam',2000),/wait/);
for(let i=0;i<LOBBY_CHAT_HISTORY+5;i++)room=send(room,'private-a','Message '+i,3000+i*1000);
const view=raceLobbyRoomView(room,queue,'private-c');
assert.equal(view.chat.length,LOBBY_CHAT_HISTORY);
assert.equal(view.chat.at(-1).text,'Message 104');
assert.ok(!JSON.stringify(view).includes('private-a'));
const solo=joinRaceQueue(initialRaceQueue(track),join('a','Alice','TST-001','solo','guest'));
assert.throws(()=>raceLobbyRoomView(room,solo,'private-a'),/separate staging/);
console.log('Multiplayer check-in gate, guest bypass, roster, queue, chat identity, message cap, flood control and room isolation verified.');

// Venue eligibility is independent of head-up/bracket race format.
for(const format of ['heads-up','bracket']){
 assert.equal(raceEntryDestination({checkIn:null,format,requiresScrutineering:false}),'multiplayer-lobby');
 assert.equal(raceEntryDestination({checkIn:null,format,requiresScrutineering:true}),'scrutineering');
}
assert.equal(raceEntryDestination({checkIn:null,format:'solo',requiresScrutineering:false}),'solo-staging');
const streetRoom=enterRaceLobby(initialRaceLobbyRoom('street',{requiresScrutineering:false}),{accountId:'private-a',driverName:'Alice'});
const streetQueue=joinRaceQueue(initialRaceQueue({...track,requiresScrutineering:false}),join('a','Alice','TST-001','bracket'));
assert.equal(raceLobbyRoomView(streetRoom,streetQueue,'private-a').position,1);
assert.throws(()=>raceLobbyRoomView(streetRoom,queue,'private-a'),/venue policy mismatch/);

// Current public heads-up room has an explicit 20-driver cap.
const publicLobby=initialPublicTrackLobby({...track,requiresScrutineering:true});
assert.equal(publicLobby.room.roomId,'quarter-heads-up');
assert.deepEqual(publicLobby.room.allowedFormats,['heads-up']);
assert.throws(()=>joinRaceQueue(publicLobby.queue,join('a','Alice','TST-001','bracket')),/accepted challenge/);
assert.throws(()=>joinRaceQueue(publicLobby.queue,join('a','Alice','TST-001','solo','guest')),/accepted challenge/);
assert.equal(publicLobby.queue.challengeOnly,true);
assert.throws(()=>initialPublicTrackLobby({...track,requiresScrutineering:false}),/tech policy/);
assert.throws(()=>enterRaceLobby(publicLobby.room,{accountId:'reject',driverName:'Reject',checkIn:{...check('Reject'),rulesVersion:'1'}}),/Accept the current multiplayer rules/);
assert.throws(()=>enterRaceLobby(publicLobby.room,{accountId:'reject',driverName:'Reject',checkIn:{...check('Reject'),rulesVersion:'1'},verifiedRulesAcceptance:{version:'2',acceptedAt:100}}),/Accept the current multiplayer rules/);
for(let i=0;i<20;i++)publicLobby.room=enter(publicLobby.room,'pub-'+i,'Driver'+i,'AAA-'+String(i+100));
assert.equal(raceLobbyRoomView(publicLobby.room,publicLobby.queue,'pub-0').roster.length,20);
assert.throws(()=>enter(publicLobby.room,'pub-20','Driver20','AAA-120'),/full/);

const publicEntry=i=>({accountId:'pub-'+i,entryId:'pub-e'+i,driverName:'Driver'+i,plate:'AAA-'+String(i+100),mode:'driver',format:'heads-up'});
// The generic queue still supports prior FIFO regression fixtures; the actual
// public queue is challenge-only and tested using accepted pairs separately.
publicLobby.queue=initialRaceQueue({...track,requiresScrutineering:true},{allowedFormats:['heads-up'],laneChoiceWindowMs:15000});
for(let i=0;i<20;i++)publicLobby.queue=joinRaceQueue(publicLobby.queue,publicEntry(i));
assert.throws(()=>callNextRace(publicLobby.queue),/coordinator time/);
let called=callNextRace(publicLobby.queue,{nowMs:1000});
const calledId=called.active.matchId;
assert.equal(raceLobbyRoomView(publicLobby.room,called,'pub-0',{nowMs:1000}).laneChoiceSeconds,15);
assert.equal(raceLobbyRoomView(publicLobby.room,called,'pub-0',{nowMs:15999}).laneChoiceSeconds,1);
assert.equal(raceLobbyRoomView(publicLobby.room,called,'pub-2',{nowMs:1000}).laneChoiceSeconds,null);
assert.throws(()=>chooseQueuedLane(called,{matchId:calledId,accountId:'pub-0',choice:'left',nowMs:16000}),/deadline/);
called=chooseQueuedLane(called,{matchId:calledId,accountId:'pub-0',choice:'left',nowMs:15999});
assert.equal(expireQueuedLaneChoice(called,{nowMs:15999}).queue,called);
const cancelled=expireQueuedLaneChoice(called,{nowMs:16000});
assert.deepEqual(cancelled.cancellations.map(d=>[d.accountId,d.missedCall]),[['pub-0',false],['pub-1',true]]);
assert.deepEqual(quotedMissedCallStreetCred({drivers:cancelled.cancellations.map(d=>({...d,rating:d.accountId==='pub-0'?10:100}))}).map(d=>d.change),[0,-2]);
assert.equal(cancelled.queue.active,null);
assert.equal(cancelled.queue.waiting.length,18);
assert.equal(raceLobbyRoomView(publicLobby.room,cancelled.queue,'pub-0').position,null);
assert.equal(raceLobbyRoomView(publicLobby.room,cancelled.queue,'pub-0').callCancelled.missedCall,false);
assert.equal(raceLobbyRoomView(publicLobby.room,cancelled.queue,'pub-1').callCancelled.missedCall,true);
assert.equal(raceLobbyRoomView(publicLobby.room,cancelled.queue,'pub-2').callCancelled,null);
assert.equal(expireQueuedLaneChoice(cancelled.queue,{nowMs:16001}).cancellations.length,0);
let rejoined=joinRaceQueue(cancelled.queue,{...publicEntry(0),entryId:'requeue-a'});
assert.equal(raceLobbyRoomView(publicLobby.room,rejoined,'pub-0').position,19);
assert.equal(raceLobbyRoomView(publicLobby.room,rejoined,'pub-0').callCancelled,null);
const nextCall=callNextRace(rejoined,{nowMs:16001});
assert.deepEqual(nextCall.active.entries.map(e=>e.accountId),['pub-2','pub-3']);
const noShow=expireQueuedLaneChoice(nextCall,{nowMs:31001});
assert.equal(noShow.cancellations.filter(d=>d.missedCall).length,2);
let bothReady=chooseQueuedLane(called,{matchId:calledId,accountId:'pub-1',choice:'right',nowMs:15999});
assert.equal(expireQueuedLaneChoice(bothReady,{nowMs:16000}).queue,bothReady);
bothReady=resolveQueuedLanes(bothReady,{matchId:calledId});
assert.equal(bothReady.active.status,'spawning');
console.log('Public room: 20 entrants FIFO; 15-second call, both requeue, missed-driver-only SC candidate, no duplicate cancellation.');

// Wagers are optional, exact equal stakes, still one public FIFO-ready room.
let wagerQueue=initialRaceQueue({...track,requiresScrutineering:true},{allowedFormats:['heads-up'],laneChoiceWindowMs:15000});
for(const [i,stakeCash] of [25,0,50,25,0,50].entries())wagerQueue=joinRaceQueue(wagerQueue,{...publicEntry(i),stakeCash});
assert.equal(raceLobbyRoomView(publicLobby.room,wagerQueue,'pub-0').ownStakeCash,25);
assert.deepEqual(wagerQueue.waiting.map(e=>e.stakeCash),[25,0,50,25,0,50]);
assert.throws(()=>joinRaceQueue(wagerQueue,{...publicEntry(8),stakeCash:-1}),/Invalid race cash wager/);
assert.throws(()=>joinRaceQueue(wagerQueue,{...publicEntry(8),stakeCash:1.5}),/Invalid race cash wager/);
assert.throws(()=>joinRaceQueue(initialRaceQueue(track),{...publicEntry(8),mode:'guest',format:'solo',stakeCash:10}),/Invalid race cash wager/);
let calledWagers=callNextRace(wagerQueue,{nowMs:50000});
assert.deepEqual(calledWagers.active.entries.map(e=>e.accountId),['pub-0','pub-3']);
assert.equal(raceLobbyRoomView(publicLobby.room,calledWagers,'pub-0',{nowMs:50000}).ownStakeCash,25);
const expiredWagers=expireQueuedLaneChoice(calledWagers,{nowMs:65000});
assert.deepEqual(expiredWagers.cancellations.map(e=>e.stakeCash),[25,25]);
calledWagers=callNextRace(expiredWagers.queue,{nowMs:65000});
assert.deepEqual(calledWagers.active.entries.map(e=>e.accountId),['pub-1','pub-4']);
assert.deepEqual(calledWagers.active.entries.map(e=>e.stakeCash),[0,0]);
console.log('Exact equal cash-wager pairing, $0 entries, invalid stake rejection, oldest ready pair and cancelled-bet refund metadata verified.');

// Verified custom avatar assets are public opaque keys, never account details.
{
 const {initialRaceLobbyRoom,enterRaceLobby,updateLobbyDriverAvatar,raceLobbyRoomView}=await import('./race-lobby-room.mjs');
 const {initialRaceQueue}=await import('./race-queue.mjs');
 const r=initialRaceLobbyRoom('avatar-room',{requiresScrutineering:false});
 const a=enterRaceLobby(r,{accountId:'secret-private-id',driverName:'Avatar Driver',avatarKey:'avatar_key123456789'});
 const q=initialRaceQueue({requiresScrutineering:false,lanes:[{id:'left'},{id:'right'}]});
 assert.equal(raceLobbyRoomView(a,q,'secret-private-id').roster[0].avatarKey,'avatar_key123456789');
 const updated=updateLobbyDriverAvatar(a,'secret-private-id','new_avatar123456789');
 const projected=raceLobbyRoomView(updated,q,'secret-private-id',{driverRatings:{'secret-private-id':42}});
 assert.equal(projected.roster[0].streetCred,42);
 assert.equal(projected.roster[0].avatarKey,'new_avatar123456789');
 assert.ok(!JSON.stringify(projected).includes('secret-private-id'));
 assert.throws(()=>updateLobbyDriverAvatar(a,'secret-private-id','https://example.com/track'),/Verified avatar/);
 assert.throws(()=>updateLobbyDriverAvatar(a,'outsider','avatar_key123456789'),/membership/);
}
