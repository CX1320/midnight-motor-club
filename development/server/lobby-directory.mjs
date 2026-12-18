// Local authoritative lobby director. Transport must call connect only after
// Firebase verification, and associate the opaque handle with that connection.
// Do not expose host-only methods or let clients choose UID, clock, room count,
// coin result, account balance, car data or settlement.
import {randomInt,randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {cleanDriverName} from '../../pwa/scrutineering-v1.3.28.mjs';
import {initialPublicTrackLobby,enterRaceLobby,leavePublicChallengeLobby,raceLobbyRoomView,PUBLIC_TRACK_ROOM_CAPACITY,PUBLIC_TRACK_ROOM_ID,trackVisitMode} from '../../graphics-overhaul/physics/race-lobby-room.mjs';
import {initialChallengeBoard,offerRaceChallenge,answerRaceChallenge,queueAcceptedRaceChallenge,expireRaceChallenges,challengeSetupLock,ownedChallengeCars,offerRaceRematch,completeSettledRaceChallenge,challengeRematchView} from '../../graphics-overhaul/physics/race-challenge.mjs';
import {callNextRace,chooseQueuedLane,expireQueuedLaneChoice,resolveQueuedLanes} from '../../graphics-overhaul/physics/race-queue.mjs';
import {createLobbySocial} from './lobby-social.mjs';
import {projectMultiplayerRaceResults} from '../../graphics-overhaul/physics/race-results.mjs';
import {acceptedTrackRules} from '../../pwa/track-rules-v1.3.29.mjs';
export const LOBBY_IDLE_MS=600000;
export const PING_WARNING_MS=200; // provisional warning threshold, never a race gate
const PING_INTERVAL_MS=5000,PING_EXPIRES_MS=10000;
const clone=structuredClone;
export function createLobbyDirectory({track,loadProfile,findDriverByName,loadOwnedCars,races,stageBeamHeightM,approachGapM,socialStorage=null,now=()=>performance.now(),wallNow=()=>Date.now()}){
 if([loadProfile,findDriverByName,loadOwnedCars].some(fn=>typeof fn!=='function')||!races)throw new RangeError('Trusted lobby repositories required');
 const venue=clone(track),rooms=new Map(),connections=new Map(),byUid=new Map(),activeRacers=new Map();
 let nextRoom=1,lastClock=0;
 function time(){const t=Math.floor(now());if(!Number.isSafeInteger(t)||t<lastClock)throw new RangeError('Invalid server clock');lastClock=t;return t;}
 function profile(uid){
  const p=loadProfile(uid);
  if(!p||p.accountId!==uid||cleanDriverName(p.driverName).name!==p.driverName)throw new RangeError('Verified permanent driver profile required');
  return clone(p);
 }
 function connection(handle){const c=connections.get(handle);if(!c)throw new RangeError('Authenticated connection required');return c;}
 function memberRoom(c){const r=rooms.get(c.roomId);if(!r||!r.room.members.some(m=>m.accountId===c.uid))throw new RangeError('Join a race lobby first');return r;}
 function addRoom(){
  const roomId=PUBLIC_TRACK_ROOM_ID+'-'+nextRoom, r={...initialPublicTrackLobby(venue,{roomId}),board:initialChallengeBoard(),ordinal:nextRoom++,raceId:null,fault:null};
  rooms.set(roomId,r);return r;
 }
 function join(c,destination,t){
  if(activeRacers.has(c.uid))throw new RangeError('Current race must finish before changing rooms');
  const p=profile(c.uid);
  if(p.visitValid!==true)throw new RangeError('Pass scrutineering first');
  const old=c.roomId?memberRoom(c):null;
  if(old&&(!destination||destination===old.room.roomId)){c.lastActivity=t;return old.room.roomId;}
  if(old&&challengeSetupLock(old.board,old.queue,c.uid))throw new RangeError('Leave the accepted challenge before moving rooms');
  let r=destination?rooms.get(destination):[...rooms.values()].filter(x=>!x.fault&&x.room.members.length<PUBLIC_TRACK_ROOM_CAPACITY).sort((a,b)=>b.room.members.length-a.room.members.length||a.ordinal-b.ordinal)[0];
  if(destination&&(!r||r.fault||r.room.members.length>=PUBLIC_TRACK_ROOM_CAPACITY))throw new RangeError('Invited lobby unavailable or full');
  // Validate admission before creating a room or removing current membership.
  if(!r){
   enterRaceLobby(initialPublicTrackLobby(venue).room,{...p});
   r=addRoom();
  }
  const entered=enterRaceLobby(r.room,p);
  if(old)depart(c,'moved-room',t);
  r.room=entered;c.roomId=r.room.roomId;c.lastActivity=t;c.notice=null;c.personalResult=null;
  return c.roomId;
 }
 function cars(r){
  return r.room.members.flatMap(m=>{
   const p=profile(m.accountId);
   return loadOwnedCars(m.accountId).map(car=>{
    if(car.accountId!==m.accountId)throw new RangeError('Owned car repository mismatch');
    return {...clone(car),driverVisitValid:p.visitValid===true&&trackVisitMode(p.checkIn)==='multiplayer'&&p.checkIn?.signature===m.driverName&&acceptedTrackRules(p.verifiedRulesAcceptance,r.room.requiredRulesVersion)&&p.checkIn?.rulesVersion===r.room.requiredRulesVersion};
   });
  });
 }
 function targetInRoom(r,driverName,uid){
  const n=cleanDriverName(driverName).name, m=r.room.members.find(x=>x.driverName.toLowerCase()===n.toLowerCase());
  if(!m||m.accountId===uid)throw new RangeError('Driver is not an opponent in this lobby');
  return m.accountId;
 }
 function prune(r){if(!r.room.members.length&&!r.queue.active&&!r.queue.waiting.length&&!r.fault)rooms.delete(r.room.roomId);}
 function depart(c,reason,t){
  if(!c.roomId)return;
  const r=memberRoom(c),out=leavePublicChallengeLobby(r,c.uid);
  // Commit wallet cancellation or actual verified disconnect first. No
  // accepted-race lock may be lost merely by modifying presence.
  if(out.disconnectRequired){
   if(!r.raceId)throw new RangeError('Race transport state missing');
   races.confirmedDisconnect(r.raceId,c.uid);
  }else for(const item of out.cancelled)if(item.refundCandidates.length)races.cancelBeforeStart(item.challengeId);
  r.board=out.board;r.queue=out.queue;r.room=out.room;c.roomId=null;c.notice=reason;c.lastActivity=t;c.personalResult=null;prune(r);
 }
 const social=createLobbySocial({profile,findByName:findDriverByName,online:uid=>byUid.has(uid),roomFor:uid=>byUid.get(uid)?.roomId??null,storage:socialStorage});
 function updateRoom(r,t){
  r.board=expireRaceChallenges(r.board,{nowMs:t});
  if(r.raceId){
   try{
    if(races.tick(r.raceId).settled){
     const result=races.finalReport(r.raceId);
     const active=r.queue.active,entries=active.entries;
     const done=completeSettledRaceChallenge(r.board,r.queue,{matchId:r.queue.active.matchId,result,settlementCommitted:true});
     const completed=done.board.challenges.find(x=>x.challengeId===entries[0].challengeId);
     const receipts=result.cancelled?[]:entries.map(e=>races.snapshot(r.raceId,e.accountId).personalSettlement);
     const personal=entries.map(e=>{
      const c=byUid.get(e.accountId);
      if(c?.roomId!==r.room.roomId)return null;
      return {c,value:result.cancelled?null:projectMultiplayerRaceResults({completedChallenge:completed,activeRace:active,finalSlip:result,cashSettlements:receipts.map(x=>x.cash),scSettlements:receipts.map(x=>x.sc),accountId:e.accountId})};
     }).filter(Boolean);
     for(const e of entries)activeRacers.delete(e.accountId);
     r.board=done.board;r.queue=done.queue;r.raceId=null;
     for(const p of personal){p.c.personalResult=p.value;if(result.cancelled)p.c.notice=result.cancellationReason??'staging-cancelled';}
     // Start the idle timer anew after the completed race for present racers.
     for(const e of entries){const c=byUid.get(e.accountId);if(c?.roomId===r.room.roomId)c.lastActivity=t;}
    }
   }catch(e){r.fault='race-recovery-required';return;}
  }
  if(r.fault)return;
  const expired=expireQueuedLaneChoice(r.queue,{nowMs:t});
  if(expired.cancellations.length){
   const challengeId=r.queue.active.entries[0].challengeId;
   races.cancelBeforeStart(challengeId,{missedAccountIds:expired.cancellations.filter(x=>x.missedCall).map(x=>x.accountId)});
   r.board={...r.board,challenges:r.board.challenges.map(x=>x.challengeId===challengeId?{...x,status:'cancelled',cancelReason:'missed-lane-call'}:x)};
   r.queue=expired.queue;
  }
  const before=r.queue.active;
  r.queue=callNextRace(r.queue,{nowMs:t});
  // Room-local sequence IDs repeat across rooms. Replace once at call with
  // an opaque globally unique ID so late lane packets cannot select a new race.
  if(!before&&r.queue.active)r.queue={...r.queue,active:{...r.queue.active,matchId:randomUUID()}};
  const a=r.queue.active;
  if(a?.status==='lane-choice'&&a.entries.every(e=>Object.hasOwn(a.choices,e.accountId)))r.queue=resolveQueuedLanes(r.queue,{matchId:a.matchId,coinBit:randomInt(0,2)});
  if(r.queue.active?.status==='spawning'){
   const entries=r.queue.active.entries;
   try{
    r.raceId=races.startRace({roomId:r.room.roomId,queue:r.queue,stageBeamHeightM,approachGapM});
   }catch(e){
    // No race began: return both stakes without penalizing either driver.
    // If the adapter cannot establish that escrow is still held, freeze
    // this room rather than losing locked money.
    try{
     races.cancelBeforeStart(entries[0].challengeId);
     r.board={...r.board,challenges:r.board.challenges.map(x=>x.challengeId===entries[0].challengeId?{...x,status:'cancelled',cancelReason:'spawn-unavailable'}:x)};
     r.queue={...r.queue,active:null};
    }catch{r.fault='race-recovery-required';}
    return;
   }
   r.queue={...r.queue,active:{...r.queue.active,status:'racing'}};
   for(const e of entries)activeRacers.set(e.accountId,r.raceId);
  }
 }
 function act(handle,fn){const c=connection(handle),t=time(),result=fn(c,t);c.lastActivity=t;return clone(result);}
 return Object.freeze({
  // Host-only membership callback for the existing official race server.
  isRoomMember(roomId,uid){return byUid.get(uid)?.roomId===roomId&&rooms.get(roomId)?.room.members.some(m=>m.accountId===uid)===true;},
  connectAuthenticated(uid){
   if(typeof uid!=='string'||!uid||byUid.has(uid))throw new RangeError('Account already has a connection');
   profile(uid);const t=time(),handle=randomUUID(),c={uid,roomId:null,lastActivity:t,notice:null,personalResult:null,chatNonce:randomUUID(),chatSequence:-1,ping:null,pingMs:null,lastPingAt:null};connections.set(handle,c);byUid.set(uid,c);return handle;
  },
  disconnectConfirmed(handle){const c=connection(handle),t=time();depart(c,'disconnected',t);connections.delete(handle);byUid.delete(c.uid);social.expire(t);},
  join(handle){return act(handle,(c,t)=>join(c,null,t));},
  leave(handle){return act(handle,(c,t)=>depart(c,'left-lobby',t));},
  // Actual UI activity only; anonymous background polling/heartbeat does not
  // keep the room occupied. This is convenience, not a security control.
  userActivity(handle){act(handle,()=>{});},
  friendRequest(handle,driverName){return act(handle,c=>social.friendRequest(c.uid,driverName));},
  answerFriend(handle,id,accept){return act(handle,c=>social.answerFriend(c.uid,id,accept));},
  removeFriend(handle,driverName){return act(handle,c=>social.removeFriend(c.uid,driverName));},
  invite(handle,driverName){return act(handle,(c,t)=>social.invite(c.uid,driverName,t));},
  answerInvite(handle,id,accept){return act(handle,(c,t)=>social.answerInvite(c.uid,id,accept,t,roomId=>join(c,roomId,t)));},
  // Server issues nonce and measures RTT using its own monotonic clock.
  issuePing(handle){
   const c=connection(handle),t=time();if(c.lastPingAt!==null&&t-c.lastPingAt<PING_INTERVAL_MS)throw new RangeError('Ping interval');
   const nonce=randomUUID();c.ping={nonce,at:t};c.lastPingAt=t;return nonce;
  },
  acknowledgePing(handle,nonce){
   const c=connection(handle),t=time();
   if(!c.ping||nonce!==c.ping.nonce||t-c.ping.at>PING_EXPIRES_MS)throw new RangeError('Invalid or expired ping');
   c.pingMs=t-c.ping.at;c.ping=null;return {pingMs:c.pingMs,warning:c.pingMs>=PING_WARNING_MS};
  },
  sendChat(handle,{sequence,text}){
   return act(handle,c=>{
    const r=memberRoom(c);
    if(!Number.isSafeInteger(sequence)||sequence<0||sequence<c.chatSequence)throw new RangeError('Stale chat attempt');
    const result=races.chatAttempt(r.room,{accountId:c.uid,attemptId:c.chatNonce+'-'+sequence,text,nowMs:Math.floor(wallNow())});
    c.chatSequence=sequence;r.room=result.room;return result.outcome;
   });
  },
  challengeCars(handle,driverName){const c=connection(handle),r=memberRoom(c);return ownedChallengeCars(r.room,cars(r),c.uid,targetInRoom(r,driverName,c.uid));},
  challenge(handle,{driverName,ownPlate,opponentPlate,stakeCash}){
   return act(handle,(c,t)=>{const r=memberRoom(c);if(r.fault)throw new RangeError('Lobby unavailable');
    const opponentId=targetInRoom(r,driverName,c.uid),challengeId=randomUUID();
    r.board=offerRaceChallenge(r.board,r.room,cars(r),{challengeId,challengerId:c.uid,opponentId,challengerPlate:ownPlate,opponentPlate,format:'heads-up',stakeCash,nowMs:t,queue:r.queue});
    return challengeId;
   });
  },
  answerChallenge(handle,challengeId,accept){
   return act(handle,(c,t)=>{const r=memberRoom(c);if(r.fault)throw new RangeError('Lobby unavailable');
    const verified=cars(r),next=answerRaceChallenge(r.board,{challengeId,accountId:c.uid,accept,nowMs:t,room:r.room,verifiedCars:verified,queue:r.queue});
    if(!accept){r.board=next;return;}
    const queued=queueAcceptedRaceChallenge(next,r.room,r.queue,verified,{challengeId});
    // Prepare both pure state transitions BEFORE holding funds; commit all
    // together synchronously in this local process. Durable transaction TODO.
    races.reserveAcceptedChallenge(next.challenges.find(x=>x.challengeId===challengeId));
    r.board=queued.board;r.queue=queued.queue;
   });
  },
  chooseLane(handle,matchId,choice){return act(handle,(c,t)=>{const r=memberRoom(c);if(r.fault)throw new RangeError('Lobby unavailable');r.queue=chooseQueuedLane(r.queue,{matchId,accountId:c.uid,choice,nowMs:t});});},
  rematch(handle,completedChallengeId){return act(handle,(c,t)=>{const r=memberRoom(c);if(r.fault)throw new RangeError('Lobby unavailable');const challengeId=randomUUID();r.board=offerRaceRematch(r.board,r.room,cars(r),{completedChallengeId,challengeId,accountId:c.uid,nowMs:t,queue:r.queue});c.personalResult=null;return challengeId;});},
  dismissResults(handle){return act(handle,c=>{c.personalResult=null;});},
  // Trusted account/service write integration gate.
  assertSetupUnlocked(uid){if(activeRacers.has(uid)||[...rooms.values()].some(r=>challengeSetupLock(r.board,r.queue,uid)))throw new RangeError('Car setup locked by accepted challenge');},
  receiveRaceInput(handle,raceId,packet){return act(handle,c=>{if(activeRacers.get(c.uid)!==raceId||!c.roomId)throw new RangeError('Not your active race');return races.receiveInput(raceId,c.uid,packet);});},
  raceSnapshot(handle){const c=connection(handle),r=memberRoom(c);return r.raceId?races.snapshot(r.raceId,c.uid):null;},
  tick(){
   const t=time();
   for(const r of [...rooms.values()])updateRoom(r,t);
   // Accepted queued pairs are protected from idle removal; the race call
   // has its own 15-second deadline. Watchers with no accepted race are
   // removed at exactly ten minutes, not logged out of the game.
   for(const c of connections.values())if(c.roomId&&t-c.lastActivity>=LOBBY_IDLE_MS){
    const r=memberRoom(c);
    if(!challengeSetupLock(r.board,r.queue,c.uid))depart(c,'inactivity',t);
   }
   social.expire(t);for(const r of [...rooms.values()])prune(r);
  },
  view(handle){
   const c=connection(handle),t=time(),r=c.roomId?memberRoom(c):null;
   const lobby=r?raceLobbyRoomView(r.room,r.queue,c.uid,{nowMs:t,challengeBoard:r.board,driverRatings:Object.fromEntries(r.room.members.map(m=>[m.accountId,races.account(m.accountId).rating]))}):null;
   const personalResult=c.personalResult&&r?{...c.personalResult,rematch:challengeRematchView(r.board,r.room,r.queue,cars(r),{completedChallengeId:c.personalResult.resultId,accountId:c.uid})}:null;
   return clone({roomId:c.roomId,personalResult,lobby:lobby?{...lobby,capacity:PUBLIC_TRACK_ROOM_CAPACITY,playerCount:r.room.members.length,raceId:r.raceId,fault:r.fault}:null,notice:c.notice,
    pingMs:c.pingMs,pingWarning:c.pingMs!==null&&c.pingMs>=PING_WARNING_MS,social:social.view(c.uid,t)});
  }
 });
}
