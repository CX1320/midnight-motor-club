import assert from 'node:assert/strict';
import {buildOfflineStarter} from './offline-starter-build-v1.16.7.mjs';
import {initialRaceSimulation} from './race-simulation-v1.16.13.mjs';
import {beginPowertrainStep} from './powertrain-v1.16.13.mjs';
import {createOfflineRace} from './offline-race-v1.16.13.mjs';
const car={modelId:'01',transmission:'automatic',plate:'TST-001',laneId:'left'};
const turbo={psi:10,lagS:.30,spoolRpm:3300,flowHp:360,efficiency:.75,health:1};
const nitrous={shotHp:100,bottleLb:10,remaining:1,health:1};
function hold(adders={},shop,seconds=2,rpm=4000,fire=true,initialLoad=0,throttle=1){
 const upgrades=shop?['rods','bearings'].map(slot=>({catalogId:'mm10_'+shop+'_01_'+slot,condition:100})):[];
 const {spec,initial}=buildOfflineStarter({...car,upgrades});
 const engine={...spec.powertrain.engine,adders};
 const powertrain={...spec.powertrain,engine};
 const start=initialRaceSimulation({...spec,powertrain},{...initial,gear:1,engineRpm:rpm,pose:{forwardSpeedMps:10}});
 const env={ambientC:20,oilFilm:1,oilC:95,coolantC:95,knock:0,airChargeFactor:1,combustionEfficiency:1,damageEnabled:false};
 const controls={throttle,nitrous:fire,footBrake:0,handbrake:0,clutchPedal:0};
 let state={...start.powertrain,engine:{...start.powertrain.engine,partStress:initialLoad}};
 for(let i=0;i*spec.h<seconds;i++){
  const step=beginPowertrainStep(powertrain,state,start.launch,controls,env,spec.h).state;
  state={...step,engine:{...step.engine,omega:start.powertrain.engine.omega}};
 }
 return state.engine.partStress;
}
const stock=hold(),boost=hold({turbo}),spray=hold({nitrous}),both=hold({turbo,nitrous});
const mild=hold({turbo,nitrous},'rookline'),strong=hold({turbo,nitrous},'vanta');
const abuse=hold({},null,3,6500),lift=hold({},null,3,1500,false,abuse,0);
import {applyPartStress} from './engine-stress-v1.16.13.mjs';
assert(boost.pistons>stock.pistons&&spray.pistons>stock.pistons&&both.pistons>boost.pistons);
assert.deepEqual(stock,hold({nitrous},null,2,4000,false));
assert(both.rods>mild.rods&&mild.rods>strong.rods);
assert.equal(abuse.valvetrain,1);assert(lift.valvetrain<stock.valvetrain);
const {spec}=buildOfflineStarter(car);
const keys=Object.keys(stock),values=v=>Object.fromEntries(keys.map(k=>[k,v]));
assert.equal(keys.length,5);
for(const key of keys){
 const engine={stress:{...values(.1),[key]:1.8},damage:values(.12),bmepPa:0,failedParts:[],running:true};
 const run=(prior,enabled)=>applyPartStress(spec.engine,engine,0,{...values(.3),[key]:prior},.001,enabled);
 assert.deepEqual(run(.99,true).failedParts,[]);
 const failed=run(.99999,true);
 assert.deepEqual(failed.failedParts,[key]);
 assert.deepEqual(failed.damage,{...values(.12),[key]:1});
 assert.equal(failed.running,false);
 assert.deepEqual(run(.99999,false).damage,values(.12));
}
console.log('Five independent stress failures, protected practice, lifting and reinforcement passed');
const failedBearing={running:false,omega:spec.engine.designRpm*Math.PI/30,failedParts:['bearings'],damage:{...values(0),bearings:1},stress:values(0),bmepPa:0};
const shock=(load,engine=failedBearing,before=values(0))=>applyPartStress(spec.engine,engine,0,{...values(.2),rods:load},.001,true,before);
const low=shock(.25);
assert.deepEqual(low.failedParts,['bearings']);assert(low.partStress.rods>.4&&low.partStress.pistons<.21);
assert(shock(low.partStress.rods,low,low.damage).partStress.rods<low.partStress.rods);
assert.deepEqual(shock(.95).failedParts,['bearings','rods']);
assert.deepEqual(shock(.95,{...failedBearing,omega:0}).failedParts,['bearings']);
assert.deepEqual(shock(.95,{...failedBearing,omega:failedBearing.omega*.1}).failedParts,['bearings']);
console.log('RPM-dependent knock-on stress, no repeat or blanket failure passed.');
