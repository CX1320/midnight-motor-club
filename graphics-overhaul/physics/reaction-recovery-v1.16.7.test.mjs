import {coastSteering} from './coast-recovery.mjs';
import assert from 'node:assert/strict';
import {MMC_REACTION_WARNING,MMC_REACTION_TIMING,MMC_REACTION_DELAY_S,createReactionCue,tapReactionCue,laneCorrectionPrompt} from './lane-qte.mjs';
import {reactionHudLayout,drawReactionHud,drawReactionGrade} from './reaction-hud-v1.16.7.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.7.mjs';
import {advanceRaceStability,initialRaceStability} from './race-stability-v1.16.7.mjs';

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
 // An imminent crossing may not be hidden by coast grace or undone by QTE.
 const chassis=spec.launch.chassis,prev={...pose,lateralM:center+sign*.7,yawRad:sign*.035,yawRateRadS:sign*.07,lateralVelocityMps:sign*2.5,lateralAccelerationMps2:0,widthM:chassis.widthM,lengthM:chassis.lengthM,bodyCenterXFromCgM:chassis.bodyCenterXFromCgM,bodyCenterYFromCgM:chassis.bodyCenterYFromCgM};
 const next={...prev,distanceM:prev.distanceM+.01*speed,lateralM:prev.lateralM+sign*.025};
 const outcome=advanceRaceStability(spec.boundaries,chassis,prev,next,initialRaceStability(),{mode:'guest',active:true,nowS:1,nextCueDelayS:MMC_REACTION_DELAY_S,heldDirections:{},coastRecovering:true,qteWarning:MMC_REACTION_WARNING,qteTiming:MMC_REACTION_TIMING,seed:1},.01);
 const cue=outcome.state.cue;
 assert(cue);
 for(const [delta,grade,press] of [[0,'perfect',1],[.085,'great',1],[-.14,'normal',1],[-.3,'miss',1],[0,'miss',2],[.28,'miss',0]]){
  const nowS=cue.targetS+delta;
  const heldDirections=press===0?{}:press===1?{[cue.direction]:true}:{up:true,right:true};
  const inputs={mode:'guest',active:true,nowS,nextCueDelayS:MMC_REACTION_DELAY_S,heldDirections,qteWarning:MMC_REACTION_WARNING,qteTiming:MMC_REACTION_TIMING,seed:1};
  const {state}=advanceRaceStability(spec.boundaries,chassis,prev,next,outcome.state,inputs,.01);
  assert.deepEqual(state.lastReaction,{grade,index:cue.index,atS:nowS});
  const after=advanceRaceStability(spec.boundaries,chassis,prev,next,state,{...inputs,nowS:nowS+.02},.01).state;
  assert.deepEqual(after.lastReaction,state.lastReaction);
  const drawn=[],ctx={globalAlpha:1,save(){},restore(){},strokeText(){},fillText(...args){drawn.push(args)}};
  drawReactionGrade(ctx,state.lastReaction,nowS+.1,laneId,1280,800);
  drawReactionGrade(ctx,state.lastReaction,nowS+1,laneId,1280,800);
  drawReactionGrade(ctx,null,nowS,laneId,1280,800);
  assert.deepEqual(drawn,[[grade.toUpperCase(),laneId==='left'?320:960,136,486.4]]);
 }
}
console.log('Reaction grades for both lanes, rapid recovery, wrong input, early input, expiry and fade passed.');
