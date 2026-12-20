import assert from 'node:assert/strict';
import {buildOfflineStarter,OFFLINE_TRACK} from './offline-starter-build-v1.16.20.mjs';
import {proCar} from './npc-builds-v1.16.20.mjs';
import {omegaToRpm} from './engine-v1.16.20.mjs';
import {CATALOG_BY_ID} from './workshop-catalog-v1.16.20.mjs';
import {checkedBuild} from './raceworks-v1.16.7.mjs';
const hp=(rpm,nm)=>rpm*nm*Math.PI/30/745.69987158227;
import {initialDragMeeting,advanceDragMeeting,meetingLaneView} from './drag-meeting-v1.16.20.mjs';
import {offlineTiming} from './offline-starter-build-v1.16.20.mjs';
import {npcControls} from './offline-race-v1.16.22.mjs';
import {hubPull,wheelHP} from './dyno-v1.16.20.mjs';
for(const shop of ['vanta','overpass','rookline','raceworks']){
 const build={...proCar(shop==='raceworks'?'rookline':shop,'hoo-320-140-15'),plate:'TST-001',laneId:'left',mode:'driver',track:OFFLINE_TRACK};
 checkedBuild(build.work);
 if(shop==='raceworks')build.upgrades.find(p=>p.catalogId.endsWith('_588_block')).catalogId='mm12_raceworks_hemi_block';
 assert.equal(new Set(build.upgrades.map(p=>CATALOG_BY_ID.get(p.catalogId).slot)).size,15);
 const entry=buildOfflineStarter({...build,service:{...build.service,systems:{}}});
 assert(entry.spec.launch.chassis.massKg>=1200&&entry.spec.launch.chassis.massKg<=1350);
entry.admission.driverName='Tuner';
const pull=hubPull({...build,service:entry.initial.service});
console.log(shop,entry.spec.launch.chassis.massKg,'crank',pull.crankHp,'hub',Math.max(...pull.points.map(wheelHP)));
let m=initialDragMeeting(offlineTiming(.4,OFFLINE_TRACK),{mode:'driver',participants:[entry]});
let peak=0,stress=0,pressure=0;
for(let i=0;i<500;i++){
 const t=m.timing.lanes.left,car=m.lanes.left.car;
 let pedals=npcControls(m,'left',0);
 if(t.staged&&!t.finish&&t.departedAtS===null){
  if(!meetingLaneView(m,'left').tree.green){pedals={...pedals,transbrake:true,handbrake:0,footBrake:0,throttle:1};pressure=car.powertrain.boostPsi}
  else pedals={...pedals,transbrake:false,footBrake:0,throttle:1,handbrake:0};
 }
 if(t.departedAtS!=null&&!t.finish)pedals.throttle=1;
 m=advanceDragMeeting(m,{left:pedals},.025);
 const a=m.lanes.left.car;
 peak=Math.max(peak,hp(omegaToRpm(a.powertrain.engine.omega),a.lastTelemetry.engineTorqueNm));
 stress=Math.max(stress,...Object.values(a.powertrain.engine.partStress));
 const slip=meetingLaneView(m,'left').slip;
 if(slip.finished||slip.fouls.length||i===499){
  console.log({et:slip.etS,mph:slip.trapMph,sixty:slip.intervals[60]?.etS,peak,stress,pressure});
  assert.deepEqual(slip.fouls,[]);
  assert.deepEqual(a.powertrain.engine.failedParts,[]);
  assert(slip.finished&&slip.etS>5&&slip.etS<6);
  assert(pressure>23&&pressure<=24.1&&stress>0&&stress<1);
  assert(peak>5000&&pull.crankHp>5000&&pull.crankHp>Math.max(...pull.points.map(wheelHP)));
  break;
 }
}
}
