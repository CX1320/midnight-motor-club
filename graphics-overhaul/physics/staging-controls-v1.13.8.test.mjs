import assert from 'node:assert/strict';
import {createOfflineRace} from './offline-race-v1.13.8.mjs';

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
  const overlap=tick({selectReverse:true,throttle:.5});
  if(transmission==='automatic')assert.equal(overlap.pendingRange,null);
  else{
   assert.equal(overlap.pendingRange,'selectReverse');assert(!overlap.waitingLift);assert.equal(overlap.targetGear,-1);
   for(let n=0;n<4;n++)car=tick({throttle:.12});
   assert.equal(car.gear,-1);assert.equal(car.hardReverseWear,0);
   for(let n=0;n<20;n++){car=tick();if(car.gear===-1)break}
   assert.equal(car.gear,-1);
   for(let n=0;n<12;n++)car=tick({upshift:true});
   assert.equal(car.gear,1);assert.equal(car.targetGear,null);
   for(let n=0;n<10;n++)car=tick({downshift:true,clutchPedal:1,footBrake:1});
   assert.equal(car.gear,0);assert.equal(car.pendingRange,null);
   tick({clutchPedal:1});
   car=tick({downshift:true,clutchPedal:1});
   for(let n=0;n<20&&car.gear!==-1;n++)car=tick();
   assert.equal(car.gear,-1);
   console.log(id,'manual pedal overlap, held shift, fresh minus from neutral and plus from reverse passed');
  }
  console.log(id,transmission,'rolling one-tap reverse, forward and throttle behaviour passed');
 }
}

for(const modelId of ['01','02','03']){
 const tick=session(modelId,'manual');
 let car=tick({selectForward:true});
 for(let n=0;n<28&&car.speedMps<.62;n++)car=tick({throttle:.38});
 assert(car.speedMps>.3);
 car=tick({selectReverse:true});assert.equal(car.pendingRange,'selectReverse');
 assert.notEqual(car.gear,-1);
 for(let n=0;n<30&&car.gear!==-1;n++)car=tick({throttle:.31});
 assert.equal(car.gear,-1);
 for(let n=0;n<25&&car.speedMps>-.25;n++)car=tick({throttle:.35});
 assert(car.speedMps<-.15);
 console.log(modelId,'early throttle reapplication while stopping still backs up');
}
for(const modelId of ['01','02','03']){
 const plate='RAC-123',mode='driver';
 const r=createOfflineRace({player:{modelId,transmission:'manual',plate,driverName:'Test',admission:{plate,mode}},mode,opponentId:'02'});
 const tick=c=>r.advance({footBrake:0,clutchPedal:0,throttle:0,...c},.05).lanes[0];
 let car=tick({selectReverse:true,footBrake:1});
 assert.equal(car.targetGear,-1);
 for(let i=0;i<6;i++)car=tick({footBrake:1});
 assert.equal(car.gear,-1);assert.equal(car.hardReverseWear,0);
 tick({selectForward:true});
 for(let i=0;i<6;i++)car=tick({footBrake:1});
 for(let i=0;i<18&&car.speedMps<.65;i++)car=tick({throttle:1});
 assert(car.speedMps>.3);
 car=tick({selectReverse:true,throttle:1});
 assert.equal(car.targetGear,-1);
 const hit=car.hardReverseWear;
 assert(hit>0&&hit<=.01&&car.gearboxWear>=hit);
 for(let i=0;i<14;i++)car=tick({selectReverse:true,throttle:1});
 assert.equal(car.hardReverseWear,hit);assert.equal(car.gear,-1);
 assert(car.speedMps<0&&car.engineRunning);
 console.log(modelId,'clean shift, forced reverse, one wear penalty, backwards motion passed');
}
