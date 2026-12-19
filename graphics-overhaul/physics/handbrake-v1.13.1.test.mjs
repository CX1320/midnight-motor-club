import assert from 'node:assert/strict';
import {createOfflineRace} from './offline-race-v1.13.1.mjs';
const cases=['01','02','03'].flatMap(id=>['automatic','manual'].map(transmission=>[id,transmission,'stock']));
cases.push(['03','automatic','k24'],['01','automatic','ls']);
for(const [modelId,transmission,engineId] of cases){
 const label=[modelId,transmission,engineId].join(' ');
 const race=createOfflineRace({player:{modelId,transmission,engineId,plate:'TST-123'},mode:'guest',randomUnit:0});
 let car=race.view().lanes[0];
 function step(control,dt=.05){
  car=race.advance({footBrake:0,throttle:0,clutchPedal:0,...control},dt).lanes[0];
  assert(car.engineRunning,label+' stalled');
 }
 const start=car.distanceM;
 step({selectForward:true,handbrake:1},.2);
 for(let i=0;i<4;i++)step({handbrake:1,throttle:i/3},.2);
 assert(Math.abs(car.distanceM-start)<.001,label+' moved before staging');
 step({handbrake:1},.25);
 for(let i=0;i<100&&!car.tree.stage;i++)
  step({throttle:car.speedMps<.32?.25:0,footBrake:car.speedMps>.44?.24:0});
 assert(car.tree.stage,label+' did not reach beam');
 step({throttle:.1},.085);
 const entry=car.distanceM;
 step({handbrake:1,throttle:1},.25);
 assert(car.tree.stage,label+" left the beam on brake application");
 step({handbrake:1,throttle:1},.25);
 const stopped=car.distanceM;
 assert(Math.abs(stopped-entry)<.08,label+' stopping distance');
 let drift=0;
 for(let i=0;i<95&&!car.tree.green;i++){
  step({handbrake:1,throttle:i<3?.4:1},.1);
  drift=Math.max(drift,Math.abs(car.distanceM-stopped));
  assert(car.tree.stage&&!car.tree.red,label+' left the beam');
 }
 assert(car.tree.green,label+' no green');
 step({handbrake:1,throttle:1},.15);
 assert(Math.abs(car.distanceM-stopped)<.005&&drift<.005,label+' drift '+drift);
 for(let i=0;i<20;i++)step({throttle:1});
 assert(car.speedMps>1&&car.slip.rtS!==null&&!car.tree.red,label+' release');
 console.log(label,'held through green, drift mm', (1000*drift).toFixed(3),'launched',car.speedMps.toFixed(2),'m/s');
}
