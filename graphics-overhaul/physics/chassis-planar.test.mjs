import assert from 'node:assert/strict';
import {WHEELS,tyreCombinedForce} from './tyre.mjs';
import {definePlanarChassis,initialPlanarChassis,wheelContactKinematics,stepPlanarChassis} from './chassis-planar.mjs';
import {defineRaceBoundaries,warningLane,initialBoundaryOutcome,evaluateRaceBoundaries} from './race-boundaries.mjs';
import {initialRaceStability,advanceRaceStability} from './race-stability.mjs';
import {laneCorrectionPrompt,createReactionCue} from './lane-qte.mjs';
const approx=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);
// Synthetic calibration only, not actual factory tyre data.
const same=[[0,1],[1000000,1]],profile={rollingRadiusM:.3,rollingResistanceCoefficient:.012,driveMu:[[0,0],[.1,1],[1,.7],[10,.6]],brakeMu:[[0,0],[.1,1],[1,.65],[10,.6]],
 loadFactor:same,pressureFactor:same,temperatureFactor:same,conditionFactor:[[0,.5],[1,1]],lateralMu:[[0,0],[.12,1],[1.57,.6]],
 lateralRetentionByAbsLongitudinalSlip:[[0,1],[.1,.8],[1,.2],[10,.1]],longitudinalRetentionByAbsSlipAngle:[[0,1],[.12,.85],[1.57,.2]]};
const wet={...profile,driveMu:[[0,0],[.1,.3],[1,.2],[10,.15]],brakeMu:[[0,0],[.1,.3],[1,.2],[10,.15]],lateralMu:[[0,0],[.12,.3],[1.57,.15]]};
const tyreSpec={reinforcement:'steel',minimumReferenceSpeedMps:.2,surfaces:{dry:{intact:profile,exposed:profile,failed:profile},wet:{intact:wet,exposed:wet,failed:wet}}};
const tyreState={condition:1,treadTempC:40};
const pure={surfaceId:'dry',normalLoadN:3000,gaugePressurePa:200000,vehicleSpeedMps:20,wheelOmega:20/.3,lateralVelocityMps:2};
const side=tyreCombinedForce(tyreSpec,tyreState,pure),combined=tyreCombinedForce(tyreSpec,tyreState,{...pure,wheelOmega:40/.3});
assert.ok(side.lateralForceN<0&&Math.abs(combined.lateralForceN)<Math.abs(side.lateralForceN)&&combined.longitudinalForceN>0);
assert.ok(combined.combinedUtilization<=1);
approx(tyreCombinedForce(tyreSpec,tyreState,{...pure,normalLoadN:0}).lateralForceN,0);
const corners=Object.fromEntries(WHEELS.map(w=>[w,{xM:w.startsWith('front')?1.2:-1.2,yM:w.endsWith('Left')?-.7:.7,tyreHalfWidthM:.1,wheelInertiaKgM2:1}]));
const car=definePlanarChassis({massKg:1200,yawInertiaKgM2:1500,widthM:1.7,lengthM:4,bodyCenterXFromCgM:0,bodyCenterYFromCgM:0,corners});
const contactInput=(s,opts={})=>({externalForceXN:0,externalForceYN:0,externalYawMomentNm:0,contacts:Object.fromEntries(WHEELS.map(w=>[w,{tyreSpec,tyreState,surfaceId:'dry',normalLoadN:3000,gaugePressurePa:200000,
 headingOffsetRad:0,freeWheelOmega:s.wheelOmega[w],...opts[w]}]))});
const init=initialPlanarChassis(car,{forwardSpeedMps:20,lateralVelocityMps:2,wheelOmega:Object.fromEntries(WHEELS.map(w=>[w,20/.3]))});
assert.ok(wheelContactKinematics(car,init,'frontLeft',0).lateralVelocityMps>0);
const energy=s=>.5*car.massKg*(s.forwardSpeedMps**2+s.lateralVelocityMps**2)+.5*car.yawInertiaKgM2*s.yawRateRadS**2+
 Object.values(s.wheelOmega).reduce((sum,v)=>sum+.5*v*v,0);
