import assert from 'node:assert/strict';
import {buildOfflineStarter} from './offline-starter-build-v1.16.20.mjs';
import {initialRaceSimulation,advanceRaceSimulation} from './race-simulation-v1.16.20.mjs';
import {passCondition,neutral} from './offline-race-v1.16.20.mjs';
import {allKits} from './kit-pieces-v1.16.20.mjs';
import {hubPull} from './dyno-v1.16.20.mjs';
const car={modelId:'01',transmission:'automatic',plate:'TST-111',laneId:'left',conditions:{block:1,bearings:1}};
const fresh=buildOfflineStarter(car).initial.service;
const duty={...neutral(),throttle:1,footBrake:0,clutchPedal:0};
function run(change={},upgrades=[]){
 const build={...car,service:{...fresh,...change},upgrades};
 const {spec,initial}=buildOfflineStarter(build);
 let s=initialRaceSimulation(spec,{...initial,engineRpm:3200});
 for(let i=0;i<40;i++)s=advanceRaceSimulation(spec,s,duty,.02);
 const health=passCondition({spec,car:s});
 assert(Object.values(health).every(Number.isFinite));
 return {health,stress:{...s.stressState.levels,...s.powertrain.engine.partStress},temp:s.environment.coolantC,hp:hubPull(build).crankHp};
}
const base=run(),blocked=run({filter:{installed:true,condition:.05}}),missing={filter:{installed:false,condition:0}};
const worn=run({sparkPlug:{...fresh.sparkPlug,condition:.65}});
const dirty=run({sparkPlug:{...fresh.sparkPlug,condition:.65,appearance:'carbon-fouled'}});
assert(dirty.hp<worn.hp&&worn.hp<base.hp&&blocked.hp<base.hp);
assert(blocked.stress.intake>base.stress.intake);
assert(run(missing).health.pistons<base.health.pistons);
for(const fault of [{oilLevel:.75},{oilQuality:.55}]){
 const worn=run(fault);
 assert(worn.stress.bearings>base.stress.bearings&&worn.stress.crankshaft>base.stress.crankshaft);
}
for(const fault of [{coolantLevel:.2},{coolantQuality:.1}])assert(run(fault).temp>base.temp);
for(const kind of ['turbo','supercharger']){
 const kit=allKits.find(p=>p.adderKind===kind&&p.fitmentModelIds.includes('01'));
 const upgrades=[{catalogId:kit.id,condition:100}];
 const clean=run({},upgrades),dust=run(missing,upgrades);
 assert(dust.health.induction<clean.health.induction&&dust.stress.induction>clean.stress.induction);
 console.log(kind,clean.health.induction,dust.health.induction);
}
assert.deepEqual(run(),base);
console.log('Crank hp',base.hp,blocked.hp,worn.hp,dirty.hp);
