import assert from 'node:assert/strict';
import {buildOfflineStarter,MACCAS_TRACK,CASH_DAYS_TRACK,OFFLINE_TRACK} from './offline-starter-build-v1.13.8.mjs';
import {initialRaceSimulation,advanceRaceSimulation} from './race-simulation-v1.13.8.mjs';
import {normalizeLocalControls} from './offline-race-v1.13.8.mjs';

function rolling({modelId,track=MACCAS_TRACK,work={},engineId='stock',road,wheels,gear}){
 const {spec,initial}=buildOfflineStarter({modelId,engineId,work,transmission:'automatic',plate:'TST-001',laneId:'left',mode:'guest',track});
 const {axle,transmission:t}=spec.powertrain;
 const omega=kmh=>kmh/3.6/t.shiftRadiusM;
 const wheelOmega=Object.fromEntries(Object.keys(spec.tyreDefinitions).map(k=>[k,omega(k.startsWith(axle)?wheels:road)]));
 const engineRpm=Math.max(1000,omega(wheels)*t.ratios[gear-1]*t.finalDrive*30/Math.PI+400);
 let state=initialRaceSimulation(spec,{...initial,gear,engineRpm,pose:{forwardSpeedMps:road/3.6,wheelOmega}});
 return (throttle=1,dt=.025,footBrake=0)=>{
  const c=normalizeLocalControls({footBrake,throttle});
  state=advanceRaceSimulation(spec,state,c,dt);
  assert.equal(state.phase,'running');
  assert(state.powertrain.engine.running);
  return state.powertrain;
 };
}
// Driven tyres initially spin well past peak slip. The accelerator stays
// down throughout recovery. V1.13.7 stayed in third on all three cars.
for(const [modelId,diff,road,wheels] of [['01',390,80,124],['02',410,78,119],['03',410,70,104]]){
 const tick=rolling({modelId,road,wheels,gear:3,work:{diffRatio:[diff]}});
 let p=tick();
 assert(p.driveSpin);assert.equal(p.targetGear,null);
 for(let i=0;i<35;i++)p=tick();
 assert.equal(p.gear,2);assert.equal(p.shiftCount,1);assert.equal(p.targetGear,null);
 console.log(modelId,'held throttle, recovered grip and kicked down 3 to 2');
}
// Releasing the throttle to catch the car must not cause a cascade of
// upshifts. Reapply after grip returns, then check a fast rolling case.
const lift=rolling({modelId:'01',road:80,wheels:145,gear:3,work:{diffRatio:[390]}});
for(let i=0;i<18;i++)assert.equal(lift(0).shiftCount,0);
assert.equal(lift(1,.25).gear,2);
const fast=rolling({modelId:'01',road:137,wheels:137,gear:3,track:OFFLINE_TRACK});
assert.equal(fast(1,.25).gear,3);
assert.equal(fast(0,.25,.5).targetGear,null);
const skid=rolling({modelId:'01',road:137,wheels:0,gear:3});
assert.equal(skid(1,.01).targetGear,null);
for(const autoRatios of [[180,100],[248,148,100],[500,50],[151,150,149]]){
 const work={autoRatios,diffRatio:[390]},gear=autoRatios.length;
 const tick=rolling({modelId:'01',track:CASH_DAYS_TRACK,work,gear,road:22,wheels:45});
 let p=tick();
 for(let i=0;i<36;i++)p=tick();
 assert(p.gear<gear,'No kickdown for '+autoRatios);
 const high=rolling({modelId:'01',track:CASH_DAYS_TRACK,work,gear,road:120,wheels:120});
 assert.equal(high(1,.15).targetGear,null);
}
console.log('Lift, brake, locked wheel, high-speed holds and custom auto tests passed.');
