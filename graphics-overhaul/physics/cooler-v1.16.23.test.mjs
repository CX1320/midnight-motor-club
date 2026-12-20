import assert from 'node:assert/strict';
import {controllerValue,controllerJobs} from './controllers-v1.16.20.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.23.mjs';
import {initialRaceSimulation,advanceRaceSimulation} from './race-simulation-v1.16.23.mjs';
import {neutral} from './offline-race-v1.16.23.mjs';
import {range} from './workshop-catalog-v1.16.23.mjs';
import {stepConverterThermal} from './drivetrain.mjs';
const parts=range.filter(p=>p.requiredMotor==='sbf'&&!p.house).map(p=>p.id);
parts.push('mm10_vanta_02_auto','mm10_vanta_02_converter');
const prices=[0,450,950];
let previous;
for(const level of [0,1,2]){
 const controllers=level?{transCooler:level}:{};
 assert.equal(controllerValue(controllers),prices[level]);
 const options=controllerJobs(controllers).filter(i=>i.slot==='transCooler');
 assert.deepEqual(options.map(i=>i.price),prices.slice(1).map(p=>Math.max(0,p-prices[level])));
 const {spec,initial}=buildOfflineStarter({service:{systems:{}},plate:'TST-302',laneId:'left',mode:'driver',modelId:'11',engineId:'sbf',transmission:'automatic',upgrades:parts.map(catalogId=>({catalogId,condition:100})),work:{stallRpm:[4500],autoRatios:[180,100],customBox:1},controllers});
 let s=initialRaceSimulation(spec,initial);
 for(let i=0;i<600&&s.launch.planar.distanceM<402.336;i++){
  const staging=i<100;
  s=advanceRaceSimulation(spec,s,{...neutral(),throttle:1,handbrake:0,clutchPedal:0,footBrake:staging?1:0,transbrake:staging,atStage:staging},.05);
  if(i===99)assert(s.powertrain.transbrakeActive&&Math.abs(s.launch.planar.distanceM)<.1);
 }
 assert(s.launch.planar.distanceM>=402.336);
 const {coupler,gearbox}=s.powertrain;
 console.log('Cortina 302W',level,coupler.temperatureC,gearbox.temperatureC,coupler.wear,gearbox.wear);
 assert(coupler.wear<.01&&gearbox.wear<.01);
 if(previous)for(const key of ['coupler','gearbox'])assert(s.powertrain[key].temperatureC<previous[key].temperatureC);
 previous=s.powertrain;
 const abused=stepConverterThermal(spec.powertrain.transmission.converter,{temperatureC:220,wear:.1},{heatW:400000,ambientC:20},.25);
 assert(abused.wear>.1);
}
