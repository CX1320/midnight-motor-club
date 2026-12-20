import assert from 'node:assert/strict';
import {stressReading} from './offline-race-v1.16.23.mjs';
import {raceShiftLimit,buildOfflineStarter} from './offline-starter-build-v1.16.23.mjs';
import {controllerJobs} from './controllers-v1.16.20.mjs';
import {range} from './workshop-catalog-v1.16.23.mjs';
const car={modelId:'11',engineId:'sbf',plate:'TST-302',transmission:'automatic',mode:'driver',laneId:'left',upgrades:range.filter(p=>p.requiredMotor==='sbf'&&!p.house).map(p=>({catalogId:p.id,condition:100}))};
const limit=raceShiftLimit(car.modelId,car.engineId);
const orders=controllerJobs({proShift:7800},limit).filter(o=>o.slot==='proShift'&&o.level);
const targets=orders.map(o=>buildOfflineStarter({...car,controllers:{proShift:o.level}}).spec.powertrain.transmission.proShift);
assert.deepEqual(targets,[4000,4400,4800,5000,5200,5400,5600]);
import {updateStress,recoverStress} from './component-stress-v1.16.23.mjs';
import {passCondition} from './offline-race-v1.16.23.mjs';
for(const [key,label] of [['coupler','converter'],['coupler','clutch'],['gearbox','gearbox'],['chassis','chassis']]){
 const {spec,initial}=buildOfflineStarter({...car,conditions:{chassis:1},transmission:label==='clutch'?'manual':'automatic'});
 let s=initialRaceSimulation(spec,initial);
 const box=spec.powertrain.transmission;
 if(key==='coupler')s.powertrain.coupler.temperatureC=label==='clutch'?box.clutch.fadeEndC+60:210;
 if(key==='gearbox')s.powertrain.gearbox.temperatureC=240;
 let warned=false;
 for(let i=1;i<=200;i++){
  const next={...s,clockS:i*.02};
  updateStress(spec,next,s,{driveCarrierTorqueNm:key==='chassis'?24000:0},.02);
  s=next;
  const read=stressReading(s.powertrain,box,s.stressState);
  if(read.stressPart===label&&read.stressPct<100)warned=true;
  if(s.stressState.failed)break;
 }
 assert(warned,label);assert.equal(s.stressState.failed,key);
 assert.equal(passCondition({spec,car:s})[key],0);
}
assert(recoverStress(.8,0,.2,.2)>recoverStress(.8,0,1,.2));
assert(recoverStress(0,.8,.2,.2)>recoverStress(0,.8,1,.2));
// Two otherwise identical, wide-open runs must request second at different RPM.
import {initialRaceSimulation,advanceRaceSimulation} from './race-simulation-v1.16.23.mjs';
import {neutral} from './offline-race-v1.16.23.mjs';
function firstShift(proShift){
 const {spec,initial}=buildOfflineStarter({...car,controllers:{proShift}});
 let s=initialRaceSimulation(spec,initial);
 for(let i=0;i<700;i++){
  const rpm=s.powertrain.engine.omega*30/Math.PI;
  s=advanceRaceSimulation(spec,s,{...neutral(),footBrake:0,handbrake:0,throttle:1,clutchPedal:0},.01);
  if(s.powertrain.targetGear===2||s.powertrain.gear===2)return rpm;
 }
 throw Error('No 1–2 shift at '+proShift);
}
const early=firstShift(4400),late=firstShift(5600);
console.log('Measured 1–2 shifts',early,late);
assert(late>early+800);
