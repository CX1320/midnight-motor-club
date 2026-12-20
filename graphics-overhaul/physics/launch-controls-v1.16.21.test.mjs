import assert from 'node:assert/strict';
import {CATALOG_BY_ID} from './workshop-catalog-v1.16.20.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.20.mjs';
import {initialRaceSimulation,advanceRaceSimulation} from './race-simulation-v1.16.20.mjs';
import {neutral,normalizeLocalControls} from './offline-race-v1.16.21.mjs';
import {controllerValue,tuneOptions,controllerJobs} from './controllers-v1.16.20.mjs';
import {omegaToRpm} from './engine-v1.16.20.mjs';
import {hubPull} from './dyno-v1.16.20.mjs';
const base={plate:'TST-301',laneId:'left',mode:'driver',modelId:'01',transmission:'automatic'};
const build=(opts={})=>buildOfflineStarter({...base,...opts});
const fit=(catalogId,condition=100)=>({catalogId,condition});
const hardware=[...CATALOG_BY_ID.values()].filter(p=>!p.factory&&p.slot==='gearbox'&&p.transmission==='automatic');
assert(hardware.length>=24);console.log(hardware.length,"current and legacy autos");
for(const part of hardware){
 const modelId=part.fitmentModelIds[0];
 const box=build({modelId,upgrades:[fit(part.id,75)]}).spec.powertrain.transmission;
 assert(box.aftermarket&&box.transbrakeFitted,part.id);
}
assert(!build().spec.powertrain.transmission.transbrakeFitted);
assert(!build({transmission:'manual',controllers:{transLaunch:24}}).spec.powertrain.transmission.transbrakeFitted);
assert.deepEqual(tuneOptions({transLaunch:18}),{launchBoost:18,transLaunch:1});
assert.equal(controllerValue({transLaunch:18}),3800);
assert.equal(controllerValue({slipper:750,biteDelay:40}),1650);
assert.equal(normalizeLocalControls({manualAuto:true}).manualAuto,true);
assert(!controllerJobs().some(p=>p.slot==='transLaunch'&&/psi/i.test(p.name)));
const stock=build().spec;
for(const slot of ['crankshaft','pistons','rods','bearings','cylinder-head','cam','valve-springs','valvetrain','radiator','engine-cooling','headGasket','intake','exhaust']){
 const part=fit('mm10_vanta_01_'+slot);
 const {spec}=build({upgrades:[part]});
 const a=spec.engine,b=stock.engine;
 if(slot==='crankshaft')assert.equal(a.inertiaKgM2,b.inertiaKgM2*1.019);
 else if(['radiator','engine-cooling'].includes(slot))assert(spec.environment.coolantCoolingWPerC>stock.environment.coolantCoolingWPerC);
 else if(b.damage[slot])assert(a.damage[slot].limit>b.damage[slot].limit,slot);
 else assert.notDeepEqual(a.torqueCurve,b.torqueCurve,slot);
}
const pull=condition=>hubPull({...base,service:build().initial.service,upgrades:[fit('mm10_vanta_01_pistons',condition)]}).crankHp;
assert(pull(95)>pull(45));
function rig(opts,engineRpm=2500){
 const {spec,initial}=build(opts);
 let s=initialRaceSimulation(spec,{...initial,gear:1,engineRpm});
 return (controls,dt=.025)=>{
  s=advanceRaceSimulation(spec,s,{...neutral(),footBrake:0,clutchPedal:0,...controls},dt);
  return s.powertrain;
 };
}
for(const modelId of ['01','03','17']){
 const step=rig({modelId,work:{autoRatios:[155,100]},controllers:{twoStep:2000}});
 const hold={atStage:true,handbrake:1,footBrake:1,transbrake:true,throttle:1};
 let p=step(hold);
 assert(p.transbrakeActive&&p.launchLimit===2000);
 for(let i=0;i<9;i++)p=step(hold);
 assert(omegaToRpm(p.engine.omega)<2100);
 p=step({manualAuto:true,upshift:true,throttle:.5});
 assert(!p.transbrakeActive&&!p.launchLimit&&!p.twoStepCut);
 assert.equal(p.targetGear,2);
 for(let i=0;i<11;i++)p=step({manualAuto:true,upshift:true});
 assert.equal(p.gear,2);
 assert.equal(step({manualAuto:true,downshift:true}).targetGear,1);
 console.log('Held and released, shifted up and down',modelId);
}
for(const delay of [10,80]){
 const step=rig({transmission:'manual',controllers:{slipper:500,biteDelay:delay,twoStep:3500}},3500);
 const held=step({atStage:true,clutchPedal:1,throttle:1});
 assert(held.slipArmed);
 let p=step({atStage:true,throttle:1},.05);
 assert.equal(p.coupler.slipEnergyJ>0,delay===10);
 for(let i=0;i<13;i++)p=step({throttle:.6},.05);
 assert.equal(p.slipTimer,null);
 assert(p.coupler.slipEnergyJ>0&&p.coupler.wear>0);
 console.log('Bite delay',delay,'ms, heat',p.coupler.slipEnergyJ,'J');
}
// A fully depressed manual clutch alone must never switch on the two-step.
const manual=rig({transmission:'manual'},4000);
const staged={atStage:true,clutchPedal:1,throttle:1};
assert(!manual(staged).launchLimit);
const on=manual({...staged,twoStep:true});
assert.equal(on.launchLimit,3500);assert(on.twoStepCut&&!on.transbrakeActive);
assert(!manual(staged).launchLimit);
assert(!manual({...staged,clutchPedal:0,twoStep:true}).launchLimit);
const off=rig({transmission:'manual',controllers:{twoStep:0}});
assert(!off({...staged,twoStep:true}).launchLimit);
const auto=rig({upgrades:[fit('mm10_rookline_01_auto')]});
assert(!auto({...staged,handbrake:1}).transbrakeActive);
assert(!auto({atStage:false,transbrake:true}).transbrakeActive);
assert(auto({...staged,transbrake:true}).transbrakeActive);
assert(!auto({throttle:1}).transbrakeActive);
console.log('Separate launch buttons, independent clutch and handbrake, stage interlocks passed');