const result=stepPlanarChassis(car,init,contactInput(init),.005);
const dissipated=Object.values(result.contacts).reduce((sum,v)=>sum+v.frictionEnergyJ+v.rollingLossJ,0);
approx(energy(init)-energy(result.state),dissipated,1e-6);
assert.ok(result.state.lateralVelocityMps<init.lateralVelocityMps);
const launch=initialPlanarChassis(car,{forwardSpeedMps:4,wheelOmega:Object.fromEntries(WHEELS.map(w=>[w,4/.3]))});
const split=stepPlanarChassis(car,launch,contactInput(launch,{rearLeft:{surfaceId:'wet',freeWheelOmega:12/.3},rearRight:{freeWheelOmega:12/.3}}),.01);
assert.ok(split.state.yawRateRadS<0&&split.state.forwardSpeedMps>launch.forwardSpeedMps);
const track=defineRaceBoundaries({left:{kind:'wall',lateralM:-4},right:{kind:'grass',lateralM:4},centerlineM:0,assignedSide:'left'});
assert.deepEqual(warningLane(track),{leftM:-4,rightM:0});
const pose=(lateralM,yawRad=0)=>({...initialPlanarChassis(car,{lateralM,yawRad,forwardSpeedMps:20,lateralVelocityMps:2}),distanceM:50});
const clean=evaluateRaceBoundaries(track,car,pose(-2),pose(-1.9),initialBoundaryOutcome(),.01);
assert.equal(clean.state.disqualified,false);assert.equal(clean.state.crashed,false);
const touching=evaluateRaceBoundaries(track,car,pose(-2),pose(-.85),initialBoundaryOutcome(),.01);
assert.equal(touching.state.disqualified,false);
const dq=evaluateRaceBoundaries(track,car,pose(-2),pose(-.5),initialBoundaryOutcome(),.01);
assert.equal(dq.state.disqualified,true);assert.equal(dq.state.dqReason,'centerline');assert.equal(dq.rewardsAllowed,false);assert.equal(dq.state.crashed,false);
const wall=evaluateRaceBoundaries(track,car,pose(-2),pose(-3.6),initialBoundaryOutcome(),.01);
assert.equal(wall.state.crashed,true);assert.equal(wall.state.crash.kind,'wall');
const grass=evaluateRaceBoundaries(track,car,pose(-2),pose(3.5),initialBoundaryOutcome(),.01);
assert.equal(grass.state.disqualified,true);assert.equal(grass.state.crashed,true);assert.equal(grass.state.crash.kind,'grass');
assert.equal(grass.events[0].kind,'centerline');
const guest=evaluateRaceBoundaries(track,car,pose(-2),pose(-3.6),initialBoundaryOutcome(),.01,{mode:'guest'});
assert.equal(guest.state.crashed,true);assert.equal(guest.damageEnabled,false);assert.equal(guest.rewardsAllowed,false);
assert.equal(evaluateRaceBoundaries(track,car,pose(-2),pose(-2),dq.state,.01).state.disqualified,true);
// A swept rotating corner can hit centreline even when both endpoint
// poses (facing forwards and backwards) have clearance.
assert.equal(evaluateRaceBoundaries(track,car,pose(-1.2,0),pose(-1.2,Math.PI),initialBoundaryOutcome(),.01).state.disqualified,true);
const qteWarning={warningSeconds:1.5,urgentSeconds:.3},qteTiming={minTravelS:.15,maxTravelS:1.1,targetLeadS:.05,hitWindowS:.12,perfectWindowS:.04};
const low={...pose(-2),lateralVelocityMps:1,forwardSpeedMps:15};
const high={...low,forwardSpeedMps:70};
const stronger={...low,yawRateRadS:.35,lateralVelocityMps:1.4};
const makeCue=p=>createReactionCue(laneCorrectionPrompt(warningLane(track),p,{...qteWarning,active:true}),{...qteTiming,seed:10,index:0,nowS:1});
const slowCue=makeCue(low),fastCue=makeCue(high);assert.ok(slowCue&&fastCue&&fastCue.travelS<slowCue.travelS);
assert.ok(makeCue(stronger).travelS<slowCue.travelS);
const settings={active:true,mode:'driver',qteWarning,qteTiming,nextCueDelayS:.1,seed:12,heldDirections:{}};
// Stable passes at every tested speed produce zero cues, even at 200+ mph.
for(const speed of [0,5,30,70,100]){
 let st=initialRaceStability();
 for(let i=1;i<=100;i++){
  const p=initialPlanarChassis(car,{lateralM:-2,forwardSpeedMps:speed,distanceM:i*speed*.01});
  const event=advanceRaceStability(track,car,p,p,st,{...settings,nowS:i*.01},.01);
  assert.equal(event.state.cue,null);assert.equal(event.prompt,null);st=event.state;
 }
}
const started=advanceRaceStability(track,car,low,low,initialRaceStability(),{...settings,nowS:1},.01);
assert.ok(started.state.cue);
const hit=advanceRaceStability(track,car,low,low,started.state,{...settings,nowS:started.state.cue.targetS,heldDirections:{[started.state.cue.direction]:true}},.01);
assert.equal(hit.recovered,true);assert.equal(hit.vehicle.lateralVelocityMps,0);
assert.deepEqual(hit.state.streetCredEvents,[{id:'qte:0',kind:'perfect'}]);
assert.equal(hit.vehicle.forwardSpeedMps,low.forwardSpeedMps);assert.equal(hit.vehicle.lateralM,low.lateralM);
const tooLate=advanceRaceStability(track,car,low,pose(-.5),started.state,{...settings,nowS:started.state.cue.targetS,heldDirections:{[started.state.cue.direction]:true}},.01);
assert.equal(tooLate.state.boundary.disqualified,true);assert.equal(tooLate.recovered,false);
assert.deepEqual(tooLate.state.streetCredEvents,[{id:'dq',kind:'dq',reason:'centerline'}]);
const afterCrash=advanceRaceStability(track,car,pose(-.5),pose(3.5),tooLate.state,{...settings,nowS:3},.01);
assert.deepEqual(afterCrash.state.streetCredEvents,[{id:'dq',kind:'dq',reason:'centerline'},{id:'crash',kind:'crash',reason:'grass'}]);
const afterCrashAgain=advanceRaceStability(track,car,pose(3.5),pose(3.5),afterCrash.state,{...settings,nowS:4},.01);
assert.deepEqual(afterCrashAgain.state.streetCredEvents,afterCrash.state.streetCredEvents);
const guestCrash=advanceRaceStability(track,car,low,pose(-3.6),initialRaceStability(),{...settings,mode:'guest',nowS:1},.01);
assert.deepEqual(guestCrash.state.streetCredEvents,[]);
const all=advanceRaceStability(track,car,low,low,started.state,{...settings,nowS:started.state.cue.targetS,heldDirections:{up:true,down:true,left:true,right:true}},.01);
assert.equal(all.recovered,false);assert.equal(all.state.lastGrade,'miss');
assert.deepEqual(all.state.streetCredEvents,[{id:'qte:0',kind:'miss'}]);
const timedOut=advanceRaceStability(track,car,low,low,started.state,{...settings,nowS:started.state.cue.expiresS+.01},.01);
assert.deepEqual(timedOut.state.streetCredEvents,[{id:'qte:0',kind:'miss'}]);
const cool=initialPlanarChassis(car,{lateralM:-2,forwardSpeedMps:20});
const canceled=advanceRaceStability(track,car,low,cool,started.state,{...settings,nowS:started.state.cue.expiresS+.01},.01);
assert.deepEqual(canceled.state.streetCredEvents,[]);
for(const [grade,offset] of [['great',.06],['normal',.1]]){
 const judged=advanceRaceStability(track,car,low,low,started.state,{...settings,nowS:started.state.cue.targetS+offset,heldDirections:{[started.state.cue.direction]:true}},.01);
 assert.deepEqual(judged.state.streetCredEvents,[{id:'qte:0',kind:grade}]);
}
console.log('Chassis/track: combined tyre slip, passive contact energy, yaw from unequal traction, swept DQ/grass/wall, guest damage bypass, speed/demand QTE timings, clean passes no cues, judged boundary before recovery.');
