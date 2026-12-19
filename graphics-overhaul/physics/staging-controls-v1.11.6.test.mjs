import assert from 'node:assert/strict';
import {createOfflineRace} from './offline-race-v1.11.6.mjs';

function session(modelId,transmission){
 const race=createOfflineRace({player:{modelId,transmission,plate:'TST-123'},mode:'guest',randomUnit:0});
 return (controls={},duration=.05)=>{
  const lane=race.advance({footBrake:0,clutchPedal:0,throttle:0,...controls},duration).lanes[0];
  assert(lane.engineRunning,modelId+' '+transmission+' stalled');
  return lane;
 };
}

for(const id of ['01','02','03']){
 const step=session(id,'manual');
 step({upshift:true,footBrake:1,clutchPedal:1},.15);
 let lane=step({footBrake:1},.25);
 assert.equal(lane.gear,1);
 for(let i=0;i<100&&!lane.tree.stage;i++)lane=step({throttle:lane.speedMps<.32?.32:.12});
 assert(lane.tree.stage);
 // Let the wheel move several centimetres into the beam before braking.
 step({throttle:.12},.08);
 for(let i=0;i<90&&!lane.tree.green;i++){
  lane=step({footBrake:1},.1);
  assert(lane.tree.stage);
 }
 assert(lane.tree.green);
 for(let i=0;i<18;i++)lane=step({throttle:1});
 assert(lane.slip.rtS!==null&&!lane.tree.red&&lane.speedMps>1);
 assert.equal(step({selectReverse:true}).pendingRange,null);
 console.log(id,'manual held in gear through green and launched');
 for(const transmission of ['manual','automatic']){
  const tick=session(id,transmission);
  let car=tick({selectForward:true});
  for(let i=0;i<24&&car.speedMps<.43;i++)car=tick({throttle:.45});
  assert(car.speedMps>.15);
  car=tick({selectReverse:true});
  assert.notEqual(car.gear,-1);
  for(let i=0;i<55&&car.gear!==-1;i++)car=tick();
  assert.equal(car.gear,-1);
  for(let i=0;i<24&&car.speedMps>-.35;i++)car=tick({throttle:.42});
  assert(car.speedMps<-.15);
  car=tick({selectForward:true});
  for(let i=0;i<55&&car.gear!==1;i++)car=tick();
  assert.equal(car.gear,1);
  assert.equal(tick({selectReverse:true,throttle:.5}).pendingRange,null);
  console.log(id,transmission,'rolling one-tap reverse, forward and throttle interlock passed');
 }
}
