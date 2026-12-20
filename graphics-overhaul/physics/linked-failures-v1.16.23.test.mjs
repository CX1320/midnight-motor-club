import assert from 'node:assert/strict';
import {propagate,support,supportSlots,supply} from './support-systems-v1.16.20.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.23.mjs';
import {initialRaceSimulation,advanceRaceSimulation} from './race-simulation-v1.16.23.mjs';
import {neutral,passCondition} from './offline-race-v1.16.23.mjs';
import {allKits} from './kit-pieces-v1.16.20.mjs';
import {hubPull} from './dyno-v1.16.23.mjs';
const slots=supportSlots('supercharger',false);
assert(!supportSlots('turbo',true).includes('tailshaft'));
assert(!supportSlots('turbo',true).includes('blowerBelt'));
assert(!supportSlots('',false).includes('boostHose'));
const loaded={oilPump:1,rings:.84,rods:.79,pistons:.72,valves:.62,'cylinder-head':.52,block:.23,bearings:.2};
const idle={...loaded};
const atRest=propagate(idle,{},0,slots);
assert(!Object.values(atRest).some(v=>v>0));
const hits=propagate(loaded,{},1,slots);
for(const id of ['rings','rods','pistons','valves','cylinder-head']){
 assert.equal(loaded[id],1,id);assert(hits[id]>0,id);
}
assert(loaded.block===1&&loaded.bearings<1);
const newPart={rings:1,rods:.65},oldPart={...newPart};
propagate(newPart,{},1,slots);propagate(oldPart,{rods:.45},1,slots);
assert(newPart.rods<1&&oldPart.rods===1);
const car={modelId:'01',transmission:'automatic',plate:'TST-121',mode:'driver',laneId:'left'};
car.service=buildOfflineStarter(car).initial.service;
const pull=(conditions,upgrades=[])=>hubPull({...car,conditions,upgrades}).crankHp;
for(const key of ['valves','rings','fuelPump','alternator'])assert(pull({[key]:.25})<pull({}),key);
assert(pull({battery:.1,alternator:.25})<pull({alternator:.25}));
for(const kind of ['turbo','supercharger']){
 const kit=allKits.find(k=>k.adderKind===kind&&k.fitmentModelIds.includes('01'));
 const upgrades=[{catalogId:kit.id,condition:100}];
 assert(pull({boostHose:.25},upgrades)<pull({},upgrades));
 assert.equal(pull({blowerBelt:.25},upgrades)<pull({},upgrades),kind==='supercharger');
}
function run(conditions){
 const {spec,initial}=buildOfflineStarter({...car,conditions});
 let s=initialRaceSimulation(spec,{...initial,engineRpm:4000});
 for(let i=0;i<40;i++)s=advanceRaceSimulation(spec,s,{...neutral(),throttle:1,footBrake:0,clutchPedal:0},.02);
 return {s,health:passCondition({spec,car:s})};
}
const fresh=run({}),rings=run({rings:.62});
for(const key of ['thermostat','waterPump'])assert(run({[key]:.25}).s.environment.coolantC>fresh.s.environment.coolantC);
assert(run({oilPump:.25}).s.powertrain.engine.partStress.bearings>fresh.s.powertrain.engine.partStress.bearings);
assert(rings.s.powertrain.engine.partStress.rods>fresh.s.powertrain.engine.partStress.rods);
assert(rings.s.powertrain.gearboxLoad<fresh.s.powertrain.gearboxLoad);
console.log('Cascade, isolation, cooling, lubrication, boost, charge, fuel, compression and downstream load passed');
