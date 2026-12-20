import {modelIds} from './showroom-v1.16.3.mjs';
// NPC records are per player. No multiplayer account or leaderboard writes.
import {quotedStreetCredSettlement,streetCredPercentageLoss,recordStreetCredEvent} from './street-cred.mjs';
import {drivers,resumeOnly} from './maccas-v1.16.25.mjs';
import {CASH_DAYS_NPCS} from './cash-days-v1.16.25.mjs';

const timed=drivers.filter(n=>!n.stock);
function typical(model){
 const entries=timed.filter(d=>d.modelId===model);
 if(!entries.length)return 50;
 return Math.floor(entries[Math.floor(entries.length/2)].prize/2);
}
// Strip opponents rotate builds. Use the median measured build of that
// model. Cash Days has a permanent driver form even when the car changes.
export const seeds=Object.freeze(Object.fromEntries([
 ...modelIds.map(id=>[id,typical(id)]),
 ...CASH_DAYS_NPCS.map(d=>[d.id,100*d.form]),
 ...[...drivers,...resumeOnly].map(d=>[d.id,Math.floor(d.prize/2)])
]));
export function rating(id,ratings={}){
 if(!Object.hasOwn(seeds,id))throw Error('Unknown offline rival');
 return ratings[id]??seeds[id];
}
export function offer(n,ratings={}){
 if(n.stock||n.prize===100||n.prize===1000||n.legacy||n.retired)return n.prize;
 return Math.max(101,Math.min(999,n.prize+2*(rating(n.id,ratings)-seeds[n.id])));
}
function laneEvents(frame,slip){
 let events=frame.events?.[slip.laneId]??[];
 for(const kind of ['crash','dq']){
  if(kind==='crash'?slip.crashed:slip.dq)
   events=recordStreetCredEvent(events,{mode:'driver',kind,reason:'result'});
 }
 return events;
}
export function classify(frame,opponent){
 if(frame.mode!=='driver'||frame.licenceTraining||frame.result.cancelled||
    !Object.hasOwn(seeds,opponent)||!['results','aborted'].includes(frame.phase))return null;
 const {slips,winnerLaneId}=frame.result,me=slips.find(s=>s.laneId===frame.myLane),other=slips.find(s=>s.laneId!==frame.myLane);
 if(!me||!other)return null;
 const failed=s=>s.dq||s.crashed;
 let outcome;
 if(failed(me)&&failed(other))outcome='both';
 else if(failed(me))outcome='loss';
 else if(frame.phase==='aborted'){
  if(other.crashed)return null;
  if(!frame.underway)return null;
  outcome='loss';
 }else outcome=winnerLaneId===frame.myLane?'win':winnerLaneId?'loss':'tie';
 return {opponent,outcome,events:laneEvents(frame,me),rivalEvents:laneEvents(frame,other)};
}
export function quote(profile,report){
 const {opponent,outcome,events,rivalEvents}=report;
 const rivalOutcome={win:'loss',loss:'win',tie:'tie',both:'loss'}[outcome];
 if(!rivalOutcome)throw Error('Unknown offline outcome');
 const [player,npc]=quotedStreetCredSettlement({mode:'driver',drivers:[
  {accountId:'player',rating:Math.floor(profile.rep),outcome:outcome==='both'?'loss':outcome,events},
  {accountId:opponent,rating:rating(opponent,profile.repRivals),outcome:rivalOutcome,events:rivalEvents}
 ]});
 // Half-percent units preserve the single combined rounding used by SC.
 const half=items=>streetCredPercentageLoss(items,200);
 return {opponent,outcome,before:player.before,after:player.after,penalty:player.drivingPenalty,
  rivalBefore:npc.before,rivalAfter:npc.after,half:half(events),rivalHalf:half(rivalEvents)};
}
