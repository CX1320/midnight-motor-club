// Development-only steering assistance UI contract. No automatic steering,
// invisible wall, scripted spin or QTE grip bonus. The car dynamics solver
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
 if(!cue||cue.status!=='pending'||nowS<cue.spawnS)return {cue,steering:0,accepted:false};
 const deltaS=nowS-cue.targetS;
 let status='missed';
 if(direction===cue.direction&&Math.abs(deltaS)<=cue.hitWindowS+1e-10)
  status=Math.abs(deltaS)<=cue.perfectWindowS+1e-10?'perfect':'good';
 else if(direction!==cue.direction)status='wrong';
 else if(deltaS<0)status='early';
 // Recheck actual predicted trajectory at tap time. Successful reaction
 // allows a calibrated, finite steering pulse toward the current safe
 // direction. Steering is an input to real tyre forces, not a guarantee.
 const accepted=status==='perfect'||status==='good';
 const steering=accepted&&latestPrompt?(latestPrompt.direction==='left'?-1:latestPrompt.direction==='right'?1:0):0;
 return {cue:{...cue,status,deltaS},steering,accepted};
}
