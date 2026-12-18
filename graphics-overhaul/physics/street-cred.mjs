// Development-only SC event ledger. This is independent of mechanical
// recovery and the final account transaction. Exact SC deductions are an
// economy policy, not physics. Do not award or deduct account points here.
const grades=['perfect','great','normal','miss'];
const penaltyKinds=['great','normal','miss','dq','crash'];
export function initialStreetCredRun(){return [];}
export function recordStreetCredEvent(previous,{mode,kind,cueIndex,reason=null}){
 if(!Array.isArray(previous)||!['driver','guest'].includes(mode))throw new RangeError('Invalid SC run');
 let event;
 if(kind==='qte'){
  if(!grades.includes(reason)||!Number.isSafeInteger(cueIndex)||cueIndex<0)throw new RangeError('Invalid SC QTE grade');
  event={id:'qte:'+cueIndex,kind:reason};
 }else if(kind==='dq'||kind==='crash'){
  if(typeof reason!=='string'||!reason)throw new RangeError('Invalid SC result reason');
  // One penalty for each result type per pass. Multiple DQ rules, or
  // multiple impacts in the same crash, do not multiply that deduction.
  event={id:kind,kind,reason};
 }else throw new RangeError('Invalid SC event type');
 // Practice passes do not affect account progression; perfect hits
 // preserve SC rather than giving a bonus. Do record the cue identity
 // for idempotence, even for perfect hits.
 if(mode==='guest'||previous.some(v=>v.id===event.id))return previous;
 return [...previous,event];
}
// Only called with an explicitly configured economy policy. No guessed
// production scores or starting balance. A perfect event is always free.
export function streetCredLoss(events,penalties){
 for(const kind of penaltyKinds){
  if(!Number.isSafeInteger(penalties?.[kind])||penalties[kind]<=0)throw new RangeError('Missing positive SC penalty: '+kind);
 }
 const ids=new Set();let total=0;
 for(const event of events){
  if(!event||typeof event.id!=='string'||(!penaltyKinds.includes(event.kind)&&event.kind!=='perfect'))throw new RangeError('Invalid SC event');
  if(ids.has(event.id))continue;
  ids.add(event.id);
  if(event.kind!=='perfect')total+=penalties[event.kind];
  if(!Number.isSafeInteger(total))throw new RangeError('SC loss overflow');
 }
 return total;
}

