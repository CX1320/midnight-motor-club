import assert from 'node:assert/strict';
import {buildOfflineStarter} from './offline-starter-build-v1.16.7.mjs';
import {initialRaceSimulation} from './race-simulation-v1.16.12.mjs';
import {beginPowertrainStep} from './powertrain-v1.16.12.mjs';
import {createOfflineRace} from './offline-race-v1.16.12.mjs';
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
 let state={...start.powertrain,stressLoad:initialLoad};
 for(let i=0;i*spec.h<seconds;i++){
  const step=beginPowertrainStep(powertrain,state,start.launch,controls,env,spec.h).state;
  state={...step,engine:{...step.engine,omega:start.powertrain.engine.omega}};
 }
 return state.stressLoad;
}
const stock=hold(),boost=hold({turbo}),spray=hold({nitrous}),both=hold({turbo,nitrous});
const mild=hold({turbo,nitrous},'rookline'),strong=hold({turbo,nitrous},'vanta');
const abuse=hold({},null,3,6500),lift=hold({},null,3,1500,false,abuse,0);
console.log({stock,boost,spray,both,mild,strong,abuse,lift});
assert(stock>0&&boost>stock&&spray>stock&&both>Math.max(boost,spray));
assert.equal(stock,hold({nitrous},null,2,4000,false));
assert(both>mild&&mild>strong&&strong>0);
assert(abuse>1&&abuse>hold({},null,.25,6500)&&lift<stock);
const race=createOfflineRace({player:car,mode:'guest'});
let frame=race.view();
for(let i=0;i<20;i++)frame=race.advance({throttle:1,footBrake:1},.05);
assert(frame.lanes[0].stressPct>0);
