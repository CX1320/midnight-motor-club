import assert from 'node:assert/strict';
import {buildOfflineStarter} from './offline-starter-build-v1.12.0.mjs';
import {createOfflineRace} from './offline-race-v1.12.0.mjs';
import {initialParachutes,stepParachutes} from './parachute.mjs';
const plate='TST-100';
for(const modelId of ['01','02','03'])for(const transmission of ['manual','automatic']){
 const config={modelId,plate,transmission,laneId:'left',mode:'guest'};
 const build=(work,engineId='stock')=>buildOfflineStarter({...config,work,engineId}).spec;
 const base=build({}),tube=build({frame:1}),back=build({frame:2});
 const work={stock:3,frame:4,chutes:2};
 const race=build(work);
 assert(Math.abs(base.build.mass.massKg-tube.build.mass.massKg-32)<.001);
 assert(Math.abs(base.build.mass.massKg-back.build.mass.massKg-22)<.001);
 assert(race.launch.cgHeightM<base.launch.cgHeightM);
 assert.equal(race.launch.parachutes.chutes.length,2);
 assert.equal(race.powertrain.axle,base.powertrain.axle);
 assert.deepEqual(build(work,'k24').engine.torqueCurve,build({},'k24').engine.torqueCurve);
 const peak=spec=>Math.max(...spec.engine.torqueCurve.map(p=>p[1]));
 assert(peak(race)>peak(build({stock:2}))&&peak(build({stock:2}))>peak(build({stock:1}))&&peak(build({stock:1}))>peak(base));
 for(const venue of ['strip','cash-days','maccas']){
  const mode='driver',admission={mode,plate,inspectedSafety:{cage:'unlimited',parachutes:2}};
  const r=createOfflineRace({mode,player:{...config,admission,driverName:'Driver',work},venue,opponentId:venue==='strip'?'02':venue==='maccas'?'mc-2':'cd-2'});
  const f=r.advance({autoArmed:true,handbrake:1},.025).lanes[0];
  assert.equal(f.cage,'unlimited');assert(f.canopies.every(c=>c.phase==='packed'));
 }
 for(const n of [1,2])for(const manual of [true,false]){
  const spec=build({chutes:n}).launch.parachutes;
  let state=initialParachutes(spec,Object.fromEntries(spec.chutes.map(c=>[c.id,1]))),last;
  for(let i=0;i<80;i++){
   const pose={forwardSpeedMps:65,lateralVelocityMps:0,yawRad:0};
   last=stepParachutes(spec,state,{active:true,manualDeploy:manual&&i===1,autoArmed:true,finishCrossed:!manual&&i===3,pose,weather:race.weather},.01);
   state=last.state;
  }
  assert.equal(state.releaseSource,manual?'manual':'automatic');
  assert(Object.values(state.canopies).every(c=>c.phase==='open'));
  assert(last.forceXN< -5000*n&&Math.abs(last.yawMomentNm)<.01);
 }
}
console.log('All starters, transmissions, race venues, frame mass, engine isolation and single/twin manual and auto chute loads passed.');
const run=createOfflineRace({player:{modelId:'01',transmission:'automatic',plate,work:{frame:4,stock:3,chutes:2}},mode:'guest'});
let topSpeed=0,slowed=false;
for(let i=0;i<90;i++){
 const lane=run.advance({handbrake:i<2?1:0,throttle:1,footBrake:0,clutchPedal:0,autoArmed:true},.2).lanes[0];
 topSpeed=Math.max(topSpeed,lane.speedMps);
 if(lane.canopies.every(c=>c.phase==='open')&&lane.speedMps<topSpeed-2){slowed=true;break}
}
assert(slowed&&topSpeed>40);
console.log('Full-throttle pass triggered twin chutes and reduced speed under power.');
