// Pure race-lobby coordinator for the strip. One active race, waiting
// entries ordered by arrival. This is NOT a multiplayer transport or
// authoritative Firebase queue. The future server must own these mutations.
import {assignDragLanes} from './drag-meeting.mjs';
const formats=['solo','heads-up','bracket'];
const validText=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new RangeError('Missing '+n);return v;};
export function initialRaceQueue(track,{allowedFormats=formats}={}){
 if(track?.lanes?.length!==2)throw new RangeError('Queue requires a two-lane strip');
 if(!Array.isArray(allowedFormats)||!allowedFormats.length||allowedFormats.some(f=>!formats.includes(f))||new Set(allowedFormats).size!==allowedFormats.length)throw new RangeError('Invalid queue race formats');
 return {track,allowedFormats:[...allowedFormats],nextSequence:0,nextMatch:0,waiting:[],active:null};
}
export function joinRaceQueue(queue,{accountId,entryId,driverName,plate,mode,format}){
 for(const [k,v] of Object.entries({accountId,entryId,driverName,plate}))validText(v,k);
 if(!['guest','driver'].includes(mode)||!formats.includes(format)||mode==='guest'&&format!=='solo')throw new RangeError('Invalid queue race type');
 if(!(queue.allowedFormats??formats).includes(format))throw new RangeError('Race format is not enabled in this queue');
 if(!/^[A-Z]{3}-[0-9]{3}$/.test(plate))throw new RangeError('Invalid queued plate');
 const all=[...queue.waiting,...(queue.active?.entries??[])];
 if(all.some(e=>e.accountId===accountId||e.entryId===entryId||e.plate===plate))throw new RangeError('Driver or car is already in queue');
 return {...queue,nextSequence:queue.nextSequence+1,waiting:[...queue.waiting,{accountId,entryId,driverName,plate,mode,format,sequence:queue.nextSequence}]};
}
export function leaveRaceQueue(queue,accountId){
 if(queue.active?.entries.some(e=>e.accountId===accountId)){
  if(queue.active.status==='spawning'||queue.active.status==='racing')throw new RangeError('Cannot leave a committed race through the lobby');
  const remaining=queue.active.entries.filter(e=>e.accountId!==accountId);
  // Return the other driver to their original queue position, not the back.
  return {...queue,active:null,waiting:[...queue.waiting,...remaining].sort((a,b)=>a.sequence-b.sequence)};
 }
 return {...queue,waiting:queue.waiting.filter(e=>e.accountId!==accountId)};
}
// Oldest READY entry goes next: a solo can run while an incompatible
// paired entrant waits for a suitable opponent, without dropping anyone.
export function callNextRace(queue){
 if(queue.active)return queue;
 let group=null;
 for(let i=0;i<queue.waiting.length;i++){
  const e=queue.waiting[i];
  if(e.format==='solo'){group=[e];break;}
  const opponent=queue.waiting.slice(i+1).find(o=>o.mode===e.mode&&o.format===e.format);
  if(opponent){group=[e,opponent];break;}
 }
 if(!group)return queue;
 const ids=new Set(group.map(e=>e.entryId));
 return {...queue,nextMatch:queue.nextMatch+1,waiting:queue.waiting.filter(e=>!ids.has(e.entryId)),
  active:{matchId:'race-'+queue.nextMatch,status:'lane-choice',entries:group,choices:{},assignments:null,coinUsed:false}};
}
export function chooseQueuedLane(queue,{matchId,accountId,choice}){
 const a=queue.active;if(!a||a.matchId!==matchId||a.status!=='lane-choice'||!a.entries.some(e=>e.accountId===accountId)||!['left','right','coin'].includes(choice))throw new RangeError('No pending lane choice for this driver');
 if(Object.hasOwn(a.choices,accountId))throw new RangeError('Lane choice already locked');
 return {...queue,active:{...a,choices:{...a.choices,[accountId]:choice}}};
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
 }
 return {...queue,active:{...a,status:'racing'}};
}
export function finishQueuedRace(queue,matchId,result){
 if(queue.active?.matchId!==matchId||queue.active.status!=='racing'||result?.finalSlipReady!==true)throw new RangeError('Race has not finished its physical shutdown');
 return {...queue,active:null};
}
export function raceQueueView(queue,accountId){
 const index=queue.waiting.findIndex(e=>e.accountId===accountId),a=queue.active;
 const mine=a?.entries.find(e=>e.accountId===accountId);
 return {waiting:queue.waiting.map((e,i)=>({position:i+1,entryId:e.entryId,driverName:e.driverName,format:e.format})),position:index>=0?index+1:null,ahead:index>=0?index:0,
  activeDrivers:a?.entries.map(e=>e.driverName)??[],activeStatus:a?.status??null,
  chooseLane:!!mine&&a.status==='lane-choice'&&!Object.hasOwn(a.choices,accountId),waitingForOpponentChoice:!!mine&&a.status==='lane-choice'&&Object.hasOwn(a.choices,accountId),
  spectatingMatchId:!mine&&a?.status==='racing'?a.matchId:null,matchId:mine?a.matchId:null,assignedLane:mine?(a.assignments?.[accountId]??null):null,coinUsed:!!mine&&a.coinUsed===true};
}
