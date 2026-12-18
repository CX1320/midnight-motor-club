import assert from 'node:assert/strict';
import {MMC_REACTION_WARNING,MMC_REACTION_TIMING,MMC_REACTION_DELAY_S,createReactionCue,tapReactionCue,laneCorrectionPrompt} from './lane-qte.mjs';
import {reactionHudLayout,drawReactionHud} from './reaction-hud.mjs';
import {coastSteering} from './coast-recovery.mjs';
import {buildOfflineStarter} from './offline-starter-build.mjs';
import {initialRaceSimulation,advanceRaceSimulation} from './race-simulation.mjs';
import {advanceRaceStability,initialRaceStability} from './race-stability.mjs';
import {neutral} from './offline-race.mjs';

const w=1200,h=625,slow={secondsToBoundary:1.8,speedMps:0,steeringDemand:0},fast={secondsToBoundary:1.8,speedMps:90,steeringDemand:1},make=(p,index=0)=>createReactionCue(p,{...MMC_REACTION_TIMING,seed:3,index,nowS:2});
const a=make(slow),b=make(fast);assert.equal(a.travelS,1.4);assert.equal(b.travelS,.65);
assert.equal(a.hitWindowS,.18);assert.ok(b.travelS>.5,'even the fastest cue has more travel time than the old slowest');
assert.equal(tapReactionCue(a,{direction:a.direction,nowS:a.targetS},slow).grade,'perfect');assert.equal(tapReactionCue(a,{direction:a.direction,nowS:a.targetS+.10},slow).grade,'great');assert.equal(tapReactionCue(a,{direction:a.direction,nowS:a.targetS+.17},slow).grade,'normal');assert.equal(tapReactionCue(a,{direction:a.direction,nowS:a.targetS-.19},slow).grade,'miss');
for(const laneId of ['left','right'])for(const direction of ['up','down','left','right']){
 const cue={...a,direction},start=reactionHudLayout(cue,a.spawnS,laneId,w,h),mid=reactionHudLayout(cue,a.targetS,laneId,w,h),end=reactionHudLayout(cue,a.expiresS,laneId,w,h);
 assert.ok(laneId==='left'?start.right<=w/2:start.left>=w/2);
 assert.equal(start.x,start.start);assert.ok(!start.intoWindow);
 assert.ok(Math.abs(mid.target-mid.x)<1e-8&&mid.intoWindow&&mid.perfect);
 assert.ok(Math.abs(end.x-end.end)<1e-8);
 assert.equal(reactionHudLayout(cue,a.expiresS+.001,laneId,w,h),null);
 let arrows=0,rotations=0,colors=[];
 const ctx=new Proxy({rotate(){rotations++;},fill(){arrows++;},createLinearGradient(){return{addColorStop(p,c){colors.push(c);}};}},{get:(o,k)=>o[k]??(()=>{})});
 drawReactionHud(ctx,cue,a.targetS,laneId,w,h);assert.equal(rotations,1,'exactly one rotated direction arrow');assert.ok(colors.includes('#52ff98')||colors.includes('#5eff9d'));assert.ok(arrows>0);
 for(const short of [250,400,625,900]){const l=reactionHudLayout(cue,a.targetS,laneId,w,short);assert.ok(l.y-l.size*.68>=0&&l.y+l.size*.8<short);}
}
for(const modelId of ['01','02','03'])for(const laneId of ['left','right']){
 const p=buildOfflineStarter({modelId,transmission:'automatic',plate:'TST-001',laneId,mode:'guest'}),spec=p.spec,sign=laneId==='left'?1:-1,center=spec.lane.centerM,speed=20;
 const pose={distanceM:40,lateralM:center+sign*.42,forwardSpeedMps:speed,lateralVelocityMps:sign*.35,yawRad:sign*.025,yawRateRadS:sign*.06,wheelOmega:Object.fromEntries(Object.entries(spec.tyreDefinitions).map(([k,t])=>[k,speed/(t.referenceUnloadedRadiusM*.97)]))};
 const c=coastSteering(pose,spec.lane,{throttle:0,footBrake:0,handbrake:0},0,.01);
 assert.ok(c.active&&Math.sign(c.steerRad)===-sign);
 assert.equal(coastSteering(pose,spec.lane,{throttle:1},0,.01).steerRad,0);
 assert.equal(coastSteering({...pose,forwardSpeedMps:-2},spec.lane,{throttle:0},0,.01).steerRad,0);
 let s=initialRaceSimulation(spec,{...p.initial,gear:2,pose}),qteFrames=0,previous=s.launch.planar.lateralM;
 for(let i=0;i<25;i++){
  s=advanceRaceSimulation(spec,s,{...neutral(),throttle:0,footBrake:0,clutchPedal:0},.1);
  if(s.stability.cue)qteFrames++;
  assert.equal(s.phase,'running');assert.ok(Math.abs(s.launch.planar.lateralM-previous)<.25,'physical movement, never a teleport');previous=s.launch.planar.lateralM;
 }
 const err=Math.abs(s.launch.planar.lateralM-center);
 assert.ok(err<.05,'recover toward centre, then return to throttle');
 assert.ok(Math.abs(s.launch.planar.yawRad)<.015);
 assert.equal(qteFrames,0,'recoverable lift does not demand QTE');
 for(let i=0;i<5;i++)s=advanceRaceSimulation(spec,s,{...neutral(),throttle:1,footBrake:0,clutchPedal:0},.1);
 assert.equal(s.phase,'running');assert.ok(Math.abs(s.coastSteerRad)<.0001,'steering unwinds when power returns');
 console.log(modelId,laneId,'lift-to-centre error after 2.5 s',err.toFixed(4),'m; QTE frames',qteFrames,'; back on throttle');
 // An imminent crossing may not be hidden by coast grace or undone by QTE.
 const chassis=spec.launch.chassis,prev={...pose,lateralM:center+sign*.7,yawRad:sign*.035,yawRateRadS:sign*.07,lateralVelocityMps:sign*2.5,lateralAccelerationMps2:0,widthM:chassis.widthM,lengthM:chassis.lengthM,bodyCenterXFromCgM:chassis.bodyCenterXFromCgM,bodyCenterYFromCgM:chassis.bodyCenterYFromCgM};
 const next={...prev,distanceM:prev.distanceM+.01*speed,lateralM:prev.lateralM+sign*.025};
 const outcome=advanceRaceStability(spec.boundaries,chassis,prev,next,initialRaceStability(),{mode:'guest',active:true,nowS:1,nextCueDelayS:MMC_REACTION_DELAY_S,heldDirections:{},coastRecovering:true,qteWarning:MMC_REACTION_WARNING,qteTiming:MMC_REACTION_TIMING,seed:1},.01);
 assert.ok(outcome.state.cue||outcome.state.boundary.disqualified||outcome.state.boundary.crashed,'urgent drift bypasses lift grace');
}
console.log('Shared slower QTE, lane-local single luminous arrow, grading and genuine tyre-driven coasting recovery passed.');
