// Separate multiplayer conduct ledger. Ordinary losses, QTE mistakes,
// mechanical failures, DQs and accidental crashes are never conduct strikes.
// Client reports are evidence for review, not proof or automatic punishment.
const reviewedKinds=['intentional-disconnect','intentional-wreck','chat-abuse'];
const text=(value,label)=>{if(typeof value!=='string'||!value.trim())throw new RangeError('Missing '+label);return value;};
const timestamp=t=>{if(!Number.isSafeInteger(t)||t<0)throw new RangeError('Invalid trusted timestamp');return t;};
export function initialDriverConduct(){return {incidents:[],suspensions:[]};}
export function recordConductIncident(state,{incidentId,kind,source,evidenceId,atMs}){
 text(incidentId,'incident ID');text(evidenceId,'evidence ID');timestamp(atMs);
 if(!(kind==='missed-race-call'&&source==='coordinator-verified')&&!(reviewedKinds.includes(kind)&&source==='moderation-reviewed'))throw new RangeError('Verified conduct evidence required');
 const event={incidentId,kind,source,evidenceId,atMs};
 const prior=state.incidents.find(i=>i.incidentId===incidentId);
 if(prior){
  if(JSON.stringify(prior)!==JSON.stringify(event))throw new RangeError('Conflicting conduct incident');
  return state;
 }
 return {...state,incidents:[...state.incidents,event]};
}
// No guessed automatic ban length: a reviewed administrative decision
// may explicitly suspend a driver's multiplayer access. Solo unaffected.
export function issueConductSuspension(state,{suspensionId,source,incidentId,fromMs,untilMs}){
 text(suspensionId,'suspension ID');timestamp(fromMs);timestamp(untilMs);
 if(source!=='moderation-reviewed'||untilMs<=fromMs||!state.incidents.some(e=>e.incidentId===incidentId))throw new RangeError('Verified suspension decision required');
 const suspension={suspensionId,incidentId,fromMs,untilMs};
 const prior=state.suspensions.find(s=>s.suspensionId===suspensionId);
 if(prior){
  if(JSON.stringify(prior)!==JSON.stringify(suspension))throw new RangeError('Conflicting suspension');
  return state;
 }
 return {...state,suspensions:[...state.suspensions,suspension]};
}
export function conductAdmission(state,{nowMs,mode}){
 timestamp(nowMs);
 if(!['guest','driver'].includes(mode))throw new RangeError('Invalid entry mode');
 const untilMs=mode==='guest'?0:Math.max(0,...state.suspensions.filter(s=>nowMs>=s.fromMs&&nowMs<s.untilMs).map(s=>s.untilMs));
 return {allowed:untilMs===0,suspendedUntilMs:untilMs||null};
}
