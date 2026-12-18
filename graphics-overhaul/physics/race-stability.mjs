// Development-only race tick bridge. Authoritative movement/boundaries
// first, then reaction judgement. No cue is generated on a stable pass,
// even at high speed. One rising-edge tap per cue; no direct steering.
import {initialBoundaryOutcome,evaluateRaceBoundaries,warningLane} from './race-boundaries.mjs';
import {laneCorrectionPrompt,createReactionCue,settleReactionCue,reactionPresses,tapReactionCue,applyReactionRecovery} from './lane-qte.mjs';
import {initialStreetCredRun,recordStreetCredEvent} from './street-cred.mjs';
export function initialRaceStability(){
 return {boundary:initialBoundaryOutcome(),cue:null,nextIndex:0,lastConsumedCueIndex:-1,lastGrade:null,nextCueAfterS:0,heldDirections:{},streetCredEvents:initialStreetCredRun()};
}
export function advanceRaceStability(boundaries,chassis,previousPose,nextPose,previous,input,dt){
 const nowS=input.nowS;if(!Number.isFinite(nowS)||nowS<0)throw new RangeError('Invalid race clock');
 const delay=input.nextCueDelayS;if(!Number.isFinite(delay)||delay<0)throw new RangeError('Invalid cue interval');
 const evaluated=evaluateRaceBoundaries(boundaries,chassis,previousPose,nextPose,previous.boundary,dt,{mode:input.mode});
 const heldDirections={...input.heldDirections},presses=reactionPresses(previous.heldDirections,heldDirections);
 const state={...previous,boundary:evaluated.state,heldDirections};
 // The ledger records only newly adjudicated outcomes. Other race DQ
 // rules can use the same recorder when integrated (red light, tech, etc.).
 const record=(kind,reason,cueIndex)=>{state.streetCredEvents=recordStreetCredEvent(state.streetCredEvents,{mode:input.mode??'driver',kind,reason,cueIndex});};
 for(const event of evaluated.events)record(event.kind==='centerline'?'dq':'crash',event.kind);
 let vehicle={...nextPose},recovered=false;
 if(evaluated.state.crashed||evaluated.state.disqualified||!input.active){
  state.cue=null;
  return {state,vehicle,prompt:null,recovered,events:evaluated.events,rewardsAllowed:evaluated.rewardsAllowed,damageEnabled:evaluated.damageEnabled};
 }
 const lane=warningLane(boundaries);
 const prompt=laneCorrectionPrompt(lane,vehicle,{...input.qteWarning,active:true});
 if(!prompt){
  // The underlying car recovered without needing a press. No compulsory
  // reaction, no missed penalty, and no cue carried into a clean pass.
  state.cue=null;state.lastGrade=null;
  return {state,vehicle,prompt:null,recovered,events:evaluated.events,rewardsAllowed:evaluated.rewardsAllowed,damageEnabled:evaluated.damageEnabled};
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
  state.cue=createReactionCue(prompt,{...input.qteTiming,seed:input.seed,index:state.nextIndex++,nowS});
  state.lastGrade=null;
 }
 return {state,vehicle,prompt,recovered,events:evaluated.events,rewardsAllowed:evaluated.rewardsAllowed,damageEnabled:evaluated.damageEnabled};
}
