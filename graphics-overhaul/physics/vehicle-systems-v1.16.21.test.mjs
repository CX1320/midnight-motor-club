import assert from 'node:assert/strict';
import {buildOfflineStarter} from './offline-starter-build-v1.16.20.mjs';
import {advanceRaceSimulation,initialRaceSimulation} from './race-simulation-v1.16.20.mjs';
import {neutral,passCondition} from './offline-race-v1.16.21.mjs';
import {groups,parts,channels,equipment,initialiseSystems,advanceSystems,weatherAt} from './systems-v1.16.20.mjs';
const build={modelId:'01',transmission:'automatic',mode:'driver',plate:'TST-010',laneId:'left',conditions:{rings:1}};
function run(record={},options=build){
 const {spec,initial}=buildOfflineStarter({...options,service:{systems:record}});
 let car=initialRaceSimulation(spec,{...initial,engineRpm:3100});
 for(let i=0;i<18;i++)car=advanceRaceSimulation(spec,car,{...neutral(),throttle:1,footBrake:0,clutchPedal:0},.025);
 const report=passCondition({spec,car});
 assert(Object.values(car.systems.gauges).every(Number.isFinite));
 assert(Object.values(car.systems.levels).every(Number.isFinite));
 return {car,report,spec,sys:car.systems};
}
const x=run();
console.log(x.sys.gauges,x.sys.litres,x.sys.failure);
assert(x.report.systems.litres<40);
assert(!x.sys.failure);
assert.equal(run({litres:0}).sys.failure,'emptyTank');
assert(run({health:{brakeLine:.1}}).sys.effects.brake<.2);
assert(run({health:{injector:.1}}).sys.gauges.lean>.3);
assert(run({health:{pickup:.1}}).sys.gauges.oilPsi<x.sys.gauges.oilPsi);
assert(run({health:{core:.1}}).car.environment.coolantC>x.car.environment.coolantC);
assert(run({health:{rim:.1}}).sys.effects.grip<x.sys.effects.grip);
assert(run({health:{coil:.1}}).car.launch.planar.forwardSpeedMps<x.car.launch.planar.forwardSpeedMps);
assert(run({health:{regulator:.1}}).sys.gauges.fuelPsi<x.sys.gauges.fuelPsi);
assert(run({fuel:'ethanol',upgrades:{delivery:2}}).sys.gauges.lean<run({fuel:'ethanol'}).sys.gauges.lean);
assert.equal(run({},{...build,mode:'guest'}).report.systems,undefined);
import {Exhaust} from './exhaust-v1.16.20.mjs';
import {voice} from '../../pwa/drive-sound-v1.16.20.mjs';
const sound=faults=>{
 const v=voice({modelId:'01',engineRunning:true,rpm:3800,throttle:.8,gear:1,boostPsi:0,gauges:faults});
 const synth=new Exhaust(44100,'v6',3.8);
 synth.set(v);
 const trace=Array.from({length:12000},()=>synth.next());
 assert(trace.every(Number.isFinite));return trace;
};
const good=sound({});
for(const key of ['knock','bearings','spark'])assert.notDeepEqual(sound({[key]:.8}),good);
const tested=new Set();
for(const modelId of ['01','02','03','13'])for(const auto of [true,false])for(const induction of ['turbo','supercharger'])for(const drive of ['FWD','AWD','RWD']){
 const fit=equipment({modelId,auto,drive,induction,nitrous:true,carb:auto,chute:true,bars:true,transbrake:auto,spool:auto,lsd:!auto});
 const all=channels(fit);
 const record={health:Object.fromEntries(all.map(p=>[p.id,.54])),weather:weatherAt(600000)};
 const s=initialiseSystems(record,fit);
 const t=advanceSystems(s,x.spec,x.car,{throttle:1,footBrake:.4,manualDeploy:true},{driveCarrierTorqueNm:8000,shifting:true});
 for(const {id} of all){
  assert(Number.isFinite(t.levels[id]),id);
  assert(t.health[id]<=.54,id);tested.add(id);
 }
}
assert.equal(tested.size,Object.keys(parts).length);
const failed=run({health:{injector:.01,regulator:.01,line:.01}});
assert(failed.sys.failure&&failed.car.stressState.failed==='fault_'+failed.sys.failure);
assert.equal(failed.report.systems.health[failed.sys.failure],0);
const wet=run({weather:{...weatherAt(0),rain:1}});
assert(wet.sys.effects.grip<x.sys.effects.grip);
const rotary=run({health:{apex:.45}},{...build,modelId:'13'});
assert(rotary.sys.gauges.compression<1&&rotary.sys.health.apex!=null&&rotary.sys.health.pushrod==null);
const used=run({trans:120,water:113,oil:105,at:1000,now:1100});
assert(used.car.powertrain.coupler.temperatureC>x.car.powertrain.coupler.temperatureC);
console.log('Sound, all',tested.size,'channels, fault retirement, weather, rotary seals and retained heat passed.');
