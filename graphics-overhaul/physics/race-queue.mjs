// Pure race-lobby coordinator for the strip. One active race, waiting
// entries ordered by arrival. This is NOT a multiplayer transport or
// authoritative Firebase queue. The future server must own these mutations.
import {assignDragLanes} from './drag-meeting.mjs';
const formats=['solo','heads-up','bracket'];
export const MAX_RACE_WAGER_CASH=1000000000;
export function validRaceStake(stakeCash){return Number.isSafeInteger(stakeCash)&&stakeCash>=0&&stakeCash<=MAX_RACE_WAGER_CASH;}
const checkedNow=nowMs=>{if(!Number.isSafeInteger(nowMs)||nowMs<0)throw new RangeError('Trusted coordinator time required');return nowMs;};
const validText=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new RangeError('Missing '+n);return v;};
export function initialRaceQueue(track,{allowedFormats=formats,laneChoiceWindowMs=null,challengeOnly=false}={}){
 if(track?.lanes?.length!==2)throw new RangeError('Queue requires a two-lane strip');
 if(!Array.isArray(allowedFormats)||!allowedFormats.length||allowedFormats.some(f=>!formats.includes(f))||new Set(allowedFormats).size!==allowedFormats.length)throw new RangeError('Invalid queue race formats');
 if(laneChoiceWindowMs!==null&&(!Number.isSafeInteger(laneChoiceWindowMs)||laneChoiceWindowMs<=0))throw new RangeError('Invalid lane choice time limit');
 if(typeof challengeOnly!=='boolean')throw new RangeError('Invalid queue challenge policy');
 return {track,allowedFormats:[...allowedFormats],laneChoiceWindowMs,challengeOnly,nextSequence:0,nextMatch:0,waiting:[],active:null,lastCallCancellation:null};
}
export function joinRaceQueue(queue,entry){
 if(queue.challengeOnly)throw new RangeError('An accepted challenge is required');
 return addQueueEntry(queue,entry);
}
// The only entry route for the public challenge-only queue. The trusted
// challenge coordinator must check consent, ownership, tech and escrow.
export function enqueueAcceptedChallenge(queue,{challengeId,status,format,stakeCash,drivers}){
 validText(challengeId,'challenge ID');
 if(status!=='accepted'||!['heads-up','bracket'].includes(format)||!validRaceStake(stakeCash)||!Array.isArray(drivers)||drivers.length!==2)throw new RangeError('Invalid accepted challenge');
 if([...queue.waiting,...(queue.active?.entries??[])].some(e=>e.challengeId===challengeId))throw new RangeError('Challenge is already queued');
 let next=queue;
 for(const [i,driver] of drivers.entries()){validText(driver.setupRevision,'locked setup revision');next=addQueueEntry(next,{...driver,entryId:challengeId+':'+i,mode:'driver',format,stakeCash,challengeId});}
 return next;
}
function addQueueEntry(queue,{accountId,entryId,driverName,plate,mode,format,stakeCash=0,challengeId=null,setupRevision=null}){
 for(const [k,v] of Object.entries({accountId,entryId,driverName,plate}))validText(v,k);
 if(!['guest','driver'].includes(mode)||!formats.includes(format)||mode==='guest'&&format!=='solo')throw new RangeError('Invalid queue race type');
 if(!validRaceStake(stakeCash)||format==='solo'&&stakeCash!==0)throw new RangeError('Invalid race cash wager');
 if(!(queue.allowedFormats??formats).includes(format))throw new RangeError('Race format is not enabled in this queue');
 if(!/^[A-Z]{3}-[0-9]{3}$/.test(plate))throw new RangeError('Invalid queued plate');
 const all=[...queue.waiting,...(queue.active?.entries??[])];
 if(all.some(e=>e.accountId===accountId||e.entryId===entryId||e.plate===plate))throw new RangeError('Driver or car is already in queue');
 const lastCallCancellation=queue.lastCallCancellation
  ?{...queue.lastCallCancellation,drivers:queue.lastCallCancellation.drivers.filter(d=>d.accountId!==accountId)}:null;
 return {...queue,lastCallCancellation,nextSequence:queue.nextSequence+1,waiting:[...queue.waiting,{accountId,entryId,driverName,plate,mode,format,stakeCash,challengeId,setupRevision,sequence:queue.nextSequence}]};
}
export function leaveRaceQueue(queue,accountId){
 if(queue.challengeOnly)throw new RangeError('Cancel the challenge through the aggregate lobby departure path');
 if(queue.active?.entries.some(e=>e.accountId===accountId)){
  if(queue.active.status==='spawning'||queue.active.status==='racing')throw new RangeError('Cannot leave a committed race through the lobby');
  const remaining=queue.challengeOnly?[]:queue.active.entries.filter(e=>e.accountId!==accountId);
  // Return the other driver to their original queue position, not the back.
  return {...queue,active:null,waiting:[...queue.waiting,...remaining].sort((a,b)=>a.sequence-b.sequence)};
 }
 const entry=queue.waiting.find(e=>e.accountId===accountId);
 return {...queue,waiting:queue.waiting.filter(e=>e.accountId!==accountId&&!(queue.challengeOnly&&entry?.challengeId&&e.challengeId===entry.challengeId))};
}
// Oldest READY entry goes next: a solo can run while an incompatible
// paired entrant waits for a suitable opponent, without dropping anyone.
export function callNextRace(queue,{nowMs}={}){
 if(queue.active)return queue;
 let group=null;
 for(let i=0;i<queue.waiting.length;i++){
  const e=queue.waiting[i];
  if(e.format==='solo'){group=[e];break;}
  const opponent=queue.waiting.slice(i+1).find(o=>o.mode===e.mode&&o.format===e.format&&(o.stakeCash??0)===(e.stakeCash??0)&&(!queue.challengeOnly||e.challengeId!==null&&o.challengeId===e.challengeId));
  if(opponent){group=[e,opponent];break;}
 }
 if(!group)return queue;
 const ids=new Set(group.map(e=>e.entryId));
 const calledAtMs=queue.laneChoiceWindowMs!=null?checkedNow(nowMs):null;
 const choiceDeadlineMs=calledAtMs===null?null:calledAtMs+queue.laneChoiceWindowMs;
 if(choiceDeadlineMs!==null&&!Number.isSafeInteger(choiceDeadlineMs))throw new RangeError('Lane choice deadline overflow');
 return {...queue,nextMatch:queue.nextMatch+1,waiting:queue.waiting.filter(e=>!ids.has(e.entryId)),
  active:{matchId:'race-'+queue.nextMatch,status:'lane-choice',entries:group,choices:{},assignments:null,coinUsed:false,calledAtMs,choiceDeadlineMs}};
}
export function chooseQueuedLane(queue,{matchId,accountId,choice,nowMs}){
 const a=queue.active;if(!a||a.matchId!==matchId||a.status!=='lane-choice'||!a.entries.some(e=>e.accountId===accountId)||!['left','right','coin'].includes(choice))throw new RangeError('No pending lane choice for this driver');
 if(a.choiceDeadlineMs!=null&&(checkedNow(nowMs)<a.calledAtMs||nowMs>=a.choiceDeadlineMs))throw new RangeError('Lane choice deadline has expired');
 if(Object.hasOwn(a.choices,accountId))throw new RangeError('Lane choice already locked');
 return {...queue,active:{...a,choices:{...a.choices,[accountId]:choice}}};
}
// A call cancels at the deadline if either driver did not respond. Both
// return to the lobby unqueued; only the absent driver is an SC candidate.
// The trusted coordinator must commit the cancellation and any SC penalties
// atomically/idempotently using globally unique match IDs.
export function expireQueuedLaneChoice(queue,{nowMs}={}){
 const a=queue.active;
 if(!a||a.status!=='lane-choice'||a.choiceDeadlineMs==null)return {queue,cancellations:[]};
 if(checkedNow(nowMs)<a.choiceDeadlineMs||a.entries.every(e=>Object.hasOwn(a.choices,e.accountId)))return {queue,cancellations:[]};
 const cancellations=a.entries.map(e=>({accountId:e.accountId,missedCall:!Object.hasOwn(a.choices,e.accountId),matchId:a.matchId,entryId:e.entryId,stakeCash:e.stakeCash??0}));
 return {queue:{...queue,active:null,lastCallCancellation:{matchId:a.matchId,drivers:cancellations.map(d=>({...d}))}},cancellations};
}
// Only call once, after BOTH preferences are recorded. The trusted
// coordinator supplies a committed fair coin bit if a toss is required.
export function resolveQueuedLanes(queue,{matchId,coinBit}){
 const a=queue.active;
 if(!a||a.matchId!==matchId||a.status!=='lane-choice'||a.entries.some(e=>!Object.hasOwn(a.choices,e.accountId)))throw new RangeError('Waiting for lane choices');
 const [first,second]=a.entries;
 const result=assignDragLanes(queue.track,{driverA:first.accountId,driverB:second?.accountId??null,choiceA:a.choices[first.accountId],choiceB:second?a.choices[second.accountId]:null,coinBit});
 return {...queue,active:{...a,...result,status:'spawning'}};
}
export function beginQueuedRace(queue,matchId,meeting){
 const a=queue.active;
 if(!a||a.status!=='spawning'||a.matchId!==matchId||!meeting?.timing||meeting.clockS!==0||meeting.tick!==0)throw new RangeError('Match not ready for staging spawn');
 if(meeting.timing.mode!==a.entries[0].mode||meeting.timing.laneMode!==(a.entries[0].format==='bracket'?'bracket':'heads-up')||Object.keys(meeting.lanes).length!==a.entries.length)throw new RangeError('Queued race format mismatch');
 for(const e of a.entries){
  const id=a.assignments[e.accountId],l=meeting.timing.lanes[id];
  if(!l||l.plate!==e.plate||l.driverName!==e.driverName||l.departedAtS!==null||l.preStaged||l.staged)throw new RangeError('Spawn must match queued car and assigned lane behind the beams');
  if(e.challengeId&&meeting.lanes[id]?.spec?.setupRevision!==e.setupRevision)throw new RangeError('Spawn must match the locked accepted car setup');
 }
 return {...queue,active:{...a,status:'racing'}};
}
export function finishQueuedRace(queue,matchId,result){
 if(queue.active?.matchId!==matchId||queue.active.status!=='racing'||result?.finalSlipReady!==true)throw new RangeError('Race has not finished its physical shutdown');
 return {...queue,active:null};
}
export function raceQueueView(queue,accountId,{nowMs}={}){
 const index=queue.waiting.findIndex(e=>e.accountId===accountId),a=queue.active;
 const mine=a?.entries.find(e=>e.accountId===accountId);
 const choosing=!!mine&&a.status==='lane-choice';
 const laneChoiceSeconds=choosing&&a.choiceDeadlineMs!=null?Math.max(0,Math.ceil((a.choiceDeadlineMs-checkedNow(nowMs))/1000)):null;
 const cancelled=queue.lastCallCancellation?.drivers.find(d=>d.accountId===accountId);
 const callCancelled=cancelled?{missedCall:cancelled.missedCall}:null;
 return {waiting:queue.waiting.map((e,i)=>({position:i+1,entryId:e.entryId,driverName:e.driverName,format:e.format,stakeCash:e.stakeCash??0})),position:index>=0?index+1:null,ahead:index>=0?index:0,
  activeDrivers:a?.entries.map(e=>e.driverName)??[],activeStatus:a?.status??null,challengeOnly:queue.challengeOnly===true,ownStakeCash:mine?.stakeCash??queue.waiting[index]?.stakeCash??null,
  chooseLane:choosing&&!Object.hasOwn(a.choices,accountId)&&laneChoiceSeconds!==0,waitingForOpponentChoice:choosing&&Object.hasOwn(a.choices,accountId),
  laneChoiceSeconds,callCancelled,
  spectatingMatchId:!mine&&a?.status==='racing'?a.matchId:null,matchId:mine?a.matchId:null,assignedLane:mine?(a.assignments?.[accountId]??null):null,coinUsed:!!mine&&a.coinUsed===true};
}
