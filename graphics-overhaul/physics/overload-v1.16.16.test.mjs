import assert from 'node:assert/strict';
import {modelIds} from './showroom-v1.16.3.mjs';
import {candidates} from './cash-builds-v1.16.11.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.16.mjs';
import {initialRaceSimulation} from './race-simulation-v1.16.16.mjs';
import {beginPowertrainStep} from './powertrain-v1.16.16.mjs';
import {createOfflineRace} from './offline-race-v1.16.16.mjs';

const stock=modelId=>({modelId,transmission:'automatic',plate:'TST-001',conditions:{nitrous:1},
 work:{jet:500,nozzle:'Plate',solenoid:'Wet',wot:1},
 upgrades:[{catalogId:'cs16-bottle-10',condition:100,bottleRemaining:1}]});
// A fixed-speed fixture isolates failure from gear choice, driver inputs,
// engine braking and traction. Carry forward real wear and bottle flow.
function hold(build,seconds,fire=true,damageEnabled=true){
 const {spec,initial}=buildOfflineStarter({...build,laneId:'left',plate:'TST-001'});
 const start=initialRaceSimulation(spec,{...initial,gear:1,engineRpm:3800,pose:{forwardSpeedMps:10}});
 const env={ambientC:20,oilFilm:1,oilC:95,coolantC:95,knock:0,airChargeFactor:1,combustionEfficiency:1,damageEnabled};
 const pedals={throttle:1,nitrous:fire,footBrake:0,handbrake:0,clutchPedal:0};
 let state=start.powertrain;
 for(let i=0;i*spec.h<seconds&&state.engine.running;i++){
  const step=beginPowertrainStep(spec.powertrain,state,start.launch,pedals,env,spec.h).state;
  state={...start.powertrain,nitrousRemaining:step.nitrousRemaining,sprayedLb:step.sprayedLb,
   engine:{...step.engine,omega:start.powertrain.engine.omega}};
 }
 return state;
}
for(const id of modelIds){
 const car=stock(id);
 const fail=hold(car,1);
 assert(fail.sprayedLb>0&&fail.engine.failedParts.length&&!fail.engine.running,id);
 assert(hold(car,1,false).engine.running);
}
const raceMotor=candidates().find(c=>c.engineId==='hemi'&&c.work.jet);
const built=hold({...raceMotor,work:{...raceMotor.work,jet:500}},3);
assert(built.sprayedLb>2&&built.engine.running);
assert(hold(stock('01'),1,true,false).engine.running);
console.log(modelIds.length,'stock motors failed a sustained 500 shot, untriggered kits and the built Hemi survived.');

// Reproduce a real owned-car run with WOT wiring. Verify saved damage,
// actual consumption, retirement, and results without a 90-second timeout.
const race=createOfflineRace({player:stock('01'),mode:'guest'});
let f=race.view(),go=false;
for(let i=0;i<500&&f.phase==='racing';i++){
 const l=f.lanes[0],v=l.speedMps;
 go||=l.tree.green;
 f=race.advance(go?{footBrake:0,throttle:1}:{footBrake:l.tree.stage?1:v>.24?.1:0,throttle:l.tree.stage?0:v<.27?.09:0},.05);
}
assert.equal(f.phase,'results');
assert(f.result.slips[0].fouls.some(v=>v.reason==='breakage')&&!f.result.slips[0].finished);
assert(!f.lanes[0].engineRunning&&f.condition.bottleRemaining<1&&f.condition.headGasket===0);
console.log('Owned stock VX broke, stopped and recorded a DNF.');