// Development rating economy; separate from cash bets and driving mistakes.
// Use ONLY verified pre-race ratings, not player-supplied balances. A loser
// risks a percentage of their own rating scaled by opponent strength.
// Equal ratings use the configured percentage; the factor approaches 2
// for a very favoured driver and 0 for a very large underdog.
export const STREET_CRED_START=0;
export const STREET_CRED_BASE_PERCENT=1;
const checkedRating=x=>{
 if(!Number.isSafeInteger(x)||x<0)throw new RangeError('Invalid SC rating');
 return x;
};
export function streetCredStake(rating,opponentRating,{basePercent=STREET_CRED_BASE_PERCENT}={}){
 checkedRating(rating);checkedRating(opponentRating);
 if(!Number.isFinite(basePercent)||basePercent<=0||basePercent>50)throw new RangeError('Invalid SC stake percentage');
 if(rating===0)return 0;
 const relative=2/(1+opponentRating/rating);
 return Math.min(rating,Math.max(1,Math.round(rating*(basePercent/100)*relative)));
}
// Valid wins use the opponent's stake. A DQ counts as a loss, both DQs
// permit both deductions but no winner credit. A genuine tie transfers none.
// A server must apply all changes in one verified, idempotent transaction.
export function quotedStreetCredMatch({mode,drivers,minimumWin=1,basePercent=STREET_CRED_BASE_PERCENT}){
 if(!['driver','guest'].includes(mode)||!Array.isArray(drivers)||drivers.length!==(mode==='guest'?1:2))throw new RangeError('Invalid SC match');
 if(!Number.isSafeInteger(minimumWin)||minimumWin<0||minimumWin>1)throw new RangeError('Invalid minimum SC win');
 for(const d of drivers){
  if(typeof d.accountId!=='string'||!d.accountId.trim())throw new RangeError('Invalid SC driver');
  checkedRating(d.rating);
 }
 if(new Set(drivers.map(d=>d.accountId)).size!==drivers.length)throw new RangeError('Duplicate SC driver');
 if(mode==='guest')return drivers.map(d=>({accountId:d.accountId,before:d.rating,change:0,after:d.rating}));
 const [a,b]=drivers,types=drivers.map(d=>d.outcome).sort().join(',');
 if(!['loss,win','loss,loss','tie,tie'].includes(types))throw new RangeError('Invalid SC match outcome');
 return [[a,b],[b,a]].map(([d,o])=>{
  const change=(d.outcome==='loss'?-streetCredStake(d.rating,o.rating,{basePercent}):d.outcome==='win'?Math.max(minimumWin,streetCredStake(o.rating,d.rating,{basePercent})):0)||0;
  return {accountId:d.accountId,before:d.rating,change,after:checkedRating(d.rating+change)};
 });
}
// Missed call is a loss quote only for absent drivers; the ready driver
// receives no points. No actual race result or cash/EXP reward is produced.
export function quotedMissedCallStreetCred({drivers,basePercent=STREET_CRED_BASE_PERCENT}){
 if(!Array.isArray(drivers)||drivers.length!==2||new Set(drivers.map(d=>d.accountId)).size!==2||!drivers.some(d=>d.missedCall===true))throw new RangeError('Invalid missed call drivers');
 for(const d of drivers){
  if(typeof d.accountId!=='string'||!d.accountId.trim()||typeof d.missedCall!=='boolean')throw new RangeError('Invalid missed call driver');
  checkedRating(d.rating);
 }
 return [[drivers[0],drivers[1]],[drivers[1],drivers[0]]].map(([d,o])=>{
  const change=(d.missedCall?-streetCredStake(d.rating,o.rating,{basePercent}):0)||0;
  return {accountId:d.accountId,before:d.rating,change,after:checkedRating(d.rating+change)};
 });
}

// Owner-approved driving penalties, applied to the pre-race SC and kept
// separate from the result stake. Use half-percent increments exactly as
// numbers; round the combined debit once, not each individual arrow.
export const STREET_CRED_DRIVING_PERCENT=Object.freeze({great:.5,normal:1,miss:2,dq:5,crash:10});
export function streetCredPercentageLoss(events,startingRating,percentages=STREET_CRED_DRIVING_PERCENT){
 checkedRating(startingRating);
 if(!Array.isArray(events))throw new RangeError('Invalid SC events');
 for(const kind of penaltyKinds){
  if(!Number.isFinite(percentages?.[kind])||percentages[kind]<=0||percentages[kind]>100)throw new RangeError('Missing valid SC percentage: '+kind);
 }
 const seen=new Map();let percent=0;
 for(const event of events){
  if(!event||typeof event.id!=='string'||!event.id||(!penaltyKinds.includes(event.kind)&&event.kind!=='perfect'))throw new RangeError('Invalid SC event');
  if(seen.has(event.id)){
   if(seen.get(event.id)!==event.kind)throw new RangeError('Conflicting SC event');
   continue;
  }
  seen.set(event.id,event.kind);
  if(event.kind!=='perfect')percent=Math.min(100,percent+percentages[event.kind]);
 }
 if(startingRating===0||percent===0)return 0;
 return Math.min(startingRating,Math.max(1,Math.round(startingRating*(percent/100))));
}
// Settlement quote only: apply the result and the driving deduction in
// one transaction with the original confirmed rating, no negative SC.
// Guests are entirely exempt; they never contribute SC events or gain.
export function quotedStreetCredSettlement({mode,drivers,basePercent=STREET_CRED_BASE_PERCENT,percentages=STREET_CRED_DRIVING_PERCENT}){
 const match=quotedStreetCredMatch({mode,drivers,basePercent});
 return match.map((q,i)=>{
  const drivingPenalty=mode==='guest'?0:Math.min(q.after,streetCredPercentageLoss(drivers[i].events,q.before,percentages));
  return {...q,matchChange:q.change,drivingPenalty,change:(q.after-drivingPenalty)-q.before,after:q.after-drivingPenalty};
 });
}
