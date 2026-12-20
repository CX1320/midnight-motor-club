// Development-only race tick bridge. Authoritative movement/boundaries
// first, then reaction judgement. No cue is generated on a stable pass,
// even at high speed. One rising-edge tap per cue; no direct steering.
import {initialBoundaryOutcome,evaluateRaceBoundaries,warningLane} from './race-boundaries.mjs';
import {laneCorrectionPrompt,createReactionCue,settleReactionCue,reactionPresses,tapReactionCue,applyReactionRecovery} from './lane-qte.mjs';
import {initialStreetCredRun,recordStreetCredEvent} from './street-cred.mjs';
import {resolveCrashImpact} from './impact-mechanics.mjs';
import {initialComponentDamage,applyImpactDamage} from './component-damage.mjs';
export function initialRaceStability({damageManifest,componentConditions}={}){
 return {boundary:initialBoundaryOutcome(),cue:null,nextIndex:0,lastConsumedCueIndex:-1,lastGrade:null,lastReaction:null,nextCueAfterS:0,coastGraceUntilS:null,heldDirections:{},streetCredEvents:initialStreetCredRun(),componentDamage:damageManifest?initialComponentDamage(damageManifest,componentConditions):null};
}
export function advanceRaceStability(boundaries,chassis,previousPose,nextPose,previous,input,dt){
 const nowS=input.nowS;if(!Number.isFinite(nowS)||nowS<0)throw new RangeError('Invalid race clock');
 const delay=input.nextCueDelayS;if(!Number.isFinite(delay)||delay<0)throw new RangeError('Invalid cue interval');
 const evaluated=evaluateRaceBoundaries(boundaries,chassis,previousPose,nextPose,previous.boundary,dt,{mode:input.mode});
 const heldDirections=input.evaluateCue===false?previous.heldDirections:{...input.heldDirections},presses=reactionPresses(previous.heldDirections,heldDirections);
 const state={...previous,boundary:evaluated.state,heldDirections};
 // The ledger records only newly adjudicated outcomes. Other race DQ
 // rules can use the same recorder when integrated (red light, tech, etc.).
 const record=(kind,reason,cueIndex)=>{
  // Perfect recovery can clear the cue and lastGrade on the next physics
  // tick, before a single display frame. Retain the judgement separately.
  if(kind==='qte')state.lastReaction={grade:reason,index:cueIndex,atS:nowS};
  state.streetCredEvents=recordStreetCredEvent(state.streetCredEvents,{mode:input.mode??'driver',kind,reason,cueIndex});};
 for(const event of evaluated.events)record(event.kind==='centerline'?'dq':'crash',event.kind);
 let vehicle={...nextPose},recovered=false,impact=null;
 const crash=evaluated.events.find(e=>e.kind!=='centerline');
 // Optional calibrated impact path in development. Actual race integration
 // must continue remaining time from the contact pose, not pre-impact end.
 if(crash&&(crash.kind==='grass'||input.impactSurfaces?.[crash.side])){
  impact=resolveCrashImpact(chassis,previousPose,nextPose,crash,input.impactSurfaces?.[crash.side]);
  vehicle=impact.vehicle;
  if(input.damageManifest&&state.componentDamage&&!impact.needsOffTrackSurfaceResponse){
   state.componentDamage=applyImpactDamage(input.damageManifest,state.componentDamage,{id:'crash:first',zone:impact.region,
    absorbedEnergyJ:impact.vehicleAbsorbedEnergyJ,mode:input.mode??'driver',cause:crash.kind});
  }
 }
 if(evaluated.state.crashed||evaluated.state.disqualified||!input.active){
  state.cue=null;
  return {state,vehicle,prompt:null,recovered,impact,events:evaluated.events,rewardsAllowed:evaluated.rewardsAllowed,damageEnabled:evaluated.damageEnabled};
 }
 if(input.evaluateCue===false)return {state,vehicle,prompt:null,recovered,impact,events:evaluated.events,rewardsAllowed:evaluated.rewardsAllowed,damageEnabled:evaluated.damageEnabled};
 const lane=warningLane(boundaries);
 const prompt=laneCorrectionPrompt(lane,vehicle,{...input.qteWarning,active:true});
 if(!prompt){
  // The underlying car recovered without needing a press. No compulsory
  // reaction, no missed penalty, and no cue carried into a clean pass.
  state.cue=null;state.lastGrade=null;state.coastGraceUntilS=null;
  return {state,vehicle,prompt:null,recovered,impact,events:evaluated.events,rewardsAllowed:evaluated.rewardsAllowed,damageEnabled:evaluated.damageEnabled};
 }
 if(state.cue){
  let judged=settleReactionCue(state.cue,nowS);
  if(judged.status!=='pending'){
   record('qte','miss',judged.index);state.lastGrade='miss';state.lastConsumedCueIndex=judged.index;state.cue=null;state.nextCueAfterS=nowS+delay;
  }else if(presses.length){
   // Pressing all four at once does not auto-hit the requested arrow.
   const result=presses.length===1?tapReactionCue(judged,{direction:presses[0],nowS},prompt):
    {cue:{...judged,status:'wrong'},grade:'miss',accepted:false,recoveryFraction:0};
   if(result.cue.status!=='pending'){
    const outcome=applyReactionRecovery(lane,vehicle,result,{active:true,collisionOccurred:evaluated.state.crashed,disqualified:evaluated.state.disqualified,lastConsumedCueIndex:state.lastConsumedCueIndex});
    state.lastConsumedCueIndex=outcome.consumedCueIndex;vehicle=outcome.vehicle;recovered=outcome.recovered;
    record('qte',result.grade,judged.index);state.lastGrade=result.grade;state.cue=null;state.nextCueAfterS=nowS+delay;
   }
  }
 }else if(nowS>=state.nextCueAfterS){
  // Give a driver who lifted a brief opportunity to regain grip BEFORE
  // spawning the cue. A worsening/imminent hazard bypasses the grace
  // period, and an already-active cue is judged normally.
  if(input.coastRecovering===true){
   // A single instantaneous acceleration sample is especially noisy while
   // steering tyres are taking a set. Check the actual rates as well before
   // interrupting a clearly inward-moving car with a reaction cue.
   const ratePrompt=laneCorrectionPrompt(lane,{...vehicle,lateralAccelerationMps2:0},{active:true,warningSeconds:1.05,urgentSeconds:.35});
   const enoughRoom=!ratePrompt||ratePrompt.secondsToBoundary>.8;
   const offset=vehicle.lateralM-(lane.leftM+lane.rightM)/2;
   const inward=offset*vehicle.lateralVelocityMps<=0&&offset*Math.sin(vehicle.yawRad)<=0;
   if(state.coastGraceUntilS==null)state.coastGraceUntilS=nowS+.5;
   if(enoughRoom&&(nowS<state.coastGraceUntilS||inward))return {state,vehicle,prompt,recovered,impact,events:evaluated.events,rewardsAllowed:evaluated.rewardsAllowed,damageEnabled:evaluated.damageEnabled};
  }
  state.cue=createReactionCue(prompt,{...input.qteTiming,seed:input.seed,index:state.nextIndex++,nowS});
  state.lastGrade=null;
 }
 return {state,vehicle,prompt,recovered,impact,events:evaluated.events,rewardsAllowed:evaluated.rewardsAllowed,damageEnabled:evaluated.damageEnabled};
}
