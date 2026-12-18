// Development contract for an authoritative multiplayer timing service.
// Run extraction MUST execute in the trusted race coordinator after verified
// adjudication. Neither a browser-supplied meeting nor a client write proves
// a world record. No persistence, account writes or network service here.
import {dragMeetingResult} from './drag-meeting.mjs';
import {cleanDriverName,evaluateTrackRun} from '../../pwa/scrutineering-v1.3.28.mjs';
export const QUARTER_MILE_MM=402336;
export const TIMING_DAY_MS=24*60*60*1000;
const text=(v,label)=>{if(typeof v!=='string'||!v.trim())throw new RangeError('Missing '+label);return v;};
const timestamp=(v,label)=>{if(!Number.isSafeInteger(v)||v<0)throw new RangeError('Invalid '+label);return v;};
const positive=v=>Number.isFinite(v)&&v>0;
const lexical=(a,b)=>a<b?-1:a>b?1:0;
// The catalog maps each exact vehicle variant to a canonical model ID.
// Do not derive the model from an engine swap, platform, plate or gearbox.
// A manual and automatic KE70, for example, both map to the same KE70 board.
export function createTimingModelCatalog(models){
 const byModel=new Map(),byVariant=new Map();
 for(const m of models){
  const id=text(m.id,'model ID'),name=text(m.name,'model name');
  if(byModel.has(id)||!Array.isArray(m.variantIds)||m.variantIds.length===0)throw new RangeError('Duplicate model or missing variants');
  byModel.set(id,Object.freeze({id,name}));
  for(const variant of m.variantIds){
   text(variant,'vehicle variant ID');
   if(byVariant.has(variant))throw new RangeError('Vehicle variant already mapped');
   byVariant.set(variant,id);
  }
 }
 return {models:Object.freeze([...byModel.values()]),modelForVariant(variant){const id=byVariant.get(variant);return id===undefined?null:byModel.get(id);},modelById(id){return byModel.get(id)??null;}};
}
export function verifiedMultiplayerRuns({queue,matchId,meeting,raceId,raceStartedAtMs,verifiedAtMs,modelCatalog}){
 // The room-local match ID repeats between rooms, hence the distinct
 // globally unique race ID assigned by the authoritative coordinator.
 const a=queue.active;
 if(queue.track.requiresScrutineering===false)return [];
 if(!a||a.matchId!==matchId||a.status!=='racing'||a.entries.length!==2||a.entries.some(e=>e.mode!=='driver'||!['heads-up','bracket'].includes(e.format)))return [];
 if(meeting.timing.mode!=='driver'||Object.keys(meeting.lanes).length!==2)return [];
 text(raceId,'global race ID');timestamp(raceStartedAtMs,'race start');timestamp(verifiedAtMs,'verification time');
 if(verifiedAtMs<raceStartedAtMs||meeting.timingSpec.trackId!==queue.track.id||meeting.timingSpec.trackRevision!==queue.track.revision||Math.abs(meeting.timingSpec.finishM-queue.track.timedLengthM)>1e-9)throw new RangeError('Race/course mismatch');
 if(a.entries[0].accountId===a.entries[1].accountId||a.entries[0].plate===a.entries[1].plate||a.entries.some(e=>e.format!==a.entries[0].format)||meeting.timing.laneMode!==a.entries[0].format)throw new RangeError('Invalid paired race');
 const r=dragMeetingResult(meeting);
 if(!r.finalSlipReady)return [];
 const distanceMm=Math.round(meeting.timingSpec.finishM*1000);
 if(!Number.isSafeInteger(distanceMm)||distanceMm<=0)throw new RangeError('Invalid course distance');
 const rows=[];
 for(const e of a.entries){
  const laneId=a.assignments?.[e.accountId],lane=meeting.lanes[laneId],slip=r.slips.find(s=>s.laneId===laneId);
  if(!lane||!slip||slip.plate!==e.plate||slip.driverName!==e.driverName||lane.spec.plate!==e.plate)throw new RangeError('Race identity mismatch');
  // Require final legal finish and safety check. Losses qualify; DQ, crash,
  // breakout, missing timing or incomplete shutdown do not.
  if(!slip.finished||slip.dq||slip.crashed||slip.breakout||slip.kickOut||lane.car.phase!=='stopped'||lane.safetyOutcome?.dq!==false||
    !positive(slip.etS)||!positive(slip.trapMph)||!Number.isFinite(slip.rtS)||slip.rtS<0)continue;
  // Re-evaluate measured ET and MPH against inspected safety equipment,
  // even if an upstream result erroneously claims the pass was legal.
  if(evaluateTrackRun('driver',lane.safety,{etHundredths:Math.max(1,Math.floor(slip.etS*100+1e-9)),trapMph:slip.trapMph}).dq)continue;
  const model=modelCatalog.modelForVariant(lane.spec.build.vehicleId);
  if(!model)throw new RangeError('Vehicle variant has no canonical timing model');
  const finishClockS=meeting.timing.lanes[laneId].finish.clockS;
  if(!positive(finishClockS))throw new RangeError('Invalid finish clock');
  const finishAtMs=timestamp(raceStartedAtMs+Math.round(finishClockS*1000),'finish time');
  if(finishAtMs>verifiedAtMs||finishClockS>meeting.clockS+1e-9)throw new RangeError('Finish occurs after race verification');
  const driverName=cleanDriverName(e.driverName).name;
  if(driverName!==e.driverName)throw new RangeError('Invalid driver identity');
  const etMs=Math.round(slip.etS*1000),rtMs=Math.round(slip.rtS*1000);
  if(!Number.isSafeInteger(etMs)||etMs<=0||!Number.isSafeInteger(rtMs)||rtMs<0)throw new RangeError('Invalid slip precision');
  rows.push(Object.freeze({runId:JSON.stringify([raceId,laneId]),raceId,accountId:text(e.accountId,'driver account'),driverName,
   modelId:model.id,modelName:model.name,trackId:queue.track.id,trackRevision:queue.track.revision,distanceMm,
   etMs,rtMs,trapMph:slip.trapMph,finishAtMs,verifiedAtMs,won:r.winnerLaneId===laneId}));
 }
 return rows;
}
// Small immutable development journal, not a database. Use a globally
// unique run key and transactional insert in the live service. Replays
// must not create duplicate records; conflicting race IDs are rejected.
export function appendTimingRuns(journal,rows){
 const next=[...journal],ids=new Map(journal.map(row=>[row.runId,row]));
 for(const row of rows){
  const old=ids.get(row.runId);
  if(old){
   // Verification time can differ when the same verified result is replayed.
   const {verifiedAtMs:oldTime,...a}=old,{verifiedAtMs:newTime,...b}=row;
   if(JSON.stringify(a)!==JSON.stringify(b))throw new RangeError('Conflicting timing record');
   continue;
  }
  next.push(row);ids.set(row.runId,row);
 }
 return next;
}
// Each board is a ranking of DRIVERS, not spammed repeat passes. Pick
// their best qualifying ET within the requested period/model. Display and
// rank by thousandths; for equal ET the earlier recorded pass leads.
const compare=(a,b)=>a.etMs-b.etMs||a.finishAtMs-b.finishAtMs||lexical(a.runId,b.runId);
function bestDrivers(rows,max){
 const seen=new Set(),out=[];
 for(const row of [...rows].sort(compare)){
  if(seen.has(row.accountId))continue;
  seen.add(row.accountId);
  out.push({rank:out.length+1,driverName:row.driverName,modelId:row.modelId,modelName:row.modelName,
   etMs:row.etMs,rtMs:row.rtMs,trapMph:row.trapMph,trackId:row.trackId,finishAtMs:row.finishAtMs});
  if(out.length>=max)break;
 }
 return out;
}
export function timingBoothView(journal,{nowMs,distanceMm=QUARTER_MILE_MM,modelCatalog,modelId=null}){
 timestamp(nowMs,'board time');
 if(!Number.isSafeInteger(distanceMm)||distanceMm<=0)throw new RangeError('Invalid board distance');
 const model=modelId===null?null:modelCatalog.modelById(modelId);
 if(modelId!==null&&!model)throw new RangeError('Unknown car model');
 // Exact rolling 24h, not local calendar day. Include exact cutoff;
 // ignore future/unverified races. Never compare 1/8 mile with 1/4 mile.
 const current=journal.filter(r=>r.distanceMm===distanceMm&&r.finishAtMs<=nowMs&&r.verifiedAtMs<=nowMs);
 const recent=current.filter(r=>r.finishAtMs>=nowMs-TIMING_DAY_MS);
 const modelRows=model?current.filter(r=>r.modelId===model.id):[];
 return {distanceMm,asOfMs:nowMs,
  fastest24h:bestDrivers(recent,5),fastestAllTime:bestDrivers(current,3),
  models:modelCatalog.models.map(m=>({...m,worldRecord:bestDrivers(current.filter(r=>r.modelId===m.id),1)[0]??null})),
  selectedModel:model,modelStandings:bestDrivers(modelRows,10)};
}
