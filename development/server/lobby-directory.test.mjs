import assert from 'node:assert/strict';
import {createLobbyDirectory,LOBBY_IDLE_MS,PING_WARNING_MS} from './lobby-directory.mjs';
import {INVITE_LIFETIME_MS} from './lobby-social.mjs';
import {createRaceEscrow} from './race-escrow.mjs';
const track={id:'track',revision:'r1',requiresScrutineering:true,lanes:[{id:'left',centerM:-2},{id:'right',centerM:2}]};
function fixture(n=45){
 let clock=0;
 const profiles=Array.from({length:n},(_,i)=>({accountId:'private-'+i,driverName:'Driver'+i,visitValid:true,checkIn:{mode:'driver',signature:'Driver'+i,plate:'AAA-'+String(100+i),declared:null,inspection:'automatic',rulesVersion:'1'},verifiedRulesAcceptance:{version:'1',acceptedAt:1}}));
 const owned=profiles.map((p,i)=>({accountId:p.accountId,plate:p.checkIn.plate,modelName:'Car',setupRevision:'build-'+i,safetyLocked:false,privateHorsepower:1000+i}));
 const ledger=createRaceEscrow(profiles.map(p=>({accountId:p.accountId,cash:500,rating:100})));
 let calls=0,disconnects=[],current=new Map();
 const races={
  account:ledger.account,reserveAcceptedChallenge:ledger.reserve,cancelBeforeStart:ledger.cancelBeforeStart,
  startRace({queue,roomId}){
   const id='fixture-race-'+(++calls),a=queue.active;
   ledger.start(a.entries[0].challengeId,id,a.entries);
   current.set(id,{a,roomId,result:null});return id;
  },
  tick(id){return {settled:!!current.get(id).result};},
  finalReport(id){return current.get(id).result;},
  confirmedDisconnect(id,uid){disconnects.push([id,uid]);},
  receiveInput(id,uid,p){return {sequence:p.sequence};},
  snapshot(id,uid){const receipt=current.get(id).receipt;return {id,uid,personalSettlement:receipt?{cash:receipt.cash.find(x=>x.accountId===uid),sc:receipt.sc.find(x=>x.accountId===uid)}:null};}
 };
 const directory=createLobbyDirectory({track,loadProfile:uid=>profiles.find(p=>p.accountId===uid),findDriverByName:name=>profiles.find(p=>p.driverName.toLowerCase()===name.toLowerCase()),loadOwnedCars:uid=>owned.filter(c=>c.accountId===uid),races,now:()=>clock});
 const connect=i=>directory.connectAuthenticated(profiles[i].accountId),setTime=t=>{clock=t;};
 const settle=id=>{
  const item=current.get(id),a=item.a;
  const slips=a.entries.map(e=>({laneId:a.assignments[e.accountId],plate:e.plate,driverName:e.driverName,dq:false,finished:true}));
  const winner=slips[0].laneId;
  const result={finalSlipReady:true,decided:true,cancelled:false,winnerLaneId:winner,wagerWinnerLaneId:winner,rewardCandidate:true,slips,driverOutcomes:Object.fromEntries(slips.map(s=>[s.laneId,{outcome:s.laneId===winner?'win':'loss'}]))};
  item.receipt=ledger.settle(a.entries[0].challengeId,id,a.assignments,result,{left:[],right:[]});item.result=result;
 };
 return {directory,profiles,owned,connect,setTime,ledger,disconnects,settle};
}
const f=fixture(),d=f.directory;
const handles=Array.from({length:42},(_,i)=>f.connect(i));
assert.throws(()=>f.connect(0),/already/);
const ids=handles.map(h=>d.join(h));
assert.equal(new Set(ids).size,3);assert.equal(ids[0],ids[19]);assert.notEqual(ids[19],ids[20]);assert.equal(ids[20],ids[39]);
assert.equal(d.view(handles[0]).lobby.playerCount,20);assert.equal(d.view(handles[20]).lobby.playerCount,20);assert.equal(d.view(handles[40]).lobby.playerCount,2);
assert.ok(!JSON.stringify(d.view(handles[0])).includes('private-'));
assert.throws(()=>d.join('forged-handle'),/Authenticated/);
assert.equal(d.join(handles[0]),ids[0]);
// An available 19/20 room is preferred to a 2/20 room.
d.leave(handles[19]);assert.equal(d.join(handles[19]),ids[0]);
d.leave(handles[39]);d.leave(handles[18]);const newcomer=f.connect(42);assert.equal(d.join(newcomer),ids[0],'equal fullness uses oldest room');
// Inviting into a full room never silently relocates the invited driver.
const invite=d.invite(handles[20],'driver40');const h40=handles[40];
assert.equal(d.view(h40).social.invitations[0].inviteId,invite);
d.join(handles[39]); // fullest room 2 (first room now also full? both 19; oldest selected)
if(d.view(handles[20]).lobby.playerCount<20)d.join(f.connect(43));
assert.equal(d.view(handles[20]).lobby.playerCount,20);
assert.throws(()=>d.answerInvite(h40,invite,true),/full/);
assert.equal(d.view(h40).roomId,ids[40]);
d.leave(handles[21]);d.answerInvite(h40,invite,true);assert.equal(d.view(h40).roomId,ids[20]);assert.equal(d.view(handles[20]).lobby.playerCount,20);
// Friends are mutual only after the other account accepts; name lookup case-insensitive.
const req=d.friendRequest(handles[0],'dRiVeR40');
assert.throws(()=>d.answerFriend(handles[1],req,true),/incoming/);
assert.equal(d.view(handles[0]).social.friends.length,0);
d.answerFriend(h40,req,true);
assert.deepEqual(d.view(handles[0]).social.friends,[{driverName:'Driver40',online:true}]);
assert.deepEqual(d.view(h40).social.friends,[{driverName:'Driver0',online:true}]);
d.disconnectConfirmed(h40);assert.equal(d.view(handles[0]).social.friends[0].online,false);
assert.throws(()=>d.view(h40),/Authenticated/);
const reconnect=f.connect(40);assert.equal(d.view(handles[0]).social.friends[0].online,true);
assert.deepEqual(d.view(reconnect).social.friends,[{driverName:'Driver0',online:true}]);
d.removeFriend(reconnect,'Driver0');assert.equal(d.view(handles[0]).social.friends.length,0);
const late=d.invite(handles[0],'Driver40');f.setTime(INVITE_LIFETIME_MS);assert.throws(()=>d.answerInvite(reconnect,late,true),/invitation/);
const guest=f.profiles[44];guest.checkIn={mode:'guest',signature:'Guest',plate:guest.checkIn.plate,declared:null};guest.visitValid=false;
const gh=f.connect(44);assert.throws(()=>d.join(gh),/scrutineering/);
guest.visitValid=true;assert.throws(()=>d.join(gh),/Signed driver/);
// Ping is server-measured, high RTT warns rather than preventing play.
let ping=d.issuePing(handles[0]);f.setTime(INVITE_LIFETIME_MS+PING_WARNING_MS+50);assert.throws(()=>d.acknowledgePing(handles[1],ping),/ping/);
assert.deepEqual(d.acknowledgePing(handles[0],ping),{pingMs:PING_WARNING_MS+50,warning:true});
assert.throws(()=>d.acknowledgePing(handles[0],ping),/ping/);
// Heartbeat and view do not reset user activity.
const idle=fixture(3),di=idle.directory,i0=idle.connect(0),i1=idle.connect(1);di.join(i0);di.join(i1);
idle.setTime(LOBBY_IDLE_MS-1);di.userActivity(i1);ping=di.issuePing(i0);di.view(i0);di.tick();assert.ok(di.view(i0).roomId);
idle.setTime(LOBBY_IDLE_MS);di.acknowledgePing(i0,ping);di.tick();assert.equal(di.view(i0).roomId,null);assert.equal(di.view(i0).notice,'inactivity');assert.ok(di.view(i1).roomId);assert.equal(idle.ledger.account('private-0').rating,100);
// Challenge/queue/escrow tests use real ledger and an explicit race-service
// fixture for completion; actual two-car physics is tested separately.
const g=fixture(7),l=g.directory,hs=Array.from({length:7},(_,i)=>g.connect(i));hs.forEach(h=>l.join(h));
const offer=(a,b,stake=25)=>l.challenge(hs[a],{driverName:'Driver'+b,ownPlate:'AAA-'+(100+a),opponentPlate:'AAA-'+(100+b),stakeCash:stake});
const accept=(b,id)=>l.answerChallenge(hs[b],id,true);
assert.equal(l.challengeCars(hs[0],'Driver1')[0].privateHorsepower,undefined);
let c=offer(0,1);assert.throws(()=>accept(2,c),/pending/);accept(1,c);
assert.equal(g.ledger.account('private-0').cash,475);assert.throws(()=>l.assertSetupUnlocked('private-0'),/locked/);
l.tick();const call=l.view(hs[0]).lobby.matchId;assert.equal(l.view(hs[0]).lobby.laneChoiceSeconds,15);
l.chooseLane(hs[0],call,'left');g.setTime(15000);l.tick();
assert.equal(g.ledger.account('private-0').cash,500);assert.equal(g.ledger.account('private-1').cash,500);
assert.equal(g.ledger.account('private-0').rating,100);assert.equal(g.ledger.account('private-1').rating,99);
assert.equal(l.view(hs[1]).lobby.callCancelled.missedCall,true);l.assertSetupUnlocked('private-0');
// Leaving accepted pair refunds both, no SC; separate pair still queued.
c=offer(0,1);accept(1,c);l.leave(hs[1]);assert.equal(g.ledger.account('private-0').cash,500);assert.equal(g.ledger.account('private-1').rating,99);l.join(hs[1]);
c=offer(0,1);accept(1,c);const other=offer(2,3);accept(3,other);l.tick();
const matchId=l.view(hs[0]).lobby.matchId;
l.chooseLane(hs[0],matchId,'left');l.chooseLane(hs[1],matchId,'left');l.tick();
const view=l.view(hs[0]).lobby,raceId=view.raceId;
assert.equal(view.activeStatus,'racing');assert.equal(view.coinUsed,true);assert.equal(l.view(hs[4]).lobby.raceId,raceId);
assert.equal(l.view(hs[2]).lobby.roster.find(r=>r.driverName==='Driver2').status,'Queued');
assert.throws(()=>l.receiveRaceInput(hs[4],raceId,{sequence:0}),/active race/);
l.receiveRaceInput(hs[0],raceId,{sequence:0});
l.leave(hs[1]);assert.deepEqual(g.disconnects,[[raceId,'private-1']]);assert.throws(()=>l.join(hs[1]),/finish/);
g.settle(raceId);l.tick();assert.equal(l.view(hs[2]).lobby.chooseLane,true);
assert.equal(g.ledger.account('private-0').cash,725);assert.equal(l.view(hs[0]).personalResult.personal.trackPrizeCash,200);assert.equal(l.view(hs[4]).personalResult,null);assert.equal(l.view(hs[0]).lobby.chooseLane,false);l.join(hs[1]);l.assertSetupUnlocked('private-0');
const rematch=l.rematch(hs[0],c);accept(1,rematch);assert.ok(l.view(hs[0]).lobby.position>0);
// Expired unanswered challenge doesn't remove cash or SC.
const expired=offer(4,5);g.setTime(30000);l.tick();assert.throws(()=>accept(5,expired),/pending/);assert.equal(g.ledger.account('private-4').cash,500);
console.log('Lobby directory: 20 max, overflow/fullest, secure invites and friends, ping, 10-min idle, direct challenges, FIFO, lane deadline, escrow, disconnect and rematch passed.');

