// Check drive through the actual shaft inputs to the wheel solver, including
// a RWD control. Rolling wheels can rotate without receiving engine torque.
import assert from 'node:assert/strict';
import {buildOfflineStarter,OFFLINE_TRACK,CASH_DAYS_TRACK} from './offline-starter-build-v1.11.0.mjs';
import {initialRaceSimulation,advanceRaceSimulationStep} from './race-simulation.mjs';
import {axleShaftForces} from './axle-compliance.mjs';
import {normalizeLocalControls} from './offline-race-v1.11.4.mjs';

for(const [modelId,engineId,track] of [['03','stock',OFFLINE_TRACK],['03','stock',CASH_DAYS_TRACK],['03','k24',OFFLINE_TRACK],['01','stock',OFFLINE_TRACK]]){
 for(const transmission of ['manual','automatic']){
  const axle=modelId==='03'?'front':'rear';
  const {spec,initial}=buildOfflineStarter({modelId,engineId,transmission,track,mode:'guest',plate:'TST-123',laneId:'left'});
  assert.equal(spec.powertrain.axle,axle);
  assert.deepEqual(Object.keys(spec.launch.axles),[axle]);
  let car=initialRaceSimulation(spec,{...initial,gear:1,engineRpm:transmission==='manual'?4300:initial.engineRpm});
  const controls=normalizeLocalControls({throttle:1,clutchPedal:0,footBrake:0});
  const keys=['frontLeft','frontRight','rearLeft','rearRight'];
  const peaks=[0,0,0,0],smoke=[0,0,0,0];
  const frontN=()=>Math.round(car.launch.loadN.frontLeft+car.launch.loadN.frontRight);
  const staticFront=frontN();
  for(let i=0;i*spec.h<.85;i++){
   car=advanceRaceSimulationStep(spec,car,controls);
   for(const [j,key] of keys.entries()){
    const w=car.launch.wheel[key],def=spec.launch.wheels[key],tyre=car.lastTelemetry.tyres[key];
    assert.equal(def.driven,key.startsWith(axle));
    if(!def.driven){assert.equal(w.outputOmega,null);assert.equal(w.shaftTwistRad,0);}
    const shaftNm=def.driven?axleShaftForces(def.shaft,{relativeAngleRad:w.shaftTwistRad,relativeOmegaRadS:w.outputOmega-w.rimOmega}).torqueNm:0;
    peaks[j]=Math.max(peaks[j],Math.abs(shaftNm));
    if(tyre.pastPeak&&Math.abs(tyre.slipSpeedMps)>.35&&tyre.loadN>10)smoke[j]+=spec.h;
   }
  }
  assert(car.launch.planar.forwardSpeedMps>0);
  assert.deepEqual(peaks.map(n=>n>1),keys.map(k=>k.startsWith(axle)));
  console.log(modelId,engineId,transmission,track.id,'peak shaft Nm',peaks.map(Math.round),'slip ms',smoke.map(t=>Math.round(t*1000)),'front load N',staticFront,frontN());
 }
}

// At a rear three-quarter camera angle one front wheel is hidden by the
// body. Its smoke belongs behind the car. Check both lanes.
import {raceCamera,projectGround,drawTyreSmoke} from './race-geometry-v1.11.4.mjs';
for(const laneId of ['left','right']){
 const visibleKey=laneId==='left'?'frontRight':'frontLeft';
 const side=laneId==='left'?-1:1;
 const canvas={},contact={slipping:true,slipSpeedMps:4,loadN:1700,liftM:0,distanceM:1};
 const car={laneId,distanceM:0,speedMps:0,wheelContacts:{
  frontLeft:{...contact,lateralM:2*side-.7},frontRight:{...contact,lateralM:2*side+.7}}};
 const frame={clockS:0,track:OFFLINE_TRACK,lanes:[car],myLane:laneId};
 const cam=raceCamera(car,1280,800),front=projectGround(cam,side*1.3,1),events=[];
 const ctx={save(){},restore(){},fillRect(){},scale(){},translate(x){events.push(x)},createRadialGradient(){return {addColorStop(){}}}};
 const visible={[laneId]:{[visibleKey]:front}};
 drawTyreSmoke(ctx,cam,frame,canvas,visible);
 frame.clockS=.016;
 drawTyreSmoke(ctx,cam,frame,canvas,visible,()=>events.push('car'));
 assert.equal(events.length,3);
 assert.equal(events[1],'car');
 assert.ok(Math.abs(events[0]-projectGround(cam,side*2.7,1).x)<1e-6);
 assert.ok(Math.abs(events[2]-front.x)<1e-6);
}
