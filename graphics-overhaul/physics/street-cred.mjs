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