// Separate strips are independent and globally unique call/race IDs cannot
// be reused by a late input from a different room. Queued accepted pairs
// are protected from generic watcher idle removal while a race is ongoing.
const m=fixture(22),md=m.directory,mh=Array.from({length:22},(_,i)=>m.connect(i));mh.forEach(h=>md.join(h));
function matchPair(a,b){const id=md.challenge(mh[a],{driverName:'Driver'+b,ownPlate:'AAA-'+(100+a),opponentPlate:'AAA-'+(100+b),stakeCash:0});md.answerChallenge(mh[b],id,true);}
matchPair(0,1);matchPair(2,3);matchPair(20,21);md.tick();
const aCall=md.view(mh[0]).lobby.matchId,bCall=md.view(mh[20]).lobby.matchId;
assert.notEqual(aCall,bCall);assert.throws(()=>md.chooseLane(mh[0],bCall,'left'),/pending/);
for(const [a,b,id] of [[0,1,aCall],[20,21,bCall]]){md.chooseLane(mh[a],id,'left');md.chooseLane(mh[b],id,'right');}
md.tick();assert.notEqual(md.view(mh[0]).lobby.raceId,md.view(mh[20]).lobby.raceId);
m.setTime(LOBBY_IDLE_MS);md.tick();
assert.ok(md.view(mh[2]).roomId,'accepted queued driver not idle-kicked');
assert.ok(md.view(mh[0]).roomId,'active driver not idle-kicked');
assert.equal(md.view(mh[4]).roomId,null,'idle watcher removed');
assert.equal(m.ledger.account('private-4').rating,100);
console.log('Parallel independent rooms, globally unique lane calls and queued/racing idle exemption passed.');
