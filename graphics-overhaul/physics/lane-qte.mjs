// Development-only reaction assistance contract. No invisible wall,
// scripted spin or QTE grip bonus. A perfect reaction is an explicit
// owner-approved arcade exception: instant lateral/yaw stabilisation. The car dynamics solver
// supplies actual lateral position/velocity, yaw, yaw rate and acceleration.
// Coordinates: positive lateral/yaw/steering = track right viewed downtrack.
const finite=(x,label,min=-Infinity,max=Infinity)=>{
 if(!Number.isFinite(x)||x<min||x>max)throw new RangeError('Invalid '+label);
 return x;
};
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export const REACTION_DIRECTIONS=Object.freeze(['left','down','up','right']);
export const DEFAULT_RACE_REACTION_BUTTONS=Object.freeze({up:12,down:13,left:14,right:15});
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
 const position=finite(vehicle.lateralM,'lateral position')+finite(vehicle.lateralVelocityMps,'lateral velocity')*t+
  .5*finite(vehicle.lateralAccelerationMps2,'lateral acceleration')*t*t;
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
 return {hazardSide:earliest.side,direction:earliest.side==='left'?'right':'left',
  secondsToBoundary:seconds,urgent:seconds<=urgent,severity:clamp(1-seconds/horizon,0,1)};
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
export function createReactionCue(prompt,{seed,index,nowS,minTravelS,maxTravelS,targetLeadS,hitWindowS,perfectWindowS}){
 if(!prompt)return null;
 finite(nowS,'race clock',0);finite(minTravelS,'minimum cue travel',.01);
 finite(maxTravelS,'maximum cue travel',minTravelS);
 finite(targetLeadS,'boundary lead time',0);
 finite(hitWindowS,'hit window',.001);finite(perfectWindowS,'perfect window',0,hitWindowS);
 const available=finite(prompt.secondsToBoundary,'predicted boundary time',0)-targetLeadS;
 // The cue travels faster when the available reaction time falls. We do
 // not extend the car's real time-to-wall to guarantee a possible hit.
 const travelS=clamp(available,minTravelS,maxTravelS);
 return {index,direction:reactionDirection(seed,index),spawnS:nowS,targetS:nowS+travelS,
  expiresS:nowS+travelS+hitWindowS,hitWindowS,perfectWindowS,status:'pending'};
}
// Rendering only: the cue moves toward a fixed target at progress=1.
// Frame rate never decides the timing result, which uses the race clock.
export function reactionCueView(cue,nowS){
 if(!cue)return null;
 finite(nowS,'race clock',0);
 return {direction:cue.direction,progress:Math.max(0,(nowS-cue.spawnS)/(cue.targetS-cue.spawnS)),
  status:cue.status,expired:nowS>cue.expiresS};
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
 if(!cue||cue.status!=='pending'||nowS<cue.spawnS)return {cue,steering:0,instantRecovery:false,accepted:false};
 const deltaS=nowS-cue.targetS;
 let status='missed';
 if(direction===cue.direction&&Math.abs(deltaS)<=cue.hitWindowS+1e-10)
  status=Math.abs(deltaS)<=cue.perfectWindowS+1e-10?'perfect':'good';
 else if(direction!==cue.direction)status='wrong';
 else if(deltaS<0)status='early';
 // Recheck current danger at tap time. Normal good hits deliver a
 // limited physical steering command; the precisely timed perfect hit
 // requests instantaneous recovery instead. A stale cue is not a rescue.
 const accepted=status==='perfect'||status==='good';
 const stillRecoverable=latestPrompt!=null&&latestPrompt.secondsToBoundary>0;
 const steering=status==='good'&&stillRecoverable?(latestPrompt.direction==='left'?-1:latestPrompt.direction==='right'?1:0):0;
 return {cue:{...cue,status,deltaS},steering,instantRecovery:status==='perfect'&&stillRecoverable,accepted};
}
// Explicit arcade exception to the real-world physics: a perfect cue
// instantly straightens the car and removes its sideways/angular motion,
// but never changes down-track speed, lane position, damage, grip, tyre
// condition, timing or an already-recorded crash/DQ. The race manager
// must consume this once on the judged tick, after recording any existing
// boundary event and recalculating the current footprint.
export function applyPerfectReaction(track,vehicle,reaction,{active=false,collisionOccurred=false,disqualified=false}={}){
 if(!active||collisionOccurred||disqualified||reaction?.cue?.status!=='perfect'||reaction.instantRecovery!==true)
  return {vehicle:{...vehicle},recovered:false};
 const clearance=laneClearances(track,vehicle);
 if(clearance.leftM<=0||clearance.rightM<=0)return {vehicle:{...vehicle},recovered:false};
 // Even the straightened footprint must still fit within the lane.
 const recovered={...vehicle,yawRad:0,yawRateRadS:0,lateralVelocityMps:0,lateralAccelerationMps2:0};
 const straightClearance=laneClearances(track,recovered);
 if(straightClearance.leftM<=0||straightClearance.rightM<=0)return {vehicle:{...vehicle},recovered:false};
 return {vehicle:recovered,recovered:true};
}
