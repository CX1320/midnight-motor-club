// Development-only reaction assistance contract. No invisible wall,
// scripted spin or QTE grip bonus. Graded reaction recovery is an explicit
// owner-approved arcade exception: lateral/yaw stabilisation. The car dynamics solver
// supplies actual lateral position/velocity, yaw, yaw rate and acceleration.
// Coordinates: positive lateral/yaw/steering = track right viewed downtrack.
const finite=(x,label,min=-Infinity,max=Infinity)=>{
 if(!Number.isFinite(x)||x<min||x>max)throw new RangeError('Invalid '+label);
 return x;
};
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export const REACTION_DIRECTIONS=Object.freeze(['left','down','up','right']);
export const DEFAULT_RACE_REACTION_BUTTONS=Object.freeze({up:12,down:13,left:14,right:15});
// Shared user-tuned offline reaction timing: more anticipation and a
// slower arrow at every difficulty, with wider grading windows.
export const MMC_REACTION_WARNING=Object.freeze({warningSeconds:1.8,urgentSeconds:.35});
export const MMC_REACTION_TIMING=Object.freeze({minTravelS:.65,maxTravelS:1.4,targetLeadS:.12,hitWindowS:.18,perfectWindowS:.05,greatWindowS:.11});
export const MMC_REACTION_DELAY_S=.22;
export const DEFAULT_RACE_REACTION_KEYS=Object.freeze({up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'});
// Four-direction QTE replaces direct left/right holds. The earlier
// left/right steering helper remains an internal physical command adapter;
// no arrow maps directly to real driving steering, throttle or braking.
// Both inputs cancel. Steering command is not a yaw change: pass through
// the future steering-angle, tyre lateral-force and yaw-inertia solver.
export function raceSteeringCommand({active=false,left=false,right=false}={}){
 return active?clamp(Number(Boolean(right))-Number(Boolean(left)),-1,1):0;
}
export function laneClearances(track,vehicle,t=0){
 finite(t,'prediction time',0,10);
 const left=finite(track.leftM,'left lane boundary'),right=finite(track.rightM,'right lane boundary');
 if(right<=left)throw new RangeError('Invalid lane bounds');
 const yaw=finite(vehicle.yawRad,'heading')+finite(vehicle.yawRateRadS,'yaw rate')*t;
 const cgPosition=finite(vehicle.lateralM,'lateral position')+finite(vehicle.lateralVelocityMps,'lateral velocity')*t+
  .5*finite(vehicle.lateralAccelerationMps2,'lateral acceleration')*t*t;
 const position=cgPosition+finite(vehicle.bodyCenterXFromCgM??0,'body centre x')*Math.sin(yaw)+finite(vehicle.bodyCenterYFromCgM??0,'body centre y')*Math.cos(yaw);
 const half=finite(vehicle.widthM,'body width',.001)/2*Math.abs(Math.cos(yaw))+
  finite(vehicle.lengthM,'body length',.001)/2*Math.abs(Math.sin(yaw));
 return {leftM:position-half-left,rightM:right-position-half,centerM:position};
}
// UI forecast only: constant acceleration / yaw-rate lookahead over a short
// horizon. A positive time estimate is not a guarantee of avoiding impact.
// A more severe real trajectory gives less time; it is never random.
export function laneCorrectionPrompt(track,vehicle,{active=false,warningSeconds,urgentSeconds}){
 if(!active)return null;
 const horizon=finite(warningSeconds,'warning horizon',.01,5),urgent=finite(urgentSeconds,'urgent horizon',.001,horizon);
 let previous=laneClearances(track,vehicle),previousTime=0;
 let earliest=null;
 function consider(side,time){
  if(!earliest||time<earliest.seconds)earliest={side,seconds:time};
 }
 for(const side of ['left','right'])if(previous[side+'M']<=0)consider(side,0);
 if(!earliest){
  // Sample the swept body, not just its centreline. Lookahead resolution
  // is a presentation estimate; actual contact uses the physics solver.
  const segments=64;
  for(let i=1;i<=segments;i++){
   const t=horizon*i/segments,next=laneClearances(track,vehicle,t);
   for(const side of ['left','right']){
    const x=previous[side+'M'],y=next[side+'M'];
    if(x>0&&y<=0)consider(side,previousTime+(t-previousTime)*x/(x-y));
   }
   if(earliest)break;
   previous=next;previousTime=t;
  }
 }
 if(!earliest)return null;
 const seconds=earliest.seconds;
 // A quiet, centred pass never creates a cue, regardless of speed. When a
 // hazard exists, observed yaw, lateral velocity/rate and time to the lane
 // boundary determine how much correction is needed.
 const speedMps=Math.abs(finite(vehicle.forwardSpeedMps??0,'forward speed'));
 const severity=clamp(1-seconds/horizon,0,1);
 const steeringDemand=clamp(Math.max(severity,Math.abs(vehicle.yawRad)/.35,Math.abs(vehicle.yawRateRadS)/1.5,Math.abs(vehicle.lateralVelocityMps)/5),0,1);
 return {speedMps,steeringDemand,hazardSide:earliest.side,direction:earliest.side==='left'?'right':'left',
  secondsToBoundary:seconds,urgent:seconds<=urgent,severity};
}
// QTE feedback can highlight correct input, but correctness does not
// alter tyre coefficients or teleport the car. Continued steering may
// make the forecast switch direction if the player overcorrects.
export function correctionFeedback(prompt,steering){
 finite(steering,'steering command',-1,1);
 if(!prompt)return null;
 const wanted=prompt.direction==='left'?-1:1;
 return {correct:steering*wanted>0,wrong:steering*wanted<0};
}

// A seeded uniform four-way cue, independent of the actual corrective
// steering direction. Randomness chooses the visual reaction input ONLY;
// it never determines when tyres lose grip or the vehicle becomes unstable.
export function reactionDirection(seed,index){
 finite(seed,'cue seed',0,4294967295);finite(index,'cue index',0,4294967295);
 if(!Number.isInteger(seed)||!Number.isInteger(index))throw new RangeError('Invalid cue sequence');
 let n=(seed+Math.imul(index+1,0x9e3779b9))>>>0;
 n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);n^=n>>>15;
 return REACTION_DIRECTIONS[(n>>>0)%4];
}
// Provisional gameplay tuning, not physical tyre data. Keep these adjustable
// independently of the measured physics and tune during Nick's playtests.
export const DEFAULT_REACTION_SETTLE=Object.freeze({perfect:1,great:.75,normal:.35,miss:0});
export function createReactionCue(prompt,{seed,index,nowS,minTravelS,maxTravelS,targetLeadS,hitWindowS,perfectWindowS,
 greatWindowS=(perfectWindowS+hitWindowS)/2,greatRecoveryFraction=DEFAULT_REACTION_SETTLE.great,normalRecoveryFraction=DEFAULT_REACTION_SETTLE.normal,speedAtMaxQteMps=90}){
 if(!prompt)return null;
 finite(nowS,'race clock',0);finite(minTravelS,'minimum cue travel',.01);
 finite(maxTravelS,'maximum cue travel',minTravelS);
 finite(targetLeadS,'boundary lead time',0);
 finite(hitWindowS,'hit window',.001);finite(perfectWindowS,'perfect window',0,hitWindowS);
 finite(greatWindowS,'great window',perfectWindowS,hitWindowS);
 if(perfectWindowS>=greatWindowS||greatWindowS>=hitWindowS)throw new RangeError('Reaction timing grades must have distinct windows');
 finite(normalRecoveryFraction,'normal settle amount',0,1);finite(greatRecoveryFraction,'great settle amount',0,1);
 if(normalRecoveryFraction<=0||greatRecoveryFraction<=normalRecoveryFraction||greatRecoveryFraction>=1)throw new RangeError('Reaction recovery grades must increase below perfect');
 const available=finite(prompt.secondsToBoundary,'predicted boundary time',0)-targetLeadS;
 // The cue travels faster when the available reaction time falls. We do
 // not extend the car's real time-to-wall to guarantee a possible hit.
 // Provisional game-timing tune. Speed OR demand reduces travel time.
 // Time to collision still caps the cue; physics never waits for the UI.
 const speed=finite(prompt.speedMps??0,'cue speed',0),speedFactor=clamp(speed/finite(speedAtMaxQteMps,'QTE maximum-speed reference',.001),0,1);
 const demand=finite(prompt.steeringDemand??0,'correction demand',0,1);
 const difficulty=1-(1-speedFactor)*(1-demand);
 const desiredTravelS=maxTravelS-(maxTravelS-minTravelS)*difficulty;
 const travelS=clamp(Math.min(available,desiredTravelS),minTravelS,maxTravelS);
 return {index,difficulty,travelS,direction:reactionDirection(seed,index),spawnS:nowS,targetS:nowS+travelS,
  expiresS:nowS+travelS+hitWindowS,hitWindowS,perfectWindowS,greatWindowS,greatRecoveryFraction,normalRecoveryFraction,status:'pending'};
}
// Rendering only: the cue moves toward a fixed target at progress=1.
// Frame rate never decides the timing result, which uses the race clock.
export function reactionCueView(cue,nowS){
 if(!cue)return null;
 finite(nowS,'race clock',0);
 return {direction:cue.direction,progress:Math.max(0,(nowS-cue.spawnS)/(cue.targetS-cue.spawnS)),
  status:cue.status,grade:cue.status==='pending'?null:['perfect','great','normal'].includes(cue.status)?cue.status:'miss',expired:nowS>cue.expiresS};
}
export function settleReactionCue(cue,nowS){
 if(!cue||cue.status!=='pending')return cue;
 finite(nowS,'race clock',0);
 return nowS>cue.expiresS?{...cue,status:'missed'}:cue;
}
// Accept fresh taps only. A held D-pad/key cannot hit the next cue. A
// wrong direction or out-of-window tap consumes this cue as a miss.
export function reactionPresses(previous={},current={}){
 return REACTION_DIRECTIONS.filter(d=>Boolean(current[d])&&!Boolean(previous[d]));
}
export function tapReactionCue(cue,{direction,nowS},latestPrompt){
 finite(nowS,'race clock',0);
 if(!REACTION_DIRECTIONS.includes(direction))throw new RangeError('Invalid cue direction');
 if(!cue||cue.status!=='pending'||nowS<cue.spawnS)return {cue,grade:null,recoveryFraction:0,instantRecovery:false,accepted:false};
 const deltaS=nowS-cue.targetS;
 let status='missed';
 if(direction===cue.direction&&Math.abs(deltaS)<=cue.hitWindowS+1e-10)
  status=Math.abs(deltaS)<=cue.perfectWindowS+1e-10?'perfect':Math.abs(deltaS)<=cue.greatWindowS+1e-10?'great':'normal';
 else if(direction!==cue.direction)status='wrong';
 else if(deltaS<0)status='early';
 // All successful grades settle present instability by different
 // amounts. A miss never adds a punitive yaw impulse. Timing success
 // cannot undo a recorded crash/DQ or fix the mechanical cause.
 const accepted=['perfect','great','normal'].includes(status);
 const stillRecoverable=latestPrompt!=null&&latestPrompt.secondsToBoundary>0;
 const grade=accepted?status:'miss';
 const fraction=grade==='perfect'?1:grade==='great'?cue.greatRecoveryFraction:grade==='normal'?cue.normalRecoveryFraction:0;
 const recoveryFraction=stillRecoverable?fraction:0;
 return {cue:{...cue,status,deltaS},grade,recoveryFraction,instantRecovery:recoveryFraction===1,accepted};
}
// One judged reaction reduces only the existing instability. No rewind,
// forward-speed change, positional correction, repair, grip enhancement,
// damage refund or reversal of a recorded boundary event. The caller
// records the returned consumed cue index in the race state, and supplies
// it on subsequent calls so repeated consumption cannot stack recovery.
export function applyReactionRecovery(track,vehicle,reaction,{active=false,collisionOccurred=false,disqualified=false,lastConsumedCueIndex=-1}={}){
 const result={vehicle:{...vehicle},recovered:false,consumedCueIndex:lastConsumedCueIndex};
 const cue=reaction?.cue;
 if(!cue||cue.status==='pending'||!Number.isInteger(cue.index)||cue.index<=lastConsumedCueIndex||!active)return result;
 result.consumedCueIndex=cue.index;
 if(collisionOccurred||disqualified||!reaction.accepted||!['perfect','great','normal'].includes(cue.status))return result;
 const expected=cue.status==='perfect'?1:cue.status==='great'?cue.greatRecoveryFraction:cue.normalRecoveryFraction;
 const fraction=finite(reaction.recoveryFraction,'settle amount',0,1);
 if(fraction===0)return result;
 if(fraction!==expected)throw new RangeError('Recovery must match cue grade');
 const clearance=laneClearances(track,vehicle);
 if(clearance.leftM<=0||clearance.rightM<=0)return result;
 const remaining=1-fraction;
 const recovered={...vehicle,yawRad:vehicle.yawRad*remaining,yawRateRadS:vehicle.yawRateRadS*remaining,
  lateralVelocityMps:vehicle.lateralVelocityMps*remaining,lateralAccelerationMps2:vehicle.lateralAccelerationMps2*remaining};
 const nextClearance=laneClearances(track,recovered);
 if(nextClearance.leftM<=0||nextClearance.rightM<=0)return result;
 return {vehicle:recovered,recovered:true,consumedCueIndex:cue.index};
}
