import assert from 'node:assert/strict';
import {initialDragMeeting,advanceDragMeeting} from './drag-meeting-v1.13.8.mjs';
import {buildOfflineStarter,offlineTiming,OFFLINE_TRACK,CASH_DAYS_TRACK,MACCAS_TRACK} from './offline-starter-build-v1.13.8.mjs';
import {normalizeLocalControls} from './offline-race-v1.13.8.mjs';
const pedal=normalizeLocalControls({footBrake:1,clutchPedal:1});
const release=normalizeLocalControls({footBrake:0,clutchPedal:0});
function fixture(modelId,transmission,track){
 const mode='guest',p=buildOfflineStarter({track,modelId,transmission,plate:'TST-001',laneId:'left',mode});
 return initialDragMeeting(offlineTiming(.5,track),{mode,participants:[p]});
}
function shutdown(m,speed){
 const l=m.lanes.left,launch=l.car.launch;
 Object.assign(launch.planar,{distanceM:500,forwardSpeedMps:speed});
 launch.shutdown.finished=true;
 Object.assign(m.timing.lanes.left,{departedAtS:0,finish:{clockS:0,etS:13.1,trapMph:110}});
}
for(const [modelId,track] of [['01',OFFLINE_TRACK],['02',CASH_DAYS_TRACK],['03',MACCAS_TRACK]]){
 for(const transmission of ['automatic','manual']){
  const fresh=fixture(modelId,transmission,track);
  assert.equal(advanceDragMeeting(fresh,{left:pedal},.04).lanes.left.shutdownHold,false);
  let m=fixture(modelId,transmission,track);
  shutdown(m,.75);
  let latched=null,maxDrift=0;
  for(let i=0;i<150;i++){
   m=advanceDragMeeting(m,{left:latched===null?pedal:release},.01);
   const lane=m.lanes.left,car=lane.car,{planar,shutdown:state}=car.launch;
   if(i===0)assert(!lane.shutdownHold);
   assert(planar.forwardSpeedMps>=0,'rebound after braking');
   if(latched===null&&lane.shutdownHold){
    assert(state.finished&&state.stationaryS>0);
    latched=planar.distanceM;
   }
   if(latched!==null){
    assert(lane.shutdownHold);
    maxDrift=Math.max(maxDrift,Math.abs(planar.distanceM-latched));
   }
   if(car.phase==='stopped')break;
  }
  assert.notEqual(latched,null);
  const car=m.lanes.left.car;
  console.log(modelId,transmission,car.phase,Math.round(maxDrift*1000),'mm',car.launch.planar.forwardSpeedMps);
  assert.equal(car.phase,'stopped');
  assert(maxDrift<.01);
  assert.equal(car.launch.planar.forwardSpeedMps,0);
  assert.equal(m.timing.lanes.left.finish.etS,13.1);
  assert.equal(advanceDragMeeting(m,{left:release},.2).lanes.left.car,car);
  assert.equal(fixture(modelId,transmission,track).lanes.left.shutdownHold,false);
 }
}
// Locked rims at speed, yaw and wheelspin must never satisfy the rest test.
for(const change of [
 a=>a.planar.forwardSpeedMps=15,
 a=>a.planar.yawRateRadS=.4,
 a=>a.planar.lateralVelocityMps=1,
 a=>a.wheel.frontLeft.rimOmega=22
]){
 const m=fixture('03','automatic',OFFLINE_TRACK);
 shutdown(m,0);change(m.lanes.left.car.launch);
 assert.equal(advanceDragMeeting(m,{left:release},m.h).lanes.left.shutdownHold,false);
}
// Keep the first car stationary while the second lane is still live.
const mode='driver',track=MACCAS_TRACK;
const participants=['left','right'].map((laneId,i)=>buildOfflineStarter({modelId:'03',transmission:'automatic',track,plate:'TST-00'+(i+1),laneId,mode}));
participants.forEach((p,i)=>p.admission.driverName="Test "+i);
let pair=initialDragMeeting(offlineTiming(.5,track),{mode,participants});
shutdown(pair,.6);
const controls={left:pedal,right:pedal};
for(let i=0;i<5;i++)pair=advanceDragMeeting(pair,controls,.1,{pairedFinish:true});
const parked=pair.lanes.left;
assert.equal(parked.car.phase,'stopped');assert(parked.shutdownHold);
pair=advanceDragMeeting(pair,{left:release,right:pedal},.2,{pairedFinish:true});
assert.equal(pair.lanes.left.car,parked.car);
assert.equal(pair.lanes.right.shutdownHold,false);
assert.equal(pair.lanes.right.car.phase,'running');
