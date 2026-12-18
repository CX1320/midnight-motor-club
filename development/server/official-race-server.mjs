// Node-only reference coordinator. Not a deployed service. The transport
// adapter MUST verify Firebase identity and supply the authenticated UID;
// never use a UID from a client's JSON request. All setup/visit and account
// data enters only through trusted server repositories.
import {randomInt,randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {defineFirstTrackTiming} from '../../graphics-overhaul/physics/track-race-policy.mjs';
import {initialDragMeeting,advanceDragMeeting,disconnectDragDriver,dragMeetingResult,meetingLaneView,finalMeetingSlip} from '../../graphics-overhaul/physics/drag-meeting.mjs';
import {beginQueuedRace} from '../../graphics-overhaul/physics/race-queue.mjs';
import {spectatorFrame} from '../../graphics-overhaul/physics/race-spectator.mjs';
import {verifiedMultiplayerRuns} from '../../graphics-overhaul/physics/timing-booth.mjs';
import {normalizeRaceInput,initialInputState,acceptRaceInput,controlsAtServerTime,INPUT_STALE_MS} from './authoritative-input.mjs';
import {createRaceEscrow} from './race-escrow.mjs';

const MAX_SERVER_BACKLOG_MS=1000;
const clone=structuredClone;
const trustedClock=v=>{if(!Number.isFinite(v)||v<0)throw new RangeError('Invalid server monotonic clock');return v;};
const wallClock=v=>{if(!Number.isSafeInteger(v)||v<0)throw new RangeError('Invalid server wall clock');return v;};
export function createOfficialRaceServer({accounts,loadLockedParticipant,isRoomMember,modelCatalog,storage=null,
 now=()=>performance.now(),wallNow=()=>Date.now()}){
 if(typeof loadLockedParticipant!=='function'||typeof isRoomMember!=='function'||typeof modelCatalog?.modelForVariant!=='function')throw new RangeError('Trusted server repository and timing catalog required');
 const escrow=createRaceEscrow(accounts,{storage}),sessions=new Map(),roomRaces=new Map();

 function session(raceId){
  const s=sessions.get(raceId);if(!s)throw new RangeError('Unknown race');return s;
 }
 function member(s,uid){
  if(typeof uid!=='string'||!uid||!s.drivers.has(uid))throw new RangeError('Authenticated racer required');
  return s.drivers.get(uid);
 }
 function settle(s){
  if(s.receipt)return;
  const result=dragMeetingResult(s.meeting);
  if(!result.finalSlipReady)return;
  // Validate all timing data and construct the journal before touching balances.
  // Official result never comes from a client payload.
  const report=finalMeetingSlip(s.meeting);
  const newRows=verifiedMultiplayerRuns({queue:s.queue,matchId:s.queue.active.matchId,meeting:s.meeting,raceId:s.raceId,raceStartedAtMs:s.startedAtMs,verifiedAtMs:Math.max(s.startedAtMs+Math.ceil(s.meeting.clockS*1000),wallClock(wallNow())),modelCatalog});
  const events=Object.fromEntries(Object.entries(s.meeting.lanes).map(([k,l])=>[k,l.car.stability.streetCredEvents]));
  s.receipt=escrow.settle(s.challengeId,s.raceId,s.queue.active.assignments,result,events,{timingRows:newRows,vehicleReports:report.vehicleReports});
  s.finalReport=report;
  roomRaces.delete(s.roomId);
 }
 function advance(s,target){
  if(s.fault)throw new RangeError('Race paused for server recovery');
  if(s.receipt)return;
  if(target<s.lastMs)throw new RangeError('Server clock moved backwards');
  // Fail closed on a major server stall rather than skipping elapsed physics
  // and paying for a fictitious finish. Recovery/refund adapter not yet wired.
  if(target-s.lastMs>MAX_SERVER_BACKLOG_MS){s.fault='server-backlog';throw new RangeError('Server backlog; race paused for recovery');}
  try{
   while(s.lastMs<target&&!s.receipt){
    let end=Math.min(target,s.lastMs+50);
    for(const d of s.drivers.values()){
     const expires=d.input.receivedAtMs===null?0:d.input.receivedAtMs+INPUT_STALE_MS;
     if(expires>s.lastMs)end=Math.min(end,expires);
    }
    const controls=Object.fromEntries([...s.drivers.values()].map(d=>[d.laneId,controlsAtServerTime(d.input,s.lastMs,d.starterTorqueNm)]));
    s.meeting=advanceDragMeeting(s.meeting,controls,(end-s.lastMs)/1000);
    s.lastMs=end;
    settle(s);
   }
  }catch(e){s.fault='simulation-or-settlement';throw e;}
 }
 function snapshot(s,uid){
  const own=s.drivers.get(uid);
  if(!own&&!isRoomMember(s.roomId,uid))throw new RangeError('Authenticated room membership required');
  // Same verified scene for racer/spectator. Use neutral non-racer viewer ID
  // internally; never expose the internal queue, build, or other driver's data.
  const frame=spectatorFrame(s.queue,s.queue.active.matchId,s.meeting,null);
  const view={raceId:s.raceId,frame,settled:!!s.receipt,fault:s.fault};
  if(own){
   const lane=s.meeting.lanes[own.laneId],l=lane.car.lastTelemetry;
   const stage=meetingLaneView(s.meeting,own.laneId);
   view.own={laneId:own.laneId,lastAcceptedSequence:own.input.sequence,disconnected:own.disconnected,rpm:l?.rpm??null,gear:l?.gear??lane.car.powertrain.gear,speedMps:l?.speedMps??0,qte:l?.qte??null,
    tree:stage.tree,stagingPopup:stage.stagingPopup,geometry:stage.geometry};
   if(s.receipt)view.personalSettlement={cash:s.receipt.cash.find(d=>d.accountId===uid),sc:s.receipt.sc.find(d=>d.accountId===uid),cancelled:s.receipt.cancelled};
  }
  return clone(view);
 }
 return Object.freeze({
  // Host-only methods. Never export as unrestricted RPCs.
  account(uid){return escrow.account(uid);},
  reserveAcceptedChallenge(challenge){escrow.reserve(challenge);},
  cancelBeforeStart(challengeId,options){return escrow.cancelBeforeStart(challengeId,options);},
  startRace({roomId,queue,stageBeamHeightM,approachGapM}){
   if(typeof roomId!=='string'||!roomId||roomRaces.has(roomId))throw new RangeError('Strip already occupied or invalid room');
   const q=clone(queue),a=q.active;
   if(!q.challengeOnly||a?.status!=='spawning'||a.entries.length!==2||a.entries.some(e=>e.format!=='heads-up'||e.mode!=='driver'||!e.challengeId||e.challengeId!==a.entries[0].challengeId||!isRoomMember(roomId,e.accountId)))throw new RangeError('Verified spawning challenge required');
   const startMs=trustedClock(now()),startedAtMs=wallClock(wallNow()),raceId=randomUUID(),drivers=new Map();
   const participants=a.entries.map(e=>{
    const laneId=a.assignments[e.accountId],p=clone(loadLockedParticipant({accountId:e.accountId,plate:e.plate,setupRevision:e.setupRevision,laneId,trackId:q.track.id,trackRevision:q.track.revision}));
    // The repository must revalidate current ownership and active inspection,
    // including known DQ lockouts. An unavailable or changed build fails closed.
    if(!p||p.accountId!==e.accountId||p.visitValid!==true||p.safetyLocked!==false||p.spec?.plate!==e.plate||p.spec?.setupRevision!==e.setupRevision||p.spec?.laneId!==laneId||p.admission?.driverName!==e.driverName)throw new RangeError('Locked participant could not be verified');
    const starterTorqueNm=p.starterTorqueNm??0;
    if(!Number.isFinite(starterTorqueNm)||starterTorqueNm<0)throw new RangeError('Invalid fitted starter calibration');
    if(!modelCatalog.modelForVariant(p.spec.build.vehicleId))throw new RangeError('Unmapped vehicle variant');
    drivers.set(e.accountId,{laneId,starterTorqueNm,input:initialInputState(startMs),disconnected:false});
    // Random cue seed is server-controlled; clients never choose the sequence.
    return {...p,spec:{...p.spec,seed:randomInt(0,4294967296)}};
   });
   const timing=defineFirstTrackTiming(q.track,{stageBeamHeightM,approachGapM,randomUnit:randomInt(0,1000000)/1000000});
   const meeting=initialDragMeeting(timing,{mode:'driver',participants});
   const running=beginQueuedRace(q,a.matchId,meeting);
   escrow.start(a.entries[0].challengeId,raceId,a.entries);
   const s={raceId,roomId,challengeId:a.entries[0].challengeId,queue:running,meeting,drivers,lastMs:startMs,startedAtMs,receipt:null,finalReport:null,fault:null};
   sessions.set(raceId,s);roomRaces.set(roomId,raceId);
   return raceId;
  },
  // For wire handlers: authenticatedUid comes from verified connection context,
  // and the only untrusted object is packet. No caller-provided server time.
  receiveInput(raceId,authenticatedUid,packet){
   const s=session(raceId),d=member(s,authenticatedUid);
   if(d.disconnected||s.receipt||s.fault)throw new RangeError('Race input closed');
   const normalized=normalizeRaceInput(packet,raceId),t=trustedClock(now());
   const next=acceptRaceInput(d.input,normalized,t);
   advance(s,t);
   if(s.receipt)throw new RangeError('Race input closed');
   d.input=next;return {sequence:next.sequence};
  },
  tick(raceId){const s=session(raceId);advance(s,trustedClock(now()));return {settled:!!s.receipt,fault:s.fault};},
  // Call from verified transport loss, not stale packets or spectator reports.
  confirmedDisconnect(raceId,authenticatedUid){
   const s=session(raceId),d=member(s,authenticatedUid);
   if(s.receipt||d.disconnected)return;
   advance(s,trustedClock(now()));if(s.receipt)return;
   s.meeting=disconnectDragDriver(s.meeting,d.laneId);d.disconnected=true;
  },
  snapshot(raceId,authenticatedUid){return snapshot(session(raceId),authenticatedUid);},
  // Private internal settlement/repair integration; not a public network method.
  finalReport(raceId){return clone(session(raceId).finalReport);},
  timingJournal(){return escrow.timingJournal();},
  chatAttempt(room,attempt){return escrow.chatAttempt(room,attempt);},
  pendingRecovery(){return escrow.pendingRecovery();},
  refundInterrupted(challengeId){if([...sessions.values()].some(s=>s.challengeId===challengeId&&!s.receipt))throw new RangeError('Active local race cannot be recovered');return escrow.refundInterrupted(challengeId);}
 });
}
